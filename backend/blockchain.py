"""Compatibility module re-exporting the Python blockchain simulation.

The backend no longer uses Ganache, Remix, or Web3.py at runtime.
All blockchain simulation logic lives in `services/blockchain_simulator.py`.
"""

from services.blockchain_simulator import (
    GENESIS_BLOCK_INDEX,
    GENESIS_EVIDENCE_HASH,
    GENESIS_EVIDENCE_ID,
    GENESIS_PREVIOUS_HASH,
    SIMULATION_NETWORK_TYPE,
    SIMULATION_NOTICE,
    BlockchainIntegrityError,
    add_evidence_block,
    calculate_block_hash,
    ensure_genesis_block,
    get_all_blocks,
    get_block_by_hash,
    get_chain_status,
    get_evidence_block,
    get_latest_block,
    serialize_block,
    validate_chain,
    verify_evidence_hash,
)

__all__ = [
    "GENESIS_BLOCK_INDEX",
    "GENESIS_EVIDENCE_HASH",
    "GENESIS_EVIDENCE_ID",
    "GENESIS_PREVIOUS_HASH",
    "SIMULATION_NETWORK_TYPE",
    "SIMULATION_NOTICE",
    "BlockchainIntegrityError",
    "add_evidence_block",
    "calculate_block_hash",
    "ensure_genesis_block",
    "get_all_blocks",
    "get_block_by_hash",
    "get_chain_status",
    "get_evidence_block",
    "get_latest_block",
    "serialize_block",
    "validate_chain",
    "verify_evidence_hash",
]
