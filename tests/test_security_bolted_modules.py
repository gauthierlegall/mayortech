"""Tests pour la sécurité et la stabilité des modules greffés (Lot v3.4 MayorTech)."""

import io
from pathlib import Path
import xml.etree.ElementTree as ET
import pytest
from fastapi.testclient import TestClient
import pypdf

from travaux.api import create_app
from travaux.config import Settings
from travaux.council_sessions import generate_council_dossier_pdf
from travaux.domain import DomainError
from travaux.workflow_engine import BpmnXmlBuilder, WorkflowEngineRepository


@pytest.fixture
def test_env(tmp_path: Path, monkeypatch):
    db_file = tmp_path / "security_test.sqlite3"
    monkeypatch.setenv("TRAVAUX_MAGIC_LINK_SECRET", "super-secret-magic-link-key-32b!!")
    monkeypatch.setenv("TRAVAUX_CONNECTOR_WEBHOOK_SECRET", "test-webhook-secret-token")
    settings = Settings(
        mode="staging",
        auth_mode="oidc",
        db_path=db_file,
        tenant_id="town-plougastel",
        public_origin="https://testserver",
        allowed_hosts=("testserver",),
    )
    app = create_app(settings)
    with TestClient(app, base_url="https://testserver") as client:
        yield app, client, settings


def req_headers():
    return {"X-Requested-With": "Travaux", "Origin": "https://testserver"}


def sign_in(app, client, subject="test-user", role="admin", tenant="town-plougastel"):
    member = app.state.identities.provision("https://identity.example", subject, subject, role)
    token = app.state.sessions.issue(member["actor_id"], tenant)
    client.cookies.set("travaux_session", token)
    return member


def test_unauthenticated_requests_blocked(test_env):
    app, client, _ = test_env

    # 1. Protected connectors endpoints
    resp = client.get("/api/v1/connectors", headers=req_headers())
    assert resp.status_code == 401

    resp = client.patch("/api/v1/connectors/parapheur_fast", json={"enabled": False}, headers=req_headers())
    assert resp.status_code == 401

    resp = client.post("/api/v1/connectors/parapheur_fast/test", headers=req_headers())
    assert resp.status_code == 401

    resp = client.post("/api/v1/connectors/parapheur/simulate-sign", json={"dossier_id": "ACTE-01"}, headers=req_headers())
    assert resp.status_code == 401

    resp = client.post("/api/v1/connectors/parapheur_fast/simulate-webhook", json={"action": "signature_complete"}, headers=req_headers())
    assert resp.status_code == 401

    # 2. Council sessions PDF
    resp = client.get("/api/v1/council-sessions/CS-2026-11-26/dossier-elus.pdf", headers=req_headers())
    assert resp.status_code == 401

    # 3. Organization modules mutation
    resp = client.patch("/api/v1/organizations/current/modules", json={"enabled_modules": ["travaux_terrain"]}, headers=req_headers())
    assert resp.status_code == 401

    resp = client.post("/api/v1/organizations", json={"name": "Nouvelle Ville", "insee_code": "29000"}, headers=req_headers())
    assert resp.status_code == 401

    # 4. Sovereign export
    resp = client.post("/api/v1/organizations/current/sovereign-export", headers=req_headers())
    assert resp.status_code == 401


def test_reader_role_forbidden_on_admin_routes(test_env):
    app, client, _ = test_env
    sign_in(app, client, subject="reader-user", role="reader")

    # Connectors mutation requires admin
    resp = client.patch("/api/v1/connectors/parapheur_fast", json={"enabled": False}, headers=req_headers())
    assert resp.status_code == 403

    resp = client.post("/api/v1/connectors/parapheur_fast/test", headers=req_headers())
    assert resp.status_code == 403

    resp = client.post("/api/v1/connectors/parapheur_fast/simulate-webhook", json={"action": "signature_complete"}, headers=req_headers())
    assert resp.status_code == 403

    # Organization modules mutation requires admin
    resp = client.patch("/api/v1/organizations/current/modules", json={"enabled_modules": ["travaux_terrain"]}, headers=req_headers())
    assert resp.status_code == 403

    resp = client.post("/api/v1/organizations", json={"name": "Nouvelle Ville", "insee_code": "29000"}, headers=req_headers())
    assert resp.status_code == 403


