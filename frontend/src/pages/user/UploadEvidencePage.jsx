import { useState } from 'react';
import { Link } from 'react-router-dom';
import {
  AlertCircle,
  Blocks,
  Check,
  CheckCircle2,
  Copy,
  File as FileIcon,
  Loader2,
  ShieldCheck,
  Trash2,
  Upload,
} from 'lucide-react';
import { uploadEvidenceFile } from '../../api/evidenceApi';
import { registerEvidenceOnBlockchain } from '../../api/blockchainApi';
import { extractApiError } from '../../api/axiosClient';
import FileUploadZone from '../../components/evidence/FileUploadZone';
import StatusBadge from '../../components/evidence/StatusBadge';
import {
  EVIDENCE_CATEGORIES,
  formatCategoryLabel,
  formatDateTime,
  formatFileSize,
  inferCategoryFromFilename,
  truncateHash,
  validateClientFile,
} from '../../utils/evidenceHelpers';

function makeQueueItem(file) {
  const validationError = validateClientFile(file);
  return {
    id: `${file.name}-${file.size}-${Date.now()}-${Math.random().toString(36).slice(2, 7)}`,
    file,
    inferredCategory: inferCategoryFromFilename(file.name),
    status: validationError ? 'invalid' : 'queued',
    progress: 0,
    error: validationError || '',
    result: null,
    bcState: 'idle', // 'idle' | 'registering' | 'registered' | 'pending' | 'failed'
    bcResult: null,
    bcError: '',
  };
}

