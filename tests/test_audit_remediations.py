"""Regression suite covering audit remediations across Lots 1-4."""

from __future__ import annotations

import json
from datetime import datetime, timedelta, timezone

import pytest
from fastapi.testclient import TestClient
from pydantic import ValidationError

from travaux.api import ProjectInput, create_app
from travaux.commissions import COMMISSION_1_ID, COMMISSION_2_ID
from travaux.config import Settings
from travaux.connector_routes import generate_magic_token
from travaux.governance import GovernanceService
from travaux.municipal_enrollment import MessageInput, MunicipalEnrollment, ReviewInput, RevisionInput
from travaux.organization_modules import CORE_LOCKED_KEYS, OrganizationModulesRepository
from travaux.repository import Repository
from travaux.workflow_engine import BpmnXmlBuilder, WorkflowEngineRepository
from travaux.workflow_graph_validator import WorkflowGraphValidator
from travaux.workflow_prompt import PromptToBpmnEngine
from travaux.workflow_templates import MUNICIPAL_TEMPLATES
from travaux.workflow_token_machine import TokenEngine


def _csrf() -> dict[str, str]:
    return {"X-Requested-With": "Travaux", "Origin": "https://testserver"}


def _provision(app, subject: str, commission_id: str | None, *, role: str = "editor"):
    member = app.state.identities.provision("https://identity.example", subject, subject, role)
    token = app.state.sessions.issue(member["actor_id"], app.state.settings.tenant_id)
    if commission_id:
        app.state.commissions.set_member_commission_role(
            app.state.settings.tenant_id, commission_id, member["actor_id"], role, updated_by="setup"
        )
    return member, token


def test_non_ccas_admin_imports_and_geo_exclude_ccas_while_keeping_unassigned(tmp_path):
    settings = Settings(
        mode="staging",
        auth_mode="oidc",
        db_path=tmp_path / "isolation.sqlite3",
        tenant_id="town-iso",
        public_origin="https://testserver",
        allowed_hosts=("testserver",),
    )
    app = create_app(settings)
    with TestClient(app, base_url="https://testserver") as client:
        _, token_admin = _provision(app, "org-admin", COMMISSION_1_ID, role="admin")
        _, token_ccas = _provision(app, "ccas-editor", COMMISSION_2_ID, role="editor")

        # Commission 2 creates a restricted CCAS project and GeoFeature
        client.cookies.set("travaux_session", token_ccas)
        res_ccas = client.post(
            "/api/v1/projects",
            headers=_csrf(),
            json={
                "reference": "CCAS-ISO-01",
                "name": "Aide confidentielle",
                "commission_id": COMMISSION_2_ID,
                "specialization": "action_sociale",
                "visibility": "restricted",
            },
        )
        assert res_ccas.status_code == 201, res_ccas.text
        ccas_id = res_ccas.json()["id"]
        res_ccas_geo = client.post(
            f"/api/v1/projects/{ccas_id}/geo",
            headers=_csrf(),
            json={"feature_type": "parcelle", "name": "Site CCAS secret", "longitude": -4.4, "latitude": 48.3},
        )
        assert res_ccas_geo.status_code == 200, res_ccas_geo.text

        # Non-CCAS admin creates a Commission 1 project & geo feature
        client.cookies.set("travaux_session", token_admin)
        res_std = client.post(
            "/api/v1/projects",
            headers=_csrf(),
            json={
                "reference": "FIN-ISO-01",
                "name": "Budget équipements",
                "commission_id": COMMISSION_1_ID,
                "specialization": "finances",
                "visibility": "standard",
            },
        )
        assert res_std.status_code == 201, res_std.text
        std_id = res_std.json()["id"]
        res_std_geo = client.post(
            f"/api/v1/projects/{std_id}/geo",
            headers=_csrf(),
            json={"feature_type": "parcelle", "name": "Hôtel de Ville", "longitude": -4.3, "latitude": 48.3},
        )
        assert res_std_geo.status_code == 200, res_std_geo.text

        ccas_source = app.state.repo.ingest_source(
            "town-iso",
            "ccas-ext-1",
            "Courriel confidentiel CCAS",
            "Contenu strictement réservé",
            project_ref="CCAS-ISO-01",
        )
        unassigned_source = app.state.repo.ingest_source(
            "town-iso",
            "unassigned-ext-1",
            "Courriel non rattaché",
            "Demande générale citoyen",
        )

        # Verify imports view filters out CCAS source while retaining unassigned sources
        imports_res = client.get("/api/v1/imports", headers=_csrf())
        assert imports_res.status_code == 200
        import_ids = {item["id"] for item in imports_res.json()["sources"]}
        assert unassigned_source["id"] in import_ids
        assert ccas_source["id"] not in import_ids

        # Verify geo features exclude CCAS features for non-CCAS admin
        geo_res = client.get("/api/v1/geo/features", headers=_csrf())
        assert geo_res.status_code == 200
        feature_names = {f["properties"]["name"] for f in geo_res.json()["features"]}
        assert "Hôtel de Ville" in feature_names
        assert "Site CCAS secret" not in feature_names


