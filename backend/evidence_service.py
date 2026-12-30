"""Evidence management and blockchain-authoritative verification services."""

from __future__ import annotations

from datetime import datetime, timezone
from pathlib import Path

from fastapi import HTTPException, status
from sqlalchemy.orm import Session

from config import get_settings
from forensic import (
    generate_evidence_id,
    generate_stored_filename,
    get_logger,
    normalize_evidence_category,
    record_custody_event,
    resolve_safe_path,
    sanitize_original_filename,
    validate_evidence_file,
    validate_evidence_id_format,
)
from models import (
    BlockchainTransaction,
    BlockchainTxStatus,
    CustodyAction,
    Evidence,
    EvidenceStatus,
    User,
    VerificationHistory,
    VerificationResult,
)
from services.blockchain_simulator import SIMULATION_NETWORK_TYPE, verify_evidence_hash
from services.fragment_service import (
    FragmentIntegrityError,
    cleanup_fragment_files,
    reassemble_and_verify_fragments,
    save_file_fragments,
)
from services.hash_service import calculate_sha256_bytes, calculate_sha256_file

logger = get_logger("evidence.service")


def save_uploaded_evidence(
    db: Session,
    *,
    original_filename: str | None,
    content_type: str | None,
    file_bytes: bytes,
    uploader: User,
    description: str | None = None,
    case_number: str | None = None,
    case_id: str | None = None,
    category: str | None = None,
    ip_address: str | None = None,
) -> Evidence:
    """Validate, hash whole file, store as 1 MB fragments off-chain, and save metadata."""
    settings = get_settings()

    try:
        sanitized_name, extension = validate_evidence_file(original_filename, file_bytes)
        resolved_category = normalize_evidence_category(category, extension)
    except ValueError as exc:
        record_custody_event(
            db,
            CustodyAction.EVIDENCE_UPLOAD_FAILED,
            f"Rejected upload '{original_filename or 'unknown'}': {exc}",
            evidence_id=None,
            user_id=uploader.id,
            ip_address=ip_address,
            commit=True,
        )
        raise HTTPException(
            status_code=status.HTTP_400_BAD_REQUEST,
            detail=str(exc),
        ) from exc

    sha256_hash = calculate_sha256_bytes(file_bytes)

    # Guarantee unique evidence_id and unique storage identifier
    evidence_id = generate_evidence_id()
    while db.query(Evidence).filter(Evidence.evidence_id == evidence_id).first() is not None:
        evidence_id = generate_evidence_id()

    stored_filename = generate_stored_filename(extension)
    while db.query(Evidence).filter(Evidence.stored_filename == stored_filename).first() is not None:
        stored_filename = generate_stored_filename(extension)

    evidence = Evidence(
        evidence_id=evidence_id,
        original_filename=sanitized_name,
        stored_filename=stored_filename,
        storage_path="fragmented",
        content_type=content_type or "application/octet-stream",
        file_extension=extension,
        file_size=len(file_bytes),
        category=resolved_category,
        is_fragmented=True,
        fragment_count=0,
        sha256_hash=sha256_hash,
        description=(description or "").strip() or None,
        case_number=(case_number or case_id or "").strip() or None,
        case_id=(case_id or "").strip().upper() or None,
        status=EvidenceStatus.UPLOADED.value,
        is_deleted=False,
        uploader_id=uploader.id,
        current_custodian_id=uploader.id,
    )
    db.add(evidence)
    db.flush()

    written_paths: list[Path] = []
    try:
        fragment_rows, written_paths = save_file_fragments(
            db,
            evidence_id=evidence.evidence_id,
            file_bytes=file_bytes,
            upload_dir=settings.upload_path,
            chunk_size=settings.FRAGMENT_SIZE_BYTES,
        )
    except OSError as exc:
        db.rollback()
        logger.error("Failed writing evidence fragments for %s: %s", evidence_id, exc)
        record_custody_event(
            db,
            CustodyAction.EVIDENCE_UPLOAD_FAILED,
            f"Filesystem fragment write failed for '{sanitized_name}': {exc}",
            evidence_id=None,
            user_id=uploader.id,
            ip_address=ip_address,
            commit=True,
        )
        raise HTTPException(
            status_code=status.HTTP_500_INTERNAL_SERVER_ERROR,
            detail="Failed to store evidence file fragments securely.",
        ) from exc

    evidence.fragment_count = len(fragment_rows)

    record_custody_event(
        db,
        CustodyAction.EVIDENCE_UPLOADED,
        f"Uploaded evidence '{sanitized_name}' (category={resolved_category}, "
        f"{len(file_bytes)} bytes, {len(fragment_rows)} fragment(s), SHA-256: {sha256_hash}).",
        evidence_id=evidence.evidence_id,
        user_id=uploader.id,
        ip_address=ip_address,
    )

    try:
        db.commit()
    except Exception:
        db.rollback()
        cleanup_fragment_files(written_paths)
        raise

    db.refresh(evidence)
    return evidence


