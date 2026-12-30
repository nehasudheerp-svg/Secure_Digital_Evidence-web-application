"""Forensic utilities: audit logging, file validation, path safety, and chain of custody."""

from __future__ import annotations

import io
import json
import logging
import re
import secrets
import uuid
import zipfile
from datetime import datetime, timezone
from logging.handlers import RotatingFileHandler
from pathlib import Path
from typing import Tuple

from sqlalchemy.orm import Session

from config import get_settings
from models import ChainOfCustody, CustodyAction, EvidenceCategory

_LOGGING_INITIALIZED = False

_SAFE_FILENAME_RE = re.compile(r"[^a-zA-Z0-9._-]")
_SAFE_EVIDENCE_ID_RE = re.compile(r"^[A-Z0-9-]+$")


def setup_logging() -> None:
    """Configure structured file + console logging and dedicated forensic audit log."""
    global _LOGGING_INITIALIZED
    if _LOGGING_INITIALIZED:
        return

    settings = get_settings()
    settings.ensure_directories()

    log_level = getattr(logging, settings.LOG_LEVEL.upper(), logging.INFO)

    # Application logger
    app_logger = logging.getLogger("evidence")
    app_logger.setLevel(log_level)
    app_logger.propagate = False

    formatter = logging.Formatter(
        "%(asctime)s | %(levelname)s | %(name)s | %(message)s",
        datefmt="%Y-%m-%dT%H:%M:%SZ",
    )

    console_handler = logging.StreamHandler()
    console_handler.setFormatter(formatter)
    app_logger.addHandler(console_handler)

    app_file_handler = RotatingFileHandler(
        settings.logs_path / "app.log",
        maxBytes=5 * 1024 * 1024,
        backupCount=5,
        encoding="utf-8",
    )
    app_file_handler.setFormatter(formatter)
    app_logger.addHandler(app_file_handler)

    # Dedicated append-style JSON-lines audit logger
    audit_logger = logging.getLogger("evidence.audit")
    audit_logger.setLevel(logging.INFO)
    audit_logger.propagate = False

    audit_file_handler = RotatingFileHandler(
        settings.logs_path / "audit.log",
        maxBytes=10 * 1024 * 1024,
        backupCount=10,
        encoding="utf-8",
    )
    audit_file_handler.setFormatter(logging.Formatter("%(message)s"))
    audit_logger.addHandler(audit_file_handler)

    _LOGGING_INITIALIZED = True


def get_logger(name: str = "evidence") -> logging.Logger:
    setup_logging()
    return logging.getLogger(name)


def get_audit_logger() -> logging.Logger:
    setup_logging()
    return logging.getLogger("evidence.audit")


def write_audit_log_entry(
    action: str,
    description: str,
    *,
    evidence_id: str | None = None,
    user_id: int | None = None,
    transaction_hash: str | None = None,
    ip_address: str | None = None,
    extra: dict | None = None,
) -> None:
    """Append a structured JSON audit line to logs/audit.log."""
    entry = {
        "timestamp": datetime.now(timezone.utc).isoformat(),
        "action": action,
        "evidence_id": evidence_id,
        "user_id": user_id,
        "transaction_hash": transaction_hash,
        "ip_address": ip_address,
        "description": description,
    }
    if extra:
        entry["extra"] = extra
    get_audit_logger().info(json.dumps(entry, default=str))


def record_custody_event(
    db: Session,
    action: CustodyAction | str,
    description: str,
    *,
    evidence_id: str | None = None,
    user_id: int | None = None,
    transaction_hash: str | None = None,
    ip_address: str | None = None,
    commit: bool = False,
) -> ChainOfCustody:
    """Insert an immutable chain-of-custody record and emit an audit log line."""
    action_value = action.value if isinstance(action, CustodyAction) else str(action)
    event_row = ChainOfCustody(
        evidence_id=evidence_id,
        user_id=user_id,
        action=action_value,
        description=description,
        transaction_hash=transaction_hash,
        ip_address=ip_address,
    )
    db.add(event_row)
    if commit:
        db.commit()
        db.refresh(event_row)
    else:
        db.flush()

    write_audit_log_entry(
        action=action_value,
        description=description,
        evidence_id=evidence_id,
        user_id=user_id,
        transaction_hash=transaction_hash,
        ip_address=ip_address,
    )
    return event_row


