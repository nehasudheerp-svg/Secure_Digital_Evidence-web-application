"""Safe, idempotent SQLite schema migration script (no silent data loss).

Creates a timestamped backup copy before modifying an existing SQLite database.

What this migration applies:
1. Adds missing columns to `evidence`:
   - `category` (TEXT NOT NULL DEFAULT 'other') + index `ix_evidence_category`
   - `is_fragmented` (BOOLEAN NOT NULL DEFAULT 0)  [legacy rows stay single-file]
   - `fragment_count` (INTEGER NOT NULL DEFAULT 0)
2. Backfills `evidence.category` from `evidence.file_extension` for existing rows.
3. Creates `evidence_fragments` table (and any other missing ORM tables) safely.

Usage (from backend/):
    python scripts/migrate_db.py
    python scripts/migrate_db.py --db-path path/to/evidence.db
"""

from __future__ import annotations

import argparse
import shutil
import sqlite3
import sys
from datetime import datetime, timezone
from pathlib import Path
from typing import Any

BASE_DIR = Path(__file__).resolve().parent.parent
if str(BASE_DIR) not in sys.path:
    sys.path.insert(0, str(BASE_DIR))

from config import get_settings  # noqa: E402
from forensic import infer_evidence_category  # noqa: E402


def _resolve_sqlite_path(database_url: str) -> Path:
    if not database_url.startswith("sqlite:///"):
        raise ValueError(
            f"Unsupported database URL for SQLite migration script: {database_url}"
        )
    raw = database_url[len("sqlite:///") :]
    path = Path(raw)
    if not path.is_absolute():
        path = (BASE_DIR / path).resolve()
    return path


