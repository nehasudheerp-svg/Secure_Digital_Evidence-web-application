import { useState } from 'react';
import {
  LockKeyhole,
  FileWarning,
  History,
  Users,
  Plus,
  Minus,
} from 'lucide-react';
import { ASSURANCE_PILLARS, FAQ_ITEMS } from '../data/landingData';

const ICONS = {
  LockKeyhole,
  FileWarning,
  History,
  Users,
};

const SecurityAndFaqSection = () => {
  const [openIndex, setOpenIndex] = useState(0);

  return (
    <section
      id="security"
      className="bg-[#E5D9B8] py-20 lg:py-24 border-b border-[#CBBE8A]"
    >
      <div className="max-w-7xl mx-auto px-5 sm:px-8">
        {/* Forensic Assurance Grid */}
        <div className="max-w-2xl mb-12">
          <p className="font-condensed text-xs font-semibold uppercase tracking-[0.22em] text-[#7B693F] mb-3">
            Forensic Integrity Standards
          </p>
          <h2 className="font-serif text-3xl sm:text-4xl font-bold text-[#4A412A] leading-tight">
            Engineered to Withstand Scrutiny Across Cybercrime Investigations
          </h2>
        </div>

        <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-4 gap-5 mb-20">
          {ASSURANCE_PILLARS.map((pillar) => {
            const Icon = ICONS[pillar.icon];
            return (
              <div
                key={pillar.title}
                className="bg-[#F5EFDA] border border-[#CBBE8A] rounded-xl p-6 archival-card-shadow"
              >
                <div className="w-10 h-10 rounded-md bg-[#E5D9B8] border border-[#A4955B] flex items-center justify-center mb-4">
                  <Icon className="w-5 h-5 text-[#4A412A]" />
                </div>
                <h3 className="font-slab text-base font-bold text-[#4A412A] mb-2">
                  {pillar.title}
                </h3>
                <p className="font-sans text-xs sm:text-[13px] text-[#4A412A]/80 leading-relaxed">
                  {pillar.description}
                </p>
              </div>
            );
          })}
        </div>

        {/* FAQ Section */}
        <div id="faq" className="grid grid-cols-1 lg:grid-cols-12 gap-10 items-start pt-4">
          <div className="lg:col-span-4">
            <p className="font-condensed text-xs font-semibold uppercase tracking-[0.22em] text-[#7B693F] mb-3">
              Technical Questions
            </p>
            <h2 className="font-serif text-3xl font-bold text-[#4A412A] leading-tight mb-3">
              Frequently Asked Questions
            </h2>
            <p className="font-sans text-sm text-[#4A412A]/80 leading-relaxed">
              Essential details on blockchain hash anchoring, LSTM-based image
              steganography, tamper detection, and role permissions.
            </p>
          </div>

          <div className="lg:col-span-8 divide-y divide-[#A4955B]/60 border-y border-[#A4955B]/60">
            {FAQ_ITEMS.map((item, idx) => {
              const isOpen = openIndex === idx;
              return (
                <div key={item.question} className="py-5">
                  <button
                    type="button"
                    onClick={() => setOpenIndex(isOpen ? -1 : idx)}
                    aria-expanded={isOpen}
                    className="w-full flex items-center justify-between gap-4 text-left cursor-pointer group"
                  >
                    <span className="font-slab text-base sm:text-lg font-semibold text-[#4A412A] group-hover:text-[#7B693F] transition-colors">
                      {item.question}
                    </span>
                    <span className="w-8 h-8 rounded-full border border-[#A4955B] bg-[#F5EFDA] flex items-center justify-center shrink-0 text-[#4A412A]">
                      {isOpen ? (
                        <Minus className="w-4 h-4" />
                      ) : (
                        <Plus className="w-4 h-4" />
                      )}
                    </span>
                  </button>
                  {isOpen && (
                    <p className="font-sans text-sm text-[#4A412A]/85 leading-relaxed mt-3 pr-10">
                      {item.answer}
                    </p>
                  )}
                </div>
              );
            })}
          </div>
        </div>
      </div>
    </section>
  );
};

export default SecurityAndFaqSection;
