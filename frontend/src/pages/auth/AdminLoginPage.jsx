import { useState } from 'react';
import { Link, Navigate, useNavigate } from 'react-router-dom';
import { AlertCircle, Eye, EyeOff, Loader2, ShieldAlert } from 'lucide-react';
import AuthShell from './AuthShell';
import { useAuth } from '../../context/AuthContext';
import { getDashboardPath } from '../../utils/authHelpers';

export default function AdminLoginPage() {
  const { isAuthenticated, user, loading, loginAdmin } = useAuth();
  const navigate = useNavigate();

  const [username, setUsername] = useState('');
  const [password, setPassword] = useState('');
  const [showPassword, setShowPassword] = useState(false);
  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState('');

  if (!loading && isAuthenticated && user) {
    return <Navigate to={getDashboardPath(user.role)} replace />;
  }

  const handleSubmit = async (e) => {
    e.preventDefault();
    setError('');

    if (!username.trim() || !password) {
      setError('Please enter your administrator username/email and password.');
      return;
    }

    setSubmitting(true);
    const result = await loginAdmin({ username, password });
    setSubmitting(false);

    if (!result.ok) {
      setError(result.error);
      return;
    }

    navigate('/admin/dashboard', { replace: true });
  };

  return (
    <AuthShell
      badge="Admin Portal"
      title="Administrator Sign In"
      subtitle="Authorized administrators only. Public registration is disabled for this role."
      isAdmin
    >
      {error && (
        <div
          className="mb-4 p-3 rounded-lg bg-red-50 border border-red-200 text-red-700 text-sm flex items-start gap-2.5"
          role="alert"
        >
          <AlertCircle className="w-4 h-4 mt-0.5 shrink-0 text-red-600" />
          <span>{error}</span>
        </div>
      )}

      <form onSubmit={handleSubmit} className="space-y-4" noValidate>
        <div>
          <label
            htmlFor="admin-username"
            className="block text-xs font-semibold uppercase tracking-wide text-slate-600 mb-1.5"
          >
            Administrator Username or Email
          </label>
          <input
            id="admin-username"
            type="text"
            autoComplete="username"
            required
            value={username}
            onChange={(e) => setUsername(e.target.value)}
            placeholder="Enter administrator username or email"
            className="w-full px-3.5 py-2.5 rounded-lg border border-slate-300 bg-slate-50 text-sm text-slate-900 placeholder:text-slate-400 focus:bg-white focus:border-blue-600 focus:ring-2 focus:ring-blue-500/20 focus:outline-none transition"
          />
        </div>

        <div>
          <label
            htmlFor="admin-password"
            className="block text-xs font-semibold uppercase tracking-wide text-slate-600 mb-1.5"
          >
            Password
          </label>
          <div className="relative">
            <input
              id="admin-password"
              type={showPassword ? 'text' : 'password'}
              autoComplete="current-password"
              required
              value={password}
              onChange={(e) => setPassword(e.target.value)}
              placeholder="Enter administrator password"
              className="w-full px-3.5 py-2.5 pr-10 rounded-lg border border-slate-300 bg-slate-50 text-sm text-slate-900 placeholder:text-slate-400 focus:bg-white focus:border-blue-600 focus:ring-2 focus:ring-blue-500/20 focus:outline-none transition"
            />
            <button
              type="button"
              onClick={() => setShowPassword((prev) => !prev)}
              className="absolute right-2.5 top-1/2 -translate-y-1/2 p-1 text-slate-400 hover:text-slate-600 cursor-pointer"
              aria-label={showPassword ? 'Hide password' : 'Show password'}
            >
              {showPassword ? <EyeOff className="w-4 h-4" /> : <Eye className="w-4 h-4" />}
            </button>
          </div>
        </div>

        <button
          type="submit"
          disabled={submitting}
          className="w-full inline-flex items-center justify-center gap-2 px-4 py-2.5 rounded-lg bg-[#0F172A] hover:bg-slate-800 disabled:bg-slate-500 text-white text-sm font-semibold shadow-sm transition-colors cursor-pointer disabled:cursor-not-allowed"
        >
          {submitting ? (
            <>
              <Loader2 className="w-4 h-4 animate-spin" />
              Verifying credentials...
            </>
          ) : (
            <>
              <ShieldAlert className="w-4 h-4 text-blue-400" />
              Sign In to Admin Console
            </>
          )}
        </button>
      </form>

      <div className="mt-6 pt-5 border-t border-slate-200 text-center text-sm space-y-2">
        <p className="text-xs text-slate-500">
          Need a regular investigator account?{' '}
          <Link to="/login" className="font-semibold text-blue-600 hover:text-blue-700">
            Go to User Login
          </Link>
        </p>
      </div>
    </AuthShell>
  );
}