def generate_evidence_id() -> str:
    """Generate a unique, readable evidence identifier (EVD-YYYYMMDD-XXXXXXXX)."""
    date_part = datetime.now(timezone.utc).strftime("%Y%m%d")
    random_part = secrets.token_hex(4).upper()
    return f"EVD-{date_part}-{random_part}"


def generate_case_id() -> str:
    """Generate a random unique alphanumeric case ID (CASE-YYYY-XXXXXXXX)."""
    alphabet = "ABCDEFGHJKLMNPQRSTUVWXYZ23456789"
    year = datetime.now(timezone.utc).strftime("%Y")
    token = "".join(secrets.choice(alphabet) for _ in range(8))
    return f"CASE-{year}-{token}"


def generate_stored_filename(extension: str) -> str:
    """Generate a safe UUID-based filename for off-chain evidence storage."""
    ext = extension.lower().strip()
    if not ext.startswith("."):
        ext = f".{ext}"
    return f"{uuid.uuid4().hex}{ext}"


def sanitize_original_filename(filename: str | None) -> str:
    """Strip any directory components and unsafe characters for display metadata."""
    if not filename:
        return "unnamed_evidence"
    # Handle both POSIX and Windows separators regardless of host OS
    basename = filename.replace("\\", "/").split("/")[-1].strip()
    basename = basename.replace("\x00", "")
    cleaned = _SAFE_FILENAME_RE.sub("_", basename).strip(" .")
    if not cleaned:
        return "unnamed_evidence"
    return cleaned[:200]


def validate_evidence_id_format(evidence_id: str) -> str:
    """Guard against path traversal or malformed evidence IDs in URLs/filenames."""
    cleaned = (evidence_id or "").strip().upper()
    if not cleaned or len(cleaned) > 64 or not _SAFE_EVIDENCE_ID_RE.match(cleaned):
        raise ValueError("Invalid evidence ID format.")
    return cleaned


def resolve_safe_path(base_dir: Path, filename: str) -> Path:
    """Resolve a path strictly inside base_dir, rejecting traversal attempts."""
    if not filename or "/" in filename or "\\" in filename or "\x00" in filename:
        raise ValueError("Invalid filename: path separators are not permitted.")
    base_resolved = base_dir.resolve()
    target = (base_resolved / filename).resolve()
    try:
        target.relative_to(base_resolved)
    except ValueError as exc:
        raise ValueError("Path traversal attempt detected.") from exc
    return target


def _validate_content_signature(extension: str, content: bytes) -> Tuple[bool, str]:
    """Validate file contents against known magic bytes / structural signatures."""
    if len(content) == 0:
        return False, "Uploaded file is empty."

    header = content[:32]

    if extension == ".pdf":
        if not header.startswith(b"%PDF-"):
            return False, "File content does not match a valid PDF header (%PDF-)."
        return True, "ok"

    if extension in {".jpg", ".jpeg"}:
        if not header.startswith(b"\xff\xd8\xff"):
            return False, "File content does not match a valid JPEG image signature."
        return True, "ok"

    if extension == ".png":
        if not header.startswith(b"\x89PNG\r\n\x1a\n"):
            return False, "File content does not match a valid PNG image signature."
        return True, "ok"

    if extension == ".docx":
        if not header.startswith((b"PK\x03\x04", b"PK\x05\x06", b"PK\x07\x08")):
            return False, "File content does not match a valid DOCX (ZIP) signature."
        try:
            with zipfile.ZipFile(io.BytesIO(content)) as zf:
                names = set(zf.namelist())
                if "[Content_Types].xml" not in names or not any(
                    name.startswith("word/") for name in names
                ):
                    return False, "ZIP archive does not have a valid DOCX internal structure."
        except zipfile.BadZipFile:
            return False, "File is not a valid readable DOCX archive."
        return True, "ok"

    if extension == ".zip":
        if not header.startswith((b"PK\x03\x04", b"PK\x05\x06", b"PK\x07\x08")):
            return False, "File content does not match a valid ZIP archive signature."
        try:
            with zipfile.ZipFile(io.BytesIO(content)) as zf:
                bad = zf.testzip()
                if bad is not None:
                    return False, f"ZIP archive integrity check failed at entry: {bad}"
        except zipfile.BadZipFile:
            return False, "File is not a valid ZIP archive."
        return True, "ok"

    if extension in {".txt", ".csv"}:
        if b"\x00" in content[:8192]:
            return False, f"Binary null bytes detected in {extension} text evidence file."
        try:
            content[:65536].decode("utf-8")
        except UnicodeDecodeError:
            try:
                content[:65536].decode("latin-1")
            except UnicodeDecodeError:
                return False, f"File content is not valid text for {extension} format."
        return True, "ok"

    if extension == ".mp3":
        if header.startswith(b"ID3"):
            return True, "ok"
        if len(content) >= 2:
            b0, b1 = content[0], content[1]
            # MPEG audio frame sync: 11 set bits, valid MPEG version & layer
            is_sync = b0 == 0xFF and (b1 & 0xE0) == 0xE0
            valid_version = (b1 & 0x18) != 0x08
            valid_layer = (b1 & 0x06) != 0x00
            if is_sync and valid_version and valid_layer:
                return True, "ok"
        return False, "File content does not match a valid MP3 audio signature (ID3 or MPEG frame sync)."

    if extension == ".wav":
        if len(content) < 12 or content[0:4] != b"RIFF" or content[8:12] != b"WAVE":
            return False, "File content does not match a valid WAV audio signature (RIFF/WAVE)."
        return True, "ok"

    if extension == ".mp4":
        if len(content) < 12 or content[4:8] != b"ftyp":
            return False, "File content does not match a valid MP4 video signature (ftyp box)."
        brand = content[8:12]
        if not all(32 <= byte <= 126 for byte in brand):
            return False, "MP4 ftyp box does not contain a valid brand identifier."
        return True, "ok"

    # Configurable additional extensions fall back to non-empty validation
    return True, "ok"


