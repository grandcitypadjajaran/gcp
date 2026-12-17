import os
import uuid
import mimetypes
import hmac
from datetime import datetime, timezone
from urllib.parse import quote

import requests
from flask import Flask, request, jsonify, make_response
from itsdangerous import URLSafeTimedSerializer, BadSignature, SignatureExpired

app = Flask(__name__)
app.config["MAX_CONTENT_LENGTH"] = int(os.getenv("MAX_UPLOAD_MB", "100")) * 1024 * 1024

SUPABASE_URL = os.environ["SUPABASE_URL"].rstrip("/")
SUPABASE_SERVICE_ROLE_KEY = os.environ["SUPABASE_SERVICE_ROLE_KEY"]
SUPABASE_BUCKET = os.getenv("SUPABASE_GALLERY_BUCKET", "gcp-gallery")
ADMIN_USERNAME = os.environ["ADMIN_USERNAME"]
ADMIN_PASSWORD = os.environ["ADMIN_PASSWORD"]
FLASK_SECRET_KEY = os.environ["FLASK_SECRET_KEY"]
ALLOWED_ORIGINS = {
    x.strip().rstrip("/")
    for x in os.getenv("ALLOWED_ORIGINS", "").split(",")
    if x.strip()
}
TOKEN_MAX_AGE = int(os.getenv("ADMIN_TOKEN_HOURS", "8")) * 3600
serializer = URLSafeTimedSerializer(FLASK_SECRET_KEY, salt="gcp-gallery-admin-v1")

TABLE_URL = f"{SUPABASE_URL}/rest/v1/gallery_media"
STORAGE_URL = f"{SUPABASE_URL}/storage/v1/object"
PUBLIC_STORAGE_URL = f"{SUPABASE_URL}/storage/v1/object/public/{SUPABASE_BUCKET}"

IMAGE_MIMES = {"image/jpeg", "image/png", "image/webp", "image/gif"}
VIDEO_MIMES = {"video/mp4", "video/webm", "video/quicktime", "video/ogg"}

def sb_headers():
    return {
        "apikey": SUPABASE_SERVICE_ROLE_KEY,
        "Authorization": f"Bearer {SUPABASE_SERVICE_ROLE_KEY}",
        "Content-Type": "application/json",
    }

def cors(response):
    origin = request.headers.get("Origin", "").rstrip("/")
    if origin in ALLOWED_ORIGINS:
        response.headers["Access-Control-Allow-Origin"] = origin
        response.headers["Vary"] = "Origin"
        response.headers["Access-Control-Allow-Headers"] = "Content-Type, Authorization"
        response.headers["Access-Control-Allow-Methods"] = "GET, POST, DELETE, OPTIONS"
    response.headers["X-Content-Type-Options"] = "nosniff"
    response.headers["Cache-Control"] = "no-store"
    return response

@app.after_request
def after_request(response):
    return cors(response)

@app.errorhandler(413)
def too_large(_):
    return jsonify(error="Ukuran file melebihi batas unggah."), 413

@app.route("/api/<path:path>", methods=["OPTIONS"])
def api_options(path):
    return cors(make_response("", 204))

def admin_required():
    auth = request.headers.get("Authorization", "")
    if not auth.startswith("Bearer "):
        return False
    token = auth[7:].strip()
    try:
        data = serializer.loads(token, max_age=TOKEN_MAX_AGE)
        return data.get("role") == "gcp_admin" and data.get("user") == ADMIN_USERNAME
    except (BadSignature, SignatureExpired):
        return False

def require_admin():
    if not admin_required():
        return jsonify(error="Sesi Admin tidak valid atau sudah kedaluwarsa. Silakan login kembali."), 401
    return None

def sb_error(resp):
    try:
        body = resp.json()
        return body.get("message") or body.get("error") or body.get("details") or str(body)
    except Exception:
        return resp.text[:500]

@app.get("/")
def index():
    return jsonify(service="GCP Nagreg Gallery API", status="ok")

@app.post("/api/admin/login")
def admin_login():
    payload = request.get_json(silent=True) or {}
    username = str(payload.get("username", "")).strip()
    password = str(payload.get("password", ""))
    valid_user = hmac.compare_digest(username.casefold(), ADMIN_USERNAME.casefold())
    valid_pass = hmac.compare_digest(password, ADMIN_PASSWORD)
    if not (valid_user and valid_pass):
        return jsonify(error="Username atau password tidak sesuai. Periksa kembali."), 401
    token = serializer.dumps({"role": "gcp_admin", "user": ADMIN_USERNAME})
    return jsonify(token=token, expires_in=TOKEN_MAX_AGE)

