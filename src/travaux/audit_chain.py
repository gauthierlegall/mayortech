"""Chaîne d'audit cryptographique SHA-256 et Export Souverain Anti-Lock-In (Lot v3.4).

Implémente :
1. Chaînage inaltérable de visas et scellements juridiques (Hash-Chain SHA-256) :
   prev_hash -> entry_hash calculé déterministement pour chaque entrée.
2. Vérification mathématique d'intégrité de bout en bout (GET /api/v1/audit/verify).
3. Générateur d'Export Souverain Ouvert (POST /api/v1/organizations/current/sovereign-export) :
   Génère une archive ZIP ouverte complète (actes HTML/PDF, BPMN 2.0 XML, CSV structurés,
   journal d'audit JSON vérifié et manifeste de réversibilité).
"""

from __future__ import annotations

import csv
import hashlib
import html
import io
import json
import re
import sqlite3
from typing import Any, Dict, List, Optional
import zipfile

from fastapi import FastAPI, Request, Response
from fastapi.responses import JSONResponse

from .domain import DomainError, utc_now
from .project_access import access_scope
from .mandat_demo import fictionalize_fixture, is_mandat_demo

GENESIS_PREV_HASH = "0" * 64


def _is_social_audit_entry(entry):
    details = entry.get("details") or {}
    return (
        str(entry.get("document_ref", "")).startswith("CCAS-")
        or entry.get("action") in {"rgpd_consultation_dossier_ccas", "rgpd_consultation_dossiers_familles"}
        or details.get("commission_id") in {"commission-2", "comm_solidarites_enfance", "enfance_sociale"}
    )

AUDIT_CHAIN_SCHEMA = """
CREATE TABLE IF NOT EXISTS audit_chain_entries (
    tenant_id TEXT NOT NULL,
    chain_index INTEGER NOT NULL,
    entry_id TEXT NOT NULL,
    timestamp TEXT NOT NULL,
    actor_id TEXT NOT NULL,
    actor_name TEXT NOT NULL DEFAULT '',
    actor_role TEXT NOT NULL DEFAULT '',
    action TEXT NOT NULL,
    document_ref TEXT NOT NULL,
    document_sha256 TEXT NOT NULL,
    details_json TEXT NOT NULL DEFAULT '{}',
    prev_hash TEXT NOT NULL,
    entry_hash TEXT NOT NULL,
    PRIMARY KEY(tenant_id, chain_index)
);
CREATE INDEX IF NOT EXISTS idx_audit_chain_tenant ON audit_chain_entries(tenant_id, chain_index);
"""


def compute_entry_hash(
    chain_index: int,
    timestamp: str,
    actor_id: str,
    action: str,
    document_ref: str,
    document_sha256: str,
    prev_hash: str,
    tenant_id: str = "",
    actor_name: str = "",
    actor_role: str = "",
    details: Optional[Dict[str, Any]] = None,
) -> str:
    """Calcule le hash SHA-256 d'une entrée chaînée avec sérialisation canonique."""
    canon_details = json.dumps(details or {}, sort_keys=True, separators=(",", ":"))
    payload = f"{tenant_id}|{chain_index}|{timestamp}|{actor_id}|{actor_name}|{actor_role}|{action}|{document_ref}|{document_sha256}|{canon_details}|{prev_hash}"
    return hashlib.sha256(payload.encode("utf-8")).hexdigest()


