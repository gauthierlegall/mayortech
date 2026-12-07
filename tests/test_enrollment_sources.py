import io
import json
from types import SimpleNamespace
from zipfile import ZipFile

import httpx
import pytest

from travaux.domain import DomainError


@pytest.fixture(autouse=True)
def clean_tls_diagnostics(monkeypatch):
    monkeypatch.delenv("SSLKEYLOGFILE", raising=False)
    monkeypatch.delenv("QUICLOGDIR", raising=False)


def test_commune_lookup_disambiguates_without_resolving_input_as_url():
    from travaux.enrollment_sources import lookup_communes

    def handler(request):
        assert request.url.host == "geo.api.gouv.fr"
        assert request.url.path == "/communes"
        assert request.url.params["nom"] == "Saint-Denis"
        return httpx.Response(200, json=[
            {"nom": "Saint-Denis", "code": "93066", "codeDepartement": "93"},
            {"nom": "Saint-Denis", "code": "97411", "codeDepartement": "974"},
            {"nom": "Invalide", "code": "http://wrong", "codeDepartement": "00"},
        ])

    transport = httpx.MockTransport(handler)
    assert lookup_communes("Saint-Denis", transport=transport) == [
        {"name": "Saint-Denis", "code": "93066", "department": "93"},
        {"name": "Saint-Denis", "code": "97411", "department": "974"},
    ]
    with pytest.raises(DomainError, match="commune"):
        lookup_communes("https://example.test:8443/", transport=transport)


def test_site_lookup_uses_only_dila_and_geo_and_requires_exact_catalog_match():
    from travaux.enrollment_sources import lookup_communes

    hosts = []

    def row(code, site):
        return {"nom": "Mairie", "code_insee_commune": code,
                "pivot": json.dumps([{"type_service_local": "mairie", "code_insee_commune": [code]}]),
                "site_internet": json.dumps([{"libelle": "", "valeur": site}]),
                "url_service_public": "https://lannuaire.service-public.gouv.fr/annuaire/fiche"}

    def handler(request):
        hosts.append(request.url.host)
        if request.url.host == "api-lannuaire.service-public.gouv.fr":
            assert request.url.params["where"] == (
                '(suggest(site_internet,"versailles.fr") OR suggest(site_internet,"www.versailles.fr")) AND pivot LIKE "mairie"'
            )
            assert "lien-interne" not in str(request.url)
            return httpx.Response(200, json={"results": [
                row("78646", "https://www.versailles.fr/"),
                row("83090", "https://www.versailles.fr.exemple.invalid/"),
            ]})
        assert request.url.host == "geo.api.gouv.fr" and request.url.path == "/communes/78646"
        return httpx.Response(200, json={"nom": "Versailles", "code": "78646", "codeDepartement": "78"})

    result = lookup_communes("https://www.versailles.fr/lien-interne?prive=1", transport=httpx.MockTransport(handler))
    assert result == [{"name": "Versailles", "code": "78646", "department": "78"}]
    assert hosts == ["api-lannuaire.service-public.gouv.fr", "geo.api.gouv.fr"]
    assert lookup_communes("versailles.fr", transport=httpx.MockTransport(handler)) == result