@app.get("/api/media")
def list_media():
    try:
        resp = requests.get(
            TABLE_URL,
            headers=sb_headers(),
            params={"select": "id,name,kind,mime_type,storage_path,public_url,created_at", "order": "created_at.desc"},
            timeout=30,
        )
        if not resp.ok:
            return jsonify(error="Gagal membaca daftar media: " + sb_error(resp)), 502
        return jsonify(items=resp.json())
    except requests.RequestException as exc:
        return jsonify(error="Tidak dapat terhubung ke Supabase: " + str(exc)), 502

@app.post("/api/admin/media")
def upload_media():
    denied = require_admin()
    if denied:
        return denied
    uploaded = request.files.get("file")
    kind = request.form.get("kind", "").lower()
    if not uploaded or not uploaded.filename:
        return jsonify(error="Pilih file terlebih dahulu."), 400
    mime = (uploaded.mimetype or mimetypes.guess_type(uploaded.filename)[0] or "").lower()
    allowed = IMAGE_MIMES if kind == "image" else VIDEO_MIMES if kind == "video" else set()
    if mime not in allowed:
        return jsonify(error="Format file tidak didukung."), 415

    original_name = uploaded.filename.replace("\\", "/").split("/")[-1][:180]
    extension = os.path.splitext(original_name)[1].lower()
    if not extension:
        extension = mimetypes.guess_extension(mime) or ""
    object_path = f"{kind}/{datetime.now(timezone.utc):%Y/%m}/{uuid.uuid4().hex}{extension}"
    binary = uploaded.read()
    if not binary:
        return jsonify(error="File kosong."), 400

    storage_resp = requests.post(
        f"{STORAGE_URL}/{SUPABASE_BUCKET}/{quote(object_path, safe='/')}",
        headers={
            "apikey": SUPABASE_SERVICE_ROLE_KEY,
            "Authorization": f"Bearer {SUPABASE_SERVICE_ROLE_KEY}",
            "Content-Type": mime,
            "x-upsert": "false",
        },
        data=binary,
        timeout=180,
    )
    if not storage_resp.ok:
        return jsonify(error="Upload ke Supabase Storage gagal: " + sb_error(storage_resp)), 502

    public_url = f"{PUBLIC_STORAGE_URL}/{quote(object_path, safe='/')}"
    record = {
        "name": original_name,
        "kind": kind,
        "mime_type": mime,
        "storage_path": object_path,
        "public_url": public_url,
    }
    db_resp = requests.post(
        TABLE_URL,
        headers={**sb_headers(), "Prefer": "return=representation"},
        json=record,
        timeout=30,
    )
    if not db_resp.ok:
        # Best-effort rollback if metadata insert fails.
        requests.delete(
            f"{STORAGE_URL}/{SUPABASE_BUCKET}/{quote(object_path, safe='/')}",
            headers=sb_headers(),
            timeout=30,
        )
        return jsonify(error="File tersimpan tetapi metadata gagal dibuat: " + sb_error(db_resp)), 502
    rows = db_resp.json()
    return jsonify(item=rows[0] if rows else record), 201

@app.delete("/api/admin/media/<media_id>")
def delete_media(media_id):
    denied = require_admin()
    if denied:
        return denied
    try:
        found = requests.get(
            TABLE_URL,
            headers=sb_headers(),
            params={"select": "id,storage_path", "id": f"eq.{media_id}", "limit": "1"},
            timeout=30,
        )
        if not found.ok:
            return jsonify(error="Gagal mencari media: " + sb_error(found)), 502
        rows = found.json()
        if not rows:
            return jsonify(error="Media tidak ditemukan."), 404
        path = rows[0]["storage_path"]
        removed = requests.delete(
            f"{STORAGE_URL}/{SUPABASE_BUCKET}/{quote(path, safe='/')}",
            headers=sb_headers(),
            timeout=60,
        )
        if not removed.ok and removed.status_code != 404:
            return jsonify(error="Gagal menghapus file Storage: " + sb_error(removed)), 502
        deleted = requests.delete(
            TABLE_URL,
            headers={**sb_headers(), "Prefer": "return=minimal"},
            params={"id": f"eq.{media_id}"},
            timeout=30,
        )
        if not deleted.ok:
            return jsonify(error="File di Storage terhapus tetapi metadata gagal dihapus: " + sb_error(deleted)), 502
        return jsonify(success=True)
    except requests.RequestException as exc:
        return jsonify(error="Koneksi Supabase gagal: " + str(exc)), 502

if __name__ == "__main__":
    app.run()