def test_project_input_visibility_normalization_and_validation():
    assert ProjectInput(reference="REF-1", name="Projet standard").visibility == "standard"
    assert ProjectInput(reference="REF-2", name="Projet legacy", visibility="public").visibility == "standard"
    assert ProjectInput(reference="REF-3", name="Projet restreint", visibility="restricted").visibility == "restricted"
    with pytest.raises(ValidationError):
        ProjectInput(reference="REF-4", name="Projet invalide", visibility="secret")


def test_quick_sign_domain_separation_and_unissued_token_rejected(tmp_path, monkeypatch):
    monkeypatch.setenv("TRAVAUX_MAGIC_LINK_SECRET", "audit-magic-secret")
    app = create_app(Settings(db_path=tmp_path / "qs.sqlite3", tenant_id="town-qs"))
    with TestClient(app, base_url="https://testserver") as client:
        suivi_res = client.get("/api/v1/public/suivi/demo-token")
        assert suivi_res.status_code == 200
        suivi_token = suivi_res.json()["token"]

        # Token with purpose="public_suivi" cannot access quick-sign
        bad_qs = client.get(f"/api/v1/validation/quick-sign/{suivi_token}")
        assert bad_qs.status_code == 403

        # Syntactically valid quick_sign signature without a stored DB row is rejected
        forged_unissued = generate_magic_token("ARR-2026-019", "town-qs", b"audit-magic-secret", purpose="quick_sign")
        res_unissued = client.get(f"/api/v1/validation/quick-sign/{forged_unissued}")
        assert res_unissued.status_code in {403, 404}


def test_sugiyama_layout_converges_on_cyclic_urbanisme_ads():
    ads = next(t for t in MUNICIPAL_TEMPLATES if t["key"] == "urbanisme_ads")
    layout_nodes, layout_edges = PromptToBpmnEngine.compute_sugiyama_layout(ads["nodes"], ads["edges"])
    assert len(layout_nodes) == len(ads["nodes"])
    assert len(layout_edges) == len(ads["edges"])
    for node in layout_nodes:
        assert node["x"] > 0 and node["y"] > 0


def test_workflow_graph_validator_dead_ends_gateway_cycles_and_human_loops():
    ads = next(t for t in MUNICIPAL_TEMPLATES if t["key"] == "urbanisme_ads")
    ok, errs = WorkflowGraphValidator.validate(ads["nodes"], ads["edges"])
    assert ok is True and errs == []

    dead_end_nodes = [
        {"id": "s", "type": "startEvent"},
        {"id": "t1", "type": "userTask"},
        {"id": "e", "type": "endEvent"},
    ]
    dead_end_edges = [
        {"id": "f1", "sourceRef": "s", "targetRef": "t1"},
    ]
    ok_dead, errs_dead = WorkflowGraphValidator.validate(dead_end_nodes, dead_end_edges)
    assert ok_dead is False
    assert any("EndEvent" in msg or "Impasse" in msg for msg in errs_dead)

    gw_cycle_nodes = [
        {"id": "s", "type": "startEvent"},
        {"id": "g1", "type": "exclusiveGateway"},
        {"id": "g2", "type": "exclusiveGateway"},
        {"id": "e", "type": "endEvent"},
    ]
    gw_cycle_edges = [
        {"id": "f1", "sourceRef": "s", "targetRef": "g1"},
        {"id": "f2", "sourceRef": "g1", "targetRef": "g2"},
        {"id": "f3", "sourceRef": "g2", "targetRef": "g1"},
        {"id": "f4", "sourceRef": "g2", "targetRef": "e"},
    ]
    ok_gw, errs_gw = WorkflowGraphValidator.validate(gw_cycle_nodes, gw_cycle_edges)
    assert ok_gw is False
    assert any("Boucle infinie" in msg for msg in errs_gw)


