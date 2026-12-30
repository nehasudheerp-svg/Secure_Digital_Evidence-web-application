"""Train the pure-NumPy 4-gate LSTM block-suitability network for steganography.

Generates a deterministic synthetic multi-texture image dataset (smooth gradients,
natural-like blobs, hard edges/checkerboards, text-like high-contrast strips,
and noisy/textured regions), computes HVS-inspired suitability targets that
reward high local texture/edges while penalizing flat smooth regions, trains the
LSTM with exact BPTT + Adam, verifies embed/extract round-trip metrics, and
saves checkpoint files under `backend/ml_models/`.

Run from project root or backend/:
    python backend/scripts/train_lstm_stego.py
"""

from __future__ import annotations

import io
import math
import sys
import time
from datetime import datetime, timezone
from pathlib import Path

import numpy as np
from PIL import Image

BACKEND_DIR = Path(__file__).resolve().parent.parent
if str(BACKEND_DIR) not in sys.path:
    sys.path.insert(0, str(BACKEND_DIR))

from steganography import (  # noqa: E402
    DEFAULT_META_PATH,
    DEFAULT_MODEL_PATH,
    FEATURE_DIM,
    LSTMSteganographyModule,
    LSTMSuitabilityNet,
    SteganographyConfig,
    extract_block_features_msb_invariant,
)


