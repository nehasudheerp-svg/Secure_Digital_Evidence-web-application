import { useCallback, useEffect, useState } from 'react';
import { Link, useNavigate, useParams } from 'react-router-dom';
import {
  AlertCircle,
  ArrowLeft,
  ArrowRightLeft,
  Blocks,
  Briefcase,
  Calendar,
  Check,
  CheckCircle2,
  Copy,
  Download,
  FileText,
  HardDrive,
  Hash,
  Layers,
  Loader2,
  ShieldCheck,
  Trash2,
  User as UserIcon,
} from 'lucide-react';
import {
  deleteEvidence,
  downloadEvidenceFile,
  getEvidenceDetail,
} from '../../api/evidenceApi';
import { registerEvidenceOnBlockchain } from '../../api/blockchainApi';
import {
  getEvidenceCustody,
  getVerificationHistory,
} from '../../api/verificationApi';
import { extractApiError } from '../../api/axiosClient';
import { useAuth } from '../../context/AuthContext';
import { ROLES } from '../../utils/authHelpers';
import CustodyTimeline from '../../components/custody/CustodyTimeline';
import CustodyTransferModal from '../../components/custody/CustodyTransferModal';
import ConfirmationModal from '../../components/evidence/ConfirmationModal';
import ErrorState from '../../components/evidence/ErrorState';
import LoadingSpinner from '../../components/evidence/LoadingSpinner';
import StatusBadge from '../../components/evidence/StatusBadge';
import VerificationHistory from '../../components/verification/VerificationHistory';
import {
  formatCategoryLabel,
  formatDateTime,
  formatFileSize,
  truncateHash,
} from '../../utils/evidenceHelpers';

