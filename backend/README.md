# Secure Digital Evidence Preservation — FastAPI Backend

Final-year academic project backend for:
**"Secure Digital Evidence Preservation Using Blockchain, LSTM-Based Steganography and AI-Powered Chatbot"**

> **Important Disclosure & Limitations**
> - This backend uses a **centralized, tamper-evident Python blockchain simulation persisted in SQLite** (`blockchain_blocks` table).
> - It is **NOT** a real decentralized Ethereum blockchain — there is no peer-to-peer network, mining, distributed consensus, or deployed smart contract node at runtime.
> - Because the ledger resides in a single SQLite database, a privileged attacker with direct write access to the database file could theoretically rewrite the entire chain from scratch. However, any unauthorized modification to individual blocks, timestamps, evidence IDs, evidence hashes, or `previous_hash` links is detected by `GET /api/blockchain/validate`.
> - Actual evidence files are stored **OFF-CHAIN** (`backend/uploads/`). Only the evidence ID and SHA-256 hash are placed inside linked blockchain blocks.
> - The **LSTM steganography module** (`steganography.py`) is **optional and experimental**. No trained LSTM model is bundled yet; core evidence preservation and verification do not depend on it.
> - Legacy files under `contracts/` and `scripts/deploy_contract.py` are kept only as unused reference material — Ganache, Remix, and `web3.py` are no longer required.

---

## 1. Backend Folder Structure

```text
backend/
├── main.py                      # FastAPI entrypoint, CORS, middleware, genesis init, health check
├── config.py                    # Environment-based Pydantic settings
├── database.py                  # SQLAlchemy engine, SQLite foreign keys, session helper
├── models.py                    # ORM models (Users, Evidence, BlockchainBlock, etc.)
├── schemas.py                   # Pydantic v2 request/response schemas
├── auth.py                      # Argon2id password hashing, JWT auth, RBAC & ownership guards
├── forensic.py                  # Audit logging, file validation, magic-byte & path safety
├── blockchain.py                # Re-export compatibility wrapper for blockchain_simulator
├── evidence_service.py          # Off-chain storage, soft delete, transfer & chain verification
├── chatbot.py                   # OpenAI API forensic assistant with authorized DB context
├── steganography.py             # Optional experimental LSTM steganography interface (untrained)
├── requirements.txt             # Python dependencies (web3 removed)
├── .env.example                 # Environment variable template (no real secrets)
├── routers/
│   ├── auth.py                  # /api/auth/*
│   ├── evidence.py              # /api/evidence/*
│   ├── verification.py          # /api/verification/*
│   ├── blockchain.py            # /api/blockchain/*
│   ├── chatbot.py               # /api/chatbot/*
│   └── reports.py               # /api/reports/*
├── services/
│   ├── hash_service.py          # SHA-256 hashing & constant-time comparison
│   ├── blockchain_simulator.py  # SQLite-persisted Python blockchain simulation
│   ├── blockchain_service.py    # Registration, lookups, redaction & audit logging
│   └── report_service.py        # Forensic JSON and PDF report generation
├── tests/
│   └── test_backend.py          # Automated pytest suite (real SQLite chain, no mocks)
├── uploads/                     # Off-chain evidence storage (UUID filenames, never overwritten)
├── reports/                     # Generated JSON/PDF forensic reports
├── logs/                        # app.log and append-style JSON-lines audit.log
├── contracts/                   # Legacy unused Solidity reference (optional)
└── scripts/                     # Legacy unused Ganache deployment script (optional)
```

---

## 2. Python Environment Setup

Requires **Python 3.11+**. No Ganache, Node.js, Remix, or `solc` installation is required for the backend.

```powershell
cd backend
python -m venv venv
.\venv\Scripts\Activate.ps1
python -m pip install --upgrade pip
pip install -r requirements.txt
Copy-Item .env.example .env
```

Generate a persistent `JWT_SECRET_KEY` and paste it into `backend/.env`:

```powershell
python -c "import secrets; print(secrets.token_urlsafe(48))"
```

### Environment Variables (`backend/.env`)

