"""택티컬 댕댕 특공대 — 독립 계정·세이브 서버 (Render / Heroku / Docker 공용)

· 표준 라이브러리 + Flask 만 씁니다.  데이터는 DATA_DIR/uni-gunner.db (SQLite) 한 파일.
· 계정: 아이디/비밀번호(PBKDF2-SHA256), 세션 토큰(Bearer)
· 세이브: 계정마다 JSON 한 벌.  낙관적 잠금(rev)으로 두 기기가 서로 덮어쓰지 않게 하고,
         덮어쓰기 직전 세이브를 prev 에 남겨 한 번은 되돌릴 수 있게 합니다.

환경 변수
  DATA_DIR  세이브 DB 폴더 (기본 '.', Docker/Render 에서는 /data)
  PORT      listen 포트 (Docker CMD 에서 사용)
"""
from __future__ import annotations

import hashlib
import hmac
import json
import os
import re
import secrets
import sqlite3
import time
from datetime import datetime, timedelta, timezone

from flask import Flask, jsonify, request

SERVICE = "uni-gunner"
VERSION = "1.0.0"
DATA_DIR = os.environ.get("DATA_DIR", ".")
DB_PATH = os.path.join(DATA_DIR, "uni-gunner.db")
MAX_SAVE_BYTES = 2 * 1024 * 1024          # 2MB — 세이브 한 벌 상한
SESSION_DAYS = 30
USERNAME_RE = re.compile(r"^[a-z0-9_]{3,20}$")
PASSWORD_MIN = 6
PASSWORD_MAX = 128

app = Flask(__name__)
app.config["JSON_AS_ASCII"] = False
app.json.ensure_ascii = False


# ---------------------------------------------------------------- 공통
def now():
    return datetime.now(timezone.utc)


def now_iso():
    return now().isoformat(timespec="seconds")


def db():
    conn = sqlite3.connect(DB_PATH, timeout=15)
    conn.row_factory = sqlite3.Row
    conn.execute("PRAGMA journal_mode=WAL")
    conn.execute("PRAGMA synchronous=NORMAL")
    return conn


SCHEMA = """
CREATE TABLE IF NOT EXISTS accounts(
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  username TEXT UNIQUE NOT NULL,
  password_hash TEXT NOT NULL,
  created_at TEXT NOT NULL,
  last_login TEXT
);
CREATE TABLE IF NOT EXISTS sessions(
  token TEXT PRIMARY KEY,
  account_id INTEGER NOT NULL,
  created_at TEXT,
  last_seen TEXT,
  device TEXT
);
CREATE TABLE IF NOT EXISTS saves(
  account_id INTEGER PRIMARY KEY,
  data TEXT NOT NULL,
  rev INTEGER NOT NULL DEFAULT 1,
  updated_at TEXT,
  size INTEGER,
  device TEXT,
  prev TEXT,
  prev_at TEXT
);
"""


def init_db():
    os.makedirs(DATA_DIR, exist_ok=True)
    conn = db()
    try:
        conn.executescript(SCHEMA)
        conn.commit()
    finally:
        conn.close()


init_db()


def err(code, status=400, message=None):
    body = {"ok": False, "error": code}
    if message:
        body["message"] = message
    return jsonify(body), status


def body_json():
    data = request.get_json(silent=True)
    return data if isinstance(data, dict) else {}


# ---- 아주 단순한 요청 제한 (프로세스 메모리) ----
_HITS: dict[str, list[float]] = {}


def throttle(key, limit=20, window=60.0):
    """같은 키(IP+경로)로 window 초 안에 limit 번을 넘기면 True."""
    t = time.time()
    arr = [x for x in _HITS.get(key, []) if t - x < window]
    arr.append(t)
    _HITS[key] = arr[-200:]
    return len(arr) > limit


def client_ip():
    fwd = (request.headers.get("X-Forwarded-For") or "").split(",")[0].strip()
    return fwd or (request.remote_addr or "?")


# ---------------------------------------------------------------- 계정 / 세션
def hash_password(password, salt=None):
    salt = salt or secrets.token_hex(16)
    dk = hashlib.pbkdf2_hmac("sha256", password.encode("utf-8"), salt.encode("ascii"), 120000)
    return "pbkdf2$%s$%s" % (salt, dk.hex())


def verify_password(password, stored):
    try:
        _algo, salt, digest = stored.split("$")
    except (ValueError, AttributeError):
        return False
    dk = hashlib.pbkdf2_hmac("sha256", password.encode("utf-8"), salt.encode("ascii"), 120000)
    return hmac.compare_digest(dk.hex(), digest)


def token_of():
    head = request.headers.get("Authorization") or ""
    if head.lower().startswith("bearer "):
        return head[7:].strip()[:200]
    return (request.headers.get("X-Token") or "").strip()[:200] or None


def device_key():
    return (request.headers.get("X-User") or "")[:120]


def account_of(conn, token):
    if not token:
        return None
    return conn.execute(
        "SELECT a.* FROM sessions s JOIN accounts a ON a.id = s.account_id WHERE s.token = ?",
        (token,)).fetchone()


