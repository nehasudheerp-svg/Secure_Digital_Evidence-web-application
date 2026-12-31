"""Pydantic schemas for request validation and API responses."""

from __future__ import annotations

from datetime import datetime
from typing import Any, Literal

from pydantic import BaseModel, ConfigDict, Field, field_validator


# ---------------------------------------------------------------------------
# Common / Health
# ---------------------------------------------------------------------------


class MessageResponse(BaseModel):
    message: str
    detail: dict[str, Any] | None = None


class HealthResponse(BaseModel):
    status: str
    app_name: str
    version: str
    database: str
    blockchain_mode: str = "python_simulation"
    blockchain_configured: bool
    blockchain_valid: bool = True
    openai_configured: bool
    jwt_secret_configured: bool
    timestamp: datetime


# ---------------------------------------------------------------------------
# Authentication & Users
# ---------------------------------------------------------------------------


class UserRegisterRequest(BaseModel):
    """Public registration payload. Role is intentionally excluded (always investigator)."""

    username: str = Field(..., min_length=3, max_length=64, pattern=r"^[a-zA-Z0-9_.-]+$")
    email: str = Field(..., min_length=5, max_length=255)
    full_name: str = Field(..., min_length=2, max_length=120)
    password: str = Field(..., min_length=8, max_length=128)

    @field_validator("email")
    @classmethod
    def validate_email_basic(cls, value: str) -> str:
        cleaned = value.strip().lower()
        if "@" not in cleaned or "." not in cleaned.split("@")[-1]:
            raise ValueError("Please provide a valid email address.")
        return cleaned


class UserLoginRequest(BaseModel):
    username: str = Field(..., min_length=1, max_length=255)
    password: str = Field(..., min_length=1, max_length=128)


class UserResponse(BaseModel):
    model_config = ConfigDict(from_attributes=True)

    id: int
    username: str
    email: str
    full_name: str
    role: str
    is_active: bool
    created_at: datetime


class UserSummaryResponse(BaseModel):
    """Minimal non-sensitive user fields for custody transfer recipient selection."""

    model_config = ConfigDict(from_attributes=True)

    id: int
    username: str
    full_name: str
    role: str


class TokenResponse(BaseModel):
    access_token: str
    token_type: str = "bearer"
    expires_in_minutes: int
    user: UserResponse


# ---------------------------------------------------------------------------
# Evidence
# ---------------------------------------------------------------------------


class EvidenceFragmentInfo(BaseModel):
    model_config = ConfigDict(from_attributes=True)

    fragment_index: int
    size_bytes: int
    sha256_hash: str


class EvidenceResponse(BaseModel):
    model_config = ConfigDict(from_attributes=True)

    id: int
    evidence_id: str
    original_filename: str
    stored_filename: str
    content_type: str
    file_extension: str
    file_size: int
    category: str = "other"
    is_fragmented: bool = True
    fragment_count: int = 0
    sha256_hash: str
    description: str | None = None
    case_number: str | None = None
    case_id: str | None = None
    status: str
    is_deleted: bool
    deleted_at: datetime | None = None
    uploader_id: int
    current_custodian_id: int | None = None
    uploader_username: str | None = None
    current_custodian_username: str | None = None
    upload_date: datetime
    updated_at: datetime


class EvidenceDetailResponse(EvidenceResponse):
    blockchain_registered: bool = False
    latest_transaction_hash: str | None = None
    latest_block_number: int | None = None
    latest_verification_result: str | None = None
    fragments: list[EvidenceFragmentInfo] = Field(default_factory=list)


class EvidenceListResponse(BaseModel):
    total: int
    skip: int
    limit: int
    items: list[EvidenceResponse]


class EvidenceTransferRequest(BaseModel):
    recipient_username: str = Field(..., min_length=3, max_length=64)
    reason: str = Field(..., min_length=3, max_length=500)