| Variable | Description | Default |
|---|---|---|
| `DATABASE_URL` | SQLite database URL | `sqlite:///./evidence.db` |
| `BLOCKCHAIN_MODE` | Blockchain simulation mode label | `python_simulation` |
| `OPENAI_API_KEY` | OpenAI API key for AI chatbot (backend only!) | *(empty → fallback mode)* |
| `OPENAI_MODEL` | OpenAI chat model | `gpt-4o-mini` |
| `JWT_SECRET_KEY` | Secret used to sign JWT tokens (≥16 chars) | *(ephemeral if blank)* |
| `ACCESS_TOKEN_EXPIRE_MINUTES` | JWT lifetime in minutes | `30` |
| `MAX_UPLOAD_SIZE_MB` | Maximum upload file size | `20` |
| `ALLOWED_EXTENSIONS` | Comma-separated extension allowlist | `.pdf,.jpg,.jpeg,.png,.docx,.txt,.csv,.zip` |
| `CORS_ORIGINS` | Allowed frontend origin(s) | `http://localhost:5173` |
| `LOG_LEVEL` | Logging verbosity | `INFO` |

---

## 3. How the Python Blockchain Simulation Works

Each block persisted in the SQLite `blockchain_blocks` table stores:

- `block_index` — Sequential integer (`0` for Genesis block)
- `timestamp` — Canonical UTC ISO-8601 timestamp string
- `evidence_id` — `"GENESIS"` for block `0`, or unique `EVD-YYYYMMDD-XXXXXXXX`
- `evidence_hash` — 64-char SHA-256 hex digest of the preserved file (`"0"*64` for Genesis)
- `previous_hash` — SHA-256 `current_hash` of the preceding block (`"0"*64` for Genesis)
- `current_hash` — SHA-256 of canonical sorted JSON `{block_index, timestamp, evidence_id, evidence_hash, previous_hash}`

On startup, FastAPI initializes all SQLite tables (`users`, `evidence`, `blockchain_blocks`, `blockchain_transactions`, `verification_history`, `chain_of_custody`, `chat_history`) and creates block `0` (Genesis) if the chain is empty.

Because blocks are persisted in SQLite, the entire chain survives server restarts. Calling `GET /api/blockchain/validate` verifies:
1. Genesis block exists and has valid fields and hash.
2. Every block index is strictly sequential (`0, 1, 2, ...`).
3. Every block's `previous_hash` matches the preceding block's `current_hash`.
4. Every block's `current_hash` matches the freshly recomputed SHA-256 of its stored fields.

New evidence registration refuses to append onto a chain that fails validation.

---

## 4. Starting the Backend

From `backend/`:

```powershell
uvicorn main:app --reload --host 127.0.0.1 --port 8000
```

- **Swagger UI**: http://127.0.0.1:8000/docs
- **ReDoc**: http://127.0.0.1:8000/redoc
- **Health Check**: http://127.0.0.1:8000/health

---

## 5. REST API Endpoints

### Health
| Method | Endpoint | Auth | Description |
|---|---|---|---|
| `GET` | `/` | No | Root API info |
| `GET` | `/health` | No | Health check (DB, blockchain mode/validity, OpenAI & JWT config flags) |

### Authentication
| Method | Endpoint | Auth | Description |
|---|---|---|---|
| `POST` | `/api/auth/register` | No | Register `investigator` or `administrator` account |
| `POST` | `/api/auth/login` | No | Login with JSON `{username, password}` and receive JWT |
| `GET` | `/api/auth/me` | Bearer | Get current authenticated user profile |

### Evidence Management
| Method | Endpoint | Auth | Description |
|---|---|---|---|
| `POST` | `/api/evidence/upload` | Bearer | Multipart file upload, validate, SHA-256 hash, store off-chain |
| `GET` | `/api/evidence/` | Bearer | List accessible evidence |
| `GET` | `/api/evidence/{evidence_id}` | Bearer | Detailed metadata & latest registration/verification status |
| `GET` | `/api/evidence/{evidence_id}/download` | Bearer | Download preserved original evidence file (audited) |
| `POST` | `/api/evidence/{evidence_id}/transfer` | Bearer | Transfer custody to another registered user (audited) |
| `DELETE` | `/api/evidence/{evidence_id}` | Bearer | Soft delete (owner or administrator; retains file & audit log) |

