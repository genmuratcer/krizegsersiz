import type {
  AARReportData,
  AgentAdviceEntry,
  AgentTraceEntry,
  CompanyProfile,
  DecisionLogEntry,
  ExerciseSetup,
  InjectClosureData,
  InjectEvent,
  LockedObjectiveState,
  ParticipantRole,
  ScenarioSuggestion,
  SubmittedDecisionPayload,
  WorldState,
} from '../../src/types/simulation.ts';
import {
  generateAARReport as directorGenerateAAR,
  generateExerciseStart as directorStartExercise,
  generateInjectClosure as evaluatorCloseInject,
  generateNextInject as directorNextInject,
  processParticipantDecision as directorProcessDecision,
  suggestCrisisScenarios as directorSuggestScenarios,
} from '../geminiEngine.ts';
import { runConsistencyAuditor } from './auditorAgent.ts';
import { generateAdvisorBriefs } from './roleAgent.ts';

export async function orchestratedSuggestScenarios(
  company: CompanyProfile
): Promise<ScenarioSuggestion[]> {
  return directorSuggestScenarios(company);
}

export async function orchestratedStartExercise(
  exerciseId: string,
  setup: ExerciseSetup,
  lockedObjectives: LockedObjectiveState[]
) {
  const t0 = Date.now();
  const started = await directorStartExercise(exerciseId, setup, lockedObjectives);
  const directorMs = Date.now() - t0;

  const activeRole =
    setup.participants.find((p) => p.id === started.firstTurn.activeRoleId) ||
    setup.participants[0];

  const tAgents = Date.now();
  const [advisorBriefs, audited] = await Promise.all([
    generateAdvisorBriefs({
      setup,
      injectTitle: started.inject.title,
      injectNarrative: started.inject.narrative,
      activeRole,
      contextKnowns: started.firstTurn.contextKnowns,
      contextUnverified: started.firstTurn.contextUnverified,
      contextOpenProblems: started.firstTurn.contextOpenProblems,
    }),
    runConsistencyAuditor({
      worldState: started.worldState,
      injectNarrative: started.inject.narrative,
      activeRole,
      contextKnowns: started.firstTurn.contextKnowns,
      contextUnverified: started.firstTurn.contextUnverified,
      contextOpenProblems: started.firstTurn.contextOpenProblems,
      options: started.firstTurn.rawOptions.map((o, idx) => ({
        slot: (['A', 'B', 'C'] as const)[idx] ?? 'A',
        title: o.title,
        actionText: o.actionText,
      })),
      fallbackAudit: started.firstTurn.consistencyAudit,
    }),
  ]);
  const parallelMs = Date.now() - tAgents;

  const agentTrace: AgentTraceEntry[] = [
    {
      agentName: 'Director Agent',
      summary: 'World State ve Inject 1 senaryo akışı üretildi.',
      durationMs: directorMs,
    },
    {
      agentName: 'Auditor Agent',
      summary: `Sızıntı ve nötrlük denetimi (${audited.chronologyAndLeakCheck.passed ? 'Temiz' : 'Uyarı'}).`,
      durationMs: parallelMs,
    },
  ];

  if (advisorBriefs.length > 0) {
    agentTrace.push({
      agentName: 'Role Advisor Agents',
      summary: `${advisorBriefs.length} AI danışman rolünden paralel görüş alındı.`,
      durationMs: parallelMs,
    });
  }

  return {
    ...started,
    firstTurn: {
      ...started.firstTurn,
      consistencyAudit: audited,
      advisorBriefs,
      agentTrace,
    },
  };
}

