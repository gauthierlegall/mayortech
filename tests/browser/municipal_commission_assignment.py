"""Verify an administrator can assign and revoke a commission in a local test workspace."""

from __future__ import annotations

import argparse
from contextlib import contextmanager
from datetime import datetime, timedelta, timezone
import ipaddress
import json
import os
from pathlib import Path
import socket
import sys
from tempfile import TemporaryDirectory
from threading import Thread
import time
from urllib.parse import quote

from cryptography import x509
from cryptography.hazmat.primitives import hashes, serialization
from cryptography.hazmat.primitives.asymmetric import ec
from cryptography.x509.oid import NameOID
from fastapi.responses import FileResponse
from fastapi.staticfiles import StaticFiles
from playwright.sync_api import expect, sync_playwright
import uvicorn

ROOT = Path(__file__).resolve().parents[2]
TENANT = "recette-affectations-fictive"
BASE_PATH = "/api/v1/commissions/commission-1/members"


def local_certificate(directory):
    private_key = ec.generate_private_key(ec.SECP256R1())
    identity = x509.Name([x509.NameAttribute(NameOID.COMMON_NAME, "127.0.0.1")])
    now = datetime.now(timezone.utc)
    certificate = (
        x509.CertificateBuilder().subject_name(identity).issuer_name(identity)
        .public_key(private_key.public_key()).serial_number(x509.random_serial_number())
        .not_valid_before(now - timedelta(minutes=1)).not_valid_after(now + timedelta(hours=1))
        .add_extension(x509.SubjectAlternativeName([x509.IPAddress(ipaddress.ip_address("127.0.0.1"))]), critical=False)
        .sign(private_key, hashes.SHA256())
    )
    cert_path = directory / "cert.pem"
    key_path = directory / "key.pem"
    cert_path.write_bytes(certificate.public_bytes(serialization.Encoding.PEM))
    key_path.write_bytes(private_key.private_bytes(
        serialization.Encoding.PEM, serialization.PrivateFormat.PKCS8, serialization.NoEncryption(),
    ))
    return cert_path, key_path


@contextmanager
def test_workspace(dist):
    for key in tuple(os.environ):
        if key.startswith("TRAVAUX_") or key in {"SSLKEYLOGFILE", "QUICLOGDIR"}:
            os.environ.pop(key)
    sys.path.insert(0, str(ROOT / "src"))
    from travaux.api import create_app
    from travaux.config import Settings

    with TemporaryDirectory(prefix="mandat-affectations-") as data, socket.socket() as listener:
        directory = Path(data)
        listener.bind(("127.0.0.1", 0))
        origin = f"https://127.0.0.1:{listener.getsockname()[1]}"
        app = create_app(Settings(
            mode="staging", auth_mode="oidc", tenant_id=TENANT,
            db_path=directory / "workspace.sqlite", allowed_hosts=("127.0.0.1",), public_origin=origin,
        ))
        app.mount("/web/product", StaticFiles(directory=dist, html=True))
        app.router.routes.insert(0, app.router.routes.pop())

        @app.get("/espace.html")
        def candidate():
            return FileResponse(dist / "index.html")

        app.router.routes.insert(0, app.router.routes.pop())
        member = app.state.identities.provision("https://identite.example.test", "recette-agent", "Agent fictif", "editor")
        admin = app.state.identities.provision("https://identite.example.test", "recette-admin", "Direction fictive", "admin")
        app.state.commissions.set_member_commission_role(
            TENANT, "commission-4", member["actor_id"], "editor", updated_by=admin["actor_id"],
        )
        project = app.state.repo.create_project(
            TENANT, "FIN-RECETTE", "Éclairage de la place fictive", commission_id="commission-1",
        )
        foreign_project = app.state.repo.create_project(
            TENANT, "SOL-RECETTE", "Dossier Solidarités fictif", commission_id="commission-2",
        )
        sessions = {key: app.state.sessions.issue(actor["actor_id"], TENANT)
                    for key, actor in (("admin", admin), ("agent", member))}
        cert, key = local_certificate(directory)
        server = uvicorn.Server(uvicorn.Config(
            app, log_level="warning", ssl_certfile=str(cert), ssl_keyfile=str(key), access_log=False,
        ))
        thread = Thread(target=server.run, kwargs={"sockets": [listener]}, daemon=True)
        thread.start()
        try:
            for _ in range(200):
                if server.started:
                    break
                if not thread.is_alive():
                    raise RuntimeError("Le serveur de recette s’est arrêté.")
                time.sleep(0.05)
            else:
                raise RuntimeError("Le serveur de recette ne répond pas.")
            yield origin, sessions, member["actor_id"], project["id"], foreign_project["id"]
        finally:
            server.should_exit = True
            thread.join(timeout=10)
            app.state.repo.close()


