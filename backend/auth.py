"""Authentication, password hashing (Argon2id), JWT tokens, and RBAC helpers."""

from __future__ import annotations

from datetime import datetime, timedelta, timezone
from typing import Callable

from argon2 import PasswordHasher
from argon2.exceptions import InvalidHashError, VerifyMismatchError
from fastapi import Depends, HTTPException, status
from fastapi.security import OAuth2PasswordBearer
from sqlalchemy.orm import Session

try:
    import jwt
    from jwt import ExpiredSignatureError, InvalidTokenError
except ImportError:  # pragma: no cover - surfaced explicitly when JWT is used without PyJWT
    jwt = None
    ExpiredSignatureError = Exception
    InvalidTokenError = Exception

from config import get_settings
from database import get_db
from models import Case, CaseMember, Evidence, User, UserRole

_password_hasher = PasswordHasher()

oauth2_scheme = OAuth2PasswordBearer(tokenUrl="/api/auth/login", auto_error=True)


def hash_password(plain_password: str) -> str:
    """Hash a plaintext password using Argon2id."""
    if not plain_password or len(plain_password) < 8:
        raise ValueError("Password must be at least 8 characters long.")
    return _password_hasher.hash(plain_password)


def verify_password(plain_password: str, hashed_password: str) -> bool:
    """Verify a plaintext password against an Argon2id hash."""
    if not plain_password or not hashed_password:
        return False
    try:
        return _password_hasher.verify(hashed_password, plain_password)
    except (VerifyMismatchError, InvalidHashError):
        return False


def create_access_token(user: User, expires_delta: timedelta | None = None) -> str:
    """Create a signed JWT access token for an authenticated user."""
    if jwt is None:
        raise RuntimeError(
            "PyJWT is not installed. Run 'pip install PyJWT' to enable JWT authentication."
        )
    settings = get_settings()
    expire_delta = expires_delta or timedelta(minutes=settings.ACCESS_TOKEN_EXPIRE_MINUTES)
    now = datetime.now(timezone.utc)
    payload = {
        "sub": str(user.id),
        "username": user.username,
        "role": user.role,
        "iat": int(now.timestamp()),
        "exp": int((now + expire_delta).timestamp()),
    }
    return jwt.encode(
        payload,
        settings.get_jwt_secret_key(),
        algorithm=settings.JWT_ALGORITHM,
    )


def decode_access_token(token: str) -> dict:
    """Validate and decode a JWT access token."""
    if jwt is None:
        raise HTTPException(
            status_code=status.HTTP_500_INTERNAL_SERVER_ERROR,
            detail="PyJWT library is not installed on the server.",
        )
    settings = get_settings()
    try:
        return jwt.decode(
            token,
            settings.get_jwt_secret_key(),
            algorithms=[settings.JWT_ALGORITHM],
        )
    except ExpiredSignatureError as exc:
        raise HTTPException(
            status_code=status.HTTP_401_UNAUTHORIZED,
            detail="Access token has expired. Please log in again.",
            headers={"WWW-Authenticate": "Bearer"},
        ) from exc
    except InvalidTokenError as exc:
        raise HTTPException(
            status_code=status.HTTP_401_UNAUTHORIZED,
            detail="Invalid authentication token.",
            headers={"WWW-Authenticate": "Bearer"},
        ) from exc


def get_current_user(
    token: str = Depends(oauth2_scheme),
    db: Session = Depends(get_db),
) -> User:
    """FastAPI dependency returning the authenticated, active user."""
    payload = decode_access_token(token)
    subject = payload.get("sub")
    if subject is None:
        raise HTTPException(
            status_code=status.HTTP_401_UNAUTHORIZED,
            detail="Token payload is missing subject claim.",
            headers={"WWW-Authenticate": "Bearer"},
        )
    try:
        user_id = int(subject)
    except (TypeError, ValueError) as exc:
        raise HTTPException(
            status_code=status.HTTP_401_UNAUTHORIZED,
            detail="Invalid user identifier in token.",
            headers={"WWW-Authenticate": "Bearer"},
        ) from exc

    user = db.query(User).filter(User.id == user_id).first()
    if user is None or not user.is_active:
        raise HTTPException(
            status_code=status.HTTP_401_UNAUTHORIZED,
            detail="Authenticated user account not found or inactive.",
            headers={"WWW-Authenticate": "Bearer"},
        )
    return user


def require_roles(*allowed_roles: UserRole | str) -> Callable[..., User]:
    """Dependency factory enforcing role-based access control."""
    allowed = {role.value if isinstance(role, UserRole) else str(role) for role in allowed_roles}

    def _role_checker(current_user: User = Depends(get_current_user)) -> User:
        if current_user.role not in allowed:
            raise HTTPException(
                status_code=status.HTTP_403_FORBIDDEN,
                detail=f"Insufficient permissions. Required role(s): {', '.join(sorted(allowed))}.",
            )
        return current_user

    return _role_checker


def can_access_case(user: User, case: Case) -> bool:
    """Return True if user is an administrator, lead investigator, or assigned member."""
    if user.role == UserRole.ADMINISTRATOR.value:
        return True
    if case.lead_investigator_id == user.id:
        return True
    return any(m.user_id == user.id for m in (case.members or []))


def ensure_case_access(user: User, case: Case) -> None:
    if not can_access_case(user, case):
        raise HTTPException(
            status_code=status.HTTP_403_FORBIDDEN,
            detail="You are not authorized to access this case.",
        )


def ensure_case_lead_or_admin(user: User, case: Case) -> None:
    if user.role == UserRole.ADMINISTRATOR.value:
        return
    if case.lead_investigator_id == user.id:
        return
    raise HTTPException(
        status_code=status.HTTP_403_FORBIDDEN,
        detail="Only the lead investigator or an administrator can manage this case.",
    )


def can_access_evidence(user: User, evidence: Evidence) -> bool:
    """Return True if user is an administrator, uploader, custodian, or assigned case member."""
    if user.role == UserRole.ADMINISTRATOR.value:
        return True
    if evidence.uploader_id == user.id:
        return True
    if evidence.current_custodian_id == user.id:
        return True
    if evidence.case is not None and can_access_case(user, evidence.case):
        return True
    return False


def ensure_evidence_access(user: User, evidence: Evidence) -> None:
    """Raise HTTP 403 if the user is not authorized to access the evidence record."""
    if not can_access_evidence(user, evidence):
        raise HTTPException(
            status_code=status.HTTP_403_FORBIDDEN,
            detail="You are not authorized to access this evidence record.",
        )


def ensure_evidence_delete_permission(user: User, evidence: Evidence) -> None:
    """Allow soft deletion only by an administrator or the original uploader."""
    if user.role == UserRole.ADMINISTRATOR.value:
        return
    if evidence.uploader_id == user.id:
        return
    raise HTTPException(
        status_code=status.HTTP_403_FORBIDDEN,
        detail="Only an administrator or the original uploader can delete this evidence.",
    )
