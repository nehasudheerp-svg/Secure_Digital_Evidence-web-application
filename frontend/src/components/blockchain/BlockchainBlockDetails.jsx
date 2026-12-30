import { useState } from 'react';
import { Link } from 'react-router-dom';
import {
  ArrowLeft,
  Blocks,
  Check,
  Copy,
  Hash,
  Link2,
  Lock,
  ShieldAlert,
  ShieldCheck,
  X,
} from 'lucide-react';
import { formatDateTime } from '../../utils/evidenceHelpers';

export default function BlockchainBlockDetails({
  block,
  validationErrors = [],
  onClose,
  evidenceBasePath = '/user/evidence',
}) {
  const [copiedKey, setCopiedKey] = useState(null);

  if (!block) return null;

  const isGenesis = block.block_index === 0 || block.evidence_id === 'GENESIS';
  const blockErrors = validationErrors.filter((e) => e.block_index === block.block_index);
  const isCorrupted = blockErrors.length > 0;

  const copyText = async (key, value) => {
    if (!value || value === 'REDACTED') return;
    try {
      await navigator.clipboard.writeText(value);
      setCopiedKey(key);
      setTimeout(() => setCopiedKey((prev) => (prev === key ? null : prev)), 1500);
    } catch {
      // ignore clipboard refusal
    }
  };

  const hashRows = [
    { key: 'current_hash', label: 'Current Block Hash (SHA-256)', value: block.current_hash },
    { key: 'previous_hash', label: 'Previous Block Hash (Link)', value: block.previous_hash },
    {
      key: 'evidence_hash',
      label: isGenesis ? 'Genesis Payload Hash' : 'Registered Evidence SHA-256 Hash',
      value: block.evidence_hash,
    },
  ];

  return (
    <div className="bg-white rounded-2xl border border-slate-200 overflow-hidden shadow-md">
      <div className="px-6 py-4 bg-gradient-to-r from-[#0B1220] to-[#1E3A8A] text-white flex items-center justify-between gap-4">
        <div className="flex items-center gap-3 min-w-0">
          <div className="w-10 h-10 rounded-xl bg-white/10 border border-white/20 flex items-center justify-center shrink-0">
            <Blocks className="w-5 h-5 text-blue-300" />
          </div>
          <div className="min-w-0">
            <p className="text-[11px] font-semibold uppercase tracking-[0.18em] text-blue-200">
              {isGenesis ? 'Genesis Block' : 'Simulated Ledger Block'}
            </p>
            <h3 className="text-lg font-bold truncate">Block #{block.block_index}</h3>
          </div>
        </div>

        <div className="flex items-center gap-2 shrink-0">
          {isCorrupted ? (
            <span className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-full text-xs font-semibold bg-red-500/20 text-red-100 border border-red-400/40">
              <ShieldAlert className="w-3.5 h-3.5" />
              Integrity Error
            </span>
          ) : (
            <span className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-full text-xs font-semibold bg-emerald-500/20 text-emerald-100 border border-emerald-400/40">
              <ShieldCheck className="w-3.5 h-3.5" />
              Valid Link
            </span>
          )}
          {onClose && (
            <button
              type="button"
              onClick={onClose}
              aria-label="Close block details"
              className="p-1.5 rounded-lg text-slate-300 hover:text-white hover:bg-white/10 cursor-pointer"
            >
              <X className="w-4 h-4" />
            </button>
          )}
        </div>
      </div>

      <div className="p-6 space-y-5">
        {blockErrors.length > 0 && (
          <div className="p-4 rounded-xl bg-red-50 border border-red-200 space-y-1.5">
            <p className="text-xs font-bold uppercase tracking-wider text-red-800">
              Validation Errors Detected on Block #{block.block_index}
            </p>
            {blockErrors.map((err, idx) => (
              <p key={idx} className="text-xs text-red-700">
                <strong>{err.type}:</strong> {err.message}
              </p>
            ))}
          </div>
        )}

        <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
          <div className="p-3.5 rounded-xl bg-slate-50 border border-slate-200">
            <p className="text-[11px] font-semibold uppercase tracking-wide text-slate-500">
              Block Index
            </p>
            <p className="mt-1 text-base font-bold font-mono text-slate-900">
              #{block.block_index}
            </p>
          </div>
          <div className="p-3.5 rounded-xl bg-slate-50 border border-slate-200">
            <p className="text-[11px] font-semibold uppercase tracking-wide text-slate-500">
              Timestamp (UTC)
            </p>
            <p className="mt-1 text-xs font-semibold text-slate-900">
              {formatDateTime(block.timestamp)}
            </p>
            <p className="mt-0.5 text-[10px] font-mono text-slate-500 truncate">
              {block.timestamp}
            </p>
          </div>
          <div className="p-3.5 rounded-xl bg-slate-50 border border-slate-200">
            <p className="text-[11px] font-semibold uppercase tracking-wide text-slate-500">
              Evidence ID
            </p>
            {block.redacted ? (
              <p className="mt-1 text-xs font-semibold text-slate-500 flex items-center gap-1.5">
                <Lock className="w-3.5 h-3.5" />
                Redacted (Unauthorized)
              </p>
            ) : isGenesis ? (
              <p className="mt-1 text-sm font-bold font-mono text-blue-700">GENESIS</p>
            ) : (
              <Link
                to={`${evidenceBasePath}/${encodeURIComponent(block.evidence_id)}`}
                className="mt-1 inline-block text-xs font-bold font-mono text-blue-600 hover:text-blue-700"
              >
                {block.evidence_id} &rarr;
              </Link>
            )}
          </div>
        </div>

        <div className="space-y-3">
          {hashRows.map(({ key, label, value }) => {
            const isRedacted = value === 'REDACTED' || (key === 'evidence_hash' && block.redacted);
            return (
              <div
                key={key}
                className="p-3.5 rounded-xl bg-slate-950 text-slate-200 border border-slate-800"
              >
                <div className="flex items-center justify-between gap-2 mb-1">
                  <span className="text-[10px] font-semibold uppercase tracking-wider text-blue-300 flex items-center gap-1.5">
                    {key === 'previous_hash' ? (
                      <Link2 className="w-3 h-3" />
                    ) : (
                      <Hash className="w-3 h-3" />
                    )}
                    {label}
                  </span>
                  {!isRedacted && (
                    <button
                      type="button"
                      onClick={() => copyText(key, value)}
                      className="inline-flex items-center gap-1 text-[11px] font-semibold text-slate-400 hover:text-white cursor-pointer"
                    >
                      {copiedKey === key ? (
                        <>
                          <Check className="w-3 h-3 text-emerald-400" />
                          Copied
                        </>
                      ) : (
                        <>
                          <Copy className="w-3 h-3" />
                          Copy
                        </>
                      )}
                    </button>
                  )}
                </div>
                {isRedacted ? (
                  <p className="text-xs italic text-slate-400 flex items-center gap-1.5">
                    <Lock className="w-3.5 h-3.5" />
                    Hidden by backend ownership redaction policy
                  </p>
                ) : (
                  <p className="font-mono text-xs break-all text-slate-100">{value}</p>
                )}
              </div>
            );
          })}
        </div>

        {onClose && (
          <div className="pt-2">
            <button
              type="button"
              onClick={onClose}
              className="inline-flex items-center gap-1.5 text-xs font-semibold text-slate-600 hover:text-blue-600 cursor-pointer"
            >
              <ArrowLeft className="w-3.5 h-3.5" />
              Back to block list
            </button>
          </div>
        )}
      </div>
    </div>
  );
}
