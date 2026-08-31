import base64
import hashlib
import os
import sys
import tempfile
import unittest
from pathlib import Path

PROJECT_ROOT = Path(__file__).resolve().parents[1]
SERVER_DIR = PROJECT_ROOT / 'Server'
sys.path.insert(0, str(SERVER_DIR))

import secure_api_server  # noqa: E402


class SecureApiServerTests(unittest.TestCase):
    def setUp(self):
        self.temp_dir = tempfile.TemporaryDirectory()
        self.original_storage = secure_api_server.STORAGE_FOLDER
        self.original_metadata = secure_api_server.METADATA_FILE
        self.original_db = getattr(secure_api_server, 'DATABASE_PATH', None)
        secure_api_server.STORAGE_FOLDER = os.path.join(self.temp_dir.name, 'uploaded_files')
        secure_api_server.METADATA_FILE = os.path.join(self.temp_dir.name, 'file_registry.json')
        secure_api_server.DATABASE_PATH = secure_api_server.METADATA_FILE
        secure_api_server.ensure_storage_folder()
        secure_api_server.ensure_database()

    def tearDown(self):
        secure_api_server.STORAGE_FOLDER = self.original_storage
        secure_api_server.METADATA_FILE = self.original_metadata
        if self.original_db is not None:
            secure_api_server.DATABASE_PATH = self.original_db
        self.temp_dir.cleanup()

    def test_save_uploaded_file_returns_unique_metadata(self):
        payload = base64.b64encode(b'hello secure world').decode('utf-8')

        result = secure_api_server.save_uploaded_file('demo.txt', payload)

        self.assertIn('fileId', result)
        self.assertEqual(result['fileName'], 'demo.txt')
        self.assertEqual(result['sha256'], hashlib.sha256(b'hello secure world').hexdigest())

    def test_list_available_files_returns_metadata_objects(self):
        payload = base64.b64encode(b'hello secure world').decode('utf-8')
        secure_api_server.save_uploaded_file('demo.txt', payload)

        files = secure_api_server.list_available_files()

        self.assertEqual(len(files), 1)
        self.assertIn('fileId', files[0])
        self.assertEqual(files[0]['fileName'], 'demo.txt')

    def test_delete_uploaded_file_removes_metadata_and_storage(self):
        payload = base64.b64encode(b'hello secure world').decode('utf-8')
        saved = secure_api_server.save_uploaded_file('demo.txt', payload)

        deleted = secure_api_server.delete_uploaded_file(saved['fileId'])

        self.assertTrue(deleted)
        self.assertEqual(secure_api_server.list_available_files(), [])
        self.assertFalse(os.path.exists(os.path.join(secure_api_server.STORAGE_FOLDER, saved['storageName'])))

    def test_validate_upload_rejects_invalid_type_or_over_size(self):
        valid_payload = base64.b64encode(b'hello secure world').decode('utf-8')

        with self.assertRaises(ValueError):
            secure_api_server.validate_upload_payload('notes.jpg', valid_payload)

        large_content = base64.b64encode(b'a' * (10 * 1024 * 1024 + 1)).decode('utf-8')
        with self.assertRaises(ValueError):
            secure_api_server.validate_upload_payload('big.txt', large_content)

    def test_duplicate_file_name_is_rejected(self):
        payload = base64.b64encode(b'hello secure world').decode('utf-8')
        secure_api_server.save_uploaded_file('demo.txt', payload)

        with self.assertRaises(ValueError):
            secure_api_server.save_uploaded_file('demo.txt', payload)

    def test_duplicate_file_hash_is_rejected(self):
        payload = base64.b64encode(b'hello secure world').decode('utf-8')
        secure_api_server.save_uploaded_file('demo.txt', payload)

        with self.assertRaises(ValueError):
            secure_api_server.save_uploaded_file('copy.txt', payload)


if __name__ == '__main__':
    unittest.main()