def get_evidence_or_404(
    db: Session,
    evidence_id: str,
    *,
    include_deleted: bool = False,
) -> Evidence:
    """Validate format and retrieve an Evidence row or raise HTTP 404."""
    try:
        normalized_id = validate_evidence_id_format(evidence_id)
    except ValueError as exc:
        raise HTTPException(
            status_code=status.HTTP_400_BAD_REQUEST,
            detail=str(exc),
        ) from exc

    query = db.query(Evidence).filter(Evidence.evidence_id == normalized_id)
    if not include_deleted:
        query = query.filter(Evidence.is_deleted.is_(False))
    evidence = query.first()
    if evidence is None:
        raise HTTPException(
            status_code=status.HTTP_404_NOT_FOUND,
            detail=f"Evidence '{normalized_id}' not found.",
        )
    return evidence


def get_stored_file_path(evidence: Evidence) -> Path:
    """Resolve the stored legacy single-file path safely within uploads/."""
    settings = get_settings()
    return resolve_safe_path(settings.upload_path, evidence.stored_filename)


def read_evidence_bytes(db: Session, evidence: Evidence) -> tuple[bytes, dict]:
    """Read and verify preserved evidence bytes (reassembling fragments if fragmented)."""
    settings = get_settings()
    if evidence.is_fragmented:
        return reassemble_and_verify_fragments(
            db, evidence=evidence, upload_dir=settings.upload_path
        )
    stored_path = get_stored_file_path(evidence)
    if not stored_path.is_file():
        raise FragmentIntegrityError(
            "Stored original evidence file is missing from off-chain storage.",
            reason="MISSING_LEGACY_FILE",
        )
    return stored_path.read_bytes(), {"valid": True, "fragments_checked": 0, "error": None}


def soft_delete_evidence(
    db: Session,
    evidence: Evidence,
    actor: User,
    *,
    ip_address: str | None = None,
) -> Evidence:
    """Soft-delete evidence metadata while preserving the file and audit trail."""
    now = datetime.now(timezone.utc)
    evidence.is_deleted = True
    evidence.status = EvidenceStatus.DELETED.value
    evidence.deleted_at = now
    evidence.deleted_by_id = actor.id

    record_custody_event(
        db,
        CustodyAction.EVIDENCE_DELETED,
        f"Evidence soft-deleted by '{actor.username}'. Original file and audit history retained.",
        evidence_id=evidence.evidence_id,
        user_id=actor.id,
        ip_address=ip_address,
    )
    db.commit()
    db.refresh(evidence)
    return evidence


