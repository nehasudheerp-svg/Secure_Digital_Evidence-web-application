"""LSTM-guided adaptive LSB image steganography module (pure NumPy).

ARCHITECTURE & HONEST DISCLOSURE:
- This module implements a genuine 4-gate LSTM neural network (forget, input,
  candidate, output gates + cell/hidden states) written in pure NumPy, trained
  with exact Backpropagation Through Time (BPTT) and the Adam optimizer.
- The LSTM scans each image row of non-overlapping 8x8 blocks sequentially and
  predicts a visual-suitability score in [0, 1] for each block (higher scores
  indicate textured, high-frequency, or edge-rich regions where LSB changes are
  less perceptible than in flat smooth regions).
- Feature extraction masks bit 0 (`pixel & 0xFE`) before computing block
  features. Because embedding modifies ONLY bit 0 of RGB channels, the cover
  and stego images yield bit-identical feature sequences, LSTM scores, and block
  rankings — enabling exact, deterministic extraction (BER = 0.0).
- This is an LSTM-guided adaptive LSB steganography engine trained on a
  synthetic multi-texture dataset. It is NOT an end-to-end deep convolutional
  autoencoder (such as HiDDeN or SteganoGAN), and it is NOT a dependency for
  core evidence upload, blockchain registration, or integrity verification.
- Original preserved evidence files are never modified in-place.
"""

from __future__ import annotations

import base64
import hashlib
import io
import json
import math
import secrets
import struct
import zlib
from dataclasses import dataclass, field
from pathlib import Path
from typing import Any

import numpy as np
from PIL import Image

BASE_DIR = Path(__file__).resolve().parent
DEFAULT_MODEL_DIR = BASE_DIR / "ml_models"
DEFAULT_MODEL_PATH = DEFAULT_MODEL_DIR / "lstm_stego_weights.npz"
DEFAULT_META_PATH = DEFAULT_MODEL_DIR / "lstm_stego_meta.json"

FRAME_MAGIC = b"LSTM"
FRAME_VERSION = 0x10
FLAG_ENCRYPTED = 0x01
SALT_BYTES = 8
HEADER_BYTES = 4 + 1 + 4  # magic + version_flags + payload_len
CRC_BYTES = 4

PNG_SIGNATURE = b"\x89PNG\r\n\x1a\n"
BMP_SIGNATURE = b"BM"

FEATURE_DIM = 6
MIN_IMAGE_DIM = 16
MAX_IMAGE_DIM = 4096
MAX_COVER_BYTES = 20 * 1024 * 1024  # 20 MB safety limit for in-memory image processing


def _sigmoid(x: np.ndarray) -> np.ndarray:
    clipped = np.clip(x, -40.0, 40.0)
    return 1.0 / (1.0 + np.exp(-clipped))


def _sha256_keystream(passphrase: str, salt: bytes, length: int) -> bytes:
    """Derive a deterministic SHA-256 counter-mode keystream for payload encryption."""
    key_material = hashlib.sha256(passphrase.encode("utf-8") + salt).digest()
    out = bytearray()
    counter = 0
    while len(out) < length:
        block = hashlib.sha256(key_material + salt + struct.pack(">I", counter)).digest()
        out.extend(block)
        counter += 1
    return bytes(out[:length])


def _xor_bytes(data: bytes, keystream: bytes) -> bytes:
    return bytes(a ^ b for a, b in zip(data, keystream))


# ---------------------------------------------------------------------------
# Pure-NumPy 4-Gate LSTM Network (Forward + BPTT + Adam)
# ---------------------------------------------------------------------------


