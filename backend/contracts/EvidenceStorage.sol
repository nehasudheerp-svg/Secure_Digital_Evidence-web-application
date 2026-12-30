// SPDX-License-Identifier: MIT
pragma solidity ^0.8.19;

/**
 * @title EvidenceStorage
 * @notice Stores immutable SHA-256 hashes and minimal non-sensitive metadata
 *         for off-chain digital evidence preservation.
 * @dev Designed for local Ganache academic testing and demonstration.
 *      Actual evidence files MUST always remain off-chain.
 */
contract EvidenceStorage {
    struct EvidenceRecord {
        string evidenceId;
        string sha256Hash;
        uint256 timestamp;
        address uploader;
        bool exists;
    }

    mapping(string => EvidenceRecord) private records;
    string[] private evidenceIds;

    event EvidenceRegistered(
        string evidenceId,
        string sha256Hash,
        address indexed uploader,
        uint256 timestamp
    );

    /**
     * @notice Normalize an ASCII hex string to lowercase and validate length (64).
     */
    function _normalizeAndValidateSha256(string calldata input)
        private
        pure
        returns (string memory)
    {
        bytes memory src = bytes(input);
        require(src.length == 64, "SHA-256 hash must be 64 hex characters");

        bytes memory out = new bytes(64);
        for (uint256 i = 0; i < 64; i++) {
            bytes1 c = src[i];
            if (c >= 0x41 && c <= 0x46) {
                // Convert 'A'-'F' to 'a'-'f'
                out[i] = bytes1(uint8(c) + 32);
            } else if ((c >= 0x30 && c <= 0x39) || (c >= 0x61 && c <= 0x66)) {
                out[i] = c;
            } else {
                revert("SHA-256 hash contains non-hexadecimal character");
            }
        }
        return string(out);
    }

    /**
     * @notice Register a new digital evidence ID and its SHA-256 hash on-chain.
     * @dev Reverts if the evidence ID has already been registered.
     */
    function registerEvidence(
        string calldata evidenceId,
        string calldata sha256Hash
    ) external {
        require(bytes(evidenceId).length > 0, "Evidence ID cannot be empty");
        require(!records[evidenceId].exists, "Evidence ID already registered");

        string memory normalizedHash = _normalizeAndValidateSha256(sha256Hash);

        records[evidenceId] = EvidenceRecord({
            evidenceId: evidenceId,
            sha256Hash: normalizedHash,
            timestamp: block.timestamp,
            uploader: msg.sender,
            exists: true
        });
        evidenceIds.push(evidenceId);

        emit EvidenceRegistered(
            evidenceId,
            normalizedHash,
            msg.sender,
            block.timestamp
        );
    }

    /**
     * @notice Retrieve stored evidence metadata for a given evidence ID.
     */
    function getEvidence(string calldata evidenceId)
        external
        view
        returns (
            string memory storedEvidenceId,
            string memory sha256Hash,
            uint256 timestamp,
            address uploader,
            bool exists
        )
    {
        EvidenceRecord storage rec = records[evidenceId];
        return (
            rec.evidenceId,
            rec.sha256Hash,
            rec.timestamp,
            rec.uploader,
            rec.exists
        );
    }

    /**
     * @notice Check whether an evidence ID has been registered on-chain.
     */
    function evidenceExists(string calldata evidenceId)
        external
        view
        returns (bool)
    {
        return records[evidenceId].exists;
    }

    /**
     * @notice Verify a submitted SHA-256 hash against the stored on-chain hash.
     */
    function verifyEvidence(
        string calldata evidenceId,
        string calldata submittedHash
    )
        external
        view
        returns (
            bool matched,
            string memory storedHash,
            uint256 timestamp,
            address uploader
        )
    {
        EvidenceRecord storage rec = records[evidenceId];
        if (!rec.exists) {
            return (false, "", 0, address(0));
        }

        string memory normalizedSubmitted = _normalizeAndValidateSha256(
            submittedHash
        );
        bool isMatch = keccak256(bytes(rec.sha256Hash)) ==
            keccak256(bytes(normalizedSubmitted));

        return (isMatch, rec.sha256Hash, rec.timestamp, rec.uploader);
    }

    /**
     * @notice Return total number of registered evidence records.
     */
    function getEvidenceCount() external view returns (uint256) {
        return evidenceIds.length;
    }

    /**
     * @notice Return the registered evidence ID at a given index.
     */
    function getEvidenceIdAt(uint256 index)
        external
        view
        returns (string memory)
    {
        require(index < evidenceIds.length, "Index out of bounds");
        return evidenceIds[index];
    }
}
