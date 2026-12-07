"""Build a reviewable municipal outline from evidence and a fixed product catalogue."""
from __future__ import annotations

import csv
import re
from typing import Literal

from pydantic import BaseModel, ConfigDict, Field

from .domain import content_hash, normalized


MODULES = (
    ("travaux_terrain", ("travaux", "voirie", "chantier", "technique"), "Chantiers, actions et Gantt",
     "Suivre les interventions attribuées, leurs dates et les pièces de chantier."),
    ("finances_m57", ("finance", "budget", "marché"), "Finances et marchés publics",
     "Suivre les dossiers budgétaires et les étapes de validation des marchés."),
    ("conseil_seances", ("conseil", "délibération"), "Séances du conseil",
     "Préparer l’ordre du jour et suivre les délibérations."),
    ("urbanisme_ads", ("urbanisme", "permis", "cadastre"), "Urbanisme et cadastre",
     "Suivre les demandes d’urbanisme et leurs échéances."),
    ("ports_littoral", ("littoral", "mouillage", "port"), "Ports et littoral",
     "Organiser les demandes d’occupation et les interventions littorales."),
    ("enfance_ccas", ("enfance", "école", "ccas", "social"), "Enfance et action sociale",
     "Organiser les traitements autorisés, avec cloisonnement des dossiers individuels."),
    ("culture_associations", ("culture", "association", "sport"), "Culture et associations",
     "Suivre les demandes et les événements de la commune."),
)


def identifier(value):
    return "enr-" + content_hash(normalized(value))[:18]


def item(key, group, label, detail, sources=(), *, parent_id=None, dependencies=(), **extra):
    row = {"id": identifier(key), "group": group, "label": label[:140], "detail": detail[:1000],
           "source_ids": list(dict.fromkeys(source for source in sources if source)),
           "dependencies": list(dict.fromkeys(dep for dep in dependencies if dep)), "decision": "pending", **extra}
    if parent_id:
        row["parent_id"] = parent_id
    return row


def clean_label(value):
    return " ".join("".join(char for char in value if char.isprintable() or char.isspace()).split()).strip(" •.-—–:;«»\"")[:140]


def text_relations(text):
    relation = re.compile(
        r"^(?:le |la |l[’'])?(.{2,110}?)\s+(?:dépend|relève|rend compte|est rattaché(?:e)?)"
        r"(?:\s+directement)?\s+(?:de la |du |des |de |à la |au |aux |à |d[’'])(.+)$", re.I,
    )
    for line in re.split(r"[.!?\n]+", text):
        match = relation.fullmatch(line.strip(" \t•–—-"))
        if match:
            child, parent = map(clean_label, match.groups())
            if child and parent:
                yield child, parent


def document_list_relations(text):
    heading = re.compile(r"^services rattachés\s+(?:à la |au |aux |à )(.+)$", re.I)
    bullet = re.compile(r"^[•*–-]\s+(.+)$")
    parent = ""
    started = False
    for raw_line in text.splitlines():
        line = raw_line.strip()
        if match := heading.fullmatch(line):
            parent = clean_label(match[1])
            if normalized(parent) == "dgs":
                parent = "Direction générale des services"
            started = False
        elif parent and (match := bullet.fullmatch(line)):
            started = True
            child = clean_label(re.split(r"\s+[—–-]\s+", match[1], maxsplit=1)[0])
            if child:
                yield child, parent
        elif line or started:
            parent = ""


def table_relations(text):
    sheets = {}
    for line in text.splitlines()[:70]:
        location = re.match(r"^\[(.*), ligne \d+\]\s*(.*)$", line)
        sheet, content = location.groups() if location else (None, line)
        if content.strip():
            sheets.setdefault(sheet, []).append(content)
    for lines in sheets.values():
        yield from _rows_with_parents(lines)


def _rows_with_parents(lines):
    headings = {"enfant": {"service", "unite", "poste", "intitule"},
                "parent": {"responsable", "responsable hierarchique", "direction", "parent", "rattachement"}}
    for delimiter in (";", "\t", ",", "|"):
        rows = list(csv.reader(lines, delimiter=delimiter))
        fields = [normalized(value) for value in rows[0]]
        locations = {key: next((index for index, value in enumerate(fields) if value in titles), None)
                     for key, titles in headings.items()}
        child, parent = locations["enfant"], locations["parent"]
        if child is None or parent is None:
            continue
        for row in rows[1:21]:
            if len(row) > max(child, parent) and clean_label(row[child]) and clean_label(row[parent]):
                yield clean_label(row[child]), clean_label(row[parent])
        return


