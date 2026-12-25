import { useEffect, useRef, useState } from 'react';
import {
  Bot,
  CheckCircle2,
  Clock,
  Eye,
  PauseCircle,
  Send,
  ShieldCheck,
  Sparkles,
  StopCircle,
  UserCheck,
} from 'lucide-react';
import type {
  ExerciseSession,
  SubmittedDecisionPayload,
  ViewMode,
} from '../types/simulation';
import { RightStatusPanel } from './RightStatusPanel';

interface SimulationCockpitProps {
  session: ExerciseSession;
  viewMode: ViewMode;
  onChangeViewMode: (mode: ViewMode) => void;
  onSubmitDecision: (payload: SubmittedDecisionPayload) => void;
  onPauseAndSave: () => void;
  onTerminateEarly: () => void;
  isBusy: boolean;
  errorMessage: string | null;
}

export function SimulationCockpit({
  session,
  viewMode,
  onChangeViewMode,
  onSubmitDecision,
  onPauseAndSave,
  onTerminateEarly,
  isBusy,
  errorMessage,
}: SimulationCockpitProps) {
  const [selectedChoice, setSelectedChoice] = useState<
    'A' | 'B' | 'C' | 'D' | 'E' | null
  >(null);
  const [hybridSlots, setHybridSlots] = useState<('A' | 'B' | 'C')[]>([]);
  const [customText, setCustomText] = useState('');
  const [showModeratorCalibration, setShowModeratorCalibration] = useState(false);

  const inject = session.currentInject;
  const turn = session.activeTurn;

  const timeLimit = session.setup.decisionTimeLimitSeconds ?? 0;
  const isAutonomousAi = turn?.activeRole.controlMode === 'AI_AUTONOMOUS';
  const [remainingSeconds, setRemainingSeconds] = useState<number>(timeLimit);
  const timeoutFiredForTurnRef = useRef<string | null>(null);

  const turnKey =
    inject && turn
      ? `${session.exerciseId}:${session.currentInjectNumber}:${turn.turnIndex}:${turn.activeRole.id}`
      : null;

  useEffect(() => {
    setRemainingSeconds(timeLimit);
    timeoutFiredForTurnRef.current = null;
  }, [turnKey, timeLimit]);

  useEffect(() => {
    if (
      !turnKey ||
      !turn ||
      timeLimit <= 0 ||
      isAutonomousAi ||
      isBusy ||
      session.stage !== 'ACTIVE_TURN'
    ) {
      return;
    }

    const interval = window.setInterval(() => {
      setRemainingSeconds((prev) => {
        if (prev <= 1) {
          window.clearInterval(interval);
          if (timeoutFiredForTurnRef.current !== turnKey) {
            timeoutFiredForTurnRef.current = turnKey;
            setSelectedChoice(null);
            setHybridSlots([]);
            setCustomText('');
            onSubmitDecision({
              choiceType: 'OPTION_D_NO_DECISION',
              selectedSlots: [],
              customText: '',
              summaryText: `Seçenek D — Cevap Verilemiyor (${turn.activeRole.title} için tanımlanan ${timeLimit} sn karar süresi doldu, sonraki aşamaya geçildi).`,
              timedOut: true,
              actorMode: 'HUMAN',
            });
          }
          return 0;
        }
        return prev - 1;
      });
    }, 1000);

    return () => window.clearInterval(interval);
  }, [turnKey, turn, timeLimit, isAutonomousAi, isBusy, session.stage, onSubmitDecision]);

  if (!inject || !turn) {
    return null;
  }

  const formatTimer = (secs: number): string => {
    const m = Math.floor(secs / 60);
    const s = secs % 60;
    return `${String(m).padStart(2, '0')}:${String(s).padStart(2, '0')}`;
  };

  const toggleHybridSlot = (slot: 'A' | 'B' | 'C') => {
    setHybridSlots((prev) =>
      prev.includes(slot) ? prev.filter((s) => s !== slot) : [...prev, slot]
    );
  };

  const canSubmit = (): boolean => {
    if (isBusy || !selectedChoice) return false;
    if (selectedChoice === 'E') {
      return hybridSlots.length >= 2 || customText.trim().length >= 8;
    }
    return true;
  };

  const handleConfirmDecision = () => {
    if (!canSubmit() || !selectedChoice) return;

    let payload: SubmittedDecisionPayload;

    if (selectedChoice === 'A' || selectedChoice === 'B' || selectedChoice === 'C') {
      const chosenOpt = turn.options.find((o) => o.slot === selectedChoice);
      payload = {
        choiceType:
          selectedChoice === 'A'
            ? 'OPTION_A'
            : selectedChoice === 'B'
            ? 'OPTION_B'
            : 'OPTION_C',
        selectedSlots: [selectedChoice],
        customText: '',
        summaryText: chosenOpt
          ? `Seçenek ${selectedChoice} — ${chosenOpt.title}: ${chosenOpt.actionText}`
          : `Seçenek ${selectedChoice}`,
      };
    } else if (selectedChoice === 'D') {
      payload = {
        choiceType: 'OPTION_D_NO_DECISION',
        selectedSlots: [],
        customText: customText.trim(),
        summaryText: customText.trim()
          ? `Seçenek D (Cevap Verilemiyor / Karar Alınamıyor): ${customText.trim()}`
          : 'Seçenek D — Cevap Verilemiyor / Karar Alınamıyor (ulaşılamama veya veri yetersizliği nedeniyle bu turda karar üretilemedi).',
      };
    } else {
      const combinedTitles = hybridSlots
        .map((s) => {
          const found = turn.options.find((o) => o.slot === s);
          return found ? `Seçenek ${s} (${found.title})` : `Seçenek ${s}`;
        })
        .join(' + ');

      const summaryParts: string[] = [];
      if (combinedTitles) summaryParts.push(`Hibrit Kombinasyon: ${combinedTitles}`);
      if (customText.trim()) summaryParts.push(`Özel Karar: ${customText.trim()}`);

      payload = {
        choiceType: 'OPTION_E_HYBRID',
        selectedSlots: hybridSlots,
        customText: customText.trim(),
        summaryText: `Seçenek E — ${summaryParts.join(' | ')}`,
      };
    }

    setSelectedChoice(null);
    setHybridSlots([]);
    setCustomText('');
    onSubmitDecision(payload);
  };

  const plannedRoles = inject.plannedRoleIds
    .map((id) => session.setup.participants.find((p) => p.id === id))
    .filter((r): r is NonNullable<typeof r> => Boolean(r));

  return (
    <div className="mx-auto max-w-[1440px] px-4 py-6 sm:px-6">
      {/* Top Session Control Strip */}
      <div className="flex flex-wrap items-center justify-between gap-4 border border-slate-200 bg-white px-5 py-3.5">
        <div className="flex flex-wrap items-center gap-x-4 gap-y-1 text-xs">
          <span className="font-mono font-semibold text-slate-950">{session.exerciseId}</span>
          <span className="text-slate-300">/</span>
          <span className="font-mono font-semibold tabular-nums text-slate-900">
            Inject {session.currentInjectNumber} / {session.setup.targetInjectCount}
          </span>
          <span className="text-slate-300">·</span>
          <span className="text-slate-600">
            Baskı: <strong className="font-semibold text-slate-900">{session.setup.pressureLevel}</strong>
          </span>
          <span className="text-slate-300">·</span>
          <span className="truncate max-w-xs text-slate-600">
            {session.setup.company.companyName}
          </span>
        </div>

        <div className="flex flex-wrap items-center gap-2.5">
          {/* Participant vs Moderator Segmented Switch */}
          <div
            className="inline-flex border border-slate-200 bg-slate-100 p-0.5"
            role="group"
            aria-label="Görünüm modu"
          >
            <button
              type="button"
              onClick={() => onChangeViewMode('PARTICIPANT')}
              className={`px-3 py-1.5 text-xs font-medium transition-colors whitespace-nowrap ${
                viewMode === 'PARTICIPANT'
                  ? 'bg-white text-slate-950 shadow-xs'
                  : 'text-slate-600 hover:text-slate-900'
              }`}
            >
              Katılımcı Görünümü
            </button>
            <button
              type="button"
              onClick={() => onChangeViewMode('MODERATOR')}
              className={`px-3 py-1.5 text-xs font-medium transition-colors whitespace-nowrap ${
                viewMode === 'MODERATOR'
                  ? 'bg-slate-900 text-white'
                  : 'text-slate-600 hover:text-slate-900'
              }`}
            >
              Moderatör Görünümü
            </button>
          </div>

          <button
            type="button"
            disabled={isBusy}
            onClick={onPauseAndSave}
            className="inline-flex items-center gap-1.5 border border-slate-300 bg-white px-3.5 py-1.5 text-xs font-medium text-slate-800 transition-colors hover:bg-slate-50 whitespace-nowrap disabled:opacity-50"
          >
            <PauseCircle className="h-3.5 w-3.5" />
            Durdur &amp; Kaydet (PAUSED)
          </button>

          <button
            type="button"
            disabled={isBusy}
            onClick={onTerminateEarly}
            className="inline-flex items-center gap-1.5 border border-rose-300 bg-white px-3.5 py-1.5 text-xs font-medium text-rose-900 transition-colors hover:bg-rose-50 whitespace-nowrap disabled:opacity-50"
          >
            <StopCircle className="h-3.5 w-3.5" />
            Erken Sonlandır (TERMINATED)
          </button>
        </div>
      </div>

      {errorMessage && (
        <div className="mt-4 border border-rose-200 bg-rose-50 px-5 py-3.5 text-sm text-rose-900">
          {errorMessage}
        </div>
      )}

      {/* Main 2-Column Executive Layout */}
      <div className="mt-6 grid grid-cols-1 gap-6 lg:grid-cols-12 lg:items-start">
        {/* LEFT / MAIN: Inject Narrative + Single Participant Turn */}
        <div className="space-y-6 lg:col-span-8">
          {/* Inject Event Brief */}
          <section className="border border-slate-200 bg-white p-6">
            <div className="flex flex-wrap items-baseline justify-between gap-2 border-b border-slate-200 pb-4">
              <div>
                <p className="font-mono text-xs text-slate-500">
                  {session.exerciseId} · Inject {inject.injectNumber} · {inject.timestampLabel}
                </p>
                <h2 className="mt-1 text-xl font-bold text-slate-950">{inject.title}</h2>
              </div>
              <span className="text-xs font-medium text-slate-600">{inject.pressureNote}</span>
            </div>

            <p className="mt-4 whitespace-pre-line text-[15px] leading-relaxed text-slate-800">
              {inject.narrative}
            </p>

            {inject.newParameters.length > 0 && (
              <div className="mt-5 border-t border-slate-100 pt-4">
                <p className="text-xs font-semibold text-slate-700">Yeni Kriz Parametreleri</p>
                <ul className="mt-2 grid grid-cols-1 gap-2 sm:grid-cols-2">
                  {inject.newParameters.map((param, idx) => (
                    <li
                      key={`np-${idx}`}
                      className="flex gap-2 text-xs leading-relaxed text-slate-700"
                    >
                      <span className="font-mono text-slate-400">{idx + 1}.</span>
                      <span>{param}</span>
                    </li>
                  ))}
                </ul>
              </div>
            )}

            {/* Consistency Auditor & Adaptive Inject Justification (Moderator View Only) */}
            {viewMode === 'MODERATOR' && (
              <div className="mt-5 border-t border-slate-200 bg-slate-50 p-4 text-xs">
                <div className="flex items-center gap-2 font-semibold text-slate-900">
                  <ShieldCheck className="h-4 w-4 text-teal-700" />
                  <span>Consistency Auditor ve Adaptive Inject Doğrulaması (Moderatör)</span>
                </div>
                <p className="mt-1.5 text-slate-600">
                  <strong className="text-slate-800">Adaptive Inject Gerekçesi:</strong>{' '}
                  {inject.adaptiveJustification}
                </p>
                <div className="mt-3 grid grid-cols-1 gap-2.5 md:grid-cols-3">
                  <div>
                    <p className="font-mono text-[11px] font-semibold text-slate-900">
                      Senaryo Sadakati:{' '}
                      {inject.consistencyAudit.scenarioFidelity.passed ? 'DOĞRULANDI' : 'UYARI'}
                    </p>
                    <p className="mt-0.5 text-[11px] text-slate-600">
                      {inject.consistencyAudit.scenarioFidelity.note}
                    </p>
                  </div>
                  <div>
                    <p className="font-mono text-[11px] font-semibold text-slate-900">
                      Rol / Yetki Uyumu:{' '}
                      {inject.consistencyAudit.roleAuthorityAlignment.passed ? 'DOĞRULANDI' : 'UYARI'}
                    </p>
                    <p className="mt-0.5 text-[11px] text-slate-600">
                      {inject.consistencyAudit.roleAuthorityAlignment.note}
                    </p>
                  </div>
                  <div>
                    <p className="font-mono text-[11px] font-semibold text-slate-900">
                      Kronoloji &amp; Sızıntı:{' '}
                      {inject.consistencyAudit.chronologyAndLeakCheck.passed ? 'TEMİZ' : 'UYARI'}
                    </p>
                    <p className="mt-0.5 text-[11px] text-slate-600">
                      {inject.consistencyAudit.chronologyAndLeakCheck.note}
                    </p>
                  </div>
                </div>

                {turn.agentTrace && turn.agentTrace.length > 0 && (
                  <div className="mt-3 border-t border-slate-200 pt-3">
                    <p className="font-mono text-[11px] font-semibold text-slate-900">
                      Multi-Agent Orkestrasyon İzi (Bu Tur):
                    </p>
                    <div className="mt-1.5 flex flex-wrap gap-2">
                      {turn.agentTrace.map((trace, i) => (
                        <span
                          key={`trace-${i}`}
                          className="border border-slate-200 bg-white px-2.5 py-1 text-[11px] text-slate-700"
                          title={trace.summary}
                        >
                          <strong className="text-slate-900">{trace.agentName}</strong> ·{' '}
                          <span className="font-mono text-slate-500">{trace.durationMs}ms</span>
                        </span>
                      ))}
                    </div>
                  </div>
                )}
              </div>
            )}
          </section>

          {/* Previous Turn Neutral Consequence Notice (No scores shown!) */}
          {session.lastTurnNeutralNote && (
            <div className="border border-slate-200 bg-slate-100/70 px-5 py-4">
              <p className="text-xs font-semibold text-slate-800">
                Önceki Tur Sonrası Güncel Durum (World State Güncellemesi)
              </p>
              <p className="mt-1 text-sm leading-relaxed text-slate-700">
                {session.lastTurnNeutralNote}
              </p>
              <p className="mt-1.5 text-[11px] text-slate-500">
                Not: Tekil katılımcı kararları için ara puanlama yapılmaz; 5 hedefin değerlendirmesi tüm ilgili roller tamamlandığında Inject Kapanışında hesaplanır.
              </p>
            </div>
          )}

          {/* Active Single Participant Turn Workspace */}
          <section className="border border-slate-200 bg-white p-6">
            {/* Role Sequence Strip */}
            <div className="flex flex-wrap items-center gap-x-3 gap-y-2 border-b border-slate-200 pb-4 text-xs">
              <span className="font-semibold text-slate-500">Inject {inject.injectNumber} Rol Sırası:</span>
              {plannedRoles.map((role, idx) => {
                const isCompleted = inject.completedRoleIds.includes(role.id);
                const isActive = role.id === turn.activeRole.id;
                return (
                  <span key={role.id} className="inline-flex items-center gap-1.5">
                    {idx > 0 && <span className="text-slate-300">→</span>}
                    <span
                      className={
                        isActive
                          ? 'font-semibold text-slate-950 underline decoration-slate-900 underline-offset-4'
                          : isCompleted
                          ? 'text-teal-800 line-through decoration-teal-700/50'
                          : 'text-slate-400'
                      }
                    >
                      {role.title}
                    </span>
                  </span>
                );
              })}
            </div>

            {/* Active Role Focus Header */}
            <div className="mt-5 flex flex-wrap items-start justify-between gap-4">
              <div>
                <div className="flex flex-wrap items-center gap-2 text-xs font-medium text-slate-500">
                  <UserCheck className="h-4 w-4 text-slate-900" />
                  <span>Söz Hakkı — Aktif Tek Katılımcı (Role Router)</span>
                  {isAutonomousAi && (
                    <span className="inline-flex items-center gap-1 border border-slate-900 bg-slate-900 px-2 py-0.5 text-[11px] font-semibold text-white">
                      <Bot className="h-3 w-3" />
                      AI Otonom Ajan
                    </span>
                  )}
                </div>
                <h3 className="mt-1 text-2xl font-bold text-slate-950">
                  {turn.activeRole.title}
                </h3>
                <p className="mt-0.5 text-xs text-slate-600">
                  {turn.activeRole.department} · Yetki Kapsamı: {turn.activeRole.authorityScope}
                </p>
              </div>

              <div className="flex flex-wrap items-center gap-2.5">
                {timeLimit > 0 && !isAutonomousAi && (
                  <div
                    className={`inline-flex items-center gap-2 border px-3 py-1.5 font-mono text-xs font-semibold tabular-nums ${
                      remainingSeconds <= 10
                        ? 'border-rose-300 bg-rose-50 text-rose-900'
                        : remainingSeconds <= 20
                        ? 'border-amber-300 bg-amber-50 text-amber-900'
                        : 'border-slate-300 bg-slate-50 text-slate-900'
                    }`}
                  >
                    <Clock className="h-3.5 w-3.5" />
                    <span>Kalan Süre: {formatTimer(remainingSeconds)}</span>
                  </div>
                )}

                {viewMode === 'MODERATOR' && (
                  <button
                    type="button"
                    onClick={() => setShowModeratorCalibration((v) => !v)}
                    className="inline-flex items-center gap-1.5 border border-slate-300 bg-slate-50 px-3 py-1.5 text-xs font-medium text-slate-800 hover:bg-slate-100 whitespace-nowrap"
                  >
                    <Eye className="h-3.5 w-3.5" />
                    {showModeratorCalibration
                      ? 'Gizli Kalibrasyonu Kapat'
                      : 'Moderatör Kalibrasyonunu Gör'}
                  </button>
                )}
              </div>
            </div>

            <p className="mt-3 text-xs leading-relaxed text-slate-600">
              <strong className="text-slate-800">Yönlendirme Gerekçesi:</strong> {turn.routingReason}
            </p>

            {/* Role Decision Context Summary */}
            <div className="mt-5 grid grid-cols-1 gap-4 border-y border-slate-200 py-4 md:grid-cols-3">
              <div>
                <p className="text-xs font-semibold text-slate-900">Bilinenler</p>
                <ul className="mt-1.5 space-y-1 text-xs leading-relaxed text-slate-600">
                  {turn.contextKnowns.map((item, i) => (
                    <li key={`ck-${i}`}>· {item}</li>
                  ))}
                </ul>
              </div>
              <div>
                <p className="text-xs font-semibold text-slate-900">Doğrulanmamış Bulgular</p>
                <ul className="mt-1.5 space-y-1 text-xs leading-relaxed text-slate-600">
                  {turn.contextUnverified.map((item, i) => (
                    <li key={`cu-${i}`}>· {item}</li>
                  ))}
                </ul>
              </div>
              <div>
                <p className="text-xs font-semibold text-slate-900">Öncelikli Açık Problemler</p>
                <ul className="mt-1.5 space-y-1 text-xs leading-relaxed text-slate-800">
                  {turn.contextOpenProblems.map((item, i) => (
                    <li key={`co-${i}`}>· {item}</li>
                  ))}
                </ul>
              </div>
            </div>

            {/* AI Advisor Agents Consultation Panel */}
            {turn.advisorBriefs && turn.advisorBriefs.length > 0 && (
              <div className="mt-5 border border-teal-200 bg-teal-50/40 p-4">
                <div className="flex items-center gap-2 text-xs font-semibold text-teal-950">
                  <Sparkles className="h-4 w-4 text-teal-700" />
                  <span>Kriz Masası İstişaresi — AI Danışman Görüşleri</span>
                </div>
                <div className="mt-3 grid grid-cols-1 gap-3 md:grid-cols-3">
                  {turn.advisorBriefs.map((adv) => (
                    <div
                      key={adv.roleId}
                      className="border border-teal-200/80 bg-white p-3 text-xs"
                    >
                      <p className="font-semibold text-slate-900">{adv.roleTitle}</p>
                      <p className="text-[11px] text-slate-500">{adv.stance}</p>
                      <p className="mt-2 leading-relaxed text-slate-700">
                        {adv.recommendation}
                      </p>
                      <p className="mt-1.5 text-[11px] font-medium text-amber-900">
                        Risk: {adv.riskAlert}
                      </p>
                    </div>
                  ))}
                </div>
              </div>
            )}

            {/* 5-Option Neutral Decision Area (A, B, C Fisher-Yates Shuffled + D + E) */}
            <div className="mt-6 space-y-3">
              <div className="flex items-baseline justify-between">
                <h4 className="text-sm font-semibold text-slate-950">
                  Karar Seçenekleri ({turn.activeRole.title})
                </h4>
                <span className="text-xs text-slate-500">
                  Tek bir karar seçin veya Seçenek E ile hibrit/özel karar oluşturun
                </span>
              </div>

              {/* Options A, B, C — STRICTLY IDENTICAL NEUTRAL STYLING (ZERO ALIGNMENT HINTS) */}
              {turn.options.map((opt) => {
                const isSelected = selectedChoice === opt.slot;
                return (
                  <button
                    key={opt.optionId + opt.slot}
                    type="button"
                    onClick={() => setSelectedChoice(opt.slot)}
                    className={`block w-full border p-4 text-left transition-colors ${
                      isSelected
                        ? 'border-slate-950 bg-slate-900 text-white'
                        : 'border-slate-200 bg-white text-slate-900 hover:border-slate-400 hover:bg-slate-50/50'
                    }`}
                  >
                    <div className="flex items-start justify-between gap-3">
                      <div className="min-w-0">
                        <p className="text-sm font-semibold">
                          <span className="mr-2 font-mono">Seçenek {opt.slot}:</span>
                          {opt.title}
                        </p>
                        <p
                          className={`mt-1.5 text-sm leading-relaxed ${
                            isSelected ? 'text-slate-200' : 'text-slate-600'
                          }`}
                        >
                          {opt.actionText}
                        </p>
                      </div>
                      {isSelected && <CheckCircle2 className="mt-0.5 h-5 w-5 shrink-0 text-white" />}
                    </div>

                    {/* Hidden Calibration ONLY visible when Moderator explicitly toggles it */}
                    {viewMode === 'MODERATOR' && showModeratorCalibration && (
                      <div
                        className={`mt-3 border-t pt-2.5 font-mono text-[11px] ${
                          isSelected
                            ? 'border-slate-700 text-slate-300'
                            : 'border-slate-200 text-slate-500'
                        }`}
                      >
                        [Moderatör Gizli Kalibrasyon: {opt.hiddenAlignmentTier}] — {opt.hiddenRationale}
                      </div>
                    )}
                  </button>
                );
              })}

              {/* Option D: No Decision / Unreachable (Non-punitive) */}
              <div
                className={`border transition-colors ${
                  selectedChoice === 'D'
                    ? 'border-slate-950 bg-slate-50'
                    : 'border-slate-200 bg-white hover:border-slate-400'
                }`}
              >
                <button
                  type="button"
                  onClick={() => setSelectedChoice('D')}
                  className="flex w-full items-start justify-between gap-3 p-4 text-left"
                >
                  <div>
                    <p className="text-sm font-semibold text-slate-900">
                      <span className="mr-2 font-mono">Seçenek D:</span>
                      Cevap Verilemiyor / Karar Alınamıyor
                    </p>
                    <p className="mt-1 text-xs leading-relaxed text-slate-600">
                      Katılımcıya ulaşılamaması, karar için yeterli doğrulanmış veri olmaması veya bu turda aksiyon üretilememesi durumu. Cezalandırılmaz; doğal eylemsizlik etkisi olarak <span className="font-mono">World State</span> içine işlenir.
                    </p>
                  </div>
                  {selectedChoice === 'D' && (
                    <CheckCircle2 className="mt-0.5 h-5 w-5 shrink-0 text-slate-900" />
                  )}
                </button>
                {selectedChoice === 'D' && (
                  <div className="border-t border-slate-200 px-4 pb-4 pt-3">
                    <label className="block text-xs font-medium text-slate-700">
                      Gerekçe / Durum Notu (İsteğe Bağlı)
                    </label>
                    <input
                      type="text"
                      value={customText}
                      onChange={(e) => setCustomText(e.target.value)}
                      placeholder="Örn: Saha raporu gelmeden bağlayıcı karar alınamıyor..."
                      className="mt-1.5 w-full border border-slate-300 bg-white px-3 py-2 text-sm text-slate-900 focus:border-slate-900 focus:outline-none"
                    />
                  </div>
                )}
              </div>

              {/* Option E: Free-text / Hybrid Combination */}
              <div
                className={`border transition-colors ${
                  selectedChoice === 'E'
                    ? 'border-slate-950 bg-slate-50'
                    : 'border-slate-200 bg-white hover:border-slate-400'
                }`}
              >
                <button
                  type="button"
                  onClick={() => setSelectedChoice('E')}
                  className="flex w-full items-start justify-between gap-3 p-4 text-left"
                >
                  <div>
                    <p className="text-sm font-semibold text-slate-900">
                      <span className="mr-2 font-mono">Seçenek E:</span>
                      Serbest Yanıt / Hibrit Kombinasyon
                    </p>
                    <p className="mt-1 text-xs leading-relaxed text-slate-600">
                      Kendi özel yürütme kararınızı yazın ve/veya A, B, C seçeneklerinden birden fazlasını birleştirin. Çoklu aksiyonların kaynak, kapasite, bütçe (Authority Guard) ve çelişkili sinyal etkileri doğal sonuç olarak işlenir.
                    </p>
                  </div>
                  {selectedChoice === 'E' && (
                    <CheckCircle2 className="mt-0.5 h-5 w-5 shrink-0 text-slate-900" />
                  )}
                </button>

                {selectedChoice === 'E' && (
                  <div className="space-y-4 border-t border-slate-200 px-4 pb-4 pt-3">
                    <div>
                      <p className="text-xs font-medium text-slate-700">
                        Hibrit Kombinasyon İçin A / B / C Seçeneklerini Birleştir (İsteğe Bağlı)
                      </p>
                      <div className="mt-2 flex flex-wrap gap-2">
                        {(['A', 'B', 'C'] as const).map((slot) => {
                          const active = hybridSlots.includes(slot);
                          return (
                            <button
                              key={slot}
                              type="button"
                              onClick={() => toggleHybridSlot(slot)}
                              className={`border px-3.5 py-1.5 font-mono text-xs font-semibold transition-colors ${
                                active
                                  ? 'border-slate-900 bg-slate-900 text-white'
                                  : 'border-slate-300 bg-white text-slate-700 hover:border-slate-500'
                              }`}
                            >
                              {active ? `✓ Seçenek ${slot}` : `+ Seçenek ${slot}`}
                            </button>
                          );
                        })}
                      </div>
                    </div>

                    <div>
                      <label className="block text-xs font-medium text-slate-700">
                        Özel Karar / Uygulama Talimatı
                      </label>
                      <textarea
                        rows={3}
                        value={customText}
                        onChange={(e) => setCustomText(e.target.value)}
                        placeholder="Katılımcının bu turdaki özel kararını, zamanlamasını ve sorumlu ekibini yazın..."
                        className="mt-1.5 w-full border border-slate-300 bg-white p-3 text-sm text-slate-900 focus:border-slate-900 focus:outline-none"
                      />
                    </div>
                  </div>
                )}
              </div>
            </div>

            {/* Submit Bar */}
            <div className="mt-6 flex flex-wrap items-center justify-between gap-4 border-t border-slate-200 pt-5">
              <p className="text-xs text-slate-500">
                Karar gönderildiğinde önce <span className="font-mono">Authority Guard</span> yetki denetimi yapılır, ardından yalnızca <span className="font-mono">World State</span> güncellenir.
              </p>
              <button
                type="button"
                disabled={!canSubmit()}
                onClick={handleConfirmDecision}
                className="inline-flex items-center gap-2 bg-slate-900 px-6 py-2.5 text-sm font-semibold text-white transition-colors hover:bg-slate-800 disabled:cursor-not-allowed disabled:opacity-45 whitespace-nowrap"
              >
                <Send className="h-4 w-4" />
                Kararı Gönder ({turn.activeRole.title})
              </button>
            </div>
          </section>
        </div>

        {/* RIGHT: Live Epistemic World State, Locked Objectives, Decision Log */}
        <div className="lg:col-span-4 lg:sticky lg:top-6">
          <RightStatusPanel
            worldState={session.worldState}
            lockedObjectives={session.lockedObjectives}
            decisionLog={session.decisionLog}
            viewMode={viewMode}
            stage={session.stage}
            currentInjectNumber={session.currentInjectNumber}
          />
        </div>
      </div>
    </div>
  );
}