def _generate_synthetic_rgb(rng: np.random.Generator, size: int = 128, kind: int = 0) -> np.ndarray:
    """Create diverse synthetic RGB images spanning smooth to heavily textured regions."""
    yy, xx = np.mgrid[0:size, 0:size].astype(np.float64)
    norm_x = xx / max(size - 1, 1)
    norm_y = yy / max(size - 1, 1)

    if kind == 0:
        # Smooth sky/wall gradient
        base = 40.0 + 180.0 * (0.6 * norm_x + 0.4 * norm_y)
        r = base + rng.uniform(-15, 15)
        g = base * 0.9 + 15.0
        b = 220.0 - base * 0.5
        img = np.stack([r, g, b], axis=-1)
    elif kind == 1:
        # Mixed smooth half + noisy texture half
        img = np.empty((size, size, 3), dtype=np.float64)
        base = 120.0 + 50.0 * np.sin(2.0 * math.pi * norm_y)
        img[:, :, 0] = base
        img[:, :, 1] = base * 0.95
        img[:, :, 2] = base * 1.05
        split = int(rng.integers(size // 4, 3 * size // 4))
        noise_amp = rng.uniform(18.0, 55.0)
        noise = rng.normal(0.0, noise_amp, (size, size - split, 3))
        if rng.random() < 0.5:
            img[:, split:, :] += noise
        else:
            img[:, :split, :] += rng.normal(0.0, noise_amp, (size, split, 3))
    elif kind == 2:
        # Checkerboard / architectural edge texture
        cell = int(rng.choice([2, 3, 4, 6, 8]))
        pat = (((xx // cell) + (yy // cell)) % 2).astype(np.float64)
        lo = rng.uniform(25.0, 90.0)
        hi = rng.uniform(160.0, 235.0)
        img = np.stack(
            [
                lo + (hi - lo) * pat,
                lo * 0.9 + (hi - lo) * pat * 0.92,
                lo * 1.1 + (hi - lo) * pat * 0.85,
            ],
            axis=-1,
        )
        img += rng.normal(0.0, rng.uniform(2.0, 12.0), img.shape)
    elif kind == 3:
        # Document / text-like horizontal high-contrast strips on light background
        img = np.full((size, size, 3), rng.uniform(210.0, 245.0), dtype=np.float64)
        for row in range(6, size - 6, int(rng.integers(10, 16))):
            x_start = int(rng.integers(4, 24))
            x_end = int(rng.integers(size // 2, size - 4))
            if rng.random() < 0.85:
                strokes = rng.random((4, x_end - x_start)) < rng.uniform(0.35, 0.7)
                img[row : row + 4, x_start:x_end, :] -= strokes[:, :, None] * rng.uniform(130.0, 190.0)
    else:
        # Multi-frequency organic wave + localized noise patches
        f1 = rng.uniform(1.0, 6.0)
        f2 = rng.uniform(4.0, 16.0)
        wave = 128.0 + 45.0 * np.sin(2.0 * math.pi * f1 * norm_x + rng.uniform(0, 6.28))
        wave += 35.0 * np.cos(2.0 * math.pi * f2 * norm_y + rng.uniform(0, 6.28))
        img = np.stack([wave, wave * 0.88 + 20.0, wave * 0.78 + 35.0], axis=-1)
        for _ in range(int(rng.integers(2, 6))):
            r0 = int(rng.integers(0, size - 24))
            c0 = int(rng.integers(0, size - 24))
            rh = int(rng.integers(16, 48))
            cw = int(rng.integers(16, 48))
            patch = img[r0 : r0 + rh, c0 : c0 + cw, :]
            img[r0 : r0 + rh, c0 : c0 + cw, :] = patch + rng.normal(0.0, rng.uniform(15.0, 45.0), patch.shape)

    return np.clip(img, 0, 255).astype(np.uint8)


def _compute_hvs_target_scores(features: np.ndarray) -> np.ndarray:
    """Compute contextual HVS suitability target scores in [0.02, 0.98] for `(n_rows, n_cols, 6)`.

    Smooth/flat blocks receive low scores; textured, edge-rich, high-frequency
    blocks receive high scores. Incorporates mild left-to-right exponential
    smoothing so sequential context (the LSTM's strength) is meaningfully modeled.
    """
    mean = features[:, :, 0]
    std = features[:, :, 1]
    dx = features[:, :, 2]
    dy = features[:, :, 3]
    dyn_range = features[:, :, 4]
    hf = features[:, :, 5]

    # Mildly penalize extreme clipped blacks/whites (more visible flips at boundaries)
    luminance_comfort = 1.0 - 0.55 * np.power(np.abs(mean - 0.5) * 2.0, 2.2)

    raw_complexity = (
        0.28 * std
        + 0.22 * dx
        + 0.22 * dy
        + 0.14 * dyn_range
        + 0.30 * hf
    ) * luminance_comfort

    # Map cleanly into (0, 1) with steep discrimination between flat and textured blocks
    instant = 1.0 / (1.0 + np.exp(-8.5 * (raw_complexity - 0.16)))

    # Sequential horizontal context smoothing (causal, matching forward LSTM scan)
    n_rows, n_cols = instant.shape
    targets = np.empty_like(instant)
    prev = instant[:, 0]
    targets[:, 0] = prev
    for t in range(1, n_cols):
        cur = 0.80 * instant[:, t] + 0.20 * prev
        targets[:, t] = cur
        prev = cur

    return np.clip(targets, 0.02, 0.98)


def _build_dataset(num_images: int, size: int, seed: int) -> tuple[np.ndarray, np.ndarray]:
    rng = np.random.default_rng(seed)
    all_x: list[np.ndarray] = []
    all_y: list[np.ndarray] = []
    for i in range(num_images):
        rgb = _generate_synthetic_rgb(rng, size=size, kind=i % 5)
        feats, _nr, _nc = extract_block_features_msb_invariant(rgb, block_size=8)
        targets = _compute_hvs_target_scores(feats)
        all_x.append(feats)
        all_y.append(targets)
    return np.concatenate(all_x, axis=0), np.concatenate(all_y, axis=0)


def _pearson_corr(a: np.ndarray, b: np.ndarray) -> float:
    af = a.reshape(-1)
    bf = b.reshape(-1)
    if np.std(af) < 1e-12 or np.std(bf) < 1e-12:
        return 0.0
    return float(np.corrcoef(af, bf)[0, 1])


def train() -> None:
    t0 = time.perf_counter()
    seed = 2026
    hidden_size = 32
    epochs = 35
    batch_size = 64
    lr_init = 0.012

    print("Generating synthetic multi-texture block dataset...")
    X_train, y_train = _build_dataset(num_images=50, size=128, seed=seed)
    X_val, y_val = _build_dataset(num_images=12, size=128, seed=seed + 999)
    print(f"Dataset shapes: train={X_train.shape}, val={X_val.shape}")

    net = LSTMSuitabilityNet(input_dim=FEATURE_DIM, hidden_size=hidden_size, seed=seed)
    print(f"Initialized pure-NumPy 4-gate LSTM: params={net.param_count}")

    initial_val_preds = net.forward(X_val)
    initial_val_loss = float(np.mean((initial_val_preds - y_val) ** 2))

    rng = np.random.default_rng(seed)
    n_train = X_train.shape[0]
    history_train: list[float] = []
    history_val: list[float] = []

    for epoch in range(1, epochs + 1):
        perm = rng.permutation(n_train)
        lr = lr_init * (0.5 * (1.0 + math.cos(math.pi * (epoch - 1) / epochs)))
        lr = max(lr, 0.0015)

        batch_losses: list[float] = []
        for start in range(0, n_train, batch_size):
            idx = perm[start : start + batch_size]
            loss = net.train_step(X_train[idx], y_train[idx], lr=lr)
            batch_losses.append(loss)

        train_loss = float(np.mean(batch_losses))
        val_preds = net.forward(X_val)
        val_loss = float(np.mean((val_preds - y_val) ** 2))
        history_train.append(train_loss)
        history_val.append(val_loss)

        if epoch in (1, 5, 10, 20, 30, epochs):
            corr = _pearson_corr(val_preds, y_val)
            print(
                f"Epoch {epoch:02d}/{epochs} | lr={lr:.4f} | "
                f"train_mse={train_loss:.6f} | val_mse={val_loss:.6f} | val_r={corr:.4f}"
            )

    final_val_preds = net.forward(X_val)
    final_val_loss = float(np.mean((final_val_preds - y_val) ** 2))
    final_val_mae = float(np.mean(np.abs(final_val_preds - y_val)))
    final_val_corr = _pearson_corr(final_val_preds, y_val)

    metadata = {
        "architecture": "Pure-NumPy 4-gate LSTM (BPTT + Adam)",
        "input_dim": FEATURE_DIM,
        "hidden_size": hidden_size,
        "param_count": net.param_count,
        "block_size": 8,
        "dataset": "Synthetic multi-texture RGB images (gradients, mixed noise, checkerboards, text strips, waves)",
        "train_sequences": int(X_train.shape[0]),
        "val_sequences": int(X_val.shape[0]),
        "sequence_length": int(X_train.shape[1]),
        "epochs": epochs,
        "initial_val_mse": round(initial_val_loss, 6),
        "final_train_mse": round(history_train[-1], 6),
        "final_val_mse": round(final_val_loss, 6),
        "final_val_mae": round(final_val_mae, 6),
        "final_val_pearson_r": round(final_val_corr, 4),
        "trained_at": datetime.now(timezone.utc).isoformat(),
        "training_seconds": round(time.perf_counter() - t0, 2),
        "disclosure": (
            "Trained on synthetic HVS texture-suitability labels to guide MSB-invariant "
            "adaptive LSB embedding; not an end-to-end deep autoencoder (HiDDeN/SteganoGAN)."
        ),
    }

    net.save(DEFAULT_MODEL_PATH, DEFAULT_META_PATH, metadata)
    print(f"\nSaved weights -> {DEFAULT_MODEL_PATH}")
    print(f"Saved metadata -> {DEFAULT_META_PATH}")

    # Run end-to-end embed/extract round-trip verification on a mixed-texture sample image
    sample_rgb = _generate_synthetic_rgb(np.random.default_rng(77), size=256, kind=1)
    sample_buf = io.BytesIO()
    Image.fromarray(sample_rgb, mode="RGB").save(sample_buf, format="PNG")
    sample_bytes = sample_buf.getvalue()

    mod = LSTMSteganographyModule(
        SteganographyConfig(model_path=DEFAULT_MODEL_PATH, meta_path=DEFAULT_META_PATH)
    )
    test_payload = b"EVD-2026-VERIFY|sha256:9f86d081884c7d659a2feaa0c55ad015a3bf4f1b2b0b822cd15d6c15b0f00a08"
    stego_bytes, metrics = mod.embed_bytes(sample_bytes, "sample.png", test_payload, passphrase="demo-key")
    extracted = mod.extract_bytes(stego_bytes, "sample.png", passphrase="demo-key")

    assert extracted["payload_bytes"] == test_payload, "Round-trip payload mismatch!"
    print(
        "\nRound-trip evaluation on 256x256 mixed-texture PNG:\n"
        f"  PSNR: {metrics['psnr_db']} dB | SSIM: {metrics['ssim']} | MSE: {metrics['mse']}\n"
        f"  BER: {metrics['ber']} | Encrypted: {metrics['encrypted']} | CRC32: {metrics['crc32']}\n"
        f"  Selected blocks mean LSTM score:   {metrics['selected_blocks_mean_score']}\n"
        f"  Unselected blocks mean LSTM score: {metrics['unselected_blocks_mean_score']}\n"
        f"  Round-trip verified: {metrics['round_trip_verified']}\n"
        f"Total time: {metadata['training_seconds']} s"
    )


if __name__ == "__main__":
    train()
