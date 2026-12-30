import { useCallback, useEffect, useRef, useState } from 'react';
import { Link } from 'react-router-dom';
import {
  AlertCircle,
  Bot,
  Briefcase,
  Check,
  Copy,
  FolderLock,
  Loader2,
  Send,
  Sparkles,
  Trash2,
  User as UserIcon,
} from 'lucide-react';
import {
  askChatbot,
  clearChatHistory,
  getChatbotStatus,
  getChatHistory,
} from '../../api/chatbotApi';
import { listCases } from '../../api/casesApi';
import { listEvidence } from '../../api/evidenceApi';
import { extractApiError } from '../../api/axiosClient';
import { useAuth } from '../../context/AuthContext';
import { ROLES } from '../../utils/authHelpers';
import { formatDateTime } from '../../utils/evidenceHelpers';
import ConfirmationModal from '../../components/evidence/ConfirmationModal';

const SUGGESTED_PROMPTS = [
  'Summarize all my cases',
  'Show my evidence status summary',
  'How does SHA-256 verification detect tampering?',
  'How does the simulated blockchain work?',
];

const SOURCE_BADGES = {
  AI_WITH_SYSTEM_DATA: {
    label: 'AI + System Record',
    classes: 'bg-emerald-50 text-emerald-700 border-emerald-200',
  },
  AI_GENERAL: {
    label: 'AI General',
    classes: 'bg-blue-50 text-blue-700 border-blue-200',
  },
  FALLBACK_SYSTEM_DATA: {
    label: 'Live DB Record (Fallback)',
    classes: 'bg-amber-50 text-amber-800 border-amber-200',
  },
  FALLBACK_UNAVAILABLE: {
    label: 'Fallback Mode',
    classes: 'bg-slate-100 text-slate-700 border-slate-200',
  },
};

function renderInlineBold(text) {
  const parts = String(text).split(/(\*\*[^*]+\*\*)/g);
  return parts.map((part, i) => {
    if (part.startsWith('**') && part.endsWith('**') && part.length > 4) {
      return (
        <strong key={i} className="font-semibold text-slate-900">
          {part.slice(2, -2)}
        </strong>
      );
    }
    return part;
  });
}

function FormattedAnswer({ text }) {
  const blocks = String(text || '').split(/\n{2,}/);
  return (
    <div className="space-y-2.5 text-sm leading-relaxed text-slate-800">
      {blocks.map((block, idx) => {
        const trimmed = block.trim();
        if (!trimmed) return null;

        const isSystem = trimmed.startsWith('[SYSTEM RECORD');
        const isGeneral = trimmed.startsWith('[GENERAL EXPLANATION]');
        const lines = trimmed.split('\n');

        if (isSystem) {
          const header = lines[0];
          const body = lines.slice(1);
          return (
            <div
              key={idx}
              className="rounded-xl bg-slate-950 text-slate-100 border border-slate-800 p-3.5 space-y-1.5"
            >
              <p className="text-[10px] font-bold uppercase tracking-wider text-blue-300">
                {header.replace(/^\[|\]$/g, '')}
              </p>
              <div className="space-y-0.5 text-xs font-mono whitespace-pre-wrap break-words">
                {body.map((line, li) => (
                  <p key={li}>{line}</p>
                ))}
              </div>
            </div>
          );
        }

        if (isGeneral) {
          const header = lines[0];
          const body = lines.slice(1).join('\n');
          return (
            <div
              key={idx}
              className="rounded-xl bg-blue-50/60 border border-blue-100 p-3.5 space-y-1"
            >
              <p className="text-[10px] font-bold uppercase tracking-wider text-blue-700">
                {header.replace(/^\[|\]$/g, '')}
              </p>
              <p className="text-xs sm:text-sm text-slate-700 whitespace-pre-wrap">
                {renderInlineBold(body)}
              </p>
            </div>
          );
        }

        return (
          <p key={idx} className="whitespace-pre-wrap break-words">
            {renderInlineBold(trimmed)}
          </p>
        );
      })}
    </div>
  );
}