def current_account():
    """(account row, conn) 또는 (None, None)."""
    conn = db()
    acc = account_of(conn, token_of())
    if not acc:
        conn.close()
        return None, None
    return acc, conn


def new_session(conn, account_id):
    token = secrets.token_urlsafe(32)
    conn.execute(
        "INSERT INTO sessions(token, account_id, created_at, last_seen, device) VALUES(?,?,?,?,?)",
        (token, account_id, now_iso(), now_iso(), device_key()))
    conn.execute("DELETE FROM sessions WHERE created_at < ?",
                 ((now() - timedelta(days=SESSION_DAYS)).isoformat(timespec="seconds"),))
    return token


def account_public(acc):
    return {"id": acc["id"], "username": acc["username"], "createdAt": acc["created_at"]}


def save_meta(row):
    if not row:
        return None
    return {"rev": row["rev"], "updatedAt": row["updated_at"], "size": row["size"]}


# ---------------------------------------------------------------- CORS
@app.after_request
def cors(res):
    res.headers["Access-Control-Allow-Origin"] = "*"
    res.headers["Access-Control-Allow-Headers"] = "Authorization, Content-Type, X-User, X-Token, X-App"
    res.headers["Access-Control-Allow-Methods"] = "GET, POST, OPTIONS"
    res.headers["Access-Control-Max-Age"] = "86400"
    res.headers["Cache-Control"] = "no-store"
    return res


@app.get("/")
def index():
    return jsonify(ok=True, service=SERVICE, version=VERSION,
                   note="택티컬 댕댕 특공대 계정·세이브 서버.  /api/health 로 상태를 확인합니다.",
                   endpoints=["/api/health", "/api/auth/register", "/api/auth/login",
                              "/api/auth/me", "/api/auth/logout", "/api/save",
                              "/api/save/restore_prev"])


@app.get("/api/health")
def health():
    return jsonify(ok=True, service=SERVICE, version=VERSION, time=now_iso(),
                   storage=os.path.basename(DB_PATH))


# ---------------------------------------------------------------- 인증
@app.post("/api/auth/register")
def register():
    if throttle("reg:" + client_ip(), 10, 60):
        return err("too_many_requests", 429)
    d = body_json()
    username = str(d.get("username") or "").strip().lower()[:20]
    password = str(d.get("password") or "")
    if not USERNAME_RE.match(username):
        return err("bad_username", 400)
    if not (PASSWORD_MIN <= len(password) <= PASSWORD_MAX):
        return err("weak_password", 400)
    conn = db()
    try:
        if conn.execute("SELECT 1 FROM accounts WHERE username = ?", (username,)).fetchone():
            return err("username_taken", 409)
        cur = conn.execute(
            "INSERT INTO accounts(username, password_hash, created_at, last_login) VALUES(?,?,?,?)",
            (username, hash_password(password), now_iso(), now_iso()))
        acc = conn.execute("SELECT * FROM accounts WHERE id = ?", (cur.lastrowid,)).fetchone()
        token = new_session(conn, acc["id"])
        conn.commit()
        return jsonify(ok=True, token=token, account=account_public(acc), save=None)
    finally:
        conn.close()


@app.post("/api/auth/login")
def login():
    if throttle("login:" + client_ip(), 20, 60):
        return err("too_many_requests", 429)
    d = body_json()
    username = str(d.get("username") or "").strip().lower()[:20]
    password = str(d.get("password") or "")
    conn = db()
    try:
        acc = conn.execute("SELECT * FROM accounts WHERE username = ?", (username,)).fetchone()
        if not acc or not verify_password(password, acc["password_hash"]):
            return err("bad_credentials", 401)
        token = new_session(conn, acc["id"])
        conn.execute("UPDATE accounts SET last_login = ? WHERE id = ?", (now_iso(), acc["id"]))
        row = conn.execute("SELECT rev, updated_at, size FROM saves WHERE account_id = ?",
                           (acc["id"],)).fetchone()
        conn.commit()
        return jsonify(ok=True, token=token, account=account_public(acc), save=save_meta(row))
    finally:
        conn.close()


@app.get("/api/auth/me")
def me():
    acc, conn = current_account()
    if not acc:
        return err("unauthorized", 401)
    try:
        conn.execute("UPDATE sessions SET last_seen = ? WHERE token = ?", (now_iso(), token_of()))
        row = conn.execute("SELECT rev, updated_at, size FROM saves WHERE account_id = ?",
                           (acc["id"],)).fetchone()
        conn.commit()
        return jsonify(ok=True, account=account_public(acc), save=save_meta(row))
    finally:
        conn.close()


@app.post("/api/auth/logout")
def logout():
    tok = token_of()
    if tok:
        conn = db()
        try:
            conn.execute("DELETE FROM sessions WHERE token = ?", (tok,))
            conn.commit()
        finally:
            conn.close()
    return jsonify(ok=True)


