import { Loader2 } from 'lucide-react';

interface LoadingOverlayProps {
  visible: boolean;
  title: string;
  steps: string[];
  activeStepIndex: number;
}

export function LoadingOverlay({ visible, title, steps, activeStepIndex }: LoadingOverlayProps) {
  if (!visible) return null;

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center bg-slate-950/55 px-4 backdrop-blur-[2px]"
      role="dialog"
      aria-modal="true"
      aria-label={title}
    >
      <div className="w-full max-w-lg border border-slate-200 bg-white p-8 shadow-xl">
        <div className="flex items-start gap-4">
          <div className="mt-0.5 flex h-10 w-10 shrink-0 items-center justify-center border border-slate-200 bg-slate-50 text-slate-900">
            <Loader2 className="h-5 w-5 animate-spin" />
          </div>
          <div className="min-w-0 flex-1">
            <p className="font-mono text-xs text-slate-500">Adaptif Simülasyon Motoru</p>
            <h3 className="mt-1 text-lg font-semibold text-slate-900">{title}</h3>
          </div>
        </div>

        <div className="mt-6 divide-y divide-slate-100 border-t border-slate-200">
          {steps.map((stepText, idx) => {
            const isActive = idx === activeStepIndex;
            const isDone = idx < activeStepIndex;
            return (
              <div
                key={stepText}
                className={`flex items-center justify-between gap-4 py-3 text-sm transition-colors ${
                  isActive
                    ? 'font-medium text-slate-900'
                    : isDone
                    ? 'text-slate-500'
                    : 'text-slate-400'
                }`}
              >
                <span>{stepText}</span>
                <span className="font-mono text-xs tabular-nums">
                  {isDone ? 'Tamamlandı' : isActive ? 'İşleniyor...' : 'Bekliyor'}
                </span>
              </div>
            );
          })}
        </div>
      </div>
    </div>
  );
}
