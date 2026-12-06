from fastapi.testclient import TestClient

from travaux.api import create_app, request_permission
from travaux.config import Settings


PREFIX = "/api/v1/municipal-enrollment"
WRITE_HEADERS = {"X-Requested-With": "Travaux"}


def test_enrollment_rules_expose_only_explicit_endpoints():
    assert request_permission("GET", PREFIX) == ("organization", "write")
    assert request_permission("POST", f"{PREFIX}/messages") == ("organization", "write")
    assert request_permission("PATCH", f"{PREFIX}/items/poste-maire") == ("organization", "write")
    assert request_permission("GET", f"{PREFIX}/organigramme") == ("organization", "read")
    assert request_permission("POST", f"{PREFIX}/organigramme") is None
    assert request_permission("POST", f"{PREFIX}/grant-role") is None


def test_no_published_organigram_until_a_review_is_published(tmp_path):
    settings = Settings(mode="demo", db_path=tmp_path / "enrollment.sqlite", tenant_id="enrollment-qa")
    with TestClient(create_app(settings)) as client:
        response = client.get(f"{PREFIX}/organigramme")
        assert response.status_code == 404
        assert response.json()["error"]["code"] == "not_found"
        without_csrf = client.post(f"{PREFIX}/messages", json={"revision": 0, "text": "Commune fictive"})
        assert without_csrf.status_code == 403
        state = client.get(PREFIX)
        assert state.status_code == 200
        assert state.json()["revision"] == 0
        assert client.post(f"{PREFIX}/publish", headers=WRITE_HEADERS, json={"revision": 0}).status_code in {409, 422}


def test_public_demo_has_no_enrollment_draft_or_published_structure(tmp_path):
    settings = Settings(
        mode="public_demo", db_path=tmp_path / "public-demo.sqlite", tenant_id="mandat-public",
        public_origin="https://testserver", allowed_hosts=("testserver",),
    )
    with TestClient(create_app(settings), base_url="https://testserver") as client:
        assert client.get(PREFIX).status_code == 403
        response = client.get(f"{PREFIX}/organigramme")
        assert response.status_code in {403, 404}


def test_private_enrollment_is_limited_to_the_active_administrator(tmp_path):
    settings = Settings(
        mode="staging", db_path=tmp_path / "private.sqlite", tenant_id="town-enrollment",
        auth_mode="oidc", public_origin="https://testserver", allowed_hosts=("testserver",),
    )
    app = create_app(settings)
    with TestClient(app, base_url="https://testserver") as client:
        assert client.get(PREFIX).status_code == 401
        for role, status in (("reader", 403), ("editor", 403), ("admin", 200)):
            member = app.state.identities.provision("https://identity.example", role, role, role)
            token = app.state.sessions.issue(member["actor_id"], settings.tenant_id)
            client.cookies.set("travaux_session", token)
            assert client.get(PREFIX).status_code == status
            if role != "admin":
                assert client.post(f"{PREFIX}/publish", headers=WRITE_HEADERS, json={"revision": 0}).status_code == 403


def test_published_organigram_contains_only_confirmed_positions_and_links():
    from travaux.organigram_engine import enrollment_topology

    snapshot = {
        "commune": {"name": "Mairie fictive de la Rivière"},
        "published_at": "2026-12-06T15:00:00Z",
        "items": [
            {"id": "dgs", "group": "structure", "label": "Direction générale", "detail": "Entretien privé", "decision": "confirmed"},
            {"id": "voirie", "group": "structure", "label": "Voirie", "parent_id": "dgs", "decision": "confirmed"},
            {"id": "etat-civil", "group": "structure", "label": "État civil", "decision": "deferred"},
            {"id": "lecture", "group": "access", "label": "Dossier réservé", "decision": "confirmed"},
        ],
    }
    topology = enrollment_topology(snapshot)
    assert topology["city"] == "Mairie fictive de la Rivière"
    assert topology["nodes"] == [
        {"id": "dgs", "title": "Direction générale", "holder": "", "type": "administration"},
        {"id": "voirie", "title": "Voirie", "holder": "", "type": "service"},
    ]
    assert topology["links"] == [{"source": "dgs", "target": "voirie", "type": "hierarchical"}]
