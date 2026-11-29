"""Aperçus PDF des projets d’acte de la recette locale."""

from __future__ import annotations

from datetime import datetime, timezone
import textwrap
from typing import Any, Dict, List, Optional

from ..mandat_demo import COMMUNE, fictionalize_fixture

KNOWN_DOSSIERS: Dict[str, Dict[str, Any]] = {
    "PC-2026-042": {
        "title": "Permis de Construire · Extension & Toiture Ardoise Ty-Ar-Braz",
        "applicant": "Sacha Varec",
        "subtitle": "Direction Générale des Services · Pôle Urbanisme & Aménagement",
        "visas": [
            "Vu le Code de l'Urbanisme ;",
            "Vu le Plan Local d'Urbanisme intercommunal (PLUi) de Brest Métropole ;",
            "Vu la demande de permis de construire déposée sous le n° PC-2026-042 ;",
            "Vu l'avis favorable de l'Architecte des Bâtiments de France (ABF) ;",
        ],
        "articles": [
            "ARTICLE 1ER : Les travaux déclarés sous le formulaire Cerfa 13406*12 numéro PC-2026-042 portant sur la rénovation de toiture en ardoise naturelle et extension de 38 m² sont AUTORISÉS, sous réserve du strict respect des prescriptions de l'Architecte des Bâtiments de France.",
            "ARTICLE 2 : Les eaux pluviales devront impérativement être infiltrées à la parcelle conformément au schéma directeur d'assainissement de Brest Métropole.",
            "ARTICLE 3 : Exemple fictif d’un dossier d’urbanisme.",
        ],
    },
    "ARR-2026-019": {
        "title": "Arrêté temporaire de circulation et de stationnement Quai du Tinduff",
        "applicant": "Entreprise Morbihan Travaux Publics",
        "subtitle": "Direction Générale des Services · Pôle Voirie & Police Municipale",
        "visas": [
            "Vu le Code Général des Collectivités Territoriales, notamment les articles L. 2212-1 et L. 2213-1 ;",
            "Vu le Code de la Route et l'Instruction Interministérielle sur la Signalisation Routière ;",
            "Vu la demande présentée par l'entreprise Morbihan TP pour la pose de canalisations ;",
        ],
        "articles": [
            "ARTICLE 1ER : La circulation sur le Quai du Tinduff sera régulée par alternat par feux tricolores du 24 au 28 novembre 2026.",
            "ARTICLE 2 : Le stationnement de tout véhicule sera interdit sur une distance de 50 mètres de part et d'autre de la zone de chantier jusqu'au 28 novembre 2026 inclus.",
            "ARTICLE 3 : Exemple fictif d’un arrêté de voirie.",
        ],
    },
    "MP-2026-008": {
        "title": "Marché Public · Réhabilitation Énergétique École des Alizés (Lot 2 CVC)",
        "applicant": "Armor Climatisation (Attributaire Lot 2 CVC)",
        "subtitle": "Direction Générale des Services · Commande Publique & Finances",
        "visas": [
            "Vu le Code de la Commande Publique ;",
            "Vu la délibération du Conseil Municipal autorisant la passation du marché ;",
            "Vu le procès-verbal d'attribution de la Commission d'Appel d'Offres du 15 novembre 2026 ;",
        ],
        "articles": [
            "ARTICLE 1ER : Le marché de travaux pour le Lot 2 (Chauffage, Ventilation, Climatisation) de l'École des Alizés est attribué à la société Armor Climatisation pour un montant de 34 850 € HT.",
            "ARTICLE 2 : Les prestations démarreront le 1er décembre 2026 sous la direction du Pôle Bâtiments.",
            "ARTICLE 3 : Exemple fictif d’un dossier de marché.",
        ],
    },
    "DELIB-2026-031": {
        "title": "Fixation des tarifs de restauration scolaire (année 2027)",
        "applicant": "Direction des Finances & Affaires Scolaires",
        "subtitle": "Direction Générale des Services · Secrétariat des Assemblées",
        "visas": [
            "Vu le Code Général des Collectivités Territoriales ;",
            "Vu l'instruction budgétaire et comptable M57 ;",
            "Vu l'avis de la Commission Scolaire et Restauration ;",
        ],
        "articles": [
            "ARTICLE 1ER : La grille tarifaire de la restauration scolaire pour l'année 2027 est adoptée conformément à la délibération du Conseil Municipal.",
            "ARTICLE 2 : Les tarifs sont indexés sur le quotient familial CAF conformément aux orientations budgétaires M57.",
            "ARTICLE 3 : Exemple fictif de délibération.",
        ],
    },
}


def escape_pdf_str(text: Any) -> str:
    """Échappe les caractères réservés PDF dans un littéral parenthésé."""
    if text is None:
        return ""
    t = str(text).replace("\\", "\\\\").replace("(", "\\(").replace(")", "\\)")
    return t.replace("\r", " ").replace("\n", " ")


def wrap_pdf_lines(text: str, width: int = 80, line_height: int = 14) -> List[str]:
    """Découpe un paragraphe en lignes régulières d'au plus `width` caractères."""
    rendered: List[str] = []
    for para in str(text).split("\n"):
        para = para.strip()
        if not para:
            continue
        wrapped = textwrap.wrap(para, width=width)
        for w in wrapped:
            rendered.append(f"({escape_pdf_str(w)}) Tj 0 -{line_height} Td")
    return rendered


