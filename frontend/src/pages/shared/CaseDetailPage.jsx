import { useCallback, useEffect, useState } from 'react';
import { Link, useParams } from 'react-router-dom';
import {
  Activity,
  AlertCircle,
  ArrowLeft,
  Blocks,
  Calendar,
  Check,
  CheckCircle2,
  Copy,
  Crown,
  File as FileIcon,
  FolderLock,
  Loader2,
  MapPin,
  ShieldCheck,
  Trash2,
  Upload,
  UserMinus,
  UserPlus,
  Users,
} from 'lucide-react';
import {
  addCaseMember,
  getCaseDetail,
  removeCaseMember,
  transferCaseLeadership,
  updateCase,
  uploadCaseEvidenceBatch,
} from '../../api/casesApi';
import { registerEvidenceOnBlockchain } from '../../api/blockchainApi';
import { getTransferRecipients } from '../../api/verificationApi';
import { extractApiError } from '../../api/axiosClient';
import { useAuth } from '../../context/AuthContext';
import { ROLES, formatRoleLabel } from '../../utils/authHelpers';
import {
  EVIDENCE_CATEGORIES,
  formatActivityLabel,
  formatCategoryLabel,
  formatDateTime,
  formatFileSize,
  inferCategoryFromFilename,
  truncateHash,
  validateClientFile,
} from '../../utils/evidenceHelpers';
import ConfirmationModal from '../../components/evidence/ConfirmationModal';
import EmptyState from '../../components/evidence/EmptyState';
import ErrorState from '../../components/evidence/ErrorState';
import FileUploadZone from '../../components/evidence/FileUploadZone';
import LoadingSpinner from '../../components/evidence/LoadingSpinner';
import StatusBadge from '../../components/evidence/StatusBadge';

const CASE_STATUSES = ['OPEN', 'UNDER_INVESTIGATION', 'CLOSED', 'ARCHIVED'];
const CASE_PRIORITIES = ['LOW', 'MEDIUM', 'HIGH', 'CRITICAL'];