def test_research_reads_only_official_catalogs_and_nominative_fields_are_dropped():
    from travaux.enrollment_sources import research_commune

    hosts = []

    def handler(request):
        hosts.append(request.url.host)
        if request.url.host == "geo.api.gouv.fr":
            assert request.url.path == "/communes/78646"
            return httpx.Response(200, json={"nom": "Versailles", "code": "78646", "codeDepartement": "78"})
        if request.url.host == "www.data.gouv.fr":
            return httpx.Response(503)
        assert request.url.host == "api-lannuaire.service-public.gouv.fr"
        assert '"78646"' in request.url.params["where"]
        return httpx.Response(200, json={"results": [
            {"nom": "Mairie - Versailles", "code_insee_commune": "78646",
             "pivot": '[{"type_service_local":"mairie","code_insee_commune":["78646"]}]',
             "site_internet": '[{"libelle":"","valeur":"https://www.versailles.fr/"}]',
             "url_service_public": "https://lannuaire.service-public.gouv.fr/ile-de-france/yvelines/fiche",
             "adresse_courriel": "adresse-personnelle@exemple.invalid"},
            {"nom": "Mairie - Autre", "code_insee_commune": "99999"},
        ]})

    result = research_commune({"name": "Nom modifié par le client", "code": "78646"},
                              transport=httpx.MockTransport(handler))
    assert set(hosts) == {"geo.api.gouv.fr", "api-lannuaire.service-public.gouv.fr", "www.data.gouv.fr"}
    assert len(result) == 2
    assert {item["kind"] for item in result} == {"web"}
    rendered = json.dumps(result, ensure_ascii=False)
    assert "https://www.versailles.fr/" in rendered
    assert "adresse-personnelle" not in rendered
    assert "Nom modifié par le client" not in rendered
    assert "Mairie - Autre" not in rendered


def test_unavailable_directory_preserves_commune_and_never_follows_redirects():
    from travaux.enrollment_sources import research_commune

    def handler(request):
        if request.url.host == "geo.api.gouv.fr":
            return httpx.Response(200, json={"nom": "Versailles", "code": "78646"})
        if request.url.host == "www.data.gouv.fr":
            return httpx.Response(503)
        assert request.url.host == "api-lannuaire.service-public.gouv.fr"
        return httpx.Response(302, headers={"Location": "https://web-inattendu.example/"})

    result = research_commune({"code": "78646"}, transport=httpx.MockTransport(handler))
    assert len(result) == 1
    assert result[0]["id"] == "geo:78646"


def test_rne_keeps_only_function_and_start_date_for_the_exact_commune():
    from travaux.enrollment_sources import research_commune

    resource = "d5f400de-ae3f-4966-8cb6-a85c70c6c24a"

    def handler(request):
        if request.url.host == "geo.api.gouv.fr":
            return httpx.Response(200, json={"nom": "Versailles", "code": "78646"})
        if request.url.host == "api-lannuaire.service-public.gouv.fr":
            return httpx.Response(503)  # Independent optional enrichment.
        if request.url.host == "www.data.gouv.fr":
            assert request.url.path == "/api/1/datasets/repertoire-national-des-elus-1/"
            return httpx.Response(200, json={"resources": [
                {"title": "elus-conseillers-municipaux-cm.csv", "id": "invalid"},
                {"title": "elus-conseillers-municipaux-cm.csv", "id": resource,
                 "last_modified": "2026-11-20T10:52:15.875000+00:00"},
            ]})
        assert request.url.host == "tabular-api.data.gouv.fr"
        assert request.url.path == f"/api/resources/{resource}/data/"
        assert request.url.params["Code de la commune__exact"] == "78646"
        assert set(request.url.params["columns"].split(",")) == {
            "Code de la commune", "Libellé de la fonction", "Date de début de la fonction",
        }
        return httpx.Response(200, json={"data": [
            {"Code de la commune": "78646", "Libellé de la fonction": "Maire", "Date de début de la fonction": "2026-03-20",
             "Nom de l'élu": "Nom volontairement ignoré", "Date de naissance": "1993-03-20"},
            {"Code de la commune": "01001", "Libellé de la fonction": "Rôle d’une autre commune"},
        ]})

    result = research_commune({"code": "78646"}, transport=httpx.MockTransport(handler))
    assert len(result) == 2
    elected = result[1]
    assert elected["id"] == "rne:78646"
    assert "Maire" in elected["excerpt"] and "2026-03-20" in elected["excerpt"]
    assert "1993-03-20" not in str(elected) and "ignoré" not in str(elected)
    assert "autre commune" not in str(elected)


