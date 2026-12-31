"""Administrator-only system settings, health flags, storage metrics, and audit tail."""

from __future__ import annotations

import json
import sys
from datetime import datetime, timezone
from pathlib import Path
from typing import Any

from fastapi import APIRouter, Depends, Query
from sqlalchemy import func, text
from sqlalchemy.orm import Session

from auth import require_roles
from chatbot import get_chatbot_status
from config import get_settings
from database import engine, get_db
from models import (
    BlockchainBlock,
    Case,
    ChainOfCustody,
    ChatHistory,
    Evidence,
    EvidenceFragment,
    User,
    UserRole,
    VerificationHistory,
)
from schemas import AdminAuditLogResponse, AdminSystemSettingsResponse
from services.blockchain_simulator import get_all_blocks, validate_chain
from steganography import LSTMSteganographyModule

router = APIRouter(prefix="/api/admin/settings", tags=["Admin System Settings"])


def _dir_usage(directory: Path) -> dict[str, Any]:
    """Return file count and total byte size without exposing absolute server paths."""
    if not directory.is_dir():
        return {"file_count": 0, "total_bytes": 0, "total_mb": 0.0}
    file_count = 0
    total_bytes = 0
    for item in directory.rglob("*"):
        if item.is_file():
            file_count += 1
            try:
                total_bytes += item.stat().st_size
            except OSError:
                continue
    return {
        "file_count": file_count,
        "total_bytes": total_bytes,
        "total_mb": round(total_bytes / (1024 * 1024), 3),
    }


def _reportlab_available() -> bool:
    try:
        import reportlab  # noqa: F401

        return True
    except ImportError:
        return False