export default function CaseDetailPage() {
  const { caseId } = useParams();
  const { user } = useAuth();
  const isAdmin = user?.role === ROLES.ADMIN;
  const casesPath = isAdmin ? '/admin/cases' : '/user/cases';
  const evidencePath = isAdmin ? '/admin/evidence' : '/user/evidence';
  const verifyPath = isAdmin ? '/admin/verification' : '/user/verification';

  const [detail, setDetail] = useState(null);
  const [availableUsers, setAvailableUsers] = useState([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');
  const [toast, setToast] = useState(null);
  const [copied, setCopied] = useState(false);
  const [categoryFilter, setCategoryFilter] = useState('');
  const [refreshTick, setRefreshTick] = useState(0);

  // Team management
  const [addUsername, setAddUsername] = useState('');
  const [teamBusy, setTeamBusy] = useState(false);
  const [leadTarget, setLeadTarget] = useState(null);

  // Batch upload queue (per-file category!)
  const [uploadQueue, setUploadQueue] = useState([]);
  const [batchDescription, setBatchDescription] = useState('');
  const [uploading, setUploading] = useState(false);
  const [uploadProgress, setUploadProgress] = useState(0);
  const [batchResults, setBatchResults] = useState(null);
  const [registeringId, setRegisteringId] = useState(null);

  const reload = useCallback(() => {
    setRefreshTick((n) => n + 1);
  }, []);

  const showToast = (type, message) => {
    setToast({ type, message });
    setTimeout(() => setToast((p) => (p?.message === message ? null : p)), 4500);
  };

  useEffect(() => {
    let active = true;
    Promise.all([
      getCaseDetail(caseId, { category: categoryFilter }),
      getTransferRecipients().catch(() => []),
    ])
      .then(([caseRes, usersRes]) => {
        if (!active) return;
        setDetail(caseRes);
        setAvailableUsers(usersRes || []);
        setError('');
      })
      .catch((err) => {
        if (!active) return;
        setError(extractApiError(err, 'Unable to load case details.'));
      })
      .finally(() => {
        if (active) setLoading(false);
      });
    return () => {
      active = false;
    };
  }, [caseId, categoryFilter, refreshTick]);

  const handleCopyId = async () => {
    if (!detail) return;
    try {
      await navigator.clipboard.writeText(detail.case_id);
      setCopied(true);
      setTimeout(() => setCopied(false), 1500);
    } catch {
      // ignore
    }
  };

  const canManage = isAdmin || (detail && detail.lead_investigator_id === user?.id);

  const handleUpdateField = async (field, value) => {
    try {
      await updateCase(detail.case_id, { [field]: value });
      showToast('success', `Case ${field} updated to ${value.replace(/_/g, ' ')}.`);
      reload();
    } catch (err) {
      showToast('error', extractApiError(err, `Failed to update case ${field}.`));
    }
  };

  const handleAddMember = async (e) => {
    e.preventDefault();
    if (!addUsername) return;
    setTeamBusy(true);
    try {
      await addCaseMember(detail.case_id, addUsername);
      showToast('success', `Added @${addUsername} to case ${detail.case_id}.`);
      setAddUsername('');
      reload();
    } catch (err) {
      showToast('error', extractApiError(err, 'Failed to add investigator.'));
    } finally {
      setTeamBusy(false);
    }
  };

  const handleRemoveMember = async (username) => {
    setTeamBusy(true);
    try {
      await removeCaseMember(detail.case_id, username);
      showToast('success', `Removed @${username} from case.`);
      reload();
    } catch (err) {
      showToast('error', extractApiError(err, 'Failed to remove investigator.'));
    } finally {
      setTeamBusy(false);
    }
  };

  const handleConfirmTransferLead = async () => {
    if (!leadTarget || !detail) return;
    setTeamBusy(true);
    try {
      await transferCaseLeadership(detail.case_id, leadTarget.username);
      showToast(
        'success',
        `Leadership assigned to ${leadTarget.full_name} (@${leadTarget.username}). Previous lead is now a collaborator.`,
      );
      setLeadTarget(null);
      reload();
    } catch (err) {
      showToast('error', extractApiError(err, 'Failed to transfer case leadership.'));
    } finally {
      setTeamBusy(false);
    }
  };

  const handleFilesSelected = (files) => {
    setBatchResults(null);
    const items = files.map((file) => {
      const validationErr = validateClientFile(file);
      return {
        id: `${file.name}-${file.size}-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`,
        file,
        category: inferCategoryFromFilename(file.name),
        error: validationErr,
      };
    });
    setUploadQueue((prev) => [...prev, ...items]);
  };

  const updateQueueCategory = (id, category) => {
    setUploadQueue((prev) => prev.map((i) => (i.id === id ? { ...i, category } : i)));
  };

  const removeQueueItem = (id) => {
    setUploadQueue((prev) => prev.filter((i) => i.id !== id));
  };

  const validQueued = uploadQueue.filter((i) => !i.error);

  const handleBatchUpload = async (e) => {
    e.preventDefault();
    if (validQueued.length === 0 || uploading) return;
    setUploading(true);
    setUploadProgress(0);
    setBatchResults(null);
    try {
      const res = await uploadCaseEvidenceBatch(
        detail.case_id,
        validQueued,
        { description: batchDescription },
        setUploadProgress,
      );
      setBatchResults(res);
      setUploadQueue((prev) => prev.filter((i) => i.error));
      setBatchDescription('');
      showToast(
        res.failed_count === 0 ? 'success' : 'error',
        `Batch complete: ${res.uploaded_count} uploaded, ${res.failed_count} failed.`,
      );
      reload();
    } catch (err) {
      showToast('error', extractApiError(err, 'Batch upload failed.'));
    } finally {
      setUploading(false);
    }
  };

  const handleRegisterEvidence = async (evdId) => {
    setRegisteringId(evdId);
    try {
      const reg = await registerEvidenceOnBlockchain(evdId);
      showToast('success', `Registered ${evdId} in Block #${reg.block_index}.`);
      reload();
    } catch (err) {
      showToast('error', extractApiError(err, 'Blockchain registration failed.'));
    } finally {
      setRegisteringId(null);
    }
  };

  if (loading) {
    return <LoadingSpinner label="Loading investigation case dossier..." fullHeight />;
  }

  if (error || !detail) {
    return (
      <div className="space-y-4">
        <Link
          to={casesPath}
          className="inline-flex items-center gap-1.5 text-sm font-semibold text-blue-600 hover:text-blue-700"
        >
          <ArrowLeft className="w-4 h-4" />
          Back to Cases
        </Link>
        <ErrorState title="Case unavailable" message={error} onRetry={reload} />
      </div>
    );
  }

  const memberUsernames = new Set((detail.members || []).map((m) => m.username));
  const addableUsers = availableUsers.filter((u) => !memberUsernames.has(u.username));

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <Link
          to={casesPath}
          className="inline-flex items-center gap-1.5 text-sm font-semibold text-slate-600 hover:text-blue-600"
        >
          <ArrowLeft className="w-4 h-4" />
          Back to Cases
        </Link>
      </div>

      {toast && (
        <div
          role="status"
          className={`p-3.5 rounded-xl border text-sm flex items-center gap-2.5 ${
            toast.type === 'success'
              ? 'bg-emerald-50 border-emerald-200 text-emerald-800'
              : 'bg-red-50 border-red-200 text-red-700'
          }`}
        >
          {toast.type === 'success' ? (
            <CheckCircle2 className="w-4 h-4 text-emerald-600 shrink-0" />
          ) : (
            <AlertCircle className="w-4 h-4 text-red-600 shrink-0" />
          )}
          <span>{toast.message}</span>
        </div>
      )}

      {/* Case Header Dossier */}
      <section className="rounded-2xl bg-gradient-to-br from-[#0B1220] via-[#111C33] to-[#1E3A8A] text-white p-6 sm:p-8 shadow-lg space-y-4">
        <div className="flex flex-wrap items-center gap-2.5">
          <span className="font-mono text-xs font-bold px-3 py-1 rounded-full bg-white/10 border border-white/20 text-blue-200 flex items-center gap-2">
            {detail.case_id}
            <button
              type="button"
              onClick={handleCopyId}
              className="hover:text-white cursor-pointer"
              title="Copy Case ID"
            >
              {copied ? <Check className="w-3.5 h-3.5 text-emerald-300" /> : <Copy className="w-3.5 h-3.5" />}
            </button>
          </span>
          <span className="px-2.5 py-1 rounded-full text-xs font-semibold bg-blue-500/20 border border-blue-400/30 text-blue-100">
            {detail.incident_type}
          </span>
        </div>

        <div className="flex flex-col lg:flex-row lg:items-start lg:justify-between gap-4">
          <div className="max-w-3xl">
            <h2 className="text-2xl sm:text-3xl font-bold tracking-tight">{detail.title}</h2>
            <p className="mt-2 text-sm text-blue-100/85 leading-relaxed">
              {detail.description || 'No detailed case summary provided.'}
            </p>
            <div className="mt-3 flex flex-wrap items-center gap-x-5 gap-y-1.5 text-xs text-blue-200">
              {detail.incident_date && (
                <span className="inline-flex items-center gap-1.5">
                  <Calendar className="w-3.5 h-3.5" />
                  Incident: {detail.incident_date}
                </span>
              )}
              {detail.location && (
                <span className="inline-flex items-center gap-1.5">
                  <MapPin className="w-3.5 h-3.5" />
                  {detail.location}
                </span>
              )}
              <span>Lead: @{detail.lead_investigator_username}</span>
            </div>
          </div>

          {canManage && (
            <div className="flex flex-wrap gap-2 shrink-0">
              <select
                value={detail.status}
                onChange={(e) => handleUpdateField('status', e.target.value)}
                aria-label="Case status"
                className="px-3 py-2 rounded-lg bg-slate-900/90 border border-slate-700 text-xs font-semibold text-white"
              >
                {CASE_STATUSES.map((s) => (
                  <option key={s} value={s}>
                    Status: {s.replace(/_/g, ' ')}
                  </option>
                ))}
              </select>
              <select
                value={detail.priority}
                onChange={(e) => handleUpdateField('priority', e.target.value)}
                aria-label="Case priority"
                className="px-3 py-2 rounded-lg bg-slate-900/90 border border-slate-700 text-xs font-semibold text-white"
              >
                {CASE_PRIORITIES.map((p) => (
                  <option key={p} value={p}>
                    Priority: {p}
                  </option>
                ))}
              </select>
            </div>
          )}
        </div>

        {detail.notes && (
          <div className="p-3.5 rounded-xl bg-slate-950/50 border border-white/10 text-xs text-blue-100/90">
            <strong className="text-blue-300 uppercase tracking-wide text-[10px] block mb-0.5">
              Investigator Notes
            </strong>
            {detail.notes}
          </div>
        )}
      </section>

      {/* Case KPIs */}
      <section className="grid grid-cols-2 lg:grid-cols-5 gap-3.5">
        {[
          { label: 'Total Evidence', value: detail.evidence_count, color: 'text-slate-900' },
          { label: 'Verified', value: detail.verified_count, color: 'text-emerald-700' },
          { label: 'Pending Chain', value: detail.pending_blockchain_count, color: 'text-amber-700' },
          { label: 'Tampered', value: detail.tampered_count, color: 'text-red-700' },
          { label: 'Team Members', value: detail.member_count, color: 'text-blue-700' },
        ].map(({ label, value, color }) => (
          <div key={label} className="bg-white rounded-2xl border border-slate-200 p-4 shadow-xs">
            <p className="text-[11px] font-bold uppercase tracking-wide text-slate-500">{label}</p>
            <p className={`mt-1 text-2xl font-bold tabular-nums ${color}`}>{value}</p>
          </div>
        ))}
      </section>

      {/* Team Members + Batch Multi-Evidence Upload */}
      <div className="grid grid-cols-1 xl:grid-cols-3 gap-5">
        {/* Assigned Investigators */}
        <section className="bg-white rounded-2xl border border-slate-200 p-5 shadow-xs space-y-4">
          <div className="flex items-center justify-between">
            <h3 className="text-sm font-bold text-slate-900 flex items-center gap-2">
              <Users className="w-4 h-4 text-blue-600" />
              Assigned Investigators
            </h3>
            <span className="text-xs font-semibold text-slate-500">{detail.member_count}</span>
          </div>

          <ul className="space-y-2">
            {(detail.members || []).map((m) => (
              <li
                key={m.user_id}
                className="flex items-center justify-between gap-2 p-3 rounded-xl bg-slate-50 border border-slate-200 text-xs"
              >
                <div className="min-w-0">
                  <p className="font-bold text-slate-900 truncate">{m.full_name}</p>
                  <p className="text-slate-500 font-mono truncate">
                    @{m.username} &bull; {formatRoleLabel(m.user_role)}
                  </p>
                </div>
                <div className="flex items-center gap-2 shrink-0">
                  <span
                    className={`px-2 py-0.5 rounded-full text-[10px] font-bold ${
                      m.member_role === 'LEAD'
                        ? 'bg-[#0B1220] text-blue-300'
                        : 'bg-blue-50 text-blue-700 border border-blue-200'
                    }`}
                  >
                    {m.member_role}
                  </span>
                  {canManage && m.member_role !== 'LEAD' && (
                    <>
                      <button
                        type="button"
                        disabled={teamBusy}
                        onClick={() => setLeadTarget(m)}
                        title={`Assign leadership to @${m.username}`}
                        className="p-1 text-slate-400 hover:text-amber-600 cursor-pointer disabled:opacity-50"
                      >
                        <Crown className="w-3.5 h-3.5" />
                      </button>
                      <button
                        type="button"
                        disabled={teamBusy}
                        onClick={() => handleRemoveMember(m.username)}
                        title="Remove collaborator"
                        className="p-1 text-slate-400 hover:text-red-600 cursor-pointer disabled:opacity-50"
                      >
                        <UserMinus className="w-3.5 h-3.5" />
                      </button>
                    </>
                  )}
                </div>
              </li>
            ))}
          </ul>

          {canManage && (
            <form onSubmit={handleAddMember} className="pt-2 border-t border-slate-100 space-y-2">
              <label className="block text-[11px] font-bold uppercase tracking-wide text-slate-500">
                Add Investigator to Case
              </label>
              {addableUsers.length === 0 ? (
                <p className="text-xs text-slate-500">
                  No additional active users available to assign.
                </p>
              ) : (
                <div className="flex gap-2">
                  <select
                    value={addUsername}
                    onChange={(e) => setAddUsername(e.target.value)}
                    className="flex-1 min-w-0 px-3 py-2 rounded-lg border border-slate-300 bg-slate-50 text-xs focus:bg-white focus:border-blue-600 focus:outline-none"
                  >
                    <option value="">Select user...</option>
                    {addableUsers.map((u) => (
                      <option key={u.id} value={u.username}>
                        {u.full_name} (@{u.username})
                      </option>
                    ))}
                  </select>
                  <button
                    type="submit"
                    disabled={!addUsername || teamBusy}
                    className="inline-flex items-center gap-1.5 px-3 py-2 rounded-lg bg-blue-600 hover:bg-blue-700 disabled:bg-slate-300 text-white text-xs font-semibold cursor-pointer"
                  >
                    <UserPlus className="w-3.5 h-3.5" />
                    Add
                  </button>
                </div>
              )}
            </form>
          )}
        </section>

        {/* Multi-File Categorized Batch Upload */}
        <section className="xl:col-span-2 bg-white rounded-2xl border border-slate-200 p-5 shadow-xs space-y-4">
          <div>
            <h3 className="text-sm font-bold text-slate-900 flex items-center gap-2">
              <Upload className="w-4 h-4 text-blue-600" />
              Add Multiple Categorized Evidence Files
            </h3>
            <p className="text-xs text-slate-500 mt-0.5">
              Drop multiple files at once, assign a category per file, and attach them all to{' '}
              <span className="font-mono font-semibold">{detail.case_id}</span>.
            </p>
          </div>

          <FileUploadZone onFilesSelected={handleFilesSelected} disabled={uploading} />

          {uploadQueue.length > 0 && (
            <form onSubmit={handleBatchUpload} className="space-y-3">
              <div className="space-y-2 max-h-60 overflow-y-auto pr-1">
                {uploadQueue.map((item) => (
                  <div
                    key={item.id}
                    className={`p-3 rounded-xl border flex flex-wrap sm:flex-nowrap items-center gap-3 text-xs ${
                      item.error ? 'bg-red-50 border-red-200' : 'bg-slate-50 border-slate-200'
                    }`}
                  >
                    <FileIcon className="w-4 h-4 text-slate-500 shrink-0" />
                    <div className="min-w-0 flex-1">
                      <p className="font-semibold text-slate-900 truncate">{item.file.name}</p>
                      <p className="text-[11px] text-slate-500">
                        {formatFileSize(item.file.size)}
                        {item.error && <span className="text-red-700 ml-2">{item.error}</span>}
                      </p>
                    </div>
                    {!item.error && (
                      <select
                        value={item.category}
                        onChange={(e) => updateQueueCategory(item.id, e.target.value)}
                        aria-label={`Category for ${item.file.name}`}
                        className="px-2.5 py-1.5 rounded-lg border border-slate-300 bg-white text-xs font-semibold text-slate-800"
                      >
                        {EVIDENCE_CATEGORIES.map((c) => (
                          <option key={c.value} value={c.value}>
                            {c.label}
                          </option>
                        ))}
                      </select>
                    )}
                    <button
                      type="button"
                      disabled={uploading}
                      onClick={() => removeQueueItem(item.id)}
                      className="p-1 text-slate-400 hover:text-red-600 cursor-pointer"
                    >
                      <Trash2 className="w-3.5 h-3.5" />
                    </button>
                  </div>
                ))}
              </div>

              <input
                type="text"
                value={batchDescription}
                onChange={(e) => setBatchDescription(e.target.value)}
                placeholder="Shared acquisition note for this batch (optional)"
                className="w-full px-3.5 py-2 rounded-lg border border-slate-300 bg-slate-50 text-xs focus:bg-white focus:border-blue-600 focus:outline-none"
              />

              {uploading && (
                <div className="h-2 rounded-full bg-slate-200 overflow-hidden">
                  <div
                    className="h-full bg-blue-600 transition-all duration-200"
                    style={{ width: `${uploadProgress}%` }}
                  />
                </div>
              )}

              <div className="flex justify-end">
                <button
                  type="submit"
                  disabled={uploading || validQueued.length === 0}
                  className="inline-flex items-center gap-2 px-4 py-2 rounded-xl bg-blue-600 hover:bg-blue-700 disabled:bg-slate-300 text-white text-xs font-semibold cursor-pointer"
                >
                  {uploading ? (
                    <>
                      <Loader2 className="w-3.5 h-3.5 animate-spin" />
                      Uploading Batch ({uploadProgress}%)...
                    </>
                  ) : (
                    <>
                      <Upload className="w-3.5 h-3.5" />
                      Upload {validQueued.length} File{validQueued.length === 1 ? '' : 's'} to Case
                    </>
                  )}
                </button>
              </div>
            </form>
          )}

          {batchResults && (
            <div className="p-3.5 rounded-xl bg-slate-50 border border-slate-200 space-y-1.5 text-xs">
              <p className="font-bold text-slate-900">
                Upload Summary: {batchResults.uploaded_count} succeeded, {batchResults.failed_count} failed
              </p>
              {batchResults.results.map((r, idx) => (
                <p
                  key={idx}
                  className={r.success ? 'text-emerald-700 font-mono' : 'text-red-700'}
                >
                  {r.success
                    ? `✓ ${r.filename} → ${r.evidence.evidence_id} (${formatCategoryLabel(r.evidence.category)})`
                    : `✕ ${r.filename}: ${r.error}`}
                </p>
              ))}
            </div>
          )}
        </section>
      </div>

      {/* Case Evidence Repository */}
      <section className="bg-white rounded-2xl border border-slate-200 p-5 sm:p-6 shadow-xs space-y-4">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div>
            <h3 className="text-sm font-bold text-slate-900 flex items-center gap-2">
              <FolderLock className="w-4 h-4 text-blue-600" />
              Case Evidence ({detail.evidence_items?.length || 0})
            </h3>
            <p className="text-xs text-slate-500">
              All evidence files linked to {detail.case_id}
            </p>
          </div>

          <div className="flex flex-wrap items-center gap-1.5">
            <button
              type="button"
              onClick={() => setCategoryFilter('')}
              className={`px-3 py-1 rounded-full text-xs font-semibold border cursor-pointer ${
                categoryFilter === ''
                  ? 'bg-[#0B1220] text-white border-[#0B1220]'
                  : 'bg-slate-50 text-slate-600 border-slate-200 hover:bg-slate-100'
              }`}
            >
              All ({detail.evidence_count})
            </button>
            {EVIDENCE_CATEGORIES.map((c) => {
              const count = detail.category_distribution?.[c.value] || 0;
              return (
                <button
                  key={c.value}
                  type="button"
                  onClick={() => setCategoryFilter(c.value)}
                  className={`px-3 py-1 rounded-full text-xs font-semibold border cursor-pointer ${
                    categoryFilter === c.value
                      ? 'bg-blue-600 text-white border-blue-600'
                      : 'bg-slate-50 text-slate-600 border-slate-200 hover:bg-slate-100'
                  }`}
                >
                  {c.label} ({count})
                </button>
              );
            })}
          </div>
        </div>

        {!detail.evidence_items || detail.evidence_items.length === 0 ? (
          <EmptyState
            title="No evidence in this view"
            description="Upload files above or clear the category filter to view case evidence."
          />
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full text-left border-collapse min-w-[780px]">
              <thead>
                <tr className="bg-slate-50 border-b border-slate-200 text-[11px] font-bold uppercase tracking-wider text-slate-500">
                  <th className="py-2.5 px-3">Evidence ID</th>
                  <th className="py-2.5 px-3">Filename</th>
                  <th className="py-2.5 px-3">Type</th>
                  <th className="py-2.5 px-3">Size</th>
                  <th className="py-2.5 px-3">SHA-256</th>
                  <th className="py-2.5 px-3">Status</th>
                  <th className="py-2.5 px-3 text-right">Actions</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100 text-xs">
                {detail.evidence_items.map((ev) => (
                  <tr key={ev.evidence_id} className="hover:bg-slate-50">
                    <td className="py-3 px-3 font-mono font-semibold text-slate-700">
                      <Link
                        to={`${evidencePath}/${encodeURIComponent(ev.evidence_id)}`}
                        className="hover:text-blue-600"
                      >
                        {ev.evidence_id}
                      </Link>
                    </td>
                    <td className="py-3 px-3 font-semibold text-slate-900 max-w-[210px] truncate">
                      {ev.original_filename}
                    </td>
                    <td className="py-3 px-3">
                      <span className="px-2 py-0.5 rounded bg-slate-100 border border-slate-200 font-semibold text-[10px] text-slate-700">
                        {formatCategoryLabel(ev.category)}
                      </span>
                    </td>
                    <td className="py-3 px-3 text-slate-600">{formatFileSize(ev.file_size)}</td>
                    <td className="py-3 px-3 font-mono text-slate-600">
                      {truncateHash(ev.sha256_hash, 8, 6)}
                    </td>
                    <td className="py-3 px-3">
                      <StatusBadge status={ev.status} />
                    </td>
                    <td className="py-3 px-3 text-right whitespace-nowrap space-x-2">
                      {ev.status === 'UPLOADED' && (
                        <button
                          type="button"
                          disabled={registeringId === ev.evidence_id}
                          onClick={() => handleRegisterEvidence(ev.evidence_id)}
                          className="inline-flex items-center gap-1 px-2.5 py-1 rounded-md bg-[#0B1220] hover:bg-slate-800 text-white text-[11px] font-semibold cursor-pointer"
                        >
                          <Blocks className="w-3 h-3 text-blue-400" />
                          {registeringId === ev.evidence_id ? 'Registering...' : 'Register'}
                        </button>
                      )}
                      <Link
                        to={`${verifyPath}?evidenceId=${encodeURIComponent(ev.evidence_id)}`}
                        className="inline-flex items-center gap-1 text-emerald-700 hover:text-emerald-800 font-semibold"
                      >
                        <ShieldCheck className="w-3.5 h-3.5" />
                        Verify
                      </Link>
                      <Link
                        to={`${evidencePath}/${encodeURIComponent(ev.evidence_id)}`}
                        className="text-blue-600 hover:text-blue-700 font-semibold"
                      >
                        Open &rarr;
                      </Link>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </section>

      {/* Case Activity Timeline */}
      <section className="bg-white rounded-2xl border border-slate-200 p-5 sm:p-6 shadow-xs space-y-4">
        <h3 className="text-sm font-bold text-slate-900 flex items-center gap-2">
          <Activity className="w-4 h-4 text-blue-600" />
          Case Activity Timeline
        </h3>
        {!detail.recent_activity || detail.recent_activity.length === 0 ? (
          <p className="text-xs text-slate-500">
            Activity across this case&apos;s evidence files will appear here chronologically.
          </p>
        ) : (
          <ol className="relative border-l-2 border-slate-200 ml-2.5 space-y-4">
            {detail.recent_activity.map((ev) => (
              <li key={ev.id} className="pl-5 relative">
                <span className="absolute -left-[7px] top-1.5 w-3 h-3 rounded-full bg-blue-600 ring-4 ring-white" />
                <div className="flex flex-wrap justify-between gap-2 text-xs">
                  <span className="font-bold text-slate-900">{formatActivityLabel(ev.action)}</span>
                  <span className="text-[10px] text-slate-400">{formatDateTime(ev.timestamp)}</span>
                </div>
                <p className="text-xs text-slate-600 mt-0.5">{ev.description}</p>
              </li>
            ))}
          </ol>
        )}
      </section>

      <ConfirmationModal
        open={Boolean(leadTarget)}
        title="Assign Case Leadership"
        message={
          leadTarget
            ? `Transfer Lead Investigator role for ${detail.case_id} to ${leadTarget.full_name} (@${leadTarget.username})? The current lead (@${detail.lead_investigator_username}) will become a Collaborator and retain case access.`
            : ''
        }
        confirmLabel="Assign as Lead"
        variant="primary"
        loading={teamBusy}
        onConfirm={handleConfirmTransferLead}
        onCancel={() => !teamBusy && setLeadTarget(null)}
      />
    </div>
  );
}
