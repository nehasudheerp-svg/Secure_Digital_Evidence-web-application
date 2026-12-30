"""Forensic report generation service (structured JSON and styled ReportLab PDF)."""

from __future__ import annotations

import json
from datetime import datetime, timezone
from pathlib import Path
from typing import Any
from xml.sax.saxutils import escape

from sqlalchemy.orm import Session

from config import get_settings
from forensic import record_custody_event, resolve_safe_path
from models import (
    BlockchainTransaction,
    Case,
    ChainOfCustody,
    CustodyAction,
    Evidence,
    EvidenceStatus,
    User,
    VerificationHistory,
)
from services.blockchain_simulator import get_evidence_block, validate_chain

# ---------------------------------------------------------------------------
# Color Palette (matches dark-navy / blue cybersecurity theme)
# ---------------------------------------------------------------------------
_NAVY = "#0f172a"
_BLUE = "#2563eb"
_BLUE_LIGHT = "#eff6ff"
_SLATE_DARK = "#1e293b"
_SLATE_MID = "#475569"
_SLATE_LIGHT = "#f8fafc"
_BORDER = "#cbd5e1"
_GREEN = "#047857"
_GREEN_BG = "#ecfdf5"
_RED = "#b91c1c"
_RED_BG = "#fef2f2"
_AMBER = "#b45309"
_AMBER_BG = "#fffbeb"


def _write_json_report(filename: str, payload: dict[str, Any]) -> Path:
    settings = get_settings()
    settings.ensure_directories()
    path = resolve_safe_path(settings.reports_path, filename)
    path.write_text(json.dumps(payload, indent=2, default=str), encoding="utf-8")
    return path


def _fmt_dt(value: datetime | str | None) -> str:
    if value is None:
        return "N/A"
    if isinstance(value, str):
        try:
            dt = datetime.fromisoformat(value.replace("Z", "+00:00"))
        except ValueError:
            return value
    else:
        dt = value
    if dt.tzinfo is None:
        dt = dt.replace(tzinfo=timezone.utc)
    return dt.astimezone(timezone.utc).strftime("%Y-%m-%d %H:%M:%S UTC")


def _fmt_size(size_bytes: int | None) -> str:
    if size_bytes is None:
        return "N/A"
    if size_bytes < 1024:
        return f"{size_bytes} B"
    if size_bytes < 1024 * 1024:
        return f"{size_bytes / 1024:.2f} KB ({size_bytes:,} B)"
    return f"{size_bytes / (1024 * 1024):.2f} MB ({size_bytes:,} B)"


def _safe(value: Any) -> str:
    return escape(str(value if value is not None else "N/A"))


def _status_colors(status_str: str | None) -> tuple[str, str]:
    s = (status_str or "").upper()
    if s in ("VERIFIED", "CONFIRMED", "VALID", "ACTIVE", "TRUE"):
        return _GREEN, _GREEN_BG
    if s in ("TAMPERED", "FAILED", "INVALID", "DELETED", "FALSE"):
        return _RED, _RED_BG
    if s in ("REGISTERED", "OPEN", "IN_PROGRESS"):
        return _BLUE, _BLUE_LIGHT
    return _AMBER, _AMBER_BG


def _user_label(db: Session, user_id: int | None) -> str:
    if not user_id:
        return "System"
    user = db.query(User).filter(User.id == user_id).first()
    if not user:
        return f"User ID {user_id}"
    return f"{user.full_name} ({user.username}, ID {user.id})"


