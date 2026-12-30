import {
  ArrowRight,
  Blocks,
  Image as ImageIcon,
  Lock,
  ShieldCheck,
} from 'lucide-react';
import { SYSTEM_METRICS } from '../data/landingData';
import rightSideImg from '../assets/right-side-img.png';

const HeroSection = ({ onOpenModal }) => {
  return (
    <section
      id="top"
      className="relative bg-[#F5EFDA] forensic-grid-bg border-b border-[#CBBE8A] overflow-hidden"
    >
      <div className="max-w-7xl mx-auto px-5 sm:px-8 pt-14 pb-16 lg:pt-20 lg:pb-20">
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-10 lg:gap-8 items-center">
          {/* Left Copy */}
          <div className="lg:col-span-6 space-y-6">
            <div className="inline-flex items-center gap-2.5 px-3.5 py-1.5 rounded-full bg-[#E5D9B8] border border-[#CBBE8A]">
              <span className="w-2 h-2 rounded-full bg-[#7B693F]" />
              <span className="font-condensed text-xs font-semibold tracking-[0.2em] uppercase text-[#4A412A]">
                Cybercrime Forensics · Blockchain &amp; LSTM Preservation
              </span>
            </div>

            <h1 className="font-serif text-4xl sm:text-5xl lg:text-[3.5rem] font-bold text-[#4A412A] leading-[1.09] tracking-tight">
              Immutable Preservation for{' '}
              <span className="italic font-semibold text-[#7B693F]">
                Critical Digital Evidence
              </span>
            </h1>

            <p className="font-sans text-base sm:text-lg text-[#4A412A]/85 leading-relaxed max-w-2xl">
              A specialized forensic system engineered for cybercrime investigations.
              Anchor cryptographic fingerprints on the blockchain, conceal sensitive
              artifacts inside images using LSTM-based steganography, and maintain an
              auditable chain of custody across Admin and Investigator roles.
            </p>

            {/* Primary CTAs */}
            <div className="flex flex-col sm:flex-row gap-3.5 pt-2">
              <button
                type="button"
                onClick={() => onOpenModal('request')}
                className="font-display text-sm sm:text-base font-semibold bg-[#4A412A] text-[#F5EFDA] px-6 py-3.5 rounded-md hover:bg-[#7B693F] transition-colors inline-flex items-center justify-center gap-2.5 cursor-pointer"
              >
                <ShieldCheck className="w-4 h-4 text-[#CBBE8A]" />
                Enter Preservation System
                <ArrowRight className="w-4 h-4" />
              </button>
              <a
                href="#workflow"
                className="font-display text-sm sm:text-base font-semibold bg-[#E5D9B8] text-[#4A412A] border border-[#A4955B] px-6 py-3.5 rounded-md hover:bg-[#CBBE8A]/60 transition-colors inline-flex items-center justify-center gap-2"
              >
                Inspect Custody Workflow
              </a>
            </div>

            {/* Domain Assurance Line */}
            <div className="pt-4 flex flex-wrap items-center gap-x-6 gap-y-2 text-xs font-condensed tracking-[0.12em] uppercase text-[#7B693F] font-semibold">
              <span className="inline-flex items-center gap-1.5">
                <Blocks className="w-3.5 h-3.5" />
                Tamper-Evident Ledger
              </span>
              <span className="inline-flex items-center gap-1.5">
                <ImageIcon className="w-3.5 h-3.5" />
                LSTM Image Steganography
              </span>
              <span className="inline-flex items-center gap-1.5">
                <Lock className="w-3.5 h-3.5" />
                Role-Governed Access
              </span>
            </div>
          </div>

          {/* Right Side Illustration */}
          <div className="lg:col-span-6 flex justify-center lg:justify-end">
            <img
              src={rightSideImg}
              alt="Digital Evidence Preservation System architecture showing Blockchain Technology, LSTM Steganography, and Digital Evidence Management"
              className="w-full max-w-[540px] h-auto object-contain mix-blend-multiply select-none"
            />
          </div>
        </div>
      </div>

      {/* Archival Specification Strip */}
      <div className="bg-[#E5D9B8] border-t border-[#CBBE8A]">
        <div className="max-w-7xl mx-auto px-5 sm:px-8 py-6">
          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-6 lg:gap-0 lg:divide-x divide-[#CBBE8A]">
            {SYSTEM_METRICS.map((metric) => (
              <div key={metric.label} className="lg:px-6 first:lg:pl-0 last:lg:pr-0">
                <p className="font-slab text-2xl font-bold text-[#4A412A] tracking-tight">
                  {metric.value}
                </p>
                <p className="font-display text-sm font-semibold text-[#7B693F] mt-0.5">
                  {metric.label}
                </p>
                <p className="font-sans text-xs text-[#4A412A]/80 mt-1">
                  {metric.detail}
                </p>
              </div>
            ))}
          </div>
        </div>
      </div>
    </section>
  );
};

export default HeroSection;
