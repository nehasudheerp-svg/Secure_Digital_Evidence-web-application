"""Evidence upload, listing, inspection, download, transfer, and soft-delete routes."""

from __future__ import annotations

from datetime import datetime, time, timezone
from typing import Literal

from fastapi import APIRouter, Depends, File, Form, HTTPException, Query, Request, UploadFile, status
from fastapi.responses import FileResponse, Response
from sqlalchemy import or_
from sqlalchemy.orm import Session

from auth import (
    ensure_case_access,
    ensure_evidence_access,
    ensure_evidence_delete_permission,
    get_current_user,
)
from config import get_settings
from database import get_db
from evidence_service import (
    get_evidence_or_404,
    get_stored_file_path,
    read_evidence_bytes,
    save_uploaded_evidence,
    soft_delete_evidence,
    transfer_evidence_custody,
)
from forensic import record_custody_event
from models import (
    BlockchainBlock,
    BlockchainTransaction,
    BlockchainTxStatus,
    Case,
    CaseMember,
    ChainOfCustody,
    CustodyAction,
    Evidence,
    EvidenceCategory,
    EvidenceStatus,
    User,
    UserRole,
    VerificationHistory,
)
from schemas import (
    ChainOfCustodyItem,
    ChainOfCustodyListResponse,
    DashboardActivityItem,
    EvidenceDashboardResponse,
    EvidenceDeleteResponse,
    EvidenceDetailResponse,
    EvidenceFragmentInfo,
    EvidenceListResponse,
    EvidenceResponse,
    EvidenceTransferRequest,
    EvidenceTransferResponse,
)
from services.fragment_service import FragmentIntegrityError

router = APIRouter(prefix="/api/evidence", tags=["Evidence"])


def _client_ip(request: Request) -> str | None:
    return request.client.host if request.client else None


@router.post(
    "/upload",
    response_model=EvidenceResponse,
    status_code=status.HTTP_201_CREATED,
    summary="Upload and securely preserve a digital evidence file (1 MB fragments)",
)
async def upload_evidence(
    request: Request,
    file: UploadFile = File(...),
    description: str | None = Form(default=None),
    case_number: str | None = Form(default=None),
    case_id: str | None = Form(default=None),
    category: str | None = Form(default=None),
    current_user: User = Depends(get_current_user),
    db: Session = Depends(get_db),
) -> Evidence:
    resolved_case_id: str | None = None
    resolved_case_number: str | None = case_number
    if case_id and case_id.strip():
        cleaned_case_id = case_id.strip().upper()
        case_obj = db.query(Case).filter(Case.case_id == cleaned_case_id).first()
        if case_obj is None:
            raise HTTPException(
                status_code=status.HTTP_404_NOT_FOUND,
                detail=f"Case '{cleaned_case_id}' not found.",
            )
        ensure_case_access(current_user, case_obj)
        resolved_case_id = case_obj.case_id
        resolved_case_number = resolved_case_number or case_obj.case_id

    settings = get_settings()
    max_bytes = settings.max_upload_size_bytes

    # Read up to max_bytes + 1 so oversized payloads fail safely without unbounded RAM use
    file_bytes = await file.read(max_bytes + 1)
    if len(file_bytes) > max_bytes:
        record_custody_event(
            db,
            CustodyAction.EVIDENCE_UPLOAD_FAILED,
            f"Rejected oversized upload '{file.filename or 'unknown'}' (> {settings.MAX_UPLOAD_SIZE_MB} MB).",
            evidence_id=None,
            user_id=current_user.id,
            ip_address=_client_ip(request),
            commit=True,
        )
        raise HTTPException(
            status_code=status.HTTP_413_REQUEST_ENTITY_TOO_LARGE,
            detail=f"File exceeds maximum allowed size of {settings.MAX_UPLOAD_SIZE_MB} MB.",
        )

    evidence = save_uploaded_evidence(
        db,
        original_filename=file.filename,
        content_type=file.content_type,
        file_bytes=file_bytes,
        uploader=current_user,
        description=description,
        case_number=resolved_case_number,
        case_id=resolved_case_id,
        category=category,
        ip_address=_client_ip(request),
    )
    return evidence