def _build_pdf_document(
    filename: str,
    *,
    report_title: str,
    report_subtitle: str,
    badge_text: str,
    generated_by: str,
    generated_at: datetime,
    body_builder,
    footer_note: str = "Confidential Digital Forensics Report — Secure Digital Evidence Preservation System",
) -> Path:
    """Create a polished Letter-size PDF with branded header, styled tables, and page numbers."""
    from reportlab.lib import colors
    from reportlab.lib.pagesizes import letter
    from reportlab.lib.styles import ParagraphStyle, getSampleStyleSheet
    from reportlab.lib.units import inch
    from reportlab.platypus import (
        HRFlowable,
        Paragraph,
        SimpleDocTemplate,
        Spacer,
        Table,
        TableStyle,
    )

    settings = get_settings()
    settings.ensure_directories()
    path = resolve_safe_path(settings.reports_path, filename)

    doc = SimpleDocTemplate(
        str(path),
        pagesize=letter,
        leftMargin=0.55 * inch,
        rightMargin=0.55 * inch,
        topMargin=0.55 * inch,
        bottomMargin=0.65 * inch,
        title=report_title,
        author=generated_by,
        subject=report_subtitle,
    )

    base = getSampleStyleSheet()
    styles = {
        "banner_title": ParagraphStyle(
            "BannerTitle",
            parent=base["Heading1"],
            fontName="Helvetica-Bold",
            fontSize=15,
            leading=19,
            textColor=colors.white,
            spaceAfter=2,
        ),
        "banner_sub": ParagraphStyle(
            "BannerSub",
            parent=base["Normal"],
            fontName="Helvetica",
            fontSize=9,
            leading=12,
            textColor=colors.HexColor("#cbd5e1"),
        ),
        "banner_badge": ParagraphStyle(
            "BannerBadge",
            parent=base["Normal"],
            fontName="Helvetica-Bold",
            fontSize=8,
            leading=10,
            textColor=colors.HexColor("#93c5fd"),
            alignment=2,
        ),
        "section": ParagraphStyle(
            "SectionHeading",
            parent=base["Heading2"],
            fontName="Helvetica-Bold",
            fontSize=11,
            leading=14,
            textColor=colors.HexColor(_NAVY),
            spaceBefore=12,
            spaceAfter=5,
        ),
        "label": ParagraphStyle(
            "KVLabel",
            parent=base["Normal"],
            fontName="Helvetica-Bold",
            fontSize=8.5,
            leading=11,
            textColor=colors.HexColor(_SLATE_MID),
        ),
        "value": ParagraphStyle(
            "KVValue",
            parent=base["Normal"],
            fontName="Helvetica",
            fontSize=8.5,
            leading=11.5,
            textColor=colors.HexColor(_NAVY),
            wordWrap="CJK",
        ),
        "mono": ParagraphStyle(
            "Mono",
            parent=base["Normal"],
            fontName="Courier",
            fontSize=7.4,
            leading=10,
            textColor=colors.HexColor(_SLATE_DARK),
            wordWrap="CJK",
        ),
        "th": ParagraphStyle(
            "TableHeader",
            parent=base["Normal"],
            fontName="Helvetica-Bold",
            fontSize=7.8,
            leading=10,
            textColor=colors.white,
        ),
        "td": ParagraphStyle(
            "TableCell",
            parent=base["Normal"],
            fontName="Helvetica",
            fontSize=7.5,
            leading=10,
            textColor=colors.HexColor(_SLATE_DARK),
            wordWrap="CJK",
        ),
        "note": ParagraphStyle(
            "NoteBox",
            parent=base["Normal"],
            fontName="Helvetica",
            fontSize=7.8,
            leading=11,
            textColor=colors.HexColor(_SLATE_MID),
        ),
    }

    content_w = doc.width

    # Branded Navy Header Banner
    banner_table = Table(
        [
            [
                [
                    Paragraph(_safe(report_title), styles["banner_title"]),
                    Paragraph(_safe(report_subtitle), styles["banner_sub"]),
                ],
                [
                    Paragraph(_safe(badge_text.upper()), styles["banner_badge"]),
                    Paragraph(
                        f"<font color='#94a3b8' size='7'>Generated: {_safe(_fmt_dt(generated_at))}<br/>"
                        f"By: {_safe(generated_by)}</font>",
                        ParagraphStyle("MetaR", parent=styles["banner_badge"], fontName="Helvetica", leading=10),
                    ),
                ],
            ]
        ],
        colWidths=[content_w * 0.66, content_w * 0.34],
    )
    banner_table.setStyle(
        TableStyle(
            [
                ("BACKGROUND", (0, 0), (-1, -1), colors.HexColor(_NAVY)),
                ("VALIGN", (0, 0), (-1, -1), "MIDDLE"),
                ("LEFTPADDING", (0, 0), (-1, -1), 14),
                ("RIGHTPADDING", (0, 0), (-1, -1), 14),
                ("TOPPADDING", (0, 0), (-1, -1), 12),
                ("BOTTOMPADDING", (0, 0), (-1, -1), 12),
                ("LINEBELOW", (0, 0), (-1, -1), 2.5, colors.HexColor(_BLUE)),
            ]
        )
    )

    story: list[Any] = [banner_table, Spacer(1, 8)]
    body_builder(story, styles, content_w, colors, HRFlowable, Paragraph, Spacer, Table, TableStyle)

    # Disclaimer footer box at end of document
    story.append(Spacer(1, 10))
    disclaimer = Table(
        [
            [
                Paragraph(
                    "<b>Integrity &amp; Blockchain Disclosure:</b> Blockchain records in this system "
                    "are maintained in a centralized, tamper-evident Python blockchain simulation "
                    "persisted in SQLite (not a decentralized Ethereum network). All timestamps are "
                    "recorded in UTC. This report is an immutable snapshot generated from live "
                    "backend records and logged under Chain of Custody.",
                    styles["note"],
                )
            ]
        ],
        colWidths=[content_w],
    )
    disclaimer.setStyle(
        TableStyle(
            [
                ("BACKGROUND", (0, 0), (-1, -1), colors.HexColor(_SLATE_LIGHT)),
                ("BOX", (0, 0), (-1, -1), 0.6, colors.HexColor(_BORDER)),
                ("LINEBEFORE", (0, 0), (0, -1), 2.5, colors.HexColor(_BLUE)),
                ("LEFTPADDING", (0, 0), (-1, -1), 10),
                ("RIGHTPADDING", (0, 0), (-1, -1), 10),
                ("TOPPADDING", (0, 0), (-1, -1), 7),
                ("BOTTOMPADDING", (0, 0), (-1, -1), 7),
            ]
        )
    )
    story.append(disclaimer)

    def _draw_page_footer(canvas, doc_obj):
        canvas.saveState()
        canvas.setStrokeColor(colors.HexColor(_BORDER))
        canvas.setLineWidth(0.5)
        canvas.line(doc_obj.leftMargin, 0.45 * inch, letter[0] - doc_obj.rightMargin, 0.45 * inch)
        canvas.setFont("Helvetica", 7.2)
        canvas.setFillColor(colors.HexColor(_SLATE_MID))
        canvas.drawString(doc_obj.leftMargin, 0.30 * inch, footer_note)
        canvas.drawRightString(
            letter[0] - doc_obj.rightMargin,
            0.30 * inch,
            f"Page {canvas.getPageNumber()}",
        )
        canvas.restoreState()

    doc.build(story, onFirstPage=_draw_page_footer, onLaterPages=_draw_page_footer)
    return path


