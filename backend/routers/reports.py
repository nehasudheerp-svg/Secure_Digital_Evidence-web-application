"""Evidence preservation, chain-of-custody, and case summary report routes."""

from __future__ import annotations

from typing import Literal

from fastapi import APIRouter, Depends, HTTPException, Query, Request, status
from fastapi.responses import FileResponse
from sqlalchemy import or_
from sqlalchemy.orm import Session

from auth import ensure_case_access, ensure_evidence_access, get_current_user
from database import get_db
from evidence_service import get_evidence_or_404
from models import Case, ChainOfCustody, CustodyAction, Evidence, User, UserRole
from schemas import (
    CaseReportResponse,
    ChainOfCustodyReportResponse,
    EvidenceReportResponse,
    ReportHistoryResponse,
)
from services.report_service import (
    generate_case_report,
    generate_chain_of_custody_report,
    generate_evidence_report,
)

router = APIRouter(prefix="/api/reports", tags=["Reports"])


def _client_ip(request: Request) -> str | None:
    return request.client.host if request.client else None


@router.get(
    "/history",
    response_model=ReportHistoryResponse,
    summary="List recent report generation audit events visible to the current user",
)
def get_report_history(
    limit: int = Query(default=25, ge=1, le=100),
    current_user: User = Depends(get_current_user),
    db: Session = Depends(get_db),
) -> ReportHistoryResponse:
    query = db.query(ChainOfCustody).filter(
        ChainOfCustody.action == CustodyAction.REPORT_GENERATED.value
    )
    if current_user.role != UserRole.ADMINISTRATOR.value:
        own_evd_ids = (
            db.query(Evidence.evidence_id)
            .filter(
                or_(
                    Evidence.uploader_id == current_user.id,
                    Evidence.current_custodian_id == current_user.id,
                )
            )
            .subquery()
        )
        query = query.filter(
            or_(
                ChainOfCustody.user_id == current_user.id,
                ChainOfCustody.evidence_id.in_(own_evd_ids.select()),
            )
        )

    total = query.count()
    rows = (
        query.order_by(ChainOfCustody.timestamp.desc(), ChainOfCustody.id.desc())
        .limit(limit)
        .all()
    )
    user_ids = {r.user_id for r in rows if r.user_id}
    user_map = {}
    if user_ids:
        for u in db.query(User).filter(User.id.in_(user_ids)).all():
            user_map[u.id] = u.username

    return ReportHistoryResponse(
        total=total,
        items=[
            {
                "id": r.id,
                "evidence_id": r.evidence_id,
                "actor": user_map.get(r.user_id, "system"),
                "description": r.description,
                "timestamp": r.timestamp,
            }
            for r in rows
        ],
    )


@router.get(
    "/evidence/{evidence_id}",
    response_model=EvidenceReportResponse,
    summary="Generate an evidence preservation report (JSON by default, or PDF with ?format=pdf)",
)
def get_evidence_report(
    evidence_id: str,
    request: Request,
    output_format: Literal["json", "pdf"] = Query(default="json", alias="format"),
    current_user: User = Depends(get_current_user),
    db: Session = Depends(get_db),
):
    evidence = get_evidence_or_404(db, evidence_id, include_deleted=True)
    ensure_evidence_access(current_user, evidence)

    try:
        payload, pdf_path = generate_evidence_report(
            db,
            evidence=evidence,
            actor=current_user,
            output_format=output_format,
            ip_address=_client_ip(request),
        )
    except ImportError as exc:
        raise HTTPException(
            status_code=status.HTTP_503_SERVICE_UNAVAILABLE,
            detail="PDF report generation requires 'reportlab'. Run 'pip install reportlab'.",
        ) from exc

    if output_format == "pdf" and pdf_path is not None:
        return FileResponse(
            path=str(pdf_path),
            media_type="application/pdf",
            filename=pdf_path.name,
        )
    return EvidenceReportResponse(**payload)


@router.get(
    "/chain-of-custody/{evidence_id}",
    response_model=ChainOfCustodyReportResponse,
    summary="Generate a chronological chain-of-custody report (JSON or ?format=pdf)",
)
def get_chain_of_custody_report(
    evidence_id: str,
    request: Request,
    output_format: Literal["json", "pdf"] = Query(default="json", alias="format"),
    current_user: User = Depends(get_current_user),
    db: Session = Depends(get_db),
):
    evidence = get_evidence_or_404(db, evidence_id, include_deleted=True)
    ensure_evidence_access(current_user, evidence)

    try:
        payload, pdf_path = generate_chain_of_custody_report(
            db,
            evidence=evidence,
            actor=current_user,
            output_format=output_format,
            ip_address=_client_ip(request),
        )
    except ImportError as exc:
        raise HTTPException(
            status_code=status.HTTP_503_SERVICE_UNAVAILABLE,
            detail="PDF report generation requires 'reportlab'. Run 'pip install reportlab'.",
        ) from exc

    if output_format == "pdf" and pdf_path is not None:
        return FileResponse(
            path=str(pdf_path),
            media_type="application/pdf",
            filename=pdf_path.name,
        )
    return ChainOfCustodyReportResponse(**payload)


@router.get(
    "/case/{case_id}",
    response_model=CaseReportResponse,
    summary="Generate a forensic case summary report (JSON or ?format=pdf)",
)
def get_case_report(
    case_id: str,
    request: Request,
    output_format: Literal["json", "pdf"] = Query(default="json", alias="format"),
    current_user: User = Depends(get_current_user),
    db: Session = Depends(get_db),
):
    normalized = case_id.strip().upper()
    case = db.query(Case).filter(Case.case_id == normalized).first()
    if case is None:
        raise HTTPException(
            status_code=status.HTTP_404_NOT_FOUND,
            detail=f"Case '{normalized}' was not found.",
        )
    ensure_case_access(current_user, case)

    try:
        payload, pdf_path = generate_case_report(
            db,
            case=case,
            actor=current_user,
            output_format=output_format,
            ip_address=_client_ip(request),
        )
    except ImportError as exc:
        raise HTTPException(
            status_code=status.HTTP_503_SERVICE_UNAVAILABLE,
            detail="PDF report generation requires 'reportlab'. Run 'pip install reportlab'.",
        ) from exc

    if output_format == "pdf" and pdf_path is not None:
        return FileResponse(
            path=str(pdf_path),
            media_type="application/pdf",
            filename=pdf_path.name,
        )
    return CaseReportResponse(**payload)
