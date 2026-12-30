import {
  AlertOctagon,
  Clock,
  Link2,
  ShieldCheck,
  Trash2,
} from 'lucide-react';

const STATUS_STYLES = {
  VERIFIED: {
    label: 'Verified',
    classes: 'bg-emerald-50 text-emerald-700 border-emerald-200',
    dot: 'bg-emerald-500',
    icon: ShieldCheck,
  },
  REGISTERED: {
    label: 'Registered',
    classes: 'bg-blue-50 text-blue-700 border-blue-200',
    dot: 'bg-blue-500',
    icon: Link2,
  },
  UPLOADED: {
    label: 'Pending Chain',
    classes: 'bg-amber-50 text-amber-800 border-amber-200',
    dot: 'bg-amber-500',
    icon: Clock,
  },
  TAMPERED: {
    label: 'Tampered',
    classes: 'bg-red-50 text-red-700 border-red-200',
    dot: 'bg-red-500',
    icon: AlertOctagon,
  },
  DELETED: {
    label: 'Deleted',
    classes: 'bg-slate-100 text-slate-600 border-slate-300',
    dot: 'bg-slate-500',
    icon: Trash2,
  },
  NOT_REGISTERED: {
    label: 'Not Registered',
    classes: 'bg-amber-50 text-amber-800 border-amber-200',
    dot: 'bg-amber-500',
    icon: Clock,
  },
  NOT_FOUND: {
    label: 'Not Found',
    classes: 'bg-slate-100 text-slate-700 border-slate-300',
    dot: 'bg-slate-500',
    icon: AlertOctagon,
  },
  CONFIRMED: {
    label: 'Confirmed',
    classes: 'bg-emerald-50 text-emerald-700 border-emerald-200',
    dot: 'bg-emerald-500',
    icon: ShieldCheck,
  },
  PENDING: {
    label: 'Pending',
    classes: 'bg-amber-50 text-amber-800 border-amber-200',
    dot: 'bg-amber-500',
    icon: Clock,
  },
  FAILED: {
    label: 'Failed',
    classes: 'bg-red-50 text-red-700 border-red-200',
    dot: 'bg-red-500',
    icon: AlertOctagon,
  },
};

export default function StatusBadge({ status, showIcon = false, size = 'sm' }) {
  const key = String(status || 'UPLOADED').toUpperCase();
  const cfg = STATUS_STYLES[key] || {
    label: key,
    classes: 'bg-slate-100 text-slate-700 border-slate-200',
    dot: 'bg-slate-400',
    icon: Clock,
  };
  const Icon = cfg.icon;
  const padding = size === 'md' ? 'px-3 py-1 text-xs' : 'px-2.5 py-0.5 text-[11px]';

  return (
    <span
      className={`inline-flex items-center gap-1.5 rounded-full font-semibold border whitespace-nowrap ${padding} ${cfg.classes}`}
    >
      {showIcon ? (
        <Icon className="w-3.5 h-3.5 shrink-0" />
      ) : (
        <span className={`w-1.5 h-1.5 rounded-full shrink-0 ${cfg.dot}`} />
      )}
      {cfg.label}
    </span>
  );
}
