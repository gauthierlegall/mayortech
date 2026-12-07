"""Run the Culture and Finances relay in Chrome against an isolated SQLite workspace."""
from __future__ import annotations

import argparse
from datetime import datetime, timedelta, timezone
import ipaddress
import os
from pathlib import Path
import socket
import subprocess
import sys
import tempfile
import threading
import time

from cryptography import x509
from cryptography.hazmat.primitives import hashes, serialization
from cryptography.hazmat.primitives.asymmetric import ec
from cryptography.x509.oid import NameOID
from fastapi import HTTPException
from fastapi.responses import RedirectResponse
import uvicorn

ROOT = Path(__file__).resolve().parents[2]
TENANT = "keravel-finances-audit-local"


def certificate(path: Path):
    key = ec.generate_private_key(ec.SECP256R1())
    name = x509.Name([x509.NameAttribute(NameOID.COMMON_NAME, "127.0.0.1")])
    now = datetime.now(timezone.utc)
    cert = (x509.CertificateBuilder().subject_name(name).issuer_name(name).public_key(key.public_key())
            .serial_number(x509.random_serial_number()).not_valid_before(now - timedelta(minutes=1))
            .not_valid_after(now + timedelta(hours=5))
            .add_extension(x509.SubjectAlternativeName([x509.IPAddress(ipaddress.ip_address("127.0.0.1"))]), False)
            .sign(key, hashes.SHA256()))
    certificate_path, key_path = path / "cert.pem", path / "key.pem"
    certificate_path.write_bytes(cert.public_bytes(serialization.Encoding.PEM))
    key_path.write_bytes(key.private_bytes(serialization.Encoding.PEM, serialization.PrivateFormat.PKCS8, serialization.NoEncryption()))
    return certificate_path, key_path


def fixture(path: Path, origin: str):
    sys.path.insert(0, str(ROOT / "src"))
    from travaux.api import create_app
    from travaux.config import Settings
    from travaux.organization_modules import ALL_MODULE_KEYS

    settings = Settings(mode="staging", auth_mode="oidc", db_path=path / "audit.sqlite3",
                        tenant_id=TENANT, public_origin=origin, allowed_hosts=("127.0.0.1",))
    app = create_app(settings)
    app.state.organization_modules_repo.update_modules(TENANT, ALL_MODULE_KEYS)
    admin = app.state.identities.provision("https://identite.recette.invalid", "admin", "Alix Mornel", "admin")
    app.state.governance.update_organization(
        {"actor_id": admin["actor_id"], "tenant_id": TENANT},
        "Montdes-Aulnes", "Direction générale des services", 0,
    )
    repo = app.state.repo
    actors = {}
    for subject, commission, role in (
        ("culture", "commission-4", "editor"),
        ("finance", "commission-1", "editor"),
        ("reader", "commission-1", "reader"),
    ):
        name = "Nora Barvel" if subject == "finance" else subject
        member = app.state.identities.provision("https://identite.recette.invalid", subject, name, role)
        actors[subject] = member["actor_id"]
        app.state.commissions.set_member_commission_role(TENANT, commission, member["actor_id"], role, updated_by="recette")

    for ident, ref, title in (
        ("qa-festival", "QA-CUL-001", "Festival des Brumes"),
        ("qa-lucioles", "QA-CUL-002", "Fête des Lucioles"),
    ):
        repo.create_project(TENANT, ref, title, project_id=ident, commission_id="commission-4", specialization="vie_associative")
        repo.culture_finances.save_budget_sheet(
            TENANT, ident, title="Budget saisi de recette", exercise=2027, created_by=actors["culture"],
            variants=[
                {"id": "var-1", "label": "Format en salle", "tax_basis": "ttc",
                 "amount_cents": 192500, "subsidies_cents": 40000},
                {"id": "var-2", "label": "Format plein air", "tax_basis": "ttc",
                 "amount_cents": 275000, "subsidies_cents": 40000},
            ],
        )
    repo.create_project(TENANT, "QA-FIN-001", "Vérification finances", project_id="qa-finances", commission_id="commission-1")

    @app.get("/_qa/sign-in/{subject}", include_in_schema=False)
    def sign_in(subject: str):
        if subject not in actors:
            raise HTTPException(404)
        token = app.state.sessions.issue(actors[subject], TENANT)
        response = RedirectResponse("/espace.html", status_code=303)
        response.set_cookie("travaux_session", token, httponly=True, secure=True, samesite="strict")
        return response

    return app


def main():
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("--output", type=Path, required=True)
    output = parser.parse_args().output.resolve()
    for key in list(os.environ):
        if key.startswith("TRAVAUX_"):
            os.environ.pop(key)
    with tempfile.TemporaryDirectory(prefix="mandat-culture-finances-") as directory, socket.socket() as listener:
        listener.bind(("127.0.0.1", 0))
        port = listener.getsockname()[1]
        origin = f"https://127.0.0.1:{port}"
        path = Path(directory)
        cert, key = certificate(path)
        config = uvicorn.Config(fixture(path, origin), host="127.0.0.1", port=port, ssl_certfile=str(cert),
                                ssl_keyfile=str(key), access_log=False, log_level="warning")
        server = uvicorn.Server(config)
        worker = threading.Thread(target=server.run, kwargs={"sockets": [listener]}, daemon=True)
        worker.start()
        try:
            deadline = time.monotonic() + 10
            while not server.started and worker.is_alive() and time.monotonic() < deadline:
                time.sleep(0.05)
            if not server.started:
                raise RuntimeError("Le serveur de recette local n’a pas démarré.")
            subprocess.run(
                ["node", str(Path(__file__).with_suffix(".mjs")), origin, str(output)],
                cwd=ROOT, timeout=100, check=True,
            )
        finally:
            server.should_exit = True
            worker.join(timeout=10)


if __name__ == "__main__":
    main()