def test_document_extracts_plain_rows_and_rejects_unexpected_format():
    from travaux.enrollment_sources import extract_source

    result = extract_source("organigramme.csv", "Service;Responsable\nVoirie;DGS".encode())
    assert result["title"] == "organigramme.csv"
    assert result["kind"] == "document"
    assert result["excerpt"] == "Service;Responsable\nVoirie;DGS"
    assert result["locator"] == "Lignes 1 à 2"
    assert extract_source("organigramme.csv", b"Autre")["id"] != result["id"]
    with pytest.raises(DomainError, match="format"):
        extract_source("inconnu.html", b"<html>test</html>")


def _xlsx(rows):
    output = io.BytesIO()
    with ZipFile(output, "w") as archive:
        ns = 'xmlns="http://schemas.openxmlformats.org/spreadsheetml/2006/main"'
        rel = 'xmlns:r="http://schemas.openxmlformats.org/officeDocument/2006/relationships"'
        archive.writestr("xl/workbook.xml", f'<workbook {ns} {rel}><sheets><sheet name="Équipe" r:id="rId1"/></sheets></workbook>')
        archive.writestr("xl/_rels/workbook.xml.rels", '<Relationships xmlns="http://schemas.openxmlformats.org/package/2006/relationships"><Relationship Id="rId1" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/worksheet" Target="worksheets/sheet1.xml"/></Relationships>')
        archive.writestr("xl/worksheets/sheet1.xml", f'<worksheet {ns}><sheetData>{rows}</sheetData></worksheet>')
    return output.getvalue()


def test_document_extracts_free_xlsx_columns_with_row_provenance():
    from travaux.enrollment_sources import extract_source

    result = extract_source("organigramme.xlsx", _xlsx('<row r="2"><c r="A2" t="inlineStr"><is><t>Voirie</t></is></c><c r="B2" t="inlineStr"><is><t>DGS</t></is></c><c r="C2"><f>1+1</f><v>999</v></c></row>'))
    assert 'Équipe, ligne 2' in result["excerpt"]
    assert 'Voirie' in result["excerpt"] and 'DGS' in result["excerpt"]
    assert '999' not in result["excerpt"]


def test_xlsx_sparse_cells_and_literal_separators_preserve_hierarchy_columns():
    from travaux.enrollment_outline import table_relations
    from travaux.enrollment_sources import extract_source

    data = _xlsx('''
        <row r="1">
            <c r="A1" t="inlineStr"><is><t>Service</t></is></c>
            <c r="B1" t="inlineStr"><is><t>Rattachement</t></is></c>
            <c r="C1" t="inlineStr"><is><t>Observation</t></is></c>
        </row>
        <row r="2">
            <c r="A2" t="inlineStr"><is><t>Voirie</t></is></c>
            <c r="C2" t="inlineStr"><is><t>Véhicule à remplacer</t></is></c>
        </row>
        <row r="3">
            <c r="B3" t="inlineStr"><is><t>DGS</t></is></c>
            <c r="A3" t="inlineStr"><is><t>Culture | Médiathèque</t></is></c>
        </row>
    ''')
    result = extract_source("organigramme.xlsx", data)
    assert list(table_relations(result["excerpt"])) == [("Culture | Médiathèque", "DGS")]


