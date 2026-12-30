"""SQLAlchemy ORM models for the Secure Digital Evidence Preservation backend."""

from __future__ import annotations

from datetime import datetime, timezone
from enum import Enum

from sqlalchemy import (
    Boolean,
    DateTime,
    ForeignKey,
    Index,
    Integer,
    String,
    Text,
    TypeDecorator,
    UniqueConstraint,
    event,
)
from sqlalchemy.orm import Mapped, mapped_column, relationship

from database import Base


def utcnow() -> datetime:
    return datetime.now(timezone.utc)


class UTCDateTime(TypeDecorator):
    """Stores UTC datetimes and ensures timezone-aware UTC values are returned by SQLite."""

    impl = DateTime(timezone=True)
    cache_ok = True

    def process_bind_param(self, value: datetime | None, _dialect) -> datetime | None:
        if value is None:
            return None
        if value.tzinfo is None:
            return value.replace(tzinfo=timezone.utc)
        return value.astimezone(timezone.utc)

    def process_result_value(self, value: datetime | None, _dialect) -> datetime | None:
        if value is None:
            return None
        if value.tzinfo is None:
            return value.replace(tzinfo=timezone.utc)
        return value.astimezone(timezone.utc)


class UserRole(str, Enum):
    INVESTIGATOR = "investigator"
    ADMINISTRATOR = "administrator"


class EvidenceStatus(str, Enum):
    UPLOADED = "UPLOADED"
    REGISTERED = "REGISTERED"
    VERIFIED = "VERIFIED"
    TAMPERED = "TAMPERED"
    DELETED = "DELETED"


class EvidenceCategory(str, Enum):
    IMAGE = "image"
    DOCUMENT = "document"
    AUDIO = "audio"
    VIDEO = "video"
    OTHER = "other"


class BlockchainTxStatus(str, Enum):
    PENDING = "PENDING"
    CONFIRMED = "CONFIRMED"
    FAILED = "FAILED"


class VerificationResult(str, Enum):
    VERIFIED = "VERIFIED"
    TAMPERED = "TAMPERED"
    NOT_FOUND = "NOT_FOUND"
    NOT_REGISTERED = "NOT_REGISTERED"
    BLOCKCHAIN_UNAVAILABLE = "BLOCKCHAIN_UNAVAILABLE"


class CustodyAction(str, Enum):
    EVIDENCE_UPLOADED = "EVIDENCE_UPLOADED"
    EVIDENCE_UPLOAD_FAILED = "EVIDENCE_UPLOAD_FAILED"
    BLOCKCHAIN_REGISTERED = "BLOCKCHAIN_REGISTERED"
    BLOCKCHAIN_REGISTRATION_FAILED = "BLOCKCHAIN_REGISTRATION_FAILED"
    EVIDENCE_ACCESSED = "EVIDENCE_ACCESSED"
    EVIDENCE_VERIFIED = "EVIDENCE_VERIFIED"
    EVIDENCE_TRANSFERRED = "EVIDENCE_TRANSFERRED"
    EVIDENCE_DELETED = "EVIDENCE_DELETED"
    REPORT_GENERATED = "REPORT_GENERATED"


class CaseStatus(str, Enum):
    OPEN = "OPEN"
    UNDER_INVESTIGATION = "UNDER_INVESTIGATION"
    CLOSED = "CLOSED"
    ARCHIVED = "ARCHIVED"


class CasePriority(str, Enum):
    LOW = "LOW"
    MEDIUM = "MEDIUM"
    HIGH = "HIGH"
    CRITICAL = "CRITICAL"


class CaseMemberRole(str, Enum):
    LEAD = "LEAD"
    COLLABORATOR = "COLLABORATOR"


