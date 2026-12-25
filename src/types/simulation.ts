export type ExerciseStatus = 'ACTIVE' | 'PAUSED' | 'TERMINATED' | 'COMPLETED';

export type PressureLevel = 'Düşük' | 'Orta' | 'Yüksek' | 'Ekstrem';

export type EvidenceStatus = 'NOT_TESTED' | 'PARTIAL' | 'SUFFICIENT';

export type ObjectiveInterpretation =
  | 'STRONGLY_SUPPORTED'
  | 'SUPPORTED'
  | 'NEUTRAL'
  | 'STRAINED'
  | 'STRONGLY_STRAINED'
  | 'TRADE_OFF'
  | 'INSUFFICIENT_EVIDENCE';

export type AlignmentTier = 'HIGH_ALIGNMENT' | 'PARTIAL_TRADEOFF' | 'MISALIGNED';

export type ViewMode = 'PARTICIPANT' | 'MODERATOR';

export type RoleControlMode = 'HUMAN' | 'AI_AUTONOMOUS' | 'AI_ADVISOR';

export type CockpitStage =
  | 'ACTIVE_TURN'
  | 'AUTHORITY_HOLD'
  | 'INJECT_CLOSURE'
  | 'AAR_REPORT';

export interface CompanyProfile {
  templateId?: string;
  inputMode?: 'FREE_TEXT' | 'TEMPLATE';
  companyName: string;
  sector: string;
  financialScale: string;
  marketPosition: string;
  regulatoryFramework: string;
  authorityAndBudgetLimits: string;
  customProfileNotes?: string;
}

export interface CrisisScenarioConfig {
  title: string;
  theme: string;
  moderatorBrief: string;
}

export interface ParticipantRole {
  id: string;
  title: string;
  department: string;
  category: 'C-Seviye' | 'Fonksiyon & YK' | 'Dış Danışman' | 'Özel Rol';
  authorityScope: string;
  controlMode?: RoleControlMode;
}

export interface AgentAdviceEntry {
  roleId: string;
  roleTitle: string;
  department: string;
  stance: string;
  recommendation: string;
  riskAlert: string;
}

export interface AgentTraceEntry {
  agentName: string;
  summary: string;
  durationMs: number;
}

export interface StandardObjective {
  id: string;
  code: number;
  name: string;
  turkishName: string;
  description: string;
}

export interface LockedObjectiveState {
  id: string;
  name: string;
  turkishName: string;
  locked: true;
  evidence_status: EvidenceStatus;
  current_impact: number | null; // null represents N/A (NOT_TESTED)
  decision_delta: number | null; // null represents N/A
  new_impact: number | null; // null represents N/A
  interpretation: ObjectiveInterpretation;
  evidence: string;
  tradeoff_with: string | null;
}

export interface WorldState {
  hiddenGroundTruth: string[];
  knowns: string[];
  unverifiedFindings: string[];
  openProblems: string[];
  resolvedItems: string[];
}

export interface ConsistencyAuditResult {
  scenarioFidelity: { passed: boolean; note: string };
  roleAuthorityAlignment: { passed: boolean; note: string };
  chronologyAndLeakCheck: { passed: boolean; note: string };
}

export interface DecisionOption {
  slot: 'A' | 'B' | 'C';
  optionId: string;
  title: string;
  actionText: string;
  hiddenAlignmentTier: AlignmentTier;
  hiddenRationale: string;
}

export interface ActiveTurnState {
  turnIndex: number;
  activeRole: ParticipantRole;
  routingReason: string;
  contextKnowns: string[];
  contextUnverified: string[];
  contextOpenProblems: string[];
  options: DecisionOption[]; // Already Fisher-Yates shuffled into A, B, C
  consistencyAudit: ConsistencyAuditResult;
  advisorBriefs?: AgentAdviceEntry[];
  agentTrace?: AgentTraceEntry[];
}

export interface InjectEvent {
  injectNumber: number;
  timestampLabel: string;
  title: string;
  narrative: string;
  newParameters: string[];
  pressureNote: string;
  adaptiveJustification: string;
  consistencyAudit: ConsistencyAuditResult;
  plannedRoleIds: string[];
  completedRoleIds: string[];
}

