import {
  Calendar,
  CheckCircle2,
  Mail,
  Monitor,
  Moon,
  Shield,
  Sun,
  User as UserIcon,
} from 'lucide-react';
import { useAuth } from '../context/AuthContext';
import { useTheme } from '../context/useTheme';
import { formatRoleLabel } from '../utils/authHelpers';
import { formatDateTime } from '../utils/evidenceHelpers';

export default function ProfileView({ title = 'Account Profile' }) {
  const { user } = useAuth();
  const { portalScope, themeMode, setThemeMode, resolvedTheme } = useTheme();

  if (!user) return null;

  const createdDate = user.created_at
    ? formatDateTime(user.created_at)
    : 'Unavailable';

  const details = [
    { icon: UserIcon, label: 'Full Name', value: user.full_name },
    { icon: UserIcon, label: 'Username', value: `@${user.username}` },
    { icon: Mail, label: 'Email Address', value: user.email },
    { icon: Shield, label: 'Assigned Role', value: formatRoleLabel(user.role) },
    { icon: Calendar, label: 'Account Created', value: createdDate },
    {
      icon: CheckCircle2,
      label: 'Account Status',
      value: user.is_active ? 'Active' : 'Inactive',
    },
  ];

  return (
    <div className="space-y-6">
      <div className="bg-white rounded-2xl border border-slate-200 overflow-hidden shadow-sm">
        <div className="bg-gradient-to-r from-[#0B1220] to-[#1E3A8A] px-6 py-8 text-white">
          <p className="text-[11px] font-semibold uppercase tracking-[0.2em] text-blue-300">
            Authenticated Session
          </p>
          <h2 className="mt-1.5 text-2xl font-bold">{title}</h2>
          <p className="mt-1 text-sm text-blue-100/85">
            Profile information retrieved directly from FastAPI (`/api/auth/me`).
          </p>
        </div>

        <div className="p-6 grid grid-cols-1 md:grid-cols-2 gap-4">
          {details.map(({ icon: Icon, label, value }) => (
            <div
              key={label}
              className="p-4 rounded-xl bg-slate-50 border border-slate-200 flex items-start gap-3"
            >
              <div className="w-9 h-9 rounded-lg bg-blue-50 border border-blue-200 flex items-center justify-center shrink-0">
                <Icon className="w-4 h-4 text-blue-600" />
              </div>
              <div className="min-w-0">
                <p className="text-[11px] font-semibold uppercase tracking-wide text-slate-500">
                  {label}
                </p>
                <p className="mt-0.5 text-sm font-semibold text-slate-900 break-words">
                  {value}
                </p>
              </div>
            </div>
          ))}
        </div>
      </div>

      {/* Portal-scoped Theme Preference */}
      <div className="bg-white rounded-2xl border border-slate-200 p-6 shadow-sm space-y-4">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <div>
            <h3 className="text-base font-bold text-slate-900">
              {portalScope === 'admin' ? 'Admin Portal Theme' : 'Appearance & Theme'}
            </h3>
            <p className="text-xs text-slate-500 mt-0.5">
              {portalScope === 'admin'
                ? 'Applies only to the Admin Console. Investigator/User theme stays independent.'
                : 'Choose Light, Dark, or System mode for your Investigator workspace.'}
            </p>
          </div>
          <span className="inline-flex items-center gap-1.5 rounded-full bg-blue-50 border border-blue-200 px-3 py-1 text-[11px] font-semibold text-blue-700">
            {resolvedTheme === 'dark' ? <Moon className="w-3 h-3" /> : <Sun className="w-3 h-3" />}
            Active: {resolvedTheme === 'dark' ? 'Dark' : 'Light'}
          </span>
        </div>

        <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
          {[
            { id: 'light', label: 'Light Mode', icon: Sun, desc: 'Clean bright workspace' },
            { id: 'dark', label: 'Dark Mode', icon: Moon, desc: 'Low-glare dark navy' },
            { id: 'system', label: 'System Default', icon: Monitor, desc: 'Match your device OS' },
          ].map(({ id, label, icon: Icon, desc }) => {
            const active = themeMode === id;
            return (
              <button
                key={id}
                type="button"
                onClick={() => setThemeMode(id)}
                className={`rounded-xl border p-4 text-left transition cursor-pointer ${
                  active
                    ? 'border-blue-600 bg-blue-50 text-blue-800 ring-1 ring-blue-500'
                    : 'border-slate-200 bg-slate-50 hover:bg-slate-100 text-slate-700'
                }`}
              >
                <Icon className={`w-5 h-5 mb-2 ${active ? 'text-blue-600' : 'text-slate-400'}`} />
                <p className="text-sm font-bold">{label}</p>
                <p className="text-xs text-slate-500 mt-0.5">{desc}</p>
              </button>
            );
          })}
        </div>
      </div>
    </div>
  );
}
