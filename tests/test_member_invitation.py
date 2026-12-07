import json
import time
from uuid import uuid4

from fastapi.testclient import TestClient
import httpx
import pytest

from travaux.api import create_app
from travaux.config import Settings
from travaux.domain import DomainError
from travaux.member_invitation import ACTIVATION_ACTIONS, ACTIVATION_TTL, KeycloakInvitations, verify_invited_login
from travaux.oidc import OIDCConfiguration


ISSUER = "https://identity.example/realms/town"
HEADERS = {"X-Requested-With": "Travaux", "Origin": "https://testserver"}
INVITE = {"given_name": "Iris", "family_name": "Recette", "email": "iris@example.test"}
ROUTE = "/api/v1/organization/invitations"


@pytest.fixture
def trial(monkeypatch, tmp_path):
    settings = Settings(mode="staging", auth_mode="oidc", tenant_id="town",
                        db_path=tmp_path / "members.sqlite", public_origin="https://testserver",
                        allowed_hosts=("testserver",))
    for key in ("SSLKEYLOGFILE", "QUICLOGDIR"):
        monkeypatch.delenv(key, raising=False)
    for key, value in {
        "OIDC_EGRESS_APPROVED": "true", "OIDC_ISSUER": ISSUER, "OIDC_CLIENT_ID": "login",
        "OIDC_CLIENT_SECRET": "fake-login-secret", "OIDC_ALLOWED_HOSTS": "identity.example",
        "OIDC_REQUIRED_AMR": "pwd,otp", "KEYCLOAK_INVITATION_CLIENT_ID": "invitation",
        "KEYCLOAK_INVITATION_CLIENT_SECRET": "fake-invitation-secret",
        "KEYCLOAK_INVITATION_ORIGIN": "https://identity-admin.example",
    }.items():
        monkeypatch.setenv("TRAVAUX_" + key, value)
    provider_class = KeycloakInvitations
    subject = str(uuid4())
    users = "https://identity.example/admin/realms/town/users"
    state = {"calls": [], "created": None, "delivery": 204, "sent_actions": []}

    def keycloak(request):
        state["calls"].append((request.method, request.url.path))
        if request.url.path.endswith("/token"):
            assert request.url.host == "identity.example"
            assert request.headers.get("authorization") is None
            assert b"grant_type=client_credentials" in request.content
            return httpx.Response(200, json={"access_token": "fixture-token"})
        assert request.url.host == "identity-admin.example"
        assert request.headers["authorization"] == "Bearer fixture-token"
        if request.url.path.endswith("/users") and request.method == "POST":
            if state["created"] is not None:
                return httpx.Response(409)
            data = json.loads(request.content)
            assert data["requiredActions"] == ACTIVATION_ACTIONS
            assert not data["emailVerified"] and "credentials" not in data
            state["created"] = {**data, "id": subject}
            return httpx.Response(201, headers={"Location": users + "/" + subject})
        if request.url.path.endswith("/users") and request.method == "GET":
            assert request.url.params["exact"] == "true"
            return httpx.Response(200, json=[state["created"]])
        assert request.url.path.endswith(f"/{subject}/execute-actions-email")
        assert request.url.params["lifespan"] == str(ACTIVATION_TTL)
        state["sent_actions"].append(json.loads(request.content))
        return httpx.Response(state["delivery"])

    with httpx.Client(transport=httpx.MockTransport(keycloak)) as transport:
        def fake_provider(configuration, client_id, client_secret, **options):
            return provider_class(configuration, client_id, client_secret, http=transport, **options)

        monkeypatch.setattr("travaux.member_invitation.KeycloakInvitations", fake_provider)
        app = create_app(settings)
        identity = app.state.identities
        actors = {role: identity.provision(ISSUER, role, role, role) for role in ("admin", "reader")}
        with TestClient(app, base_url="https://testserver") as client:
            yield app, client, actors, subject, state


def use_member(app, client, member):
    client.cookies.set("travaux_session", app.state.sessions.issue(member["actor_id"], "town"))


