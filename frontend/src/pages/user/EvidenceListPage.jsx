import { useCallback, useEffect, useMemo, useState } from 'react';
import { Link, useSearchParams } from 'react-router-dom';
import {
  AlertCircle,
  CheckCircle2,
  ChevronLeft,
  ChevronRight,
  LayoutGrid,
  List,
  Plus,
} from 'lucide-react';
import {
  deleteEvidence,
  downloadEvidenceFile,
  listEvidence,
} from '../../api/evidenceApi';
import { extractApiError } from '../../api/axiosClient';
import ConfirmationModal from '../../components/evidence/ConfirmationModal';
import EmptyState from '../../components/evidence/EmptyState';
import ErrorState from '../../components/evidence/ErrorState';
import EvidenceCard from '../../components/evidence/EvidenceCard';
import EvidenceTable from '../../components/evidence/EvidenceTable';
import FilterPanel from '../../components/evidence/FilterPanel';
import LoadingSpinner from '../../components/evidence/LoadingSpinner';
import SearchBar from '../../components/evidence/SearchBar';

const DEFAULT_FILTERS = {
  status: '',
  category: '',
  date_from: '',
  date_to: '',
  sort_by: 'upload_date',
  sort_order: 'desc',
};

export default function EvidenceListPage() {
  const [searchParams] = useSearchParams();
  const initialCategory = searchParams.get('category') || '';

  const [searchInput, setSearchInput] = useState('');
  const [debouncedSearch, setDebouncedSearch] = useState('');
  const [filters, setFilters] = useState({
    ...DEFAULT_FILTERS,
    category: initialCategory,
  });
  const [page, setPage] = useState(1);
  const [pageSize, setPageSize] = useState(10);
  const [viewMode, setViewMode] = useState('table');

  const [data, setData] = useState({ items: [], total: 0 });
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');
  const [downloadingId, setDownloadingId] = useState(null);
  const [deleteTarget, setDeleteTarget] = useState(null);
  const [deleting, setDeleting] = useState(false);
  const [toast, setToast] = useState(null);

  // Debounce search input cleanly
  useEffect(() => {
    const timer = setTimeout(() => {
      setDebouncedSearch(searchInput.trim());
      setPage(1);
    }, 300);
    return () => clearTimeout(timer);
  }, [searchInput]);

  const showToast = (type, message) => {
    setToast({ type, message });
    setTimeout(() => {
      setToast((prev) => (prev?.message === message ? null : prev));
    }, 4000);
  };

  const [refreshTick, setRefreshTick] = useState(0);

  const fetchList = useCallback(() => {
    setLoading(true);
    setError('');
    setRefreshTick((n) => n + 1);
  }, []);

  useEffect(() => {
    let active = true;
    listEvidence({
      skip: (page - 1) * pageSize,
      limit: pageSize,
      search: debouncedSearch,
      ...filters,
    })
      .then((response) => {
        if (!active) return;
        setData({ items: response.items || [], total: response.total || 0 });
        setError('');
      })
      .catch((err) => {
        if (!active) return;
        setError(extractApiError(err, 'Failed to fetch evidence records.'));
      })
      .finally(() => {
        if (!active) return;
        setLoading(false);
      });
    return () => {
      active = false;
    };
  }, [page, pageSize, debouncedSearch, filters, refreshTick]);

  const hasActiveFilters = useMemo(
    () =>
      Boolean(
        debouncedSearch ||
          filters.status ||
          filters.category ||
          filters.date_from ||
          filters.date_to ||
          filters.sort_by !== 'upload_date' ||
          filters.sort_order !== 'desc',
      ),
    [debouncedSearch, filters],
  );

  const handleFilterChange = (next) => {
    setFilters(next);
    setPage(1);
  };

  const handleReset = () => {
    setSearchInput('');
    setDebouncedSearch('');
    setFilters(DEFAULT_FILTERS);
    setPage(1);
  };

  const handleSort = (column) => {
    setFilters((prev) => ({
      ...prev,
      sort_by: column,
      sort_order: prev.sort_by === column && prev.sort_order === 'asc' ? 'desc' : 'asc',
    }));
    setPage(1);
  };

  const handleDownload = async (item) => {
    setDownloadingId(item.evidence_id);
    try {
      const savedName = await downloadEvidenceFile(item.evidence_id, item.original_filename);
      showToast('success', `Downloaded original file "${savedName}".`);
    } catch (err) {
      showToast('error', extractApiError(err, 'Failed to download evidence file.'));
    } finally {
      setDownloadingId(null);
    }
  };

  const handleConfirmDelete = async () => {
    if (!deleteTarget) return;
    setDeleting(true);
    try {
      await deleteEvidence(deleteTarget.evidence_id);
      showToast(
        'success',
        `Soft-deleted ${deleteTarget.evidence_id}. Original bytes and audit logs remain preserved.`,
      );
      setDeleteTarget(null);
      if (data.items.length === 1 && page > 1) {
        setPage((p) => p - 1);
      } else {
        fetchList();
      }
    } catch (err) {
      showToast('error', extractApiError(err, 'Failed to delete evidence record.'));
    } finally {
      setDeleting(false);
    }
  };

  const totalPages = Math.max(1, Math.ceil(data.total / pageSize));

  return (
    <div className="space-y-5">
      {/* Header */}
      <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-3">
        <div>
          <h2 className="text-xl sm:text-2xl font-bold text-slate-900">My Evidence</h2>
          <p className="text-sm text-slate-500 mt-0.5">
            {data.total} preserved record{data.total === 1 ? '' : 's'} accessible to your account
          </p>
        </div>

        <Link
          to="/user/upload"
          className="inline-flex items-center justify-center gap-2 px-4 py-2.5 rounded-xl bg-blue-600 hover:bg-blue-700 text-white text-sm font-semibold shadow-sm transition-colors"
        >
          <Plus className="w-4 h-4" />
          Upload Evidence
        </Link>
      </div>

      {/* Toast Notification */}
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

      {/* Search + View Toggle */}
      <div className="flex flex-col sm:flex-row items-stretch sm:items-center gap-3">
        <SearchBar value={searchInput} onChange={setSearchInput} className="flex-1" />
        <div className="inline-flex items-center bg-white border border-slate-300 rounded-xl p-1 self-end sm:self-auto shrink-0">
          <button
            type="button"
            onClick={() => setViewMode('table')}
            className={`inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg text-xs font-semibold transition-colors cursor-pointer ${
              viewMode === 'table'
                ? 'bg-[#0B1220] text-white'
                : 'text-slate-600 hover:bg-slate-100'
            }`}
          >
            <List className="w-3.5 h-3.5" />
            Table
          </button>
          <button
            type="button"
            onClick={() => setViewMode('grid')}
            className={`inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg text-xs font-semibold transition-colors cursor-pointer ${
              viewMode === 'grid'
                ? 'bg-[#0B1220] text-white'
                : 'text-slate-600 hover:bg-slate-100'
            }`}
          >
            <LayoutGrid className="w-3.5 h-3.5" />
            Cards
          </button>
        </div>
      </div>

      {/* Filters */}
      <FilterPanel
        filters={filters}
        onChange={handleFilterChange}
        onReset={handleReset}
        hasActiveFilters={hasActiveFilters}
      />

      {/* Content */}
      {loading ? (
        <LoadingSpinner label="Retrieving evidence records..." />
      ) : error ? (
        <ErrorState title="Could not load evidence" message={error} onRetry={fetchList} />
      ) : data.items.length === 0 ? (
        <EmptyState
          title={hasActiveFilters ? 'No matching evidence found' : 'No evidence uploaded yet'}
          description={
            hasActiveFilters
              ? 'Try clearing or adjusting your search term and filter criteria.'
              : 'Upload your first digital evidence file to start preserving records securely.'
          }
          action={
            hasActiveFilters ? (
              <button
                type="button"
                onClick={handleReset}
                className="px-4 py-2 rounded-lg bg-slate-900 hover:bg-slate-800 text-white text-xs font-semibold cursor-pointer"
              >
                Clear All Filters
              </button>
            ) : (
              <Link
                to="/user/upload"
                className="inline-flex items-center gap-2 px-4 py-2 rounded-lg bg-blue-600 hover:bg-blue-700 text-white text-xs font-semibold"
              >
                <Plus className="w-3.5 h-3.5" />
                Upload Evidence
              </Link>
            )
          }
        />
      ) : (
        <>
          {viewMode === 'table' ? (
            <EvidenceTable
              items={data.items}
              sortBy={filters.sort_by}
              sortOrder={filters.sort_order}
              onSort={handleSort}
              onDownload={handleDownload}
              onDelete={setDeleteTarget}
              downloadingId={downloadingId}
            />
          ) : (
            <div className="grid grid-cols-1 md:grid-cols-2 xl:grid-cols-3 gap-4">
              {data.items.map((item) => (
                <EvidenceCard
                  key={item.evidence_id}
                  item={item}
                  onDownload={handleDownload}
                  onDelete={setDeleteTarget}
                  downloadingId={downloadingId}
                />
              ))}
            </div>
          )}

          {/* Pagination */}
          <div className="bg-white rounded-2xl border border-slate-200 px-4 py-3 flex flex-col sm:flex-row items-center justify-between gap-3 text-xs">
            <div className="flex items-center gap-3 text-slate-600">
              <span>
                Showing{' '}
                <strong className="text-slate-900">
                  {(page - 1) * pageSize + 1}–{Math.min(page * pageSize, data.total)}
                </strong>{' '}
                of <strong className="text-slate-900">{data.total}</strong>
              </span>
              <select
                value={pageSize}
                onChange={(e) => {
                  setPageSize(Number(e.target.value));
                  setPage(1);
                }}
                aria-label="Rows per page"
                className="px-2 py-1 rounded-md border border-slate-300 bg-slate-50 font-semibold text-slate-700"
              >
                <option value={10}>10 / page</option>
                <option value={20}>20 / page</option>
                <option value={50}>50 / page</option>
              </select>
            </div>

            <div className="flex items-center gap-2">
              <button
                type="button"
                disabled={page <= 1}
                onClick={() => setPage((p) => p - 1)}
                className="inline-flex items-center gap-1 px-3 py-1.5 rounded-lg border border-slate-300 bg-white hover:bg-slate-50 font-semibold text-slate-700 disabled:opacity-40 cursor-pointer disabled:cursor-not-allowed"
              >
                <ChevronLeft className="w-3.5 h-3.5" />
                Previous
              </button>
              <span className="px-2 font-semibold text-slate-700 tabular-nums">
                Page {page} / {totalPages}
              </span>
              <button
                type="button"
                disabled={page >= totalPages}
                onClick={() => setPage((p) => p + 1)}
                className="inline-flex items-center gap-1 px-3 py-1.5 rounded-lg border border-slate-300 bg-white hover:bg-slate-50 font-semibold text-slate-700 disabled:opacity-40 cursor-pointer disabled:cursor-not-allowed"
              >
                Next
                <ChevronRight className="w-3.5 h-3.5" />
              </button>
            </div>
          </div>
        </>
      )}

      {/* Soft Delete Confirmation Modal */}
      <ConfirmationModal
        open={Boolean(deleteTarget)}
        title="Soft-Delete Evidence Record"
        message={
          deleteTarget
            ? `Are you sure you want to delete "${deleteTarget.original_filename}" (${deleteTarget.evidence_id})? This performs a soft delete — the record will be hidden from your active list while the preserved file and chain-of-custody audit trail remain securely retained.`
            : ''
        }
        confirmLabel="Delete Evidence"
        variant="danger"
        loading={deleting}
        onConfirm={handleConfirmDelete}
        onCancel={() => !deleting && setDeleteTarget(null)}
      />
    </div>
  );
}
