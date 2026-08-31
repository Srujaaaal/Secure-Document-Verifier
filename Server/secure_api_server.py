import base64
import hashlib
import json
import os
import uuid
from datetime import datetime, timezone
from http.server import BaseHTTPRequestHandler, ThreadingHTTPServer
from urllib.parse import parse_qs, urlparse

from cryptography.fernet import Fernet
from dotenv import load_dotenv

PROJECT_ROOT = os.path.abspath(os.path.join(os.path.dirname(__file__), ".."))
load_dotenv(os.path.join(PROJECT_ROOT, ".env"))

STORAGE_FOLDER = os.path.join(os.path.dirname(__file__), "uploaded_files")
METADATA_FILE = os.path.join(os.path.dirname(__file__), "file_registry.json")
DATABASE_PATH = METADATA_FILE
SECRET_KEY = os.getenv("FERNET_KEY")

if not SECRET_KEY:
    raise RuntimeError("Missing FERNET_KEY in the environment. Create a local .env file in the project root with a valid Fernet key.")


def ensure_storage_folder():
    os.makedirs(STORAGE_FOLDER, exist_ok=True)


def ensure_metadata_file():
    ensure_storage_folder()
    if not os.path.exists(METADATA_FILE):
        with open(METADATA_FILE, "w", encoding="utf-8") as metadata_handle:
            json.dump([], metadata_handle)


def ensure_database():
    ensure_metadata_file()


MAX_FILE_SIZE_BYTES = 10 * 1024 * 1024
ALLOWED_FILE_EXTENSIONS = {'.pdf', '.txt'}


def hash_file_content(file_data):
    return hashlib.sha256(file_data).hexdigest()


def validate_upload_payload(file_name, content_base64):
    if not file_name:
        raise ValueError('fileName is required')

    extension = os.path.splitext(file_name)[1].lower()
    if extension not in ALLOWED_FILE_EXTENSIONS:
        raise ValueError('Only PDF and TXT files are allowed.')

    decoded = base64.b64decode(content_base64, validate=True)
    if len(decoded) > MAX_FILE_SIZE_BYTES:
        raise ValueError('File size must be 10 MB or less.')

    return decoded


def sanitize_file_name(file_name):
    base_name = os.path.basename(file_name)
    name_part, extension = os.path.splitext(base_name)
    cleaned_name = "".join(ch if ch.isalnum() or ch in ("-", "_", ".") else "_" for ch in name_part)
    return f"{cleaned_name or 'uploaded'}{extension}"


def read_metadata_index():
    ensure_metadata_file()
    with open(METADATA_FILE, "r", encoding="utf-8") as metadata_handle:
        data = json.load(metadata_handle)
    return data if isinstance(data, list) else []


def write_metadata_index(records):
    ensure_metadata_file()
    with open(METADATA_FILE, "w", encoding="utf-8") as metadata_handle:
        json.dump(records, metadata_handle, indent=2)


def find_record_by_id(file_id):
    for record in read_metadata_index():
        if record.get("fileId") == file_id:
            return record
    return None


def find_record_by_name(file_name):
    for record in read_metadata_index():
        if record.get("fileName") == file_name:
            return record
    return None


def find_record_by_hash(file_hash):
    for record in read_metadata_index():
        if record.get("sha256") == file_hash:
            return record
    return None


def list_available_files():
    return read_metadata_index()


def delete_uploaded_file(file_identifier):
    record = find_record_by_id(file_identifier) or find_record_by_name(file_identifier)
    if record is None:
        return False

    storage_name = record.get("storageName")
    if storage_name:
        file_path = os.path.join(STORAGE_FOLDER, storage_name)
        if os.path.exists(file_path):
            os.remove(file_path)

    remaining_records = [entry for entry in read_metadata_index() if entry.get("fileId") != record.get("fileId")]
    write_metadata_index(remaining_records)
    return True


def save_uploaded_file(file_name, content_base64):
    ensure_storage_folder()
    ensure_metadata_file()

    raw_file_data = validate_upload_payload(file_name, content_base64)
    file_hash = hash_file_content(raw_file_data)

    records = read_metadata_index()
    for record in records:
        if str(record.get("fileName", "")).lower() == str(file_name).lower():
            raise ValueError("A file with the same name is already stored in the secure vault.")
        if record.get("sha256") == file_hash:
            raise ValueError("This exact file already exists in the secure vault.")

    file_id = uuid.uuid4().hex
    safe_name = sanitize_file_name(file_name)
    storage_name = f"{file_id}_{safe_name}"
    safe_path = os.path.join(STORAGE_FOLDER, storage_name)

    encrypted_data = Fernet(SECRET_KEY.encode("utf-8")).encrypt(raw_file_data)
    with open(safe_path, "wb") as file_handle:
        file_handle.write(encrypted_data)

    metadata = {
        "fileId": file_id,
        "fileName": file_name,
        "storageName": storage_name,
        "sha256": file_hash,
        "size": len(raw_file_data),
        "uploadedAt": datetime.now(timezone.utc).isoformat(),
        "status": "uploaded",
    }

    records.append(metadata)
    write_metadata_index(records)
    return metadata