class AuditChainRepository:
    def __init__(self, repo: Any):
        self._repo = repo
        self._init_schema()

    def _init_schema(self):
        with self._repo._lock:
            self._repo._db.execute("""
            CREATE TABLE IF NOT EXISTS audit_chain_entries (
                tenant_id TEXT NOT NULL,
                chain_index INTEGER NOT NULL,
                entry_id TEXT NOT NULL,
                timestamp TEXT NOT NULL,
                actor_id TEXT NOT NULL,
                actor_name TEXT NOT NULL DEFAULT '',
                actor_role TEXT NOT NULL DEFAULT '',
                action TEXT NOT NULL,
                document_ref TEXT NOT NULL,
                document_sha256 TEXT NOT NULL,
                details_json TEXT NOT NULL DEFAULT '{}',
                prev_hash TEXT NOT NULL,
                entry_hash TEXT NOT NULL,
                PRIMARY KEY(tenant_id, chain_index)
            )
            """)
            self._repo._db.execute(
                "CREATE INDEX IF NOT EXISTS idx_audit_chain_tenant ON audit_chain_entries(tenant_id, chain_index)"
            )

    def append_entry(
        self,
        tenant_id: str,
        actor_id: str,
        action: str,
        document_ref: str,
        document_sha256: str,
        actor_name: str = "",
        actor_role: str = "",
        details: Optional[Dict[str, Any]] = None,
        custom_timestamp: Optional[str] = None,
    ) -> Dict[str, Any]:
        timestamp = custom_timestamp or utc_now()
        details_json = json.dumps(details or {}, ensure_ascii=False)

        with self._repo._transaction() as db:
            row = db.execute(
                """
                SELECT chain_index, entry_hash
                FROM audit_chain_entries
                WHERE tenant_id = ?
                ORDER BY chain_index DESC
                LIMIT 1
                """,
                (tenant_id,),
            ).fetchone()

            if row is None:
                new_index = 1
                prev_hash = GENESIS_PREV_HASH
            else:
                new_index = row[0] + 1
                prev_hash = row[1]

            entry_id = f"AUDIT-{new_index:05d}"
            entry_hash = compute_entry_hash(
                chain_index=new_index,
                timestamp=timestamp,
                actor_id=actor_id,
                action=action,
                document_ref=document_ref,
                document_sha256=document_sha256,
                prev_hash=prev_hash,
                tenant_id=tenant_id,
                actor_name=actor_name,
                actor_role=actor_role,
                details=details,
            )

            db.execute(
                """
                INSERT INTO audit_chain_entries (
                    tenant_id, chain_index, entry_id, timestamp, actor_id,
                    actor_name, actor_role, action, document_ref, document_sha256,
                    details_json, prev_hash, entry_hash
                ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
                """,
                (
                    tenant_id,
                    new_index,
                    entry_id,
                    timestamp,
                    actor_id,
                    actor_name,
                    actor_role,
                    action,
                    document_ref,
                    document_sha256,
                    details_json,
                    prev_hash,
                    entry_hash,
                ),
            )

        return {
            "chain_index": new_index,
            "entry_id": entry_id,
            "timestamp": timestamp,
            "actor_id": actor_id,
            "actor_name": actor_name,
            "actor_role": actor_role,
            "action": action,
            "document_ref": document_ref,
            "document_sha256": document_sha256,
            "details": details or {},
            "prev_hash": prev_hash,
            "entry_hash": entry_hash,
        }

    def list_entries(self, tenant_id: str) -> List[Dict[str, Any]]:
        with self._repo._lock:
            db = self._repo._db
            rows = db.execute(
                """
                SELECT chain_index, entry_id, timestamp, actor_id, actor_name,
                       actor_role, action, document_ref, document_sha256,
                       details_json, prev_hash, entry_hash
                FROM audit_chain_entries
                WHERE tenant_id = ?
                ORDER BY chain_index ASC
                """,
                (tenant_id,),
            ).fetchall()

            return [
                {
                    "chain_index": r[0],
                    "entry_id": r[1],
                    "timestamp": r[2],
                    "actor_id": r[3],
                    "actor_name": r[4],
                    "actor_role": r[5],
                    "action": r[6],
                    "document_ref": r[7],
                    "document_sha256": r[8],
                    "details": json.loads(r[9]),
                    "prev_hash": r[10],
                    "entry_hash": r[11],
                }
                for r in rows
            ]

    def verify_chain(self, tenant_id: str) -> Dict[str, Any]:
        """Vérifie mathématiquement toute la chaîne de hashs."""
        entries = self.list_entries(tenant_id)
        if not entries:
            return {
                "valid": True,
                "total_entries": 0,
                "genesis_hash": GENESIS_PREV_HASH,
                "head_hash": GENESIS_PREV_HASH,
                "verified_at": utc_now(),
                "message": "Chaîne d'audit vide.",
            }

        expected_prev = GENESIS_PREV_HASH
        for idx, entry in enumerate(entries):
            # 1. Vérification du lien avec l'entrée précédente
            if entry["prev_hash"] != expected_prev:
                err_msg = f"Rupture de chaîne à l'index {entry['chain_index']} : prev_hash attendu {expected_prev}, trouvé {entry['prev_hash']}"
                return {
                    "valid": False,
                    "corrupted_index": entry["chain_index"],
                    "error": err_msg,
                    "message": err_msg,
                    "verified_at": utc_now(),
                }

            # 2. Recalcul déterministe du hash
            recomputed = compute_entry_hash(
                chain_index=entry["chain_index"],
                timestamp=entry["timestamp"],
                actor_id=entry["actor_id"],
                action=entry["action"],
                document_ref=entry["document_ref"],
                document_sha256=entry["document_sha256"],
                prev_hash=entry["prev_hash"],
                tenant_id=tenant_id,
                actor_name=entry.get("actor_name", ""),
                actor_role=entry.get("actor_role", ""),
                details=entry.get("details"),
            )
            if recomputed != entry["entry_hash"]:
                err_msg = f"Altération cryptographique à l'index {entry['chain_index']} : hash recalculé {recomputed} != hash enregistré {entry['entry_hash']}"
                return {
                    "valid": False,
                    "corrupted_index": entry["chain_index"],
                    "error": err_msg,
                    "message": err_msg,
                    "verified_at": utc_now(),
                }

            expected_prev = entry["entry_hash"]

        return {
            "valid": True,
            "total_entries": len(entries),
            "genesis_hash": GENESIS_PREV_HASH,
            "head_hash": entries[-1]["entry_hash"],
            "first_timestamp": entries[0]["timestamp"],
            "latest_timestamp": entries[-1]["timestamp"],
            "verified_at": utc_now(),
            "standard": "ISO/IEC 19510 & Hash-Chain SHA-256",
            "message": "Intégrité mathématique de la chaîne d'audit vérifiée avec succès (0 altération détectée).",
        }

    def seed_default_audit_chain(self, tenant_id: str, *, mandat_demo: bool = False):
        """Initialise la chaîne d'audit avec les visas de démonstration de Plougastel."""
        entries = self.list_entries(tenant_id)
        if entries:
            return

        seeds = [
            (
                "guichetier-ads",
                "depot",
                "PC-2026-042",
                "4e9f1a8b2d7c03e54e9f1a8b2d7c03e5",
                "Ronan LE GALL",
                "Guichetier ADS",
                {"motif": "Dépôt Cerfa 13406*12 horodaté au guichet unique"},
                "2026-11-17T10:15:00Z",
            ),
            (
                "instructrice-ads",
                "visa",
                "PC-2026-042",
                "7d2e9a1c8f4b5e6a0d3f2b1c8e7a6d5f",
                "Gwenn LE BIHAN",
                "Instructrice ADS",
                {"motif": "Instruction réglementaire favorable sous délai légal 1 mois"},
                "2026-11-18T14:20:00Z",
            ),
            (
                "chef-ctm",
                "visa",
                "ARR-2026-019",
                "8c3b2e5f1a9d47c68c3b2e5f1a9d47c6",
                "Erwan KERVELLA",
                "Responsable CTM",
                {"motif": "Avis technique favorable pour signalisation et déviation"},
                "2026-11-19T09:45:00Z",
            ),
            (
                "dgs-plougastel",
                "visa",
                "MP-2026-008",
                "3d9f7a2b1c8e54a03d9f7a2b1c8e54a0",
                "Laurence Bernard",
                "Directrice Générale des Services",
                {"motif": "Contrôle financier DGS accordé sans réserve"},
                "2026-11-19T10:15:00Z",
            ),
            (
                "dgs-plougastel",
                "visa",
                "PC-2026-042",
                "9f86d081884c7d659a2feaa0c55ad015",
                "Laurence Bernard",
                "Directrice Générale des Services",
                {"motif": "Modification coquille en relecture v1.1 scellée"},
                "2026-11-20T08:30:00Z",
            ),
        ]

        for s in (fictionalize_fixture(seeds) if mandat_demo else seeds):
            self.append_entry(
                tenant_id=tenant_id,
                actor_id=s[0],
                action=s[1],
                document_ref=s[2],
                document_sha256=s[3],
                actor_name=s[4],
                actor_role=s[5],
                details=s[6],
                custom_timestamp=s[7],
            )

    def generate_sovereign_export(self, tenant_id: str) -> bytes:
        """Exporte les sections de la recette dans des formats ouverts."""
        buffer = io.BytesIO()
        verification = self.verify_chain(tenant_id)
        if not verification["valid"]:
            raise DomainError("export_unavailable", "La chaîne d’audit ne peut pas être vérifiée.")
        entries = self.list_entries(tenant_id)

        # Exclure les entrées CCAS / secret L.226-13 de l'export souverain communicable
        filtered_entries = [
            e for e in entries
            if not _is_social_audit_entry(e)
            and (not isinstance(e.get("details"), dict) or e.get("details", {}).get("visibility") != "restricted")
        ]

        # Résolution du nom officiel de la collectivité
        org_name = tenant_id
        try:
            with self._repo._lock:
                db = self._repo._db
                row = db.execute("SELECT name FROM organization_profiles WHERE tenant_id = ?", (tenant_id,)).fetchone()
                if row and row[0]:
                    org_name = row[0]
        except (TypeError, ValueError, sqlite3.Error) as exc:
            raise DomainError("export_unavailable", "Les informations de la collectivité sont indisponibles.") from exc

        with zipfile.ZipFile(buffer, "w", zipfile.ZIP_DEFLATED) as zf:
            # 1. Manifeste et documentation ouverte
            readme_text = f"""# EXPORT DE RECETTE MANDAT · {org_name.upper()}

Date d'exportation {utc_now()}

1. /audit/ contient les vérifications et les entrées communicables du journal interne.
2. /actes/ contient les projets d’actes de recette au format HTML.
3. /workflows/ contient les définitions BPMN enregistrées.
4. /registres/ contient les tableaux CSV disponibles dans cette recette.

Cette archive de recette couvre les sections ci-dessus et exclut les données confidentielles.
"""
            zf.writestr("README_REVERSIBILITE.md", readme_text)

            # 2. Section Audit et chaîne SHA-256 (hors CCAS)
            audit_json = json.dumps(filtered_entries, indent=2, ensure_ascii=False)
            zf.writestr("audit/journal_audit_chaine_sha256.json", audit_json)

            excluded_count = len(entries) - len(filtered_entries)
            verification_data = {
                "collectivite": org_name,
                "tenant_id": tenant_id,
                "verified_at": utc_now(),
                "audit_verification": verification,
                "exported_entries": len(filtered_entries),
                "excluded_confidential_entries": excluded_count,
                "subset_chain_contiguous": excluded_count == 0,
                "subset_note": (
                    "Les écritures confidentielles (CCAS / données restreintes, art. L.226-13) "
                    "ont été exclues de cet export communicable ; la chaîne complète reste vérifiée en interne."
                    if excluded_count > 0
                    else "Chaîne complète exportée sans exclusion."
                ),
                "purpose": "Vérification interne de la chaîne de hachage",
            }
            zf.writestr("audit/verification_integrite.json", json.dumps(verification_data, indent=2, ensure_ascii=False))

            audit_csv = io.StringIO()
            aw = csv.writer(audit_csv)
            aw.writerow(["chain_index", "entry_id", "timestamp", "actor_id", "actor_name", "actor_role", "action", "document_ref", "document_sha256", "prev_hash", "entry_hash"])
            for e in filtered_entries:
                aw.writerow([e["chain_index"], e["entry_id"], e["timestamp"], e["actor_id"], e["actor_name"], e["actor_role"], e["action"], e["document_ref"], e["document_sha256"], e["prev_hash"], e["entry_hash"]])
            zf.writestr("audit/journal_audit.csv", audit_csv.getvalue())

            # 3. Section Actes municipaux réels depuis SQLite (hors CCAS)
            try:
                with self._repo._lock:
                    db = self._repo._db
                    wf_rows = db.execute(
                        """SELECT i.id, i.business_key, i.title, i.variables_json, d.commission_id
                           FROM workflow_instances i
                           LEFT JOIN workflow_definitions d ON d.id = i.definition_id
                           WHERE i.tenant_id = ?
                           ORDER BY i.created_at ASC""",
                        (tenant_id,),
                    ).fetchall()
                    for r in wf_rows:
                        if (
                            r["commission_id"] in ("commission-2", "comm_solidarites_enfance", "enfance_sociale")
                            or (r["business_key"] and r["business_key"].startswith("CCAS-"))
                        ):
                            continue
                        ref = r["business_key"] or r["id"]
                        title = r["title"] or "Acte municipal"
                        vars_dict = json.loads(r["variables_json"]) if r["variables_json"] else {}
                        content = vars_dict.get("contenu_acte") or vars_dict.get("previewArticle") or ""
                        safe_ref = re.sub(r"[^A-Za-z0-9._-]", "_", ref)
                        act_html = f"""<!DOCTYPE html>
<html lang="fr"><head><meta charset="UTF-8"><title>{html.escape(ref)}</title></head>
<body style="font-family:serif; max-width:800px; margin:40px auto; line-height:1.6;">
<h1>{html.escape(org_name).upper()}</h1>
<h2>Projet d’acte de recette n° {html.escape(ref)}</h2>
<p>{html.escape(title)}</p>
<div>{html.escape(content)}</div>
</body></html>"""
                        zf.writestr(f"actes/{safe_ref}.html", act_html)

                    p_rows = db.execute(
                        """SELECT p.id, p.reference, p.name, p.description, p.commission_id
                           FROM projects p
                           WHERE p.tenant_id = ? AND (p.reference LIKE 'ARR-%' OR p.reference LIKE 'PC-%' OR p.reference LIKE 'DELIB-%')
                           ORDER BY p.created_at ASC""",
                        (tenant_id,),
                    ).fetchall()
                    for p in p_rows:
                        if (
                            p["commission_id"] in ("commission-2", "comm_solidarites_enfance", "enfance_sociale")
                            or (p["reference"] and p["reference"].startswith("CCAS-"))
                        ):
                            continue
                        ref = p["reference"] or p["id"]
                        safe_ref = re.sub(r"[^A-Za-z0-9._-]", "_", ref)
                        if f"actes/{safe_ref}.html" not in zf.namelist():
                            act_html = f"""<!DOCTYPE html>
<html lang="fr"><head><meta charset="UTF-8"><title>{html.escape(ref)}</title></head>
<body style="font-family:serif; max-width:800px; margin:40px auto; line-height:1.6;">
<h1>{html.escape(org_name).upper()}</h1>
<h2>Projet d’acte de recette n° {html.escape(ref)}</h2>
<p>{html.escape(p['name'] or '')}</p>
<div>{html.escape(p['description'] or '')}</div>
</body></html>"""
                            zf.writestr(f"actes/{safe_ref}.html", act_html)
            except (TypeError, ValueError, sqlite3.Error) as exc:
                raise DomainError("export_unavailable", "Une section de l’archive de recette est indisponible.") from exc

            # 4. Section Workflows BPMN 2.0 (depuis SQLite workflow_definitions et versions réelles)
            wf_csv = io.StringIO()
            wfw = csv.writer(wf_csv)
            wfw.writerow(["id", "key", "name", "category", "commission_id", "current_version", "created_at"])
            primary_bpmn = None
            try:
                with self._repo._lock:
                    db = self._repo._db
                    wf_rows = db.execute(
                        """SELECT d.id, d.key, d.name, d.category, d.commission_id, d.current_version, d.created_at, v.bpmn_xml
                           FROM workflow_definitions d
                           LEFT JOIN workflow_versions v ON v.definition_id = d.id AND v.version_number = d.current_version
                           WHERE d.tenant_id = ? ORDER BY d.name""",
                        (tenant_id,),
                    ).fetchall()
                    for wfr in wf_rows:
                        wfw.writerow([wfr[0], wfr[1], wfr[2], wfr[3], wfr[4], wfr[5], wfr[6]])
                        if wfr[7]:
                            safe_key = re.sub(r"[^A-Za-z0-9._-]", "_", str(wfr[1]))
                            zf.writestr(f"workflows/{safe_key}.bpmn20.xml", wfr[7])
                            if not primary_bpmn:
                                primary_bpmn = wfr[7]
            except (TypeError, ValueError, sqlite3.Error) as exc:
                raise DomainError("export_unavailable", "Une section de l’archive de recette est indisponible.") from exc
            zf.writestr("registres/workflows_circuits.csv", wf_csv.getvalue())

            if primary_bpmn:
                zf.writestr("workflows/circuits_validation_bpmn20.xml", primary_bpmn)

            # 5. Section Registres CSV réels depuis SQLite (projects, council_agenda_items, directory)
            # Projets / Chantiers (hors CCAS et dossiers confidentiels)
            projects_csv = io.StringIO()
            pw = csv.writer(projects_csv)
            pw.writerow(["id", "reference", "name", "description", "status", "created_at"])
            try:
                with self._repo._lock:
                    db = self._repo._db
                    p_rows = db.execute(
                        """SELECT id, reference, name, description, status, created_at
                           FROM projects
                           WHERE tenant_id = ?
                             AND commission_id NOT IN ('commission-2', 'comm_solidarites_enfance', 'enfance_sociale')
                             AND (visibility != 'restricted' OR visibility IS NULL)
                             AND (reference NOT LIKE 'CCAS-%' OR reference IS NULL)
                           ORDER BY reference""",
                        (tenant_id,),
                    ).fetchall()
                    for pr in p_rows:
                        pw.writerow([pr[0], pr[1], pr[2], pr[3], pr[4], pr[5]])
            except (TypeError, ValueError, sqlite3.Error) as exc:
                raise DomainError("export_unavailable", "Une section de l’archive de recette est indisponible.") from exc
            zf.writestr("registres/projets_chantiers.csv", projects_csv.getvalue())
            zf.writestr("registres/dossiers_registre.csv", projects_csv.getvalue())

            # Délibérations du conseil
            delibs_csv = io.StringIO()
            cw = csv.writer(delibs_csv)
            cw.writerow(["session_id", "deliberation_ref", "item_order", "title", "rapporteur", "vote_result", "votes_pour", "votes_contre", "votes_abstention", "votes_nppv", "teletransmission_megalis"])
            try:
                with self._repo._lock:
                    db = self._repo._db
                    c_rows = db.execute(
                        """SELECT session_id, deliberation_ref, item_order, title, rapporteur,
                                  vote_result, votes_pour, votes_contre, votes_abstention, votes_nppv,
                                  transmission_megalis_status
                           FROM council_agenda_items WHERE tenant_id = ? ORDER BY session_id, item_order""",
                        (tenant_id,),
                    ).fetchall()
                    for cr in c_rows:
                        cw.writerow([cr[0], cr[1], cr[2], cr[3], cr[4], cr[5], cr[6], cr[7], cr[8], cr[9], cr[10]])
            except (TypeError, ValueError, sqlite3.Error) as exc:
                raise DomainError("export_unavailable", "Une section de l’archive de recette est indisponible.") from exc
            zf.writestr("registres/deliberations_conseil.csv", delibs_csv.getvalue())

            # Annuaire agents & élus
            dir_csv = io.StringIO()
            dw = csv.writer(dir_csv)
            dw.writerow(["matricule", "nom", "prenom", "email", "statut", "direction", "poste", "commission_id", "niveau", "role", "active"])
            try:
                with self._repo._lock:
                    db = self._repo._db
                    d_rows = db.execute(
                        """SELECT matricule, nom, prenom, email, statut, direction, poste, commission_id, niveau, role, active
                           FROM municipal_directory_entries WHERE tenant_id = ? ORDER BY matricule""",
                        (tenant_id,),
                    ).fetchall()
                    for dr in d_rows:
                        dw.writerow([dr[0], dr[1], dr[2], dr[3], dr[4], dr[5], dr[6], dr[7], dr[8], dr[9], bool(dr[10])])
            except (TypeError, ValueError, sqlite3.Error) as exc:
                raise DomainError("export_unavailable", "Une section de l’archive de recette est indisponible.") from exc
            zf.writestr("registres/annuaire_agents_elus.csv", dir_csv.getvalue())

        buffer.seek(0)
        return buffer.getvalue()


