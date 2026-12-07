import base64
from concurrent.futures import ThreadPoolExecutor
from threading import Event

import pytest
from fastapi import FastAPI, Request
from fastapi.responses import JSONResponse
from fastapi.testclient import TestClient

from travaux.config import Settings
from travaux.domain import DomainError
from travaux.governance import GovernanceService
from travaux.organization_modules import OrganizationModulesRepository
from travaux.repository import Repository


BASE = "/api/v1/municipal-enrollment"


@pytest.fixture
def enrollment(tmp_path):
    settings = Settings(db_path=tmp_path / "enrollment.sqlite", tenant_id="town")
    repo = Repository(settings.db_path)
    GovernanceService(repo, settings.tenant_id, settings)
    OrganizationModulesRepository(repo).update_modules(settings.tenant_id, ["finances_m57"])
    app = FastAPI()

    def actor(request: Request):
        return {"actor_id": request.headers.get("actor", "responsable-demo"), "tenant_id": "town", "role": "admin"}

    @app.exception_handler(DomainError)
    async def handled(_request, error):
        return JSONResponse({"code": error.code, "message": error.message}, status_code=409)

    try:
        from travaux.municipal_enrollment import register_municipal_enrollment_routes
    except ModuleNotFoundError as error:
        pytest.fail(f"Le parcours d’enrôlement doit être accessible par son API : {error.name}")
    service = register_municipal_enrollment_routes(app, repo, settings, actor)
    with TestClient(app) as client:
        yield client, repo, service
    repo.close()


def post(client, route, state, **body):
    response = client.post(BASE + route, json={"revision": state["revision"], **body})
    assert response.status_code == 200, response.json()
    return response.json()


def review(client, state, item_id, decision="confirmed", **body):
    response = client.patch(BASE + "/items/" + item_id, json={"revision": state["revision"], "decision": decision, **body})
    assert response.status_code == 200, response.json()
    return response.json()


def interview(client):
    state = client.get(BASE).json()
    assert state["revision"] == 0 and state["stage"] == "interview"
    state = post(client, "/messages", state, text="Keravel-sur-Rive")
    assert state["commune"]["name"] == "Keravel-sur-Rive" and state["research"] == "pending"
    state = post(client, "/messages", state, text="Nous commençons par les travaux et la voirie.")
    state = post(client, "/messages", state, text="La Voirie dépend directement de la DGS.")
    state = post(client, "/messages", state, text="La direction technique instruit, la DGS valide.")
    return post(client, "/messages", state, text="Limiter les dossiers de voirie au service Travaux.")


def test_review_persists_publishes_only_confirmed_items_and_keeps_rights_separate(enrollment):
    client, repo, _ = enrollment
    state = interview(client)
    document = base64.b64encode("Service;Responsable\nVoirie;Direction technique\n".encode()).decode()
    state = post(client, "/documents", state, filename="organigramme.csv", content_base64=document)
    assert any(source["kind"] == "document" and source["title"].startswith("organigramme.csv") for source in state["sources"])
    state = post(client, "/research", state)
    assert state["research"] == "ready"
    state = post(client, "/draft", state)
    assert state["stage"] == "review"
    assert {item["group"] for item in state["items"]} == {"structure", "modules", "workflows", "access"}
    assert any("Voirie" in item["label"] and len(item["source_ids"]) >= 2 for item in state["items"])
    blocked = client.post(BASE + "/publish", json={"revision": state["revision"]})
    assert blocked.json()["code"] == "invalid_state"
    deferred_id = next(item["id"] for item in state["items"] if item["group"] == "access")
    ordered = [item["id"] for item in state["items"]]
    for item_id in ordered:
        state = review(client, state, item_id, "deferred" if item_id == deferred_id else "confirmed")
    published = post(client, "/publish", state)
    assert published["stage"] == "published" and published["published_at"]
    assert deferred_id not in {item["id"] for item in published["published_items"]}
    assert client.get(BASE).json() == published
    with repo._lock:
        assert repo._db.execute("SELECT count(*) FROM organization_audit WHERE action=?", ("enrollment.publish",)).fetchone()[0] == 1
    organization = OrganizationModulesRepository(repo).get_or_create_default("town")
    assert {"travaux_terrain", "finances_m57"} <= set(organization["enabled_modules"])
    assert post(client, "/publish", state) == published
    from travaux.municipal_enrollment import published_enrollment

    assert published_enrollment(repo, "other-town") is None
    assert published_enrollment(repo, "town")["items"] == published["published_items"]


