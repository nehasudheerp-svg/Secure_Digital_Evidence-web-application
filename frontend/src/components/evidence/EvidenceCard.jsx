import { Link } from 'react-router-dom';
import {
  Calendar,
  Download,
  Eye,
  FileText,
  Film,
  Hash,
  Image as ImageIcon,
  Music,
  Package,
  Trash2,
} from 'lucide-react';
import StatusBadge from './StatusBadge';
import {
  formatCategoryLabel,
  formatDateTime,
  formatFileSize,
  truncateHash,
} from '../../utils/evidenceHelpers';

const CATEGORY_ICON_MAP = {
  image: ImageIcon,
  document: FileText,
  audio: Music,
  video: Film,
  other: Package,
};

export default function EvidenceCard({
  item,
  onDownload,
  onDelete,
  downloadingId,
}) {
  const CatIcon = CATEGORY_ICON_MAP[item.category] || Package;
  const isDownloading = downloadingId === item.evidence_id;

  return (
    <article className="bg-white rounded-2xl border border-slate-200 p-5 hover:border-blue-400 hover:shadow-md transition-all flex flex-col gap-4">
      <div className="flex items-start justify-between gap-3">
        <div className="flex items-start gap-3 min-w-0">
          <div className="w-10 h-10 rounded-xl bg-[#0B1220] text-blue-400 flex items-center justify-center shrink-0">
            <CatIcon className="w-5 h-5" />
          </div>
          <div className="min-w-0">
            <Link
              to={`/user/evidence/${encodeURIComponent(item.evidence_id)}`}
              className="block text-sm font-bold text-slate-900 hover:text-blue-600 truncate"
              title={item.original_filename}
            >
              {item.original_filename}
            </Link>
            <p className="text-[11px] font-mono text-slate-500 mt-0.5 truncate">
              {item.evidence_id}
            </p>
          </div>
        </div>
        <StatusBadge status={item.status} />
      </div>

      <div className="grid grid-cols-2 gap-2.5 text-xs">
        <div className="p-2.5 rounded-lg bg-slate-50 border border-slate-100">
          <p className="text-[10px] font-semibold uppercase tracking-wide text-slate-400">
            Category / Size
          </p>
          <p className="mt-0.5 font-semibold text-slate-800">
            {formatCategoryLabel(item.category)} &bull; {formatFileSize(item.file_size)}
          </p>
        </div>
        <div className="p-2.5 rounded-lg bg-slate-50 border border-slate-100">
          <p className="text-[10px] font-semibold uppercase tracking-wide text-slate-400">
            Case Number
          </p>
          <p className="mt-0.5 font-semibold text-slate-800 truncate">
            {item.case_number || 'Unassigned'}
          </p>
        </div>
      </div>

      <div className="px-3 py-2 rounded-lg bg-slate-900/95 text-slate-200 flex items-center gap-2 text-[11px] font-mono">
        <Hash className="w-3.5 h-3.5 text-blue-400 shrink-0" />
        <span className="truncate" title={item.sha256_hash}>
          {truncateHash(item.sha256_hash, 12, 10)}
        </span>
      </div>

      <div className="pt-3 border-t border-slate-100 flex items-center justify-between gap-2 mt-auto">
        <span className="inline-flex items-center gap-1.5 text-[11px] text-slate-500 truncate">
          <Calendar className="w-3.5 h-3.5 shrink-0" />
          {formatDateTime(item.upload_date)}
        </span>

        <div className="flex items-center gap-1 shrink-0">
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
            title="Download original file"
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
      </div>
    </article>
  );
}
