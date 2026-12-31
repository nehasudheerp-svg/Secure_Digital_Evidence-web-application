"""FastAPI entrypoint for Secure Digital Evidence Preservation Backend."""

from __future__ import annotations

from contextlib import asynccontextmanager
from datetime import datetime, timezone

from fastapi import FastAPI, HTTPException, Request, status
from fastapi.exceptions import RequestValidationError
from fastapi.middleware.cors import CORSMiddleware
from fastapi.responses import JSONResponse
from sqlalchemy import text

from config import get_settings
from database import SessionLocal, engine, init_db
from forensic import get_logger, setup_logging
from routers import (
    admin_settings,
    admin_users,
    auth,
    blockchain,
    cases,
    chatbot,
    evidence,
    reports,
    steganography,
    verification,
)
from schemas import HealthResponse
from services.blockchain_simulator import ensure_genesis_block, get_all_blocks, validate_chain

setup_logging()
logger = get_logger("evidence.main")
settings = get_settings()


@asynccontextmanager
async def lifespan(_app: FastAPI):
    settings.ensure_directories()
    init_db()
    with SessionLocal() as db:
        if not get_all_blocks(db):
            ensure_genesis_block(db)
        else:
            validation = validate_chain(db)
            if not validation["is_valid"]:
                logger.warning(
                    "Simulated blockchain integrity check detected issues on startup: %s",
                    validation["errors"],
                )
    logger.info(
        "Initialized SQLite database, storage directories, and Python blockchain simulation."
    )
    if not settings.OPENAI_API_KEY:
        logger.warning(
            "OPENAI_API_KEY is not set. Chatbot will return verified system records and "
            "general guidance in fallback mode until configured."
        )
    yield
    logger.info("Shutting down %s.", settings.APP_NAME)


app = FastAPI(
    title=settings.APP_NAME,
    version=settings.APP_VERSION,
    description=(
        "REST API for digital evidence preservation using off-chain storage, "
        "SHA-256 hashing, a centralized tamper-evident Python blockchain simulation "
        "persisted in SQLite, immutable chain-of-custody auditing, and an AI-powered "
        "forensic chatbot. (Not a decentralized Ethereum blockchain.)"
    ),
    docs_url="/docs",
    redoc_url="/redoc",
    lifespan=lifespan,
)

# Restricted CORS for React + Vite frontend
app.add_middleware(
    CORSMiddleware,
    allow_origins=settings.cors_origins_list,
    allow_credentials=True,
    allow_methods=["GET", "POST", "PUT", "PATCH", "DELETE", "OPTIONS"],
    allow_headers=["Authorization", "Content-Type", "Accept"],
    expose_headers=["Content-Disposition"],
)


@app.middleware("http")
async def add_security_headers(request: Request, call_next):
    response = await call_next(request)
    response.headers["X-Content-Type-Options"] = "nosniff"
    response.headers["X-Frame-Options"] = "DENY"
    response.headers["Referrer-Policy"] = "strict-origin-when-cross-origin"
    return response


@app.exception_handler(HTTPException)
async def http_exception_handler(_request: Request, exc: HTTPException):
    return JSONResponse(
        status_code=exc.status_code,
        content={"error": exc.detail, "status_code": exc.status_code},
        headers=exc.headers,
    )


@app.exception_handler(RequestValidationError)
async def validation_exception_handler(_request: Request, exc: RequestValidationError):
    return JSONResponse(
        status_code=status.HTTP_422_UNPROCESSABLE_ENTITY,
        content={
            "error": "Request validation failed.",
            "details": exc.errors(),
            "status_code": status.HTTP_422_UNPROCESSABLE_ENTITY,
        },
    )


@app.exception_handler(Exception)
async def unhandled_exception_handler(_request: Request, exc: Exception):
    logger.exception("Unhandled server exception: %s", exc)
    return JSONResponse(
        status_code=status.HTTP_500_INTERNAL_SERVER_ERROR,
        content={
            "error": "An unexpected internal server error occurred.",
            "status_code": status.HTTP_500_INTERNAL_SERVER_ERROR,
        },
    )


# Register API routers
app.include_router(auth.router)
app.include_router(admin_users.router)
app.include_router(admin_settings.router)
app.include_router(cases.router)
app.include_router(evidence.router)
app.include_router(verification.router)
app.include_router(blockchain.router)
app.include_router(chatbot.router)
app.include_router(reports.router)
app.include_router(steganography.router)


def _check_database() -> str:
    try:
        with engine.connect() as conn:
            conn.execute(text("SELECT 1"))
        return "connected"
    except Exception as exc:
        logger.error("Database health check failed: %s", exc)
        return "unavailable"


@app.get("/", tags=["Health"], summary="API root welcome endpoint")
def root() -> dict:
    return {
        "name": settings.APP_NAME,
        "version": settings.APP_VERSION,
        "docs": "/docs",
        "health": "/health",
        "status": "running",
    }


@app.get("/health", response_model=HealthResponse, tags=["Health"], summary="Backend health check")
@app.get("/api/health", response_model=HealthResponse, tags=["Health"], include_in_schema=False)
def health_check() -> HealthResponse:
    db_status = _check_database()
    chain_valid = False
    if db_status == "connected":
        try:
            with SessionLocal() as db:
                blocks = get_all_blocks(db)
                chain_valid = validate_chain(db)["is_valid"] if blocks else True
        except Exception as exc:
            logger.error("Blockchain simulation health check failed: %s", exc)
            chain_valid = False
    return HealthResponse(
        status="ok" if db_status == "connected" else "degraded",
        app_name=settings.APP_NAME,
        version=settings.APP_VERSION,
        database=db_status,
        blockchain_mode=settings.BLOCKCHAIN_MODE,
        blockchain_configured=True,
        blockchain_valid=chain_valid,
        openai_configured=bool(settings.OPENAI_API_KEY and settings.OPENAI_API_KEY.strip()),
        jwt_secret_configured=settings.is_jwt_secret_configured,
        timestamp=datetime.now(timezone.utc),
    )
