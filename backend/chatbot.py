"""AI-powered forensic and general assistant using the OpenAI API.

Safety & truthfulness guarantees:
- Can answer general questions on any topic when OPENAI_API_KEY is configured.
- Retrieves real system records ONLY for cases and evidence the authenticated
  user is authorized to access (uploader, custodian, case member, or admin).
- Never invents case IDs, evidence records, hashes, members, or verification results.
- Never exposes storage paths, credentials, API keys, password hashes, or other users' emails.
- Clearly distinguishes verified [SYSTEM RECORD] facts from [GENERAL EXPLANATION].
- Handles missing OPENAI_API_KEY or API errors gracefully by still answering
  authorized case, evidence, portfolio, and blockchain-simulation queries from SQLite.
"""

from __future__ import annotations

import json
import re
from datetime import datetime, timezone
from typing import Any

from sqlalchemy import or_
from sqlalchemy.orm import Session

try:
    from openai import OpenAI
except ImportError:  # pragma: no cover - handled gracefully when openai is not installed
    OpenAI = None

from auth import can_access_case, can_access_evidence
from config import get_settings
from forensic import get_logger
from models import (
    BlockchainBlock,
    BlockchainTransaction,
    Case,
    CaseMember,
    ChainOfCustody,
    ChatHistory,
    Evidence,
    EvidenceCategory,
    EvidenceStatus,
    User,
    UserRole,
    VerificationHistory,
)
from services.blockchain_simulator import get_chain_status

logger = get_logger("evidence.chatbot")

_EVIDENCE_ID_PATTERN = re.compile(r"\bEVD-\d{8}-[A-Z0-9]{8}\b", re.IGNORECASE)
_CASE_ID_PATTERN = re.compile(r"\bCASE-\d{4}-[A-Z0-9]{8}\b", re.IGNORECASE)

_SYSTEM_PROMPT = """You are an intelligent AI assistant embedded inside the "Secure Digital Evidence Preservation System".

You can help the user with:
1. Questions about their authorized investigation **cases** (case ID, title, status, priority, incident type/date/location, description, notes, assigned investigators/lead, evidence list, category breakdown, verification counts, and recent case activity).
2. Questions about their authorized **evidence records** (filename, size, category, fragments, SHA-256 hash, status, blockchain block registration, verification history, filename mismatch checks, and chain of custody).
3. The simulated blockchain ledger status (a centralized, tamper-evident Python blockchain simulation stored in SQLite — NOT Ethereum/Web3).
4. **Any other question** the user asks — digital forensics, cybersecurity, coding, writing, study concepts, or general everyday questions.

STRICT TRUTHFULNESS & SECURITY RULES:
1. NEVER invent, guess, or fabricate case IDs, evidence IDs, filenames, SHA-256 hashes, block numbers, transaction hashes, team members, timestamps, or verification results.
2. When quoting facts from the provided system context, label them clearly under **[SYSTEM RECORD]**.
3. When answering conceptual, educational, or general non-system questions, answer helpfully and label them under **[GENERAL EXPLANATION]** (or respond directly if the question is purely general).
4. If the user asks about a specific Case ID or Evidence ID that is NOT in the system context (or access is denied), explicitly state that no authorized record was found.
5. Never claim the centralized SQLite blockchain simulation is a real decentralized Ethereum blockchain.
6. Never reveal sensitive internal paths, secrets, passwords, API keys, or private emails.
"""


def _extract_evidence_id(question: str, explicit_id: str | None) -> str | None:
    if explicit_id and explicit_id.strip():
        return explicit_id.strip().upper()
    match = _EVIDENCE_ID_PATTERN.search(question)
    if match:
        return match.group(0).upper()
    return None


def _extract_case_id(question: str, explicit_id: str | None) -> str | None:
    if explicit_id and explicit_id.strip():
        return explicit_id.strip().upper()
    match = _CASE_ID_PATTERN.search(question)
    if match:
        return match.group(0).upper()
    return None


