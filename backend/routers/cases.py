"""Investigation case management routes: create, list, detail, team members, batch evidence upload."""

from __future__ import annotations

import json
from typing import Literal

from fastapi import APIRouter, Depends, File, Form, HTTPException, Query, Request, UploadFile, status
from sqlalchemy import or_
from sqlalchemy.orm import Session

from auth import ensure_case_access, ensure_case_lead_or_admin, get_current_user
from config import get_settings
from database import get_db
from evidence_service import save_uploaded_evidence
from forensic import generate_case_id, record_custody_event
from models import (
    BlockchainBlock,
    Case,
    CaseMember,
    CaseMemberRole,
    ChainOfCustody,
    CustodyAction,
    Evidence,
    EvidenceCategory,
    EvidenceStatus,
    User,
    UserRole,
)
from schemas import (
    CaseBatchUploadFileResult,
    CaseBatchUploadResponse,
    CaseCreateRequest,
    CaseDetailResponse,
    CaseLeadTransferRequest,
    CaseListResponse,
    CaseMemberAddRequest,
    CaseMemberResponse,
    CaseSummaryResponse,
    CaseUpdateRequest,
    DashboardActivityItem,
    EvidenceResponse,
)

router = APIRouter(prefix="/api/cases", tags=["Cases"])


def _client_ip(request: Request) -> str | None:
    return request.client.host if request.client else None


def _get_case_or_404(db: Session, case_id: str) -> Case:
    cleaned = (case_id or "").strip().upper()
    case = db.query(Case).filter(Case.case_id == cleaned).first()
    if case is None:
        raise HTTPException(
            status_code=status.HTTP_404_NOT_FOUND,
            detail=f"Case '{cleaned}' not found.",
        )
    return case


def _serialize_case_summary(db: Session, case: Case) -> CaseSummaryResponse:
    active_evidence = [ev for ev in case.evidence_items if not ev.is_deleted]
    ev_ids = [ev.evidence_id for ev in active_evidence]
    registered_ids: set[str] = set()
    if ev_ids:
        rows = (
            db.query(BlockchainBlock.evidence_id)
            .filter(BlockchainBlock.evidence_id.in_(ev_ids))
            .all()
        )
        registered_ids = {r[0] for r in rows}

    verified_count = sum(1 for ev in active_evidence if ev.status == EvidenceStatus.VERIFIED.value)
    tampered_count = sum(1 for ev in active_evidence if ev.status == EvidenceStatus.TAMPERED.value)
    pending_bc = sum(1 for ev in active_evidence if ev.evidence_id not in registered_ids)

    return CaseSummaryResponse(
        id=case.id,
        case_id=case.case_id,
        title=case.title,
        description=case.description,
        incident_type=case.incident_type,
        incident_date=case.incident_date,
        location=case.location,
        priority=case.priority,
        status=case.status,
        notes=case.notes,
        lead_investigator_id=case.lead_investigator_id,
        lead_investigator_username=(
            case.lead_investigator.username if case.lead_investigator else None
        ),
        lead_investigator_full_name=(
            case.lead_investigator.full_name if case.lead_investigator else None
        ),
        member_count=len(case.members),
        evidence_count=len(active_evidence),
        verified_count=verified_count,
        pending_blockchain_count=pending_bc,
        tampered_count=tampered_count,
        created_at=case.created_at,
        updated_at=case.updated_at,
    )


def _serialize_members(case: Case) -> list[CaseMemberResponse]:
    items: list[CaseMemberResponse] = []
    for m in case.members:
        if m.user is None:
            continue
        items.append(
            CaseMemberResponse(
                user_id=m.user.id,
                username=m.user.username,
                full_name=m.user.full_name,
                user_role=m.user.role,
                member_role=m.member_role,
                added_at=m.added_at,
            )
        )
    return items


