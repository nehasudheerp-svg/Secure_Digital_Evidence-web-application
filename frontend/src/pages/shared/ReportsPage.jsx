import { useEffect, useState } from 'react';
import {
  AlertCircle,
  Briefcase,
  CheckCircle2,
  Clock,
  Download,
  ExternalLink,
  Eye,
  FileJson,
  FileSpreadsheet,
  FileText,
  History,
  Loader2,
  RefreshCw,
  ShieldCheck,
  X,
} from 'lucide-react';
import { extractApiError } from '../../api/axiosClient';
import { listCases } from '../../api/casesApi';
import { listEvidence } from '../../api/evidenceApi';
import {
  fetchCaseReportJson,
  fetchCaseReportPdf,
  fetchCustodyReportJson,
  fetchCustodyReportPdf,
  fetchEvidenceReportJson,
  fetchEvidenceReportPdf,
  getReportHistory,
  triggerBlobDownload,
} from '../../api/reportsApi';
import { formatDateTime, formatFileSize } from '../../utils/evidenceHelpers';

const REPORT_TYPES = [
  {
    id: 'evidence',
    title: 'Evidence Preservation Report',
    description:
      'Complete metadata, SHA-256 digest, fragment layout, blockchain block details, and latest 10 verification attempts.',
    target: 'evidence',
    icon: ShieldCheck,
    accent: 'blue',
  },
  {
    id: 'custody',
    title: 'Chain of Custody Report',
    description:
      'Immutable chronological audit trail showing every upload, registration, access, transfer, verification, and export.',
    target: 'evidence',
    icon: History,
    accent: 'emerald',
  },
  {
    id: 'case',
    title: 'Case Summary Report',
    description:
      'Consolidated investigation profile, assigned team roster, KPI summary, and full attached evidence inventory table.',
    target: 'case',
    icon: Briefcase,
    accent: 'indigo',
  },
];

function extractBlobError(err, fallback) {
  if (err?.response?.data instanceof Blob) {
    return err.response.data.text().then((txt) => {
      try {
        const parsed = JSON.parse(txt);
        return parsed.error || parsed.detail || fallback;
      } catch {
        return fallback;
      }
    });
  }
  return Promise.resolve(extractApiError(err, fallback));
}