export default function UploadEvidencePage() {
  const [queue, setQueue] = useState([]);
  const [caseNumber, setCaseNumber] = useState('');
  const [category, setCategory] = useState(''); // empty => auto-infer per file
  const [description, setDescription] = useState('');
  const [uploading, setUploading] = useState(false);
  const [copiedHash, setCopiedHash] = useState(null);
  const [banner, setBanner] = useState(null);

  const handleFilesSelected = (files) => {
    setBanner(null);
    const nextItems = files.map(makeQueueItem);
    setQueue((prev) => [...prev, ...nextItems]);
  };

  const removeItem = (id) => {
    setQueue((prev) => prev.filter((item) => item.id !== id));
  };

  const clearCompleted = () => {
    setQueue((prev) => prev.filter((item) => item.status !== 'success'));
  };

  const handleCopy = async (id, hash) => {
    try {
      await navigator.clipboard.writeText(hash);
      setCopiedHash(id);
      setTimeout(() => setCopiedHash((prev) => (prev === id ? null : prev)), 1500);
    } catch {
      // ignore clipboard errors
    }
  };

  const handleRegisterOnChain = async (item) => {
    if (!item?.result?.evidence_id) return;
    updateItem(item.id, { bcState: 'registering', bcError: '' });
    try {
      const reg = await registerEvidenceOnBlockchain(item.result.evidence_id);
      if (reg?.status === 'CONFIRMED') {
        updateItem(item.id, { bcState: 'registered', bcResult: reg, bcError: '' });
      } else if (reg?.status === 'PENDING') {
        updateItem(item.id, { bcState: 'pending', bcResult: reg, bcError: reg?.message || '' });
      } else {
        updateItem(item.id, {
          bcState: 'failed',
          bcResult: reg,
          bcError: reg?.message || 'Registration failed on backend.',
        });
      }
    } catch (err) {
      updateItem(item.id, {
        bcState: 'failed',
        bcError: extractApiError(err, 'Blockchain registration failed.'),
      });
    }
  };

  const updateItem = (id, patch) => {
    setQueue((prev) => prev.map((item) => (item.id === id ? { ...item, ...patch } : item)));
  };

  const readyItems = queue.filter((item) => item.status === 'queued' || item.status === 'failed');

  const handleUploadAll = async (e) => {
    e.preventDefault();
    if (readyItems.length === 0 || uploading) return;

    setUploading(true);
    setBanner(null);

    let successCount = 0;
    let failCount = 0;

    // Upload sequentially through POST /api/evidence/upload for safe fragment writes & clear progress
    for (const item of readyItems) {
      updateItem(item.id, { status: 'uploading', progress: 0, error: '' });
      try {
        const result = await uploadEvidenceFile(
          item.file,
          {
            case_number: caseNumber,
            category: category || item.inferredCategory,
            description,
          },
          (percent) => updateItem(item.id, { progress: percent }),
        );
        updateItem(item.id, {
          status: 'success',
          progress: 100,
          result,
          error: '',
        });
        successCount += 1;
      } catch (err) {
        updateItem(item.id, {
          status: 'failed',
          error: extractApiError(err, 'Upload rejected by backend.'),
        });
        failCount += 1;
      }
    }

    setUploading(false);
    if (failCount === 0) {
      setBanner({
        type: 'success',
        message: `Successfully preserved ${successCount} evidence file(s) with authoritative backend SHA-256 hashes.`,
      });
    } else if (successCount > 0) {
      setBanner({
        type: 'warning',
        message: `${successCount} file(s) uploaded, ${failCount} failed. Review the details below.`,
      });
    } else {
      setBanner({
        type: 'error',
        message: `All ${failCount} upload(s) failed. Check the reported validation errors below.`,
      });
    }
  };

  return (
    <div className="space-y-6 max-w-5xl">
      <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-3">
        <div>
          <h2 className="text-xl sm:text-2xl font-bold text-slate-900">Upload Digital Evidence</h2>
          <p className="text-sm text-slate-500 mt-0.5">
            Files are validated, hashed with SHA-256 on the server, and stored as 1 MB off-chain fragments.
          </p>
        </div>
        <Link
          to="/user/evidence"
          className="inline-flex items-center gap-1.5 text-sm font-semibold text-blue-600 hover:text-blue-700"
        >
          Go to My Evidence &rarr;
        </Link>
      </div>

      {banner && (
        <div
          className={`p-4 rounded-xl border text-sm flex items-start gap-2.5 ${
            banner.type === 'success'
              ? 'bg-emerald-50 border-emerald-200 text-emerald-800'
              : banner.type === 'warning'
                ? 'bg-amber-50 border-amber-200 text-amber-800'
                : 'bg-red-50 border-red-200 text-red-700'
          }`}
          role="status"
        >
          {banner.type === 'success' ? (
            <CheckCircle2 className="w-5 h-5 shrink-0 text-emerald-600" />
          ) : (
            <AlertCircle className="w-5 h-5 shrink-0" />
          )}
          <span>{banner.message}</span>
        </div>
      )}

      <form onSubmit={handleUploadAll} className="space-y-6">
        <div className="bg-white rounded-2xl border border-slate-200 p-5 sm:p-6 shadow-xs space-y-5">
          <FileUploadZone onFilesSelected={handleFilesSelected} disabled={uploading} />

          <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
            <div>
              <label
                htmlFor="ev-case-number"
                className="block text-xs font-semibold uppercase tracking-wide text-slate-600 mb-1.5"
              >
                Case Number (Optional)
              </label>
              <input
                id="ev-case-number"
                type="text"
                disabled={uploading}
                value={caseNumber}
                onChange={(e) => setCaseNumber(e.target.value)}
                placeholder="e.g., CASE-2026-042"
                className="w-full px-3.5 py-2.5 rounded-lg border border-slate-300 bg-slate-50 text-sm text-slate-900 placeholder:text-slate-400 focus:bg-white focus:border-blue-600 focus:ring-2 focus:ring-blue-500/20 focus:outline-none disabled:opacity-60"
              />
            </div>

            <div>
              <label
                htmlFor="ev-category"
                className="block text-xs font-semibold uppercase tracking-wide text-slate-600 mb-1.5"
              >
                Evidence Category
              </label>
              <select
                id="ev-category"
                disabled={uploading}
                value={category}
                onChange={(e) => setCategory(e.target.value)}
                className="w-full px-3.5 py-2.5 rounded-lg border border-slate-300 bg-slate-50 text-sm text-slate-900 focus:bg-white focus:border-blue-600 focus:ring-2 focus:ring-blue-500/20 focus:outline-none disabled:opacity-60"
              >
                <option value="">Auto-detect from file format</option>
                {EVIDENCE_CATEGORIES.map((c) => (
                  <option key={c.value} value={c.value}>
                    {c.label}
                  </option>
                ))}
              </select>
            </div>
          </div>

          <div>
            <label
              htmlFor="ev-description"
              className="block text-xs font-semibold uppercase tracking-wide text-slate-600 mb-1.5"
            >
              Description / Acquisition Notes (Optional)
            </label>
            <textarea
              id="ev-description"
              rows={3}
              disabled={uploading}
              value={description}
              onChange={(e) => setDescription(e.target.value)}
              placeholder="Document source device, collection context, or relevant forensic notes..."
              className="w-full px-3.5 py-2.5 rounded-lg border border-slate-300 bg-slate-50 text-sm text-slate-900 placeholder:text-slate-400 focus:bg-white focus:border-blue-600 focus:ring-2 focus:ring-blue-500/20 focus:outline-none disabled:opacity-60"
            />
          </div>

          <div className="p-3.5 rounded-xl bg-blue-50/70 border border-blue-200 text-xs text-blue-900 flex items-start gap-2.5">
            <ShieldCheck className="w-4 h-4 text-blue-600 shrink-0 mt-0.5" />
            <span>
              <strong>Authoritative Hashing:</strong> SHA-256 digests are calculated exclusively by
              the FastAPI backend upon receipt and displayed below after preservation. Client-side
              values are never trusted as preservation records.
            </span>
          </div>
        </div>

        {/* Selected / Processed Queue */}
        {queue.length > 0 && (
          <div className="bg-white rounded-2xl border border-slate-200 p-5 sm:p-6 shadow-xs space-y-4">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <h3 className="text-sm font-bold text-slate-900">
                Upload Queue ({queue.length})
              </h3>
              <div className="flex items-center gap-3">
                {queue.some((i) => i.status === 'success') && (
                  <button
                    type="button"
                    disabled={uploading}
                    onClick={clearCompleted}
                    className="text-xs font-semibold text-slate-500 hover:text-slate-800 cursor-pointer disabled:opacity-50"
                  >
                    Clear completed
                  </button>
                )}
                <button
                  type="submit"
                  disabled={uploading || readyItems.length === 0}
                  className="inline-flex items-center gap-2 px-5 py-2.5 rounded-xl bg-blue-600 hover:bg-blue-700 disabled:bg-slate-300 text-white text-sm font-semibold shadow-sm transition-colors cursor-pointer disabled:cursor-not-allowed"
                >
                  {uploading ? (
                    <>
                      <Loader2 className="w-4 h-4 animate-spin" />
                      Uploading...
                    </>
                  ) : (
                    <>
                      <Upload className="w-4 h-4" />
                      Preserve {readyItems.length} File{readyItems.length === 1 ? '' : 's'}
                    </>
                  )}
                </button>
              </div>
            </div>

            <div className="space-y-3">
              {queue.map((item) => (
                <div
                  key={item.id}
                  className={`p-4 rounded-xl border ${
                    item.status === 'success'
                      ? 'bg-emerald-50/40 border-emerald-200'
                      : item.status === 'failed' || item.status === 'invalid'
                        ? 'bg-red-50/40 border-red-200'
                        : 'bg-slate-50 border-slate-200'
                  }`}
                >
                  <div className="flex items-start justify-between gap-3">
                    <div className="flex items-start gap-3 min-w-0">
                      <div className="w-9 h-9 rounded-lg bg-white border border-slate-200 flex items-center justify-center shrink-0 text-slate-600">
                        <FileIcon className="w-4 h-4" />
                      </div>
                      <div className="min-w-0">
                        <p className="text-sm font-semibold text-slate-900 truncate">
                          {item.file.name}
                        </p>
                        <p className="text-xs text-slate-500">
                          {formatFileSize(item.file.size)} &bull; Category:{' '}
                          <span className="font-semibold text-slate-700">
                            {formatCategoryLabel(category || item.inferredCategory)}
                          </span>
                        </p>
                      </div>
                    </div>

                    {item.status !== 'uploading' && (
                      <button
                        type="button"
                        onClick={() => removeItem(item.id)}
                        title="Remove from queue"
                        className="p-1.5 rounded-lg text-slate-400 hover:text-red-600 hover:bg-red-50 cursor-pointer"
                      >
                        <Trash2 className="w-4 h-4" />
                      </button>
                    )}
                  </div>

                  {/* Progress bar */}
                  {(item.status === 'uploading' || item.status === 'success') && (
                    <div className="mt-3 space-y-1">
                      <div className="flex justify-between text-[11px] font-semibold">
                        <span
                          className={
                            item.status === 'success' ? 'text-emerald-700' : 'text-blue-700'
                          }
                        >
                          {item.status === 'success'
                            ? 'Preserved securely'
                            : 'Uploading & hashing on backend...'}
                        </span>
                        <span className="tabular-nums text-slate-600">{item.progress}%</span>
                      </div>
                      <div className="h-2 rounded-full bg-slate-200 overflow-hidden">
                        <div
                          className={`h-full rounded-full transition-all duration-200 ${
                            item.status === 'success' ? 'bg-emerald-500' : 'bg-blue-600'
                          }`}
                          style={{ width: `${item.progress}%` }}
                        />
                      </div>
                    </div>
                  )}

                  {/* Backend returned authoritative metadata */}
                  {item.result && (
                    <div className="mt-3 pt-3 border-t border-emerald-200/80 space-y-2">
                      <div className="flex flex-wrap items-center justify-between gap-2 text-xs">
                        <span className="font-mono font-bold text-slate-800">
                          ID: {item.result.evidence_id}
                        </span>
                        <span className="text-slate-600">
                          {item.result.fragment_count} fragment(s) stored
                        </span>
                        <Link
                          to={`/user/evidence/${encodeURIComponent(item.result.evidence_id)}`}
                          className="font-semibold text-blue-600 hover:text-blue-700"
                        >
                          View Details &rarr;
                        </Link>
                      </div>
                      <div className="flex items-center gap-2 p-2 rounded-lg bg-[#0B1220] text-slate-200 text-[11px] font-mono">
                        <span className="text-blue-400 shrink-0">SHA-256:</span>
                        <span className="truncate flex-1">{item.result.sha256_hash}</span>
                        <button
                          type="button"
                          onClick={() => handleCopy(item.id, item.result.sha256_hash)}
                          className="p-1 text-slate-400 hover:text-white cursor-pointer shrink-0"
                          title="Copy SHA-256 hash"
                        >
                          {copiedHash === item.id ? (
                            <Check className="w-3.5 h-3.5 text-emerald-400" />
                          ) : (
                            <Copy className="w-3.5 h-3.5" />
                          )}
                        </button>
                      </div>

                      {/* Optional Blockchain Registration Action */}
                      <div className="pt-1 flex flex-wrap items-center justify-between gap-2">
                        {item.bcState === 'registered' && item.bcResult ? (
                          <div className="w-full p-3 rounded-lg bg-indigo-50 border border-indigo-200 text-xs text-indigo-900 space-y-1">
                            <div className="flex flex-wrap items-center justify-between gap-2">
                              <span className="font-bold flex items-center gap-1.5">
                                <Blocks className="w-3.5 h-3.5 text-indigo-600" />
                                Registered on Simulated Blockchain — Block #{item.bcResult.block_index}
                              </span>
                              <StatusBadge status={item.bcResult.status} />
                            </div>
                            <p className="font-mono text-[11px] truncate" title={item.bcResult.current_hash}>
                              Block Hash: {truncateHash(item.bcResult.current_hash, 12, 10)}
                            </p>
                            <p className="text-[11px] text-indigo-700">
                              Timestamp: {formatDateTime(item.bcResult.timestamp)}
                            </p>
                          </div>
                        ) : item.bcState === 'pending' && item.bcResult ? (
                          <div className="w-full p-2.5 rounded-lg bg-amber-50 border border-amber-200 text-xs text-amber-900 flex items-center justify-between gap-2">
                            <span>{item.bcError || 'Registration pending backend confirmation.'}</span>
                            <StatusBadge status="PENDING" />
                          </div>
                        ) : (
                          <>
                            <span className="text-[11px] text-slate-500">
                              Ready to anchor whole-file SHA-256 hash to the simulated SQLite blockchain.
                            </span>
                            <button
                              type="button"
                              disabled={item.bcState === 'registering'}
                              onClick={() => handleRegisterOnChain(item)}
                              className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg bg-[#0B1220] hover:bg-slate-800 disabled:bg-slate-400 text-white text-xs font-semibold cursor-pointer disabled:cursor-not-allowed"
                            >
                              {item.bcState === 'registering' ? (
                                <>
                                  <Loader2 className="w-3.5 h-3.5 animate-spin" />
                                  Registering...
                                </>
                              ) : (
                                <>
                                  <Blocks className="w-3.5 h-3.5 text-blue-400" />
                                  Register on Blockchain
                                </>
                              )}
                            </button>
                          </>
                        )}
                        {item.bcState === 'failed' && item.bcError && (
                          <p className="w-full text-xs text-red-700 flex items-start gap-1.5">
                            <AlertCircle className="w-3.5 h-3.5 mt-0.5 shrink-0" />
                            <span>{item.bcError}</span>
                          </p>
                        )}
                      </div>
                    </div>
                  )}

                  {/* Validation / Upload Error */}
                  {item.error && (
                    <p className="mt-2.5 text-xs font-medium text-red-700 flex items-start gap-1.5">
                      <AlertCircle className="w-3.5 h-3.5 mt-0.5 shrink-0" />
                      <span>{item.error}</span>
                    </p>
                  )}
                </div>
              ))}
            </div>
          </div>
        )}
      </form>
    </div>
  );
}
