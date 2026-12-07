"""Provision a named Keycloak account and send its native activation link."""

import json
import os
import re
import secrets
import threading
import time
from urllib.parse import urlsplit
from uuid import UUID

from fastapi import Depends
import httpx
from pydantic import BaseModel, ConfigDict, Field

from .connection_hub import IntegrationPolicy
from .domain import DomainError


ACTIVATION_ACTIONS = ["VERIFY_EMAIL", "UPDATE_PASSWORD", "CONFIGURE_TOTP"]
ACTIVATION_TTL = 24 * 3600
RESEND_DELAY = 120


class InvitationInput(BaseModel):
    model_config = ConfigDict(extra="forbid", str_strip_whitespace=True)
    given_name: str = Field(min_length=1, max_length=80)
    family_name: str = Field(min_length=1, max_length=80)
    email: str = Field(max_length=254, pattern=r"^[^\s@<>]+@[^\s@<>]+\.[^\s@<>]+$")


class KeycloakInvitations:
    def __init__(self, configuration, client_id, client_secret, http=None, *, administration_origin=None):
        parsed = urlsplit(configuration.issuer)
        administration = urlsplit(administration_origin or f"{parsed.scheme}://{parsed.netloc}")
        if (administration.scheme != "https" or not administration.hostname or administration.username is not None
                or administration.password is not None or administration.path not in {"", "/"}
                or administration.query or administration.fragment):
            raise ValueError("L’origine HTTPS de provisionnement doit être explicite.")
        prefix, realm = parsed.path.rsplit("/realms/", 1)
        if not re.fullmatch(r"[a-zA-Z0-9._-]{1,120}", realm) or client_id == configuration.client_id:
            raise ValueError("Le client de provisionnement doit être distinct du client de connexion.")
        self.issuer = configuration.issuer
        self.user_path = f"{prefix}/admin/realms/{realm}/users"
        self.users = f"{administration.scheme}://{administration.netloc}{self.user_path}"
        self.user_origins = {parsed.netloc, administration.netloc}
        self.token_url = self.issuer + "/protocol/openid-connect/token"
        hosts = tuple(dict.fromkeys((*configuration.allowed_hosts, administration.hostname)))
        self.policy = IntegrationPolicy(True, hosts, configuration.private_hosts)
        self.client_id = client_id
        self.client_secret = client_secret
        self.http = http

    def provision_and_send(self, *, email, given_name, family_name, marker, remember):
        if os.getenv("SSLKEYLOGFILE") or os.getenv("QUICLOGDIR"):
            raise DomainError("integration_unavailable", "Le service d’invitations est indisponible.")
        self.policy.endpoint(self.token_url, resolve=self.http is None)
        self.policy.endpoint(self.users, resolve=self.http is None)
        if self.http is not None:
            return self._send(self.http, email, given_name, family_name, marker, remember)
        with httpx.Client(timeout=httpx.Timeout(12, connect=5), follow_redirects=False, trust_env=False) as http:
            return self._send(http, email, given_name, family_name, marker, remember)

    @staticmethod
    def _json(response):
        if len(response.content) > 256_000:
            raise ValueError("Invalid identity response")
        return json.loads(response.content)

    def _send(self, http, email, given_name, family_name, marker, remember):
        try:
            token = http.post(self.token_url, data={
                "grant_type": "client_credentials", "client_id": self.client_id, "client_secret": self.client_secret,
            })
            if token.status_code != 200:
                raise ValueError("Invalid identity response")
            value = self._json(token)["access_token"]
            if not isinstance(value, str) or not 1 <= len(value) <= 16000:
                raise ValueError("Invalid identity response")
            headers = {"Authorization": f"Bearer {value}"}
            response = http.post(self.users, headers=headers, json={
                "username": email, "email": email, "firstName": given_name, "lastName": family_name,
                "enabled": True, "emailVerified": False, "requiredActions": ACTIVATION_ACTIONS,
                "attributes": {"mandat_invitation": [marker]},
            })
            if response.status_code not in {201, 409}:
                raise ValueError("Invalid identity response")
            actions = ACTIVATION_ACTIONS
            if response.status_code == 201:
                location = urlsplit(response.headers.get("location", "").rstrip("/"))
                if (location.scheme != "https" or location.netloc not in self.user_origins or location.query
                        or location.fragment or location.path.rsplit("/", 1)[0] != self.user_path):
                    raise ValueError("Invalid identity response")
                subject = str(UUID(location.path.rsplit("/", 1)[-1]))
            else:
                found = http.get(self.users, headers=headers, params={"username": email, "exact": "true", "max": 2})
                matches = self._json(found) if found.status_code == 200 else []
                if not (isinstance(matches, list) and len(matches) == 1
                        and matches[0].get("email", "").lower() == email
                        and matches[0].get("attributes", {}).get("mandat_invitation") == [marker]):
                    raise DomainError("conflict", "Cette adresse est déjà liée à un compte. Utilisez la demande d’accès existante.")
                existing = matches[0]
                subject = str(UUID(existing["id"]))
                required = existing.get("requiredActions") or []
                if not isinstance(required, list):
                    raise ValueError("Invalid identity response")
                actions = [action for action in ACTIVATION_ACTIONS if action != "VERIFY_EMAIL" and action in required]
                if existing.get("emailVerified") is not True:
                    actions.insert(0, "VERIFY_EMAIL")
                if not actions:
                    raise DomainError("conflict", "Ce compte a terminé son activation. Il peut se connecter avec son mot de passe et son code de double authentification.")
            remember(subject)
            send = http.put(f"{self.users}/{subject}/execute-actions-email", headers=headers,
                            params={"lifespan": ACTIVATION_TTL}, json=actions)
            if send.status_code != 204:
                raise ValueError("Invitation delivery not accepted")
        except (httpx.HTTPError, KeyError, TypeError, ValueError, AttributeError):
            raise DomainError("integration_unavailable",
                              "L’envoi n’a pas pu être confirmé. Vous pourrez réessayer depuis cette adresse.") from None


