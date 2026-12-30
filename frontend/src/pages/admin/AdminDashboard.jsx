import { Link } from 'react-router-dom';
import {
  Blocks,
  FileSpreadsheet,
  FolderKanban,
  History,
  Settings,
  ShieldCheck,
  Users,
} from 'lucide-react';
import { useAuth } from '../../context/AuthContext';
import { formatRoleLabel } from '../../utils/authHelpers';

const ADMIN_MODULES = [
  {
    to: '/admin/users',
    icon: Users,
    title: 'User Management',
    desc: 'Oversee investigator accounts and access policies.',
  },
  {
    to: '/admin/evidence',
    icon: FolderKanban,
    title: 'All Evidence',
    desc: 'System-wide view of preserved evidence records.',
  },
  {
    to: '/admin/blockchain',
    icon: Blocks,
    title: 'Blockchain Ledger',
    desc: 'Inspect blocks and validate chain hash integrity.',
  },
  {
    to: '/admin/verification',
    icon: ShieldCheck,
    title: 'Verification Logs',
    desc: 'Audit integrity checks across all cases.',
  },
  {
    to: '/admin/custody',
    icon: History,
    title: 'Audit & Custody Logs',
    desc: 'Monitor immutable chain-of-custody events.',
  },
  {
    to: '/admin/reports',
    icon: FileSpreadsheet,
    title: 'System Reports',
    desc: 'Export consolidated compliance and forensic reports.',
  },
  {
    to: '/admin/settings',
    icon: Settings,
    title: 'System Settings',
    desc: 'Review backend configuration and security controls.',
  },
];

export default function AdminDashboard() {
  const { user } = useAuth();

  return (
    <div className="space-y-6">
      <section className="rounded-2xl bg-gradient-to-br from-[#070D19] via-[#0F172A] to-[#1E3A8A] text-white p-6 sm:p-8 shadow-lg shadow-slate-900/15 border border-slate-800">
        <span className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-full text-[11px] font-semibold uppercase tracking-wider bg-blue-500/20 text-blue-300 border border-blue-400/30">
          Restricted Console &bull; {formatRoleLabel(user?.role)}
        </span>
        <h2 className="mt-3 text-2xl sm:text-3xl font-bold tracking-tight">
          Administrator Console — {user?.full_name || user?.username}
        </h2>
        <p className="mt-2 text-sm text-slate-300 max-w-2xl leading-relaxed">
          Administrator authentication and role-based route protection are active via the FastAPI
          backend. Administrative management modules will be wired in upcoming phases.
        </p>
      </section>

      <section className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-4">
        {ADMIN_MODULES.map(({ to, icon: Icon, title, desc }) => (
          <Link
            key={to}
            to={to}
            className="group bg-white rounded-xl border border-slate-200 p-5 hover:border-blue-500 hover:shadow-md transition-all"
          >
            <div className="w-10 h-10 rounded-lg bg-[#0F172A] text-blue-400 flex items-center justify-center group-hover:bg-blue-600 group-hover:text-white transition-colors">
              <Icon className="w-5 h-5" />
            </div>
            <h3 className="mt-3.5 text-sm font-bold text-slate-900">{title}</h3>
            <p className="mt-1 text-xs text-slate-500 leading-relaxed">{desc}</p>
            <span className="mt-3 inline-block text-[11px] font-semibold text-blue-600">
              Placeholder ready &rarr;
            </span>
          </Link>
        ))}
      </section>
    </div>
  );
}