def _build_evidence_context(
    db: Session,
    user: User,
    evidence_id: str | None,
) -> tuple[dict[str, Any] | None, str | None]:
    if not evidence_id:
        return None, None

    evidence = (
        db.query(Evidence)
        .filter(Evidence.evidence_id == evidence_id, Evidence.is_deleted.is_(False))
        .first()
    )
    if evidence is None:
        return None, f"No active evidence record found for ID '{evidence_id}'."

    if not can_access_evidence(user, evidence):
        return None, (
            f"Access denied: you are not authorized to inspect records for '{evidence_id}'."
        )

    latest_tx = (
        db.query(BlockchainTransaction)
        .filter(BlockchainTransaction.evidence_id == evidence.evidence_id)
        .order_by(BlockchainTransaction.created_at.desc())
        .first()
    )
    block = (
        db.query(BlockchainBlock)
        .filter(BlockchainBlock.evidence_id == evidence.evidence_id)
        .first()
    )
    recent_verifications = (
        db.query(VerificationHistory)
        .filter(VerificationHistory.evidence_id == evidence.evidence_id)
        .order_by(VerificationHistory.verified_at.desc(), VerificationHistory.id.desc())
        .limit(5)
        .all()
    )
    custody_events = (
        db.query(ChainOfCustody)
        .filter(ChainOfCustody.evidence_id == evidence.evidence_id)
        .order_by(ChainOfCustody.timestamp.desc(), ChainOfCustody.id.desc())
        .limit(10)
        .all()
    )

    context: dict[str, Any] = {
        "evidence_id": evidence.evidence_id,
        "original_filename": evidence.original_filename,
        "file_extension": evidence.file_extension,
        "category": evidence.category,
        "file_size_bytes": evidence.file_size,
        "is_fragmented": evidence.is_fragmented,
        "fragment_count": evidence.fragment_count,
        "sha256_hash": evidence.sha256_hash,
        "status": evidence.status,
        "case_id": evidence.case_id,
        "case_number": evidence.case_number,
        "description": evidence.description,
        "uploader_username": evidence.uploader.username if evidence.uploader else None,
        "current_custodian_username": (
            evidence.current_custodian.username if evidence.current_custodian else None
        ),
        "upload_date": evidence.upload_date.isoformat(),
        "blockchain_registration": (
            {
                "status": "CONFIRMED",
                "block_index": block.block_index,
                "block_hash": block.current_hash,
                "previous_hash": block.previous_hash,
                "timestamp": block.timestamp,
            }
            if block
            else (
                {
                    "status": latest_tx.status,
                    "transaction_hash": latest_tx.transaction_hash,
                    "block_number": latest_tx.block_number,
                }
                if latest_tx
                else {"status": "NOT_REGISTERED", "block_hash": None}
            )
        ),
        "recent_verifications": [
            {
                "result": v.result,
                "verification_type": v.verification_type,
                "submitted_filename": v.submitted_filename,
                "submitted_hash": v.submitted_hash,
                "blockchain_hash": v.blockchain_hash,
                "details": v.details,
                "verified_at": v.verified_at.isoformat(),
            }
            for v in recent_verifications
        ],
        "recent_chain_of_custody": [
            {
                "action": ev.action,
                "description": ev.description,
                "transaction_hash": ev.transaction_hash,
                "timestamp": ev.timestamp.isoformat(),
            }
            for ev in custody_events
        ],
    }
    return context, None


