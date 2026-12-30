import { useRef, useState } from 'react';
import { UploadCloud } from 'lucide-react';
import { ALLOWED_EXTENSIONS, MAX_UPLOAD_SIZE_MB } from '../../utils/evidenceHelpers';

export default function FileUploadZone({ onFilesSelected, disabled = false }) {
  const inputRef = useRef(null);
  const [dragging, setDragging] = useState(false);

  const handleFiles = (fileList) => {
    if (!fileList || fileList.length === 0) return;
    onFilesSelected?.(Array.from(fileList));
  };

  const handleDragOver = (e) => {
    e.preventDefault();
    if (!disabled) setDragging(true);
  };

  const handleDragLeave = (e) => {
    e.preventDefault();
    setDragging(false);
  };

  const handleDrop = (e) => {
    e.preventDefault();
    setDragging(false);
    if (disabled) return;
    handleFiles(e.dataTransfer?.files);
  };

  return (
    <div
      onDragOver={handleDragOver}
      onDragLeave={handleDragLeave}
      onDrop={handleDrop}
      onClick={() => !disabled && inputRef.current?.click()}
      role="button"
      tabIndex={disabled ? -1 : 0}
      onKeyDown={(e) => {
        if (!disabled && (e.key === 'Enter' || e.key === ' ')) {
          e.preventDefault();
          inputRef.current?.click();
        }
      }}
      className={`rounded-2xl border-2 border-dashed p-8 sm:p-10 text-center transition-all select-none ${
        disabled
          ? 'bg-slate-100 border-slate-300 cursor-not-allowed opacity-70'
          : dragging
            ? 'bg-blue-50 border-blue-500 ring-4 ring-blue-500/15 cursor-pointer'
            : 'bg-slate-50/70 border-slate-300 hover:border-blue-500 hover:bg-blue-50/40 cursor-pointer'
      }`}
    >
      <input
        ref={inputRef}
        type="file"
        multiple
        disabled={disabled}
        accept={ALLOWED_EXTENSIONS.join(',')}
        className="hidden"
        onChange={(e) => {
          handleFiles(e.target.files);
          e.target.value = '';
        }}
      />

      <div
        className={`w-14 h-14 rounded-2xl mx-auto flex items-center justify-center transition-colors border ${
          dragging
            ? 'bg-blue-600 text-white border-blue-600'
            : 'bg-white text-blue-600 border-slate-200 shadow-xs'
        }`}
      >
        <UploadCloud className="w-7 h-7" />
      </div>

      <p className="mt-4 text-sm sm:text-base font-bold text-slate-900">
        {dragging ? 'Drop evidence files to queue' : 'Drag & drop evidence files here'}
      </p>
      <p className="mt-1 text-xs sm:text-sm text-slate-500">
        or <span className="font-semibold text-blue-600">click to browse</span> (multiple files supported)
      </p>

      <div className="mt-4 inline-flex flex-wrap items-center justify-center gap-1.5 max-w-xl">
        {ALLOWED_EXTENSIONS.map((ext) => (
          <span
            key={ext}
            className="px-2 py-0.5 rounded-md bg-white border border-slate-200 text-[10px] font-mono font-semibold uppercase text-slate-600"
          >
            {ext}
          </span>
        ))}
      </div>
      <p className="mt-3 text-[11px] text-slate-500">
        Maximum {MAX_UPLOAD_SIZE_MB} MB per file &bull; Split securely into 1 MB off-chain fragments with SHA-256 verification
      </p>
    </div>
  );
}
