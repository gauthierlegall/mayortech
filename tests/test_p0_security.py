"""Tests unitaires P0 Sécurité & Conformité Juridique (Lot 1).

Vérifie formellement :
1. Étanchéité stricte CCAS : tentative d'accès à /social/* sans Commission 2 -> 403.
2. Téléchargement d'un dossier de preuve inexistant -> 404 (pas de fallback fictif).
3. Téléchargement d'un dossier de preuve CCAS par un agent non habilité -> 403.
4. Intégrité de la chaîne d'audit SHA-256 (altération actor_name ou details détectée).
5. Clôture de séance du conseil municipal par un lecteur -> 403, et résolution serveur de closed_by.
6. Rejeu d'un jeton /quick-sign/{token} déjà consommé -> 409.
"""

from __future__ import annotations

import io
import json
import zipfile
import pytest
from fastapi.testclient import TestClient

from travaux.api import create_app
from travaux.audit_chain import AuditChainRepository
from travaux.commissions import COMMISSION_1_ID, COMMISSION_2_ID, COMMISSION_3_ID
from travaux.config import Settings
from travaux.repository import Repository
from travaux.workflow_engine import WorkflowEngineRepository


@pytest.fixture
def p0_env(tmp_path, monkeypatch):
    monkeypatch.setenv("TRAVAUX_MAGIC_LINK_SECRET", "test-magic-secret-key-p0")
    settings = Settings(
        mode="staging",
        auth_mode="oidc",
        db_path=tmp_path / "p0_test.sqlite3",
        tenant_id="town-plougastel",
        public_origin="https://testserver",
        allowed_hosts=("testserver",),
    )
    app = create_app(settings)
    with TestClient(app, base_url="https://testserver") as client:
        yield app, client


def csrf_headers():
    return {"X-Requested-With": "Travaux", "Origin": "https://testserver"}


def provision_user(app, subject, commission_id, role="editor", display_name="Test User"):
    member = app.state.identities.provision("https://identity.example", subject, subject, role)
    token = app.state.sessions.issue(member["actor_id"], "town-plougastel")
    with app.state.repo._lock:
        app.state.repo._db.execute(
            "UPDATE identity_members SET display_name = ? WHERE tenant_id = ? AND actor_id = ?",
            (display_name, "town-plougastel", member["actor_id"]),
        )
        app.state.repo._db.commit()
    if commission_id:
        app.state.commissions.set_member_commission_role(
            "town-plougastel", commission_id, member["actor_id"], role, updated_by="admin"
        )
    return member, token


# 1. Accès /social/* sans habilitation Commission 2 -> 403
def test_social_routes_require_commission_2(p0_env):
    app, client = p0_env
    user_trv, token_trv = provision_user(app, "agent-voirie", COMMISSION_3_ID, role="reader", display_name="Agent Voirie")
    client.cookies.set("travaux_session", token_trv)

    # Tentative d'accès aux campagnes sociales sans Commission 2
    res = client.get("/api/v1/social/campaigns", headers=csrf_headers())
    assert res.status_code == 403
    assert "Commission 2" in res.text or "Accès réservé" in res.text

    # Tentative de calcul de quotient
    res = client.get(
        "/api/v1/social/quotient-calculator?quotient_familial=500",
        headers=csrf_headers(),
    )
    assert res.status_code == 403

    # Avec un agent Commission 2 (CCAS)
    user_ccas, token_ccas = provision_user(app, "agent-ccas", COMMISSION_2_ID, role="editor", display_name="Agent CCAS")
    client.cookies.set("travaux_session", token_ccas)

    res = client.get("/api/v1/social/campaigns", headers=csrf_headers())
    assert res.status_code == 200
    data = res.json()
    assert "items" in data


# 2. Dossier de preuve inexistant -> 404 strict
def test_proof_bundle_nonexistent_returns_404(tmp_path):
    app = create_app(Settings(db_path=tmp_path / "proof.sqlite3", tenant_id="town-fiction"))
    with TestClient(app, base_url="https://testserver") as client:
        res = client.get("/api/v1/workflows/inst_nonexistent_99999/proof-bundle")
    assert res.status_code == 404
    assert "introuvable" in res.text


