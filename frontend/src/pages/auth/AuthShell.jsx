import { Link } from 'react-router-dom';
import { ArrowLeft, Lock, ShieldCheck, Fingerprint, Cpu } from 'lucide-react';

export default function AuthShell({
  badge,
  title,
  subtitle,
  isAdmin = false,
  children,
}) {
  return (
    <div className="min-h-screen bg-[#070D19] text-slate-100 flex flex-col lg:flex-row font-sans">
      {/* Left Cybersecurity Info Panel */}
      <aside className="hidden lg:flex lg:w-[46%] xl:w-[48%] relative overflow-hidden bg-gradient-to-br from-[#0B1220] via-[#0F1A30] to-[#0A162E] border-r border-slate-800/80 p-10 xl:p-14 flex-col justify-between">
        <div
          className="pointer-events-none absolute inset-0 opacity-25"
          style={{
            backgroundImage:
              'linear-gradient(to right, rgba(59,130,246,0.16) 1px, transparent 1px), linear-gradient(to bottom, rgba(59,130,246,0.16) 1px, transparent 1px)',
            backgroundSize: '42px 42px',
          }}
        />
        <div className="pointer-events-none absolute -top-28 -left-24 w-96 h-96 rounded-full bg-blue-600/20 blur-3xl" />
        <div className="pointer-events-none absolute -bottom-24 right-0 w-80 h-80 rounded-full bg-cyan-500/10 blur-3xl" />

        <div className="relative z-10">
          <Link
            to="/"
            className="inline-flex items-center gap-2 text-xs font-medium text-slate-400 hover:text-blue-300 transition-colors mb-10"
          >
            <ArrowLeft className="w-3.5 h-3.5" />
            Back to Project Overview
          </Link>

          <div className="flex items-center gap-3 mb-8">
            <div className="w-11 h-11 rounded-xl bg-gradient-to-br from-blue-500 to-blue-700 flex items-center justify-center shadow-lg shadow-blue-900/50">
              <ShieldCheck className="w-6 h-6 text-white" />
            </div>
            <div>
              <p className="text-[11px] font-semibold uppercase tracking-[0.2em] text-blue-400">
                Cyber Forensic Security
              </p>
              <p className="text-base font-bold text-white">
                Digital Evidence Preservation
              </p>
            </div>
          </div>

          <h2 className="text-3xl xl:text-4xl font-bold tracking-tight text-white leading-tight max-w-md">
            {isAdmin
              ? 'Restricted Administrator Oversight Console'
              : 'Tamper-Evident Evidence Preservation Portal'}
          </h2>
          <p className="mt-4 text-sm text-slate-300/90 leading-relaxed max-w-md">
            {isAdmin
              ? 'Authenticate with an authorized administrator account to oversee platform users, ledger validation, and forensic audit trails.'
              : 'Secure authentication powered by Argon2id password hashing, JWT session tokens, and role-based access control connected directly to the FastAPI backend.'}
          </p>

          <div className="mt-10 space-y-4 max-w-md">
            {[
              {
                icon: Lock,
                label: 'JWT & Role-Based Access Control',
                desc: 'Sessions are validated directly via /api/auth/me on every load.',
              },
              {
                icon: Fingerprint,
                label: 'SHA-256 Chain Integrity',
                desc: 'Cryptographic hashes anchor evidence to a tamper-evident ledger.',
              },
              {
                icon: Cpu,
                label: 'LSTM & AI-Assisted Architecture',
                desc: 'Modular forensic platform designed for academic evaluation.',
              },
            ].map(({ icon: Icon, label, desc }) => (
              <div
                key={label}
                className="flex items-start gap-3.5 p-3.5 rounded-xl bg-slate-900/60 border border-slate-800/80 backdrop-blur-xs"
              >
                <div className="w-9 h-9 rounded-lg bg-blue-500/15 border border-blue-500/30 flex items-center justify-center shrink-0">
                  <Icon className="w-4 h-4 text-blue-400" />
                </div>
                <div>
                  <p className="text-sm font-semibold text-white">{label}</p>
                  <p className="text-xs text-slate-400 mt-0.5">{desc}</p>
                </div>
              </div>
            ))}
          </div>
        </div>

        <p className="relative z-10 text-xs text-slate-500 mt-10">
          Academic Project &bull; Centralized SQLite Blockchain Simulation &bull; Secure FastAPI Auth
        </p>
      </aside>

      {/* Right Auth Form Container */}
      <main className="flex-1 flex flex-col justify-center items-center px-5 py-10 sm:px-8 bg-[#F1F5F9] text-slate-900">
        <div className="w-full max-w-md">
          <div className="lg:hidden flex items-center justify-between mb-6">
            <Link
              to="/"
              className="inline-flex items-center gap-1.5 text-xs font-semibold text-slate-600 hover:text-blue-600"
            >
              <ArrowLeft className="w-3.5 h-3.5" />
              Home
            </Link>
            <span className="inline-flex items-center gap-1.5 text-xs font-bold text-[#0F172A]">
              <ShieldCheck className="w-4 h-4 text-blue-600" />
              EvidenceVault
            </span>
          </div>

          <div className="bg-white rounded-2xl border border-slate-200 shadow-xl shadow-slate-900/5 p-6 sm:p-8">
            <div className="mb-6">
              <span
                className={`inline-flex items-center gap-1.5 px-2.5 py-1 rounded-full text-[11px] font-semibold uppercase tracking-wider border ${
                  isAdmin
                    ? 'bg-slate-900 text-blue-300 border-slate-800'
                    : 'bg-blue-50 text-blue-700 border-blue-200'
                }`}
              >
                <span
                  className={`w-1.5 h-1.5 rounded-full ${
                    isAdmin ? 'bg-blue-400' : 'bg-blue-600'
                  }`}
                />
                {badge}
              </span>
              <h1 className="mt-3 text-2xl font-bold tracking-tight text-slate-900">
                {title}
              </h1>
              <p className="mt-1.5 text-sm text-slate-500">{subtitle}</p>
            </div>

            {children}
          </div>
        </div>
      </main>
    </div>
  );
}