def transfer_evidence_custody(
    db: Session,
    evidence: Evidence,
    sender: User,
    recipient: User,
    reason: str,
    *,
    ip_address: str | None = None,
) -> Evidence:
    """Transfer custodial responsibility and record an immutable custody event."""
    previous_custodian_id = evidence.current_custodian_id
    evidence.current_custodian_id = recipient.id

    record_custody_event(
        db,
        CustodyAction.EVIDENCE_TRANSFERRED,
        f"Custody transferred from user ID {previous_custodian_id} to "
        f"'{recipient.username}' (ID {recipient.id}). Reason: {reason}",
        evidence_id=evidence.evidence_id,
        user_id=sender.id,
        ip_address=ip_address,
    )
    db.commit()
    db.refresh(evidence)
    return evidence


def _latest_confirmed_tx_hash(db: Session, evidence_id: str) -> str | None:
    tx = (
        db.query(BlockchainTransaction)
        .filter(
            BlockchainTransaction.evidence_id == evidence_id,
            BlockchainTransaction.status == BlockchainTxStatus.CONFIRMED.value,
        )
        .order_by(BlockchainTransaction.created_at.desc())
        .first()
    )
    return tx.transaction_hash if tx else None


def verify_evidence_against_blockchain(
    db: Session,
    evidence_id: str,
    *,
    verifier: User,
    verification_type: str,
    submitted_bytes: bytes | None = None,
    submitted_filename: str | None = None,
    ip_address: str | None = None,
) -> dict:
    """Verify submitted file bytes OR stored original file against the SQLite blockchain simulation.

    Status rules:
    - Verifying an `UPLOADED_COPY` records the verification history and custody log
      WITHOUT changing `evidence.status`, unless the blockchain itself is invalid
      (corrupted block or broken hash link), in which case `evidence.status` becomes `TAMPERED`.
    - Only verification of the `STORED_ORIGINAL` (including fragment reassembly and
      per-fragment SHA-256 checks) may mark `evidence.status` as `VERIFIED` or `TAMPERED`
      based on file integrity.
    """
    now = datetime.now(timezone.utc)
    try:
        normalized_id = validate_evidence_id_format(evidence_id)
    except ValueError as exc:
        raise HTTPException(
            status_code=status.HTTP_400_BAD_REQUEST,
            detail=str(exc),
        ) from exc

    evidence = (
        db.query(Evidence)
        .filter(Evidence.evidence_id == normalized_id, Evidence.is_deleted.is_(False))
        .first()
    )

    if evidence is None:
        return {
            "evidence_id": normalized_id,
            "result": VerificationResult.NOT_FOUND.value,
            "verification_type": verification_type,
            "expected_filename": None,
            "submitted_filename": sanitize_original_filename(submitted_filename) if submitted_filename else None,
            "filenames_match": None,
            "submitted_hash": calculate_sha256_bytes(submitted_bytes) if submitted_bytes else None,
            "blockchain_hash": None,
            "blockchain_tx_hash": None,
            "block_index": None,
            "blockchain_timestamp": None,
            "block_integrity_valid": None,
            "chain_valid": None,
            "fragment_integrity_valid": None,
            "fragments_checked": None,
            "evidence_status": None,
            "hashes_match": None,
            "authoritative_source": SIMULATION_NETWORK_TYPE,
            "message": f"Evidence ID '{normalized_id}' does not exist in the system.",
            "verified_at": now,
        }

    fragment_integrity_valid: bool | None = None
    fragments_checked: int | None = None
    filenames_match: bool | None = None

    # Determine SHA-256 of the file being verified
    if verification_type == "STORED_ORIGINAL":
        try:
            assembled_bytes, frag_info = read_evidence_bytes(db, evidence)
        except FragmentIntegrityError as exc:
            tx_hash = _latest_confirmed_tx_hash(db, evidence.evidence_id)
            history_row = VerificationHistory(
                evidence_id=evidence.evidence_id,
                verified_by_id=verifier.id,
                verification_type=verification_type,
                submitted_filename=evidence.original_filename,
                submitted_hash=None,
                blockchain_hash=None,
                blockchain_tx_hash=tx_hash,
                result=VerificationResult.TAMPERED.value,
                details=str(exc),
            )
            db.add(history_row)
            evidence.status = EvidenceStatus.TAMPERED.value
            record_custody_event(
                db,
                CustodyAction.EVIDENCE_VERIFIED,
                f"Verification (STORED_ORIGINAL) failed: {exc}",
                evidence_id=evidence.evidence_id,
                user_id=verifier.id,
                transaction_hash=tx_hash,
                ip_address=ip_address,
            )
            db.commit()
            return {
                "evidence_id": evidence.evidence_id,
                "result": VerificationResult.TAMPERED.value,
                "verification_type": verification_type,
                "expected_filename": evidence.original_filename,
                "submitted_filename": evidence.original_filename,
                "filenames_match": None,
                "submitted_hash": None,
                "blockchain_hash": None,
                "blockchain_tx_hash": tx_hash,
                "block_index": None,
                "blockchain_timestamp": None,
                "block_integrity_valid": None,
                "chain_valid": None,
                "fragment_integrity_valid": False,
                "fragments_checked": None,
                "evidence_status": evidence.status,
                "hashes_match": False,
                "authoritative_source": SIMULATION_NETWORK_TYPE,
                "message": f"TAMPERED: {exc}",
                "verified_at": now,
            }

        submitted_hash = calculate_sha256_bytes(assembled_bytes)
        effective_filename = evidence.original_filename
        filenames_match = True
        fragment_integrity_valid = True
        fragments_checked = frag_info.get("fragments_checked")
    else:
        if submitted_bytes is None or len(submitted_bytes) == 0:
            raise HTTPException(
                status_code=status.HTTP_400_BAD_REQUEST,
                detail="Please upload a non-empty file to verify.",
            )
        submitted_hash = calculate_sha256_bytes(submitted_bytes)
        effective_filename = sanitize_original_filename(submitted_filename) if submitted_filename else "uploaded_verification_file"
        filenames_match = effective_filename == evidence.original_filename

    bc_verification = verify_evidence_hash(
        db,
        evidence_id=evidence.evidence_id,
        submitted_hash=submitted_hash,
    )
    tx_hash = bc_verification.get("block_hash") or _latest_confirmed_tx_hash(db, evidence.evidence_id)

    if not bc_verification["exists_on_chain"]:
        history_row = VerificationHistory(
            evidence_id=evidence.evidence_id,
            verified_by_id=verifier.id,
            verification_type=verification_type,
            submitted_filename=effective_filename,
            submitted_hash=submitted_hash,
            blockchain_hash=None,
            blockchain_tx_hash=tx_hash,
            result=VerificationResult.NOT_REGISTERED.value,
            details="Evidence exists in database but has not been registered in the simulated blockchain yet.",
        )
        db.add(history_row)
        record_custody_event(
            db,
            CustodyAction.EVIDENCE_VERIFIED,
            "Verification could not complete: evidence hash is not registered in the simulated blockchain.",
            evidence_id=evidence.evidence_id,
            user_id=verifier.id,
            ip_address=ip_address,
        )
        db.commit()
        return {
            "evidence_id": evidence.evidence_id,
            "result": VerificationResult.NOT_REGISTERED.value,
            "verification_type": verification_type,
            "expected_filename": evidence.original_filename,
            "submitted_filename": effective_filename,
            "filenames_match": filenames_match,
            "submitted_hash": submitted_hash,
            "blockchain_hash": None,
            "blockchain_tx_hash": tx_hash,
            "block_index": None,
            "blockchain_timestamp": None,
            "block_integrity_valid": None,
            "chain_valid": bc_verification.get("chain_valid"),
            "fragment_integrity_valid": fragment_integrity_valid,
            "fragments_checked": fragments_checked,
            "evidence_status": evidence.status,
            "hashes_match": None,
            "authoritative_source": SIMULATION_NETWORK_TYPE,
            "message": (
                "Evidence exists in the database but has not been registered in the "
                "simulated blockchain. Register it first via POST /api/blockchain/register/{evidence_id}."
            ),
            "verified_at": now,
        }

    hashes_match = bool(bc_verification["hashes_match"])
    block_integrity_valid = bool(bc_verification["block_integrity_valid"])
    chain_valid = bool(bc_verification["chain_valid"])
    blockchain_is_valid = block_integrity_valid and chain_valid
    overall_valid = hashes_match and blockchain_is_valid and bool(filenames_match)

    result_str = (
        VerificationResult.VERIFIED.value if overall_valid else VerificationResult.TAMPERED.value
    )
    if overall_valid:
        message = (
            f"VERIFIED: Submitted file name ('{effective_filename}') and SHA-256 hash match "
            f"simulated blockchain block #{bc_verification['block_index']}, and the chain passed integrity validation."
        )
    elif not blockchain_is_valid:
        message = (
            "TAMPERED: Simulated blockchain integrity check FAILED (a block or hash link "
            "in the SQLite chain was modified). Inspect GET /api/blockchain/validate."
        )
    elif not hashes_match and not filenames_match:
        message = (
            f"TAMPERED: File name mismatch (expected '{evidence.original_filename}', got '{effective_filename}') "
            f"AND submitted file SHA-256 hash does NOT match simulated blockchain block #{bc_verification['block_index']}!"
        )
    elif not filenames_match:
        message = (
            f"TAMPERED: File name mismatch! Expected '{evidence.original_filename}', "
            f"but received '{effective_filename}'. Verification failed even though the file content SHA-256 hash matched."
        )
    else:
        message = (
            f"TAMPERED: Submitted file SHA-256 hash does NOT match simulated blockchain block "
            f"#{bc_verification['block_index']}!"
        )

    history_row = VerificationHistory(
        evidence_id=evidence.evidence_id,
        verified_by_id=verifier.id,
        verification_type=verification_type,
        submitted_filename=effective_filename,
        submitted_hash=submitted_hash,
        blockchain_hash=bc_verification["stored_hash"],
        blockchain_tx_hash=tx_hash,
        result=result_str,
        details=message,
    )
    db.add(history_row)

    # Apply strict status transition rule:
    # - UPLOADED_COPY: only update status to TAMPERED if the blockchain itself is invalid.
    # - STORED_ORIGINAL: update status to VERIFIED or TAMPERED.
    if verification_type == "STORED_ORIGINAL":
        evidence.status = (
            EvidenceStatus.VERIFIED.value if overall_valid else EvidenceStatus.TAMPERED.value
        )
    elif not blockchain_is_valid:
        evidence.status = EvidenceStatus.TAMPERED.value

    record_custody_event(
        db,
        CustodyAction.EVIDENCE_VERIFIED,
        f"Verification ({verification_type}) result: {result_str}. "
        f"Filename={effective_filename} (Match={filenames_match}), "
        f"Submitted={submitted_hash}, BlockHash={bc_verification['stored_hash']}, "
        f"ChainValid={chain_valid}, EvidenceStatus={evidence.status}.",
        evidence_id=evidence.evidence_id,
        user_id=verifier.id,
        transaction_hash=tx_hash,
        ip_address=ip_address,
    )
    db.commit()

    return {
        "evidence_id": evidence.evidence_id,
        "result": result_str,
        "verification_type": verification_type,
        "expected_filename": evidence.original_filename,
        "submitted_filename": effective_filename,
        "filenames_match": filenames_match,
        "submitted_hash": submitted_hash,
        "blockchain_hash": bc_verification["stored_hash"],
        "blockchain_tx_hash": tx_hash,
        "block_index": bc_verification["block_index"],
        "blockchain_timestamp": bc_verification["timestamp"],
        "block_integrity_valid": block_integrity_valid,
        "chain_valid": chain_valid,
        "fragment_integrity_valid": fragment_integrity_valid,
        "fragments_checked": fragments_checked,
        "evidence_status": evidence.status,
        "hashes_match": hashes_match,
        "authoritative_source": SIMULATION_NETWORK_TYPE,
        "message": message,
        "verified_at": now,
    }
