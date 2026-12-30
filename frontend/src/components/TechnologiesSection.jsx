import { Blocks, BrainCircuit, FolderLock, Check } from 'lucide-react';
import { CORE_TECHNOLOGIES } from '../data/landingData';

const ICONS = {
  Blocks,
  BrainCircuit,
  FolderLock,
};

const TechnologiesSection = () => {
  return (
    <section
      id="architecture"
      className="bg-[#F5EFDA] py-20 lg:py-24 border-b border-[#CBBE8A]"
    >
      <div className="max-w-7xl mx-auto px-5 sm:px-8">
        {/* Section Header */}
        <div className="max-w-3xl mb-14">
          <p className="font-condensed text-xs font-semibold uppercase tracking-[0.22em] text-[#7B693F] mb-3">
            Three Integrated Technologies
          </p>
          <h2 className="font-serif text-3xl sm:text-4xl font-bold text-[#4A412A] leading-tight">
            Built Specifically for Cybercrime Evidence Integrity, Concealment &amp; Custody
          </h2>
          <p className="font-sans text-base text-[#4A412A]/80 mt-4 leading-relaxed">
            Unlike general file storage platforms, every layer of the Digital Evidence
            Preservation System serves a distinct forensic requirement—preventing silent
            modification, hiding confidential payloads, and keeping custody auditable.
          </p>
        </div>

        {/* Three Pillars Grid */}
        <div className="grid grid-cols-1 lg:grid-cols-3 gap-6">
          {CORE_TECHNOLOGIES.map((tech) => {
            const Icon = ICONS[tech.icon];
            return (
              <article
                key={tech.id}
                className="group bg-[#E5D9B8]/60 hover:bg-[#E5D9B8] border border-[#CBBE8A] hover:border-[#A4955B] rounded-xl p-7 flex flex-col justify-between transition-all duration-300 archival-card-shadow"
              >
                <div>
                  <div className="flex items-center justify-between mb-6 pb-4 border-b border-[#CBBE8A]">
                    <div className="w-12 h-12 rounded-lg bg-[#4A412A] text-[#F5EFDA] flex items-center justify-center border border-[#7B693F] group-hover:bg-[#7B693F] transition-colors">
                      <Icon className="w-6 h-6 text-[#CBBE8A]" />
                    </div>
                    <div className="text-right">
                      <span className="block font-condensed text-[11px] font-semibold uppercase tracking-[0.2em] text-[#7B693F]">
                        {tech.tag}
                      </span>
                      <span className="block font-oswald text-xl font-semibold text-[#A4955B] leading-none mt-1">
                        {tech.index}
                      </span>
                    </div>
                  </div>

                  <h3 className="font-slab text-xl font-bold text-[#4A412A] mb-3">
                    {tech.title}
                  </h3>
                  <p className="font-sans text-sm text-[#4A412A]/85 leading-relaxed mb-6">
                    {tech.summary}
                  </p>

                  <ul className="space-y-2.5 mb-7">
                    {tech.capabilities.map((item) => (
                      <li key={item} className="flex items-start gap-2.5 text-sm text-[#4A412A]">
                        <span className="mt-0.5 w-4 h-4 rounded-full bg-[#CBBE8A]/70 flex items-center justify-center shrink-0">
                          <Check className="w-3 h-3 text-[#4A412A]" />
                        </span>
                        <span className="font-sans text-[13px] leading-snug">{item}</span>
                      </li>
                    ))}
                  </ul>
                </div>

                <div className="pt-4 border-t border-[#CBBE8A] flex items-center justify-between gap-2">
                  <span className="font-condensed text-[11px] font-semibold uppercase tracking-[0.16em] text-[#7B693F]">
                    {tech.specLabel}
                  </span>
                  <span className="font-display text-xs font-semibold text-[#4A412A] text-right">
                    {tech.specValue}
                  </span>
                </div>
              </article>
            );
          })}
        </div>
      </div>
    </section>
  );
};

export default TechnologiesSection;