def test_webhook_hmac_verification(test_env):
    app, client, settings = test_env
    webhook_url = "/api/v1/connectors/parapheur/webhook"

    # In staging, webhook without HMAC header must fail
    resp = client.post(webhook_url, json={"dossier_id": "DOC-1", "status": "signed"}, headers=req_headers())
    assert resp.status_code == 403

    # Webhook with invalid signature must fail
    resp = client.post(
        webhook_url,
        json={"dossier_id": "DOC-1", "status": "signed"},
        headers={**req_headers(), "X-Webhook-Secret": "invalid_sig"},
    )
    assert resp.status_code == 403

    # Webhook with valid secret should succeed
    secret = "test-webhook-secret-token"
    body_data = {"dossier_id": "DOC-1", "status": "signed"}
    resp = client.post(
        webhook_url,
        json=body_data,
        headers={**req_headers(), "X-Webhook-Secret": secret},
    )
    assert resp.status_code == 200
    assert resp.json().get("acknowledged") is True


def test_webhook_rejected_in_public_demo(tmp_path: Path):
    db_file = tmp_path / "public_demo.sqlite3"
    settings = Settings(
        mode="public_demo",
        auth_mode="password",
        db_path=db_file,
        tenant_id="demo-tenant",
        public_origin="https://testserver",
        allowed_hosts=("testserver",),
    )
    app = create_app(settings)
    with TestClient(app, base_url="https://testserver") as client:
        resp = client.post("/api/v1/connectors/parapheur/webhook", json={"dossier_id": "1"}, headers=req_headers())
        assert resp.status_code == 403
        assert client.get("/api/v1/bootstrap").json()["access"].get("signature_simulation") is not True
        for path in (
            "/api/v1/validation/quick-sign/fictional",
            "/api/v1/public/registre",
            "/api/v1/workflows/fictif/proof-bundle",
        ):
            response = client.get(path)
            assert response.status_code == 403
            assert response.json()["error"]["code"] == "public_demo_restricted"


def test_workflow_engine_multitenant_isolation(test_env):
    app, _, _ = test_env
    wf_repo: WorkflowEngineRepository = app.state.workflow_engine

    # 1. Create definition in tenant-1
    defn = wf_repo.create_definition(
        tenant_id="tenant-1",
        key="wf_isolated_test",
        name="Isolated Workflow",
        category="urbanisme",
    )
    def_id = defn["id"]

    # Accessing from tenant-1 succeeds
    assert wf_repo.get_definition(def_id, tenant_id="tenant-1")["id"] == def_id

    # Accessing from tenant-2 fails closed
    with pytest.raises(DomainError) as exc:
        wf_repo.get_definition(def_id, tenant_id="tenant-2")
    assert exc.value.code == "not_found"

    # Updating definition from tenant-2 fails closed
    with pytest.raises(DomainError) as exc:
        wf_repo.update_definition(def_id, name="Hacked Name", tenant_id="tenant-2")
    assert exc.value.code == "not_found"

    # Publishing version from tenant-2 fails closed
    with pytest.raises(DomainError) as exc:
        wf_repo.publish_new_version(def_id, "<bpmn/>", {}, tenant_id="tenant-2")
    assert exc.value.code == "not_found"

    # 2. Instances isolation
    inst = wf_repo.create_instance(
        tenant_id="tenant-1",
        definition_id=def_id,
        business_key="BK-001",
        title="Instance 001",
        initiator_id="user-1",
        initiator_name="User One",
    )
    inst_id = inst["id"]

    assert wf_repo.get_instance(inst_id, tenant_id="tenant-1")["id"] == inst_id

    with pytest.raises(DomainError) as exc:
        wf_repo.get_instance(inst_id, tenant_id="tenant-2")
    assert exc.value.code == "not_found"

    with pytest.raises(DomainError) as exc:
        wf_repo.update_instance_state(inst_id, state="terminated", tenant_id="tenant-2")
    assert exc.value.code == "not_found"

    with pytest.raises(DomainError) as exc:
        wf_repo.get_instance_audit_trail(inst_id, tenant_id="tenant-2")
    assert exc.value.code == "not_found"

    # 3. Tokens isolation
    tok = wf_repo.create_token(
        instance_id=inst_id,
        node_id="Task_1",
        node_name="First Task",
        node_type="userTask",
    )
    tok_id = tok["id"]

    assert wf_repo.get_token(tok_id, tenant_id="tenant-1")["id"] == tok_id

    with pytest.raises(DomainError) as exc:
        wf_repo.get_token(tok_id, tenant_id="tenant-2")
    assert exc.value.code == "not_found"

    with pytest.raises(DomainError) as exc:
        wf_repo.claim_token(tok_id, user_id="user-2", tenant_id="tenant-2")
    assert exc.value.code == "not_found"

    with pytest.raises(DomainError) as exc:
        wf_repo.consume_token(tok_id, actor_id="user-2", tenant_id="tenant-2")
    assert exc.value.code == "not_found"

    # 4. Task form isolation
    with pytest.raises(DomainError) as exc:
        wf_repo.save_task_form(def_id, "Task_1", {"type": "object"}, tenant_id="tenant-2")
    assert exc.value.code == "not_found"

    with pytest.raises(DomainError) as exc:
        wf_repo.get_task_form(def_id, "Task_1", tenant_id="tenant-2")
    assert exc.value.code == "not_found"


