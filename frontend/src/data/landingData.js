export const SYSTEM_METRICS = [
  {
    value: 'SHA-256',
    label: 'Cryptographic Fingerprinting',
    detail: 'Deterministic hash digest generated on intake',
  },
  {
    value: 'Immutable',
    label: 'Blockchain Ledger Anchor',
    detail: 'Tamper-evident record of every custody event',
  },
  {
    value: 'LSTM',
    label: 'Deep-Learning Steganography',
    detail: 'Conceals confidential evidence inside carrier images',
  },
  {
    value: '2 Roles',
    label: 'Strict Access Governance',
    detail: 'Separated Admin oversight and Investigator custody',
  },
];

export const CORE_TECHNOLOGIES = [
  {
    id: 'blockchain',
    index: '01',
    tag: 'Integrity Layer',
    title: 'Blockchain Technology',
    summary:
      'Maintains absolute evidence integrity by recording unique cryptographic fingerprints (hashes) of digital artifacts onto an immutable ledger—immediately exposing any unauthorized alteration.',
    icon: 'Blocks',
    capabilities: [
      'Deterministic SHA-256 hash anchoring on intake',
      'Tamper-evident timestamped chain of custody',
      'Instant side-by-side hash verification before legal review',
      'Zero raw sensitive files exposed on the public chain',
    ],
    specLabel: 'Ledger Guarantee',
    specValue: '1-bit modification triggers mismatch',
  },
  {
    id: 'steganography',
    index: '02',
    tag: 'Concealment Layer',
    title: 'LSTM-Based Steganography',
    summary:
      'Deploys a Long Short-Term Memory deep learning model to learn optimal pixel patterns, discreetly embedding confidential cybercrime evidence inside cover images and recovering it when authorized.',
    icon: 'BrainCircuit',
    capabilities: [
      'Deep-learning guided adaptive payload embedding',
      'Preserves visual fidelity of the carrier image',
      'Accurate reconstruction of hidden evidence upon recovery',
      'Prevents casual inspection of sensitive case artifacts',
    ],
    specLabel: 'Protection Model',
    specValue: 'Neural sequence-aware image hiding',
  },
  {
    id: 'management',
    index: '03',
    tag: 'Operations Layer',
    title: 'Digital Evidence Management',
    summary:
      'Provides cybercrime investigators with a structured, auditable repository to upload, classify, seal, verify, and retrieve digital evidence throughout the full investigation lifecycle.',
    icon: 'FolderLock',
    capabilities: [
      'Case-linked evidence intake with investigator attribution',
      'Controlled retrieval and recovery workflows',
      'Complete chronological custody audit logs',
      'Clear separation between Admin and Investigator duties',
    ],
    specLabel: 'Custody Standard',
    specValue: 'End-to-end verifiable lifecycle',
  },
];

