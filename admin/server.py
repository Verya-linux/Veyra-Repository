#!/usr/bin/env python3
"""Veyra Repository submission server.

Provides account registration/login and a three-stage application submission
workflow:

  1. pending        — submitted; automatic checks failed or are incomplete
  2. auto_approved  — automatic checks passed; awaiting administrator confirmation
  3. confirmed      — confirmed by the repository administrator and published

The first account created on the server becomes the administrator.

Run:
    python3 server.py --port 8083
"""

import argparse
import base64
import hashlib
import hmac
import io
import json
import os
import secrets
import shutil
import subprocess
import sys
import tarfile
import tempfile
import threading
import time
from datetime import datetime, timezone
from http.server import BaseHTTPRequestHandler, ThreadingHTTPServer
from urllib.parse import urlparse

try:
    import zstandard
except ImportError:
    zstandard = None

# ---------------------------------------------------------------------------
# Configuration
# ---------------------------------------------------------------------------

DATA_DIR = os.environ.get("VEYRA_DATA", "/home/suiren/veyra-submissions")
REPO_DIR = os.environ.get("VEYRA_REPO_DIR", "/home/suiren/veyra-repo")
WEBSITE_DIR = os.environ.get("VEYRA_WEBSITE_DIR", "/home/suiren/veyra-website")
PACKAGES_DIR = os.environ.get("VEYRA_PACKAGES_DIR", "/home/suiren/veyra-packages")
KEY_FILE = os.environ.get("VEYRA_KEY_FILE", "/home/suiren/veyra-key/key.hex")
REPO_BUILD = os.environ.get(
    "VEYRA_REPO_BUILD", "/home/suiren/veyra-src/target/release/veyra-repo-build"
)
REPO_NAME = os.environ.get("VEYRA_REPO_NAME", "official")
REPO_BASE_URL = os.environ.get(
    "VEYRA_REPO_BASE_URL", "https://veyra-repo.studio-nosa.live"
)
MAX_UPLOAD = 64 * 1024 * 1024  # 64 MiB

STATUS_PENDING = "pending"
STATUS_AUTO_APPROVED = "auto_approved"
STATUS_CONFIRMED = "confirmed"
STATUS_REJECTED = "rejected"

STATUS_LABELS = {
    STATUS_PENDING: "Pending",
    STATUS_AUTO_APPROVED: "Auto-approved (awaiting repository administrator)",
    STATUS_CONFIRMED: "Confirmed (repository administrator verified)",
    STATUS_REJECTED: "Rejected",
}

_lock = threading.Lock()


# ---------------------------------------------------------------------------
# Persistence helpers
# ---------------------------------------------------------------------------

def _path(name):
    os.makedirs(DATA_DIR, exist_ok=True)
    return os.path.join(DATA_DIR, name)


def _load(name, default):
    p = _path(name)
    if not os.path.isfile(p):
        return default
    try:
        with open(p, "r", encoding="utf-8") as f:
            return json.load(f)
    except Exception:
        return default


def _save(name, value):
    p = _path(name)
    tmp = p + ".tmp"
    with open(tmp, "w", encoding="utf-8") as f:
        json.dump(value, f, ensure_ascii=False, indent=2)
    os.replace(tmp, p)


def load_accounts():
    return _load("accounts.json", {})


def save_accounts(accounts):
    _save("accounts.json", accounts)


def load_sessions():
    return _load("sessions.json", {})


def save_sessions(sessions):
    _save("sessions.json", sessions)


def load_submissions():
    return _load("submissions.json", [])


def save_submissions(subs):
    _save("submissions.json", subs)


# ---------------------------------------------------------------------------
# Password hashing and sessions
# ---------------------------------------------------------------------------

def hash_password(password, salt=None):
    if salt is None:
        salt = secrets.token_hex(16)
    digest = hashlib.pbkdf2_hmac(
        "sha256", password.encode("utf-8"), bytes.fromhex(salt), 200_000
    )
    return salt, digest.hex()


