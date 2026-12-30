import { useState } from 'react';
import {
  ChevronDown,
  ChevronLeft,
  ChevronRight,
  ChevronUp,
  History,
  Loader2,
} from 'lucide-react';
import StatusBadge from '../evidence/StatusBadge';
import EmptyState from '../evidence/EmptyState';
import { formatDateTime, truncateHash } from '../../utils/evidenceHelpers';

export default function VerificationHistory({
  items = [],
  title = 'Verification History',
  loading = false,
  pagination = null,
  defaultPageSize = 5,
}) {
  const [expandedId, setExpandedId] = useState(null);
  const [localPage, setLocalPage] = useState(1);
  const [localPageSize, setLocalPageSize] = useState(defaultPageSize);

  const isServerPaginated = Boolean(pagination);
  const pageSize = isServerPaginated ? pagination.pageSize : localPageSize;
  const total = isServerPaginated ? pagination.total : items.length;
  const totalPages = Math.max(1, Math.ceil(total / pageSize));
  const rawPage = isServerPaginated ? pagination.page : localPage;
  const currentPage = Math.min(Math.max(1, rawPage), totalPages);

  const visibleItems = isServerPaginated
    ? items
    : items.slice((currentPage - 1) * pageSize, currentPage * pageSize);

  const startIndex = total === 0 ? 0 : (currentPage - 1) * pageSize + 1;
  const endIndex = Math.min(currentPage * pageSize, total);

  const goToPage = (nextPage) => {
    const clamped = Math.min(Math.max(1, nextPage), totalPages);
    setExpandedId(null);
    if (isServerPaginated) {
      pagination.onPageChange?.(clamped);
    } else {
      setLocalPage(clamped);
    }
  };

  const changePageSize = (nextSize) => {
    setExpandedId(null);
    if (isServerPaginated) {
      pagination.onPageSizeChange?.(nextSize);
    } else {
      setLocalPageSize(nextSize);
      setLocalPage(1);
    }
  };

  return (
    <div className="bg-white rounded-2xl border border-slate-200 p-5 sm:p-6 shadow-xs space-y-4">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <div>
          <h3 className="text-sm font-bold text-slate-900 flex items-center gap-2">
            <History className="w-4 h-4 text-blue-600" />
            {title}
          </h3>
          <p className="text-xs text-slate-500 mt-0.5">
            Actual recorded verification attempts from the database (newest first)
          </p>
        </div>
        <span className="px-2.5 py-1 rounded-full bg-slate-100 border border-slate-200 text-xs font-semibold text-slate-700 tabular-nums">
          {total} record{total === 1 ? '' : 's'}
        </span>
      </div>

      {loading ? (
        <div className="py-10 flex items-center justify-center gap-2 text-sm text-slate-500">
          <Loader2 className="w-4 h-4 animate-spin text-blue-600" />
          Loading verification history...
        </div>
      ) : total === 0 ? (
        <EmptyState
          icon={History}
          title="No verification attempts yet"
          description="Run a verification against the preserved original or an uploaded copy to see results here."
        />
      ) : (
        <>
          <div className="overflow-x-auto">
            <table className="w-full text-left border-collapse min-w-[740px]">
              <thead>
                <tr className="bg-slate-50 border-b border-slate-200 text-[11px] font-bold uppercase tracking-wider text-slate-500">
                  <th className="py-2.5 px-3">Date</th>
                  <th className="py-2.5 px-3">Investigator</th>
                  <th className="py-2.5 px-3">Type</th>
                  <th className="py-2.5 px-3">Submitted Hash</th>
                  <th className="py-2.5 px-3">Registered Hash</th>
                  <th className="py-2.5 px-3">Result</th>
                  <th className="py-2.5 px-3 text-right">Details</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100 text-xs">
                {visibleItems.map((row) => {
                  const isOpen = expandedId === row.id;
                  const investigator =
                    row.verified_by_full_name ||
                    (row.verified_by_username
                      ? `@${row.verified_by_username}`
                      : `User #${row.verified_by_id}`);
                  return (
                    <tr key={row.id} className="hover:bg-slate-50/80 align-top">
                      <td className="py-3 px-3 text-slate-600 whitespace-nowrap">
                        {formatDateTime(row.verified_at)}
                      </td>
                      <td className="py-3 px-3 font-medium text-slate-800 whitespace-nowrap">
                        {investigator}
                      </td>
                      <td className="py-3 px-3">
                        <span className="px-2 py-0.5 rounded bg-slate-100 border border-slate-200 text-[10px] font-semibold text-slate-700 whitespace-nowrap">
                          {row.verification_type === 'STORED_ORIGINAL'
                            ? 'Stored Original'
                            : 'Uploaded Copy'}
                        </span>
                      </td>
                      <td
                        className="py-3 px-3 font-mono text-slate-600"
                        title={row.submitted_hash || ''}
                      >
                        {truncateHash(row.submitted_hash, 8, 6)}
                      </td>
                      <td
                        className="py-3 px-3 font-mono text-slate-600"
                        title={row.blockchain_hash || ''}
                      >
                        {truncateHash(row.blockchain_hash, 8, 6)}
                      </td>
                      <td className="py-3 px-3">
                        <StatusBadge status={row.result} />
                      </td>
                      <td className="py-3 px-3 text-right">
                        <button
                          type="button"
                          onClick={() => setExpandedId(isOpen ? null : row.id)}
                          className="inline-flex items-center gap-1 text-blue-600 hover:text-blue-700 font-semibold cursor-pointer"
                        >
                          {isOpen ? 'Hide' : 'Inspect'}
                          {isOpen ? (
                            <ChevronUp className="w-3.5 h-3.5" />
                          ) : (
                            <ChevronDown className="w-3.5 h-3.5" />
                          )}
                        </button>
                        {isOpen && (
                          <div className="mt-2 p-3 rounded-lg bg-slate-950 text-slate-200 text-left space-y-1.5 text-[11px] min-w-[260px]">
                            <p className="text-slate-300 font-sans">
                              {row.details || 'No details recorded.'}
                            </p>
                            {row.submitted_filename && (
                              <p className="font-mono break-all">
                                <span className="text-amber-300">Filename:</span>{' '}
                                {row.submitted_filename}
                              </p>
                            )}
                            <p className="font-mono break-all">
                              <span className="text-blue-400">Submitted:</span>{' '}
                              {row.submitted_hash || '—'}
                            </p>
                            <p className="font-mono break-all">
                              <span className="text-cyan-400">Blockchain:</span>{' '}
                              {row.blockchain_hash || '—'}
                            </p>
                            {row.blockchain_tx_hash && (
                              <p className="font-mono break-all">
                                <span className="text-emerald-400">Block Hash:</span>{' '}
                                {row.blockchain_tx_hash}
                              </p>
                            )}
                          </div>
                        )}
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>

          {/* Pagination Controls */}
          <div className="pt-4 border-t border-slate-100 flex flex-col sm:flex-row items-center justify-between gap-3 text-xs">
            <div className="flex items-center gap-3 text-slate-600">
              <span>
                Showing{' '}
                <strong className="text-slate-900 tabular-nums">
                  {startIndex}–{endIndex}
                </strong>{' '}
                of <strong className="text-slate-900 tabular-nums">{total}</strong>
              </span>
              <select
                value={pageSize}
                onChange={(e) => changePageSize(Number(e.target.value))}
                aria-label="History rows per page"
                className="px-2 py-1 rounded-md border border-slate-300 bg-slate-50 font-semibold text-slate-700 focus:border-blue-600 focus:outline-none"
              >
                <option value={5}>5 / page</option>
                <option value={10}>10 / page</option>
                <option value={20}>20 / page</option>
                <option value={50}>50 / page</option>
              </select>
            </div>

            <div className="flex items-center gap-2">
              <button
                type="button"
                disabled={currentPage <= 1}
                onClick={() => goToPage(currentPage - 1)}
                className="inline-flex items-center gap-1 px-3 py-1.5 rounded-lg border border-slate-300 bg-white hover:bg-slate-50 font-semibold text-slate-700 disabled:opacity-40 cursor-pointer disabled:cursor-not-allowed"
              >
                <ChevronLeft className="w-3.5 h-3.5" />
                Previous
              </button>
              <span className="px-2 font-semibold text-slate-700 tabular-nums">
                Page {currentPage} / {totalPages}
              </span>
              <button
                type="button"
                disabled={currentPage >= totalPages}
                onClick={() => goToPage(currentPage + 1)}
                className="inline-flex items-center gap-1 px-3 py-1.5 rounded-lg border border-slate-300 bg-white hover:bg-slate-50 font-semibold text-slate-700 disabled:opacity-40 cursor-pointer disabled:cursor-not-allowed"
              >
                Next
                <ChevronRight className="w-3.5 h-3.5" />
              </button>
            </div>
          </div>
        </>
      )}
    </div>
  );
}