def _build_case_context(
    db: Session,
    user: User,
    case_id: str | None,
) -> tuple[dict[str, Any] | None, str | None]:
    if not case_id:
        return None, None

    case = db.query(Case).filter(Case.case_id == case_id).first()
    if case is None:
        return None, f"No investigation case found for ID '{case_id}'."

    if not can_access_case(user, case):
        return None, (
            f"Access denied: you are not authorized to inspect case '{case_id}'."
        )

    active_evidence = [ev for ev in case.evidence_items if not ev.is_deleted]
    ev_ids = [ev.evidence_id for ev in active_evidence]

    registered_ids: set[str] = set()
    recent_activity: list[ChainOfCustody] = []
    if ev_ids:
        registered_ids = {
            r[0]
            for r in db.query(BlockchainBlock.evidence_id)
            .filter(BlockchainBlock.evidence_id.in_(ev_ids))
            .all()
        }
        recent_activity = (
            db.query(ChainOfCustody)
            .filter(ChainOfCustody.evidence_id.in_(ev_ids))
            .order_by(ChainOfCustody.timestamp.desc(), ChainOfCustody.id.desc())
            .limit(10)
            .all()
        )

    category_dist = {cat.value: 0 for cat in EvidenceCategory}
    for ev in active_evidence:
        key = ev.category if ev.category in category_dist else EvidenceCategory.OTHER.value
        category_dist[key] += 1

    context: dict[str, Any] = {
        "case_id": case.case_id,
        "title": case.title,
        "description": case.description,
        "incident_type": case.incident_type,
        "incident_date": case.incident_date,
        "location": case.location,
        "priority": case.priority,
        "status": case.status,
        "notes": case.notes,
        "lead_investigator": (
            {
                "username": case.lead_investigator.username,
                "full_name": case.lead_investigator.full_name,
            }
            if case.lead_investigator
            else None
        ),
        "members": [
            {
                "username": m.user.username,
                "full_name": m.user.full_name,
                "member_role": m.member_role,
            }
            for m in case.members
            if m.user is not None
        ],
        "evidence_summary": {
            "total": len(active_evidence),
            "verified": sum(1 for ev in active_evidence if ev.status == EvidenceStatus.VERIFIED.value),
            "registered": sum(1 for ev in active_evidence if ev.evidence_id in registered_ids),
            "pending_blockchain": sum(1 for ev in active_evidence if ev.evidence_id not in registered_ids),
            "tampered": sum(1 for ev in active_evidence if ev.status == EvidenceStatus.TAMPERED.value),
            "by_category": category_dist,
        },
        "evidence_items": [
            {
                "evidence_id": ev.evidence_id,
                "original_filename": ev.original_filename,
                "category": ev.category,
                "file_size_bytes": ev.file_size,
                "status": ev.status,
                "sha256_hash": ev.sha256_hash,
                "blockchain_registered": ev.evidence_id in registered_ids,
                "upload_date": ev.upload_date.isoformat(),
            }
            for ev in active_evidence[:20]
        ],
        "recent_activity": [
            {
                "evidence_id": row.evidence_id,
                "action": row.action,
                "description": row.description,
                "timestamp": row.timestamp.isoformat(),
            }
            for row in recent_activity
        ],
    }
    return context, None


