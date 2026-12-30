"""Service orchestration for the SQLite-persisted Python blockchain simulation."""

from __future__ import annotations

from datetime import datetime
from typing import Any

from sqlalchemy.orm import Session

from forensic import record_custody_event
from models import (
    BlockchainTransaction,
    BlockchainTxStatus,
    CustodyAction,
    Evidence,
    EvidenceStatus,
    User,
)
from services.blockchain_simulator import (
    GENESIS_EVIDENCE_ID,
    SIMULATION_NETWORK_TYPE,
    SIMULATION_NOTICE,
    BlockchainIntegrityError,
    add_evidence_block,
    get_all_blocks,
    get_block_by_hash,
    get_chain_status,
    get_evidence_block,
    get_latest_block,
    serialize_block,
    validate_chain,
)


def register_evidence_on_chain(
    db: Session,
    evidence: Evidence,
    current_user: User,
    *,
    ip_address: str | None = None,
) -> dict[str, Any]:
    """Append an evidence item's SHA-256 hash to the simulated SQLite blockchain."""
    existing_block = get_evidence_block(db, evidence.evidence_id)
    if existing_block is not None:
        raise ValueError(
            f"Evidence '{evidence.evidence_id}' is already registered in blockchain block "
            f"#{existing_block.block_index} (hash: {existing_block.current_hash})."
        )

    try:
        block = add_evidence_block(
            db,
            evidence_id=evidence.evidence_id,
            evidence_hash=evidence.sha256_hash,
            commit=False,
        )
    except BlockchainIntegrityError:
        db.rollback()
        record_custody_event(
            db,
            CustodyAction.BLOCKCHAIN_REGISTRATION_FAILED,
            "Registration aborted: blockchain integrity validation failed.",
            evidence_id=evidence.evidence_id,
            user_id=current_user.id,
            ip_address=ip_address,
            commit=True,
        )
        raise

    unix_ts = int(datetime.fromisoformat(block.timestamp).timestamp())
    tx_record = BlockchainTransaction(
        evidence_id=evidence.evidence_id,
        transaction_hash=block.current_hash,
        block_number=block.block_index,
        contract_address=None,
        uploader_wallet=None,
        evidence_hash=evidence.sha256_hash,
        status=BlockchainTxStatus.CONFIRMED.value,
        gas_used=0,
        network_url=SIMULATION_NETWORK_TYPE,
        blockchain_timestamp=unix_ts,
        error_message=None,
    )
    db.add(tx_record)

    evidence.status = EvidenceStatus.REGISTERED.value
    record_custody_event(
        db,
        CustodyAction.BLOCKCHAIN_REGISTERED,
        f"SHA-256 hash appended to simulated blockchain block #{block.block_index} "
        f"(block_hash={block.current_hash}, prev_hash={block.previous_hash}).",
        evidence_id=evidence.evidence_id,
        user_id=current_user.id,
        transaction_hash=block.current_hash,
        ip_address=ip_address,
    )

    db.commit()
    db.refresh(block)
    db.refresh(tx_record)
    db.refresh(evidence)

    return {
        "evidence_id": block.evidence_id,
        "evidence_hash": block.evidence_hash,
        "transaction_hash": block.current_hash,
        "block_number": block.block_index,
        "block_index": block.block_index,
        "previous_hash": block.previous_hash,
        "current_hash": block.current_hash,
        "timestamp": block.timestamp,
        "status": tx_record.status,
        "gas_used": 0,
        "uploader_wallet": None,
        "contract_address": None,
        "blockchain_timestamp": unix_ts,
        "message": (
            f"Evidence hash registered in simulated blockchain block #{block.block_index} "
            "(centralized SQLite simulation)."
        ),
    }


def get_blockchain_record(db: Session, evidence_id: str) -> dict[str, Any]:
    """Fetch the registered block record for an evidence ID from SQLite."""
    block = get_evidence_block(db, evidence_id)
    if block is None:
        return {
            "evidence_id": (evidence_id or "").strip().upper(),
            "exists_on_chain": False,
            "block_index": None,
            "sha256_hash": None,
            "previous_hash": None,
            "current_hash": None,
            "timestamp": None,
            "timestamp_iso": None,
            "uploader_wallet": None,
            "contract_address": None,
        }
    return {
        "evidence_id": block.evidence_id,
        "exists_on_chain": True,
        "block_index": block.block_index,
        "sha256_hash": block.evidence_hash,
        "previous_hash": block.previous_hash,
        "current_hash": block.current_hash,
        "timestamp": block.timestamp,
        "timestamp_iso": block.timestamp,
        "uploader_wallet": None,
        "contract_address": None,
    }


def get_blockchain_status(db: Session) -> dict[str, Any]:
    return get_chain_status(db)


def validate_blockchain(db: Session) -> dict[str, Any]:
    return validate_chain(db)


def get_chain_blocks_for_user(
    db: Session,
    *,
    is_admin: bool,
    authorized_evidence_ids: set[str],
) -> dict[str, Any]:
    """Return full blockchain links while redacting unauthorized users' evidence metadata."""
    blocks = get_all_blocks(db)
    validation = validate_chain(db)
    serialized: list[dict[str, Any]] = []

    for block in blocks:
        item = serialize_block(block)
        is_genesis = block.evidence_id == GENESIS_EVIDENCE_ID
        if is_admin or is_genesis or block.evidence_id in authorized_evidence_ids:
            item["redacted"] = False
        else:
            item["evidence_id"] = "REDACTED"
            item["evidence_hash"] = "REDACTED"
            item["redacted"] = True
        serialized.append(item)

    return {
        "total_blocks": len(serialized),
        "is_valid": validation["is_valid"],
        "storage_backend": "sqlite",
        "network_type": SIMULATION_NETWORK_TYPE,
        "blocks": serialized,
        "notice": SIMULATION_NOTICE,
    }


def get_transaction_status(db: Session, transaction_hash: str) -> dict[str, Any]:
    """Look up a block by its SHA-256 block hash in the simulated SQLite blockchain."""
    block = get_block_by_hash(db, transaction_hash)
    db_record = (
        db.query(BlockchainTransaction)
        .filter(BlockchainTransaction.transaction_hash == transaction_hash.strip().lower())
        .first()
    )

    if block is None:
        return {
            "transaction_hash": transaction_hash.strip(),
            "status": "NOT_FOUND",
            "block_number": None,
            "previous_hash": None,
            "evidence_id": None,
            "evidence_hash": None,
            "timestamp": None,
            "confirmations": None,
            "database_record": db_record,
            "message": "Block/transaction hash was not found in the simulated SQLite blockchain.",
        }

    latest = get_latest_block(db)
    confirmations = (latest.block_index - block.block_index + 1) if latest else 1
    return {
        "transaction_hash": block.current_hash,
        "status": "CONFIRMED",
        "block_number": block.block_index,
        "previous_hash": block.previous_hash,
        "evidence_id": block.evidence_id,
        "evidence_hash": block.evidence_hash,
        "timestamp": block.timestamp,
        "confirmations": max(confirmations, 1),
        "database_record": db_record,
        "message": (
            f"Block #{block.block_index} found in simulated SQLite blockchain "
            f"with {max(confirmations, 1)} block confirmation(s)."
        ),
    }
