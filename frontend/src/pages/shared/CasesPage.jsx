import { useCallback, useEffect, useState } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import {
  AlertCircle,
  Briefcase,
  FolderLock,
  Loader2,
  MapPin,
  Plus,
  Search,
  ShieldCheck,
  Users,
  X,
} from 'lucide-react';
import { createCase, listCases } from '../../api/casesApi';
import { getTransferRecipients } from '../../api/verificationApi';
import { extractApiError } from '../../api/axiosClient';
import { useAuth } from '../../context/AuthContext';
import { ROLES, formatRoleLabel } from '../../utils/authHelpers';
import { formatDateTime } from '../../utils/evidenceHelpers';
import EmptyState from '../../components/evidence/EmptyState';
import ErrorState from '../../components/evidence/ErrorState';
import LoadingSpinner from '../../components/evidence/LoadingSpinner';

const CASE_STATUSES = ['OPEN', 'UNDER_INVESTIGATION', 'CLOSED', 'ARCHIVED'];
const CASE_PRIORITIES = ['LOW', 'MEDIUM', 'HIGH', 'CRITICAL'];
const INCIDENT_TYPES = [
  'Cybercrime',
  'Financial Fraud',
  'Data Breach',
  'Phishing / Identity Theft',
  'Malware / Ransomware',
  'Harassment / Cyberstalking',
  'Digital Forgery',
  'Other',
];

const PRIORITY_BADGE = {
  LOW: 'bg-slate-100 text-slate-700 border-slate-200',
  MEDIUM: 'bg-blue-50 text-blue-700 border-blue-200',
  HIGH: 'bg-amber-50 text-amber-800 border-amber-200',
  CRITICAL: 'bg-red-50 text-red-700 border-red-200',
};

const CASE_STATUS_BADGE = {
  OPEN: 'bg-emerald-50 text-emerald-700 border-emerald-200',
  UNDER_INVESTIGATION: 'bg-blue-50 text-blue-700 border-blue-200',
  CLOSED: 'bg-slate-100 text-slate-700 border-slate-300',
  ARCHIVED: 'bg-slate-100 text-slate-500 border-slate-200',
};

