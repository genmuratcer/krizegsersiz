import { EVIDENCE_META } from '../data/catalog';
import type { EvidenceStatus } from '../types/simulation';

export interface ImpactBarItem {
  id: string;
  name: string;
  turkishName: string;
  impact: number | null; // -10..+10 or null (N/A)
  delta?: number | null;
  evidenceStatus: EvidenceStatus;
  tradeoffWith?: string | null;
}

interface DivergingImpactChartProps {
  items: ImpactBarItem[];
  caption?: string;
}

function formatNum(val: number | null | undefined): string {
  if (val === null || val === undefined) return 'N/A';
  return val > 0 ? `+${val}` : String(val);
}

export function DivergingImpactChart({ items, caption }: DivergingImpactChartProps) {
  return (
    <div className="border border-slate-200 bg-slate-50/50 p-5">
      <div className="flex flex-wrap items-baseline justify-between gap-2 pb-4">
        <p className="text-xs font-semibold text-slate-800">
          {caption || 'Kilitli 5 Hedef — İki Yönlü Etki Dağılımı (-10 / +10) ve Kanıt Düzeyi'}
        </p>
        <div className="flex flex-wrap items-center gap-4 text-[11px] text-slate-500">
          <span className="inline-flex items-center gap-1.5">
            <span className="inline-block h-2.5 w-2.5 bg-teal-700" />
            Desteklenen (+1..+10)
          </span>
          <span className="inline-flex items-center gap-1.5">
            <span className="inline-block h-2.5 w-2.5 bg-amber-600" />
            Ödünleşim / Zorlanan (-1..-4)
          </span>
          <span className="inline-flex items-center gap-1.5">
            <span className="inline-block h-2.5 w-2.5 bg-rose-800" />
            Yüksek Zorlanma (-5..-10)
          </span>
          <span className="inline-flex items-center gap-1.5">
            <span className="inline-block h-2.5 w-2.5 border border-dashed border-slate-400 bg-slate-200" />
            N/A (Test Edilmedi)
          </span>
        </div>
      </div>

      {/* Scale Header */}
      <div className="hidden grid-cols-12 items-center gap-4 border-b border-slate-200 pb-2 font-mono text-[11px] text-slate-400 sm:grid">
        <div className="col-span-4">Seçilen Hedef</div>
        <div className="col-span-5 flex justify-between px-1 tabular-nums">
          <span>-10</span>
          <span>-5</span>
          <span className="font-semibold text-slate-700">0</span>
          <span>+5</span>
          <span>+10</span>
        </div>
        <div className="col-span-1 text-right">Etki</div>
        <div className="col-span-2 text-right">Kanıt</div>
      </div>

      <div className="divide-y divide-slate-200">
        {items.map((item) => {
          const isNA = item.impact === null || item.impact === undefined;
          const val = isNA ? 0 : Math.max(-10, Math.min(10, item.impact as number));
          const pct = (Math.abs(val) / 10) * 50;
          const evMeta = EVIDENCE_META[item.evidenceStatus];

          const barColor =
            val > 0
              ? 'bg-teal-700'
              : val <= -5
              ? 'bg-rose-800'
              : val < 0
              ? 'bg-amber-600'
              : 'bg-slate-500';

          return (
            <div
              key={item.id}
              className="grid grid-cols-1 items-center gap-3 py-3 sm:grid-cols-12 sm:gap-4"
            >
              <div className="sm:col-span-4">
                <p className="text-xs font-semibold text-slate-900">{item.name}</p>
                <p className="text-[11px] text-slate-500">{item.turkishName}</p>
              </div>

              <div className="sm:col-span-5">
                {isNA ? (
                  <div className="flex h-6 items-center justify-center border border-dashed border-slate-300 bg-slate-100/80 font-mono text-[11px] text-slate-400">
                    N/A · NOT_TESTED
                  </div>
                ) : (
                  <div className="relative h-6 w-full border border-slate-200 bg-white">
                    {/* Center Zero Axis */}
                    <div className="absolute inset-y-0 left-1/2 w-px bg-slate-400" />
                    {/* Quarter guides */}
                    <div className="absolute inset-y-0 left-1/4 w-px bg-slate-100" />
                    <div className="absolute inset-y-0 left-3/4 w-px bg-slate-100" />

                    {val === 0 ? (
                      <div
                        className="absolute top-1/2 left-1/2 h-3 w-1.5 -translate-x-1/2 -translate-y-1/2 bg-slate-600"
                        title="0 (Test edildi, nötr etki)"
                      />
                    ) : val > 0 ? (
                      <div
                        className={`absolute top-1 bottom-1 left-1/2 ${barColor}`}
                        style={{ width: `${pct}%` }}
                      />
                    ) : (
                      <div
                        className={`absolute top-1 bottom-1 ${barColor}`}
                        style={{ left: `${50 - pct}%`, width: `${pct}%` }}
                      />
                    )}
                  </div>
                )}
              </div>

              <div className="flex items-center justify-between sm:col-span-3 sm:grid sm:grid-cols-3 sm:gap-2">
                <div className="font-mono text-xs font-semibold tabular-nums text-slate-900 sm:text-right">
                  {formatNum(item.impact)}
                  {item.delta !== undefined && item.delta !== null && (
                    <span className="ml-1 text-[10px] font-normal text-slate-500">
                      ({formatNum(item.delta)})
                    </span>
                  )}
                </div>
                <div className="font-mono text-[11px] sm:col-span-2 sm:text-right">
                  <span className={evMeta.toneClass}>{evMeta.label}</span>
                </div>
              </div>
            </div>
          );
        })}
      </div>
    </div>
  );
}