def test_admin_invites_an_account_without_a_password_or_workspace_access(trial):
    app, client, actors, subject, state = trial
    use_member(app, client, actors["reader"])
    assert client.post(ROUTE, json=INVITE, headers=HEADERS).status_code == 403
    assert not state["calls"]
    use_member(app, client, actors["admin"])
    assert client.post(ROUTE, json={**INVITE, "role": "admin"}, headers=HEADERS).status_code == 422
    sent = client.post(ROUTE, json=INVITE, headers=HEADERS)
    assert sent.status_code == 201
    assert sent.json() == {"status": "sent", "expires_in": ACTIVATION_TTL}
    assert state["sent_actions"] == [ACTIVATION_ACTIONS]
    member_id = app.state.identities.actor_id(ISSUER, subject)
    roster = client.get("/api/v1/organization/members").json()
    assert roster["capabilities"]["invitations"] is True
    member = next(item for item in roster["items"] if item["id"] == member_id)
    assert member["role"] == "reader" and not member["active"] and not member["identity_verified"]
    assert client.post(ROUTE, json=INVITE, headers=HEADERS).status_code == 409
    for reported_email, verified in (("elsewhere@example.test", True), (INVITE["email"], False)):
        with pytest.raises(DomainError, match="Vérifiez l’adresse"):
            verify_invited_login(app.state.repo, "town", ISSUER, {"sub": subject, "email": reported_email, "email_verified": verified})
    verify_invited_login(app.state.repo, "town", ISSUER, {"sub": subject, "email": INVITE["email"], "email_verified": True})
    roster = client.get("/api/v1/organization/members").json()
    member = next(item for item in roster["items"] if item["id"] == member_id)
    assert member["identity_verified"] and not member["active"]
    with app.state.repo._transaction() as db:
        db.execute("UPDATE member_invitations SET attempted_at=?", (time.time() - 180,))
    calls = len(state["calls"])
    assert client.post(ROUTE, json=INVITE, headers=HEADERS).status_code == 409
    assert len(state["calls"]) == calls


def test_unconfirmed_delivery_retries_only_the_account_created_by_this_invitation(trial):
    app, client, actors, subject, state = trial
    use_member(app, client, actors["admin"])
    state["delivery"] = 500
    failure = client.post(ROUTE, json=INVITE, headers=HEADERS)
    assert failure.status_code == 409 and failure.json()["error"]["code"] == "integration_unavailable"
    assert len([item for item in app.state.identities.list_members(include_inactive=True) if item["subject"] == subject]) == 1
    with app.state.repo._transaction() as db:
        db.execute("UPDATE member_invitations SET attempted_at=?", (time.time() - 180,))
    state["delivery"] = 204
    assert client.post(ROUTE, json=INVITE, headers=HEADERS).status_code == 201
    assert sum(path.endswith("/execute-actions-email") for _, path in state["calls"]) == 2


def test_prepared_permissions_do_not_block_resending_unfinished_activation(trial):
    app, client, actors, subject, state = trial
    use_member(app, client, actors["admin"])
    assert client.post(ROUTE, json=INVITE, headers=HEADERS).status_code == 201
    member_id = app.state.identities.actor_id(ISSUER, subject)
    grant = client.patch("/api/v1/organization/members/" + member_id,
                         json={"active": True, "role": "editor", "expected_revision": 0}, headers=HEADERS)
    assert grant.status_code == 200
    with app.state.repo._transaction() as db:
        db.execute("UPDATE member_invitations SET attempted_at=?", (time.time() - 180,))
    state["created"].update(emailVerified=True, requiredActions=["UPDATE_PASSWORD", "CONFIGURE_TOTP"])
    resent = client.post(ROUTE, json=INVITE, headers=HEADERS)
    assert resent.status_code == 201
    assert state["sent_actions"] == [ACTIVATION_ACTIONS, ["UPDATE_PASSWORD", "CONFIGURE_TOTP"]]
    member = app.state.identities.get_active(member_id)
    assert member["role"] == "editor" and member["revision"] == 1


def test_completed_keycloak_activation_is_not_reissued_while_local_proof_is_pending(trial):
    app, client, actors, _, state = trial
    use_member(app, client, actors["admin"])
    assert client.post(ROUTE, json=INVITE, headers=HEADERS).status_code == 201
    state["created"].update(emailVerified=True, requiredActions=[])
    with app.state.repo._transaction() as db:
        assert db.execute("SELECT verified_at FROM member_invitations").fetchone()[0] is None
        db.execute("UPDATE member_invitations SET attempted_at=?", (time.time() - 180,))
    result = client.post(ROUTE, json=INVITE, headers=HEADERS)
    assert result.status_code == 409 and result.json()["error"]["code"] == "conflict"
    assert state["sent_actions"] == [ACTIVATION_ACTIONS]


def test_preexisting_identity_cannot_be_taken_over_by_an_invite(trial):
    app, client, actors, subject, state = trial
    use_member(app, client, actors["admin"])
    state["created"] = {"id": subject, "email": INVITE["email"], "attributes": {}}
    assert client.post(ROUTE, json=INVITE, headers=HEADERS).status_code == 409
    assert not any(path.endswith("/execute-actions-email") for _, path in state["calls"])
    assert not any(item["subject"] == subject for item in app.state.identities.list_members(include_inactive=True))


def test_login_client_cannot_be_reused_for_invitation():
    configuration = OIDCConfiguration(ISSUER, "member-login", "fake", allowed_hosts=("identity.example",),
                                      required_amr=("pwd", "otp"))
    with pytest.raises(ValueError, match="distinct"):
        KeycloakInvitations(configuration, "member-login", "fake")
