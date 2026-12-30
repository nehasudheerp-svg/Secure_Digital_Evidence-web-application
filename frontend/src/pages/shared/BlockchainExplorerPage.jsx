import { useCallback, useEffect, useState } from 'react';
import {
  AlertTriangle,
  Blocks,
  Eye,
  Info,
  Link2,
  Lock,
  RotateCw,
  ShieldAlert,
  ShieldCheck,
} from 'lucide-react';
import {
  getBlockchainChain,
  getBlockchainStatus,
  validateBlockchainChain,
} from '../../api/blockchainApi';
import { extractApiError } from '../../api/axiosClient';
import { useAuth } from '../../context/AuthContext';
import { ROLES } from '../../utils/authHelpers';
import { formatDateTime, truncateHash } from '../../utils/evidenceHelpers';
import BlockchainBlockDetails from '../../components/blockchain/BlockchainBlockDetails';
import EmptyState from '../../components/evidence/EmptyState';
import ErrorState from '../../components/evidence/ErrorState';
import LoadingSpinner from '../../components/evidence/LoadingSpinner';

export default function BlockchainExplorerPage() {
  const { user } = useAuth();
  const isAdmin = user?.role === ROLES.ADMIN;
  const evidenceBasePath = isAdmin ? '/admin/evidence' : '/user/evidence';

  const [statusData, setStatusData] = useState(null);
  const [chainData, setChainData] = useState(null);
  const [validationData, setValidationData] = useState(null);
  const [selectedBlock, setSelectedBlock] = useState(null);
  const [loading, setLoading] = useState(true);
  const [validating, setValidating] = useState(false);
  const [error, setError] = useState('');
  const [refreshTick, setRefreshTick] = useState(0);

  const triggerRefresh = useCallback(() => {
    setLoading(true);
    setError('');
    setRefreshTick((n) => n + 1);
  }, []);

  useEffect(() => {
    let active = true;
    Promise.all([
      getBlockchainStatus(),
      getBlockchainChain(),
      validateBlockchainChain(),
    ])
      .then(([statusRes, chainRes, valRes]) => {
        if (!active) return;
        setStatusData(statusRes);
        setChainData(chainRes);
        setValidationData(valRes);
        setSelectedBlock((prev) => {
          if (!prev) return null;
          return chainRes.blocks?.find((b) => b.block_index === prev.block_index) || null;
        });
        setError('');
      })
      .catch((err) => {
        if (!active) return;
        setError(extractApiError(err, 'Failed to load blockchain explorer data.'));
      })
      .finally(() => {
        if (active) setLoading(false);
      });

    return () => {
      active = false;
    };
  }, [refreshTick]);

  const handleRunValidation = async () => {
    setValidating(true);
    setError('');
    try {
      const val = await validateBlockchainChain();
      setValidationData(val);
      const st = await getBlockchainStatus();
      setStatusData(st);
    } catch (err) {
      setError(extractApiError(err, 'Chain validation request failed.'));
    } finally {
      setValidating(false);
    }
  };

  if (loading) {
    return <LoadingSpinner label="Loading simulated blockchain ledger..." fullHeight />;
  }

  if (error && !chainData) {
    return (
      <ErrorState
        title="Blockchain Explorer unavailable"
        message={error}
        onRetry={triggerRefresh}
      />
    );
  }

  const blocks = chainData?.blocks || [];
  const genesisBlock = blocks.find((b) => b.block_index === 0) || null;
  const latestBlock = blocks.length > 0 ? blocks[blocks.length - 1] : null;
  const isValid = Boolean(validationData?.is_valid);
  const validationErrors = validationData?.errors || [];

  return (
    <div className="space-y-6">
      {/* Banner */}
      <section className="rounded-2xl bg-gradient-to-br from-[#0B1220] via-[#111C33] to-[#1E3A8A] text-white p-6 sm:p-8 shadow-lg">
        <div className="flex flex-col lg:flex-row lg:items-center lg:justify-between gap-4">
          <div>
            <span className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-full text-[11px] font-semibold uppercase tracking-wider bg-blue-500/20 text-blue-200 border border-blue-400/30">
              Centralized SQLite Blockchain Simulation
            </span>
            <h2 className="mt-3 text-2xl sm:text-3xl font-bold tracking-tight">
              Blockchain Ledger Explorer
            </h2>
            <p className="mt-1.5 text-sm text-blue-100/85 max-w-2xl">
              Inspect SHA-256 hash-linked blocks persisted in SQLite. Unauthorized evidence
              metadata is automatically redacted by the backend for investigator accounts.
            </p>
          </div>

          <div className="flex flex-wrap items-center gap-2.5 shrink-0">
            <button
              type="button"
              disabled={validating}
              onClick={handleRunValidation}
              className="inline-flex items-center gap-2 px-4 py-2.5 rounded-xl bg-blue-500 hover:bg-blue-400 disabled:bg-blue-400/70 text-white text-sm font-semibold transition-colors cursor-pointer"
            >
              <ShieldCheck className={`w-4 h-4 ${validating ? 'animate-pulse' : ''}`} />
              {validating ? 'Validating...' : 'Validate Chain Integrity'}
            </button>
            <button
              type="button"
              onClick={triggerRefresh}
              title="Refresh explorer"
              className="p-2.5 rounded-xl bg-white/10 hover:bg-white/20 text-white border border-white/20 cursor-pointer"
            >
              <RotateCw className="w-4 h-4" />
            </button>
          </div>
        </div>
      </section>

      {/* Honest Simulation Disclosure */}
      <div className="p-3.5 rounded-xl bg-blue-50 border border-blue-200 text-xs text-blue-900 flex items-start gap-2.5">
        <Info className="w-4 h-4 text-blue-600 shrink-0 mt-0.5" />
        <span>
          <strong>Academic Simulation Notice:</strong> This is a centralized, tamper-evident
          Python blockchain simulation stored in SQLite (<code>is_decentralized: false</code>). It
          is not a decentralized Ethereum network.
        </span>
      </div>

      {/* Integrity Status Alert */}
      {isValid ? (
        <div className="p-4 rounded-xl bg-emerald-50 border border-emerald-200 text-emerald-900 flex flex-wrap items-center justify-between gap-3">
          <div className="flex items-center gap-3">
            <ShieldCheck className="w-6 h-6 text-emerald-600 shrink-0" />
            <div>
              <p className="text-sm font-bold">Chain Integrity VALID</p>
              <p className="text-xs text-emerald-800">
                All {validationData?.checked_blocks ?? 0} blocks verified — Genesis intact,
                sequential indices valid, and all SHA-256 hash links match.
              </p>
            </div>
          </div>
          <span className="text-[11px] font-medium text-emerald-700">
            Checked: {formatDateTime(validationData?.validated_at)}
          </span>
        </div>
      ) : (
        <div className="p-4 rounded-xl bg-red-50 border border-red-300 text-red-900 space-y-2">
          <div className="flex items-center gap-3">
            <ShieldAlert className="w-6 h-6 text-red-600 shrink-0" />
            <div>
              <p className="text-sm font-bold">
                Chain Integrity BROKEN — Tampering Detected (Block #
                {validationData?.corrupted_block_index ?? '?'})
              </p>
              <p className="text-xs text-red-800">
                One or more blocks or previous-hash links failed SHA-256 validation. New
                registrations are blocked until resolved.
              </p>
            </div>
          </div>
          <ul className="list-disc pl-9 text-xs text-red-800 space-y-0.5">
            {validationErrors.map((err, idx) => (
              <li key={idx}>
                <strong>{err.type}</strong> (Block #{err.block_index ?? 'N/A'}): {err.message}
              </li>
            ))}
          </ul>
        </div>
      )}

      {/* KPI Summary Cards */}
      <section className="grid grid-cols-1 sm:grid-cols-2 xl:grid-cols-4 gap-4">
        <div className="bg-white rounded-2xl border border-slate-200 p-5 shadow-xs">
          <p className="text-[11px] font-bold uppercase tracking-wider text-slate-500">
            Total Blocks
          </p>
          <p className="mt-2 text-3xl font-bold text-slate-900 tabular-nums">
            {statusData?.total_blocks ?? blocks.length}
          </p>
          <p className="mt-1 text-xs text-slate-500">
            {statusData?.evidence_records ?? 0} evidence record block(s)
          </p>
        </div>

        <div className="bg-white rounded-2xl border border-slate-200 p-5 shadow-xs">
          <p className="text-[11px] font-bold uppercase tracking-wider text-slate-500">
            Genesis Block
          </p>
          <p className="mt-2 text-base font-bold font-mono text-slate-900">
            {genesisBlock ? '#0 — Initialized' : 'Missing'}
          </p>
          <p className="mt-1 text-[11px] font-mono text-slate-500 truncate">
            {genesisBlock ? truncateHash(genesisBlock.current_hash, 10, 8) : '—'}
          </p>
        </div>

        <div className="bg-white rounded-2xl border border-slate-200 p-5 shadow-xs">
          <p className="text-[11px] font-bold uppercase tracking-wider text-slate-500">
            Latest Block
          </p>
          <p className="mt-2 text-3xl font-bold font-mono text-slate-900 tabular-nums">
            {latestBlock ? `#${latestBlock.block_index}` : '—'}
          </p>
          <p className="mt-1 text-[11px] font-mono text-slate-500 truncate">
            {latestBlock ? truncateHash(latestBlock.current_hash, 10, 8) : '—'}
          </p>
        </div>

        <div className="bg-white rounded-2xl border border-slate-200 p-5 shadow-xs">
          <p className="text-[11px] font-bold uppercase tracking-wider text-slate-500">
            Chain Integrity Status
          </p>
          <p
            className={`mt-2 text-xl font-bold flex items-center gap-2 ${
              isValid ? 'text-emerald-700' : 'text-red-700'
            }`}
          >
            {isValid ? (
              <>
                <ShieldCheck className="w-5 h-5" />
                VALID
              </>
            ) : (
              <>
                <AlertTriangle className="w-5 h-5" />
                INVALID
              </>
            )}
          </p>
          <p className="mt-1 text-xs text-slate-500">
            {validationErrors.length} error{validationErrors.length === 1 ? '' : 's'} detected
          </p>
        </div>
      </section>

      {/* Selected Block Detail View */}
      {selectedBlock && (
        <BlockchainBlockDetails
          block={selectedBlock}
          validationErrors={validationErrors}
          onClose={() => setSelectedBlock(null)}
          evidenceBasePath={evidenceBasePath}
        />
      )}

      {/* Blocks Table */}
      {blocks.length === 0 ? (
        <EmptyState
          icon={Blocks}
          title="No blocks in ledger"
          description="The blockchain ledger has not been initialized yet."
        />
      ) : (
        <div className="bg-white rounded-2xl border border-slate-200 overflow-hidden shadow-xs">
          <div className="px-5 py-4 border-b border-slate-200 flex items-center justify-between">
            <h3 className="text-sm font-bold text-slate-900 flex items-center gap-2">
              <Link2 className="w-4 h-4 text-blue-600" />
              Linked Blocks ({blocks.length})
            </h3>
            <span className="text-xs text-slate-500">
              {isAdmin ? 'Admin View: Full unredacted ledger' : 'Investigator View: Other users redacted'}
            </span>
          </div>

          <div className="overflow-x-auto">
            <table className="w-full text-left border-collapse min-w-[900px]">
              <thead>
                <tr className="bg-slate-50 border-b border-slate-200 text-[11px] font-bold uppercase tracking-wider text-slate-500">
                  <th className="py-3 px-4">Index</th>
                  <th className="py-3 px-4">Timestamp</th>
                  <th className="py-3 px-4">Evidence ID</th>
                  <th className="py-3 px-4">Evidence Hash</th>
                  <th className="py-3 px-4">Previous Hash</th>
                  <th className="py-3 px-4">Current Block Hash</th>
                  <th className="py-3 px-4 text-right">Inspect</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100 text-xs">
                {blocks.map((block) => {
                  const isGenesis = block.block_index === 0 || block.evidence_id === 'GENESIS';
                  const hasError = validationErrors.some((e) => e.block_index === block.block_index);
                  const isSelected = selectedBlock?.block_index === block.block_index;

                  return (
                    <tr
                      key={block.block_index}
                      className={`transition-colors ${
                        hasError
                          ? 'bg-red-50/70 hover:bg-red-50'
                          : isSelected
                            ? 'bg-blue-50/80'
                            : 'hover:bg-slate-50'
                      }`}
                    >
                      <td className="py-3 px-4 font-mono font-bold text-slate-900 whitespace-nowrap">
                        #{block.block_index}
                        {hasError && (
                          <span className="ml-2 inline-block px-1.5 py-0.5 rounded bg-red-600 text-white text-[9px] font-bold uppercase">
                            Corrupted
                          </span>
                        )}
                      </td>
                      <td className="py-3 px-4 text-slate-600 whitespace-nowrap">
                        {formatDateTime(block.timestamp)}
                      </td>
                      <td className="py-3 px-4 font-mono whitespace-nowrap">
                        {block.redacted ? (
                          <span className="inline-flex items-center gap-1 text-slate-400 italic">
                            <Lock className="w-3 h-3" />
                            REDACTED
                          </span>
                        ) : isGenesis ? (
                          <span className="px-2 py-0.5 rounded bg-blue-100 text-blue-800 font-bold text-[10px]">
                            GENESIS
                          </span>
                        ) : (
                          <span className="font-semibold text-slate-800">{block.evidence_id}</span>
                        )}
                      </td>
                      <td className="py-3 px-4 font-mono text-slate-600">
                        {block.redacted ? (
                          <span className="text-slate-400 italic">REDACTED</span>
                        ) : (
                          <span title={block.evidence_hash}>
                            {truncateHash(block.evidence_hash, 8, 6)}
                          </span>
                        )}
                      </td>
                      <td className="py-3 px-4 font-mono text-slate-500">
                        <span title={block.previous_hash}>
                          {truncateHash(block.previous_hash, 8, 6)}
                        </span>
                      </td>
                      <td className="py-3 px-4 font-mono font-semibold text-slate-800">
                        <span title={block.current_hash}>
                          {truncateHash(block.current_hash, 8, 6)}
                        </span>
                      </td>
                      <td className="py-3 px-4 text-right">
                        <button
                          type="button"
                          onClick={() => setSelectedBlock(block)}
                          className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded-lg text-blue-600 hover:bg-blue-100 font-semibold cursor-pointer"
                        >
                          <Eye className="w-3.5 h-3.5" />
                          Details
                        </button>
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        </div>
      )}
    </div>
  );
}
