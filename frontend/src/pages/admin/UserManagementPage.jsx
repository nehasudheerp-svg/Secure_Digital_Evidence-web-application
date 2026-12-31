import { useEffect, useState } from 'react';
import {
  AlertCircle,
  CheckCircle2,
  ChevronLeft,
  ChevronRight,
  Eye,
  EyeOff,
  KeyRound,
  Loader2,
  Pencil,
  RefreshCw,
  Search,
  Shield,
  UserCheck,
  UserCog,
  UserPlus,
  Users,
  UserX,
  X,
} from 'lucide-react';
import {
  createAdminUser,
  getAdminUserStats,
  listAdminUsers,
  resetAdminUserPassword,
  updateAdminUser,
} from '../../api/adminUsersApi';
import { extractApiError } from '../../api/axiosClient';
import { useAuth } from '../../context/AuthContext';
import { formatDateTime } from '../../utils/evidenceHelpers';

const PAGE_SIZE = 10;

function getInitials(name, username) {
  const source = (name || username || '?').trim();
  const parts = source.split(/\s+/);
  if (parts.length >= 2) return `${parts[0][0]}${parts[1][0]}`.toUpperCase();
  return source.slice(0, 2).toUpperCase();
}

function ModalShell({ title, subtitle, onClose, children }) {
  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-slate-950/60 backdrop-blur-xs p-4">
      <div className="w-full max-w-md rounded-2xl bg-white shadow-2xl border border-slate-200 overflow-hidden">
        <div className="flex items-start justify-between gap-3 px-5 py-4 bg-slate-950 text-white">
          <div>
            <h3 className="text-base font-bold">{title}</h3>
            {subtitle && <p className="text-xs text-slate-400 mt-0.5">{subtitle}</p>}
          </div>
          <button
            type="button"
            onClick={onClose}
            className="p-1 rounded-lg hover:bg-slate-800 text-slate-400 hover:text-white cursor-pointer"
          >
            <X className="w-4 h-4" />
          </button>
        </div>
        <div className="p-5">{children}</div>
      </div>
    </div>
  );
}