class User(Base):
    __tablename__ = "users"

    id: Mapped[int] = mapped_column(Integer, primary_key=True, index=True)
    username: Mapped[str] = mapped_column(String(64), unique=True, index=True, nullable=False)
    email: Mapped[str] = mapped_column(String(255), unique=True, index=True, nullable=False)
    full_name: Mapped[str] = mapped_column(String(120), nullable=False)
    hashed_password: Mapped[str] = mapped_column(String(255), nullable=False)
    role: Mapped[str] = mapped_column(
        String(32), nullable=False, default=UserRole.INVESTIGATOR.value, index=True
    )
    is_active: Mapped[bool] = mapped_column(Boolean, nullable=False, default=True)
    created_at: Mapped[datetime] = mapped_column(
        UTCDateTime, nullable=False, default=utcnow
    )

    evidence_items: Mapped[list["Evidence"]] = relationship(
        "Evidence",
        back_populates="uploader",
        foreign_keys="Evidence.uploader_id",
    )
    verifications: Mapped[list["VerificationHistory"]] = relationship(
        "VerificationHistory", back_populates="verified_by"
    )
    custody_events: Mapped[list["ChainOfCustody"]] = relationship(
        "ChainOfCustody", back_populates="user"
    )
    chat_messages: Mapped[list["ChatHistory"]] = relationship(
        "ChatHistory", back_populates="user"
    )


class Evidence(Base):
    __tablename__ = "evidence"

    id: Mapped[int] = mapped_column(Integer, primary_key=True, index=True)
    evidence_id: Mapped[str] = mapped_column(String(64), unique=True, index=True, nullable=False)
    original_filename: Mapped[str] = mapped_column(String(255), nullable=False)
    stored_filename: Mapped[str] = mapped_column(String(255), unique=True, nullable=False)
    storage_path: Mapped[str] = mapped_column(String(512), nullable=False)
    content_type: Mapped[str] = mapped_column(String(128), nullable=False, default="application/octet-stream")
    file_extension: Mapped[str] = mapped_column(String(16), nullable=False)
    file_size: Mapped[int] = mapped_column(Integer, nullable=False)
    category: Mapped[str] = mapped_column(
        String(32), nullable=False, default=EvidenceCategory.OTHER.value, index=True
    )
    is_fragmented: Mapped[bool] = mapped_column(Boolean, nullable=False, default=True)
    fragment_count: Mapped[int] = mapped_column(Integer, nullable=False, default=0)
    sha256_hash: Mapped[str] = mapped_column(String(64), nullable=False, index=True)
    description: Mapped[str | None] = mapped_column(Text, nullable=True)
    case_number: Mapped[str | None] = mapped_column(String(100), nullable=True, index=True)
    case_id: Mapped[str | None] = mapped_column(
        String(64), ForeignKey("cases.case_id"), nullable=True, index=True
    )
    status: Mapped[str] = mapped_column(
        String(32), nullable=False, default=EvidenceStatus.UPLOADED.value, index=True
    )

    is_deleted: Mapped[bool] = mapped_column(Boolean, nullable=False, default=False, index=True)
    deleted_at: Mapped[datetime | None] = mapped_column(UTCDateTime, nullable=True)
    deleted_by_id: Mapped[int | None] = mapped_column(
        Integer, ForeignKey("users.id"), nullable=True
    )

    uploader_id: Mapped[int] = mapped_column(
        Integer, ForeignKey("users.id"), nullable=False, index=True
    )
    current_custodian_id: Mapped[int | None] = mapped_column(
        Integer, ForeignKey("users.id"), nullable=True, index=True
    )
    upload_date: Mapped[datetime] = mapped_column(
        UTCDateTime, nullable=False, default=utcnow, index=True
    )
    updated_at: Mapped[datetime] = mapped_column(
        UTCDateTime, nullable=False, default=utcnow, onupdate=utcnow
    )

    uploader: Mapped["User"] = relationship(
        "User", back_populates="evidence_items", foreign_keys=[uploader_id]
    )
    current_custodian: Mapped["User | None"] = relationship(
        "User", foreign_keys=[current_custodian_id]
    )
    blockchain_transactions: Mapped[list["BlockchainTransaction"]] = relationship(
        "BlockchainTransaction",
        back_populates="evidence",
        order_by="BlockchainTransaction.created_at.desc()",
    )
    verifications: Mapped[list["VerificationHistory"]] = relationship(
        "VerificationHistory",
        back_populates="evidence",
        order_by="VerificationHistory.verified_at.desc()",
    )
    custody_events: Mapped[list["ChainOfCustody"]] = relationship(
        "ChainOfCustody",
        back_populates="evidence",
        order_by="ChainOfCustody.timestamp.asc()",
    )
    fragments: Mapped[list["EvidenceFragment"]] = relationship(
        "EvidenceFragment",
        back_populates="evidence",
        order_by="EvidenceFragment.fragment_index.asc()",
    )
    case: Mapped["Case | None"] = relationship(
        "Case", back_populates="evidence_items", foreign_keys=[case_id]
    )

    __table_args__ = (
        Index("ix_evidence_uploader_deleted", "uploader_id", "is_deleted"),
    )