def relations(sources):
    """Preserve competing claims, with answers preferred as editable suggestions."""
    claims = {}
    for source in sources:
        if source["kind"] == "web" and not source.get("excerpt"):
            continue
        excerpt = source.get("excerpt") or ""
        pairs = list(text_relations(excerpt))
        if source["kind"] == "document":
            pairs += list(table_relations(excerpt))
            pairs += list(document_list_relations(excerpt))
        for label, parent in pairs:
            key = normalized(label)
            if key == normalized(parent):
                continue
            claim = claims.setdefault(key, {"label": label, "options": {}, "preferred": parent})
            claim["options"].setdefault(parent, []).append(source["id"])
            if source["kind"] == "answer":
                claim["preferred"] = parent
    return dict(list(claims.items())[:14])


class StructuredProposal(BaseModel):
    model_config = ConfigDict(extra="forbid")
    id: str = Field(pattern=r"^[A-Za-z0-9._:-]{1,100}$")
    group: Literal["structure"]
    label: str = Field(min_length=1, max_length=140)
    detail: str = Field(min_length=1, max_length=1000)
    parent_id: str | None = Field(default=None, max_length=100)
    dependencies: list[str] = Field(default_factory=list, max_length=16)
    source_ids: list[str] = Field(max_length=8)


def prepare_outline(state, model_items, allowed_modules):
    sources = state["sources"]
    answer_ids = state["_answers"]
    municipality = state["commune"]["name"]
    municipality_sources = [source["id"] for source in sources if source["kind"] == "web"][:3]
    if not municipality_sources:
        municipality_sources = [source["id"] for source in sources if source["kind"] == "answer"][:1]
    root = item("municipal-root", "structure", f"Mairie de {municipality}", "Racine de l’organigramme proposé.", municipality_sources)

    authored = relations(sources)
    units = {key: claim["label"] for key, claim in authored.items()}
    for claim in authored.values():
        parent = claim["preferred"]
        units.setdefault(normalized(parent), parent)
    if not units:
        answer = next((source.get("excerpt", "") for source in sources if source["id"] == answer_ids.get("services")), "")
        units = {"direction generale des services": "Direction générale des services"}
        for _module, terms, label, _detail in MODULES:
            if _matching(terms, answer):
                service = terms[0].capitalize() if _module != "travaux_terrain" else "Service Travaux"
                units.setdefault(normalized(service), service)

    unit_ids = {key: identifier("unit:" + key) for key in units}
    parent_keys = {key: normalized(claim["preferred"]) for key, claim in authored.items()}
    local = [root]
    for key, label in units.items():
        claim = authored.get(key)
        preferred_parent = parent_keys.get(key)
        ancestors = {key}
        cursor = preferred_parent
        while cursor and cursor not in ancestors:
            ancestors.add(cursor)
            cursor = parent_keys.get(cursor)
        parent = root["id"] if cursor else unit_ids.get(preferred_parent, root["id"])
        if claim:
            options = claim["options"]
            details = f"Rattachement proposé à {claim['preferred']}."
            if cursor:
                details = "Rattachement circulaire dans les sources. Corrigez la structure avant confirmation."
            if len(options) > 1:
                details += " Autre rattachement cité : " + ", ".join(p for p in options if p != claim["preferred"]) + "."
            evidence = [source for ids in options.values() for source in ids]
        else:
            details, evidence = "Service ou direction à confirmer dans l’organigramme.", [answer_ids.get("services")]
        local.append(item("unit:" + key, "structure", label, details, evidence, parent_id=parent, dependencies=[parent]))
    local = _model_structure(local, model_items, sources)

    context = " ".join(source.get("excerpt", "") for source in sources if source["kind"] != "web")
    confirmed_topics = [entry for entry in MODULES if entry[0] in allowed_modules and _matching(entry[1], context)]
    if not confirmed_topics:
        confirmed_topics = [MODULES[0]] if MODULES[0][0] in allowed_modules else []
    for key, terms, label, detail in confirmed_topics:
        relevant = next((entry for entry in local[1:] if _matching(terms, entry["label"])), root)
        local.append(item("module:" + key, "modules", label, detail,
                          [answer_ids.get("services"), *relevant["source_ids"]],
                          dependencies=[relevant["id"]], module_key=key))

    available_modules = {row["module_key"]: row for row in local if row["group"] == "modules"}
    works = available_modules.get("travaux_terrain")
    culture = available_modules.get("culture_associations")
    finance = available_modules.get("finances_m57")
    pilot = works or next(iter(available_modules.values()), None)
    process_source = next((source for source in sources if source["id"] == answer_ids.get("workflow")), {})
    route = "Préparation → Validation → Suivi. Ce circuit reste à préparer dans l’éditeur."
    if process_source.get("excerpt"):
        route += " Organisation décrite : " + process_source["excerpt"][:350]
    local.append(item("workflow:first", "workflows", "Demande d’intervention" if works else "Circuit de validation du service",
                      route, [answer_ids.get("workflow")], dependencies=[pilot["id"] if pilot else root["id"]]))
    if culture and finance:
        local.append(item("workflow:budget-arbitration", "workflows", "Arbitrage du budget Culture par Finances",
                          "Culture transmet la fiche budgétaire. Finances rend un avis ou demande un complément. "
                          "Culture peut soumettre une version révisée et retrouver l’avis dans le dossier.",
                          [answer_ids.get("workflow"), *culture["source_ids"], *finance["source_ids"]],
                          dependencies=[culture["id"], finance["id"]]))
    access = next((source for source in sources if source["id"] == answer_ids.get("access")), {})
    scope = "Travaux" if works else "son service"
    detail = f"L’agent peut mettre à jour les dossiers attribués dans {scope}. Les autres services et les pièces sensibles restent hors périmètre."
    if access.get("excerpt"):
        detail += " Besoin exprimé : " + access["excerpt"][:350]
    local.append(item("access:agent", "access", "Profil agent du service", detail, [answer_ids.get("access")],
                      dependencies=[pilot["id"] if pilot else root["id"]]))
    for service, module, description in (
        ("Culture", culture, "Préparer les événements et les budgets des dossiers Culture attribués, puis transmettre les demandes d’arbitrage."),
        ("Finances", finance, "Examiner les instantanés budgétaires transmis à Finances. Les dossiers d’origine gardent leurs propres habilitations."),
    ):
        if module:
            local.append(item("access:editor:" + service, "access", "Profil éditeur " + service, description,
                              [answer_ids.get("access"), *module["source_ids"]], dependencies=[module["id"]]))
    local.append(item("access:reader", "access", "Profil lecteur sur dossiers attribués",
                      "Consulter uniquement les dossiers partagés avec la personne. Les décisions et les modifications restent réservées aux profils habilités.",
                      [answer_ids.get("access")], dependencies=[root["id"]]))
    return local