def _accessible_evidence_query(db: Session, current_user: User, *, include_deleted: bool = False):
    query = db.query(Evidence)
    if current_user.role != UserRole.ADMINISTRATOR.value:
        member_case_ids = (
            db.query(CaseMember.case_id)
            .filter(CaseMember.user_id == current_user.id)
            .subquery()
        )
        query = query.filter(
            or_(
                Evidence.uploader_id == current_user.id,
                Evidence.current_custodian_id == current_user.id,
                Evidence.case_id.in_(member_case_ids),
            )
        )
        query = query.filter(Evidence.is_deleted.is_(False))
    elif not include_deleted:
        query = query.filter(Evidence.is_deleted.is_(False))
    return query


@router.get(
    "/dashboard",
    response_model=EvidenceDashboardResponse,
    summary="Get real evidence statistics, distributions, recent uploads, and activity",
)
def get_evidence_dashboard(
    current_user: User = Depends(get_current_user),
    db: Session = Depends(get_db),
) -> EvidenceDashboardResponse:
    items = (
        _accessible_evidence_query(db, current_user, include_deleted=False)
        .order_by(Evidence.upload_date.desc())
        .all()
    )
    accessible_ids = [item.evidence_id for item in items]

    registered_ids: set[str] = set()
    if accessible_ids:
        rows = (
            db.query(BlockchainBlock.evidence_id)
            .filter(BlockchainBlock.evidence_id.in_(accessible_ids))
            .all()
        )
        registered_ids = {row[0] for row in rows}

    status_dist = {
        EvidenceStatus.UPLOADED.value: 0,
        EvidenceStatus.REGISTERED.value: 0,
        EvidenceStatus.VERIFIED.value: 0,
        EvidenceStatus.TAMPERED.value: 0,
    }
    category_dist = {member.value: 0 for member in EvidenceCategory}

    pending_blockchain = 0
    for item in items:
        if item.status in status_dist:
            status_dist[item.status] += 1
        cat = item.category if item.category in category_dist else EvidenceCategory.OTHER.value
        category_dist[cat] += 1
        if item.evidence_id not in registered_ids:
            pending_blockchain += 1

    recent_activity_rows: list[ChainOfCustody] = []
    if accessible_ids or current_user.role == UserRole.ADMINISTRATOR.value:
        activity_query = db.query(ChainOfCustody)
        if current_user.role != UserRole.ADMINISTRATOR.value:
            activity_query = activity_query.filter(
                or_(
                    ChainOfCustody.evidence_id.in_(accessible_ids),
                    (ChainOfCustody.evidence_id.is_(None)) & (ChainOfCustody.user_id == current_user.id),
                )
            )
        recent_activity_rows = (
            activity_query.order_by(ChainOfCustody.timestamp.desc(), ChainOfCustody.id.desc())
            .limit(10)
            .all()
        )

    deleted_count = 0
    if current_user.role == UserRole.ADMINISTRATOR.value:
        deleted_count = (
            db.query(Evidence).filter(Evidence.is_deleted.is_(True)).count()
        )

    return EvidenceDashboardResponse(
        total_evidence=len(items),
        verified_evidence=status_dist[EvidenceStatus.VERIFIED.value],
        pending_blockchain=pending_blockchain,
        registered_evidence=status_dist[EvidenceStatus.REGISTERED.value],
        tampered_evidence=status_dist[EvidenceStatus.TAMPERED.value],
        deleted_evidence=deleted_count,
        status_distribution=status_dist,
        category_distribution=category_dist,
        recent_uploads=[EvidenceResponse.model_validate(item) for item in items[:5]],
        recent_activity=[DashboardActivityItem.model_validate(row) for row in recent_activity_rows],
    )