class Case(Base):
    """Digital forensic investigation case grouping evidence and assigned investigators."""

    __tablename__ = "cases"

    id: Mapped[int] = mapped_column(Integer, primary_key=True, index=True)
    case_id: Mapped[str] = mapped_column(String(64), unique=True, index=True, nullable=False)
    title: Mapped[str] = mapped_column(String(200), nullable=False)
    description: Mapped[str | None] = mapped_column(Text, nullable=True)
    incident_type: Mapped[str] = mapped_column(String(100), nullable=False, default="Cybercrime")
    incident_date: Mapped[str | None] = mapped_column(String(32), nullable=True)
    location: Mapped[str | None] = mapped_column(String(200), nullable=True)
    priority: Mapped[str] = mapped_column(
        String(24), nullable=False, default=CasePriority.MEDIUM.value, index=True
    )
    status: Mapped[str] = mapped_column(
        String(32), nullable=False, default=CaseStatus.OPEN.value, index=True
    )
    notes: Mapped[str | None] = mapped_column(Text, nullable=True)
    lead_investigator_id: Mapped[int] = mapped_column(
        Integer, ForeignKey("users.id"), nullable=False, index=True
    )
    created_at: Mapped[datetime] = mapped_column(
        UTCDateTime, nullable=False, default=utcnow, index=True
    )
    updated_at: Mapped[datetime] = mapped_column(
        UTCDateTime, nullable=False, default=utcnow, onupdate=utcnow
    )

    lead_investigator: Mapped["User"] = relationship("User", foreign_keys=[lead_investigator_id])
    members: Mapped[list["CaseMember"]] = relationship(
        "CaseMember",
        back_populates="case",
        cascade="all, delete-orphan",
        order_by="CaseMember.added_at.asc()",
    )
    evidence_items: Mapped[list["Evidence"]] = relationship(
        "Evidence",
        back_populates="case",
        foreign_keys="Evidence.case_id",
        order_by="Evidence.upload_date.desc()",
    )


class CaseMember(Base):
    """Associates investigators with a case (LEAD or COLLABORATOR)."""

    __tablename__ = "case_members"

    id: Mapped[int] = mapped_column(Integer, primary_key=True, index=True)
    case_id: Mapped[str] = mapped_column(
        String(64), ForeignKey("cases.case_id"), nullable=False, index=True
    )
    user_id: Mapped[int] = mapped_column(
        Integer, ForeignKey("users.id"), nullable=False, index=True
    )
    member_role: Mapped[str] = mapped_column(
        String(32), nullable=False, default=CaseMemberRole.COLLABORATOR.value
    )
    added_by_id: Mapped[int | None] = mapped_column(
        Integer, ForeignKey("users.id"), nullable=True
    )
    added_at: Mapped[datetime] = mapped_column(
        UTCDateTime, nullable=False, default=utcnow
    )

    case: Mapped["Case"] = relationship("Case", back_populates="members")
    user: Mapped["User"] = relationship("User", foreign_keys=[user_id])
    added_by: Mapped["User | None"] = relationship("User", foreign_keys=[added_by_id])

    __table_args__ = (
        UniqueConstraint("case_id", "user_id", name="uq_case_member_user"),
    )


