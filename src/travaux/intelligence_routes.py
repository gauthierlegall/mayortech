"""Routes API pour l'Intelligence Juridique, Délégations, Délais et Registre Public."""

from __future__ import annotations

import json
import re
from typing import Any, Dict, Optional
from fastapi import Depends, FastAPI, Query, Response
from pydantic import BaseModel, ConfigDict, Field

from .connector_routes import generate_magic_token, get_magic_link_secret
from .domain import DomainError
from .mandat_demo import COMMUNE
from .intelligence_juridique import (
    evaluate_delegation_rule,
    compute_legal_timeline,
    generate_proof_bundle_zip,
    list_public_register_acts,
    get_public_register_act,
    format_official_signature_block,
)
from .project_access import access_scope


class EvaluateThresholdPayload(BaseModel):
    model_config = ConfigDict(extra="forbid")
    circuit_type: str = Field(min_length=1, max_length=64)
    amount_ht: Optional[float] = None


class ComputeDeadlinesPayload(BaseModel):
    model_config = ConfigDict(extra="forbid")
    start_date_iso: str
    duration_days: int = Field(ge=1, le=730)
    is_business_days: bool = False
    suspended_date_iso: Optional[str] = None
    resumed_date_iso: Optional[str] = None
    reference_date_iso: Optional[str] = None


def register_intelligence_routes(
    app: FastAPI,
    repo: Any,
    tenant: str,
    actor: Any,
    workflow_engine: Optional[Any] = None,
) -> None:
    """Enregistre les routes d'intelligence juridique et registre public."""

    def require_local_portal():
        settings = getattr(app.state, "settings", None)
        if settings is None or settings.mode != "demo":
            raise DomainError("forbidden", "Le portail citoyen est réservé à la recette locale.")

    # 1. Évaluation des seuils et délégations
    @app.post("/api/v1/workflows/evaluate-threshold")
    def evaluate_threshold(payload: EvaluateThresholdPayload, current=Depends(actor)):
        return evaluate_delegation_rule(payload.circuit_type, payload.amount_ht)

    # 2. Calcul des délais légaux et suspension
    @app.post("/api/v1/workflows/compute-deadlines")
    def compute_deadlines(payload: ComputeDeadlinesPayload, current=Depends(actor)):
        return compute_legal_timeline(
            start_date_iso=payload.start_date_iso,
            duration_days=payload.duration_days,
            is_business_days=payload.is_business_days,
            suspended_date_iso=payload.suspended_date_iso,
            resumed_date_iso=payload.resumed_date_iso,
            reference_date_iso=payload.reference_date_iso,
        )

    # 3. Export du dossier de preuve (.zip)
    @app.get("/api/v1/workflows/{workflow_id}/proof-bundle")
    def download_proof_bundle(
        workflow_id: str,
        town_name: str = COMMUNE,
        current=Depends(actor),
    ):
        if not workflow_engine or not hasattr(workflow_engine, "get_instance"):
            raise DomainError("not_found", f"Instance de workflow {workflow_id} introuvable.")

        inst = None
        try:
            inst = workflow_engine.get_instance(workflow_id, tenant_id=tenant)
        except DomainError as exc:
            if exc.code != "not_found":
                raise
        if not inst and hasattr(workflow_engine, "list_instances"):
            for candidate in workflow_engine.list_instances(tenant_id=tenant):
                if candidate.get("business_key") == workflow_id:
                    inst = workflow_engine.get_instance(candidate["id"], tenant_id=tenant)
                    break
        if not inst:
            raise DomainError("not_found", f"Instance de workflow {workflow_id} introuvable.")

        # Vérification CCAS
        if inst.get("definition_commission") in {"commission-2", "comm_solidarites_enfance", "enfance_sociale"}:
            scope = access_scope(repo, current)
            if not scope.commission_capabilities("commission-2").get("can_read"):
                raise DomainError("forbidden", "Accès refusé au dossier de preuve confidentiel CCAS.")

        vars_dict = inst.get("variables") or {}
        applicant = vars_dict.get("demandeur") or vars_dict.get("applicant") or "Demandeur non spécifié"
        preview_article = (
            vars_dict.get("contenu_acte")
            or vars_dict.get("previewArticle")
            or "Aucun projet d’acte n’a été enregistré pour cette recette."
        )

        audit_trail = []
        if hasattr(workflow_engine, "get_instance_audit_trail"):
            real_audit = workflow_engine.get_instance_audit_trail(inst["id"], tenant_id=tenant)
            for a in real_audit:
                audit_trail.append(
                    {
                        "timestamp": a.get("created_at", ""),
                        "author": a.get("actor_id", "Agent"),
                        "role": "Habilité",
                        "stepName": a.get("action", "Action"),
                        "comment": json.dumps(a.get("variables_diff", {}), ensure_ascii=False),
                        "sha256": a.get("sha256_hash", ""),
                    }
                )

        dossier: Dict[str, Any] = {
            "id": inst.get("business_key") or inst.get("id") or workflow_id,
            "title": inst.get("title") or f"Dossier juridique municipal {workflow_id}",
            "applicant": applicant,
            "previewArticle": preview_article,
            "auditTrail": audit_trail,
            "signatureBlock": format_official_signature_block(
                signatory_title=f"Maire de {town_name}",
                delegation_active=False,
            ),
        }

        zip_bytes = generate_proof_bundle_zip(dossier, town_name=town_name)
        safe_workflow_id = re.sub(r"[^A-Za-z0-9._-]", "_", workflow_id)[:64]
        filename = f"dossier-preuve-{safe_workflow_id}.zip"

        return Response(
            content=zip_bytes,
            media_type="application/zip",
            headers={
                "Content-Disposition": f'attachment; filename="{filename}"',
                "Content-Length": str(len(zip_bytes)),
            },
        )

    # 4. Registre Public (Accès libre et ouvert - Hors CCAS - Anonymisation RGPD)
    @app.get("/api/v1/public/registre")
    def public_register_list(
        q: Optional[str] = Query(default=None),
        category: Optional[str] = Query(default=None),
    ):
        """Liste publique des actes administratifs (Sécurité : données CCAS strictement impossibles)."""
        require_local_portal()
        return list_public_register_acts(repo=repo, tenant_id=tenant, query=q, category=category)

    @app.get("/api/v1/public/registre/{ref}")
    def public_register_detail(ref: str):
        """Consultation d'un acte municipal public officiel avec horodatage et visas scellés."""
        require_local_portal()
        act = get_public_register_act(ref, repo=repo, tenant_id=tenant)
        if not act:
            raise DomainError("not_found", f"L'acte municipal '{ref}' est introuvable ou non communicable.")
        return act

    @app.get("/api/v1/public/suivi/demo-token")
    def get_public_suivi_demo_token():
        """Fournit un jeton HMAC signé avec expiration pour la démonstration du portail citoyen."""
        require_local_portal()
        settings = getattr(app.state, "settings", None)
        secret = get_magic_link_secret(settings)
        token = generate_magic_token("PC-2026-042", tenant, secret, purpose="public_suivi")
        return {
            "token": token,
            "ref": "PC-2026-042",
            "url": f"/#/suivi-public/{token}",
            "expires_in_hours": 72,
        }

    @app.post("/api/v1/public/suivi/pieces")
    def upload_public_piece():
        raise DomainError("forbidden", "Le dépôt de pièces depuis le portail citoyen est indisponible.")
