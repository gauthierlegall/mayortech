import pytest
from fastapi.testclient import TestClient

from travaux.api import create_app
from travaux.config import Settings
from travaux.workflow_token_machine import TokenEngine


@pytest.fixture
def private_workspace(tmp_path):
    settings = Settings(
        mode="staging", auth_mode="oidc", db_path=tmp_path / "private.sqlite3",
        tenant_id="town-test", public_origin="https://testserver", allowed_hosts=("testserver",),
    )
    app = create_app(settings)
    with TestClient(app, base_url="https://testserver") as client:
        yield app, client


def sign_in(app, client, role="admin"):
    member = app.state.identities.provision("https://identity.example", role, role, role)
    token = app.state.sessions.issue(member["actor_id"], app.state.settings.tenant_id)
    client.cookies.set("travaux_session", token)


def test_protected_workflow_surface_stays_unavailable(private_workspace):
    app, client = private_workspace
    route = "/api/v1/workflows/instances"
    assert client.get(route).status_code == 401
    sign_in(app, client)
    assert client.get(route).status_code == 403
    assert client.get("/api/v1/workflows/stored-instance/proof-bundle").status_code == 403


def test_private_starts_without_municipal_examples(private_workspace):
    app, client = private_workspace
    tenant = app.state.settings.tenant_id
    sign_in(app, client)
    assert app.state.workflow_engine.list_definitions(tenant) == []
    assert app.state.council_sessions.list_council_sessions(tenant) == []
    assert app.state.municipal_directory.list_entries(tenant) == []
    assert app.state.audit_chain.list_entries(tenant) == []
    metadata = app.state.organization_modules_repo.get_or_create_default("demo-name-in-private")
    assert metadata["insee_code"] == ""
    assert metadata["email_domain"] == ""
    assert "Plougastel" not in metadata["name"]


def test_private_rejects_unqualified_public_portal_and_export(private_workspace):
    app, client = private_workspace
    assert client.get("/api/v1/public/registre").status_code == 403
    assert client.get("/api/v1/public/suivi/demo-token").status_code == 403
    sign_in(app, client)
    response = client.post("/api/v1/organizations/current/sovereign-export",
                           headers={"X-Requested-With": "Travaux"})
    assert response.status_code == 403


@pytest.mark.parametrize("action", ["generate_decision_pdf", "notify_commission_members", "publish_to_display"])
def test_unimplemented_workflow_services_never_report_success(action):
    class WorkflowRepository:
        def get_instance(self, instance_id):
            return {"business_key": "TEST-1", "title": "Test", "initiator_name": "Test", "variables": {}}

    engine = TokenEngine(WorkflowRepository())
    result = engine._execute_service_task("an-instance", action)
    assert result == {"service_task": action, "service_task_status": "unavailable"}
