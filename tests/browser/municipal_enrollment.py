"""Exercise the local enrollment UI in Chrome against an isolated SQLite workspace."""

from __future__ import annotations

import argparse
from contextlib import contextmanager
import json
from pathlib import Path
import socket
import sys
from tempfile import TemporaryDirectory
from threading import Thread
import time

from fastapi.staticfiles import StaticFiles
from playwright.sync_api import expect, sync_playwright
import uvicorn


ROOT = Path(__file__).resolve().parents[2]
sys.path.insert(0, str(ROOT / "src"))
from travaux.api import create_app  # noqa: E402
from travaux.config import Settings  # noqa: E402

API = "/api/v1/municipal-enrollment"
COMMUNE = "Keravel-sur-Rive"


@contextmanager
def isolated_site():
    with TemporaryDirectory(prefix="mandat-enrollment-") as data, socket.socket() as listener:
        listener.bind(("127.0.0.1", 0))
        port = listener.getsockname()[1]
        app = create_app(Settings(mode="demo", db_path=Path(data) / "workspace.sqlite", tenant_id="qa-kerforet"))
        app.mount("/web/product", StaticFiles(directory=ROOT / "frontend-lovable" / "dist", html=True))
        product_mount = app.router.routes.pop()
        web_index = next(index for index, route in enumerate(app.router.routes) if getattr(route, "path", None) == "/web")
        app.router.routes.insert(web_index, product_mount)
        server = uvicorn.Server(uvicorn.Config(app, log_level="warning", access_log=False, lifespan="on"))
        thread = Thread(target=server.run, kwargs={"sockets": [listener]}, daemon=True)
        thread.start()
        try:
            for _ in range(200):
                if server.started:
                    break
                if not thread.is_alive():
                    raise RuntimeError("Démarrage du serveur de recette interrompu.")
                time.sleep(0.05)
            else:
                raise RuntimeError("Démarrage du serveur de recette trop long.")
            yield f"http://127.0.0.1:{port}"
        finally:
            server.should_exit = True
            thread.join(timeout=10)


