import { useEffect, useRef, useState } from 'react';
import {
  AlertCircle,
  Check,
  CheckCircle2,
  Copy,
  Cpu,
  Download,
  Eye,
  EyeOff,
  FileSearch,
  ImagePlus,
  Info,
  Loader2,
  Lock,
  ShieldCheck,
  Sparkles,
  Unlock,
  Upload,
} from 'lucide-react';
import { extractApiError } from '../../api/axiosClient';
import { listEvidence } from '../../api/evidenceApi';
import {
  embedStegoPayload,
  extractStegoPayload,
  getSteganographyStatus,
  inspectCoverCapacity,
} from '../../api/steganographyApi';
import { formatFileSize } from '../../utils/evidenceHelpers';

function base64ToBlob(base64, mimeType) {
  const binary = atob(base64);
  const len = binary.length;
  const bytes = new Uint8Array(len);
  for (let i = 0; i < len; i += 1) {
    bytes[i] = binary.charCodeAt(i);
  }
  return new Blob([bytes], { type: mimeType });
}

function MetricCard({ label, value, sub, accent = 'slate' }) {
  const accents = {
    emerald: 'border-emerald-200 bg-emerald-50/60',
    blue: 'border-blue-200 bg-blue-50/60',
    amber: 'border-amber-200 bg-amber-50/60',
    slate: 'border-slate-200 bg-slate-50',
  };
  return (
    <div className={`rounded-xl border p-3 ${accents[accent] || accents.slate}`}>
      <p className="text-[11px] font-semibold uppercase tracking-wide text-slate-500">{label}</p>
      <p className="mt-1 text-base font-bold text-slate-900 font-mono">{value}</p>
      {sub && <p className="mt-0.5 text-[11px] text-slate-500">{sub}</p>}
    </div>
  );
}

function HashRow({ label, value, onCopy, copiedKey, rowKey }) {
  if (!value) return null;
  return (
    <div className="flex items-center justify-between gap-2 rounded-lg bg-slate-950 px-3 py-2 text-xs font-mono text-slate-200 border border-slate-800">
      <div className="min-w-0">
        <span className="text-slate-400 mr-2">{label}:</span>
        <span className="break-all">{value}</span>
      </div>
      <button
        type="button"
        onClick={() => onCopy(value, rowKey)}
        className="shrink-0 p-1 rounded hover:bg-slate-800 text-slate-300 cursor-pointer"
        title="Copy"
      >
        {copiedKey === rowKey ? <Check className="w-3.5 h-3.5 text-emerald-400" /> : <Copy className="w-3.5 h-3.5" />}
      </button>
    </div>
  );
}