_EXTENSION_CATEGORY_MAP: dict[str, str] = {
    ".jpg": EvidenceCategory.IMAGE.value,
    ".jpeg": EvidenceCategory.IMAGE.value,
    ".png": EvidenceCategory.IMAGE.value,
    ".pdf": EvidenceCategory.DOCUMENT.value,
    ".docx": EvidenceCategory.DOCUMENT.value,
    ".txt": EvidenceCategory.DOCUMENT.value,
    ".csv": EvidenceCategory.DOCUMENT.value,
    ".mp3": EvidenceCategory.AUDIO.value,
    ".wav": EvidenceCategory.AUDIO.value,
    ".mp4": EvidenceCategory.VIDEO.value,
}


def infer_evidence_category(extension: str) -> str:
    """Map a normalized file extension to an EvidenceCategory value."""
    return _EXTENSION_CATEGORY_MAP.get((extension or "").strip().lower(), EvidenceCategory.OTHER.value)


def normalize_evidence_category(category: str | None, extension: str) -> str:
    """Validate explicit category or auto-infer from file extension when omitted."""
    if category is None or not category.strip():
        return infer_evidence_category(extension)
    cleaned = category.strip().lower()
    valid = {member.value for member in EvidenceCategory}
    if cleaned not in valid:
        allowed = ", ".join(sorted(valid))
        raise ValueError(f"Invalid evidence category '{category}'. Allowed values: {allowed}.")
    return cleaned


def validate_evidence_file(filename: str | None, content: bytes) -> Tuple[str, str]:
    """Validate filename, extension, size, and file content.

    Returns (sanitized_original_filename, normalized_extension).
    Raises ValueError with an understandable message on failure.
    """
    settings = get_settings()

    if not filename or not filename.strip():
        raise ValueError("Missing filename for uploaded evidence.")

    sanitized_name = sanitize_original_filename(filename)
    extension = Path(sanitized_name).suffix.lower()

    if not extension:
        raise ValueError("Uploaded file must have a valid file extension.")

    if extension not in settings.allowed_extensions_set:
        allowed = ", ".join(sorted(settings.allowed_extensions_set))
        raise ValueError(
            f"Unsupported file extension '{extension}'. Allowed formats: {allowed}"
        )

    if len(content) == 0:
        raise ValueError("Uploaded file is empty (0 bytes).")

    if len(content) > settings.max_upload_size_bytes:
        raise ValueError(
            f"File exceeds maximum allowed size of {settings.MAX_UPLOAD_SIZE_MB} MB."
        )

    valid, reason = _validate_content_signature(extension, content)
    if not valid:
        raise ValueError(reason)

    return sanitized_name, extension
