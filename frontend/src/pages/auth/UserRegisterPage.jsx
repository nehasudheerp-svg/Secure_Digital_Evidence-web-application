import { useState } from 'react';
import { Link, Navigate, useNavigate } from 'react-router-dom';
import { AlertCircle, Eye, EyeOff, Info, Loader2, UserPlus } from 'lucide-react';
import AuthShell from './AuthShell';
import { useAuth } from '../../context/AuthContext';
import { getDashboardPath } from '../../utils/authHelpers';

const USERNAME_PATTERN = /^[a-zA-Z0-9_.-]+$/;

export default function UserRegisterPage() {
  const { isAuthenticated, user, loading, registerUser } = useAuth();
  const navigate = useNavigate();

  const [form, setForm] = useState({
    full_name: '',
    username: '',
    email: '',
    password: '',
    confirmPassword: '',
  });
  const [showPassword, setShowPassword] = useState(false);
  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState('');

  if (!loading && isAuthenticated && user) {
    return <Navigate to={getDashboardPath(user.role)} replace />;
  }

  const updateField = (field) => (e) => {
    setForm((prev) => ({ ...prev, [field]: e.target.value }));
  };

  const handleSubmit = async (e) => {
    e.preventDefault();
    setError('');

    const fullName = form.full_name.trim();
    const username = form.username.trim();
    const email = form.email.trim();

    if (fullName.length < 2) {
      setError('Full name must be at least 2 characters long.');
      return;
    }
    if (username.length < 3 || !USERNAME_PATTERN.test(username)) {
      setError(
        'Username must be at least 3 characters and use only letters, numbers, dots, underscores, or hyphens.',
      );
      return;
    }
    if (!email.includes('@') || !email.split('@')[1]?.includes('.')) {
      setError('Please enter a valid email address.');
      return;
    }
    if (form.password.length < 8) {
      setError('Password must be at least 8 characters long.');
      return;
    }
    if (form.password !== form.confirmPassword) {
      setError('Passwords do not match.');
      return;
    }

    setSubmitting(true);
    const result = await registerUser({
      full_name: fullName,
      username,
      email,
      password: form.password,
    });
    setSubmitting(false);

    if (!result.ok) {
      setError(result.error);
      return;
    }

    navigate('/login', {
      replace: true,
      state: {
        registeredMessage: 'Account created successfully! Please sign in with your credentials.',
      },
    });
  };

  return (
    <AuthShell
      badge="User Registration"
      title="Create a user account"
      subtitle="Register as a standard investigator user. Admin accounts cannot be created publicly."
    >
      <div className="mb-4 p-3 rounded-lg bg-blue-50 border border-blue-200 text-blue-800 text-xs flex items-start gap-2.5">
        <Info className="w-4 h-4 mt-0.5 shrink-0 text-blue-600" />
        <span>
          Public registration creates a standard <strong>User / Investigator</strong> account only.
          Administrator access is provisioned privately.
        </span>
      </div>

      {error && (
        <div
          className="mb-4 p-3 rounded-lg bg-red-50 border border-red-200 text-red-700 text-sm flex items-start gap-2.5"
          role="alert"
        >
          <AlertCircle className="w-4 h-4 mt-0.5 shrink-0 text-red-600" />
          <span>{error}</span>
        </div>
      )}

      <form onSubmit={handleSubmit} className="space-y-3.5" noValidate>
        <div>
          <label
            htmlFor="reg-fullname"
            className="block text-xs font-semibold uppercase tracking-wide text-slate-600 mb-1"
          >
            Full Name
          </label>
          <input
            id="reg-fullname"
            type="text"
            autoComplete="name"
            required
            value={form.full_name}
            onChange={updateField('full_name')}
            placeholder="e.g., Priya Nair"
            className="w-full px-3.5 py-2.5 rounded-lg border border-slate-300 bg-slate-50 text-sm text-slate-900 placeholder:text-slate-400 focus:bg-white focus:border-blue-600 focus:ring-2 focus:ring-blue-500/20 focus:outline-none transition"
          />
        </div>

        <div>
          <label
            htmlFor="reg-username"
            className="block text-xs font-semibold uppercase tracking-wide text-slate-600 mb-1"
          >
            Username
          </label>
          <input
            id="reg-username"
            type="text"
            autoComplete="username"
            required
            value={form.username}
            onChange={updateField('username')}
            placeholder="e.g., priya.nair"
            className="w-full px-3.5 py-2.5 rounded-lg border border-slate-300 bg-slate-50 text-sm text-slate-900 placeholder:text-slate-400 focus:bg-white focus:border-blue-600 focus:ring-2 focus:ring-blue-500/20 focus:outline-none transition"
          />
        </div>

        <div>
          <label
            htmlFor="reg-email"
            className="block text-xs font-semibold uppercase tracking-wide text-slate-600 mb-1"
          >
            Email Address
          </label>
          <input
            id="reg-email"
            type="email"
            autoComplete="email"
            required
            value={form.email}
            onChange={updateField('email')}
            placeholder="name@organization.edu"
            className="w-full px-3.5 py-2.5 rounded-lg border border-slate-300 bg-slate-50 text-sm text-slate-900 placeholder:text-slate-400 focus:bg-white focus:border-blue-600 focus:ring-2 focus:ring-blue-500/20 focus:outline-none transition"
          />
        </div>

        <div>
          <label
            htmlFor="reg-password"
            className="block text-xs font-semibold uppercase tracking-wide text-slate-600 mb-1"
          >
            Password
          </label>
          <div className="relative">
            <input
              id="reg-password"
              type={showPassword ? 'text' : 'password'}
              autoComplete="new-password"
              required
              value={form.password}
              onChange={updateField('password')}
              placeholder="Minimum 8 characters"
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

        <div>
          <label
            htmlFor="reg-confirm-password"
            className="block text-xs font-semibold uppercase tracking-wide text-slate-600 mb-1"
          >
            Confirm Password
          </label>
          <input
            id="reg-confirm-password"
            type={showPassword ? 'text' : 'password'}
            autoComplete="new-password"
            required
            value={form.confirmPassword}
            onChange={updateField('confirmPassword')}
            placeholder="Re-enter your password"
            className="w-full px-3.5 py-2.5 rounded-lg border border-slate-300 bg-slate-50 text-sm text-slate-900 placeholder:text-slate-400 focus:bg-white focus:border-blue-600 focus:ring-2 focus:ring-blue-500/20 focus:outline-none transition"
          />
        </div>

        <button
          type="submit"
          disabled={submitting}
          className="w-full mt-2 inline-flex items-center justify-center gap-2 px-4 py-2.5 rounded-lg bg-blue-600 hover:bg-blue-700 disabled:bg-blue-400 text-white text-sm font-semibold shadow-sm shadow-blue-600/25 transition-colors cursor-pointer disabled:cursor-not-allowed"
        >
          {submitting ? (
            <>
              <Loader2 className="w-4 h-4 animate-spin" />
              Creating account...
            </>
          ) : (
            <>
              <UserPlus className="w-4 h-4" />
              Register User Account
            </>
          )}
        </button>
      </form>

      <div className="mt-6 pt-5 border-t border-slate-200 text-center text-sm">
        <p className="text-slate-600">
          Already have an account?{' '}
          <Link to="/login" className="font-semibold text-blue-600 hover:text-blue-700">
            Sign In
          </Link>
        </p>
      </div>
    </AuthShell>
  );
}