def pending_invited_subjects(repo, tenant):
    with repo._lock:
        exists = repo._db.execute("SELECT 1 FROM sqlite_master WHERE type='table' AND name='member_invitations'").fetchone()
        if not exists:
            return set()
        return {(row["issuer"], row["subject"]) for row in repo._db.execute(
            "SELECT issuer,subject FROM member_invitations WHERE tenant_id=? AND subject IS NOT NULL AND verified_at IS NULL",
            (tenant,),
        )}


def verify_invited_login(repo, tenant, issuer, claims):
    if (issuer, claims["sub"]) not in pending_invited_subjects(repo, tenant):
        return
    with repo._transaction() as db:
        invited = db.execute("SELECT email,verified_at FROM member_invitations WHERE tenant_id=? AND issuer=? AND subject=?",
                             (tenant, issuer, claims["sub"])).fetchone()
        if invited is None or invited["verified_at"] is not None:
            return
        email = claims.get("email")
        if claims.get("email_verified") is not True or not isinstance(email, str) or email.lower() != invited["email"]:
            raise DomainError("unauthenticated", "Vérifiez l’adresse sur laquelle vous avez reçu votre invitation.")
        db.execute("UPDATE member_invitations SET verified_at=? WHERE tenant_id=? AND issuer=? AND subject=?",
                   (time.time(), tenant, issuer, claims["sub"]))


def register_member_invitation(app, repo, tenant, actor, identity, login, governance, *, provider=None):
    if not login.available:
        return
    client_id = os.getenv("TRAVAUX_KEYCLOAK_INVITATION_CLIENT_ID", "").strip()
    client_secret = os.getenv("TRAVAUX_KEYCLOAK_INVITATION_CLIENT_SECRET", "")
    admin_origin = os.getenv("TRAVAUX_KEYCLOAK_INVITATION_ORIGIN", "").strip()
    if provider is None:
        if not client_id or not client_secret or not admin_origin:
            return
        provider = KeycloakInvitations(login.configuration, client_id, client_secret, administration_origin=admin_origin)
    governance.member_invitations_available = True
    lock = threading.Lock()
    with repo._transaction() as db:
        db.execute("""CREATE TABLE IF NOT EXISTS member_invitations(
            tenant_id TEXT NOT NULL, email TEXT NOT NULL, marker TEXT NOT NULL,
            issuer TEXT NOT NULL, subject TEXT, attempted_at REAL NOT NULL, sent_at REAL, verified_at REAL,
            PRIMARY KEY(tenant_id,email))""")

    @app.post("/api/v1/organization/invitations", status_code=201)
    def invite(body: InvitationInput, current=Depends(actor)):
        governance.require_authorized(current, "organization", "write")
        email = body.email.lower()
        if not email.isascii() or not all(value.isprintable() for value in (body.given_name, body.family_name)):
            raise DomainError("invalid_input", "Indiquez un nom, un prénom et une adresse email valides.")
        with lock:
            now = time.time()
            with repo._transaction() as db:
                previous = db.execute("SELECT * FROM member_invitations WHERE tenant_id=? AND email=?",
                                      (tenant, email)).fetchone()
                if previous and previous["attempted_at"] > now - RESEND_DELAY:
                    raise DomainError("conflict", "Attendez deux minutes avant de demander un nouvel envoi.")
                if previous and previous["verified_at"] is not None:
                    raise DomainError("conflict", "Ce compte a déjà configuré sa connexion. Utilisez la gestion de ses accès.")
                marker = previous["marker"] if previous else secrets.token_urlsafe(27)
                if previous and previous["issuer"] != provider.issuer:
                    raise DomainError("conflict", "Le fournisseur de cette invitation a changé.")
                db.execute("""INSERT INTO member_invitations(tenant_id,email,marker,issuer,attempted_at) VALUES(?,?,?,?,?)
                    ON CONFLICT(tenant_id,email) DO UPDATE SET attempted_at=excluded.attempted_at""",
                           (tenant, email, marker, provider.issuer, now))

            def remember(subject):
                if previous and previous["subject"] and previous["subject"] != subject:
                    raise DomainError("conflict", "Le compte d’identité de cette invitation a changé.")
                identity.provision(provider.issuer, subject, f"{body.given_name} {body.family_name}",
                                   "reader", active=False, email=email)
                with repo._transaction() as db:
                    db.execute("UPDATE member_invitations SET subject=? WHERE tenant_id=? AND email=?",
                               (subject, tenant, email))

            provider.provision_and_send(email=email, given_name=body.given_name, family_name=body.family_name,
                                        marker=marker, remember=remember)
            with repo._transaction() as db:
                db.execute("UPDATE member_invitations SET sent_at=? WHERE tenant_id=? AND email=?",
                           (time.time(), tenant, email))
        return {"status": "sent", "expires_in": ACTIVATION_TTL}
