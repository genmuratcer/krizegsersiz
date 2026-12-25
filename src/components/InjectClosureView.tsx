import { ArrowRight, FileCheck2, PauseCircle } from 'lucide-react';
import { EVIDENCE_META, INTERPRETATION_META } from '../data/catalog';
import type { ExerciseSession, InjectClosureData, ViewMode } from '../types/simulation';
import { DivergingImpactChart } from './DivergingImpactChart';

interface InjectClosureViewProps {
  session: ExerciseSession;
  closure: InjectClosureData;
  viewMode: ViewMode;
  onChangeViewMode: (mode: ViewMode) => void;
  onNextInject: () => void;
  onGenerateAAR: () => void;
  onPauseAndSave: () => void;
  isBusy: boolean;
  errorMessage: string | null;
}

function fmt(val: number | null): string {
  if (val === null || val === undefined) return 'N/A';
  return val > 0 ? `+${val}` : String(val);
}

export function InjectClosureView({
  session,
  closure,
  viewMode,
  onChangeViewMode,
  onNextInject,
  onGenerateAAR,
  onPauseAndSave,
  isBusy,
  errorMessage,
}: InjectClosureViewProps) {
  const canContinueInjects = closure.closureCheck.remainingInjectBudget > 0;

  return (
    <div className="mx-auto max-w-6xl px-6 py-8">
      {/* Header Bar */}
      <div className="flex flex-wrap items-center justify-between gap-4 border border-slate-200 bg-white px-6 py-4">
        <div>
          <p className="font-mono text-xs text-slate-500">
            {session.exerciseId} · Inject {closure.injectNumber} / {session.setup.targetInjectCount}{' '}
            Kapanışı · {session.setup.company.companyName}
          </p>
          <h1 className="mt-1 text-2xl font-bold text-slate-950">
            Inject {closure.injectNumber} — Zorunlu 5 Katmanlı Kapanış Analizi
          </h1>
        </div>

        <div className="flex flex-wrap items-center gap-2.5">
          <div className="inline-flex border border-slate-200 bg-slate-100 p-0.5">
            <button
              type="button"
              onClick={() => onChangeViewMode('PARTICIPANT')}
              className={`px-3 py-1.5 text-xs font-medium whitespace-nowrap ${
                viewMode === 'PARTICIPANT'
                  ? 'bg-white text-slate-950 shadow-xs'
                  : 'text-slate-600 hover:text-slate-900'
              }`}
            >
              Katılımcı
            </button>
            <button
              type="button"
              onClick={() => onChangeViewMode('MODERATOR')}
              className={`px-3 py-1.5 text-xs font-medium whitespace-nowrap ${
                viewMode === 'MODERATOR'
                  ? 'bg-slate-900 text-white'
                  : 'text-slate-600 hover:text-slate-900'
              }`}
            >
              Moderatör
            </button>
          </div>

          <button
            type="button"
            disabled={isBusy}
            onClick={onPauseAndSave}
            className="inline-flex items-center gap-1.5 border border-slate-300 bg-white px-3.5 py-1.5 text-xs font-medium text-slate-800 hover:bg-slate-50 whitespace-nowrap"
          >
            <PauseCircle className="h-3.5 w-3.5" />
            Durdur &amp; Kaydet
          </button>
        </div>
      </div>

      {errorMessage && (
        <div className="mt-4 border border-rose-200 bg-rose-50 px-5 py-3.5 text-sm text-rose-900">
          {errorMessage}
        </div>
      )}

      <div className="mt-6 space-y-6">
        {/* LAYER 1: COMBINED CONSEQUENCE */}
        <section className="border border-slate-200 bg-white p-6">
          <p className="font-mono text-xs text-slate-500">Katman 1 / 5</p>
          <h2 className="mt-1 text-lg font-bold text-slate-950">
            1. Combined Consequence (Birleşik Sonuç)
          </h2>
          <p className="mt-3 text-sm leading-relaxed text-slate-800">
            {closure.combinedConsequence.whatChanged}
          </p>

          <div className="mt-5 grid grid-cols-1 gap-5 border-t border-slate-200 pt-5 md:grid-cols-3">
            <div>
              <h3 className="text-xs font-semibold text-teal-800">Çözülen / Kontrol Altına Alınanlar</h3>
              <ul className="mt-2 space-y-1.5 text-xs leading-relaxed text-slate-700">
                {closure.combinedConsequence.whatResolved.length > 0 ? (
                  closure.combinedConsequence.whatResolved.map((item, i) => (
                    <li key={`wr-${i}`}>· {item}</li>
                  ))
                ) : (
                  <li className="text-slate-400">Bu inject&apos;te tam kapanan başlık oluşmadı.</li>
                )}
              </ul>
            </div>

            <div>
              <h3 className="text-xs font-semibold text-rose-900">Doğan Yeni Açık Problemler</h3>
              <ul className="mt-2 space-y-1.5 text-xs leading-relaxed text-slate-700">
                {closure.combinedConsequence.newOpenProblems.length > 0 ? (
                  closure.combinedConsequence.newOpenProblems.map((item, i) => (
                    <li key={`np-${i}`}>· {item}</li>
                  ))
                ) : (
                  <li className="text-slate-400">Yeni açık problem türemedi.</li>
                )}
              </ul>
            </div>

            <div>
              <h3 className="text-xs font-semibold text-amber-900">Değişen Varsayımlar</h3>
              <ul className="mt-2 space-y-1.5 text-xs leading-relaxed text-slate-700">
                {closure.combinedConsequence.assumptionShifts.length > 0 ? (
                  closure.combinedConsequence.assumptionShifts.map((item, i) => (
                    <li key={`as-${i}`}>· {item}</li>
                  ))
                ) : (
                  <li className="text-slate-400">Mevcut varsayımlarda kırılma gözlenmedi.</li>
                )}
              </ul>
            </div>
          </div>
        </section>

        {/* LAYER 2: OBJECTIVE IMPACT PANEL (ONLY LOCKED 5 OBJECTIVES) */}
        <section className="border border-slate-200 bg-white p-6">
          <div className="flex flex-wrap items-baseline justify-between gap-2">
            <div>
              <p className="font-mono text-xs text-slate-500">
                Katman 2 / 5 · Tek Değerlendirme Paneli (OBJECTIVES_LOCKED = true)
              </p>
              <h2 className="mt-1 text-lg font-bold text-slate-950">
                2. Hedef Etki Paneli (Objective Impact — Yalnızca Kilitli 5 Hedef)
              </h2>
            </div>
            <span className="text-xs text-slate-500">
              Toplam skor hesaplanmaz · Negatif delta = rasyonel ödünleşim (trade-off)
            </span>
          </div>

          <div className="mt-4 overflow-x-auto border border-slate-200">
            <table className="w-full border-collapse text-left text-xs">
              <thead>
                <tr className="border-b border-slate-200 bg-slate-50 font-semibold text-slate-600">
                  <th className="px-4 py-3">Seçilen Hedef</th>
                  <th className="px-3 py-3 text-right">Önce</th>
                  <th className="px-3 py-3 text-right">Karar Etkisi (Delta)</th>
                  <th className="px-3 py-3 text-right">Yeni</th>
                  <th className="px-4 py-3">Kanıt Seviyesi</th>
                  <th className="px-4 py-3">Yorum</th>
                  <th className="px-4 py-3">Çatışan Hedef (Trade-off)</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-200">
                {closure.objectiveUpdates.map((obj) => {
                  const evMeta = EVIDENCE_META[obj.evidence_status];
                  const intMeta = INTERPRETATION_META[obj.interpretation];
                  const deltaTone =
                    obj.decision_delta === null
                      ? 'text-slate-400'
                      : obj.decision_delta > 0
                      ? 'text-teal-800 font-semibold'
                      : obj.decision_delta < 0
                      ? 'text-amber-900 font-semibold'
                      : 'text-slate-700 font-medium';

                  return (
                    <tr key={obj.id} className="hover:bg-slate-50/70">
                      <td className="px-4 py-3.5">
                        <p className="font-semibold text-slate-900">{obj.name}</p>
                        <p className="text-[11px] text-slate-500">{obj.turkishName}</p>
                      </td>
                      <td className="px-3 py-3.5 text-right font-mono tabular-nums text-slate-600">
                        {fmt(obj.current_impact)}
                      </td>
                      <td className={`px-3 py-3.5 text-right font-mono tabular-nums ${deltaTone}`}>
                        {fmt(obj.decision_delta)}
                      </td>
                      <td className="px-3 py-3.5 text-right font-mono font-semibold tabular-nums text-slate-950">
                        {fmt(obj.new_impact)}
                      </td>
                      <td className="px-4 py-3.5 font-mono">
                        <span className={evMeta.toneClass}>{evMeta.label}</span>
                      </td>
                      <td className="px-4 py-3.5 font-mono">
                        <span className={intMeta.toneClass}>{intMeta.label}</span>
                      </td>
                      <td className="px-4 py-3.5 text-slate-700">
                        {obj.tradeoff_with || '—'}
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>

          <div className="mt-5">
            <DivergingImpactChart
              items={closure.objectiveUpdates.map((o) => ({
                id: o.id,
                name: o.name,
                turkishName: o.turkishName,
                impact: o.new_impact,
                delta: o.decision_delta,
                evidenceStatus: o.evidence_status,
                tradeoffWith: o.tradeoff_with,
              }))}
            />
          </div>
        </section>

        {/* LAYER 3: OBJECTIVE EVIDENCE UPDATE */}
        <section className="border border-slate-200 bg-white p-6">
          <p className="font-mono text-xs text-slate-500">Katman 3 / 5</p>
          <h2 className="mt-1 text-lg font-bold text-slate-950">
            3. Objective Evidence Update (Kanıt ve Ödünleşim Gözlemleri)
          </h2>

          <div className="mt-4 divide-y divide-slate-200 border-t border-slate-200">
            {closure.objectiveEvidenceUpdate.map((ev) => (
              <div key={ev.objectiveId} className="grid grid-cols-1 gap-4 py-4 md:grid-cols-12">
                <div className="md:col-span-3">
                  <p className="text-sm font-semibold text-slate-900">{ev.objectiveName}</p>
                </div>
                <div className="md:col-span-5">
                  <p className="text-xs font-medium text-slate-500">Somut Karar / Kabiliyet Kanıtı</p>
                  <p className="mt-1 text-xs leading-relaxed text-slate-800">{ev.concreteEvidence}</p>
                </div>
                <div className="md:col-span-4">
                  <p className="text-xs font-medium text-slate-500">Roller Arası Çatışma / Trade-off</p>
                  <p className="mt-1 text-xs leading-relaxed text-amber-900">
                    {ev.roleConflictsOrTradeoffs || 'Doğrudan rol çatışması gözlenmedi.'}
                  </p>
                </div>
              </div>
            ))}
          </div>
        </section>

        {/* LAYER 4: WORLD STATE UPDATE */}
        <section className="border border-slate-200 bg-white p-6">
          <p className="font-mono text-xs text-slate-500">Katman 4 / 5</p>
          <h2 className="mt-1 text-lg font-bold text-slate-950">
            4. World State Update (Komitenin Bildiği Güncel Gerçek)
          </h2>

          <div className="mt-4 grid grid-cols-1 gap-5 md:grid-cols-2 lg:grid-cols-4">
            <div className="border-t border-slate-200 pt-3">
              <h3 className="text-xs font-semibold text-slate-900">
                Bilinenler ({session.worldState.knowns.length})
              </h3>
              <p className="mt-1 text-[11px] text-slate-500">
                {closure.worldStateUpdateSummary.knownsDelta}
              </p>
              <ul className="mt-2 space-y-1.5 text-xs leading-relaxed text-slate-700">
                {session.worldState.knowns.map((k, i) => (
                  <li key={`wsk-${i}`}>· {k}</li>
                ))}
              </ul>
            </div>

            <div className="border-t border-slate-200 pt-3">
              <h3 className="text-xs font-semibold text-slate-900">
                Doğrulanmamış Bulgular ({session.worldState.unverifiedFindings.length})
              </h3>
              <p className="mt-1 text-[11px] text-slate-500">
                {closure.worldStateUpdateSummary.unverifiedDelta}
              </p>
              <ul className="mt-2 space-y-1.5 text-xs leading-relaxed text-slate-700">
                {session.worldState.unverifiedFindings.map((u, i) => (
                  <li key={`wsu-${i}`}>? {u}</li>
                ))}
              </ul>
            </div>

            <div className="border-t border-slate-200 pt-3">
              <h3 className="text-xs font-semibold text-slate-900">
                Açık Problemler ({session.worldState.openProblems.length})
              </h3>
              <p className="mt-1 text-[11px] text-slate-500">
                {closure.worldStateUpdateSummary.openProblemsDelta}
              </p>
              <ul className="mt-2 space-y-1.5 text-xs leading-relaxed text-slate-800">
                {session.worldState.openProblems.map((o, i) => (
                  <li key={`wso-${i}`}>! {o}</li>
                ))}
              </ul>
            </div>

            <div className="border-t border-slate-200 pt-3">
              <h3 className="text-xs font-semibold text-slate-900">
                Çözülen Konular ({session.worldState.resolvedItems.length})
              </h3>
              <p className="mt-1 text-[11px] text-slate-500">
                {closure.worldStateUpdateSummary.resolvedDelta}
              </p>
              <ul className="mt-2 space-y-1.5 text-xs leading-relaxed text-slate-600">
                {session.worldState.resolvedItems.map((r, i) => (
                  <li key={`wsr-${i}`}>✓ {r}</li>
                ))}
              </ul>
            </div>
          </div>
        </section>

        {/* LAYER 5: INJECT BUDGET & LEARNING SATURATION CHECK (CLOSURE ENGINE) */}
        <section className="border border-slate-900 bg-white p-6">
          <p className="font-mono text-xs text-slate-500">Katman 5 / 5 · Closure Engine</p>
          <h2 className="mt-1 text-lg font-bold text-slate-950">
            5. Inject Budget &amp; Learning Saturation Check
          </h2>

          <div className="mt-4 grid grid-cols-2 gap-4 border-y border-slate-200 py-4 sm:grid-cols-4">
            <div>
              <p className="font-mono text-xs text-slate-500">SUFFICIENT</p>
              <p className="mt-1 font-mono text-2xl font-bold tabular-nums text-teal-800">
                {closure.closureCheck.sufficientCount} / 5
              </p>
            </div>
            <div>
              <p className="font-mono text-xs text-slate-500">PARTIAL</p>
              <p className="mt-1 font-mono text-2xl font-bold tabular-nums text-amber-800">
                {closure.closureCheck.partialCount} / 5
              </p>
            </div>
            <div>
              <p className="font-mono text-xs text-slate-500">NOT_TESTED</p>
              <p className="mt-1 font-mono text-2xl font-bold tabular-nums text-slate-500">
                {closure.closureCheck.notTestedCount} / 5
              </p>
            </div>
            <div>
              <p className="font-mono text-xs text-slate-500">Kalan Inject Bütçesi</p>
              <p className="mt-1 font-mono text-2xl font-bold tabular-nums text-slate-950">
                {closure.closureCheck.remainingInjectBudget}
              </p>
            </div>
          </div>

          <p className="mt-4 text-sm leading-relaxed text-slate-700">
            <strong className="text-slate-950">Closure Engine Değerlendirmesi:</strong>{' '}
            {closure.closureCheck.recommendationNote}
          </p>

          <div className="mt-6 flex flex-wrap items-center justify-end gap-3">
            <button
              type="button"
              disabled={isBusy}
              onClick={onGenerateAAR}
              className={`inline-flex items-center gap-2 px-5 py-2.5 text-sm font-semibold transition-colors whitespace-nowrap disabled:opacity-50 ${
                !canContinueInjects || closure.closureCheck.saturationStatus !== 'CONTINUE_RECOMMENDED'
                  ? 'bg-slate-900 text-white hover:bg-slate-800'
                  : 'border border-slate-900 bg-white text-slate-900 hover:bg-slate-50'
              }`}
            >
              <FileCheck2 className="h-4 w-4" />
              Egzersizi Kapat ve AAR Raporu Oluştur
            </button>

            {canContinueInjects && (
              <button
                type="button"
                disabled={isBusy}
                onClick={onNextInject}
                className="inline-flex items-center gap-2 bg-slate-900 px-6 py-2.5 text-sm font-semibold text-white transition-colors hover:bg-slate-800 whitespace-nowrap disabled:opacity-50"
              >
                Sonraki Inject&apos;e Geç (Adaptive Inject)
                <ArrowRight className="h-4 w-4" />
              </button>
            )}
          </div>
        </section>
      </div>
    </div>
  );
}