class LSTMSuitabilityNet:
    """Batched pure-NumPy 4-gate LSTM predicting per-block steganography suitability.

    Processes sequences of shape `(batch, seq_len, input_dim)` and outputs
    suitability scores in `(0, 1)` of shape `(batch, seq_len)`.
    """

    def __init__(
        self,
        input_dim: int = FEATURE_DIM,
        hidden_size: int = 32,
        seed: int = 42,
    ) -> None:
        self.input_dim = int(input_dim)
        self.hidden_size = int(hidden_size)
        rng = np.random.default_rng(seed)

        # Xavier/Glorot initialization for input weights; orthogonal-ish scaling for recurrent
        scale_x = math.sqrt(2.0 / (self.input_dim + 4 * self.hidden_size))
        scale_h = math.sqrt(2.0 / (self.hidden_size + 4 * self.hidden_size))
        scale_y = math.sqrt(2.0 / (self.hidden_size + 1))

        self.W_x = rng.normal(0.0, scale_x, (self.input_dim, 4 * self.hidden_size)).astype(np.float64)
        self.W_h = rng.normal(0.0, scale_h, (self.hidden_size, 4 * self.hidden_size)).astype(np.float64)
        self.b = np.zeros(4 * self.hidden_size, dtype=np.float64)
        # Positive forget-gate bias helps stabilize long-sequence gradient flow
        self.b[0 : self.hidden_size] = 1.0

        self.W_y = rng.normal(0.0, scale_y, (self.hidden_size, 1)).astype(np.float64)
        self.b_y = np.zeros(1, dtype=np.float64)

        # Adam optimizer state
        self._adam_t = 0
        self._m: dict[str, np.ndarray] = {}
        self._v: dict[str, np.ndarray] = {}

    @property
    def param_count(self) -> int:
        return (
            self.W_x.size
            + self.W_h.size
            + self.b.size
            + self.W_y.size
            + self.b_y.size
        )

    def _params_dict(self) -> dict[str, np.ndarray]:
        return {
            "W_x": self.W_x,
            "W_h": self.W_h,
            "b": self.b,
            "W_y": self.W_y,
            "b_y": self.b_y,
        }

    def forward(
        self,
        x: np.ndarray,
        *,
        return_cache: bool = False,
    ) -> np.ndarray | tuple[np.ndarray, dict[str, Any]]:
        """Forward pass over `(batch, seq_len, input_dim)` -> `(batch, seq_len)` scores."""
        x_arr = np.asarray(x, dtype=np.float64)
        batch, seq_len, feat_dim = x_arr.shape
        if feat_dim != self.input_dim:
            raise ValueError(f"Expected feature dim {self.input_dim}, got {feat_dim}.")

        H = self.hidden_size
        h = np.zeros((batch, H), dtype=np.float64)
        c = np.zeros((batch, H), dtype=np.float64)
        preds = np.zeros((batch, seq_len), dtype=np.float64)

        if return_cache:
            h_list: list[np.ndarray] = [h.copy()]
            c_list: list[np.ndarray] = [c.copy()]
            f_list: list[np.ndarray] = []
            i_list: list[np.ndarray] = []
            g_list: list[np.ndarray] = []
            o_list: list[np.ndarray] = []
            tanh_c_list: list[np.ndarray] = []

        # Precompute input projection across all timesteps for speed
        x_proj = x_arr @ self.W_x + self.b  # (B, T, 4H)

        for t in range(seq_len):
            gates = x_proj[:, t, :] + h @ self.W_h
            f_t = _sigmoid(gates[:, 0:H])
            i_t = _sigmoid(gates[:, H : 2 * H])
            g_t = np.tanh(gates[:, 2 * H : 3 * H])
            o_t = _sigmoid(gates[:, 3 * H : 4 * H])

            c = f_t * c + i_t * g_t
            tanh_c = np.tanh(c)
            h = o_t * tanh_c

            logit = (h @ self.W_y + self.b_y).reshape(batch)
            preds[:, t] = _sigmoid(logit)

            if return_cache:
                f_list.append(f_t)
                i_list.append(i_t)
                g_list.append(g_t)
                o_list.append(o_t)
                tanh_c_list.append(tanh_c)
                c_list.append(c)
                h_list.append(h)

        if return_cache:
            cache = {
                "x": x_arr,
                "h_list": h_list,
                "c_list": c_list,
                "f_list": f_list,
                "i_list": i_list,
                "g_list": g_list,
                "o_list": o_list,
                "tanh_c_list": tanh_c_list,
                "preds": preds,
            }
            return preds, cache
        return preds

    def train_step(
        self,
        x: np.ndarray,
        y_true: np.ndarray,
        *,
        lr: float = 0.008,
        clip_norm: float = 5.0,
        weight_decay: float = 1e-5,
    ) -> float:
        """One BPTT + Adam optimization step using MSE loss."""
        preds, cache = self.forward(x, return_cache=True)
        targets = np.asarray(y_true, dtype=np.float64)
        batch, seq_len = targets.shape
        H = self.hidden_size

        diff = preds - targets
        loss = float(np.mean(diff * diff))
        # dL/d(preds)
        d_preds = (2.0 / (batch * seq_len)) * diff

        dW_x = np.zeros_like(self.W_x)
        dW_h = np.zeros_like(self.W_h)
        db = np.zeros_like(self.b)
        dW_y = np.zeros_like(self.W_y)
        db_y = np.zeros_like(self.b_y)

        dh_next = np.zeros((batch, H), dtype=np.float64)
        dc_next = np.zeros((batch, H), dtype=np.float64)

        x_arr = cache["x"]
        h_list = cache["h_list"]
        c_list = cache["c_list"]
        f_list = cache["f_list"]
        i_list = cache["i_list"]
        g_list = cache["g_list"]
        o_list = cache["o_list"]
        tanh_c_list = cache["tanh_c_list"]

        for t in reversed(range(seq_len)):
            # Output head gradient through sigmoid
            p_t = preds[:, t : t + 1]
            d_logit = d_preds[:, t : t + 1] * p_t * (1.0 - p_t)
            h_t = h_list[t + 1]
            h_prev = h_list[t]
            c_prev = c_list[t]

            dW_y += h_t.T @ d_logit
            db_y += np.sum(d_logit, axis=0)

            dh = d_logit @ self.W_y.T + dh_next

            f_t = f_list[t]
            i_t = i_list[t]
            g_t = g_list[t]
            o_t = o_list[t]
            tanh_c = tanh_c_list[t]

            do = dh * tanh_c
            dc = dh * o_t * (1.0 - tanh_c * tanh_c) + dc_next
            df = dc * c_prev
            di = dc * g_t
            dg = dc * i_t

            # Gate pre-activation gradients
            dg_f = df * f_t * (1.0 - f_t)
            dg_i = di * i_t * (1.0 - i_t)
            dg_g = dg * (1.0 - g_t * g_t)
            dg_o = do * o_t * (1.0 - o_t)
            d_gates = np.concatenate([dg_f, dg_i, dg_g, dg_o], axis=1)

            dW_x += x_arr[:, t, :].T @ d_gates
            dW_h += h_prev.T @ d_gates
            db += np.sum(d_gates, axis=0)

            dh_next = d_gates @ self.W_h.T
            dc_next = dc * f_t

        grads = {
            "W_x": dW_x + weight_decay * self.W_x,
            "W_h": dW_h + weight_decay * self.W_h,
            "b": db,
            "W_y": dW_y + weight_decay * self.W_y,
            "b_y": db_y,
        }

        # Global L2 gradient clipping
        total_norm_sq = sum(float(np.sum(g * g)) for g in grads.values())
        total_norm = math.sqrt(total_norm_sq)
        if total_norm > clip_norm:
            scale = clip_norm / (total_norm + 1e-12)
            for key in grads:
                grads[key] = grads[key] * scale

        # Adam update
        self._adam_t += 1
        beta1, beta2, eps = 0.9, 0.999, 1e-8
        params = self._params_dict()
        for name, param in params.items():
            g = grads[name]
            if name not in self._m:
                self._m[name] = np.zeros_like(param)
                self._v[name] = np.zeros_like(param)
            self._m[name] = beta1 * self._m[name] + (1.0 - beta1) * g
            self._v[name] = beta2 * self._v[name] + (1.0 - beta2) * (g * g)
            m_hat = self._m[name] / (1.0 - beta1 ** self._adam_t)
            v_hat = self._v[name] / (1.0 - beta2 ** self._adam_t)
            param -= lr * m_hat / (np.sqrt(v_hat) + eps)

        return loss

    def save(self, weights_path: Path, meta_path: Path | None = None, metadata: dict[str, Any] | None = None) -> None:
        weights_path = Path(weights_path)
        weights_path.parent.mkdir(parents=True, exist_ok=True)
        np.savez_compressed(
            weights_path,
            input_dim=np.array([self.input_dim], dtype=np.int32),
            hidden_size=np.array([self.hidden_size], dtype=np.int32),
            W_x=self.W_x,
            W_h=self.W_h,
            b=self.b,
            W_y=self.W_y,
            b_y=self.b_y,
        )
        if meta_path is not None and metadata is not None:
            meta_path = Path(meta_path)
            meta_path.parent.mkdir(parents=True, exist_ok=True)
            meta_path.write_text(json.dumps(metadata, indent=2), encoding="utf-8")

    @classmethod
    def load(cls, weights_path: Path) -> "LSTMSuitabilityNet":
        path = Path(weights_path)
        if not path.is_file():
            raise FileNotFoundError(f"LSTM weights file not found: {path.name}")
        with np.load(path, allow_pickle=False) as data:
            input_dim = int(data["input_dim"][0])
            hidden_size = int(data["hidden_size"][0])
            net = cls(input_dim=input_dim, hidden_size=hidden_size)
            net.W_x = data["W_x"].astype(np.float64)
            net.W_h = data["W_h"].astype(np.float64)
            net.b = data["b"].astype(np.float64)
            net.W_y = data["W_y"].astype(np.float64)
            net.b_y = data["b_y"].astype(np.float64)
        return net


