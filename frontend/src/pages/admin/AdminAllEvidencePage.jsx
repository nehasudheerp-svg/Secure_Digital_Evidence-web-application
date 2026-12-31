import { useEffect, useState } from 'react';
import { Link } from 'react-router-dom';
import {
  AlertCircle,
  AlertTriangle,
  Blocks,
  Check,
  CheckCircle2,
  ChevronLeft,
  ChevronRight,
  Copy,
  Download,
  Eye,
  FileDown,
  FolderKanban,
  Loader2,
  RefreshCw,
  Search,
  ShieldCheck,
  Trash2,
} from 'lucide-react';
import { extractApiError } from '../../api/axiosClient';
import {
  deleteEvidence,
  downloadEvidenceFile,
  getDashboardStats,
  listEvidence,
} from '../../api/evidenceApi';
import { fetchEvidenceReportPdf, triggerBlobDownload } from '../../api/reportsApi';
import ConfirmationModal from '../../components/evidence/ConfirmationModal';
import StatusBadge from '../../components/evidence/StatusBadge';
import {
  formatCategoryLabel,
  formatDateTime,
  formatFileSize,
  truncateHash,
} from '../../utils/evidenceHelpers';

const PAGE_SIZE = 10;

const SCOPE_TABS = [
  { id: 'active', label: 'Active Evidence' },
  { id: 'all', label: 'Include Soft-Deleted' },
  { id: 'deleted', label: 'Soft-Deleted Only' },
];

