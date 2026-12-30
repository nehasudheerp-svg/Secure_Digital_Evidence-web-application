"""API routes for optional LSTM-guided adaptive LSB image steganography."""

from __future__ import annotations

import base64
import json
from pathlib import Path

from fastapi import APIRouter, Depends, File, Form, HTTPException, Request, UploadFile, status
from sqlalchemy.orm import Session

from auth import can_access_evidence, get_current_user
from database import get_db
from forensic import get_logger, validate_evidence_id_format, write_audit_log_entry
from models import Evidence, User
from schemas import (
    SteganographyCapacityResponse,
    SteganographyEmbedResponse,
    SteganographyExtractResponse,
    SteganographyStatusResponse,
)
from steganography import LSTMSteganographyModule, MAX_COVER_BYTES

logger = get_logger("evidence.steganography")

router = APIRouter(prefix="/api/steganography", tags=["Steganography"])

_stego_module: LSTMSteganographyModule | None = None


def get_stego_module() -> LSTMSteganographyModule:
    """Lazy singleton returning the trained LSTM steganography module."""
    global _stego_module
    if _stego_module is None:
        _stego_module = LSTMSteganographyModule()
    elif not _stego_module.model_trained:
        # Retry loading in case weights were just trained after startup
        _stego_module = LSTMSteganographyModule()
    return _stego_module


async def _read_upload_limited(upload: UploadFile) -> bytes:
    """Read an uploaded image safely with a hard max-bytes cap."""
    data = await upload.read(MAX_COVER_BYTES + 1)
    if len(data) > MAX_COVER_BYTES:
        raise HTTPException(
            status_code=status.HTTP_400_BAD_REQUEST,
            detail=f"Image exceeds the {MAX_COVER_BYTES // (1024 * 1024)} MB steganography limit.",
        )
    if not data:
        raise HTTPException(
            status_code=status.HTTP_400_BAD_REQUEST,
            detail="Uploaded image file is empty.",
        )
    return data


def _build_evidence_payload_block(evidence: Evidence) -> dict:
    """Construct compact, non-secret forensic metadata JSON for embedding."""
    return {
        "evidence_id": evidence.evidence_id,
        "original_filename": evidence.original_filename,
        "sha256_hash": evidence.sha256_hash,
        "case_id": evidence.case_id,
        "case_number": evidence.case_number,
        "category": evidence.category,
        "file_size": evidence.file_size,
        "status": evidence.status,
    }


@router.get(
    "/status",
    response_model=SteganographyStatusResponse,
    summary="Inspect trained LSTM steganography model status and training metrics",
)
def steganography_status() -> SteganographyStatusResponse:
    mod = get_stego_module()
    return SteganographyStatusResponse(**mod.get_status())


@router.post(
    "/capacity",
    response_model=SteganographyCapacityResponse,
    summary="Inspect a PNG/BMP cover image capacity and LSTM suitability heatmap",
)
async def inspect_cover_capacity(
    cover_image: UploadFile = File(...),
    current_user: User = Depends(get_current_user),
) -> SteganographyCapacityResponse:
    _ = current_user
    image_bytes = await _read_upload_limited(cover_image)
    mod = get_stego_module()
    try:
        info = mod.inspect_capacity(image_bytes, cover_image.filename)
    except ValueError as exc:
        raise HTTPException(status_code=status.HTTP_400_BAD_REQUEST, detail=str(exc)) from exc
    except RuntimeError as exc:
        raise HTTPException(status_code=status.HTTP_503_SERVICE_UNAVAILABLE, detail=str(exc)) from exc
    return SteganographyCapacityResponse(**info)


