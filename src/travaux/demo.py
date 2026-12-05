"""Jeu de démonstration entièrement inventé : aucun courrier municipal réel."""

from .mandat_demo import DEMO_PERSONA_POSTS, DIRECTORY_PEOPLE, MAIL_DOMAIN, NEXT_MAIL, fictionalize_fixture, is_mandat_demo

PROJECTS = [
    ("TRV-2026-014", "Parvis de l'école des Alizés", "Sécurisation des cheminements et reprise du parvis.", "active"),
    ("TRV-2026-021", "Rue des Ajoncs", "Renouvellement du réseau pluvial et réfection de chaussée.", "active"),
    ("TRV-2026-008", "Salle du Rivage", "Rénovation énergétique de la salle associative.", "active"),
    ("TRV-2026-032", "Chemin de Kerbrume", "Mise en accessibilité de l'arrêt de transport.", "planned"),
    ("TRV-2026-017", "Vestiaires des Goélands", "Réhabilitation des vestiaires et ventilation.", "active"),
    ("TRV-2026-003", "Éclairage du port des Dunes", "Remplacement des luminaires et contrôle de réception.", "completed"),
]


REALISTIC_CONTRACTORS = [
    ("Armor Climatisation", "contact@armor-climatisation.fr"),
    ("Ouest Réseaux", "travaux@ouest-reseaux.bzh"),
    ("Morbihan Travaux Publics", "etudes@morbihan-tp.bzh"),
    ("Bretagne Aménagement", "direction@bretagne-amenagement.bzh"),
    ("Finistère Isolation", "contact@finistere-isolation.fr"),
    ("Iroise Éclairage", "technique@iroise-eclairage.bzh"),
]

MANDAT_COMMISSION_CASES = (
    {
        "matricule": "ELU-003", "specialization": "finances", "reference": "FIN-2026-006",
        "title": "Préparation du budget des services",
        "progress": "Les demandes de crédits ont été reçues. Il reste à comparer les priorités des services.",
        "deadline": "2026-12-04", "deadline_quote": "La synthèse des demandes est attendue le 4 décembre 2026.",
        "task": "Comparer les demandes de crédits", "task_due": "2026-12-02",
    },
    {
        "matricule": "ELU-005", "specialization": "action_sociale", "reference": "SOL-2026-004",
        "title": "Permanences d’accès aux services publics",
        "progress": "Le centre communal dispose d’une salle accessible. Les créneaux sont à confirmer avec les partenaires.",
        "deadline": "2026-12-07", "deadline_quote": "Le calendrier des permanences est à finaliser le 7 décembre 2026.",
        "task": "Confirmer les créneaux des permanences", "task_due": "2026-12-03",
    },
    {
        "matricule": "ELU-004", "specialization": "vie_associative", "reference": "CUL-2026-009",
        "title": "Fête des associations",
        "progress": "La Maison des Aulnes est réservée. Le plan d’implantation des stands est en préparation.",
        "deadline": "2026-12-12", "deadline_quote": "La fête des associations est prévue le 12 décembre 2026.",
        "task": "Vérifier le plan d’implantation des stands", "task_due": "2026-12-04",
    },
)


def seed(repo, tenant, *, mandat_demo=False):
    if repo.list_projects(tenant):
        return
    for index, (reference, name, description, status) in enumerate(PROJECTS):
        contractor_name, contractor_email = REALISTIC_CONTRACTORS[index % len(REALISTIC_CONTRACTORS)]
        external_id = f"courrier-chantier-{index}@ville-plougastel.bzh"
        if mandat_demo:
            contractor_name, contractor_email, external_id = fictionalize_fixture(
                (contractor_name, contractor_email, external_id)
            )
        project = repo.create_project(tenant, reference, name, description=description, status=status)
        body = f"Bonjour,\n\nPoint de suivi du chantier {reference}.\nAvancement : {['Préparation du terrassement', 'Réseau pluvial posé à 60 %', 'Isolation des combles terminée', 'Études en cours', 'Ventilation en cours de pose', 'Travaux terminés, réserves levées'][index]}\nEntreprise : {contractor_name}\nBudget : {42000 + index * 18500} EUR HT\nLivraison : 2026-12-{index + 10:02d}\n\nCordialement,\nÉquipe de direction de chantier"
        source = repo.ingest_source(tenant, external_id, f"[{reference}] Point chantier", body, thread_id=f"thread-{index}", project_ref=reference, sender=contractor_email, received_at="2026-11-12T08:30:00+00:00", metadata={"fictitious": True})
        facts = [("progress", body.split("Avancement : ")[1].split("\n")[0], "Avancement"), ("contractor", contractor_name, "Entreprise"), ("budget_raw", f"{42000 + index * 18500} EUR HT", "Budget")]
        for field, value, label in facts:
            candidate = repo.add_candidate(tenant, project["id"], source["id"], field, value, quote=f"{label} : {value}")
            repo.review_candidate(tenant, candidate["id"], "accept", actor_id="demo-initialisation")
        repo.add_note(tenant, project["id"], "Préserver l'accès des riverains pendant les interventions. Point à confirmer à la prochaine réunion.", actor_id="responsable-demo")
        if index == 0:
            summary = repo.create_summary(tenant, project["id"])
            repo.approve_summary(tenant, summary["id"], expected_content_hash=summary["content_hash"], expected_snapshot_hash=summary["snapshot_hash"], expected_project_revision=summary["snapshot_revision"], actor_id="responsable-demo")
            add_next_mail(repo, tenant, project, mandat_demo=mandat_demo)


