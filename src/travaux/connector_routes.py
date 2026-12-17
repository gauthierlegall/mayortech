"""Routes FastAPI pour l'Interconnectivité Souveraine et les Liens Rapides d'Élus."""

from __future__ import annotations

import hashlib
import hmac
import os
import re
import secrets
import json
import time
from datetime import datetime, timezone
from pathlib import Path
from typing import Any, Dict, Optional

from fastapi import APIRouter, Depends, HTTPException, Request, Response
from pydantic import BaseModel, Field

from .connectors.pdf_generator import generate_municipal_act_pdf
from .connectors.registry import get_connector_registry
from .domain import DomainError

TOKEN_VALIDITY_SECONDS = 72 * 3600  # 72 heures
_EPHEMERAL_MAGIC_SECRET: Optional[bytes] = None


def get_magic_link_secret(settings: Optional[Any] = None) -> bytes:
    """Dérive la clé HMAC depuis TRAVAUX_MAGIC_LINK_SECRET ou génère un secret éphémère en mode demo."""
    env_secret = os.getenv("TRAVAUX_MAGIC_LINK_SECRET")
    if env_secret:
        return env_secret.encode("utf-8")
    mode = getattr(settings, "mode", None) or os.getenv("TRAVAUX_MODE", "demo")
    if mode in ("pilot", "staging"):
        raise HTTPException(
            status_code=500,
            detail="Configuration manquante : TRAVAUX_MAGIC_LINK_SECRET n'est pas configuré sur ce serveur.",
        )
    global _EPHEMERAL_MAGIC_SECRET
    if _EPHEMERAL_MAGIC_SECRET is None:
        _EPHEMERAL_MAGIC_SECRET = secrets.token_bytes(32)
    return _EPHEMERAL_MAGIC_SECRET


class ConnectorUpdatePayload(BaseModel):
    enabled: Optional[bool] = None
    sandbox: Optional[bool] = None
    config: Optional[Dict[str, Any]] = None


class SimulateWebhookPayload(BaseModel):
    dossier_id: Optional[str] = "ARR-2026-019"
    action: Optional[str] = "signature_complete"
    extra: Optional[Dict[str, Any]] = None


class ParapheurSimulatePayload(BaseModel):
    dossier_id: Optional[str] = "ARR-2026-019"
    signer_name: Optional[str] = "Camille Rivel"
    role: Optional[str] = "Maire fictif de Keravel-sur-Rive"
    prefecture_code: Optional[str] = "29-BREST"


class QuickSignPayload(BaseModel):
    decision: str = Field(..., description="signed ou returned")
    observation: Optional[str] = None
    signer_name: Optional[str] = "Camille Rivel"


def generate_magic_token(
    dossier_id: str, tenant_id: str, secret: bytes, *, purpose: str = "quick_sign"
) -> str:
    expires_at = int(time.time()) + TOKEN_VALIDITY_SECONDS
    msg = f"{purpose}:{tenant_id}:{dossier_id}:{expires_at}".encode()
    sig = hmac.new(secret, msg, hashlib.sha256).hexdigest()
    return f"{dossier_id}.{expires_at}.{sig}"


def verify_magic_token(
    token: str, tenant_id: str, secret: bytes, *, purpose: str = "quick_sign"
) -> Dict[str, Any]:
    parts = token.split(".")
    if len(parts) != 3:
        raise HTTPException(status_code=400, detail="Format de jeton rapide invalide.")
    dossier_id, expires_str, sig = parts
    try:
        expires_at = int(expires_str)
    except ValueError:
        raise HTTPException(status_code=400, detail="Horodatage invalide.")

    if time.time() > expires_at:
        raise HTTPException(status_code=410, detail="Ce lien de visa rapide a expiré (validité 72h).")

    expected_msg = f"{purpose}:{tenant_id}:{dossier_id}:{expires_at}".encode()
    expected_sig = hmac.new(secret, expected_msg, hashlib.sha256).hexdigest()

    if not hmac.compare_digest(sig, expected_sig):
        raise HTTPException(status_code=403, detail="Signature cryptographique du lien invalide.")

    return {"dossier_id": dossier_id, "expires_at": expires_at}