class EvidenceTransferResponse(EvidenceResponse):
    previous_custodian_id: int | None = None
    previous_custodian_username: str | None = None
    transferred_at: datetime


class EvidenceDeleteResponse(BaseModel):
    message: str
    evidence_id: str
    status: str
    deleted_at: datetime


class DashboardActivityItem(BaseModel):
    model_config = ConfigDict(from_attributes=True)

    id: int
    evidence_id: str | None = None
    action: str
    description: str
    transaction_hash: str | None = None
    timestamp: datetime


class EvidenceDashboardResponse(BaseModel):
    total_evidence: int
    verified_evidence: int
    pending_blockchain: int
    registered_evidence: int
    tampered_evidence: int
    deleted_evidence: int = 0
    status_distribution: dict[str, int]
    category_distribution: dict[str, int]
    recent_uploads: list[EvidenceResponse]
    recent_activity: list[DashboardActivityItem]


# ---------------------------------------------------------------------------
# Blockchain
# ---------------------------------------------------------------------------


class BlockchainStatusResponse(BaseModel):
    connected: bool
    storage_backend: str = "sqlite"
    network_type: str = "python_blockchain_simulation"
    is_decentralized: bool = False
    genesis_present: bool
    is_valid: bool
    total_blocks: int
    evidence_records: int
    latest_block: int | None = None
    latest_block_hash: str | None = None
    latest_block_timestamp: str | None = None
    validation_errors: int = 0
    notice: str


class BlockchainBlockResponse(BaseModel):
    block_index: int
    timestamp: str
    evidence_id: str
    evidence_hash: str
    previous_hash: str
    current_hash: str
    redacted: bool = False


class BlockchainChainResponse(BaseModel):
    total_blocks: int
    is_valid: bool
    storage_backend: str = "sqlite"
    network_type: str = "python_blockchain_simulation"
    blocks: list[BlockchainBlockResponse]
    notice: str


class BlockchainValidationErrorItem(BaseModel):
    block_index: int | None = None
    type: str
    message: str


class BlockchainValidationResponse(BaseModel):
    is_valid: bool
    total_blocks: int
    checked_blocks: int
    genesis_present: bool
    corrupted_block_index: int | None = None
    errors: list[BlockchainValidationErrorItem]
    validated_at: datetime
    notice: str


class BlockchainTransactionResponse(BaseModel):
    model_config = ConfigDict(from_attributes=True)

    id: int
    evidence_id: str
    transaction_hash: str | None = None
    block_number: int | None = None
    contract_address: str | None = None
    uploader_wallet: str | None = None
    evidence_hash: str
    status: str
    gas_used: int | None = None
    blockchain_timestamp: int | None = None
    error_message: str | None = None
    created_at: datetime


class BlockchainRegisterResponse(BaseModel):
    evidence_id: str
    evidence_hash: str
    transaction_hash: str
    block_number: int
    block_index: int
    previous_hash: str
    current_hash: str
    timestamp: str
    status: str
    gas_used: int | None = 0
    uploader_wallet: str | None = None
    contract_address: str | None = None
    blockchain_timestamp: int | None = None
    message: str


class BlockchainRecordResponse(BaseModel):
    evidence_id: str
    exists_on_chain: bool
    block_index: int | None = None
    sha256_hash: str | None = None
    previous_hash: str | None = None
    current_hash: str | None = None
    timestamp: str | None = None
    timestamp_iso: str | None = None
    uploader_wallet: str | None = None
    contract_address: str | None = None


class TransactionLookupResponse(BaseModel):
    transaction_hash: str
    status: str
    block_number: int | None = None
    previous_hash: str | None = None
    evidence_id: str | None = None
    evidence_hash: str | None = None
    timestamp: str | None = None
    confirmations: int | None = None
    database_record: BlockchainTransactionResponse | None = None
    message: str


# ---------------------------------------------------------------------------
# Verification
# ---------------------------------------------------------------------------