@router.post(
    "/",
    response_model=CaseDetailResponse,
    status_code=status.HTTP_201_CREATED,
    summary="Create a new investigation case with an auto-generated unique alphanumeric Case ID",
)
def create_case(
    payload: CaseCreateRequest,
    current_user: User = Depends(get_current_user),
    db: Session = Depends(get_db),
) -> CaseDetailResponse:
    case_id = generate_case_id()
    while db.query(Case).filter(Case.case_id == case_id).first() is not None:
        case_id = generate_case_id()

    case = Case(
        case_id=case_id,
        title=payload.title.strip(),
        description=(payload.description or "").strip() or None,
        incident_type=payload.incident_type.strip(),
        incident_date=(payload.incident_date or "").strip() or None,
        location=(payload.location or "").strip() or None,
        priority=payload.priority,
        notes=(payload.notes or "").strip() or None,
        lead_investigator_id=current_user.id,
    )
    db.add(case)
    db.flush()

    # Creator is automatically registered as LEAD member
    db.add(
        CaseMember(
            case_id=case.case_id,
            user_id=current_user.id,
            member_role=CaseMemberRole.LEAD.value,
            added_by_id=current_user.id,
        )
    )

    # Optionally assign additional investigators at creation time
    seen_ids = {current_user.id}
    for raw_username in payload.member_usernames:
        uname = raw_username.strip()
        if not uname:
            continue
        user = db.query(User).filter(User.username == uname, User.is_active.is_(True)).first()
        if user is None:
            raise HTTPException(
                status_code=status.HTTP_404_NOT_FOUND,
                detail=f"Investigator '{uname}' not found or inactive.",
            )
        if user.id in seen_ids:
            continue
        seen_ids.add(user.id)
        db.add(
            CaseMember(
                case_id=case.case_id,
                user_id=user.id,
                member_role=CaseMemberRole.COLLABORATOR.value,
                added_by_id=current_user.id,
            )
        )

    db.commit()
    db.refresh(case)

    summary = _serialize_case_summary(db, case).model_dump()
    return CaseDetailResponse(
        **summary,
        members=_serialize_members(case),
        category_distribution={cat.value: 0 for cat in EvidenceCategory},
        evidence_items=[],
        recent_activity=[],
    )


@router.get(
    "/",
    response_model=CaseListResponse,
    summary="List investigation cases accessible to the authenticated user",
)
def list_cases(
    skip: int = Query(default=0, ge=0),
    limit: int = Query(default=50, ge=1, le=200),
    search: str | None = Query(default=None, description="Search by case ID, title, or incident type"),
    status_filter: str | None = Query(default=None, alias="status"),
    priority: str | None = Query(default=None),
    sort_by: Literal["created_at", "title"] = Query(default="created_at"),
    sort_order: Literal["asc", "desc"] = Query(default="desc"),
    current_user: User = Depends(get_current_user),
    db: Session = Depends(get_db),
) -> CaseListResponse:
    query = db.query(Case)
    if current_user.role != UserRole.ADMINISTRATOR.value:
        member_case_ids = (
            db.query(CaseMember.case_id)
            .filter(CaseMember.user_id == current_user.id)
            .subquery()
        )
        query = query.filter(
            or_(
                Case.lead_investigator_id == current_user.id,
                Case.case_id.in_(member_case_ids),
            )
        )

    if status_filter:
        query = query.filter(Case.status == status_filter.strip().upper())
    if priority:
        query = query.filter(Case.priority == priority.strip().upper())
    if search and search.strip():
        pattern = f"%{search.strip()}%"
        query = query.filter(
            or_(
                Case.case_id.ilike(pattern),
                Case.title.ilike(pattern),
                Case.incident_type.ilike(pattern),
                Case.location.ilike(pattern),
            )
        )

    order_col = Case.title if sort_by == "title" else Case.created_at
    order_expr = order_col.asc() if sort_order == "asc" else order_col.desc()

    total = query.count()
    rows = query.order_by(order_expr, Case.id.desc()).offset(skip).limit(limit).all()

    return CaseListResponse(
        total=total,
        skip=skip,
        limit=limit,
        items=[_serialize_case_summary(db, row) for row in rows],
    )


@router.get(
    "/{case_id}",
    response_model=CaseDetailResponse,
    summary="Retrieve detailed case information, team members, evidence list, and case activity",
)
def get_case_detail(
    case_id: str,
    category: str | None = Query(default=None),
    status_filter: str | None = Query(default=None, alias="evidence_status"),
    current_user: User = Depends(get_current_user),
    db: Session = Depends(get_db),
) -> CaseDetailResponse:
    case = _get_case_or_404(db, case_id)
    ensure_case_access(current_user, case)

    active_evidence = [ev for ev in case.evidence_items if not ev.is_deleted]
    category_dist = {cat.value: 0 for cat in EvidenceCategory}
    for ev in active_evidence:
        key = ev.category if ev.category in category_dist else EvidenceCategory.OTHER.value
        category_dist[key] += 1

    filtered_evidence = active_evidence
    if category and category.strip():
        cleaned_cat = category.strip().lower()
        filtered_evidence = [ev for ev in filtered_evidence if ev.category == cleaned_cat]
    if status_filter and status_filter.strip():
        cleaned_st = status_filter.strip().upper()
        filtered_evidence = [ev for ev in filtered_evidence if ev.status == cleaned_st]

    ev_ids = [ev.evidence_id for ev in active_evidence]
    recent_activity: list[ChainOfCustody] = []
    if ev_ids:
        recent_activity = (
            db.query(ChainOfCustody)
            .filter(ChainOfCustody.evidence_id.in_(ev_ids))
            .order_by(ChainOfCustody.timestamp.desc(), ChainOfCustody.id.desc())
            .limit(15)
            .all()
        )

    summary = _serialize_case_summary(db, case).model_dump()
    return CaseDetailResponse(
        **summary,
        members=_serialize_members(case),
        category_distribution=category_dist,
        evidence_items=[EvidenceResponse.model_validate(ev) for ev in filtered_evidence],
        recent_activity=[DashboardActivityItem.model_validate(row) for row in recent_activity],
    )


