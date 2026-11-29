import re

from fastapi.testclient import TestClient

from travaux.api import create_app
from travaux.config import Settings


def test_public_mandat_builds_a_fictional_municipality_in_its_own_database(tmp_path):
    origin = "https://mandat-ia.com"
    settings = Settings(
        mode="public_demo",
        tenant_id="public-demo-mandat-ia",
        db_path=tmp_path / "mandat.sqlite3",
        public_origin=origin,
        allowed_hosts=("mandat-ia.com",),
    )
    with TestClient(create_app(settings), base_url=origin) as client:
        responses = [
            client.get(path) for path in (
                "/api/v1/organization",
                "/api/v1/organizations/current/modules",
                "/api/v1/mail",
                "/api/v1/municipal/directory",
                "/api/v1/municipal/organigram/topology",
                "/api/v1/council-sessions",
                "/api/v1/council-sessions/CS-2026-11-26",
                "/api/v1/workflows/templates",
                "/api/v1/workflows/definitions",
                "/api/v1/workflows/instances",
                "/api/v1/instances/specialized",
                "/api/v1/audit/entries",
            )
        ]
        assert all(response.is_success for response in responses), [
            (str(response.request.url), response.status_code) for response in responses if not response.is_success
        ]
        data = "\n".join(response.text for response in responses)
        assert "Keravel-sur-Rive" in data
        assert "Camille Rivel" in data
        assert "Nora Delvaux" in data
        assert "Port des Roseaux" in data
        assert not re.search(
            r"Plougastel|Dominique Cap|Laurence Bernard|Tinduff|29189|Ty.Ar.Braz|"
            r"Auberlac|Brest Métropole|Armor Climatisation|Avel Vor",
            data,
            re.I,
        )
        assert not re.search(r"@[\w.-]+\.(?:fr|bzh)\b|02 98 37 57", data, re.I)
        projects = client.get("/api/v1/projects").json()
        assert len(projects) == 9
        assert sum(item["commission_id"] == "commission-3" for item in projects) == 6
        parvis = next(project for project in projects if project["reference"] == "TRV-2026-014")
        dossier = client.get(f"/api/v1/projects/{parvis['id']}").json()
        bootstrap = client.get("/api/v1/bootstrap").json()
        assert not bootstrap["permissions"]["workspace"]["write"]
        assert not bootstrap["access"]["project_create"]
        assert not dossier["can_edit"]
        assert not bootstrap["access"]["workbook_import"]
        blocked = client.post("/api/v1/projects", headers={"X-Requested-With": "Travaux"})
        assert blocked.status_code == 403
        action = next(item for item in dossier["actions"] if item["field"] == "action.cheminement_pieton")
        assert action["status"] == "accepted"
        assert action["value"] == {
            "title": "Valider le cheminement piéton",
            "assignee": "Mila Nérac",
            "start_date": "2026-11-24",
            "due_date": "2026-11-27",
        }
        assert action["source_id"]
        assert action["evidence"][0]["quote"].startswith("Action : Valider le cheminement piéton")
        for suffix in ("dossier-elus.pdf", "deliberations-summary"):
            response = client.get(f"/api/v1/council-sessions/CS-2026-11-26/{suffix}")
            assert response.status_code == 403


def test_mandat_parvis_links_the_original_plan_schedule_visit_and_reserve_after_restart(tmp_path):
    origin = "https://mandat-ia.com"
    settings = Settings(
        mode="public_demo", tenant_id="public-demo-mandat-ia",
        db_path=tmp_path / "mandat-story.sqlite3", public_origin=origin,
        allowed_hosts=("mandat-ia.com",),
    )
    snapshots = []
    for _ in range(2):
        with TestClient(create_app(settings), base_url=origin) as client:
            projects = client.get("/api/v1/projects").json()
            project_id = next(item["id"] for item in projects if item["reference"] == "TRV-2026-014")
            project_url = f"/api/v1/projects/{project_id}"
            dossier = client.get(project_url).json()
            titles = {action["value"]["title"]: action for action in dossier["actions"]}
            assert titles.keys() == {"Valider le cheminement piéton", "Poser le balisage du parvis"}
            documents = client.get(f"{project_url}/documents").json()["items"]
            plan, = [doc for doc in documents if doc["filename"] == "plan-circulation-provisoire.txt"]
            assert plan["available"] and plan["text_available"]
            assert plan["source_id"] == titles["Poser le balisage du parvis"]["source_id"]
            download = client.get(plan["download_url"])
            assert download.is_success
            assert "Déviation piétonne" in download.content.decode("utf-8")
            assert download.headers["Content-Disposition"].startswith("attachment;")

            confirmed, = [fact for fact in dossier["facts"] if fact["field"] == "deadline"]
            proposal, = [item for item in dossier["pending"] if item["field"] == "deadline"]
            assert confirmed["value"] == "2026-12-02"
            assert proposal["value"] == "2026-12-04"
            assert confirmed["id"] in proposal["conflict_with"]
            summary, = [
                item for item in dossier["summaries"]
                if item["status"] == "approved" and not item["stale"] and not item["coverage_stale"]
            ]
            assert "balisage" in summary["content"].lower()

            params = {"project_id": project_id}
            reports = client.get("/api/v1/field-reports", params=params).json()["items"]
            reserve, = reports
            assert reserve["title"] == "Vérifier la rampe provisoire"
            assert reserve["status"] == "À traiter"
            assert reserve["source_id"] in {source["id"] for source in dossier["sources"]}
            visits = client.get("/api/v1/calendars/events", params={
                **params, "start": "2026-11-23", "end": "2026-12-06",
            }).json()["items"]
            visit, = visits
            assert visit["title"] == "Visite du parvis avec le service scolaire"
            assert visit["source_kind"] == "demo_calendar"
            snapshots.append((list(titles.values()), plan["id"], summary["id"], reserve["id"], visit["id"]))

    assert snapshots[0] == snapshots[1]