def _make_kv_table(rows: list[tuple[str, str, bool]], styles, content_w, colors, Paragraph, Table, TableStyle):
    """Build a crisp two-column key/value table; 3rd tuple item True renders monospace."""
    data = []
    for label, val, is_mono in rows:
        data.append(
            [
                Paragraph(_safe(label), styles["label"]),
                Paragraph(_safe(val), styles["mono"] if is_mono else styles["value"]),
            ]
        )
    tbl = Table(data, colWidths=[content_w * 0.27, content_w * 0.73], repeatRows=0)
    tbl.setStyle(
        TableStyle(
            [
                ("ROWBACKGROUNDS", (0, 0), (-1, -1), [colors.white, colors.HexColor(_SLATE_LIGHT)]),
                ("GRID", (0, 0), (-1, -1), 0.45, colors.HexColor(_BORDER)),
                ("VALIGN", (0, 0), (-1, -1), "TOP"),
                ("LEFTPADDING", (0, 0), (-1, -1), 8),
                ("RIGHTPADDING", (0, 0), (-1, -1), 8),
                ("TOPPADDING", (0, 0), (-1, -1), 5),
                ("BOTTOMPADDING", (0, 0), (-1, -1), 5),
            ]
        )
    )
    return tbl


def _make_kpi_strip(items: list[tuple[str, str, str]], content_w, colors, Paragraph, Table, TableStyle):
    """Render a compact row of highlighted KPI/status boxes: (label, value, hex_color)."""
    cells = []
    for label, val, accent in items:
        fg, bg = _status_colors(val) if accent == "auto" else (accent, _SLATE_LIGHT)
        cells.append(
            Paragraph(
                f"<font size='7' color='{_SLATE_MID}'><b>{_safe(label.upper())}</b></font><br/>"
                f"<font size='10.5' color='{fg}'><b>{_safe(val)}</b></font>",
                ParagraphStyle_kpi(bg),
            )
        )
    # Build table with per-cell backgrounds
    tbl = Table([cells], colWidths=[content_w / len(items)] * len(items))
    style_cmds = [
        ("GRID", (0, 0), (-1, -1), 0.5, colors.HexColor(_BORDER)),
        ("VALIGN", (0, 0), (-1, -1), "MIDDLE"),
        ("TOPPADDING", (0, 0), (-1, -1), 7),
        ("BOTTOMPADDING", (0, 0), (-1, -1), 7),
        ("LEFTPADDING", (0, 0), (-1, -1), 8),
        ("RIGHTPADDING", (0, 0), (-1, -1), 8),
    ]
    for idx, (_lbl, val, accent) in enumerate(items):
        _fg, bg = _status_colors(val) if accent == "auto" else (accent, _SLATE_LIGHT)
        style_cmds.append(("BACKGROUND", (idx, 0), (idx, 0), colors.HexColor(bg)))
    tbl.setStyle(TableStyle(style_cmds))
    return tbl


def ParagraphStyle_kpi(_bg: str):
    from reportlab.lib.enums import TA_CENTER
    from reportlab.lib.styles import ParagraphStyle

    return ParagraphStyle("KPICell", fontName="Helvetica", fontSize=9, leading=13, alignment=TA_CENTER)


# ---------------------------------------------------------------------------
# 1. Evidence Preservation Report
# ---------------------------------------------------------------------------


