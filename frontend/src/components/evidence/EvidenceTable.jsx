import { useState } from 'react';
import { Link } from 'react-router-dom';
import {
  ArrowDown,
  ArrowUp,
  Check,
  Copy,
  Download,
  Eye,
  Trash2,
} from 'lucide-react';
import StatusBadge from './StatusBadge';
import {
  formatCategoryLabel,
  formatDateTime,
  formatFileSize,
  truncateHash,
} from '../../utils/evidenceHelpers';

export default function EvidenceTable({
  items,
  sortBy,
  sortOrder,
  onSort,
  onDownload,
  onDelete,
  downloadingId,
}) {
  const [copiedId, setCopiedId] = useState(null);

  const handleCopyHash = async (evdId, hash) => {
    try {
      await navigator.clipboard.writeText(hash);
      setCopiedId(evdId);
      setTimeout(() => setCopiedId((prev) => (prev === evdId ? null : prev)), 1500);
    } catch {
      // clipboard permission denied safely ignored
    }
  };

  const renderSortIcon = (column) => {
    if (sortBy !== column) return null;
    return sortOrder === 'asc' ? (
      <ArrowUp className="w-3.5 h-3.5 text-blue-600" />
    ) : (
      <ArrowDown className="w-3.5 h-3.5 text-blue-600" />
    );
  };

  return (
    <div className="bg-white rounded-2xl border border-slate-200 overflow-hidden shadow-xs">
      <div className="overflow-x-auto">
        <table className="w-full text-left border-collapse min-w-[820px]">
          <thead>
            <tr className="bg-slate-50 border-b border-slate-200 text-[11px] font-bold uppercase tracking-wider text-slate-500">
              <th className="py-3.5 px-4">Evidence ID</th>
              <th className="py-3.5 px-4">
                <button
                  type="button"
                  onClick={() => onSort?.('original_filename')}
                  className="inline-flex items-center gap-1 hover:text-blue-600 cursor-pointer uppercase"
                >
                  Filename
                  {renderSortIcon('original_filename')}
                </button>
              </th>
              <th className="py-3.5 px-4">Category</th>
              <th className="py-3.5 px-4">Size</th>
              <th className="py-3.5 px-4">SHA-256 Hash</th>
              <th className="py-3.5 px-4">Status</th>
              <th className="py-3.5 px-4">
                <button
                  type="button"
                  onClick={() => onSort?.('upload_date')}
                  className="inline-flex items-center gap-1 hover:text-blue-600 cursor-pointer uppercase"
                >
                  Uploaded
                  {renderSortIcon('upload_date')}
                </button>
              </th>
              <th className="py-3.5 px-4 text-right">Actions</th>
            </tr>
          </thead>

          <tbody className="divide-y divide-slate-100 text-sm">
            {items.map((item) => {
              const isDownloading = downloadingId === item.evidence_id;
              return (
                <tr key={item.evidence_id} className="hover:bg-blue-50/35 transition-colors">
                  <td className="py-3.5 px-4 font-mono text-xs font-semibold text-slate-700 whitespace-nowrap">
                    <Link
                      to={`/user/evidence/${encodeURIComponent(item.evidence_id)}`}
                      className="hover:text-blue-600"
                    >
                      {item.evidence_id}
                    </Link>
                  </td>
                  <td className="py-3.5 px-4 max-w-[230px]">
                    <Link
                      to={`/user/evidence/${encodeURIComponent(item.evidence_id)}`}
                      className="block font-semibold text-slate-900 hover:text-blue-600 truncate"
                      title={item.original_filename}
                    >
                      {item.original_filename}
                    </Link>
                    {item.case_number && (
                      <span className="block text-[11px] text-slate-500 truncate">
                        Case: {item.case_number}
                      </span>
                    )}
                  </td>
                  <td className="py-3.5 px-4">
                    <span className="px-2 py-0.5 rounded-md bg-slate-100 border border-slate-200 text-[11px] font-semibold text-slate-700 whitespace-nowrap">
                      {formatCategoryLabel(item.category)}
                    </span>
                  </td>
                  <td className="py-3.5 px-4 text-xs text-slate-600 whitespace-nowrap">
                    {formatFileSize(item.file_size)}
                  </td>
                  <td className="py-3.5 px-4">
                    <div className="inline-flex items-center gap-1.5 font-mono text-xs text-slate-600 bg-slate-50 border border-slate-200 rounded-md px-2 py-1">
                      <span title={item.sha256_hash}>
                        {truncateHash(item.sha256_hash, 8, 6)}
                      </span>
                      <button
                        type="button"
                        onClick={() => handleCopyHash(item.evidence_id, item.sha256_hash)}
                        title="Copy full SHA-256 hash"
                        className="text-slate-400 hover:text-blue-600 cursor-pointer"
                      >
                        {copiedId === item.evidence_id ? (
                          <Check className="w-3.5 h-3.5 text-emerald-600" />
                        ) : (
                          <Copy className="w-3.5 h-3.5" />
                        )}
                      </button>
                    </div>
                  </td>
                  <td className="py-3.5 px-4">
                    <StatusBadge status={item.status} />
                  </td>
                  <td className="py-3.5 px-4 text-xs text-slate-500 whitespace-nowrap">
                    {formatDateTime(item.upload_date)}
                  </td>
                  <td className="py-3.5 px-4">
                    <div className="flex items-center justify-end gap-1">
                      <Link
                        to={`/user/evidence/${encodeURIComponent(item.evidence_id)}`}
                        title="View details"
                        className="p-1.5 rounded-lg text-slate-600 hover:bg-blue-50 hover:text-blue-700 transition-colors"
                      >
                        <Eye className="w-4 h-4" />
                      </Link>
                      <button
                        type="button"
                        disabled={isDownloading}
                        onClick={() => onDownload?.(item)}
                        title="Download original evidence"
                        className="p-1.5 rounded-lg text-slate-600 hover:bg-slate-100 hover:text-slate-900 transition-colors cursor-pointer disabled:opacity-50"
                      >
                        <Download className="w-4 h-4" />
                      </button>
                      <button
                        type="button"
                        onClick={() => onDelete?.(item)}
                        title="Delete evidence"
                        className="p-1.5 rounded-lg text-slate-600 hover:bg-red-50 hover:text-red-700 transition-colors cursor-pointer"
                      >
                        <Trash2 className="w-4 h-4" />
                      </button>
                    </div>
                  </td>
                </tr>
              );
            })}
          </tbody>
        </table>
      </div>
    </div>
  );
}
