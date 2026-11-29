"""Bounded, local preview and import of a Travaux workbook."""
from __future__ import annotations

import base64
import binascii
from datetime import date, datetime, timedelta
import hashlib
from io import BytesIO
import re
import unicodedata
from xml.etree import ElementTree
from zipfile import BadZipFile, ZipFile

from fastapi import Depends
from pydantic import BaseModel, ConfigDict, Field

from .domain import DomainError, utc_now
from .project_creation import create_with_profile
from .project_properties import PRIORITIES, STATUS_CODES, _validated


MAX_FILE_BYTES = 2_000_000
MAX_ROWS = 200
XML = "{http://schemas.openxmlformats.org/spreadsheetml/2006/main}"
OFFICE_REL = "http://schemas.openxmlformats.org/officeDocument/2006/relationships"
PACKAGE_REL = "{http://schemas.openxmlformats.org/package/2006/relationships}"
HEADERS = {
    "name": ("dossier", "chantier", "nom du chantier", "nom du dossier", "nom", "intitule", "titre", "objet", "libelle"),
    "reference": ("reference", "ref", "numero de dossier", "reference dossier", "reference chantier"),
    "category": ("categorie", "nature", "type de travaux"),
    "estimated_cost": ("cout estime", "montant estime", "budget previsionnel"),
    "actual_cost": ("cout reel", "montant reel", "depense reelle"),
    "request_date": ("date demande", "date de demande", "date reception"),
    "requester": ("demandeur", "demande a l origine"),
    "contractor": ("entreprise", "prestataire", "titulaire"),
    "location": ("lieu", "localisation", "adresse", "site"),
    "notes": ("notes", "note", "situation", "situation actuelle", "description", "historique"),
    "observation": ("observation", "observations", "commentaire", "commentaires", "avancement"),
    "priority": ("priorite", "urgence"),
    "service_owner": ("service responsable", "responsable", "service", "pilote", "referent"),
    "status": ("statut", "etat", "etat du dossier"),
    "deadline": ("echeance", "date echeance", "date d echeance", "date butoir", "date cible"),
}
HEADER_FIELDS = {label: field for field, labels in HEADERS.items() for label in labels}


def plain_label(value):
    text = "".join(char for char in unicodedata.normalize("NFKD", value.casefold()) if not unicodedata.combining(char))
    return re.sub(r"[^a-z0-9]+", " ", text).strip()


def xml_part(archive, path):
    text = archive.read(path).decode("utf-8-sig")
    if re.search(r"<!\s*(?:DOCTYPE|ENTITY)\b", text, re.I):
        raise DomainError("invalid_input", "Les déclarations XML externes sont interdites.")
    return ElementTree.fromstring(text)


def workbook_relations(archive, members):
    workbook_links = "xl/_rels/workbook.xml.rels"
    worksheets = {}
    for path in members:
        if not path.endswith(".rels"):
            continue
        for relation in xml_part(archive, path).iter(PACKAGE_REL + "Relationship"):
            if relation.get("TargetMode", "").casefold() == "external":
                raise DomainError("invalid_input", "Le classeur contient un lien externe.")
            if path == workbook_links and relation.get("Type") == OFFICE_REL + "/worksheet":
                target = relation.get("Target", "")
                target = target[1:] if target.startswith("/") else "xl/" + target
                if not re.fullmatch(r"xl/worksheets/[A-Za-z0-9_-]+\.xml", target) or target not in members:
                    raise DomainError("invalid_input", "Une feuille XLSX pointe vers un emplacement non pris en charge.")
                ident = relation.get("Id")
                if not ident or ident in worksheets:
                    raise DomainError("invalid_input", "La feuille ne possède pas un identifiant unique.")
                worksheets[ident] = target
    return worksheets


def read_cell(cell, shared):
    kind = cell.get("t", "n")
    if kind == "inlineStr":
        return "".join(node.text or "" for node in cell.iter(XML + "t"))
    value = cell.findtext(XML + "v")
    if kind == "s":
        if not value or not re.fullmatch(r"[0-9]{1,6}", value) or int(value) >= len(shared):
            raise DomainError("invalid_input", "La table des chaînes du classeur est invalide.")
        return shared[int(value)]
    return (value or "") if kind in {"n", "str", "d"} else ""


def excel_date(value, numeric, date_1904):
    if numeric:
        if not re.fullmatch(r"[0-9]{1,6}", value):
            raise ValueError
        day = int(value)
        if not date_1904 and day <= 60:
            # Excel's 1900 calendar includes the nonexistent 29 February.
            if day == 60 or day == 0:
                raise ValueError
            return (date(1899, 12, 31) + timedelta(days=day)).isoformat()
        base = date(1904, 1, 1) if date_1904 else date(1899, 12, 30)
        return (base + timedelta(days=day)).isoformat()
    if re.fullmatch(r"[0-9]{2}/[0-9]{2}/[0-9]{4}", value):
        return datetime.strptime(value, "%d/%m/%Y").date().isoformat()
    if not re.fullmatch(r"[0-9]{4}-[0-9]{2}-[0-9]{2}", value):
        raise ValueError
    return date.fromisoformat(value).isoformat()