@router.post(
    "/embed",
    response_model=SteganographyEmbedResponse,
    summary="Embed a message and/or authorized evidence metadata using the trained LSTM model",
)
async def embed_hidden_payload(
    request: Request,
    cover_image: UploadFile = File(...),
    message: str | None = Form(default=None),
    evidence_id: str | None = Form(default=None),
    passphrase: str | None = Form(default=None),
    output_format: str = Form(default="png"),
    current_user: User = Depends(get_current_user),
    db: Session = Depends(get_db),
) -> SteganographyEmbedResponse:
    cover_bytes = await _read_upload_limited(cover_image)
    clean_message = (message or "").strip()
    clean_evd_id = (evidence_id or "").strip()

    if not clean_message and not clean_evd_id:
        raise HTTPException(
            status_code=status.HTTP_400_BAD_REQUEST,
            detail="Provide a secret message, an authorized evidence ID, or both.",
        )

    attached_evidence_id: str | None = None
    payload_text: str

    if clean_evd_id:
        try:
            normalized_id = validate_evidence_id_format(clean_evd_id)
        except ValueError as exc:
            raise HTTPException(status_code=status.HTTP_400_BAD_REQUEST, detail=str(exc)) from exc

        evidence = (
            db.query(Evidence)
            .filter(Evidence.evidence_id == normalized_id, Evidence.is_deleted.is_(False))
            .first()
        )
        if evidence is None:
            raise HTTPException(
                status_code=status.HTTP_404_NOT_FOUND,
                detail=f"Evidence '{normalized_id}' was not found.",
            )
        if not can_access_evidence(current_user, evidence):
            raise HTTPException(
                status_code=status.HTTP_403_FORBIDDEN,
                detail="You are not authorized to embed metadata from this evidence record.",
            )
        attached_evidence_id = evidence.evidence_id
        bundle = _build_evidence_payload_block(evidence)
        if clean_message:
            bundle["note"] = clean_message
        payload_text = json.dumps(bundle, ensure_ascii=False, indent=2)
    else:
        payload_text = clean_message

    payload_bytes = payload_text.encode("utf-8")
    mod = get_stego_module()
    out_fmt = (output_format or "png").strip().lower().lstrip(".")
    if out_fmt not in ("png", "bmp"):
        raise HTTPException(
            status_code=status.HTTP_400_BAD_REQUEST,
            detail="output_format must be 'png' or 'bmp'.",
        )

    try:
        stego_bytes, metrics = mod.embed_bytes(
            cover_bytes,
            cover_image.filename,
            payload_bytes,
            passphrase=passphrase,
            output_format=out_fmt,
        )
    except ValueError as exc:
        raise HTTPException(status_code=status.HTTP_400_BAD_REQUEST, detail=str(exc)) from exc
    except RuntimeError as exc:
        raise HTTPException(status_code=status.HTTP_503_SERVICE_UNAVAILABLE, detail=str(exc)) from exc

    stem = Path(cover_image.filename or "cover").stem or "cover"
    safe_stem = "".join(ch if (ch.isalnum() or ch in ("_", "-")) else "_" for ch in stem)[:48]
    stego_filename = f"{safe_stem}_lstm_stego.{out_fmt}"
    mime_type = "image/png" if out_fmt == "png" else "image/bmp"

    client_ip = request.client.host if request.client else None
    write_audit_log_entry(
        action="STEGANOGRAPHY_EMBED",
        description=(
            f"LSTM steganography embed completed ({len(payload_bytes)} bytes, "
            f"encrypted={metrics['encrypted']}, psnr={metrics['psnr_db']} dB, "
            f"evidence_id={attached_evidence_id or 'none'})."
        ),
        evidence_id=attached_evidence_id,
        user_id=current_user.id,
        ip_address=client_ip,
    )

    preview = payload_text if len(payload_text) <= 240 else (payload_text[:240] + "...")
    return SteganographyEmbedResponse(
        stego_filename=stego_filename,
        output_format=out_fmt.upper(),
        mime_type=mime_type,
        stego_image_base64=base64.b64encode(stego_bytes).decode("ascii"),
        embedded_evidence_id=attached_evidence_id,
        payload_preview=preview,
        metrics=metrics,
    )


@router.post(
    "/extract",
    response_model=SteganographyExtractResponse,
    summary="Extract and CRC32-verify a hidden payload from a stego PNG/BMP image",
)
async def extract_hidden_payload(
    request: Request,
    stego_image: UploadFile = File(...),
    passphrase: str | None = Form(default=None),
    current_user: User = Depends(get_current_user),
) -> SteganographyExtractResponse:
    stego_bytes = await _read_upload_limited(stego_image)
    mod = get_stego_module()
    try:
        result = mod.extract_bytes(
            stego_bytes,
            stego_image.filename,
            passphrase=passphrase,
        )
    except ValueError as exc:
        raise HTTPException(status_code=status.HTTP_400_BAD_REQUEST, detail=str(exc)) from exc
    except RuntimeError as exc:
        raise HTTPException(status_code=status.HTTP_503_SERVICE_UNAVAILABLE, detail=str(exc)) from exc

    client_ip = request.client.host if request.client else None
    write_audit_log_entry(
        action="STEGANOGRAPHY_EXTRACT",
        description=(
            f"LSTM steganography extract succeeded ({result['payload_size_bytes']} bytes, "
            f"encrypted={result['encrypted']}, crc32_valid={result['crc32_valid']})."
        ),
        user_id=current_user.id,
        ip_address=client_ip,
    )

    payload_b64 = None if result["is_utf8"] else base64.b64encode(result["payload_bytes"]).decode("ascii")
    return SteganographyExtractResponse(
        verified=bool(result["crc32_valid"]),
        is_utf8=result["is_utf8"],
        payload_text=result["payload_text"],
        payload_base64=payload_b64,
        payload_size_bytes=result["payload_size_bytes"],
        payload_sha256=result["payload_sha256"],
        crc32=result["crc32"],
        crc32_valid=result["crc32_valid"],
        encrypted=result["encrypted"],
        detected_format=result["detected_format"],
        width=result["width"],
        height=result["height"],
        blocks_total=result["blocks_total"],
        mean_suitability_score=result["mean_suitability_score"],
        stego_sha256=result["stego_sha256"],
    )
