"""Simulated blockchain status, registration, record lookup, and chain validation routes.

NOTE: This backend uses a centralized, tamper-evident Python blockchain
simulation persisted in SQLite (`blockchain_blocks`). It is NOT a real
decentralized Ethereum blockchain.
"""

from __future__ import annotations

from fastapi import APIRouter, Depends, HTTPException, Request, status
from sqlalchemy import or_
from sqlalchemy.orm import Session

from auth import ensure_evidence_access, get_current_user
from database import get_db
from evidence_service import get_evidence_or_404
from forensic import validate_evidence_id_format
from models import Evidence, User, UserRole
from schemas import (
    BlockchainChainResponse,
    BlockchainRecordResponse,
    BlockchainRegisterResponse,
    BlockchainStatusResponse,
    BlockchainValidationResponse,
    TransactionLookupResponse,
)
from services.blockchain_service import (
    get_blockchain_record,
    get_blockchain_status,
    get_chain_blocks_for_user,
    get_transaction_status,
    register_evidence_on_chain,
    validate_blockchain,
)
from services.blockchain_simulator import BlockchainIntegrityError, GENESIS_EVIDENCE_ID

router = APIRouter(prefix="/api/blockchain", tags=["Blockchain Simulation"])


def _client_ip(request: Request) -> str | None:
    return request.client.host if request.client else None


@router.get(
    "/status",
    response_model=BlockchainStatusResponse,
    summary="Get status of the SQLite-persisted Python blockchain simulation",
)
def blockchain_status(db: Session = Depends(get_db)) -> BlockchainStatusResponse:
    return BlockchainStatusResponse(**get_blockchain_status(db))


@router.get(
    "/validate",
    response_model=BlockchainValidationResponse,
    summary="Validate every block hash, index, genesis block, and previous-hash link",
)
def validate_chain_endpoint(db: Session = Depends(get_db)) -> BlockchainValidationResponse:
    return BlockchainValidationResponse(**validate_blockchain(db))


@router.get(
    "/chain",
    response_model=BlockchainChainResponse,
    summary="Retrieve all persisted blocks (unauthorized evidence metadata is redacted)",
)
def read_full_chain(
    current_user: User = Depends(get_current_user),
    db: Session = Depends(get_db),
) -> BlockchainChainResponse:
    is_admin = current_user.role == UserRole.ADMINISTRATOR.value
    authorized_ids: set[str] = set()
    if not is_admin:
        rows = (
            db.query(Evidence.evidence_id)
            .filter(
                or_(
                    Evidence.uploader_id == current_user.id,
                    Evidence.current_custodian_id == current_user.id,
                )
            )
            .all()
        )
        authorized_ids = {row[0] for row in rows}
    data = get_chain_blocks_for_user(
        db,
        is_admin=is_admin,
        authorized_evidence_ids=authorized_ids,
    )
    return BlockchainChainResponse(**data)


@router.post(
    "/register/{evidence_id}",
    response_model=BlockchainRegisterResponse,
    summary="Register an uploaded evidence item's SHA-256 hash in the simulated blockchain",
)
def register_evidence(
    evidence_id: str,
    request: Request,
    current_user: User = Depends(get_current_user),
    db: Session = Depends(get_db),
) -> BlockchainRegisterResponse:
    evidence = get_evidence_or_404(db, evidence_id)
    ensure_evidence_access(current_user, evidence)

    try:
        result = register_evidence_on_chain(
            db,
            evidence=evidence,
            current_user=current_user,
            ip_address=_client_ip(request),
        )
    except ValueError as exc:
        raise HTTPException(
            status_code=status.HTTP_409_CONFLICT,
            detail=str(exc),
        ) from exc
    except BlockchainIntegrityError as exc:
        raise HTTPException(
            status_code=status.HTTP_409_CONFLICT,
            detail=str(exc),
        ) from exc

    return BlockchainRegisterResponse(**result)


@router.get(
    "/record/{evidence_id}",
    response_model=BlockchainRecordResponse,
    summary="Retrieve the registered blockchain simulation record for an evidence ID",
)
def read_blockchain_record(
    evidence_id: str,
    current_user: User = Depends(get_current_user),
    db: Session = Depends(get_db),
) -> BlockchainRecordResponse:
    try:
        normalized_id = validate_evidence_id_format(evidence_id)
    except ValueError as exc:
        raise HTTPException(status_code=status.HTTP_400_BAD_REQUEST, detail=str(exc)) from exc

    db_evidence = db.query(Evidence).filter(Evidence.evidence_id == normalized_id).first()
    if db_evidence is not None:
        ensure_evidence_access(current_user, db_evidence)

    record = get_blockchain_record(db, normalized_id)
    return BlockchainRecordResponse(**record)


@router.get(
    "/transaction/{transaction_hash}",
    response_model=TransactionLookupResponse,
    summary="Inspect a simulated blockchain block by its SHA-256 block hash",
)
def read_transaction(
    transaction_hash: str,
    current_user: User = Depends(get_current_user),
    db: Session = Depends(get_db),
) -> TransactionLookupResponse:
    try:
        tx_info = get_transaction_status(db, transaction_hash)
    except ValueError as exc:
        raise HTTPException(status_code=status.HTTP_400_BAD_REQUEST, detail=str(exc)) from exc

    evidence_id = tx_info.get("evidence_id")
    if evidence_id and evidence_id != GENESIS_EVIDENCE_ID:
        evidence = get_evidence_or_404(db, evidence_id, include_deleted=True)
        ensure_evidence_access(current_user, evidence)

    return TransactionLookupResponse(**tx_info)