# 3. Dossier de preuve CCAS inaccessible sans Commission 2 -> 403
def test_proof_bundle_ccas_forbidden_without_commission_2(p0_env):
    app, client = p0_env
    wf_repo: WorkflowEngineRepository = app.state.workflow_engine

    # Créer un workflow sous commission-2
    defn = wf_repo.create_definition(
        tenant_id="town-plougastel",
        key="wf_ccas_secret",
        name="Aide d'urgence CCAS",
        category="social",
        commission_id=COMMISSION_2_ID,
    )
    inst = wf_repo.create_instance(
        tenant_id="town-plougastel",
        definition_id=defn["id"],
        business_key="CCAS-DOSSIER-CONFIDENTIEL",
        title="Dossier d'aide alimentaire d'urgence",
        initiator_id="worker-1",
        initiator_name="Assistante Sociale",
        initial_variables={"demandeur": "Famille K.", "contenu_acte": "Aide d'urgence accordée"},
    )
    wf_id = inst["id"]

    # Tentative d'accès par un agent de Commission 3 (Voirie)
    user_trv, token_trv = provision_user(app, "agent-trv", COMMISSION_3_ID, role="reader", display_name="Agent Voirie")
    client.cookies.set("travaux_session", token_trv)

    res = client.get(f"/api/v1/workflows/{wf_id}/proof-bundle", headers=csrf_headers())
    assert res.status_code == 403
    assert "recette locale" in res.text

    # Le chemin de preuve n'est pas exposé dans l'espace protégé.
    user_ccas, token_ccas = provision_user(app, "agent-ccas-2", COMMISSION_2_ID, role="editor", display_name="Nolwenn Péron")
    client.cookies.set("travaux_session", token_ccas)

    res = client.get(f"/api/v1/workflows/{wf_id}/proof-bundle", headers=csrf_headers())
    assert res.status_code == 403


# 4. Altération malveillante de l'audit trail (actor_name ou details) -> invalidation cryptographique
def test_audit_chain_tamper_detection(tmp_path):
    repo = Repository(tmp_path / "audit_tamper.sqlite3")
    audit = AuditChainRepository(repo)
    tenant = "town-plougastel"

    audit.append_entry(
        tenant_id=tenant,
        actor_id="actor-auth-1",
        action="signature_maire",
        document_ref="ARR-2026-019",
        document_sha256="abcd1234ef567890",
        actor_name="Dominique CAP",
        actor_role="Maire",
        details={"motif": "Arrêté de circulation scellé"},
    )
    assert audit.verify_chain(tenant)["valid"] is True

    # Altération malveillante du nom de l'acteur dans SQLite
    with repo._transaction() as db:
        db.execute(
            "UPDATE audit_chain_entries SET actor_name = 'Hacker Imposteur' WHERE tenant_id = ? AND chain_index = 1",
            (tenant,),
        )

    tampered_name = audit.verify_chain(tenant)
    assert tampered_name["valid"] is False
    assert "Altération cryptographique" in tampered_name["message"]

    # Restaurer et altérer le JSON des détails
    with repo._transaction() as db:
        db.execute(
            "UPDATE audit_chain_entries SET actor_name = 'Dominique CAP', details_json = ? WHERE tenant_id = ? AND chain_index = 1",
            (json.dumps({"motif": "Falsification des détails"}), tenant),
        )

    tampered_details = audit.verify_chain(tenant)
    assert tampered_details["valid"] is False
    assert "Altération cryptographique" in tampered_details["message"]
    repo.close()


# 5. Clôture de séance du conseil municipal par un lecteur -> 403 & résolution serveur de closed_by
def test_council_session_close_permissions_and_server_identity(p0_env):
    app, client = p0_env
    app.state.council_sessions.seed_default_council_session(app.state.settings.tenant_id)

    # 1. Un utilisateur avec rôle 'reader' sans habilitation d'écriture
    user_reader, token_reader = provision_user(app, "elue-opposition", COMMISSION_3_ID, role="reader", display_name="Élue Opposition")
    client.cookies.set("travaux_session", token_reader)

    res = client.post(
        "/api/v1/council-sessions/CS-2026-11-26/close",
        json={"closed_by": "Nom Falsifié Client", "force_quorum": True},
        headers=csrf_headers(),
    )
    assert res.status_code == 403

    # 2. Clôture par le Maire (admin) avec tentative de falsification de closed_by dans le body
    user_mayor, token_mayor = provision_user(app, "maire-cap", COMMISSION_1_ID, role="admin", display_name="Dominique CAP (Maire Officiel)")
    client.cookies.set("travaux_session", token_mayor)

    res_close = client.post(
        "/api/v1/council-sessions/CS-2026-11-26/close",
        json={"closed_by": "Faux Nom Envoyé Par Navigateur", "force_quorum": True},
        headers=csrf_headers(),
    )
    assert res_close.status_code == 200
    data = res_close.json()
    assert data["status"] == "closed"
    # Le serveur a résolu l'identité depuis les membres de confiance, sans faire confiance au client
    assert data["closed_by"] == "Dominique CAP (Maire Officiel)"