def read_download_file(file_identifier):
    record = find_record_by_id(file_identifier) or find_record_by_name(file_identifier)
    if record is None:
        return None, None

    file_path = os.path.join(STORAGE_FOLDER, record["storageName"])
    if not os.path.exists(file_path):
        return None, None

    encrypted_file = open(file_path, "rb").read()
    decrypted_data = Fernet(SECRET_KEY.encode("utf-8")).decrypt(encrypted_file)
    return record, base64.b64encode(decrypted_data).decode("utf-8")


class SecureRequestHandler(BaseHTTPRequestHandler):
    def _send_json(self, status, payload):
        body = json.dumps(payload).encode("utf-8")
        self.send_response(status)
        self.send_header("Content-Type", "application/json")
        self.send_header("Content-Length", str(len(body)))
        self.send_header("Access-Control-Allow-Origin", "*")
        self.send_header("Access-Control-Allow-Methods", "GET, POST, DELETE, OPTIONS")
        self.send_header("Access-Control-Allow-Headers", "Content-Type")
        self.end_headers()
        self.wfile.write(body)

    def do_OPTIONS(self):
        self.send_response(200)
        self.send_header("Access-Control-Allow-Origin", "*")
        self.send_header("Access-Control-Allow-Methods", "GET, POST, DELETE, OPTIONS")
        self.send_header("Access-Control-Allow-Headers", "Content-Type")
        self.end_headers()

    def do_GET(self):
        parsed_url = urlparse(self.path)
        if parsed_url.path == "/api/files":
            self._send_json(200, {"files": list_available_files()})
            return

        if parsed_url.path == "/api/download":
            params = parse_qs(parsed_url.query)
            file_id = params.get("fileId", [None])[0]
            file_name = params.get("fileName", [None])[0]
            identifier = file_id or file_name
            if not identifier:
                self._send_json(400, {"error": "Missing fileId or fileName"})
                return

            record, payload = read_download_file(identifier)
            if record is None or payload is None:
                self._send_json(404, {"error": "File not found"})
                return

            self._send_json(200, {"fileId": record["fileId"], "fileName": record["fileName"], "contentBase64": payload})
            return

        self._send_json(404, {"error": "Route not found"})

    def do_DELETE(self):
        parsed_url = urlparse(self.path)
        if parsed_url.path == "/api/files":
            params = parse_qs(parsed_url.query)
            file_id = params.get("fileId", [None])[0]
            file_name = params.get("fileName", [None])[0]
            identifier = file_id or file_name
            if not identifier:
                self._send_json(400, {"error": "Missing fileId or fileName"})
                return

            deleted = delete_uploaded_file(identifier)
            if not deleted:
                self._send_json(404, {"error": "File not found"})
                return

            self._send_json(200, {"message": "File deleted successfully"})
            return

        if parsed_url.path == "/api/delete":
            params = parse_qs(parsed_url.query)
            file_id = params.get("fileId", [None])[0]
            file_name = params.get("fileName", [None])[0]
            identifier = file_id or file_name
            if not identifier:
                self._send_json(400, {"error": "Missing fileId or fileName"})
                return

            deleted = delete_uploaded_file(identifier)
            if not deleted:
                self._send_json(404, {"error": "File not found"})
                return

            self._send_json(200, {"message": "File deleted successfully"})
            return

        self._send_json(404, {"error": "Route not found"})

    def do_POST(self):
        parsed_url = urlparse(self.path)
        if parsed_url.path == "/api/delete":
            content_length = int(self.headers.get("Content-Length", "0"))
            raw_body = self.rfile.read(content_length)

            try:
                payload = json.loads(raw_body.decode("utf-8"))
            except json.JSONDecodeError:
                self._send_json(400, {"error": "Invalid JSON body"})
                return

            file_name = payload.get("fileName")
            file_id = payload.get("fileId")
            identifier = file_id or file_name
            if not identifier:
                self._send_json(400, {"error": "fileId or fileName is required"})
                return

            deleted = delete_uploaded_file(identifier)
            if not deleted:
                self._send_json(404, {"error": "File not found"})
                return

            self._send_json(200, {"message": "File deleted successfully"})
            return

        if parsed_url.path != "/api/upload":
            self._send_json(404, {"error": "Route not found"})
            return

        content_length = int(self.headers.get("Content-Length", "0"))
        raw_body = self.rfile.read(content_length)

        try:
            payload = json.loads(raw_body.decode("utf-8"))
        except json.JSONDecodeError:
            self._send_json(400, {"error": "Invalid JSON body"})
            return

        file_name = payload.get("fileName")
        content_base64 = payload.get("contentBase64")
        if not file_name or not content_base64:
            self._send_json(400, {"error": "fileName and contentBase64 are required"})
            return

        try:
            result = save_uploaded_file(file_name, content_base64)
        except ValueError as exc:
            self._send_json(400, {"error": str(exc)})
            return

        self._send_json(200, result)


if __name__ == "__main__":
    ensure_storage_folder()
    ensure_metadata_file()
    server = ThreadingHTTPServer(("127.0.0.1", 8000), SecureRequestHandler)
    print("Secure API server running on http://127.0.0.1:8000")
    server.serve_forever()