function JsonSummaryView({ data }) {
  if (!data) return null;

  if (data.report_type === 'evidence_preservation_report') {
    const ev = data.evidence || {};
    const bc = data.blockchain || {};
    const ver = data.verification_summary || {};
    return (
      <div className="space-y-4">
        <div className="grid grid-cols-2 sm:grid-cols-4 gap-3">
          <div className="rounded-xl border border-slate-200 bg-slate-50 p-3">
            <p className="text-[11px] uppercase font-semibold text-slate-500">Status</p>
            <p className="text-sm font-bold text-slate-900 mt-0.5">{ev.status}</p>
          </div>
          <div className="rounded-xl border border-slate-200 bg-slate-50 p-3">
            <p className="text-[11px] uppercase font-semibold text-slate-500">Blockchain</p>
            <p className="text-sm font-bold text-blue-700 mt-0.5">{bc.latest_status}</p>
          </div>
          <div className="rounded-xl border border-slate-200 bg-slate-50 p-3">
            <p className="text-[11px] uppercase font-semibold text-slate-500">Latest Verify</p>
            <p className="text-sm font-bold text-emerald-700 mt-0.5">{ver.latest_result}</p>
          </div>
          <div className="rounded-xl border border-slate-200 bg-slate-50 p-3">
            <p className="text-[11px] uppercase font-semibold text-slate-500">Custody Events</p>
            <p className="text-sm font-bold text-slate-900 mt-0.5">{data.chain_of_custody_count}</p>
          </div>
        </div>
        <div className="rounded-xl bg-slate-950 text-slate-200 p-4 text-xs font-mono space-y-1.5 overflow-x-auto">
          <p><span className="text-slate-400">Evidence ID:</span> {ev.evidence_id}</p>
          <p><span className="text-slate-400">Filename:</span> {ev.original_filename} ({formatFileSize(ev.file_size_bytes)})</p>
          <p className="break-all"><span className="text-slate-400">SHA-256:</span> {ev.sha256_hash}</p>
          <p><span className="text-slate-400">Block Index:</span> {bc.latest_block_number ?? 'Not registered'}</p>
          <p><span className="text-slate-400">Saved Server Snapshot:</span> {data.report_file}</p>
        </div>
      </div>
    );
  }

  if (data.report_type === 'chain_of_custody_report') {
    return (
      <div className="space-y-3">
        <p className="text-xs text-slate-600">
          Evidence <strong className="font-mono text-slate-900">{data.evidence_id}</strong> &middot;{' '}
          <strong>{data.total_events}</strong> immutable event(s)
        </p>
        <div className="max-h-72 overflow-y-auto divide-y divide-slate-100 rounded-xl border border-slate-200">
          {(data.events || []).map((ev, i) => (
            <div key={ev.id || i} className="p-3 text-xs bg-white hover:bg-slate-50">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <span className="font-bold text-slate-900">{ev.action}</span>
                <span className="text-slate-500">{formatDateTime(ev.timestamp)}</span>
              </div>
              <p className="text-slate-600 mt-1">{ev.description}</p>
              {ev.transaction_hash && (
                <p className="font-mono text-[11px] text-blue-600 mt-1 break-all">
                  TX: {ev.transaction_hash}
                </p>
              )}
            </div>
          ))}
        </div>
      </div>
    );
  }

  if (data.report_type === 'case_summary_report') {
    const c = data.case || {};
    const s = data.summary || {};
    return (
      <div className="space-y-4">
        <div className="grid grid-cols-2 sm:grid-cols-4 gap-3">
          <div className="rounded-xl border border-slate-200 bg-slate-50 p-3">
            <p className="text-[11px] uppercase font-semibold text-slate-500">Status</p>
            <p className="text-sm font-bold text-slate-900 mt-0.5">{c.status}</p>
          </div>
          <div className="rounded-xl border border-slate-200 bg-slate-50 p-3">
            <p className="text-[11px] uppercase font-semibold text-slate-500">Total Evidence</p>
            <p className="text-sm font-bold text-blue-700 mt-0.5">{s.total_evidence}</p>
          </div>
          <div className="rounded-xl border border-slate-200 bg-slate-50 p-3">
            <p className="text-[11px] uppercase font-semibold text-slate-500">Verified</p>
            <p className="text-sm font-bold text-emerald-700 mt-0.5">{s.verified_evidence}</p>
          </div>
          <div className="rounded-xl border border-slate-200 bg-slate-50 p-3">
            <p className="text-[11px] uppercase font-semibold text-slate-500">Team Size</p>
            <p className="text-sm font-bold text-slate-900 mt-0.5">{s.team_size}</p>
          </div>
        </div>
        <div className="rounded-xl bg-slate-950 text-slate-200 p-4 text-xs font-mono space-y-1.5">
          <p><span className="text-slate-400">Case ID:</span> {c.case_id}</p>
          <p><span className="text-slate-400">Title:</span> {c.title}</p>
          <p><span className="text-slate-400">Lead:</span> {c.lead_investigator}</p>
          <p><span className="text-slate-400">Priority:</span> {c.priority}</p>
        </div>
      </div>
    );
  }

  return (
    <pre className="rounded-xl bg-slate-950 text-emerald-300 p-4 text-xs overflow-x-auto max-h-72">
      {JSON.stringify(data, null, 2)}
    </pre>
  );
}