def add_next_mail(repo, tenant, project=None, *, mandat_demo=False):
    project = project or repo.list_projects(tenant)[0]
    reference = project["reference"]
    body = f"Bonjour,\n\nNouveau point pour {reference}.\nAvancement : Terrassement terminé, attente de validation du plan de circulation\nLivraison : 2026-12-18\nAction : Confirmer le cheminement piéton avec le service scolaire\n\nMerci,\nArmor Climatisation"
    external_id = "chantier-alizes-suivi@ville-plougastel.bzh"
    sender = "travaux@armor-climatisation.fr"
    if mandat_demo:
        external_id = NEXT_MAIL
        body, sender = fictionalize_fixture((body, sender))
    return repo.ingest_source(tenant, external_id, f"[{reference}] Nouveau point et livraison", body, thread_id="thread-0", project_ref=reference, sender=sender, received_at="2026-11-14T09:15:00+00:00", metadata={"fictitious": True})


def seed_mandat_demo_action(repo, tenant):
    """Keep the demo action and its schedule attached to one reviewable source."""
    project = next((item for item in repo.list_projects(tenant) if item["reference"] == "TRV-2026-014"), None)
    if not project:
        return
    field = "action.cheminement_pieton"
    if any(fact["field"] == field for fact in repo.get_memory(tenant, project["id"])["facts"]):
        return
    action = {
        "title": "Valider le cheminement piéton",
        "assignee": "Mila Nérac",
        "start_date": "2026-11-24",
        "due_date": "2026-11-27",
    }
    quote = _action_quote(action)
    source = repo.ingest_source(
        tenant, f"planning-alizes@{MAIL_DOMAIN}", "[TRV-2026-014] Préparation du cheminement",
        f"Courriel fictif de démonstration.\n\n{quote}", thread_id="thread-0",
        project_ref=project["reference"], sender=f"service-scolaire@{MAIL_DOMAIN}",
        received_at="2026-11-22T10:00:00+00:00", metadata={"fictitious": True},
    )
    candidate = repo.add_candidate(
        tenant, project["id"], source["id"], field, action, quote=quote,
        kind="action", origin="demo-initialisation",
    )
    repo.review_candidate(tenant, candidate["id"], "accept", actor_id="demo-initialisation")


def _action_quote(action):
    return (
        f"Action : {action['title']}\nResponsable : {action['assignee']}"
        f"\nDébut : {action['start_date']}\nÉchéance : {action['due_date']}"
    )


def _record_story_fact(repo, tenant, project, source, field, value, quote, kind, *, confirm=True):
    candidate = repo.add_candidate(
        tenant, project["id"], source["id"], field, value, quote=quote, kind=kind,
        origin="demo-initialisation",
    )
    if confirm:
        repo.review_candidate(tenant, candidate["id"], "accept", actor_id="demo-initialisation")