@router.get(
    "/",
    response_model=EvidenceListResponse,
    summary="List evidence records accessible to the authenticated user",
)
def list_evidence(
    skip: int = Query(default=0, ge=0),
    limit: int = Query(default=50, ge=1, le=200),
    status_filter: str | None = Query(default=None, alias="status"),
    category: str | None = Query(default=None),
    search: str | None = Query(default=None, description="Search by evidence ID, filename, or case number"),
    case_number: str | None = Query(default=None),
    date_from: str | None = Query(default=None, description="Filter upload date >= YYYY-MM-DD"),
    date_to: str | None = Query(default=None, description="Filter upload date <= YYYY-MM-DD"),
    sort_by: Literal["upload_date", "original_filename"] = Query(default="upload_date"),
    sort_order: Literal["asc", "desc"] = Query(default="desc"),
    include_deleted: bool = Query(default=False),
    deleted_only: bool = Query(default=False),
    current_user: User = Depends(get_current_user),
    db: Session = Depends(get_db),
) -> EvidenceListResponse:
    effective_include_deleted = include_deleted or deleted_only
    query = _accessible_evidence_query(db, current_user, include_deleted=effective_include_deleted)

    if deleted_only:
        if current_user.role != UserRole.ADMINISTRATOR.value:
            raise HTTPException(
                status_code=status.HTTP_403_FORBIDDEN,
                detail="Only administrators can list soft-deleted evidence records.",
            )
        query = query.filter(Evidence.is_deleted.is_(True))

    if status_filter:
        query = query.filter(Evidence.status == status_filter.strip().upper())
    if category:
        cleaned_cat = category.strip().lower()
        valid_categories = {m.value for m in EvidenceCategory}
        if cleaned_cat not in valid_categories:
            raise HTTPException(
                status_code=status.HTTP_400_BAD_REQUEST,
                detail=f"Invalid category '{category}'. Allowed values: {', '.join(sorted(valid_categories))}.",
            )
        query = query.filter(Evidence.category == cleaned_cat)
    if case_number:
        query = query.filter(Evidence.case_number == case_number.strip())
    if date_from and date_from.strip():
        try:
            start_dt = datetime.combine(
                datetime.strptime(date_from.strip(), "%Y-%m-%d").date(),
                time.min,
                tzinfo=timezone.utc,
            )
            query = query.filter(Evidence.upload_date >= start_dt)
        except ValueError as exc:
            raise HTTPException(
                status_code=status.HTTP_400_BAD_REQUEST,
                detail="Invalid date_from format. Expected YYYY-MM-DD.",
            ) from exc
    if date_to and date_to.strip():
        try:
            end_dt = datetime.combine(
                datetime.strptime(date_to.strip(), "%Y-%m-%d").date(),
                time.max,
                tzinfo=timezone.utc,
            )
            query = query.filter(Evidence.upload_date <= end_dt)
        except ValueError as exc:
            raise HTTPException(
                status_code=status.HTTP_400_BAD_REQUEST,
                detail="Invalid date_to format. Expected YYYY-MM-DD.",
            ) from exc
    if search and search.strip():
        pattern = f"%{search.strip()}%"
        query = query.filter(
            or_(
                Evidence.evidence_id.ilike(pattern),
                Evidence.original_filename.ilike(pattern),
                Evidence.case_number.ilike(pattern),
            )
        )

    order_column = (
        Evidence.original_filename if sort_by == "original_filename" else Evidence.upload_date
    )
    order_expr = order_column.asc() if sort_order == "asc" else order_column.desc()

    total = query.count()
    items = (
        query.order_by(order_expr, Evidence.id.desc())
        .offset(skip)
        .limit(limit)
        .all()
    )
    # Resolve uploader & custodian usernames in one batched query
    user_ids = {
        uid
        for item in items
        for uid in (item.uploader_id, item.current_custodian_id)
        if uid is not None
    }
    user_map: dict[int, str] = {}
    if user_ids:
        for u in db.query(User.id, User.username).filter(User.id.in_(user_ids)).all():
            user_map[u.id] = u.username

    serialized: list[EvidenceResponse] = []
    for item in items:
        row = EvidenceResponse.model_validate(item)
        row.uploader_username = user_map.get(item.uploader_id)
        row.current_custodian_username = (
            user_map.get(item.current_custodian_id)
            if item.current_custodian_id is not None
            else None
        )
        serialized.append(row)

    return EvidenceListResponse(
        total=total,
        skip=skip,
        limit=limit,
        items=serialized,
    )


