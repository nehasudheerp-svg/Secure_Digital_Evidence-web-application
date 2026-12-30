import { useState } from 'react';
import {
  CheckCircle2,
  AlertTriangle,
  Link2,
  Clock,
  FileSearch,
} from 'lucide-react';
import { SAMPLE_LEDGER_RECORDS } from '../data/landingData';

const FILTERS = ['All', 'Verified', 'Anchored', 'Flagged'];

const StatusBadge = ({ status }) => {
  if (status === 'Verified') {
    return (
      <span className="inline-flex items-center gap-1.5 px-2.5 py-0.5 rounded bg-[#E5D9B8] border border-[#7B693F] text-[#4A412A] font-condensed text-[11px] font-semibold uppercase tracking-[0.12em]">
        <CheckCircle2 className="w-3 h-3 text-[#7B693F]" />
        Verified
      </span>
    );
  }
  if (status === 'Anchored') {
    return (
      <span className="inline-flex items-center gap-1.5 px-2.5 py-0.5 rounded bg-[#F5EFDA] border border-[#A4955B] text-[#4A412A] font-condensed text-[11px] font-semibold uppercase tracking-[0.12em]">
        <Link2 className="w-3 h-3 text-[#7B693F]" />
        Anchored
      </span>
    );
  }
  return (
    <span className="inline-flex items-center gap-1.5 px-2.5 py-0.5 rounded bg-[#4A412A] border border-[#4A412A] text-[#F5EFDA] font-condensed text-[11px] font-semibold uppercase tracking-[0.12em]">
      <AlertTriangle className="w-3 h-3 text-[#CBBE8A]" />
      Flagged
    </span>
  );
};