@router.get(
    "",
    response_model=AdminSystemSettingsResponse,
    summary="Inspect non-sensitive backend configuration, health flags, and storage stats (admin only)",
)
def get_system_settings(
    _admin: User = Depends(require_roles(UserRole.ADMINISTRATOR)),
    db: Session = Depends(get_db),
) -> AdminSystemSettingsResponse:
    settings = get_settings()

    # Database status
    try:
        with engine.connect() as conn:
            conn.execute(text("SELECT 1"))
        db_status = "connected"
    except Exception:
        db_status = "unavailable"

    # Blockchain simulation status
    blocks = get_all_blocks(db) if db_status == "connected" else []
    chain_check = validate_chain(db) if (db_status == "connected" and blocks) else {"is_valid": bool(db_status == "connected")}
    latest_block_index = blocks[-1].block_index if blocks else None

    # Integrations (zero secrets exposed)
    chatbot_info = get_chatbot_status()
    stego_raw = LSTMSteganographyModule().get_status()
    stego_info = {
        "status": stego_raw.get("status"),
        "model_trained": stego_raw.get("model_trained"),
        "architecture": stego_raw.get("architecture"),
        "param_count": stego_raw.get("param_count"),
        "supported_cover_formats": stego_raw.get("supported_cover_formats"),
        "max_payload_bytes": stego_raw.get("max_payload_bytes"),
    }

    # Live DB counts
    counts = {
        "users": int(db.query(func.count(User.id)).scalar() or 0),
        "cases": int(db.query(func.count(Case.id)).scalar() or 0),
        "evidence_active": int(
            db.query(func.count(Evidence.id)).filter(Evidence.is_deleted.is_(False)).scalar() or 0
        ),
        "evidence_deleted": int(
            db.query(func.count(Evidence.id)).filter(Evidence.is_deleted.is_(True)).scalar() or 0
        ),
        "fragments": int(db.query(func.count(EvidenceFragment.id)).scalar() or 0),
        "verifications": int(db.query(func.count(VerificationHistory.id)).scalar() or 0),
        "custody_events": int(db.query(func.count(ChainOfCustody.id)).scalar() or 0),
        "chat_messages": int(db.query(func.count(ChatHistory.id)).scalar() or 0),
        "blockchain_blocks": int(db.query(func.count(BlockchainBlock.id)).scalar() or 0),
    }

    # Security / configuration health flags
    warnings: list[str] = []
    if not settings.is_jwt_secret_configured:
        warnings.append(
            "JWT_SECRET_KEY is missing or shorter than 16 characters in backend/.env. "
            "Tokens reset whenever the backend restarts."
        )
    if not chatbot_info.get("openai_configured"):
        warnings.append(
            "OPENAI_API_KEY is not configured in backend/.env. The AI assistant runs in fallback mode."
        )
    if settings.DEBUG:
        warnings.append("DEBUG mode is enabled. Disable DEBUG before any public deployment.")
    if not chain_check.get("is_valid", False):
        warnings.append(
            "Simulated blockchain integrity check reported an error! Inspect Blockchain Ledger immediately."
        )
    if not stego_info.get("model_trained"):
        warnings.append("LSTM steganography weights are not loaded.")

    return AdminSystemSettingsResponse(
        application={
            "app_name": settings.APP_NAME,
            "version": settings.APP_VERSION,
            "debug": bool(settings.DEBUG),
            "log_level": settings.LOG_LEVEL.upper(),
            "python_version": sys.version.split(" ")[0],
            "server_time_utc": datetime.now(timezone.utc).isoformat(),
        },
        upload_policy={
            "max_upload_size_mb": settings.MAX_UPLOAD_SIZE_MB,
            "max_upload_size_bytes": settings.max_upload_size_bytes,
            "fragment_size_bytes": settings.FRAGMENT_SIZE_BYTES,
            "allowed_extensions": sorted(settings.allowed_extensions_set),
        },
        security={
            "jwt_algorithm": settings.JWT_ALGORITHM,
            "access_token_expire_minutes": settings.ACCESS_TOKEN_EXPIRE_MINUTES,
            "jwt_secret_configured": settings.is_jwt_secret_configured,
            "password_hashing": "Argon2id",
            "public_registration_role": UserRole.INVESTIGATOR.value,
            "cors_origins": settings.cors_origins_list,
            "security_headers": [
                "X-Content-Type-Options: nosniff",
                "X-Frame-Options: DENY",
                "Referrer-Policy: strict-origin-when-cross-origin",
            ],
        },
        database_and_blockchain={
            "database_status": db_status,
            "database_dialect": engine.dialect.name,
            "blockchain_mode": settings.BLOCKCHAIN_MODE,
            "blockchain_valid": bool(chain_check.get("is_valid", False)),
            "total_blocks": len(blocks),
            "latest_block_index": latest_block_index,
            "disclosure": (
                "Centralized, tamper-evident Python blockchain simulation persisted in SQLite. "
                "Not a decentralized Ethereum/Web3 network."
            ),
        },
        integrations={
            "ai_chatbot": chatbot_info,
            "steganography": stego_info,
            "pdf_reports_available": _reportlab_available(),
        },
        storage_usage={
            "uploads": _dir_usage(settings.upload_path),
            "reports": _dir_usage(settings.reports_path),
            "logs": _dir_usage(settings.logs_path),
        },
        counts=counts,
        warnings=warnings,
    )


@router.get(
    "/audit-logs",
    response_model=AdminAuditLogResponse,
    summary="Read recent structured audit log entries from logs/audit.log (admin only)",
)
def get_recent_audit_logs(
    limit: int = Query(default=30, ge=1, le=200),
    _admin: User = Depends(require_roles(UserRole.ADMINISTRATOR)),
) -> AdminAuditLogResponse:
    settings = get_settings()
    audit_file = settings.logs_path / "audit.log"
    if not audit_file.is_file():
        return AdminAuditLogResponse(total_returned=0, entries=[])

    try:
        lines = audit_file.read_text(encoding="utf-8", errors="replace").splitlines()
    except OSError:
        return AdminAuditLogResponse(total_returned=0, entries=[])

    parsed: list[dict[str, Any]] = []
    for raw in reversed(lines):
        if not raw.strip():
            continue
        try:
            obj = json.loads(raw)
        except json.JSONDecodeError:
            continue
        # Strip any accidental sensitive keys defensively
        parsed.append(
            {
                "timestamp": obj.get("timestamp"),
                "action": obj.get("action"),
                "description": obj.get("description"),
                "evidence_id": obj.get("evidence_id"),
                "user_id": obj.get("user_id"),
                "transaction_hash": obj.get("transaction_hash"),
                "ip_address": obj.get("ip_address"),
            }
        )
        if len(parsed) >= limit:
            break

    return AdminAuditLogResponse(total_returned=len(parsed), entries=parsed)