export default function ChatbotPage() {
  const { user } = useAuth();
  const isAdmin = user?.role === ROLES.ADMIN;
  const casesPath = isAdmin ? '/admin/cases' : '/user/cases';
  const evidencePath = isAdmin ? '/admin/evidence' : '/user/evidence';

  const [statusInfo, setStatusInfo] = useState(null);
  const [cases, setCases] = useState([]);
  const [evidenceList, setEvidenceList] = useState([]);
  const [messages, setMessages] = useState([]);
  const [loadingInit, setLoadingInit] = useState(true);

  const [selectedCaseId, setSelectedCaseId] = useState('');
  const [selectedEvidenceId, setSelectedEvidenceId] = useState('');
  const [input, setInput] = useState('');
  const [sending, setSending] = useState(false);
  const [error, setError] = useState('');
  const [copiedId, setCopiedId] = useState(null);
  const [clearOpen, setClearOpen] = useState(false);
  const [clearing, setClearing] = useState(false);

  const bottomRef = useRef(null);

  useEffect(() => {
    let active = true;
    Promise.all([
      getChatbotStatus().catch(() => null),
      getChatHistory({ limit: 50 }).catch(() => ({ items: [] })),
      listCases({ limit: 100 }).catch(() => ({ items: [] })),
      listEvidence({ limit: 100 }).catch(() => ({ items: [] })),
    ])
      .then(([statusRes, historyRes, casesRes, evidenceRes]) => {
        if (!active) return;
        setStatusInfo(statusRes);
        // API returns newest first -> reverse to display chronologically in chat
        const chronological = [...(historyRes?.items || [])].reverse();
        setMessages(chronological);
        setCases(casesRes?.items || []);
        setEvidenceList(evidenceRes?.items || []);
      })
      .finally(() => {
        if (active) setLoadingInit(false);
      });
    return () => {
      active = false;
    };
  }, []);

  useEffect(() => {
    bottomRef.current?.scrollIntoView({ behavior: 'smooth' });
  }, [messages.length, sending]);

  const sendQuestion = useCallback(
    async (questionText) => {
      const cleaned = (questionText ?? input).trim();
      if (!cleaned || sending) return;

      setError('');
      setSending(true);
      setInput('');

      try {
        const res = await askChatbot({
          question: cleaned,
          case_id: selectedCaseId || null,
          evidence_id: selectedEvidenceId || null,
        });
        setMessages((prev) => [
          ...prev,
          {
            id: res.id || `local-${Date.now()}`,
            question: res.question,
            answer: res.answer,
            case_id: res.case_id,
            evidence_id: res.evidence_id,
            source_type: res.source_type,
            model_used: res.model_used,
            created_at: res.timestamp,
          },
        ]);
      } catch (err) {
        setError(extractApiError(err, 'Failed to get response from the AI assistant.'));
        setInput(cleaned);
      } finally {
        setSending(false);
      }
    },
    [input, sending, selectedCaseId, selectedEvidenceId],
  );

  const handleSubmit = (e) => {
    e.preventDefault();
    sendQuestion();
  };

  const handleKeyDown = (e) => {
    if (e.key === 'Enter' && !e.shiftKey) {
      e.preventDefault();
      sendQuestion();
    }
  };

  const handleCopy = async (id, text) => {
    try {
      await navigator.clipboard.writeText(text);
      setCopiedId(id);
      setTimeout(() => setCopiedId((p) => (p === id ? null : p)), 1500);
    } catch {
      // ignore clipboard refusal
    }
  };

  const handleClearHistory = async () => {
    setClearing(true);
    try {
      await clearChatHistory();
      setMessages([]);
      setClearOpen(false);
    } catch (err) {
      setError(extractApiError(err, 'Failed to clear chat history.'));
      setClearOpen(false);
    } finally {
      setClearing(false);
    }
  };

  return (
    <div className="space-y-4 max-w-5xl">
      {/* Header Banner */}
      <section className="rounded-2xl bg-gradient-to-br from-[#0B1220] via-[#111C33] to-[#1E3A8A] text-white p-5 sm:p-6 shadow-lg">
        <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-3">
          <div className="flex items-start gap-3.5">
            <div className="w-11 h-11 rounded-xl bg-blue-500/20 border border-blue-400/30 flex items-center justify-center shrink-0">
              <Bot className="w-6 h-6 text-blue-300" />
            </div>
            <div>
              <h2 className="text-xl sm:text-2xl font-bold tracking-tight">
                AI Forensic &amp; Case Assistant
              </h2>
              <p className="text-xs sm:text-sm text-blue-100/85 mt-0.5">
                Ask about your cases, evidence hashes, verification results, blockchain status, or
                any general question.
              </p>
            </div>
          </div>

          <div className="flex items-center gap-2 shrink-0">
            {statusInfo && (
              <span
                className={`inline-flex items-center gap-1.5 px-3 py-1 rounded-full text-[11px] font-semibold border ${
                  statusInfo.openai_configured
                    ? 'bg-emerald-500/20 text-emerald-200 border-emerald-400/30'
                    : 'bg-amber-500/20 text-amber-200 border-amber-400/30'
                }`}
              >
                <span
                  className={`w-1.5 h-1.5 rounded-full ${
                    statusInfo.openai_configured ? 'bg-emerald-400' : 'bg-amber-400'
                  }`}
                />
                {statusInfo.openai_configured
                  ? `${statusInfo.provider || 'AI'}: ${statusInfo.model}`
                  : 'Database Mode (No API Key)'}
              </span>
            )}
            {messages.length > 0 && (
              <button
                type="button"
                onClick={() => setClearOpen(true)}
                title="Clear chat history"
                className="p-2 rounded-xl bg-white/10 hover:bg-red-500/30 text-white border border-white/15 cursor-pointer"
              >
                <Trash2 className="w-4 h-4" />
              </button>
            )}
          </div>
        </div>
      </section>

      {statusInfo && !statusInfo.openai_configured && (
        <div className="p-3 rounded-xl bg-amber-50 border border-amber-200 text-xs text-amber-900 flex items-start gap-2">
          <AlertCircle className="w-4 h-4 text-amber-600 shrink-0 mt-0.5" />
          <span>
            <strong>OpenAI API Key not set:</strong> The assistant is currently answering from your
            live authorized SQLite cases/evidence and built-in explanations. Add{' '}
            <code className="font-mono bg-amber-100 px-1 rounded">OPENAI_API_KEY</code> to{' '}
            <code className="font-mono bg-amber-100 px-1 rounded">backend/.env</code> and restart
            the backend to enable open-ended AI answers on any topic.
          </span>
        </div>
      )}

      {/* Chat Container */}
      <div className="bg-white rounded-2xl border border-slate-200 shadow-sm flex flex-col min-h-[480px] max-h-[68vh] overflow-hidden">
        {/* Context Selectors */}
        <div className="px-4 py-3 bg-slate-50 border-b border-slate-200 grid grid-cols-1 sm:grid-cols-2 gap-3 shrink-0">
          <div className="flex items-center gap-2">
            <Briefcase className="w-4 h-4 text-blue-600 shrink-0" />
            <select
              value={selectedCaseId}
              onChange={(e) => setSelectedCaseId(e.target.value)}
              aria-label="Attach case context"
              className="w-full px-3 py-1.5 rounded-lg border border-slate-300 bg-white text-xs text-slate-800 focus:border-blue-600 focus:outline-none"
            >
              <option value="">Attach Case Context (optional)</option>
              {cases.map((c) => (
                <option key={c.case_id} value={c.case_id}>
                  {c.case_id} — {c.title}
                </option>
              ))}
            </select>
          </div>

          <div className="flex items-center gap-2">
            <FolderLock className="w-4 h-4 text-indigo-600 shrink-0" />
            <select
              value={selectedEvidenceId}
              onChange={(e) => setSelectedEvidenceId(e.target.value)}
              aria-label="Attach evidence context"
              className="w-full px-3 py-1.5 rounded-lg border border-slate-300 bg-white text-xs text-slate-800 focus:border-blue-600 focus:outline-none"
            >
              <option value="">Attach Evidence Context (optional)</option>
              {evidenceList.map((ev) => (
                <option key={ev.evidence_id} value={ev.evidence_id}>
                  {ev.evidence_id} — {ev.original_filename}
                </option>
              ))}
            </select>
          </div>
        </div>

        {/* Messages Thread */}
        <div className="flex-1 overflow-y-auto p-4 sm:p-5 space-y-5">
          {loadingInit ? (
            <div className="h-full flex items-center justify-center gap-2 text-sm text-slate-500 py-16">
              <Loader2 className="w-5 h-5 animate-spin text-blue-600" />
              Loading assistant history...
            </div>
          ) : messages.length === 0 ? (
            <div className="py-8 text-center space-y-5">
              <div className="w-12 h-12 rounded-2xl bg-blue-50 border border-blue-200 text-blue-600 mx-auto flex items-center justify-center">
                <Sparkles className="w-6 h-6" />
              </div>
              <div>
                <h3 className="text-base font-bold text-slate-900">
                  How can I help with your investigation today?
                </h3>
                <p className="text-xs text-slate-500 mt-1 max-w-md mx-auto">
                  Select a case or evidence item above, type a <span className="font-mono">CASE-...</span>{' '}
                  or <span className="font-mono">EVD-...</span> ID directly, or ask any question.
                </p>
              </div>
              <div className="flex flex-wrap justify-center gap-2 max-w-xl mx-auto">
                {SUGGESTED_PROMPTS.map((prompt) => (
                  <button
                    key={prompt}
                    type="button"
                    onClick={() => sendQuestion(prompt)}
                    className="px-3.5 py-2 rounded-full bg-slate-50 hover:bg-blue-50 border border-slate-200 hover:border-blue-300 text-xs font-medium text-slate-700 hover:text-blue-700 transition-colors cursor-pointer"
                  >
                    {prompt}
                  </button>
                ))}
              </div>
            </div>
          ) : (
            messages.map((msg) => {
              const badge = SOURCE_BADGES[msg.source_type] || SOURCE_BADGES.FALLBACK_UNAVAILABLE;
              return (
                <div key={msg.id} className="space-y-3">
                  {/* User Message */}
                  <div className="flex items-start justify-end gap-2.5">
                    <div className="max-w-[82%] rounded-2xl rounded-tr-sm bg-blue-600 text-white px-4 py-2.5 shadow-xs">
                      <p className="text-sm whitespace-pre-wrap break-words">{msg.question}</p>
                      <div className="mt-1.5 flex flex-wrap items-center justify-end gap-2 text-[10px] text-blue-100/90">
                        {msg.case_id && (
                          <span className="font-mono bg-blue-700/70 px-1.5 py-0.5 rounded">
                            {msg.case_id}
                          </span>
                        )}
                        {msg.evidence_id && (
                          <span className="font-mono bg-blue-700/70 px-1.5 py-0.5 rounded">
                            {msg.evidence_id}
                          </span>
                        )}
                        <span>{formatDateTime(msg.created_at)}</span>
                      </div>
                    </div>
                    <div className="w-8 h-8 rounded-full bg-[#0B1220] text-blue-300 flex items-center justify-center shrink-0">
                      <UserIcon className="w-4 h-4" />
                    </div>
                  </div>

                  {/* Assistant Message */}
                  <div className="flex items-start gap-2.5">
                    <div className="w-8 h-8 rounded-full bg-blue-50 border border-blue-200 text-blue-600 flex items-center justify-center shrink-0">
                      <Bot className="w-4 h-4" />
                    </div>
                    <div className="max-w-[88%] flex-1 rounded-2xl rounded-tl-sm bg-white border border-slate-200 p-4 shadow-xs space-y-3">
                      <FormattedAnswer text={msg.answer} />

                      <div className="pt-2 border-t border-slate-100 flex flex-wrap items-center justify-between gap-2 text-[10px]">
                        <div className="flex flex-wrap items-center gap-1.5">
                          <span
                            className={`px-2 py-0.5 rounded-full font-semibold border ${badge.classes}`}
                          >
                            {badge.label}
                          </span>
                          {msg.model_used && (
                            <span className="font-mono text-slate-400">{msg.model_used}</span>
                          )}
                          {msg.case_id && (
                            <Link
                              to={`${casesPath}/${encodeURIComponent(msg.case_id)}`}
                              className="font-mono font-semibold text-blue-600 hover:underline"
                            >
                              Open {msg.case_id}
                            </Link>
                          )}
                          {msg.evidence_id && (
                            <Link
                              to={`${evidencePath}/${encodeURIComponent(msg.evidence_id)}`}
                              className="font-mono font-semibold text-indigo-600 hover:underline"
                            >
                              Open {msg.evidence_id}
                            </Link>
                          )}
                        </div>

                        <button
                          type="button"
                          onClick={() => handleCopy(msg.id, msg.answer)}
                          className="inline-flex items-center gap-1 text-slate-400 hover:text-slate-700 font-semibold cursor-pointer"
                        >
                          {copiedId === msg.id ? (
                            <>
                              <Check className="w-3 h-3 text-emerald-600" />
                              Copied
                            </>
                          ) : (
                            <>
                              <Copy className="w-3 h-3" />
                              Copy
                            </>
                          )}
                        </button>
                      </div>
                    </div>
                  </div>
                </div>
              );
            })
          )}

          {sending && (
            <div className="flex items-center gap-2.5 text-xs text-slate-500">
              <div className="w-8 h-8 rounded-full bg-blue-50 border border-blue-200 text-blue-600 flex items-center justify-center shrink-0">
                <Loader2 className="w-4 h-4 animate-spin" />
              </div>
              <span>Checking authorized records and preparing response...</span>
            </div>
          )}

          <div ref={bottomRef} />
        </div>

        {/* Error Strip */}
        {error && (
          <div className="mx-4 mb-2 p-2.5 rounded-lg bg-red-50 border border-red-200 text-xs text-red-700 flex items-center gap-2">
            <AlertCircle className="w-4 h-4 shrink-0" />
            <span>{error}</span>
          </div>
        )}

        {/* Composer */}
        <form
          onSubmit={handleSubmit}
          className="p-3 sm:p-4 bg-slate-50 border-t border-slate-200 flex items-end gap-2.5 shrink-0"
        >
          <textarea
            rows={1}
            value={input}
            onChange={(e) => setInput(e.target.value)}
            onKeyDown={handleKeyDown}
            disabled={sending}
            placeholder="Ask about a case, evidence file, blockchain, or anything else... (Enter to send)"
            className="flex-1 resize-none px-4 py-2.5 rounded-xl bg-white border border-slate-300 text-sm text-slate-900 placeholder:text-slate-400 focus:border-blue-600 focus:ring-2 focus:ring-blue-500/20 focus:outline-none max-h-32"
          />
          <button
            type="submit"
            disabled={sending || !input.trim()}
            className="inline-flex items-center justify-center gap-2 px-4 py-2.5 rounded-xl bg-blue-600 hover:bg-blue-700 disabled:bg-slate-300 text-white text-sm font-semibold transition-colors cursor-pointer disabled:cursor-not-allowed shrink-0"
          >
            {sending ? (
              <Loader2 className="w-4 h-4 animate-spin" />
            ) : (
              <Send className="w-4 h-4" />
            )}
            <span className="hidden sm:inline">Send</span>
          </button>
        </form>
      </div>

      <ConfirmationModal
        open={clearOpen}
        title="Clear Chat History"
        message="This will permanently delete your saved AI Assistant conversation history. Evidence records, cases, and chain-of-custody logs are not affected."
        confirmLabel="Clear History"
        variant="danger"
        loading={clearing}
        onConfirm={handleClearHistory}
        onCancel={() => !clearing && setClearOpen(false)}
      />
    </div>
  );
}
