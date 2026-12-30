import { useCallback, useEffect, useState } from 'react';
import { useSearchParams } from 'react-router-dom';
import { ArrowRightLeft, RotateCw } from 'lucide-react';
import { getEvidenceDetail, listEvidence } from '../../api/evidenceApi';
import { getEvidenceCustody } from '../../api/verificationApi';
import { extractApiError } from '../../api/axiosClient';
import CustodyTimeline from '../../components/custody/CustodyTimeline';
import CustodyTransferModal from '../../components/custody/CustodyTransferModal';
import EmptyState from '../../components/evidence/EmptyState';
import ErrorState from '../../components/evidence/ErrorState';
import LoadingSpinner from '../../components/evidence/LoadingSpinner';
import StatusBadge from '../../components/evidence/StatusBadge';

export default function CustodyPage() {
  const [searchParams] = useSearchParams();
  const initialId = (searchParams.get('evidenceId') || '').toUpperCase();

  const [evidenceList, setEvidenceList] = useState([]);
  const [selectedId, setSelectedId] = useState(initialId);
  const [evidenceDetail, setEvidenceDetail] = useState(null);
  const [events, setEvents] = useState([]);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState('');
  const [transferOpen, setTransferOpen] = useState(false);
  const [refreshTick, setRefreshTick] = useState(0);

  useEffect(() => {
    let active = true;
    listEvidence({ limit: 100, sort_by: 'upload_date', sort_order: 'desc' })
      .then((res) => {
        if (!active) return;
        const items = res.items || [];
        setEvidenceList(items);
        if (!initialId && items.length > 0) {
          setSelectedId((prev) => prev || items[0].evidence_id);
        }
      })
      .catch(() => {
        // leave empty
      });
    return () => {
      active = false;
    };
  }, [initialId]);

  const triggerRefresh = useCallback(() => {
    setRefreshTick((n) => n + 1);
  }, []);

  useEffect(() => {
    if (!selectedId) return undefined;
    let active = true;
    Promise.all([getEvidenceDetail(selectedId), getEvidenceCustody(selectedId)])
      .then(([detail, custody]) => {
        if (!active) return;
        setEvidenceDetail(detail);
        setEvents(custody.items || []);
        setError('');
      })
      .catch((err) => {
        if (!active) return;
        setError(extractApiError(err, 'Unable to load chain of custody records.'));
        setEvents([]);
        setEvidenceDetail(null);
      })
      .finally(() => {
        if (active) setLoading(false);
      });
    return () => {
      active = false;
    };
  }, [selectedId, refreshTick]);

  const handleSelectChange = (e) => {
    setSelectedId(e.target.value);
    setLoading(Boolean(e.target.value));
    setError('');
  };

  return (
    <div className="space-y-6 max-w-5xl">
      <section className="rounded-2xl bg-gradient-to-br from-[#0B1220] via-[#111C33] to-[#1E3A8A] text-white p-6 sm:p-8 shadow-lg">
        <span className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-full text-[11px] font-semibold uppercase tracking-wider bg-blue-500/20 text-blue-200 border border-blue-400/30">
          Immutable Audit Trail
        </span>
        <h2 className="mt-3 text-2xl sm:text-3xl font-bold tracking-tight">
          Chain of Custody &amp; Transfers
        </h2>
        <p className="mt-1.5 text-sm text-blue-100/85 max-w-2xl">
          Inspect chronological, append-only custody events directly from SQLite and transfer
          custodial responsibility between registered users with reason tracking.
        </p>
      </section>

      <div className="bg-white rounded-2xl border border-slate-200 p-5 shadow-xs flex flex-col sm:flex-row sm:items-end justify-between gap-4">
        <div className="flex-1">
          <label
            htmlFor="custody-evidence-select"
            className="block text-xs font-semibold uppercase tracking-wide text-slate-600 mb-1.5"
          >
            Select Evidence Record
          </label>
          <select
            id="custody-evidence-select"
            value={selectedId}
            onChange={handleSelectChange}
            className="w-full px-3.5 py-2.5 rounded-lg border border-slate-300 bg-slate-50 text-sm text-slate-900 focus:bg-white focus:border-blue-600 focus:outline-none"
          >
            <option value="">Choose an evidence item...</option>
            {evidenceList.map((item) => (
              <option key={item.evidence_id} value={item.evidence_id}>
                {item.evidence_id} — {item.original_filename}
              </option>
            ))}
          </select>
        </div>

        <div className="flex items-center gap-2.5 shrink-0">
          <button
            type="button"
            disabled={!evidenceDetail}
            onClick={() => setTransferOpen(true)}
            className="inline-flex items-center gap-2 px-4 py-2.5 rounded-xl bg-blue-600 hover:bg-blue-700 disabled:bg-slate-300 text-white text-sm font-semibold transition-colors cursor-pointer disabled:cursor-not-allowed"
          >
            <ArrowRightLeft className="w-4 h-4" />
            Transfer Custody
          </button>
          <button
            type="button"
            disabled={!selectedId}
            onClick={() => {
              setLoading(true);
              triggerRefresh();
            }}
            title="Refresh timeline"
            className="p-2.5 rounded-xl border border-slate-300 bg-white hover:bg-slate-50 text-slate-700 cursor-pointer disabled:opacity-40"
          >
            <RotateCw className="w-4 h-4" />
          </button>
        </div>
      </div>

      {evidenceDetail && (
        <div className="bg-white rounded-2xl border border-slate-200 p-4 flex flex-wrap items-center justify-between gap-3 text-xs">
          <div className="space-y-0.5">
            <p className="font-bold text-slate-900">{evidenceDetail.original_filename}</p>
            <p className="text-slate-500">
              Current Custodian:{' '}
              <strong className="text-slate-800">
                {evidenceDetail.current_custodian_username
                  ? `@${evidenceDetail.current_custodian_username}`
                  : `User #${evidenceDetail.current_custodian_id}`}
              </strong>{' '}
              &bull; Uploader:{' '}
              <strong className="text-slate-800">
                {evidenceDetail.uploader_username
                  ? `@${evidenceDetail.uploader_username}`
                  : `User #${evidenceDetail.uploader_id}`}
              </strong>
            </p>
          </div>
          <StatusBadge status={evidenceDetail.status} showIcon size="md" />
        </div>
      )}

      {!selectedId ? (
        <EmptyState
          title="Select an evidence record"
          description="Choose an evidence item above to view its immutable chronological chain of custody."
        />
      ) : loading ? (
        <LoadingSpinner label="Loading chronological custody log..." />
      ) : error ? (
        <ErrorState
          title="Could not load custody trail"
          message={error}
          onRetry={() => {
            setLoading(true);
            triggerRefresh();
          }}
        />
      ) : (
        <CustodyTimeline
          events={events}
          title={`Chain of Custody — ${selectedId}`}
        />
      )}

      <CustodyTransferModal
        open={transferOpen}
        evidence={evidenceDetail}
        onClose={() => setTransferOpen(false)}
        onTransferred={() => triggerRefresh()}
      />
    </div>
  );
}
