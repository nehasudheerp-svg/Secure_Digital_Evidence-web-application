import {
  FileText,
  Image as ImageIcon,
  BrainCircuit,
  Blocks,
  ShieldCheck,
  ArrowDown,
  ArrowRight,
  Lock,
} from 'lucide-react';
import { STEGANO_COMPARISON } from '../data/landingData';

const SteganographySection = () => {
  return (
    <section
      id="steganography"
      className="bg-[#F5EFDA] py-20 lg:py-24 border-b border-[#CBBE8A]"
    >
      <div className="max-w-7xl mx-auto px-5 sm:px-8">
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-12 items-start">
          {/* Left: Architectural Diagram */}
          <div className="lg:col-span-6">
            <p className="font-condensed text-xs font-semibold uppercase tracking-[0.22em] text-[#7B693F] mb-3">
              Dual-Layer Protection Model
            </p>
            <h2 className="font-serif text-3xl sm:text-4xl font-bold text-[#4A412A] leading-tight mb-4">
              How LSTM Steganography &amp; Blockchain Work in Tandem
            </h2>
            <p className="font-sans text-sm sm:text-base text-[#4A412A]/80 leading-relaxed mb-8">
              Hiding an artifact alone cannot prove it remained untouched; hashing alone
              cannot conceal sensitive files from inspection. Combining both layers
              secures confidentiality and verifiable integrity simultaneously.
            </p>

            {/* Bespoke Pipeline Card */}
            <div className="bg-[#E5D9B8] border border-[#A4955B] rounded-xl p-5 sm:p-6 forensic-dot-bg archival-card-shadow space-y-4">
              {/* Row 1: Inputs */}
              <div className="grid grid-cols-2 gap-3">
                <div className="bg-[#F5EFDA] border border-[#CBBE8A] rounded-lg p-3.5">
                  <div className="flex items-center gap-2 text-[#7B693F] mb-1.5">
                    <FileText className="w-4 h-4" />
                    <span className="font-condensed text-[11px] font-semibold uppercase tracking-[0.15em]">
                      Secret Evidence
                    </span>
                  </div>
                  <p className="font-sans text-xs text-[#4A412A] font-medium">
                    Confidential case logs, documents, or extracts
                  </p>
                </div>
                <div className="bg-[#F5EFDA] border border-[#CBBE8A] rounded-lg p-3.5">
                  <div className="flex items-center gap-2 text-[#7B693F] mb-1.5">
                    <ImageIcon className="w-4 h-4" />
                    <span className="font-condensed text-[11px] font-semibold uppercase tracking-[0.15em]">
                      Cover Image
                    </span>
                  </div>
                  <p className="font-sans text-xs text-[#4A412A] font-medium">
                    Carrier PNG image for imperceptible embedding
                  </p>
                </div>
              </div>

              <div className="flex justify-center">
                <ArrowDown className="w-4 h-4 text-[#7B693F]" />
              </div>

              {/* Row 2: LSTM Encoder */}
              <div className="bg-[#4A412A] text-[#F5EFDA] rounded-lg p-4 border border-[#7B693F]">
                <div className="flex items-center justify-between gap-2 mb-1.5">
                  <div className="flex items-center gap-2">
                    <BrainCircuit className="w-5 h-5 text-[#CBBE8A]" />
                    <span className="font-slab text-sm font-bold">
                      LSTM Steganography Encoder
                    </span>
                  </div>
                  <span className="font-condensed text-[10px] uppercase tracking-[0.16em] text-[#CBBE8A]">
                    Deep Learning
                  </span>
                </div>
                <p className="font-sans text-xs text-[#F5EFDA]/85 leading-relaxed">
                  Sequence-aware neural embedding integrates the evidence payload inside
                  carrier pixels while maintaining visual fidelity.
                </p>
              </div>

              <div className="flex justify-center">
                <ArrowDown className="w-4 h-4 text-[#7B693F]" />
              </div>

              {/* Row 3: Dual Output */}
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                <div className="bg-[#F5EFDA] border border-[#A4955B] rounded-lg p-3.5">
                  <div className="flex items-center gap-2 text-[#4A412A] mb-1">
                    <Lock className="w-4 h-4 text-[#7B693F]" />
                    <span className="font-display text-xs font-bold">
                      Stego Image Stored
                    </span>
                  </div>
                  <p className="font-sans text-[11px] text-[#4A412A]/80">
                    Protected artifact held securely off-chain
                  </p>
                </div>
                <div className="bg-[#F5EFDA] border border-[#A4955B] rounded-lg p-3.5">
                  <div className="flex items-center gap-2 text-[#4A412A] mb-1">
                    <Blocks className="w-4 h-4 text-[#7B693F]" />
                    <span className="font-display text-xs font-bold">
                      Hash Anchored On-Chain
                    </span>
                  </div>
                  <p className="font-sans text-[11px] text-[#4A412A]/80">
                    SHA-256 fingerprint + timestamp + case ID
                  </p>
                </div>
              </div>

              <div className="flex justify-center">
                <ArrowDown className="w-4 h-4 text-[#7B693F]" />
              </div>

              {/* Row 4: Verification & Recovery */}
              <div className="bg-[#F5EFDA] border-2 border-[#7B693F] rounded-lg p-4 flex items-center justify-between gap-3">
                <div className="flex items-center gap-3">
                  <div className="w-9 h-9 rounded-md bg-[#E5D9B8] flex items-center justify-center shrink-0">
                    <ShieldCheck className="w-5 h-5 text-[#4A412A]" />
                  </div>
                  <div>
                    <p className="font-display text-sm font-bold text-[#4A412A]">
                      Verify Integrity → Recover Payload
                    </p>
                    <p className="font-sans text-[11px] text-[#4A412A]/80">
                      Only hash-matched artifacts proceed to authorized LSTM extraction
                    </p>
                  </div>
                </div>
                <ArrowRight className="w-4 h-4 text-[#7B693F] shrink-0 hidden sm:block" />
              </div>
            </div>
          </div>

          {/* Right: Structured Comparison Table */}
          <div className="lg:col-span-6 lg:pt-20">
            <div className="bg-[#E5D9B8]/70 border border-[#CBBE8A] rounded-xl overflow-hidden archival-card-shadow">
              <div className="px-6 py-4 bg-[#E5D9B8] border-b border-[#CBBE8A] flex items-center justify-between">
                <h3 className="font-slab text-lg font-bold text-[#4A412A]">
                  Why Standard Storage Falls Short
                </h3>
                <span className="font-condensed text-[11px] uppercase tracking-[0.18em] text-[#7B693F] font-semibold">
                  Forensic Benchmark
                </span>
              </div>

              <div className="divide-y divide-[#CBBE8A]">
                {STEGANO_COMPARISON.map((row) => (
                  <div key={row.dimension} className="p-5 sm:p-6 bg-[#F5EFDA]/60">
                    <p className="font-condensed text-xs font-semibold uppercase tracking-[0.18em] text-[#7B693F] mb-3">
                      {row.dimension}
                    </p>
                    <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                      <div className="pl-3 border-l-2 border-[#CBBE8A]">
                        <span className="block font-condensed text-[10px] uppercase tracking-[0.14em] text-[#4A412A]/60 font-semibold mb-1">
                          Conventional File Storage
                        </span>
                        <p className="font-sans text-xs sm:text-[13px] text-[#4A412A]/75 leading-relaxed">
                          {row.standard}
                        </p>
                      </div>
                      <div className="pl-3 border-l-2 border-[#7B693F]">
                        <span className="block font-condensed text-[10px] uppercase tracking-[0.14em] text-[#7B693F] font-semibold mb-1">
                          Digital Evidence Preservation System
                        </span>
                        <p className="font-sans text-xs sm:text-[13px] font-medium text-[#4A412A] leading-relaxed">
                          {row.deps}
                        </p>
                      </div>
                    </div>
                  </div>
                ))}
              </div>
            </div>
          </div>
        </div>
      </div>
    </section>
  );
};

export default SteganographySection;
