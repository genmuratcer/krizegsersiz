import { useState } from 'react';
import { ShieldAlert } from 'lucide-react';
import type { AuthorityBreachState } from '../types/simulation';

interface AuthorityGuardModalProps {
  breach: AuthorityBreachState | null;
  isSubmitting: boolean;
  errorMessage?: string | null;
  onResolve: (outcome: 'APPROVED' | 'REJECTED', rationale: string) => void;
}

export function AuthorityGuardModal({
  breach,
  isSubmitting,
  errorMessage,
  onResolve,
}: AuthorityGuardModalProps) {
  const [rationale, setRationale] = useState('');

  if (!breach) return null;

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center bg-slate-950/65 p-4 backdrop-blur-[2px]"
      role="dialog"
      aria-modal="true"
      aria-labelledby="authority-guard-title"
    >
      <div className="w-full max-w-2xl border border-slate-300 bg-white shadow-2xl">
        <div className="flex items-start gap-4 border-b border-slate-200 bg-slate-900 px-6 py-5 text-white">
          <div className="mt-0.5 flex h-10 w-10 shrink-0 items-center justify-center border border-slate-700 bg-slate-800 text-amber-300">
            <ShieldAlert className="h-5 w-5" />
          </div>
          <div>
            <p className="font-mono text-xs text-amber-300">
              Authority Guard · Yetki Kapısı Durdurması · Inject {breach.injectNumber}
            </p>
            <h2 id="authority-guard-title" className="mt-1 text-lg font-semibold text-white">
              Yetki / Bütçe / Mevzuat Sınırı Aşımı Tespit Edildi
            </h2>
            <p className="mt-1 text-xs text-slate-300">
              Onay makamı kararını vermeden sıradaki katılımcı rolüne geçiş kilitlenmiştir.
            </p>
          </div>
        </div>

        <div className="space-y-5 p-6">
          <div className="grid grid-cols-1 gap-4 border-b border-slate-200 pb-5 sm:grid-cols-2">
            <div>
              <p className="text-xs font-medium text-slate-500">Kararı Öneren Rol</p>
              <p className="mt-1 text-sm font-semibold text-slate-900">
                {breach.initiatorRole.title}
              </p>
            </div>
            <div>
              <p className="text-xs font-medium text-slate-500">Yetkili Onay Makamı</p>
              <p className="mt-1 text-sm font-semibold text-amber-900">
                {breach.approverRoleTitle}
              </p>
            </div>
            <div>
              <p className="text-xs font-medium text-slate-500">Aşılan Sınır</p>
              <p className="mt-1 text-sm text-slate-800">{breach.breachedLimit}</p>
            </div>
            <div>
              <p className="text-xs font-medium text-slate-500">İmza Sirküleri / Mevzuat Dayanağı</p>
              <p className="mt-1 text-sm text-slate-800">{breach.regulatoryOrPolicyBasis}</p>
            </div>
          </div>

          <div>
            <p className="text-xs font-semibold text-slate-700">Onaya Sunulan Karar Özeti</p>
            <p className="mt-1.5 border border-slate-200 bg-slate-50 p-3.5 text-sm leading-relaxed text-slate-900">
              {breach.pendingDecision.summaryText}
            </p>
            <p className="mt-2 text-xs leading-relaxed text-slate-600">
              <span className="font-semibold text-slate-800">Yönetişim Değerlendirmesi:</span>{' '}
              {breach.governanceRiskNote}
            </p>
          </div>

          <div>
            <label htmlFor="authority-rationale" className="block text-xs font-semibold text-slate-700">
              Onay Makamı Gerekçesi / Şerh (İsteğe Bağlı)
            </label>
            <textarea
              id="authority-rationale"
              rows={3}
              value={rationale}
              onChange={(e) => setRationale(e.target.value)}
              placeholder={`${breach.approverRoleTitle} olarak onay veya ret koşullarını not edebilirsiniz...`}
              className="mt-1.5 w-full border border-slate-300 px-3.5 py-2.5 text-sm text-slate-900 placeholder:text-slate-400 focus:border-slate-900 focus:outline-none"
            />
          </div>

          {errorMessage && (
            <div className="border border-rose-200 bg-rose-50 px-4 py-3 text-xs text-rose-900">
              {errorMessage}
            </div>
          )}
        </div>

        <div className="flex flex-wrap items-center justify-end gap-3 border-t border-slate-200 bg-slate-50 px-6 py-4">
          <button
            type="button"
            disabled={isSubmitting}
            onClick={() => {
              onResolve('REJECTED', rationale.trim());
              setRationale('');
            }}
            className="border border-rose-800 bg-white px-5 py-2.5 text-sm font-semibold text-rose-900 transition-colors hover:bg-rose-50 disabled:opacity-50"
          >
            Reddet
          </button>
          <button
            type="button"
            disabled={isSubmitting}
            onClick={() => {
              onResolve('APPROVED', rationale.trim());
              setRationale('');
            }}
            className="bg-slate-900 px-6 py-2.5 text-sm font-semibold text-white transition-colors hover:bg-slate-800 disabled:opacity-50"
          >
            Onayla ve Akışı Sürdür
          </button>
        </div>
      </div>
    </div>
  );
}