# ---------------------------------------------------------------------------
# MSB-Invariant Block Feature Extraction
# ---------------------------------------------------------------------------


def extract_block_features_msb_invariant(
    rgb_array: np.ndarray,
    block_size: int = 8,
) -> tuple[np.ndarray, int, int]:
    """Compute `(n_rows, n_cols, 6)` block features strictly from bits 1..7 (MSB plane).

    Masking bit 0 guarantees that LSB embedding does NOT alter any input feature,
    so the LSTM suitability scores and block ranking are bit-exact identical
    during encoding and decoding.
    """
    if rgb_array.ndim != 3 or rgb_array.shape[2] < 3:
        raise ValueError("Expected RGB uint8 image array with shape (H, W, 3+).")

    h, w = rgb_array.shape[:2]
    n_rows = h // block_size
    n_cols = w // block_size
    if n_rows < 1 or n_cols < 1:
        raise ValueError(
            f"Image dimensions ({w}x{h}) are too small for {block_size}x{block_size} LSTM blocks."
        )

    # Zero out LSB (bit 0) so embedding never perturbs feature values
    msb_rgb = (rgb_array[: n_rows * block_size, : n_cols * block_size, :3] & 0xFE).astype(np.float64)
    gray = 0.299 * msb_rgb[:, :, 0] + 0.587 * msb_rgb[:, :, 1] + 0.114 * msb_rgb[:, :, 2]

    # Reshape into (n_rows, n_cols, block_size, block_size)
    blocks = gray.reshape(n_rows, block_size, n_cols, block_size).transpose(0, 2, 1, 3)

    mean = blocks.mean(axis=(2, 3))
    std = blocks.std(axis=(2, 3))
    dx = np.abs(blocks[:, :, :, 1:] - blocks[:, :, :, :-1]).mean(axis=(2, 3))
    dy = np.abs(blocks[:, :, 1:, :] - blocks[:, :, :-1, :]).mean(axis=(2, 3))
    dyn_range = blocks.max(axis=(2, 3)) - blocks.min(axis=(2, 3))
    hf_residual = np.abs(blocks - mean[:, :, None, None]).mean(axis=(2, 3))

    features = np.stack(
        [
            np.clip(mean / 255.0, 0.0, 1.0),
            np.clip(std / 128.0, 0.0, 1.0),
            np.clip(dx / 255.0, 0.0, 1.0),
            np.clip(dy / 255.0, 0.0, 1.0),
            np.clip(dyn_range / 255.0, 0.0, 1.0),
            np.clip(hf_residual / 128.0, 0.0, 1.0),
        ],
        axis=-1,
    )
    return features, n_rows, n_cols


