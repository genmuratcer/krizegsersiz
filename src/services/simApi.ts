import type {
  AARReportData,
  AgentAdviceEntry,
  AgentTraceEntry,
  AuthorityBreachState,
  CompanyProfile,
  ConsistencyAuditResult,
  DecisionLogEntry,
  DecisionOption,
  ExerciseSetup,
  InjectClosureData,
  InjectEvent,
  LockedObjectiveState,
  ParticipantRole,
  ScenarioSuggestion,
  SubmittedDecisionPayload,
  WorldState,
} from '../types/simulation';
import type { RawOptionInput } from '../utils/shuffle';

async function postJson<T>(url: string, body: unknown): Promise<T> {
  const res = await fetch(url, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify(body),
  });

  const data = await res.json().catch(() => ({}));
  if (!res.ok) {
    throw new Error(data.error || `Sunucu hatası (${res.status}). Lütfen tekrar deneyin.`);
  }
  return data as T;
}

export async function apiSuggestScenarios(company: CompanyProfile): Promise<ScenarioSuggestion[]> {
  const data = await postJson<{ scenarios: ScenarioSuggestion[] }>('/api/sim/suggest-scenarios', {
    company,
  });
  return data.scenarios;
}

export interface StartExerciseApiResponse {
  worldState: WorldState;
  inject: {
    timestampLabel: string;
    title: string;
    narrative: string;
    newParameters: string[];
    pressureNote: string;
    adaptiveJustification: string;
    consistencyAudit: ConsistencyAuditResult;
    plannedRoleIds: string[];
  };
  firstTurn: {
    activeRoleId: string;
    routingReason: string;
    contextKnowns: string[];
    contextUnverified: string[];
    contextOpenProblems: string[];
    rawOptions: RawOptionInput[];
    consistencyAudit: ConsistencyAuditResult;
    advisorBriefs?: AgentAdviceEntry[];
    agentTrace?: AgentTraceEntry[];
  };
}

export async function apiStartExercise(
  exerciseId: string,
  setup: ExerciseSetup,
  lockedObjectives: LockedObjectiveState[]
): Promise<StartExerciseApiResponse> {
  return postJson<StartExerciseApiResponse>('/api/sim/start-exercise', {
    exerciseId,
    setup,
    lockedObjectives,
  });
}

export interface ProcessDecisionApiResponse {
  authorityCheck: {
    requiresApproval: boolean;
    approverRoleTitle: string;
    breachedLimit: string;
    regulatoryOrPolicyBasis: string;
    governanceRiskNote: string;
  };
  worldStateUpdate?: WorldState;
  turnConsequenceNote?: string;
  readyForInjectClosure: boolean;
  nextTurn?: {
    activeRoleId: string;
    routingReason: string;
    contextKnowns: string[];
    contextUnverified: string[];
    contextOpenProblems: string[];
    rawOptions: RawOptionInput[];
    consistencyAudit: ConsistencyAuditResult;
    advisorBriefs?: AgentAdviceEntry[];
    agentTrace?: AgentTraceEntry[];
  };
}

export async function apiProcessDecision(params: {
  setup: ExerciseSetup;
  worldState: WorldState;
  lockedObjectives: LockedObjectiveState[];
  currentInject: InjectEvent;
  activeRole: ParticipantRole;
  remainingRoles: ParticipantRole[];
  decision: SubmittedDecisionPayload;
  decisionLog: DecisionLogEntry[];
}): Promise<ProcessDecisionApiResponse> {
  return postJson<ProcessDecisionApiResponse>('/api/sim/process-decision', params);
}

export async function apiResolveAuthority(params: {
  setup: ExerciseSetup;
  worldState: WorldState;
  lockedObjectives: LockedObjectiveState[];
  currentInject: InjectEvent;
  activeRole: ParticipantRole;
  remainingRoles: ParticipantRole[];
  decision: SubmittedDecisionPayload;
  decisionLog: DecisionLogEntry[];
  authorityResolution: {
    breach: AuthorityBreachState;
    outcome: 'APPROVED' | 'REJECTED';
    rationale: string;
  };
}): Promise<ProcessDecisionApiResponse> {
  return postJson<ProcessDecisionApiResponse>('/api/sim/resolve-authority', params);
}

export async function apiCloseInject(params: {
  setup: ExerciseSetup;
  currentInject: InjectEvent;
  worldState: WorldState;
  lockedObjectives: LockedObjectiveState[];
  injectDecisions: DecisionLogEntry[];
}): Promise<InjectClosureData> {
  return postJson<InjectClosureData>('/api/sim/close-inject', params);
}

export async function apiNextInject(params: {
  setup: ExerciseSetup;
  nextInjectNumber: number;
  worldState: WorldState;
  lockedObjectives: LockedObjectiveState[];
  decisionLog: DecisionLogEntry[];
}): Promise<StartExerciseApiResponse> {
  return postJson<StartExerciseApiResponse>('/api/sim/next-inject', params);
}

export async function apiGenerateAAR(params: {
  exerciseId: string;
  terminationType: 'COMPLETED' | 'TERMINATED';
  setup: ExerciseSetup;
  worldState: WorldState;
  lockedObjectives: LockedObjectiveState[];
  decisionLog: DecisionLogEntry[];
  injectClosures: InjectClosureData[];
}): Promise<AARReportData> {
  return postJson<AARReportData>('/api/sim/generate-aar', params);
}

export async function apiAiRoleDecide(params: {
  setup: ExerciseSetup;
  injectTitle: string;
  injectNarrative: string;
  activeRole: ParticipantRole;
  contextKnowns: string[];
  contextUnverified: string[];
  contextOpenProblems: string[];
  options: DecisionOption[];
  advisorBriefs?: AgentAdviceEntry[];
}): Promise<{ payload: SubmittedDecisionPayload; rationale: string }> {
  return postJson<{ payload: SubmittedDecisionPayload; rationale: string }>(
    '/api/sim/ai-role-decide',
    params
  );
}
