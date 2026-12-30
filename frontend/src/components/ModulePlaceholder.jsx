import { Construction, Lock } from 'lucide-react';

export default function ModulePlaceholder({
  icon: Icon = Construction,
  badge = 'Coming Soon',
  title,
  description,
  plannedFeatures = [],
}) {
  return (
    <div className="space-y-6">
      <div className="bg-white rounded-2xl border border-slate-200 p-6 sm:p-8 shadow-sm">
        <div className="flex flex-col sm:flex-row sm:items-start gap-5">
          <div className="w-12 h-12 rounded-xl bg-blue-50 border border-blue-200 text-blue-600 flex items-center justify-center shrink-0">
            <Icon className="w-6 h-6" />
          </div>
          <div className="flex-1 min-w-0">
            <span className="inline-flex items-center gap-1.5 px-2.5 py-0.5 rounded-full text-[11px] font-semibold uppercase tracking-wider bg-slate-100 text-slate-600 border border-slate-200">
              <Lock className="w-3 h-3 text-blue-600" />
              {badge}
            </span>
            <h2 className="mt-2.5 text-xl sm:text-2xl font-bold text-slate-900">{title}</h2>
            <p className="mt-2 text-sm text-slate-600 leading-relaxed max-w-2xl">
              {description}
            </p>
          </div>
        </div>

        {plannedFeatures.length > 0 && (
          <div className="mt-6 pt-6 border-t border-slate-100">
            <p className="text-xs font-semibold uppercase tracking-wider text-slate-500 mb-3">
              Planned Capabilities
            </p>
            <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-3">
              {plannedFeatures.map((feature) => (
                <div
                  key={feature}
                  className="p-3.5 rounded-xl bg-slate-50 border border-slate-200/80 text-xs font-medium text-slate-700 flex items-center gap-2.5"
                >
                  <span className="w-2 h-2 rounded-full bg-blue-500 shrink-0" />
                  <span>{feature}</span>
                </div>
              ))}
            </div>
          </div>
        )}
      </div>
    </div>
  );
}