# ---------------------------------------------------------------------------
# Payload Framing & Optional Passphrase Encryption
# ---------------------------------------------------------------------------


def build_payload_frame(payload: bytes, passphrase: str | None = None) -> tuple[bytes, bool, str]:
    """Wrap raw payload bytes in a self-describing frame with CRC32 integrity check."""
    if not payload:
        raise ValueError("Payload must not be empty.")

    crc = zlib.crc32(payload) & 0xFFFFFFFF
    crc_hex = f"{crc:08x}"
    clean_pass = (passphrase or "").strip()

    if clean_pass:
        flags = FRAME_VERSION | FLAG_ENCRYPTED
        salt = secrets.token_bytes(SALT_BYTES)
        keystream = _sha256_keystream(clean_pass, salt, len(payload))
        body = salt + _xor_bytes(payload, keystream)
        encrypted = True
    else:
        flags = FRAME_VERSION
        body = payload
        encrypted = False

    header = FRAME_MAGIC + struct.pack(">BI", flags, len(payload))
    frame = header + body + struct.pack(">I", crc)
    return frame, encrypted, crc_hex


def parse_payload_frame(
    read_bytes_fn,
    total_capacity_bytes: int,
    passphrase: str | None = None,
) -> tuple[bytes, bool, str]:
    """Read and validate a framed payload lazily from a bit-extraction callback.

    `read_bytes_fn(offset_byte, count)` returns `bytes` starting at `offset_byte`.
    """
    if total_capacity_bytes < HEADER_BYTES + CRC_BYTES + 1:
        raise ValueError("Image capacity is too small to contain an LSTM steganography frame.")

    header = read_bytes_fn(0, HEADER_BYTES)
    if header[:4] != FRAME_MAGIC:
        raise ValueError(
            "No valid LSTM steganography payload found in this image "
            "(missing LSTM frame signature)."
        )

    flags, payload_len = struct.unpack(">BI", header[4:9])
    version = flags & 0xF0
    if version != FRAME_VERSION:
        raise ValueError(f"Unsupported steganography frame version: 0x{version:02x}.")

    encrypted = bool(flags & FLAG_ENCRYPTED)
    if payload_len <= 0:
        raise ValueError("Corrupted steganography frame: invalid payload length.")

    body_len = (SALT_BYTES + payload_len) if encrypted else payload_len
    total_frame_len = HEADER_BYTES + body_len + CRC_BYTES
    if total_frame_len > total_capacity_bytes:
        raise ValueError("Corrupted steganography frame: declared length exceeds image capacity.")

    rest = read_bytes_fn(HEADER_BYTES, body_len + CRC_BYTES)
    body = rest[:body_len]
    stored_crc = struct.unpack(">I", rest[body_len:])[0]

    if encrypted:
        clean_pass = (passphrase or "").strip()
        if not clean_pass:
            raise ValueError(
                "This hidden payload is passphrase-protected. Please provide the passphrase."
            )
        salt = body[:SALT_BYTES]
        ciphertext = body[SALT_BYTES:]
        keystream = _sha256_keystream(clean_pass, salt, payload_len)
        plaintext = _xor_bytes(ciphertext, keystream)
    else:
        plaintext = body

    computed_crc = zlib.crc32(plaintext) & 0xFFFFFFFF
    if computed_crc != stored_crc:
        if encrypted:
            raise ValueError(
                "Integrity check (CRC32) failed — incorrect passphrase or tampered stego image."
            )
        raise ValueError(
            "Integrity check (CRC32) failed — stego image may be corrupted or modified."
        )

    return plaintext, encrypted, f"{computed_crc:08x}"


# ---------------------------------------------------------------------------
# Image Quality & Suitability Metrics
# ---------------------------------------------------------------------------


def compute_mse(original_rgb: np.ndarray, stego_rgb: np.ndarray) -> float:
    diff = original_rgb[:, :, :3].astype(np.float64) - stego_rgb[:, :, :3].astype(np.float64)
    return float(np.mean(diff * diff))


def compute_psnr(original_rgb: np.ndarray, stego_rgb: np.ndarray) -> float:
    mse = compute_mse(original_rgb, stego_rgb)
    if mse <= 1e-12:
        return 100.0
    return float(20.0 * math.log10(255.0 / math.sqrt(mse)))


