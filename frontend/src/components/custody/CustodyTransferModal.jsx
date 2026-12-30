import { useEffect, useState } from 'react';
import {
  AlertCircle,
  ArrowRightLeft,
  CheckCircle2,
  Loader2,
  X,
} from 'lucide-react';
import {
  getTransferRecipients,
  transferEvidenceCustody,
} from '../../api/verificationApi';
import { extractApiError } from '../../api/axiosClient';
import { formatRoleLabel } from '../../utils/authHelpers';
import { formatDateTime } from '../../utils/evidenceHelpers';

function CustodyTransferForm({ evidence, onClose, onTransferred }) {
  const [recipients, setRecipients] = useState([]);
  const [loadingRecipients, setLoadingRecipients] = useState(true);
  const [recipientUsername, setRecipientUsername] = useState('');
  const [reason, setReason] = useState('');
  const [step, setStep] = useState('form'); // 'form' | 'confirm' | 'done'
  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState('');
  const [transferResult, setTransferResult] = useState(null);

  useEffect(() => {
    let active = true;
    getTransferRecipients()
      .then((list) => {
        if (!active) return;
        const filtered = (list || []).filter(
          (u) => u.id !== evidence?.current_custodian_id,
        );
        setRecipients(filtered);
      })
      .catch((err) => {
        if (!active) return;
        setError(extractApiError(err, 'Unable to load recipient users.'));
      })
      .finally(() => {
        if (active) setLoadingRecipients(false);
      });

    return () => {
      active = false;
    };
  }, [evidence?.current_custodian_id]);

  const selectedUser = recipients.find((u) => u.username === recipientUsername);

  const handleProceedConfirm = (e) => {
    e.preventDefault();
    setError('');
    if (!recipientUsername) {
      setError('Please select a recipient investigator.');
      return;
    }
    if (reason.trim().length < 3) {
      setError('Please provide a transfer reason (at least 3 characters).');
      return;
    }
    setStep('confirm');
  };

  const handleConfirmTransfer = async () => {
    setSubmitting(true);
    setError('');
    try {
      const result = await transferEvidenceCustody(evidence.evidence_id, {
        recipient_username: recipientUsername,
        reason: reason.trim(),
      });
      setTransferResult(result);
      setStep('done');
      onTransferred?.(result);
    } catch (err) {
      setError(extractApiError(err, 'Custody transfer failed.'));
      setStep('form');
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <div
      className="fixed inset-0 z-[100] flex items-center justify-center p-4 bg-slate-950/65 backdrop-blur-xs"
      role="dialog"
      aria-modal="true"
      aria-labelledby="transfer-modal-title"
      onClick={() => !submitting && onClose?.()}
    >
      <div
        className="w-full max-w-lg bg-white rounded-2xl border border-slate-200 shadow-2xl overflow-hidden"
        onClick={(e) => e.stopPropagation()}
      >
        <div className="px-6 py-4 bg-[#0B1220] text-white flex items-center justify-between">
          <div className="flex items-center gap-2.5">
            <ArrowRightLeft className="w-4 h-4 text-blue-400" />
            <h3 id="transfer-modal-title" className="text-base font-bold">
              Transfer Evidence Custody
            </h3>
          </div>
          <button
            type="button"
            disabled={submitting}
            onClick={onClose}
            aria-label="Close modal"
            className="p-1 rounded-md text-slate-400 hover:text-white hover:bg-slate-800 cursor-pointer disabled:opacity-50"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        <div className="p-6 space-y-4">
          {error && (
            <div className="p-3 rounded-lg bg-red-50 border border-red-200 text-red-700 text-xs flex items-start gap-2">
              <AlertCircle className="w-4 h-4 shrink-0 mt-0.5" />
              <span>{error}</span>
            </div>
          )}

          {step === 'done' && transferResult ? (
            <div className="space-y-4 text-center py-2">
              <div className="w-12 h-12 rounded-full bg-emerald-50 border border-emerald-200 text-emerald-600 mx-auto flex items-center justify-center">
                <CheckCircle2 className="w-6 h-6" />
              </div>
              <div>
                <h4 className="text-base font-bold text-slate-900">Custody Transferred</h4>
                <p className="text-xs text-slate-500 mt-1">
                  Immutable chain-of-custody record appended successfully.
                </p>
              </div>
              <div className="text-left p-4 rounded-xl bg-slate-50 border border-slate-200 space-y-2 text-xs">
                <p>
                  <strong className="text-slate-600">Evidence ID:</strong>{' '}
                  <span className="font-mono">{transferResult.evidence_id}</span>
                </p>
                <p>
                  <strong className="text-slate-600">Previous Custodian:</strong>{' '}
                  {transferResult.previous_custodian_username
                    ? `@${transferResult.previous_custodian_username}`
                    : `User #${transferResult.previous_custodian_id}`}
                </p>
                <p>
                  <strong className="text-slate-600">New Custodian:</strong>{' '}
                  <span className="font-semibold text-blue-700">
                    @{transferResult.current_custodian_username}
                  </span>
                </p>
                <p>
                  <strong className="text-slate-600">Transfer Timestamp:</strong>{' '}
                  {formatDateTime(transferResult.transferred_at)}
                </p>
              </div>
              <button
                type="button"
                onClick={onClose}
                className="px-5 py-2 rounded-lg bg-[#0B1220] hover:bg-slate-800 text-white text-sm font-semibold cursor-pointer"
              >
                Done
              </button>
            </div>
          ) : step === 'confirm' ? (
            <div className="space-y-4">
              <div className="p-4 rounded-xl bg-amber-50 border border-amber-200 text-xs text-amber-900 space-y-2">
                <p className="font-bold">Please confirm this custody transfer:</p>
                <p>
                  Evidence <span className="font-mono font-semibold">{evidence.evidence_id}</span>{' '}
                  will be transferred from{' '}
                  <strong>
                    {evidence.current_custodian_username
                      ? `@${evidence.current_custodian_username}`
                      : `User #${evidence.current_custodian_id}`}
                  </strong>{' '}
                  to{' '}
                  <strong>
                    {selectedUser
                      ? `${selectedUser.full_name} (@${selectedUser.username})`
                      : `@${recipientUsername}`}
                  </strong>
                  .
                </p>
                <p>
                  <strong>Reason:</strong> {reason.trim()}
                </p>
              </div>

              <div className="flex items-center justify-end gap-2.5">
                <button
                  type="button"
                  disabled={submitting}
                  onClick={() => setStep('form')}
                  className="px-4 py-2 rounded-lg text-sm font-semibold text-slate-700 bg-slate-100 hover:bg-slate-200 border border-slate-200 cursor-pointer disabled:opacity-50"
                >
                  Back
                </button>
                <button
                  type="button"
                  disabled={submitting}
                  onClick={handleConfirmTransfer}
                  className="inline-flex items-center gap-2 px-4 py-2 rounded-lg bg-blue-600 hover:bg-blue-700 text-white text-sm font-semibold cursor-pointer disabled:opacity-60"
                >
                  {submitting && <Loader2 className="w-4 h-4 animate-spin" />}
                  Confirm Transfer
                </button>
              </div>
            </div>
          ) : (
            <form onSubmit={handleProceedConfirm} className="space-y-4">
              <div className="p-3 rounded-xl bg-slate-50 border border-slate-200 text-xs">
                <p className="font-semibold text-slate-800">{evidence.original_filename}</p>
                <p className="font-mono text-slate-500 mt-0.5">{evidence.evidence_id}</p>
              </div>

              <div>
                <label
                  htmlFor="recipient-select"
                  className="block text-xs font-semibold uppercase tracking-wide text-slate-600 mb-1.5"
                >
                  Recipient Investigator / Custodian
                </label>
                {loadingRecipients ? (
                  <p className="text-xs text-slate-500 flex items-center gap-2 py-2">
                    <Loader2 className="w-3.5 h-3.5 animate-spin" />
                    Loading active users...
                  </p>
                ) : recipients.length === 0 ? (
                  <p className="text-xs text-amber-700 bg-amber-50 border border-amber-200 p-3 rounded-lg">
                    No other active recipient accounts found. Register another user account first.
                  </p>
                ) : (
                  <select
                    id="recipient-select"
                    value={recipientUsername}
                    onChange={(e) => setRecipientUsername(e.target.value)}
                    required
                    className="w-full px-3.5 py-2.5 rounded-lg border border-slate-300 bg-slate-50 text-sm text-slate-900 focus:bg-white focus:border-blue-600 focus:outline-none"
                  >
                    <option value="">Select recipient...</option>
                    {recipients.map((u) => (
                      <option key={u.id} value={u.username}>
                        {u.full_name} (@{u.username}) — {formatRoleLabel(u.role)}
                      </option>
                    ))}
                  </select>
                )}
              </div>

              <div>
                <label
                  htmlFor="transfer-reason"
                  className="block text-xs font-semibold uppercase tracking-wide text-slate-600 mb-1.5"
                >
                  Transfer Reason
                </label>
                <textarea
                  id="transfer-reason"
                  rows={3}
                  required
                  value={reason}
                  onChange={(e) => setReason(e.target.value)}
                  placeholder="e.g., Handing over to forensic lab specialist for audio analysis..."
                  className="w-full px-3.5 py-2.5 rounded-lg border border-slate-300 bg-slate-50 text-sm text-slate-900 placeholder:text-slate-400 focus:bg-white focus:border-blue-600 focus:outline-none"
                />
              </div>

              <div className="flex items-center justify-end gap-2.5 pt-1">
                <button
                  type="button"
                  onClick={onClose}
                  className="px-4 py-2 rounded-lg text-sm font-semibold text-slate-700 bg-slate-100 hover:bg-slate-200 border border-slate-200 cursor-pointer"
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  disabled={loadingRecipients || recipients.length === 0}
                  className="px-4 py-2 rounded-lg bg-blue-600 hover:bg-blue-700 disabled:bg-slate-300 text-white text-sm font-semibold cursor-pointer disabled:cursor-not-allowed"
                >
                  Review Transfer
                </button>
              </div>
            </form>
          )}
        </div>
      </div>
    </div>
  );
}

export default function CustodyTransferModal({ open, evidence, onClose, onTransferred }) {
  if (!open || !evidence) return null;
  return (
    <CustodyTransferForm
      key={evidence.evidence_id}
      evidence={evidence}
      onClose={onClose}
      onTransferred={onTransferred}
    />
  );
}