export const WORKFLOW_STEPS = [
  {
    step: '01',
    shortTitle: 'Intake & Upload',
    title: 'Evidence Acquisition & Intake',
    actor: 'Investigator',
    icon: 'FileUp',
    description:
      'An authorized investigator uploads a seized digital artifact—such as logs, screenshots, documents, or forensic extracts—along with its case identifier, source metadata, and timestamp.',
    input: 'Raw digital evidence + Case ID & investigator credentials',
    output: 'Staged evidence dossier awaiting cryptographic sealing',
    assurance: 'Every intake event is attributed to an authenticated investigator account.',
    technicalNote: 'INTAKE_EVENT · METADATA_BOUND',
  },
  {
    step: '02',
    shortTitle: 'Hash Fingerprint',
    title: 'Cryptographic Fingerprinting',
    actor: 'Integrity Engine',
    icon: 'Fingerprint',
    description:
      'The system computes a unique SHA-256 digital fingerprint representing the exact binary content of the evidence. Even a single altered byte yields a completely different hash digest.',
    input: 'Staged digital evidence binary stream',
    output: '64-character hexadecimal SHA-256 digest',
    assurance: 'Establishes the mathematical baseline used for all future verification checks.',
    technicalNote: 'DIGEST_ALGO · SHA-256',
  },
  {
    step: '03',
    shortTitle: 'LSTM Embedding',
    title: 'LSTM-Based Steganographic Preservation',
    actor: 'Deep Learning Model',
    icon: 'Layers',
    description:
      'To protect confidential evidence from unauthorized exposure, the LSTM-based steganography model embeds the secret payload inside a designated cover image while preserving its visual appearance.',
    input: 'Confidential evidence payload + Cover image',
    output: 'Stego-image concealing the protected evidence',
    assurance: 'Conceals payload presence in storage without degrading cover image clarity.',
    technicalNote: 'MODEL · LSTM_STEGO_ENC',
  },
  {
    step: '04',
    shortTitle: 'Ledger Anchor',
    title: 'Blockchain Hash Anchoring',
    actor: 'Blockchain Node',
    icon: 'Link2',
    description:
      'The evidence fingerprint, stego-reference digest, case ID, and custody timestamp are written to an immutable blockchain record, establishing a permanent, tamper-resistant proof of existence.',
    input: 'SHA-256 digest + Case reference + UTC timestamp',
    output: 'Immutable ledger entry with block reference & tx hash',
    assurance: 'No single actor—including administrators—can silently rewrite recorded hashes.',
    technicalNote: 'ANCHOR · BLOCK_COMMIT',
  },
  {
    step: '05',
    shortTitle: 'Verify & Recover',
    title: 'Integrity Verification & Recovery',
    actor: 'Investigator / Admin',
    icon: 'ShieldCheck',
    description:
      'When required for investigation or legal proceedings, the system compares the current hash against the blockchain anchor. Once verified, the LSTM decoder accurately recovers the hidden evidence.',
    input: 'Stored stego-image + Blockchain reference record',
    output: 'Match/Mismatch verdict + Recovered original evidence',
    assurance: 'Any modification between sealing and retrieval is flagged immediately.',
    technicalNote: 'VERIFY · HASH_MATCH / DEC',
  },
];

export const STEGANO_COMPARISON = [
  {
    dimension: 'Confidentiality',
    standard: 'Sensitive file remains visibly identifiable as evidence',
    deps: 'Concealed inside an ordinary cover image via LSTM embedding',
  },
  {
    dimension: 'Tamper Detection',
    standard: 'Relies on mutable database timestamps or manual logs',
    deps: 'Cryptographic SHA-256 hash permanently anchored on blockchain',
  },
  {
    dimension: 'Recovery Process',
    standard: 'Direct file download with limited integrity assurance',
    deps: 'Hash verification first, followed by authorized LSTM extraction',
  },
  {
    dimension: 'Custody Governance',
    standard: 'Shared credentials weaken evidentiary accountability',
    deps: 'Role-separated Admin oversight and Investigator evidence actions',
  },
];

