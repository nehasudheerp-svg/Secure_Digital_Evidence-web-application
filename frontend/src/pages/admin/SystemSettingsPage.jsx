import { useEffect, useMemo, useState } from 'react';
import {
  AlertCircle,
  AlertTriangle,
  Blocks,
  Bot,
  Check,
  CheckCircle2,
  ClipboardCopy,
  Clock,
  Copy,
  Cpu,
  Database,
  Download,
  FileSpreadsheet,
  HardDrive,
  Loader2,
  Lock,
  Monitor,
  Moon,
  RefreshCw,
  ScrollText,
  Search,
  Server,
  Settings,
  ShieldCheck,
  Sun,
  Upload,
} from 'lucide-react';
import { getRecentAuditLogs, getSystemSettings } from '../../api/adminSettingsApi';
import { extractApiError } from '../../api/axiosClient';
import { validateBlockchainChain } from '../../api/blockchainApi';
import { useTheme } from '../../context/useTheme';
import { formatDateTime, formatFileSize } from '../../utils/evidenceHelpers';

function StatusPill({ ok, okLabel = 'Configured', warnLabel = 'Attention Needed' }) {
  return (
    <span
      className={`inline-flex items-center gap-1 rounded-full px-2.5 py-0.5 text-[11px] font-semibold border ${
        ok
          ? 'bg-emerald-50 text-emerald-700 border-emerald-200'
          : 'bg-amber-50 text-amber-800 border-amber-200'
      }`}
    >
      {ok ? <CheckCircle2 className="w-3 h-3" /> : <AlertTriangle className="w-3 h-3" />}
      {ok ? okLabel : warnLabel}
    </span>
  );
}

function KVRow({ label, value, mono = false }) {
  return (
    <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-1 py-2.5 border-b border-slate-100 last:border-b-0 text-xs">
      <span className="text-slate-500 font-medium">{label}</span>
      <span className={`text-slate-900 font-semibold break-all ${mono ? 'font-mono text-[11px]' : ''}`}>
        {value}
      </span>
    </div>
  );
}

function SectionCard({ icon: Icon, title, badge, children }) {
  return (
    <div className="rounded-2xl bg-white border border-slate-200 shadow-sm overflow-hidden">
      <div className="px-5 py-4 border-b border-slate-100 flex flex-wrap items-center justify-between gap-2 bg-slate-50/70">
        <div className="flex items-center gap-2.5">
          <div className="w-8 h-8 rounded-lg bg-slate-900 text-blue-400 flex items-center justify-center">
            <Icon className="w-4 h-4" />
          </div>
          <h2 className="text-sm font-bold text-slate-900">{title}</h2>
        </div>
        {badge}
      </div>
      <div className="p-5">{children}</div>
    </div>
  );
}

function downloadTextFile(content, filename, mimeType) {
  const blob = new Blob([content], { type: mimeType });
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = url;
  a.download = filename;
  document.body.appendChild(a);
  a.click();
  a.remove();
  setTimeout(() => URL.revokeObjectURL(url), 1000);
}

function csvEscape(val) {
  const str = String(val ?? '');
  if (str.includes(',') || str.includes('"') || str.includes('\n')) {
    return `"${str.replace(/"/g, '""')}"`;
  }
  return str;
}