def generate_evidence_report(
    db: Session,
    evidence: Evidence,
    actor: User,
    *,
    output_format: str = "json",
    ip_address: str | None = None,
) -> tuple[dict[str, Any], Path | None]:
    """Generate a comprehensive evidence preservation report (JSON or styled PDF)."""
    now = datetime.now(timezone.utc)
    txs = (
        db.query(BlockchainTransaction)
        .filter(BlockchainTransaction.evidence_id == evidence.evidence_id)
        .order_by(BlockchainTransaction.created_at.desc())
        .all()
    )
    verifications = (
        db.query(VerificationHistory)
        .filter(VerificationHistory.evidence_id == evidence.evidence_id)
        .order_by(VerificationHistory.verified_at.desc())
        .all()
    )
    custody_count = (
        db.query(ChainOfCustody)
        .filter(ChainOfCustody.evidence_id == evidence.evidence_id)
        .count()
    )

    block_info = get_evidence_block(db, evidence.evidence_id)
    chain_check = validate_chain(db)

    latest_tx = txs[0] if txs else None
    latest_ver = verifications[0] if verifications else None

    uploader_label = _user_label(db, evidence.uploader_id)
    custodian_label = _user_label(db, evidence.current_custodian_id)

    payload: dict[str, Any] = {
        "report_type": "evidence_preservation_report",
        "generated_at": now,
        "generated_by": actor.username,
        "evidence": {
            "evidence_id": evidence.evidence_id,
            "original_filename": evidence.original_filename,
            "file_extension": evidence.file_extension,
            "content_type": evidence.content_type,
            "category": evidence.category,
            "file_size_bytes": evidence.file_size,
            "is_fragmented": evidence.is_fragmented,
            "fragment_count": evidence.fragment_count,
            "sha256_hash": evidence.sha256_hash,
            "case_id": evidence.case_id,
            "case_number": evidence.case_number,
            "description": evidence.description,
            "status": evidence.status,
            "uploader_id": evidence.uploader_id,
            "uploader": uploader_label,
            "current_custodian_id": evidence.current_custodian_id,
            "current_custodian": custodian_label,
            "upload_date": evidence.upload_date.isoformat(),
        },
        "blockchain": {
            "mode": "python_simulation (SQLite)",
            "chain_valid": bool(chain_check.get("is_valid", False)),
            "transaction_count": len(txs),
            "latest_transaction_hash": latest_tx.transaction_hash if latest_tx else None,
            "latest_block_number": latest_tx.block_number if latest_tx else None,
            "latest_status": latest_tx.status if latest_tx else "NOT_REGISTERED",
            "contract_address": latest_tx.contract_address if latest_tx else None,
            "uploader_wallet": latest_tx.uploader_wallet if latest_tx else None,
            "blockchain_timestamp": latest_tx.blockchain_timestamp if latest_tx else None,
            "previous_block_hash": block_info.previous_hash if block_info else None,
            "current_block_hash": block_info.current_hash if block_info else None,
        },
        "verification_summary": {
            "total_verifications": len(verifications),
            "latest_result": latest_ver.result if latest_ver else "NOT_VERIFIED",
            "latest_type": latest_ver.verification_type if latest_ver else None,
            "latest_verified_at": latest_ver.verified_at.isoformat() if latest_ver else None,
            "latest_submitted_hash": latest_ver.submitted_hash if latest_ver else None,
            "latest_blockchain_hash": latest_ver.blockchain_hash if latest_ver else None,
            "recent_history": [
                {
                    "verified_at": v.verified_at.isoformat(),
                    "verification_type": v.verification_type,
                    "result": v.result,
                    "submitted_filename": v.submitted_filename,
                    "submitted_hash": v.submitted_hash,
                    "details": v.details,
                }
                for v in verifications[:10]
            ],
        },
        "chain_of_custody_count": custody_count,
    }

    timestamp_slug = now.strftime("%Y%m%dT%H%M%SZ")
    pdf_path: Path | None = None

    if output_format.lower() == "pdf":
        filename = f"evidence_report_{evidence.evidence_id}_{timestamp_slug}.pdf"

        def _body(story, styles, content_w, colors, _HR, Paragraph, Spacer, Table, TableStyle):
            story.append(
                _make_kpi_strip(
                    [
                        ("Preservation Status", evidence.status, "auto"),
                        ("Blockchain", payload["blockchain"]["latest_status"], "auto"),
                        ("Latest Verification", payload["verification_summary"]["latest_result"], "auto"),
                        ("Chain Integrity", "VALID" if payload["blockchain"]["chain_valid"] else "INVALID", "auto"),
                    ],
                    content_w,
                    colors,
                    Paragraph,
                    Table,
                    TableStyle,
                )
            )
            story.append(Spacer(1, 6))

            story.append(Paragraph("1. Evidence Metadata", styles["section"]))
            story.append(
                _make_kv_table(
                    [
                        ("Evidence ID", evidence.evidence_id, True),
                        ("Original Filename", evidence.original_filename, False),
                        ("Category / Format", f"{(evidence.category or 'other').upper()} ({evidence.file_extension}, {evidence.content_type})", False),
                        ("File Size", _fmt_size(evidence.file_size), False),
                        ("Storage Layout", f"Off-chain 1 MB fragments ({evidence.fragment_count} fragment(s))" if evidence.is_fragmented else "Off-chain single file", False),
                        ("SHA-256 Digest", evidence.sha256_hash, True),
                        ("Case ID / Number", f"{evidence.case_id or 'Unassigned'}  |  {evidence.case_number or 'N/A'}", False),
                        ("Description", evidence.description or "No description provided.", False),
                        ("Uploader", uploader_label, False),
                        ("Current Custodian", custodian_label, False),
                        ("Upload Timestamp", _fmt_dt(evidence.upload_date), False),
                    ],
                    styles,
                    content_w,
                    colors,
                    Paragraph,
                    Table,
                    TableStyle,
                )
            )

            story.append(Paragraph("2. Blockchain Registration Details", styles["section"]))
            story.append(
                _make_kv_table(
                    [
                        ("Ledger Mode", "Centralized SQLite Python Blockchain Simulation", False),
                        ("Registration Status", payload["blockchain"]["latest_status"], False),
                        ("Chain Validation", "VALID — All block hash links verified" if payload["blockchain"]["chain_valid"] else "INVALID — Integrity break detected", False),
                        ("Block Index", str(payload["blockchain"]["latest_block_number"]) if payload["blockchain"]["latest_block_number"] is not None else "N/A", False),
                        ("Block / TX Hash", payload["blockchain"]["current_block_hash"] or payload["blockchain"]["latest_transaction_hash"] or "N/A", True),
                        ("Previous Block Hash", payload["blockchain"]["previous_block_hash"] or "N/A", True),
                        ("Total Ledger TXs", str(len(txs)), False),
                        ("Chain of Custody Events", str(custody_count), False),
                    ],
                    styles,
                    content_w,
                    colors,
                    Paragraph,
                    Table,
                    TableStyle,
                )
            )

            story.append(Paragraph("3. Verification History (Latest 10 Attempts)", styles["section"]))
            if verifications:
                v_data = [
                    [
                        Paragraph("Timestamp (UTC)", styles["th"]),
                        Paragraph("Type", styles["th"]),
                        Paragraph("Result", styles["th"]),
                        Paragraph("Submitted File / Details", styles["th"]),
                    ]
                ]
                for v in verifications[:10]:
                    fg, _bg = _status_colors(v.result)
                    detail_txt = f"File: {_safe(v.submitted_filename or 'N/A')}"
                    if v.submitted_hash:
                        detail_txt += f"<br/><font name='Courier' size='6.7'>SHA: {v.submitted_hash[:24]}…</font>"
                    if v.details:
                        detail_txt += f"<br/>{_safe(v.details[:140])}"
                    v_data.append(
                        [
                            Paragraph(_safe(_fmt_dt(v.verified_at)), styles["td"]),
                            Paragraph(_safe(v.verification_type), styles["td"]),
                            Paragraph(f"<font color='{fg}'><b>{_safe(v.result)}</b></font>", styles["td"]),
                            Paragraph(detail_txt, styles["td"]),
                        ]
                    )
                v_tbl = Table(
                    v_data,
                    colWidths=[content_w * 0.21, content_w * 0.17, content_w * 0.12, content_w * 0.50],
                    repeatRows=1,
                )
                v_tbl.setStyle(
                    TableStyle(
                        [
                            ("BACKGROUND", (0, 0), (-1, 0), colors.HexColor(_SLATE_DARK)),
                            ("ROWBACKGROUNDS", (0, 1), (-1, -1), [colors.white, colors.HexColor(_SLATE_LIGHT)]),
                            ("GRID", (0, 0), (-1, -1), 0.4, colors.HexColor(_BORDER)),
                            ("VALIGN", (0, 0), (-1, -1), "TOP"),
                            ("LEFTPADDING", (0, 0), (-1, -1), 6),
                            ("RIGHTPADDING", (0, 0), (-1, -1), 6),
                            ("TOPPADDING", (0, 0), (-1, -1), 5),
                            ("BOTTOMPADDING", (0, 0), (-1, -1), 5),
                        ]
                    )
                )
                story.append(v_tbl)
            else:
                story.append(Paragraph("No verification attempts have been recorded yet for this evidence.", styles["note"]))

        pdf_path = _build_pdf_document(
            filename,
            report_title=f"Digital Evidence Preservation Report",
            report_subtitle=f"Evidence ID: {evidence.evidence_id}  •  {evidence.original_filename}",
            badge_text="Preservation Report",
            generated_by=actor.username,
            generated_at=now,
            body_builder=_body,
        )
        payload["report_file"] = pdf_path.name
    else:
        filename = f"evidence_report_{evidence.evidence_id}_{timestamp_slug}.json"
        json_path = _write_json_report(filename, payload)
        payload["report_file"] = json_path.name

    record_custody_event(
        db,
        CustodyAction.REPORT_GENERATED,
        f"Evidence preservation report generated ({output_format.upper()}) by '{actor.username}': {payload['report_file']}.",
        evidence_id=evidence.evidence_id,
        user_id=actor.id,
        ip_address=ip_address,
        commit=True,
    )

    return payload, pdf_path