export default function EvidenceDetailPage() {
  const { evidenceId } = useParams();
  const navigate = useNavigate();
  const { user } = useAuth();
  const isAdmin = user?.role === ROLES.ADMIN;
  const listPath = isAdmin ? '/admin/evidence' : '/user/evidence';
  const verifyPath = isAdmin ? '/admin/verification' : '/user/verification';

  const [evidence, setEvidence] = useState(null);
  const [custodyEvents, setCustodyEvents] = useState([]);
  const [verificationHistory, setVerificationHistory] = useState([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');
  const [downloading, setDownloading] = useState(false);
  const [registering, setRegistering] = useState(false);
  const [transferOpen, setTransferOpen] = useState(false);
  const [deleteOpen, setDeleteOpen] = useState(false);
  const [deleting, setDeleting] = useState(false);
  const [copiedKey, setCopiedKey] = useState(null);
  const [toast, setToast] = useState(null);

  const [refreshTick, setRefreshTick] = useState(0);

  const loadDetail = useCallback(() => {
    setLoading(true);
    setError('');
    setRefreshTick((n) => n + 1);
  }, []);

  useEffect(() => {
    let active = true;
    Promise.all([
      getEvidenceDetail(evidenceId),
      getEvidenceCustody(evidenceId).catch(() => ({ items: [] })),
      getVerificationHistory(evidenceId).catch(() => ({ items: [] })),
    ])
      .then(([detailData, custodyData, historyData]) => {
        if (!active) return;
        setEvidence(detailData);
        setCustodyEvents(custodyData?.items || []);
        setVerificationHistory(historyData?.items || []);
        setError('');
      })
      .catch((err) => {
        if (!active) return;
        setError(extractApiError(err, 'Unable to load evidence details.'));
      })
      .finally(() => {
        if (!active) return;
        setLoading(false);
      });
    return () => {
      active = false;
    };
  }, [evidenceId, refreshTick]);

  const handleRegisterOnChain = async () => {
    if (!evidence || registering) return;
    setRegistering(true);
    setToast(null);
    try {
      const reg = await registerEvidenceOnBlockchain(evidence.evidence_id);
      if (reg?.status === 'CONFIRMED') {
        setToast({
          type: 'success',
          message: `Registered in simulated blockchain Block #${reg.block_index} (${truncateHash(reg.current_hash, 10, 8)}).`,
        });
      } else {
        setToast({
          type: 'error',
          message: reg?.message || `Registration returned status: ${reg?.status}.`,
        });
      }
      loadDetail();
    } catch (err) {
      setToast({
        type: 'error',
        message: extractApiError(err, 'Blockchain registration failed.'),
      });
    } finally {
      setRegistering(false);
    }
  };

  const handleCopy = async (key, value) => {
    if (!value) return;
    try {
      await navigator.clipboard.writeText(value);
      setCopiedKey(key);
      setTimeout(() => setCopiedKey((prev) => (prev === key ? null : prev)), 1500);
    } catch {
      // ignore clipboard refusal
    }
  };

  const handleDownload = async () => {
    if (!evidence) return;
    setDownloading(true);
    setToast(null);
    try {
      const name = await downloadEvidenceFile(evidence.evidence_id, evidence.original_filename);
      setToast({ type: 'success', message: `Downloaded original file "${name}".` });
    } catch (err) {
      setToast({
        type: 'error',
        message: extractApiError(err, 'Failed to download evidence file.'),
      });
    } finally {
      setDownloading(false);
    }
  };

  const handleConfirmDelete = async () => {
    if (!evidence) return;
    setDeleting(true);
    try {
      await deleteEvidence(evidence.evidence_id);
      navigate(listPath, { replace: true });
    } catch (err) {
      setToast({
        type: 'error',
        message: extractApiError(err, 'Failed to delete evidence record.'),
      });
      setDeleteOpen(false);
    } finally {
      setDeleting(false);
    }
  };

  if (loading) {
    return <LoadingSpinner label="Loading evidence dossier..." fullHeight />;
  }

  if (error || !evidence) {
    return (
      <div className="space-y-4">
        <Link
          to={listPath}
          className="inline-flex items-center gap-1.5 text-sm font-semibold text-blue-600 hover:text-blue-700"
        >
          <ArrowLeft className="w-4 h-4" />
          Back to Evidence List
        </Link>
        <ErrorState title="Evidence record unavailable" message={error} onRetry={loadDetail} />
      </div>
    );
  }

  const metadataFields = [
    { icon: Hash, label: 'Evidence ID', value: evidence.evidence_id, mono: true },
    { icon: FileText, label: 'Original Filename', value: evidence.original_filename },
    { icon: HardDrive, label: 'File Size', value: formatFileSize(evidence.file_size) },
    {
      icon: FileText,
      label: 'Format / Category',
      value: `${(evidence.file_extension || '').toUpperCase().replace('.', '') || 'FILE'} (${formatCategoryLabel(evidence.category)})`,
    },
    { icon: Calendar, label: 'Upload Date', value: formatDateTime(evidence.upload_date) },
    {
      icon: UserIcon,
      label: 'Uploader',
      value: evidence.uploader_username ? `@${evidence.uploader_username}` : `User #${evidence.uploader_id}`,
    },
    {
      icon: UserIcon,
      label: 'Current Custodian',
      value: evidence.current_custodian_username
        ? `@${evidence.current_custodian_username}`
        : evidence.current_custodian_id
          ? `User #${evidence.current_custodian_id}`
          : 'Unassigned',
    },
    { icon: Briefcase, label: 'Case Number', value: evidence.case_number || 'Unassigned' },
  ];

  return (
    <div className="space-y-6 max-w-6xl">
      {/* Top Bar */}
      <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-3">
        <Link
          to={listPath}
          className="inline-flex items-center gap-1.5 text-sm font-semibold text-slate-600 hover:text-blue-600"
        >
          <ArrowLeft className="w-4 h-4" />
          Back to Evidence List
        </Link>

        <div className="flex flex-wrap items-center gap-2">
          {!evidence.blockchain_registered && (
            <button
              type="button"
              disabled={registering}
              onClick={handleRegisterOnChain}
              className="inline-flex items-center gap-2 px-3.5 py-2 rounded-xl bg-[#0B1220] hover:bg-slate-800 disabled:bg-slate-400 text-white text-sm font-semibold transition-colors cursor-pointer"
            >
              {registering ? (
                <Loader2 className="w-4 h-4 animate-spin" />
              ) : (
                <Blocks className="w-4 h-4 text-blue-400" />
              )}
              {registering ? 'Registering...' : 'Register on Blockchain'}
            </button>
          )}
          <Link
            to={`${verifyPath}?evidenceId=${encodeURIComponent(evidence.evidence_id)}`}
            className="inline-flex items-center gap-2 px-3.5 py-2 rounded-xl bg-emerald-600 hover:bg-emerald-700 text-white text-sm font-semibold transition-colors"
          >
            <ShieldCheck className="w-4 h-4" />
            Verify
          </Link>
          <button
            type="button"
            onClick={() => setTransferOpen(true)}
            className="inline-flex items-center gap-2 px-3.5 py-2 rounded-xl bg-white hover:bg-slate-50 text-slate-800 border border-slate-300 text-sm font-semibold transition-colors cursor-pointer"
          >
            <ArrowRightLeft className="w-4 h-4 text-blue-600" />
            Transfer
          </button>
          <button
            type="button"
            disabled={downloading}
            onClick={handleDownload}
            className="inline-flex items-center gap-2 px-3.5 py-2 rounded-xl bg-blue-600 hover:bg-blue-700 disabled:bg-blue-400 text-white text-sm font-semibold transition-colors cursor-pointer"
          >
            <Download className="w-4 h-4" />
            {downloading ? 'Downloading...' : 'Download'}
          </button>
          <button
            type="button"
            onClick={() => setDeleteOpen(true)}
            className="inline-flex items-center gap-2 px-3.5 py-2 rounded-xl bg-white hover:bg-red-50 text-red-600 border border-red-200 text-sm font-semibold transition-colors cursor-pointer"
          >
            <Trash2 className="w-4 h-4" />
            Delete
          </button>
        </div>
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
            <CheckCircle2 className="w-4 h-4 shrink-0 text-emerald-600" />
          ) : (
            <AlertCircle className="w-4 h-4 shrink-0 text-red-600" />
          )}
          <span>{toast.message}</span>
        </div>
      )}

      {/* Header Dossier Card */}
      <section className="rounded-2xl bg-gradient-to-br from-[#0B1220] via-[#111C33] to-[#1E3A8A] text-white p-6 sm:p-8 shadow-lg shadow-slate-900/10">
        <div className="flex flex-wrap items-center gap-2.5 mb-3">
          <StatusBadge status={evidence.status} showIcon size="md" />
          <span className="px-2.5 py-1 rounded-full text-xs font-semibold bg-white/10 border border-white/20 text-blue-100">
            {formatCategoryLabel(evidence.category)}
          </span>
        </div>
        <h2 className="text-xl sm:text-2xl font-bold break-words">
          {evidence.original_filename}
        </h2>
        <div className="mt-2 flex flex-wrap items-center gap-3 text-xs text-blue-200 font-mono">
          <span>{evidence.evidence_id}</span>
          <button
            type="button"
            onClick={() => handleCopy('id', evidence.evidence_id)}
            className="inline-flex items-center gap-1 px-2 py-0.5 rounded bg-white/10 hover:bg-white/20 text-white cursor-pointer"
          >
            {copiedKey === 'id' ? <Check className="w-3 h-3 text-emerald-300" /> : <Copy className="w-3 h-3" />}
            Copy ID
          </button>
        </div>

        {/* Authoritative Whole-File SHA-256 Hash */}
        <div className="mt-6 p-4 rounded-xl bg-slate-950/60 border border-blue-400/25">
          <div className="flex flex-wrap items-center justify-between gap-2 mb-1.5">
            <p className="text-[11px] font-semibold uppercase tracking-wider text-blue-300">
              Authoritative SHA-256 Digest (Backend Computed)
            </p>
            <button
              type="button"
              onClick={() => handleCopy('sha256', evidence.sha256_hash)}
              className="inline-flex items-center gap-1 text-xs font-semibold text-blue-300 hover:text-white cursor-pointer"
            >
              {copiedKey === 'sha256' ? (
                <>
                  <Check className="w-3.5 h-3.5 text-emerald-400" />
                  Copied
                </>
              ) : (
                <>
                  <Copy className="w-3.5 h-3.5" />
                  Copy Hash
                </>
              )}
            </button>
          </div>
          <p className="font-mono text-xs sm:text-sm text-slate-100 break-all">
            {evidence.sha256_hash}
          </p>
        </div>
      </section>

      {/* Integrity Status Cards */}
      <section className="grid grid-cols-1 md:grid-cols-3 gap-4">
        <div className="bg-white rounded-2xl border border-slate-200 p-5 shadow-xs">
          <div className="flex items-center gap-2 text-xs font-bold uppercase tracking-wide text-slate-500 mb-2">
            <ShieldCheck className="w-4 h-4 text-blue-600" />
            Preservation Status
          </div>
          <StatusBadge status={evidence.status} showIcon size="md" />
          <p className="mt-2 text-xs text-slate-500">
            Stored off-chain in {evidence.is_fragmented ? `${evidence.fragment_count} verified 1 MB fragment(s)` : 'legacy single-file mode'}.
          </p>
        </div>

        <div className="bg-white rounded-2xl border border-slate-200 p-5 shadow-xs">
          <div className="flex items-center gap-2 text-xs font-bold uppercase tracking-wide text-slate-500 mb-2">
            <Blocks className="w-4 h-4 text-blue-600" />
            Blockchain Registration
          </div>
          {evidence.blockchain_registered ? (
            <>
              <StatusBadge status="REGISTERED" showIcon size="md" />
              <p className="mt-2 text-xs text-slate-600 font-mono truncate" title={evidence.latest_transaction_hash}>
                Block #{evidence.latest_block_number} &bull; {truncateHash(evidence.latest_transaction_hash, 8, 6)}
              </p>
            </>
          ) : (
            <>
              <StatusBadge status="NOT_REGISTERED" showIcon size="md" />
              <p className="mt-2 text-xs text-slate-500">
                Not yet anchored to the simulated blockchain ledger.
              </p>
            </>
          )}
        </div>

        <div className="bg-white rounded-2xl border border-slate-200 p-5 shadow-xs">
          <div className="flex items-center gap-2 text-xs font-bold uppercase tracking-wide text-slate-500 mb-2">
            <ShieldCheck className="w-4 h-4 text-blue-600" />
            Latest Verification Result
          </div>
          {evidence.latest_verification_result ? (
            <StatusBadge status={evidence.latest_verification_result} showIcon size="md" />
          ) : (
            <span className="inline-flex px-3 py-1 rounded-full text-xs font-semibold bg-slate-100 text-slate-600 border border-slate-200">
              Not Verified Yet
            </span>
          )}
          <p className="mt-2 text-xs text-slate-500">
            <Link
              to={`${verifyPath}?evidenceId=${encodeURIComponent(evidence.evidence_id)}`}
              className="font-semibold text-blue-600 hover:text-blue-700"
            >
              Run integrity verification &rarr;
            </Link>
          </p>
        </div>
      </section>

      {/* Metadata Grid */}
      <section className="bg-white rounded-2xl border border-slate-200 p-6 shadow-xs">
        <h3 className="text-sm font-bold text-slate-900 mb-4">Evidence Metadata</h3>
        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
          {metadataFields.map(({ icon: Icon, label, value, mono }) => (
            <div key={label} className="p-3.5 rounded-xl bg-slate-50 border border-slate-200/80">
              <p className="text-[11px] font-semibold uppercase tracking-wide text-slate-500 flex items-center gap-1.5">
                <Icon className="w-3.5 h-3.5 text-blue-600" />
                {label}
              </p>
              <p
                className={`mt-1 text-sm font-semibold text-slate-900 break-words ${
                  mono ? 'font-mono text-xs' : ''
                }`}
              >
                {value}
              </p>
            </div>
          ))}
        </div>

        <div className="mt-4 p-4 rounded-xl bg-slate-50 border border-slate-200/80">
          <p className="text-[11px] font-semibold uppercase tracking-wide text-slate-500 mb-1">
            Description
          </p>
          <p className="text-sm text-slate-700 leading-relaxed whitespace-pre-wrap">
            {evidence.description || 'No description provided for this evidence item.'}
          </p>
        </div>
      </section>

      {/* Fragment Manifest (no server storage paths exposed) */}
      {evidence.is_fragmented && evidence.fragments?.length > 0 && (
        <section className="bg-white rounded-2xl border border-slate-200 p-6 shadow-xs">
          <div className="flex items-center justify-between gap-2 mb-4">
            <div>
              <h3 className="text-sm font-bold text-slate-900 flex items-center gap-2">
                <Layers className="w-4 h-4 text-blue-600" />
                Fragment Integrity Manifest
              </h3>
              <p className="text-xs text-slate-500 mt-0.5">
                Ordered 1 MB fragments verified on download and stored-original verification (storage paths withheld).
              </p>
            </div>
            <span className="px-2.5 py-1 rounded-full bg-slate-100 border border-slate-200 text-xs font-semibold text-slate-700">
              {evidence.fragments.length} fragment{evidence.fragments.length === 1 ? '' : 's'}
            </span>
          </div>

          <div className="overflow-x-auto">
            <table className="w-full text-left border-collapse min-w-[520px]">
              <thead>
                <tr className="bg-slate-50 border-b border-slate-200 text-[11px] font-bold uppercase tracking-wider text-slate-500">
                  <th className="py-2.5 px-3">Order</th>
                  <th className="py-2.5 px-3">Fragment Size</th>
                  <th className="py-2.5 px-3">Fragment SHA-256</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100 text-xs font-mono">
                {evidence.fragments.map((frag) => (
                  <tr key={frag.fragment_index} className="hover:bg-slate-50">
                    <td className="py-2.5 px-3 font-bold text-slate-800">
                      #{frag.fragment_index}
                    </td>
                    <td className="py-2.5 px-3 text-slate-600">
                      {formatFileSize(frag.size_bytes)}
                    </td>
                    <td className="py-2.5 px-3 text-slate-700 break-all">
                      {frag.sha256_hash}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </section>
      )}

      {/* Verification History & Chain of Custody Timeline */}
      <VerificationHistory items={verificationHistory} />
      <CustodyTimeline events={custodyEvents} />

      <CustodyTransferModal
        open={transferOpen}
        evidence={evidence}
        onClose={() => setTransferOpen(false)}
        onTransferred={() => loadDetail()}
      />

      <ConfirmationModal
        open={deleteOpen}
        title="Soft-Delete Evidence Record"
        message={`Are you sure you want to delete "${evidence.original_filename}" (${evidence.evidence_id})? This performs a soft delete — the record will be hidden while original file fragments and chain-of-custody logs are preserved.`}
        confirmLabel="Delete Evidence"
        variant="danger"
        loading={deleting}
        onConfirm={handleConfirmDelete}
        onCancel={() => !deleting && setDeleteOpen(false)}
      />
    </div>
  );
}