class EvidenceFragment(Base):
    """Stores metadata and SHA-256 hash for a single 1 MB off-chain evidence fragment."""

    __tablename__ = "evidence_fragments"

    id: Mapped[int] = mapped_column(Integer, primary_key=True, index=True)
    evidence_id: Mapped[str] = mapped_column(
        String(64), ForeignKey("evidence.evidence_id"), nullable=False, index=True
    )
    fragment_index: Mapped[int] = mapped_column(Integer, nullable=False)
    stored_filename: Mapped[str] = mapped_column(String(255), unique=True, nullable=False)
    size_bytes: Mapped[int] = mapped_column(Integer, nullable=False)
    sha256_hash: Mapped[str] = mapped_column(String(64), nullable=False, index=True)
    created_at: Mapped[datetime] = mapped_column(
        UTCDateTime, nullable=False, default=utcnow
    )

    evidence: Mapped["Evidence"] = relationship("Evidence", back_populates="fragments")

    __table_args__ = (
        UniqueConstraint("evidence_id", "fragment_index", name="uq_evidence_fragment_order"),
    )


class BlockchainBlock(Base):
    """Persisted block in the centralized, tamper-evident Python blockchain simulation.

    Each block links to the previous block via SHA-256 (`previous_hash`).
    This is a simulated ledger stored in SQLite, NOT a decentralized blockchain.
    """

    __tablename__ = "blockchain_blocks"

    id: Mapped[int] = mapped_column(Integer, primary_key=True, index=True)
    block_index: Mapped[int] = mapped_column(Integer, unique=True, index=True, nullable=False)
    timestamp: Mapped[str] = mapped_column(String(64), nullable=False)
    evidence_id: Mapped[str] = mapped_column(String(64), unique=True, index=True, nullable=False)
    evidence_hash: Mapped[str] = mapped_column(String(64), nullable=False, index=True)
    previous_hash: Mapped[str] = mapped_column(String(64), nullable=False)
    current_hash: Mapped[str] = mapped_column(String(64), unique=True, index=True, nullable=False)


class BlockchainTransaction(Base):
    __tablename__ = "blockchain_transactions"

    id: Mapped[int] = mapped_column(Integer, primary_key=True, index=True)
    evidence_id: Mapped[str] = mapped_column(
        String(64), ForeignKey("evidence.evidence_id"), nullable=False, index=True
    )
    transaction_hash: Mapped[str | None] = mapped_column(String(128), unique=True, index=True, nullable=True)
    block_number: Mapped[int | None] = mapped_column(Integer, nullable=True, index=True)
    contract_address: Mapped[str | None] = mapped_column(String(64), nullable=True)
    uploader_wallet: Mapped[str | None] = mapped_column(String(64), nullable=True)
    evidence_hash: Mapped[str] = mapped_column(String(64), nullable=False)
    status: Mapped[str] = mapped_column(
        String(32), nullable=False, default=BlockchainTxStatus.PENDING.value, index=True
    )
    gas_used: Mapped[int | None] = mapped_column(Integer, nullable=True)
    network_url: Mapped[str | None] = mapped_column(String(255), nullable=True)
    blockchain_timestamp: Mapped[int | None] = mapped_column(Integer, nullable=True)
    error_message: Mapped[str | None] = mapped_column(Text, nullable=True)
    created_at: Mapped[datetime] = mapped_column(
        UTCDateTime, nullable=False, default=utcnow, index=True
    )

    evidence: Mapped["Evidence"] = relationship("Evidence", back_populates="blockchain_transactions")