def migrate_sqlite_db(db_path: Path, *, create_backup: bool = True) -> dict[str, Any]:
    """Apply additive, idempotent schema migrations to an existing SQLite file."""
    summary: dict[str, Any] = {
        "db_path": str(db_path),
        "backup_path": None,
        "columns_added": [],
        "tables_created": [],
        "categories_backfilled": 0,
        "evidence_rows_preserved": 0,
        "user_rows_preserved": 0,
    }

    if not db_path.is_file():
        raise FileNotFoundError(f"Database file not found: {db_path}")

    if create_backup:
        stamp = datetime.now(timezone.utc).strftime("%Y%m%dT%H%M%SZ")
        backup_path = db_path.with_name(f"{db_path.name}.bak.{stamp}")
        shutil.copy2(db_path, backup_path)
        summary["backup_path"] = str(backup_path)

    conn = sqlite3.connect(str(db_path))
    try:
        conn.execute("PRAGMA foreign_keys=ON")
        existing_tables = {
            row[0]
            for row in conn.execute(
                "SELECT name FROM sqlite_master WHERE type='table'"
            ).fetchall()
        }

        if "users" in existing_tables:
            summary["user_rows_preserved"] = conn.execute(
                "SELECT COUNT(*) FROM users"
            ).fetchone()[0]

        if "evidence" in existing_tables:
            summary["evidence_rows_preserved"] = conn.execute(
                "SELECT COUNT(*) FROM evidence"
            ).fetchone()[0]
            existing_cols = {
                row[1]
                for row in conn.execute("PRAGMA table_info(evidence)").fetchall()
            }

            if "category" not in existing_cols:
                conn.execute(
                    "ALTER TABLE evidence ADD COLUMN category VARCHAR(32) NOT NULL DEFAULT 'other'"
                )
                summary["columns_added"].append("evidence.category")

            conn.execute(
                "CREATE INDEX IF NOT EXISTS ix_evidence_category ON evidence (category)"
            )

            if "is_fragmented" not in existing_cols:
                # Default 0 preserves legacy single-file evidence records safely
                conn.execute(
                    "ALTER TABLE evidence ADD COLUMN is_fragmented BOOLEAN NOT NULL DEFAULT 0"
                )
                summary["columns_added"].append("evidence.is_fragmented")

            if "fragment_count" not in existing_cols:
                conn.execute(
                    "ALTER TABLE evidence ADD COLUMN fragment_count INTEGER NOT NULL DEFAULT 0"
                )
                summary["columns_added"].append("evidence.fragment_count")

            # Backfill category for any pre-existing rows whose category is empty or 'other'
            rows = conn.execute(
                "SELECT id, file_extension, category FROM evidence"
            ).fetchall()
            for row_id, ext, current_cat in rows:
                inferred = infer_evidence_category(ext or "")
                if (not current_cat or current_cat == "other") and inferred != current_cat:
                    conn.execute(
                        "UPDATE evidence SET category = ? WHERE id = ?",
                        (inferred, row_id),
                    )
                    summary["categories_backfilled"] += 1

        if "cases" not in existing_tables:
            conn.execute(
                """
                CREATE TABLE cases (
                    id INTEGER PRIMARY KEY AUTOINCREMENT,
                    case_id VARCHAR(64) NOT NULL UNIQUE,
                    title VARCHAR(200) NOT NULL,
                    description TEXT,
                    incident_type VARCHAR(100) NOT NULL DEFAULT 'Cybercrime',
                    incident_date VARCHAR(32),
                    location VARCHAR(200),
                    priority VARCHAR(24) NOT NULL DEFAULT 'MEDIUM',
                    status VARCHAR(32) NOT NULL DEFAULT 'OPEN',
                    notes TEXT,
                    lead_investigator_id INTEGER NOT NULL REFERENCES users(id),
                    created_at DATETIME NOT NULL,
                    updated_at DATETIME NOT NULL
                )
                """
            )
            conn.execute("CREATE INDEX IF NOT EXISTS ix_cases_case_id ON cases (case_id)")
            conn.execute("CREATE INDEX IF NOT EXISTS ix_cases_status ON cases (status)")
            conn.execute("CREATE INDEX IF NOT EXISTS ix_cases_priority ON cases (priority)")
            conn.execute("CREATE INDEX IF NOT EXISTS ix_cases_lead_investigator_id ON cases (lead_investigator_id)")
            summary["tables_created"].append("cases")

        if "case_members" not in existing_tables:
            conn.execute(
                """
                CREATE TABLE case_members (
                    id INTEGER PRIMARY KEY AUTOINCREMENT,
                    case_id VARCHAR(64) NOT NULL REFERENCES cases(case_id),
                    user_id INTEGER NOT NULL REFERENCES users(id),
                    member_role VARCHAR(32) NOT NULL DEFAULT 'COLLABORATOR',
                    added_by_id INTEGER REFERENCES users(id),
                    added_at DATETIME NOT NULL,
                    CONSTRAINT uq_case_member_user UNIQUE (case_id, user_id)
                )
                """
            )
            conn.execute("CREATE INDEX IF NOT EXISTS ix_case_members_case_id ON case_members (case_id)")
            conn.execute("CREATE INDEX IF NOT EXISTS ix_case_members_user_id ON case_members (user_id)")
            summary["tables_created"].append("case_members")

        if "evidence" in existing_tables:
            refreshed_cols = {
                row[1]
                for row in conn.execute("PRAGMA table_info(evidence)").fetchall()
            }
            if "case_id" not in refreshed_cols:
                conn.execute("ALTER TABLE evidence ADD COLUMN case_id VARCHAR(64)")
                summary["columns_added"].append("evidence.case_id")
            conn.execute("CREATE INDEX IF NOT EXISTS ix_evidence_case_id ON evidence (case_id)")

        if "chat_history" in existing_tables:
            chat_cols = {
                row[1]
                for row in conn.execute("PRAGMA table_info(chat_history)").fetchall()
            }
            if "case_id" not in chat_cols:
                conn.execute("ALTER TABLE chat_history ADD COLUMN case_id VARCHAR(64)")
                summary["columns_added"].append("chat_history.case_id")
            conn.execute("CREATE INDEX IF NOT EXISTS ix_chat_history_case_id ON chat_history (case_id)")

        if "evidence_fragments" not in existing_tables:
            conn.execute(
                """
                CREATE TABLE evidence_fragments (
                    id INTEGER PRIMARY KEY AUTOINCREMENT,
                    evidence_id VARCHAR(64) NOT NULL REFERENCES evidence(evidence_id),
                    fragment_index INTEGER NOT NULL,
                    stored_filename VARCHAR(255) NOT NULL UNIQUE,
                    size_bytes INTEGER NOT NULL,
                    sha256_hash VARCHAR(64) NOT NULL,
                    created_at DATETIME NOT NULL,
                    CONSTRAINT uq_evidence_fragment_order UNIQUE (evidence_id, fragment_index)
                )
                """
            )
            conn.execute(
                "CREATE INDEX IF NOT EXISTS ix_evidence_fragments_evidence_id "
                "ON evidence_fragments (evidence_id)"
            )
            conn.execute(
                "CREATE INDEX IF NOT EXISTS ix_evidence_fragments_sha256_hash "
                "ON evidence_fragments (sha256_hash)"
            )
            summary["tables_created"].append("evidence_fragments")

        conn.commit()
    except Exception:
        conn.rollback()
        raise
    finally:
        conn.close()

    return summary


def main() -> None:
    parser = argparse.ArgumentParser(description="Safely migrate the existing SQLite database.")
    parser.add_argument(
        "--db-path",
        help="Optional path to SQLite database file (defaults to DATABASE_URL).",
    )
    parser.add_argument(
        "--no-backup",
        action="store_true",
        help="Skip creating a timestamped .bak copy before migrating.",
    )
    args = parser.parse_args()

    if args.db_path:
        db_path = Path(args.db_path).resolve()
    else:
        settings = get_settings()
        db_path = _resolve_sqlite_path(settings.DATABASE_URL)

    result = migrate_sqlite_db(db_path, create_backup=not args.no_backup)
    print("Migration completed safely:")
    for key, value in result.items():
        print(f"  {key}: {value}")


if __name__ == "__main__":
    main()
