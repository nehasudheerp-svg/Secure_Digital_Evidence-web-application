"""1 MB file fragmentation, off-chain storage, reassembly, and integrity checking."""

from __future__ import annotations

import uuid
from pathlib import Path
from typing import Any

from sqlalchemy.orm import Session

from forensic import resolve_safe_path
from models import Evidence, EvidenceFragment
from services.hash_service import calculate_sha256_bytes, constant_time_compare_hashes

DEFAULT_FRAGMENT_SIZE_BYTES = 1024 * 1024  # 1 MiB


class FragmentIntegrityError(RuntimeError):
    """Raised when one or more stored fragments are missing, out of order, or altered."""

    def __init__(self, message: str, *, fragment_index: int | None = None, reason: str = "INTEGRITY_ERROR"):
        super().__init__(message)
        self.fragment_index = fragment_index
        self.reason = reason


def generate_fragment_filename(fragment_index: int) -> str:
    """Generate a unique, traversal-safe UUID filename for a fragment."""
    return f"{uuid.uuid4().hex}_{fragment_index:05d}.frag"


def cleanup_fragment_files(paths: list[Path]) -> None:
    """Best-effort removal of newly created fragment files after a failed upload transaction."""
    for path in paths:
        try:
            if path.exists():
                path.unlink()
        except OSError:
            pass


def save_file_fragments(
    db: Session,
    *,
    evidence_id: str,
    file_bytes: bytes,
    upload_dir: Path,
    chunk_size: int = DEFAULT_FRAGMENT_SIZE_BYTES,
) -> tuple[list[EvidenceFragment], list[Path]]:
    """Split raw bytes into fixed-size fragments, write them exclusively, and persist metadata.

    Returns (fragment_rows, written_paths).
    """
    if chunk_size <= 0:
        raise ValueError("chunk_size must be a positive integer.")

    rows: list[EvidenceFragment] = []
    written_paths: list[Path] = []
    total_len = len(file_bytes)

    try:
        offset = 0
        fragment_index = 0
        while offset < total_len:
            chunk = file_bytes[offset : offset + chunk_size]
            stored_name = generate_fragment_filename(fragment_index)
            target_path = resolve_safe_path(upload_dir, stored_name)
            while target_path.exists():
                stored_name = generate_fragment_filename(fragment_index)
                target_path = resolve_safe_path(upload_dir, stored_name)

            # Exclusive create guarantees existing evidence fragments are never overwritten
            with target_path.open("xb") as handle:
                handle.write(chunk)
            written_paths.append(target_path)

            fragment_row = EvidenceFragment(
                evidence_id=evidence_id,
                fragment_index=fragment_index,
                stored_filename=stored_name,
                size_bytes=len(chunk),
                sha256_hash=calculate_sha256_bytes(chunk),
            )
            db.add(fragment_row)
            rows.append(fragment_row)

            offset += len(chunk)
            fragment_index += 1

        db.flush()
    except Exception:
        cleanup_fragment_files(written_paths)
        raise

    return rows, written_paths


def reassemble_and_verify_fragments(
    db: Session,
    *,
    evidence: Evidence,
    upload_dir: Path,
) -> tuple[bytes, dict[str, Any]]:
    """Reassemble stored fragments in order while checking count, sequence, existence, and SHA-256."""
    fragments = (
        db.query(EvidenceFragment)
        .filter(EvidenceFragment.evidence_id == evidence.evidence_id)
        .order_by(EvidenceFragment.fragment_index.asc())
        .all()
    )

    expected_count = evidence.fragment_count or 0
    if expected_count <= 0:
        raise FragmentIntegrityError(
            f"Evidence '{evidence.evidence_id}' is marked fragmented but expects 0 fragments.",
            reason="INVALID_FRAGMENT_COUNT",
        )
    if len(fragments) != expected_count:
        raise FragmentIntegrityError(
            f"Missing fragment metadata for '{evidence.evidence_id}': "
            f"expected {expected_count}, found {len(fragments)}.",
            reason="MISSING_FRAGMENT_RECORD",
        )

    chunks: list[bytes] = []
    for expected_index, frag in enumerate(fragments):
        if frag.fragment_index != expected_index:
            raise FragmentIntegrityError(
                f"Fragment sequence mismatch for '{evidence.evidence_id}': "
                f"expected index {expected_index}, found {frag.fragment_index}.",
                fragment_index=expected_index,
                reason="INVALID_FRAGMENT_ORDER",
            )

        frag_path = resolve_safe_path(upload_dir, frag.stored_filename)
        if not frag_path.is_file():
            raise FragmentIntegrityError(
                f"Fragment #{frag.fragment_index} file is missing from off-chain storage.",
                fragment_index=frag.fragment_index,
                reason="MISSING_FRAGMENT_FILE",
            )

        chunk_bytes = frag_path.read_bytes()
        if len(chunk_bytes) != frag.size_bytes:
            raise FragmentIntegrityError(
                f"Fragment #{frag.fragment_index} size mismatch: "
                f"expected {frag.size_bytes} bytes, found {len(chunk_bytes)} bytes.",
                fragment_index=frag.fragment_index,
                reason="FRAGMENT_SIZE_MISMATCH",
            )

        recomputed_hash = calculate_sha256_bytes(chunk_bytes)
        if not constant_time_compare_hashes(recomputed_hash, frag.sha256_hash):
            raise FragmentIntegrityError(
                f"Fragment #{frag.fragment_index} SHA-256 mismatch: stored fragment was altered.",
                fragment_index=frag.fragment_index,
                reason="FRAGMENT_HASH_MISMATCH",
            )

        chunks.append(chunk_bytes)

    assembled = b"".join(chunks)
    if len(assembled) != evidence.file_size:
        raise FragmentIntegrityError(
            f"Reassembled file size mismatch for '{evidence.evidence_id}': "
            f"expected {evidence.file_size} bytes, got {len(assembled)} bytes.",
            reason="REASSEMBLED_SIZE_MISMATCH",
        )

    return assembled, {
        "valid": True,
        "fragments_checked": len(fragments),
        "error": None,
    }
