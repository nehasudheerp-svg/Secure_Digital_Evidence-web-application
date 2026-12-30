import { useState } from 'react';
import {
  FileUp,
  Fingerprint,
  Layers,
  Link2,
  ShieldCheck,
  ArrowRight,
  ChevronRight,
} from 'lucide-react';
import { WORKFLOW_STEPS } from '../data/landingData';

const ICONS = {
  FileUp,
  Fingerprint,
  Layers,
  Link2,
  ShieldCheck,
};

const WorkflowSection = () => {
  const [activeIndex, setActiveIndex] = useState(0);
  const current = WORKFLOW_STEPS[activeIndex];
  const ActiveIcon = ICONS[current.icon];

  return (
    <section
      id="workflow"
      className="bg-[#E5D9B8] py-20 lg:py-24 border-b border-[#CBBE8A]"
    >
      <div className="max-w-7xl mx-auto px-5 sm:px-8">
        {/* Header */}
        <div className="flex flex-col lg:flex-row lg:items-end justify-between gap-6 mb-12">
          <div className="max-w-2xl">
            <p className="font-condensed text-xs font-semibold uppercase tracking-[0.22em] text-[#7B693F] mb-3">
              End-to-End Custody Pipeline
            </p>
            <h2 className="font-serif text-3xl sm:text-4xl font-bold text-[#4A412A] leading-tight">
              From Seizure to Verified Recovery in Five Controlled Stages
            </h2>
          </div>
          <p className="font-sans text-sm text-[#4A412A]/80 max-w-md leading-relaxed">
            Select any stage below to inspect its inputs, cryptographic or deep-learning
            operations, outputs, and forensic assurance guarantee.
          </p>
        </div>

        {/* Stepper Selector */}
        <div className="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-5 gap-3 mb-8">
          {WORKFLOW_STEPS.map((item, idx) => {
            const StepIcon = ICONS[item.icon];
            const isActive = idx === activeIndex;
            return (
              <button
                key={item.step}
                type="button"
                onClick={() => setActiveIndex(idx)}
                className={`text-left p-4 rounded-lg border transition-all duration-200 cursor-pointer ${
                  isActive
                    ? 'bg-[#4A412A] text-[#F5EFDA] border-[#4A412A] archival-card-shadow'
                    : 'bg-[#F5EFDA] text-[#4A412A] border-[#CBBE8A] hover:border-[#7B693F]'
                }`}
              >
                <div className="flex items-center justify-between mb-3">
                  <span
                    className={`font-oswald text-sm font-semibold tracking-wider ${
                      isActive ? 'text-[#CBBE8A]' : 'text-[#7B693F]'
                    }`}
                  >
                    {item.step}
                  </span>
                  <StepIcon
                    className={`w-4 h-4 ${
                      isActive ? 'text-[#CBBE8A]' : 'text-[#7B693F]'
                    }`}
                  />
                </div>
                <p className="font-display text-sm font-semibold leading-snug">
                  {item.shortTitle}
                </p>
                <p
                  className={`font-condensed text-[11px] uppercase tracking-[0.14em] mt-1 ${
                    isActive ? 'text-[#E5D9B8]/80' : 'text-[#7B693F]'
                  }`}
                >
                  {item.actor}
                </p>
              </button>
            );
          })}
        </div>

        {/* Active Stage Inspector Panel */}
        <div className="bg-[#F5EFDA] border border-[#A4955B] rounded-xl overflow-hidden archival-shadow">
          <div className="bg-[#4A412A]/5 border-b border-[#CBBE8A] px-6 sm:px-8 py-4 flex flex-wrap items-center justify-between gap-3">
            <div className="flex items-center gap-3">
              <span className="font-condensed text-xs font-semibold uppercase tracking-[0.2em] text-[#7B693F]">
                Stage {current.step} of 05
              </span>
              <span className="text-[#CBBE8A]">|</span>
              <span className="font-mono text-[11px] text-[#4A412A]/80">
                {current.technicalNote}
              </span>
            </div>
            <span className="px-2.5 py-1 rounded bg-[#E5D9B8] border border-[#CBBE8A] font-condensed text-[11px] font-semibold uppercase tracking-[0.15em] text-[#4A412A]">
              Actor: {current.actor}
            </span>
          </div>

          <div className="p-6 sm:p-8 lg:p-10 grid grid-cols-1 lg:grid-cols-12 gap-8 items-center">
            <div className="lg:col-span-7 space-y-5">
              <div className="flex items-center gap-4">
                <div className="w-12 h-12 rounded-lg bg-[#4A412A] text-[#F5EFDA] flex items-center justify-center shrink-0">
                  <ActiveIcon className="w-6 h-6 text-[#CBBE8A]" />
                </div>
                <h3 className="font-slab text-2xl sm:text-[1.7rem] font-bold text-[#4A412A] leading-tight">
                  {current.title}
                </h3>
              </div>

              <p className="font-sans text-sm sm:text-base text-[#4A412A]/85 leading-relaxed">
                {current.description}
              </p>

              <div className="pt-2 flex items-center gap-3">
                <button
                  type="button"
                  onClick={() =>
                    setActiveIndex((prev) => (prev + 1) % WORKFLOW_STEPS.length)
                  }
                  className="font-display text-xs sm:text-sm font-semibold bg-[#4A412A] text-[#F5EFDA] px-4 py-2.5 rounded-md hover:bg-[#7B693F] transition-colors inline-flex items-center gap-2 cursor-pointer"
                >
                  {activeIndex === WORKFLOW_STEPS.length - 1
                    ? 'Restart from Stage 01'
                    : `Inspect Stage ${WORKFLOW_STEPS[activeIndex + 1].step}`}
                  <ChevronRight className="w-4 h-4 text-[#CBBE8A]" />
                </button>
              </div>
            </div>

            <div className="lg:col-span-5 space-y-3">
              <div className="bg-[#E5D9B8]/70 border border-[#CBBE8A] rounded-lg p-4">
                <p className="font-condensed text-[11px] font-semibold uppercase tracking-[0.18em] text-[#7B693F] mb-1">
                  Stage Input
                </p>
                <p className="font-sans text-sm font-medium text-[#4A412A]">
                  {current.input}
                </p>
              </div>

              <div className="flex justify-center">
                <ArrowRight className="w-4 h-4 text-[#A4955B] rotate-90" />
              </div>

              <div className="bg-[#E5D9B8] border border-[#A4955B] rounded-lg p-4">
                <p className="font-condensed text-[11px] font-semibold uppercase tracking-[0.18em] text-[#7B693F] mb-1">
                  Verified Output
                </p>
                <p className="font-sans text-sm font-semibold text-[#4A412A]">
                  {current.output}
                </p>
              </div>

              <div className="bg-[#4A412A] text-[#F5EFDA] rounded-lg p-4">
                <p className="font-condensed text-[10px] font-semibold uppercase tracking-[0.18em] text-[#CBBE8A] mb-1">
                  Forensic Assurance
                </p>
                <p className="font-sans text-xs text-[#F5EFDA]/90 leading-relaxed">
                  {current.assurance}
                </p>
              </div>
            </div>
          </div>
        </div>
      </div>
    </section>
  );
};

export default WorkflowSection;