export default function SteganographyPage() {
  const [activeTab, setActiveTab] = useState('embed');
  const [status, setStatus] = useState(null);
  const [statusError, setStatusError] = useState('');
  const [evidenceOptions, setEvidenceOptions] = useState([]);

  // Embed state
  const [coverFile, setCoverFile] = useState(null);
  const [coverPreviewUrl, setCoverPreviewUrl] = useState('');
  const [capacity, setCapacity] = useState(null);
  const [capacityLoading, setCapacityLoading] = useState(false);
  const [capacityError, setCapacityError] = useState('');

  const [payloadMode, setPayloadMode] = useState('message'); // 'message' | 'evidence'
  const [message, setMessage] = useState('');
  const [selectedEvidenceId, setSelectedEvidenceId] = useState('');
  const [embedPassphrase, setEmbedPassphrase] = useState('');
  const [showEmbedPass, setShowEmbedPass] = useState(false);
  const [outputFormat, setOutputFormat] = useState('png');

  const [embedding, setEmbedding] = useState(false);
  const [embedError, setEmbedError] = useState('');
  const [embedResult, setEmbedResult] = useState(null);

  // Extract state
  const [stegoFile, setStegoFile] = useState(null);
  const [stegoPreviewUrl, setStegoPreviewUrl] = useState('');
  const [extractPassphrase, setExtractPassphrase] = useState('');
  const [showExtractPass, setShowExtractPass] = useState(false);
  const [extracting, setExtracting] = useState(false);
  const [extractError, setExtractError] = useState('');
  const [extractResult, setExtractResult] = useState(null);

  const [copiedKey, setCopiedKey] = useState('');
  const coverInputRef = useRef(null);
  const stegoInputRef = useRef(null);

  useEffect(() => {
    let active = true;
    getSteganographyStatus()
      .then((data) => {
        if (active) setStatus(data);
      })
      .catch((err) => {
        if (active) setStatusError(extractApiError(err, 'Unable to load steganography model status.'));
      });

    listEvidence({ limit: 100, skip: 0 })
      .then((data) => {
        if (active) setEvidenceOptions(data.items || []);
      })
      .catch(() => {
        if (active) setEvidenceOptions([]);
      });

    return () => {
      active = false;
    };
  }, []);

  useEffect(() => {
    return () => {
      if (coverPreviewUrl) URL.revokeObjectURL(coverPreviewUrl);
    };
  }, [coverPreviewUrl]);

  useEffect(() => {
    return () => {
      if (stegoPreviewUrl) URL.revokeObjectURL(stegoPreviewUrl);
    };
  }, [stegoPreviewUrl]);

  const handleCopy = async (text, key) => {
    try {
      await navigator.clipboard.writeText(text);
      setCopiedKey(key);
      setTimeout(() => setCopiedKey(''), 1800);
    } catch {
      // ignore clipboard restrictions
    }
  };

  const handleCoverSelected = async (file) => {
    if (!file) return;
    setEmbedResult(null);
    setEmbedError('');
    setCapacityError('');
    setCapacity(null);

    if (coverPreviewUrl) URL.revokeObjectURL(coverPreviewUrl);
    setCoverFile(file);
    setCoverPreviewUrl(URL.createObjectURL(file));

    setCapacityLoading(true);
    try {
      const info = await inspectCoverCapacity(file);
      setCapacity(info);
    } catch (err) {
      setCapacityError(extractApiError(err, 'Cover image validation failed.'));
    } finally {
      setCapacityLoading(false);
    }
  };

  const handleStegoSelected = (file) => {
    if (!file) return;
    setExtractResult(null);
    setExtractError('');
    if (stegoPreviewUrl) URL.revokeObjectURL(stegoPreviewUrl);
    setStegoFile(file);
    setStegoPreviewUrl(URL.createObjectURL(file));
  };

  const handleEmbedSubmit = async (e) => {
    e.preventDefault();
    setEmbedError('');
    setEmbedResult(null);

    if (!coverFile) {
      setEmbedError('Please select a lossless PNG or BMP cover image first.');
      return;
    }
    if (payloadMode === 'message' && !message.trim()) {
      setEmbedError('Enter a secret message to hide inside the image.');
      return;
    }
    if (payloadMode === 'evidence' && !selectedEvidenceId) {
      setEmbedError('Select an authorized evidence record to embed.');
      return;
    }

    setEmbedding(true);
    try {
      const data = await embedStegoPayload({
        coverFile,
        message: message.trim(),
        evidenceId: payloadMode === 'evidence' ? selectedEvidenceId : '',
        passphrase: embedPassphrase,
        outputFormat,
      });
      setEmbedResult(data);
    } catch (err) {
      setEmbedError(extractApiError(err, 'Failed to embed hidden payload.'));
    } finally {
      setEmbedding(false);
    }
  };

  const handleDownloadStego = () => {
    if (!embedResult) return;
    const blob = base64ToBlob(embedResult.stego_image_base64, embedResult.mime_type);
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = embedResult.stego_filename;
    document.body.appendChild(a);
    a.click();
    a.remove();
    URL.revokeObjectURL(url);
  };

  const handleExtractSubmit = async (e) => {
    e.preventDefault();
    setExtractError('');
    setExtractResult(null);

    if (!stegoFile) {
      setExtractError('Please select a stego PNG or BMP image to inspect.');
      return;
    }

    setExtracting(true);
    try {
      const data = await extractStegoPayload({
        stegoFile,
        passphrase: extractPassphrase,
      });
      setExtractResult(data);
    } catch (err) {
      setExtractError(extractApiError(err, 'Could not extract a hidden payload from this image.'));
    } finally {
      setExtracting(false);
    }
  };

  const training = status?.training_metrics;
  const maxBytesForMode = capacity
    ? embedPassphrase.trim()
      ? capacity.max_encrypted_payload_bytes
      : capacity.max_payload_bytes
    : null;
  const messageByteCount = new TextEncoder().encode(message).length;

  return (
    <div className="space-y-6">
      {/* Header */}
      <div className="flex flex-col lg:flex-row lg:items-center lg:justify-between gap-4">
        <div>
          <div className="inline-flex items-center gap-2 rounded-full bg-blue-50 border border-blue-200 px-3 py-1 text-xs font-semibold text-blue-700 mb-2">
            <Cpu className="w-3.5 h-3.5" />
            LSTM-Guided Adaptive Steganography
          </div>
          <h1 className="text-2xl font-bold text-slate-900">LSTM-Based Image Steganography</h1>
          <p className="text-sm text-slate-500 mt-1 max-w-3xl">
            Hide confidential notes or authorized evidence fingerprints (ID + SHA-256 hash) inside
            lossless PNG/BMP images using a trained 4-gate LSTM suitability model and MSB-invariant
            adaptive LSB embedding. Original preserved evidence files are never altered.
          </p>
        </div>

        {/* Mode tabs */}
        <div className="inline-flex rounded-xl bg-slate-100 p-1 border border-slate-200 self-start">
          <button
            type="button"
            onClick={() => setActiveTab('embed')}
            className={`inline-flex items-center gap-2 px-4 py-2 rounded-lg text-sm font-semibold transition cursor-pointer ${
              activeTab === 'embed'
                ? 'bg-slate-900 text-white shadow-sm'
                : 'text-slate-600 hover:text-slate-900'
            }`}
          >
            <ImagePlus className="w-4 h-4" />
            Embed Payload
          </button>
          <button
            type="button"
            onClick={() => setActiveTab('extract')}
            className={`inline-flex items-center gap-2 px-4 py-2 rounded-lg text-sm font-semibold transition cursor-pointer ${
              activeTab === 'extract'
                ? 'bg-slate-900 text-white shadow-sm'
                : 'text-slate-600 hover:text-slate-900'
            }`}
          >
            <FileSearch className="w-4 h-4" />
            Extract Payload
          </button>
        </div>
      </div>

      {/* Model status banner */}
      {statusError ? (
        <div className="rounded-2xl border border-red-200 bg-red-50 p-4 flex items-start gap-3 text-sm text-red-700">
          <AlertCircle className="w-5 h-5 shrink-0 mt-0.5" />
          <span>{statusError}</span>
        </div>
      ) : status ? (
        <div className="rounded-2xl bg-slate-950 text-slate-100 border border-slate-800 p-5 space-y-4">
          <div className="flex flex-wrap items-center justify-between gap-3">
            <div className="flex items-center gap-3">
              <div className="w-10 h-10 rounded-xl bg-blue-600/20 border border-blue-500/30 flex items-center justify-center">
                <Sparkles className="w-5 h-5 text-blue-400" />
              </div>
              <div>
                <div className="flex items-center gap-2 flex-wrap">
                  <h2 className="text-sm font-bold text-white">{status.architecture}</h2>
                  <span
                    className={`inline-flex items-center gap-1 rounded-full px-2.5 py-0.5 text-[11px] font-semibold ${
                      status.model_trained
                        ? 'bg-emerald-500/20 text-emerald-300 border border-emerald-500/30'
                        : 'bg-amber-500/20 text-amber-300 border border-amber-500/30'
                    }`}
                  >
                    <CheckCircle2 className="w-3 h-3" />
                    {status.model_trained ? 'Model Trained & Ready' : 'Untrained'}
                  </span>
                </div>
                <p className="text-xs text-slate-400 mt-0.5">
                  Formats: {status.supported_cover_formats.join(', ').toUpperCase()} &middot; Block
                  size: {status.block_size}&times;{status.block_size} &middot; Params:{' '}
                  {status.param_count.toLocaleString()} &middot; Max payload:{' '}
                  {formatFileSize(status.max_payload_bytes)}
                </p>
              </div>
            </div>

            {training && (
              <div className="flex flex-wrap gap-2 text-xs font-mono">
                <span className="rounded-lg bg-slate-900 border border-slate-800 px-2.5 py-1.5 text-slate-300">
                  Epochs: <strong className="text-white">{training.epochs}</strong>
                </span>
                <span className="rounded-lg bg-slate-900 border border-slate-800 px-2.5 py-1.5 text-slate-300">
                  Val MSE: <strong className="text-emerald-400">{training.final_val_mse}</strong>
                </span>
                <span className="rounded-lg bg-slate-900 border border-slate-800 px-2.5 py-1.5 text-slate-300">
                  Val r: <strong className="text-blue-400">{training.final_val_pearson_r}</strong>
                </span>
              </div>
            )}
          </div>

          <div className="flex items-start gap-2 rounded-xl bg-slate-900/80 border border-slate-800 px-3.5 py-2.5 text-xs text-slate-300">
            <Info className="w-4 h-4 text-blue-400 shrink-0 mt-0.5" />
            <span>{status.note}</span>
          </div>
        </div>
      ) : (
        <div className="rounded-2xl border border-slate-200 bg-white p-5 flex items-center gap-3 text-sm text-slate-500">
          <Loader2 className="w-4 h-4 animate-spin text-blue-600" />
          Loading LSTM model status...
        </div>
      )}

      {/* EMBED TAB */}
      {activeTab === 'embed' && (
        <div className="grid grid-cols-1 xl:grid-cols-12 gap-6">
          {/* Left: Form */}
          <form onSubmit={handleEmbedSubmit} className="xl:col-span-5 space-y-5">
            <div className="rounded-2xl bg-white border border-slate-200 shadow-sm p-5 space-y-4">
              <h3 className="text-sm font-bold text-slate-900">1. Choose Lossless Cover Image</h3>

              <input
                ref={coverInputRef}
                type="file"
                accept=".png,.bmp,image/png,image/bmp"
                className="hidden"
                onChange={(e) => handleCoverSelected(e.target.files?.[0] || null)}
              />

              <button
                type="button"
                onClick={() => coverInputRef.current?.click()}
                onDragOver={(e) => e.preventDefault()}
                onDrop={(e) => {
                  e.preventDefault();
                  const file = e.dataTransfer.files?.[0];
                  if (file) handleCoverSelected(file);
                }}
                className="w-full rounded-xl border-2 border-dashed border-slate-300 hover:border-blue-500 hover:bg-blue-50/40 transition p-5 text-center cursor-pointer"
              >
                <Upload className="w-7 h-7 text-blue-600 mx-auto mb-2" />
                <p className="text-sm font-semibold text-slate-800">
                  {coverFile ? coverFile.name : 'Click or drag a PNG / BMP image'}
                </p>
                <p className="text-xs text-slate-500 mt-1">
                  {coverFile
                    ? `${formatFileSize(coverFile.size)} — click to replace`
                    : 'Lossless formats only (JPEG destroys LSB bits)'}
                </p>
              </button>

              {capacityLoading && (
                <div className="flex items-center gap-2 text-xs text-blue-600">
                  <Loader2 className="w-3.5 h-3.5 animate-spin" />
                  Running LSTM suitability scan on image blocks...
                </div>
              )}

              {capacityError && (
                <div className="rounded-xl bg-red-50 border border-red-200 p-3 flex items-start gap-2 text-xs text-red-700">
                  <AlertCircle className="w-4 h-4 shrink-0 mt-0.5" />
                  <span>{capacityError}</span>
                </div>
              )}

              {capacity && (
                <div className="rounded-xl bg-slate-50 border border-slate-200 p-3.5 space-y-2 text-xs">
                  <div className="grid grid-cols-2 gap-2">
                    <div>
                      <span className="text-slate-500">Dimensions:</span>{' '}
                      <strong className="text-slate-900">
                        {capacity.width}&times;{capacity.height} ({capacity.detected_format})
                      </strong>
                    </div>
                    <div>
                      <span className="text-slate-500">LSTM Blocks:</span>{' '}
                      <strong className="text-slate-900">{capacity.blocks_total}</strong>
                    </div>
                    <div>
                      <span className="text-slate-500">Max Payload:</span>{' '}
                      <strong className="text-emerald-700">
                        {formatFileSize(maxBytesForMode ?? capacity.max_payload_bytes)}
                      </strong>
                    </div>
                    <div>
                      <span className="text-slate-500">Mean Score:</span>{' '}
                      <strong className="text-blue-700">{capacity.mean_suitability_score}</strong>
                    </div>
                  </div>
                </div>
              )}
            </div>

            <div className="rounded-2xl bg-white border border-slate-200 shadow-sm p-5 space-y-4">
              <h3 className="text-sm font-bold text-slate-900">2. Configure Hidden Payload</h3>

              <div className="grid grid-cols-2 gap-2">
                <button
                  type="button"
                  onClick={() => setPayloadMode('message')}
                  className={`py-2 px-3 rounded-xl text-xs font-semibold border transition cursor-pointer ${
                    payloadMode === 'message'
                      ? 'bg-blue-600 text-white border-blue-600'
                      : 'bg-slate-50 text-slate-700 border-slate-200 hover:bg-slate-100'
                  }`}
                >
                  Custom Message
                </button>
                <button
                  type="button"
                  onClick={() => setPayloadMode('evidence')}
                  className={`py-2 px-3 rounded-xl text-xs font-semibold border transition cursor-pointer ${
                    payloadMode === 'evidence'
                      ? 'bg-blue-600 text-white border-blue-600'
                      : 'bg-slate-50 text-slate-700 border-slate-200 hover:bg-slate-100'
                  }`}
                >
                  Evidence Metadata
                </button>
              </div>

              {payloadMode === 'evidence' && (
                <div>
                  <label className="block text-xs font-semibold text-slate-700 mb-1.5">
                    Authorized Evidence Record
                  </label>
                  <select
                    value={selectedEvidenceId}
                    onChange={(e) => setSelectedEvidenceId(e.target.value)}
                    className="w-full rounded-xl border border-slate-300 bg-white px-3 py-2.5 text-sm text-slate-900 focus:outline-none focus:ring-2 focus:ring-blue-500"
                  >
                    <option value="">Select an evidence record...</option>
                    {evidenceOptions.map((item) => (
                      <option key={item.evidence_id} value={item.evidence_id}>
                        {item.evidence_id} — {item.original_filename}
                      </option>
                    ))}
                  </select>
                  <p className="text-[11px] text-slate-500 mt-1">
                    Embeds ID, filename, SHA-256 hash, case ID, category, size &amp; status as JSON.
                  </p>
                </div>
              )}

              <div>
                <div className="flex items-center justify-between mb-1.5">
                  <label className="text-xs font-semibold text-slate-700">
                    {payloadMode === 'evidence' ? 'Optional Note' : 'Secret Message'}
                  </label>
                  <span className="text-[11px] font-mono text-slate-500">
                    {messageByteCount} bytes
                    {maxBytesForMode !== null ? ` / ${maxBytesForMode}` : ''}
                  </span>
                </div>
                <textarea
                  rows={4}
                  value={message}
                  onChange={(e) => setMessage(e.target.value)}
                  placeholder={
                    payloadMode === 'evidence'
                      ? 'Optional custody/verification note to attach...'
                      : 'Enter text, forensic hash, or confidential note to hide...'
                  }
                  className="w-full rounded-xl border border-slate-300 px-3 py-2.5 text-sm text-slate-900 focus:outline-none focus:ring-2 focus:ring-blue-500 resize-y"
                />
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                <div>
                  <label className="block text-xs font-semibold text-slate-700 mb-1.5">
                    Passphrase (optional)
                  </label>
                  <div className="relative">
                    <Lock className="w-4 h-4 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2" />
                    <input
                      type={showEmbedPass ? 'text' : 'password'}
                      value={embedPassphrase}
                      onChange={(e) => setEmbedPassphrase(e.target.value)}
                      placeholder="SHA-256 keystream"
                      className="w-full rounded-xl border border-slate-300 pl-9 pr-9 py-2 text-sm text-slate-900 focus:outline-none focus:ring-2 focus:ring-blue-500"
                    />
                    <button
                      type="button"
                      onClick={() => setShowEmbedPass((v) => !v)}
                      className="absolute right-2.5 top-1/2 -translate-y-1/2 text-slate-400 hover:text-slate-700 cursor-pointer"
                    >
                      {showEmbedPass ? <EyeOff className="w-4 h-4" /> : <Eye className="w-4 h-4" />}
                    </button>
                  </div>
                </div>

                <div>
                  <label className="block text-xs font-semibold text-slate-700 mb-1.5">
                    Output Format
                  </label>
                  <select
                    value={outputFormat}
                    onChange={(e) => setOutputFormat(e.target.value)}
                    className="w-full rounded-xl border border-slate-300 bg-white px-3 py-2 text-sm text-slate-900 focus:outline-none focus:ring-2 focus:ring-blue-500"
                  >
                    <option value="png">PNG (Lossless, Recommended)</option>
                    <option value="bmp">BMP (Lossless Uncompressed)</option>
                  </select>
                </div>
              </div>

              {embedError && (
                <div className="rounded-xl bg-red-50 border border-red-200 p-3 flex items-start gap-2 text-xs text-red-700">
                  <AlertCircle className="w-4 h-4 shrink-0 mt-0.5" />
                  <span>{embedError}</span>
                </div>
              )}

              <button
                type="submit"
                disabled={embedding || !coverFile || Boolean(capacityError)}
                className="w-full inline-flex items-center justify-center gap-2 rounded-xl bg-blue-600 hover:bg-blue-700 disabled:bg-slate-300 text-white font-semibold py-2.5 px-4 text-sm transition cursor-pointer disabled:cursor-not-allowed"
              >
                {embedding ? (
                  <>
                    <Loader2 className="w-4 h-4 animate-spin" />
                    Embedding with LSTM &amp; Verifying...
                  </>
                ) : (
                  <>
                    <ShieldCheck className="w-4 h-4" />
                    Embed &amp; Verify Round-Trip
                  </>
                )}
              </button>
            </div>
          </form>

          {/* Right: Visual previews + metrics */}
          <div className="xl:col-span-7 space-y-5">
            {embedResult ? (
              <div className="rounded-2xl bg-white border border-slate-200 shadow-sm p-5 space-y-5">
                <div className="flex flex-wrap items-center justify-between gap-3">
                  <div className="flex items-center gap-2">
                    <CheckCircle2 className="w-5 h-5 text-emerald-600" />
                    <div>
                      <h3 className="text-sm font-bold text-slate-900">
                        Embedding Complete &amp; Round-Trip Verified
                      </h3>
                      <p className="text-xs text-slate-500">
                        {embedResult.stego_filename} &middot; CRC32:{' '}
                        <span className="font-mono">{embedResult.metrics.crc32}</span>
                        {embedResult.metrics.encrypted ? ' · Encrypted' : ' · Plain UTF-8'}
                      </p>
                    </div>
                  </div>
                  <button
                    type="button"
                    onClick={handleDownloadStego}
                    className="inline-flex items-center gap-2 rounded-xl bg-emerald-600 hover:bg-emerald-700 text-white text-xs font-semibold px-4 py-2 transition cursor-pointer"
                  >
                    <Download className="w-4 h-4" />
                    Download Stego {embedResult.output_format}
                  </button>
                </div>

                {/* Previews */}
                <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
                  <div className="space-y-1.5">
                    <p className="text-[11px] font-semibold uppercase tracking-wide text-slate-500">
                      Original Cover
                    </p>
                    <div className="aspect-square rounded-xl border border-slate-200 bg-slate-100 overflow-hidden flex items-center justify-center">
                      {coverPreviewUrl && (
                        <img
                          src={coverPreviewUrl}
                          alt="Original cover"
                          className="w-full h-full object-contain"
                        />
                      )}
                    </div>
                  </div>
                  <div className="space-y-1.5">
                    <p className="text-[11px] font-semibold uppercase tracking-wide text-slate-500">
                      Stego Output
                    </p>
                    <div className="aspect-square rounded-xl border border-emerald-200 bg-slate-100 overflow-hidden flex items-center justify-center">
                      <img
                        src={`data:${embedResult.mime_type};base64,${embedResult.stego_image_base64}`}
                        alt="Stego image"
                        className="w-full h-full object-contain"
                      />
                    </div>
                  </div>
                  <div className="space-y-1.5">
                    <p className="text-[11px] font-semibold uppercase tracking-wide text-slate-500">
                      LSTM Block Heatmap
                    </p>
                    <div className="aspect-square rounded-xl border border-blue-200 bg-slate-950 overflow-hidden flex items-center justify-center">
                      <img
                        src={embedResult.metrics.heatmap_data_url}
                        alt="LSTM block suitability heatmap"
                        className="w-full h-full object-contain"
                        style={{ imageRendering: 'pixelated' }}
                      />
                    </div>
                  </div>
                </div>
                <p className="text-[11px] text-slate-500">
                  Heatmap legend: dark navy = smooth/low score (avoided), cyan/emerald = textured
                  high score (preferred), warm highlight = blocks selected to carry payload bits.
                </p>

                {/* Metrics grid */}
                <div className="grid grid-cols-2 sm:grid-cols-4 gap-3">
                  <MetricCard
                    label="PSNR"
                    value={`${embedResult.metrics.psnr_db} dB`}
                    sub="Higher = less visible"
                    accent="emerald"
                  />
                  <MetricCard
                    label="SSIM"
                    value={embedResult.metrics.ssim}
                    sub="1.0 = identical"
                    accent="emerald"
                  />
                  <MetricCard
                    label="MSE"
                    value={embedResult.metrics.mse}
                    sub="Pixel squared error"
                    accent="slate"
                  />
                  <MetricCard
                    label="BER"
                    value={embedResult.metrics.ber}
                    sub={embedResult.metrics.round_trip_verified ? 'Bit-exact match' : 'Mismatch'}
                    accent="blue"
                  />
                  <MetricCard
                    label="Selected Score"
                    value={embedResult.metrics.selected_blocks_mean_score}
                    sub={`${embedResult.metrics.blocks_used} blocks used`}
                    accent="blue"
                  />
                  <MetricCard
                    label="Unselected Score"
                    value={embedResult.metrics.unselected_blocks_mean_score}
                    sub={`${embedResult.metrics.blocks_total} total blocks`}
                    accent="slate"
                  />
                  <MetricCard
                    label="Payload / Frame"
                    value={`${embedResult.metrics.payload_bytes} B`}
                    sub={`${embedResult.metrics.frame_bytes} B w/ header`}
                    accent="slate"
                  />
                  <MetricCard
                    label="Utilization"
                    value={`${embedResult.metrics.utilization_pct}%`}
                    sub={`of ${formatFileSize(embedResult.metrics.capacity_bytes)}`}
                    accent="amber"
                  />
                </div>

                <div className="space-y-2">
                  <HashRow
                    label="Cover SHA-256"
                    value={embedResult.metrics.cover_sha256}
                    onCopy={handleCopy}
                    copiedKey={copiedKey}
                    rowKey="cover"
                  />
                  <HashRow
                    label="Stego SHA-256"
                    value={embedResult.metrics.stego_sha256}
                    onCopy={handleCopy}
                    copiedKey={copiedKey}
                    rowKey="stego"
                  />
                  <HashRow
                    label="Payload SHA-256"
                    value={embedResult.metrics.payload_sha256}
                    onCopy={handleCopy}
                    copiedKey={copiedKey}
                    rowKey="payload"
                  />
                </div>
              </div>
            ) : (
              <div className="rounded-2xl bg-white border border-slate-200 shadow-sm p-6 space-y-4">
                <h3 className="text-sm font-bold text-slate-900">Cover Preview &amp; LSTM Heatmap</h3>
                {coverPreviewUrl ? (
                  <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                    <div className="space-y-1.5">
                      <p className="text-[11px] font-semibold uppercase tracking-wide text-slate-500">
                        Selected Cover Image
                      </p>
                      <div className="aspect-square rounded-xl border border-slate-200 bg-slate-100 overflow-hidden flex items-center justify-center">
                        <img
                          src={coverPreviewUrl}
                          alt="Cover preview"
                          className="w-full h-full object-contain"
                        />
                      </div>
                    </div>
                    <div className="space-y-1.5">
                      <p className="text-[11px] font-semibold uppercase tracking-wide text-slate-500">
                        Predicted Suitability Heatmap
                      </p>
                      <div className="aspect-square rounded-xl border border-slate-200 bg-slate-950 overflow-hidden flex items-center justify-center">
                        {capacity?.heatmap_data_url ? (
                          <img
                            src={capacity.heatmap_data_url}
                            alt="LSTM heatmap"
                            className="w-full h-full object-contain"
                            style={{ imageRendering: 'pixelated' }}
                          />
                        ) : (
                          <span className="text-xs text-slate-400">
                            {capacityLoading ? 'Computing...' : 'Awaiting valid cover image'}
                          </span>
                        )}
                      </div>
                    </div>
                  </div>
                ) : (
                  <div className="rounded-xl border border-dashed border-slate-200 bg-slate-50 p-10 text-center text-sm text-slate-500">
                    Upload a PNG or BMP cover image on the left to preview the LSTM block suitability
                    heatmap, capacity, and quality metrics.
                  </div>
                )}
              </div>
            )}
          </div>
        </div>
      )}

      {/* EXTRACT TAB */}
      {activeTab === 'extract' && (
        <div className="grid grid-cols-1 xl:grid-cols-12 gap-6">
          <form onSubmit={handleExtractSubmit} className="xl:col-span-5 space-y-5">
            <div className="rounded-2xl bg-white border border-slate-200 shadow-sm p-5 space-y-4">
              <h3 className="text-sm font-bold text-slate-900">1. Upload Stego Image</h3>
              <input
                ref={stegoInputRef}
                type="file"
                accept=".png,.bmp,image/png,image/bmp"
                className="hidden"
                onChange={(e) => handleStegoSelected(e.target.files?.[0] || null)}
              />
              <button
                type="button"
                onClick={() => stegoInputRef.current?.click()}
                onDragOver={(e) => e.preventDefault()}
                onDrop={(e) => {
                  e.preventDefault();
                  const file = e.dataTransfer.files?.[0];
                  if (file) handleStegoSelected(file);
                }}
                className="w-full rounded-xl border-2 border-dashed border-slate-300 hover:border-blue-500 hover:bg-blue-50/40 transition p-5 text-center cursor-pointer"
              >
                <FileSearch className="w-7 h-7 text-blue-600 mx-auto mb-2" />
                <p className="text-sm font-semibold text-slate-800">
                  {stegoFile ? stegoFile.name : 'Click or drag a stego PNG / BMP image'}
                </p>
                <p className="text-xs text-slate-500 mt-1">
                  {stegoFile
                    ? `${formatFileSize(stegoFile.size)} — click to replace`
                    : 'Must be an unmodified lossless PNG or BMP file'}
                </p>
              </button>

              {stegoPreviewUrl && (
                <div className="aspect-video rounded-xl border border-slate-200 bg-slate-100 overflow-hidden flex items-center justify-center">
                  <img src={stegoPreviewUrl} alt="Stego preview" className="w-full h-full object-contain" />
                </div>
              )}

              <div>
                <label className="block text-xs font-semibold text-slate-700 mb-1.5">
                  Passphrase (if encrypted)
                </label>
                <div className="relative">
                  <Unlock className="w-4 h-4 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2" />
                  <input
                    type={showExtractPass ? 'text' : 'password'}
                    value={extractPassphrase}
                    onChange={(e) => setExtractPassphrase(e.target.value)}
                    placeholder="Leave blank if unencrypted"
                    className="w-full rounded-xl border border-slate-300 pl-9 pr-9 py-2 text-sm text-slate-900 focus:outline-none focus:ring-2 focus:ring-blue-500"
                  />
                  <button
                    type="button"
                    onClick={() => setShowExtractPass((v) => !v)}
                    className="absolute right-2.5 top-1/2 -translate-y-1/2 text-slate-400 hover:text-slate-700 cursor-pointer"
                  >
                    {showExtractPass ? <EyeOff className="w-4 h-4" /> : <Eye className="w-4 h-4" />}
                  </button>
                </div>
              </div>

              {extractError && (
                <div className="rounded-xl bg-red-50 border border-red-200 p-3 flex items-start gap-2 text-xs text-red-700">
                  <AlertCircle className="w-4 h-4 shrink-0 mt-0.5" />
                  <span>{extractError}</span>
                </div>
              )}

              <button
                type="submit"
                disabled={extracting || !stegoFile}
                className="w-full inline-flex items-center justify-center gap-2 rounded-xl bg-blue-600 hover:bg-blue-700 disabled:bg-slate-300 text-white font-semibold py-2.5 px-4 text-sm transition cursor-pointer disabled:cursor-not-allowed"
              >
                {extracting ? (
                  <>
                    <Loader2 className="w-4 h-4 animate-spin" />
                    Running LSTM &amp; Extracting...
                  </>
                ) : (
                  <>
                    <FileSearch className="w-4 h-4" />
                    Extract &amp; Verify Payload
                  </>
                )}
              </button>
            </div>
          </form>

          <div className="xl:col-span-7">
            {extractResult ? (
              <div className="rounded-2xl bg-white border border-slate-200 shadow-sm p-5 space-y-5">
                <div className="flex flex-wrap items-center justify-between gap-3">
                  <div className="flex items-center gap-2">
                    <CheckCircle2 className="w-5 h-5 text-emerald-600" />
                    <div>
                      <h3 className="text-sm font-bold text-slate-900">
                        Hidden Payload Extracted &amp; CRC32 Verified
                      </h3>
                      <p className="text-xs text-slate-500">
                        {extractResult.payload_size_bytes} bytes &middot;{' '}
                        {extractResult.encrypted ? 'Passphrase Decrypted' : 'Unencrypted'} &middot;{' '}
                        {extractResult.width}&times;{extractResult.height} {extractResult.detected_format}
                      </p>
                    </div>
                  </div>
                  <button
                    type="button"
                    onClick={() =>
                      handleCopy(
                        extractResult.is_utf8
                          ? extractResult.payload_text || ''
                          : extractResult.payload_base64 || '',
                        'extracted_body',
                      )
                    }
                    className="inline-flex items-center gap-1.5 rounded-xl bg-slate-900 hover:bg-slate-800 text-white text-xs font-semibold px-3.5 py-2 cursor-pointer"
                  >
                    {copiedKey === 'extracted_body' ? (
                      <>
                        <Check className="w-3.5 h-3.5 text-emerald-400" /> Copied
                      </>
                    ) : (
                      <>
                        <Copy className="w-3.5 h-3.5" /> Copy Payload
                      </>
                    )}
                  </button>
                </div>

                <div className="rounded-xl bg-slate-950 border border-slate-800 p-4 overflow-x-auto">
                  <pre className="text-xs font-mono text-emerald-300 whitespace-pre-wrap break-words">
                    {extractResult.is_utf8
                      ? extractResult.payload_text
                      : `[Binary Base64]\n${extractResult.payload_base64}`}
                  </pre>
                </div>

                <div className="grid grid-cols-2 sm:grid-cols-4 gap-3">
                  <MetricCard label="CRC32" value={extractResult.crc32} sub="Checksum valid" accent="emerald" />
                  <MetricCard
                    label="Encrypted"
                    value={extractResult.encrypted ? 'Yes' : 'No'}
                    sub={extractResult.encrypted ? 'SHA-256 CTR' : 'Plain frame'}
                    accent="blue"
                  />
                  <MetricCard
                    label="Size"
                    value={`${extractResult.payload_size_bytes} B`}
                    sub={`${extractResult.blocks_total} blocks scanned`}
                    accent="slate"
                  />
                  <MetricCard
                    label="Mean Score"
                    value={extractResult.mean_suitability_score}
                    sub="LSTM MSB scan"
                    accent="slate"
                  />
                </div>

                <div className="space-y-2">
                  <HashRow
                    label="Payload SHA-256"
                    value={extractResult.payload_sha256}
                    onCopy={handleCopy}
                    copiedKey={copiedKey}
                    rowKey="ext_payload"
                  />
                  <HashRow
                    label="Stego SHA-256"
                    value={extractResult.stego_sha256}
                    onCopy={handleCopy}
                    copiedKey={copiedKey}
                    rowKey="ext_stego"
                  />
                </div>
              </div>
            ) : (
              <div className="rounded-2xl bg-white border border-slate-200 shadow-sm p-10 text-center space-y-2">
                <FileSearch className="w-8 h-8 text-slate-300 mx-auto" />
                <p className="text-sm font-semibold text-slate-700">No payload extracted yet</p>
                <p className="text-xs text-slate-500 max-w-md mx-auto">
                  Upload a stego PNG/BMP generated by this module. The backend re-runs the exact same
                  LSTM scan over bit-masked MSB pixels to locate and verify the hidden frame.
                </p>
              </div>
            )}
          </div>
        </div>
      )}
    </div>
  );
}
