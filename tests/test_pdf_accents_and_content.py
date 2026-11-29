"""Tests de non-régression sur l'encodage et la cohérence de contenu des PDF générés."""

import io
import pypdf
from travaux.connectors.pdf_generator import generate_municipal_act_pdf
from travaux.council_sessions import generate_council_dossier_pdf


def test_municipal_act_pdf_accents_and_real_content():
    # Test pour ARR-2026-019
    pdf_arr_bytes = generate_municipal_act_pdf(dossier_id="ARR-2026-019")
    assert pdf_arr_bytes.startswith(b"%PDF-1.4")

    reader_arr = pypdf.PdfReader(io.BytesIO(pdf_arr_bytes))
    text_arr = "\n".join(page.extract_text() for page in reader_arr.pages)

    # Vérification des accents et termes républicains (0 Ø ou Œ)
    assert "Arrêté" in text_arr or "ARRÊTÉ" in text_arr
    assert "Rivel TP" in text_arr
    assert "Roseaux" in text_arr
    assert "PROJET D'ACTE FICTIF" in text_arr
    assert "certifié exécutoire" not in text_arr.lower()
    assert "Ø" not in text_arr
    assert "Œ" not in text_arr

    # Test pour PC-2026-042
    pdf_pc_bytes = generate_municipal_act_pdf(dossier_id="PC-2026-042")
    reader_pc = pypdf.PdfReader(io.BytesIO(pdf_pc_bytes))
    text_pc = "\n".join(page.extract_text() for page in reader_pc.pages)
    assert "Sacha Varec" in text_pc
    assert "ardoise" in text_pc.lower()
    assert "Ø" not in text_pc
    assert "Œ" not in text_pc


def test_council_dossier_pdf_accents_and_real_content():
    mock_session = {
        "id": "CS-2026-11-26",
        "title": "Séance Ordinaire du Conseil Municipal",
        "session_date": "2026-11-26",
        "session_time": "18h30",
        "location": "Salle du Conseil Municipal - Hôtel de Ville",
        "convocation": {
            "alert_message": "Convocation légale J-5 (art. L. 2121-12 CGCT) : à envoyer avant le 20 novembre 2026 à 23h59"
        },
        "quorum_stats": {
            "gauge_label": "24 / 33 présents · Quorum atteint"
        },
        "agenda_items": [
            {
                "deliberation_ref": "DELIB-2026-031",
                "title": "Révision des tarifs des services périscolaires et cantine (Nomenclature M57)",
                "rapporteur": "Valérie GUIVARC'H (DGA Ressources & Finances)",
                "vote_result": "en_attente",
            },
            {
                "deliberation_ref": "DELIB-2026-032",
                "title": "Marché Public MP-2026-008 · Attribution du Lot 2 (CVC) - École des Alizés (Armor Climatisation - 142 500 € HT)",
                "rapporteur": "Valérie GUIVARC'H (DGA Ressources & Finances)",
                "vote_result": "en_attente",
            },
            {
                "deliberation_ref": "DELIB-2026-033",
                "title": "Avenant n° 2 à la convention de gestion et d'exploitation du Port de plaisance du Tinduff avec Brest Métropole",
                "rapporteur": "Jean-Luc TANGUY (Adjoint aux Travaux, Ports & Urbanisme)",
                "vote_result": "en_attente",
            },
            {
                "deliberation_ref": "DELIB-2026-034",
                "title": "Dénomination de la nouvelle voie communale d'accès à l'Éco-quartier du Tinduff : « Allée des Hermines »",
                "rapporteur": "Yannick MORVAN (Conseiller délégué à la Voirie)",
                "vote_result": "en_attente",
            },
        ],
    }

    pdf_bytes = generate_council_dossier_pdf(mock_session)
    assert pdf_bytes.startswith(b"%PDF-1.4")

    reader = pypdf.PdfReader(io.BytesIO(pdf_bytes))
    text = "\n".join(page.extract_text() for page in reader.pages)

    assert "RÉPUBLIQUE FRANÇAISE" in text
    assert "DOSSIER DES ÉLUS" in text
    assert "24 / 33 présents · Quorum atteint" in text
    assert "Valérie" in text
    assert "Révision" in text
    assert "18h30" in text
    assert "Prêt au vote" in text
    assert "Ø" not in text
    assert "Œ" not in text