const LedgerPreviewSection = () => {
  const [filter, setFilter] = useState('All');
  const [selectedId, setSelectedId] = useState(SAMPLE_LEDGER_RECORDS[0].id);

  const visibleRecords =
    filter === 'All'
      ? SAMPLE_LEDGER_RECORDS
      : SAMPLE_LEDGER_RECORDS.filter((r) => r.status === filter);

  const activeRecord =
    SAMPLE_LEDGER_RECORDS.find((r) => r.id === selectedId) || visibleRecords[0];

  return (
    <section
      id="ledger"
      className="bg-[#E5D9B8] py-20 lg:py-24 border-b border-[#CBBE8A]"
    >
      <div className="max-w-7xl mx-auto px-5 sm:px-8">
        {/* Header + Filter Controls */}
        <div className="flex flex-col lg:flex-row lg:items-end justify-between gap-6 mb-10">
          <div className="max-w-2xl">
            <p className="font-condensed text-xs font-semibold uppercase tracking-[0.22em] text-[#7B693F] mb-3">
              Chain-of-Custody Registry Preview
            </p>
            <h2 className="font-serif text-3xl sm:text-4xl font-bold text-[#4A412A] leading-tight">
              Traceable Evidence Records &amp; Live Audit History
            </h2>
          </div>

          <div
            className="inline-flex flex-wrap gap-2 bg-[#F5EFDA] border border-[#CBBE8A] p-1.5 rounded-lg"
            role="tablist"
            aria-label="Filter evidence records by status"
          >
            {FILTERS.map((item) => (
              <button
                key={item}
                type="button"
                role="tab"
                aria-selected={filter === item}
                onClick={() => {
                  setFilter(item);
                  const nextList =
                    item === 'All'
                      ? SAMPLE_LEDGER_RECORDS
                      : SAMPLE_LEDGER_RECORDS.filter((r) => r.status === item);
                  if (nextList.length && !nextList.some((r) => r.id === selectedId)) {
                    setSelectedId(nextList[0].id);
                  }
                }}
                className={`px-3.5 py-1.5 rounded font-display text-xs font-semibold transition-colors cursor-pointer ${
                  filter === item
                    ? 'bg-[#4A412A] text-[#F5EFDA]'
                    : 'text-[#4A412A] hover:bg-[#E5D9B8]'
                }`}
              >
                {item}
              </button>
            ))}
          </div>
        </div>

        {/* Registry Table + Side Audit Log */}
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-start">
          {/* Table */}
          <div className="lg:col-span-8 bg-[#F5EFDA] border border-[#A4955B] rounded-xl overflow-hidden archival-card-shadow">
            <div className="overflow-x-auto">
              <table className="w-full text-left border-collapse">
                <thead>
                  <tr className="bg-[#4A412A] text-[#F5EFDA]">
                    <th className="py-3.5 px-4 font-condensed text-[11px] font-semibold uppercase tracking-[0.16em]">
                      Record / Case
                    </th>
                    <th className="py-3.5 px-4 font-condensed text-[11px] font-semibold uppercase tracking-[0.16em]">
                      Preserved Artifact
                    </th>
                    <th className="py-3.5 px-4 font-condensed text-[11px] font-semibold uppercase tracking-[0.16em] hidden sm:table-cell">
                      SHA-256 Digest
                    </th>
                    <th className="py-3.5 px-4 font-condensed text-[11px] font-semibold uppercase tracking-[0.16em]">
                      Status
                    </th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-[#CBBE8A]">
                  {visibleRecords.map((record) => {
                    const isSelected = activeRecord?.id === record.id;
                    return (
                      <tr
                        key={record.id}
                        onClick={() => setSelectedId(record.id)}
                        className={`cursor-pointer transition-colors ${
                          isSelected
                            ? 'bg-[#E5D9B8]/90'
                            : 'hover:bg-[#E5D9B8]/45'
                        }`}
                      >
                        <td className="py-4 px-4 align-top">
                          <p className="font-slab text-sm font-bold text-[#4A412A] tabular-nums">
                            {record.id}
                          </p>
                          <p className="font-condensed text-[11px] uppercase tracking-[0.12em] text-[#7B693F] font-semibold">
                            {record.caseId}
                          </p>
                        </td>
                        <td className="py-4 px-4 align-top">
                          <p className="font-sans text-xs font-semibold text-[#4A412A]">
                            {record.artifact}
                          </p>
                          <p className="font-sans text-[11px] text-[#4A412A]/70 mt-0.5">
                            Carrier: {record.carrier}
                          </p>
                        </td>
                        <td className="py-4 px-4 align-top hidden sm:table-cell">
                          <p className="font-mono text-[11px] text-[#4A412A]/85 tabular-nums">
                            {record.hash}
                          </p>
                          <p className="font-condensed text-[10px] uppercase tracking-[0.14em] text-[#7B693F] font-semibold mt-0.5">
                            Block {record.block}
                          </p>
                        </td>
                        <td className="py-4 px-4 align-top">
                          <StatusBadge status={record.status} />
                        </td>
                      </tr>
                    );
                  })}
                </tbody>
              </table>
            </div>
            <div className="px-4 py-3 bg-[#E5D9B8]/55 border-t border-[#CBBE8A] flex items-center justify-between text-[11px] text-[#4A412A]/75 font-sans">
              <span>Illustrative sample records showing custody verification format.</span>
              <span className="font-condensed uppercase tracking-[0.14em] font-semibold text-[#7B693F]">
                Select row to inspect log
              </span>
            </div>
          </div>

          {/* Audit Timeline Inspector */}
          <aside className="lg:col-span-4 bg-[#F5EFDA] border border-[#A4955B] rounded-xl overflow-hidden archival-card-shadow">
            <div className="px-5 py-4 bg-[#4A412A] text-[#F5EFDA] flex items-center justify-between">
              <div className="flex items-center gap-2">
                <FileSearch className="w-4 h-4 text-[#CBBE8A]" />
                <span className="font-condensed text-xs font-semibold uppercase tracking-[0.18em]">
                  Custody Audit Log
                </span>
              </div>
              <span className="font-mono text-[11px] text-[#CBBE8A] tabular-nums">
                {activeRecord.id}
              </span>
            </div>

            <div className="p-5 space-y-4">
              <div className="pb-3 border-b border-[#CBBE8A]">
                <p className="font-sans text-xs font-semibold text-[#4A412A]">
                  {activeRecord.artifact}
                </p>
                <p className="font-sans text-[11px] text-[#7B693F] mt-0.5">
                  {activeRecord.investigator} · Block {activeRecord.block}
                </p>
              </div>

              <ol className="relative border-l border-[#A4955B] ml-2 space-y-4">
                {activeRecord.events.map((ev, i) => (
                  <li key={`${ev.time}-${i}`} className="ml-4">
                    <span className="absolute -left-[5px] mt-1.5 w-2.5 h-2.5 rounded-full bg-[#7B693F] border-2 border-[#F5EFDA]" />
                    <div className="flex items-center gap-1.5 text-[10px] font-condensed uppercase tracking-[0.14em] text-[#7B693F] font-semibold">
                      <Clock className="w-3 h-3" />
                      {ev.time} · {ev.actor}
                    </div>
                    <p className="font-sans text-xs text-[#4A412A] mt-0.5 leading-snug">
                      {ev.action}
                    </p>
                  </li>
                ))}
              </ol>
            </div>
          </aside>
        </div>
      </div>
    </section>
  );
};

export default LedgerPreviewSection;
