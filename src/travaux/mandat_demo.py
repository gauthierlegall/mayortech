"""Fictional sample data for the isolated public Mandat instance."""

import re


COMMUNE = "Keravel-sur-Rive"
MAIL_DOMAIN = "keravel-sur-rive.invalid"
TENANT = "public-demo-mandat-ia"
NEXT_MAIL = f"chantier-alizes-suivi@{MAIL_DOMAIN}"

CALENDAR_EVENTS = (
    ("TRV-2026-014", {
        "title": "Visite du parvis avec le service scolaire",
        "start": "2026-11-25T10:00:00+01:00", "end": "2026-11-25T10:45:00+01:00",
        "all_day": False, "status": "confirmed",
        "description": "Vérifier sur place le trajet proposé et la rampe provisoire avant la pose du balisage.",
    }),
    ("TRV-2026-021", {
        "title": "Essai du réseau pluvial rue des Ajoncs",
        "start": "2026-11-27T14:00:00+01:00", "end": "2026-11-27T15:00:00+01:00",
        "all_day": False, "status": "confirmed",
        "description": "Contrôler l’écoulement vers l’avaloir avant de refermer la tranchée.",
    }),
)

DIRECTORY_PEOPLE = {
    "ELU-001": ("Rivel", "Camille"), "ELU-002": ("Nérac", "Mila"), "ELU-003": ("Mireval", "Louise"),
    "ELU-004": ("Valnor", "Célia"), "ELU-005": ("Lorvec", "Oscar"), "AGT-001": ("Delvaux", "Nora"),
    "AGT-010": ("Marvel", "Aubin"), "AGT-011": ("Lysac", "Abel"), "AGT-012": ("Alverne", "Soline"),
    "AGT-020": ("Dornel", "Agathe"), "AGT-021": ("Orvel", "Mathis"), "AGT-030": ("Lorme", "Jules"),
    "AGT-031": ("Marval", "Mélie"), "AGT-040": ("Marvil", "Lison"), "AGT-041": ("Bréval", "Sylvain"),
}

DEMO_PERSONA_POSTS = {
    "AGT-001": ("all", "node-dgs", "Directrice générale des services"),
    "ELU-001": ("elu-maire", "node-maire", "Maire"),
    "ELU-002": ("commission-3", "node-commission-3", "Adjointe aux travaux"),
    "ELU-003": ("commission-1", "node-commission-1", "Adjointe aux finances"),
    "ELU-005": ("commission-2", "node-commission-2", "Adjoint aux solidarités"),
    "ELU-004": ("commission-4", "node-commission-4", "Adjointe à la culture"),
}

COUNCIL_PEOPLE = (
    "Camille Rivel", "Mila Nérac", "Louise Mireval", "Oscar Lorvec", "Célia Valnor",
    "Aline Varel", "Maël Lorvan", "Mélie Marval", "Sylvain Bréval", "Agathe Dornel",
    "Mathis Orvel", "Élior Selvan", "Soline Alverne", "Lison Marvil", "Jules Lorme",
    "Alma Vernec", "Tom Avelin", "Anouck Rial", "Noé Lunel", "Maya Trevan",
    "Léon Sarel", "Clara Verdier", "Bastien Villor", "Inès Marven", "Léna Vennel",
    "Johan Corbel", "Nina Dorval", "Raphaël Mercel", "Louna Mirvel", "Robin Bellac",
    "Sofia Charel", "Maxime Rodel", "Amy Rialon",
)


def is_mandat_demo(settings):
    return settings.mode == "public_demo" and settings.tenant_id == TENANT


_LABELS = {
    "Plougastel-Daoulas": COMMUNE,
    "Plougastel": COMMUNE,
    "MÉGALIS-BRETAGNE-2027-PRO": "PLATEFORME-DEMO-2027",
    "MEGALIS-BRETAGNE-2027-PRO": "PLATEFORME-DEMO-2027",
    "Mégalis Bretagne": "Plateforme municipale fictive",
    "Armor Climatisation": "Atelier Thermique des Rives",
    "Ouest Réseaux": "Réseaux des Saules",
    "Morbihan Travaux Publics": "Rivel TP",
    "Bretagne Aménagement": "Aménagement du Vallon",
    "Finistère Isolation": "Isolation des Aulnes",
    "Iroise Éclairage": "Lumière des Roseaux",
    "Jean-Luc TANGUY": "Mila Nérac",
    "Jean-Luc LE GALL": "Mila Nérac",
    "Dominique CAP": "Camille Rivel",
    "Laurence Bernard": "Nora Delvaux",
    "Valérie GUIVARC'H": "Aline Varel",
    "Yannick MORVAN": "Maël Lorvan",
    "Gwenn LE BIHAN": "Maël Lorvan",
    "Erwan KERVELLA": "Erwan KERVELLA",
    "Ronan LE GALL": "Léna Vennel",
    "Marie DUPONT": "Abel Lysac",
    "Jean-Pierre Le Gall": "Sacha Varec",
    "Sébastien ROUX": "Mathis Orvel",
    "Solange JEZEQUEL": "Lison Marvil",
    "Famille Kerdraon": "Famille Norval",
    "agt_dupont": "agt_nerac",
    "agt_roux": "agt_orvel",
    "agt_jezequel": "agt_marvil",
    "dgs-plougastel": "dgs-demo",
    "Port de plaisance du Tinduff": "Port des Roseaux",
    "Port de plaisance Tinduff": "Port des Roseaux",
    "Port du Tinduff": "Port des Roseaux",
    "Ports du Tinduff": "Ports des Roseaux",
    "ports_tinduff": "ports_roseaux",
    "du Tinduff": "des Roseaux",
    "Tinduff": "Roseaux",
    "Auberlac'h": "Rive-Claire",
    "Ty-Ar-Braz": "Les Hauts-du-Pont",
    "Brest Métropole": "Communauté des Deux Rives",
    "SIP Brest Ouest": "Service des impôts des Deux Rives",
    "Eau du Ponant": "Service de l’eau des Deux Rives",
    "SDIS 29": "service de secours",
    "Avel Vor": "Maison des Aulnes",
    "regisseur_avel_vor": "regisseur_aulnes",
    "Roz Avel": "Moulin Clair",
    "Avel Dro": "Salle des Saules",
    "salle-avel-vor": "salle-aulnes",
    "salle-roz-avel": "salle-moulin-clair",
    "salle-avel-dro": "salle-saules",
    "complexe-kerzivez": "complexe-rive-claire",
    "Kerzivez": "Rive-Claire",
}
_LABEL_KEYS = {key.casefold(): value for key, value in _LABELS.items()}
_LABEL_PATTERN = re.compile("|".join(re.escape(key) for key in sorted(_LABELS, key=len, reverse=True)), re.I)
_EMAIL = re.compile(r"(?<=@)[a-z0-9.-]+\.[a-z]{2,}", re.I)


def fictionalize_fixture(value):
    """Copy and localize a built-in fixture before persisting it or computing proofs."""
    if isinstance(value, str):
        local_mail = _EMAIL.sub(MAIL_DOMAIN, value)
        return _LABEL_PATTERN.sub(lambda match: _LABEL_KEYS[match[0].casefold()], local_mail)
    if isinstance(value, dict):
        return {key: fictionalize_fixture(item) for key, item in value.items()}
    if isinstance(value, list):
        return [fictionalize_fixture(item) for item in value]
    if isinstance(value, tuple):
        return tuple(fictionalize_fixture(item) for item in value)
    return value