def verify_password(password, salt, expected_hex):
    _, actual = hash_password(password, salt)
    return hmac.compare_digest(actual, expected_hex)


def create_session(username):
    sessions = load_sessions()
    token = secrets.token_urlsafe(32)
    sessions[token] = {
        "username": username,
        "expires": time.time() + 7 * 24 * 3600,
    }
    save_sessions(sessions)
    return token


def session_user(headers):
    auth = headers.get("Authorization", "")
    if not auth.startswith("Bearer "):
        return None
    token = auth[len("Bearer "):].strip()
    sessions = load_sessions()
    entry = sessions.get(token)
    if not entry:
        return None
    if entry["expires"] < time.time():
        sessions.pop(token, None)
        save_sessions(sessions)
        return None
    accounts = load_accounts()
    account = accounts.get(entry["username"])
    if not account:
        return None
    return {"username": entry["username"], "is_admin": account.get("is_admin", False)}


# ---------------------------------------------------------------------------
# VAPP inspection (automatic checks)
# ---------------------------------------------------------------------------

def inspect_vapp(data):
    """Parse a VAPP package and return (info, reasons).

    `reasons` is a list of failed automatic checks. An empty list means the
    package passed automatic validation.
    """
    reasons = []
    info = {}

    if zstandard is None:
        return info, ["zstandard module is not available on the server"]

    try:
        dctx = zstandard.ZstdDecompressor()
        with dctx.stream_reader(io.BytesIO(data)) as reader:
            with tarfile.open(fileobj=reader, mode="r|") as tar:
                files = {}
                for member in tar:
                    if not member.isfile():
                        continue
                    name = member.name
                    while name.startswith("./"):
                        name = name[2:]
                    f = tar.extractfile(member)
                    if f is not None:
                        files[name] = f.read()
    except Exception as e:
        return info, [f"not a valid VAPP archive: {e}"]

    if "vapp.json" not in files:
        return info, ["missing vapp.json"]

    try:
        descriptor = json.loads(files["vapp.json"])
    except Exception as e:
        return info, [f"invalid vapp.json: {e}"]

    if descriptor.get("schema") != "org.veyra.package.v1":
        reasons.append(f"unsupported package schema: {descriptor.get('schema')}")
    kind = descriptor.get("kind")
    if kind not in ("portable", "installable"):
        reasons.append(f"invalid package kind: {kind}")
    info["id"] = descriptor.get("id")
    info["version"] = descriptor.get("version")
    info["kind"] = kind
    info["architecture"] = descriptor.get("architecture", [])

    if "checksums/sha256.json" not in files:
        reasons.append("missing checksums/sha256.json")
    else:
        try:
            checksums = json.loads(files["checksums/sha256.json"])
            for path, expected in checksums.get("files", {}).items():
                if path not in files:
                    reasons.append(f"missing file listed in checksums: {path}")
                    continue
                actual = hashlib.sha256(files[path]).hexdigest()
                if actual != expected:
                    reasons.append(f"checksum mismatch: {path}")
        except Exception as e:
            reasons.append(f"invalid checksums/sha256.json: {e}")

    if "manifests/application.json" not in files:
        reasons.append("missing manifests/application.json")
    else:
        try:
            manifest = json.loads(files["manifests/application.json"])
            info["name"] = manifest.get("name")
            info["summary"] = manifest.get("description")
            if manifest.get("id") != descriptor.get("id"):
                reasons.append("id mismatch between vapp.json and manifest")
            if manifest.get("version") != descriptor.get("version"):
                reasons.append("version mismatch between vapp.json and manifest")
        except Exception as e:
            reasons.append(f"invalid manifests/application.json: {e}")

    signatures = [p for p in files if p.startswith("signatures/") and p.endswith(".sig")]
    info["signed"] = bool(signatures)
    if not signatures:
        reasons.append("package is unsigned (signatures/*.sig is required)")

    return info, reasons


# ---------------------------------------------------------------------------
# Repository publishing
# ---------------------------------------------------------------------------

