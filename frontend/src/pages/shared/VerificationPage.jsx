import { useCallback, useEffect, useState } from 'react';
import { useSearchParams } from 'react-router-dom';
import {
  AlertCircle,
  FileCheck2,
  Loader2,
  ShieldCheck,
  Upload,
} from 'lucide-react';
import { listEvidence } from '../../api/evidenceApi';
import {
  getVerificationHistory,
  verifyStoredOriginal,
  verifyUploadedCopy,
} from '../../api/verificationApi';
import { extractApiError } from '../../api/axiosClient';
import StatusBadge from '../../components/evidence/StatusBadge';
import VerificationHistory from '../../components/verification/VerificationHistory';
import VerificationResult from '../../components/verification/VerificationResult';
import { formatFileSize } from '../../utils/evidenceHelpers';

export default function VerificationPage() {
  const [searchParams] = useSearchParams();
  const initialId = (searchParams.get('evidenceId') || '').toUpperCase();

  const [evidenceOptions, setEvidenceOptions] = useState([]);
  const [evidenceId, setEvidenceId] = useState(initialId);
  const [mode, setMode] = useState('uploaded'); // 'uploaded' | 'original'
  const [file, setFile] = useState(null);
  const [progress, setProgress] = useState(0);
  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState('');
  const [result, setResult] = useState(null);

  const [history, setHistory] = useState([]);
  const [historyTotal, setHistoryTotal] = useState(0);
  const [historyPage, setHistoryPage] = useState(1);
  const [historyPageSize, setHistoryPageSize] = useState(5);
  const [historyLoading, setHistoryLoading] = useState(false);
  const [historyError, setHistoryError] = useState('');
  const [historyTick, setHistoryTick] = useState(0);

  // Populate dropdown with accessible evidence items
  useEffect(() => {
    let active = true;
    listEvidence({ limit: 100, sort_by: 'upload_date', sort_order: 'desc' })
      .then((res) => {
        if (!active) return;
        setEvidenceOptions(res.items || []);
      })
      .catch(() => {
        // user can still manually enter an Evidence ID
      });
    return () => {
      active = false;
    };
  }, []);

  const refreshHistory = useCallback(() => {
    setHistoryPage(1);
    setHistoryTick((n) => n + 1);
  }, []);

  useEffect(() => {
    const trimmed = evidenceId.trim().toUpperCase();
    if (!trimmed || !/^EVD-[A-Z0-9-]+$/.test(trimmed)) {
      return undefined;
    }
    let active = true;
    getVerificationHistory(trimmed, {
      skip: (historyPage - 1) * historyPageSize,
      limit: historyPageSize,
    })
      .then((res) => {
        if (!active) return;
        setHistory(res.items || []);
        setHistoryTotal(res.total ?? (res.items?.length || 0));
        setHistoryError('');
      })
      .catch((err) => {
        if (!active) return;
        // 404 is expected when testing an unknown EVD ID
        setHistory([]);
        setHistoryTotal(0);
        if (err?.response?.status && err.response.status !== 404) {
          setHistoryError(extractApiError(err, 'Unable to load verification history.'));
        } else {
          setHistoryError('');
        }
      })
      .finally(() => {
        if (active) setHistoryLoading(false);
      });
    return () => {
      active = false;
    };
  }, [evidenceId, historyPage, historyPageSize, historyTick]);

  const handleVerify = async (e) => {
    e.preventDefault();
    setError('');
    setResult(null);
    setProgress(0);

    const cleanedId = evidenceId.trim().toUpperCase();
    if (!cleanedId) {
      setError('Please enter or select an Evidence ID to verify.');
      return;
    }
    if (mode === 'uploaded' && !file) {
      setError('Please select a file copy to verify against the registered blockchain hash.');
      return;
    }

    setSubmitting(true);
    try {
      const response =
        mode === 'original'
          ? await verifyStoredOriginal(cleanedId)
          : await verifyUploadedCopy(cleanedId, file, setProgress);
      setResult(response);
      refreshHistory();
    } catch (err) {
      setError(extractApiError(err, 'Verification request failed.'));
    } finally {
      setSubmitting(false);
    }
  };

  const selectedOption = evidenceOptions.find(
    (item) => item.evidence_id === evidenceId.trim().toUpperCase(),
  );

  return (
    <div className="space-y-6 max-w-5xl">
      <section className="rounded-2xl bg-gradient-to-br from-[#0B1220] via-[#111C33] to-[#1E3A8A] text-white p-6 sm:p-8 shadow-lg">
        <span className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-full text-[11px] font-semibold uppercase tracking-wider bg-blue-500/20 text-blue-200 border border-blue-400/30">
          Authoritative Blockchain Check
        </span>
        <h2 className="mt-3 text-2xl sm:text-3xl font-bold tracking-tight">
          Evidence Integrity Verification
        </h2>
        <p className="mt-1.5 text-sm text-blue-100/85 max-w-2xl">
          Verify either a newly uploaded copy or the securely stored original fragments directly
          against the simulated SQLite blockchain ledger. Results always come from the backend.
        </p>
      </section>

      {/* Verification Form */}
      <form
        onSubmit={handleVerify}
        className="bg-white rounded-2xl border border-slate-200 p-5 sm:p-6 shadow-xs space-y-5"
      >
        {error && (
          <div
            className="p-3.5 rounded-xl bg-red-50 border border-red-200 text-red-700 text-sm flex items-start gap-2.5"
            role="alert"
          >
            <AlertCircle className="w-4 h-4 mt-0.5 shrink-0" />
            <span>{error}</span>
          </div>
        )}

        {/* Workflow Toggle */}
        <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
          <button
            type="button"
            onClick={() => {
              setMode('uploaded');
              setResult(null);
            }}
            className={`p-4 rounded-xl border text-left transition-all cursor-pointer ${mode === 'uploaded'
                ? 'bg-blue-50 border-blue-500 ring-2 ring-blue-500/20'
                : 'bg-slate-50 border-slate-200 hover:border-slate-300'
              }`}
          >
            <div className="flex items-center gap-2 text-sm font-bold text-slate-900">
              <Upload className="w-4 h-4 text-blue-600" />
              Verify Uploaded Copy
            </div>
            <p className="mt-1 text-xs text-slate-500">
              Checks both the exact original filename and SHA-256 hash without altering stored
              evidence status (unless the chain itself is broken).
            </p>
          </button>

          <button
            type="button"
            onClick={() => {
              setMode('original');
              setResult(null);
            }}
            className={`p-4 rounded-xl border text-left transition-all cursor-pointer ${mode === 'original'
                ? 'bg-blue-50 border-blue-500 ring-2 ring-blue-500/20'
                : 'bg-slate-50 border-slate-200 hover:border-slate-300'
              }`}
          >
            <div className="flex items-center gap-2 text-sm font-bold text-slate-900">
              <FileCheck2 className="w-4 h-4 text-blue-600" />
              Verify Preserved Original
            </div>
            <p className="mt-1 text-xs text-slate-500">
              Reassembles all 1 MB off-chain fragments, verifies each fragment hash, and compares
              against the blockchain.
            </p>
          </button>
        </div>

        {/* Evidence ID Selection / Manual Input */}
        <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
          <div>
            <label
              htmlFor="verify-select"
              className="block text-xs font-semibold uppercase tracking-wide text-slate-600 mb-1.5"
            >
              Select Accessible Evidence
            </label>
            <select
              id="verify-select"
              value={selectedOption ? selectedOption.evidence_id : ''}
              onChange={(e) => {
                setEvidenceId(e.target.value);
                setResult(null);
                setHistory([]);
                setHistoryTotal(0);
                setHistoryPage(1);
                setHistoryLoading(Boolean(e.target.value));
              }}
              className="w-full px-3.5 py-2.5 rounded-lg border border-slate-300 bg-slate-50 text-sm text-slate-900 focus:bg-white focus:border-blue-600 focus:outline-none"
            >
              <option value="">Choose an evidence record...</option>
              {evidenceOptions.map((ev) => (
                <option key={ev.evidence_id} value={ev.evidence_id}>
                  {ev.evidence_id} — {ev.original_filename} ({ev.status})
                </option>
              ))}
            </select>
          </div>

          <div>
            <label
              htmlFor="verify-id-input"
              className="block text-xs font-semibold uppercase tracking-wide text-slate-600 mb-1.5"
            >
              Or Enter Evidence ID
            </label>
            <input
              id="verify-id-input"
              type="text"
              value={evidenceId}
              onChange={(e) => {
                setEvidenceId(e.target.value.toUpperCase());
                setResult(null);
                setHistory([]);
                setHistoryTotal(0);
                setHistoryPage(1);
              }}
              placeholder="e.g., EVD-20261229-A1B2C3D4"
              className="w-full px-3.5 py-2.5 rounded-lg border border-slate-300 bg-slate-50 font-mono text-sm text-slate-900 placeholder:text-slate-400 focus:bg-white focus:border-blue-600 focus:outline-none"
            />
          </div>
        </div>

        {selectedOption && (
          <div className="px-4 py-3 rounded-xl bg-slate-50 border border-slate-200 flex flex-wrap items-center justify-between gap-2 text-xs">
            <span className="font-semibold text-slate-800 truncate">
              {selectedOption.original_filename} ({formatFileSize(selectedOption.file_size)})
            </span>
            <StatusBadge status={selectedOption.status} />
          </div>
        )}

        {/* File Picker for Uploaded Copy Mode */}
        {mode === 'uploaded' && (
          <div>
            <label
              htmlFor="verify-file-input"
              className="block text-xs font-semibold uppercase tracking-wide text-slate-600 mb-1.5"
            >
              Upload File Copy to Verify
            </label>
            <input
              id="verify-file-input"
              type="file"
              onChange={(e) => {
                setFile(e.target.files?.[0] || null);
                setResult(null);
              }}
              className="block w-full text-sm text-slate-700 file:mr-4 file:py-2 file:px-4 file:rounded-lg file:border-0 file:text-xs file:font-semibold file:bg-blue-50 file:text-blue-700 hover:file:bg-blue-100 border border-slate-300 rounded-lg bg-slate-50 p-1.5 cursor-pointer"
            />
            {file && (
              <div className="mt-1.5 space-y-1 text-xs">
                <p className="text-slate-500">
                  Selected: <strong className="text-slate-700">{file.name}</strong> (
                  {formatFileSize(file.size)})
                </p>
                {selectedOption && file.name !== selectedOption.original_filename && (
                  <p className="text-amber-700 font-medium">
                    Warning: Filename differs from original record (
                    <span className="font-mono">{selectedOption.original_filename}</span>).
                    Verification will fail if the filename has changed.
                  </p>
                )}
              </div>
            )}
            {submitting && progress > 0 && (
              <div className="mt-3 h-2 rounded-full bg-slate-200 overflow-hidden">
                <div
                  className="h-full bg-blue-600 transition-all duration-150"
                  style={{ width: `${progress}%` }}
                />
              </div>
            )}
          </div>
        )}

        <div className="flex items-center justify-end pt-1">
          <button
            type="submit"
            disabled={submitting}
            className="inline-flex items-center gap-2 px-5 py-2.5 rounded-xl bg-blue-600 hover:bg-blue-700 disabled:bg-blue-400 text-white text-sm font-semibold shadow-sm transition-colors cursor-pointer disabled:cursor-not-allowed"
          >
            {submitting ? (
              <>
                <Loader2 className="w-4 h-4 animate-spin" />
                Verifying against blockchain...
              </>
            ) : (
              <>
                <ShieldCheck className="w-4 h-4" />
                {mode === 'original' ? 'Verify Preserved Original' : 'Verify Uploaded File'}
              </>
            )}
          </button>
        </div>
      </form>

      {/* Verification Result Breakdown */}
      {result && <VerificationResult result={result} />}

      {/* Verification History */}
      {historyError && (
        <p className="text-xs text-red-600">{historyError}</p>
      )}
      <VerificationHistory
        items={history}
        loading={historyLoading}
        title={
          evidenceId.trim()
            ? `Verification History — ${evidenceId.trim().toUpperCase()}`
            : 'Verification History'
        }
        pagination={{
          page: historyPage,
          pageSize: historyPageSize,
          total: historyTotal,
          onPageChange: (nextPage) => {
            setHistoryLoading(true);
            setHistoryPage(nextPage);
          },
          onPageSizeChange: (nextSize) => {
            setHistoryLoading(true);
            setHistoryPageSize(nextSize);
            setHistoryPage(1);
          },
        }}
      />
    </div>
  );
}