@router.get(
    "/{evidence_id}",
    response_model=EvidenceDetailResponse,
    summary="Retrieve metadata and status details for a specific evidence item",
)
def get_evidence_detail(
    evidence_id: str,
    request: Request,
    current_user: User = Depends(get_current_user),
    db: Session = Depends(get_db),
) -> EvidenceDetailResponse:
    is_admin = current_user.role == UserRole.ADMINISTRATOR.value
    evidence = get_evidence_or_404(db, evidence_id, include_deleted=is_admin)
    ensure_evidence_access(current_user, evidence)

    latest_tx = (
        db.query(BlockchainTransaction)
        .filter(
            BlockchainTransaction.evidence_id == evidence.evidence_id,
            BlockchainTransaction.status == BlockchainTxStatus.CONFIRMED.value,
        )
        .order_by(BlockchainTransaction.created_at.desc())
        .first()
    )
    latest_verification = (
        db.query(VerificationHistory)
        .filter(VerificationHistory.evidence_id == evidence.evidence_id)
        .order_by(VerificationHistory.verified_at.desc())
        .first()
    )

    record_custody_event(
        db,
        CustodyAction.EVIDENCE_ACCESSED,
        f"Evidence metadata accessed by '{current_user.username}'.",
        evidence_id=evidence.evidence_id,
        user_id=current_user.id,
        ip_address=_client_ip(request),
        commit=True,
    )

    base = EvidenceResponse.model_validate(evidence).model_dump()
    base["uploader_username"] = evidence.uploader.username if evidence.uploader else None
    base["current_custodian_username"] = (
        evidence.current_custodian.username if evidence.current_custodian else None
    )
    return EvidenceDetailResponse(
        **base,
        blockchain_registered=latest_tx is not None,
        latest_transaction_hash=latest_tx.transaction_hash if latest_tx else None,
        latest_block_number=latest_tx.block_number if latest_tx else None,
        latest_verification_result=latest_verification.result if latest_verification else None,
        fragments=[EvidenceFragmentInfo.model_validate(f) for f in evidence.fragments],
    )


@router.get(
    "/{evidence_id}/download",
    summary="Download the reassembled original evidence file (authorized)",
)
def download_evidence(
    evidence_id: str,
    request: Request,
    current_user: User = Depends(get_current_user),
    db: Session = Depends(get_db),
):
    evidence = get_evidence_or_404(db, evidence_id)
    ensure_evidence_access(current_user, evidence)

    if evidence.is_fragmented:
        try:
            file_bytes, _ = read_evidence_bytes(db, evidence)
        except FragmentIntegrityError as exc:
            raise HTTPException(
                status_code=status.HTTP_409_CONFLICT,
                detail=f"Evidence integrity failure during reassembly: {exc}",
            ) from exc

        record_custody_event(
            db,
            CustodyAction.EVIDENCE_ACCESSED,
            f"Original fragmented evidence file reassembled and downloaded by '{current_user.username}'.",
            evidence_id=evidence.evidence_id,
            user_id=current_user.id,
            ip_address=_client_ip(request),
            commit=True,
        )
        safe_download_name = evidence.original_filename.replace('"', "_")
        return Response(
            content=file_bytes,
            media_type=evidence.content_type or "application/octet-stream",
            headers={
                "Content-Disposition": f'attachment; filename="{safe_download_name}"',
            },
        )

    file_path = get_stored_file_path(evidence)
    if not file_path.is_file():
        raise HTTPException(
            status_code=status.HTTP_404_NOT_FOUND,
            detail="Stored evidence file could not be located on disk.",
        )

    record_custody_event(
        db,
        CustodyAction.EVIDENCE_ACCESSED,
        f"Original evidence file downloaded by '{current_user.username}'.",
        evidence_id=evidence.evidence_id,
        user_id=current_user.id,
        ip_address=_client_ip(request),
        commit=True,
    )
    return FileResponse(
        path=str(file_path),
        media_type=evidence.content_type or "application/octet-stream",
        filename=evidence.original_filename,
    )