export interface SubmittedDecisionPayload {
  choiceType: 'OPTION_A' | 'OPTION_B' | 'OPTION_C' | 'OPTION_D_NO_DECISION' | 'OPTION_E_HYBRID';
  selectedSlots: ('A' | 'B' | 'C')[];
  customText: string;
  summaryText: string;
  timedOut?: boolean;
  actorMode?: RoleControlMode;
}

export interface AuthorityBreachState {
  breachId: string;
  injectNumber: number;
  initiatorRole: ParticipantRole;
  approverRoleTitle: string;
  breachedLimit: string;
  regulatoryOrPolicyBasis: string;
  pendingDecision: SubmittedDecisionPayload;
  governanceRiskNote: string;
}

export interface DecisionLogEntry {
  id: string;
  timestamp: string;
  injectNumber: number;
  roleTitle: string;
  actorMode?: RoleControlMode;
  timedOut?: boolean;
  choiceType: SubmittedDecisionPayload['choiceType'];
  decisionSummary: string;
  worldStateConsequence: string;
  authorityCheck?: {
    triggered: boolean;
    approverRole: string;
    breachedLimit: string;
    outcome: 'APPROVED' | 'REJECTED';
    rationale?: string;
  };
}

export interface InjectClosureData {
  injectNumber: number;
  combinedConsequence: {
    whatChanged: string;
    whatResolved: string[];
    newOpenProblems: string[];
    assumptionShifts: string[];
  };
  objectiveUpdates: LockedObjectiveState[];
  objectiveEvidenceUpdate: {
    objectiveId: string;
    objectiveName: string;
    concreteEvidence: string;
    roleConflictsOrTradeoffs: string;
  }[];
  worldStateUpdateSummary: {
    knownsDelta: string;
    unverifiedDelta: string;
    openProblemsDelta: string;
    resolvedDelta: string;
  };
  closureCheck: {
    sufficientCount: number;
    partialCount: number;
    notTestedCount: number;
    remainingInjectBudget: number;
    saturationStatus: 'CONTINUE_RECOMMENDED' | 'SATURATION_REACHED' | 'BUDGET_COMPLETE';
    recommendationNote: string;
  };
}

export interface AARReportData {
  generatedAt: string;
  terminationType: 'COMPLETED' | 'TERMINATED';
  executiveOverview: string;
  learningProfile: {
    objectiveId: string;
    objectiveName: string;
    turkishName: string;
    finalImpact: number | null;
    evidenceStatus: EvidenceStatus;
    interpretation: ObjectiveInterpretation;
    keyEvidence: string;
    tradeoff: string;
    improvementArea: string;
  }[];
  coverageSummary: {
    sufficientCount: number;
    partialCount: number;
    notTestedCount: number;
    coverageNarrative: string;
    majorTradeoffs: {
      objectivesInvolved: string;
      context: string;
      rationalDynamic: string;
    }[];
  };
  iso22398Report: {
    strongCapabilities: string[];
    systemicGaps: string[];
    closedLoopActions: {
      action: string;
      responsibleUnit: string;
      deadline: string;
      verificationMethod: string;
    }[];
  };
}

export interface ExerciseSetup {
  company: CompanyProfile;
  scenario: CrisisScenarioConfig;
  participants: ParticipantRole[];
  targetInjectCount: number;
  pressureLevel: PressureLevel;
  decisionTimeLimitSeconds?: number;
  selectedObjectiveIds: string[];
}

export interface ExerciseSession {
  exerciseId: string; // KE-YYYYMMDD_HHMM
  createdAt: string;
  updatedAt: string;
  status: ExerciseStatus;
  objectivesLocked: true;
  setup: ExerciseSetup;
  currentInjectNumber: number;
  stage: CockpitStage;
  worldState: WorldState;
  lockedObjectives: LockedObjectiveState[];
  currentInject: InjectEvent | null;
  activeTurn: ActiveTurnState | null;
  pendingAuthorityCheck: AuthorityBreachState | null;
  lastTurnNeutralNote: string | null;
  injectClosures: InjectClosureData[];
  decisionLog: DecisionLogEntry[];
  aarReport: AARReportData | null;
}

export interface ScenarioSuggestion {
  title: string;
  theme: string;
  suggestedBrief: string;
  regulatoryTouchpoints: string;
}