def check_assignment(browser, origin, sessions, member_id, project_id, foreign_project_id, output):
    contexts = {}
    errors = []
    for actor, session in sessions.items():
        context = browser.new_context(
            locale="fr-FR", viewport={"width": 1920, "height": 1080},
            ignore_https_errors=True, service_workers="block",
        )
        context.route("**/*", lambda route: route.continue_()
                      if route.request.url.startswith(origin + "/") else route.abort())
        context.add_cookies([{"name": "travaux_session", "value": session, "url": origin}])
        contexts[actor] = context
        onboarding_url = origin + "/api/v1/onboarding"
        progress = context.request.get(onboarding_url)
        assert progress.ok
        onboarding = context.request.patch(onboarding_url, headers={"X-Requested-With": "Travaux", "Origin": origin},
                                           data={"completed_steps": [], "dismissed": True,
                                                 "expected_revision": progress.json()["revision"]})
        assert onboarding.ok and onboarding.json()["dismissed"]

    page = contexts["admin"].new_page()
    try:
        agent = contexts["agent"]
        project_url = origin + f"/api/v1/projects/{project_id}"
        foreign_url = origin + f"/api/v1/projects/{foreign_project_id}"
        assert agent.request.get(project_url).status == 404
        page.on("pageerror", lambda error: errors.append(str(error)))
        page.set_default_timeout(12000)
        page.goto(origin + "/espace.html#/parametres?section=members")
        expect(page.get_by_role("heading", name="Membres de l’organisation")).to_be_visible()
        page.get_by_role("button", name="Affecter à une commission").click()
        dialog = page.get_by_role("dialog", name="Affecter à une commission")
        dialog.get_by_role("combobox", name="Commission", exact=True).select_option("commission-1")
        dialog.get_by_role("combobox", name="Membre", exact=True).select_option(member_id)
        dialog.get_by_label("Rôle dans la commission").select_option("reader")
        assert agent.request.get(project_url).status == 404
        page.screenshot(path=str(output / "01-relecture-1920.png"), animations="disabled")
        endpoint = origin + BASE_PATH + "/" + quote(member_id, safe="")
        with page.expect_response(lambda response: response.url == endpoint and response.request.method == "PUT") as saved:
            dialog.get_by_role("button", name="Enregistrer l’affectation").click()
        assert saved.value.status == 200 and saved.value.json()["role"] == "reader"
        assert saved.value.request.post_data_json == {"role": "reader", "expected_revision": 0}
        expect(dialog.get_by_text("Affectation enregistrée.")).to_be_visible()
        assert agent.request.get(project_url).status == 200
        assert agent.request.get(foreign_url).status == 404

        agent_page = agent.new_page()
        agent_page.on("pageerror", lambda error: errors.append(str(error)))
        agent_page.goto(origin + "/espace.html#/profils")
        agent_page.locator('[data-profile-id="commission-1"]').click(timeout=12000)
        agent_page.wait_for_url(origin + "/espace.html#/", timeout=12000)
        expect(agent_page.get_by_role("navigation", name="Navigation principale")).to_be_visible()
        agent_page.get_by_role("link", name="Voir les dossiers", exact=True).click(timeout=12000)
        expect(agent_page.get_by_text("Éclairage de la place fictive", exact=True).first).to_be_visible()
        expect(agent_page.get_by_text("Dossier Solidarités fictif", exact=True)).to_have_count(0)
        agent_page.screenshot(path=str(output / "02-perimetre-agent-1920.png"), animations="disabled")

        page.set_viewport_size({"width": 390, "height": 844})
        page.screenshot(path=str(output / "03-affectation-mobile.png"), animations="disabled")
        assert page.evaluate("document.documentElement.scrollWidth <= window.innerWidth")
        dialog.get_by_label("Rôle dans la commission").select_option("none")
        with page.expect_response(lambda response: response.url == endpoint + "?expected_revision=1"
                                  and response.request.method == "DELETE") as removed:
            dialog.get_by_role("button", name="Retirer l’affectation").click()
        assert removed.value.status == 200 and removed.value.json()["removed"] is True
        assert agent.request.get(project_url).status == 404
        assert not errors, errors
    except Exception:
        page.screenshot(path=str(output / "erreur.png"), animations="disabled")
        (output / "erreur-dom.txt").write_text(page.locator("body").aria_snapshot(), encoding="utf-8")
        if agent.pages:
            agent.pages[0].screenshot(path=str(output / "erreur-agent.png"), animations="disabled")
            (output / "erreur-agent-dom.txt").write_text(agent.pages[0].locator("body").aria_snapshot(), encoding="utf-8")
        raise
    finally:
        for context in contexts.values():
            context.close()


if __name__ == "__main__":
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("output", type=Path)
    parser.add_argument("--bundle", type=Path, default=ROOT / "frontend-lovable" / "dist")
    args = parser.parse_args()
    output = args.output.resolve()
    output.mkdir(parents=True, exist_ok=True)
    with test_workspace(args.bundle.resolve()) as workspace, sync_playwright() as playwright:
        browser = playwright.chromium.launch(channel="chrome", headless=True)
        try:
            check_assignment(browser, *workspace, output)
        finally:
            browser.close()
    (output / "resultat.json").write_text(json.dumps({
        "assignment_requires_confirmation": True, "agent_can_read_finance_after_assignment": True,
        "unrelated_project_stays_hidden": True, "revocation_removes_access": True,
    }, indent=2) + "\n", encoding="utf-8")