def test_review_and_publication_activate_the_culture_module(enrollment, monkeypatch):
    client, repo, service = enrollment
    monkeypatch.setattr(service, "_find_commune", lambda _text: [])
    state = client.get(BASE).json()
    for answer in (
        "Montdes-Aulnes",
        "La Culture organise les événements et les réservations des associations.",
        "Le Service Culture dépend de la Direction générale des services.",
        "Le Service Culture instruit les réservations, la DGS valide.",
        "Limiter la modification du dossier de la fête au Service Culture.",
    ):
        state = post(client, "/messages", state, text=answer)
    state = post(client, "/research", state)
    state = post(client, "/draft", state)
    assert state["commune"]["name"] == "Montdes-Aulnes"
    culture = [item for item in state["items"] if item.get("module_key") == "culture_associations"]
    assert len(culture) == 1
    modules = OrganizationModulesRepository(repo)
    assert not modules.is_module_enabled("town", "culture_associations")
    for item in state["items"]:
        state = review(client, state, item["id"])
    published = post(client, "/publish", state)
    assert culture[0]["id"] in {item["id"] for item in published["published_items"]}
    assert modules.is_module_enabled("town", "culture_associations")
    assert modules.is_module_enabled("town", "finances_m57")


def test_review_is_revision_bound_and_reopens_only_dependent_confirmations(enrollment):
    client, _, _ = enrollment
    state = post(client, "/draft", interview(client))
    for item in state["items"]:
        state = review(client, state, item["id"])
    dependent = next(item for item in state["items"] if item.get("dependencies"))
    source_id = dependent["dependencies"][0]
    previous = state
    state = review(client, state, source_id, label="Unité Voirie et services techniques")
    assert next(item["decision"] for item in state["items"] if item["id"] == dependent["id"]) == "pending"
    assert any(item["decision"] == "confirmed" and item["id"] != source_id for item in state["items"])
    assert client.post(BASE + "/publish", json={"revision": previous["revision"]}).json()["code"] == "stale_revision"


def test_web_research_does_not_replace_a_message_while_it_runs(enrollment):
    client, _, service = enrollment
    state = post(client, "/messages", client.get(BASE).json(), text="Keravel-sur-Rive")
    ready, release = Event(), Event()
    original = service._research_sources

    def delayed(commune):
        ready.set()
        assert release.wait(5)
        return original(commune)

    service._research_sources = delayed
    with ThreadPoolExecutor(max_workers=1) as pool:
        request = pool.submit(client.post, BASE + "/research", json={"revision": state["revision"]})
        assert ready.wait(5)
        try:
            state = post(client, "/messages", state, text="Commencer par Travaux.")
        finally:
            release.set()
        latest = request.result(timeout=5).json()
    assert latest["research"] == "ready"
    assert latest["revision"] > state["revision"]
    assert {"role": "user", "text": "Commencer par Travaux."} in latest["messages"]


def test_late_public_conflict_preserves_the_parent_and_requires_a_new_review(enrollment, monkeypatch):
    client, _, service = enrollment
    state = post(client, "/draft", interview(client))
    for row in state["items"]:
        state = review(client, state, row["id"])
    assert client.post(BASE + "/publish", json={"revision": state["revision"]}).json()["code"] == "invalid_state"
    initial = next(row for row in state["items"] if row["label"] == "Voirie")
    state = review(client, state, initial["id"], label="Service de la voirie")
    monkeypatch.setattr(service, "_research_sources", lambda _commune: [{
        "id": "official-voirie", "kind": "web", "title": "Rattachements municipaux",
        "excerpt": "La Voirie dépend de la Direction technique.",
    }])
    revised = post(client, "/research", state)
    voirie = next(row for row in revised["items"] if row["id"] == initial["id"])
    assert voirie["parent_id"] == initial["parent_id"]
    assert voirie["label"] == "Service de la voirie"
    assert voirie["decision"] == "pending" and voirie["new_evidence"]
    assert "official-voirie" in voirie["source_ids"]
    stale = client.patch(BASE + "/items/" + voirie["id"], json={
        "revision": state["revision"], "decision": "confirmed",
    })
    assert stale.status_code == 409
    assert stale.json()["code"] == "stale_revision"
    assert client.get(BASE).json() == revised