@router.patch(
    "/{case_id}",
    response_model=CaseSummaryResponse,
    summary="Update case details, priority, status, or investigator notes (lead or admin)",
)
def update_case(
    case_id: str,
    payload: CaseUpdateRequest,
    current_user: User = Depends(get_current_user),
    db: Session = Depends(get_db),
) -> CaseSummaryResponse:
    case = _get_case_or_404(db, case_id)
    ensure_case_lead_or_admin(current_user, case)

    data = payload.model_dump(exclude_unset=True)
    for field, value in data.items():
        if isinstance(value, str):
            value = value.strip() or None
        setattr(case, field, value)

    db.commit()
    db.refresh(case)
    return _serialize_case_summary(db, case)


@router.post(
    "/{case_id}/members",
    response_model=list[CaseMemberResponse],
    status_code=status.HTTP_201_CREATED,
    summary="Add another investigator as a collaborator on a case (lead or admin)",
)
def add_case_member(
    case_id: str,
    payload: CaseMemberAddRequest,
    current_user: User = Depends(get_current_user),
    db: Session = Depends(get_db),
) -> list[CaseMemberResponse]:
    case = _get_case_or_404(db, case_id)
    ensure_case_lead_or_admin(current_user, case)

    username = payload.username.strip()
    user = db.query(User).filter(User.username == username, User.is_active.is_(True)).first()
    if user is None:
        raise HTTPException(
            status_code=status.HTTP_404_NOT_FOUND,
            detail=f"User '{username}' not found or inactive.",
        )

    existing = (
        db.query(CaseMember)
        .filter(CaseMember.case_id == case.case_id, CaseMember.user_id == user.id)
        .first()
    )
    if existing is not None:
        raise HTTPException(
            status_code=status.HTTP_409_CONFLICT,
            detail=f"User '{username}' is already assigned to case '{case.case_id}'.",
        )

    db.add(
        CaseMember(
            case_id=case.case_id,
            user_id=user.id,
            member_role=CaseMemberRole.COLLABORATOR.value,
            added_by_id=current_user.id,
        )
    )
    db.commit()
    db.refresh(case)
    return _serialize_members(case)


@router.patch(
    "/{case_id}/lead",
    response_model=CaseSummaryResponse,
    summary="Transfer case leadership to an existing case member (current lead or admin)",
)
def transfer_case_leadership(
    case_id: str,
    payload: CaseLeadTransferRequest,
    current_user: User = Depends(get_current_user),
    db: Session = Depends(get_db),
) -> CaseSummaryResponse:
    case = _get_case_or_404(db, case_id)
    ensure_case_lead_or_admin(current_user, case)

    username = payload.new_lead_username.strip()
    target_user = (
        db.query(User)
        .filter(User.username == username, User.is_active.is_(True))
        .first()
    )
    if target_user is None:
        raise HTTPException(
            status_code=status.HTTP_404_NOT_FOUND,
            detail=f"User '{username}' not found or inactive.",
        )

    if target_user.id == case.lead_investigator_id:
        raise HTTPException(
            status_code=status.HTTP_400_BAD_REQUEST,
            detail=f"User '{username}' is already the lead investigator for this case.",
        )

    target_member = (
        db.query(CaseMember)
        .filter(CaseMember.case_id == case.case_id, CaseMember.user_id == target_user.id)
        .first()
    )
    if target_member is None:
        raise HTTPException(
            status_code=status.HTTP_400_BAD_REQUEST,
            detail=(
                f"User '{username}' must be added as a member of case '{case.case_id}' "
                "before assigning leadership."
            ),
        )

    previous_lead_member = (
        db.query(CaseMember)
        .filter(
            CaseMember.case_id == case.case_id,
            CaseMember.user_id == case.lead_investigator_id,
        )
        .first()
    )
    if previous_lead_member is not None:
        previous_lead_member.member_role = CaseMemberRole.COLLABORATOR.value
    else:
        db.add(
            CaseMember(
                case_id=case.case_id,
                user_id=case.lead_investigator_id,
                member_role=CaseMemberRole.COLLABORATOR.value,
                added_by_id=current_user.id,
            )
        )

    target_member.member_role = CaseMemberRole.LEAD.value
    case.lead_investigator_id = target_user.id

    db.commit()
    db.refresh(case)
    return _serialize_case_summary(db, case)


