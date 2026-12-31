"""Administrator-only user management routes."""

from __future__ import annotations

from fastapi import APIRouter, Depends, HTTPException, Query, Request, status
from sqlalchemy import func, or_
from sqlalchemy.orm import Session

from auth import hash_password, require_roles
from database import get_db
from forensic import get_logger, write_audit_log_entry
from models import Case, CaseMember, Evidence, User, UserRole
from schemas import (
    AdminCreateUserRequest,
    AdminResetPasswordRequest,
    AdminUpdateUserRequest,
    AdminUserItemResponse,
    AdminUserListResponse,
    AdminUserStatsResponse,
    MessageResponse,
)

router = APIRouter(prefix="/api/admin/users", tags=["Admin User Management"])
logger = get_logger("evidence.admin_users")


def _client_ip(request: Request) -> str | None:
    return request.client.host if request.client else None


def _count_active_admins(db: Session) -> int:
    return (
        db.query(User)
        .filter(
            User.role == UserRole.ADMINISTRATOR.value,
            User.is_active.is_(True),
        )
        .count()
    )


def _serialize_admin_user(db: Session, user: User) -> AdminUserItemResponse:
    uploaded = (
        db.query(func.count(Evidence.id))
        .filter(Evidence.uploader_id == user.id, Evidence.is_deleted.is_(False))
        .scalar()
        or 0
    )
    custody = (
        db.query(func.count(Evidence.id))
        .filter(Evidence.current_custodian_id == user.id, Evidence.is_deleted.is_(False))
        .scalar()
        or 0
    )
    cases_led = (
        db.query(func.count(Case.id))
        .filter(Case.lead_investigator_id == user.id)
        .scalar()
        or 0
    )
    cases_member = (
        db.query(func.count(CaseMember.id))
        .filter(CaseMember.user_id == user.id)
        .scalar()
        or 0
    )
    return AdminUserItemResponse(
        id=user.id,
        username=user.username,
        email=user.email,
        full_name=user.full_name,
        role=user.role,
        is_active=user.is_active,
        created_at=user.created_at,
        evidence_uploaded_count=int(uploaded),
        evidence_custody_count=int(custody),
        cases_led_count=int(cases_led),
        cases_member_count=int(cases_member),
    )


@router.get(
    "/stats",
    response_model=AdminUserStatsResponse,
    summary="Get real-time user account counts (admin only)",
)
def get_user_stats(
    _admin: User = Depends(require_roles(UserRole.ADMINISTRATOR)),
    db: Session = Depends(get_db),
) -> AdminUserStatsResponse:
    total = db.query(func.count(User.id)).scalar() or 0
    active = db.query(func.count(User.id)).filter(User.is_active.is_(True)).scalar() or 0
    investigators = (
        db.query(func.count(User.id))
        .filter(User.role == UserRole.INVESTIGATOR.value)
        .scalar()
        or 0
    )
    admins = (
        db.query(func.count(User.id))
        .filter(User.role == UserRole.ADMINISTRATOR.value)
        .scalar()
        or 0
    )
    active_admins = _count_active_admins(db)
    return AdminUserStatsResponse(
        total_users=int(total),
        active_users=int(active),
        inactive_users=int(total - active),
        investigators=int(investigators),
        administrators=int(admins),
        active_administrators=int(active_admins),
    )


@router.get(
    "",
    response_model=AdminUserListResponse,
    summary="List, search, and filter all user accounts with activity counts (admin only)",
)
def list_users(
    search: str | None = Query(default=None, max_length=120),
    role: str | None = Query(default=None),
    is_active: bool | None = Query(default=None),
    skip: int = Query(default=0, ge=0),
    limit: int = Query(default=20, ge=1, le=100),
    _admin: User = Depends(require_roles(UserRole.ADMINISTRATOR)),
    db: Session = Depends(get_db),
) -> AdminUserListResponse:
    query = db.query(User)

    if search and search.strip():
        term = f"%{search.strip()}%"
        query = query.filter(
            or_(
                User.username.ilike(term),
                User.full_name.ilike(term),
                User.email.ilike(term),
            )
        )

    if role and role.strip():
        cleaned_role = role.strip().lower()
        if cleaned_role not in (UserRole.INVESTIGATOR.value, UserRole.ADMINISTRATOR.value):
            raise HTTPException(
                status_code=status.HTTP_400_BAD_REQUEST,
                detail="Invalid role filter. Use 'investigator' or 'administrator'.",
            )
        query = query.filter(User.role == cleaned_role)

    if is_active is not None:
        query = query.filter(User.is_active.is_(is_active))

    total = query.count()
    users = (
        query.order_by(User.created_at.desc(), User.id.desc())
        .offset(skip)
        .limit(limit)
        .all()
    )
    items = [_serialize_admin_user(db, u) for u in users]
    return AdminUserListResponse(total=total, skip=skip, limit=limit, items=items)