def test_story_is_not_seeded_into_another_public_workspace(tmp_path):
    origin = "https://demo.example.invalid"
    settings = Settings(
        mode="public_demo", tenant_id="public-other", db_path=tmp_path / "other.sqlite3",
        public_origin=origin, allowed_hosts=("demo.example.invalid",),
    )
    with TestClient(create_app(settings), base_url=origin) as client:
        projects = client.get("/api/v1/projects").json()
        project_id = next(item["id"] for item in projects if item["reference"] == "TRV-2026-014")
        project_url = f"/api/v1/projects/{project_id}"
        assert client.get(project_url).json()["actions"] == []
        assert not any(item["available"] for item in client.get(f"{project_url}/documents").json()["items"])
        assert client.get("/api/v1/field-reports").json()["items"] == []
        assert client.get("/api/v1/calendars").json()["items"] == []
        assert "demo_profiles" not in client.get("/api/v1/bootstrap").json()


def test_mandat_people_match_the_read_only_municipal_organigram(tmp_path):
    origin = "https://mandat-ia.com"
    settings = Settings(
        mode="public_demo", tenant_id="public-demo-mandat-ia",
        db_path=tmp_path / "mandat-personas.sqlite3", public_origin=origin,
        allowed_hosts=("mandat-ia.com",),
    )
    with TestClient(create_app(settings), base_url=origin) as client:
        bootstrap = client.get("/api/v1/bootstrap").json()
        profiles = bootstrap["demo_profiles"]
        assert [(person["id"], person["name"], person["title"]) for person in profiles] == [
            ("all", "Nora Delvaux", "Directrice générale des services"),
            ("elu-maire", "Camille Rivel", "Maire"),
            ("commission-3", "Mila Nérac", "Adjointe aux travaux"),
            ("commission-1", "Louise Mireval", "Adjointe aux finances"),
            ("commission-2", "Oscar Lorvec", "Adjoint aux solidarités"),
            ("commission-4", "Célia Valnor", "Adjointe à la culture"),
        ]
        response = client.get("/api/v1/municipal/organigram/topology")
        assert response.is_success
        topology = response.json()
        assert topology["city"] == bootstrap["workspace"]["name"] == "Keravel-sur-Rive"
        assert topology["fictitious"] is True
        assert topology["demo_profiles"] == profiles
        nodes = {node["id"]: node for node in topology["nodes"]}
        assert all(nodes[person["node_id"]]["holder"] == person["name"] for person in profiles)
        assert any(
            link["source"] == "node-maire" and link["target"] == "node-commission-3"
            for link in topology["links"]
        )

        people = client.get("/api/v1/municipal/directory").json()
        mila, = [person for person in people if person["display_name"] == "Mila Nérac"]
        assert mila["statut"] == "elu"
        assert mila["poste"] == "Adjointe aux travaux"
        headers = {"X-Requested-With": "Travaux"}
        denied = client.patch(
            f"/api/v1/municipal/directory/{mila['id']}", headers=headers, json={"prenom": "Autre"}
        )
        assert denied.status_code == 403
        assert client.post(
            "/api/v1/municipal/organigram/export", headers=headers, json={"format": "svg"}
        ).status_code == 403
        same_mila, = [
            person for person in client.get("/api/v1/municipal/directory").json()
            if person["id"] == mila["id"]
        ]
        assert same_mila == mila


def test_mandat_department_views_have_their_own_sourced_project_and_action(tmp_path):
    origin = "https://mandat-ia.com"
    settings = Settings(
        mode="public_demo", tenant_id="public-demo-mandat-ia",
        db_path=tmp_path / "mandat-commissions.sqlite3", public_origin=origin,
        allowed_hosts=("mandat-ia.com",),
    )
    observed = []
    for _ in range(2):
        with TestClient(create_app(settings), base_url=origin) as client:
            snapshot = []
            for commission, specialization, reference, owner in (
                ("commission-1", "finances", "FIN-2026-006", "Louise Mireval"),
                ("commission-2", "action_sociale", "SOL-2026-004", "Oscar Lorvec"),
                ("commission-4", "vie_associative", "CUL-2026-009", "Célia Valnor"),
            ):
                projects = client.get("/api/v1/projects", params={"commission_id": commission})
                assert projects.is_success
                project, = projects.json()
                assert project["reference"] == reference and project["specialization"] == specialization
                assert not project["can_edit"]
                dossier = client.get(f"/api/v1/projects/{project['id']}").json()
                assert dossier["properties"]["values"]["service_owner"] == owner
                facts = {item["field"]: item for item in dossier["facts"]}
                assert facts["deadline"]["kind"] == "date" and facts["deadline"]["evidence"]
                action, = dossier["actions"]
                assert action["value"]["assignee"] == owner
                assert action["source_id"] in {item["id"] for item in dossier["sources"]}
                snapshot.append((project["id"], action["id"]))
            travaux = client.get("/api/v1/projects", params={"commission_id": "commission-3"})
            assert len(travaux.json()) == 6
            assert {item["commission_id"] for item in travaux.json()} == {"commission-3"}
            observed.append(snapshot)
    assert observed[0] == observed[1]