# ---------------------------------------------------------------------------
# 2. Chain of Custody Report
# ---------------------------------------------------------------------------


def generate_chain_of_custody_report(
    db: Session,
    evidence: Evidence,
    actor: User,
    *,
    output_format: str = "json",
    ip_address: str | None = None,
) -> tuple[dict[str, Any], Path | None]:
    """Generate a chronological chain-of-custody report (JSON or styled PDF)."""
    now = datetime.now(timezone.utc)
    events = (
        db.query(ChainOfCustody)
        .filter(ChainOfCustody.evidence_id == evidence.evidence_id)
        .order_by(ChainOfCustody.timestamp.asc(), ChainOfCustody.id.asc())
        .all()
    )

    # Resolve usernames once for readability
    user_ids = {ev.user_id for ev in events if ev.user_id}
    user_map = {}
    if user_ids:
        for u in db.query(User).filter(User.id.in_(user_ids)).all():
            user_map[u.id] = f"{u.full_name} ({u.username})"

    serialized_events = [
        {
            "id": ev.id,
            "timestamp": ev.timestamp.isoformat(),
            "action": ev.action,
            "user_id": ev.user_id,
            "actor": user_map.get(ev.user_id, f"User #{ev.user_id}" if ev.user_id else "System"),
            "description": ev.description,
            "transaction_hash": ev.transaction_hash,
        }
        for ev in events
    ]

    payload: dict[str, Any] = {
        "report_type": "chain_of_custody_report",
        "generated_at": now,
        "generated_by": actor.username,
        "evidence_id": evidence.evidence_id,
        "original_filename": evidence.original_filename,
        "sha256_hash": evidence.sha256_hash,
        "total_events": len(serialized_events),
        "events": serialized_events,
    }

    timestamp_slug = now.strftime("%Y%m%dT%H%M%SZ")
    pdf_path: Path | None = None

    if output_format.lower() == "pdf":
        filename = f"custody_report_{evidence.evidence_id}_{timestamp_slug}.pdf"

        def _body(story, styles, content_w, colors, _HR, Paragraph, Spacer, Table, TableStyle):
            story.append(
                _make_kpi_strip(
                    [
                        ("Evidence Status", evidence.status, "auto"),
                        ("Total Events", str(len(serialized_events)), _BLUE),
                        ("Category", (evidence.category or "other").upper(), _SLATE_DARK),
                        ("Append-Only", "IMMUTABLE", _GREEN),
                    ],
                    content_w,
                    colors,
                    Paragraph,
                    Table,
                    TableStyle,
                )
            )
            story.append(Spacer(1, 6))

            story.append(Paragraph("1. Evidence Summary", styles["section"]))
            story.append(
                _make_kv_table(
                    [
                        ("Evidence ID", evidence.evidence_id, True),
                        ("Filename", evidence.original_filename, False),
                        ("SHA-256 Digest", evidence.sha256_hash, True),
                        ("Case ID / Number", f"{evidence.case_id or 'Unassigned'}  |  {evidence.case_number or 'N/A'}", False),
                        ("File Size", _fmt_size(evidence.file_size), False),
                        ("Current Custodian", _user_label(db, evidence.current_custodian_id), False),
                    ],
                    styles,
                    content_w,
                    colors,
                    Paragraph,
                    Table,
                    TableStyle,
                )
            )

            story.append(Paragraph("2. Chronological Chain of Custody Log", styles["section"]))
            if serialized_events:
                rows = [
                    [
                        Paragraph("#", styles["th"]),
                        Paragraph("Timestamp (UTC)", styles["th"]),
                        Paragraph("Action", styles["th"]),
                        Paragraph("Actor", styles["th"]),
                        Paragraph("Description &amp; TX Hash", styles["th"]),
                    ]
                ]
                for idx, ev in enumerate(serialized_events, start=1):
                    desc_html = _safe(ev["description"])
                    if ev["transaction_hash"]:
                        desc_html += f"<br/><font name='Courier' size='6.6' color='#2563eb'>TX: {_safe(ev['transaction_hash'][:36])}…</font>"
                    rows.append(
                        [
                            Paragraph(str(idx), styles["td"]),
                            Paragraph(_safe(_fmt_dt(ev["timestamp"])), styles["td"]),
                            Paragraph(f"<b>{_safe(ev['action'])}</b>", styles["td"]),
                            Paragraph(_safe(ev["actor"]), styles["td"]),
                            Paragraph(desc_html, styles["td"]),
                        ]
                    )
                t = Table(
                    rows,
                    colWidths=[
                        content_w * 0.04,
                        content_w * 0.19,
                        content_w * 0.20,
                        content_w * 0.16,
                        content_w * 0.41,
                    ],
                    repeatRows=1,
                )
                t.setStyle(
                    TableStyle(
                        [
                            ("BACKGROUND", (0, 0), (-1, 0), colors.HexColor(_SLATE_DARK)),
                            ("ROWBACKGROUNDS", (0, 1), (-1, -1), [colors.white, colors.HexColor(_SLATE_LIGHT)]),
                            ("GRID", (0, 0), (-1, -1), 0.4, colors.HexColor(_BORDER)),
                            ("VALIGN", (0, 0), (-1, -1), "TOP"),
                            ("LEFTPADDING", (0, 0), (-1, -1), 5),
                            ("RIGHTPADDING", (0, 0), (-1, -1), 5),
                            ("TOPPADDING", (0, 0), (-1, -1), 4.5),
                            ("BOTTOMPADDING", (0, 0), (-1, -1), 4.5),
                        ]
                    )
                )
                story.append(t)
            else:
                story.append(Paragraph("No custody events recorded for this evidence.", styles["note"]))

        pdf_path = _build_pdf_document(
            filename,
            report_title="Chain of Custody Audit Report",
            report_subtitle=f"Evidence ID: {evidence.evidence_id}  •  {evidence.original_filename}",
            badge_text="Audit Trail",
            generated_by=actor.username,
            generated_at=now,
            body_builder=_body,
        )
        payload["report_file"] = pdf_path.name
    else:
        filename = f"custody_report_{evidence.evidence_id}_{timestamp_slug}.json"
        json_path = _write_json_report(filename, payload)
        payload["report_file"] = json_path.name

    record_custody_event(
        db,
        CustodyAction.REPORT_GENERATED,
        f"Chain-of-custody report generated ({output_format.upper()}) by '{actor.username}': {payload['report_file']}.",
        evidence_id=evidence.evidence_id,
        user_id=actor.id,
        ip_address=ip_address,
        commit=True,
    )

    return payload, pdf_path