@router.post(
    "",
    response_model=AdminUserItemResponse,
    status_code=status.HTTP_201_CREATED,
    summary="Create a new investigator or administrator account (admin only)",
)
def create_user(
    payload: AdminCreateUserRequest,
    request: Request,
    admin: User = Depends(require_roles(UserRole.ADMINISTRATOR)),
    db: Session = Depends(get_db),
) -> AdminUserItemResponse:
    username = payload.username.strip()
    email = payload.email.strip().lower()

    existing = (
        db.query(User)
        .filter(or_(User.username == username, User.email == email))
        .first()
    )
    if existing:
        raise HTTPException(
            status_code=status.HTTP_409_CONFLICT,
            detail="A user with that username or email already exists.",
        )

    new_user = User(
        username=username,
        email=email,
        full_name=payload.full_name.strip(),
        hashed_password=hash_password(payload.password),
        role=payload.role,
        is_active=True,
    )
    db.add(new_user)
    db.commit()
    db.refresh(new_user)

    write_audit_log_entry(
        action="USER_CREATED",
        description=(
            f"Admin '{admin.username}' created user '{new_user.username}' "
            f"(ID {new_user.id}, role={new_user.role})."
        ),
        user_id=admin.id,
        ip_address=_client_ip(request),
    )
    logger.info("Admin '%s' created user '%s' (%s).", admin.username, new_user.username, new_user.role)
    return _serialize_admin_user(db, new_user)


@router.patch(
    "/{user_id}",
    response_model=AdminUserItemResponse,
    summary="Update a user's profile, role, or active status (admin only)",
)
def update_user(
    user_id: int,
    payload: AdminUpdateUserRequest,
    request: Request,
    admin: User = Depends(require_roles(UserRole.ADMINISTRATOR)),
    db: Session = Depends(get_db),
) -> AdminUserItemResponse:
    target = db.query(User).filter(User.id == user_id).first()
    if target is None:
        raise HTTPException(
            status_code=status.HTTP_404_NOT_FOUND,
            detail=f"User ID {user_id} was not found.",
        )

    changes: list[str] = []

    if payload.full_name is not None:
        cleaned_name = payload.full_name.strip()
        if cleaned_name and cleaned_name != target.full_name:
            target.full_name = cleaned_name
            changes.append("full_name")

    if payload.email is not None:
        cleaned_email = payload.email.strip().lower()
        if cleaned_email != target.email:
            clash = (
                db.query(User)
                .filter(User.email == cleaned_email, User.id != target.id)
                .first()
            )
            if clash:
                raise HTTPException(
                    status_code=status.HTTP_409_CONFLICT,
                    detail="Another user is already registered with that email address.",
                )
            target.email = cleaned_email
            changes.append("email")

    if payload.role is not None and payload.role != target.role:
        if target.id == admin.id and payload.role != UserRole.ADMINISTRATOR.value:
            raise HTTPException(
                status_code=status.HTTP_400_BAD_REQUEST,
                detail="You cannot remove administrator privileges from your own account.",
            )
        if (
            target.role == UserRole.ADMINISTRATOR.value
            and target.is_active
            and payload.role != UserRole.ADMINISTRATOR.value
            and _count_active_admins(db) <= 1
        ):
            raise HTTPException(
                status_code=status.HTTP_400_BAD_REQUEST,
                detail="Cannot demote the last remaining active administrator.",
            )
        old_role = target.role
        target.role = payload.role
        changes.append(f"role:{old_role}->{payload.role}")

    if payload.is_active is not None and payload.is_active != target.is_active:
        if target.id == admin.id and not payload.is_active:
            raise HTTPException(
                status_code=status.HTTP_400_BAD_REQUEST,
                detail="You cannot deactivate your own administrator account.",
            )
        if (
            target.role == UserRole.ADMINISTRATOR.value
            and target.is_active
            and not payload.is_active
            and _count_active_admins(db) <= 1
        ):
            raise HTTPException(
                status_code=status.HTTP_400_BAD_REQUEST,
                detail="Cannot deactivate the last remaining active administrator.",
            )
        target.is_active = payload.is_active
        changes.append("activated" if payload.is_active else "deactivated")

    if changes:
        db.commit()
        db.refresh(target)
        write_audit_log_entry(
            action="USER_UPDATED",
            description=(
                f"Admin '{admin.username}' updated user '{target.username}' "
                f"(ID {target.id}): {', '.join(changes)}."
            ),
            user_id=admin.id,
            ip_address=_client_ip(request),
        )
        logger.info("Admin '%s' updated user '%s': %s", admin.username, target.username, changes)

    return _serialize_admin_user(db, target)


@router.post(
    "/{user_id}/reset-password",
    response_model=MessageResponse,
    summary="Reset a user's password (admin only; never logs the password)",
)
def reset_user_password(
    user_id: int,
    payload: AdminResetPasswordRequest,
    request: Request,
    admin: User = Depends(require_roles(UserRole.ADMINISTRATOR)),
    db: Session = Depends(get_db),
) -> MessageResponse:
    target = db.query(User).filter(User.id == user_id).first()
    if target is None:
        raise HTTPException(
            status_code=status.HTTP_404_NOT_FOUND,
            detail=f"User ID {user_id} was not found.",
        )

    target.hashed_password = hash_password(payload.new_password)
    db.commit()

    write_audit_log_entry(
        action="USER_PASSWORD_RESET",
        description=(
            f"Admin '{admin.username}' reset password for user '{target.username}' (ID {target.id})."
        ),
        user_id=admin.id,
        ip_address=_client_ip(request),
    )
    logger.info("Admin '%s' reset password for user '%s'.", admin.username, target.username)
    return MessageResponse(
        message=f"Password reset successfully for '{target.username}'."
    )
