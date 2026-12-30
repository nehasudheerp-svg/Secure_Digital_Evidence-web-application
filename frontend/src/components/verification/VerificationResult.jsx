import {
  AlertOctagon,
  Blocks,
  CheckCircle2,
  Clock,
  Hash,
  SearchX,
  ShieldAlert,
  ShieldCheck,
  XCircle,
} from 'lucide-react';
import StatusBadge from '../evidence/StatusBadge';
import { formatDateTime } from '../../utils/evidenceHelpers';

const BANNER_CONFIG = {
  VERIFIED: {
    bg: 'bg-emerald-50 border-emerald-200',
    iconBg: 'bg-emerald-600 text-white',
    titleColor: 'text-emerald-900',
    icon: ShieldCheck,
    heading: 'Evidence Integrity VERIFIED',
  },
  TAMPERED: {
    bg: 'bg-red-50 border-red-200',
    iconBg: 'bg-red-600 text-white',
    titleColor: 'text-red-900',
    icon: AlertOctagon,
    heading: 'Tampering Detected — TAMPERED',
  },
  NOT_REGISTERED: {
    bg: 'bg-amber-50 border-amber-200',
    iconBg: 'bg-amber-500 text-white',
    titleColor: 'text-amber-900',
    icon: Clock,
    heading: 'Evidence Not Registered on Blockchain',
  },
  NOT_FOUND: {
    bg: 'bg-slate-100 border-slate-300',
    iconBg: 'bg-slate-600 text-white',
    titleColor: 'text-slate-900',
    icon: SearchX,
    heading: 'Evidence Record NOT FOUND',
  },
};

function CheckPill({ value, trueLabel = 'Valid', falseLabel = 'Failed', nullLabel = 'N/A' }) {
  if (value === true) {
    return (
      <span className="inline-flex items-center gap-1.5 text-xs font-bold text-emerald-700">
        <CheckCircle2 className="w-4 h-4 text-emerald-600" />
        {trueLabel}
      </span>
    );
  }
  if (value === false) {
    return (
      <span className="inline-flex items-center gap-1.5 text-xs font-bold text-red-700">
        <XCircle className="w-4 h-4 text-red-600" />
        {falseLabel}
      </span>
    );
  }
  return <span className="text-xs font-semibold text-slate-500">{nullLabel}</span>;
}