def _build_portfolio_summary(db: Session, user: User) -> dict[str, Any]:
    """Build a concise overview of all cases & evidence the user is allowed to see."""
    is_admin = user.role == UserRole.ADMINISTRATOR.value

    if is_admin:
        cases = db.query(Case).order_by(Case.created_at.desc()).limit(15).all()
        total_cases = db.query(Case).count()
        ev_items = (
            db.query(Evidence)
            .filter(Evidence.is_deleted.is_(False))
            .order_by(Evidence.upload_date.desc())
            .limit(20)
            .all()
        )
        total_ev = db.query(Evidence).filter(Evidence.is_deleted.is_(False)).count()
    else:
        member_case_ids = [
            r[0]
            for r in db.query(CaseMember.case_id)
            .filter(CaseMember.user_id == user.id)
            .all()
        ]
        case_query = db.query(Case).filter(
            or_(
                Case.lead_investigator_id == user.id,
                Case.case_id.in_(member_case_ids) if member_case_ids else False,
            )
        )
        total_cases = case_query.count()
        cases = case_query.order_by(Case.created_at.desc()).limit(15).all()

        ev_query = db.query(Evidence).filter(
            Evidence.is_deleted.is_(False),
            or_(
                Evidence.uploader_id == user.id,
                Evidence.current_custodian_id == user.id,
                Evidence.case_id.in_(member_case_ids) if member_case_ids else False,
            ),
        )
        total_ev = ev_query.count()
        ev_items = ev_query.order_by(Evidence.upload_date.desc()).limit(20).all()

    chain_status = get_chain_status(db)
    return {
        "user": {
            "username": user.username,
            "full_name": user.full_name,
            "role": user.role,
        },
        "total_accessible_cases": total_cases,
        "cases": [
            {
                "case_id": c.case_id,
                "title": c.title,
                "incident_type": c.incident_type,
                "status": c.status,
                "priority": c.priority,
                "member_count": len(c.members),
                "evidence_count": sum(1 for e in c.evidence_items if not e.is_deleted),
                "lead_username": c.lead_investigator.username if c.lead_investigator else None,
            }
            for c in cases
        ],
        "total_accessible_evidence": total_ev,
        "recent_evidence": [
            {
                "evidence_id": e.evidence_id,
                "original_filename": e.original_filename,
                "category": e.category,
                "status": e.status,
                "case_id": e.case_id,
            }
            for e in ev_items
        ],
        "blockchain_simulation_status": {
            "total_blocks": chain_status.get("total_blocks"),
            "evidence_records": chain_status.get("evidence_records"),
            "is_valid": chain_status.get("is_valid"),
            "network_type": chain_status.get("network_type"),
        },
    }


def _find_matching_case_by_title(db: Session, user: User, question: str) -> str | None:
    """Best-effort match when user refers to an accessible case by its title."""
    q_lower = question.lower()
    if len(q_lower) < 4:
        return None
    is_admin = user.role == UserRole.ADMINISTRATOR.value
    if is_admin:
        candidates = db.query(Case).order_by(Case.created_at.desc()).limit(50).all()
    else:
        member_case_ids = [
            r[0]
            for r in db.query(CaseMember.case_id)
            .filter(CaseMember.user_id == user.id)
            .all()
        ]
        candidates = (
            db.query(Case)
            .filter(
                or_(
                    Case.lead_investigator_id == user.id,
                    Case.case_id.in_(member_case_ids) if member_case_ids else False,
                )
            )
            .all()
        )
    for c in candidates:
        title_clean = (c.title or "").strip().lower()
        if len(title_clean) >= 4 and title_clean in q_lower:
            return c.case_id
    return None


