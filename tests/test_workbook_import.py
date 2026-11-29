import base64
from io import BytesIO
from zipfile import ZipFile

import pytest
from fastapi.testclient import TestClient

from travaux.api import create_app
from travaux.config import Settings
from travaux.domain import DomainError
from travaux.workbook_import import parse_workbook


def workbook_bytes(cell):
    main = "http://schemas.openxmlformats.org/spreadsheetml/2006/main"
    office = "http://schemas.openxmlformats.org/officeDocument/2006/relationships"
    package = "http://schemas.openxmlformats.org/package/2006/relationships"
    parts = {
        "xl/workbook.xml": f'<workbook xmlns="{main}" xmlns:r="{office}"><sheets><sheet name="Travaux" sheetId="1" r:id="rId1"/></sheets></workbook>',
        "xl/_rels/workbook.xml.rels": f'<Relationships xmlns="{package}"><Relationship Id="rId1" Type="{office}/worksheet" Target="/xl/worksheets/sheet1.xml"/></Relationships>',
        "xl/worksheets/sheet1.xml": f'<worksheet xmlns="{main}"><sheetData>'
        '<row r="1"><c r="A1" t="inlineStr"><is><t>Dossier</t></is></c><c r="B1" t="inlineStr"><is><t>Échéance</t></is></c></row>'
        f'<row r="2"><c r="A2" t="inlineStr"><is><t>Parvis fictif</t></is></c>{cell}</row></sheetData></worksheet>',
    }
    with BytesIO() as data:
        with ZipFile(data, "w") as archive:
            for path, content in parts.items():
                archive.writestr(path, content)
        return data.getvalue()


def test_preview_maps_a_normal_excel_date_and_preserves_cell_provenance():
    raw = workbook_bytes('<c r="B2"><v>46345</v></c>')
    digest, rows, warnings = parse_workbook(base64.b64encode(raw).decode())
    assert len(digest) == 64
    assert not warnings
    assert rows[0]["values"] == {"name": "Parvis fictif", "deadline": "2026-11-19"}
    assert rows[0]["sheet"] == "Travaux"
    assert rows[0]["row"] == 2


def test_formulas_are_not_read_and_invalid_archives_are_rejected():
    raw = workbook_bytes('<c r="B2"><f>DATE(2026,11,19)</f><v>46345</v></c>')
    _, rows, warnings = parse_workbook(base64.b64encode(raw).decode())
    assert "deadline" not in rows[0]["values"]
    assert warnings
    with pytest.raises(DomainError):
        parse_workbook(base64.b64encode(b"not an Excel workbook").decode())


def test_workbook_confirmation_persists_once_in_protected_travaux(tmp_path):
    settings = Settings(
        mode="pilot", llm="off", auth_mode="oidc", tenant_id="town-workbook-test",
        db_path=tmp_path / "workbook.sqlite3", public_origin="https://testserver", allowed_hosts=("testserver",),
    )
    app = create_app(settings)
    raw = workbook_bytes('<c r="B2"><v>46345</v></c>')
    file = {"filename": "travaux-fictifs.xlsx", "content_base64": base64.b64encode(raw).decode()}
    headers = {"X-Requested-With": "Travaux"}
    prefix = "/api/v1/projects/import-xlsx/"
    with TestClient(app, base_url=settings.public_origin) as client:
        assert client.post(prefix + "preview", json=file, headers=headers).status_code == 401
        editor = app.state.identities.provision("https://identity.example", "editor", "editor", "editor")
        client.cookies.set("travaux_session", app.state.sessions.issue(editor["actor_id"], settings.tenant_id))
        assert client.post(prefix + "preview", json=file, headers=headers).status_code == 403
        admin = app.state.identities.provision("https://identity.example", "admin", "admin", "admin")
        client.cookies.set("travaux_session", app.state.sessions.issue(admin["actor_id"], settings.tenant_id))
        bootstrap = client.get("/api/v1/bootstrap")
        assert bootstrap.headers["Strict-Transport-Security"] == "max-age=31536000"
        assert bootstrap.json()["access"]["workbook_import"] is True
        assert bootstrap.json()["capabilities"]["llm"]["status"] == "disabled"
        assert client.get("/api/v1/projects").json() == []
        preview = client.post(prefix + "preview", json=file, headers=headers)
        assert preview.status_code == 200
        assert len(preview.json()["rows"]) == 1
        assert client.get("/api/v1/projects").json() == []
        request = {**file, "expected_sha256": "0" * 64}
        assert client.post(prefix + "confirm", json=request, headers=headers).status_code == 409
        request["expected_sha256"] = preview.json()["sha256"]
        result = client.post(prefix + "confirm", json=request, headers=headers)
        assert result.status_code == 200, result.text
        assert result.json() == {"created": 1, "skipped": 0}
        assert client.post(prefix + "confirm", json=request, headers=headers).json() == {"created": 0, "skipped": 1}
        project, = client.get("/api/v1/projects").json()
        assert project["name"] == "Parvis fictif"
        assert project["commission_id"] == "commission-3"
        assert project["visibility"] == "restricted"
        dossier = client.get(f"/api/v1/projects/{project['id']}").json()
        assert dossier["properties"]["values"]["deadline"] == "2026-11-19"
        assert "Travaux · ligne 2" in str(dossier["notes"])
        source_id = dossier["properties"]["origins"]["deadline"]["source_id"]
        other = app.state.identities.provision("https://identity.example", "other-admin", "other-admin", "admin")
        client.cookies.set("travaux_session", app.state.sessions.issue(other["actor_id"], settings.tenant_id))
        assert client.get("/api/v1/projects").json() == []
        assert client.get(f"/api/v1/projects/{project['id']}").status_code == 404
        assert client.get(f"/api/v1/mail/{source_id}").status_code == 404
