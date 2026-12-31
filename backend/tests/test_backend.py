"""Automated test suite for Secure Digital Evidence Preservation backend.

Run from backend/:
    pytest -v

Covers:
1. Public registration always creates investigator; CLI helper creates admin.
2. Verification status rules (UPLOADED_COPY preserves status unless chain invalid;
   STORED_ORIGINAL marks VERIFIED/TAMPERED).
3. Evidence category inference/override, category filtering, and filename/case search.
4. MP3, WAV, MP4 signature validation & 100 MB upload limit.
5. 1 MB fragmentation, whole-file blockchain hash, byte-exact reassembly download,
   and missing/altered fragment detection.
6. Safe, backed-up, idempotent SQLite migration without data loss.
Plus all existing auth, RBAC, custody immutability, chatbot, reports, and
optional steganography tests.
"""

from __future__ import annotations

import hashlib
import os
import sqlite3
import sys
import tempfile
import unittest
from pathlib import Path

from sqlalchemy import create_engine
from sqlalchemy.orm import sessionmaker

# Isolate test database & storage directories BEFORE importing app modules
_TEMP_DIR = Path(tempfile.mkdtemp(prefix="evidence_test_"))
_TEST_DB_PATH = _TEMP_DIR / "test_evidence.db"
os.environ["DATABASE_URL"] = f"sqlite:///{_TEST_DB_PATH.as_posix()}"
os.environ["JWT_SECRET_KEY"] = "test-secret-key-at-least-32-characters-long"
os.environ["UPLOAD_DIR"] = str(_TEMP_DIR / "uploads")
os.environ["REPORTS_DIR"] = str(_TEMP_DIR / "reports")
os.environ["LOGS_DIR"] = str(_TEMP_DIR / "logs")
os.environ["OPENAI_API_KEY"] = ""
os.environ["BLOCKCHAIN_MODE"] = "python_simulation"

BACKEND_DIR = Path(__file__).resolve().parent.parent
if str(BACKEND_DIR) not in sys.path:
    sys.path.insert(0, str(BACKEND_DIR))

from fastapi.testclient import TestClient  # noqa: E402

from config import get_settings  # noqa: E402
from database import Base, SessionLocal, engine  # noqa: E402
from main import app  # noqa: E402
from models import BlockchainBlock, ChainOfCustody, CustodyAction, EvidenceFragment  # noqa: E402
from scripts.create_admin import create_admin_account  # noqa: E402
from scripts.migrate_db import migrate_sqlite_db  # noqa: E402
from services.blockchain_simulator import (  # noqa: E402
    GENESIS_EVIDENCE_ID,
    GENESIS_PREVIOUS_HASH,
    calculate_block_hash,
    ensure_genesis_block,
    get_all_blocks,
    validate_chain,
)
from services.hash_service import (  # noqa: E402
    calculate_sha256_bytes,
    constant_time_compare_hashes,
    is_valid_sha256,
)
from steganography import LSTMSteganographyModule  # noqa: E402

VALID_PDF_BYTES = b"%PDF-1.4\n1 0 obj\n<< /Type /Catalog >>\nendobj\n%%EOF\n"
VALID_PDF_BYTES_2 = b"%PDF-1.4\n1 0 obj\n<< /Type /Catalog /Page 2 >>\nendobj\n%%EOF\n"
TAMPERED_PDF_BYTES = b"%PDF-1.4\n1 0 obj\n<< /Type /Catalog /Tampered true >>\nendobj\n%%EOF\n"
VALID_PNG_BYTES = b"\x89PNG\r\n\x1a\n\x00\x00\x00\rIHDR\x00\x00\x00\x01\x00\x00\x00\x01\x08\x02\x00\x00\x00"
VALID_MP3_ID3_BYTES = b"ID3\x04\x00\x00\x00\x00\x00\x00" + b"\x00" * 64
VALID_MP3_SYNC_BYTES = b"\xff\xfb\x90\x64" + b"\x11" * 64
VALID_WAV_BYTES = b"RIFF\x24\x00\x00\x00WAVEfmt " + b"\x00" * 40
VALID_MP4_BYTES = b"\x00\x00\x00\x18ftypisom\x00\x00\x02\x00isomiso2" + b"\x00" * 40
ONE_MB = 1024 * 1024