def test_organigramme_bullets_preserve_dgs_reporting_lines_and_document_evidence():
    from travaux.enrollment_outline import prepare_outline
    from travaux.enrollment_sources import extract_source

    document = extract_source("montdes-aulnes-organigramme.txt", (
        "Direction générale des services (DGS) — Alix Mornel.\n\n"
        "Services rattachés à la DGS\n\n"
        "• Culture et vie associative — Iris Solen, responsable Culture.\n"
        "• Finances et commande publique — Nora Barvel, responsable Finances.\n"
        "• Travaux et patrimoine — Sami Le Noret, responsable Travaux.\n\n"
        "Lecture restreinte\n"
        "• Lou Arvor — Lectrice invitée pour le compte rendu de la passerelle.\n"
    ).encode())
    state = {"commune": {"name": "Montdes-Aulnes"}, "sources": [document], "_answers": {}}
    modules = {"culture_associations", "finances_m57", "travaux_terrain"}

    proposals = prepare_outline(state, None, modules)

    structure = {item["label"]: item for item in proposals if item["group"] == "structure"}
    expected_children = {"Culture et vie associative", "Finances et commande publique", "Travaux et patrimoine"}
    assert set(structure) == {"Mairie de Montdes-Aulnes", "Direction générale des services", *expected_children}
    dgs = structure["Direction générale des services"]["id"]
    for label in expected_children:
        assert structure[label]["parent_id"] == dgs
        assert structure[label]["source_ids"] == [document["id"]]
    assert {item["module_key"] for item in proposals if item["group"] == "modules"} == modules
    assert all(item["decision"] == "pending" for item in proposals)
    assert all("Lou Arvor" not in item["detail"] for item in proposals if item["group"] == "access")


def test_model_sees_only_official_sources_and_returns_local_draft_ids():
    from travaux.enrollment_sources import propose_items

    settings = SimpleNamespace(mode="pilot", llm="mistral", egress_approved=True, chat_model="synthetic", mistral_url="https://llm.example.invalid/chat", mistral_key="synthetic")
    state = {"commune": {"name": "Note privée", "code": "78646"},
             "messages": [{"role": "user", "text": "Entretien privé"}],
             "sources": [
                 {"id": "geo:78646", "title": "Découpage administratif", "kind": "web", "excerpt": "Commune de Versailles", "url": "https://geo.api.gouv.fr/communes/78646"},
                 {"id": "doc:private", "title": "Pièce privée", "kind": "document", "excerpt": "Dossier privé"},
                 {"id": "unknown", "title": "Contenu inconnu", "kind": "web", "excerpt": "Autre texte", "url": "https://unknown.example/"},
             ]}

    def handler(request):
        assert request.url.host == "llm.example.invalid"
        payload = json.loads(request.content)
        assert "tools" not in payload
        encoded = json.dumps(payload, ensure_ascii=False)
        for excluded in ("Note privée", "Entretien privé", "Dossier privé", "Autre texte"):
            assert excluded not in encoded
        suggestions = {"positions": [{"label": "Commune de Versailles", "description": "Collectivité", "source_id": "geo:78646", "quote": "Commune de Versailles"}]}
        return httpx.Response(200, json={"choices": [{"message": {"content": json.dumps(suggestions)}}]})

    result = propose_items(settings, state, transport=httpx.MockTransport(handler))
    assert result[0]["group"] == "structure"
    assert result[0]["id"].startswith("suggestion:")
    assert result[0]["source_ids"] == ["geo:78646"]


def test_model_rejects_unknown_evidence_and_unexpected_grants():
    from travaux.enrollment_sources import propose_items

    settings = SimpleNamespace(mode="pilot", llm="mistral", egress_approved=True, chat_model="synthetic", mistral_url="https://llm.example.invalid/chat", mistral_key="synthetic")
    state = {"commune": {"code": "78646"}, "sources": [
        {"id": "geo:78646", "title": "Découpage administratif", "kind": "web", "excerpt": "Commune de Versailles", "url": "https://geo.api.gouv.fr/communes/78646"},
    ]}

    def handler(_request):
        suggestions = {"positions": [{"label": "Poste non sourcé", "description": "Collectivité", "source_id": "doc:inconnu", "quote": "citation inventée", "permission": "admin"}]}
        return httpx.Response(200, json={"choices": [{"message": {"content": json.dumps(suggestions)}}]})

    with pytest.raises(DomainError, match="propositions"):
        propose_items(settings, state, transport=httpx.MockTransport(handler))
    settings.egress_approved = False
    assert propose_items(settings, state, transport=httpx.MockTransport(lambda _: pytest.fail("appel inattendu"))) is None