function CreateCaseModal({ onClose, onCreated }) {
  const [form, setForm] = useState({
    title: '',
    incident_type: 'Cybercrime',
    incident_date: '',
    location: '',
    priority: 'MEDIUM',
    description: '',
    notes: '',
  });
  const [availableUsers, setAvailableUsers] = useState([]);
  const [selectedMembers, setSelectedMembers] = useState([]);
  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState('');

  useEffect(() => {
    let active = true;
    getTransferRecipients()
      .then((list) => {
        if (active) setAvailableUsers(list || []);
      })
      .catch(() => {
        // Optional team members can still be added later from case details
      });
    return () => {
      active = false;
    };
  }, []);

  const toggleMember = (username) => {
    setSelectedMembers((prev) =>
      prev.includes(username) ? prev.filter((u) => u !== username) : [...prev, username],
    );
  };

  const handleSubmit = async (e) => {
    e.preventDefault();
    setError('');
    if (form.title.trim().length < 3) {
      setError('Case title must be at least 3 characters long.');
      return;
    }
    setSubmitting(true);
    try {
      const created = await createCase({
        ...form,
        member_usernames: selectedMembers,
      });
      onCreated(created);
    } catch (err) {
      setError(extractApiError(err, 'Failed to create case.'));
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <div
      className="fixed inset-0 z-[100] flex items-center justify-center p-4 bg-slate-950/65 backdrop-blur-xs"
      role="dialog"
      aria-modal="true"
      onClick={() => !submitting && onClose()}
    >
      <div
        className="w-full max-w-2xl max-h-[90vh] flex flex-col bg-white rounded-2xl border border-slate-200 shadow-2xl overflow-hidden"
        onClick={(e) => e.stopPropagation()}
      >
        <div className="px-6 py-4 bg-[#0B1220] text-white flex items-center justify-between shrink-0">
          <div>
            <p className="text-[10px] font-semibold uppercase tracking-[0.2em] text-blue-300">
              Unique Alphanumeric Case ID Auto-Generated
            </p>
            <h3 className="text-base font-bold">Create Investigation Case</h3>
          </div>
          <button
            type="button"
            disabled={submitting}
            onClick={onClose}
            className="p-1.5 rounded-lg text-slate-400 hover:text-white hover:bg-slate-800 cursor-pointer"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        <form onSubmit={handleSubmit} className="overflow-y-auto p-6 space-y-4">
          {error && (
            <div className="p-3 rounded-lg bg-red-50 border border-red-200 text-red-700 text-xs flex items-start gap-2">
              <AlertCircle className="w-4 h-4 shrink-0 mt-0.5" />
              <span>{error}</span>
            </div>
          )}

          <div>
            <label className="block text-xs font-semibold uppercase tracking-wide text-slate-600 mb-1">
              Case Title *
            </label>
            <input
              type="text"
              required
              value={form.title}
              onChange={(e) => setForm((p) => ({ ...p, title: e.target.value }))}
              placeholder="e.g., Online Banking Phishing Investigation"
              className="w-full px-3.5 py-2.5 rounded-lg border border-slate-300 bg-slate-50 text-sm focus:bg-white focus:border-blue-600 focus:outline-none"
            />
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
            <div>
              <label className="block text-xs font-semibold uppercase tracking-wide text-slate-600 mb-1">
                Incident Type
              </label>
              <select
                value={form.incident_type}
                onChange={(e) => setForm((p) => ({ ...p, incident_type: e.target.value }))}
                className="w-full px-3.5 py-2.5 rounded-lg border border-slate-300 bg-slate-50 text-sm focus:bg-white focus:border-blue-600 focus:outline-none"
              >
                {INCIDENT_TYPES.map((t) => (
                  <option key={t} value={t}>
                    {t}
                  </option>
                ))}
              </select>
            </div>

            <div>
              <label className="block text-xs font-semibold uppercase tracking-wide text-slate-600 mb-1">
                Priority Level
              </label>
              <select
                value={form.priority}
                onChange={(e) => setForm((p) => ({ ...p, priority: e.target.value }))}
                className="w-full px-3.5 py-2.5 rounded-lg border border-slate-300 bg-slate-50 text-sm focus:bg-white focus:border-blue-600 focus:outline-none"
              >
                {CASE_PRIORITIES.map((pr) => (
                  <option key={pr} value={pr}>
                    {pr}
                  </option>
                ))}
              </select>
            </div>

            <div>
              <label className="block text-xs font-semibold uppercase tracking-wide text-slate-600 mb-1">
                Incident Date
              </label>
              <input
                type="date"
                value={form.incident_date}
                onChange={(e) => setForm((p) => ({ ...p, incident_date: e.target.value }))}
                className="w-full px-3.5 py-2.5 rounded-lg border border-slate-300 bg-slate-50 text-sm focus:bg-white focus:border-blue-600 focus:outline-none"
              />
            </div>

            <div>
              <label className="block text-xs font-semibold uppercase tracking-wide text-slate-600 mb-1">
                Location / Jurisdiction
              </label>
              <input
                type="text"
                value={form.location}
                onChange={(e) => setForm((p) => ({ ...p, location: e.target.value }))}
                placeholder="e.g., Kochi Cyber Cell"
                className="w-full px-3.5 py-2.5 rounded-lg border border-slate-300 bg-slate-50 text-sm focus:bg-white focus:border-blue-600 focus:outline-none"
              />
            </div>
          </div>

          <div>
            <label className="block text-xs font-semibold uppercase tracking-wide text-slate-600 mb-1">
              Case Summary / Description
            </label>
            <textarea
              rows={3}
              value={form.description}
              onChange={(e) => setForm((p) => ({ ...p, description: e.target.value }))}
              placeholder="Summarize the incident, involved systems, and investigation scope..."
              className="w-full px-3.5 py-2.5 rounded-lg border border-slate-300 bg-slate-50 text-sm focus:bg-white focus:border-blue-600 focus:outline-none"
            />
          </div>

          <div>
            <label className="block text-xs font-semibold uppercase tracking-wide text-slate-600 mb-1">
              Internal Notes (Optional)
            </label>
            <textarea
              rows={2}
              value={form.notes}
              onChange={(e) => setForm((p) => ({ ...p, notes: e.target.value }))}
              placeholder="Preliminary leads, suspect handles, or warrant references..."
              className="w-full px-3.5 py-2.5 rounded-lg border border-slate-300 bg-slate-50 text-sm focus:bg-white focus:border-blue-600 focus:outline-none"
            />
          </div>

          {/* Initial Investigators Selection */}
          <div>
            <label className="block text-xs font-semibold uppercase tracking-wide text-slate-600 mb-1.5">
              Assign Collaborating Investigators (Optional)
            </label>
            {availableUsers.length === 0 ? (
              <p className="text-xs text-slate-500 bg-slate-50 border border-slate-200 rounded-lg p-3">
                You will be assigned as Lead Investigator. You can add other investigators later
                once their accounts are registered.
              </p>
            ) : (
              <div className="max-h-36 overflow-y-auto rounded-lg border border-slate-200 bg-slate-50 divide-y divide-slate-200">
                {availableUsers.map((u) => {
                  const checked = selectedMembers.includes(u.username);
                  return (
                    <label
                      key={u.id}
                      className="flex items-center gap-3 px-3 py-2 text-xs hover:bg-blue-50/60 cursor-pointer"
                    >
                      <input
                        type="checkbox"
                        checked={checked}
                        onChange={() => toggleMember(u.username)}
                        className="rounded border-slate-300 text-blue-600"
                      />
                      <span className="font-semibold text-slate-800">{u.full_name}</span>
                      <span className="text-slate-500 font-mono">@{u.username}</span>
                      <span className="ml-auto text-[10px] font-semibold text-slate-500">
                        {formatRoleLabel(u.role)}
                      </span>
                    </label>
                  );
                })}
              </div>
            )}
          </div>

          <div className="pt-2 flex items-center justify-end gap-2.5">
            <button
              type="button"
              disabled={submitting}
              onClick={onClose}
              className="px-4 py-2 rounded-lg text-sm font-semibold text-slate-700 bg-slate-100 hover:bg-slate-200 border border-slate-200 cursor-pointer"
            >
              Cancel
            </button>
            <button
              type="submit"
              disabled={submitting}
              className="inline-flex items-center gap-2 px-5 py-2 rounded-lg bg-blue-600 hover:bg-blue-700 disabled:bg-blue-400 text-white text-sm font-semibold cursor-pointer"
            >
              {submitting ? (
                <>
                  <Loader2 className="w-4 h-4 animate-spin" />
                  Creating...
                </>
              ) : (
                <>
                  <Plus className="w-4 h-4" />
                  Create Case
                </>
              )}
            </button>
          </div>
        </form>
      </div>
    </div>
  );
}

export default function CasesPage() {
  const { user } = useAuth();
  const navigate = useNavigate();
  const isAdmin = user?.role === ROLES.ADMIN;
  const basePath = isAdmin ? '/admin/cases' : '/user/cases';

  const [cases, setCases] = useState([]);
  const [total, setTotal] = useState(0);
  const [searchInput, setSearchInput] = useState('');
  const [debouncedSearch, setDebouncedSearch] = useState('');
  const [statusFilter, setStatusFilter] = useState('');
  const [priorityFilter, setPriorityFilter] = useState('');
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');
  const [createOpen, setCreateOpen] = useState(false);
  const [refreshTick, setRefreshTick] = useState(0);

  useEffect(() => {
    const t = setTimeout(() => setDebouncedSearch(searchInput.trim()), 250);
    return () => clearTimeout(t);
  }, [searchInput]);

  const reload = useCallback(() => {
    setLoading(true);
    setError('');
    setRefreshTick((n) => n + 1);
  }, []);

  useEffect(() => {
    let active = true;
    listCases({
      search: debouncedSearch,
      status: statusFilter,
      priority: priorityFilter,
      limit: 100,
    })
      .then((res) => {
        if (!active) return;
        setCases(res.items || []);
        setTotal(res.total || 0);
        setError('');
      })
      .catch((err) => {
        if (!active) return;
        setError(extractApiError(err, 'Failed to load investigation cases.'));
      })
      .finally(() => {
        if (active) setLoading(false);
      });
    return () => {
      active = false;
    };
  }, [debouncedSearch, statusFilter, priorityFilter, refreshTick]);

  return (
    <div className="space-y-6">
      <section className="rounded-2xl bg-gradient-to-br from-[#0B1220] via-[#111C33] to-[#1E3A8A] text-white p-6 sm:p-8 shadow-lg">
        <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-4">
          <div>
            <span className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-full text-[11px] font-semibold uppercase tracking-wider bg-blue-500/20 text-blue-200 border border-blue-400/30">
              Case Management
            </span>
            <h2 className="mt-3 text-2xl sm:text-3xl font-bold tracking-tight">
              Investigation Cases
            </h2>
            <p className="mt-1 text-sm text-blue-100/85 max-w-2xl">
              Organize digital evidence under unique auto-generated alphanumeric Case IDs,
              assign collaborating investigators, and batch-upload categorized evidence files.
            </p>
          </div>
          <button
            type="button"
            onClick={() => setCreateOpen(true)}
            className="inline-flex items-center justify-center gap-2 px-4 py-2.5 rounded-xl bg-blue-500 hover:bg-blue-400 text-white text-sm font-semibold shadow-sm shrink-0 cursor-pointer"
          >
            <Plus className="w-4 h-4" />
            New Investigation Case
          </button>
        </div>
      </section>

      {/* Search & Filters */}
      <div className="bg-white rounded-2xl border border-slate-200 p-4 shadow-xs grid grid-cols-1 md:grid-cols-4 gap-3">
        <div className="md:col-span-2 relative">
          <Search className="w-4 h-4 text-slate-400 absolute left-3.5 top-1/2 -translate-y-1/2" />
          <input
            type="text"
            value={searchInput}
            onChange={(e) => setSearchInput(e.target.value)}
            placeholder="Search by Case ID, title, incident type, or location..."
            className="w-full pl-10 pr-4 py-2.5 rounded-xl border border-slate-300 bg-slate-50 text-sm focus:bg-white focus:border-blue-600 focus:outline-none"
          />
        </div>
        <select
          value={statusFilter}
          onChange={(e) => setStatusFilter(e.target.value)}
          className="px-3 py-2.5 rounded-xl border border-slate-300 bg-slate-50 text-sm focus:bg-white focus:border-blue-600 focus:outline-none"
        >
          <option value="">All Statuses</option>
          {CASE_STATUSES.map((s) => (
            <option key={s} value={s}>
              {s.replace(/_/g, ' ')}
            </option>
          ))}
        </select>
        <select
          value={priorityFilter}
          onChange={(e) => setPriorityFilter(e.target.value)}
          className="px-3 py-2.5 rounded-xl border border-slate-300 bg-slate-50 text-sm focus:bg-white focus:border-blue-600 focus:outline-none"
        >
          <option value="">All Priorities</option>
          {CASE_PRIORITIES.map((p) => (
            <option key={p} value={p}>
              {p} Priority
            </option>
          ))}
        </select>
      </div>

      {loading ? (
        <LoadingSpinner label="Loading investigation cases..." />
      ) : error ? (
        <ErrorState title="Could not load cases" message={error} onRetry={reload} />
      ) : cases.length === 0 ? (
        <EmptyState
          icon={Briefcase}
          title="No investigation cases yet"
          description="Create your first case to receive a unique alphanumeric Case ID, add investigators, and attach multiple categorized evidence files."
          action={
            <button
              type="button"
              onClick={() => setCreateOpen(true)}
              className="inline-flex items-center gap-2 px-4 py-2 rounded-lg bg-blue-600 hover:bg-blue-700 text-white text-xs font-semibold cursor-pointer"
            >
              <Plus className="w-3.5 h-3.5" />
              Create First Case
            </button>
          }
        />
      ) : (
        <>
          <p className="text-xs font-semibold text-slate-500">
            Showing {cases.length} of {total} case{total === 1 ? '' : 's'}
          </p>
          <div className="grid grid-cols-1 md:grid-cols-2 xl:grid-cols-3 gap-4">
            {cases.map((c) => (
              <Link
                key={c.case_id}
                to={`${basePath}/${encodeURIComponent(c.case_id)}`}
                className="group bg-white rounded-2xl border border-slate-200 p-5 hover:border-blue-500 hover:shadow-md transition-all flex flex-col gap-3.5"
              >
                <div className="flex items-start justify-between gap-2">
                  <span className="font-mono text-xs font-bold px-2.5 py-1 rounded-md bg-[#0B1220] text-blue-300">
                    {c.case_id}
                  </span>
                  <span
                    className={`px-2 py-0.5 rounded-full text-[10px] font-bold border ${
                      PRIORITY_BADGE[c.priority] || PRIORITY_BADGE.MEDIUM
                    }`}
                  >
                    {c.priority}
                  </span>
                </div>

                <div>
                  <h3 className="text-base font-bold text-slate-900 group-hover:text-blue-600 transition-colors line-clamp-1">
                    {c.title}
                  </h3>
                  <p className="mt-1 text-xs text-slate-500 line-clamp-2 min-h-[2rem]">
                    {c.description || `${c.incident_type} investigation`}
                  </p>
                </div>

                <div className="flex flex-wrap items-center gap-2 text-[11px]">
                  <span
                    className={`px-2 py-0.5 rounded-full font-semibold border ${
                      CASE_STATUS_BADGE[c.status] || CASE_STATUS_BADGE.OPEN
                    }`}
                  >
                    {c.status.replace(/_/g, ' ')}
                  </span>
                  {c.location && (
                    <span className="inline-flex items-center gap-1 text-slate-500 truncate">
                      <MapPin className="w-3 h-3" />
                      {c.location}
                    </span>
                  )}
                </div>

                <div className="grid grid-cols-3 gap-2 pt-3 border-t border-slate-100 text-center text-xs">
                  <div className="p-2 rounded-lg bg-slate-50">
                    <p className="font-bold text-slate-900 flex items-center justify-center gap-1">
                      <FolderLock className="w-3.5 h-3.5 text-blue-600" />
                      {c.evidence_count}
                    </p>
                    <p className="text-[10px] text-slate-500">Evidence</p>
                  </div>
                  <div className="p-2 rounded-lg bg-slate-50">
                    <p className="font-bold text-emerald-700 flex items-center justify-center gap-1">
                      <ShieldCheck className="w-3.5 h-3.5" />
                      {c.verified_count}
                    </p>
                    <p className="text-[10px] text-slate-500">Verified</p>
                  </div>
                  <div className="p-2 rounded-lg bg-slate-50">
                    <p className="font-bold text-slate-900 flex items-center justify-center gap-1">
                      <Users className="w-3.5 h-3.5 text-indigo-600" />
                      {c.member_count}
                    </p>
                    <p className="text-[10px] text-slate-500">Team</p>
                  </div>
                </div>

                <p className="text-[10px] text-slate-400">
                  Lead: @{c.lead_investigator_username} &bull; Created {formatDateTime(c.created_at)}
                </p>
              </Link>
            ))}
          </div>
        </>
      )}

      {createOpen && (
        <CreateCaseModal
          onClose={() => setCreateOpen(false)}
          onCreated={(created) => {
            setCreateOpen(false);
            navigate(`${basePath}/${encodeURIComponent(created.case_id)}`);
          }}
        />
      )}
    </div>
  );
}