def generate_municipal_act_pdf(
    dossier_id: str,
    title: str = "Projet d'Acte Municipal",
    applicant: str = COMMUNE,
    preview_text: Optional[str] = None,
) -> bytes:
    """Génère un PDF de recette clairement identifié comme fictif."""
    now_str = datetime.now(timezone.utc).strftime("%d/%m/%Y à %Hh%M UTC")

    known = fictionalize_fixture(KNOWN_DOSSIERS.get(dossier_id))
    effective_title = known["title"] if known and title == "Projet d'Acte Municipal" else title
    effective_applicant = known["applicant"] if known and applicant == COMMUNE else applicant
    effective_subtitle = known["subtitle"] if known else "Direction Générale des Services · Pôle Régalien & Aménagement"
    visas = known["visas"] if known else [
        "Vu le Code Général des Collectivités Territoriales ;",
        "Vu les avis techniques favorables recueillis lors de l'instruction préalable ;",
        "Vu la délibération du Conseil Municipal portant délégation de signature ;",
    ]

    if preview_text and preview_text.strip():
        # Custom or real articles from preview_text
        raw_paras = [p.strip() for p in preview_text.split("\n\n") if p.strip()]
        articles = raw_paras if raw_paras else [preview_text.strip()]
    elif known and "articles" in known:
        articles = known["articles"]
    else:
        articles = ["Aucun texte de projet n’a été enregistré pour cette recette."]

    # Construction du flux graphique avec wrapping rigoureux
    stream_lines: List[str] = [
        "BT",
        "/F1 15 Tf",
        "50 790 Td",
        f"(COMMUNE FICTIVE · {escape_pdf_str(COMMUNE.upper())}) Tj",
        "/F2 10 Tf",
        "0 -18 Td",
        f"({escape_pdf_str(effective_subtitle)}) Tj",
        "0 -22 Td",
        "/F1 12 Tf",
        "(PROJET D'ACTE FICTIF · RECETTE LOCALE) Tj",
        "/F2 10 Tf",
        "0 -18 Td",
        f"(Référence de l'acte : {escape_pdf_str(dossier_id)}) Tj",
        "0 -16 Td",
    ]

    # Objet & Demandeur avec wrapping propre
    title_wrapped = textwrap.wrap(f"Objet : {effective_title}", width=82)
    for idx, tw in enumerate(title_wrapped):
        if idx > 0:
            stream_lines.append(f"({escape_pdf_str(tw)}) Tj 0 -15 Td")
        else:
            stream_lines.append(f"({escape_pdf_str(tw)}) Tj 0 -15 Td")

    app_wrapped = textwrap.wrap(f"Bénéficiaire / Demandeur : {effective_applicant}", width=82)
    for aw in app_wrapped:
        stream_lines.append(f"({escape_pdf_str(aw)}) Tj 0 -15 Td")

    stream_lines.extend([
        "0 -12 Td",
        "/F2 9 Tf",
    ])

    for v in visas:
        v_wrapped = textwrap.wrap(v, width=85)
        for vw in v_wrapped:
            stream_lines.append(f"({escape_pdf_str(vw)}) Tj 0 -14 Td")

    stream_lines.extend([
        "0 -14 Td",
        "/F1 10 Tf",
        "(PROJET D'ARTICLES) Tj",
        "/F2 9 Tf",
        "0 -16 Td",
    ])

    for art in articles:
        art_wrapped = textwrap.wrap(art, width=82)
        for aw in art_wrapped:
            stream_lines.append(f"({escape_pdf_str(aw)}) Tj 0 -14 Td")
        stream_lines.append("0 -6 Td")

    stream_lines.extend([
        "0 -16 Td",
        "/F2 8 Tf",
        f"(Généré pour la recette le {now_str}) Tj",
        "ET",
    ])

    stream_content = "\n".join(stream_lines)
    stream_bytes = stream_content.encode("cp1252", "replace")
    stream_len = len(stream_bytes)

    # Objets PDF avec /Encoding /WinAnsiEncoding sur Helvetica et Helvetica-Bold
    obj1 = b"<< /Type /Catalog /Pages 2 0 R >>"
    obj2 = b"<< /Type /Pages /Kids [3 0 R] /Count 1 >>"
    obj3 = b"<< /Type /Page /Parent 2 0 R /MediaBox [0 0 595 842] /Contents 4 0 R /Resources << /Font << /F1 5 0 R /F2 6 0 R >> >> >>"
    obj4 = b"<< /Length " + str(stream_len).encode("ascii") + b" >>\nstream\n" + stream_bytes + b"\nendstream"
    obj5 = b"<< /Type /Font /Subtype /Type1 /BaseFont /Helvetica-Bold /Encoding /WinAnsiEncoding >>"
    obj6 = b"<< /Type /Font /Subtype /Type1 /BaseFont /Helvetica /Encoding /WinAnsiEncoding >>"

    header = b"%PDF-1.4\n%\xe2\xe3\xcf\xd3\n"
    offsets: List[int] = []

    body = bytearray(header)
    for idx, obj_data in enumerate([obj1, obj2, obj3, obj4, obj5, obj6], start=1):
        offsets.append(len(body))
        body.extend(f"{idx} 0 obj\n".encode("ascii"))
        body.extend(obj_data)
        body.extend(b"\nendobj\n")

    xref_offset = len(body)
    body.extend(f"xref\n0 {len(offsets) + 1}\n0000000000 65535 f \n".encode("ascii"))
    for off in offsets:
        body.extend(f"{off:010d} 00000 n \n".encode("ascii"))

    trailer = f"""trailer
<< /Size {len(offsets) + 1} /Root 1 0 R >>
startxref
{xref_offset}
%%EOF
"""
    body.extend(trailer.encode("ascii"))
    return bytes(body)