export default function AdminAllEvidencePage() {
  const [scope, setScope] = useState('active'); // 'active' | 'all' | 'deleted'
  const [stats, setStats] = useState(null);
  const [items, setItems] = useState([]);
  const [total, setTotal] = useState(0);
  const [page, setPage] = useState(0);

  const [searchInput, setSearchInput] = useState('');
  const [appliedSearch, setAppliedSearch] = useState('');
  const [statusFilter, setStatusFilter] = useState('');
  const [categoryFilter, setCategoryFilter] = useState('');
  const [sortBy, setSortBy] = useState('upload_date');
  const [sortOrder, setSortOrder] = useState('desc');
  const [dateFrom, setDateFrom] = useState('');
  const [dateTo, setDateTo] = useState('');

  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');
  const [toast, setToast] = useState('');
  const [refreshTick, setRefreshTick] = useState(0);

  const [copiedId, setCopiedId] = useState('');
  const [busyDownloadId, setBusyDownloadId] = useState('');
  const [busyPdfId, setBusyPdfId] = useState('');
  const [deleteTarget, setDeleteTarget] = useState(null);
  const [deleting, setDeleting] = useState(false);

  useEffect(() => {
    let active = true;
    const params = {
      skip: page * PAGE_SIZE,
      limit: PAGE_SIZE,
      sort_by: sortBy,
      sort_order: sortOrder,
    };
    if (scope === 'all') params.include_deleted = true;
    if (scope === 'deleted') params.deleted_only = true;
    if (appliedSearch) params.search = appliedSearch;
    if (statusFilter) params.status = statusFilter;
    if (categoryFilter) params.category = categoryFilter;
    if (dateFrom) params.date_from = dateFrom;
    if (dateTo) params.date_to = dateTo;

    Promise.all([getDashboardStats(), listEvidence(params)])
      .then(([dashData, listData]) => {
        if (!active) return;
        setStats(dashData);
        setItems(listData.items || []);
        setTotal(listData.total || 0);
        setError('');
      })
      .catch((err) => {
        if (!active) return;
        setError(extractApiError(err, 'Failed to load system-wide evidence records.'));
      })
      .finally(() => {
        if (active) setLoading(false);
      });

    return () => {
      active = false;
    };
  }, [scope, page, appliedSearch, statusFilter, categoryFilter, sortBy, sortOrder, dateFrom, dateTo, refreshTick]);

  const showToast = (msg) => {
    setToast(msg);
    setTimeout(() => setToast(''), 3500);
  };

  const handleCopyHash = async (hash, id) => {
    try {
      await navigator.clipboard.writeText(hash);
      setCopiedId(id);
      setTimeout(() => setCopiedId(''), 1600);
    } catch {
      // ignore
    }
  };

  const handleSearchSubmit = (e) => {
    e.preventDefault();
    setPage(0);
    setAppliedSearch(searchInput.trim());
  };

  const handleResetFilters = () => {
    setSearchInput('');
    setAppliedSearch('');
    setStatusFilter('');
    setCategoryFilter('');
    setDateFrom('');
    setDateTo('');
    setSortBy('upload_date');
    setSortOrder('desc');
    setPage(0);
  };

  const handleDownloadOriginal = async (item) => {
    setBusyDownloadId(item.evidence_id);
    setError('');
    try {
      const savedName = await downloadEvidenceFile(item.evidence_id, item.original_filename);
      showToast(`Downloaded ${savedName}`);
    } catch (err) {
      setError(extractApiError(err, 'Failed to download evidence file.'));
    } finally {
      setBusyDownloadId('');
    }
  };

  const handleDownloadPdf = async (item) => {
    setBusyPdfId(item.evidence_id);
    setError('');
    try {
      const { blob, filename } = await fetchEvidenceReportPdf(item.evidence_id);
      triggerBlobDownload(blob, filename);
      showToast(`Exported PDF report ${filename}`);
    } catch (err) {
      setError(extractApiError(err, 'Failed to generate PDF report.'));
    } finally {
      setBusyPdfId('');
    }
  };

  const handleConfirmDelete = async () => {
    if (!deleteTarget) return;
    setDeleting(true);
    setError('');
    try {
      await deleteEvidence(deleteTarget.evidence_id);
      showToast(`Soft-deleted ${deleteTarget.evidence_id}. Retained for auditability.`);
      setDeleteTarget(null);
      setRefreshTick((t) => t + 1);
    } catch (err) {
      setError(extractApiError(err, 'Failed to soft-delete evidence.'));
      setDeleteTarget(null);
    } finally {
      setDeleting(false);
    }
  };

  const totalPages = Math.max(1, Math.ceil(total / PAGE_SIZE));

  return (
    <div className="space-y-6">
      {/* Header */}
      <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-4">
        <div>
          <div className="inline-flex items-center gap-2 rounded-full bg-blue-50 border border-blue-200 px-3 py-1 text-xs font-semibold text-blue-700 mb-2">
            <FolderKanban className="w-3.5 h-3.5" />
            Administrator Oversight
          </div>
          <h1 className="text-2xl font-bold text-slate-900">All Digital Evidence</h1>
          <p className="text-sm text-slate-500 mt-1">
            System-wide repository across every investigator and case, including soft-deleted
            records preserved for forensic auditability.
          </p>
        </div>
        <button
          type="button"
          onClick={() => setRefreshTick((t) => t + 1)}
          className="inline-flex items-center gap-1.5 rounded-xl border border-slate-200 bg-white hover:bg-slate-50 px-3.5 py-2.5 text-xs font-semibold text-slate-700 self-start cursor-pointer"
        >
          <RefreshCw className="w-3.5 h-3.5" />
          Refresh
        </button>
      </div>

      {toast && (
        <div className="rounded-xl bg-emerald-50 border border-emerald-200 px-4 py-3 flex items-center gap-2 text-sm text-emerald-800">
          <CheckCircle2 className="w-4 h-4 shrink-0 text-emerald-600" />
          <span>{toast}</span>
        </div>
      )}

      {error && (
        <div className="rounded-xl bg-red-50 border border-red-200 px-4 py-3 flex items-center gap-2 text-sm text-red-700">
          <AlertCircle className="w-4 h-4 shrink-0" />
          <span>{error}</span>
        </div>
      )}

      {/* KPI Strip */}
      <div className="grid grid-cols-2 lg:grid-cols-5 gap-3">
        {[
          { label: 'Active Total', value: stats?.total_evidence ?? '—', icon: FolderKanban, color: 'text-slate-900', bg: 'bg-white' },
          { label: 'Verified', value: stats?.verified_evidence ?? '—', icon: ShieldCheck, color: 'text-emerald-700', bg: 'bg-emerald-50/50 border-emerald-200' },
          { label: 'Pending Chain', value: stats?.pending_blockchain ?? '—', icon: Blocks, color: 'text-amber-700', bg: 'bg-amber-50/50 border-amber-200' },
          { label: 'Tampered', value: stats?.tampered_evidence ?? '—', icon: AlertTriangle, color: 'text-red-700', bg: 'bg-red-50/50 border-red-200' },
          { label: 'Soft-Deleted', value: stats?.deleted_evidence ?? '—', icon: Trash2, color: 'text-slate-600', bg: 'bg-slate-100/80 border-slate-300' },
        ].map(({ label, value, icon: Icon, color, bg }) => (
          <div key={label} className={`rounded-2xl border border-slate-200 p-4 ${bg}`}>
            <div className="flex items-center justify-between">
              <span className="text-[11px] font-semibold uppercase tracking-wide text-slate-500">
                {label}
              </span>
              <Icon className={`w-4 h-4 ${color}`} />
            </div>
            <p className={`mt-2 text-2xl font-bold ${color}`}>{value}</p>
          </div>
        ))}
      </div>

      {/* Scope Tabs */}
      <div className="inline-flex flex-wrap rounded-xl bg-slate-100 p-1 border border-slate-200">
        {SCOPE_TABS.map((tab) => (
          <button
            key={tab.id}
            type="button"
            onClick={() => {
              setScope(tab.id);
              setPage(0);
            }}
            className={`px-4 py-2 rounded-lg text-xs font-semibold transition cursor-pointer ${
              scope === tab.id
                ? 'bg-slate-900 text-white shadow-sm'
                : 'text-slate-600 hover:text-slate-900'
            }`}
          >
            {tab.label}
          </button>
        ))}
      </div>

      {/* Search & Filters */}
      <div className="rounded-2xl bg-white border border-slate-200 shadow-sm p-4 space-y-3">
        <form onSubmit={handleSearchSubmit} className="flex flex-col md:flex-row gap-3">
          <div className="relative flex-1">
            <Search className="w-4 h-4 text-slate-400 absolute left-3.5 top-1/2 -translate-y-1/2" />
            <input
              type="text"
              value={searchInput}
              onChange={(e) => setSearchInput(e.target.value)}
              placeholder="Search by Evidence ID, filename, or case number..."
              className="w-full rounded-xl border border-slate-300 pl-10 pr-4 py-2 text-sm focus:outline-none focus:ring-2 focus:ring-blue-500"
            />
          </div>
          <button
            type="submit"
            className="rounded-xl bg-slate-900 hover:bg-slate-800 text-white text-sm font-semibold px-5 py-2 cursor-pointer"
          >
            Search
          </button>
          <button
            type="button"
            onClick={handleResetFilters}
            className="rounded-xl border border-slate-300 bg-white hover:bg-slate-50 text-slate-700 text-sm font-semibold px-4 py-2 cursor-pointer"
          >
            Reset
          </button>
        </form>

        <div className="grid grid-cols-2 lg:grid-cols-5 gap-3">
          <select
            value={statusFilter}
            onChange={(e) => {
              setPage(0);
              setStatusFilter(e.target.value);
            }}
            className="rounded-xl border border-slate-300 bg-white px-3 py-2 text-xs font-medium text-slate-700 focus:outline-none focus:ring-2 focus:ring-blue-500"
          >
            <option value="">All Statuses</option>
            <option value="UPLOADED">UPLOADED</option>
            <option value="REGISTERED">REGISTERED</option>
            <option value="VERIFIED">VERIFIED</option>
            <option value="TAMPERED">TAMPERED</option>
            <option value="DELETED">DELETED</option>
          </select>

          <select
            value={categoryFilter}
            onChange={(e) => {
              setPage(0);
              setCategoryFilter(e.target.value);
            }}
            className="rounded-xl border border-slate-300 bg-white px-3 py-2 text-xs font-medium text-slate-700 focus:outline-none focus:ring-2 focus:ring-blue-500"
          >
            <option value="">All Categories</option>
            <option value="image">Image</option>
            <option value="document">Document</option>
            <option value="audio">Audio</option>
            <option value="video">Video</option>
            <option value="other">Other</option>
          </select>

          <input
            type="date"
            value={dateFrom}
            onChange={(e) => {
              setPage(0);
              setDateFrom(e.target.value);
            }}
            className="rounded-xl border border-slate-300 bg-white px-3 py-2 text-xs text-slate-700 focus:outline-none focus:ring-2 focus:ring-blue-500"
            title="Uploaded from"
          />

          <input
            type="date"
            value={dateTo}
            onChange={(e) => {
              setPage(0);
              setDateTo(e.target.value);
            }}
            className="rounded-xl border border-slate-300 bg-white px-3 py-2 text-xs text-slate-700 focus:outline-none focus:ring-2 focus:ring-blue-500"
            title="Uploaded to"
          />

          <select
            value={`${sortBy}:${sortOrder}`}
            onChange={(e) => {
              const [col, ord] = e.target.value.split(':');
              setSortBy(col);
              setSortOrder(ord);
              setPage(0);
            }}
            className="rounded-xl border border-slate-300 bg-white px-3 py-2 text-xs font-medium text-slate-700 focus:outline-none focus:ring-2 focus:ring-blue-500"
          >
            <option value="upload_date:desc">Newest First</option>
            <option value="upload_date:asc">Oldest First</option>
            <option value="original_filename:asc">Filename A–Z</option>
            <option value="original_filename:desc">Filename Z–A</option>
          </select>
        </div>
      </div>

      {/* Evidence Table */}
      <div className="rounded-2xl bg-white border border-slate-200 shadow-sm overflow-hidden">
        {loading ? (
          <div className="p-10 flex items-center justify-center gap-2 text-sm text-slate-500">
            <Loader2 className="w-4 h-4 animate-spin text-blue-600" />
            Loading evidence records...
          </div>
        ) : items.length === 0 ? (
          <div className="p-10 text-center text-sm text-slate-500">
            No evidence records match the current scope and filters.
          </div>
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full text-left text-xs">
              <thead className="bg-slate-50 text-slate-500 uppercase tracking-wide text-[11px] border-b border-slate-200">
                <tr>
                  <th className="px-5 py-3 font-semibold">Evidence &amp; Case</th>
                  <th className="px-4 py-3 font-semibold">Owner / Custodian</th>
                  <th className="px-4 py-3 font-semibold">Type &amp; Size</th>
                  <th className="px-4 py-3 font-semibold">SHA-256</th>
                  <th className="px-4 py-3 font-semibold">Status</th>
                  <th className="px-4 py-3 font-semibold">Uploaded</th>
                  <th className="px-5 py-3 font-semibold text-right">Actions</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100">
                {items.map((item) => {
                  const isDeleted = Boolean(item.is_deleted);
                  return (
                    <tr
                      key={item.evidence_id}
                      className={`transition ${
                        isDeleted ? 'bg-slate-50/90 text-slate-500' : 'hover:bg-slate-50/70'
                      }`}
                    >
                      <td className="px-5 py-3.5 max-w-[260px]">
                        <Link
                          to={`/admin/evidence/${encodeURIComponent(item.evidence_id)}`}
                          className="font-mono font-bold text-blue-700 hover:underline text-[11px]"
                        >
                          {item.evidence_id}
                        </Link>
                        <p className="font-semibold text-slate-900 truncate mt-0.5">
                          {item.original_filename}
                        </p>
                        {(item.case_id || item.case_number) && (
                          <p className="text-[11px] text-slate-500 truncate mt-0.5">
                            Case: {item.case_id || item.case_number}
                          </p>
                        )}
                      </td>
                      <td className="px-4 py-3.5 whitespace-nowrap">
                        <p className="text-slate-700">
                          <span className="text-slate-400">Up:</span>{' '}
                          <span className="font-medium">
                            @{item.uploader_username || `id-${item.uploader_id}`}
                          </span>
                        </p>
                        <p className="text-slate-600 mt-0.5">
                          <span className="text-slate-400">Cust:</span>{' '}
                          <span className="font-medium">
                            @{item.current_custodian_username || `id-${item.current_custodian_id ?? item.uploader_id}`}
                          </span>
                        </p>
                      </td>
                      <td className="px-4 py-3.5 whitespace-nowrap">
                        <span className="font-semibold text-slate-700">
                          {formatCategoryLabel(item.category)}
                        </span>
                        <p className="text-[11px] text-slate-500 mt-0.5">
                          {formatFileSize(item.file_size)}
                          {item.is_fragmented ? ` · ${item.fragment_count} frag` : ''}
                        </p>
                      </td>
                      <td className="px-4 py-3.5 whitespace-nowrap">
                        <div className="inline-flex items-center gap-1.5 font-mono text-[11px] text-slate-600 bg-slate-100 rounded-lg px-2 py-1">
                          <span>{truncateHash(item.sha256_hash, 8, 6)}</span>
                          <button
                            type="button"
                            onClick={() => handleCopyHash(item.sha256_hash, item.evidence_id)}
                            className="text-slate-400 hover:text-slate-800 cursor-pointer"
                            title="Copy SHA-256"
                          >
                            {copiedId === item.evidence_id ? (
                              <Check className="w-3 h-3 text-emerald-600" />
                            ) : (
                              <Copy className="w-3 h-3" />
                            )}
                          </button>
                        </div>
                      </td>
                      <td className="px-4 py-3.5 whitespace-nowrap">
                        <StatusBadge status={isDeleted ? 'DELETED' : item.status} />
                      </td>
                      <td className="px-4 py-3.5 whitespace-nowrap text-slate-500">
                        <p>{formatDateTime(item.upload_date)}</p>
                        {isDeleted && item.deleted_at && (
                          <p className="text-[10px] text-red-600 mt-0.5">
                            Del: {formatDateTime(item.deleted_at)}
                          </p>
                        )}
                      </td>
                      <td className="px-5 py-3.5 whitespace-nowrap">
                        <div className="flex items-center justify-end gap-1">
                          <Link
                            to={`/admin/evidence/${encodeURIComponent(item.evidence_id)}`}
                            className="inline-flex items-center gap-1 rounded-lg border border-slate-200 hover:bg-slate-100 px-2.5 py-1.5 text-[11px] font-semibold text-slate-700"
                            title="Inspect details"
                          >
                            <Eye className="w-3 h-3" />
                            Inspect
                          </Link>
                          <button
                            type="button"
                            disabled={busyPdfId === item.evidence_id}
                            onClick={() => handleDownloadPdf(item)}
                            className="p-1.5 rounded-lg border border-slate-200 hover:bg-blue-50 text-blue-700 disabled:opacity-50 cursor-pointer"
                            title="Export PDF report"
                          >
                            {busyPdfId === item.evidence_id ? (
                              <Loader2 className="w-3.5 h-3.5 animate-spin" />
                            ) : (
                              <FileDown className="w-3.5 h-3.5" />
                            )}
                          </button>
                          {!isDeleted && (
                            <>
                              <button
                                type="button"
                                disabled={busyDownloadId === item.evidence_id}
                                onClick={() => handleDownloadOriginal(item)}
                                className="p-1.5 rounded-lg border border-slate-200 hover:bg-slate-100 text-slate-700 disabled:opacity-50 cursor-pointer"
                                title="Download original file"
                              >
                                {busyDownloadId === item.evidence_id ? (
                                  <Loader2 className="w-3.5 h-3.5 animate-spin" />
                                ) : (
                                  <Download className="w-3.5 h-3.5" />
                                )}
                              </button>
                              <button
                                type="button"
                                onClick={() => setDeleteTarget(item)}
                                className="p-1.5 rounded-lg border border-red-200 bg-red-50 hover:bg-red-100 text-red-700 cursor-pointer"
                                title="Soft delete"
                              >
                                <Trash2 className="w-3.5 h-3.5" />
                              </button>
                            </>
                          )}
                        </div>
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        )}

        {/* Pagination */}
        {total > PAGE_SIZE && (
          <div className="px-5 py-3 border-t border-slate-200 bg-slate-50/70 flex items-center justify-between text-xs text-slate-600">
            <span>
              Showing <strong>{page * PAGE_SIZE + 1}</strong>–
              <strong>{Math.min((page + 1) * PAGE_SIZE, total)}</strong> of <strong>{total}</strong>{' '}
              record(s)
            </span>
            <div className="flex items-center gap-2">
              <button
                type="button"
                disabled={page === 0}
                onClick={() => setPage((p) => Math.max(0, p - 1))}
                className="inline-flex items-center gap-1 rounded-lg border border-slate-200 bg-white px-2.5 py-1.5 font-semibold disabled:opacity-40 cursor-pointer disabled:cursor-not-allowed"
              >
                <ChevronLeft className="w-3.5 h-3.5" /> Prev
              </button>
              <span className="font-mono">
                {page + 1} / {totalPages}
              </span>
              <button
                type="button"
                disabled={page + 1 >= totalPages}
                onClick={() => setPage((p) => p + 1)}
                className="inline-flex items-center gap-1 rounded-lg border border-slate-200 bg-white px-2.5 py-1.5 font-semibold disabled:opacity-40 cursor-pointer disabled:cursor-not-allowed"
              >
                Next <ChevronRight className="w-3.5 h-3.5" />
              </button>
            </div>
          </div>
        )}
      </div>

      <ConfirmationModal
        isOpen={Boolean(deleteTarget)}
        title="Soft-Delete Evidence Record"
        message={
          deleteTarget
            ? `Soft-delete '${deleteTarget.original_filename}' (${deleteTarget.evidence_id})? The record will be hidden from standard investigator views, while its hash, blockchain registration, and audit trail remain permanently preserved.`
            : ''
        }
        confirmLabel="Soft Delete"
        variant="danger"
        loading={deleting}
        onConfirm={handleConfirmDelete}
        onCancel={() => !deleting && setDeleteTarget(null)}
      />
    </div>
  );
}
