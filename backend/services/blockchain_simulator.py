"""Centralized, tamper-evident Python blockchain simulation persisted in SQLite.

IMPORTANT DISCLOSURE:
- This module implements a centralized, SQLite-backed blockchain SIMULATION
  for academic demonstration and tamper-evident integrity checking.
- It is NOT a decentralized Ethereum blockchain and does NOT include peer-to-peer
  networking, distributed consensus, mining, smart contracts, or external nodes.
- Anyone with direct write access to the SQLite file could rewrite the entire
  chain from scratch; however, unauthorized edits to individual blocks, hashes,
  timestamps, evidence IDs, or links are reliably detected by `validate_chain()`.
"""

from __future__ import annotations

import json
from datetime import datetime, timezone
from typing import Any

from sqlalchemy.orm import Session

from forensic import get_logger
from models import BlockchainBlock
from services.hash_service import (
    calculate_sha256_bytes,
    constant_time_compare_hashes,
    is_valid_sha256,
    normalize_hash,
)

logger = get_logger("evidence.blockchain_simulator")

GENESIS_BLOCK_INDEX = 0
GENESIS_EVIDENCE_ID = "GENESIS"
GENESIS_EVIDENCE_HASH = "0" * 64
GENESIS_PREVIOUS_HASH = "0" * 64
SIMULATION_NETWORK_TYPE = "python_blockchain_simulation"
SIMULATION_NOTICE = (
    "Centralized, tamper-evident Python blockchain simulation persisted in SQLite. "
    "This is NOT a real decentralized Ethereum blockchain."
)


class BlockchainIntegrityError(RuntimeError):
    """Raised when the persisted blockchain fails integrity validation."""


def calculate_block_hash(
    *,
    block_index: int,
    timestamp: str,
    evidence_id: str,
    evidence_hash: str,
    previous_hash: str,
) -> str:
    """Compute the deterministic SHA-256 hash of a block's canonical fields."""
    payload = {
        "block_index": int(block_index),
        "timestamp": str(timestamp),
        "evidence_id": str(evidence_id),
        "evidence_hash": normalize_hash(str(evidence_hash)),
        "previous_hash": normalize_hash(str(previous_hash)),
    }
    serialized = json.dumps(payload, sort_keys=True, separators=(",", ":")).encode("utf-8")
    return calculate_sha256_bytes(serialized)


def _utc_timestamp_iso() -> str:
    return datetime.now(timezone.utc).isoformat()


def serialize_block(block: BlockchainBlock) -> dict[str, Any]:
    """Convert a BlockchainBlock ORM row into a JSON-serializable dict."""
    return {
        "block_index": block.block_index,
        "timestamp": block.timestamp,
        "evidence_id": block.evidence_id,
        "evidence_hash": block.evidence_hash,
        "previous_hash": block.previous_hash,
        "current_hash": block.current_hash,
    }


def ensure_genesis_block(db: Session) -> BlockchainBlock:
    """Create and persist the genesis block (index 0) if it does not yet exist."""
    genesis = (
        db.query(BlockchainBlock)
        .filter(BlockchainBlock.block_index == GENESIS_BLOCK_INDEX)
        .first()
    )
    if genesis is not None:
        return genesis

    timestamp = _utc_timestamp_iso()
    genesis_hash = calculate_block_hash(
        block_index=GENESIS_BLOCK_INDEX,
        timestamp=timestamp,
        evidence_id=GENESIS_EVIDENCE_ID,
        evidence_hash=GENESIS_EVIDENCE_HASH,
        previous_hash=GENESIS_PREVIOUS_HASH,
    )
    genesis = BlockchainBlock(
        block_index=GENESIS_BLOCK_INDEX,
        timestamp=timestamp,
        evidence_id=GENESIS_EVIDENCE_ID,
        evidence_hash=GENESIS_EVIDENCE_HASH,
        previous_hash=GENESIS_PREVIOUS_HASH,
        current_hash=genesis_hash,
    )
    db.add(genesis)
    db.commit()
    db.refresh(genesis)
    logger.info("Initialized simulated blockchain genesis block (hash=%s).", genesis_hash)
    return genesis


def get_all_blocks(db: Session) -> list[BlockchainBlock]:
    """Return all persisted blocks ordered sequentially by block_index."""
    return (
        db.query(BlockchainBlock)
        .order_by(BlockchainBlock.block_index.asc())
        .all()
    )


def get_latest_block(db: Session) -> BlockchainBlock | None:
    """Return the block with the highest block_index, or None if chain is empty."""
    return (
        db.query(BlockchainBlock)
        .order_by(BlockchainBlock.block_index.desc())
        .first()
    )


def get_evidence_block(db: Session, evidence_id: str) -> BlockchainBlock | None:
    """Retrieve the persisted blockchain block for a specific evidence ID."""
    normalized_id = (evidence_id or "").strip().upper()
    if not normalized_id or normalized_id == GENESIS_EVIDENCE_ID:
        return None
    return (
        db.query(BlockchainBlock)
        .filter(BlockchainBlock.evidence_id == normalized_id)
        .first()
    )