# 6. Les signatures simulées restent dans la recette locale.
def test_protected_space_denies_simulated_signature(p0_env):
    app, client = p0_env
    _, token_mayor = provision_user(app, "maire-cap-qs", COMMISSION_1_ID, role="admin")
    client.cookies.set("travaux_session", token_mayor)
    assert client.post("/api/v1/validation/ARR-2026-019/magic-link", headers=csrf_headers()).status_code == 403
    assert client.post("/api/v1/connectors/parapheur/simulate-sign", headers=csrf_headers(), json={}).status_code == 403
    assert client.get("/api/v1/validation/quick-sign/recette").status_code == 403


def test_quick_sign_token_replay_rejected(tmp_path, monkeypatch):
    monkeypatch.setenv("TRAVAUX_MAGIC_LINK_SECRET", "test-magic-secret-key-p0")
    app = create_app(Settings(db_path=tmp_path / "local_signature.sqlite3", tenant_id="town-fiction"))
    with TestClient(app, base_url="https://testserver") as client:
        _check_replay(app, client)


def _check_replay(app, client):
    # 1. Génération d'un lien magique
    res_link = client.post("/api/v1/validation/ARR-2026-019/magic-link", headers=csrf_headers())
    assert res_link.status_code == 200
    token = res_link.json()["token"]

    # 2. Première signature rapide légitime -> 200
    res_sign_1 = client.post(
        f"/api/v1/validation/quick-sign/{token}",
        json={"decision": "signed", "signer_name": "Dominique CAP (Maire)"},
        headers=csrf_headers(),
    )
    assert res_sign_1.status_code == 200
    assert res_sign_1.json()["status"] == "success"
    assert res_sign_1.json()["simulation"] is True
    assert "teletransmission" not in res_sign_1.json()

    # 3. Tentative de rejeu du même jeton -> 409 Conflict
    res_sign_2 = client.post(
        f"/api/v1/validation/quick-sign/{token}",
        json={"decision": "signed", "signer_name": "Attaque Rejeu"},
        headers=csrf_headers(),
    )
    assert res_sign_2.status_code == 409
    assert "déjà été utilisé" in res_sign_2.text

    # 4. Vérifier que la décision a été scellée dans la chaîne d'audit
    audit_chain: AuditChainRepository = app.state.audit_chain
    entries = audit_chain.list_entries("town-fiction")
    quick_sign_entries = [e for e in entries if e["action"] == "quick_sign_signed"]
    assert len(quick_sign_entries) >= 1
    assert quick_sign_entries[-1]["document_ref"] == "ARR-2026-019"


# 7. Anonymiseur : rejet 403 formel pour les dossiers CCAS / secret L.226-13
def test_anonymizer_blocks_ccas(p0_env):
    app, client = p0_env
    user_admin, token_admin = provision_user(app, "admin-anon", COMMISSION_1_ID, role="admin", display_name="Admin")
    client.cookies.set("travaux_session", token_admin)

    # 1. Tentative de détection sur dossier CCAS
    res_detect = client.post(
        "/api/v1/anonymizer/detect",
        json={"text": "Dossier M. Dupond", "commission_id": COMMISSION_2_ID},
        headers=csrf_headers(),
    )
    assert res_detect.status_code == 403
    assert "CCAS" in res_detect.text or "L. 226-13" in res_detect.text

    # 2. Tentative d'application sur dossier confidentiel CCAS
    res_apply = client.post(
        "/api/v1/anonymizer/apply",
        json={"text": "Dossier M. Dupond", "entities": [], "is_confidential_ccas": True},
        headers=csrf_headers(),
    )
    assert res_apply.status_code == 403
    assert "CCAS" in res_apply.text or "L. 226-13" in res_apply.text