def test_council_dossier_pdf_validity():
    session_data = {
        "id": "CS-2026-11-26",
        "title": "Conseil Municipal (Spécial Budget & Travaux)",
        "session_date": "2026-11-26",
        "session_time": "18:30",
        "location": "Salle du Conseil Municipal",
        "convocation": {"alert_message": "Délai légal J-5 respecté"},
        "quorum_stats": {"gauge_label": "25 / 33 présents - Quorum atteint"},
        "agenda_items": [
            {
                "deliberation_ref": "DELIB-2026-031",
                "title": "Fixation tarifs cantine (année 2027)",
                "rapporteur": "Valérie GESTIN",
                "vote_result": "adopte",
            }
        ],
    }

    pdf_bytes = generate_council_dossier_pdf(session_data)
    assert pdf_bytes.startswith(b"%PDF-1.4")
    assert b"%%EOF" in pdf_bytes

    # Parse with strict pypdf
    reader = pypdf.PdfReader(io.BytesIO(pdf_bytes))
    assert len(reader.pages) == 1
    page_text = reader.pages[0].extract_text()
    assert "DOSSIER DES ÉLUS" in page_text or "DOSSIER DES ELUS" in page_text
    assert "Ø" not in page_text
    assert "Œ" not in page_text


def test_bpmn_xml_builder_escaping():
    nodes = [
        {"id": "Start_1", "type": "startEvent", "name": "Départ <Test> & \"Quote\""},
        {"id": "Task_1", "type": "userTask", "name": "Instruction 'Simple' & <Complex>"},
        {"id": "End_1", "type": "endEvent", "name": "Fin & Validé"},
    ]
    edges = [
        {"id": "Flow_1", "sourceRef": "Start_1", "targetRef": "Task_1"},
        {"id": "Flow_2", "sourceRef": "Task_1", "targetRef": "End_1", "condition": "x < 10 && y > 5"},
    ]

    xml = BpmnXmlBuilder.to_xml("Process_Escaping_Test", "Nom <Process> & Co", nodes, edges)

    # Must be valid XML parseable by ElementTree
    root = ET.fromstring(xml)
    assert root.tag.endswith("definitions")

    # XML must not contain literal unescaped characters in text
    assert '<Test>' not in xml
    assert 'x < 10' not in xml
    assert '&quot;' in xml or '&apos;' in xml or '&lt;' in xml or '&amp;' in xml


def test_permissions_policy_header(test_env):
    app, client, _ = test_env
    resp = client.get("/api/v1/public/registre", headers=req_headers())
    assert resp.status_code == 403
    assert "Permissions-Policy" in resp.headers
    assert "microphone=(self)" in resp.headers["Permissions-Policy"]
