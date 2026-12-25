import { useCallback, useEffect, useRef, useState } from 'react';
import type { User } from 'firebase/auth';
import { AARReportView } from './components/AARReportView';
import { AuthorityGuardModal } from './components/AuthorityGuardModal';
import { CheckpointExportModal } from './components/CheckpointExportModal';
import { DriveSaveConfirmModal } from './components/DriveSaveConfirmModal';
import { ExerciseCenter } from './components/ExerciseCenter';
import { InjectClosureView } from './components/InjectClosureView';
import { LoadingOverlay } from './components/LoadingOverlay';
import { ResumeModal } from './components/ResumeModal';
import { SetupWizard } from './components/SetupWizard';
import { SimulationCockpit } from './components/SimulationCockpit';
import { STANDARD_OBJECTIVES } from './data/catalog';
import {
  clearDriveAccessToken,
  getDriveAccessToken,
  initGoogleAuth,
  signInWithGoogleDrive,
  signOutGoogleDrive,
} from './services/googleAuth';
import {
  executeDriveSave,
  listDriveExercises,
  loadExerciseFromDriveFile,
  prepareDriveSavePlan,
  type DriveExerciseFile,
  type DriveSavePlan,
  type DriveSaveResult,
} from './services/googleDrive';
import {
  apiAiRoleDecide,
  apiCloseInject,
  apiGenerateAAR,
  apiNextInject,
  apiProcessDecision,
  apiResolveAuthority,
  apiStartExercise,
} from './services/simApi';
import type {
  ActiveTurnState,
  AuthorityBreachState,
  DecisionLogEntry,
  ExerciseSession,
  ExerciseSetup,
  LockedObjectiveState,
  ParticipantRole,
  SubmittedDecisionPayload,
  ViewMode,
} from './types/simulation';
import { shuffleOptionsIntoSlots } from './utils/shuffle';
import {
  deleteExerciseSession,
  generateExerciseId,
  loadAllExerciseSessions,
  saveExerciseSession,
} from './utils/storage';

type AppScreen = 'CENTER' | 'SETUP' | 'SESSION';

interface LoadingState {
  visible: boolean;
  title: string;
  steps: string[];
  activeStepIndex: number;
}

const IDLE_LOADING: LoadingState = {
  visible: false,
  title: '',
  steps: [],
  activeStepIndex: 0,
};