def _format_fallback_answer(
    question: str,
    *,
    case_context: dict[str, Any] | None,
    evidence_context: dict[str, Any] | None,
    portfolio: dict[str, Any],
    notes: list[str],
    reason: str,
) -> str:
    parts: list[str] = []
    q_lower = question.lower()

    if case_context:
        es = case_context["evidence_summary"]
        members_str = ", ".join(
            f"{m['full_name']} (@{m['username']}, {m['member_role']})"
            for m in case_context["members"]
        ) or "None"
        ev_lines = "\n".join(
            f"  - {e['evidence_id']}: {e['original_filename']} [{e['category']}] — {e['status']}"
            for e in case_context["evidence_items"][:10]
        ) or "  - No evidence uploaded yet"
        parts.append(
            "[SYSTEM RECORD — CASE]\n"
            f"- Case ID: {case_context['case_id']}\n"
            f"- Title: {case_context['title']}\n"
            f"- Type: {case_context['incident_type']} | Priority: {case_context['priority']} | Status: {case_context['status']}\n"
            f"- Incident Date: {case_context.get('incident_date') or 'Not set'} | Location: {case_context.get('location') or 'Not set'}\n"
            f"- Description: {case_context.get('description') or 'None'}\n"
            f"- Team ({len(case_context['members'])}): {members_str}\n"
            f"- Evidence ({es['total']} total): {es['verified']} verified, {es['registered']} on blockchain, "
            f"{es['pending_blockchain']} pending chain, {es['tampered']} tampered\n"
            f"{ev_lines}"
        )

    if evidence_context:
        bc = evidence_context["blockchain_registration"]
        latest_ver = (
            evidence_context["recent_verifications"][0]
            if evidence_context["recent_verifications"]
            else None
        )
        parts.append(
            "[SYSTEM RECORD — EVIDENCE]\n"
            f"- Evidence ID: {evidence_context['evidence_id']}\n"
            f"- Filename: {evidence_context['original_filename']} ({evidence_context['file_size_bytes']} bytes, {evidence_context['category']})\n"
            f"- SHA-256 Hash: {evidence_context['sha256_hash']}\n"
            f"- Status: {evidence_context['status']}\n"
            f"- Case: {evidence_context.get('case_id') or evidence_context.get('case_number') or 'Unassigned'}\n"
            f"- Fragments: {evidence_context['fragment_count']} stored\n"
            f"- Blockchain Status: {bc['status']}"
            + (f" (Block #{bc['block_index']})" if bc.get("block_index") is not None else "")
            + "\n"
            f"- Latest Verification: {latest_ver['result'] if latest_ver else 'Not verified yet'}"
        )

    for note in notes:
        parts.append(f"[SYSTEM RECORD]\n{note}")

    if not case_context and not evidence_context and not notes:
        if any(k in q_lower for k in ("case", "my cases", "all cases", "investigation")):
            case_lines = "\n".join(
                f"  - {c['case_id']}: {c['title']} ({c['status']}, {c['priority']}, {c['evidence_count']} evidence, {c['member_count']} member(s))"
                for c in portfolio["cases"]
            ) or "  - No cases created or assigned yet."
            parts.append(
                f"[SYSTEM RECORD — YOUR CASES ({portfolio['total_accessible_cases']} total)]\n{case_lines}"
            )
        if any(k in q_lower for k in ("evidence", "file", "upload", "how many", "summary", "status", "tampered", "verified")):
            ev_lines = "\n".join(
                f"  - {e['evidence_id']}: {e['original_filename']} [{e['category']}] — {e['status']}"
                for e in portfolio["recent_evidence"][:10]
            ) or "  - No evidence uploaded yet."
            bc_s = portfolio["blockchain_simulation_status"]
            parts.append(
                f"[SYSTEM RECORD — YOUR EVIDENCE ({portfolio['total_accessible_evidence']} total)]\n"
                f"{ev_lines}\n"
                f"- Simulated Blockchain: {bc_s['total_blocks']} block(s), valid={bc_s['is_valid']}"
            )

    if "sha-256" in q_lower or "sha256" in q_lower or "hash" in q_lower:
        explanation = (
            "SHA-256 is a cryptographic hash function that produces a fixed 64-character "
            "hexadecimal fingerprint of a file. Even a single-bit change alters the hash completely, "
            "allowing investigators to detect tampering."
        )
    elif "chain of custody" in q_lower or "custody" in q_lower:
        explanation = (
            "Chain of custody is the chronological, immutable audit trail documenting who "
            "collected, accessed, registered, verified, transferred, or reported digital evidence."
        )
    elif "blockchain" in q_lower or "ledger" in q_lower or "block" in q_lower or "transaction" in q_lower:
        bc_s = portfolio["blockchain_simulation_status"]
        explanation = (
            f"The ledger currently holds {bc_s['total_blocks']} block(s) (valid={bc_s['is_valid']}). "
            "Only the evidence ID and whole-file SHA-256 hash are stored in linked blocks while "
            "actual files remain off-chain as 1 MB fragments. Note: this is a centralized, "
            "tamper-evident Python blockchain simulation persisted in SQLite, not Ethereum."
        )
    elif "verif" in q_lower or "tamper" in q_lower or "rename" in q_lower:
        explanation = (
            "Verification checks exact filename match, recomputes SHA-256 of the file (or reassembled "
            "1 MB fragments for the stored original), and validates the simulated SQLite blockchain: "
            "any hash mismatch, filename change, missing fragment, or broken chain returns TAMPERED."
        )
    else:
        explanation = (
            "I can summarize your authorized cases and evidence records directly from the database. "
            "Configure `OPENAI_API_KEY` (and `OPENAI_BASE_URL` for non-OpenAI providers) in "
            "`backend/.env` for live AI answers on any topic."
        )

    parts.append(
        f"[GENERAL EXPLANATION]\n{explanation}\n\n"
        f"(AI Assistant Note: {reason})"
    )
    return "\n\n".join(parts)