export default function ReportsPage() {
  const [reportType, setReportType] = useState('evidence');
  const [evidenceItems, setEvidenceItems] = useState([]);
  const [cases, setCases] = useState([]);
  const [selectedEvidenceId, setSelectedEvidenceId] = useState('');
  const [selectedCaseId, setSelectedCaseId] = useState('');

  const [history, setHistory] = useState([]);
  const [historyLoading, setHistoryLoading] = useState(true);
  const [optionsLoading, setOptionsLoading] = useState(true);
  const [refreshTick, setRefreshTick] = useState(0);

  const [actionBusy, setActionBusy] = useState(''); // 'pdf' | 'preview' | 'json' | ''
  const [error, setError] = useState('');
  const [successMsg, setSuccessMsg] = useState('');

  const [pdfPreviewUrl, setPdfPreviewUrl] = useState('');
  const [pdfPreviewName, setPdfPreviewName] = useState('');
  const [pdfPreviewBlob, setPdfPreviewBlob] = useState(null);
  const [jsonPreview, setJsonPreview] = useState(null);

  useEffect(() => {
    let active = true;
    Promise.all([
      listEvidence({ limit: 100, skip: 0 }),
      listCases({ limit: 100, skip: 0 }),
    ])
      .then(([evdRes, caseRes]) => {
        if (!active) return;
        const evds = evdRes.items || [];
        const cs = caseRes.items || [];
        setEvidenceItems(evds);
        setCases(cs);
        if (evds.length > 0) setSelectedEvidenceId((prev) => prev || evds[0].evidence_id);
        if (cs.length > 0) setSelectedCaseId((prev) => prev || cs[0].case_id);
      })
      .catch(() => {
        // leave empty lists; user sees empty selector notice
      })
      .finally(() => {
        if (active) setOptionsLoading(false);
      });
    return () => {
      active = false;
    };
  }, []);

  useEffect(() => {
    let active = true;
    getReportHistory(25)
      .then((res) => {
        if (active) setHistory(res.items || []);
      })
      .catch(() => {
        if (active) setHistory([]);
      })
      .finally(() => {
        if (active) setHistoryLoading(false);
      });
    return () => {
      active = false;
    };
  }, [refreshTick]);

  useEffect(() => {
    return () => {
      if (pdfPreviewUrl) URL.revokeObjectURL(pdfPreviewUrl);
    };
  }, [pdfPreviewUrl]);

  const activeConfig = REPORT_TYPES.find((r) => r.id === reportType) || REPORT_TYPES[0];
  const needsCase = activeConfig.target === 'case';
  const activeTargetId = needsCase ? selectedCaseId : selectedEvidenceId;

  const clearPreview = () => {
    if (pdfPreviewUrl) URL.revokeObjectURL(pdfPreviewUrl);
    setPdfPreviewUrl('');
    setPdfPreviewName('');
    setPdfPreviewBlob(null);
  };

  const runPdfAction = async (mode) => {
    if (!activeTargetId) {
      setError(`Please select ${needsCase ? 'a case' : 'an evidence record'} first.`);
      return;
    }
    setError('');
    setSuccessMsg('');
    setActionBusy(mode);
    try {
      let result;
      if (reportType === 'evidence') {
        result = await fetchEvidenceReportPdf(activeTargetId);
      } else if (reportType === 'custody') {
        result = await fetchCustodyReportPdf(activeTargetId);
      } else {
        result = await fetchCaseReportPdf(activeTargetId);
      }

      if (mode === 'pdf') {
        triggerBlobDownload(result.blob, result.filename);
        setSuccessMsg(`Generated and downloaded ${result.filename}`);
      } else {
        clearPreview();
        const url = URL.createObjectURL(result.blob);
        setPdfPreviewUrl(url);
        setPdfPreviewName(result.filename);
        setPdfPreviewBlob(result.blob);
        setJsonPreview(null);
        setSuccessMsg(`PDF preview ready: ${result.filename}`);
      }
      setRefreshTick((t) => t + 1);
    } catch (err) {
      const msg = await extractBlobError(err, 'Failed to generate PDF report.');
      setError(msg);
    } finally {
      setActionBusy('');
    }
  };

  const runJsonPreview = async () => {
    if (!activeTargetId) {
      setError(`Please select ${needsCase ? 'a case' : 'an evidence record'} first.`);
      return;
    }
    setError('');
    setSuccessMsg('');
    setActionBusy('json');
    try {
      let data;
      if (reportType === 'evidence') {
        data = await fetchEvidenceReportJson(activeTargetId);
      } else if (reportType === 'custody') {
        data = await fetchCustodyReportJson(activeTargetId);
      } else {
        data = await fetchCaseReportJson(activeTargetId);
      }
      clearPreview();
      setJsonPreview(data);
      setSuccessMsg(`Loaded structured JSON snapshot (${data.report_file}).`);
      setRefreshTick((t) => t + 1);
    } catch (err) {
      setError(extractApiError(err, 'Failed to generate JSON report preview.'));
    } finally {
      setActionBusy('');
    }
  };

  return (
    <div className="space-y-6">
      {/* Header */}
      <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-3">
        <div>
          <div className="inline-flex items-center gap-2 rounded-full bg-blue-50 border border-blue-200 px-3 py-1 text-xs font-semibold text-blue-700 mb-2">
            <FileSpreadsheet className="w-3.5 h-3.5" />
            Forensic PDF &amp; JSON Export
          </div>
          <h1 className="text-2xl font-bold text-slate-900">Forensic Reports</h1>
          <p className="text-sm text-slate-500 mt-1">
            Generate court-style PDF reports for preserved evidence, immutable chain-of-custody logs,
            and investigation cases. Every export is automatically logged under Chain of Custody.
          </p>
        </div>
        <button
          type="button"
          onClick={() => setRefreshTick((t) => t + 1)}
          className="inline-flex items-center gap-2 rounded-xl border border-slate-200 bg-white hover:bg-slate-50 px-3.5 py-2 text-xs font-semibold text-slate-700 self-start cursor-pointer"
        >
          <RefreshCw className="w-3.5 h-3.5" />
          Refresh History
        </button>
      </div>

      {/* Report type selector cards */}
      <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
        {REPORT_TYPES.map((rt) => {
          const Icon = rt.icon;
          const selected = reportType === rt.id;
          return (
            <button
              key={rt.id}
              type="button"
              onClick={() => {
                setReportType(rt.id);
                setError('');
                setSuccessMsg('');
                setJsonPreview(null);
              }}
              className={`text-left rounded-2xl border p-5 transition cursor-pointer ${
                selected
                  ? 'border-blue-600 bg-slate-950 text-white shadow-md'
                  : 'border-slate-200 bg-white hover:border-blue-300 text-slate-900'
              }`}
            >
              <div
                className={`w-10 h-10 rounded-xl flex items-center justify-center mb-3 ${
                  selected
                    ? 'bg-blue-600/20 text-blue-400 border border-blue-500/30'
                    : 'bg-blue-50 text-blue-600 border border-blue-100'
                }`}
              >
                <Icon className="w-5 h-5" />
              </div>
              <h2 className="text-sm font-bold">{rt.title}</h2>
              <p className={`text-xs mt-1.5 leading-relaxed ${selected ? 'text-slate-300' : 'text-slate-500'}`}>
                {rt.description}
              </p>
            </button>
          );
        })}
      </div>

      {/* Generator panel */}
      <div className="rounded-2xl bg-white border border-slate-200 shadow-sm p-5 space-y-4">
        <div className="flex flex-col lg:flex-row lg:items-end gap-4">
          <div className="flex-1">
            <label className="block text-xs font-semibold uppercase tracking-wide text-slate-600 mb-1.5">
              {needsCase ? 'Select Authorized Case' : 'Select Authorized Evidence'}
            </label>
            {optionsLoading ? (
              <div className="flex items-center gap-2 text-xs text-slate-500 py-2.5">
                <Loader2 className="w-4 h-4 animate-spin text-blue-600" />
                Loading accessible records...
              </div>
            ) : needsCase ? (
              <select
                value={selectedCaseId}
                onChange={(e) => setSelectedCaseId(e.target.value)}
                className="w-full rounded-xl border border-slate-300 bg-white px-3.5 py-2.5 text-sm text-slate-900 focus:outline-none focus:ring-2 focus:ring-blue-500"
              >
                {cases.length === 0 ? (
                  <option value="">No authorized cases found</option>
                ) : (
                  cases.map((c) => (
                    <option key={c.case_id} value={c.case_id}>
                      {c.case_id} — {c.title} ({c.status})
                    </option>
                  ))
                )}
              </select>
            ) : (
              <select
                value={selectedEvidenceId}
                onChange={(e) => setSelectedEvidenceId(e.target.value)}
                className="w-full rounded-xl border border-slate-300 bg-white px-3.5 py-2.5 text-sm text-slate-900 focus:outline-none focus:ring-2 focus:ring-blue-500"
              >
                {evidenceItems.length === 0 ? (
                  <option value="">No authorized evidence found</option>
                ) : (
                  evidenceItems.map((ev) => (
                    <option key={ev.evidence_id} value={ev.evidence_id}>
                      {ev.evidence_id} — {ev.original_filename} ({ev.status})
                    </option>
                  ))
                )}
              </select>
            )}
          </div>

          <div className="flex flex-wrap gap-2.5">
            <button
              type="button"
              disabled={Boolean(actionBusy) || !activeTargetId}
              onClick={() => runPdfAction('preview')}
              className="inline-flex items-center gap-2 rounded-xl border border-slate-300 bg-white hover:bg-slate-50 disabled:opacity-50 px-4 py-2.5 text-sm font-semibold text-slate-800 transition cursor-pointer disabled:cursor-not-allowed"
            >
              {actionBusy === 'preview' ? (
                <Loader2 className="w-4 h-4 animate-spin" />
              ) : (
                <Eye className="w-4 h-4 text-blue-600" />
              )}
              Preview PDF
            </button>
            <button
              type="button"
              disabled={Boolean(actionBusy) || !activeTargetId}
              onClick={runJsonPreview}
              className="inline-flex items-center gap-2 rounded-xl border border-slate-300 bg-white hover:bg-slate-50 disabled:opacity-50 px-4 py-2.5 text-sm font-semibold text-slate-800 transition cursor-pointer disabled:cursor-not-allowed"
            >
              {actionBusy === 'json' ? (
                <Loader2 className="w-4 h-4 animate-spin" />
              ) : (
                <FileJson className="w-4 h-4 text-slate-600" />
              )}
              Summary JSON
            </button>
            <button
              type="button"
              disabled={Boolean(actionBusy) || !activeTargetId}
              onClick={() => runPdfAction('pdf')}
              className="inline-flex items-center gap-2 rounded-xl bg-blue-600 hover:bg-blue-700 disabled:bg-slate-300 px-5 py-2.5 text-sm font-semibold text-white transition cursor-pointer disabled:cursor-not-allowed"
            >
              {actionBusy === 'pdf' ? (
                <Loader2 className="w-4 h-4 animate-spin" />
              ) : (
                <Download className="w-4 h-4" />
              )}
              Download PDF
            </button>
          </div>
        </div>

        {error && (
          <div className="rounded-xl bg-red-50 border border-red-200 p-3 flex items-start gap-2 text-xs text-red-700">
            <AlertCircle className="w-4 h-4 shrink-0 mt-0.5" />
            <span>{error}</span>
          </div>
        )}

        {successMsg && (
          <div className="rounded-xl bg-emerald-50 border border-emerald-200 p-3 flex items-start gap-2 text-xs text-emerald-800">
            <CheckCircle2 className="w-4 h-4 shrink-0 mt-0.5" />
            <span>{successMsg}</span>
          </div>
        )}
      </div>

      {/* Inline PDF Preview */}
      {pdfPreviewUrl && (
        <div className="rounded-2xl bg-white border border-slate-200 shadow-sm overflow-hidden">
          <div className="flex flex-wrap items-center justify-between gap-2 px-5 py-3 bg-slate-950 text-white">
            <div className="flex items-center gap-2 min-w-0">
              <FileText className="w-4 h-4 text-blue-400 shrink-0" />
              <span className="text-xs font-mono truncate">{pdfPreviewName}</span>
            </div>
            <div className="flex items-center gap-2">
              <a
                href={pdfPreviewUrl}
                target="_blank"
                rel="noopener noreferrer"
                className="inline-flex items-center gap-1 rounded-lg bg-slate-800 hover:bg-slate-700 px-2.5 py-1.5 text-xs font-medium text-slate-200"
              >
                <ExternalLink className="w-3.5 h-3.5" />
                Open Tab
              </a>
              <button
                type="button"
                onClick={() => pdfPreviewBlob && triggerBlobDownload(pdfPreviewBlob, pdfPreviewName)}
                className="inline-flex items-center gap-1 rounded-lg bg-blue-600 hover:bg-blue-700 px-2.5 py-1.5 text-xs font-semibold text-white cursor-pointer"
              >
                <Download className="w-3.5 h-3.5" />
                Save PDF
              </button>
              <button
                type="button"
                onClick={clearPreview}
                className="p-1.5 rounded-lg hover:bg-slate-800 text-slate-400 hover:text-white cursor-pointer"
                title="Close preview"
              >
                <X className="w-4 h-4" />
              </button>
            </div>
          </div>
          <iframe
            title="Forensic PDF Report Preview"
            src={pdfPreviewUrl}
            className="w-full h-[640px] bg-slate-100"
          />
        </div>
      )}

      {/* Structured JSON Summary Preview */}
      {jsonPreview && (
        <div className="rounded-2xl bg-white border border-slate-200 shadow-sm p-5 space-y-3">
          <div className="flex items-center justify-between gap-2">
            <h3 className="text-sm font-bold text-slate-900">Report Data Summary</h3>
            <button
              type="button"
              onClick={() => setJsonPreview(null)}
              className="text-xs text-slate-500 hover:text-slate-800 cursor-pointer"
            >
              Close
            </button>
          </div>
          <JsonSummaryView data={jsonPreview} />
        </div>
      )}

      {/* Report History Audit Table */}
      <div className="rounded-2xl bg-white border border-slate-200 shadow-sm overflow-hidden">
        <div className="px-5 py-4 border-b border-slate-200 flex items-center justify-between">
          <div className="flex items-center gap-2">
            <Clock className="w-4 h-4 text-blue-600" />
            <h2 className="text-sm font-bold text-slate-900">Generated Report History</h2>
          </div>
          <span className="text-xs text-slate-500">{history.length} recent record(s)</span>
        </div>

        {historyLoading ? (
          <div className="p-6 flex items-center gap-2 text-sm text-slate-500">
            <Loader2 className="w-4 h-4 animate-spin text-blue-600" />
            Loading report audit history...
          </div>
        ) : history.length === 0 ? (
          <div className="p-8 text-center text-sm text-slate-500">
            No reports have been generated yet. Select an evidence record or case above to export a PDF.
          </div>
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full text-left text-xs">
              <thead className="bg-slate-50 text-slate-500 uppercase tracking-wide text-[11px] border-b border-slate-200">
                <tr>
                  <th className="px-5 py-3 font-semibold">Timestamp</th>
                  <th className="px-5 py-3 font-semibold">Evidence ID</th>
                  <th className="px-5 py-3 font-semibold">Generated By</th>
                  <th className="px-5 py-3 font-semibold">Audit Description</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100">
                {history.map((item) => (
                  <tr key={item.id} className="hover:bg-slate-50">
                    <td className="px-5 py-3 whitespace-nowrap text-slate-600">
                      {formatDateTime(item.timestamp)}
                    </td>
                    <td className="px-5 py-3 whitespace-nowrap font-mono text-slate-900">
                      {item.evidence_id || '—'}
                    </td>
                    <td className="px-5 py-3 whitespace-nowrap text-slate-700 font-medium">
                      {item.actor}
                    </td>
                    <td className="px-5 py-3 text-slate-600 break-words max-w-xl">
                      {item.description}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </div>
    </div>
  );
}