def normalize_cell(field, value, numeric, date_1904):
    if field == "reference":
        if not re.fullmatch(r"[A-Za-z0-9][A-Za-z0-9._/-]{0,62}", value):
            raise ValueError
        return value
    if field in {"request_date", "deadline"}:
        value = excel_date(value, numeric, date_1904)
    if field == "status":
        value = {plain_label(label): label for label in STATUS_CODES}.get(plain_label(value), "")
    if field == "priority":
        value = {plain_label(label): label for label in PRIORITIES}.get(plain_label(value), "")
        if not value:
            raise ValueError
    return _validated(field, value)


def read_sheet(sheet, name, shared, date_1904, remaining):
    rows, warnings, headers, seen_rows = [], [], {}, set()
    for position, row in enumerate(sheet.findall(f"{XML}sheetData/{XML}row"), 1):
        if not headers and position > 12:
            break
        row_number = row.get("r", str(position))
        if not re.fullmatch(r"[1-9][0-9]{0,6}", row_number) or row_number in seen_rows:
            raise DomainError("invalid_input", "Une ligne XLSX ne possède pas de numéro valide.")
        seen_rows.add(row_number)
        cells = {}
        for cell in row.findall(XML + "c"):
            coordinate = re.fullmatch(r"([A-Z]{1,3})([1-9][0-9]{0,6})", cell.get("r", ""))
            if not coordinate or coordinate[2] != row_number or coordinate[1] in cells:
                raise DomainError("invalid_input", "Les références des cellules du classeur sont invalides.")
            cells[coordinate[1]] = cell
        if not headers:
            found = {}
            for column, cell in cells.items():
                if cell.find(XML + "f") is None:
                    field = HEADER_FIELDS.get(plain_label(read_cell(cell, shared)))
                    if field and field not in found.values():
                        found[column] = field
            if "name" in found.values():
                headers = found
            continue
        values = {}
        for column, field in headers.items():
            cell = cells.get(column)
            if cell is None:
                continue
            if cell.find(XML + "f") is not None:
                warnings.append(f"{name} · cellule {column}{row_number} · formule ignorée")
                continue
            raw = read_cell(cell, shared).strip()
            if raw:
                try:
                    normalized = normalize_cell(field, raw, cell.get("t", "n") == "n", date_1904)
                    limit = 200 if field in {"name", "location", "contractor", "service_owner"} else 4000
                    if len(normalized) > limit:
                        raise ValueError
                except (DomainError, ValueError, OverflowError):
                    warnings.append(f"{name} · cellule {column}{row_number} · valeur ignorée")
                else:
                    values[field] = normalized
        if "name" in values:
            rows.append({"sheet": name, "row": int(row_number), "values": values})
            if len(rows) > remaining:
                raise DomainError("invalid_input", f"L’import accepte au plus {MAX_ROWS} lignes par classeur.")
        elif values:
            warnings.append(f"{name} · ligne {row_number} · dossier sans intitulé")
    return rows, warnings