def browser_recipe(base: str, output: Path, report: dict):
    with sync_playwright() as playwright:
        browser = playwright.chromium.launch(channel="chrome", headless=True)
        context = browser.new_context(viewport={"width": 1920, "height": 1080}, locale="fr-FR", reduced_motion="reduce")
        page = context.new_page()
        page.on("pageerror", lambda error: report["js_errors"].append(str(error)))
        page.set_default_timeout(12000)

        def restrict(route):
            if route.request.url.startswith((base + "/", "data:", "blob:")):
                route.continue_()
            else:
                report["external_browser_requests"].append(route.request.url)
                route.abort()

        context.route("**/*", restrict)

        def state():
            response = page.request.get(base + API, max_retries=2)
            assert response.ok, response.text()
            return response.json()

        def capture(name):
            page.screenshot(path=str(output / name), animations="disabled")

        def mutate(action, suffix):
            with page.expect_response(lambda response: response.url == base + API + suffix and response.request.method != "GET") as changed:
                action()
            response = changed.value
            assert response.ok, response.text()
            return response.json()

        def answer(text):
            page.get_by_label("Votre réponse").fill(text)
            return mutate(lambda: page.get_by_role("button", name="Envoyer", exact=True).click(), "/messages")

        url = base + "/web/product/index.html#/parametres?section=enrolement"
        try:
            page.goto(url, wait_until="networkidle")
            expect(page.get_by_role("heading", name="Configurer ma mairie")).to_be_visible()
            assert state()["revision"] == 0
            assert page.request.get(base + API + "/organigramme").status == 404
            expect(page.get_by_role("link", name="Organigramme", exact=True)).to_have_count(0)

            answer(COMMUNE)
            expect(page.get_by_text("1 source publique", exact=True)).to_be_visible()
            mutate(lambda: page.get_by_label("Joindre un document").set_input_files({
                "name": "organisation-fictive.csv",
                "mimeType": "text/csv",
                "buffer": "Service;Responsable\nVoirie;Direction technique\n".encode("utf-8"),
            }), "/documents")
            assert any(source["kind"] == "document" for source in state()["sources"])

            for reply in (
                "Nous commençons par les Travaux et la Voirie.",
                "La Voirie dépend directement de la DGS.",
                "Une demande est instruite par la Voirie puis validée par la Direction générale.",
                "Les agents modifient leurs interventions et les élus consultent les dossiers autorisés.",
            ):
                if state()["stage"] != "interview":
                    break
                answer(reply)
            capture("01-entretien-1920.png")
            page.reload(wait_until="networkidle")
            expect(page.get_by_role("heading", name="Configurer ma mairie")).to_be_visible()
            assert any(message["text"] == COMMUNE for message in state()["messages"])
            report["checks"].append("Entretien et import conservés après rechargement")

            if state()["stage"] == "interview":
                mutate(lambda: page.get_by_role("button", name="Préparer le brouillon").click(), "/draft")
            proposal = state()
            assert {item["group"] for item in proposal["items"]} == {"structure", "modules", "workflows", "access"}
            expect(page.get_by_role("button", name="Publier la configuration", exact=True)).to_be_disabled()
            capture("02-revue-1920.png")
            page.get_by_role("button", name="Organigramme", exact=True).last.click()
            position = next(item for item in proposal["items"] if item["group"] == "structure" and not item.get("parent_id"))
            title = "Mairie de Keravel-sur-Rive · Organigramme municipal"
            detail = "Organisation relue par la direction générale."
            second = context.new_page()
            try:
                second.goto(url, wait_until="networkidle")
                other_card = second.get_by_role("article", name=position["label"], exact=True)
                other_card.get_by_role("button", name="Corriger", exact=True).click()
                other_card.get_by_label("Précisions").fill(detail)

                card = page.get_by_role("article", name=position["label"], exact=True)
                card.get_by_role("button", name="Corriger", exact=True).click()
                card.get_by_label("Intitulé").fill(title)
                item_path = f"/items/{position['id']}"
                mutate(lambda: card.get_by_role("button", name="Confirmer la correction", exact=True).click(), item_path)
                item_url = base + API + item_path
                with second.expect_response(lambda response: response.url == item_url and response.request.method == "PATCH") as stale:
                    other_card.get_by_role("button", name="Confirmer la correction", exact=True).click()
                assert stale.value.status == 409
                expect(second.get_by_text("Le brouillon a été actualisé.", exact=False)).to_be_visible()
                refreshed_card = second.get_by_role("article", name=title, exact=True)
                with second.expect_response(lambda response: response.url == item_url and response.request.method == "PATCH") as retried:
                    refreshed_card.get_by_role("button", name="Confirmer la correction", exact=True).click()
                assert retried.value.ok
                saved = next(item for item in state()["items"] if item["id"] == position["id"])
                assert saved["label"] == title and saved["detail"] == detail
            finally:
                second.close()
            report["checks"].append("Les corrections distinctes de deux onglets sont conservées")
            page.reload(wait_until="networkidle")
            voirie = next(item for item in state()["items"] if item["label"] == "Voirie")
            assert voirie["parent_id"] != position["id"]
            card = page.get_by_role("article", name="Voirie", exact=True)
            card.get_by_role("button", name="Corriger", exact=True).click()
            card.get_by_label("Rattachement").select_option(position["id"])
            mutate(lambda: card.get_by_role("button", name="Confirmer la correction", exact=True).click(), f"/items/{voirie['id']}")
            assert next(item for item in state()["items"] if item["id"] == voirie["id"])["parent_id"] == position["id"]
            report["checks"].append("Intitulé et rattachement corrigés dans le brouillon")

            group_tabs = {"structure": "Organigramme", "modules": "Modules", "workflows": "Circuits", "access": "Accès"}
            deferred = next(item["id"] for item in state()["items"] if item["group"] == "access")
            for group, tab in group_tabs.items():
                page.get_by_role("button", name=tab, exact=True).last.click()
                for item in (item for item in state()["items"] if item["group"] == group):
                    if item["decision"] == "confirmed":
                        continue
                    card = page.get_by_role("article", name=item["label"], exact=True)
                    decision = "Revoir plus tard" if item["id"] == deferred else "Confirmer"
                    mutate(lambda: card.get_by_role("button", name=decision, exact=True).click(), f"/items/{item['id']}")
            assert page.request.get(base + API + "/organigramme").status == 404
            page.get_by_role("button", name="Publier la configuration", exact=True).click()
            confirmation = page.get_by_role("dialog")
            result = mutate(lambda: confirmation.get_by_role("button", name="Publier", exact=True).click(), "/publish")
            assert result["published_at"]
            assert all(item["id"] != deferred for item in result["published_items"])
            report["checks"].append("Publication explicite après revue des quatre volets")

            expect(page.get_by_role("link", name="Organigramme", exact=True)).to_be_visible()
            page.get_by_role("link", name="Voir l’organigramme", exact=True).click()
            expect(page.get_by_role("heading", name="Organigramme", exact=True)).to_be_visible()
            expect(page.get_by_text(title, exact=True)).to_be_visible()
            topology = page.request.get(base + API + "/organigramme").json()
            assert topology["city"] == COMMUNE
            assert all(set(node) == {"id", "title", "holder", "type"} for node in topology["nodes"])
            capture("03-organigramme-1920.png")
            report["checks"].append("Organigramme publié consultable dans l’application")

            page.set_viewport_size({"width": 390, "height": 844})
            page.goto(url, wait_until="networkidle")
            expect(page.get_by_role("heading", name="Configurer ma mairie")).to_be_visible()
            assert page.evaluate("document.documentElement.scrollWidth <= window.innerWidth")
            capture("04-enrolement-mobile.png")
            report["checks"].append("Page mobile sans débordement horizontal")
            assert not report["js_errors"], report["js_errors"]
        except Exception:
            capture("erreur.png")
            raise
        finally:
            context.close()
            browser.close()


def main():
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("output", type=Path)
    output = parser.parse_args().output.resolve()
    output.mkdir(parents=True, exist_ok=True)
    report = {"checks": [], "js_errors": [], "external_browser_requests": []}
    try:
        with isolated_site() as base:
            browser_recipe(base, output, report)
        report["passed"] = True
    finally:
        (output / "resultat.json").write_text(json.dumps(report, ensure_ascii=False, indent=2) + "\n", encoding="utf-8")


if __name__ == "__main__":
    main()