### Blockchain Simulation
| Method | Endpoint | Auth | Description |
|---|---|---|---|
| `GET` | `/api/blockchain/status` | No | Simulation status, total blocks, latest block, validity summary |
| `GET` | `/api/blockchain/validate` | No | Full chain integrity check (detects edits & broken links) |
| `GET` | `/api/blockchain/chain` | Bearer | Retrieve all persisted blocks (other users' evidence IDs/hashes redacted for investigators; full view for administrators) |
| `POST` | `/api/blockchain/register/{evidence_id}` | Bearer | Append evidence SHA-256 hash as a new linked block |
| `GET` | `/api/blockchain/record/{evidence_id}` | Bearer | Retrieve the registered block record for an evidence ID |
| `GET` | `/api/blockchain/transaction/{transaction_hash}` | Bearer | Look up a block by its SHA-256 `current_hash` |

### Evidence Verification
| Method | Endpoint | Auth | Description |
|---|---|---|---|
| `POST` | `/api/verification/verify/{evidence_id}` | Bearer | Compare uploaded file SHA-256 against the registered blockchain block & chain validity |
| `POST` | `/api/verification/verify-original/{evidence_id}` | Bearer | Verify stored original file against the blockchain block |
| `GET` | `/api/verification/history/{evidence_id}` | Bearer | List historical verification attempts |

### AI Chatbot
| Method | Endpoint | Auth | Description |
|---|---|---|---|
| `POST` | `/api/chatbot/ask` | Bearer | Ask forensic questions or inspect authorized evidence records |

### Reports
| Method | Endpoint | Auth | Description |
|---|---|---|---|
| `GET` | `/api/reports/evidence/{evidence_id}` | Bearer | Evidence preservation report (JSON or `?format=pdf`) |
| `GET` | `/api/reports/chain-of-custody/{evidence_id}` | Bearer | Chain-of-custody report (JSON or `?format=pdf`) |

---

## 6. Connecting the React.js + Vite Frontend

CORS is preconfigured for `http://localhost:5173`. Add a helper in your React project:

```javascript
const API_BASE = "http://127.0.0.1:8000";

export async function apiRequest(path, options = {}, token = null) {
  const headers = { ...(options.headers || {}) };
  if (token) headers["Authorization"] = `Bearer ${token}`;
  if (!(options.body instanceof FormData) && !headers["Content-Type"]) {
    headers["Content-Type"] = "application/json";
  }
  const response = await fetch(`${API_BASE}${path}`, { ...options, headers });
  const data = await response.json();
  if (!response.ok) {
    throw new Error(data.error || data.detail || "Request failed");
  }
  return data;
}
```

Never expose `OPENAI_API_KEY` or `JWT_SECRET_KEY` in React or `VITE_*` variables.

---

## 7. Running Tests

From `backend/`:

```powershell
pytest -v
```

Tests run against an isolated temporary SQLite database and temporary upload/report/log folders, exercising the real `services/blockchain_simulator.py` implementation (genesis creation, block chaining, duplicate prevention, tampered file detection, direct SQLite block tampering, broken previous-hash link detection, and persistence across engine/session restart).

---

## 8. Limitations

- **Centralized storage**: All blocks live in one SQLite database file; it does not provide Byzantine fault tolerance or decentralized consensus like Ethereum or Hyperledger.
- **No smart contracts**: Business logic runs in Python/FastAPI rather than on-chain Solidity code.
- **Full-chain rewrite risk**: Someone with unrestricted OS write access to `evidence.db` could recompute every block hash from Genesis onward; combining this with periodic external hash anchoring or backups mitigates that risk in real deployments.
- **LSTM Steganography**: Optional experimental module; no trained LSTM model is included.
- **AI Chatbot**: Requires `OPENAI_API_KEY` in `backend/.env` for LLM answers; otherwise gracefully falls back to verified system records and built-in forensic explanations.