def parse_workbook(content_base64):
    try:
        raw = base64.b64decode(content_base64, validate=True)
        if not raw or len(raw) > MAX_FILE_BYTES:
            raise DomainError("invalid_input", "Le fichier XLSX doit faire au plus 2 Mo.")
        with ZipFile(BytesIO(raw)) as archive:
            parts = archive.infolist()
            names = [part.filename for part in parts]
            if len(parts) > 160 or sum(part.file_size for part in parts) > 12_000_000:
                raise DomainError("invalid_input", "Le classeur contient trop de contenu décompressé.")
            if len(set(name.casefold() for name in names)) != len(names) or any(
                name.startswith("/") or "\\" in name or ".." in name.split("/") for name in names
            ):
                raise DomainError("invalid_input", "La structure de l’archive XLSX est invalide.")
            if "xl/vbaProject.bin".casefold() in {name.casefold() for name in names}:
                raise DomainError("invalid_input", "Les macros ne sont pas prises en charge.")
            workbook = xml_part(archive, "xl/workbook.xml")
            links = workbook_relations(archive, names)
            options = workbook.find(XML + "workbookPr")
            date_1904 = options is not None and options.get("date1904") in {"1", "true"}
            shared = []
            if "xl/sharedStrings.xml" in names:
                shared = [
                    "".join(part.text or "" for part in item.iter(XML + "t"))
                    for item in xml_part(archive, "xl/sharedStrings.xml").findall(XML + "si")
                ]
            rows, warnings, seen_sheets, used_parts = [], [], set(), set()
            for sheet in workbook.findall(f"{XML}sheets/{XML}sheet"):
                name = sheet.attrib["name"]
                if not name or len(name) > 31 or not name.isprintable() or name.casefold() in seen_sheets:
                    raise DomainError("invalid_input", "Le nom d’une feuille du classeur est invalide ou répété.")
                seen_sheets.add(name.casefold())
                if sheet.get("state", "visible") != "visible":
                    continue
                part = links[sheet.attrib["{" + OFFICE_REL + "}id"]]
                if part in used_parts:
                    raise DomainError("invalid_input", "Deux feuilles pointent vers les mêmes données.")
                used_parts.add(part)
                found, notes = read_sheet(xml_part(archive, part), name, shared, date_1904, MAX_ROWS - len(rows))
                rows.extend(found)
                warnings.extend(notes[:max(0, 200 - len(warnings))])
    except (BadZipFile, binascii.Error, UnicodeError, ElementTree.ParseError, KeyError, OSError, RuntimeError, TypeError, ValueError):
        raise DomainError("invalid_input", "Le document doit être un classeur XLSX valide.") from None
    if not rows:
        raise DomainError("invalid_input", "Aucune ligne avec un intitulé de dossier n’a été trouvée dans les feuilles visibles.")
    return hashlib.sha256(raw).hexdigest(), rows, warnings


class WorkbookPayload(BaseModel):
    model_config = ConfigDict(extra="forbid")
    filename: str = Field(min_length=1, max_length=180)
    content_base64: str = Field(min_length=1, max_length=2_666_668)
    expected_sha256: str | None = Field(default=None, pattern=r"^[0-9a-f]{64}$")


def register_workbook_import(app, repo, tenant, actor, settings):
    def authorized_request(payload, current):
        if not settings.auth_required or settings.auth_mode != "oidc" or settings.test_organization_self_join or current["role"] != "admin":
            raise DomainError("forbidden", "L’import Excel est réservé à un administrateur connecté à un espace privé.")
        if not payload.filename.isprintable() or "/" in payload.filename or "\\" in payload.filename or not payload.filename.lower().endswith(".xlsx"):
            raise DomainError("invalid_input", "Choisissez un fichier portant l’extension .xlsx.")
        return parse_workbook(payload.content_base64)

    @app.post("/api/v1/projects/import-xlsx/preview")
    def preview(payload: WorkbookPayload, current=Depends(actor)):
        digest, rows, warnings = authorized_request(payload, current)
        return {"sha256": digest, "rows": rows, "warnings": warnings}

    @app.post("/api/v1/projects/import-xlsx/confirm")
    def confirm(payload: WorkbookPayload, current=Depends(actor)):
        digest, rows, _ = authorized_request(payload, current)
        if payload.expected_sha256 != digest:
            raise DomainError("stale_revision", "Le fichier a changé. Prévisualisez-le avant de confirmer l’import.")
        created = skipped = 0
        with repo._transaction() as db:
            app.state.governance.require_authorized(current, "organization", "write")
            for row in rows:
                values = dict(row["values"])
                source_row = f"{row['sheet']} · ligne {row['row']}"
                row_id = hashlib.sha256(f"{digest}:{source_row}".encode()).hexdigest()[:16].upper()
                name = values.pop("name")
                reference = values.pop("reference", f"XLSX-{row_id}")
                if db.execute("SELECT 1 FROM projects WHERE tenant_id=? AND reference=? COLLATE NOCASE", (tenant, reference)).fetchone():
                    skipped += 1
                    continue
                project = create_with_profile(
                    repo, tenant, current["actor_id"], reference=reference, name=name,
                    description=values.get("notes", ""), visibility="restricted",
                )
                db.execute(
                    "INSERT INTO project_grants (tenant_id,actor_id,project_id,granted_by,created_at) VALUES(?,?,?,?,?)",
                    (tenant, current["actor_id"], project["id"], current["actor_id"], utc_now()),
                )
                profile = app.state.project_properties.get(tenant, project["id"], current)
                app.state.project_properties.update(
                    tenant, project["id"], current, expected_revision=profile["revision"],
                    expected_project_revision=profile["project_revision"], changes=values,
                )
                repo.add_note(
                    tenant, project["id"],
                    f"Import Excel confirmé\nClasseur : {payload.filename}\nSource : {source_row}\nEmpreinte : {digest}",
                    actor_id=current["actor_id"], origin="workbook_import",
                )
                created += 1
        return {"created": created, "skipped": skipped}