export default function VerificationResult({ result }) {
  if (!result) return null;

  const cfg = BANNER_CONFIG[result.result] || BANNER_CONFIG.NOT_FOUND;
  const BannerIcon = cfg.icon;

  return (
    <div className="bg-white rounded-2xl border border-slate-200 overflow-hidden shadow-sm">
      {/* Top Status Banner */}
      <div className={`p-5 sm:p-6 border-b ${cfg.bg} flex flex-col sm:flex-row sm:items-center gap-4`}>
        <div className={`w-12 h-12 rounded-xl flex items-center justify-center shrink-0 ${cfg.iconBg}`}>
          <BannerIcon className="w-6 h-6" />
        </div>
        <div className="flex-1 min-w-0">
          <div className="flex flex-wrap items-center gap-2">
            <h3 className={`text-lg font-bold ${cfg.titleColor}`}>{cfg.heading}</h3>
            <StatusBadge status={result.result} size="md" />
          </div>
          <p className="mt-1 text-sm text-slate-700">{result.message}</p>
        </div>
      </div>

      {/* Integrity Breakdown Grid */}
      <div className="p-5 sm:p-6 space-y-5">
        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-5 gap-3.5">
          <div className="p-3.5 rounded-xl bg-slate-50 border border-slate-200">
            <p className="text-[10px] font-bold uppercase tracking-wider text-slate-500 mb-1.5">
              Filename Match
            </p>
            <CheckPill value={result.filenames_match} trueLabel="Exact Match" falseLabel="Name Changed" />
          </div>

          <div className="p-3.5 rounded-xl bg-slate-50 border border-slate-200">
            <p className="text-[10px] font-bold uppercase tracking-wider text-slate-500 mb-1.5">
              Hash Comparison
            </p>
            <CheckPill value={result.hashes_match} trueLabel="Exact Match" falseLabel="Mismatch" />
          </div>

          <div className="p-3.5 rounded-xl bg-slate-50 border border-slate-200">
            <p className="text-[10px] font-bold uppercase tracking-wider text-slate-500 mb-1.5">
              Block Integrity
            </p>
            <CheckPill value={result.block_integrity_valid} trueLabel="Intact" falseLabel="Corrupted" />
          </div>

          <div className="p-3.5 rounded-xl bg-slate-50 border border-slate-200">
            <p className="text-[10px] font-bold uppercase tracking-wider text-slate-500 mb-1.5">
              Overall Chain Integrity
            </p>
            <CheckPill value={result.chain_valid} trueLabel="Chain Valid" falseLabel="Chain Broken" />
          </div>

          <div className="p-3.5 rounded-xl bg-slate-50 border border-slate-200">
            <p className="text-[10px] font-bold uppercase tracking-wider text-slate-500 mb-1.5">
              Stored Fragments
            </p>
            <CheckPill
              value={result.fragment_integrity_valid}
              trueLabel={`${result.fragments_checked ?? 0} Verified`}
              falseLabel="Missing / Altered"
              nullLabel="Uploaded Copy"
            />
          </div>
        </div>

        {/* Filename Comparison */}
        {(result.expected_filename || result.submitted_filename) && (
          <div
            className={`p-3.5 rounded-xl border text-xs flex flex-col sm:flex-row sm:items-center sm:justify-between gap-2 ${
              result.filenames_match === false
                ? 'bg-red-50 border-red-200 text-red-900'
                : 'bg-slate-50 border-slate-200 text-slate-700'
            }`}
          >
            <div>
              <span className="font-semibold">Expected Filename:</span>{' '}
              <span className="font-mono break-all">{result.expected_filename || '—'}</span>
            </div>
            <div>
              <span className="font-semibold">Submitted Filename:</span>{' '}
              <span className="font-mono break-all">{result.submitted_filename || '—'}</span>
            </div>
          </div>
        )}

        {/* Hash Comparison Side-by-Side */}
        <div className="grid grid-cols-1 lg:grid-cols-2 gap-4">
          <div className="p-4 rounded-xl bg-slate-950 text-slate-100 border border-slate-800">
            <p className="text-[10px] font-semibold uppercase tracking-wider text-blue-300 flex items-center gap-1.5 mb-1.5">
              <Hash className="w-3.5 h-3.5" />
              Submitted File SHA-256 ({result.verification_type === 'STORED_ORIGINAL' ? 'Stored Original' : 'Uploaded Copy'})
            </p>
            <p className="font-mono text-xs break-all text-slate-100">
              {result.submitted_hash || 'Unavailable (file could not be read or reassembled)'}
            </p>
          </div>

          <div className="p-4 rounded-xl bg-slate-950 text-slate-100 border border-slate-800">
            <p className="text-[10px] font-semibold uppercase tracking-wider text-cyan-300 flex items-center gap-1.5 mb-1.5">
              <Blocks className="w-3.5 h-3.5" />
              Registered Blockchain SHA-256
              {result.block_index !== null && result.block_index !== undefined
                ? ` (Block #${result.block_index})`
                : ''}
            </p>
            <p className="font-mono text-xs break-all text-slate-100">
              {result.blockchain_hash || 'Not registered on blockchain'}
            </p>
          </div>
        </div>

        {/* Metadata Footer */}
        <div className="flex flex-wrap items-center justify-between gap-3 pt-4 border-t border-slate-100 text-xs text-slate-600">
          <div className="flex flex-wrap items-center gap-x-5 gap-y-1.5">
            <span>
              <strong>Evidence ID:</strong>{' '}
              <span className="font-mono">{result.evidence_id}</span>
            </span>
            <span>
              <strong>Verification Timestamp:</strong> {formatDateTime(result.verified_at)}
            </span>
            <span>
              <strong>Source:</strong> {result.authoritative_source || 'python_blockchain_simulation'}
            </span>
          </div>
          {result.evidence_status && (
            <div className="flex items-center gap-2">
              <ShieldAlert className="w-3.5 h-3.5 text-slate-400" />
              <span>Evidence Status:</span>
              <StatusBadge status={result.evidence_status} />
            </div>
          )}
        </div>
      </div>
    </div>
  );
}
