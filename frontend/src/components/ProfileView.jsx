import { Calendar, CheckCircle2, Mail, Shield, User as UserIcon } from 'lucide-react';
import { useAuth } from '../context/AuthContext';
import { formatRoleLabel } from '../utils/authHelpers';
import { formatDateTime } from '../utils/evidenceHelpers';

export default function ProfileView({ title = 'Account Profile' }) {
  const { user } = useAuth();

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
    </div>
  );
}
