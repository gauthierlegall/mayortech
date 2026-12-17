"""Private municipal interview, backed by versioned, explicitly reviewed drafts."""
from __future__ import annotations

import base64
import binascii
import json
import re
from pathlib import PurePath
from typing import Literal
from uuid import uuid4

from fastapi import APIRouter, Depends
from pydantic import BaseModel, ConfigDict, Field

from .domain import DomainError, canonical_json, normalized, payload_hash, utc_now
from .enrollment_outline import identifier, prepare_outline, relations
from .organization_modules import ALL_MODULE_KEYS, CORE_LOCKED_KEYS


MAX_UPLOAD = 2_000_000
SUPPORTED_TYPES = {".pdf", ".docx", ".csv", ".xlsx", ".txt"}
QUESTION_BY_TOPIC = {
    "services": "Quels services ou commissions doivent travailler dans Mandat en premier ?",
    "structure": "Comment sont-ils rattachés à la mairie ? Vous pouvez joindre un organigramme ou préciser, par exemple, « La Voirie dépend de la Direction technique ».",
    "workflow": "Pour le premier circuit à organiser, qui instruit la demande et qui prend la décision ?",
    "access": "Quels dossiers doivent être réservés à un service, un élu ou une personne extérieure ?",
}
UNKNOWN = {"je ne sais pas", "je sais pas", "passer", "plus tard", "a confirmer"}
INSEE = r"(?:\d{5}|2[AB]\d{3})"
UNAVAILABLE = "La recherche publique est indisponible. Vous pouvez continuer l’entretien ou la relancer."
MUNICIPAL_INTRODUCTION = re.compile(
    r"^(?:la\s+commune(?:\s+à\s+configurer)?\s+est|(?:nous\s+)?configurons)\s+",
    re.I,
)
FICTITIOUS_OPENING = re.compile(r"^([^.,!?\r\n]{1,140}),\s+((?:une\s+)?commune\s+fictive\b.*)", re.I | re.S)


class RevisionInput(BaseModel):
    model_config = ConfigDict(extra="forbid")
    revision: int = Field(strict=True, ge=0)


class MessageInput(RevisionInput):
    text: str = Field(strict=True, min_length=1, max_length=2000)
    commune_code: str | None = Field(default=None, pattern=r"^" + INSEE + r"$")