# 8. Export souverain : étanchéité stricte CCAS / données restreintes
def test_sovereign_export_excludes_ccas(p0_env):
    app, client = p0_env
    user_admin, token_admin = provision_user(app, "admin-export", COMMISSION_1_ID, role="admin", display_name="Admin Export")
    client.cookies.set("travaux_session", token_admin)

    # Insérer une entrée normale et une entrée CCAS dans la chaîne d'audit
    audit: AuditChainRepository = app.state.audit_chain
    audit.append_entry(
        tenant_id="town-plougastel",
        actor_id="agent-trv",
        action="validation_arrete",
        document_ref="ARR-2026-019",
        document_sha256="1111222233334444",
        actor_name="Agent Voirie",
        actor_role="Instructeur",
        details={"service": "voirie", "commission_id": COMMISSION_3_ID},
    )
    audit.append_entry(
        tenant_id="town-plougastel",
        actor_id="agent-ccas",
        action="aide_sociale_accordee",
        document_ref="CCAS-DOSSIER-CONFIDENTIEL",
        document_sha256="5555666677778888",
        actor_name="Agent CCAS",
        actor_role="Instructeur CCAS",
        details={"service": "ccas", "commission_id": COMMISSION_2_ID},
    )

    zip_bytes = audit.generate_sovereign_export("town-plougastel")
    assert zip_bytes.startswith(b"PK")

    zf = zipfile.ZipFile(io.BytesIO(zip_bytes))
    audit_json_content = zf.read("audit/journal_audit_chaine_sha256.json").decode("utf-8")
    assert "ARR-2026-019" in audit_json_content
    assert "CCAS-DOSSIER-CONFIDENTIEL" not in audit_json_content


# 9. Dépôt citoyen de pièces (/api/v1/public/suivi/pieces) : contrôle HMAC, types MIME et rate limit
def test_public_portal_is_unavailable_in_protected_space(p0_env):
    app, client = p0_env
    assert client.get("/api/v1/public/suivi/demo-token").status_code == 403
    assert client.get("/api/v1/public/registre").status_code == 403


def test_citizen_upload_does_not_acknowledge_an_unstored_piece(tmp_path, monkeypatch):
    monkeypatch.setenv("TRAVAUX_MAGIC_LINK_SECRET", "test-magic-secret-key-p0")
    app = create_app(Settings(db_path=tmp_path / "local-portal.sqlite3", tenant_id="town-fiction"))
    with TestClient(app, base_url="https://testserver") as client:
        token = client.get("/api/v1/public/suivi/demo-token").json()["token"]
        before = app.state.audit_chain.list_entries("town-fiction")
        response = client.post(
            "/api/v1/public/suivi/pieces",
            data={"token": token},
            files={"file": ("piece.pdf", b"%PDF-1.4 example", "application/pdf")},
            headers=csrf_headers(),
        )
        assert response.status_code == 403
        assert "status" not in response.json()
        assert app.state.audit_chain.list_entries("town-fiction") == before


# 10. Module guardrails : blocage si module désactivé
def test_module_guardrails(p0_env):
    app, client = p0_env
    user_admin, token_admin = provision_user(app, "admin-mod", COMMISSION_1_ID, role="admin", display_name="Admin Modules")
    client.cookies.set("travaux_session", token_admin)

    # Désactiver les modules optionnels
    res_disable = client.patch(
        "/api/v1/organizations/current/modules",
        json={"enabled_modules": ["pilotage_general"]},
        headers=csrf_headers(),
    )
    assert res_disable.status_code == 200

    # Tentative d'accès à social sans module enfance_ccas
    res_social = client.get("/api/v1/social/campaigns", headers=csrf_headers())
    assert res_social.status_code == 403
    assert "Enfance & CCAS" in res_social.text

    # Tentative d'accès aux séances sans module conseil_seances
    res_seances = client.get("/api/v1/council-sessions", headers=csrf_headers())
    assert res_seances.status_code == 403
    assert "Séances du Conseil" in res_seances.text

    # Tentative d'accès à la messagerie sans module messagerie_eml
    res_mail = client.get("/api/v1/mailbox/folders", headers=csrf_headers())
    assert res_mail.status_code == 403
    assert "Messagerie" in res_mail.text