@router.delete(
    "/{case_id}/members/{username}",
    response_model=list[CaseMemberResponse],
    summary="Remove a collaborator from a case (lead or admin; cannot remove lead)",
)
def remove_case_member(
    case_id: str,
    username: str,
    current_user: User = Depends(get_current_user),
    db: Session = Depends(get_db),
) -> list[CaseMemberResponse]:
    case = _get_case_or_404(db, case_id)
    ensure_case_lead_or_admin(current_user, case)

    user = db.query(User).filter(User.username == username.strip()).first()
    if user is None:
        raise HTTPException(
            status_code=status.HTTP_404_NOT_FOUND,
            detail=f"User '{username}' not found.",
        )
    if user.id == case.lead_investigator_id:
        raise HTTPException(
            status_code=status.HTTP_400_BAD_REQUEST,
            detail="The lead investigator cannot be removed from their own case.",
        )

    member = (
        db.query(CaseMember)
        .filter(CaseMember.case_id == case.case_id, CaseMember.user_id == user.id)
        .first()
    )
    if member is None:
        raise HTTPException(
            status_code=status.HTTP_404_NOT_FOUND,
            detail=f"User '{username}' is not a member of case '{case.case_id}'.",
        )

    db.delete(member)
    db.commit()
    db.refresh(case)
    return _serialize_members(case)


@router.post(
    "/{case_id}/evidence",
    response_model=CaseBatchUploadResponse,
    status_code=status.HTTP_201_CREATED,
    summary="Upload one or more categorized evidence files directly into a case",
)
async def upload_case_evidence(
    case_id: str,
    request: Request,
    files: list[UploadFile] = File(...),
    categories_json: str | None = Form(default=None),
    default_category: str | None = Form(default=None),
    description: str | None = Form(default=None),
    current_user: User = Depends(get_current_user),
    db: Session = Depends(get_db),
) -> CaseBatchUploadResponse:
    case = _get_case_or_404(db, case_id)
    ensure_case_access(current_user, case)

    if not files:
        raise HTTPException(
            status_code=status.HTTP_400_BAD_REQUEST,
            detail="Please provide at least one evidence file.",
        )

    per_file_categories: list[str | None] = []
    if categories_json and categories_json.strip():
        try:
            parsed = json.loads(categories_json)
            if isinstance(parsed, list):
                per_file_categories = [str(c) if c else None for c in parsed]
        except json.JSONDecodeError as exc:
            raise HTTPException(
                status_code=status.HTTP_400_BAD_REQUEST,
                detail="Invalid categories_json payload. Expected a JSON array.",
            ) from exc

    settings = get_settings()
    max_bytes = settings.max_upload_size_bytes

    results: list[CaseBatchUploadFileResult] = []
    uploaded_count = 0
    failed_count = 0

    for idx, upload in enumerate(files):
        fname = upload.filename or f"file_{idx}"
        chosen_category = (
            per_file_categories[idx]
            if idx < len(per_file_categories) and per_file_categories[idx]
            else default_category
        )

        file_bytes = await upload.read(max_bytes + 1)
        if len(file_bytes) > max_bytes:
            msg = f"File exceeds maximum allowed size of {settings.MAX_UPLOAD_SIZE_MB} MB."
            record_custody_event(
                db,
                CustodyAction.EVIDENCE_UPLOAD_FAILED,
                f"Rejected oversized case upload '{fname}' for {case.case_id}: {msg}",
                evidence_id=None,
                user_id=current_user.id,
                ip_address=_client_ip(request),
                commit=True,
            )
            results.append(CaseBatchUploadFileResult(filename=fname, success=False, error=msg))
            failed_count += 1
            continue

        try:
            ev = save_uploaded_evidence(
                db,
                original_filename=upload.filename,
                content_type=upload.content_type,
                file_bytes=file_bytes,
                uploader=current_user,
                description=description,
                case_number=case.case_id,
                case_id=case.case_id,
                category=chosen_category,
                ip_address=_client_ip(request),
            )
            results.append(
                CaseBatchUploadFileResult(
                    filename=fname,
                    success=True,
                    evidence=EvidenceResponse.model_validate(ev),
                )
            )
            uploaded_count += 1
        except HTTPException as exc:
            results.append(
                CaseBatchUploadFileResult(
                    filename=fname,
                    success=False,
                    error=str(exc.detail),
                )
            )
            failed_count += 1

    return CaseBatchUploadResponse(
        case_id=case.case_id,
        total_files=len(files),
        uploaded_count=uploaded_count,
        failed_count=failed_count,
        results=results,
    )