def test_fictitious_session_rejects_another_actor(enrollment):
    client, _, _ = enrollment
    interview(client)
    response = client.get(BASE, headers={"actor": "another-user"})
    assert response.json()["code"] == "forbidden"


def test_confirming_a_new_parent_rejects_cycles(enrollment):
    client, _, _ = enrollment
    state = post(client, "/draft", interview(client))
    voirie = next(item for item in state["items"] if item["label"] == "Voirie")
    dgs = next(item for item in state["items"] if item["label"] == "DGS")
    root = next(item for item in state["items"] if item["label"].startswith("Mairie de"))
    rejected = client.patch(BASE + "/items/" + dgs["id"], json={"revision": state["revision"], "decision": "confirmed", "parent_id": voirie["id"]})
    assert rejected.json()["code"] == "invalid_input"
    changed = review(client, state, voirie["id"], parent_id=root["id"])
    item = next(item for item in changed["items"] if item["id"] == voirie["id"])
    assert item["parent_id"] == root["id"] and item["dependencies"] == [root["id"]]


def test_rebuilding_same_evidence_preserves_the_human_correction(enrollment):
    client, _, _ = enrollment
    state = post(client, "/draft", interview(client))
    voirie = next(item for item in state["items"] if item["label"] == "Voirie")
    confirmed = review(client, state, voirie["id"], label="Service de la voirie")
    rebuilt = post(client, "/draft", confirmed)
    choice = next(item for item in rebuilt["items"] if item["id"] == voirie["id"])
    assert choice["label"] == "Service de la voirie" and choice["decision"] == "confirmed"


def test_rebuilding_with_conflicting_sources_keeps_the_reviewed_hierarchy_acyclic(enrollment):
    client, _, _ = enrollment
    state = post(client, "/research", interview(client))
    state = post(client, "/messages", state, text="Le Service des espaces verts dépend de la Direction des interventions.")
    state = post(client, "/draft", state)
    by_label = {item["label"]: item for item in state["items"]}
    service = by_label["Service des espaces verts"]
    direction = by_label["DGS"]
    state = review(client, state, service["parent_id"])
    state = review(client, state, direction["id"], parent_id=service["id"])
    state = post(client, "/messages", state, text="Le Service des espaces verts dépend de la DGS.")
    state = post(client, "/draft", state)

    by_id = {item["id"]: item for item in state["items"]}
    assert by_id[direction["id"]]["parent_id"] == service["id"]
    assert by_id[service["id"]]["parent_id"] == service["parent_id"]
    assert by_id[service["id"]]["decision"] == "pending"
    assert by_id[service["id"]]["new_evidence"] is True


def test_table_relations_preserve_workbook_source_locators():
    from travaux.enrollment_outline import relations

    workbook_text = "[ORG, ligne 1] Service | Responsable\n[ORG, ligne 2] Voirie | DGS\n[Autre, ligne 1] Poste | Parent\n[Autre, ligne 2] Accueil | Mairie"
    results = relations([{"kind": "document", "id": "doc:x", "excerpt": workbook_text}])
    assert results["voirie"]["preferred"] == "DGS" and results["voirie"]["options"]["DGS"] == ["doc:x"]
    assert results["accueil"]["preferred"] == "Mairie"