def compute_ssim(original_rgb: np.ndarray, stego_rgb: np.ndarray) -> float:
    """Compute mean block-wise luminance SSIM (fast pure-NumPy implementation)."""
    g1 = (
        0.299 * original_rgb[:, :, 0]
        + 0.587 * original_rgb[:, :, 1]
        + 0.114 * original_rgb[:, :, 2]
    ).astype(np.float64)
    g2 = (
        0.299 * stego_rgb[:, :, 0]
        + 0.587 * stego_rgb[:, :, 1]
        + 0.114 * stego_rgb[:, :, 2]
    ).astype(np.float64)

    win = 8
    h = (g1.shape[0] // win) * win
    w = (g1.shape[1] // win) * win
    if h < win or w < win:
        return 1.0 if np.array_equal(g1, g2) else 0.0

    b1 = g1[:h, :w].reshape(h // win, win, w // win, win).transpose(0, 2, 1, 3)
    b2 = g2[:h, :w].reshape(h // win, win, w // win, win).transpose(0, 2, 1, 3)

    mu1 = b1.mean(axis=(2, 3))
    mu2 = b2.mean(axis=(2, 3))
    var1 = b1.var(axis=(2, 3))
    var2 = b2.var(axis=(2, 3))
    cov12 = ((b1 - mu1[:, :, None, None]) * (b2 - mu2[:, :, None, None])).mean(axis=(2, 3))

    c1 = (0.01 * 255.0) ** 2
    c2 = (0.03 * 255.0) ** 2
    num = (2.0 * mu1 * mu2 + c1) * (2.0 * cov12 + c2)
    den = (mu1 * mu1 + mu2 * mu2 + c1) * (var1 + var2 + c2)
    return float(np.mean(num / den))


def render_suitability_heatmap_data_url(
    scores: np.ndarray,
    selected_mask: np.ndarray | None = None,
    max_preview_px: int = 320,
) -> str:
    """Render an RGB PNG heatmap data URL visualizing LSTM block suitability scores."""
    s = np.clip(scores, 0.0, 1.0)
    # Dark navy (low) -> steel blue -> cyan -> emerald (high)
    r = np.interp(s, [0.0, 0.45, 0.8, 1.0], [15, 30, 14, 16]).astype(np.uint8)
    g = np.interp(s, [0.0, 0.45, 0.8, 1.0], [23, 64, 165, 185]).astype(np.uint8)
    b = np.interp(s, [0.0, 0.45, 0.8, 1.0], [42, 175, 233, 129]).astype(np.uint8)

    if selected_mask is not None:
        # Subtle bright highlight tint on blocks selected to carry payload bits
        sel = selected_mask.astype(bool)
        r = np.where(sel, np.minimum(255, r.astype(np.int16) + 55).astype(np.uint8), r)
        g = np.where(sel, np.minimum(255, g.astype(np.int16) + 35).astype(np.uint8), g)

    rgb = np.stack([r, g, b], axis=-1)
    img = Image.fromarray(rgb, mode="RGB")
    n_rows, n_cols = s.shape
    scale = max(1, min(16, max_preview_px // max(n_rows, n_cols, 1)))
    img = img.resize((max(64, n_cols * scale), max(64, n_rows * scale)), Image.Resampling.NEAREST)

    buf = io.BytesIO()
    img.save(buf, format="PNG")
    b64 = base64.b64encode(buf.getvalue()).decode("ascii")
    return f"data:image/png;base64,{b64}"


# ---------------------------------------------------------------------------
# Public Configuration & Module Interface
# ---------------------------------------------------------------------------


@dataclass(frozen=True)
class SteganographyConfig:
    """Configuration for the NumPy LSTM-guided adaptive LSB steganography engine."""

    cover_image_formats: tuple[str, ...] = (".png", ".bmp")
    max_payload_bytes: int = 65536
    block_size: int = 8
    hidden_size: int = 32
    model_path: Path | None = DEFAULT_MODEL_PATH
    meta_path: Path | None = DEFAULT_META_PATH
    metadata: dict[str, Any] = field(default_factory=dict)


class LSTMSteganographyModule:
    """Trained pure-NumPy LSTM-guided adaptive LSB image steganography module."""

    def __init__(self, config: SteganographyConfig | None = None) -> None:
        self.config = config or SteganographyConfig()
        self.model: LSTMSuitabilityNet | None = None
        self.model_trained: bool = False
        self.training_metadata: dict[str, Any] = {}

        if self.config.model_path and Path(self.config.model_path).is_file():
            self.load_model(Path(self.config.model_path), self.config.meta_path)

    def load_model(self, model_path: Path, meta_path: Path | None = None) -> None:
        """Load trained pure-NumPy LSTM weights and optional training metadata JSON."""
        path = Path(model_path)
        self.model = LSTMSuitabilityNet.load(path)
        self.model_trained = True

        resolved_meta = Path(meta_path) if meta_path else path.with_name(DEFAULT_META_PATH.name)
        if resolved_meta.is_file():
            try:
                self.training_metadata = json.loads(resolved_meta.read_text(encoding="utf-8"))
            except (json.JSONDecodeError, OSError):
                self.training_metadata = {}
        else:
            self.training_metadata = {}

    def _require_model(self) -> LSTMSuitabilityNet:
        if not self.model_trained or self.model is None:
            raise RuntimeError(
                "Trained LSTM steganography weights are not loaded. "
                "Run `python backend/scripts/train_lstm_stego.py` to train and save the model."
            )
        return self.model

    def get_status(self) -> dict[str, Any]:
        """Report honest operational status and training metrics of the LSTM module."""
        model_exists = bool(
            self.config.model_path and Path(self.config.model_path).is_file()
        )
        return {
            "module": "lstm_steganography",
            "optional": True,
            "required_for_core_pipeline": False,
            "status": "ready" if self.model_trained else "experimental_untrained",
            "model_trained": self.model_trained,
            "model_artifact_found": model_exists,
            "architecture": (
                f"Pure-NumPy 4-gate LSTM ({self.model.input_dim}->"
                f"{self.model.hidden_size}->1) + MSB-invariant adaptive LSB"
                if self.model is not None
                else "Pure-NumPy 4-gate LSTM (not loaded)"
            ),
            "param_count": self.model.param_count if self.model is not None else 0,
            "block_size": self.config.block_size,
            "max_payload_bytes": self.config.max_payload_bytes,
            "max_cover_size_mb": MAX_COVER_BYTES // (1024 * 1024),
            "supported_cover_formats": list(self.config.cover_image_formats),
            "training_metrics": self.training_metadata or None,
            "note": (
                "Real trained pure-NumPy 4-gate LSTM guiding MSB-invariant adaptive "
                "LSB embedding (trained on a synthetic multi-texture dataset). "
                "This is NOT an end-to-end deep autoencoder (e.g., HiDDeN/SteganoGAN). "
                "Core evidence preservation and blockchain verification operate "
                "independently of this module."
                if self.model_trained
                else "No trained LSTM steganography model is currently loaded. "
                "Run backend/scripts/train_lstm_stego.py to train it."
            ),
        }

    def validate_cover_image(self, image_path: Path) -> bool:
        """Verify candidate cover image exists and uses a lossless supported format."""
        path = Path(image_path)
        if not path.is_file():
            raise FileNotFoundError(f"Cover image not found: {path.name}")
        if path.suffix.lower() not in self.config.cover_image_formats:
            allowed = ", ".join(self.config.cover_image_formats)
            raise ValueError(
                f"Cover image format '{path.suffix.lower()}' is unsuitable for "
                f"steganography. Lossy formats destroy hidden LSB bits. "
                f"Use lossless formats: {allowed}."
            )
        return True

    def _decode_lossless_image(self, image_bytes: bytes, filename: str | None) -> tuple[np.ndarray, np.ndarray | None, str]:
        """Validate PNG/BMP signature and extension, returning (rgb_array, alpha_or_none, fmt)."""
        if not image_bytes:
            raise ValueError("Image file is empty.")
        if len(image_bytes) > MAX_COVER_BYTES:
            raise ValueError(
                f"Image exceeds the {MAX_COVER_BYTES // (1024 * 1024)} MB steganography size limit."
            )

        ext = Path(filename or "").suffix.lower()
        if ext and ext not in self.config.cover_image_formats:
            allowed = ", ".join(self.config.cover_image_formats)
            raise ValueError(
                f"Unsupported image format '{ext}'. Only lossless {allowed} images "
                "are supported (lossy formats like JPEG destroy hidden bits)."
            )

        if image_bytes.startswith(PNG_SIGNATURE):
            detected_fmt = "PNG"
        elif image_bytes.startswith(BMP_SIGNATURE):
            detected_fmt = "BMP"
        else:
            raise ValueError(
                "Invalid image signature. Only genuine lossless PNG and BMP files are accepted."
            )

        try:
            with Image.open(io.BytesIO(image_bytes)) as img:
                width, height = img.size
                if width < MIN_IMAGE_DIM or height < MIN_IMAGE_DIM:
                    raise ValueError(
                        f"Image ({width}x{height}) is too small. Minimum size is {MIN_IMAGE_DIM}x{MIN_IMAGE_DIM} pixels."
                    )
                if width > MAX_IMAGE_DIM or height > MAX_IMAGE_DIM:
                    raise ValueError(
                        f"Image ({width}x{height}) exceeds maximum dimension of {MAX_IMAGE_DIM}x{MAX_IMAGE_DIM} pixels."
                    )
                alpha: np.ndarray | None = None
                if img.mode in ("RGBA", "LA") or (img.mode == "P" and "transparency" in img.info):
                    rgba = np.array(img.convert("RGBA"), dtype=np.uint8)
                    rgb = rgba[:, :, :3].copy()
                    alpha = rgba[:, :, 3].copy()
                else:
                    rgb = np.array(img.convert("RGB"), dtype=np.uint8).copy()
        except ValueError:
            raise
        except Exception as exc:
            raise ValueError(f"Could not decode image file: {exc}") from exc

        return rgb, alpha, detected_fmt

    def _score_and_rank_blocks(self, rgb: np.ndarray) -> tuple[np.ndarray, np.ndarray, int, int]:
        """Run the trained LSTM across MSB-invariant block rows and rank blocks descending."""
        model = self._require_model()
        bs = self.config.block_size
        features, n_rows, n_cols = extract_block_features_msb_invariant(rgb, block_size=bs)
        # Batched row-wise LSTM inference: (n_rows, n_cols, 6) -> (n_rows, n_cols)
        scores = model.forward(features)
        flat_scores = scores.reshape(-1)
        # Deterministic descending ranking; stable sort breaks ties by block index
        ranked_indices = np.argsort(-flat_scores, kind="stable")
        return scores, ranked_indices, n_rows, n_cols

    def _block_capacity_bytes(self, n_rows: int, n_cols: int) -> int:
        bs = self.config.block_size
        total_bits = n_rows * n_cols * bs * bs * 3
        return total_bits // 8

    def _get_block_slice(self, block_idx: int, n_cols: int) -> tuple[int, int, int, int]:
        bs = self.config.block_size
        r = block_idx // n_cols
        c = block_idx % n_cols
        return r * bs, (r + 1) * bs, c * bs, (c + 1) * bs

    def inspect_capacity(self, image_bytes: bytes, filename: str | None = None) -> dict[str, Any]:
        """Inspect a candidate cover image and return LSTM capacity & suitability stats."""
        rgb, _alpha, detected_fmt = self._decode_lossless_image(image_bytes, filename)
        scores, _ranked, n_rows, n_cols = self._score_and_rank_blocks(rgb)
        raw_cap = self._block_capacity_bytes(n_rows, n_cols)
        usable_unencrypted = max(0, min(self.config.max_payload_bytes, raw_cap - (HEADER_BYTES + CRC_BYTES)))
        usable_encrypted = max(0, min(self.config.max_payload_bytes, raw_cap - (HEADER_BYTES + SALT_BYTES + CRC_BYTES)))

        h, w = rgb.shape[:2]
        return {
            "width": int(w),
            "height": int(h),
            "detected_format": detected_fmt,
            "block_size": self.config.block_size,
            "blocks_total": int(n_rows * n_cols),
            "raw_capacity_bytes": int(raw_cap),
            "max_payload_bytes": int(usable_unencrypted),
            "max_encrypted_payload_bytes": int(usable_encrypted),
            "mean_suitability_score": round(float(scores.mean()), 4),
            "min_suitability_score": round(float(scores.min()), 4),
            "max_suitability_score": round(float(scores.max()), 4),
            "cover_sha256": hashlib.sha256(image_bytes).hexdigest(),
            "heatmap_data_url": render_suitability_heatmap_data_url(scores),
        }

    def embed_bytes(
        self,
        cover_bytes: bytes,
        filename: str | None,
        payload: bytes,
        *,
        passphrase: str | None = None,
        output_format: str = "png",
    ) -> tuple[bytes, dict[str, Any]]:
        """Embed `payload` into a lossless PNG/BMP cover image using trained LSTM block ranking."""
        out_fmt = (output_format or "png").strip().lower().lstrip(".")
        if out_fmt not in ("png", "bmp"):
            raise ValueError("Output format must be 'png' or 'bmp' (lossless).")

        if not payload:
            raise ValueError("Payload must not be empty.")
        if len(payload) > self.config.max_payload_bytes:
            raise ValueError(
                f"Payload ({len(payload)} bytes) exceeds maximum allowed limit "
                f"of {self.config.max_payload_bytes} bytes."
            )

        rgb, alpha, detected_fmt = self._decode_lossless_image(cover_bytes, filename)
        scores, ranked_indices, n_rows, n_cols = self._score_and_rank_blocks(rgb)
        raw_cap = self._block_capacity_bytes(n_rows, n_cols)

        frame, encrypted, crc_hex = build_payload_frame(payload, passphrase=passphrase)
        if len(frame) > raw_cap:
            overhead = len(frame) - len(payload)
            max_fit = max(0, raw_cap - overhead)
            raise ValueError(
                f"Payload ({len(payload)} bytes + {overhead} bytes header/CRC) exceeds "
                f"cover image capacity ({raw_cap} bytes). Maximum payload for this image is {max_fit} bytes."
            )

        # Convert frame bytes to flat uint8 bit stream (MSB first per byte)
        frame_bits = np.unpackbits(np.frombuffer(frame, dtype=np.uint8))
        total_bits_to_write = int(frame_bits.size)
        bs = self.config.block_size
        bits_per_block = bs * bs * 3

        stego_rgb = rgb.copy()
        selected_mask = np.zeros(n_rows * n_cols, dtype=bool)
        cursor = 0
        blocks_used = 0

        for idx in ranked_indices:
            if cursor >= total_bits_to_write:
                break
            r0, r1, c0, c1 = self._get_block_slice(int(idx), n_cols)
            chunk_len = min(bits_per_block, total_bits_to_write - cursor)
            flat_block = stego_rgb[r0:r1, c0:c1, :].reshape(-1)
            flat_block[:chunk_len] = (flat_block[:chunk_len] & 0xFE) | frame_bits[cursor : cursor + chunk_len]
            stego_rgb[r0:r1, c0:c1, :] = flat_block.reshape(bs, bs, 3)
            selected_mask[int(idx)] = True
            cursor += chunk_len
            blocks_used += 1

        # Encode lossless output image (BMP does not reliably keep alpha across viewers)
        if out_fmt == "png" and alpha is not None:
            out_img = Image.fromarray(np.dstack([stego_rgb, alpha]), mode="RGBA")
        else:
            out_img = Image.fromarray(stego_rgb, mode="RGB")

        out_buf = io.BytesIO()
        out_img.save(out_buf, format=out_fmt.upper())
        stego_bytes = out_buf.getvalue()

        # Verify bit-exact round-trip recovery on the encoded output bytes
        round_trip = self.extract_bytes(stego_bytes, f"verify.{out_fmt}", passphrase=passphrase)
        rt_payload = round_trip["payload_bytes"]
        round_trip_ok = rt_payload == payload
        ber = 0.0 if round_trip_ok else 1.0

        flat_scores = scores.reshape(-1)
        sel_mean = float(flat_scores[selected_mask].mean()) if np.any(selected_mask) else 0.0
        unsel_mask = ~selected_mask
        unsel_mean = float(flat_scores[unsel_mask].mean()) if np.any(unsel_mask) else sel_mean

        mse = compute_mse(rgb, stego_rgb)
        psnr = compute_psnr(rgb, stego_rgb)
        ssim = compute_ssim(rgb, stego_rgb)

        metrics = {
            "width": int(rgb.shape[1]),
            "height": int(rgb.shape[0]),
            "input_format": detected_fmt,
            "output_format": out_fmt.upper(),
            "payload_bytes": len(payload),
            "frame_bytes": len(frame),
            "capacity_bytes": int(raw_cap),
            "utilization_pct": round((len(frame) / raw_cap) * 100.0, 4) if raw_cap else 0.0,
            "blocks_total": int(n_rows * n_cols),
            "blocks_used": int(blocks_used),
            "selected_blocks_mean_score": round(sel_mean, 4),
            "unselected_blocks_mean_score": round(unsel_mean, 4),
            "mse": round(mse, 6),
            "psnr_db": round(psnr, 2),
            "ssim": round(ssim, 6),
            "ber": ber,
            "encrypted": encrypted,
            "crc32": crc_hex,
            "cover_sha256": hashlib.sha256(cover_bytes).hexdigest(),
            "stego_sha256": hashlib.sha256(stego_bytes).hexdigest(),
            "payload_sha256": hashlib.sha256(payload).hexdigest(),
            "round_trip_verified": round_trip_ok,
            "heatmap_data_url": render_suitability_heatmap_data_url(
                scores,
                selected_mask=selected_mask.reshape(n_rows, n_cols),
            ),
        }
        return stego_bytes, metrics

    def extract_bytes(
        self,
        stego_bytes: bytes,
        filename: str | None = None,
        *,
        passphrase: str | None = None,
    ) -> dict[str, Any]:
        """Extract and verify a hidden framed payload using the trained LSTM model."""
        rgb, _alpha, detected_fmt = self._decode_lossless_image(stego_bytes, filename)
        scores, ranked_indices, n_rows, n_cols = self._score_and_rank_blocks(rgb)
        raw_cap = self._block_capacity_bytes(n_rows, n_cols)
        bs = self.config.block_size
        bits_per_block = bs * bs * 3

        def _read_bytes(byte_offset: int, byte_count: int) -> bytes:
            start_bit = byte_offset * 8
            end_bit = (byte_offset + byte_count) * 8
            start_blk_pos = start_bit // bits_per_block
            end_blk_pos = (end_bit - 1) // bits_per_block

            bits_chunks: list[np.ndarray] = []
            for blk_pos in range(start_blk_pos, end_blk_pos + 1):
                idx = int(ranked_indices[blk_pos])
                r0, r1, c0, c1 = self._get_block_slice(idx, n_cols)
                flat_lsb = (rgb[r0:r1, c0:c1, :].reshape(-1) & 1).astype(np.uint8)
                blk_bit_start = blk_pos * bits_per_block
                lo = max(0, start_bit - blk_bit_start)
                hi = min(bits_per_block, end_bit - blk_bit_start)
                bits_chunks.append(flat_lsb[lo:hi])

            all_bits = np.concatenate(bits_chunks)
            return np.packbits(all_bits).tobytes()

        payload_bytes, encrypted, crc_hex = parse_payload_frame(
            _read_bytes,
            total_capacity_bytes=raw_cap,
            passphrase=passphrase,
        )

        # Decode UTF-8 text view when possible
        try:
            payload_text: str | None = payload_bytes.decode("utf-8")
            is_utf8 = True
        except UnicodeDecodeError:
            payload_text = None
            is_utf8 = False

        return {
            "payload_bytes": payload_bytes,
            "payload_text": payload_text,
            "is_utf8": is_utf8,
            "payload_size_bytes": len(payload_bytes),
            "payload_sha256": hashlib.sha256(payload_bytes).hexdigest(),
            "crc32": crc_hex,
            "crc32_valid": True,
            "encrypted": encrypted,
            "detected_format": detected_fmt,
            "width": int(rgb.shape[1]),
            "height": int(rgb.shape[0]),
            "blocks_total": int(n_rows * n_cols),
            "mean_suitability_score": round(float(scores.mean()), 4),
            "stego_sha256": hashlib.sha256(stego_bytes).hexdigest(),
        }

    def embed_payload(
        self,
        cover_image_path: Path,
        payload: bytes,
        output_path: Path,
        *,
        passphrase: str | None = None,
    ) -> Path:
        """File-path wrapper around `embed_bytes`."""
        self.validate_cover_image(cover_image_path)
        out_path = Path(output_path)
        out_ext = out_path.suffix.lower().lstrip(".") or "png"
        stego_bytes, _metrics = self.embed_bytes(
            Path(cover_image_path).read_bytes(),
            Path(cover_image_path).name,
            payload,
            passphrase=passphrase,
            output_format=out_ext,
        )
        out_path.parent.mkdir(parents=True, exist_ok=True)
        out_path.write_bytes(stego_bytes)
        return out_path

    def extract_payload(
        self,
        stego_image_path: Path,
        *,
        passphrase: str | None = None,
    ) -> bytes:
        """File-path wrapper around `extract_bytes`."""
        self.validate_cover_image(stego_image_path)
        res = self.extract_bytes(
            Path(stego_image_path).read_bytes(),
            Path(stego_image_path).name,
            passphrase=passphrase,
        )
        return res["payload_bytes"]