@router.get(
    "/{evidence_id}/custody",
    response_model=ChainOfCustodyListResponse,
    summary="Retrieve chronological chain-of-custody audit trail for an evidence item",
)
def get_evidence_custody(
    evidence_id: str,
    current_user: User = Depends(get_current_user),
    db: Session = Depends(get_db),
) -> ChainOfCustodyListResponse:
    include_deleted = current_user.role == UserRole.ADMINISTRATOR.value
    evidence = get_evidence_or_404(db, evidence_id, include_deleted=include_deleted)
    ensure_evidence_access(current_user, evidence)

    rows = (
        db.query(ChainOfCustody)
        .filter(ChainOfCustody.evidence_id == evidence.evidence_id)
        .order_by(ChainOfCustody.timestamp.asc(), ChainOfCustody.id.asc())
        .all()
    )
    items: list[ChainOfCustodyItem] = []
    for row in rows:
        item_data = ChainOfCustodyItem.model_validate(row).model_dump()
        if row.user is not None:
            item_data["actor_username"] = row.user.username
            item_data["actor_full_name"] = row.user.full_name
        items.append(ChainOfCustodyItem(**item_data))

    return ChainOfCustodyListResponse(
        evidence_id=evidence.evidence_id,
        total=len(items),
        items=items,
    )


@router.post(
    "/{evidence_id}/transfer",
    response_model=EvidenceTransferResponse,
    summary="Transfer evidence custody to another registered user",
)
def transfer_evidence(
    evidence_id: str,
    payload: EvidenceTransferRequest,
    request: Request,
    current_user: User = Depends(get_current_user),
    db: Session = Depends(get_db),
) -> EvidenceTransferResponse:
    evidence = get_evidence_or_404(db, evidence_id)
    ensure_evidence_access(current_user, evidence)

    recipient = (
        db.query(User)
        .filter(User.username == payload.recipient_username.strip(), User.is_active.is_(True))
        .first()
    )
    if recipient is None:
        raise HTTPException(
            status_code=status.HTTP_404_NOT_FOUND,
            detail=f"Recipient user '{payload.recipient_username}' not found or inactive.",
        )
    if recipient.id == evidence.current_custodian_id:
        raise HTTPException(
            status_code=status.HTTP_400_BAD_REQUEST,
            detail="Evidence is already assigned to that custodian.",
        )

    previous_custodian_id = evidence.current_custodian_id
    previous_custodian_username = (
        evidence.current_custodian.username if evidence.current_custodian else None
    )

    updated = transfer_evidence_custody(
        db,
        evidence=evidence,
        sender=current_user,
        recipient=recipient,
        reason=payload.reason.strip(),
        ip_address=_client_ip(request),
    )

    base = EvidenceResponse.model_validate(updated).model_dump()
    base["uploader_username"] = updated.uploader.username if updated.uploader else None
    base["current_custodian_username"] = recipient.username
    return EvidenceTransferResponse(
        **base,
        previous_custodian_id=previous_custodian_id,
        previous_custodian_username=previous_custodian_username,
        transferred_at=datetime.now(timezone.utc),
    )


@router.delete(
    "/{evidence_id}",
    response_model=EvidenceDeleteResponse,
    summary="Soft-delete an evidence record while retaining the file and audit trail",
)
def delete_evidence(
    evidence_id: str,
    request: Request,
    current_user: User = Depends(get_current_user),
    db: Session = Depends(get_db),
) -> EvidenceDeleteResponse:
    evidence = get_evidence_or_404(db, evidence_id)
    ensure_evidence_delete_permission(current_user, evidence)

    deleted = soft_delete_evidence(
        db,
        evidence=evidence,
        actor=current_user,
        ip_address=_client_ip(request),
    )
    return EvidenceDeleteResponse(
        message="Evidence soft-deleted successfully. Original file and chain-of-custody records are preserved.",
        evidence_id=deleted.evidence_id,
        status=deleted.status,
        deleted_at=deleted.deleted_at,
    )