export default function App() {
  const [screen, setScreen] = useState<AppScreen>('CENTER');
  const [sessions, setSessions] = useState<ExerciseSession[]>(() => loadAllExerciseSessions());
  const [activeSession, setActiveSession] = useState<ExerciseSession | null>(null);
  const [viewMode, setViewMode] = useState<ViewMode>('PARTICIPANT');

  const [resumeModalOpen, setResumeModalOpen] = useState(false);
  const [exportModalOpen, setExportModalOpen] = useState(false);
  const [exportModalHeading, setExportModalHeading] = useState('Durum Paketi Kaydedildi');
  const [terminateConfirmOpen, setTerminateConfirmOpen] = useState(false);

  const [loading, setLoading] = useState<LoadingState>(IDLE_LOADING);
  const [errorMessage, setErrorMessage] = useState<string | null>(null);

  // Google Drive OAuth & Sync State (token kept strictly in memory in googleAuth.ts)
  const [driveUser, setDriveUser] = useState<User | null>(null);
  const [driveConnected, setDriveConnected] = useState(false);
  const [driveAuthLoading, setDriveAuthLoading] = useState(false);
  const [driveAuthError, setDriveAuthError] = useState<string | null>(null);
  const [driveFiles, setDriveFiles] = useState<DriveExerciseFile[]>([]);
  const [driveFolderExists, setDriveFolderExists] = useState(false);
  const [driveFilesLoading, setDriveFilesLoading] = useState(false);
  const [loadingDriveFileId, setLoadingDriveFileId] = useState<string | null>(null);

  // Explicit Confirmation Modal state for Google Drive writes/updates
  const [driveSaveModalOpen, setDriveSaveModalOpen] = useState(false);
  const [driveSaveTarget, setDriveSaveTarget] = useState<ExerciseSession | null>(null);
  const [driveSavePlan, setDriveSavePlan] = useState<DriveSavePlan | null>(null);
  const [driveSavePlanLoading, setDriveSavePlanLoading] = useState(false);
  const [driveSaving, setDriveSaving] = useState(false);
  const [driveSaveResult, setDriveSaveResult] = useState<DriveSaveResult | null>(null);
  const [driveSaveError, setDriveSaveError] = useState<string | null>(null);

  const refreshDriveFiles = useCallback(async (searchQuery?: string, tokenOverride?: string) => {
    const token = tokenOverride ?? getDriveAccessToken();
    if (!token) return;
    setDriveFilesLoading(true);
    setDriveAuthError(null);
    try {
      const res = await listDriveExercises(token, searchQuery);
      setDriveFolderExists(Boolean(res.folderId));
      setDriveFiles(res.files);
    } catch (err) {
      const msg = err instanceof Error ? err.message : 'Google Drive listesi alınamadı.';
      if (msg.startsWith('AUTH_EXPIRED')) {
        clearDriveAccessToken();
        setDriveConnected(false);
      }
      setDriveAuthError(msg.replace(/^AUTH_EXPIRED:\s*/, ''));
    } finally {
      setDriveFilesLoading(false);
    }
  }, []);

  useEffect(() => {
    const unsubscribe = initGoogleAuth(
      (user, token) => {
        setDriveUser(user);
        setDriveConnected(true);
        void refreshDriveFiles('', token);
      },
      (user) => {
        setDriveUser(user);
        setDriveConnected(false);
      }
    );
    return () => unsubscribe();
  }, [refreshDriveFiles]);

  // Smoothly advance loading stage labels while the Gemini engine processes
  useEffect(() => {
    if (!loading.visible || loading.steps.length <= 1) return;
    const timer = window.setInterval(() => {
      setLoading((prev) => {
        if (!prev.visible) return prev;
        const nextIdx = Math.min(prev.activeStepIndex + 1, prev.steps.length - 1);
        return { ...prev, activeStepIndex: nextIdx };
      });
    }, 1800);
    return () => window.clearInterval(timer);
  }, [loading.visible, loading.steps.length]);

  const persistSession = (session: ExerciseSession) => {
    saveExerciseSession(session);
    setActiveSession(session);
    setSessions(loadAllExerciseSessions());
  };

  const handleConnectDrive = async (): Promise<string | null> => {
    setDriveAuthLoading(true);
    setDriveAuthError(null);
    try {
      const { user, accessToken } = await signInWithGoogleDrive();
      setDriveUser(user);
      setDriveConnected(true);
      await refreshDriveFiles('', accessToken);
      return accessToken;
    } catch (err) {
      setDriveAuthError(err instanceof Error ? err.message : 'Google Drive bağlantısı kurulamadı.');
      return null;
    } finally {
      setDriveAuthLoading(false);
    }
  };

  const handleDisconnectDrive = async () => {
    await signOutGoogleDrive();
    setDriveUser(null);
    setDriveConnected(false);
    setDriveFiles([]);
    setDriveFolderExists(false);
    setDriveAuthError(null);
  };

  const handleResumeFromDriveFile = async (file: DriveExerciseFile) => {
    const token = getDriveAccessToken();
    if (!token) {
      setDriveConnected(false);
      setDriveAuthError('Devam etmek için lütfen Google Drive oturumunuzu yenileyin.');
      return;
    }
    setLoadingDriveFileId(file.id);
    setDriveAuthError(null);
    try {
      const restored = await loadExerciseFromDriveFile(token, file);
      persistSession(restored);
      setResumeModalOpen(false);
      setErrorMessage(null);
      setScreen('SESSION');
    } catch (err) {
      const msg = err instanceof Error ? err.message : 'Drive dosyasından egzersiz yüklenemedi.';
      if (msg.startsWith('AUTH_EXPIRED')) {
        clearDriveAccessToken();
        setDriveConnected(false);
      }
      setDriveAuthError(msg.replace(/^AUTH_EXPIRED:\s*/, ''));
    } finally {
      setLoadingDriveFileId(null);
    }
  };

  /**
   * Opens the explicit confirmation modal before any Google Drive write/update.
   * Performs only read-only folder/file inspection first.
   */
  const handleRequestDriveSave = async (targetSession: ExerciseSession) => {
    let token = getDriveAccessToken();
    if (!token) {
      token = await handleConnectDrive();
      if (!token) return;
    }

    setDriveSaveTarget(targetSession);
    setDriveSavePlan(null);
    setDriveSaveResult(null);
    setDriveSaveError(null);
    setDriveSaveModalOpen(true);
    setDriveSavePlanLoading(true);

    try {
      const plan = await prepareDriveSavePlan(token, targetSession.exerciseId);
      setDriveSavePlan(plan);
    } catch (err) {
      const msg = err instanceof Error ? err.message : 'Google Drive klasörü kontrol edilemedi.';
      if (msg.startsWith('AUTH_EXPIRED')) {
        clearDriveAccessToken();
        setDriveConnected(false);
      }
      setDriveSaveError(msg.replace(/^AUTH_EXPIRED:\s*/, ''));
    } finally {
      setDriveSavePlanLoading(false);
    }
  };

  const handleConfirmDriveSave = async (
    strategy: 'CREATE_NEW' | 'UPDATE_EXISTING' | 'NEW_VERSION'
  ) => {
    const token = getDriveAccessToken();
    if (!token || !driveSaveTarget || !driveSavePlan) {
      setDriveSaveError('Google Drive oturumu bulunamadı. Lütfen yeniden bağlanın.');
      return;
    }

    setDriveSaving(true);
    setDriveSaveError(null);
    try {
      const saved = await executeDriveSave(token, driveSaveTarget, driveSavePlan, strategy);
      setDriveSaveResult(saved);
      void refreshDriveFiles('', token);
    } catch (err) {
      const msg = err instanceof Error ? err.message : 'Google Drive kaydı tamamlanamadı.';
      if (msg.startsWith('AUTH_EXPIRED')) {
        clearDriveAccessToken();
        setDriveConnected(false);
      }
      setDriveSaveError(msg.replace(/^AUTH_EXPIRED:\s*/, ''));
    } finally {
      setDriveSaving(false);
    }
  };

  const resolveRoleById = (
    participants: ParticipantRole[],
    roleId: string,
    fallbackIndex = 0
  ): ParticipantRole => {
    return participants.find((p) => p.id === roleId) || participants[fallbackIndex] || participants[0];
  };

  const handleCompleteSetup = async (setup: ExerciseSetup) => {
    setErrorMessage(null);
    setLoading({
      visible: true,
      title: 'Egzersiz Başlatılıyor ve Inject 1 Hazırlanıyor',
      steps: [
        'Scenario Director tekil EXERCISE_ID üretiyor ve 5 hedefi kilitliyor...',
        'World State çift katmanlı epistemik hafızası oluşturuluyor...',
        'Adaptive Inject ve Consistency Auditor ilk gelişmeyi doğruluyor...',
        'Role Router ilk katılımcıyı seçiyor ve seçenekler rastgele dağıtılıyor...',
      ],
      activeStepIndex: 0,
    });

    try {
      const exerciseId = generateExerciseId();
      const lockedObjectives: LockedObjectiveState[] = setup.selectedObjectiveIds.map((id) => {
        const meta = STANDARD_OBJECTIVES.find((o) => o.id === id)!;
        return {
          id: meta.id,
          name: meta.name,
          turkishName: meta.turkishName,
          locked: true,
          evidence_status: 'NOT_TESTED',
          current_impact: null,
          decision_delta: null,
          new_impact: null,
          interpretation: 'INSUFFICIENT_EVIDENCE',
          evidence: '',
          tradeoff_with: null,
        };
      });

      const started = await apiStartExercise(exerciseId, setup, lockedObjectives);

      const firstRole = resolveRoleById(setup.participants, started.firstTurn.activeRoleId, 0);
      const validPlannedIds = started.inject.plannedRoleIds.filter((id) =>
        setup.participants.some((p) => p.id === id)
      );
      if (!validPlannedIds.includes(firstRole.id)) {
        validPlannedIds.unshift(firstRole.id);
      }

      const activeTurn: ActiveTurnState = {
        turnIndex: 1,
        activeRole: firstRole,
        routingReason: started.firstTurn.routingReason,
        contextKnowns: started.firstTurn.contextKnowns,
        contextUnverified: started.firstTurn.contextUnverified,
        contextOpenProblems: started.firstTurn.contextOpenProblems,
        options: shuffleOptionsIntoSlots(started.firstTurn.rawOptions),
        consistencyAudit: started.firstTurn.consistencyAudit,
        advisorBriefs: started.firstTurn.advisorBriefs,
        agentTrace: started.firstTurn.agentTrace,
      };

      const now = new Date().toISOString();
      const newSession: ExerciseSession = {
        exerciseId,
        createdAt: now,
        updatedAt: now,
        status: 'ACTIVE',
        objectivesLocked: true,
        setup,
        currentInjectNumber: 1,
        stage: 'ACTIVE_TURN',
        worldState: started.worldState,
        lockedObjectives,
        currentInject: {
          injectNumber: 1,
          timestampLabel: started.inject.timestampLabel,
          title: started.inject.title,
          narrative: started.inject.narrative,
          newParameters: started.inject.newParameters,
          pressureNote: started.inject.pressureNote,
          adaptiveJustification: started.inject.adaptiveJustification,
          consistencyAudit: started.inject.consistencyAudit,
          plannedRoleIds: validPlannedIds,
          completedRoleIds: [],
        },
        activeTurn,
        pendingAuthorityCheck: null,
        lastTurnNeutralNote: null,
        injectClosures: [],
        decisionLog: [],
        aarReport: null,
      };

      persistSession(newSession);
      setScreen('SESSION');
    } catch (err) {
      setErrorMessage(err instanceof Error ? err.message : 'Egzersiz başlatılamadı.');
    } finally {
      setLoading(IDLE_LOADING);
    }
  };

  const applyDecisionOutcome = async (
    baseSession: ExerciseSession,
    decision: SubmittedDecisionPayload,
    activeRole: ParticipantRole,
    response: Awaited<ReturnType<typeof apiProcessDecision>>,
    authorityRecord?: DecisionLogEntry['authorityCheck']
  ) => {
    const inject = baseSession.currentInject!;

    // Case 1: Authority Guard halts the flow before moving to next role (never re-trigger once resolved)
    if (!authorityRecord && response.authorityCheck?.requiresApproval) {
      const breach: AuthorityBreachState = {
        breachId: `auth_${Date.now()}`,
        injectNumber: inject.injectNumber,
        initiatorRole: activeRole,
        approverRoleTitle: response.authorityCheck.approverRoleTitle || 'CEO / Yönetim Kurulu',
        breachedLimit: response.authorityCheck.breachedLimit,
        regulatoryOrPolicyBasis: response.authorityCheck.regulatoryOrPolicyBasis,
        pendingDecision: decision,
        governanceRiskNote: response.authorityCheck.governanceRiskNote,
      };

      const heldSession: ExerciseSession = {
        ...baseSession,
        stage: 'AUTHORITY_HOLD',
        pendingAuthorityCheck: breach,
      };
      persistSession(heldSession);
      return;
    }

    // Case 2: World State updated (no mid-inject objective scoring!)
    const updatedWorldState = response.worldStateUpdate ?? baseSession.worldState;
    const consequenceNote =
      response.turnConsequenceNote || 'Karar World State bağlamına işlendi.';

    const newLogEntry: DecisionLogEntry = {
      id: `dec_${Date.now()}`,
      timestamp: new Date().toISOString(),
      injectNumber: inject.injectNumber,
      roleTitle: activeRole.title,
      actorMode: decision.actorMode ?? activeRole.controlMode ?? 'HUMAN',
      timedOut: decision.timedOut,
      choiceType: decision.choiceType,
      decisionSummary: decision.summaryText,
      worldStateConsequence: consequenceNote,
      authorityCheck: authorityRecord,
    };

    const updatedCompletedRoleIds = inject.completedRoleIds.includes(activeRole.id)
      ? inject.completedRoleIds
      : [...inject.completedRoleIds, activeRole.id];

    const updatedInject = {
      ...inject,
      completedRoleIds: updatedCompletedRoleIds,
    };

    const updatedDecisionLog = [...baseSession.decisionLog, newLogEntry];

    const remainingRoles = updatedInject.plannedRoleIds
      .filter((id) => !updatedCompletedRoleIds.includes(id))
      .map((id) => baseSession.setup.participants.find((p) => p.id === id))
      .filter((r): r is ParticipantRole => Boolean(r));

    // Subcase 2a: All relevant roles in this inject finished -> run Inject Closure (5-layer)
    if (response.readyForInjectClosure || remainingRoles.length === 0 || !response.nextTurn) {
      setLoading({
        visible: true,
        title: `Inject ${inject.injectNumber} Kapanış Analizi Hesaplanıyor`,
        steps: [
          'Consequence Engine birleşik sonucu (Combined Consequence) derliyor...',
          'Objective Tracker kilitli 5 hedef için -10..+10 / N/A etkilerini hesaplıyor...',
          'Closure Engine kanıt doygunluğunu ve kalan inject bütçesini denetliyor...',
        ],
        activeStepIndex: 0,
      });

      const injectDecisions = updatedDecisionLog.filter(
        (d) => d.injectNumber === inject.injectNumber
      );

      const closureData = await apiCloseInject({
        setup: baseSession.setup,
        currentInject: updatedInject,
        worldState: updatedWorldState,
        lockedObjectives: baseSession.lockedObjectives,
        injectDecisions,
      });

      const closedInjectSession: ExerciseSession = {
        ...baseSession,
        stage: 'INJECT_CLOSURE',
        worldState: updatedWorldState,
        lockedObjectives: closureData.objectiveUpdates,
        currentInject: updatedInject,
        activeTurn: null,
        pendingAuthorityCheck: null,
        lastTurnNeutralNote: consequenceNote,
        decisionLog: updatedDecisionLog,
        injectClosures: [...baseSession.injectClosures, closureData],
      };

      persistSession(closedInjectSession);
      return;
    }

    // Subcase 2b: Advance to the next single participant role chosen by Role Router
    const nextRole = resolveRoleById(remainingRoles, response.nextTurn.activeRoleId, 0);

    const nextTurnState: ActiveTurnState = {
      turnIndex: (baseSession.activeTurn?.turnIndex ?? 1) + 1,
      activeRole: nextRole,
      routingReason: response.nextTurn.routingReason,
      contextKnowns: response.nextTurn.contextKnowns,
      contextUnverified: response.nextTurn.contextUnverified,
      contextOpenProblems: response.nextTurn.contextOpenProblems,
      options: shuffleOptionsIntoSlots(response.nextTurn.rawOptions),
      consistencyAudit: response.nextTurn.consistencyAudit,
      advisorBriefs: response.nextTurn.advisorBriefs,
      agentTrace: response.nextTurn.agentTrace,
    };

    const nextTurnSession: ExerciseSession = {
      ...baseSession,
      stage: 'ACTIVE_TURN',
      worldState: updatedWorldState,
      currentInject: updatedInject,
      activeTurn: nextTurnState,
      pendingAuthorityCheck: null,
      lastTurnNeutralNote: consequenceNote,
      decisionLog: updatedDecisionLog,
    };

    persistSession(nextTurnSession);
  };

  const handleSubmitDecision = async (decision: SubmittedDecisionPayload) => {
    if (!activeSession || !activeSession.currentInject || !activeSession.activeTurn) return;
    setErrorMessage(null);

    const activeRole = activeSession.activeTurn.activeRole;
    const remainingRoles = activeSession.currentInject.plannedRoleIds
      .filter(
        (id) =>
          id !== activeRole.id &&
          !activeSession.currentInject!.completedRoleIds.includes(id)
      )
      .map((id) => activeSession.setup.participants.find((p) => p.id === id))
      .filter((r): r is ParticipantRole => Boolean(r));

    setLoading({
      visible: true,
      title: `${activeRole.title} Kararı İşleniyor`,
      steps: [
        'Authority Guard imza sirküleri, mevzuat ve bütçe limitlerini denetliyor...',
        'Consequence Engine kararın World State üzerindeki etkilerini işliyor...',
        'Role Router sıradaki tek katılımcıyı belirliyor...',
        'Consistency Auditor seçenek setini ve sızıntı korumasını doğruluyor...',
      ],
      activeStepIndex: 0,
    });

    try {
      const response = await apiProcessDecision({
        setup: activeSession.setup,
        worldState: activeSession.worldState,
        lockedObjectives: activeSession.lockedObjectives,
        currentInject: activeSession.currentInject,
        activeRole,
        remainingRoles,
        decision,
        decisionLog: activeSession.decisionLog,
      });

      await applyDecisionOutcome(activeSession, decision, activeRole, response);
    } catch (err) {
      setErrorMessage(err instanceof Error ? err.message : 'Katılımcı kararı işlenemedi.');
    } finally {
      setLoading(IDLE_LOADING);
    }
  };

  const aiTurnKeyRef = useRef<string | null>(null);

  useEffect(() => {
    if (
      screen !== 'SESSION' ||
      !activeSession ||
      activeSession.stage !== 'ACTIVE_TURN' ||
      !activeSession.currentInject ||
      !activeSession.activeTurn ||
      loading.visible
    ) {
      return;
    }

    const activeRole = activeSession.activeTurn.activeRole;
    if (activeRole.controlMode !== 'AI_AUTONOMOUS') {
      return;
    }

    const turnKey = `${activeSession.exerciseId}:${activeSession.currentInjectNumber}:${activeSession.activeTurn.turnIndex}:${activeRole.id}`;
    if (aiTurnKeyRef.current === turnKey) {
      return;
    }
    aiTurnKeyRef.current = turnKey;

    const runAutonomousTurn = async () => {
      setErrorMessage(null);
      setLoading({
        visible: true,
        title: `AI Rol Ajanı Karar Veriyor (${activeRole.title})`,
        steps: [
          `${activeRole.title} ajanı bilinen bulguları ve yetki sınırını değerlendiriyor...`,
          'Ajan kendi departman önceliklerine göre en uygun aksiyonu seçiyor...',
          'Karar Governance ve Director ajanlarına iletiliyor...',
        ],
        activeStepIndex: 0,
      });

      try {
        const aiDecision = await apiAiRoleDecide({
          setup: activeSession.setup,
          injectTitle: activeSession.currentInject!.title,
          injectNarrative: activeSession.currentInject!.narrative,
          activeRole,
          contextKnowns: activeSession.activeTurn!.contextKnowns,
          contextUnverified: activeSession.activeTurn!.contextUnverified,
          contextOpenProblems: activeSession.activeTurn!.contextOpenProblems,
          options: activeSession.activeTurn!.options,
          advisorBriefs: activeSession.activeTurn!.advisorBriefs,
        });

        const payloadWithNote: SubmittedDecisionPayload = {
          ...aiDecision.payload,
          summaryText: aiDecision.rationale
            ? `${aiDecision.payload.summaryText} (Gerekçe: ${aiDecision.rationale})`
            : aiDecision.payload.summaryText,
        };

        const remainingRoles = activeSession.currentInject!.plannedRoleIds
          .filter(
            (id) =>
              id !== activeRole.id &&
              !activeSession.currentInject!.completedRoleIds.includes(id)
          )
          .map((id) => activeSession.setup.participants.find((p) => p.id === id))
          .filter((r): r is ParticipantRole => Boolean(r));

        const response = await apiProcessDecision({
          setup: activeSession.setup,
          worldState: activeSession.worldState,
          lockedObjectives: activeSession.lockedObjectives,
          currentInject: activeSession.currentInject!,
          activeRole,
          remainingRoles,
          decision: payloadWithNote,
          decisionLog: activeSession.decisionLog,
        });

        await applyDecisionOutcome(activeSession, payloadWithNote, activeRole, response);
      } catch (err) {
        setErrorMessage(
          err instanceof Error ? err.message : 'AI otonom rol kararı işlenemedi.'
        );
      } finally {
        setLoading(IDLE_LOADING);
      }
    };

    void runAutonomousTurn();
  }, [
    screen,
    activeSession,
    loading.visible,
  ]);

  const handleResolveAuthority = async (outcome: 'APPROVED' | 'REJECTED', rationale: string) => {
    if (!activeSession || !activeSession.pendingAuthorityCheck || !activeSession.currentInject) {
      return;
    }
    setErrorMessage(null);
    const breach = activeSession.pendingAuthorityCheck;
    const activeRole = breach.initiatorRole;

    const remainingRoles = activeSession.currentInject.plannedRoleIds
      .filter(
        (id) =>
          id !== activeRole.id &&
          !activeSession.currentInject!.completedRoleIds.includes(id)
      )
      .map((id) => activeSession.setup.participants.find((p) => p.id === id))
      .filter((r): r is ParticipantRole => Boolean(r));

    setLoading({
      visible: true,
      title: `Yetki Onayı İşleniyor (${outcome === 'APPROVED' ? 'Onaylandı' : 'Reddedildi'})`,
      steps: [
        'Authority Guard kararı yönetişim günlüğüne işleniyor...',
        'Consequence Engine güncellenen World State sonuçlarını hesaplıyor...',
        'Role Router ve Consistency Auditor sıradaki adımı hazırlıyor...',
      ],
      activeStepIndex: 0,
    });

    try {
      const response = await apiResolveAuthority({
        setup: activeSession.setup,
        worldState: activeSession.worldState,
        lockedObjectives: activeSession.lockedObjectives,
        currentInject: activeSession.currentInject,
        activeRole,
        remainingRoles,
        decision: breach.pendingDecision,
        decisionLog: activeSession.decisionLog,
        authorityResolution: {
          breach,
          outcome,
          rationale,
        },
      });

      await applyDecisionOutcome(activeSession, breach.pendingDecision, activeRole, response, {
        triggered: true,
        approverRole: breach.approverRoleTitle,
        breachedLimit: breach.breachedLimit,
        outcome,
        rationale: rationale || undefined,
      });
    } catch (err) {
      setErrorMessage(err instanceof Error ? err.message : 'Yetki onayı işlenemedi.');
    } finally {
      setLoading(IDLE_LOADING);
    }
  };

  const handleNextInject = async () => {
    if (!activeSession) return;
    setErrorMessage(null);
    const nextNumber = activeSession.currentInjectNumber + 1;

    setLoading({
      visible: true,
      title: `Inject ${nextNumber} Hazırlanıyor`,
      steps: [
        'Adaptive Inject mevcut açık problemleri ve kanıt boşluklarını analiz ediyor...',
        'Consistency Auditor senaryo sadakati ve Ground Truth sızıntı kontrolü yapıyor...',
        'Role Router yeni inject için ilk katılımcıyı seçiyor...',
      ],
      activeStepIndex: 0,
    });

    try {
      const nextData = await apiNextInject({
        setup: activeSession.setup,
        nextInjectNumber: nextNumber,
        worldState: activeSession.worldState,
        lockedObjectives: activeSession.lockedObjectives,
        decisionLog: activeSession.decisionLog,
      });

      const firstRole = resolveRoleById(
        activeSession.setup.participants,
        nextData.firstTurn.activeRoleId,
        0
      );
      const validPlannedIds = nextData.inject.plannedRoleIds.filter((id) =>
        activeSession.setup.participants.some((p) => p.id === id)
      );
      if (!validPlannedIds.includes(firstRole.id)) {
        validPlannedIds.unshift(firstRole.id);
      }

      const nextSession: ExerciseSession = {
        ...activeSession,
        status: 'ACTIVE',
        currentInjectNumber: nextNumber,
        stage: 'ACTIVE_TURN',
        worldState: nextData.worldState,
        currentInject: {
          injectNumber: nextNumber,
          timestampLabel: nextData.inject.timestampLabel,
          title: nextData.inject.title,
          narrative: nextData.inject.narrative,
          newParameters: nextData.inject.newParameters,
          pressureNote: nextData.inject.pressureNote,
          adaptiveJustification: nextData.inject.adaptiveJustification,
          consistencyAudit: nextData.inject.consistencyAudit,
          plannedRoleIds: validPlannedIds,
          completedRoleIds: [],
        },
        activeTurn: {
          turnIndex: 1,
          activeRole: firstRole,
          routingReason: nextData.firstTurn.routingReason,
          contextKnowns: nextData.firstTurn.contextKnowns,
          contextUnverified: nextData.firstTurn.contextUnverified,
          contextOpenProblems: nextData.firstTurn.contextOpenProblems,
          options: shuffleOptionsIntoSlots(nextData.firstTurn.rawOptions),
          consistencyAudit: nextData.firstTurn.consistencyAudit,
          advisorBriefs: nextData.firstTurn.advisorBriefs,
          agentTrace: nextData.firstTurn.agentTrace,
        },
        pendingAuthorityCheck: null,
        lastTurnNeutralNote: null,
      };

      persistSession(nextSession);
    } catch (err) {
      setErrorMessage(err instanceof Error ? err.message : 'Sonraki inject üretilemedi.');
    } finally {
      setLoading(IDLE_LOADING);
    }
  };

  const handleGenerateAAR = async (terminationType: 'COMPLETED' | 'TERMINATED') => {
    if (!activeSession) return;
    setErrorMessage(null);
    setTerminateConfirmOpen(false);

    setLoading({
      visible: true,
      title: 'ISO 22398 AAR Raporu ve Exercise Learning Profile Üretiliyor',
      steps: [
        'Objective Tracker kilitli 5 hedefin nihai kanıt profilini derliyor...',
        'Major Trade-offs ve yönetişim/süreç boşlukları analiz ediliyor...',
        'ISO 22398 kapalı döngü aksiyon planı ve durum paketi hazırlanıyor...',
      ],
      activeStepIndex: 0,
    });

    try {
      const report = await apiGenerateAAR({
        exerciseId: activeSession.exerciseId,
        terminationType,
        setup: activeSession.setup,
        worldState: activeSession.worldState,
        lockedObjectives: activeSession.lockedObjectives,
        decisionLog: activeSession.decisionLog,
        injectClosures: activeSession.injectClosures,
      });

      const finishedSession: ExerciseSession = {
        ...activeSession,
        status: terminationType,
        stage: 'AAR_REPORT',
        pendingAuthorityCheck: null,
        aarReport: report,
      };

      persistSession(finishedSession);
    } catch (err) {
      setErrorMessage(err instanceof Error ? err.message : 'AAR raporu oluşturulamadı.');
    } finally {
      setLoading(IDLE_LOADING);
    }
  };

  const handlePauseAndSave = () => {
    if (!activeSession) return;
    const paused: ExerciseSession = {
      ...activeSession,
      status: 'PAUSED',
    };
    persistSession(paused);
    setExportModalHeading('Egzersiz Durduruldu ve Kaydedildi (STATUS: PAUSED)');
    setExportModalOpen(true);
  };

  const handleResumeFromCenter = (session: ExerciseSession) => {
    const resumed: ExerciseSession =
      session.status === 'PAUSED' ? { ...session, status: 'ACTIVE' } : session;
    persistSession(resumed);
    setErrorMessage(null);
    setScreen('SESSION');
  };

  const handleRestoredFromImport = (restoredSession: ExerciseSession) => {
    persistSession(restoredSession);
    setResumeModalOpen(false);
    setErrorMessage(null);
    setScreen('SESSION');
  };

  const handleDeleteSaved = (exerciseId: string) => {
    deleteExerciseSession(exerciseId);
    setSessions(loadAllExerciseSessions());
    if (activeSession?.exerciseId === exerciseId) {
      setActiveSession(null);
      setScreen('CENTER');
    }
  };

  const latestClosure =
    activeSession && activeSession.injectClosures.length > 0
      ? activeSession.injectClosures[activeSession.injectClosures.length - 1]
      : null;

  return (
    <div className="min-h-screen bg-slate-50 text-slate-900">
      {/* Clean 3-Zone Executive Top Navigation Bar */}
      <header className="no-print border-b border-slate-200 bg-white">
        <div className="mx-auto flex max-w-[1440px] items-center justify-between gap-8 px-6 py-3.5">
          <button
            type="button"
            onClick={() => setScreen('CENTER')}
            className="text-left font-display text-base font-bold tracking-tight text-slate-950 whitespace-nowrap shrink-0"
          >
            Kriz Egzersizi Yöneticisi
          </button>

          <nav className="hidden items-center gap-6 text-xs font-medium text-slate-600 md:flex">
            <button
              type="button"
              onClick={() => setScreen('CENTER')}
              className={`transition-colors hover:text-slate-950 whitespace-nowrap shrink-0 ${
                screen === 'CENTER' ? 'text-slate-950 underline underline-offset-4' : ''
              }`}
            >
              Egzersiz Merkezi
            </button>
            <button
              type="button"
              onClick={() => {
                setErrorMessage(null);
                setScreen('SETUP');
              }}
              className={`transition-colors hover:text-slate-950 whitespace-nowrap shrink-0 ${
                screen === 'SETUP' ? 'text-slate-950 underline underline-offset-4' : ''
              }`}
            >
              Kurulum Sihirbazı
            </button>
            <button
              type="button"
              onClick={() => setResumeModalOpen(true)}
              className="transition-colors hover:text-slate-950 whitespace-nowrap shrink-0"
            >
              Drive / Durum Paketi
            </button>
            {activeSession && (
              <button
                type="button"
                onClick={() => setScreen('SESSION')}
                className={`transition-colors hover:text-slate-950 whitespace-nowrap shrink-0 ${
                  screen === 'SESSION' ? 'text-slate-950 underline underline-offset-4' : ''
                }`}
              >
                Aktif Oturum ({activeSession.exerciseId})
              </button>
            )}
          </nav>

          <div className="shrink-0">
            <button
              type="button"
              onClick={() => {
                setErrorMessage(null);
                setScreen('SETUP');
              }}
              className="bg-slate-900 px-4 py-2 text-xs font-semibold text-white transition-colors hover:bg-slate-800 whitespace-nowrap shrink-0"
            >
              Yeni Egzersiz
            </button>
          </div>
        </div>
      </header>

      {/* Main Route Viewport */}
      <main>
        {screen === 'CENTER' && (
          <ExerciseCenter
            sessions={sessions}
            onStartNew={() => {
              setErrorMessage(null);
              setScreen('SETUP');
            }}
            onResumeSession={handleResumeFromCenter}
            onOpenImportModal={() => setResumeModalOpen(true)}
            onDeleteSession={handleDeleteSaved}
            driveConnected={driveConnected}
            driveUserEmail={driveUser?.email ?? null}
            driveUserName={driveUser?.displayName ?? null}
            driveAuthLoading={driveAuthLoading}
            driveAuthError={driveAuthError}
            driveFiles={driveFiles}
            driveFilesLoading={driveFilesLoading}
            driveFolderExists={driveFolderExists}
            loadingDriveFileId={loadingDriveFileId}
            onConnectDrive={() => void handleConnectDrive()}
            onDisconnectDrive={() => void handleDisconnectDrive()}
            onRefreshDriveFiles={(q) => void refreshDriveFiles(q)}
            onResumeFromDriveFile={(f) => void handleResumeFromDriveFile(f)}
            onSaveLocalToDrive={(s) => void handleRequestDriveSave(s)}
          />
        )}

        {screen === 'SETUP' && (
          <>
            {errorMessage && (
              <div className="mx-auto mt-6 max-w-6xl px-6">
                <div className="border border-rose-200 bg-rose-50 px-5 py-3.5 text-sm text-rose-900">
                  {errorMessage}
                </div>
              </div>
            )}
            <SetupWizard
              onCancel={() => setScreen('CENTER')}
              onCompleteSetup={handleCompleteSetup}
              isStarting={loading.visible}
            />
          </>
        )}

        {screen === 'SESSION' && activeSession && (
          <>
            {(activeSession.stage === 'ACTIVE_TURN' ||
              activeSession.stage === 'AUTHORITY_HOLD') && (
              <SimulationCockpit
                session={activeSession}
                viewMode={viewMode}
                onChangeViewMode={setViewMode}
                onSubmitDecision={handleSubmitDecision}
                onPauseAndSave={handlePauseAndSave}
                onTerminateEarly={() => setTerminateConfirmOpen(true)}
                isBusy={loading.visible}
                errorMessage={errorMessage}
              />
            )}

            {activeSession.stage === 'INJECT_CLOSURE' && latestClosure && (
              <InjectClosureView
                session={activeSession}
                closure={latestClosure}
                viewMode={viewMode}
                onChangeViewMode={setViewMode}
                onNextInject={handleNextInject}
                onGenerateAAR={() => handleGenerateAAR('COMPLETED')}
                onPauseAndSave={handlePauseAndSave}
                isBusy={loading.visible}
                errorMessage={errorMessage}
              />
            )}

            {activeSession.stage === 'AAR_REPORT' && activeSession.aarReport && (
              <AARReportView
                session={activeSession}
                report={activeSession.aarReport}
                onBackToCenter={() => setScreen('CENTER')}
                onSaveToDrive={(s) => void handleRequestDriveSave(s)}
              />
            )}
          </>
        )}
      </main>

      {/* Modals & Engine Overlays */}
      <AuthorityGuardModal
        breach={activeSession?.pendingAuthorityCheck ?? null}
        isSubmitting={loading.visible}
        errorMessage={errorMessage}
        onResolve={handleResolveAuthority}
      />

      <ResumeModal
        open={resumeModalOpen}
        onClose={() => setResumeModalOpen(false)}
        onRestored={handleRestoredFromImport}
        driveConnected={driveConnected}
        driveAuthLoading={driveAuthLoading}
        driveFiles={driveFiles}
        driveFilesLoading={driveFilesLoading}
        loadingDriveFileId={loadingDriveFileId}
        driveError={driveAuthError}
        onConnectDrive={() => void handleConnectDrive()}
        onRefreshDriveFiles={(q) => void refreshDriveFiles(q)}
        onResumeFromDriveFile={(f) => void handleResumeFromDriveFile(f)}
      />

      <CheckpointExportModal
        session={activeSession}
        open={exportModalOpen}
        heading={exportModalHeading}
        driveConnected={driveConnected}
        driveAuthLoading={driveAuthLoading}
        onSaveToDrive={(s) => void handleRequestDriveSave(s)}
        onClose={() => setExportModalOpen(false)}
        onReturnToCenter={() => {
          setExportModalOpen(false);
          setScreen('CENTER');
        }}
      />

      <DriveSaveConfirmModal
        open={driveSaveModalOpen}
        session={driveSaveTarget}
        plan={driveSavePlan}
        loadingPlan={driveSavePlanLoading}
        saving={driveSaving}
        result={driveSaveResult}
        error={driveSaveError}
        onConfirm={(strategy) => void handleConfirmDriveSave(strategy)}
        onClose={() => setDriveSaveModalOpen(false)}
      />

      {/* Early Termination Confirmation Modal */}
      {terminateConfirmOpen && activeSession && (
        <div
          className="fixed inset-0 z-50 flex items-center justify-center bg-slate-950/60 p-4 backdrop-blur-[2px]"
          role="dialog"
          aria-modal="true"
        >
          <div className="w-full max-w-lg border border-slate-200 bg-white p-6 shadow-2xl">
            <p className="font-mono text-xs text-rose-800">
              {activeSession.exerciseId} · STATUS: TERMINATED
            </p>
            <h2 className="mt-1 text-lg font-bold text-slate-950">
              Egzersizi Erken Sonlandır ve AAR Raporu Üret?
            </h2>
            <p className="mt-2 text-sm leading-relaxed text-slate-600">
              Mevcut <span className="font-mono text-xs">World State</span>, karar günlüğü ve kilitli 5 hedefin şu ana kadarki kanıt profiliyle erken sonlandırma (<span className="font-mono text-xs">TERMINATED</span>) kaydı oluşturulacak ve 3 bloklu ISO 22398 AAR raporu üretilecektir.
            </p>
            <div className="mt-6 flex items-center justify-end gap-3">
              <button
                type="button"
                onClick={() => setTerminateConfirmOpen(false)}
                className="border border-slate-300 bg-white px-4 py-2 text-sm font-medium text-slate-700 hover:bg-slate-50"
              >
                Vazgeç
              </button>
              <button
                type="button"
                onClick={() => handleGenerateAAR('TERMINATED')}
                className="bg-rose-900 px-5 py-2 text-sm font-semibold text-white hover:bg-rose-800"
              >
                Sonlandır ve AAR Oluştur
              </button>
            </div>
          </div>
        </div>
      )}

      <LoadingOverlay
        visible={loading.visible}
        title={loading.title}
        steps={loading.steps}
        activeStepIndex={loading.activeStepIndex}
      />
    </div>
  );
}