class DocumentInput(RevisionInput):
    filename: str = Field(strict=True, min_length=1, max_length=180)
    content_base64: str = Field(strict=True, min_length=1, max_length=((MAX_UPLOAD + 2) // 3) * 4)


class ReviewInput(RevisionInput):
    decision: Literal["confirmed", "excluded", "deferred", "pending"]
    label: str | None = Field(default=None, min_length=1, max_length=140)
    detail: str | None = Field(default=None, min_length=1, max_length=1000)
    parent_id: str | None = Field(default=None, pattern=r"^[A-Za-z0-9._:-]{1,100}$")


def _show(state):
    visible = {key: value for key, value in state.items() if not key.startswith("_")}
    visible["sources"] = [{**source, "excerpt": source.get("excerpt", "")[:1800]} for source in state["sources"]]
    return visible


def _published(db, tenant):
    row = db.execute("SELECT payload FROM municipal_enrollment_publications WHERE tenant_id=?", (tenant,)).fetchone()
    return json.loads(row["payload"]) if row else None


def published_enrollment(repo, tenant):
    """Trusted consumer after tenant read authorization. No drafts or source bodies are included."""
    with repo._lock:
        return _published(repo._db, tenant)


def has_enrollment_organigram(repo, tenant):
    with repo._lock:
        return repo._db.execute(
            "SELECT 1 FROM municipal_enrollment_publications WHERE tenant_id=?", (tenant,)
        ).fetchone() is not None


class MunicipalEnrollment:
    def __init__(self, repo, settings):
        self.repo, self.settings, self.tenant = repo, settings, settings.tenant_id
        with repo._transaction() as db:
            db.execute("""CREATE TABLE IF NOT EXISTS municipal_enrollment_drafts(
                tenant_id TEXT NOT NULL, owner_id TEXT NOT NULL, payload TEXT NOT NULL,
                PRIMARY KEY(tenant_id,owner_id))""")
            db.execute("""CREATE TABLE IF NOT EXISTS municipal_enrollment_publications(
                tenant_id TEXT PRIMARY KEY, payload TEXT NOT NULL)""")

    def _authorize(self, current):
        role = current.get("role")
        actor_id = current.get("actor_id")
        allowed = current.get("tenant_id") == self.tenant and role == "admin" and isinstance(actor_id, str) and bool(actor_id)
        if self.settings.mode == "demo":
            allowed = allowed and actor_id == "responsable-demo"
        else:
            identities = getattr(self.repo, "identity_store", None)
            allowed = allowed and self.settings.auth_required and self.settings.auth_mode == "oidc" and identities is not None
            if allowed:
                member = identities.get_active(actor_id)
                allowed = bool(member and member.get("role") == "admin")
        if not allowed:
            raise DomainError("forbidden", "L’entretien d’enrôlement est réservé à un administrateur de la collectivité.")
        return actor_id

    def _state(self, db, current):
        owner = self._authorize(current)
        row = db.execute("SELECT payload FROM municipal_enrollment_drafts WHERE tenant_id=? AND owner_id=?",
                         (self.tenant, owner)).fetchone()
        if row:
            return json.loads(row["payload"])
        previous = _published(db, self.tenant)
        return {
            "revision": 0, "stage": "interview", "commune": None, "commune_choices": [], "research": "idle",
            "messages": [{"role": "assistant", "text": "Quelle commune configure-t-on ? Indiquez son nom, son code postal ou son site."}],
            "sources": [], "items": [], "published_at": None, "published_items": [], "_answers": {},
            "_publication_base": previous["version"] if previous else None,
        }

    @staticmethod
    def _assert_revision(state, revision, *, allow_research_update=True):
        if revision == state["revision"] or (allow_research_update and revision == state.get("_research_previous_revision")):
            return
        raise DomainError("stale_revision", "L’entretien a changé depuis cet écran. Relisez la version actuelle.")

    @staticmethod
    def _assert_editable(state):
        if state["stage"] == "published":
            raise DomainError("invalid_state", "Cette configuration a déjà été publiée.")

    def _save(self, db, current, state, *, research=False):
        owner = self._authorize(current)
        if research:
            state["_research_previous_revision"] = state["revision"]
        else:
            state.pop("_research_previous_revision", None)
        state["revision"] += 1
        db.execute("""INSERT INTO municipal_enrollment_drafts(tenant_id,owner_id,payload) VALUES(?,?,?)
            ON CONFLICT(tenant_id,owner_id) DO UPDATE SET payload=excluded.payload""",
                   (self.tenant, owner, canonical_json(state)))
        return _show(state)

    def get(self, current):
        with self.repo._lock:
            return _show(self._state(self.repo._db, current))

    @staticmethod
    def _append(state, role, text):
        state["messages"].append({"role": role, "text": text})
        del state["messages"][:-48]

    @staticmethod
    def _source(state, kind, title, content):
        value = {"id": uuid4().hex, "kind": kind, "title": title, "excerpt": content}
        state["sources"].append(value)
        return value["id"]

    def _find_commune(self, text):
        from .enrollment_sources import HOSTNAME, lookup_communes

        if self.settings.mode == "demo":
            # The local demo never makes a public query about the conversation.
            return [{"name": "Keravel-sur-Rive", "code": None}]
        name = re.sub(r"^(?:la )?(?:mairie|ville|commune)\s+(?:de\s+|du\s+|d[’'])?", "", text, flags=re.I).strip()
        site = len(name) <= 512 and (name.startswith(("https://", "http://")) or HOSTNAME.fullmatch(name.partition("/")[0].lower()))
        civic_name = bool(name) and name[0].isalpha() and all(char.isalpha() or char in " '’-." for char in name)
        if not site and (len(name) > 85 or not (civic_name or re.fullmatch(INSEE, name.upper()))):
            return []
        try:
            return lookup_communes(name)[:8]
        except DomainError as error:
            if error.code in {"integration_unavailable", "invalid_input"}:
                return []
            raise

    def message(self, current, body):
        text = body.text.strip()
        if not text:
            raise DomainError("invalid_input", "Écrivez une réponse pour continuer.")
        with self.repo._lock:
            start = self._state(self.repo._db, current)
        self._assert_revision(start, body.revision)
        self._assert_editable(start)
        choices = None
        municipality, context = text, ""
        fictional = False
        if not start["commune"] and not body.commune_code:
            introduction = MUNICIPAL_INTRODUCTION.match(text)
            declaration = text[introduction.end():] if introduction else text
            fictitious_opening = FICTITIOUS_OPENING.match(declaration)
            if fictitious_opening:
                municipality, context = fictitious_opening.groups()
                municipality = municipality.strip()
                fictional = True
            elif introduction:
                parts = re.split(r"(?<=[.!?])\s+|[\r\n]+", declaration, maxsplit=1)
                municipality = parts[0].strip().rstrip(".!?")
                context = parts[1] if len(parts) == 2 else ""
                fictional = bool(re.search(r"\bcommune fictive\b", normalized(context)))
            if not start["commune_choices"]:
                choices = [] if fictional else self._find_commune(municipality)
        with self.repo._transaction() as db:
            state = self._state(db, current)
            self._assert_revision(state, body.revision)
            self._assert_editable(state)
            self._append(state, "user", text)
            if not state["commune"] or (body.commune_code and state["commune_choices"] and not state["commune"].get("code")):
                self._municipality_reply(state, municipality, body.commune_code, choices, context=context, fictional=fictional)
            elif body.commune_code:
                raise DomainError("invalid_input", "La commune de cet entretien est déjà sélectionnée.")
            else:
                self._interview_reply(state, text)
            return self._save(db, current, state)

    def _municipality_reply(self, state, text, code, choices, *, context="", fictional=False):
        matched = state["commune_choices"]
        entered_code = code or (text.upper() if re.fullmatch(INSEE, text.upper()) else None)
        selected = next((entry for entry in matched if entry["code"] == entered_code), None) if entered_code else None
        if matched and not selected:
            if code:
                raise DomainError("invalid_input", "Choisissez une commune dans les résultats proposés.")
            self._append(state, "assistant", "Choisissez la commune dans les résultats proposés ou indiquez son code INSEE.")
            return
        if choices and len(choices) > 1:
            state["commune_choices"] = choices
            self._append(state, "assistant", "Plusieurs communes correspondent. Choisissez celle à configurer pour éviter de mélanger leurs sources.")
            return
        if not selected and not choices:
            if not text.isprintable() or len(text) > 140 or any(char in text for char in "/@"):
                self._append(state, "assistant", "Indiquez le nom de la commune ou un code INSEE pour continuer.")
                return
            selected = {"name": text, "code": None}
            if fictional:
                selected["fictional"] = True
        already_started = state["commune"] is not None
        state["commune"] = selected or choices[0]
        state["commune_choices"] = []
        state["research"] = "pending" if state["commune"].get("code") or self.settings.mode == "demo" else "unavailable"
        self._source(state, "answer", "Commune indiquée pendant l’entretien", state["commune"]["name"])
        if context:
            self._source(state, "answer", "Contexte fourni en ouverture", context)
        status = (" La recherche publique peut commencer pendant notre échange." if state["research"] == "pending"
                  else " Je garde ce nom pour l’entretien. Les informations publiques restent à vérifier.")
        follow_up = "Reprenons là où nous en étions." if already_started else QUESTION_BY_TOPIC["services"]
        self._append(state, "assistant", f"Nous préparons l’espace de {state['commune']['name']}.{status} {follow_up}")

    def _interview_reply(self, state, text):
        if len([item for item in state["sources"] if item["kind"] == "answer"]) >= 22:
            raise DomainError("conversation_limit", "L’entretien contient assez de réponses. Préparez ou corrigez le brouillon.")
        remaining = [topic for topic in QUESTION_BY_TOPIC if topic not in state["_answers"]]
        topic = remaining[0] if remaining else None
        source_id = self._source(state, "answer", "Réponse pendant l’entretien", text)
        if topic:
            state["_answers"][topic] = "" if normalized(text).strip(".!?") in UNKNOWN else source_id
        if len(remaining) > 1:
            self._append(state, "assistant", QUESTION_BY_TOPIC[remaining[1]])
        elif state["stage"] == "review":
            self._append(state, "assistant", "Cette précision a été ajoutée aux sources. Vous pouvez l’utiliser pour corriger l’élément ou recalculer le brouillon.")
        else:
            self._append(state, "assistant", "Les premières informations sont prêtes. Vous pouvez encore joindre une pièce, ou préparer le brouillon pour le relire élément par élément.")

    def document(self, current, body):
        from .enrollment_sources import extract_source

        filename = body.filename.strip()
        if not filename or not filename.isprintable() or any(char in filename for char in "/\\:") or PurePath(filename).suffix.lower() not in SUPPORTED_TYPES:
            raise DomainError("invalid_input", "Choisissez un fichier PDF, DOCX, XLSX, CSV ou TXT.")
        with self.repo._lock:
            initial = self._state(self.repo._db, current)
        self._assert_revision(initial, body.revision)
        self._assert_editable(initial)
        if sum(source["kind"] == "document" for source in initial["sources"]) >= 10:
            raise DomainError("conversation_limit", "Dix pièces peuvent être relues dans un même entretien.")
        try:
            data = base64.b64decode(body.content_base64, validate=True)
        except (ValueError, binascii.Error):
            raise DomainError("invalid_input", "La pièce jointe est illisible.") from None
        if not data or len(data) > MAX_UPLOAD:
            raise DomainError("invalid_input", "La pièce jointe doit contenir au plus 2 Mo.")
        document = extract_source(filename, data)
        with self.repo._transaction() as db:
            state = self._state(db, current)
            self._assert_revision(state, body.revision)
            self._assert_editable(state)
            if document["id"] in {source["id"] for source in state["sources"]}:
                return _show(state)
            state["sources"].append(document)
            reply = ("L’extrait sera disponible pour la revue." if document.get("excerpt")
                     else "Le texte n’a pas pu être lu. Vous pouvez préciser dans le chat ce que la pièce indique.")
            self._append(state, "assistant", f"Pièce reçue : {filename}. {reply}")
            return self._save(db, current, state)

    def _research_sources(self, commune):
        if self.settings.mode == "demo":
            return [{"id": "web-keravel-fixture", "kind": "web", "title": "Site de la commune · document fictif",
                     "locator": "Services municipaux", "excerpt": "La commune fictive présente la Direction générale des services et le service Travaux."}]
        if not commune.get("code"):
            return []
        from .enrollment_sources import research_commune

        return research_commune(commune)

    def research(self, current, body):
        with self.repo._lock:
            start = self._state(self.repo._db, current)
        self._assert_editable(start)
        commune = start["commune"]
        if not commune:
            raise DomainError("invalid_state", "Choisissez la commune avant la recherche publique.")
        if commune.get("fictional"):
            return _show(start)
        original_commune = commune
        choices = []
        if not commune.get("code") and self.settings.mode != "demo":
            choices = self._find_commune(commune["name"])
            if len(choices) == 1:
                commune = choices[0]
                choices = []
        try:
            sources = self._research_sources(commune)
        except DomainError as error:
            if error.code != "integration_unavailable":
                raise
            sources = []
        with self.repo._transaction() as db:
            latest = self._state(db, current)
            if latest["commune"] != original_commune or latest["stage"] == "published":
                return _show(latest)
            latest["commune"] = commune
            latest["commune_choices"] = choices
            known = {source["id"] for source in latest["sources"]}
            new_sources = [source for source in sources[:10] if source["id"] not in known]
            if latest["research"] == "ready" and not new_sources:
                return _show(latest)
            latest["sources"].extend(new_sources)
            latest["research"] = "ready" if sources else "unavailable"
            if choices:
                message = "Plusieurs communes correspondent. Choisissez celle à configurer pour retrouver ses sources."
            elif new_sources:
                reopened = self._flag_research_conflicts(latest["items"], new_sources)
                message = "Les références publiques sont disponibles. Vous pouvez les ouvrir dans les sources."
                if reopened:
                    message += " Certains rattachements demandent une nouvelle vérification."
            else:
                message = UNAVAILABLE
            self._append(latest, "assistant", message)
            return self._save(db, current, latest, research=True)

    @classmethod
    def _flag_research_conflicts(cls, items, sources):
        positions = {item["id"]: item for item in items if item["group"] == "structure"}
        claims = relations(sources)
        canonical_units = {identifier("unit:" + label): claim for label, claim in claims.items()}
        reopened = set()
        for item in positions.values():
            claim = canonical_units.get(item["id"]) or claims.get(normalized(item["label"]))
            parent = positions.get(item.get("parent_id"))
            if not claim or not parent or item["decision"] not in {"confirmed", "pending"}:
                continue
            disputed = [ident for label, ids in claim["options"].items()
                        if normalized(label) != normalized(parent["label"]) for ident in ids]
            if disputed:
                item.update(decision="pending", new_evidence=True,
                            source_ids=list(dict.fromkeys(item["source_ids"] + disputed)))
                reopened.add(item["id"])
        cls._reopen_dependents(items, reopened)
        return bool(reopened)

    def draft(self, current, body):
        from .enrollment_sources import propose_items

        with self.repo._lock:
            start = self._state(self.repo._db, current)
        self._assert_revision(start, body.revision)
        self._assert_editable(start)
        if not start["commune"]:
            raise DomainError("invalid_state", "Choisissez la commune avant de préparer l’organigramme.")
        model = None
        if self.settings.mode != "demo":
            try:
                model = propose_items(self.settings, start)
            except DomainError as error:
                if error.code != "integration_unavailable":
                    raise
        with self.repo._transaction() as db:
            state = self._state(db, current)
            self._assert_revision(state, body.revision)
            self._assert_editable(state)
            items = prepare_outline(state, model, ALL_MODULE_KEYS)
            generated = {item["id"]: payload_hash(item) for item in items}
            state["items"] = self._merge_items(state["items"], items, state.get("_generated", {}), generated)
            state["_generated"] = generated
            state["stage"] = "review"
            self._append(state, "assistant", "Le brouillon est prêt. L’organigramme, les modules, les circuits et les profils d’accès sont à relire un à un.")
            return self._save(db, current, state)

    @classmethod
    def _merge_items(cls, previous, items, previous_generated, generated):
        latest = {item["id"]: item for item in previous}
        merged = []
        changed = set()
        regenerated_structure = []
        for item in items:
            old = latest.get(item["id"])
            if old and (previous_generated.get(item["id"]) == generated[item["id"]]
                        or old["decision"] in {"excluded", "deferred"}):
                merged.append(old)
            elif old and (old["decision"] == "confirmed" or old.get("new_evidence")):
                updated = {**old, "new_evidence": True,
                           "source_ids": list(dict.fromkeys(old["source_ids"] + item["source_ids"]))}
                changed.add(item["id"])
                merged.append(updated)
            else:
                merged.append(item)
                if item["group"] == "structure":
                    regenerated_structure.append(item)
        active = {item["id"] for item in merged}
        merged.extend(old for old in previous if old["id"] not in active and old["decision"] in {"confirmed", "deferred", "excluded"})
        structures = {item["id"]: item for item in merged if item["group"] == "structure"}
        root = next((item["id"] for item in structures.values() if not item.get("parent_id")), None)
        for item in regenerated_structure:
            if not cls._creates_hierarchy_cycle(structures, item["id"], item.get("parent_id")):
                continue
            parent = (latest.get(item["id"]) or {}).get("parent_id")
            if parent not in structures or cls._creates_hierarchy_cycle(structures, item["id"], parent):
                parent = root
            item.update(parent_id=parent, dependencies=[parent] if parent else [], new_evidence=True)
            item["detail"] = "La suggestion de rattachement formerait une boucle. Vérifiez le rattachement avant de confirmer."
            changed.add(item["id"])
        for item in merged:
            if item["id"] in changed:
                item["decision"] = "pending"
        cls._reopen_dependents(merged, changed)
        return merged

    @staticmethod
    def _reopen_dependents(items, changed):
        frontier = set(changed)
        while frontier:
            reopened = {item["id"] for item in items if item["decision"] == "confirmed" and set(item["dependencies"]) & frontier}
            for item in items:
                if item["id"] in reopened:
                    item["decision"] = "pending"
            frontier = reopened - changed
            changed.update(reopened)

    def review(self, current, item_id, body):
        with self.repo._transaction() as db:
            state = self._state(db, current)
            self._assert_revision(state, body.revision, allow_research_update=False)
            self._assert_editable(state)
            item = next((value for value in state["items"] if value["id"] == item_id), None)
            if item is None:
                raise DomainError("not_found", "Cette proposition ne fait pas partie de votre brouillon.")
            changed = False
            detail_changed = False
            for field in ("label", "detail"):
                value = getattr(body, field)
                if value is not None:
                    value = value.strip()
                    if not value or any(not char.isprintable() and not (field == "detail" and char in "\r\n\t") for char in value):
                        raise DomainError("invalid_input", "Utilisez un texte lisible pour la correction.")
                    if item[field] != value:
                        item[field] = value
                        changed = True
                        detail_changed = field == "detail"
            if body.parent_id is not None and body.parent_id != item.get("parent_id"):
                parent = self._change_parent(state["items"], item, body.parent_id)
                if not detail_changed:
                    item["detail"] = f"Rattachement choisi pendant la revue : {parent['label']}."
                changed = True
            previous = item["decision"]
            item["decision"] = body.decision
            item.pop("new_evidence", None)
            if changed or (previous == "confirmed" and body.decision != "confirmed"):
                self._reopen_dependents(state["items"], {item_id})
            return self._save(db, current, state)

    @classmethod
    def _change_parent(cls, items, item, parent_id):
        structures = {entry["id"]: entry for entry in items if entry["group"] == "structure"}
        if item["id"] not in structures or not item.get("parent_id") or parent_id not in structures:
            raise DomainError("invalid_input", "Le rattachement doit viser un poste ou un service de l’organigramme.")
        if cls._creates_hierarchy_cycle(structures, item["id"], parent_id):
            raise DomainError("invalid_input", "Ce rattachement créerait une boucle dans l’organigramme.")
        item["parent_id"] = parent_id
        item["dependencies"] = [parent_id]
        return structures[parent_id]

    @staticmethod
    def _creates_hierarchy_cycle(structures, item_id, parent_id):
        ancestor = parent_id
        visited = {item_id}
        while ancestor in structures:
            if ancestor in visited:
                return True
            visited.add(ancestor)
            ancestor = structures[ancestor].get("parent_id")
        return False

    def publish(self, current, body):
        with self.repo._transaction() as db:
            state = self._state(db, current)
            if state["stage"] == "published" and body.revision in {state["revision"], state["revision"] - 1}:
                return _show(state)
            if state["revision"] != body.revision:
                raise DomainError("stale_revision", "Relisez la dernière version avant de publier.")
            self._assert_editable(state)
            if state["research"] == "pending":
                raise DomainError("invalid_state", "Attendez les résultats de la recherche publique avant de publier.")
            if state["stage"] != "review" or any(item["decision"] == "pending" for item in state["items"]):
                raise DomainError("invalid_state", "Confirmez, écartez ou reportez les propositions en attente avant de publier.")
            accepted = [item for item in state["items"] if item["decision"] == "confirmed"]
            accepted_ids = {item["id"] for item in accepted}
            structures = {item["id"]: item for item in accepted if item["group"] == "structure"}
            if not structures:
                raise DomainError("invalid_state", "Confirmez la structure de la mairie avant de publier.")
            if any(set(item["dependencies"]) - accepted_ids for item in accepted):
                raise DomainError("invalid_state", "Certaines propositions confirmées dépendent d’éléments reportés ou écartés.")
            if any(self._creates_hierarchy_cycle(structures, item_id, item.get("parent_id"))
                   for item_id, item in structures.items()):
                raise DomainError("invalid_state", "Les rattachements confirmés forment une boucle. Corrigez l’organigramme avant de publier.")
            previous = _published(db, self.tenant)
            if (previous["version"] if previous else None) != state["_publication_base"]:
                raise DomainError("stale_revision", "Une autre configuration a été publiée. Contactez le référent de votre collectivité pour la relire.")
            now = utc_now()
            commune_name = (state.get("commune") or {}).get("name") or ""
            result = {"version": uuid4().hex, "commune": state["commune"], "items": accepted, "published_at": now}
            self._activate_modules(db, accepted, now, commune_name=commune_name)
            if commune_name and db.execute("SELECT 1 FROM sqlite_master WHERE type='table' AND name='organization_profiles'").fetchone():
                db.execute("UPDATE organization_profiles SET name=? WHERE tenant_id=?", (commune_name, self.tenant))
            db.execute("""INSERT INTO municipal_enrollment_publications(tenant_id,payload) VALUES(?,?)
                ON CONFLICT(tenant_id) DO UPDATE SET payload=excluded.payload""", (self.tenant, canonical_json(result)))
            db.execute("INSERT INTO organization_audit VALUES(?,?,?,?,?,?,?)", (
                uuid4().hex, self.tenant, "enrollment.publish", self._authorize(current),
                canonical_json({"version": state["_publication_base"]}),
                canonical_json({"version": result["version"], "items": len(accepted), "digest": payload_hash(result)}), now,
            ))
            state.update(stage="published", published_at=now, published_items=accepted, _publication_base=result["version"])
            return self._save(db, current, state)

    def reopen(self, current, body):
        with self.repo._transaction() as db:
            state = self._state(db, current)
            self._assert_revision(state, body.revision, allow_research_update=False)
            if state["stage"] != "published":
                raise DomainError("invalid_state", "Cette configuration est déjà ouverte pour modification.")
            previous = _published(db, self.tenant)
            state["stage"] = "review"
            state["_publication_base"] = previous["version"] if previous else state.get("_publication_base")
            now = utc_now()
            db.execute("INSERT INTO organization_audit VALUES(?,?,?,?,?,?,?)", (
                uuid4().hex, self.tenant, "enrollment.reopen", self._authorize(current),
                canonical_json({"version": state["_publication_base"]}),
                canonical_json({"stage": "review"}), now,
            ))
            return self._save(db, current, state)

    def _activate_modules(self, db, accepted, now, *, commune_name: str = ""):
        modules = {item.get("module_key") for item in accepted if item["group"] == "modules"} & set(ALL_MODULE_KEYS)
        if not modules:
            return
        if not db.execute("SELECT 1 FROM sqlite_master WHERE type='table' AND name='organization_module_configs'").fetchone():
            return
        row = db.execute("SELECT enabled_modules_json FROM organization_module_configs WHERE tenant_id=?", (self.tenant,)).fetchone()
        if not row:
            initial = sorted(set(CORE_LOCKED_KEYS) | modules)
            db.execute(
                """INSERT INTO organization_module_configs
                   (tenant_id, name, insee_code, stratum, email_domain, enabled_modules_json, created_at, updated_at)
                   VALUES (?, ?, '', '3500-15000', '', ?, ?, ?)""",
                (self.tenant, commune_name or "Collectivité territoriale", canonical_json(initial), now, now),
            )
            return
        enabled = set(json.loads(row["enabled_modules_json"]))
        desired = set(CORE_LOCKED_KEYS) | enabled | modules
        if desired != enabled:
            db.execute("UPDATE organization_module_configs SET enabled_modules_json=?,updated_at=? WHERE tenant_id=?",
                       (canonical_json(sorted(desired)), now, self.tenant))


def register_municipal_enrollment_routes(app, repo, settings, actor):
    router = APIRouter(prefix="/api/v1/municipal-enrollment")
    service = MunicipalEnrollment(repo, settings)

    @router.get("")
    def get_enrollment(current=Depends(actor)):
        return service.get(current)

    @router.post("/messages")
    def add_message(body: MessageInput, current=Depends(actor)):
        return service.message(current, body)

    @router.post("/documents")
    def add_document(body: DocumentInput, current=Depends(actor)):
        return service.document(current, body)

    @router.post("/research")
    def look_up_municipality(body: RevisionInput, current=Depends(actor)):
        return service.research(current, body)

    @router.post("/draft")
    def prepare_draft(body: RevisionInput, current=Depends(actor)):
        return service.draft(current, body)

    @router.patch("/items/{item_id}")
    def review_item(item_id: str, body: ReviewInput, current=Depends(actor)):
        return service.review(current, item_id, body)

    @router.post("/publish")
    def publish_enrollment(body: RevisionInput, current=Depends(actor)):
        return service.publish(current, body)

    @router.post("/reopen")
    def reopen_enrollment(body: RevisionInput, current=Depends(actor)):
        return service.reopen(current, body)

    app.include_router(router)
    return service