class VerificationResponse(BaseModel):
    evidence_id: str
    result: str
    verification_type: str
    expected_filename: str | None = None
    submitted_filename: str | None = None
    filenames_match: bool | None = None
    submitted_hash: str | None = None
    blockchain_hash: str | None = None
    blockchain_tx_hash: str | None = None
    block_index: int | None = None
    blockchain_timestamp: str | None = None
    block_integrity_valid: bool | None = None
    chain_valid: bool | None = None
    fragment_integrity_valid: bool | None = None
    fragments_checked: int | None = None
    evidence_status: str | None = None
    hashes_match: bool | None = None
    authoritative_source: str = "python_blockchain_simulation"
    message: str
    verified_at: datetime


class VerificationHistoryItem(BaseModel):
    model_config = ConfigDict(from_attributes=True)

    id: int
    evidence_id: str
    verified_by_id: int
    verified_by_username: str | None = None
    verified_by_full_name: str | None = None
    verification_type: str
    submitted_filename: str | None = None
    submitted_hash: str | None = None
    blockchain_hash: str | None = None
    blockchain_tx_hash: str | None = None
    result: str
    details: str | None = None
    verified_at: datetime


class VerificationHistoryResponse(BaseModel):
    evidence_id: str
    total: int
    skip: int = 0
    limit: int = 100
    items: list[VerificationHistoryItem]


# ---------------------------------------------------------------------------
# Chain of Custody
# ---------------------------------------------------------------------------


class ChainOfCustodyItem(BaseModel):
    model_config = ConfigDict(from_attributes=True)

    id: int
    evidence_id: str | None = None
    user_id: int | None = None
    actor_username: str | None = None
    actor_full_name: str | None = None
    action: str
    description: str
    transaction_hash: str | None = None
    timestamp: datetime


class ChainOfCustodyListResponse(BaseModel):
    evidence_id: str
    total: int
    items: list[ChainOfCustodyItem]


# ---------------------------------------------------------------------------
# Case Management
# ---------------------------------------------------------------------------


class CaseCreateRequest(BaseModel):
    title: str = Field(..., min_length=3, max_length=200)
    description: str | None = Field(default=None, max_length=5000)
    incident_type: str = Field(default="Cybercrime", min_length=2, max_length=100)
    incident_date: str | None = Field(default=None, max_length=32)
    location: str | None = Field(default=None, max_length=200)
    priority: Literal["LOW", "MEDIUM", "HIGH", "CRITICAL"] = "MEDIUM"
    notes: str | None = Field(default=None, max_length=5000)
    member_usernames: list[str] = Field(default_factory=list)


class CaseUpdateRequest(BaseModel):
    title: str | None = Field(default=None, min_length=3, max_length=200)
    description: str | None = Field(default=None, max_length=5000)
    incident_type: str | None = Field(default=None, min_length=2, max_length=100)
    incident_date: str | None = Field(default=None, max_length=32)
    location: str | None = Field(default=None, max_length=200)
    priority: Literal["LOW", "MEDIUM", "HIGH", "CRITICAL"] | None = None
    status: Literal["OPEN", "UNDER_INVESTIGATION", "CLOSED", "ARCHIVED"] | None = None
    notes: str | None = Field(default=None, max_length=5000)


class CaseMemberAddRequest(BaseModel):
    username: str = Field(..., min_length=3, max_length=64)


class CaseLeadTransferRequest(BaseModel):
    new_lead_username: str = Field(..., min_length=3, max_length=64)


class CaseMemberResponse(BaseModel):
    user_id: int
    username: str
    full_name: str
    user_role: str
    member_role: str
    added_at: datetime