def get_block_by_hash(db: Session, block_hash: str) -> BlockchainBlock | None:
    """Retrieve a persisted blockchain block by its SHA-256 current_hash."""
    normalized = normalize_hash(block_hash or "")
    if not is_valid_sha256(normalized):
        raise ValueError(
            "Invalid block/transaction hash format. Expected 64 hexadecimal characters (optional 0x prefix)."
        )
    return (
        db.query(BlockchainBlock)
        .filter(BlockchainBlock.current_hash == normalized)
        .first()
    )


def validate_chain(db: Session) -> dict[str, Any]:
    """Validate genesis block, sequential indices, hash links, and every block's SHA-256."""
    now = datetime.now(timezone.utc)
    blocks = get_all_blocks(db)
    errors: list[dict[str, Any]] = []
    genesis_present = False

    if not blocks:
        errors.append(
            {
                "block_index": None,
                "type": "EMPTY_CHAIN",
                "message": "Blockchain contains no blocks (genesis block missing).",
            }
        )
        return {
            "is_valid": False,
            "total_blocks": 0,
            "checked_blocks": 0,
            "genesis_present": False,
            "corrupted_block_index": None,
            "errors": errors,
            "validated_at": now,
            "notice": SIMULATION_NOTICE,
        }

    previous_block: BlockchainBlock | None = None

    for expected_index, block in enumerate(blocks):
        if expected_index == 0:
            if block.block_index == GENESIS_BLOCK_INDEX:
                genesis_present = True
            else:
                errors.append(
                    {
                        "block_index": block.block_index,
                        "type": "MISSING_GENESIS",
                        "message": f"Expected genesis block index 0, found {block.block_index}.",
                    }
                )
            if block.evidence_id != GENESIS_EVIDENCE_ID:
                errors.append(
                    {
                        "block_index": block.block_index,
                        "type": "INVALID_GENESIS",
                        "message": (
                            f"Genesis block evidence_id must be '{GENESIS_EVIDENCE_ID}', "
                            f"found '{block.evidence_id}'."
                        ),
                    }
                )
            if normalize_hash(block.previous_hash) != GENESIS_PREVIOUS_HASH:
                errors.append(
                    {
                        "block_index": block.block_index,
                        "type": "INVALID_GENESIS_PREVIOUS_HASH",
                        "message": "Genesis block previous_hash does not equal 64 zero characters.",
                    }
                )
        else:
            if block.block_index != expected_index:
                errors.append(
                    {
                        "block_index": block.block_index,
                        "type": "INVALID_BLOCK_INDEX",
                        "message": (
                            f"Expected sequential block_index {expected_index}, "
                            f"found {block.block_index}."
                        ),
                    }
                )
            if previous_block is not None and normalize_hash(block.previous_hash) != normalize_hash(
                previous_block.current_hash
            ):
                errors.append(
                    {
                        "block_index": block.block_index,
                        "type": "BROKEN_PREVIOUS_HASH_LINK",
                        "message": (
                            f"Block {block.block_index} previous_hash does not match "
                            f"block {previous_block.block_index} current_hash."
                        ),
                    }
                )

        recomputed_hash = calculate_block_hash(
            block_index=block.block_index,
            timestamp=block.timestamp,
            evidence_id=block.evidence_id,
            evidence_hash=block.evidence_hash,
            previous_hash=block.previous_hash,
        )
        if not constant_time_compare_hashes(block.current_hash, recomputed_hash):
            errors.append(
                {
                    "block_index": block.block_index,
                    "type": "INVALID_BLOCK_HASH",
                    "message": (
                        f"Block {block.block_index} stored current_hash does not match "
                        "recomputed SHA-256 hash of block contents (block was modified)."
                    ),
                }
            )

        previous_block = block

    corrupted_index = next(
        (err["block_index"] for err in errors if err.get("block_index") is not None),
        None,
    )

    return {
        "is_valid": len(errors) == 0,
        "total_blocks": len(blocks),
        "checked_blocks": len(blocks),
        "genesis_present": genesis_present,
        "corrupted_block_index": corrupted_index,
        "errors": errors,
        "validated_at": now,
        "notice": SIMULATION_NOTICE,
    }