export const SAMPLE_LEDGER_RECORDS = [
  {
    id: 'EVD-2026-0418',
    caseId: 'CYB-2026-109',
    artifact: 'Ransomware_Log_Extract.json',
    type: 'Server Log',
    carrier: 'cover_warehouse_014.png',
    hash: '9f8e4a2c71b0d5e3...3c92b714',
    block: '#482,914',
    investigator: 'Insp. R. Nair',
    updated: '2026-12-28 09:42 UTC',
    status: 'Verified',
    events: [
      { time: '09:18 UTC', action: 'Evidence uploaded and assigned to CYB-2026-109', actor: 'Insp. R. Nair' },
      { time: '09:19 UTC', action: 'SHA-256 digest computed (9f8e...b714)', actor: 'Integrity Engine' },
      { time: '09:20 UTC', action: 'LSTM model embedded payload in cover_warehouse_014.png', actor: 'Stego Engine' },
      { time: '09:21 UTC', action: 'Digest anchored on blockchain block #482,914', actor: 'Ledger Node' },
      { time: '09:42 UTC', action: 'Integrity check passed — exact hash match confirmed', actor: 'Admin Audit' },
    ],
  },
  {
    id: 'EVD-2026-0415',
    caseId: 'CYB-2026-104',
    artifact: 'Phishing_Portal_Capture.pdf',
    type: 'Document',
    carrier: 'cover_campus_082.png',
    hash: '4c1d9a87e03f6b21...e17a54c9',
    block: '#482,802',
    investigator: 'Insp. A. Menon',
    updated: '2026-12-27 17:15 UTC',
    status: 'Anchored',
    events: [
      { time: '17:08 UTC', action: 'PDF artifact registered under case CYB-2026-104', actor: 'Insp. A. Menon' },
      { time: '17:10 UTC', action: 'SHA-256 digest generated (4c1d...54c9)', actor: 'Integrity Engine' },
      { time: '17:12 UTC', action: 'LSTM embedding completed inside cover_campus_082.png', actor: 'Stego Engine' },
      { time: '17:15 UTC', action: 'Immutable anchor confirmed at block #482,802', actor: 'Ledger Node' },
    ],
  },
  {
    id: 'EVD-2026-0411',
    caseId: 'CYB-2026-098',
    artifact: 'Packet_Capture_Subset.pcap',
    type: 'Network Trace',
    carrier: 'cover_harbor_029.png',
    hash: '7b3a2e6d0f941c85...88f01a62',
    block: '#482,619',
    investigator: 'Insp. D. Verma',
    updated: '2026-12-27 11:04 UTC',
    status: 'Verified',
    events: [
      { time: '10:30 UTC', action: 'Network capture submitted for sealing', actor: 'Insp. D. Verma' },
      { time: '10:32 UTC', action: 'SHA-256 digest recorded (7b3a...1a62)', actor: 'Integrity Engine' },
      { time: '10:35 UTC', action: 'Embedded via LSTM into cover_harbor_029.png', actor: 'Stego Engine' },
      { time: '10:36 UTC', action: 'Anchored in block #482,619', actor: 'Ledger Node' },
      { time: '11:04 UTC', action: 'Pre-hearing verification confirmed authentic', actor: 'Insp. D. Verma' },
    ],
  },
  {
    id: 'EVD-2026-0406',
    caseId: 'CYB-2026-091',
    artifact: 'Unauthorized_Transfer_Receipt.csv',
    type: 'Financial Record',
    carrier: 'cover_archive_114.png',
    hash: 'a2f5c019b7d483e6...04c8e91d',
    block: '#482,405',
    investigator: 'Insp. S. Kulkarni',
    updated: '2026-12-26 15:22 UTC',
    status: 'Flagged',
    events: [
      { time: '12:11 UTC', action: 'Financial record sealed under CYB-2026-091', actor: 'Insp. S. Kulkarni' },
      { time: '12:14 UTC', action: 'Original digest anchored at block #482,405', actor: 'Ledger Node' },
      { time: '15:22 UTC', action: 'ALERT: Recomputed hash mismatch detected on staging copy', actor: 'Integrity Engine' },
    ],
  },
];