export async function orchestratedProcessDecision(params: {
  setup: ExerciseSetup;
  worldState: WorldState;
  lockedObjectives: LockedObjectiveState[];
  currentInject: InjectEvent;
  activeRole: ParticipantRole;
  decision: SubmittedDecisionPayload;
  remainingRoles: ParticipantRole[];
  decisionLog: DecisionLogEntry[];
  authorityResolution?: Parameters<typeof directorProcessDecision>[0]['authorityResolution'];
}) {
  const t0 = Date.now();
  const result = await directorProcessDecision(params);
  const directorMs = Date.now() - t0;

  // Eğer yetki onayına takıldıysa veya inject kapanışına geçiyorsa sonraki tur ajanı çalıştırmaya gerek yok
  if (result.authorityCheck?.requiresApproval || result.readyForInjectClosure || !result.nextTurn) {
    return result;
  }

  const nextRole =
    params.remainingRoles.find((p) => p.id === result.nextTurn!.activeRoleId) ||
    params.remainingRoles[0];

  const tAgents = Date.now();
  const [advisorBriefs, audited] = await Promise.all([
    generateAdvisorBriefs({
      setup: params.setup,
      injectTitle: params.currentInject.title,
      injectNarrative: params.currentInject.narrative,
      activeRole: nextRole,
      contextKnowns: result.nextTurn.contextKnowns,
      contextUnverified: result.nextTurn.contextUnverified,
      contextOpenProblems: result.nextTurn.contextOpenProblems,
    }),
    runConsistencyAuditor({
      worldState: result.worldStateUpdate ?? params.worldState,
      injectNarrative: params.currentInject.narrative,
      activeRole: nextRole,
      contextKnowns: result.nextTurn.contextKnowns,
      contextUnverified: result.nextTurn.contextUnverified,
      contextOpenProblems: result.nextTurn.contextOpenProblems,
      options: result.nextTurn.rawOptions.map((o, idx) => ({
        slot: (['A', 'B', 'C'] as const)[idx] ?? 'A',
        title: o.title,
        actionText: o.actionText,
      })),
      fallbackAudit: result.nextTurn.consistencyAudit,
    }),
  ]);
  const parallelMs = Date.now() - tAgents;

  const agentTrace: AgentTraceEntry[] = [
    {
      agentName: 'Director & Governance',
      summary: 'World State güncellendi ve sonraki rol yönlendirildi.',
      durationMs: directorMs,
    },
    {
      agentName: 'Auditor Agent',
      summary: `Sızıntı ve nötrlük denetimi (${audited.chronologyAndLeakCheck.passed ? 'Temiz' : 'Uyarı'}).`,
      durationMs: parallelMs,
    },
  ];

  if (advisorBriefs.length > 0) {
    agentTrace.push({
      agentName: 'Role Advisor Agents',
      summary: `${advisorBriefs.length} AI danışman rolünden paralel görüş alındı.`,
      durationMs: parallelMs,
    });
  }

  return {
    ...result,
    nextTurn: {
      ...result.nextTurn,
      consistencyAudit: audited,
      advisorBriefs,
      agentTrace,
    },
  };
}

export async function orchestratedCloseInject(params: {
  setup: ExerciseSetup;
  currentInject: InjectEvent;
  worldState: WorldState;
  lockedObjectives: LockedObjectiveState[];
  injectDecisions: DecisionLogEntry[];
}): Promise<InjectClosureData> {
  return evaluatorCloseInject(params);
}

export async function orchestratedNextInject(params: {
  setup: ExerciseSetup;
  nextInjectNumber: number;
  worldState: WorldState;
  lockedObjectives: LockedObjectiveState[];
  injectClosures: InjectClosureData[];
  decisionLog: DecisionLogEntry[];
}) {
  const t0 = Date.now();
  const next = await directorNextInject(params);
  const directorMs = Date.now() - t0;

  const activeRole =
    params.setup.participants.find((p) => p.id === next.firstTurn.activeRoleId) ||
    params.setup.participants[0];

  const tAgents = Date.now();
  const [advisorBriefs, audited] = await Promise.all([
    generateAdvisorBriefs({
      setup: params.setup,
      injectTitle: next.inject.title,
      injectNarrative: next.inject.narrative,
      activeRole,
      contextKnowns: next.firstTurn.contextKnowns,
      contextUnverified: next.firstTurn.contextUnverified,
      contextOpenProblems: next.firstTurn.contextOpenProblems,
    }),
    runConsistencyAuditor({
      worldState: next.worldState,
      injectNarrative: next.inject.narrative,
      activeRole,
      contextKnowns: next.firstTurn.contextKnowns,
      contextUnverified: next.firstTurn.contextUnverified,
      contextOpenProblems: next.firstTurn.contextOpenProblems,
      options: next.firstTurn.rawOptions.map((o, idx) => ({
        slot: (['A', 'B', 'C'] as const)[idx] ?? 'A',
        title: o.title,
        actionText: o.actionText,
      })),
      fallbackAudit: next.firstTurn.consistencyAudit,
    }),
  ]);
  const parallelMs = Date.now() - tAgents;

  const agentTrace: AgentTraceEntry[] = [
    {
      agentName: 'Director Agent',
      summary: `Adaptive Inject ${params.nextInjectNumber} üretildi.`,
      durationMs: directorMs,
    },
    {
      agentName: 'Auditor Agent',
      summary: `Sızıntı ve nötrlük denetimi (${audited.chronologyAndLeakCheck.passed ? 'Temiz' : 'Uyarı'}).`,
      durationMs: parallelMs,
    },
  ];

  if (advisorBriefs.length > 0) {
    agentTrace.push({
      agentName: 'Role Advisor Agents',
      summary: `${advisorBriefs.length} AI danışman rolünden paralel görüş alındı.`,
      durationMs: parallelMs,
    });
  }

  return {
    ...next,
    firstTurn: {
      ...next.firstTurn,
      consistencyAudit: audited,
      advisorBriefs,
      agentTrace,
    },
  };
}

export async function orchestratedGenerateAAR(params: {
  exerciseId: string;
  setup: ExerciseSetup;
  terminationType: 'COMPLETED' | 'TERMINATED';
  worldState: WorldState;
  lockedObjectives: LockedObjectiveState[];
  injectClosures: InjectClosureData[];
  decisionLog: DecisionLogEntry[];
}): Promise<AARReportData> {
  return directorGenerateAAR(params);
}

export type { AgentAdviceEntry };
