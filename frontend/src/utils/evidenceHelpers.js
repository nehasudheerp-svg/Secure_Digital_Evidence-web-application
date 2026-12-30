export const MAX_UPLOAD_SIZE_MB = 100;
export const MAX_UPLOAD_SIZE_BYTES = MAX_UPLOAD_SIZE_MB * 1024 * 1024;

export const ALLOWED_EXTENSIONS = [
  '.pdf',
  '.jpg',
  '.jpeg',
  '.png',
  '.docx',
  '.txt',
  '.csv',
  '.zip',
  '.mp3',
  '.wav',
  '.mp4',
];

export const EVIDENCE_CATEGORIES = [
  { value: 'image', label: 'Image' },
  { value: 'document', label: 'Document' },
  { value: 'audio', label: 'Audio' },
  { value: 'video', label: 'Video' },
  { value: 'other', label: 'Other' },
];

export const EVIDENCE_STATUSES = [
  { value: 'UPLOADED', label: 'Pending Blockchain' },
  { value: 'REGISTERED', label: 'Registered' },
  { value: 'VERIFIED', label: 'Verified' },
  { value: 'TAMPERED', label: 'Tampered' },
];

const EXT_CATEGORY_MAP = {
  '.jpg': 'image',
  '.jpeg': 'image',
  '.png': 'image',
  '.pdf': 'document',
  '.docx': 'document',
  '.txt': 'document',
  '.csv': 'document',
  '.mp3': 'audio',
  '.wav': 'audio',
  '.mp4': 'video',
};

export function getFileExtension(filename = '') {
  const idx = filename.lastIndexOf('.');
  if (idx === -1) return '';
  return filename.slice(idx).toLowerCase();
}

export function inferCategoryFromFilename(filename = '') {
  return EXT_CATEGORY_MAP[getFileExtension(filename)] || 'other';
}

export function validateClientFile(file) {
  if (!file) return 'No file selected.';
  const ext = getFileExtension(file.name);
  if (!ext || !ALLOWED_EXTENSIONS.includes(ext)) {
    return `Unsupported file format "${ext || 'none'}". Allowed: ${ALLOWED_EXTENSIONS.join(', ')}`;
  }
  if (file.size === 0) {
    return 'File is empty (0 bytes) and cannot be preserved.';
  }
  if (file.size > MAX_UPLOAD_SIZE_BYTES) {
    return `File exceeds the maximum allowed size of ${MAX_UPLOAD_SIZE_MB} MB.`;
  }
  return null;
}

export function formatFileSize(bytes) {
  const num = Number(bytes);
  if (!Number.isFinite(num) || num < 0) return '—';
  if (num < 1024) return `${num} B`;
  if (num < 1024 * 1024) return `${(num / 1024).toFixed(1)} KB`;
  if (num < 1024 * 1024 * 1024) return `${(num / (1024 * 1024)).toFixed(2)} MB`;
  return `${(num / (1024 * 1024 * 1024)).toFixed(2)} GB`;
}

function parseUtcDate(value) {
  if (value instanceof Date) return value;
  if (typeof value !== 'string') return new Date(value);
  const trimmed = value.trim();
  if (!trimmed) return new Date(NaN);
  // If a timestamp string lacks a timezone designator (e.g. legacy naive SQLite UTC string),
  // explicitly treat it as UTC so browsers convert it accurately to the user's local time.
  const hasTimezone = /(?:[zZ]|[+-]\d{2}:?\d{2})$/.test(trimmed);
  if (!hasTimezone && /^\d{4}-\d{2}-\d{2}[ T]\d{2}:\d{2}/.test(trimmed)) {
    return new Date(`${trimmed.replace(' ', 'T')}Z`);
  }
  return new Date(trimmed);
}

export function formatDateTime(value) {
  if (!value) return '—';
  const d = parseUtcDate(value);
  if (Number.isNaN(d.getTime())) return '—';
  return d.toLocaleString(undefined, {
    year: 'numeric',
    month: 'short',
    day: '2-digit',
    hour: '2-digit',
    minute: '2-digit',
  });
}

export function truncateHash(hash, start = 10, end = 8) {
  if (!hash || typeof hash !== 'string') return '—';
  if (hash.length <= start + end + 3) return hash;
  return `${hash.slice(0, start)}…${hash.slice(-end)}`;
}

export function formatCategoryLabel(category) {
  const found = EVIDENCE_CATEGORIES.find((c) => c.value === category);
  return found ? found.label : category || 'Other';
}

export function formatActivityLabel(action) {
  const map = {
    EVIDENCE_UPLOADED: 'Evidence Uploaded',
    EVIDENCE_UPLOAD_FAILED: 'Upload Rejected',
    BLOCKCHAIN_REGISTERED: 'Registered on Blockchain',
    BLOCKCHAIN_REGISTRATION_FAILED: 'Blockchain Registration Failed',
    EVIDENCE_ACCESSED: 'Evidence Accessed',
    EVIDENCE_VERIFIED: 'Evidence Verified',
    EVIDENCE_TRANSFERRED: 'Custody Transferred',
    EVIDENCE_DELETED: 'Evidence Soft-Deleted',
    REPORT_GENERATED: 'Report Generated',
  };
  return map[action] || (action || 'Event').replace(/_/g, ' ');
}