function CreateUserForm({ onCancel, onSuccess }) {
  const [fullName, setFullName] = useState('');
  const [username, setUsername] = useState('');
  const [email, setEmail] = useState('');
  const [role, setRole] = useState('investigator');
  const [password, setPassword] = useState('');
  const [showPass, setShowPass] = useState(false);
  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState('');

  const handleSubmit = async (e) => {
    e.preventDefault();
    setError('');
    if (password.length < 8) {
      setError('Password must be at least 8 characters long.');
      return;
    }
    setSubmitting(true);
    try {
      const created = await createAdminUser({
        full_name: fullName.trim(),
        username: username.trim(),
        email: email.trim(),
        role,
        password,
      });
      onSuccess(`Created account '${created.username}' (${created.role}).`);
    } catch (err) {
      setError(extractApiError(err, 'Failed to create user account.'));
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <form onSubmit={handleSubmit} className="space-y-4">
      <div>
        <label className="block text-xs font-semibold text-slate-700 mb-1">Full Name</label>
        <input
          type="text"
          required
          minLength={2}
          maxLength={120}
          value={fullName}
          onChange={(e) => setFullName(e.target.value)}
          placeholder="e.g. Inspector Maya Rao"
          className="w-full rounded-xl border border-slate-300 px-3 py-2 text-sm focus:outline-none focus:ring-2 focus:ring-blue-500"
        />
      </div>

      <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
        <div>
          <label className="block text-xs font-semibold text-slate-700 mb-1">Username</label>
          <input
            type="text"
            required
            minLength={3}
            maxLength={64}
            pattern="^[a-zA-Z0-9_.-]+$"
            value={username}
            onChange={(e) => setUsername(e.target.value)}
            placeholder="maya.rao"
            className="w-full rounded-xl border border-slate-300 px-3 py-2 text-sm focus:outline-none focus:ring-2 focus:ring-blue-500"
          />
        </div>
        <div>
          <label className="block text-xs font-semibold text-slate-700 mb-1">Role</label>
          <select
            value={role}
            onChange={(e) => setRole(e.target.value)}
            className="w-full rounded-xl border border-slate-300 bg-white px-3 py-2 text-sm focus:outline-none focus:ring-2 focus:ring-blue-500"
          >
            <option value="investigator">Investigator</option>
            <option value="administrator">Administrator</option>
          </select>
        </div>
      </div>

      <div>
        <label className="block text-xs font-semibold text-slate-700 mb-1">Email Address</label>
        <input
          type="email"
          required
          value={email}
          onChange={(e) => setEmail(e.target.value)}
          placeholder="maya.rao@agency.gov"
          className="w-full rounded-xl border border-slate-300 px-3 py-2 text-sm focus:outline-none focus:ring-2 focus:ring-blue-500"
        />
      </div>

      <div>
        <label className="block text-xs font-semibold text-slate-700 mb-1">
          Initial Password (min 8 characters)
        </label>
        <div className="relative">
          <input
            type={showPass ? 'text' : 'password'}
            required
            minLength={8}
            value={password}
            onChange={(e) => setPassword(e.target.value)}
            placeholder="Strong initial password"
            className="w-full rounded-xl border border-slate-300 px-3 pr-10 py-2 text-sm focus:outline-none focus:ring-2 focus:ring-blue-500"
          />
          <button
            type="button"
            onClick={() => setShowPass((v) => !v)}
            className="absolute right-2.5 top-1/2 -translate-y-1/2 text-slate-400 hover:text-slate-700 cursor-pointer"
          >
            {showPass ? <EyeOff className="w-4 h-4" /> : <Eye className="w-4 h-4" />}
          </button>
        </div>
      </div>

      {role === 'administrator' && (
        <div className="rounded-xl bg-amber-50 border border-amber-200 px-3 py-2 text-xs text-amber-800">
          Administrator accounts receive unrestricted access to all evidence, cases, users, and audit logs.
        </div>
      )}

      {error && (
        <div className="rounded-xl bg-red-50 border border-red-200 px-3 py-2 text-xs text-red-700 flex items-start gap-2">
          <AlertCircle className="w-4 h-4 shrink-0 mt-0.5" />
          <span>{error}</span>
        </div>
      )}

      <div className="flex justify-end gap-2 pt-2">
        <button
          type="button"
          onClick={onCancel}
          className="px-4 py-2 rounded-xl border border-slate-300 text-xs font-semibold text-slate-700 hover:bg-slate-50 cursor-pointer"
        >
          Cancel
        </button>
        <button
          type="submit"
          disabled={submitting}
          className="inline-flex items-center gap-1.5 px-4 py-2 rounded-xl bg-blue-600 hover:bg-blue-700 disabled:opacity-60 text-xs font-semibold text-white cursor-pointer"
        >
          {submitting ? <Loader2 className="w-3.5 h-3.5 animate-spin" /> : <UserPlus className="w-3.5 h-3.5" />}
          Create Account
        </button>
      </div>
    </form>
  );
}

function EditUserForm({ target, isSelf, isLastAdmin, onCancel, onSuccess }) {
  const [fullName, setFullName] = useState(target.full_name || '');
  const [email, setEmail] = useState(target.email || '');
  const [role, setRole] = useState(target.role || 'investigator');
  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState('');

  const roleLocked = isSelf || isLastAdmin;

  const handleSubmit = async (e) => {
    e.preventDefault();
    setError('');
    setSubmitting(true);
    try {
      const updated = await updateAdminUser(target.id, {
        full_name: fullName.trim(),
        email: email.trim(),
        role,
      });
      onSuccess(`Updated account '${updated.username}'.`);
    } catch (err) {
      setError(extractApiError(err, 'Failed to update user account.'));
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <form onSubmit={handleSubmit} className="space-y-4">
      <div>
        <label className="block text-xs font-semibold text-slate-700 mb-1">Full Name</label>
        <input
          type="text"
          required
          minLength={2}
          maxLength={120}
          value={fullName}
          onChange={(e) => setFullName(e.target.value)}
          className="w-full rounded-xl border border-slate-300 px-3 py-2 text-sm focus:outline-none focus:ring-2 focus:ring-blue-500"
        />
      </div>

      <div>
        <label className="block text-xs font-semibold text-slate-700 mb-1">Email Address</label>
        <input
          type="email"
          required
          value={email}
          onChange={(e) => setEmail(e.target.value)}
          className="w-full rounded-xl border border-slate-300 px-3 py-2 text-sm focus:outline-none focus:ring-2 focus:ring-blue-500"
        />
      </div>

      <div>
        <label className="block text-xs font-semibold text-slate-700 mb-1">Role</label>
        <select
          value={role}
          disabled={roleLocked}
          onChange={(e) => setRole(e.target.value)}
          className="w-full rounded-xl border border-slate-300 bg-white disabled:bg-slate-100 disabled:text-slate-500 px-3 py-2 text-sm focus:outline-none focus:ring-2 focus:ring-blue-500"
        >
          <option value="investigator">Investigator</option>
          <option value="administrator">Administrator</option>
        </select>
        {isSelf && (
          <p className="text-[11px] text-slate-500 mt-1">
            You cannot remove administrator privileges from your own account.
          </p>
        )}
        {!isSelf && isLastAdmin && (
          <p className="text-[11px] text-amber-700 mt-1">
            Role locked: this is the last remaining active administrator.
          </p>
        )}
      </div>

      {error && (
        <div className="rounded-xl bg-red-50 border border-red-200 px-3 py-2 text-xs text-red-700 flex items-start gap-2">
          <AlertCircle className="w-4 h-4 shrink-0 mt-0.5" />
          <span>{error}</span>
        </div>
      )}

      <div className="flex justify-end gap-2 pt-2">
        <button
          type="button"
          onClick={onCancel}
          className="px-4 py-2 rounded-xl border border-slate-300 text-xs font-semibold text-slate-700 hover:bg-slate-50 cursor-pointer"
        >
          Cancel
        </button>
        <button
          type="submit"
          disabled={submitting}
          className="inline-flex items-center gap-1.5 px-4 py-2 rounded-xl bg-blue-600 hover:bg-blue-700 disabled:opacity-60 text-xs font-semibold text-white cursor-pointer"
        >
          {submitting && <Loader2 className="w-3.5 h-3.5 animate-spin" />}
          Save Changes
        </button>
      </div>
    </form>
  );
}

function ResetPasswordForm({ target, onCancel, onSuccess }) {
  const [newPassword, setNewPassword] = useState('');
  const [confirmPassword, setConfirmPassword] = useState('');
  const [showPass, setShowPass] = useState(false);
  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState('');

  const handleSubmit = async (e) => {
    e.preventDefault();
    setError('');
    if (newPassword.length < 8) {
      setError('New password must be at least 8 characters.');
      return;
    }
    if (newPassword !== confirmPassword) {
      setError('Passwords do not match.');
      return;
    }
    setSubmitting(true);
    try {
      const res = await resetAdminUserPassword(target.id, newPassword);
      onSuccess(res.message || `Password reset for '${target.username}'.`);
    } catch (err) {
      setError(extractApiError(err, 'Failed to reset password.'));
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <form onSubmit={handleSubmit} className="space-y-4">
      <div>
        <label className="block text-xs font-semibold text-slate-700 mb-1">
          New Password (min 8 characters)
        </label>
        <div className="relative">
          <input
            type={showPass ? 'text' : 'password'}
            required
            minLength={8}
            value={newPassword}
            onChange={(e) => setNewPassword(e.target.value)}
            className="w-full rounded-xl border border-slate-300 px-3 pr-10 py-2 text-sm focus:outline-none focus:ring-2 focus:ring-blue-500"
          />
          <button
            type="button"
            onClick={() => setShowPass((v) => !v)}
            className="absolute right-2.5 top-1/2 -translate-y-1/2 text-slate-400 hover:text-slate-700 cursor-pointer"
          >
            {showPass ? <EyeOff className="w-4 h-4" /> : <Eye className="w-4 h-4" />}
          </button>
        </div>
      </div>

      <div>
        <label className="block text-xs font-semibold text-slate-700 mb-1">Confirm Password</label>
        <input
          type={showPass ? 'text' : 'password'}
          required
          minLength={8}
          value={confirmPassword}
          onChange={(e) => setConfirmPassword(e.target.value)}
          className="w-full rounded-xl border border-slate-300 px-3 py-2 text-sm focus:outline-none focus:ring-2 focus:ring-blue-500"
        />
      </div>

      <p className="text-[11px] text-slate-500">
        Passwords are hashed with Argon2id on the server and are never written to logs.
      </p>

      {error && (
        <div className="rounded-xl bg-red-50 border border-red-200 px-3 py-2 text-xs text-red-700 flex items-start gap-2">
          <AlertCircle className="w-4 h-4 shrink-0 mt-0.5" />
          <span>{error}</span>
        </div>
      )}

      <div className="flex justify-end gap-2 pt-2">
        <button
          type="button"
          onClick={onCancel}
          className="px-4 py-2 rounded-xl border border-slate-300 text-xs font-semibold text-slate-700 hover:bg-slate-50 cursor-pointer"
        >
          Cancel
        </button>
        <button
          type="submit"
          disabled={submitting}
          className="inline-flex items-center gap-1.5 px-4 py-2 rounded-xl bg-slate-900 hover:bg-slate-800 disabled:opacity-60 text-xs font-semibold text-white cursor-pointer"
        >
          {submitting ? <Loader2 className="w-3.5 h-3.5 animate-spin" /> : <KeyRound className="w-3.5 h-3.5" />}
          Reset Password
        </button>
      </div>
    </form>
  );
}

export default function UserManagementPage() {
  const { user: currentAdmin } = useAuth();

  const [stats, setStats] = useState(null);
  const [users, setUsers] = useState([]);
  const [total, setTotal] = useState(0);
  const [page, setPage] = useState(0);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');
  const [toast, setToast] = useState('');

  const [searchInput, setSearchInput] = useState('');
  const [appliedSearch, setAppliedSearch] = useState('');
  const [roleFilter, setRoleFilter] = useState('');
  const [statusFilter, setStatusFilter] = useState('');
  const [refreshTick, setRefreshTick] = useState(0);

  // Modal state
  const [showCreate, setShowCreate] = useState(false);
  const [editTarget, setEditTarget] = useState(null);
  const [resetTarget, setResetTarget] = useState(null);
  const [statusTarget, setStatusTarget] = useState(null);
  const [statusBusy, setStatusBusy] = useState(false);

  useEffect(() => {
    let active = true;
    const params = {
      skip: page * PAGE_SIZE,
      limit: PAGE_SIZE,
    };
    if (appliedSearch) params.search = appliedSearch;
    if (roleFilter) params.role = roleFilter;
    if (statusFilter === 'active') params.is_active = true;
    if (statusFilter === 'inactive') params.is_active = false;

    Promise.all([getAdminUserStats(), listAdminUsers(params)])
      .then(([statsData, listData]) => {
        if (!active) return;
        setStats(statsData);
        setUsers(listData.items || []);
        setTotal(listData.total || 0);
        setError('');
      })
      .catch((err) => {
        if (!active) return;
        setError(extractApiError(err, 'Failed to load user directory.'));
      })
      .finally(() => {
        if (active) setLoading(false);
      });

    return () => {
      active = false;
    };
  }, [page, appliedSearch, roleFilter, statusFilter, refreshTick]);

  const handleSearchSubmit = (e) => {
    e.preventDefault();
    setPage(0);
    setAppliedSearch(searchInput.trim());
  };

  const handleActionSuccess = (message) => {
    setShowCreate(false);
    setEditTarget(null);
    setResetTarget(null);
    setStatusTarget(null);
    setToast(message);
    setRefreshTick((t) => t + 1);
    setTimeout(() => setToast(''), 4000);
  };

  const handleConfirmToggleStatus = async () => {
    if (!statusTarget) return;
    setStatusBusy(true);
    try {
      const nextActive = !statusTarget.is_active;
      await updateAdminUser(statusTarget.id, { is_active: nextActive });
      handleActionSuccess(
        nextActive
          ? `Activated account '${statusTarget.username}'.`
          : `Deactivated account '${statusTarget.username}'.`,
      );
    } catch (err) {
      setError(extractApiError(err, 'Failed to update account status.'));
      setStatusTarget(null);
    } finally {
      setStatusBusy(false);
    }
  };

  const activeAdminCount = stats?.active_administrators ?? stats?.administrators ?? 0;
  const totalPages = Math.max(1, Math.ceil(total / PAGE_SIZE));

  const isUserLastAdmin = (u) =>
    u.role === 'administrator' && u.is_active && activeAdminCount <= 1;

  return (
    <div className="space-y-6">
      {/* Header */}
      <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-4">
        <div>
          <div className="inline-flex items-center gap-2 rounded-full bg-blue-50 border border-blue-200 px-3 py-1 text-xs font-semibold text-blue-700 mb-2">
            <UserCog className="w-3.5 h-3.5" />
            Administrator Directory
          </div>
          <h1 className="text-2xl font-bold text-slate-900">User Management</h1>
          <p className="text-sm text-slate-500 mt-1">
            Provision investigator or administrator accounts, adjust roles, reset passwords, and
            control account access. All changes are recorded in the server audit log.
          </p>
        </div>
        <div className="flex items-center gap-2.5 self-start">
          <button
            type="button"
            onClick={() => setRefreshTick((t) => t + 1)}
            className="inline-flex items-center gap-1.5 rounded-xl border border-slate-200 bg-white hover:bg-slate-50 px-3.5 py-2.5 text-xs font-semibold text-slate-700 cursor-pointer"
          >
            <RefreshCw className="w-3.5 h-3.5" />
            Refresh
          </button>
          <button
            type="button"
            onClick={() => setShowCreate(true)}
            className="inline-flex items-center gap-1.5 rounded-xl bg-blue-600 hover:bg-blue-700 px-4 py-2.5 text-xs font-semibold text-white shadow-sm cursor-pointer"
          >
            <UserPlus className="w-4 h-4" />
            Create User
          </button>
        </div>
      </div>

      {/* Toast */}
      {toast && (
        <div className="rounded-xl bg-emerald-50 border border-emerald-200 px-4 py-3 flex items-center gap-2.5 text-sm text-emerald-800">
          <CheckCircle2 className="w-4 h-4 shrink-0 text-emerald-600" />
          <span>{toast}</span>
        </div>
      )}

      {/* Error */}
      {error && (
        <div className="rounded-xl bg-red-50 border border-red-200 px-4 py-3 flex items-center gap-2.5 text-sm text-red-700">
          <AlertCircle className="w-4 h-4 shrink-0" />
          <span>{error}</span>
        </div>
      )}

      {/* KPI Strip */}
      <div className="grid grid-cols-2 lg:grid-cols-5 gap-3">
        {[
          { label: 'Total Users', value: stats?.total_users ?? '—', icon: Users, color: 'text-slate-900', bg: 'bg-white' },
          { label: 'Active', value: stats?.active_users ?? '—', icon: UserCheck, color: 'text-emerald-700', bg: 'bg-emerald-50/50 border-emerald-200' },
          { label: 'Deactivated', value: stats?.inactive_users ?? '—', icon: UserX, color: 'text-red-700', bg: 'bg-red-50/50 border-red-200' },
          { label: 'Investigators', value: stats?.investigators ?? '—', icon: Users, color: 'text-blue-700', bg: 'bg-blue-50/50 border-blue-200' },
          { label: 'Administrators', value: stats?.administrators ?? '—', icon: Shield, color: 'text-indigo-700', bg: 'bg-indigo-50/50 border-indigo-200' },
        ].map(({ label, value, icon: Icon, color, bg }) => (
          <div key={label} className={`rounded-2xl border border-slate-200 p-4 ${bg}`}>
            <div className="flex items-center justify-between">
              <span className="text-[11px] font-semibold uppercase tracking-wide text-slate-500">
                {label}
              </span>
              <Icon className={`w-4 h-4 ${color}`} />
            </div>
            <p className={`mt-2 text-2xl font-bold ${color}`}>{value}</p>
          </div>
        ))}
      </div>

      {/* Filters & Search */}
      <div className="rounded-2xl bg-white border border-slate-200 shadow-sm p-4">
        <form onSubmit={handleSearchSubmit} className="flex flex-col md:flex-row gap-3">
          <div className="relative flex-1">
            <Search className="w-4 h-4 text-slate-400 absolute left-3.5 top-1/2 -translate-y-1/2" />
            <input
              type="text"
              value={searchInput}
              onChange={(e) => setSearchInput(e.target.value)}
              placeholder="Search by full name, username, or email..."
              className="w-full rounded-xl border border-slate-300 pl-10 pr-4 py-2 text-sm focus:outline-none focus:ring-2 focus:ring-blue-500"
            />
          </div>
          <select
            value={roleFilter}
            onChange={(e) => {
              setPage(0);
              setRoleFilter(e.target.value);
            }}
            className="rounded-xl border border-slate-300 bg-white px-3 py-2 text-sm text-slate-700 focus:outline-none focus:ring-2 focus:ring-blue-500"
          >
            <option value="">All Roles</option>
            <option value="investigator">Investigators</option>
            <option value="administrator">Administrators</option>
          </select>
          <select
            value={statusFilter}
            onChange={(e) => {
              setPage(0);
              setStatusFilter(e.target.value);
            }}
            className="rounded-xl border border-slate-300 bg-white px-3 py-2 text-sm text-slate-700 focus:outline-none focus:ring-2 focus:ring-blue-500"
          >
            <option value="">All Statuses</option>
            <option value="active">Active Only</option>
            <option value="inactive">Deactivated Only</option>
          </select>
          <button
            type="submit"
            className="rounded-xl bg-slate-900 hover:bg-slate-800 text-white text-sm font-semibold px-5 py-2 cursor-pointer"
          >
            Search
          </button>
        </form>
      </div>

      {/* Table */}
      <div className="rounded-2xl bg-white border border-slate-200 shadow-sm overflow-hidden">
        {loading ? (
          <div className="p-10 flex items-center justify-center gap-2 text-sm text-slate-500">
            <Loader2 className="w-4 h-4 animate-spin text-blue-600" />
            Loading user accounts...
          </div>
        ) : users.length === 0 ? (
          <div className="p-10 text-center text-sm text-slate-500">
            No user accounts match the current search or filters.
          </div>
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full text-left text-xs">
              <thead className="bg-slate-50 text-slate-500 uppercase tracking-wide text-[11px] border-b border-slate-200">
                <tr>
                  <th className="px-5 py-3 font-semibold">User</th>
                  <th className="px-4 py-3 font-semibold">Role</th>
                  <th className="px-4 py-3 font-semibold">Status</th>
                  <th className="px-4 py-3 font-semibold">Activity</th>
                  <th className="px-4 py-3 font-semibold">Created</th>
                  <th className="px-5 py-3 font-semibold text-right">Actions</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100">
                {users.map((u) => {
                  const isSelf = currentAdmin?.id === u.id;
                  const lastAdmin = isUserLastAdmin(u);
                  const disableToggle = isSelf || (u.is_active && lastAdmin);
                  return (
                    <tr key={u.id} className="hover:bg-slate-50/80 transition">
                      <td className="px-5 py-3.5">
                        <div className="flex items-center gap-3">
                          <div
                            className={`w-9 h-9 rounded-full flex items-center justify-center text-xs font-bold shrink-0 ${
                              u.role === 'administrator'
                                ? 'bg-slate-900 text-blue-300'
                                : 'bg-blue-100 text-blue-700'
                            }`}
                          >
                            {getInitials(u.full_name, u.username)}
                          </div>
                          <div className="min-w-0">
                            <div className="flex items-center gap-2">
                              <span className="font-semibold text-slate-900 truncate">
                                {u.full_name}
                              </span>
                              {isSelf && (
                                <span className="rounded-full bg-blue-100 text-blue-700 px-2 py-0.5 text-[10px] font-bold">
                                  YOU
                                </span>
                              )}
                            </div>
                            <p className="text-slate-500 truncate">
                              @{u.username} &middot; {u.email}
                            </p>
                          </div>
                        </div>
                      </td>
                      <td className="px-4 py-3.5 whitespace-nowrap">
                        <span
                          className={`inline-flex items-center gap-1 rounded-full px-2.5 py-1 text-[11px] font-semibold ${
                            u.role === 'administrator'
                              ? 'bg-slate-900 text-white'
                              : 'bg-blue-50 text-blue-700 border border-blue-200'
                          }`}
                        >
                          {u.role === 'administrator' && <Shield className="w-3 h-3 text-blue-300" />}
                          {u.role === 'administrator' ? 'Administrator' : 'Investigator'}
                        </span>
                      </td>
                      <td className="px-4 py-3.5 whitespace-nowrap">
                        <span
                          className={`inline-flex items-center gap-1 rounded-full px-2.5 py-1 text-[11px] font-semibold ${
                            u.is_active
                              ? 'bg-emerald-50 text-emerald-700 border border-emerald-200'
                              : 'bg-red-50 text-red-700 border border-red-200'
                          }`}
                        >
                          <span
                            className={`w-1.5 h-1.5 rounded-full ${
                              u.is_active ? 'bg-emerald-500' : 'bg-red-500'
                            }`}
                          />
                          {u.is_active ? 'Active' : 'Deactivated'}
                        </span>
                      </td>
                      <td className="px-4 py-3.5 whitespace-nowrap text-slate-600">
                        <span className="font-semibold text-slate-800">{u.evidence_uploaded_count}</span>{' '}
                        uploads &middot;{' '}
                        <span className="font-semibold text-slate-800">{u.evidence_custody_count}</span>{' '}
                        custody &middot;{' '}
                        <span className="font-semibold text-slate-800">{u.cases_member_count}</span>{' '}
                        cases
                      </td>
                      <td className="px-4 py-3.5 whitespace-nowrap text-slate-500">
                        {formatDateTime(u.created_at)}
                      </td>
                      <td className="px-5 py-3.5 whitespace-nowrap">
                        <div className="flex items-center justify-end gap-1.5">
                          <button
                            type="button"
                            onClick={() => setEditTarget(u)}
                            className="inline-flex items-center gap-1 rounded-lg border border-slate-200 hover:bg-slate-100 px-2.5 py-1.5 text-[11px] font-semibold text-slate-700 cursor-pointer"
                            title="Edit user"
                          >
                            <Pencil className="w-3 h-3" />
                            Edit
                          </button>
                          <button
                            type="button"
                            onClick={() => setResetTarget(u)}
                            className="inline-flex items-center gap-1 rounded-lg border border-slate-200 hover:bg-slate-100 px-2.5 py-1.5 text-[11px] font-semibold text-slate-700 cursor-pointer"
                            title="Reset password"
                          >
                            <KeyRound className="w-3 h-3" />
                            Reset
                          </button>
                          <button
                            type="button"
                            disabled={disableToggle}
                            onClick={() => setStatusTarget(u)}
                            title={
                              isSelf
                                ? 'Cannot deactivate your own account'
                                : u.is_active && lastAdmin
                                  ? 'Cannot deactivate the last active admin'
                                  : u.is_active
                                    ? 'Deactivate account'
                                    : 'Reactivate account'
                            }
                            className={`inline-flex items-center gap-1 rounded-lg px-2.5 py-1.5 text-[11px] font-semibold border transition ${
                              disableToggle
                                ? 'border-slate-100 bg-slate-50 text-slate-300 cursor-not-allowed'
                                : u.is_active
                                  ? 'border-red-200 bg-red-50 text-red-700 hover:bg-red-100 cursor-pointer'
                                  : 'border-emerald-200 bg-emerald-50 text-emerald-700 hover:bg-emerald-100 cursor-pointer'
                            }`}
                          >
                            {u.is_active ? <UserX className="w-3 h-3" /> : <UserCheck className="w-3 h-3" />}
                            {u.is_active ? 'Deactivate' : 'Activate'}
                          </button>
                        </div>
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        )}

        {/* Pagination */}
        {total > PAGE_SIZE && (
          <div className="px-5 py-3 border-t border-slate-200 bg-slate-50/70 flex items-center justify-between text-xs text-slate-600">
            <span>
              Showing <strong>{page * PAGE_SIZE + 1}</strong>–
              <strong>{Math.min((page + 1) * PAGE_SIZE, total)}</strong> of <strong>{total}</strong>{' '}
              accounts
            </span>
            <div className="flex items-center gap-2">
              <button
                type="button"
                disabled={page === 0}
                onClick={() => setPage((p) => Math.max(0, p - 1))}
                className="inline-flex items-center gap-1 rounded-lg border border-slate-200 bg-white px-2.5 py-1.5 font-semibold disabled:opacity-40 cursor-pointer disabled:cursor-not-allowed"
              >
                <ChevronLeft className="w-3.5 h-3.5" /> Prev
              </button>
              <span className="font-mono">
                {page + 1} / {totalPages}
              </span>
              <button
                type="button"
                disabled={page + 1 >= totalPages}
                onClick={() => setPage((p) => p + 1)}
                className="inline-flex items-center gap-1 rounded-lg border border-slate-200 bg-white px-2.5 py-1.5 font-semibold disabled:opacity-40 cursor-pointer disabled:cursor-not-allowed"
              >
                Next <ChevronRight className="w-3.5 h-3.5" />
              </button>
            </div>
          </div>
        )}
      </div>

      {/* Modals */}
      {showCreate && (
        <ModalShell
          title="Create User Account"
          subtitle="Admin-only provisioning. Public registration stays locked to Investigator."
          onClose={() => setShowCreate(false)}
        >
          <CreateUserForm
            onCancel={() => setShowCreate(false)}
            onSuccess={handleActionSuccess}
          />
        </ModalShell>
      )}

      {editTarget && (
        <ModalShell
          title={`Edit User — ${editTarget.username}`}
          subtitle={`User ID #${editTarget.id}`}
          onClose={() => setEditTarget(null)}
        >
          <EditUserForm
            key={editTarget.id}
            target={editTarget}
            isSelf={currentAdmin?.id === editTarget.id}
            isLastAdmin={isUserLastAdmin(editTarget)}
            onCancel={() => setEditTarget(null)}
            onSuccess={handleActionSuccess}
          />
        </ModalShell>
      )}

      {resetTarget && (
        <ModalShell
          title={`Reset Password — ${resetTarget.username}`}
          subtitle="Sets a new Argon2id-hashed password immediately."
          onClose={() => setResetTarget(null)}
        >
          <ResetPasswordForm
            key={resetTarget.id}
            target={resetTarget}
            onCancel={() => setResetTarget(null)}
            onSuccess={handleActionSuccess}
          />
        </ModalShell>
      )}

      {statusTarget && (
        <ModalShell
          title={statusTarget.is_active ? 'Deactivate Account' : 'Reactivate Account'}
          subtitle={`@${statusTarget.username} (${statusTarget.email})`}
          onClose={() => setStatusTarget(null)}
        >
          <div className="space-y-4">
            <p className="text-sm text-slate-600 leading-relaxed">
              {statusTarget.is_active
                ? 'Deactivating this account blocks login immediately. All preserved evidence, cases, and chain-of-custody records remain intact and auditable.'
                : 'Reactivating this account will restore their ability to sign in with their existing credentials.'}
            </p>
            <div className="flex justify-end gap-2">
              <button
                type="button"
                onClick={() => setStatusTarget(null)}
                className="px-4 py-2 rounded-xl border border-slate-300 text-xs font-semibold text-slate-700 hover:bg-slate-50 cursor-pointer"
              >
                Cancel
              </button>
              <button
                type="button"
                disabled={statusBusy}
                onClick={handleConfirmToggleStatus}
                className={`inline-flex items-center gap-1.5 px-4 py-2 rounded-xl text-xs font-semibold text-white cursor-pointer disabled:opacity-60 ${
                  statusTarget.is_active
                    ? 'bg-red-600 hover:bg-red-700'
                    : 'bg-emerald-600 hover:bg-emerald-700'
                }`}
              >
                {statusBusy && <Loader2 className="w-3.5 h-3.5 animate-spin" />}
                {statusTarget.is_active ? 'Deactivate Account' : 'Activate Account'}
              </button>
            </div>
          </div>
        </ModalShell>
      )}
    </div>
  );
}
