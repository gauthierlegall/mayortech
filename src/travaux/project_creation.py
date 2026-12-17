"""Initial form values become explicit human statements with exact evidence."""

from .domain import DomainError, normalize_value, require_text, utc_now


def create_with_profile(
    repo,
    tenant,
    actor,
    *,
    reference,
    name,
    description="",
    location="",
    contractor="",
    delivery_date="",
    owner="",
    commission_id="commission-3",
    specialization="travaux",
    visibility="standard",
    scope=None,
):
    values = {
        "location": (location, "Localisation", "text"),
        "contractor": (contractor, "Entreprise", "text"),
        "delivery_date": (delivery_date, "Échéance prévue", "date"),
        "owner": (owner, "Responsable", "text"),
    }
    prepared = []
    for field, (value, label, kind) in values.items():
        value = require_text(value or "", field, maximum=200, empty=True).strip()
        if value and not value.isprintable():
            raise DomainError("invalid_input", "Les informations du chantier doivent tenir sur une ligne.")
        if value:
            prepared.append((field, normalize_value(kind, value), label, kind))
    with repo._transaction() as db:
        target_commission = commission_id or "commission-3"
        has_commissions = (
            db.execute(
                "SELECT 1 FROM sqlite_master WHERE type='table' AND name='commissions'"
            ).fetchone()
            is not None
        )
        if has_commissions:
            comm_exists = db.execute(
                "SELECT 1 FROM commissions WHERE tenant_id=? AND id=? AND active=1",
                (tenant, target_commission),
            ).fetchone()
            if comm_exists is None:
                raise DomainError("invalid_input", "Commission introuvable ou inactive.")
        if scope is not None and (
            not scope.commission_capabilities(target_commission)["can_edit"]
            if scope.restricted
            else not (scope.all_projects or scope.commission_capabilities(target_commission)["can_edit"])
        ):
            raise DomainError(
                "forbidden",
                "La création d’un dossier exige les droits d'édition dans cette commission.",
            )
        existing = db.execute(
            "SELECT id FROM projects WHERE tenant_id=? AND reference=? COLLATE NOCASE",
            (tenant, reference.strip()),
        ).fetchone()
        if existing:
            raise DomainError(
                "conflict",
                "Cette référence existe déjà. Ouvrez le chantier correspondant ou choisissez une autre référence.",
            )
        project = repo.create_project(
            tenant,
            reference,
            name,
            description=description,
            status="planned",
            commission_id=commission_id,
            specialization=specialization,
            visibility=visibility,
        )
        if scope is not None and scope.restricted and project["visibility"] == "restricted":
            granted = db.execute(
                """INSERT INTO project_grants (tenant_id,actor_id,project_id,granted_by,created_at)
                   SELECT tenant_id, actor_id, ?, actor_id, ? FROM identity_members
                   WHERE tenant_id=? AND actor_id=? AND active=1 AND role IN ('admin','editor')""",
                (project["id"], utc_now(), tenant, actor),
            )
            if granted.rowcount != 1:
                raise DomainError("forbidden", "Le compte créateur doit être actif dans cette organisation.")
        if prepared:
            text = "Informations renseignées lors de la création du chantier.\n" + "\n".join(
                f"{label} : {value}" for _, value, label, _ in prepared
            )
            note = repo.add_note(tenant, project["id"], text, actor_id=actor)
            for field, value, label, kind in prepared:
                candidate = repo.add_candidate(
                    tenant,
                    project["id"],
                    note["source_id"],
                    field,
                    value,
                    quote=f"{label} : {value}",
                    kind=kind,
                    origin="human_assertion",
                )
                repo.review_candidate(tenant, candidate["id"], "accept", actor_id=actor)
        return repo.get_project(tenant, project["id"])