def rebuild_repository():
    """Rebuild the repository from all confirmed packages and swap it in."""
    packages = sorted(
        os.path.join(PACKAGES_DIR, f)
        for f in os.listdir(PACKAGES_DIR)
        if f.endswith(".vapply") or f.endswith(".vapp")
    )

    tmp = tempfile.mkdtemp(prefix="veyra-repo-", dir=os.path.dirname(REPO_DIR))
    try:
        cmd = [
            REPO_BUILD,
            "--output", tmp,
            "--name", REPO_NAME,
            "--repo-type", "official",
            "--description", "Official Veyra application repository",
            "--homepage", REPO_BASE_URL + "/",
            "--priority", "100",
            "--key-file", KEY_FILE,
            "--website", WEBSITE_DIR,
            "--base-url", REPO_BASE_URL,
        ] + packages
        proc = subprocess.run(cmd, capture_output=True, text=True, timeout=600)
        if proc.returncode != 0:
            raise RuntimeError(
                f"veyra-repo-build failed: {proc.stderr.strip() or proc.stdout.strip()}"
            )

        # Replace the repository contents in place (nginx mounts the directory).
        for name in os.listdir(REPO_DIR):
            target = os.path.join(REPO_DIR, name)
            if os.path.isdir(target) and not os.path.islink(target):
                shutil.rmtree(target)
            else:
                os.remove(target)
        for name in os.listdir(tmp):
            shutil.move(os.path.join(tmp, name), os.path.join(REPO_DIR, name))
    finally:
        shutil.rmtree(tmp, ignore_errors=True)


# ---------------------------------------------------------------------------
# HTTP handler
# ---------------------------------------------------------------------------