def register_audit_chain_routes(app: FastAPI, repo: Any, tenant: str, actor: Any, settings: Any):
    """Enregistre les routes de la chaîne d'audit et de l'export souverain."""
    audit_chain = AuditChainRepository(repo)
    if settings.mode in {"demo", "public_demo"}:
        audit_chain.seed_default_audit_chain(tenant, mandat_demo=is_mandat_demo(settings))

    @app.get("/api/v1/audit/verify")
    def api_verify_audit_chain(request: Request):
        actor(request)
        return JSONResponse(audit_chain.verify_chain(tenant))

    @app.get("/api/v1/audit/entries")
    def api_list_audit_entries(request: Request):
        current = actor(request)
        entries = audit_chain.list_entries(tenant)
        if not access_scope(repo, current).commission_capabilities("commission-2").get("can_read"):
            entries = [entry for entry in entries if not _is_social_audit_entry(entry)]
        return JSONResponse({"entries": entries, "total": len(entries)})

    @app.post("/api/v1/organizations/current/sovereign-export")
    def api_sovereign_export(request: Request):
        actor(request)
        zip_bytes = audit_chain.generate_sovereign_export(tenant)
        filename = f"export_souverain_recette_{utc_now()[:10]}.zip"
        return Response(
            content=zip_bytes,
            media_type="application/zip",
            headers={"Content-Disposition": f'attachment; filename="{filename}"'},
        )

    return audit_chain