def test_token_engine_conditions_inclusive_parallel_versioning_terminate_and_sla(tmp_path):
    repo = Repository(tmp_path / "wf.sqlite3")
    wf = WorkflowEngineRepository(repo)
    engine = TokenEngine(wf)
    tenant = "mairie-test"

    # 1. <= and >= condition boundaries
    assert engine._evaluate_condition("montant_ht <= 40000", {"montant_ht": 40000}) is True
    assert engine._evaluate_condition("montant_ht >= 40000", {"montant_ht": 40000}) is True
    assert engine._evaluate_condition("montant_ht <= 39999", {"montant_ht": 40000}) is False

    # 2. inclusiveGateway OR-split + OR-join
    or_nodes = [
        {"id": "s", "type": "startEvent", "name": "Départ"},
        {"id": "or_split", "type": "inclusiveGateway", "name": "Choix services"},
        {"id": "t_voirie", "type": "userTask", "name": "Avis Voirie", "role": "voirie"},
        {"id": "t_fin", "type": "userTask", "name": "Avis Finances", "role": "finances"},
        {"id": "or_join", "type": "inclusiveGateway", "name": "Regroupement"},
        {"id": "e", "type": "endEvent", "name": "Clôture"},
    ]
    or_edges = [
        {"id": "e1", "sourceRef": "s", "targetRef": "or_split"},
        {"id": "e2", "sourceRef": "or_split", "targetRef": "t_voirie", "condition": "need_voirie == True"},
        {"id": "e3", "sourceRef": "or_split", "targetRef": "t_fin", "condition": "need_fin == True"},
        {"id": "e4", "sourceRef": "t_voirie", "targetRef": "or_join"},
        {"id": "e5", "sourceRef": "t_fin", "targetRef": "or_join"},
        {"id": "e6", "sourceRef": "or_join", "targetRef": "e"},
    ]
    or_def = wf.create_definition(
        tenant_id=tenant,
        key="or_test",
        name="Test OR",
        category="general",
        bpmn_xml=BpmnXmlBuilder.to_xml("or_test", "Test OR", or_nodes, or_edges),
        bpmn_json={"nodes": or_nodes, "edges": or_edges},
    )
    inst_or = engine.start_instance(
        tenant, or_def["id"], "OR-1", "Dossier OR", "u1", "Agent", {"need_voirie": True, "need_fin": True}
    )
    open_or = [t for t in inst_or["tokens"] if t["state"] == "active"]
    assert {t["node_id"] for t in open_or} == {"t_voirie", "t_fin"}

    # Complete first branch -> waits at OR-join, stays running
    mid_or = engine.advance_user_task(open_or[0]["id"], "agent1", {"ok1": True}, tenant_id=tenant)
    assert mid_or["state"] == "running"
    assert any(t["node_id"] == open_or[1]["node_id"] and t["state"] == "active" for t in mid_or["tokens"])

    # Complete second branch -> completes
    done_or = engine.advance_user_task(open_or[1]["id"], "agent2", {"ok2": True}, tenant_id=tenant)
    assert done_or["state"] == "completed"

    # 3. Parallel split hitting first endEvent does NOT terminate active sibling branch
    par_nodes = [
        {"id": "s", "type": "startEvent", "name": "Départ"},
        {"id": "p_split", "type": "parallelGateway", "name": "Parallèle"},
        {"id": "t_a", "type": "userTask", "name": "Branche A", "role": "a"},
        {"id": "t_b", "type": "userTask", "name": "Branche B", "role": "b"},
        {"id": "e_a", "type": "endEvent", "name": "Fin A"},
        {"id": "e_b", "type": "endEvent", "name": "Fin B"},
    ]
    par_edges = [
        {"id": "p1", "sourceRef": "s", "targetRef": "p_split"},
        {"id": "p2", "sourceRef": "p_split", "targetRef": "t_a"},
        {"id": "p3", "sourceRef": "p_split", "targetRef": "t_b"},
        {"id": "p4", "sourceRef": "t_a", "targetRef": "e_a"},
        {"id": "p5", "sourceRef": "t_b", "targetRef": "e_b"},
    ]
    par_def = wf.create_definition(
        tenant_id=tenant,
        key="par_end",
        name="Test Par End",
        category="general",
        bpmn_xml=BpmnXmlBuilder.to_xml("par_end", "Test Par End", par_nodes, par_edges),
        bpmn_json={"nodes": par_nodes, "edges": par_edges},
    )
    inst_par = engine.start_instance(tenant, par_def["id"], "PAR-1", "Dossier Parallèle", "u1", "Agent")
    tok_a = next(t for t in inst_par["tokens"] if t["node_id"] == "t_a")
    tok_b = next(t for t in inst_par["tokens"] if t["node_id"] == "t_b")
    mid_par = engine.advance_user_task(tok_a["id"], "agentA", {}, tenant_id=tenant)
    assert mid_par["state"] == "running"
    done_par = engine.advance_user_task(tok_b["id"], "agentB", {}, tenant_id=tenant)
    assert done_par["state"] == "completed"

    # 4. Version-pinned instance continues on v1 even after v2 publish, plus terminate + SLA escalation
    v1_nodes = [
        {"id": "s", "type": "startEvent", "name": "Départ"},
        {"id": "t1", "type": "userTask", "name": "Tâche v1 step 1", "role": "agent"},
        {"id": "t2_v1", "type": "userTask", "name": "Tâche v1 step 2", "role": "chef"},
        {"id": "e", "type": "endEvent", "name": "Fin"},
    ]
    v1_edges = [
        {"id": "f1", "sourceRef": "s", "targetRef": "t1"},
        {"id": "f2", "sourceRef": "t1", "targetRef": "t2_v1"},
        {"id": "f3", "sourceRef": "t2_v1", "targetRef": "e"},
    ]
    ver_def = wf.create_definition(
        tenant_id=tenant,
        key="ver_pin",
        name="Versioning Pin",
        category="general",
        bpmn_xml=BpmnXmlBuilder.to_xml("ver_pin", "Versioning Pin", v1_nodes, v1_edges),
        bpmn_json={"nodes": v1_nodes, "edges": v1_edges},
    )
    inst_v1 = engine.start_instance(tenant, ver_def["id"], "VER-1", "Instance v1", "u1", "Agent")
    tok_v1_step1 = next(t for t in inst_v1["tokens"] if t["node_id"] == "t1")

    # Publish v2 routing t1 -> t2_v2
    v2_nodes = [
        {"id": "s", "type": "startEvent", "name": "Départ"},
        {"id": "t1", "type": "userTask", "name": "Tâche v2 step 1", "role": "agent"},
        {"id": "t2_v2", "type": "userTask", "name": "Tâche v2 différente", "role": "maire"},
        {"id": "e", "type": "endEvent", "name": "Fin"},
    ]
    v2_edges = [
        {"id": "f1", "sourceRef": "s", "targetRef": "t1"},
        {"id": "f2", "sourceRef": "t1", "targetRef": "t2_v2"},
        {"id": "f3", "sourceRef": "t2_v2", "targetRef": "e"},
    ]
    wf.publish_new_version(
        ver_def["id"],
        bpmn_xml=BpmnXmlBuilder.to_xml("ver_pin", "Versioning Pin", v2_nodes, v2_edges),
        bpmn_json={"nodes": v2_nodes, "edges": v2_edges},
        tenant_id=tenant,
    )

    progressed_v1 = engine.advance_user_task(tok_v1_step1["id"], "agent1", {}, tenant_id=tenant)
    assert progressed_v1["current_step_id"] == "t2_v1"

    # Claim token by agent1 then backdate SLA timer and escalate -> assigned_user_id must become None
    tok_v1_step2 = next(t for t in progressed_v1["tokens"] if t["node_id"] == "t2_v1")
    wf.claim_token(tok_v1_step2["id"], "agent1", tenant_id=tenant)
    past = (datetime.now(timezone.utc) - timedelta(hours=2)).isoformat()
    with repo._lock:
        repo._db.execute("UPDATE workflow_timers SET trigger_at = ? WHERE token_id = ?", (past, tok_v1_step2["id"]))
        repo._db.commit()
    escalated = engine.run_sla_escalations(tenant)
    assert len(escalated) == 1
    escalated_tok = wf.get_token(tok_v1_step2["id"], tenant_id=tenant)
    assert escalated_tok["assigned_role"] == "dgs"
    assert escalated_tok["assigned_user_id"] is None

    # Terminating cancels open tokens & timers and hides task from inbox
    wf.update_instance_state(inst_v1["id"], state="terminated", tenant_id=tenant)
    inbox_ids = {t["id"] for t in wf.list_inbox_tasks(tenant)}
    assert tok_v1_step2["id"] not in inbox_ids
    repo.close()