def _seed_mandat_commission_cases(repo, tenant, projects):
    seeded = {}
    for case in MANDAT_COMMISSION_CASES:
        commission, _, _ = DEMO_PERSONA_POSTS[case["matricule"]]
        surname, given_name = DIRECTORY_PEOPLE[case["matricule"]]
        owner = f"{given_name} {surname}"
        reference = case["reference"]
        project = projects.get(reference)
        if project is None:
            project = repo.create_project(
                tenant, reference, case["title"], description=case["progress"],
                commission_id=commission, specialization=case["specialization"],
            )
        elif (project["name"], project["commission_id"], project["specialization"]) != (
            case["title"], commission, case["specialization"],
        ):
            continue
        action = {
            "title": case["task"], "assignee": owner,
            "start_date": "2026-11-27", "due_date": case["task_due"],
        }
        facts = (
            ("owner", owner, f"Pilotage du dossier par {owner}.", "text"),
            ("progress", case["progress"], case["progress"], "text"),
            ("deadline", case["deadline"], case["deadline_quote"], "date"),
            ("action.suivi_commission", action, _action_quote(action), "action"),
        )
        body = "Courriel fictif de démonstration.\n\n" + "\n".join(quote for _, _, quote, _ in facts)
        source = repo.ingest_source(
            tenant, f"{reference.lower()}-suivi@{MAIL_DOMAIN}", f"[{reference}] {case['title']}",
            body, project_ref=reference, sender=f"{case['specialization']}@{MAIL_DOMAIN}",
            received_at="2026-11-23T09:00:00+00:00", metadata={"fictitious": True},
        )
        for field, value, quote, kind in facts:
            _record_story_fact(repo, tenant, project, source, field, value, quote, kind)
        seeded[reference] = project
    return seeded


def _seed_mandat_culture(culture, tenant, project):
    if not project:
        return
    ident = project["id"]
    room = next(item for item in culture.list_rooms() if item["id"] == "salle-aulnes")
    actor = "demo-initialisation"
    culture.create_reservation(
        tenant, ident, resource_id=room["id"], resource_name=room["name"],
        start_time="2026-12-12T08:30:00+01:00", end_time="2026-12-12T19:00:00+01:00",
        created_by=actor, operation_id="demo-fete-associations-aulnes",
    )
    if "checklist_json" not in culture.get_event_details(tenant, ident):
        culture.update_event_details(
            tenant, ident, association_name="Collectif des Aulnes", association_ref="ASSOC-DEMO-009",
            expected_attendance=180, location_name="Maison des Aulnes",
            checklist=[
                {"id": "salle", "label": "Créneau de la salle confirmé", "done": True},
                {"id": "schema", "label": "Implantation des stands à relire", "done": False},
            ],
        )
    if not culture.get_budget_sheet(tenant, ident):
        culture.save_budget_sheet(
            tenant, ident, title="Fête des associations", exercise=2026, created_by=actor,
            variants=[
                {"label": "Stands associatifs", "amount_cents": 240000, "subsidies_cents": 80000},
                {"label": "Stands et scène", "amount_cents": 365000, "subsidies_cents": 80000},
            ],
        )