def _matching(terms, text):
    normal = normalized(text)
    return any(re.search(r"\b" + re.escape(normalized(term)) + r"\w*\b", normal) for term in terms)


def _model_structure(local, model_items, sources):
    if not model_items:
        return local
    allowed_sources = {source["id"] for source in sources}
    seen = {normalized(row["label"]) for row in local}
    proposed = []
    for record in model_items[:15]:
        try:
            row = StructuredProposal.model_validate(record)
        except ValueError:
            continue
        label = normalized(clean_label(row.label))
        if not label or label in seen or not row.source_ids or not set(row.source_ids) <= allowed_sources:
            continue
        seen.add(label)
        proposed.append(row)
    # Human-readable evidence is preserved; references outside this model output have no authority.
    ids = {row.id: identifier("model:" + normalized(row.label)) for row in proposed}
    parents = {row.id: row.parent_id for row in proposed}
    for row in proposed:
        parent = row.parent_id
        visited = {row.id}
        while parent in ids and parent not in visited:
            visited.add(parent)
            parent = parents[parent]
        if parent in visited:
            continue
        parent_id = ids.get(row.parent_id, local[0]["id"])
        local.append(item("model:" + normalized(row.label), "structure", clean_label(row.label), row.detail, row.source_ids,
                          parent_id=parent_id, dependencies=[parent_id]))
    return local