class Handler(BaseHTTPRequestHandler):
    server_version = "VeyraSubmission/0.1"

    def log_message(self, fmt, *args):
        sys.stderr.write("%s - %s\n" % (self.address_string(), fmt % args))

    # -- helpers -----------------------------------------------------------

    def _cors(self):
        self.send_header("Access-Control-Allow-Origin", "*")
        self.send_header("Access-Control-Allow-Headers", "Authorization, Content-Type")
        self.send_header("Access-Control-Allow-Methods", "GET, POST, OPTIONS")

    def _json(self, status, payload):
        body = json.dumps(payload, ensure_ascii=False).encode("utf-8")
        self.send_response(status)
        self._cors()
        self.send_header("Content-Type", "application/json; charset=utf-8")
        self.send_header("Content-Length", str(len(body)))
        self.end_headers()
        self.wfile.write(body)

    def _read_json(self):
        length = int(self.headers.get("Content-Length", "0") or "0")
        if length > MAX_UPLOAD:
            raise ValueError("request too large")
        raw = self.rfile.read(length) if length else b"{}"
        return json.loads(raw.decode("utf-8"))

    def _require_user(self):
        user = session_user(self.headers)
        if not user:
            self._json(401, {"error": "authentication required"})
            return None
        return user

    def _require_admin(self):
        user = self._require_user()
        if user is None:
            return None
        if not user.get("is_admin"):
            self._json(403, {"error": "administrator account required"})
            return None
        return user

    # -- routing -----------------------------------------------------------

    def do_OPTIONS(self):
        self.send_response(204)
        self._cors()
        self.end_headers()

    def do_GET(self):
        path = urlparse(self.path).path
        if path == "/api/health":
            return self._json(200, {"status": "ok"})
        if path == "/api/me":
            user = self._require_user()
            if user is None:
                return
            return self._json(200, {"user": user})
        if path == "/api/submissions":
            return self._list_submissions()
        if path.startswith("/api/submissions/"):
            return self._get_submission(path.rsplit("/", 1)[-1])
        if path == "/api/admin/accounts":
            user = self._require_admin()
            if user is None:
                return
            accounts = load_accounts()
            return self._json(200, {
                "accounts": [
                    {
                        "username": name,
                        "is_admin": acc.get("is_admin", False),
                        "created_at": acc.get("created_at"),
                    }
                    for name, acc in accounts.items()
                ]
            })
        return self._json(404, {"error": "not found"})

    def do_POST(self):
        path = urlparse(self.path).path
        try:
            if path == "/api/register":
                return self._register()
            if path == "/api/login":
                return self._login()
            if path == "/api/logout":
                return self._logout()
            if path == "/api/submit":
                return self._submit()
            if path.startswith("/api/admin/submissions/"):
                return self._admin_action(path)
        except ValueError as e:
            return self._json(400, {"error": str(e)})
        except Exception as e:
            return self._json(500, {"error": f"internal error: {e}"})
        return self._json(404, {"error": "not found"})

    # -- account endpoints -------------------------------------------------

    def _register(self):
        body = self._read_json()
        username = (body.get("username") or "").strip()
        password = body.get("password") or ""
        if not username or len(username) > 64:
            return self._json(400, {"error": "username is required (max 64 chars)"})
        if len(password) < 8:
            return self._json(400, {"error": "password must be at least 8 characters"})
        if not all(c.isalnum() or c in "._-" for c in username):
            return self._json(400, {"error": "username may contain letters, digits, '.', '_', '-'"})

        with _lock:
            accounts = load_accounts()
            if username in accounts:
                return self._json(409, {"error": "username already exists"})
            is_admin = len(accounts) == 0
            salt, digest = hash_password(password)
            accounts[username] = {
                "salt": salt,
                "hash": digest,
                "is_admin": is_admin,
                "created_at": datetime.now(timezone.utc).isoformat(),
            }
            save_accounts(accounts)
        token = create_session(username)
        return self._json(201, {
            "token": token,
            "user": {"username": username, "is_admin": is_admin},
        })

    def _login(self):
        body = self._read_json()
        username = (body.get("username") or "").strip()
        password = body.get("password") or ""
        accounts = load_accounts()
        account = accounts.get(username)
        if not account or not verify_password(password, account["salt"], account["hash"]):
            return self._json(401, {"error": "invalid username or password"})
        token = create_session(username)
        return self._json(200, {
            "token": token,
            "user": {"username": username, "is_admin": account.get("is_admin", False)},
        })

    def _logout(self):
        auth = self.headers.get("Authorization", "")
        if auth.startswith("Bearer "):
            token = auth[len("Bearer "):].strip()
            sessions = load_sessions()
            if token in sessions:
                sessions.pop(token)
                save_sessions(sessions)
        return self._json(200, {"ok": True})

    # -- submission endpoints ----------------------------------------------

    def _submit(self):
        user = self._require_user()
        if user is None:
            return
        body = self._read_json()
        filename = (body.get("filename") or "package.vapply").strip()
        package_b64 = body.get("package") or ""
        try:
            data = base64.b64decode(package_b64, validate=True)
        except Exception:
            return self._json(400, {"error": "package must be base64-encoded"})
        if not data:
            return self._json(400, {"error": "package is empty"})
        if len(data) > MAX_UPLOAD:
            return self._json(413, {"error": "package is too large"})

        info, reasons = inspect_vapp(data)

        with _lock:
            subs = load_submissions()
            # Duplicate check against confirmed submissions.
            for s in subs:
                if (
                    s.get("status") == STATUS_CONFIRMED
                    and s.get("app_id") == info.get("id")
                    and s.get("version") == info.get("version")
                ):
                    reasons.append(
                        f"{info.get('id')} {info.get('version')} is already published"
                    )
            sub_id = secrets.token_hex(8)
            pkg_path = os.path.join(DATA_DIR, f"{sub_id}.vapply")
            with open(pkg_path, "wb") as f:
                f.write(data)

            status = STATUS_AUTO_APPROVED if not reasons else STATUS_PENDING
            submission = {
                "submission_id": sub_id,
                "submitted_by": user["username"],
                "submitted_at": datetime.now(timezone.utc).isoformat(),
                "filename": filename,
                "size": len(data),
                "sha256": hashlib.sha256(data).hexdigest(),
                "status": status,
                "status_label": STATUS_LABELS[status],
                "auto_check": {"ok": not reasons, "reasons": reasons},
                "app_id": info.get("id"),
                "version": info.get("version"),
                "name": info.get("name"),
                "summary": info.get("summary"),
                "kind": info.get("kind"),
                "signed": info.get("signed", False),
                "reviewed_by": None,
                "reviewed_at": None,
                "reject_reason": None,
            }
            subs.append(submission)
            save_submissions(subs)

        return self._json(201, {"submission": submission})

    def _list_submissions(self):
        user = self._require_user()
        if user is None:
            return
        subs = load_submissions()
        if not user.get("is_admin"):
            subs = [s for s in subs if s.get("submitted_by") == user["username"]]
        return self._json(200, {"submissions": subs})

    def _get_submission(self, sub_id):
        user = self._require_user()
        if user is None:
            return
        subs = load_submissions()
        for s in subs:
            if s["submission_id"] == sub_id:
                if not user.get("is_admin") and s.get("submitted_by") != user["username"]:
                    return self._json(403, {"error": "not allowed"})
                return self._json(200, {"submission": s})
        return self._json(404, {"error": "submission not found"})

    def _admin_action(self, path):
        user = self._require_admin()
        if user is None:
            return
        parts = path.strip("/").split("/")
        # /api/admin/submissions/<id>/<action>
        if len(parts) != 5:
            return self._json(404, {"error": "not found"})
        sub_id, action = parts[3], parts[4]
        body = self._read_json()

        with _lock:
            subs = load_submissions()
            sub = next((s for s in subs if s["submission_id"] == sub_id), None)
            if sub is None:
                return self._json(404, {"error": "submission not found"})

            if action == "confirm":
                if sub["status"] == STATUS_CONFIRMED:
                    return self._json(409, {"error": "already confirmed"})
                if not sub.get("app_id") or not sub.get("version"):
                    return self._json(400, {"error": "package metadata is incomplete"})
                src = os.path.join(DATA_DIR, f"{sub_id}.vapply")
                if not os.path.isfile(src):
                    return self._json(400, {"error": "uploaded package is missing"})
                os.makedirs(PACKAGES_DIR, exist_ok=True)
                dest = os.path.join(PACKAGES_DIR, f"{sub['app_id']}-{sub['version']}.vapply")
                shutil.copyfile(src, dest)
                try:
                    rebuild_repository()
                except Exception as e:
                    os.remove(dest)
                    return self._json(500, {"error": f"publish failed: {e}"})
                sub["status"] = STATUS_CONFIRMED
                sub["status_label"] = STATUS_LABELS[STATUS_CONFIRMED]
                sub["reviewed_by"] = user["username"]
                sub["reviewed_at"] = datetime.now(timezone.utc).isoformat()
                save_submissions(subs)
                return self._json(200, {"submission": sub})

            if action == "reject":
                sub["status"] = STATUS_REJECTED
                sub["status_label"] = STATUS_LABELS[STATUS_REJECTED]
                sub["reviewed_by"] = user["username"]
                sub["reviewed_at"] = datetime.now(timezone.utc).isoformat()
                sub["reject_reason"] = body.get("reason") or ""
                save_submissions(subs)
                return self._json(200, {"submission": sub})

            return self._json(404, {"error": "unknown action"})


def main():
    parser = argparse.ArgumentParser(description="Veyra submission server")
    parser.add_argument("--host", default="0.0.0.0")
    parser.add_argument("--port", type=int, default=8083)
    args = parser.parse_args()

    os.makedirs(DATA_DIR, exist_ok=True)
    os.makedirs(PACKAGES_DIR, exist_ok=True)

    server = ThreadingHTTPServer((args.host, args.port), Handler)
    print(f"Veyra submission server listening on http://{args.host}:{args.port}")
    try:
        server.serve_forever()
    except KeyboardInterrupt:
        pass


if __name__ == "__main__":
    main()