export default function SystemSettingsPage() {
  const {
    themeMode,
    setThemeMode,
    resolvedTheme,
    density,
    setDensity,
    autoRefreshSec,
    setAutoRefreshSec,
    preferUtc,
    setPreferUtc,
  } = useTheme();

  const [settings, setSettings] = useState(null);
  const [auditLogs, setAuditLogs] = useState([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');
  const [toast, setToast] = useState('');
  const [refreshTick, setRefreshTick] = useState(0);

  // Quick tools state
  const [validatingChain, setValidatingChain] = useState(false);
  const [chainResult, setChainResult] = useState(null);
  const [copiedKey, setCopiedKey] = useState('');

  // Audit log filters
  const [auditSearch, setAuditSearch] = useState('');
  const [auditActionFilter, setAuditActionFilter] = useState('ALL');

  const flashToast = (msg) => {
    setToast(msg);
    setTimeout(() => setToast(''), 3000);
  };

  useEffect(() => {
    let active = true;
    Promise.all([getSystemSettings(), getRecentAuditLogs(100)])
      .then(([cfg, logs]) => {
        if (!active) return;
        setSettings(cfg);
        setAuditLogs(logs.entries || []);
        setError('');
      })
      .catch((err) => {
        if (!active) return;
        setError(extractApiError(err, 'Failed to load system settings.'));
      })
      .finally(() => {
        if (active) setLoading(false);
      });
    return () => {
      active = false;
    };
  }, [refreshTick]);

  // Optional auto-refresh interval
  useEffect(() => {
    if (!autoRefreshSec) return undefined;
    const id = setInterval(() => setRefreshTick((t) => t + 1), autoRefreshSec * 1000);
    return () => clearInterval(id);
  }, [autoRefreshSec]);

  const auditActions = useMemo(() => {
    const set = new Set();
    auditLogs.forEach((e) => {
      if (e.action) set.add(e.action);
    });
    return ['ALL', ...Array.from(set).sort()];
  }, [auditLogs]);

  const filteredAuditLogs = useMemo(() => {
    const q = auditSearch.trim().toLowerCase();
    return auditLogs.filter((entry) => {
      if (auditActionFilter !== 'ALL' && entry.action !== auditActionFilter) return false;
      if (!q) return true;
      return (
        String(entry.action || '').toLowerCase().includes(q) ||
        String(entry.description || '').toLowerCase().includes(q) ||
        String(entry.evidence_id || '').toLowerCase().includes(q) ||
        String(entry.user_id || '').toLowerCase().includes(q)
      );
    });
  }, [auditLogs, auditSearch, auditActionFilter]);

  const handleCopy = async (text, key, label) => {
    try {
      await navigator.clipboard.writeText(text);
      setCopiedKey(key);
      flashToast(`Copied ${label} to clipboard.`);
      setTimeout(() => setCopiedKey(''), 1800);
    } catch {
      setError('Clipboard access was denied by the browser.');
    }
  };

  const handleValidateChain = async () => {
    setValidatingChain(true);
    setChainResult(null);
    setError('');
    try {
      const res = await validateBlockchainChain();
      setChainResult(res);
      setRefreshTick((t) => t + 1);
    } catch (err) {
      setError(extractApiError(err, 'Failed to validate blockchain ledger.'));
    } finally {
      setValidatingChain(false);
    }
  };

  const handleExportDiagnostics = () => {
    if (!settings) return;
    const snapshot = {
      exported_at: new Date().toISOString(),
      theme_mode: themeMode,
      density,
      ...settings,
    };
    const stamp = new Date().toISOString().replace(/[:.]/g, '-').slice(0, 19);
    downloadTextFile(
      JSON.stringify(snapshot, null, 2),
      `system_diagnostics_${stamp}.json`,
      'application/json',
    );
    flashToast('Exported sanitized diagnostics JSON.');
  };

  const handleExportAuditCsv = () => {
    const header = ['timestamp', 'action', 'user_id', 'evidence_id', 'ip_address', 'description'];
    const lines = [
      header.join(','),
      ...filteredAuditLogs.map((e) =>
        [
          csvEscape(e.timestamp),
          csvEscape(e.action),
          csvEscape(e.user_id),
          csvEscape(e.evidence_id),
          csvEscape(e.ip_address),
          csvEscape(e.description),
        ].join(','),
      ),
    ];
    const stamp = new Date().toISOString().replace(/[:.]/g, '-').slice(0, 19);
    downloadTextFile(lines.join('\n'), `system_audit_log_${stamp}.csv`, 'text/csv;charset=utf-8');
    flashToast(`Exported ${filteredAuditLogs.length} audit log row(s) as CSV.`);
  };

  const handleCopyEnvTemplate = () => {
    const lines = [
      'DATABASE_URL=sqlite:///./evidence.db',
      'JWT_SECRET_KEY=<generate-a-32+-char-random-secret>',
      'ACCESS_TOKEN_EXPIRE_MINUTES=30',
      'MAX_UPLOAD_SIZE_MB=100',
      'OPENAI_API_KEY=<your-openrouter-or-openai-key>',
      'OPENAI_MODEL=openrouter/free',
      'CORS_ORIGINS=http://localhost:5173',
    ];
    handleCopy(lines.join('\n'), 'env', '.env template');
  };

  const formatDisplayTime = (iso) => {
    if (!iso) return '—';
    if (preferUtc) {
      const d = new Date(iso);
      if (Number.isNaN(d.getTime())) return String(iso);
      return `${d.toISOString().replace('T', ' ').slice(0, 19)} UTC`;
    }
    return formatDateTime(iso);
  };

  const app = settings?.application || {};
  const policy = settings?.upload_policy || {};
  const sec = settings?.security || {};
  const dbb = settings?.database_and_blockchain || {};
  const integ = settings?.integrations || {};
  const ai = integ.ai_chatbot || {};
  const stego = integ.steganography || {};
  const storage = settings?.storage_usage || {};
  const counts = settings?.counts || {};
  const warnings = settings?.warnings || [];

  const summaryText = settings
    ? [
        `${app.app_name} v${app.version}`,
        `Python: ${app.python_version} | DB: ${dbb.database_status} (${dbb.database_dialect})`,
        `Blockchain: ${dbb.blockchain_valid ? 'VALID' : 'INVALID'} (${dbb.total_blocks} blocks)`,
        `AI Assistant: ${ai.openai_configured ? `${ai.provider} (${ai.model})` : 'Fallback'}`,
        `LSTM Stego: ${stego.model_trained ? `Ready (${stego.param_count} params)` : 'Not loaded'}`,
        `Upload Limit: ${policy.max_upload_size_mb} MB | Fragment: ${formatFileSize(policy.fragment_size_bytes)}`,
        `Counts: ${counts.users} users, ${counts.cases} cases, ${counts.evidence_active} active evidence, ${counts.evidence_deleted} deleted`,
      ].join('\n')
    : '';

  return (
    <div className="space-y-6">
      {/* Header */}
      <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-4">
        <div>
          <div className="inline-flex items-center gap-2 rounded-full bg-blue-50 border border-blue-200 px-3 py-1 text-xs font-semibold text-blue-700 mb-2">
            <Settings className="w-3.5 h-3.5" />
            Preferences &amp; System Telemetry
          </div>
          <h1 className="text-2xl font-bold text-slate-900">System Settings &amp; Health</h1>
          <p className="text-sm text-slate-500 mt-1">
            Customize appearance (including Dark Mode), run live integrity diagnostics, export
            sanitized telemetry, and inspect recent audit logs. Secrets are never exposed.
          </p>
        </div>
        <button
          type="button"
          onClick={() => setRefreshTick((t) => t + 1)}
          className="inline-flex items-center gap-1.5 rounded-xl border border-slate-200 bg-white hover:bg-slate-50 px-3.5 py-2.5 text-xs font-semibold text-slate-700 self-start cursor-pointer"
        >
          <RefreshCw className="w-3.5 h-3.5" />
          Refresh Status
        </button>
      </div>

      {toast && (
        <div className="rounded-xl bg-emerald-50 border border-emerald-200 px-4 py-3 flex items-center gap-2 text-sm text-emerald-800">
          <CheckCircle2 className="w-4 h-4 shrink-0 text-emerald-600" />
          <span>{toast}</span>
        </div>
      )}

      {error && (
        <div className="rounded-xl bg-red-50 border border-red-200 px-4 py-3 flex items-center gap-2 text-sm text-red-700">
          <AlertCircle className="w-4 h-4 shrink-0" />
          <span>{error}</span>
        </div>
      )}

      {/* Appearance & Display Preferences (always visible immediately!) */}
      <SectionCard
        icon={resolvedTheme === 'dark' ? Moon : Sun}
        title="Appearance & Display Preferences"
        badge={
          <StatusPill
            ok
            okLabel={resolvedTheme === 'dark' ? 'Dark Mode Active' : 'Light Mode Active'}
          />
        }
      >
        <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
          {/* Theme Mode */}
          <div className="space-y-2.5">
            <label className="text-xs font-semibold uppercase tracking-wide text-slate-500">
              Admin Portal Color Theme (Admin Side Only)
            </label>
            <div className="grid grid-cols-3 gap-2.5">
              {[
                { id: 'light', label: 'Light', icon: Sun, desc: 'Clean daylight' },
                { id: 'dark', label: 'Dark', icon: Moon, desc: 'Low-glare navy' },
                { id: 'system', label: 'System', icon: Monitor, desc: 'Match OS' },
              ].map(({ id, label, icon: Icon, desc }) => {
                const active = themeMode === id;
                return (
                  <button
                    key={id}
                    type="button"
                    onClick={() => setThemeMode(id)}
                    className={`rounded-xl border p-3 text-left transition cursor-pointer ${
                      active
                        ? 'border-blue-600 bg-blue-50 text-blue-800 ring-1 ring-blue-500'
                        : 'border-slate-200 bg-white hover:bg-slate-50 text-slate-700'
                    }`}
                  >
                    <Icon className={`w-4 h-4 mb-1.5 ${active ? 'text-blue-600' : 'text-slate-400'}`} />
                    <p className="text-xs font-bold">{label}</p>
                    <p className="text-[11px] text-slate-500 mt-0.5">{desc}</p>
                  </button>
                );
              })}
            </div>
            <p className="text-[11px] text-slate-500">
              Applies only to the Admin Console (<code className="font-mono">/admin/*</code>). Users control their own theme independently from the header toggle or Profile page.
            </p>
          </div>

          {/* Small Display Toggles */}
          <div className="space-y-3">
            {/* Table Density */}
            <div className="flex items-center justify-between gap-3 rounded-xl border border-slate-200 bg-slate-50 px-3.5 py-2.5">
              <div>
                <p className="text-xs font-semibold text-slate-900">Table Row Density</p>
                <p className="text-[11px] text-slate-500">Tighter spacing fits more forensic records on screen.</p>
              </div>
              <div className="inline-flex rounded-lg border border-slate-200 bg-white p-0.5 shrink-0">
                {['comfortable', 'compact'].map((d) => (
                  <button
                    key={d}
                    type="button"
                    onClick={() => setDensity(d)}
                    className={`px-2.5 py-1 rounded-md text-[11px] font-semibold capitalize cursor-pointer ${
                      density === d ? 'bg-slate-900 text-white' : 'text-slate-600 hover:text-slate-900'
                    }`}
                  >
                    {d}
                  </button>
                ))}
              </div>
            </div>

            {/* Timestamp display */}
            <div className="flex items-center justify-between gap-3 rounded-xl border border-slate-200 bg-slate-50 px-3.5 py-2.5">
              <div>
                <p className="text-xs font-semibold text-slate-900">Settings Audit Timezone</p>
                <p className="text-[11px] text-slate-500">
                  Preview: <span className="font-mono">{formatDisplayTime(new Date().toISOString())}</span>
                </p>
              </div>
              <div className="inline-flex rounded-lg border border-slate-200 bg-white p-0.5 shrink-0">
                <button
                  type="button"
                  onClick={() => setPreferUtc(false)}
                  className={`px-2.5 py-1 rounded-md text-[11px] font-semibold cursor-pointer ${
                    !preferUtc ? 'bg-slate-900 text-white' : 'text-slate-600'
                  }`}
                >
                  Local
                </button>
                <button
                  type="button"
                  onClick={() => setPreferUtc(true)}
                  className={`px-2.5 py-1 rounded-md text-[11px] font-semibold cursor-pointer ${
                    preferUtc ? 'bg-slate-900 text-white' : 'text-slate-600'
                  }`}
                >
                  UTC
                </button>
              </div>
            </div>

            {/* Auto-refresh */}
            <div className="flex items-center justify-between gap-3 rounded-xl border border-slate-200 bg-slate-50 px-3.5 py-2.5">
              <div className="flex items-center gap-2">
                <Clock className="w-4 h-4 text-blue-600 shrink-0" />
                <div>
                  <p className="text-xs font-semibold text-slate-900">Auto-Refresh Health Telemetry</p>
                  <p className="text-[11px] text-slate-500">Periodically poll live DB, chain, and audit status.</p>
                </div>
              </div>
              <select
                value={autoRefreshSec}
                onChange={(e) => setAutoRefreshSec(Number(e.target.value))}
                className="rounded-lg border border-slate-300 bg-white px-2.5 py-1.5 text-xs font-semibold text-slate-700"
              >
                <option value={0}>Off</option>
                <option value={15}>15s</option>
                <option value={30}>30s</option>
                <option value={60}>60s</option>
              </select>
            </div>
          </div>
        </div>
      </SectionCard>

      {loading ? (
        <div className="rounded-2xl bg-white border border-slate-200 p-12 flex items-center justify-center gap-2 text-sm text-slate-500">
          <Loader2 className="w-4 h-4 animate-spin text-blue-600" />
          Reading backend configuration and health status...
        </div>
      ) : settings ? (
        <>
          {/* Configuration warnings banner */}
          {warnings.length > 0 && (
            <div className="rounded-2xl border border-amber-200 bg-amber-50 p-4 space-y-2">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <div className="flex items-center gap-2 text-sm font-bold text-amber-900">
                  <AlertTriangle className="w-4 h-4 text-amber-600" />
                  Configuration Notices ({warnings.length})
                </div>
                <button
                  type="button"
                  onClick={handleCopyEnvTemplate}
                  className="inline-flex items-center gap-1 rounded-lg bg-amber-100 hover:bg-amber-200/70 border border-amber-300 px-2.5 py-1 text-[11px] font-semibold text-amber-900 cursor-pointer"
                >
                  {copiedKey === 'env' ? <Check className="w-3 h-3" /> : <ClipboardCopy className="w-3 h-3" />}
                  Copy .env Checklist
                </button>
              </div>
              <ul className="list-disc pl-6 space-y-1 text-xs text-amber-800">
                {warnings.map((w, i) => (
                  <li key={i}>{w}</li>
                ))}
              </ul>
            </div>
          )}

          {/* Top health banner */}
          <div className="rounded-2xl bg-slate-950 text-white border border-slate-800 p-5 grid grid-cols-2 lg:grid-cols-4 gap-4">
            <div className="space-y-1">
              <p className="text-[11px] uppercase tracking-wide text-slate-400">Database</p>
              <p className="text-base font-bold flex items-center gap-2">
                <Database className="w-4 h-4 text-emerald-400" />
                {dbb.database_status === 'connected' ? 'Connected' : 'Unavailable'}
              </p>
              <p className="text-[11px] text-slate-400 font-mono">{dbb.database_dialect}</p>
            </div>
            <div className="space-y-1">
              <p className="text-[11px] uppercase tracking-wide text-slate-400">Blockchain Ledger</p>
              <p className="text-base font-bold flex items-center gap-2">
                <Blocks className={`w-4 h-4 ${dbb.blockchain_valid ? 'text-emerald-400' : 'text-red-400'}`} />
                {dbb.blockchain_valid ? 'Valid Chain' : 'Integrity Error'}
              </p>
              <p className="text-[11px] text-slate-400 font-mono">
                {dbb.total_blocks} block(s) &middot; latest #{dbb.latest_block_index ?? 0}
              </p>
            </div>
            <div className="space-y-1">
              <p className="text-[11px] uppercase tracking-wide text-slate-400">AI Assistant</p>
              <p className="text-base font-bold flex items-center gap-2">
                <Bot className={`w-4 h-4 ${ai.openai_configured ? 'text-blue-400' : 'text-amber-400'}`} />
                {ai.openai_configured ? ai.provider || 'Configured' : 'Fallback Mode'}
              </p>
              <p className="text-[11px] text-slate-400 font-mono truncate">{ai.model || 'N/A'}</p>
            </div>
            <div className="space-y-1">
              <p className="text-[11px] uppercase tracking-wide text-slate-400">LSTM Stego</p>
              <p className="text-base font-bold flex items-center gap-2">
                <Cpu className={`w-4 h-4 ${stego.model_trained ? 'text-emerald-400' : 'text-amber-400'}`} />
                {stego.model_trained ? 'Trained & Ready' : 'Not Loaded'}
              </p>
              <p className="text-[11px] text-slate-400 font-mono">
                {(stego.param_count || 0).toLocaleString()} params
              </p>
            </div>
          </div>

          {/* Quick Admin Diagnostic Tools */}
          <div className="rounded-2xl bg-white border border-slate-200 shadow-sm p-4 flex flex-wrap items-center justify-between gap-3">
            <div className="flex flex-wrap items-center gap-2.5">
              <button
                type="button"
                disabled={validatingChain}
                onClick={handleValidateChain}
                className="inline-flex items-center gap-1.5 rounded-xl bg-blue-600 hover:bg-blue-700 disabled:opacity-60 px-3.5 py-2 text-xs font-semibold text-white cursor-pointer"
              >
                {validatingChain ? (
                  <Loader2 className="w-3.5 h-3.5 animate-spin" />
                ) : (
                  <ShieldCheck className="w-3.5 h-3.5" />
                )}
                Re-Validate Blockchain
              </button>
              <button
                type="button"
                onClick={handleExportDiagnostics}
                className="inline-flex items-center gap-1.5 rounded-xl border border-slate-200 bg-white hover:bg-slate-50 px-3.5 py-2 text-xs font-semibold text-slate-700 cursor-pointer"
              >
                <Download className="w-3.5 h-3.5" />
                Export Diagnostics JSON
              </button>
              <button
                type="button"
                onClick={() => handleCopy(summaryText, 'summary', 'system summary')}
                className="inline-flex items-center gap-1.5 rounded-xl border border-slate-200 bg-white hover:bg-slate-50 px-3.5 py-2 text-xs font-semibold text-slate-700 cursor-pointer"
              >
                {copiedKey === 'summary' ? (
                  <Check className="w-3.5 h-3.5 text-emerald-600" />
                ) : (
                  <Copy className="w-3.5 h-3.5" />
                )}
                Copy Summary
              </button>
            </div>

            {chainResult && (
              <span
                className={`inline-flex items-center gap-1.5 rounded-xl px-3 py-1.5 text-xs font-semibold border ${
                  chainResult.is_valid
                    ? 'bg-emerald-50 text-emerald-700 border-emerald-200'
                    : 'bg-red-50 text-red-700 border-red-200'
                }`}
              >
                {chainResult.is_valid ? (
                  <CheckCircle2 className="w-3.5 h-3.5" />
                ) : (
                  <AlertCircle className="w-3.5 h-3.5" />
                )}
                {chainResult.is_valid
                  ? `Chain VALID (${chainResult.total_blocks} blocks checked)`
                  : `Chain INVALID (${(chainResult.errors || []).length} error(s))`}
              </span>
            )}
          </div>

          {/* 2-col main cards */}
          <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
            <SectionCard
              icon={Upload}
              title="Evidence Upload Policy"
              badge={<StatusPill ok okLabel={`Max ${policy.max_upload_size_mb} MB`} />}
            >
              <KVRow label="Maximum File Size" value={`${policy.max_upload_size_mb} MB (${formatFileSize(policy.max_upload_size_bytes)})`} />
              <KVRow label="Off-Chain Fragment Size" value={formatFileSize(policy.fragment_size_bytes)} />
              <KVRow label="Content Signature Checks" value="Enabled (magic bytes for PDF, media, images, Office/ZIP)" />
              <div className="pt-3">
                <p className="text-xs font-medium text-slate-500 mb-2">Allowed Extensions</p>
                <div className="flex flex-wrap gap-1.5">
                  {(policy.allowed_extensions || []).map((ext) => (
                    <span
                      key={ext}
                      className="rounded-lg bg-slate-100 border border-slate-200 px-2 py-1 text-[11px] font-mono font-semibold text-slate-700"
                    >
                      {ext}
                    </span>
                  ))}
                </div>
              </div>
            </SectionCard>

            <SectionCard
              icon={Lock}
              title="Security Configuration"
              badge={
                <StatusPill
                  ok={Boolean(sec.jwt_secret_configured)}
                  okLabel="JWT Secret Set"
                  warnLabel="Ephemeral JWT"
                />
              }
            >
              <KVRow label="Password Hashing" value={sec.password_hashing} />
              <KVRow label="JWT Algorithm" value={sec.jwt_algorithm} mono />
              <KVRow label="Token Expiry" value={`${sec.access_token_expire_minutes} minutes`} />
              <KVRow label="Public Signup Role" value={`${sec.public_registration_role} (locked)`} />
              <KVRow
                label="JWT Secret Key"
                value={sec.jwt_secret_configured ? 'Configured in backend/.env (hidden)' : 'Missing — ephemeral secret active'}
              />
              <div className="pt-3 space-y-1.5">
                <p className="text-xs font-medium text-slate-500">Allowed CORS Origins</p>
                <div className="flex flex-wrap gap-1.5">
                  {(sec.cors_origins || []).map((origin) => (
                    <span
                      key={origin}
                      className="rounded-lg bg-blue-50 border border-blue-200 px-2 py-1 text-[11px] font-mono text-blue-800"
                    >
                      {origin}
                    </span>
                  ))}
                </div>
              </div>
            </SectionCard>

            <SectionCard
              icon={HardDrive}
              title="Storage & Record Counts"
              badge={
                <StatusPill
                  ok={Boolean(integ.pdf_reports_available)}
                  okLabel="ReportLab PDF OK"
                  warnLabel="PDF Unavailable"
                />
              }
            >
              <div className="grid grid-cols-3 gap-3 mb-4">
                {[
                  { label: 'Uploads', info: storage.uploads },
                  { label: 'Reports', info: storage.reports },
                  { label: 'Logs', info: storage.logs },
                ].map(({ label, info }) => (
                  <div key={label} className="rounded-xl border border-slate-200 bg-slate-50 p-3">
                    <p className="text-[11px] font-semibold uppercase text-slate-500">{label}</p>
                    <p className="text-sm font-bold text-slate-900 mt-1">
                      {formatFileSize(info?.total_bytes || 0)}
                    </p>
                    <p className="text-[11px] text-slate-500">{info?.file_count || 0} file(s)</p>
                  </div>
                ))}
              </div>
              <div className="grid grid-cols-3 gap-2 text-xs">
                {[
                  ['Users', counts.users],
                  ['Cases', counts.cases],
                  ['Active Evd', counts.evidence_active],
                  ['Deleted Evd', counts.evidence_deleted],
                  ['Fragments', counts.fragments],
                  ['Verifications', counts.verifications],
                  ['Custody Logs', counts.custody_events],
                  ['Chain Blocks', counts.blockchain_blocks],
                  ['Chat Msgs', counts.chat_messages],
                ].map(([label, val]) => (
                  <div key={label} className="flex items-center justify-between rounded-lg bg-slate-50 border border-slate-100 px-2.5 py-1.5">
                    <span className="text-slate-500">{label}</span>
                    <strong className="font-mono text-slate-900">{val ?? 0}</strong>
                  </div>
                ))}
              </div>
            </SectionCard>

            <SectionCard
              icon={Server}
              title="Runtime & Modules"
              badge={<StatusPill ok okLabel={`v${app.version || '1.0.0'}`} />}
            >
              <KVRow label="Application" value={app.app_name} />
              <KVRow label="Python Runtime" value={app.python_version} mono />
              <KVRow label="Log Level / Debug" value={`${app.log_level} / ${app.debug ? 'ON' : 'OFF'}`} mono />
              <KVRow label="Server Time" value={formatDisplayTime(app.server_time_utc)} />
              <KVRow label="PDF Reports Engine" value={integ.pdf_reports_available ? 'ReportLab (available)' : 'Not installed'} />
              <KVRow label="Steganography Formats" value={(stego.supported_cover_formats || []).join(', ').toUpperCase()} />
              <div className="mt-3 rounded-xl bg-slate-50 border border-slate-200 px-3 py-2 text-[11px] text-slate-600 flex items-start gap-2">
                <ShieldCheck className="w-4 h-4 text-blue-600 shrink-0 mt-0.5" />
                <span>{dbb.disclosure}</span>
              </div>
            </SectionCard>
          </div>

          {/* Filterable Audit Log Tail + CSV Export */}
          <div className="rounded-2xl bg-white border border-slate-200 shadow-sm overflow-hidden">
            <div className="px-5 py-4 border-b border-slate-200 flex flex-col md:flex-row md:items-center md:justify-between gap-3">
              <div className="flex items-center gap-2">
                <ScrollText className="w-4 h-4 text-blue-600" />
                <h2 className="text-sm font-bold text-slate-900">Recent System Audit Log (audit.log)</h2>
                <span className="text-xs text-slate-500">({filteredAuditLogs.length})</span>
              </div>
              <div className="flex flex-wrap items-center gap-2">
                <div className="relative">
                  <Search className="w-3.5 h-3.5 text-slate-400 absolute left-2.5 top-1/2 -translate-y-1/2" />
                  <input
                    type="text"
                    value={auditSearch}
                    onChange={(e) => setAuditSearch(e.target.value)}
                    placeholder="Filter logs..."
                    className="rounded-lg border border-slate-300 pl-8 pr-3 py-1.5 text-xs focus:outline-none focus:ring-2 focus:ring-blue-500"
                  />
                </div>
                <select
                  value={auditActionFilter}
                  onChange={(e) => setAuditActionFilter(e.target.value)}
                  className="rounded-lg border border-slate-300 bg-white px-2.5 py-1.5 text-xs font-medium text-slate-700"
                >
                  {auditActions.map((act) => (
                    <option key={act} value={act}>
                      {act === 'ALL' ? 'All Actions' : act}
                    </option>
                  ))}
                </select>
                <button
                  type="button"
                  disabled={filteredAuditLogs.length === 0}
                  onClick={handleExportAuditCsv}
                  className="inline-flex items-center gap-1 rounded-lg border border-slate-200 bg-white hover:bg-slate-50 disabled:opacity-40 px-2.5 py-1.5 text-xs font-semibold text-slate-700 cursor-pointer"
                >
                  <Download className="w-3.5 h-3.5" />
                  CSV
                </button>
              </div>
            </div>

            {filteredAuditLogs.length === 0 ? (
              <div className="p-8 text-center text-sm text-slate-500">
                No audit entries match your filter.
              </div>
            ) : (
              <div className="overflow-x-auto max-h-96 overflow-y-auto">
                <table className="w-full text-left text-xs">
                  <thead className="bg-slate-50 text-slate-500 uppercase tracking-wide text-[11px] border-b border-slate-200 sticky top-0">
                    <tr>
                      <th className="px-5 py-2.5 font-semibold">Timestamp</th>
                      <th className="px-4 py-2.5 font-semibold">Action</th>
                      <th className="px-4 py-2.5 font-semibold">User ID</th>
                      <th className="px-4 py-2.5 font-semibold">Description</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-slate-100">
                    {filteredAuditLogs.map((entry, idx) => (
                      <tr key={idx} className="hover:bg-slate-50">
                        <td className="px-5 py-2.5 whitespace-nowrap text-slate-500">
                          {formatDisplayTime(entry.timestamp)}
                        </td>
                        <td className="px-4 py-2.5 whitespace-nowrap">
                          <span className="rounded-md bg-slate-100 border border-slate-200 px-2 py-0.5 font-mono text-[10px] font-bold text-slate-800">
                            {entry.action || 'EVENT'}
                          </span>
                        </td>
                        <td className="px-4 py-2.5 whitespace-nowrap font-mono text-slate-600">
                          {entry.user_id ?? 'system'}
                        </td>
                        <td className="px-4 py-2.5 text-slate-700 break-words max-w-2xl">
                          {entry.description}
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            )}
          </div>

          <div className="rounded-xl bg-slate-50 border border-slate-200 px-4 py-3 text-xs text-slate-600 flex items-center gap-2">
            <FileSpreadsheet className="w-4 h-4 text-slate-500 shrink-0" />
            <span>
              To change environment values such as <code className="font-mono">JWT_SECRET_KEY</code>,{' '}
              <code className="font-mono">OPENAI_API_KEY</code>, <code className="font-mono">MAX_UPLOAD_SIZE_MB</code>, or{' '}
              <code className="font-mono">CORS_ORIGINS</code>, update <code className="font-mono">backend/.env</code> and restart FastAPI.
            </span>
          </div>
        </>
      ) : null}
    </div>
  );
}