# ---------------------------------------------------------------------------
# 3. Case Summary Report
# ---------------------------------------------------------------------------


def generate_case_report(
    db: Session,
    case: Case,
    actor: User,
    *,
    output_format: str = "json",
    ip_address: str | None = None,
) -> tuple[dict[str, Any], Path | None]:
    """Generate a consolidated forensic case summary report (JSON or styled PDF)."""
    now = datetime.now(timezone.utc)
    evidence_items = (
        db.query(Evidence)
        .filter(Evidence.case_id == case.case_id, Evidence.is_deleted.is_(False))
        .order_by(Evidence.upload_date.desc())
        .all()
    )

    lead_user = db.query(User).filter(User.id == case.lead_investigator_id).first()
    member_rows = []
    for m in (case.members or []):
        u = db.query(User).filter(User.id == m.user_id).first()
        if u:
            member_rows.append(
                {
                    "user_id": u.id,
                    "username": u.username,
                    "full_name": u.full_name,
                    "case_role": m.member_role,
                    "added_at": m.added_at.isoformat() if m.added_at else None,
                }
            )

    verified_count = sum(1 for e in evidence_items if e.status == EvidenceStatus.VERIFIED.value)
    registered_count = sum(1 for e in evidence_items if e.status == EvidenceStatus.REGISTERED.value)
    tampered_count = sum(1 for e in evidence_items if e.status == EvidenceStatus.TAMPERED.value)

    serialized_evidence = []
    for ev in evidence_items:
        blk = get_evidence_block(db, ev.evidence_id)
        serialized_evidence.append(
            {
                "evidence_id": ev.evidence_id,
                "original_filename": ev.original_filename,
                "category": ev.category,
                "file_size_bytes": ev.file_size,
                "sha256_hash": ev.sha256_hash,
                "status": ev.status,
                "upload_date": ev.upload_date.isoformat(),
                "block_index": blk.block_index if blk else None,
            }
        )

    payload: dict[str, Any] = {
        "report_type": "case_summary_report",
        "generated_at": now,
        "generated_by": actor.username,
        "case": {
            "case_id": case.case_id,
            "title": case.title,
            "description": case.description,
            "incident_type": case.incident_type,
            "priority": case.priority,
            "status": case.status,
            "location": case.location,
            "lead_investigator": f"{lead_user.full_name} ({lead_user.username})" if lead_user else f"User #{case.lead_investigator_id}",
            "created_at": case.created_at.isoformat() if case.created_at else None,
            "updated_at": case.updated_at.isoformat() if case.updated_at else None,
        },
        "summary": {
            "total_evidence": len(evidence_items),
            "verified_evidence": verified_count,
            "registered_evidence": registered_count,
            "tampered_evidence": tampered_count,
            "team_size": len(member_rows),
        },
        "members": member_rows,
        "evidence": serialized_evidence,
    }

    timestamp_slug = now.strftime("%Y%m%dT%H%M%SZ")
    pdf_path: Path | None = None

    if output_format.lower() == "pdf":
        filename = f"case_report_{case.case_id}_{timestamp_slug}.pdf"

        def _body(story, styles, content_w, colors, _HR, Paragraph, Spacer, Table, TableStyle):
            story.append(
                _make_kpi_strip(
                    [
                        ("Case Status", case.status, "auto"),
                        ("Priority", case.priority, _AMBER if case.priority in ("HIGH", "CRITICAL") else _BLUE),
                        ("Total Evidence", str(len(evidence_items)), _BLUE),
                        ("Verified", str(verified_count), _GREEN),
                        ("Tampered", str(tampered_count), _RED if tampered_count > 0 else _SLATE_MID),
                    ],
                    content_w,
                    colors,
                    Paragraph,
                    Table,
                    TableStyle,
                )
            )
            story.append(Spacer(1, 6))

            story.append(Paragraph("1. Case Profile", styles["section"]))
            story.append(
                _make_kv_table(
                    [
                        ("Case ID", case.case_id, True),
                        ("Title", case.title, False),
                        ("Incident Type", case.incident_type or "N/A", False),
                        ("Location", case.location or "N/A", False),
                        ("Lead Investigator", payload["case"]["lead_investigator"], False),
                        ("Created At", _fmt_dt(case.created_at), False),
                        ("Description", case.description or "No description provided.", False),
                    ],
                    styles,
                    content_w,
                    colors,
                    Paragraph,
                    Table,
                    TableStyle,
                )
            )

            story.append(Paragraph(f"2. Assigned Investigation Team ({len(member_rows)})", styles["section"]))
            if member_rows:
                m_rows = [
                    [
                        Paragraph("Full Name", styles["th"]),
                        Paragraph("Username", styles["th"]),
                        Paragraph("Case Role", styles["th"]),
                        Paragraph("Assigned At (UTC)", styles["th"]),
                    ]
                ]
                for m in member_rows:
                    m_rows.append(
                        [
                            Paragraph(_safe(m["full_name"]), styles["td"]),
                            Paragraph(_safe(m["username"]), styles["td"]),
                            Paragraph(f"<b>{_safe(m['case_role'])}</b>", styles["td"]),
                            Paragraph(_safe(_fmt_dt(m["added_at"])), styles["td"]),
                        ]
                    )
                mt = Table(
                    m_rows,
                    colWidths=[content_w * 0.30, content_w * 0.22, content_w * 0.20, content_w * 0.28],
                    repeatRows=1,
                )
                mt.setStyle(
                    TableStyle(
                        [
                            ("BACKGROUND", (0, 0), (-1, 0), colors.HexColor(_SLATE_DARK)),
                            ("ROWBACKGROUNDS", (0, 1), (-1, -1), [colors.white, colors.HexColor(_SLATE_LIGHT)]),
                            ("GRID", (0, 0), (-1, -1), 0.4, colors.HexColor(_BORDER)),
                            ("LEFTPADDING", (0, 0), (-1, -1), 6),
                            ("RIGHTPADDING", (0, 0), (-1, -1), 6),
                            ("TOPPADDING", (0, 0), (-1, -1), 4.5),
                            ("BOTTOMPADDING", (0, 0), (-1, -1), 4.5),
                        ]
                    )
                )
                story.append(mt)
            else:
                story.append(Paragraph("No investigators listed.", styles["note"]))

            story.append(Paragraph(f"3. Attached Digital Evidence Inventory ({len(serialized_evidence)})", styles["section"]))
            if serialized_evidence:
                e_rows = [
                    [
                        Paragraph("Evidence ID", styles["th"]),
                        Paragraph("Filename &amp; SHA-256", styles["th"]),
                        Paragraph("Category", styles["th"]),
                        Paragraph("Size", styles["th"]),
                        Paragraph("Block", styles["th"]),
                        Paragraph("Status", styles["th"]),
                    ]
                ]
                for ev in serialized_evidence:
                    fg, _bg = _status_colors(ev["status"])
                    e_rows.append(
                        [
                            Paragraph(f"<font name='Courier' size='6.9'>{_safe(ev['evidence_id'])}</font>", styles["td"]),
                            Paragraph(
                                f"{_safe(ev['original_filename'])}<br/>"
                                f"<font name='Courier' size='6.3' color='#475569'>{_safe(ev['sha256_hash'][:28])}…</font>",
                                styles["td"],
                            ),
                            Paragraph(_safe((ev["category"] or "other").upper()), styles["td"]),
                            Paragraph(_safe(_fmt_size(ev["file_size_bytes"]).split(" (")[0]), styles["td"]),
                            Paragraph(f"#{ev['block_index']}" if ev["block_index"] is not None else "—", styles["td"]),
                            Paragraph(f"<font color='{fg}'><b>{_safe(ev['status'])}</b></font>", styles["td"]),
                        ]
                    )
                et = Table(
                    e_rows,
                    colWidths=[
                        content_w * 0.21,
                        content_w * 0.36,
                        content_w * 0.11,
                        content_w * 0.11,
                        content_w * 0.08,
                        content_w * 0.13,
                    ],
                    repeatRows=1,
                )
                et.setStyle(
                    TableStyle(
                        [
                            ("BACKGROUND", (0, 0), (-1, 0), colors.HexColor(_SLATE_DARK)),
                            ("ROWBACKGROUNDS", (0, 1), (-1, -1), [colors.white, colors.HexColor(_SLATE_LIGHT)]),
                            ("GRID", (0, 0), (-1, -1), 0.4, colors.HexColor(_BORDER)),
                            ("VALIGN", (0, 0), (-1, -1), "TOP"),
                            ("LEFTPADDING", (0, 0), (-1, -1), 5),
                            ("RIGHTPADDING", (0, 0), (-1, -1), 5),
                            ("TOPPADDING", (0, 0), (-1, -1), 4.5),
                            ("BOTTOMPADDING", (0, 0), (-1, -1), 4.5),
                        ]
                    )
                )
                story.append(et)
            else:
                story.append(Paragraph("No evidence items are attached to this case yet.", styles["note"]))

        pdf_path = _build_pdf_document(
            filename,
            report_title="Forensic Case Summary Report",
            report_subtitle=f"Case ID: {case.case_id}  •  {case.title}",
            badge_text="Case Report",
            generated_by=actor.username,
            generated_at=now,
            body_builder=_body,
        )
        payload["report_file"] = pdf_path.name
    else:
        filename = f"case_report_{case.case_id}_{timestamp_slug}.json"
        json_path = _write_json_report(filename, payload)
        payload["report_file"] = json_path.name

    record_custody_event(
        db,
        CustodyAction.REPORT_GENERATED,
        f"Case summary report generated ({output_format.upper()}) for '{case.case_id}' by '{actor.username}': {payload['report_file']}.",
        evidence_id=None,
        user_id=actor.id,
        ip_address=ip_address,
        commit=True,
    )

    return payload, pdf_path