def _resolve_llm_config() -> dict[str, Any]:
    """Resolve API key, base URL, provider label, and optional headers.

    Supports standard OpenAI as well as OpenRouter (`sk-or-...` keys,
    `openrouter/...` or `...:free` models) and any custom `OPENAI_BASE_URL`.
    """
    settings = get_settings()
    api_key = (settings.OPENAI_API_KEY or "").strip()
    model = (settings.OPENAI_MODEL or "gpt-4o-mini").strip()
    explicit_base_url = (settings.OPENAI_BASE_URL or "").strip()

    is_openrouter = (
        "openrouter.ai" in explicit_base_url.lower()
        or api_key.startswith("sk-or-")
        or model.lower().startswith("openrouter/")
        or model.lower().endswith(":free")
    )

    if explicit_base_url:
        base_url: str | None = explicit_base_url
    elif is_openrouter:
        base_url = "https://openrouter.ai/api/v1"
    else:
        base_url = None

    if is_openrouter:
        provider = "OpenRouter"
    elif explicit_base_url:
        provider = "Custom LLM"
    else:
        provider = "OpenAI"

    default_headers: dict[str, str] | None = None
    if is_openrouter:
        default_headers = {
            "HTTP-Referer": "http://localhost:5173",
            "X-Title": "Secure Digital Evidence Preservation",
        }

    return {
        "api_key": api_key,
        "model": model,
        "base_url": base_url,
        "provider": provider,
        "default_headers": default_headers,
        "configured": bool(api_key),
    }


def get_chatbot_status() -> dict[str, Any]:
    cfg = _resolve_llm_config()
    configured = cfg["configured"]
    provider = cfg["provider"]
    model = cfg["model"]
    return {
        "openai_configured": configured,
        "provider": provider,
        "model": model,
        "mode": "openai_live" if configured else "database_fallback",
        "message": (
            f"{provider} API configured ({model}). Ready for case, evidence, and general questions."
            if configured
            else "API key is not set in backend/.env. Answering from live authorized SQLite records and built-in forensic guidance."
        ),
    }