def test_review_candidate_persists_reason_in_event(tmp_path):
    repo = Repository(tmp_path / "reason.sqlite3")
    proj = repo.create_project("town", "REF-REASON", "Chantier motif")
    src = repo.ingest_source(
        "town", "mail-reason", "Devis", "Livraison prévue le 25 novembre 2026.", project_ref="REF-REASON"
    )
    cand = repo.add_candidate(
        "town", proj["id"], src["id"], "delivery_date", "2026-11-25", kind="date", quote="25 novembre 2026"
    )
    repo.review_candidate("town", cand["id"], "reject", actor_id="alice", reason="Devis annulé par l’entreprise")
    with repo._lock:
        rows = repo._db.execute(
            "SELECT event_type, payload FROM events WHERE tenant_id=? AND project_id=?",
            ("town", proj["id"]),
        ).fetchall()
    rejected_events = [json.loads(r["payload"]) for r in rows if r["event_type"] == "candidate.rejected"]
    assert rejected_events and rejected_events[-1]["reason"] == "Devis annulé par l’entreprise"
    repo.close()


def test_municipal_enrollment_materializes_missing_module_row_and_reopens(tmp_path):
    settings = Settings(db_path=tmp_path / "enroll.sqlite3", tenant_id="town-new")
    repo = Repository(settings.db_path)
    GovernanceService(repo, settings.tenant_id, settings)
    modules_repo = OrganizationModulesRepository(repo)
    # Remove any pre-existing row so we specifically verify missing-row creation during publish
    with repo._lock:
        repo._db.execute("DELETE FROM organization_module_configs WHERE tenant_id=?", ("town-new",))
        repo._db.commit()

    service = MunicipalEnrollment(repo, settings)
    caller = {"actor_id": "responsable-demo", "tenant_id": "town-new", "role": "admin"}

    state = service.get(caller)
    state = service.message(caller, MessageInput(revision=state["revision"], text="Keravel-sur-Rive"))
    state = service.message(caller, MessageInput(revision=state["revision"], text="Les travaux et la voirie en premier."))
    state = service.message(caller, MessageInput(revision=state["revision"], text="La Voirie dépend de la DGS."))
    state = service.message(caller, MessageInput(revision=state["revision"], text="La direction technique instruit."))
    state = service.message(caller, MessageInput(revision=state["revision"], text="Réserver la voirie au service."))
    state = service.research(caller, RevisionInput(revision=state["revision"]))
    state = service.draft(caller, RevisionInput(revision=state["revision"]))

    for item in list(state["items"]):
        state = service.review(caller, item["id"], ReviewInput(revision=state["revision"], decision="confirmed"))

    published = service.publish(caller, RevisionInput(revision=state["revision"]))
    assert published["stage"] == "published"

    with repo._lock:
        row = repo._db.execute(
            "SELECT enabled_modules_json, name FROM organization_module_configs WHERE tenant_id=?",
            ("town-new",),
        ).fetchone()
    assert row is not None
    enabled = set(json.loads(row["enabled_modules_json"]))
    assert CORE_LOCKED_KEYS.issubset(enabled)
    assert "travaux_terrain" in enabled
    assert row["name"] == "Keravel-sur-Rive"

    reopened = service.reopen(caller, RevisionInput(revision=published["revision"]))
    assert reopened["stage"] == "review"
    assert modules_repo.get_or_create_default("town-new")["tenant_id"] == "town-new"
    repo.close()
