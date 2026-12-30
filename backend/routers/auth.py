"""Authentication routes: register, login, and current user profile."""

from __future__ import annotations

from fastapi import APIRouter, Depends, HTTPException, status
from sqlalchemy import or_
from sqlalchemy.orm import Session

from auth import create_access_token, get_current_user, hash_password, verify_password
from config import get_settings
from database import get_db
from forensic import get_logger
from models import User, UserRole
from schemas import (
    TokenResponse,
    UserLoginRequest,
    UserRegisterRequest,
    UserResponse,
    UserSummaryResponse,
)

router = APIRouter(prefix="/api/auth", tags=["Authentication"])
logger = get_logger("evidence.auth")


@router.post(
    "/register",
    response_model=UserResponse,
    status_code=status.HTTP_201_CREATED,
    summary="Register a new investigator account (public signup is always investigator)",
)
def register_user(payload: UserRegisterRequest, db: Session = Depends(get_db)) -> User:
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

    user = User(
        username=username,
        email=email,
        full_name=payload.full_name.strip(),
        hashed_password=hash_password(payload.password),
        # Public registration always creates a standard investigator account
        role=UserRole.INVESTIGATOR.value,
        is_active=True,
    )
    db.add(user)
    db.commit()
    db.refresh(user)
    logger.info("Registered user '%s' with role '%s'.", user.username, user.role)
    return user


@router.post(
    "/login",
    response_model=TokenResponse,
    summary="Authenticate and receive a JWT access token",
)
def login_user(payload: UserLoginRequest, db: Session = Depends(get_db)) -> TokenResponse:
    identifier = payload.username.strip()
    user = (
        db.query(User)
        .filter(or_(User.username == identifier, User.email == identifier.lower()))
        .first()
    )
    if user is None or not verify_password(payload.password, user.hashed_password):
        raise HTTPException(
            status_code=status.HTTP_401_UNAUTHORIZED,
            detail="Invalid username or password.",
            headers={"WWW-Authenticate": "Bearer"},
        )
    if not user.is_active:
        raise HTTPException(
            status_code=status.HTTP_403_FORBIDDEN,
            detail="This user account is deactivated.",
        )

    settings = get_settings()
    token = create_access_token(user)
    logger.info("User '%s' logged in successfully.", user.username)
    return TokenResponse(
        access_token=token,
        token_type="bearer",
        expires_in_minutes=settings.ACCESS_TOKEN_EXPIRE_MINUTES,
        user=UserResponse.model_validate(user),
    )


@router.get(
    "/me",
    response_model=UserResponse,
    summary="Get the currently authenticated user profile",
)
def read_current_user(current_user: User = Depends(get_current_user)) -> User:
    return current_user


@router.get(
    "/recipients",
    response_model=list[UserSummaryResponse],
    summary="List active users (minimal non-sensitive fields) for custody transfers",
)
def list_transfer_recipients(
    current_user: User = Depends(get_current_user),
    db: Session = Depends(get_db),
) -> list[User]:
    return (
        db.query(User)
        .filter(User.is_active.is_(True), User.id != current_user.id)
        .order_by(User.full_name.asc(), User.username.asc())
        .all()
    )