def add_evidence_block(
    db: Session,
    *,
    evidence_id: str,
    evidence_hash: str,
    commit: bool = True,
) -> BlockchainBlock:
    """Append a new evidence registration block to the persisted SQLite chain."""
    normalized_id = (evidence_id or "").strip().upper()
    if not normalized_id or normalized_id == GENESIS_EVIDENCE_ID:
        raise ValueError("Invalid evidence ID for blockchain registration.")

    normalized_hash = normalize_hash(evidence_hash or "")
    if not is_valid_sha256(normalized_hash):
        raise ValueError("evidence_hash must be a valid 64-character SHA-256 hex digest.")

    # Ensure genesis exists on a fresh database
    existing_blocks = get_all_blocks(db)
    if not existing_blocks:
        ensure_genesis_block(db)

    # Refuse to append to an already tampered chain
    validation = validate_chain(db)
    if not validation["is_valid"]:
        raise BlockchainIntegrityError(
            "Cannot append new block: existing blockchain failed integrity validation. "
            f"Errors: {validation['errors']}"
        )

    existing_record = get_evidence_block(db, normalized_id)
    if existing_record is not None:
        raise ValueError(
            f"Evidence '{normalized_id}' is already registered in block #{existing_record.block_index}."
        )

    latest = get_latest_block(db)
    assert latest is not None  # guaranteed after genesis check

    new_index = latest.block_index + 1
    timestamp = _utc_timestamp_iso()
    previous_hash = latest.current_hash
    current_hash = calculate_block_hash(
        block_index=new_index,
        timestamp=timestamp,
        evidence_id=normalized_id,
        evidence_hash=normalized_hash,
        previous_hash=previous_hash,
    )

    block = BlockchainBlock(
        block_index=new_index,
        timestamp=timestamp,
        evidence_id=normalized_id,
        evidence_hash=normalized_hash,
        previous_hash=previous_hash,
        current_hash=current_hash,
    )
    db.add(block)
    if commit:
        db.commit()
        db.refresh(block)
    else:
        db.flush()

    logger.info(
        "Appended simulated blockchain block #%d for %s (hash=%s).",
        block.block_index,
        block.evidence_id,
        block.current_hash,
    )
    return block


def verify_evidence_hash(
    db: Session,
    *,
    evidence_id: str,
    submitted_hash: str,
) -> dict[str, Any]:
    """Compare a submitted SHA-256 hash against the registered blockchain block."""
    normalized_id = (evidence_id or "").strip().upper()
    normalized_submitted = normalize_hash(submitted_hash or "")
    if not is_valid_sha256(normalized_submitted):
        raise ValueError("submitted_hash must be a valid 64-character SHA-256 hex digest.")

    block = get_evidence_block(db, normalized_id)
    if block is None:
        return {
            "evidence_id": normalized_id,
            "exists_on_chain": False,
            "matched": False,
            "block_index": None,
            "block_hash": None,
            "previous_hash": None,
            "stored_hash": None,
            "submitted_hash": normalized_submitted,
            "timestamp": None,
            "block_integrity_valid": None,
            "chain_valid": validate_chain(db)["is_valid"],
        }

    recomputed_block_hash = calculate_block_hash(
        block_index=block.block_index,
        timestamp=block.timestamp,
        evidence_id=block.evidence_id,
        evidence_hash=block.evidence_hash,
        previous_hash=block.previous_hash,
    )
    block_integrity_valid = constant_time_compare_hashes(block.current_hash, recomputed_block_hash)
    chain_validation = validate_chain(db)
    hashes_match = constant_time_compare_hashes(block.evidence_hash, normalized_submitted)

    return {
        "evidence_id": block.evidence_id,
        "exists_on_chain": True,
        "matched": hashes_match and block_integrity_valid and chain_validation["is_valid"],
        "hashes_match": hashes_match,
        "block_index": block.block_index,
        "block_hash": block.current_hash,
        "previous_hash": block.previous_hash,
        "stored_hash": block.evidence_hash,
        "submitted_hash": normalized_submitted,
        "timestamp": block.timestamp,
        "block_integrity_valid": block_integrity_valid,
        "chain_valid": chain_validation["is_valid"],
    }


def get_chain_status(db: Session) -> dict[str, Any]:
    """Return status summary of the persisted Python blockchain simulation."""
    blocks = get_all_blocks(db)
    validation = validate_chain(db) if blocks else {
        "is_valid": False,
        "total_blocks": 0,
        "genesis_present": False,
        "errors": [{"type": "EMPTY_CHAIN", "message": "Genesis block not yet initialized."}],
    }
    latest = blocks[-1] if blocks else None
    evidence_blocks_count = sum(1 for b in blocks if b.evidence_id != GENESIS_EVIDENCE_ID)

    return {
        "connected": True,
        "storage_backend": "sqlite",
        "network_type": SIMULATION_NETWORK_TYPE,
        "is_decentralized": False,
        "genesis_present": validation["genesis_present"],
        "is_valid": validation["is_valid"],
        "total_blocks": len(blocks),
        "evidence_records": evidence_blocks_count,
        "latest_block": latest.block_index if latest else None,
        "latest_block_hash": latest.current_hash if latest else None,
        "latest_block_timestamp": latest.timestamp if latest else None,
        "validation_errors": len(validation["errors"]),
        "notice": SIMULATION_NOTICE,
    }
