"""SHA-256 cryptographic hashing utilities for evidence integrity."""

from __future__ import annotations

import hashlib
import hmac
from pathlib import Path
from typing import BinaryIO

DEFAULT_CHUNK_SIZE = 65536


def calculate_sha256_bytes(data: bytes) -> str:
    """Return the lowercase 64-character SHA-256 hex digest of raw bytes."""
    return hashlib.sha256(data).hexdigest()


def calculate_sha256_stream(file_obj: BinaryIO, chunk_size: int = DEFAULT_CHUNK_SIZE) -> str:
    """Stream-hash a binary file-like object without altering its final position."""
    hasher = hashlib.sha256()
    current_pos = None
    try:
        current_pos = file_obj.tell()
    except (OSError, AttributeError):
        current_pos = None

    if hasattr(file_obj, "seek"):
        file_obj.seek(0)

    while True:
        chunk = file_obj.read(chunk_size)
        if not chunk:
            break
        hasher.update(chunk)

    if current_pos is not None and hasattr(file_obj, "seek"):
        file_obj.seek(current_pos)

    return hasher.hexdigest()


def calculate_sha256_file(file_path: Path, chunk_size: int = DEFAULT_CHUNK_SIZE) -> str:
    """Calculate the SHA-256 hex digest of a file on disk."""
    hasher = hashlib.sha256()
    with file_path.open("rb") as handle:
        while True:
            chunk = handle.read(chunk_size)
            if not chunk:
                break
            hasher.update(chunk)
    return hasher.hexdigest()


def normalize_hash(hex_digest: str) -> str:
    """Strip whitespace and normalize optional 0x prefix to lowercase hex."""
    cleaned = hex_digest.strip().lower()
    if cleaned.startswith("0x"):
        cleaned = cleaned[2:]
    return cleaned


def is_valid_sha256(hex_digest: str) -> bool:
    """Return True if value is a valid 64-character hexadecimal SHA-256 digest."""
    cleaned = normalize_hash(hex_digest)
    if len(cleaned) != 64:
        return False
    try:
        int(cleaned, 16)
        return True
    except ValueError:
        return False


def constant_time_compare_hashes(hash_a: str, hash_b: str) -> bool:
    """Compare two SHA-256 digests in constant time after normalization."""
    norm_a = normalize_hash(hash_a)
    norm_b = normalize_hash(hash_b)
    if not is_valid_sha256(norm_a) or not is_valid_sha256(norm_b):
        return False
    return hmac.compare_digest(norm_a, norm_b)