export const ROLES_DATA = {
  investigator: {
    id: 'investigator',
    title: 'Investigator',
    subtitle: 'Field Evidence Custody & Verification',
    badge: 'Operational Role',
    icon: 'SearchCheck',
    description:
      'Designed for cybercrime investigators who collect, preserve, verify, and recover digital evidence during active cases with strict chain-of-custody accountability.',
    responsibilities: [
      'Upload and classify digital evidence tied to assigned cybercrime cases',
      'Preserve confidential payloads inside cover images via LSTM steganography',
      'Anchor SHA-256 digital fingerprints on the blockchain ledger',
      'Verify integrity before analysis and recover hidden evidence when authorized',
    ],
    previewTitle: 'Investigator Workspace Snapshot',
    previewStats: [
      { label: 'Active Cases', value: '14' },
      { label: 'Sealed Artifacts', value: '38' },
      { label: 'Verified Today', value: '11' },
    ],
    previewLog: [
      { label: 'EVD-2026-0418 · Sealed & Anchored', state: 'Verified' },
      { label: 'EVD-2026-0415 · LSTM Embedding Complete', state: 'Anchored' },
      { label: 'EVD-2026-0411 · Payload Recovery Ready', state: 'Verified' },
    ],
  },
  admin: {
    id: 'admin',
    title: 'Admin',
    subtitle: 'System Governance, Users & Audit Oversight',
    badge: 'Governance Role',
    icon: 'Shield',
    description:
      'Equips supervisory officers and system administrators to manage user access, monitor all preserved evidence records, and oversee verification health across the platform.',
    responsibilities: [
      'Provision, approve, suspend, and manage Investigator accounts',
      'Monitor global evidence records and chain-of-custody activity logs',
      'Oversee blockchain anchoring status and verification integrity rates',
      'Review tampering alerts and enforce system-wide security policies',
    ],
    previewTitle: 'Admin Oversight Snapshot',
    previewStats: [
      { label: 'Active Investigators', value: '26' },
      { label: 'Anchored Records', value: '412' },
      { label: 'Open Alerts', value: '01' },
    ],
    previewLog: [
      { label: 'Account approved · Insp. M. Rao', state: 'Active' },
      { label: 'EVD-2026-0406 · Mismatch alert escalated', state: 'Flagged' },
      { label: 'Ledger sync check · All blocks consistent', state: 'Healthy' },
    ],
  },
};

export const ASSURANCE_PILLARS = [
  {
    icon: 'LockKeyhole',
    title: 'No Raw Evidence on Chain',
    description:
      'Only cryptographic hashes, timestamps, and case references are committed to the blockchain. Confidential files remain protected off-chain inside steganographic carriers.',
  },
  {
    icon: 'FileWarning',
    title: 'Immediate Tamper Exposure',
    description:
      'Any unauthorized edit—even a single byte or pixel modification—alters the computed digest and immediately flags a mismatch against the anchored ledger value.',
  },
  {
    icon: 'History',
    title: 'Auditable Chain of Custody',
    description:
      'Every upload, concealment, verification check, and recovery event is logged chronologically with user attribution to support forensic defensibility.',
  },
  {
    icon: 'Users',
    title: 'Strict Role Separation',
    description:
      'Administrative oversight is cleanly separated from investigator evidence handling, reducing insider risk and strengthening accountability across investigations.',
  },
];

export const FAQ_ITEMS = [
  {
    question: 'Why combine blockchain technology with LSTM-based steganography?',
    answer:
      'Each technology solves a distinct forensic problem. Blockchain guarantees tamper detection and immutable chain of custody by storing cryptographic fingerprints (hashes). LSTM-based steganography protects confidentiality by concealing sensitive digital evidence inside cover images so it is not visibly exposed in storage.',
  },
  {
    question: 'Are actual evidence files stored directly on the blockchain?',
    answer:
      'No. Storing large forensic artifacts directly on a blockchain is inefficient and risks exposing sensitive case data. Instead, the system records only the deterministic SHA-256 digital fingerprint, case reference, and timestamp on the ledger while preserving the concealed artifact securely.',
  },
  {
    question: 'What happens if a preserved evidence file is modified after anchoring?',
    answer:
      'During verification, the system recalculates the file’s SHA-256 hash and compares it against the immutable value anchored on the blockchain. Because cryptographic hashing is deterministic and avalanche-sensitive, even a single-bit change causes an immediate mismatch alert and halts blind acceptance.',
  },
  {
    question: 'How does the LSTM model assist in evidence preservation and recovery?',
    answer:
      'The Long Short-Term Memory (LSTM) deep learning model learns sequential pixel dependencies within cover images to embed confidential evidence with minimal visual distortion. When authorized during an investigation or review, the paired recovery stage extracts the original concealed evidence accurately.',
  },
  {
    question: 'What is the difference between the Admin and Investigator roles?',
    answer:
      'Investigators handle day-to-day forensic operations: uploading evidence, preserving records using steganography, anchoring hashes, verifying integrity, and retrieving authorized artifacts. Admins govern the platform: managing user accounts, monitoring evidence records, reviewing tampering alerts, and overseeing overall system activity.',
  },
];
