import { useState } from 'react';
import { Shield, SearchCheck, Check, ArrowRight } from 'lucide-react';
import { ROLES_DATA } from '../data/landingData';

const RolesSection = ({ onOpenModal }) => {
  const [selectedRole, setSelectedRole] = useState('investigator');
  const active = ROLES_DATA[selectedRole];

  return (
    <section
      id="roles"
      className="bg-[#F5EFDA] py-20 lg:py-24 border-b border-[#CBBE8A]"
    >
      <div className="max-w-7xl mx-auto px-5 sm:px-8">
        <div className="flex flex-col lg:flex-row lg:items-end justify-between gap-6 mb-12">
          <div className="max-w-2xl">
            <p className="font-condensed text-xs font-semibold uppercase tracking-[0.22em] text-[#7B693F] mb-3">
              Dual-Role Access Control
            </p>
            <h2 className="font-serif text-3xl sm:text-4xl font-bold text-[#4A412A] leading-tight">
              Clear Separation Between System Oversight &amp; Evidence Handling
            </h2>
          </div>

          <div
            className="inline-flex bg-[#E5D9B8] border border-[#CBBE8A] p-1.5 rounded-lg self-start lg:self-auto"
            role="tablist"
            aria-label="Preview user role"
          >
            <button
              type="button"
              role="tab"
              aria-selected={selectedRole === 'investigator'}
              onClick={() => setSelectedRole('investigator')}
              className={`px-4 py-2 rounded font-display text-xs sm:text-sm font-semibold inline-flex items-center gap-2 transition-colors cursor-pointer ${
                selectedRole === 'investigator'
                  ? 'bg-[#4A412A] text-[#F5EFDA]'
                  : 'text-[#4A412A] hover:bg-[#CBBE8A]/50'
              }`}
            >
              <SearchCheck className="w-4 h-4" />
              Investigator
            </button>
            <button
              type="button"
              role="tab"
              aria-selected={selectedRole === 'admin'}
              onClick={() => setSelectedRole('admin')}
              className={`px-4 py-2 rounded font-display text-xs sm:text-sm font-semibold inline-flex items-center gap-2 transition-colors cursor-pointer ${
                selectedRole === 'admin'
                  ? 'bg-[#4A412A] text-[#F5EFDA]'
                  : 'text-[#4A412A] hover:bg-[#CBBE8A]/50'
              }`}
            >
              <Shield className="w-4 h-4" />
              Admin
            </button>
          </div>
        </div>

        {/* Two Side-by-Side Role Cards */}
        <div className="grid grid-cols-1 lg:grid-cols-2 gap-6 mb-8">
          {Object.values(ROLES_DATA).map((role) => {
            const Icon = role.id === 'admin' ? Shield : SearchCheck;
            const isSelected = selectedRole === role.id;
            return (
              <div
                key={role.id}
                onClick={() => setSelectedRole(role.id)}
                className={`rounded-xl p-7 border transition-all duration-300 cursor-pointer ${
                  isSelected
                    ? 'bg-[#E5D9B8] border-[#7B693F] archival-shadow'
                    : 'bg-[#E5D9B8]/45 border-[#CBBE8A] hover:border-[#A4955B]'
                }`}
              >
                <div className="flex items-start justify-between gap-4 mb-5">
                  <div className="flex items-center gap-3.5">
                    <div
                      className={`w-12 h-12 rounded-lg flex items-center justify-center border ${
                        isSelected
                          ? 'bg-[#4A412A] text-[#F5EFDA] border-[#4A412A]'
                          : 'bg-[#F5EFDA] text-[#4A412A] border-[#A4955B]'
                      }`}
                    >
                      <Icon className={`w-6 h-6 ${isSelected ? 'text-[#CBBE8A]' : 'text-[#7B693F]'}`} />
                    </div>
                    <div>
                      <span className="block font-condensed text-[11px] font-semibold uppercase tracking-[0.18em] text-[#7B693F]">
                        {role.badge}
                      </span>
                      <h3 className="font-slab text-2xl font-bold text-[#4A412A]">
                        {role.title}
                      </h3>
                    </div>
                  </div>
                </div>

                <p className="font-sans text-sm text-[#4A412A]/85 leading-relaxed mb-5">
                  {role.description}
                </p>

                <ul className="space-y-2.5 mb-6">
                  {role.responsibilities.map((item) => (
                    <li key={item} className="flex items-start gap-2.5">
                      <span className="mt-0.5 w-4 h-4 rounded-full bg-[#4A412A] text-[#F5EFDA] flex items-center justify-center shrink-0">
                        <Check className="w-2.5 h-2.5" />
                      </span>
                      <span className="font-sans text-[13px] text-[#4A412A] leading-snug">
                        {item}
                      </span>
                    </li>
                  ))}
                </ul>

                <button
                  type="button"
                  onClick={(e) => {
                    e.stopPropagation();
                    onOpenModal('signin', role.id);
                  }}
                  className="font-display text-xs sm:text-sm font-semibold text-[#4A412A] hover:text-[#7B693F] inline-flex items-center gap-1.5 cursor-pointer"
                >
                  Open {role.title} Sign In
                  <ArrowRight className="w-4 h-4" />
                </button>
              </div>
            );
          })}
        </div>

        {/* Active Role Operational Snapshot */}
        <div className="bg-[#4A412A] text-[#F5EFDA] rounded-xl p-6 sm:p-8 border border-[#7B693F]">
          <div className="grid grid-cols-1 lg:grid-cols-12 gap-8 items-center">
            <div className="lg:col-span-5">
              <p className="font-condensed text-xs font-semibold uppercase tracking-[0.2em] text-[#CBBE8A] mb-2">
                {active.previewTitle}
              </p>
              <h4 className="font-serif text-2xl font-bold text-[#F5EFDA] mb-2">
                {active.title}: {active.subtitle}
              </h4>
              <p className="font-sans text-xs sm:text-sm text-[#E5D9B8]/85 leading-relaxed">
                Dedicated dashboard views ensure each role accesses only the forensic
                controls and audit information required for its mandate.
              </p>
            </div>

            <div className="lg:col-span-7 space-y-4">
              <div className="grid grid-cols-3 gap-3">
                {active.previewStats.map((stat) => (
                  <div
                    key={stat.label}
                    className="bg-[#F5EFDA]/10 border border-[#CBBE8A]/35 rounded-lg p-3.5"
                  >
                    <p className="font-slab text-2xl font-bold text-[#F5EFDA] tabular-nums">
                      {stat.value}
                    </p>
                    <p className="font-condensed text-[11px] uppercase tracking-[0.14em] text-[#CBBE8A] mt-0.5">
                      {stat.label}
                    </p>
                  </div>
                ))}
              </div>

              <div className="bg-[#F5EFDA]/5 border border-[#CBBE8A]/25 rounded-lg divide-y divide-[#CBBE8A]/20">
                {active.previewLog.map((entry) => (
                  <div
                    key={entry.label}
                    className="px-4 py-2.5 flex items-center justify-between gap-3 text-xs"
                  >
                    <span className="font-sans text-[#F5EFDA]/90">{entry.label}</span>
                    <span className="font-condensed text-[10px] uppercase tracking-[0.16em] text-[#CBBE8A] font-semibold shrink-0">
                      {entry.state}
                    </span>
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

export default RolesSection;
