from contextlib import ExitStack

import pytest
from fastapi import FastAPI
from fastapi.testclient import TestClient

from travaux.repository import Repository
from travaux.workflow_engine import WorkflowEngineRepository
from travaux.workflow_routes import register_workflow_routes


TENANT = "commune-fictive"
SERVICE = "voirie"
ACTORS = {"instruction": "agent-instruction", "dgs": "responsable-dgs", "correction": "agent-correction"}


def bound_actor(role):
    def actor():
        return {"actor_id": ACTORS[role], "tenant_id": TENANT, "name": ACTORS[role]}

    return actor


@pytest.fixture
def clients(tmp_path):
    repo = Repository(tmp_path / "circuit-fictif.sqlite3")
    workflow_repo = WorkflowEngineRepository(repo)
    try:
        with ExitStack() as stack:
            actors = {}
            for role in ACTORS:
                app = FastAPI()
                register_workflow_routes(app, repo, TENANT, bound_actor(role), workflow_repo)
                actors[role] = stack.enter_context(TestClient(app))
            yield actors
    finally:
        repo.close()


def create_definition(client):
    task_roles = {"instruction": "instruction", "visa": "dgs", "correction": "correction", "visa_final": "dgs"}
    nodes = [{"id": "debut", "type": "startEvent", "name": "Début"}]
    nodes.extend({"id": node, "type": "userTask", "name": node, "role": role, "commission": SERVICE}
                 for node, role in task_roles.items())
    nodes.extend([{"id": "decision", "type": "exclusiveGateway"}, {"id": "fin", "type": "endEvent"}])
    edges = [
        {"sourceRef": "debut", "targetRef": "instruction"},
        {"sourceRef": "instruction", "targetRef": "visa"},
        {"sourceRef": "visa", "targetRef": "decision"},
        {"sourceRef": "decision", "targetRef": "correction", "condition": "decision == 'request_info'"},
        {"sourceRef": "decision", "targetRef": "fin", "condition": "decision == 'approve'"},
        {"sourceRef": "correction", "targetRef": "visa_final"},
        {"sourceRef": "visa_final", "targetRef": "fin"},
    ]
    response = client.post("/api/v1/workflows/definitions", json={
        "key": "visa-voirie-fictif", "name": "Circuit fictif de voirie", "category": SERVICE,
        "bpmn_json": {"nodes": nodes, "edges": edges},
    })
    assert response.status_code == 200, response.text
    return response.json()["id"]


def open_instance(client, definition_id, key):
    response = client.post("/api/v1/workflows/instances", json={
        "definition_id": definition_id, "business_key": key, "title": "Dossier fictif de voirie",
    })
    assert response.status_code == 200, response.text
    return response.json()


def inbox(client, role=None):
    params = {"commission": SERVICE, **({"role": role} if role else {})}
    response = client.get("/api/v1/workflows/tasks/inbox", params=params)
    assert response.status_code == 200, response.text
    return response.json()


def complete(client, instance, role, node, form):
    task, = [entry for entry in inbox(client, role) if entry["instance_id"] == instance["id"]]
    assert task["node_id"] == node
    assert task["assigned_role"] == role
    token_url = f"/api/v1/workflows/tasks/{task['id']}"
    response = client.post(f"{token_url}/claim")
    assert response.status_code == 200, response.text
    assert response.json()["assigned_user_id"] == ACTORS[role]
    response = client.post(f"{token_url}/complete", json={"form_data": form})
    assert response.status_code == 200, response.text
    return response.json(), task


def test_fictional_handoff_keeps_form_and_audits_motivated_return(clients):
    definition_id = create_definition(clients["instruction"])
    initial = open_instance(clients["instruction"], definition_id, "VOIRIE-FICTIF-01")
    schema = {"type": "object", "title": "Visa fictif de voirie", "properties": {"decision": {"type": "string"}}}
    saved_form = clients["dgs"].put(f"/api/v1/workflows/definitions/{definition_id}/form/visa", json={"schema": schema})
    assert saved_form.status_code == 200, saved_form.text

    motif = "Plan de circulation manquant"
    forms = [
        ("instruction", "instruction", {"observation": "Contrôle du dossier fictif terminé"}),
        ("dgs", "visa", {"decision": "request_info", "comment": motif}),
        ("correction", "correction", {"correction": "Plan fictif joint et vérifié"}),
        ("dgs", "visa_final", {"decision": "approve"}),
    ]
    instance = initial
    seen = []
    for role, node, form in forms:
        instance, task = complete(clients[role], instance, role, node, form)
        seen.append(task)
    assert instance["state"] == "completed"
    assert not [token for token in instance["tokens"] if token["state"] == "active"]

    response = clients["dgs"].get(f"/api/v1/workflows/instances/{instance['id']}/audit")
    assert response.status_code == 200, response.text
    log = response.json()
    human_events = [event for event in log if event["action"] == "token_consumed" and event["actor_id"] in ACTORS.values()]
    assert [(event["actor_id"], event["node_id"], event["variables_diff"]) for event in human_events] == [
        (ACTORS[role], node, form) for role, node, form in forms
    ]
    assert all(len(event["sha256_hash"]) == 64 for event in human_events)

    assert [task.get("definition_id") for task in seen] == [definition_id] * len(forms)
    visa = next(task for task in seen if task["node_id"] == "visa")
    returned_form = clients["dgs"].get(f"/api/v1/workflows/definitions/{visa['definition_id']}/form/{visa['node_id']}")
    assert returned_form.status_code == 200
    assert returned_form.json()["schema"] == schema


def test_service_inbox_can_filter_each_fictional_role(clients):
    definition_id = create_definition(clients["instruction"])
    first = open_instance(clients["instruction"], definition_id, "VOIRIE-FICTIF-01")
    complete(clients["instruction"], first, "instruction", "instruction", {})
    second = open_instance(clients["instruction"], definition_id, "VOIRIE-FICTIF-02")
    assert {task["instance_id"] for task in inbox(clients["dgs"])} == {first["id"], second["id"]}
    assert {task["instance_id"] for task in inbox(clients["dgs"], "dgs")} == {first["id"]}
    assert {task["instance_id"] for task in inbox(clients["instruction"], "instruction")} == {second["id"]}
