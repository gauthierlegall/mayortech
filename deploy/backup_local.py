"""Back up a Mandat SQLite database to a local encrypted Restic repository.

Run on the VPS. The optional PostgreSQL arguments also include an identity
database. The restore check uses a separate directory on the same VPS.
"""

from __future__ import annotations

import argparse
from contextlib import contextmanager
import hashlib
import json
import os
from pathlib import Path
import re
import secrets
import sqlite3
import subprocess
import tempfile


def checked_sqlite(path):
    with sqlite3.connect(path.resolve().as_uri() + "?mode=ro", uri=True) as db:
        if db.execute("PRAGMA integrity_check").fetchall() != [("ok",)]:
            raise ValueError("SQLite integrity check failed")


def safe_directory(path):
    path.mkdir(mode=0o700, parents=True, exist_ok=True)
    if path.is_symlink() or path.stat().st_uid != os.geteuid() or path.stat().st_mode & 0o077:
        raise ValueError(f"Expected a private operator-owned directory: {path}")


def file_digest(path):
    with path.open("rb") as stream:
        return hashlib.file_digest(stream, "sha256").hexdigest()


@contextmanager
def repository_lock(password_file):
    import fcntl

    safe_directory(password_file.parent)
    with (password_file.parent / (password_file.name + ".lock")).open("a") as lock:
        fcntl.flock(lock, fcntl.LOCK_EX)
        yield


def backup(args):
    if not args.sqlite.is_file():
        raise ValueError("SQLite source does not exist")
    if not re.fullmatch(r"sha256:[0-9a-f]{64}", args.restic_image):
        raise ValueError("Supply the local Restic image ID")
    root = args.repository.absolute()
    key = args.password_file.absolute()
    if root == key or root in key.parents or root in args.sqlite.resolve().parents:
        raise ValueError("Keep the repository, password file and source data separate")
    if bool(args.pg_container) != bool(args.pg_name) or bool(args.pg_name) != bool(args.pg_user):
        raise ValueError("Supply all three PostgreSQL options together")
    os.umask(0o077)
    safe_directory(root)
    safe_directory(key.parent)
    if not key.exists():
        if any(root.iterdir()):
            raise ValueError("The existing repository requires its original password file")
        try:
            with key.open("x") as stream:
                stream.write(secrets.token_urlsafe(48) + "\n")
        except FileExistsError:
            pass
    if (
        key.is_symlink()
        or not key.is_file()
        or key.stat().st_uid != os.geteuid()
        or key.stat().st_mode & 0o077
    ):
        raise ValueError("Unsafe password file permissions")
    with tempfile.TemporaryDirectory(prefix="mandat-backup-") as tmp:
        scratch = Path(tmp)
        source, restored = scratch / "source", scratch / "restored"
        source.mkdir()
        restored.mkdir()
        with (
            sqlite3.connect(args.sqlite.resolve().as_uri() + "?mode=ro", uri=True) as src,
            sqlite3.connect(source / "workspace.sqlite3") as dest,
        ):
            src.backup(dest)
        checked_sqlite(source / "workspace.sqlite3")
        if args.pg_container:
            with (source / "identity.dump").open("wb") as stream:
                subprocess.run(
                    ["docker", "exec", args.pg_container, "pg_dump", "-Fc", "-U", args.pg_user, args.pg_name],
                    stdout=stream,
                    check=True,
                )
        files = {p.name: file_digest(p) for p in source.iterdir()}

        def restic(*command):
            return subprocess.check_output(
                [
                    "docker",
                    "run",
                    "--rm",
                    "--pull=never",
                    "--network",
                    "none",
                    "--mount",
                    f"type=bind,src={root},dst=/repo",
                    "--mount",
                    f"type=bind,src={key},dst=/password,readonly",
                    "--mount",
                    f"type=bind,src={source},dst=/source,readonly",
                    "--mount",
                    f"type=bind,src={restored},dst=/restored",
                    args.restic_image,
                    "--no-cache",
                    "--repo",
                    "/repo",
                    "--password-file",
                    "/password",
                    *command,
                ],
                text=True,
                timeout=600,
            )

        if not (root / "config").is_file():
            restic("init")
        result = restic("backup", "--json", "--host", args.tag, "--tag", args.tag, "/source")
        summary = next(x for x in map(json.loads, result.splitlines()) if x.get("message_type") == "summary")
        snapshot = summary["snapshot_id"]
        if not re.fullmatch(r"[0-9a-f]{8,64}", snapshot):
            raise ValueError("Invalid snapshot ID")
        restic("restore", snapshot, "--target", "/restored")
        for name, digest in files.items():
            if file_digest(restored / "source" / name) != digest:
                raise ValueError("Restored file differs from backup source")
        checked_sqlite(restored / "source/workspace.sqlite3")
        if args.pg_container:
            with (restored / "source/identity.dump").open("rb") as stream:
                subprocess.run(
                    ["docker", "exec", "-i", args.pg_container, "pg_restore", "--list"],
                    stdin=stream,
                    stdout=subprocess.DEVNULL,
                    check=True,
                )
    return {
        "snapshot": snapshot,
        "tag": args.tag,
        "restored_files": sorted(files),
        "sqlite_integrity": "ok",
        "destination": "local-vps",
    }


if __name__ == "__main__":
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("--sqlite", type=Path, required=True)
    parser.add_argument("--repository", type=Path, required=True)
    parser.add_argument("--password-file", type=Path, required=True)
    parser.add_argument("--restic-image", required=True)
    parser.add_argument("--tag", required=True)
    for option in ("pg-container", "pg-name", "pg-user"):
        parser.add_argument("--" + option)
    args = parser.parse_args()
    with repository_lock(args.password_file.absolute()):
        print(json.dumps(backup(args)))
