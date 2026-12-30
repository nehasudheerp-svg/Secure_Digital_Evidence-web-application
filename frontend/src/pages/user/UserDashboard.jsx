import { useCallback, useEffect, useState } from 'react';
import { Link } from 'react-router-dom';
import {
  Activity,
  AlertOctagon,
  ArrowRight,
  Clock,
  FolderLock,
  RotateCw,
  ShieldCheck,
  Upload,
} from 'lucide-react';
import { getDashboardStats } from '../../api/evidenceApi';
import { extractApiError } from '../../api/axiosClient';
import { useAuth } from '../../context/AuthContext';
import { formatRoleLabel } from '../../utils/authHelpers';
import {
  formatActivityLabel,
  formatCategoryLabel,
  formatDateTime,
  formatFileSize,
} from '../../utils/evidenceHelpers';
import EmptyState from '../../components/evidence/EmptyState';
import ErrorState from '../../components/evidence/ErrorState';
import LoadingSpinner from '../../components/evidence/LoadingSpinner';
import StatusBadge from '../../components/evidence/StatusBadge';

const STATUS_BAR_META = [
  { key: 'VERIFIED', label: 'Verified', color: 'bg-emerald-500' },
  { key: 'REGISTERED', label: 'Registered', color: 'bg-blue-500' },
  { key: 'UPLOADED', label: 'Pending Blockchain', color: 'bg-amber-500' },
  { key: 'TAMPERED', label: 'Tampered', color: 'bg-red-500' },
];

