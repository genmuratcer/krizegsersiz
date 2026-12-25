import { useState } from 'react';
import { Eye, EyeOff, Lock } from 'lucide-react';
import { EVIDENCE_META, INTERPRETATION_META } from '../data/catalog';
import type {
  CockpitStage,
  DecisionLogEntry,
  LockedObjectiveState,
  ViewMode,
  WorldState,
} from '../types/simulation';

interface RightStatusPanelProps {
  worldState: WorldState;
  lockedObjectives: LockedObjectiveState[];
  decisionLog: DecisionLogEntry[];
  viewMode: ViewMode;
  stage: CockpitStage;
  currentInjectNumber: number;
}

type PanelTab = 'WORLD_STATE' | 'OBJECTIVES' | 'DECISION_LOG';

function formatImpact(val: number | null): string {
  if (val === null || val === undefined) return 'N/A';
  return val > 0 ? `+${val}` : String(val);
}

export function RightStatusPanel({
  worldState,
  lockedObjectives,
  decisionLog,
  viewMode,
  stage,
  currentInjectNumber,
}: RightStatusPanelProps) {
  const [activeTab, setActiveTab] = useState<PanelTab>('WORLD_STATE');
  const [revealGroundTruth, setRevealGroundTruth] = useState(false);

  const isInjectInProgress = stage === 'ACTIVE_TURN' || stage === 'AUTHORITY_HOLD';

  return (
    <aside className="border border-slate-200 bg-white">
      {/* Segmented Tab Controls */}
      <div className="grid grid-cols-3 border-b border-slate-200 bg-slate-50 p-1">
        <button
          type="button"
          onClick={() => setActiveTab('WORLD_STATE')}
          className={`px-2 py-2 text-xs font-semibold transition-colors whitespace-nowrap ${
            activeTab === 'WORLD_STATE'
              ? 'bg-white text-slate-950 shadow-xs'
              : 'text-slate-600 hover:text-slate-900'
          }`}
        >
          World State
        </button>
        <button
          type="button"
          onClick={() => setActiveTab('OBJECTIVES')}
          className={`px-2 py-2 text-xs font-semibold transition-colors whitespace-nowrap ${
            activeTab === 'OBJECTIVES'
              ? 'bg-white text-slate-950 shadow-xs'
              : 'text-slate-600 hover:text-slate-900'
          }`}
        >
          Kilitli 5 Hedef
        </button>
        <button
          type="button"
          onClick={() => setActiveTab('DECISION_LOG')}
          className={`px-2 py-2 text-xs font-semibold transition-colors whitespace-nowrap ${
            activeTab === 'DECISION_LOG'
              ? 'bg-white text-slate-950 shadow-xs'
              : 'text-slate-600 hover:text-slate-900'
          }`}
        >
          Karar Günlüğü ({decisionLog.length})
        </button>
      </div>

      <div className="max-h-[calc(100vh-190px)] overflow-y-auto p-5">
        {/* TAB 1: WORLD STATE */}
        {activeTab === 'WORLD_STATE' && (
          <div className="space-y-6">
            <div>
              <div className="flex items-baseline justify-between">
                <h3 className="text-xs font-semibold text-slate-900">Bilinenler</h3>
                <span className="font-mono text-[11px] tabular-nums text-slate-400">
                  {worldState.knowns.length}
                </span>
              </div>
              {worldState.knowns.length === 0 ? (
                <p className="mt-2 text-xs text-slate-400">Doğrulanmış olgu henüz yok.</p>
              ) : (
                <ul className="mt-2 space-y-2 border-t border-slate-100 pt-2 text-xs leading-relaxed text-slate-700">
                  {worldState.knowns.map((item, idx) => (
                    <li key={`k-${idx}`} className="flex gap-2">
                      <span className="font-mono text-slate-400">·</span>
                      <span>{item}</span>
                    </li>
                  ))}
                </ul>
              )}
            </div>

            <div>
              <div className="flex items-baseline justify-between">
                <h3 className="text-xs font-semibold text-slate-900">Doğrulanmamış Bulgular</h3>
                <span className="font-mono text-[11px] tabular-nums text-slate-400">
                  {worldState.unverifiedFindings.length}
                </span>
              </div>
              {worldState.unverifiedFindings.length === 0 ? (
                <p className="mt-2 text-xs text-slate-400">Doğrulanmamış bulgu bulunmuyor.</p>
              ) : (
                <ul className="mt-2 space-y-2 border-t border-slate-100 pt-2 text-xs leading-relaxed text-slate-700">
                  {worldState.unverifiedFindings.map((item, idx) => (
                    <li key={`u-${idx}`} className="flex gap-2">
                      <span className="font-mono text-amber-700">?</span>
                      <span>{item}</span>
                    </li>
                  ))}
                </ul>
              )}
            </div>

            <div>
              <div className="flex items-baseline justify-between">
                <h3 className="text-xs font-semibold text-slate-900">Açık Problemler</h3>
                <span className="font-mono text-[11px] tabular-nums text-slate-400">
                  {worldState.openProblems.length}
                </span>
              </div>
              {worldState.openProblems.length === 0 ? (
                <p className="mt-2 text-xs text-slate-400">Aktif açık problem kalmadı.</p>
              ) : (
                <ul className="mt-2 space-y-2 border-t border-slate-100 pt-2 text-xs leading-relaxed text-slate-800">
                  {worldState.openProblems.map((item, idx) => (
                    <li key={`o-${idx}`} className="flex gap-2">
                      <span className="font-mono text-rose-800">!</span>
                      <span>{item}</span>
                    </li>
                  ))}
                </ul>
              )}
            </div>

            <div>
              <div className="flex items-baseline justify-between">
                <h3 className="text-xs font-semibold text-slate-900">Çözülen Konular</h3>
                <span className="font-mono text-[11px] tabular-nums text-slate-400">
                  {worldState.resolvedItems.length}
                </span>
              </div>
              {worldState.resolvedItems.length === 0 ? (
                <p className="mt-2 text-xs text-slate-400">Henüz çözülen konu yok.</p>
              ) : (
                <ul className="mt-2 space-y-2 border-t border-slate-100 pt-2 text-xs leading-relaxed text-slate-600">
                  {worldState.resolvedItems.map((item, idx) => (
                    <li key={`r-${idx}`} className="flex gap-2">
                      <span className="font-mono text-teal-700">✓</span>
                      <span>{item}</span>
                    </li>
                  ))}
                </ul>
              )}
            </div>

            {/* GROUND TRUTH: STRICTLY HIDDEN IN PARTICIPANT MODE */}
            {viewMode === 'MODERATOR' && (
              <div className="border-t border-slate-200 pt-5">
                <div className="flex items-center justify-between gap-2">
                  <div>
                    <h3 className="text-xs font-semibold text-slate-950">
                      Bilinmeyenler / Ground Truth
                    </h3>
                    <p className="text-[11px] text-slate-500">
                      Yalnızca Moderatör Görünümü — Katılımcılara gizlidir
                    </p>
                  </div>
                  <button
                    type="button"
                    onClick={() => setRevealGroundTruth((v) => !v)}
                    className="inline-flex items-center gap-1.5 border border-slate-300 bg-slate-50 px-2.5 py-1 text-[11px] font-medium text-slate-800 hover:bg-slate-100 whitespace-nowrap"
                  >
                    {revealGroundTruth ? (
                      <>
                        <EyeOff className="h-3.5 w-3.5" />
                        Gizle
                      </>
                    ) : (
                      <>
                        <Eye className="h-3.5 w-3.5" />
                        Kilidi Aç
                      </>
                    )}
                  </button>
                </div>

                {revealGroundTruth ? (
                  <ul className="mt-3 space-y-2 border border-slate-200 bg-slate-950 p-3.5 text-xs leading-relaxed text-slate-200">
                    {worldState.hiddenGroundTruth.map((item, idx) => (
                      <li key={`gt-${idx}`} className="flex gap-2">
                        <span className="font-mono text-amber-300">{idx + 1}.</span>
                        <span>{item}</span>
                      </li>
                    ))}
                  </ul>
                ) : (
                  <p className="mt-2 text-xs text-slate-400">
                    Ekran paylaşımı güvenliği için gizli tutuluyor. Görmek için &ldquo;Kilidi Aç&rdquo;a tıklayın.
                  </p>
                )}
              </div>
            )}
          </div>
        )}

        {/* TAB 2: LOCKED 5 OBJECTIVES */}
        {activeTab === 'OBJECTIVES' && (
          <div className="space-y-4">
            <div className="flex items-start gap-2.5 border border-slate-200 bg-slate-50 p-3 text-xs text-slate-700">
              <Lock className="mt-0.5 h-3.5 w-3.5 shrink-0 text-slate-600" />
              <div>
                <p className="font-semibold text-slate-900">OBJECTIVES_LOCKED = true</p>
                <p className="mt-0.5 leading-relaxed text-slate-600">
                  {isInjectInProgress
                    ? `Inject ${currentInjectNumber} devam ediyor. Sayısal etkiler ve kanıt düzeyi yalnızca Inject Kapanışında güncellenir.`
                    : `Son kapanan Inject ${currentInjectNumber} verileri gösteriliyor.`}
                </p>
              </div>
            </div>

            <div className="divide-y divide-slate-200 border-t border-slate-200">
              {lockedObjectives.map((obj) => {
                const evMeta = EVIDENCE_META[obj.evidence_status];
                const intMeta = INTERPRETATION_META[obj.interpretation];
                return (
                  <div key={obj.id} className="py-3.5">
                    <div className="flex items-baseline justify-between gap-2">
                      <p className="text-xs font-semibold text-slate-900">{obj.name}</p>
                      <span className="font-mono text-xs font-semibold tabular-nums text-slate-900">
                        {formatImpact(obj.new_impact)}
                      </span>
                    </div>
                    <p className="text-[11px] text-slate-500">{obj.turkishName}</p>
                    <div className="mt-1.5 flex flex-wrap items-center gap-x-2 gap-y-0.5 font-mono text-[11px]">
                      <span className={evMeta.toneClass}>Kanıt: {evMeta.label}</span>
                      <span className="text-slate-300">·</span>
                      <span className={intMeta.toneClass}>{intMeta.label}</span>
                    </div>
                    {obj.tradeoff_with && (
                      <p className="mt-1 text-[11px] text-amber-800">
                        Ödünleşim: {obj.tradeoff_with}
                      </p>
                    )}
                  </div>
                );
              })}
            </div>
          </div>
        )}

        {/* TAB 3: DECISION LOG */}
        {activeTab === 'DECISION_LOG' && (
          <div className="space-y-4">
            {decisionLog.length === 0 ? (
              <p className="py-6 text-center text-xs text-slate-500">
                Henüz kaydedilmiş katılımcı kararı bulunmuyor.
              </p>
            ) : (
              <div className="divide-y divide-slate-200">
                {[...decisionLog].reverse().map((entry) => (
                  <div key={entry.id} className="py-3.5 first:pt-0">
                    <div className="flex items-center justify-between gap-2 font-mono text-[11px] text-slate-500">
                      <span>
                        Inject {entry.injectNumber} · {entry.roleTitle}
                      </span>
                      <span className="tabular-nums">
                        {new Date(entry.timestamp).toLocaleTimeString('tr-TR', {
                          hour: '2-digit',
                          minute: '2-digit',
                        })}
                      </span>
                    </div>
                    <p className="mt-1 text-xs font-medium text-slate-900">
                      {entry.decisionSummary}
                    </p>
                    <p className="mt-1 text-xs leading-relaxed text-slate-600">
                      {entry.worldStateConsequence}
                    </p>
                    {entry.authorityCheck && (
                      <p className="mt-1.5 font-mono text-[11px] text-amber-900">
                        Authority Guard ({entry.authorityCheck.approverRole}):{' '}
                        {entry.authorityCheck.outcome}
                      </p>
                    )}
                  </div>
                ))}
              </div>
            )}
          </div>
        )}
      </div>
    </aside>
  );
}
