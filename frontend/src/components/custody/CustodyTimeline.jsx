import {
  AlertTriangle,
  ArrowRightLeft,
  Blocks,
  Eye,
  FileText,
  History,
  ShieldCheck,
  Trash2,
  Upload,
  User as UserIcon,
} from 'lucide-react';
import EmptyState from '../evidence/EmptyState';
import { formatActivityLabel, formatDateTime, truncateHash } from '../../utils/evidenceHelpers';

const ACTION_META = {
  EVIDENCE_UPLOADED: { icon: Upload, color: 'bg-blue-600 text-white' },
  EVIDENCE_UPLOAD_FAILED: { icon: AlertTriangle, color: 'bg-red-600 text-white' },
  BLOCKCHAIN_REGISTERED: { icon: Blocks, color: 'bg-indigo-600 text-white' },
  BLOCKCHAIN_REGISTRATION_FAILED: { icon: AlertTriangle, color: 'bg-amber-500 text-white' },
  EVIDENCE_ACCESSED: { icon: Eye, color: 'bg-slate-700 text-white' },
  EVIDENCE_VERIFIED: { icon: ShieldCheck, color: 'bg-emerald-600 text-white' },
  EVIDENCE_TRANSFERRED: { icon: ArrowRightLeft, color: 'bg-cyan-600 text-white' },
  EVIDENCE_DELETED: { icon: Trash2, color: 'bg-red-600 text-white' },
  REPORT_GENERATED: { icon: FileText, color: 'bg-violet-600 text-white' },
};

export default function CustodyTimeline({ events = [], title = 'Chain of Custody Timeline' }) {
  return (
    <div className="bg-white rounded-2xl border border-slate-200 p-5 sm:p-6 shadow-xs space-y-4">
      <div className="flex items-center justify-between gap-2">
        <div>
          <h3 className="text-sm font-bold text-slate-900 flex items-center gap-2">
            <History className="w-4 h-4 text-blue-600" />
            {title}
          </h3>
          <p className="text-xs text-slate-500 mt-0.5">
            Immutable chronological database audit trail (append-only)
          </p>
        </div>
        <span className="px-2.5 py-1 rounded-full bg-slate-100 border border-slate-200 text-xs font-semibold text-slate-700 tabular-nums">
          {events.length} event{events.length === 1 ? '' : 's'}
        </span>
      </div>

      {events.length === 0 ? (
        <EmptyState
          icon={History}
          title="No custody events recorded"
          description="Database audit events for this evidence item will appear here chronologically."
        />
      ) : (
        <ol className="relative border-l-2 border-slate-200 ml-4 space-y-5 pt-1">
          {events.map((ev) => {
            const meta = ACTION_META[ev.action] || {
              icon: History,
              color: 'bg-slate-600 text-white',
            };
            const Icon = meta.icon;
            const actor =
              ev.actor_full_name ||
              (ev.actor_username ? `@${ev.actor_username}` : ev.user_id ? `User #${ev.user_id}` : 'System');

            return (
              <li key={ev.id} className="pl-7 relative">
                <span
                  className={`absolute -left-[15px] top-0.5 w-7 h-7 rounded-full flex items-center justify-center ring-4 ring-white shadow-xs ${meta.color}`}
                >
                  <Icon className="w-3.5 h-3.5" />
                </span>

                <div className="p-3.5 rounded-xl bg-slate-50 border border-slate-200/80 space-y-1.5">
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <p className="text-xs font-bold text-slate-900">
                      {formatActivityLabel(ev.action)}
                    </p>
                    <span className="text-[11px] font-medium text-slate-500">
                      {formatDateTime(ev.timestamp)}
                    </span>
                  </div>

                  <p className="text-xs text-slate-700 leading-relaxed">{ev.description}</p>

                  <div className="flex flex-wrap items-center gap-x-4 gap-y-1 pt-1 text-[11px] text-slate-500">
                    <span className="inline-flex items-center gap-1 font-medium text-slate-600">
                      <UserIcon className="w-3 h-3" />
                      {actor}
                    </span>
                    {ev.transaction_hash && (
                      <span
                        className="font-mono text-indigo-700 bg-indigo-50 border border-indigo-200 px-2 py-0.5 rounded"
                        title={ev.transaction_hash}
                      >
                        Block Hash: {truncateHash(ev.transaction_hash, 8, 6)}
                      </span>
                    )}
                  </div>
                </div>
              </li>
            );
          })}
        </ol>
      )}
    </div>
  );
}
