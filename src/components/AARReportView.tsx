import { useState } from 'react';
import { ArrowLeft, Check, CloudUpload, Copy, Download, Printer } from 'lucide-react';
import { EVIDENCE_META, INTERPRETATION_META } from '../data/catalog';
import { DRIVE_FOLDER_NAME } from '../services/googleDrive';
import type { AARReportData, ExerciseSession } from '../types/simulation';
import { buildCheckpointYaml, downloadStatusPacketMarkdown } from '../utils/checkpoint';
import { DivergingImpactChart } from './DivergingImpactChart';

interface AARReportViewProps {
  session: ExerciseSession;
  report: AARReportData;
  onBackToCenter: () => void;
  onSaveToDrive: (session: ExerciseSession) => void;
}

function fmt(val: number | null): string {
  if (val === null || val === undefined) return 'N/A';
  return val > 0 ? `+${val}` : String(val);
}

export function AARReportView({
  session,
  report,
  onBackToCenter,
  onSaveToDrive,
}: AARReportViewProps) {
  const [copiedYaml, setCopiedYaml] = useState(false);
  const yamlText = buildCheckpointYaml(session);

  const handleCopyYaml = async () => {
    try {
      await navigator.clipboard.writeText(yamlText);
      setCopiedYaml(true);
      setTimeout(() => setCopiedYaml(false), 2000);
    } catch {
      // Clipboard might be restricted in sandboxed contexts
    }
  };

  return (
    <div className="mx-auto max-w-6xl px-6 py-8">
      {/* Top Action Bar (Hidden in Print) */}
      <div className="no-print mb-6 flex flex-wrap items-center justify-between gap-3 border border-slate-200 bg-white px-5 py-3.5">
        <button
          type="button"
          onClick={onBackToCenter}
          className="inline-flex items-center gap-2 text-xs font-semibold text-slate-700 hover:text-slate-950"
        >
          <ArrowLeft className="h-4 w-4" />
          Egzersiz Merkezine Dön
        </button>

        <div className="flex flex-wrap items-center gap-2.5">
          <button
            type="button"
            onClick={() => onSaveToDrive(session)}
            className="inline-flex items-center gap-1.5 border border-slate-900 bg-white px-4 py-2 text-xs font-semibold text-slate-950 transition-colors hover:bg-slate-50 whitespace-nowrap"
          >
            <CloudUpload className="h-3.5 w-3.5" />
            Google Drive&apos;a Kaydet ({DRIVE_FOLDER_NAME})
          </button>
          <button
            type="button"
            onClick={() => downloadStatusPacketMarkdown(session)}
            className="inline-flex items-center gap-1.5 border border-slate-300 bg-white px-4 py-2 text-xs font-semibold text-slate-900 transition-colors hover:bg-slate-50 whitespace-nowrap"
          >
            <Download className="h-3.5 w-3.5" />
            {session.exerciseId}.md İndir
          </button>
          <button
            type="button"
            onClick={() => window.print()}
            className="inline-flex items-center gap-1.5 bg-slate-900 px-4 py-2 text-xs font-semibold text-white transition-colors hover:bg-slate-800 whitespace-nowrap"
          >
            <Printer className="h-3.5 w-3.5" />
            Yazdır / PDF Olarak Kaydet
          </button>
        </div>
      </div>

      {/* Executive Report Header */}
      <header className="border border-slate-200 bg-white p-8">
        <div className="flex flex-wrap items-baseline justify-between gap-4 border-b border-slate-200 pb-5">
          <div>
            <p className="font-mono text-xs text-slate-500">
              ISO 22398 · ISO 22361 · FEMA HSEEP · {session.exerciseId} · STATUS:{' '}
              {report.terminationType}
            </p>
            <h1 className="mt-1.5 text-2xl font-bold text-slate-950 sm:text-3xl">
              Exercise Learning Profile ve Kapalı Döngü AAR Raporu
            </h1>
          </div>
          <div className="text-right font-mono text-xs tabular-nums text-slate-500">
            <p>{session.setup.company.companyName}</p>
            <p className="mt-0.5">
              {new Date(report.generatedAt).toLocaleString('tr-TR', {
                day: '2-digit',
                month: '2-digit',
                year: 'numeric',
                hour: '2-digit',
                minute: '2-digit',
              })}
            </p>
          </div>
        </div>

        <div className="mt-5 grid grid-cols-1 gap-4 text-xs text-slate-600 sm:grid-cols-3">
          <div>
            <span className="font-semibold text-slate-900">Senaryo:</span>{' '}
            {session.setup.scenario.title}
          </div>
          <div>
            <span className="font-semibold text-slate-900">İlerleme / Baskı:</span> Inject{' '}
            {session.currentInjectNumber} / {session.setup.targetInjectCount} ·{' '}
            {session.setup.pressureLevel}
          </div>
          <div>
            <span className="font-semibold text-slate-900">Metodoloji Notu:</span> Tek toplam skor
            üretilmez; başarı kanıt düzeyi ve kapalı döngü iyileştirme çıktısıdır.
          </div>
        </div>

        <p className="mt-5 border-t border-slate-200 pt-5 text-sm leading-relaxed text-slate-800">
          {report.executiveOverview}
        </p>
      </header>

      <div className="mt-6 space-y-6">
        {/* BLOCK 1: EXERCISE LEARNING PROFILE TABLE */}
        <section className="print-break-inside-avoid border border-slate-200 bg-white p-6 sm:p-8">
          <p className="font-mono text-xs text-slate-500">Blok 1 / 3</p>
          <h2 className="mt-1 text-xl font-bold text-slate-950">
            1. Exercise Learning Profile (Seçilen 5 Hedef Öğrenme Profili)
          </h2>

          <div className="mt-4 overflow-x-auto border border-slate-200">
            <table className="w-full border-collapse text-left text-xs">
              <thead>
                <tr className="border-b border-slate-200 bg-slate-50 font-semibold text-slate-600">
                  <th className="px-4 py-3">Seçilen Hedef</th>
                  <th className="px-3 py-3 text-right">Son Etki</th>
                  <th className="px-3 py-3">Kanıt Seviyesi</th>
                  <th className="px-3 py-3">Yorum</th>
                  <th className="px-4 py-3">Ana Kanıt</th>
                  <th className="px-4 py-3">Trade-off</th>
                  <th className="px-4 py-3">İyileştirme Alanı</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-200">
                {report.learningProfile.map((row) => {
                  const evMeta = EVIDENCE_META[row.evidenceStatus];
                  const intMeta = INTERPRETATION_META[row.interpretation];
                  return (
                    <tr key={row.objectiveId} className="align-top">
                      <td className="px-4 py-3.5">
                        <p className="font-semibold text-slate-900">{row.objectiveName}</p>
                        <p className="text-[11px] text-slate-500">{row.turkishName}</p>
                      </td>
                      <td className="px-3 py-3.5 text-right font-mono font-semibold tabular-nums text-slate-950 whitespace-nowrap">
                        {fmt(row.finalImpact)}
                      </td>
                      <td className="px-3 py-3.5 font-mono whitespace-nowrap">
                        <span className={evMeta.toneClass}>{evMeta.label}</span>
                      </td>
                      <td className="px-3 py-3.5 font-mono whitespace-nowrap">
                        <span className={intMeta.toneClass}>{intMeta.label}</span>
                      </td>
                      <td className="px-4 py-3.5 leading-relaxed text-slate-700">
                        {row.keyEvidence}
                      </td>
                      <td className="px-4 py-3.5 leading-relaxed text-amber-900">
                        {row.tradeoff}
                      </td>
                      <td className="px-4 py-3.5 leading-relaxed text-slate-800">
                        {row.improvementArea}
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>

          <div className="mt-5">
            <DivergingImpactChart
              caption="Nihai Hedef Etki Profili (-10 / +10 ve N/A) — Kanıt Düzeyinden Bağımsız Gösterim"
              items={report.learningProfile.map((row) => ({
                id: row.objectiveId,
                name: row.objectiveName,
                turkishName: row.turkishName,
                impact: row.finalImpact,
                evidenceStatus: row.evidenceStatus,
                tradeoffWith: row.tradeoff,
              }))}
            />
          </div>
        </section>

        {/* BLOCK 2: OBJECTIVE COVERAGE & MAJOR TRADE-OFFS */}
        <section className="print-break-inside-avoid border border-slate-200 bg-white p-6 sm:p-8">
          <p className="font-mono text-xs text-slate-500">Blok 2 / 3</p>
          <h2 className="mt-1 text-xl font-bold text-slate-950">
            2. Objective Coverage &amp; Major Trade-offs Özeti
          </h2>

          <div className="mt-4 grid grid-cols-1 gap-4 border-y border-slate-200 py-5 sm:grid-cols-3">
            <div>
              <p className="font-mono text-xs text-slate-500">SUFFICIENT (Yeterli Kanıt)</p>
              <p className="mt-1 font-mono text-3xl font-bold tabular-nums text-teal-800">
                {report.coverageSummary.sufficientCount} / 5
              </p>
              <p className="mt-1 text-xs text-slate-500">
                Karar kalitesini değerlendirmeye yeterli gözlem üretilen hedefler
              </p>
            </div>
            <div>
              <p className="font-mono text-xs text-slate-500">PARTIAL (Kısmi Kanıt)</p>
              <p className="mt-1 font-mono text-3xl font-bold tabular-nums text-amber-800">
                {report.coverageSummary.partialCount} / 5
              </p>
              <p className="mt-1 text-xs text-slate-500">
                Sınırlı karar baskısı altında gözlemlenen hedefler
              </p>
            </div>
            <div>
              <p className="font-mono text-xs text-slate-500">NOT_TESTED (Test Edilmedi)</p>
              <p className="mt-1 font-mono text-3xl font-bold tabular-nums text-slate-500">
                {report.coverageSummary.notTestedCount} / 5
              </p>
              <p className="mt-1 text-xs text-slate-500">
                Sonraki tatbikat tasarımına devredilecek test edilmemiş hedefler
              </p>
            </div>
          </div>

          <p className="mt-4 text-sm leading-relaxed text-slate-700">
            {report.coverageSummary.coverageNarrative}
          </p>

          {report.coverageSummary.majorTradeoffs.length > 0 && (
            <div className="mt-6">
              <h3 className="text-sm font-semibold text-slate-900">
                Tatbikat Boyunca Ortaya Çıkan Başlıca Hedef Çatışmaları (Major Trade-offs)
              </h3>
              <div className="mt-3 divide-y divide-slate-200 border border-slate-200">
                {report.coverageSummary.majorTradeoffs.map((t, idx) => (
                  <div key={`mt-${idx}`} className="grid grid-cols-1 gap-3 p-4 md:grid-cols-12">
                    <div className="md:col-span-4">
                      <p className="text-xs font-semibold text-amber-900">{t.objectivesInvolved}</p>
                    </div>
                    <div className="md:col-span-4">
                      <p className="text-xs leading-relaxed text-slate-700">{t.context}</p>
                    </div>
                    <div className="md:col-span-4">
                      <p className="text-xs leading-relaxed text-slate-600">{t.rationalDynamic}</p>
                    </div>
                  </div>
                ))}
              </div>
            </div>
          )}
        </section>

        {/* BLOCK 3: ISO 22398 CLOSED-LOOP IMPROVEMENT REPORT */}
        <section className="print-break-inside-avoid border border-slate-200 bg-white p-6 sm:p-8">
          <p className="font-mono text-xs text-slate-500">Blok 3 / 3</p>
          <h2 className="mt-1 text-xl font-bold text-slate-950">
            3. ISO 22398 Kapalı Döngü İyileştirme Raporu
          </h2>

          <div className="mt-5 grid grid-cols-1 gap-6 border-b border-slate-200 pb-6 md:grid-cols-2">
            <div>
              <h3 className="text-sm font-semibold text-teal-900">Güçlü Kurumsal Kabiliyetler</h3>
              <ul className="mt-2.5 space-y-2 text-sm leading-relaxed text-slate-700">
                {report.iso22398Report.strongCapabilities.map((item, i) => (
                  <li key={`sc-${i}`} className="flex gap-2">
                    <span className="font-mono text-teal-700">✓</span>
                    <span>{item}</span>
                  </li>
                ))}
              </ul>
            </div>

            <div>
              <h3 className="text-sm font-semibold text-rose-900">
                Sistem, Süreç ve Yönetişim Kaynaklı Kritik Boşluklar
              </h3>
              <ul className="mt-2.5 space-y-2 text-sm leading-relaxed text-slate-700">
                {report.iso22398Report.systemicGaps.map((item, i) => (
                  <li key={`sg-${i}`} className="flex gap-2">
                    <span className="font-mono text-rose-800">!</span>
                    <span>{item}</span>
                  </li>
                ))}
              </ul>
            </div>
          </div>

          <div className="mt-6">
            <h3 className="text-sm font-semibold text-slate-950">
              Kapalı Döngü İyileştirme Aksiyon Planı
            </h3>
            <div className="mt-3 overflow-x-auto border border-slate-200">
              <table className="w-full border-collapse text-left text-xs">
                <thead>
                  <tr className="border-b border-slate-200 bg-slate-50 font-semibold text-slate-600">
                    <th className="px-4 py-3">Aksiyon</th>
                    <th className="px-4 py-3">Sorumlu Birim</th>
                    <th className="px-4 py-3">Termin</th>
                    <th className="px-4 py-3">Doğrulama Yöntemi</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-200">
                  {report.iso22398Report.closedLoopActions.map((act, idx) => (
                    <tr key={`cla-${idx}`} className="align-top">
                      <td className="px-4 py-3.5 font-medium leading-relaxed text-slate-900">
                        {act.action}
                      </td>
                      <td className="px-4 py-3.5 text-slate-700 whitespace-nowrap">
                        {act.responsibleUnit}
                      </td>
                      <td className="px-4 py-3.5 font-mono tabular-nums text-slate-700 whitespace-nowrap">
                        {act.deadline}
                      </td>
                      <td className="px-4 py-3.5 leading-relaxed text-slate-700">
                        {act.verificationMethod}
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </div>
        </section>

        {/* COMPACT SIMULATION CHECKPOINT YAML BOX (No-Print) */}
        <section className="no-print border border-slate-200 bg-white p-6">
          <div className="flex flex-wrap items-center justify-between gap-3">
            <div>
              <h3 className="font-mono text-xs font-semibold text-slate-900">
                SIMULATION CHECKPOINT (YAML) — {session.exerciseId}
              </h3>
              <p className="mt-0.5 text-xs text-slate-500">
                Arşivleme ve Google Drive <span className="font-mono">KrizEgsersizleri</span> klasörü için tam durum bloğu.
              </p>
            </div>
            <div className="flex items-center gap-2">
              <button
                type="button"
                onClick={handleCopyYaml}
                className="inline-flex items-center gap-1.5 border border-slate-300 bg-white px-3.5 py-1.5 text-xs font-medium text-slate-800 hover:bg-slate-50"
              >
                {copiedYaml ? (
                  <Check className="h-3.5 w-3.5 text-teal-700" />
                ) : (
                  <Copy className="h-3.5 w-3.5" />
                )}
                {copiedYaml ? 'YAML Kopyalandı' : 'YAML Kopyala'}
              </button>
              <button
                type="button"
                onClick={() => downloadStatusPacketMarkdown(session)}
                className="inline-flex items-center gap-1.5 bg-slate-900 px-3.5 py-1.5 text-xs font-medium text-white hover:bg-slate-800"
              >
                <Download className="h-3.5 w-3.5" />
                .md İndir
              </button>
            </div>
          </div>
          <pre className="mt-3 max-h-60 overflow-auto border border-slate-200 bg-slate-950 p-4 font-mono text-xs leading-relaxed text-slate-100">
            {yamlText}
          </pre>
        </section>
      </div>
    </div>
  );
}
