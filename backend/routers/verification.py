"""Blockchain-authoritative evidence verification routes."""

from __future__ import annotations

from fastapi import APIRouter, Depends, File, HTTPException, Query, Request, UploadFile, status
from sqlalchemy.orm import Session

from auth import ensure_evidence_access, get_current_user
from config import get_settings
from database import get_db
from evidence_service import get_evidence_or_404, verify_evidence_against_blockchain
from models import Evidence, User, VerificationHistory
from schemas import (
    VerificationHistoryItem,
    VerificationHistoryResponse,
    VerificationResponse,
)

router = APIRouter(prefix="/api/verification", tags=["Verification"])


def _client_ip(request: Request) -> str | None:
    return request.client.host if request.client else None


@router.post(
    "/verify/{evidence_id}",
    response_model=VerificationResponse,
    summary="Verify a newly uploaded copy of evidence against the blockchain hash",
)
async def verify_uploaded_evidence(
    evidence_id: str,
    request: Request,
    file: UploadFile = File(...),
    current_user: User = Depends(get_current_user),
    db: Session = Depends(get_db),
) -> VerificationResponse:
    # Enforce authorization only if the evidence exists in the database
    normalized_lookup = evidence_id.strip().upper()
    existing = (
        db.query(Evidence)
        .filter(Evidence.evidence_id == normalized_lookup, Evidence.is_deleted.is_(False))
        .first()
    )
    if existing is not None:
        ensure_evidence_access(current_user, existing)

    settings = get_settings()
    max_bytes = settings.max_upload_size_bytes
    file_bytes = await file.read(max_bytes + 1)
    if len(file_bytes) > max_bytes:
        raise HTTPException(
            status_code=status.HTTP_413_REQUEST_ENTITY_TOO_LARGE,
            detail=f"Verification file exceeds maximum allowed size of {settings.MAX_UPLOAD_SIZE_MB} MB.",
        )

    result = verify_evidence_against_blockchain(
        db,
        evidence_id=evidence_id,
        verifier=current_user,
        verification_type="UPLOADED_COPY",
        submitted_bytes=file_bytes,
        submitted_filename=file.filename,
        ip_address=_client_ip(request),
    )
    return VerificationResponse(**result)


@router.post(
    "/verify-original/{evidence_id}",
    response_model=VerificationResponse,
    summary="Verify the securely stored original evidence file against the blockchain hash",
)
def verify_stored_original(
    evidence_id: str,
    request: Request,
    current_user: User = Depends(get_current_user),
    db: Session = Depends(get_db),
) -> VerificationResponse:
    evidence = get_evidence_or_404(db, evidence_id)
    ensure_evidence_access(current_user, evidence)

    result = verify_evidence_against_blockchain(
        db,
        evidence_id=evidence.evidence_id,
        verifier=current_user,
        verification_type="STORED_ORIGINAL",
        ip_address=_client_ip(request),
    )
    return VerificationResponse(**result)


@router.get(
    "/history/{evidence_id}",
    response_model=VerificationHistoryResponse,
    summary="Retrieve paginated verification history for an evidence item",
)
def get_verification_history(
    evidence_id: str,
    skip: int = Query(default=0, ge=0),
    limit: int = Query(default=100, ge=1, le=200),
    current_user: User = Depends(get_current_user),
    db: Session = Depends(get_db),
) -> VerificationHistoryResponse:
    evidence = get_evidence_or_404(db, evidence_id)
    ensure_evidence_access(current_user, evidence)

    base_query = db.query(VerificationHistory).filter(
        VerificationHistory.evidence_id == evidence.evidence_id
    )
    total = base_query.count()
    rows = (
        base_query.order_by(
            VerificationHistory.verified_at.desc(),
            VerificationHistory.id.desc(),
        )
        .offset(skip)
        .limit(limit)
        .all()
    )
    items: list[VerificationHistoryItem] = []
    for row in rows:
        item_data = VerificationHistoryItem.model_validate(row).model_dump()
        if row.verified_by is not None:
            item_data["verified_by_username"] = row.verified_by.username
            item_data["verified_by_full_name"] = row.verified_by.full_name
        items.append(VerificationHistoryItem(**item_data))

    return VerificationHistoryResponse(
        evidence_id=evidence.evidence_id,
        total=total,
        skip=skip,
        limit=limit,
        items=items,
    )