export default function UserDashboard() {
  const { user } = useAuth();
  const [stats, setStats] = useState(null);
  const [loading, setLoading] = useState(true);
  const [refreshing, setRefreshing] = useState(false);
  const [error, setError] = useState('');
  const [refreshTick, setRefreshTick] = useState(0);

  const loadDashboard = useCallback(({ isRefresh = false } = {}) => {
    if (isRefresh) setRefreshing(true);
    else setLoading(true);
    setError('');
    setRefreshTick((n) => n + 1);
  }, []);

  useEffect(() => {
    let active = true;
    getDashboardStats()
      .then((data) => {
        if (!active) return;
        setStats(data);
        setError('');
      })
      .catch((err) => {
        if (!active) return;
        setError(extractApiError(err, 'Failed to load dashboard statistics.'));
      })
      .finally(() => {
        if (!active) return;
        setLoading(false);
        setRefreshing(false);
      });
    return () => {
      active = false;
    };
  }, [refreshTick]);

  if (loading) {
    return <LoadingSpinner label="Loading forensic dashboard metrics..." fullHeight />;
  }

  if (error) {
    return (
      <ErrorState
        title="Dashboard unavailable"
        message={error}
        onRetry={() => loadDashboard()}
      />
    );
  }

  const total = stats?.total_evidence ?? 0;
  const statusDist = stats?.status_distribution || {};
  const categoryDist = stats?.category_distribution || {};
  const recentUploads = stats?.recent_uploads || [];
  const recentActivity = stats?.recent_activity || [];

  const statCards = [
    {
      label: 'Total Uploaded Evidence',
      value: total,
      icon: FolderLock,
      accent: 'text-blue-600 bg-blue-50 border-blue-200',
      sub: `${stats?.registered_evidence ?? 0} registered on ledger`,
    },
    {
      label: 'Verified Evidence',
      value: stats?.verified_evidence ?? 0,
      icon: ShieldCheck,
      accent: 'text-emerald-600 bg-emerald-50 border-emerald-200',
      sub: 'Passed stored integrity check',
    },
    {
      label: 'Pending Blockchain',
      value: stats?.pending_blockchain ?? 0,
      icon: Clock,
      accent: 'text-amber-600 bg-amber-50 border-amber-200',
      sub: 'Awaiting block registration',
    },
    {
      label: 'Tampered Evidence',
      value: stats?.tampered_evidence ?? 0,
      icon: AlertOctagon,
      accent: 'text-red-600 bg-red-50 border-red-200',
      sub: 'Requires immediate investigation',
    },
  ];

  return (
    <div className="space-y-6">
      {/* Header Banner */}
      <section className="rounded-2xl bg-gradient-to-br from-[#0B1220] via-[#111C33] to-[#1E3A8A] text-white p-6 sm:p-8 shadow-lg shadow-slate-900/10">
        <div className="flex flex-col lg:flex-row lg:items-center lg:justify-between gap-5">
          <div>
            <span className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-full text-[11px] font-semibold uppercase tracking-wider bg-blue-500/20 text-blue-200 border border-blue-400/30">
              {formatRoleLabel(user?.role)} Workspace
            </span>
            <h2 className="mt-3 text-2xl sm:text-3xl font-bold tracking-tight">
              Welcome back, {user?.full_name || user?.username}
            </h2>
            <p className="mt-1.5 text-sm text-blue-100/85 max-w-2xl">
              Live forensic custody overview sourced directly from your preserved evidence records
              and immutable chain-of-custody log.
            </p>
          </div>

          <div className="flex flex-wrap items-center gap-2.5 shrink-0">
            <Link
              to="/user/upload"
              className="inline-flex items-center gap-2 px-4 py-2.5 rounded-xl bg-blue-500 hover:bg-blue-400 text-white text-sm font-semibold shadow-sm transition-colors"
            >
              <Upload className="w-4 h-4" />
              Quick Upload
            </Link>
            <Link
              to="/user/verification"
              className="inline-flex items-center gap-2 px-4 py-2.5 rounded-xl bg-white/10 hover:bg-white/20 text-white border border-white/20 text-sm font-semibold transition-colors"
            >
              <ShieldCheck className="w-4 h-4" />
              Quick Verify
            </Link>
            <button
              type="button"
              disabled={refreshing}
              onClick={() => loadDashboard({ isRefresh: true })}
              title="Refresh statistics"
              className="p-2.5 rounded-xl bg-white/10 hover:bg-white/20 text-white border border-white/20 transition-colors cursor-pointer disabled:opacity-60"
            >
              <RotateCw className={`w-4 h-4 ${refreshing ? 'animate-spin' : ''}`} />
            </button>
          </div>
        </div>
      </section>

      {/* KPI Stat Cards */}
      <section className="grid grid-cols-1 sm:grid-cols-2 xl:grid-cols-4 gap-4">
        {statCards.map(({ label, value, icon: Icon, accent, sub }) => (
          <div
            key={label}
            className="bg-white rounded-2xl border border-slate-200 p-5 shadow-xs flex flex-col gap-3"
          >
            <div className="flex items-center justify-between gap-3">
              <p className="text-xs font-semibold uppercase tracking-wide text-slate-500">
                {label}
              </p>
              <div className={`w-9 h-9 rounded-xl border flex items-center justify-center ${accent}`}>
                <Icon className="w-4 h-4" />
              </div>
            </div>
            <div>
              <p className="text-3xl font-bold text-slate-900 tabular-nums">{value}</p>
              <p className="mt-1 text-xs text-slate-500">{sub}</p>
            </div>
          </div>
        ))}
      </section>

      {/* Distributions Row */}
      <section className="grid grid-cols-1 lg:grid-cols-3 gap-5">
        <div className="lg:col-span-2 bg-white rounded-2xl border border-slate-200 p-6 shadow-xs">
          <div className="flex items-center justify-between mb-4">
            <div>
              <h3 className="text-sm font-bold text-slate-900">Evidence Status Distribution</h3>
              <p className="text-xs text-slate-500">Breakdown across preservation lifecycle states</p>
            </div>
            <span className="text-xs font-semibold text-slate-500 tabular-nums">
              {total} total
            </span>
          </div>

          <div className="space-y-4">
            {STATUS_BAR_META.map(({ key, label, color }) => {
              const count = statusDist[key] ?? 0;
              const pct = total > 0 ? Math.round((count / total) * 100) : 0;
              return (
                <div key={key} className="space-y-1.5">
                  <div className="flex items-center justify-between text-xs">
                    <span className="font-semibold text-slate-700">{label}</span>
                    <span className="text-slate-500 tabular-nums">
                      {count} ({pct}%)
                    </span>
                  </div>
                  <div className="h-2.5 w-full rounded-full bg-slate-100 overflow-hidden">
                    <div
                      className={`h-full rounded-full transition-all duration-500 ${color}`}
                      style={{ width: `${pct}%` }}
                    />
                  </div>
                </div>
              );
            })}
          </div>
        </div>

        <div className="bg-white rounded-2xl border border-slate-200 p-6 shadow-xs flex flex-col">
          <h3 className="text-sm font-bold text-slate-900">By Evidence Category</h3>
          <p className="text-xs text-slate-500 mb-4">Quick filter into your evidence repository</p>

          <div className="space-y-2.5 flex-1">
            {Object.entries(categoryDist).map(([cat, count]) => (
              <Link
                key={cat}
                to={`/user/evidence?category=${encodeURIComponent(cat)}`}
                className="flex items-center justify-between px-3.5 py-2.5 rounded-xl bg-slate-50 hover:bg-blue-50 border border-slate-200 hover:border-blue-300 transition-colors"
              >
                <span className="text-xs font-semibold text-slate-800">
                  {formatCategoryLabel(cat)}
                </span>
                <span className="px-2 py-0.5 rounded-full bg-white border border-slate-200 text-xs font-bold text-slate-700 tabular-nums">
                  {count}
                </span>
              </Link>
            ))}
          </div>
        </div>
      </section>

      {/* Recent Uploads + Activity Timeline */}
      <section className="grid grid-cols-1 xl:grid-cols-2 gap-5">
        <div className="bg-white rounded-2xl border border-slate-200 p-6 shadow-xs">
          <div className="flex items-center justify-between mb-4">
            <div>
              <h3 className="text-sm font-bold text-slate-900">Recent Uploads</h3>
              <p className="text-xs text-slate-500">Latest preserved evidence records</p>
            </div>
            <Link
              to="/user/evidence"
              className="inline-flex items-center gap-1 text-xs font-semibold text-blue-600 hover:text-blue-700"
            >
              View all
              <ArrowRight className="w-3.5 h-3.5" />
            </Link>
          </div>

          {recentUploads.length === 0 ? (
            <EmptyState
              title="No evidence uploaded yet"
              description="Upload your first digital evidence file to generate its SHA-256 hash and off-chain fragments."
              action={
                <Link
                  to="/user/upload"
                  className="inline-flex items-center gap-2 px-4 py-2 rounded-lg bg-blue-600 hover:bg-blue-700 text-white text-xs font-semibold"
                >
                  <Upload className="w-3.5 h-3.5" />
                  Upload Evidence
                </Link>
              }
            />
          ) : (
            <div className="divide-y divide-slate-100">
              {recentUploads.map((item) => (
                <Link
                  key={item.evidence_id}
                  to={`/user/evidence/${encodeURIComponent(item.evidence_id)}`}
                  className="py-3 flex items-center justify-between gap-3 hover:bg-slate-50 -mx-2 px-2 rounded-lg transition-colors"
                >
                  <div className="min-w-0">
                    <p className="text-sm font-semibold text-slate-900 truncate">
                      {item.original_filename}
                    </p>
                    <p className="text-[11px] text-slate-500 font-mono truncate">
                      {item.evidence_id} &bull; {formatFileSize(item.file_size)}
                    </p>
                  </div>
                  <div className="flex flex-col items-end gap-1 shrink-0">
                    <StatusBadge status={item.status} />
                    <span className="text-[10px] text-slate-400">
                      {formatDateTime(item.upload_date)}
                    </span>
                  </div>
                </Link>
              ))}
            </div>
          )}
        </div>

        <div className="bg-white rounded-2xl border border-slate-200 p-6 shadow-xs">
          <div className="flex items-center justify-between mb-4">
            <div>
              <h3 className="text-sm font-bold text-slate-900 flex items-center gap-2">
                <Activity className="w-4 h-4 text-blue-600" />
                Recent Activity Timeline
              </h3>
              <p className="text-xs text-slate-500">Latest immutable chain-of-custody events</p>
            </div>
          </div>

          {recentActivity.length === 0 ? (
            <EmptyState
              icon={Activity}
              title="No activity recorded yet"
              description="Uploads, accesses, verifications, and deletions will appear here chronologically."
            />
          ) : (
            <ol className="relative border-l-2 border-slate-200 ml-2.5 space-y-4">
              {recentActivity.map((ev) => (
                <li key={ev.id} className="pl-5 relative">
                  <span className="absolute -left-[7px] top-1.5 w-3 h-3 rounded-full bg-blue-600 ring-4 ring-white" />
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <p className="text-xs font-bold text-slate-900">
                      {formatActivityLabel(ev.action)}
                    </p>
                    <span className="text-[10px] text-slate-400">
                      {formatDateTime(ev.timestamp)}
                    </span>
                  </div>
                  <p className="text-xs text-slate-600 mt-0.5 leading-relaxed">
                    {ev.description}
                  </p>
                  {ev.evidence_id && (
                    <Link
                      to={`/user/evidence/${encodeURIComponent(ev.evidence_id)}`}
                      className="mt-1 inline-block text-[11px] font-mono font-semibold text-blue-600 hover:text-blue-700"
                    >
                      {ev.evidence_id}
                    </Link>
                  )}
                </li>
              ))}
            </ol>
          )}
        </div>
      </section>
    </div>
  );
}