class BackendTestCase(unittest.TestCase):
    def setUp(self) -> None:
        Base.metadata.drop_all(bind=engine)
        Base.metadata.create_all(bind=engine)
        with SessionLocal() as db:
            ensure_genesis_block(db)
        self.client = TestClient(app)

    def _register_and_login_user(
        self,
        username: str,
        email: str,
        password: str = "StrongPass123!",
    ) -> dict[str, str]:
        reg = self.client.post(
            "/api/auth/register",
            json={
                "username": username,
                "email": email,
                "full_name": f"{username} User",
                "password": password,
            },
        )
        self.assertEqual(reg.status_code, 201, reg.text)
        self.assertEqual(reg.json()["role"], "investigator")
        login = self.client.post(
            "/api/auth/login",
            json={"username": username, "password": password},
        )
        self.assertEqual(login.status_code, 200, login.text)
        return {"Authorization": f"Bearer {login.json()['access_token']}"}

    def _create_and_login_admin(
        self,
        username: str = "admin1",
        email: str = "admin1@example.com",
        password: str = "AdminPass123!",
    ) -> dict[str, str]:
        with SessionLocal() as db:
            admin = create_admin_account(
                db,
                username=username,
                email=email,
                full_name="System Admin",
                password=password,
            )
            self.assertEqual(admin.role, "administrator")
        login = self.client.post(
            "/api/auth/login",
            json={"username": username, "password": password},
        )
        self.assertEqual(login.status_code, 200, login.text)
        return {"Authorization": f"Bearer {login.json()['access_token']}"}

    def _upload_evidence(
        self,
        headers: dict[str, str],
        filename: str = "report.pdf",
        data: bytes = VALID_PDF_BYTES,
        content_type: str = "application/pdf",
        case_number: str = "CASE-2026-01",
        category: str | None = None,
    ) -> dict:
        form_data = {"description": "Forensic evidence", "case_number": case_number}
        if category is not None:
            form_data["category"] = category
        res = self.client.post(
            "/api/evidence/upload",
            headers=headers,
            files={"file": (filename, data, content_type)},
            data=form_data,
        )
        self.assertEqual(res.status_code, 201, res.text)
        return res.json()

    def test_health_check_and_100mb_limit(self) -> None:
        res = self.client.get("/health")
        self.assertEqual(res.status_code, 200)
        body = res.json()
        self.assertEqual(body["status"], "ok")
        self.assertEqual(body["database"], "connected")
        self.assertEqual(body["blockchain_mode"], "python_simulation")
        self.assertTrue(body["blockchain_configured"])
        self.assertTrue(body["blockchain_valid"])
        self.assertEqual(get_settings().MAX_UPLOAD_SIZE_MB, 100)

        # Verify SQLite UTCDateTime preserves UTC offset on API JSON timestamps
        headers = self._register_and_login_user("tz_check", "tz_check@example.com")
        me = self.client.get("/api/auth/me", headers=headers).json()
        self.assertTrue(
            me["created_at"].endswith("Z") or me["created_at"].endswith("+00:00"),
            f"Expected UTC timezone suffix in created_at, got: {me['created_at']}",
        )
        uploaded = self._upload_evidence(headers, "tz.pdf", VALID_PDF_BYTES)
        self.assertTrue(
            uploaded["upload_date"].endswith("Z") or uploaded["upload_date"].endswith("+00:00"),
            f"Expected UTC timezone suffix in upload_date, got: {uploaded['upload_date']}",
        )

    def test_public_registration_always_investigator_and_cli_admin(self) -> None:
        # Attempt to escalate role during public registration -> must still be investigator
        reg = self.client.post(
            "/api/auth/register",
            json={
                "username": "sneaky",
                "email": "sneaky@example.com",
                "full_name": "Sneaky User",
                "password": "StrongPass123!",
                "role": "administrator",
            },
        )
        self.assertEqual(reg.status_code, 201, reg.text)
        self.assertEqual(reg.json()["role"], "investigator")

        # CLI helper creates true administrator and rejects duplicates
        self._create_and_login_admin("root_admin", "root@example.com")
        with SessionLocal() as db:
            with self.assertRaises(ValueError):
                create_admin_account(
                    db,
                    username="root_admin",
                    email="other@example.com",
                    full_name="Duplicate Admin",
                    password="StrongPass123!",
                )

    def test_sha256_generation_and_comparison(self) -> None:
        digest = calculate_sha256_bytes(VALID_PDF_BYTES)
        self.assertEqual(digest, hashlib.sha256(VALID_PDF_BYTES).hexdigest())
        self.assertTrue(is_valid_sha256(digest))
        self.assertTrue(constant_time_compare_hashes(digest, digest.upper()))
        self.assertFalse(
            constant_time_compare_hashes(digest, calculate_sha256_bytes(TAMPERED_PDF_BYTES))
        )

    def test_authentication_and_unauthorized_access(self) -> None:
        self.assertEqual(self.client.get("/api/auth/me").status_code, 401)
        self.assertEqual(self.client.get("/api/evidence/").status_code, 401)
        self.assertEqual(self.client.get("/api/blockchain/chain").status_code, 401)

        headers = self._register_and_login_user("alice", "alice@example.com")
        self.assertEqual(self.client.get("/api/auth/me", headers=headers).json()["username"], "alice")

        dup = self.client.post(
            "/api/auth/register",
            json={
                "username": "alice",
                "email": "alice2@example.com",
                "full_name": "Alice Dup",
                "password": "StrongPass123!",
            },
        )
        self.assertEqual(dup.status_code, 409)
        self.assertEqual(
            self.client.post("/api/auth/login", json={"username": "alice", "password": "wrong"}).status_code,
            401,
        )

    def test_media_signatures_mp3_wav_mp4_and_validation(self) -> None:
        headers = self._register_and_login_user("inv_media", "inv_media@example.com")

        # Valid media uploads auto-infer category correctly
        mp3_id3 = self._upload_evidence(headers, "call1.mp3", VALID_MP3_ID3_BYTES, "audio/mpeg")
        self.assertEqual(mp3_id3["category"], "audio")

        mp3_sync = self._upload_evidence(headers, "call2.mp3", VALID_MP3_SYNC_BYTES, "audio/mpeg")
        self.assertEqual(mp3_sync["category"], "audio")

        wav = self._upload_evidence(headers, "voice.wav", VALID_WAV_BYTES, "audio/wav")
        self.assertEqual(wav["category"], "audio")

        mp4 = self._upload_evidence(headers, "cctv.mp4", VALID_MP4_BYTES, "video/mp4")
        self.assertEqual(mp4["category"], "video")

        # Spoofed media files rejected
        for name, ctype in [("fake.mp3", "audio/mpeg"), ("fake.wav", "audio/wav"), ("fake.mp4", "video/mp4")]:
            bad = self.client.post(
                "/api/evidence/upload",
                headers=headers,
                files={"file": (name, b"this is not valid media content", ctype)},
            )
            self.assertEqual(bad.status_code, 400, f"Expected 400 for {name}")

        # Path traversal filename sanitized
        pdf = self._upload_evidence(headers, "../../secret/case_doc.pdf", VALID_PDF_BYTES)
        self.assertEqual(pdf["original_filename"], "case_doc.pdf")
        self.assertEqual(pdf["category"], "document")

        # Disallowed extension and spoofed PDF rejected
        self.assertEqual(
            self.client.post(
                "/api/evidence/upload",
                headers=headers,
                files={"file": ("malware.exe", b"MZ\x90\x00", "application/octet-stream")},
            ).status_code,
            400,
        )
        self.assertEqual(
            self.client.post(
                "/api/evidence/upload",
                headers=headers,
                files={"file": ("fake.pdf", b"not a pdf", "application/pdf")},
            ).status_code,
            400,
        )

    def test_category_filtering_and_search(self) -> None:
        headers = self._register_and_login_user("inv_cat", "inv_cat@example.com")
        self._upload_evidence(headers, "bank_statement.pdf", VALID_PDF_BYTES, "application/pdf", case_number="ALPHA-101")
        self._upload_evidence(headers, "suspect_photo.png", VALID_PNG_BYTES, "image/png", case_number="BETA-202")
        self._upload_evidence(headers, "wiretap.wav", VALID_WAV_BYTES, "audio/wav", case_number="ALPHA-102")
        self._upload_evidence(headers, "note.txt", b"custom other category", "text/plain", case_number="GAMMA-303", category="other")

        # Invalid category rejected
        self.assertEqual(
            self.client.get("/api/evidence/?category=invalid_cat", headers=headers).status_code,
            400,
        )

        # Category filter
        audio_list = self.client.get("/api/evidence/?category=audio", headers=headers).json()
        self.assertEqual(audio_list["total"], 1)
        self.assertEqual(audio_list["items"][0]["original_filename"], "wiretap.wav")

        other_list = self.client.get("/api/evidence/?category=other", headers=headers).json()
        self.assertEqual(other_list["total"], 1)
        self.assertEqual(other_list["items"][0]["category"], "other")

        # Case-insensitive search by filename
        fn_search = self.client.get("/api/evidence/?search=SUSPECT", headers=headers).json()
        self.assertEqual(fn_search["total"], 1)
        self.assertEqual(fn_search["items"][0]["original_filename"], "suspect_photo.png")

        # Case-insensitive search by case number
        case_search = self.client.get("/api/evidence/?search=alpha-", headers=headers).json()
        self.assertEqual(case_search["total"], 2)

        # Combined category + search
        combo = self.client.get("/api/evidence/?category=document&search=alpha", headers=headers).json()
        self.assertEqual(combo["total"], 1)
        self.assertEqual(combo["items"][0]["original_filename"], "bank_statement.pdf")

        # Search by exact evidence ID
        first_id = combo["items"][0]["evidence_id"]
        id_search = self.client.get(f"/api/evidence/?search={first_id.lower()}", headers=headers).json()
        self.assertEqual(id_search["total"], 1)
        self.assertEqual(id_search["items"][0]["evidence_id"], first_id)

        # Sorting by filename ascending
        sorted_asc = self.client.get(
            "/api/evidence/?sort_by=original_filename&sort_order=asc", headers=headers
        ).json()
        names = [i["original_filename"] for i in sorted_asc["items"]]
        self.assertEqual(names, sorted(names))

        # Date range filter (today includes all uploaded items; future excludes all)
        from datetime import datetime, timezone
        today = datetime.now(timezone.utc).strftime("%Y-%m-%d")
        today_res = self.client.get(
            f"/api/evidence/?date_from={today}&date_to={today}", headers=headers
        ).json()
        self.assertEqual(today_res["total"], 4)
        future_res = self.client.get("/api/evidence/?date_from=2099-01-01", headers=headers).json()
        self.assertEqual(future_res["total"], 0)
        self.assertEqual(
            self.client.get("/api/evidence/?date_from=not-a-date", headers=headers).status_code,
            400,
        )

        # Dashboard endpoint returns real aggregated stats & activity
        dash = self.client.get("/api/evidence/dashboard", headers=headers)
        self.assertEqual(dash.status_code, 200, dash.text)
        dash_body = dash.json()
        self.assertEqual(dash_body["total_evidence"], 4)
        self.assertEqual(dash_body["pending_blockchain"], 4)
        self.assertEqual(dash_body["verified_evidence"], 0)
        self.assertEqual(dash_body["tampered_evidence"], 0)
        self.assertEqual(dash_body["category_distribution"]["audio"], 1)
        self.assertEqual(dash_body["category_distribution"]["document"], 1)
        self.assertEqual(dash_body["category_distribution"]["image"], 1)
        self.assertEqual(dash_body["category_distribution"]["other"], 1)
        self.assertEqual(len(dash_body["recent_uploads"]), 4)
        self.assertGreaterEqual(len(dash_body["recent_activity"]), 4)

    def test_fragmentation_reassembly_and_fragment_tampering(self) -> None:
        headers = self._register_and_login_user("inv_frag", "inv_frag@example.com")
        # 2.35 MB valid PDF -> should split into 3 fragments (1 MB + 1 MB + 0.35 MB)
        large_pdf = b"%PDF-1.4\n" + (b"A" * ONE_MB) + (b"B" * ONE_MB) + (b"C" * 350000) + b"\n%%EOF\n"
        whole_hash = hashlib.sha256(large_pdf).hexdigest()

        uploaded = self._upload_evidence(headers, "large_report.pdf", large_pdf, "application/pdf")
        evd_id = uploaded["evidence_id"]
        self.assertTrue(uploaded["is_fragmented"])
        self.assertEqual(uploaded["fragment_count"], 3)
        self.assertEqual(uploaded["sha256_hash"], whole_hash)

        # Register whole-file hash on simulated blockchain
        reg = self.client.post(f"/api/blockchain/register/{evd_id}", headers=headers)
        self.assertEqual(reg.status_code, 200)
        self.assertEqual(reg.json()["evidence_hash"], whole_hash)

        # Detail endpoint returns ordered fragment metadata
        detail = self.client.get(f"/api/evidence/{evd_id}", headers=headers).json()
        frags = detail["fragments"]
        self.assertEqual(len(frags), 3)
        self.assertEqual([f["fragment_index"] for f in frags], [0, 1, 2])
        self.assertEqual(frags[0]["size_bytes"], ONE_MB)
        self.assertEqual(frags[1]["size_bytes"], ONE_MB)
        self.assertEqual(frags[2]["size_bytes"], len(large_pdf) - 2 * ONE_MB)

        # Download reassembles byte-for-byte identically
        dl = self.client.get(f"/api/evidence/{evd_id}/download", headers=headers)
        self.assertEqual(dl.status_code, 200)
        self.assertEqual(dl.content, large_pdf)

        # Stored original verification succeeds across all 3 fragments
        ver_ok = self.client.post(f"/api/verification/verify-original/{evd_id}", headers=headers)
        self.assertEqual(ver_ok.status_code, 200)
        self.assertEqual(ver_ok.json()["result"], "VERIFIED")
        self.assertTrue(ver_ok.json()["fragment_integrity_valid"])
        self.assertEqual(ver_ok.json()["fragments_checked"], 3)
        self.assertEqual(ver_ok.json()["evidence_status"], "VERIFIED")

        # Alter 1 byte in fragment #1 on disk -> detected on download & verify-original
        settings = get_settings()
        with SessionLocal() as db:
            frag1 = (
                db.query(EvidenceFragment)
                .filter(EvidenceFragment.evidence_id == evd_id, EvidenceFragment.fragment_index == 1)
                .first()
            )
            frag1_path = settings.upload_path / frag1.stored_filename
            original_frag1_bytes = frag1_path.read_bytes()
            frag1_path.write_bytes(b"X" + original_frag1_bytes[1:])

        dl_bad = self.client.get(f"/api/evidence/{evd_id}/download", headers=headers)
        self.assertEqual(dl_bad.status_code, 409)

        ver_altered = self.client.post(f"/api/verification/verify-original/{evd_id}", headers=headers)
        self.assertEqual(ver_altered.status_code, 200)
        self.assertEqual(ver_altered.json()["result"], "TAMPERED")
        self.assertFalse(ver_altered.json()["fragment_integrity_valid"])
        self.assertEqual(ver_altered.json()["evidence_status"], "TAMPERED")

        # Delete fragment #2 file -> also detected as missing fragment
        frag1_path.write_bytes(original_frag1_bytes)
        with SessionLocal() as db:
            frag2 = (
                db.query(EvidenceFragment)
                .filter(EvidenceFragment.evidence_id == evd_id, EvidenceFragment.fragment_index == 2)
                .first()
            )
            (settings.upload_path / frag2.stored_filename).unlink()

        ver_missing = self.client.post(f"/api/verification/verify-original/{evd_id}", headers=headers)
        self.assertEqual(ver_missing.status_code, 200)
        self.assertEqual(ver_missing.json()["result"], "TAMPERED")
        self.assertFalse(ver_missing.json()["fragment_integrity_valid"])
        self.assertIn("missing", ver_missing.json()["message"].lower())

    def test_verification_status_rules_uploaded_copy_vs_stored_original(self) -> None:
        headers = self._register_and_login_user("inv_rules", "inv_rules@example.com")
        uploaded = self._upload_evidence(headers, "contract.pdf", VALID_PDF_BYTES)
        evd_id = uploaded["evidence_id"]

        reg = self.client.post(f"/api/blockchain/register/{evd_id}", headers=headers)
        self.assertEqual(reg.status_code, 200)
        # Status starts as REGISTERED
        self.assertEqual(self.client.get(f"/api/evidence/{evd_id}", headers=headers).json()["status"], "REGISTERED")

        # Uploading a TAMPERED copy records TAMPERED in history WITHOUT changing evidence.status
        ver_bad_copy = self.client.post(
            f"/api/verification/verify/{evd_id}",
            headers=headers,
            files={"file": ("contract.pdf", TAMPERED_PDF_BYTES, "application/pdf")},
        )
        self.assertEqual(ver_bad_copy.status_code, 200)
        self.assertEqual(ver_bad_copy.json()["result"], "TAMPERED")
        self.assertEqual(ver_bad_copy.json()["evidence_status"], "REGISTERED")
        self.assertEqual(self.client.get(f"/api/evidence/{evd_id}", headers=headers).json()["status"], "REGISTERED")

        # Uploading the EXACT same bytes with a CHANGED filename MUST fail verification
        # while still preserving evidence.status (UPLOADED_COPY rule)
        ver_renamed = self.client.post(
            f"/api/verification/verify/{evd_id}",
            headers=headers,
            files={"file": ("renamed_contract.pdf", VALID_PDF_BYTES, "application/pdf")},
        )
        self.assertEqual(ver_renamed.status_code, 200)
        renamed_body = ver_renamed.json()
        self.assertEqual(renamed_body["result"], "TAMPERED")
        self.assertTrue(renamed_body["hashes_match"])
        self.assertFalse(renamed_body["filenames_match"])
        self.assertEqual(renamed_body["expected_filename"], "contract.pdf")
        self.assertEqual(renamed_body["submitted_filename"], "renamed_contract.pdf")
        self.assertEqual(renamed_body["evidence_status"], "REGISTERED")
        self.assertIn("file name mismatch", renamed_body["message"].lower())

        # Uploading a VALID copy with matching filename passes verification and preserves status
        ver_ok_copy = self.client.post(
            f"/api/verification/verify/{evd_id}",
            headers=headers,
            files={"file": ("contract.pdf", VALID_PDF_BYTES, "application/pdf")},
        )
        self.assertEqual(ver_ok_copy.status_code, 200)
        self.assertEqual(ver_ok_copy.json()["result"], "VERIFIED")
        self.assertTrue(ver_ok_copy.json()["filenames_match"])
        self.assertEqual(ver_ok_copy.json()["evidence_status"], "REGISTERED")

        # Verifying STORED_ORIGINAL marks evidence VERIFIED
        ver_orig = self.client.post(f"/api/verification/verify-original/{evd_id}", headers=headers)
        self.assertEqual(ver_orig.status_code, 200)
        self.assertEqual(ver_orig.json()["result"], "VERIFIED")
        self.assertEqual(ver_orig.json()["evidence_status"], "VERIFIED")

        # If blockchain itself is tampered, even UPLOADED_COPY marks evidence TAMPERED
        with SessionLocal() as db:
            blk = db.query(BlockchainBlock).filter(BlockchainBlock.block_index == 1).first()
            blk.evidence_hash = "f" * 64
            db.commit()

        ver_chain_bad = self.client.post(
            f"/api/verification/verify/{evd_id}",
            headers=headers,
            files={"file": ("contract.pdf", VALID_PDF_BYTES, "application/pdf")},
        )
        self.assertEqual(ver_chain_bad.status_code, 200)
        self.assertEqual(ver_chain_bad.json()["result"], "TAMPERED")
        self.assertFalse(ver_chain_bad.json()["chain_valid"])
        self.assertEqual(ver_chain_bad.json()["evidence_status"], "TAMPERED")

        # Server-side pagination on /api/verification/history/{evidence_id}
        page1 = self.client.get(f"/api/verification/history/{evd_id}?skip=0&limit=2", headers=headers).json()
        page2 = self.client.get(f"/api/verification/history/{evd_id}?skip=2&limit=2", headers=headers).json()
        page3 = self.client.get(f"/api/verification/history/{evd_id}?skip=4&limit=2", headers=headers).json()
        self.assertEqual(page1["total"], 5)
        self.assertEqual(len(page1["items"]), 2)
        self.assertEqual(len(page2["items"]), 2)
        self.assertEqual(len(page3["items"]), 1)
        seen_ids = [r["id"] for p in (page1, page2, page3) for r in p["items"]]
        self.assertEqual(len(seen_ids), len(set(seen_ids)))

    def test_safe_sqlite_migration_preserves_legacy_data(self) -> None:
        legacy_db = _TEMP_DIR / "legacy.db"
        conn = sqlite3.connect(str(legacy_db))
        conn.execute(
            """
            CREATE TABLE users (
                id INTEGER PRIMARY KEY, username TEXT NOT NULL, email TEXT NOT NULL,
                full_name TEXT NOT NULL, hashed_password TEXT NOT NULL, role TEXT NOT NULL,
                is_active BOOLEAN NOT NULL, created_at DATETIME NOT NULL
            )
            """
        )
        conn.execute(
            """
            CREATE TABLE evidence (
                id INTEGER PRIMARY KEY, evidence_id TEXT NOT NULL UNIQUE,
                original_filename TEXT NOT NULL, stored_filename TEXT NOT NULL UNIQUE,
                storage_path TEXT NOT NULL, content_type TEXT NOT NULL,
                file_extension TEXT NOT NULL, file_size INTEGER NOT NULL,
                sha256_hash TEXT NOT NULL, description TEXT, case_number TEXT,
                status TEXT NOT NULL, is_deleted BOOLEAN NOT NULL,
                deleted_at DATETIME, deleted_by_id INTEGER, uploader_id INTEGER NOT NULL,
                current_custodian_id INTEGER, upload_date DATETIME NOT NULL, updated_at DATETIME NOT NULL
            )
            """
        )
        conn.execute(
            "INSERT INTO users VALUES (1, 'legacy_u', 'l@e.com', 'Legacy User', 'h', 'investigator', 1, '2026-01-01')"
        )
        conn.execute(
            "INSERT INTO evidence VALUES (1, 'EVD-20260101-AAAAAAAA', 'old.png', 'old.png', 'old.png', "
            "'image/png', '.png', 123, ?, NULL, 'OLD-1', 'UPLOADED', 0, NULL, NULL, 1, 1, '2026-01-01', '2026-01-01')",
            ("0" * 64,),
        )
        conn.commit()
        conn.close()

        # First migration creates backup and preserves data
        res1 = migrate_sqlite_db(legacy_db, create_backup=True)
        self.assertIsNotNone(res1["backup_path"])
        self.assertTrue(Path(res1["backup_path"]).is_file())
        self.assertEqual(res1["user_rows_preserved"], 1)
        self.assertEqual(res1["evidence_rows_preserved"], 1)
        self.assertEqual(res1["categories_backfilled"], 1)
        self.assertIn("evidence_fragments", res1["tables_created"])

        # Re-running is idempotent
        res2 = migrate_sqlite_db(legacy_db, create_backup=False)
        self.assertEqual(res2["columns_added"], [])
        self.assertEqual(res2["tables_created"], [])
        self.assertEqual(res2["categories_backfilled"], 0)

        conn = sqlite3.connect(str(legacy_db))
        row = conn.execute(
            "SELECT category, is_fragmented, fragment_count FROM evidence WHERE id = 1"
        ).fetchone()
        conn.close()
        self.assertEqual(row, ("image", 0, 0))

    def test_blockchain_status_genesis_and_persistence(self) -> None:
        status_body = self.client.get("/api/blockchain/status").json()
        self.assertTrue(status_body["connected"])
        self.assertFalse(status_body["is_decentralized"])
        self.assertTrue(status_body["genesis_present"])

        headers = self._register_and_login_user("inv_persist", "inv_persist@example.com")
        ev = self._upload_evidence(headers, "persist.pdf", VALID_PDF_BYTES)
        reg = self.client.post(f"/api/blockchain/register/{ev['evidence_id']}", headers=headers)
        self.assertEqual(reg.status_code, 200)
        b1 = reg.json()
        self.assertEqual(
            b1["current_hash"],
            calculate_block_hash(
                block_index=b1["block_index"],
                timestamp=b1["timestamp"],
                evidence_id=b1["evidence_id"],
                evidence_hash=b1["evidence_hash"],
                previous_hash=b1["previous_hash"],
            ),
        )
        # Duplicate rejected
        self.assertEqual(
            self.client.post(f"/api/blockchain/register/{ev['evidence_id']}", headers=headers).status_code,
            409,
        )

        # Simulate restart
        engine.dispose()
        restarted_engine = create_engine(
            f"sqlite:///{_TEST_DB_PATH.as_posix()}",
            connect_args={"check_same_thread": False},
            future=True,
        )
        RestartedSession = sessionmaker(bind=restarted_engine, future=True)
        try:
            with RestartedSession() as fresh_db:
                blocks = get_all_blocks(fresh_db)
                self.assertEqual(len(blocks), 2)
                self.assertEqual(blocks[0].evidence_id, GENESIS_EVIDENCE_ID)
                self.assertEqual(blocks[0].previous_hash, GENESIS_PREVIOUS_HASH)
                self.assertEqual(blocks[1].current_hash, b1["current_hash"])
                self.assertTrue(validate_chain(fresh_db)["is_valid"])
        finally:
            restarted_engine.dispose()

    def test_authorization_cross_user_chain_redaction_and_soft_delete(self) -> None:
        alice = self._register_and_login_user("alice_own", "alice_own@example.com")
        bob = self._register_and_login_user("bob_other", "bob_other@example.com")
        admin = self._create_and_login_admin("admin_rbac", "admin_rbac@example.com")

        evd_id = self._upload_evidence(alice)["evidence_id"]
        self.client.post(f"/api/blockchain/register/{evd_id}", headers=alice)

        self.assertEqual(self.client.get(f"/api/evidence/{evd_id}", headers=bob).status_code, 403)
        self.assertEqual(self.client.delete(f"/api/evidence/{evd_id}", headers=bob).status_code, 403)
        self.assertEqual(self.client.get(f"/api/reports/evidence/{evd_id}", headers=bob).status_code, 403)

        bob_chain = self.client.get("/api/blockchain/chain", headers=bob).json()
        self.assertTrue(bob_chain["blocks"][1]["redacted"])
        admin_chain = self.client.get("/api/blockchain/chain", headers=admin).json()
        self.assertFalse(admin_chain["blocks"][1]["redacted"])

        transfer = self.client.post(
            f"/api/evidence/{evd_id}/transfer",
            headers=alice,
            json={"recipient_username": "bob_other", "reason": "Forensic review"},
        )
        self.assertEqual(transfer.status_code, 200)
        t_body = transfer.json()
        self.assertEqual(t_body["previous_custodian_username"], "alice_own")
        self.assertEqual(t_body["current_custodian_username"], "bob_other")
        self.assertIsNotNone(t_body["transferred_at"])

        # Recipients list excludes self and omits email/hashed_password
        recips = self.client.get("/api/auth/recipients", headers=alice)
        self.assertEqual(recips.status_code, 200)
        r_usernames = [u["username"] for u in recips.json()]
        self.assertIn("bob_other", r_usernames)
        self.assertNotIn("alice_own", r_usernames)
        self.assertNotIn("email", recips.json()[0])

        # Chronological read-only custody timeline returns actor username
        custody = self.client.get(f"/api/evidence/{evd_id}/custody", headers=bob)
        self.assertEqual(custody.status_code, 200)
        actions = [ev["action"] for ev in custody.json()["items"]]
        self.assertIn("EVIDENCE_UPLOADED", actions)
        self.assertIn("BLOCKCHAIN_REGISTERED", actions)
        self.assertIn("EVIDENCE_TRANSFERRED", actions)
        self.assertEqual(custody.json()["items"][0]["actor_username"], "alice_own")

        self.assertEqual(self.client.get(f"/api/evidence/{evd_id}", headers=bob).status_code, 200)
        self.assertEqual(self.client.delete(f"/api/evidence/{evd_id}", headers=bob).status_code, 403)

        del_res = self.client.delete(f"/api/evidence/{evd_id}", headers=alice)
        self.assertEqual(del_res.status_code, 200)
        self.assertEqual(self.client.get(f"/api/evidence/{evd_id}", headers=alice).status_code, 404)

    def test_chatbot_reports_custody_immutability_and_stego(self) -> None:
        headers = self._register_and_login_user("inv_rep", "inv_rep@example.com")
        uploaded = self._upload_evidence(headers)
        evd_id = uploaded["evidence_id"]

        chat = self.client.post(
            "/api/chatbot/ask",
            headers=headers,
            json={"question": "What is the SHA-256 hash?", "evidence_id": evd_id},
        )
        self.assertEqual(chat.status_code, 200)
        self.assertIn(uploaded["sha256_hash"], chat.json()["answer"])

        # Chatbot status, case-aware queries, unauthorized case denial, and history CRUD
        cb_status = self.client.get("/api/chatbot/status")
        self.assertEqual(cb_status.status_code, 200)
        self.assertFalse(cb_status.json()["openai_configured"])
        self.assertEqual(cb_status.json()["mode"], "database_fallback")

        case_res = self.client.post(
            "/api/cases/",
            headers=headers,
            json={
                "title": "Phishing Ledger Probe",
                "incident_type": "Phishing / Identity Theft",
                "priority": "HIGH",
            },
        )
        cid = case_res.json()["case_id"]
        case_chat = self.client.post(
            "/api/chatbot/ask",
            headers=headers,
            json={"question": f"Tell me about case {cid}"},
        )
        self.assertEqual(case_chat.status_code, 200)
        self.assertEqual(case_chat.json()["case_id"], cid)
        self.assertIn("Phishing Ledger Probe", case_chat.json()["answer"])

        # Another user cannot inspect that case via chatbot
        other_headers = self._register_and_login_user("other_cb", "other_cb@example.com")
        denied_chat = self.client.post(
            "/api/chatbot/ask",
            headers=other_headers,
            json={"question": f"Show details of {cid}"},
        )
        self.assertEqual(denied_chat.status_code, 200)
        self.assertIn("access denied", denied_chat.json()["answer"].lower())
        self.assertNotIn("Phishing Ledger Probe", denied_chat.json()["answer"])

        # History endpoint scoped to current user & clearable
        hist = self.client.get("/api/chatbot/history", headers=headers)
        self.assertEqual(hist.status_code, 200)
        self.assertEqual(hist.json()["total"], 2)
        clr = self.client.delete("/api/chatbot/history", headers=headers)
        self.assertEqual(clr.status_code, 200)
        self.assertEqual(self.client.get("/api/chatbot/history", headers=headers).json()["total"], 0)

        rep = self.client.get(f"/api/reports/evidence/{evd_id}", headers=headers)
        self.assertEqual(rep.status_code, 200)
        coc = self.client.get(f"/api/reports/chain-of-custody/{evd_id}", headers=headers)
        self.assertEqual(coc.status_code, 200)
        actions = [e["action"] for e in coc.json()["events"]]
        self.assertIn(CustodyAction.EVIDENCE_UPLOADED.value, actions)
        self.assertIn(CustodyAction.REPORT_GENERATED.value, actions)

        db = SessionLocal()
        try:
            row = db.query(ChainOfCustody).filter(ChainOfCustody.evidence_id == evd_id).first()
            row.description = "tampered"
            with self.assertRaises(ValueError):
                db.commit()
            db.rollback()
            row = db.query(ChainOfCustody).filter(ChainOfCustody.evidence_id == evd_id).first()
            db.delete(row)
            with self.assertRaises(ValueError):
                db.commit()
            db.rollback()
        finally:
            db.close()

        steg = LSTMSteganographyModule().get_status()
        self.assertTrue(steg["model_trained"])
        self.assertEqual(steg["status"], "ready")

    def test_case_management_members_and_batch_evidence_upload(self) -> None:
        alice = self._register_and_login_user("lead_alice", "lead_alice@example.com")
        bob = self._register_and_login_user("collab_bob", "collab_bob@example.com")
        eve = self._register_and_login_user("outsider_eve", "outsider_eve@example.com")

        # Create case with auto-generated unique alphanumeric Case ID
        create_res = self.client.post(
            "/api/cases/",
            headers=alice,
            json={
                "title": "Ransomware Incident Response",
                "incident_type": "Malware / Ransomware",
                "incident_date": "2026-12-20",
                "location": "HQ Server Room",
                "priority": "HIGH",
                "description": "Investigating encrypted storage server.",
                "notes": "Initial triage pending.",
            },
        )
        self.assertEqual(create_res.status_code, 201, create_res.text)
        case_data = create_res.json()
        case_id = case_data["case_id"]
        self.assertRegex(case_id, r"^CASE-\d{4}-[A-Z0-9]{8}$")
        self.assertEqual(case_data["member_count"], 1)
        self.assertEqual(case_data["members"][0]["member_role"], "LEAD")

        # Second case must receive a distinct random Case ID
        create_res_2 = self.client.post(
            "/api/cases/",
            headers=alice,
            json={"title": "Secondary Fraud Case"},
        )
        self.assertEqual(create_res_2.status_code, 201)
        self.assertNotEqual(create_res_2.json()["case_id"], case_id)

        # Outsider Eve cannot view the case
        self.assertEqual(self.client.get(f"/api/cases/{case_id}", headers=eve).status_code, 403)

        # Add collaborator Bob
        add_res = self.client.post(
            f"/api/cases/{case_id}/members",
            headers=alice,
            json={"username": "collab_bob"},
        )
        self.assertEqual(add_res.status_code, 201, add_res.text)
        self.assertEqual(len(add_res.json()), 2)

        # Duplicate member rejected with 409
        self.assertEqual(
            self.client.post(
                f"/api/cases/{case_id}/members",
                headers=alice,
                json={"username": "collab_bob"},
            ).status_code,
            409,
        )

        # Batch upload 3 categorized files (+1 invalid spoofed file) to one case
        import json as _json
        batch_res = self.client.post(
            f"/api/cases/{case_id}/evidence",
            headers=bob,
            files=[
                ("files", ("log.pdf", VALID_PDF_BYTES, "application/pdf")),
                ("files", ("photo.png", VALID_PNG_BYTES, "image/png")),
                ("files", ("call.wav", VALID_WAV_BYTES, "audio/wav")),
                ("files", ("spoof.pdf", b"not a valid pdf", "application/pdf")),
            ],
            data={
                "categories_json": _json.dumps(["document", "image", "audio", "document"]),
                "description": "Batch triage evidence",
            },
        )
        self.assertEqual(batch_res.status_code, 201, batch_res.text)
        batch_body = batch_res.json()
        self.assertEqual(batch_body["uploaded_count"], 3)
        self.assertEqual(batch_body["failed_count"], 1)

        # Lead Alice can see all 3 files uploaded by collaborator Bob (team access!)
        detail = self.client.get(f"/api/cases/{case_id}", headers=alice).json()
        self.assertEqual(detail["evidence_count"], 3)
        self.assertEqual(detail["category_distribution"]["document"], 1)
        self.assertEqual(detail["category_distribution"]["image"], 1)
        self.assertEqual(detail["category_distribution"]["audio"], 1)

        bob_pdf_id = batch_body["results"][0]["evidence"]["evidence_id"]
        self.assertEqual(self.client.get(f"/api/evidence/{bob_pdf_id}", headers=alice).status_code, 200)
        self.assertEqual(self.client.get(f"/api/evidence/{bob_pdf_id}", headers=eve).status_code, 403)

        # Lead can filter case evidence by category
        audio_only = self.client.get(f"/api/cases/{case_id}?category=audio", headers=alice).json()
        self.assertEqual(len(audio_only["evidence_items"]), 1)

        # Update case status (collaborator rejected, lead allowed)
        self.assertEqual(
            self.client.patch(
                f"/api/cases/{case_id}",
                headers=bob,
                json={"status": "UNDER_INVESTIGATION"},
            ).status_code,
            403,
        )
        upd = self.client.patch(
            f"/api/cases/{case_id}",
            headers=alice,
            json={"status": "UNDER_INVESTIGATION", "priority": "CRITICAL"},
        )
        self.assertEqual(upd.status_code, 200)
        self.assertEqual(upd.json()["status"], "UNDER_INVESTIGATION")
        self.assertEqual(upd.json()["priority"], "CRITICAL")

        # Cannot remove lead investigator
        self.assertEqual(
            self.client.delete(f"/api/cases/{case_id}/members/lead_alice", headers=alice).status_code,
            400,
        )

        # Leadership transfer validation & workflow
        self.assertEqual(
            self.client.patch(
                f"/api/cases/{case_id}/lead",
                headers=bob,
                json={"new_lead_username": "collab_bob"},
            ).status_code,
            403,
        )
        self.assertEqual(
            self.client.patch(
                f"/api/cases/{case_id}/lead",
                headers=alice,
                json={"new_lead_username": "outsider_eve"},
            ).status_code,
            400,
        )
        self.assertEqual(
            self.client.patch(
                f"/api/cases/{case_id}/lead",
                headers=alice,
                json={"new_lead_username": "lead_alice"},
            ).status_code,
            400,
        )
        # Transfer leadership Alice -> Bob
        t_lead = self.client.patch(
            f"/api/cases/{case_id}/lead",
            headers=alice,
            json={"new_lead_username": "collab_bob"},
        )
        self.assertEqual(t_lead.status_code, 200, t_lead.text)
        self.assertEqual(t_lead.json()["lead_investigator_username"], "collab_bob")
        # Alice is now a collaborator (retains read access, loses management permission)
        self.assertEqual(self.client.get(f"/api/cases/{case_id}", headers=alice).status_code, 200)
        self.assertEqual(
            self.client.patch(f"/api/cases/{case_id}", headers=alice, json={"status": "CLOSED"}).status_code,
            403,
        )
        # Bob (new lead) can manage and transfer leadership back to Alice
        t_back = self.client.patch(
            f"/api/cases/{case_id}/lead",
            headers=bob,
            json={"new_lead_username": "lead_alice"},
        )
        self.assertEqual(t_back.status_code, 200)
        self.assertEqual(t_back.json()["lead_investigator_username"], "lead_alice")

        # Remove collaborator
        rm = self.client.delete(f"/api/cases/{case_id}/members/collab_bob", headers=alice)
        self.assertEqual(rm.status_code, 200)
        self.assertEqual(len(rm.json()), 1)
        # Bob loses access to case after removal
        self.assertEqual(self.client.get(f"/api/cases/{case_id}", headers=bob).status_code, 403)

    def test_lstm_steganography_api_and_security(self) -> None:
        import base64
        import io
        import json as _json
        import numpy as np
        from PIL import Image

        def _make_mixed_image_bytes(fmt: str = "PNG", size: int = 128) -> bytes:
            rng = np.random.default_rng(123)
            arr = np.full((size, size, 3), 180, dtype=np.uint8)
            # Smooth left half, textured noisy right half so LSTM discriminates clearly
            noise = rng.integers(-60, 61, size=(size, size // 2, 3), dtype=np.int16)
            arr[:, size // 2 :, :] = np.clip(arr[:, size // 2 :, :].astype(np.int16) + noise, 0, 255).astype(np.uint8)
            buf = io.BytesIO()
            Image.fromarray(arr, mode="RGB").save(buf, format=fmt)
            return buf.getvalue()

        alice = self._register_and_login_user("stego_alice", "stego_alice@example.com")
        bob = self._register_and_login_user("stego_bob", "stego_bob@example.com")

        # 1. Status reports real trained model & metrics
        st = self.client.get("/api/steganography/status")
        self.assertEqual(st.status_code, 200)
        st_json = st.json()
        self.assertTrue(st_json["model_trained"])
        self.assertEqual(st_json["status"], "ready")
        self.assertGreater(st_json["param_count"], 1000)
        self.assertIsNotNone(st_json["training_metrics"])
        self.assertGreater(st_json["training_metrics"]["final_val_pearson_r"], 0.9)

        # 2. Auth required for capacity/embed/extract
        png_bytes = _make_mixed_image_bytes("PNG", 128)
        self.assertEqual(
            self.client.post(
                "/api/steganography/capacity",
                files={"cover_image": ("cover.png", png_bytes, "image/png")},
            ).status_code,
            401,
        )

        # 3. Capacity works on PNG and rejects lossy JPEG
        cap = self.client.post(
            "/api/steganography/capacity",
            headers=alice,
            files={"cover_image": ("cover.png", png_bytes, "image/png")},
        )
        self.assertEqual(cap.status_code, 200, cap.text)
        self.assertEqual(cap.json()["width"], 128)
        self.assertGreater(cap.json()["max_payload_bytes"], 5000)
        self.assertTrue(cap.json()["heatmap_data_url"].startswith("data:image/png;base64,"))

        jpg_bytes = _make_mixed_image_bytes("JPEG", 64)
        self.assertEqual(
            self.client.post(
                "/api/steganography/capacity",
                headers=alice,
                files={"cover_image": ("lossy.jpg", jpg_bytes, "image/jpeg")},
            ).status_code,
            400,
        )

        # 4. Plain PNG embed + extract round-trip
        secret_msg = "Chain-of-custody verification token: ALPHA-9472"
        emb = self.client.post(
            "/api/steganography/embed",
            headers=alice,
            files={"cover_image": ("cover.png", png_bytes, "image/png")},
            data={"message": secret_msg, "output_format": "png"},
        )
        self.assertEqual(emb.status_code, 200, emb.text)
        emb_json = emb.json()
        m = emb_json["metrics"]
        self.assertTrue(m["round_trip_verified"])
        self.assertEqual(m["ber"], 0.0)
        self.assertGreater(m["psnr_db"], 40.0)
        self.assertGreater(m["ssim"], 0.99)
        self.assertGreaterEqual(m["selected_blocks_mean_score"], m["unselected_blocks_mean_score"])
        stego_png = base64.b64decode(emb_json["stego_image_base64"])

        ext = self.client.post(
            "/api/steganography/extract",
            headers=alice,
            files={"stego_image": ("stego.png", stego_png, "image/png")},
        )
        self.assertEqual(ext.status_code, 200, ext.text)
        self.assertTrue(ext.json()["verified"])
        self.assertEqual(ext.json()["payload_text"], secret_msg)

        # 5. Encrypted BMP embed + extract (right passphrase ok, wrong/missing rejected)
        bmp_bytes = _make_mixed_image_bytes("BMP", 128)
        emb_enc = self.client.post(
            "/api/steganography/embed",
            headers=alice,
            files={"cover_image": ("cover.bmp", bmp_bytes, "image/bmp")},
            data={"message": "Top Secret BMP Note", "passphrase": "StrongPassword!1", "output_format": "bmp"},
        )
        self.assertEqual(emb_enc.status_code, 200, emb_enc.text)
        self.assertTrue(emb_enc.json()["metrics"]["encrypted"])
        stego_bmp = base64.b64decode(emb_enc.json()["stego_image_base64"])

        self.assertEqual(
            self.client.post(
                "/api/steganography/extract",
                headers=alice,
                files={"stego_image": ("stego.bmp", stego_bmp, "image/bmp")},
            ).status_code,
            400,
        )
        self.assertEqual(
            self.client.post(
                "/api/steganography/extract",
                headers=alice,
                files={"stego_image": ("stego.bmp", stego_bmp, "image/bmp")},
                data={"passphrase": "WrongPassword"},
            ).status_code,
            400,
        )
        ext_enc = self.client.post(
            "/api/steganography/extract",
            headers=alice,
            files={"stego_image": ("stego.bmp", stego_bmp, "image/bmp")},
            data={"passphrase": "StrongPassword!1"},
        )
        self.assertEqual(ext_enc.status_code, 200, ext_enc.text)
        self.assertEqual(ext_enc.json()["payload_text"], "Top Secret BMP Note")

        # 6. Clean cover image extraction fails cleanly
        self.assertEqual(
            self.client.post(
                "/api/steganography/extract",
                headers=alice,
                files={"stego_image": ("clean.png", png_bytes, "image/png")},
            ).status_code,
            400,
        )

        # 7. Authorized evidence_id embedding succeeds; unauthorized user gets 403
        up = self.client.post(
            "/api/evidence/upload",
            headers=alice,
            files={"file": ("memo.txt", b"forensic memo bytes", "text/plain")},
        )
        self.assertEqual(up.status_code, 201)
        evd_id = up.json()["evidence_id"]
        evd_hash = up.json()["sha256_hash"]

        evd_emb = self.client.post(
            "/api/steganography/embed",
            headers=alice,
            files={"cover_image": ("cover.png", png_bytes, "image/png")},
            data={"evidence_id": evd_id, "output_format": "png"},
        )
        self.assertEqual(evd_emb.status_code, 200, evd_emb.text)
        evd_stego = base64.b64decode(evd_emb.json()["stego_image_base64"])
        evd_ext = self.client.post(
            "/api/steganography/extract",
            headers=alice,
            files={"stego_image": ("evd_stego.png", evd_stego, "image/png")},
        )
        self.assertEqual(evd_ext.status_code, 200)
        parsed = _json.loads(evd_ext.json()["payload_text"])
        self.assertEqual(parsed["evidence_id"], evd_id)
        self.assertEqual(parsed["sha256_hash"], evd_hash)

        # Unauthorized user cannot embed someone else's evidence metadata
        denied = self.client.post(
            "/api/steganography/embed",
            headers=bob,
            files={"cover_image": ("cover.png", png_bytes, "image/png")},
            data={"evidence_id": evd_id, "output_format": "png"},
        )
        self.assertEqual(denied.status_code, 403)

        # 8. Oversized payload relative to tiny 16x16 cover image rejected with 400
        tiny_png = _make_mixed_image_bytes("PNG", 16)  # 4 blocks = 96 bytes raw capacity
        oversized = self.client.post(
            "/api/steganography/embed",
            headers=alice,
            files={"cover_image": ("tiny.png", tiny_png, "image/png")},
            data={"message": "A" * 200, "output_format": "png"},
        )
        self.assertEqual(oversized.status_code, 400)

    def test_pdf_reports_evidence_custody_case_and_history(self) -> None:
        alice = self._register_and_login_user("rep_alice", "rep_alice@example.com")
        bob = self._register_and_login_user("rep_bob", "rep_bob@example.com")

        # Create a case and upload evidence linked to it
        case_res = self.client.post(
            "/api/cases/",
            headers=alice,
            json={
                "title": "Financial Audit Leak",
                "incident_type": "Data Exfiltration",
                "priority": "HIGH",
                "location": "HQ Server Room",
            },
        )
        self.assertEqual(case_res.status_code, 201, case_res.text)
        case_id = case_res.json()["case_id"]

        up = self.client.post(
            "/api/evidence/upload",
            headers=alice,
            files={"file": ("audit_log.txt", b"confidential audit sample", "text/plain")},
            data={"case_id": case_id, "description": "Extracted server audit log"},
        )
        self.assertEqual(up.status_code, 201, up.text)
        evd_id = up.json()["evidence_id"]

        # Register on blockchain simulation
        reg = self.client.post(f"/api/blockchain/register/{evd_id}", headers=alice)
        self.assertEqual(reg.status_code, 200, reg.text)

        # 1. Evidence preservation PDF
        evd_pdf = self.client.get(f"/api/reports/evidence/{evd_id}?format=pdf", headers=alice)
        self.assertEqual(evd_pdf.status_code, 200, evd_pdf.text)
        self.assertEqual(evd_pdf.headers.get("content-type"), "application/pdf")
        self.assertIn("attachment;", evd_pdf.headers.get("content-disposition", ""))
        self.assertTrue(evd_pdf.content.startswith(b"%PDF-"))
        self.assertGreater(len(evd_pdf.content), 1000)

        # 2. Chain of custody PDF
        coc_pdf = self.client.get(f"/api/reports/chain-of-custody/{evd_id}?format=pdf", headers=alice)
        self.assertEqual(coc_pdf.status_code, 200, coc_pdf.text)
        self.assertEqual(coc_pdf.headers.get("content-type"), "application/pdf")
        self.assertTrue(coc_pdf.content.startswith(b"%PDF-"))
        self.assertGreater(len(coc_pdf.content), 1000)

        # 3. Case summary JSON & PDF
        case_json = self.client.get(f"/api/reports/case/{case_id}?format=json", headers=alice)
        self.assertEqual(case_json.status_code, 200, case_json.text)
        self.assertEqual(case_json.json()["summary"]["total_evidence"], 1)
        self.assertEqual(case_json.json()["case"]["case_id"], case_id)

        case_pdf = self.client.get(f"/api/reports/case/{case_id}?format=pdf", headers=alice)
        self.assertEqual(case_pdf.status_code, 200, case_pdf.text)
        self.assertEqual(case_pdf.headers.get("content-type"), "application/pdf")
        self.assertTrue(case_pdf.content.startswith(b"%PDF-"))
        self.assertGreater(len(case_pdf.content), 1000)

        # 4. Access control: Bob cannot download Alice's evidence or case PDFs
        self.assertEqual(
            self.client.get(f"/api/reports/evidence/{evd_id}?format=pdf", headers=bob).status_code,
            403,
        )
        self.assertEqual(
            self.client.get(f"/api/reports/case/{case_id}?format=pdf", headers=bob).status_code,
            403,
        )

        # 5. Report history endpoint records all 4 generated reports for Alice and 0 for Bob
        alice_hist = self.client.get("/api/reports/history", headers=alice)
        self.assertEqual(alice_hist.status_code, 200, alice_hist.text)
        self.assertEqual(alice_hist.json()["total"], 4)

        bob_hist = self.client.get("/api/reports/history", headers=bob)
        self.assertEqual(bob_hist.status_code, 200, bob_hist.text)
        self.assertEqual(bob_hist.json()["total"], 0)

    def test_admin_user_management_rbac_and_safeguards(self) -> None:
        admin_headers = self._create_and_login_admin()
        inv_headers = self._register_and_login_user("um_inv", "um_inv@example.com")

        # 1. Investigator forbidden from all admin user endpoints
        self.assertEqual(self.client.get("/api/admin/users/stats", headers=inv_headers).status_code, 403)
        self.assertEqual(self.client.get("/api/admin/users", headers=inv_headers).status_code, 403)
        self.assertEqual(
            self.client.post(
                "/api/admin/users",
                headers=inv_headers,
                json={
                    "username": "nope_user",
                    "email": "nope@example.com",
                    "full_name": "Nope User",
                    "password": "Password!123",
                    "role": "administrator",
                },
            ).status_code,
            403,
        )

        # 2. Admin can inspect stats and search/filter users
        stats = self.client.get("/api/admin/users/stats", headers=admin_headers)
        self.assertEqual(stats.status_code, 200, stats.text)
        self.assertGreaterEqual(stats.json()["active_administrators"], 1)
        self.assertGreaterEqual(stats.json()["investigators"], 1)

        lst = self.client.get("/api/admin/users?search=um_inv&role=investigator", headers=admin_headers)
        self.assertEqual(lst.status_code, 200, lst.text)
        self.assertEqual(lst.json()["total"], 1)
        inv_id = lst.json()["items"][0]["id"]

        # 3. Admin can create a new administrator account privately
        created = self.client.post(
            "/api/admin/users",
            headers=admin_headers,
            json={
                "username": "second_admin",
                "email": "second_admin@example.com",
                "full_name": "Second Admin",
                "password": "AdminPassword!9",
                "role": "administrator",
            },
        )
        self.assertEqual(created.status_code, 201, created.text)
        second_admin_id = created.json()["id"]
        self.assertEqual(created.json()["role"], "administrator")
        self.assertNotIn("hashed_password", created.json())

        # Duplicate username rejected with 409
        dup = self.client.post(
            "/api/admin/users",
            headers=admin_headers,
            json={
                "username": "second_admin",
                "email": "other2@example.com",
                "full_name": "Dup",
                "password": "AdminPassword!9",
                "role": "investigator",
            },
        )
        self.assertEqual(dup.status_code, 409)

        # 4. Self-protection: admin cannot deactivate or demote themselves
        me_id = self.client.get("/api/auth/me", headers=admin_headers).json()["id"]
        self.assertEqual(
            self.client.patch(f"/api/admin/users/{me_id}", headers=admin_headers, json={"is_active": False}).status_code,
            400,
        )
        self.assertEqual(
            self.client.patch(f"/api/admin/users/{me_id}", headers=admin_headers, json={"role": "investigator"}).status_code,
            400,
        )

        # 5. Admin can update user profile, deactivate (blocks login), and reactivate
        upd = self.client.patch(
            f"/api/admin/users/{inv_id}",
            headers=admin_headers,
            json={"full_name": "Updated Investigator", "is_active": False},
        )
        self.assertEqual(upd.status_code, 200, upd.text)
        self.assertFalse(upd.json()["is_active"])
        self.assertEqual(upd.json()["full_name"], "Updated Investigator")

        blocked_login = self.client.post(
            "/api/auth/login",
            json={"username": "um_inv", "password": "StrongPass123!"},
        )
        self.assertEqual(blocked_login.status_code, 403)

        react = self.client.patch(
            f"/api/admin/users/{inv_id}",
            headers=admin_headers,
            json={"is_active": True},
        )
        self.assertEqual(react.status_code, 200)
        self.assertTrue(react.json()["is_active"])

        # 6. Admin can reset password and user can log in with the new password
        rst = self.client.post(
            f"/api/admin/users/{inv_id}/reset-password",
            headers=admin_headers,
            json={"new_password": "BrandNewPassword!42"},
        )
        self.assertEqual(rst.status_code, 200, rst.text)
        new_login = self.client.post(
            "/api/auth/login",
            json={"username": "um_inv", "password": "BrandNewPassword!42"},
        )
        self.assertEqual(new_login.status_code, 200, new_login.text)

        # 7. Admin can demote the second admin cleanly (since primary admin remains active)
        dem = self.client.patch(
            f"/api/admin/users/{second_admin_id}",
            headers=admin_headers,
            json={"role": "investigator"},
        )
        self.assertEqual(dem.status_code, 200)
        self.assertEqual(dem.json()["role"], "investigator")

    def test_admin_all_evidence_deleted_only_and_detail_inspection(self) -> None:
        admin_headers = self._create_and_login_admin("ev_admin", "ev_admin@example.com")
        alice = self._register_and_login_user("ev_alice", "ev_alice@example.com")
        bob = self._register_and_login_user("ev_bob", "ev_bob@example.com")

        up_a = self.client.post(
            "/api/evidence/upload",
            headers=alice,
            files={"file": ("alice_note.txt", b"alice evidence", "text/plain")},
        )
        up_b = self.client.post(
            "/api/evidence/upload",
            headers=bob,
            files={"file": ("bob_note.txt", b"bob evidence", "text/plain")},
        )
        self.assertEqual(up_a.status_code, 201)
        self.assertEqual(up_b.status_code, 201)
        id_a = up_a.json()["evidence_id"]
        id_b = up_b.json()["evidence_id"]

        # Soft-delete Bob's evidence
        self.assertEqual(self.client.delete(f"/api/evidence/{id_b}", headers=bob).status_code, 200)

        # Admin active list shows Alice's with resolved usernames
        active = self.client.get("/api/evidence/", headers=admin_headers)
        self.assertEqual(active.status_code, 200, active.text)
        active_ids = [r["evidence_id"] for r in active.json()["items"]]
        self.assertIn(id_a, active_ids)
        self.assertNotIn(id_b, active_ids)
        row_a = next(r for r in active.json()["items"] if r["evidence_id"] == id_a)
        self.assertEqual(row_a["uploader_username"], "ev_alice")
        self.assertEqual(row_a["current_custodian_username"], "ev_alice")

        # Admin include_deleted & deleted_only
        both = self.client.get("/api/evidence/?include_deleted=true", headers=admin_headers)
        both_ids = [r["evidence_id"] for r in both.json()["items"]]
        self.assertIn(id_a, both_ids)
        self.assertIn(id_b, both_ids)

        del_only = self.client.get("/api/evidence/?deleted_only=true", headers=admin_headers)
        self.assertEqual(del_only.status_code, 200)
        self.assertEqual([r["evidence_id"] for r in del_only.json()["items"]], [id_b])
        self.assertTrue(del_only.json()["items"][0]["is_deleted"])
        self.assertIsNotNone(del_only.json()["items"][0]["deleted_at"])

        # Admin dashboard counts deleted_evidence accurately
        dash = self.client.get("/api/evidence/dashboard", headers=admin_headers)
        self.assertEqual(dash.status_code, 200)
        self.assertEqual(dash.json()["deleted_evidence"], 1)

        # Admin can inspect soft-deleted record detail; investigator cannot
        self.assertEqual(self.client.get(f"/api/evidence/{id_b}", headers=admin_headers).status_code, 200)
        self.assertEqual(self.client.get(f"/api/evidence/{id_b}", headers=bob).status_code, 404)
        self.assertEqual(self.client.get("/api/evidence/?deleted_only=true", headers=alice).status_code, 403)

    def test_admin_system_settings_rbac_and_no_secrets(self) -> None:
        admin_headers = self._create_and_login_admin("set_admin", "set_admin@example.com")
        inv_headers = self._register_and_login_user("set_inv", "set_inv@example.com")

        # 1. Auth & RBAC enforcement
        self.assertEqual(self.client.get("/api/admin/settings").status_code, 401)
        self.assertEqual(self.client.get("/api/admin/settings", headers=inv_headers).status_code, 403)
        self.assertEqual(self.client.get("/api/admin/settings/audit-logs", headers=inv_headers).status_code, 403)

        # 2. Admin receives complete non-sensitive telemetry
        res = self.client.get("/api/admin/settings", headers=admin_headers)
        self.assertEqual(res.status_code, 200, res.text)
        data = res.json()
        self.assertEqual(data["upload_policy"]["max_upload_size_mb"], 100)
        self.assertIn(".mp4", data["upload_policy"]["allowed_extensions"])
        self.assertEqual(data["security"]["password_hashing"], "Argon2id")
        self.assertEqual(data["database_and_blockchain"]["database_status"], "connected")
        self.assertTrue(data["database_and_blockchain"]["blockchain_valid"])
        self.assertTrue(data["integrations"]["steganography"]["model_trained"])
        self.assertTrue(data["integrations"]["pdf_reports_available"])
        self.assertGreaterEqual(data["counts"]["users"], 2)

        # Ensure no secret keys or credentials leak
        raw_lower = res.text.lower()
        self.assertNotIn("hashed_password", raw_lower)
        self.assertNotIn("sk-or-", raw_lower)
        self.assertNotIn("jwt_secret_key\"", raw_lower)

        # 3. Audit logs endpoint works for admin
        logs_res = self.client.get("/api/admin/settings/audit-logs?limit=10", headers=admin_headers)
        self.assertEqual(logs_res.status_code, 200, logs_res.text)
        self.assertIsInstance(logs_res.json()["entries"], list)


if __name__ == "__main__":
    unittest.main()