def seed_mandat_demo_story(repo, settings, *, calendars, documents, field_reports, culture_finances):
    """Build the public sample from real records with one source, trace and date per step."""
    if not is_mandat_demo(settings):
        return
    tenant = settings.tenant_id
    projects = {item["reference"]: item for item in repo.list_projects(tenant)}
    parvis = projects.get("TRV-2026-014")
    ajoncs = projects.get("TRV-2026-021")
    if not parvis or not ajoncs:
        return
    actor = {
        "tenant_id": tenant, "actor_id": "demo-initialisation",
        "permissions": {"workspace": {"read": True, "write": True}},
    }
    with repo._transaction():
        commission_projects = _seed_mandat_commission_cases(repo, tenant, projects)
        _seed_mandat_culture(culture_finances, tenant, commission_projects.get("CUL-2026-009"))
        balisage = {
            "title": "Poser le balisage du parvis", "assignee": "Mila Nérac",
            "start_date": "2026-11-27", "due_date": "2026-12-01",
        }
        visit = "Visite du parvis avec le service scolaire le 25 novembre à 10 h."
        deadline = "Contrôle de réception prévu le 2 décembre 2026."
        plan_body = (
            "Plan de circulation provisoire — Keravel-sur-Rive\n"
            "Document fictif de démonstration.\n\n"
            "Déviation piétonne par le portail ouest pendant les travaux.\n"
            f"{visit}\n{_action_quote(balisage)}\n{deadline}\n"
        )
        filename = "plan-circulation-provisoire.txt"
        plan = repo.ingest_source(
            tenant, f"plan-circulation-provisoire@{MAIL_DOMAIN}", "Plan de circulation provisoire",
            plan_body, project_ref=parvis["reference"], received_at="2026-11-23T09:00:00+00:00",
            metadata={"fictitious": True, "source_kind": "uploaded_document", "filename": filename},
        )
        documents.store(tenant, plan["id"], plan_body.encode("utf-8"), filename, "text/plain")
        _record_story_fact(
            repo, tenant, parvis, plan, "action.balisage_parvis", balisage, _action_quote(balisage), "action"
        )
        _record_story_fact(repo, tenant, parvis, plan, "deadline", "2026-12-02", deadline, "date")

        proposed_date = "Pouvons-nous décaler le contrôle de réception au 4 décembre 2026 ?"
        proposal = repo.ingest_source(
            tenant, f"parvis-proposition-controle@{MAIL_DOMAIN}", "[TRV-2026-014] Proposition de report",
            proposed_date, thread_id="thread-0", project_ref=parvis["reference"],
            sender=f"coordination-chantier@{MAIL_DOMAIN}", received_at="2026-11-23T11:00:00+00:00",
            metadata={"fictitious": True},
        )
        _record_story_fact(
            repo, tenant, parvis, proposal, "deadline", "2026-12-04", proposed_date, "date", confirm=False
        )

        pluvial = {
            "title": "Contrôler l’écoulement rue des Ajoncs", "assignee": "Aubin Marvel",
            "start_date": "2026-11-26", "due_date": "2026-11-30",
        }
        quote = _action_quote(pluvial)
        source = repo.ingest_source(
            tenant, f"essai-reseau-ajoncs@{MAIL_DOMAIN}", "[TRV-2026-021] Essai du réseau pluvial",
            f"Point de suivi fictif.\n\n{quote}", thread_id="thread-1", project_ref=ajoncs["reference"],
            sender=f"voirie@{MAIL_DOMAIN}", received_at="2026-11-23T10:00:00+00:00",
            metadata={"fictitious": True},
        )
        _record_story_fact(
            repo, tenant, ajoncs, source, "action.essai_reseau_pluvial", pluvial, quote, "action"
        )

        reserve_note = "Un ressaut a été signalé à l’entrée de la rampe. Reprendre le raccord avant la visite du 25 novembre."
        reserve = field_reports.create(tenant, actor, {
            "client_id": "demo-keravel-parvis-rampe", "project_id": parvis["id"], "kind": "Réserve",
            "date": "2026-11-24", "title": "Vérifier la rampe provisoire", "author": "Mila Nérac",
            "detail": reserve_note,
        })
        avaloir = field_reports.create(tenant, actor, {
            "client_id": "demo-keravel-ajoncs-avaloir", "project_id": ajoncs["id"], "kind": "Anomalie",
            "date": "2026-11-23", "title": "Avaloir provisoire obstrué", "author": "Aubin Marvel",
            "detail": "Les feuilles ont été retirées. Vérifier à nouveau l’écoulement lors de l’essai du 27 novembre.",
        })
        if avaloir["status"] != "Levée":
            field_reports.update(
                tenant, avaloir["id"], actor, expected_revision=avaloir["revision"], status="Levée"
            )

        calendars.seed_demo(tenant)
        if not any(
            item["status"] == "approved" and not item["stale"]
            for item in repo.list_summaries(tenant, parvis["id"])
        ):
            summary = repo.create_summary(
                tenant, parvis["id"], actor_id=actor["actor_id"],
                content=(
                    "Le cheminement provisoire par le portail ouest est à valider avec le service scolaire. "
                    "La visite est prévue le 25 novembre ; la rampe est à vérifier avant ce rendez-vous. "
                    "Le balisage est planifié du 27 novembre au 1ᵉʳ décembre. "
                    "Le contrôle de réception reste fixé au 2 décembre. Une proposition de report au 4 décembre attend une décision."
                ),
                citations=[
                    {"source_id": plan["id"], "quote": plan_body},
                    {"source_id": reserve["source_id"], "quote": reserve_note},
                    {"source_id": proposal["id"], "quote": proposed_date},
                ],
            )
            repo.approve_summary(
                tenant, summary["id"], expected_content_hash=summary["content_hash"],
                expected_snapshot_hash=summary["snapshot_hash"],
                expected_project_revision=summary["snapshot_revision"], actor_id=actor["actor_id"],
            )
