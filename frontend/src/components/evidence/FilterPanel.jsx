import { RotateCcw, SlidersHorizontal } from 'lucide-react';
import { EVIDENCE_CATEGORIES, EVIDENCE_STATUSES } from '../../utils/evidenceHelpers';

export default function FilterPanel({ filters, onChange, onReset, hasActiveFilters }) {
  const update = (key) => (e) => {
    onChange({ ...filters, [key]: e.target.value });
  };

  return (
    <div className="bg-white rounded-2xl border border-slate-200 p-4 shadow-xs space-y-3">
      <div className="flex items-center justify-between gap-2">
        <div className="flex items-center gap-2 text-xs font-bold uppercase tracking-wider text-slate-600">
          <SlidersHorizontal className="w-3.5 h-3.5 text-blue-600" />
          Filters &amp; Sorting
        </div>
        {hasActiveFilters && (
          <button
            type="button"
            onClick={onReset}
            className="inline-flex items-center gap-1 text-xs font-semibold text-blue-600 hover:text-blue-700 cursor-pointer"
          >
            <RotateCcw className="w-3 h-3" />
            Reset Filters
          </button>
        )}
      </div>

      <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-6 gap-3">
        <div>
          <label className="block text-[11px] font-semibold text-slate-500 mb-1">
            Status
          </label>
          <select
            value={filters.status}
            onChange={update('status')}
            className="w-full px-3 py-2 rounded-lg border border-slate-300 bg-slate-50 text-xs font-medium text-slate-800 focus:bg-white focus:border-blue-600 focus:outline-none"
          >
            <option value="">All Statuses</option>
            {EVIDENCE_STATUSES.map((s) => (
              <option key={s.value} value={s.value}>
                {s.label}
              </option>
            ))}
          </select>
        </div>

        <div>
          <label className="block text-[11px] font-semibold text-slate-500 mb-1">
            Category
          </label>
          <select
            value={filters.category}
            onChange={update('category')}
            className="w-full px-3 py-2 rounded-lg border border-slate-300 bg-slate-50 text-xs font-medium text-slate-800 focus:bg-white focus:border-blue-600 focus:outline-none"
          >
            <option value="">All Categories</option>
            {EVIDENCE_CATEGORIES.map((c) => (
              <option key={c.value} value={c.value}>
                {c.label}
              </option>
            ))}
          </select>
        </div>

        <div>
          <label className="block text-[11px] font-semibold text-slate-500 mb-1">
            From Date
          </label>
          <input
            type="date"
            value={filters.date_from}
            onChange={update('date_from')}
            className="w-full px-3 py-2 rounded-lg border border-slate-300 bg-slate-50 text-xs font-medium text-slate-800 focus:bg-white focus:border-blue-600 focus:outline-none"
          />
        </div>

        <div>
          <label className="block text-[11px] font-semibold text-slate-500 mb-1">
            To Date
          </label>
          <input
            type="date"
            value={filters.date_to}
            onChange={update('date_to')}
            className="w-full px-3 py-2 rounded-lg border border-slate-300 bg-slate-50 text-xs font-medium text-slate-800 focus:bg-white focus:border-blue-600 focus:outline-none"
          />
        </div>

        <div>
          <label className="block text-[11px] font-semibold text-slate-500 mb-1">
            Sort By
          </label>
          <select
            value={filters.sort_by}
            onChange={update('sort_by')}
            className="w-full px-3 py-2 rounded-lg border border-slate-300 bg-slate-50 text-xs font-medium text-slate-800 focus:bg-white focus:border-blue-600 focus:outline-none"
          >
            <option value="upload_date">Upload Date</option>
            <option value="original_filename">Filename</option>
          </select>
        </div>

        <div>
          <label className="block text-[11px] font-semibold text-slate-500 mb-1">
            Order
          </label>
          <select
            value={filters.sort_order}
            onChange={update('sort_order')}
            className="w-full px-3 py-2 rounded-lg border border-slate-300 bg-slate-50 text-xs font-medium text-slate-800 focus:bg-white focus:border-blue-600 focus:outline-none"
          >
            <option value="desc">Newest / Z–A</option>
            <option value="asc">Oldest / A–Z</option>
          </select>
        </div>
      </div>
    </div>
  );
}