class CaseSummaryResponse(BaseModel):
    id: int
    case_id: str
    title: str
    description: str | None = None
    incident_type: str
    incident_date: str | None = None
    location: str | None = None
    priority: str
    status: str
    notes: str | None = None
    lead_investigator_id: int
    lead_investigator_username: str | None = None
    lead_investigator_full_name: str | None = None
    member_count: int = 0
    evidence_count: int = 0
    verified_count: int = 0
    pending_blockchain_count: int = 0
    tampered_count: int = 0
    created_at: datetime
    updated_at: datetime


class CaseListResponse(BaseModel):
    total: int
    skip: int
    limit: int
    items: list[CaseSummaryResponse]


class CaseDetailResponse(CaseSummaryResponse):
    members: list[CaseMemberResponse] = Field(default_factory=list)
    category_distribution: dict[str, int] = Field(default_factory=dict)
    evidence_items: list[EvidenceResponse] = Field(default_factory=list)
    recent_activity: list[DashboardActivityItem] = Field(default_factory=list)


class CaseBatchUploadFileResult(BaseModel):
    filename: str
    success: bool
    evidence: EvidenceResponse | None = None
    error: str | None = None


class CaseBatchUploadResponse(BaseModel):
    case_id: str
    total_files: int
    uploaded_count: int
    failed_count: int
    results: list[CaseBatchUploadFileResult]


# ---------------------------------------------------------------------------
# Chatbot
# ---------------------------------------------------------------------------


class ChatbotAskRequest(BaseModel):
    question: str = Field(..., min_length=1, max_length=2000)
    evidence_id: str | None = Field(default=None, max_length=64)
    case_id: str | None = Field(default=None, max_length=64)


class ChatbotAskResponse(BaseModel):
    id: int | None = None
    question: str
    answer: str
    evidence_id: str | None = None
    case_id: str | None = None
    source_type: str
    model_used: str | None = None
    used_system_records: bool
    openai_configured: bool
    timestamp: datetime


class ChatbotHistoryItem(BaseModel):
    model_config = ConfigDict(from_attributes=True)

    id: int
    evidence_id: str | None = None
    case_id: str | None = None
    question: str
    answer: str
    source_type: str
    model_used: str | None = None
    created_at: datetime


class ChatbotHistoryResponse(BaseModel):
    total: int
    skip: int = 0
    limit: int = 50
    items: list[ChatbotHistoryItem]


class ChatbotStatusResponse(BaseModel):
    openai_configured: bool
    provider: str = "OpenAI"
    model: str
    mode: str
    message: str


# ---------------------------------------------------------------------------
# Reports
# ---------------------------------------------------------------------------


class EvidenceReportResponse(BaseModel):
    report_type: str = "evidence_preservation_report"
    generated_at: datetime
    generated_by: str
    report_file: str | None = None
    evidence: dict[str, Any]
    blockchain: dict[str, Any]
    verification_summary: dict[str, Any]
    chain_of_custody_count: int


class ChainOfCustodyReportResponse(BaseModel):
    report_type: str = "chain_of_custody_report"
    generated_at: datetime
    generated_by: str
    report_file: str | None = None
    evidence_id: str
    original_filename: str
    sha256_hash: str
    total_events: int
    events: list[dict[str, Any]]


class CaseReportResponse(BaseModel):
    report_type: str = "case_summary_report"
    generated_at: datetime
    generated_by: str
    report_file: str | None = None
    case: dict[str, Any]
    summary: dict[str, Any]
    members: list[dict[str, Any]]
    evidence: list[dict[str, Any]]


class ReportHistoryItem(BaseModel):
    id: int
    evidence_id: str | None = None
    actor: str
    description: str
    timestamp: datetime


class ReportHistoryResponse(BaseModel):
    total: int
    items: list[ReportHistoryItem]


# ---------------------------------------------------------------------------
# Admin User Management
# ---------------------------------------------------------------------------


class AdminUserStatsResponse(BaseModel):
    total_users: int
    active_users: int
    inactive_users: int
    investigators: int
    administrators: int
    active_administrators: int = 0