def register_connector_and_ux_routes(
    app: Any,
    db_path: Path | str,
    tenant: str,
    actor_dependency: Any,
    settings: Optional[Any] = None,
):
    settings = settings or getattr(app.state, "settings", None)
    registry = get_connector_registry(db_path)
    app.state.connector_registry = registry

    if hasattr(app.state, "repo"):
        with app.state.repo._lock:
            app.state.repo._db.execute("""
                CREATE TABLE IF NOT EXISTS quick_sign_tokens (
                    token TEXT PRIMARY KEY,
                    nonce TEXT NOT NULL,
                    dossier_id TEXT NOT NULL,
                    tenant_id TEXT NOT NULL,
                    expires_at INTEGER NOT NULL,
                    consumed_at TEXT
                )
            """)
            app.state.repo._db.execute("CREATE INDEX IF NOT EXISTS idx_quick_sign_tokens ON quick_sign_tokens(tenant_id, dossier_id)")
            app.state.repo._db.commit()

    router = APIRouter(tags=["connecteurs_interoperabilite"])

    def _require_admin(current: Dict[str, Any]):
        if current.get("role") != "admin":
            raise HTTPException(status_code=403, detail="Opération réservée aux administrateurs.")

    def _require_local_signature_simulation():
        if settings is None or settings.mode != "demo":
            raise HTTPException(status_code=403, detail="La validation simulée est réservée à la recette locale.")

    def _verify_webhook_security(cfg_dict: Dict[str, Any], request: Request, raw_body: bytes = b""):
        if (settings and settings.mode == "public_demo") or (settings and not settings.auth_required):
            raise HTTPException(
                status_code=403,
                detail="Démonstration publique : les webhooks entrants sont désactivés.",
            )
        if settings and settings.mode in ("staging", "pilot"):
            secret_header = (
                request.headers.get("X-Webhook-Secret")
                or request.headers.get("X-Hub-Signature-256")
                or request.headers.get("X-Signature-256")
                or ""
            ).strip()
            if not secret_header:
                raise HTTPException(status_code=403, detail="Signature ou secret de webhook manquant.")

            cfg = cfg_dict.get("config", {})
            expected = cfg.get("webhook_secret") or os.getenv("TRAVAUX_CONNECTOR_WEBHOOK_SECRET") or ""
            if not expected:
                raise HTTPException(status_code=403, detail="Secret de webhook non configuré.")

            # Gestion du préfixe optionnel sha256=
            sig_to_verify = secret_header[7:] if secret_header.startswith("sha256=") else secret_header

            # Comparaison directe du secret ou HMAC-SHA256 sur le corps brut
            direct_match = hmac.compare_digest(secret_header.encode("utf-8"), expected.encode("utf-8"))
            computed_hmac = hmac.new(expected.encode("utf-8"), raw_body, hashlib.sha256).hexdigest()
            hmac_match = hmac.compare_digest(sig_to_verify.lower(), computed_hmac.lower())

            if not direct_match and not hmac_match:
                raise HTTPException(status_code=403, detail="Signature ou secret de webhook invalide.")

    # -------------------------------------------------------------
    # 1. Connecteurs & Bus d'Interconnectivité
    # -------------------------------------------------------------
    @router.get("/api/v1/connectors")
    def list_connectors(current=Depends(actor_dependency)):
        _require_admin(current)
        items = registry.list_connectors_for_tenant(tenant)
        return {
            "status": "ok",
            "tenant_id": tenant,
            "items": [{k: v for k, v in item.items() if k != "config"} for item in items],
        }

    @router.patch("/api/v1/connectors/{connector_id}")
    def update_connector(
        connector_id: str,
        payload: ConnectorUpdatePayload,
        current=Depends(actor_dependency),
    ):
        _require_admin(current)
        try:
            updated = registry.update_connector_config(
                tenant,
                connector_id,
                enabled=payload.enabled,
                sandbox=payload.sandbox,
                config=payload.config,
            )
            return {"status": "success", "connector": {k: v for k, v in updated.items() if k != "config"}}
        except ValueError as e:
            raise HTTPException(status_code=404, detail=str(e))

    @router.post("/api/v1/connectors/{connector_id}/test")
    def test_connector(connector_id: str, current=Depends(actor_dependency)):
        _require_admin(current)
        _require_local_signature_simulation()
        try:
            health = registry.test_connector(tenant, connector_id)
            return {"status": "simulated", "health": health.model_dump()}
        except ValueError as e:
            raise HTTPException(status_code=404, detail=str(e))

    @router.post("/api/v1/connectors/{connector_id}/simulate-webhook")
    def simulate_connector_webhook(
        connector_id: str,
        payload: SimulateWebhookPayload,
        current=Depends(actor_dependency),
    ):
        _require_admin(current)
        _require_local_signature_simulation()
        adapter = registry.get_connector(connector_id)
        if not adapter:
            raise HTTPException(status_code=404, detail=f"Connecteur inconnu : {connector_id}")

        cfg_dict = registry.get_connector_status(tenant, connector_id)
        result = adapter.handle_webhook(payload.model_dump(), cfg_dict.get("config", {}))
        return {
            "status": "success",
            "connector_id": connector_id,
            "simulated_event": payload.action,
            "webhook_result": result,
        }

    @router.post("/api/v1/connectors/parapheur/webhook")
    async def parapheur_webhook(request: Request):
        raw_body = await request.body()
        adapter = registry.get_connector("parapheur_pastell")
        cfg_dict = registry.get_connector_status(tenant, "parapheur_pastell")
        _verify_webhook_security(cfg_dict, request, raw_body=raw_body)
        try:
            payload = json.loads(raw_body) if raw_body else {}
        except Exception:
            payload = {}
        res = adapter.handle_webhook(payload, cfg_dict.get("config", {}))
        return {"acknowledged": True, "details": res}

    @router.post("/api/v1/connectors/grist/webhook")
    async def grist_webhook(request: Request):
        raw_body = await request.body()
        adapter = registry.get_connector("grist")
        cfg_dict = registry.get_connector_status(tenant, "grist")
        _verify_webhook_security(cfg_dict, request, raw_body=raw_body)
        try:
            payload = json.loads(raw_body) if raw_body else {}
        except Exception:
            payload = {}
        res = adapter.handle_webhook(payload, cfg_dict.get("config", {}))
        return {"acknowledged": True, "details": res}

    @router.post("/api/v1/connectors/parapheur/simulate-sign")
    def simulate_parapheur_sign(
        payload: Optional[ParapheurSimulatePayload] = None,
        current=Depends(actor_dependency),
    ):
        _require_local_signature_simulation()
        _require_admin(current)
        dossier_id = payload.dossier_id if payload and payload.dossier_id else "ARR-2026-019"
        signer = payload.signer_name if payload and payload.signer_name else "Camille Rivel"
        now_str = datetime.now(timezone.utc).isoformat()
        doc_sha = hashlib.sha256(f"{dossier_id}:{now_str}:{signer}".encode("utf-8")).hexdigest()
        if hasattr(app.state, "audit_chain"):
            app.state.audit_chain.append_entry(
                tenant_id=tenant,
                actor_id=current.get("actor_id") or "mayor-admin",
                action="parapheur_simulated",
                document_ref=dossier_id,
                document_sha256=doc_sha,
                actor_name=signer,
                actor_role=payload.role if payload and payload.role else "Maire",
                details={"simulation": True},
            )
        return {
            "status": "success",
            "action": "recorded_simulation",
            "simulation": True,
            "dossier_id": dossier_id,
            "signed_by": signer,
            "sha256": doc_sha,
            "timestamp": now_str,
            "message": "Décision de recette enregistrée.",
        }

    @router.post("/api/v1/connectors/{connector_id}/simulate")
    def simulate_connector_action(
        connector_id: str,
        payload: Optional[SimulateWebhookPayload] = None,
        current=Depends(actor_dependency),
    ):
        _require_admin(current)
        _require_local_signature_simulation()
        if connector_id in ("parapheur_pastell", "parapheur"):
            d_id = payload.dossier_id if payload and payload.dossier_id else "ARR-2026-019"
            return simulate_parapheur_sign(
                ParapheurSimulatePayload(dossier_id=d_id), current=current
            )
        adapter = registry.get_connector(connector_id)
        if not adapter:
            raise HTTPException(status_code=404, detail=f"Connecteur inconnu : {connector_id}")
        cfg_dict = registry.get_connector_status(tenant, connector_id)
        body = payload.model_dump() if payload else {}
        result = adapter.handle_webhook(body, cfg_dict.get("config", {}))
        return {
            "status": "simulated",
            "connector_id": connector_id,
            "webhook_result": result,
        }

    @router.get("/api/v1/workflows/instances/{instance_id}/export-pdf")
    def export_instance_pdf(
        instance_id: str,
        current=Depends(actor_dependency),
    ):
        if not re.fullmatch(r"[A-Za-z0-9._-]+", instance_id):
            raise HTTPException(status_code=400, detail="Identifiant d'instance invalide.")
        safe_id = re.sub(r"[^A-Za-z0-9._-]", "_", instance_id)[:64]
        title = f"Projet d’acte fictif {safe_id}"
        applicant = "Keravel-sur-Rive"
        preview_text = None
        if hasattr(app.state, "repo"):
            with app.state.repo._lock:
                db = app.state.repo._db
                row = db.execute(
                    "SELECT id, business_key, title, variables_json FROM workflow_instances WHERE tenant_id = ? AND (id = ? OR business_key = ?)",
                    (tenant, instance_id, instance_id),
                ).fetchone()
                if row:
                    if row["title"]:
                        title = row["title"]
                    if row["variables_json"]:
                        try:
                            v = json.loads(row["variables_json"])
                            if v.get("demandeur") or v.get("applicant"):
                                applicant = v.get("demandeur") or v.get("applicant")
                            if v.get("contenu_acte") or v.get("previewArticle"):
                                preview_text = v.get("contenu_acte") or v.get("previewArticle")
                        except Exception:
                            pass
                else:
                    prow = db.execute(
                        "SELECT id, reference, name, description FROM projects WHERE tenant_id = ? AND (id = ? OR reference = ?)",
                        (tenant, instance_id, instance_id),
                    ).fetchone()
                    if prow:
                        if prow["name"]:
                            title = prow["name"]
                        if prow["description"]:
                            preview_text = prow["description"]
                    else:
                        raise DomainError("not_found", "Le dossier de recette est introuvable.")
        pdf_bytes = generate_municipal_act_pdf(safe_id, title=title, applicant=applicant, preview_text=preview_text)
        return Response(
            content=pdf_bytes,
            media_type="application/pdf",
            headers={
                "Content-Disposition": f'attachment; filename="{safe_id}_projet_acte_fictif.pdf"',
                "X-PDF-Conformance": "PDF-1.4",
            },
        )

    # -------------------------------------------------------------
    # 2. Liens Magiques Élus & Signature Rapide Mobile
    # -------------------------------------------------------------
    @router.post("/api/v1/validation/{dossier_id}/magic-link")
    def create_magic_link(dossier_id: str, current=Depends(actor_dependency)):
        _require_local_signature_simulation()
        secret = get_magic_link_secret(settings)
        expires_at = int(time.time()) + TOKEN_VALIDITY_SECONDS
        nonce = secrets.token_hex(16)
        token = generate_magic_token(dossier_id, tenant, secret, purpose="quick_sign")

        if hasattr(app.state, "repo"):
            with app.state.repo._lock:
                db = app.state.repo._db
                db.execute(
                    """
                    INSERT INTO quick_sign_tokens (token, nonce, dossier_id, tenant_id, expires_at, consumed_at)
                    VALUES (?, ?, ?, ?, ?, NULL)
                    ON CONFLICT(token) DO UPDATE SET nonce = excluded.nonce, expires_at = excluded.expires_at, consumed_at = NULL
                    """,
                    (token, nonce, dossier_id, tenant, expires_at),
                )
                db.commit()

        quick_sign_url = f"/#/quick-sign/{token}"
        return {
            "status": "created",
            "dossier_id": dossier_id,
            "token": token,
            "quick_sign_url": quick_sign_url,
            "valid_hours": 72,
            "message": "Lien rapide d'élu généré avec empreinte cryptographique HMAC-SHA256.",
        }

    @router.get("/api/v1/validation/quick-sign/{token}")
    def get_quick_sign_dossier(token: str):
        _require_local_signature_simulation()
        secret = get_magic_link_secret(settings)
        verified = verify_magic_token(token, tenant, secret, purpose="quick_sign")
        dossier_id = verified["dossier_id"]

        title = "Projet fictif · Réglementation temporaire du quai des Roseaux"
        applicant = "Rivel Travaux Publics"
        category = "Arrêté de Voirie & Police"
        is_ready = True
        if dossier_id == "ARR-2026-019":
            is_ready = False
        preview_text = (
            "ARTICLE 1ER : La circulation sur le quai des Roseaux sera régulée par des feux tricolores "
            "du 24 novembre au 28 novembre 2026.\n\n"
            "ARTICLE 2 : Le stationnement de tout véhicule sera interdit sur une distance de 50 mètres de part et d’autre de la zone de chantier jusqu’au 28 novembre 2026 inclus.\n\n"
            "ARTICLE 3 : Ce projet fictif illustre un arrêté de circulation."
        )

        if hasattr(app.state, "repo"):
            with app.state.repo._lock:
                db = app.state.repo._db
                row = db.execute(
                    "SELECT consumed_at, expires_at FROM quick_sign_tokens WHERE token = ? AND tenant_id = ?",
                    (token, tenant),
                ).fetchone()
                if row is None:
                    raise DomainError("forbidden", "Ce jeton de signature rapide est inconnu ou non émis.")
                if row["consumed_at"]:
                    raise DomainError("conflict", "Ce jeton de signature a déjà été consommé.")
                if int(time.time()) > row["expires_at"]:
                    raise DomainError("token_expired", "Ce lien de visa rapide a expiré.")

                wf_row = db.execute(
                    "SELECT id, business_key, title, variables_json FROM workflow_instances WHERE tenant_id = ? AND (id = ? OR business_key = ?)",
                    (tenant, dossier_id, dossier_id),
                ).fetchone()
                if wf_row:
                    if wf_row["title"]:
                        title = wf_row["title"]
                    if wf_row["variables_json"]:
                        try:
                            v = json.loads(wf_row["variables_json"])
                            if v.get("demandeur") or v.get("applicant"):
                                applicant = v.get("demandeur") or v.get("applicant")
                            if v.get("categorie") or v.get("category"):
                                category = v.get("categorie") or v.get("category")
                            if v.get("contenu_acte") or v.get("previewArticle"):
                                preview_text = v.get("contenu_acte") or v.get("previewArticle")
                        except Exception:
                            pass
                else:
                    proj_row = db.execute(
                        "SELECT id, reference, name, description FROM projects WHERE tenant_id = ? AND (id = ? OR reference = ?)",
                        (tenant, dossier_id, dossier_id),
                    ).fetchone()
                    if proj_row:
                        if proj_row["name"]:
                            title = proj_row["name"]
                        if proj_row["description"]:
                            preview_text = proj_row["description"]

        return {
            "token": token,
            "dossier_id": dossier_id,
            "title": title,
            "applicant": applicant,
            "category": category,
            "current_step": "Direction Générale & Maire",
            "deadline": "Reste 24h",
            "preview_text": preview_text,
            "documents": [
                {"name": f"Projet_{dossier_id}.pdf", "size": "620 Ko", "status": "Vérifié & Prêt pour signature"},
                {"name": "Plan_Technique_Annexe.pdf", "size": "2.1 Mo", "status": "Annexe technique CTM"},
            ],
            "signatory": "Camille Rivel · Maire fictif de Keravel-sur-Rive",
            "is_ready_for_mayor": is_ready,
            "expires_at": verified["expires_at"],
        }

    @router.post("/api/v1/validation/quick-sign/{token}")
    def execute_quick_sign(token: str, payload: QuickSignPayload):
        _require_local_signature_simulation()
        secret = get_magic_link_secret(settings)
        verified = verify_magic_token(token, tenant, secret, purpose="quick_sign")
        now_ts = int(time.time())

        if now_ts > verified["expires_at"]:
            raise DomainError("token_expired", "Ce lien de signature rapide a expiré.")

        now_str = datetime.now(timezone.utc).isoformat()

        if hasattr(app.state, "repo"):
            with app.state.repo._lock:
                db = app.state.repo._db
                row = db.execute(
                    "SELECT consumed_at, expires_at FROM quick_sign_tokens WHERE token = ? AND tenant_id = ?",
                    (token, tenant),
                ).fetchone()
                if row is None:
                    raise DomainError("forbidden", "Ce jeton de signature rapide est inconnu ou non émis.")
                if row["consumed_at"]:
                    raise DomainError("conflict", "Ce jeton de signature rapide a déjà été utilisé (attaque par rejeu bloquée).")
                if now_ts > row["expires_at"]:
                    raise DomainError("token_expired", "Ce lien de visa rapide a expiré.")
                updated = db.execute(
                    """
                    UPDATE quick_sign_tokens
                    SET consumed_at = ?
                    WHERE token = ? AND tenant_id = ? AND consumed_at IS NULL
                    """,
                    (now_str, token, tenant),
                )
                if updated.rowcount != 1:
                    raise DomainError("conflict", "Ce jeton de signature rapide a déjà été utilisé (attaque par rejeu bloquée).")
                db.commit()

        # Journaliser dans la chaîne d'audit SHA-256
        if hasattr(app.state, "audit_chain"):
            doc_sha = hashlib.sha256(f"{verified['dossier_id']}:{now_str}:{payload.decision}".encode()).hexdigest()
            app.state.audit_chain.append_entry(
                tenant_id=tenant,
                actor_id="quick-sign",
                action=f"quick_sign_{payload.decision}",
                document_ref=verified["dossier_id"],
                document_sha256=doc_sha,
                actor_name=payload.signer_name or "Camille Rivel",
                actor_role="Maire fictif de Keravel-sur-Rive",
                details={"decision": payload.decision, "observation": payload.observation or "", "simulation": True},
            )

        if payload.decision == "signed":
            if hasattr(app.state, "repo"):
                with app.state.repo._lock:
                    db = app.state.repo._db
                    db.execute(
                        "UPDATE projects SET status = 'completed' WHERE tenant_id = ? AND (id = ? OR reference = ?)",
                        (tenant, verified["dossier_id"], verified["dossier_id"]),
                    )
                    db.execute(
                        "UPDATE workflow_instances SET state = 'completed', updated_at = ? WHERE tenant_id = ? AND (id = ? OR business_key = ?)",
                        (now_str, tenant, verified["dossier_id"], verified["dossier_id"]),
                    )
                    db.commit()

            return {
                "status": "success",
                "action": "signed",
                "simulation": True,
                "dossier_id": verified["dossier_id"],
                "signed_by": payload.signer_name,
                "timestamp": now_str,
                "message": "Décision de recette enregistrée.",
            }
        else:
            if hasattr(app.state, "repo"):
                with app.state.repo._lock:
                    db = app.state.repo._db
                    db.execute(
                        "UPDATE workflow_instances SET current_step_name = ?, updated_at = ? WHERE tenant_id = ? AND (id = ? OR business_key = ?)",
                        ("Renvoyé pour révision", now_str, tenant, verified["dossier_id"], verified["dossier_id"]),
                    )
                    db.commit()
            return {
                "status": "returned",
                "action": "returned",
                "simulation": True,
                "dossier_id": verified["dossier_id"],
                "reason": payload.observation or "Demande de compléments",
                "message": "Dossier renvoyé au chef de service pour révision.",
            }

    app.include_router(router)
    return router