def ask_chatbot(
    db: Session,
    *,
    user: User,
    question: str,
    evidence_id: str | None = None,
    case_id: str | None = None,
) -> dict[str, Any]:
    """Answer any question using OpenAI API + authorized case/evidence system context."""
    settings = get_settings()
    now = datetime.now(timezone.utc)
    cleaned_question = question.strip()

    resolved_evd_id = _extract_evidence_id(cleaned_question, evidence_id)
    resolved_case_id = _extract_case_id(cleaned_question, case_id)
    if not resolved_case_id:
        resolved_case_id = _find_matching_case_by_title(db, user, cleaned_question)

    evidence_context, ev_note = _build_evidence_context(db, user, resolved_evd_id)
    case_context, case_note = _build_case_context(db, user, resolved_case_id)
    portfolio = _build_portfolio_summary(db, user)

    notes = [n for n in (case_note, ev_note) if n]
    used_system_records = bool(case_context is not None or evidence_context is not None)
    llm_cfg = _resolve_llm_config()
    openai_configured = llm_cfg["configured"]
    model_used: str | None = None

    if not openai_configured or OpenAI is None:
        reason = (
            "OPENAI_API_KEY is not configured in backend/.env. Returning verified system records "
            "and/or general guidance without calling the AI API."
            if not openai_configured
            else "The openai Python package is not installed."
        )
        answer = _format_fallback_answer(
            cleaned_question,
            case_context=case_context,
            evidence_context=evidence_context,
            portfolio=portfolio,
            notes=notes,
            reason=reason,
        )
        source_type = (
            "FALLBACK_SYSTEM_DATA"
            if (used_system_records or portfolio["total_accessible_cases"] or portfolio["total_accessible_evidence"])
            else "FALLBACK_UNAVAILABLE"
        )
    else:
        try:
            client_kwargs: dict[str, Any] = {"api_key": llm_cfg["api_key"]}
            if llm_cfg["base_url"]:
                client_kwargs["base_url"] = llm_cfg["base_url"]
            if llm_cfg["default_headers"]:
                client_kwargs["default_headers"] = llm_cfg["default_headers"]

            client = OpenAI(**client_kwargs)
            context_payload: dict[str, Any] = {"user_portfolio_summary": portfolio}
            if case_context is not None:
                context_payload["selected_case"] = case_context
            if evidence_context is not None:
                context_payload["selected_evidence"] = evidence_context
            if notes:
                context_payload["lookup_notes"] = notes

            # Include up to last 6 turns for natural follow-up context
            prior_rows = (
                db.query(ChatHistory)
                .filter(ChatHistory.user_id == user.id)
                .order_by(ChatHistory.created_at.desc(), ChatHistory.id.desc())
                .limit(6)
                .all()
            )
            messages: list[dict[str, str]] = [{"role": "system", "content": _SYSTEM_PROMPT}]
            for row in reversed(prior_rows):
                messages.append({"role": "user", "content": row.question})
                messages.append({"role": "assistant", "content": row.answer})

            user_content = (
                f"User Question: {cleaned_question}\n\n"
                "Authorized System Record Context (NEVER fabricate beyond these facts):\n"
                + json.dumps(context_payload, indent=2)
            )
            messages.append({"role": "user", "content": user_content})

            completion = client.chat.completions.create(
                model=llm_cfg["model"],
                temperature=0.3,
                max_tokens=1000,
                messages=messages,
            )
            answer = (completion.choices[0].message.content or "").strip()
            if not answer:
                raise RuntimeError(f"{llm_cfg['provider']} returned an empty response.")
            model_used = completion.model or llm_cfg["model"]
            source_type = "AI_WITH_SYSTEM_DATA" if used_system_records else "AI_GENERAL"
        except Exception as exc:
            logger.warning("%s API request failed: %s", llm_cfg["provider"], exc)
            reason = (
                f"The {llm_cfg['provider']} API ({llm_cfg['model']}) could not be reached or "
                f"returned an error ({type(exc).__name__}). Check backend/logs/app.log for details."
            )
            answer = _format_fallback_answer(
                cleaned_question,
                case_context=case_context,
                evidence_context=evidence_context,
                portfolio=portfolio,
                notes=notes,
                reason=reason,
            )
            source_type = "FALLBACK_SYSTEM_DATA" if used_system_records else "FALLBACK_UNAVAILABLE"

    chat_row = ChatHistory(
        user_id=user.id,
        evidence_id=resolved_evd_id if evidence_context is not None else None,
        case_id=resolved_case_id if case_context is not None else None,
        question=cleaned_question,
        answer=answer,
        source_type=source_type,
        model_used=model_used,
    )
    db.add(chat_row)
    db.commit()
    db.refresh(chat_row)

    return {
        "id": chat_row.id,
        "question": cleaned_question,
        "answer": answer,
        "evidence_id": resolved_evd_id,
        "case_id": resolved_case_id,
        "source_type": source_type,
        "model_used": model_used,
        "used_system_records": used_system_records,
        "openai_configured": openai_configured,
        "timestamp": now,
    }