class VerificationHistory(Base):
    __tablename__ = "verification_history"

    id: Mapped[int] = mapped_column(Integer, primary_key=True, index=True)
    evidence_id: Mapped[str] = mapped_column(
        String(64), ForeignKey("evidence.evidence_id"), nullable=False, index=True
    )
    verified_by_id: Mapped[int] = mapped_column(
        Integer, ForeignKey("users.id"), nullable=False, index=True
    )
    verification_type: Mapped[str] = mapped_column(String(32), nullable=False)
    submitted_filename: Mapped[str | None] = mapped_column(String(255), nullable=True)
    submitted_hash: Mapped[str | None] = mapped_column(String(64), nullable=True)
    blockchain_hash: Mapped[str | None] = mapped_column(String(64), nullable=True)
    blockchain_tx_hash: Mapped[str | None] = mapped_column(String(128), nullable=True)
    result: Mapped[str] = mapped_column(String(32), nullable=False, index=True)
    details: Mapped[str | None] = mapped_column(Text, nullable=True)
    verified_at: Mapped[datetime] = mapped_column(
        UTCDateTime, nullable=False, default=utcnow, index=True
    )

    evidence: Mapped["Evidence"] = relationship("Evidence", back_populates="verifications")
    verified_by: Mapped["User"] = relationship("User", back_populates="verifications")


class ChainOfCustody(Base):
    """Append-only chain-of-custody audit log table."""

    __tablename__ = "chain_of_custody"

    id: Mapped[int] = mapped_column(Integer, primary_key=True, index=True)
    evidence_id: Mapped[str | None] = mapped_column(
        String(64), ForeignKey("evidence.evidence_id"), nullable=True, index=True
    )
    user_id: Mapped[int | None] = mapped_column(
        Integer, ForeignKey("users.id"), nullable=True, index=True
    )
    action: Mapped[str] = mapped_column(String(64), nullable=False, index=True)
    description: Mapped[str] = mapped_column(Text, nullable=False)
    transaction_hash: Mapped[str | None] = mapped_column(String(128), nullable=True, index=True)
    ip_address: Mapped[str | None] = mapped_column(String(64), nullable=True)
    timestamp: Mapped[datetime] = mapped_column(
        UTCDateTime, nullable=False, default=utcnow, index=True
    )

    evidence: Mapped["Evidence | None"] = relationship("Evidence", back_populates="custody_events")
    user: Mapped["User | None"] = relationship("User", back_populates="custody_events")


@event.listens_for(ChainOfCustody, "before_update")
def _prevent_custody_update(_mapper, _connection, _target) -> None:
    raise ValueError("ChainOfCustody records are immutable and cannot be modified.")


@event.listens_for(ChainOfCustody, "before_delete")
def _prevent_custody_delete(_mapper, _connection, _target) -> None:
    raise ValueError("ChainOfCustody records are immutable and cannot be deleted.")


class ChatHistory(Base):
    __tablename__ = "chat_history"

    id: Mapped[int] = mapped_column(Integer, primary_key=True, index=True)
    user_id: Mapped[int] = mapped_column(
        Integer, ForeignKey("users.id"), nullable=False, index=True
    )
    evidence_id: Mapped[str | None] = mapped_column(
        String(64), ForeignKey("evidence.evidence_id"), nullable=True, index=True
    )
    case_id: Mapped[str | None] = mapped_column(
        String(64), ForeignKey("cases.case_id"), nullable=True, index=True
    )
    question: Mapped[str] = mapped_column(Text, nullable=False)
    answer: Mapped[str] = mapped_column(Text, nullable=False)
    source_type: Mapped[str] = mapped_column(String(48), nullable=False)
    model_used: Mapped[str | None] = mapped_column(String(64), nullable=True)
    created_at: Mapped[datetime] = mapped_column(
        UTCDateTime, nullable=False, default=utcnow, index=True
    )

    user: Mapped["User"] = relationship("User", back_populates="chat_messages")