class AdminUserItemResponse(BaseModel):
    id: int
    username: str
    email: str
    full_name: str
    role: str
    is_active: bool
    created_at: datetime
    evidence_uploaded_count: int = 0
    evidence_custody_count: int = 0
    cases_led_count: int = 0
    cases_member_count: int = 0


class AdminUserListResponse(BaseModel):
    total: int
    skip: int
    limit: int
    items: list[AdminUserItemResponse]


class AdminCreateUserRequest(BaseModel):
    username: str = Field(..., min_length=3, max_length=64, pattern=r"^[a-zA-Z0-9_.-]+$")
    email: str = Field(..., min_length=5, max_length=255)
    full_name: str = Field(..., min_length=2, max_length=120)
    password: str = Field(..., min_length=8, max_length=128)
    role: Literal["investigator", "administrator"] = "investigator"

    @field_validator("email")
    @classmethod
    def validate_admin_create_email(cls, value: str) -> str:
        cleaned = value.strip().lower()
        if "@" not in cleaned or "." not in cleaned.split("@")[-1]:
            raise ValueError("Please provide a valid email address.")
        return cleaned


class AdminUpdateUserRequest(BaseModel):
    full_name: str | None = Field(default=None, min_length=2, max_length=120)
    email: str | None = Field(default=None, min_length=5, max_length=255)
    role: Literal["investigator", "administrator"] | None = None
    is_active: bool | None = None

    @field_validator("email")
    @classmethod
    def validate_admin_update_email(cls, value: str | None) -> str | None:
        if value is None:
            return None
        cleaned = value.strip().lower()
        if "@" not in cleaned or "." not in cleaned.split("@")[-1]:
            raise ValueError("Please provide a valid email address.")
        return cleaned


class AdminResetPasswordRequest(BaseModel):
    new_password: str = Field(..., min_length=8, max_length=128)


# ---------------------------------------------------------------------------
# Admin System Settings
# ---------------------------------------------------------------------------


class AdminSystemSettingsResponse(BaseModel):
    application: dict[str, Any]
    upload_policy: dict[str, Any]
    security: dict[str, Any]
    database_and_blockchain: dict[str, Any]
    integrations: dict[str, Any]
    storage_usage: dict[str, Any]
    counts: dict[str, int]
    warnings: list[str] = Field(default_factory=list)


class AdminAuditLogResponse(BaseModel):
    total_returned: int
    entries: list[dict[str, Any]]


# ---------------------------------------------------------------------------
# LSTM-Based Steganography
# ---------------------------------------------------------------------------


class SteganographyStatusResponse(BaseModel):
    module: str
    optional: bool
    required_for_core_pipeline: bool
    status: str
    model_trained: bool
    model_artifact_found: bool
    architecture: str
    param_count: int
    block_size: int
    max_payload_bytes: int
    max_cover_size_mb: int
    supported_cover_formats: list[str]
    training_metrics: dict[str, Any] | None = None
    note: str


class SteganographyCapacityResponse(BaseModel):
    width: int
    height: int
    detected_format: str
    block_size: int
    blocks_total: int
    raw_capacity_bytes: int
    max_payload_bytes: int
    max_encrypted_payload_bytes: int
    mean_suitability_score: float
    min_suitability_score: float
    max_suitability_score: float
    cover_sha256: str
    heatmap_data_url: str


class SteganographyEmbedResponse(BaseModel):
    stego_filename: str
    output_format: str
    mime_type: str
    stego_image_base64: str
    embedded_evidence_id: str | None = None
    payload_preview: str
    metrics: dict[str, Any]


class SteganographyExtractResponse(BaseModel):
    verified: bool
    is_utf8: bool
    payload_text: str | None = None
    payload_base64: str | None = None
    payload_size_bytes: int
    payload_sha256: str
    crc32: str
    crc32_valid: bool
    encrypted: bool
    detected_format: str
    width: int
    height: int
    blocks_total: int
    mean_suitability_score: float
    stego_sha256: str