@app.post("/api/auth/password")
def change_password():
    acc, conn = current_account()
    if not acc:
        return err("unauthorized", 401)
    d = body_json()
    old = str(d.get("oldPassword") or "")
    new = str(d.get("newPassword") or "")
    if not verify_password(old, acc["password_hash"]):
        conn.close()
        return err("bad_credentials", 401)
    if not (PASSWORD_MIN <= len(new) <= PASSWORD_MAX):
        conn.close()
        return err("weak_password", 400)
    try:
        conn.execute("UPDATE accounts SET password_hash = ? WHERE id = ?",
                     (hash_password(new), acc["id"]))
        conn.execute("DELETE FROM sessions WHERE account_id = ? AND token != ?",
                     (acc["id"], token_of()))          # 다른 기기 세션은 끊는다
        conn.commit()
        return jsonify(ok=True)
    finally:
        conn.close()


# ---------------------------------------------------------------- 세이브
@app.get("/api/save")
def save_get():
    acc, conn = current_account()
    if not acc:
        return err("unauthorized", 401)
    try:
        row = conn.execute("SELECT * FROM saves WHERE account_id = ?", (acc["id"],)).fetchone()
        if not row:
            return jsonify(ok=True, save=None)
        try:
            data = json.loads(row["data"])
        except ValueError:
            data = None
        return jsonify(ok=True, save={"rev": row["rev"], "updatedAt": row["updated_at"],
                                      "size": row["size"], "device": row["device"],
                                      "data": data})
    finally:
        conn.close()


@app.post("/api/save")
def save_put():
    acc, conn = current_account()
    if not acc:
        return err("unauthorized", 401)
    d = body_json()
    data = d.get("data")
    if not isinstance(data, dict):
        conn.close()
        return err("bad_data", 400)
    raw = json.dumps(data, ensure_ascii=False, separators=(",", ":"))
    size = len(raw.encode("utf-8"))
    if size > MAX_SAVE_BYTES:
        conn.close()
        return err("too_large", 413)
    try:
        rev = int(d.get("rev") or 0)
        row = conn.execute("SELECT * FROM saves WHERE account_id = ?", (acc["id"],)).fetchone()
        if row is None:
            conn.execute(
                "INSERT INTO saves(account_id, data, rev, updated_at, size, device) VALUES(?,?,?,?,?,?)",
                (acc["id"], raw, 1, now_iso(), size, device_key()))
        else:
            if rev != int(row["rev"]):
                try:
                    server_data = json.loads(row["data"])
                except ValueError:
                    server_data = None
                conn.rollback()
                return jsonify(ok=False, error="conflict",
                               save={"rev": row["rev"], "updatedAt": row["updated_at"],
                                     "size": row["size"], "data": server_data}), 409
            conn.execute(
                "UPDATE saves SET data = ?, rev = rev + 1, updated_at = ?, size = ?, device = ?,"
                " prev = data, prev_at = updated_at WHERE account_id = ?",
                (raw, now_iso(), size, device_key(), acc["id"]))
        conn.commit()
        new = conn.execute("SELECT rev, updated_at, size FROM saves WHERE account_id = ?",
                           (acc["id"],)).fetchone()
        return jsonify(ok=True, rev=new["rev"], updatedAt=new["updated_at"], size=new["size"])
    finally:
        conn.close()


@app.get("/api/save/prev")
def save_prev():
    acc, conn = current_account()
    if not acc:
        return err("unauthorized", 401)
    try:
        row = conn.execute("SELECT prev, prev_at, rev FROM saves WHERE account_id = ?",
                           (acc["id"],)).fetchone()
        if not row or not row["prev"]:
            return jsonify(ok=True, save=None)
        return jsonify(ok=True, save={"rev": row["rev"], "updatedAt": row["prev_at"],
                                      "data": json.loads(row["prev"])})
    finally:
        conn.close()


@app.post("/api/save/restore_prev")
def save_restore_prev():
    """직전 세이브로 되돌린다 (덮어쓰기 직전 상태)."""
    acc, conn = current_account()
    if not acc:
        return err("unauthorized", 401)
    try:
        row = conn.execute("SELECT * FROM saves WHERE account_id = ?", (acc["id"],)).fetchone()
        if not row or not row["prev"]:
            return err("no_prev", 404)
        conn.execute(
            "UPDATE saves SET data = prev, prev = data, rev = rev + 1, updated_at = ?,"
            " size = length(prev) WHERE account_id = ?", (now_iso(), acc["id"]))
        conn.commit()
        new = conn.execute("SELECT rev, updated_at, size FROM saves WHERE account_id = ?",
                           (acc["id"],)).fetchone()
        return jsonify(ok=True, rev=new["rev"], updatedAt=new["updated_at"],
                       data=json.loads(row["prev"]))
    finally:
        conn.close()


@app.errorhandler(404)
def nf(_e):
    return err("not_found", 404)


@app.errorhandler(500)
def boom(_e):
    return err("server_error", 500)


if __name__ == "__main__":
    app.run(host="0.0.0.0", port=int(os.environ.get("PORT", "8000")), threaded=True)
