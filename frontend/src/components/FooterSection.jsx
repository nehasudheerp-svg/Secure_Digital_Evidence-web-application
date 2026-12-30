import { ArrowRight, ShieldCheck, Blocks, BrainCircuit } from 'lucide-react';

const FooterSection = ({ onOpenModal }) => {
  return (
    <>
      {/* Final CTA Banner */}
      <section className="bg-[#F5EFDA] py-20 border-b border-[#CBBE8A]">
        <div className="max-w-5xl mx-auto px-5 sm:px-8">
          <div className="bg-[#4A412A] text-[#F5EFDA] rounded-2xl p-8 sm:p-12 lg:p-14 border border-[#7B693F] archival-shadow relative overflow-hidden">
            <div className="relative z-10 max-w-2xl">
              <p className="font-condensed text-xs font-semibold uppercase tracking-[0.22em] text-[#CBBE8A] mb-3">
                Ready for Secure Custody
              </p>
              <h2 className="font-serif text-3xl sm:text-4xl font-bold text-[#F5EFDA] leading-tight mb-4">
                Preserve Every Digital Artifact With Verifiable Proof
              </h2>
              <p className="font-sans text-sm sm:text-base text-[#E5D9B8]/90 leading-relaxed mb-8">
                Protect confidential cybercrime evidence with LSTM-based image
                steganography and guarantee tamper-evident integrity on the blockchain.
              </p>
              <div className="flex flex-col sm:flex-row gap-3.5">
                <button
                  type="button"
                  onClick={() => onOpenModal('request')}
                  className="font-display text-sm font-semibold bg-[#F5EFDA] text-[#4A412A] px-6 py-3.5 rounded-md hover:bg-[#E5D9B8] transition-colors inline-flex items-center justify-center gap-2 cursor-pointer"
                >
                  <ShieldCheck className="w-4 h-4 text-[#7B693F]" />
                  Request Portal Access
                  <ArrowRight className="w-4 h-4" />
                </button>
                <button
                  type="button"
                  onClick={() => onOpenModal('signin')}
                  className="font-display text-sm font-semibold border border-[#CBBE8A] text-[#F5EFDA] px-6 py-3.5 rounded-md hover:bg-[#7B693F] transition-colors cursor-pointer"
                >
                  Admin / Investigator Sign In
                </button>
              </div>
            </div>
          </div>
        </div>
      </section>

      {/* Footer */}
      <footer className="bg-[#E5D9B8] text-[#4A412A] pt-14 pb-10">
        <div className="max-w-7xl mx-auto px-5 sm:px-8">
          <div className="grid grid-cols-1 md:grid-cols-12 gap-10 pb-12 border-b border-[#CBBE8A]">
            <div className="md:col-span-5 space-y-4">
              <div className="flex items-center gap-3">
                <div className="w-9 h-9 rounded-md bg-[#4A412A] text-[#F5EFDA] flex items-center justify-center">
                  <ShieldCheck className="w-5 h-5 text-[#CBBE8A]" />
                </div>
                <div>
                  <p className="font-condensed text-[11px] font-semibold uppercase tracking-[0.2em] text-[#7B693F]">
                    Cybercrime Forensics
                  </p>
                  <p className="font-slab text-base font-bold text-[#4A412A]">
                    Digital Evidence Preservation System
                  </p>
                </div>
              </div>
              <p className="font-sans text-xs sm:text-[13px] text-[#4A412A]/80 leading-relaxed max-w-sm">
                Integrating blockchain hash verification, LSTM-based image steganography,
                and role-governed digital evidence management for verifiable custody.
              </p>
              <div className="flex flex-wrap gap-3 text-[11px] font-condensed uppercase tracking-[0.14em] text-[#7B693F] font-semibold pt-1">
                <span className="inline-flex items-center gap-1">
                  <Blocks className="w-3.5 h-3.5" /> Blockchain Ledger
                </span>
                <span className="inline-flex items-center gap-1">
                  <BrainCircuit className="w-3.5 h-3.5" /> LSTM Steganography
                </span>
              </div>
            </div>

            <div className="md:col-span-2">
              <h3 className="font-condensed text-xs font-semibold uppercase tracking-[0.18em] text-[#7B693F] mb-3.5">
                Platform
              </h3>
              <ul className="space-y-2 text-sm font-sans">
                <li>
                  <a href="#architecture" className="hover:text-[#7B693F] transition-colors">
                    Architecture
                  </a>
                </li>
                <li>
                  <a href="#workflow" className="hover:text-[#7B693F] transition-colors">
                    Custody Workflow
                  </a>
                </li>
                <li>
                  <a href="#steganography" className="hover:text-[#7B693F] transition-colors">
                    LSTM Steganography
                  </a>
                </li>
                <li>
                  <a href="#ledger" className="hover:text-[#7B693F] transition-colors">
                    Evidence Ledger
                  </a>
                </li>
              </ul>
            </div>

            <div className="md:col-span-2">
              <h3 className="font-condensed text-xs font-semibold uppercase tracking-[0.18em] text-[#7B693F] mb-3.5">
                Governance
              </h3>
              <ul className="space-y-2 text-sm font-sans">
                <li>
                  <a href="#roles" className="hover:text-[#7B693F] transition-colors">
                    Investigator Role
                  </a>
                </li>
                <li>
                  <a href="#roles" className="hover:text-[#7B693F] transition-colors">
                    Admin Oversight
                  </a>
                </li>
                <li>
                  <a href="#security" className="hover:text-[#7B693F] transition-colors">
                    Integrity Standards
                  </a>
                </li>
                <li>
                  <a href="#faq" className="hover:text-[#7B693F] transition-colors">
                    Technical FAQ
                  </a>
                </li>
              </ul>
            </div>

            <div className="md:col-span-3">
              <h3 className="font-condensed text-xs font-semibold uppercase tracking-[0.18em] text-[#7B693F] mb-3.5">
                Role Portals
              </h3>
              <div className="space-y-2.5">
                <button
                  type="button"
                  onClick={() => onOpenModal('signin', 'investigator')}
                  className="w-full text-left px-3.5 py-2.5 rounded-md bg-[#F5EFDA] border border-[#CBBE8A] hover:border-[#7B693F] transition-colors cursor-pointer"
                >
                  <p className="font-display text-xs font-semibold text-[#4A412A]">
                    Investigator Portal
                  </p>
                  <p className="font-sans text-[11px] text-[#7B693F]">
                    Upload, preserve &amp; verify evidence
                  </p>
                </button>
                <button
                  type="button"
                  onClick={() => onOpenModal('signin', 'admin')}
                  className="w-full text-left px-3.5 py-2.5 rounded-md bg-[#F5EFDA] border border-[#CBBE8A] hover:border-[#7B693F] transition-colors cursor-pointer"
                >
                  <p className="font-display text-xs font-semibold text-[#4A412A]">
                    Admin Portal
                  </p>
                  <p className="font-sans text-[11px] text-[#7B693F]">
                    Manage users &amp; monitor records
                  </p>
                </button>
              </div>
            </div>
          </div>

          <div className="pt-7 flex flex-col sm:flex-row items-center justify-between gap-3 text-xs text-[#4A412A]/75 font-sans">
            <p>© {new Date().getFullYear()} Digital Evidence Preservation System. All rights reserved.</p>
            <p className="font-condensed uppercase tracking-[0.16em] font-semibold text-[#7B693F]">
              Blockchain Integrity · LSTM Steganography · Forensics
            </p>
          </div>
        </div>
      </footer>
    </>
  );
};

export default FooterSection;