@pytest.mark.parametrize("opening", [
    "La commune à configurer est Montdes-Aulnes. C’est une commune fictive, sans code INSEE ni site officiel.",
    "Montdes-Aulnes, commune fictive sans code INSEE ni site officiel.",
])
def test_private_enrollment_is_scoped_to_active_administrators_and_their_own_draft(tmp_path, monkeypatch, opening):
    from travaux import enrollment_sources
    from travaux.auth import SessionStore
    from travaux.identity import IdentityStore
    from travaux.municipal_enrollment import MessageInput, MunicipalEnrollment, RevisionInput

    settings = Settings(mode="staging", db_path=tmp_path / "private.sqlite", tenant_id="town", auth_mode="oidc",
                        allowed_hosts=("mandat.example",), public_origin="https://mandat.example")
    repo = Repository(settings.db_path)
    store = repo.identity_store = IdentityStore(repo, "town", SessionStore(settings.db_path))
    GovernanceService(repo, "town", settings)
    service = MunicipalEnrollment(repo, settings)
    for label, role in [("creator", "admin"), ("other", "admin"), ("reader", "reader")]:
        member = store.provision("https://id.example", label, label, role, active=True)
        if label == "reader":
            actor_id = member["actor_id"]
            with pytest.raises(DomainError, match="réservé"):
                # The service rechecks the persisted role even if a caller claims admin.
                service.get({"tenant_id": "town", "actor_id": actor_id, "role": "admin"})
    creator = {"tenant_id": "town", "actor_id": store.actor_id("https://id.example", "creator"), "role": "admin"}
    other = {"tenant_id": "town", "actor_id": store.actor_id("https://id.example", "other"), "role": "admin"}
    calls = []

    def public_lookup(query):
        calls.append(query)
        return [] if len(calls) == 1 else [{"name": "Commune fictive", "code": "05001"}]

    monkeypatch.setattr(enrollment_sources, "lookup_communes", public_lookup)
    monkeypatch.setattr(enrollment_sources, "research_commune", lambda _commune: [{
        "id": "geo:05001", "kind": "web", "title": "Commune fictive", "excerpt": "Code INSEE 05001",
    }])
    entered = "Saint-Clair"
    state = service.message(creator, MessageInput(
        revision=0, text=f"La commune est {entered}. La DGS coordonne l’enrôlement.",
    ))
    assert state["research"] == "unavailable"
    state = service.message(creator, MessageInput(revision=state["revision"], text="Réponse interne de la collectivité"))
    state = service.research(creator, RevisionInput(revision=state["revision"]))
    assert calls == [entered, entered]
    assert state["commune"]["code"] == "05001" and state["research"] == "ready"
    assert {"role": "user", "text": "Réponse interne de la collectivité"} in state["messages"]
    assert service.get(other)["revision"] == 0
    briefing = (
        opening + "\n"
        "Le Service Culture dépend de la Direction générale des services. "
        "Les Finances rendent un avis sur le budget de la fête."
    )
    fictitious = service.message(other, MessageInput(revision=0, text=briefing))
    assert fictitious["commune"]["name"] == "Montdes-Aulnes"
    assert fictitious["research"] == "unavailable"
    assert any("Le Service Culture dépend" in item["excerpt"] for item in fictitious["sources"])
    fictitious = service.research(other, RevisionInput(revision=fictitious["revision"]))
    assert fictitious["commune"]["code"] is None
    assert calls == [entered, entered]
    with pytest.raises(DomainError, match="réservé"):
        service.get({**creator, "tenant_id": "elsewhere"})
    repo.close()


def test_shared_public_demo_cannot_start_an_enrollment(tmp_path):
    from travaux.municipal_enrollment import MunicipalEnrollment

    settings = Settings(mode="public_demo", db_path=tmp_path / "public.sqlite", tenant_id="tour",
                        allowed_hosts=("mandat.example",), public_origin="https://mandat.example")
    repo = Repository(settings.db_path)
    service = MunicipalEnrollment(repo, settings)
    with pytest.raises(DomainError, match="réservé"):
        service.get({"tenant_id": "tour", "actor_id": "responsable-demo", "role": "admin"})
    repo.close()
