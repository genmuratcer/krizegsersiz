import { GoogleGenAI, ThinkingLevel, Type } from '@google/genai';
import type {
  AARReportData,
  AlignmentTier,
  AuthorityBreachState,
  CompanyProfile,
  ConsistencyAuditResult,
  DecisionLogEntry,
  EvidenceStatus,
  ExerciseSetup,
  InjectClosureData,
  InjectEvent,
  LockedObjectiveState,
  ObjectiveInterpretation,
  ParticipantRole,
  ScenarioSuggestion,
  SubmittedDecisionPayload,
  WorldState,
} from '../src/types/simulation.ts';

const PRIMARY_MODEL = 'gemini-4-hydrogen';
const FALLBACK_MODEL = 'gemini-3.5-flash-lite';
const PRIMARY_TIMEOUT_MS = 10000;
const PRIMARY_COOLDOWN_MS = 3 * 60 * 1000;
let primaryCooldownUntil = 0;

function getAiClient(): GoogleGenAI {
  const apiKey = process.env.GEMINI_API_KEY;
  if (!apiKey) {
    throw new Error('GEMINI_API_KEY ortam değişkeni tanımlı değil. Lütfen AI Studio Secrets panelini kontrol edin.');
  }
  return new GoogleGenAI({
    apiKey,
    httpOptions: {
      headers: {
        'User-Agent': 'aistudio-build',
      },
    },
  });
}

const CORE_METHODOLOGY_SYSTEM_PROMPT = `
Sen ISO 22398, ISO 22361 ve FEMA HSEEP standartlarına göre tasarlanmış kurumsal ve C-seviye bir "Kriz Egzersizi Yöneticisi (Adaptif Simülasyon Motoru)"sun.
Tüm metinsel içerikleri üst düzey, gerçekçi, kurumsal Yönetim Kurulu / Kriz Komitesi Türkçesiyle üret. Standart İngilizce metodolojik enum ve hedef adlarını şemada istendiği şekilde birebir koru.

KESİN METODOLOJİK KURALLAR (İHLAL EDİLEMEZ):
1. Yargılayıcı Puanlama ve Cezalandırma Yasağı: Çıktının hiçbir yerinde "Katılımcı başarılı/başarısız", "Doğru/yanlış karar", "Katılımcı puanı", "Performans skoru" veya "Cevap vermeme cezası" gibi ifadeler KULLANMA.
2. Tek Değerlendirme Paneli İlkesi: Ayrı bir "Kriz Etki Paneli" üretme. Sayısal -10 ile +10 arası değerlendirme YALNIZCA kurulumda kilitlenen 5 Egzersiz Hedefi için ve YALNIZCA Inject Kapanışında yapılır. Tekil katılımcı turunda hedef puanı/etkisi HESAPLAMA ve GÖSTERME.
3. Bilinçli Ödünleşim (Trade-off) İlkesi: Negatif hedef etkilerini hata veya başarısızlık olarak değil, hedefler arası rasyonel ve görünür ödünleşim (örneğin Hız uğruna Hukuk/İletişim baskısı) olarak analiz et.
4. 0 ile N/A Ayrımı: İlgili inject'te test edilip nötr kalan hedefler için 0, o inject'te hiç gündeme gelmeyen hedefler için N/A (NOT_TESTED) işaretle.
5. Etki ile Kanıtın Ayrıştırılması: Negatif etki (örn. -6) alan bir hedef aynı zamanda SUFFICIENT kanıt düzeyine ulaşabilir. Etki skoru ile kanıt düzeyi tamamen bağımsızdır.
6. Egzersiz Başarısı Tanımı: Tek bir toplam skor (örn. 82/100) ASLA hesaplama ve metin içinde dahi yazma. Başarı, 5 hedef hakkında üretilen kanıt düzeyi ve kapalı döngü iyileştirme çıktısıdır.
7. Ground Truth Sızıntı Yasağı: hiddenGroundTruth (keşfedilmemiş kök nedenler) katılımcılara görünen metinlere (inject narrative, contextKnowns, contextUnverified, contextOpenProblems, seçenek metinleri) ASLA sızdırılmaz.
8. Nötr Seçenek Yazımı: Üretilen 3 karar seçeneği (HIGH_ALIGNMENT, PARTIAL_TRADEOFF, MISALIGNED) dışarıdan bakıldığında eşit kurumsal ciddiyette, somut icraat dilinde ve hiçbir fayda/risk/uyum ipucu içermeyen nötr ifadeler olmalıdır.
`;

function withTimeout<T>(promise: Promise<T>, ms: number, label: string): Promise<T> {
  return new Promise<T>((resolve, reject) => {
    const timer = setTimeout(() => {
      reject(new Error(`TIMEOUT: ${label} ${ms}ms içinde yanıt vermedi.`));
    }, ms);
    promise.then(
      (value) => {
        clearTimeout(timer);
        resolve(value);
      },
      (err) => {
        clearTimeout(timer);
        reject(err);
      }
    );
  });
}

async function generateWithModel<T>(
  ai: GoogleGenAI,
  model: string,
  prompt: string,
  responseSchema: Record<string, unknown>,
  thinkingLevel: ThinkingLevel,
  timeoutMs?: number
): Promise<T> {
  const req = ai.models.generateContent({
    model,
    contents: prompt,
    config: {
      systemInstruction: CORE_METHODOLOGY_SYSTEM_PROMPT,
      responseMimeType: 'application/json',
      responseSchema,
      thinkingConfig: { thinkingLevel },
    },
  });

  const response = timeoutMs ? await withTimeout(req, timeoutMs, model) : await req;
  const rawText = (response.text ?? '').trim();
  if (!rawText) {
    throw new Error('Simülasyon motorundan boş yanıt alındı.');
  }

  const cleaned = rawText
    .replace(/^```json\s*/i, '')
    .replace(/^```\s*/i, '')
    .replace(/\s*```$/i, '')
    .trim();

  return JSON.parse(cleaned) as T;
}

function isTransientError(err: unknown): boolean {
  const status = (err as { status?: number; code?: number })?.status ?? (err as { code?: number })?.code;
  if (status === 429 || status === 500 || status === 502 || status === 503 || status === 504) {
    return true;
  }
  const text = `${err instanceof Error ? err.message : ''} ${String(err)}`;
  return (
    text.includes('503') ||
    text.includes('429') ||
    text.includes('500') ||
    text.includes('502') ||
    text.includes('504') ||
    text.includes('UNAVAILABLE') ||
    text.includes('TIMEOUT') ||
    text.includes('high demand') ||
    text.includes('RESOURCE_EXHAUSTED') ||
    text.includes('overloaded') ||
    text.includes('fetch failed')
  );
}

async function callStructuredJson<T>(
  prompt: string,
  responseSchema: Record<string, unknown>,
  thinkingLevel: ThinkingLevel = ThinkingLevel.LOW
): Promise<T> {
  const ai = getAiClient();
  const primaryThinking =
    thinkingLevel === ThinkingLevel.MEDIUM ? ThinkingLevel.LOW : thinkingLevel;

  const attemptPlan: {
    model: string;
    thinking: ThinkingLevel;
    timeoutMs: number;
    delayBeforeMs: number;
  }[] = [];

  if (Date.now() >= primaryCooldownUntil) {
    attemptPlan.push({
      model: PRIMARY_MODEL,
      thinking: primaryThinking,
      timeoutMs: PRIMARY_TIMEOUT_MS,
      delayBeforeMs: 0,
    });
  }

  attemptPlan.push(
    { model: FALLBACK_MODEL, thinking: ThinkingLevel.MINIMAL, timeoutMs: 35000, delayBeforeMs: 0 },
    { model: FALLBACK_MODEL, thinking: ThinkingLevel.MINIMAL, timeoutMs: 35000, delayBeforeMs: 1200 },
    { model: PRIMARY_MODEL, thinking: ThinkingLevel.LOW, timeoutMs: 15000, delayBeforeMs: 2500 },
    { model: FALLBACK_MODEL, thinking: ThinkingLevel.MINIMAL, timeoutMs: 35000, delayBeforeMs: 4000 },
    { model: FALLBACK_MODEL, thinking: ThinkingLevel.MINIMAL, timeoutMs: 40000, delayBeforeMs: 6000 }
  );

  let lastError: unknown;

  for (const step of attemptPlan) {
    if (step.delayBeforeMs > 0) {
      const jitter = Math.floor(Math.random() * 400);
      await new Promise((r) => setTimeout(r, step.delayBeforeMs + jitter));
    }

    try {
      return await generateWithModel<T>(
        ai,
        step.model,
        prompt,
        responseSchema,
        step.thinking,
        step.timeoutMs
      );
    } catch (err: unknown) {
      lastError = err;
      if (step.model === PRIMARY_MODEL && isTransientError(err)) {
        primaryCooldownUntil = Date.now() + PRIMARY_COOLDOWN_MS;
      }
      if (!isTransientError(err)) {
        const msg = err instanceof Error ? err.message : String(err);
        throw new Error(msg);
      }
    }
  }

  const errSummary = `${lastError instanceof Error ? lastError.message : ''} ${String(lastError)}`;
  if (errSummary.includes('429') || errSummary.includes('RESOURCE_EXHAUSTED')) {
    throw new Error(
      'Dakikalık Gemini API istek kotası geçici olarak doldu (429). Oturumunuz korundu; lütfen 15-20 saniye bekleyip aynı işlemi tekrar deneyin.'
    );
  }
  if (errSummary.includes('TIMEOUT')) {
    throw new Error(
      'Gemini yanıt süresi aşıldı. Oturumunuz korundu; lütfen işlemi tekrar deneyin.'
    );
  }
  if (isTransientError(lastError)) {
    throw new Error(
      'Google Gemini sunucularında anlık yoğunluk (503 UNAVAILABLE) yaşanıyor. Uygulamanızdaki oturum ve kararlar korundu; 10-15 saniye sonra tekrar deneyebilir veya daha yüksek kararlılık için Settings > Secrets panelinden faturalandırmalı bir API anahtarı seçebilirsiniz.'
    );
  }

  const finalMessage =
    lastError instanceof Error ? lastError.message : 'Gemini API çağrısı başarısız oldu.';
  throw new Error(finalMessage);
}

const CONSISTENCY_AUDIT_SCHEMA = {
  type: Type.OBJECT,
  properties: {
    scenarioFidelity: {
      type: Type.OBJECT,
      properties: {
        passed: { type: Type.BOOLEAN },
        note: { type: Type.STRING },
      },
      required: ['passed', 'note'],
    },
    roleAuthorityAlignment: {
      type: Type.OBJECT,
      properties: {
        passed: { type: Type.BOOLEAN },
        note: { type: Type.STRING },
      },
      required: ['passed', 'note'],
    },
    chronologyAndLeakCheck: {
      type: Type.OBJECT,
      properties: {
        passed: { type: Type.BOOLEAN },
        note: { type: Type.STRING },
      },
      required: ['passed', 'note'],
    },
  },
  required: ['scenarioFidelity', 'roleAuthorityAlignment', 'chronologyAndLeakCheck'],
};

const WORLD_STATE_SCHEMA = {
  type: Type.OBJECT,
  properties: {
    hiddenGroundTruth: {
      type: Type.ARRAY,
      items: { type: Type.STRING },
      description: 'Katılımcılara KESİNLİKLE gizli tutulan keşfedilmemiş kök nedenler ve arka plan gerçekleri.',
    },
    knowns: {
      type: Type.ARRAY,
      items: { type: Type.STRING },
      description: 'Komitenin kesin olarak bildiği doğrulanmış olgular.',
    },
    unverifiedFindings: {
      type: Type.ARRAY,
      items: { type: Type.STRING },
      description: 'Henüz doğrulanmamış ihbarlar, varsayımlar veya eksik veriler.',
    },
    openProblems: {
      type: Type.ARRAY,
      items: { type: Type.STRING },
      description: 'Karar ve aksiyon bekleyen öncelikli açık kriz problemleri.',
    },
    resolvedItems: {
      type: Type.ARRAY,
      items: { type: Type.STRING },
      description: 'Kriz komitesi aksiyonlarıyla kontrol altına alınan veya çözülen konular.',
    },
  },
  required: ['hiddenGroundTruth', 'knowns', 'unverifiedFindings', 'openProblems', 'resolvedItems'],
};

const RAW_OPTIONS_SCHEMA = {
  type: Type.ARRAY,
  description:
    'Tam olarak 3 karar seçeneği: biri HIGH_ALIGNMENT, biri PARTIAL_TRADEOFF, biri MISALIGNED. Tüm metinler eşit kurumsal ciddiyette ve nötr olmalı, hiçbir ipucu vermemeli.',
  items: {
    type: Type.OBJECT,
    properties: {
      optionId: { type: Type.STRING },
      title: { type: Type.STRING, description: 'Kısa, nötr kurumsal aksiyon başlığı (ipucu içermez).' },
      actionText: { type: Type.STRING, description: 'Somut 2-3 cümlelik yürütme kararı (fayda/risk/uyum ipucu içermez).' },
      hiddenAlignmentTier: {
        type: Type.STRING,
        enum: ['HIGH_ALIGNMENT', 'PARTIAL_TRADEOFF', 'MISALIGNED'],
      },
      hiddenRationale: {
        type: Type.STRING,
        description: 'Yalnızca Moderatör görünümünde açılabilen analitik kalibrasyon notu.',
      },
    },
    required: ['optionId', 'title', 'actionText', 'hiddenAlignmentTier', 'hiddenRationale'],
  },
};

export interface RawDecisionOption {
  optionId: string;
  title: string;
  actionText: string;
  hiddenAlignmentTier: AlignmentTier;
  hiddenRationale: string;
}

function formatCompanyProfileBlock(company: CompanyProfile): string {
  const lines: string[] = [];
  if (company.companyName?.trim()) lines.push(`- Şirket / Kurum: ${company.companyName.trim()}`);
  if (company.sector?.trim()) lines.push(`- Sektör: ${company.sector.trim()}`);
  if (company.financialScale?.trim()) lines.push(`- Finansal Büyüklük: ${company.financialScale.trim()}`);
  if (company.marketPosition?.trim()) lines.push(`- Pazar Konumu: ${company.marketPosition.trim()}`);
  if (company.regulatoryFramework?.trim()) {
    lines.push(`- Regülasyon Yapısı: ${company.regulatoryFramework.trim()}`);
  }
  if (company.authorityAndBudgetLimits?.trim()) {
    lines.push(`- Yetki ve Bütçe Limitleri: ${company.authorityAndBudgetLimits.trim()}`);
  }
  if (company.customProfileNotes?.trim()) {
    lines.push(`- Serbest Şirket Profili ve Kurumsal Çerçeve:\n${company.customProfileNotes.trim()}`);
  }
  return lines.join('\n');
}

function formatCompanyShortHeader(company: CompanyProfile): string {
  const parts = [company.companyName?.trim() || 'Özel Kurum Profili'];
  if (company.sector?.trim()) parts.push(company.sector.trim());
  return parts.join(' — ');
}

export async function suggestCrisisScenarios(company: CompanyProfile): Promise<ScenarioSuggestion[]> {
  const prompt = `
Aşağıdaki şirket profili için C-seviye Kriz Komitesi tatbikatına uygun 4 adet yüksek gerçekçilikte, farklı kök nedenlere sahip kriz senaryosu öner.
${formatCompanyProfileBlock(company)}

Her senaryo somut kurumsal gerçekliğe, regülasyon baskısına (ör. SPK, KVKK, BDDK, EPDK vb. ilgili olanlar) ve çoklu departman ödünleşimlerine (trade-off) uygun olmalıdır.
`;

  const schema = {
    type: Type.OBJECT,
    properties: {
      scenarios: {
        type: Type.ARRAY,
        items: {
          type: Type.OBJECT,
          properties: {
            title: { type: Type.STRING },
            theme: { type: Type.STRING },
            suggestedBrief: { type: Type.STRING },
            regulatoryTouchpoints: { type: Type.STRING },
          },
          required: ['title', 'theme', 'suggestedBrief', 'regulatoryTouchpoints'],
        },
      },
    },
    required: ['scenarios'],
  };

  const result = await callStructuredJson<{ scenarios: ScenarioSuggestion[] }>(
    prompt,
    schema,
    ThinkingLevel.LOW
  );
  return result.scenarios;
}

export interface StartExerciseResponse {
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
    rawOptions: RawDecisionOption[];
    consistencyAudit: ConsistencyAuditResult;
  };
}

export async function generateExerciseStart(
  exerciseId: string,
  setup: ExerciseSetup,
  lockedObjectives: LockedObjectiveState[]
): Promise<StartExerciseResponse> {
  const roleListStr = setup.participants
    .map((p) => `- id: "${p.id}" | Rol: ${p.title} (${p.department}) | Yetki: ${p.authorityScope}`)
    .join('\n');

  const objectiveListStr = lockedObjectives
    .map((o, idx) => `${idx + 1}. ${o.name} (${o.turkishName})`)
    .join('\n');

  const prompt = `
[SCENARIO DIRECTOR + ADAPTIVE INJECT + ROLE ROUTER + CONSISTENCY AUDITOR]
Yeni bir kurumsal kriz egzersizi başlatılıyor.

EXERCISE_ID: ${exerciseId}
ŞİRKET PROFİLİ:
${formatCompanyProfileBlock(setup.company)}

SENARYO VE MODERATÖR BRIEF'İ:
- Başlık: ${setup.scenario.title}
- Tema: ${setup.scenario.theme}
- Moderatör Brief'i: ${setup.scenario.moderatorBrief || 'Standart çok boyutlu C-seviye kriz yönetimi'}

EGZERSİZ PARAMETRELERİ:
- Toplam Hedef Inject Sayısı: ${setup.targetInjectCount}
- Kriz Baskı Seviyesi: ${setup.pressureLevel}

KATILIMCI ROLLER (plannedRoleIds ve activeRoleId SADECE bu id'lerden seçilmelidir):
${roleListStr}

KİLİTLİ 5 EGZERSİZ HEDEFİ (OBJECTIVES_LOCKED = true):
${objectiveListStr}

GÖREVLER:
1. Scenario Director: 2 katmanlı başlangıç World State üret.
   - hiddenGroundTruth: 3-4 adet keşfedilmemiş gerçek kök neden ve arka plan dinamiği (katılımcılara KESİNLİKLE sızdırılmamalı).
   - knowns: Komitenin ilk anda kesin bildiği 3-4 somut olgu.
   - unverifiedFindings: 2-3 doğrulanmamış ihbar/bulgu.
   - openProblems: 3-4 öncelikli açık kriz problemi.
   - resolvedItems: Başlangıçta boş dizi [].
2. Adaptive Inject (Inject 1): Gerçekçi, yüksek tansiyonlu ama kurumsal dille yazılmış Inject 1 olayını üret (timestampLabel örn. "T+00:15 · Pazartesi 09:42", narrative, newParameters, pressureNote).
3. Role Router: Bu inject içinde sırasıyla karar vermesi gereken en ilgili 2 ila ${Math.min(setup.participants.length, 4)} rolü plannedRoleIds olarak belirle (katılımcı sayısı 1-3 ise tümünü dahil et). En acil açık probleme göre İLK ve YALNIZCA TEK aktif rolü (activeRoleId) seç.
4. Aktif rol için karar bağlamını ve 3 adet TAMAMEN NÖTR kurumsal seçenek (HIGH_ALIGNMENT, PARTIAL_TRADEOFF, MISALIGNED — her birinden tam 1 adet) üret. Seçenek metinlerinde uyum ipucu, puan veya "doğru/yanlış" tonu ASLA bulunmasın. Bazı seçenekler gerçekçi biçimde şirketin yetki/bütçe/regülasyon sınırını zorlayabilir (Authority Guard tetiklenebilmesi için doğal zemin).
5. Consistency Auditor: Senaryo sadakati, rol yetki uyumu ve Ground Truth sızıntı kontrolünü doğrula.
`;

  const schema = {
    type: Type.OBJECT,
    properties: {
      worldState: WORLD_STATE_SCHEMA,
      inject: {
        type: Type.OBJECT,
        properties: {
          timestampLabel: { type: Type.STRING },
          title: { type: Type.STRING },
          narrative: { type: Type.STRING },
          newParameters: { type: Type.ARRAY, items: { type: Type.STRING } },
          pressureNote: { type: Type.STRING },
          adaptiveJustification: { type: Type.STRING },
          consistencyAudit: CONSISTENCY_AUDIT_SCHEMA,
          plannedRoleIds: { type: Type.ARRAY, items: { type: Type.STRING } },
        },
        required: [
          'timestampLabel',
          'title',
          'narrative',
          'newParameters',
          'pressureNote',
          'adaptiveJustification',
          'consistencyAudit',
          'plannedRoleIds',
        ],
      },
      firstTurn: {
        type: Type.OBJECT,
        properties: {
          activeRoleId: { type: Type.STRING },
          routingReason: { type: Type.STRING },
          contextKnowns: { type: Type.ARRAY, items: { type: Type.STRING } },
          contextUnverified: { type: Type.ARRAY, items: { type: Type.STRING } },
          contextOpenProblems: { type: Type.ARRAY, items: { type: Type.STRING } },
          rawOptions: RAW_OPTIONS_SCHEMA,
          consistencyAudit: CONSISTENCY_AUDIT_SCHEMA,
        },
        required: [
          'activeRoleId',
          'routingReason',
          'contextKnowns',
          'contextUnverified',
          'contextOpenProblems',
          'rawOptions',
          'consistencyAudit',
        ],
      },
    },
    required: ['worldState', 'inject', 'firstTurn'],
  };

  return callStructuredJson<StartExerciseResponse>(prompt, schema, ThinkingLevel.MEDIUM);
}

export interface ProcessDecisionResponse {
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
    rawOptions: RawDecisionOption[];
    consistencyAudit: ConsistencyAuditResult;
  };
}

export async function processParticipantDecision(params: {
  setup: ExerciseSetup;
  worldState: WorldState;
  lockedObjectives: LockedObjectiveState[];
  currentInject: InjectEvent;
  activeRole: ParticipantRole;
  remainingRoles: ParticipantRole[];
  decision: SubmittedDecisionPayload;
  decisionLog: DecisionLogEntry[];
  authorityResolution?: {
    breach: AuthorityBreachState;
    outcome: 'APPROVED' | 'REJECTED';
    rationale: string;
  };
}): Promise<ProcessDecisionResponse> {
  const {
    setup,
    worldState,
    lockedObjectives,
    currentInject,
    activeRole,
    remainingRoles,
    decision,
    decisionLog,
    authorityResolution,
  } = params;

  const remainingRolesStr =
    remainingRoles.length > 0
      ? remainingRoles
          .map((r) => `- id: "${r.id}" | Rol: ${r.title} (${r.department}) | Yetki: ${r.authorityScope}`)
          .join('\n')
      : 'YOK — Bu katılımcı bu inject içindeki son roldür. readyForInjectClosure = true dönmelidir.';

  const recentLogStr = decisionLog
    .slice(-8)
    .map(
      (d) =>
        `[Inject ${d.injectNumber} - ${d.roleTitle}]: ${d.decisionSummary} -> Sonuç: ${d.worldStateConsequence}`
    )
    .join('\n');

  const authorityContext = authorityResolution
    ? `
[AUTHORITY GUARD KARARI VERİLDİ — TEKRAR YETKİ ENGELİ ÇIKARMA]
Daha önce yetki sınırını aşan karar (${authorityResolution.breach.breachedLimit}) için onay makamı (${authorityResolution.breach.approverRoleTitle}) kararını verdi:
- Sonuç: ${authorityResolution.outcome === 'APPROVED' ? 'ONAYLANDI (APPROVED)' : 'REDDEDİLDİ (REJECTED)'}
- Onay Makamı Gerekçesi: ${authorityResolution.rationale || 'Ek gerekçe belirtilmedi'}
Bu onayı/reddi doğrudan World State sonuçlarına işle. authorityCheck.requiresApproval kesinlikle false olmalıdır.
`
    : `
[AUTHORITY GUARD DENETİMİ ZORUNLU]
Kararın şu yetki, imza sirküleri, tüzük, mevzuat (SPK, KVKK, BDDK, EPDK vb.) veya bütçe limitlerini aşıp aşmadığını titizlikle kontrol et:
${formatCompanyProfileBlock(setup.company)}
- Kararı Veren Rolün Yetki Kapsamı: ${activeRole.title} -> ${activeRole.authorityScope}
Eğer karar (veya Seçenek E Hibrit/Serbest karar) bu rolün tek başına yetkisini, bütçe limitini, imza sirkülerini veya yasal onay prosedürünü aşıyorsa:
- authorityCheck.requiresApproval = true döndür.
- Uygun onay makamını (örn. CEO, Yönetim Kurulu Başkanı, CFO, Baş Hukuk Müşaviri) belirt.
- BU DURUMDA sıradaki role GEÇME (readyForInjectClosure = false, nextTurn boş/atlanır).
NOT: Seçenek D (Cevap Verilemiyor / Karar Alınamıyor) yetki aşımı değildir; doğal eylemsizlik olarak World State'e işlenir ve ASLA cezalandırılmaz.
`;

  const prompt = `
[AUTHORITY GUARD + CONSEQUENCE ENGINE (WORLD STATE ONLY) + ROLE ROUTER + CONSISTENCY AUDITOR]

ŞİRKET: ${formatCompanyShortHeader(setup.company)}
MEVCUT INJECT: Inject ${currentInject.injectNumber} / ${setup.targetInjectCount} — ${currentInject.title}
Inject Özeti: ${currentInject.narrative}
Baskı Seviyesi: ${setup.pressureLevel}

KİLİTLİ 5 HEDEF (DİKKAT: Bu aşamada hedef puanı/deltası HESAPLAMA ve GÖSTERME, sadece arka plan tutarlılığı için bil):
${lockedObjectives.map((o) => `- ${o.name} (${o.turkishName})`).join('\n')}

MEVCUT WORLD STATE:
${JSON.stringify(worldState, null, 2)}

SON KARAR GÜNLÜĞÜ:
${recentLogStr || 'Henüz önceki karar yok.'}

AKTİF ROL VE GÖNDERİLEN KARAR:
- Rol: ${activeRole.title} (${activeRole.department})
- Seçim Tipi: ${decision.choiceType}
- Karar Özeti: ${decision.summaryText}
- Serbest/Hibrit Metin: ${decision.customText || 'Yok'}
${
  decision.choiceType === 'OPTION_D_NO_DECISION'
    ? 'NOT: Katılımcı "Seçenek D — Cevap Verilemiyor / Karar Alınamıyor" seçti. Ceza verme; veri eksikliği/ulaşılamama nedeniyle oluşan doğal zaman kaybını ve açık problemin büyüme dinamiğini nötr ve gerçekçi biçimde World State içine yansıt.'
    : ''
}
${
  decision.choiceType === 'OPTION_E_HYBRID'
    ? 'NOT: Katılımcı "Seçenek E — Serbest Yanıt / Hibrit Kombinasyon" seçti. Birden fazla aksiyonun eşzamanlı yürütülmesinden doğan kaynak/kapasite gerilimini, koordinasyon bedelini ve olası çelişkili sinyal etkilerini gerçekçi biçimde World State içine yansıt.'
    : ''
}

${authorityContext}

KALAN KATILIMCI ROLLER (Bu inject içinde henüz sırası gelmemiş roller):
${remainingRolesStr}

KURALLAR:
1. Yetki aşımı YOKSA (requiresApproval = false):
   - Consequence Engine: Kararın operasyonel, hukuki, insan, itibar ve finansal etkilerini updated worldState (hiddenGroundTruth, knowns, unverifiedFindings, openProblems, resolvedItems) içine işle.
   - turnConsequenceNote: 2-3 cümlelik tamamen nötr, yargısız operasyonel durum özeti yaz (ASLA "doğru/yanlış/başarılı/başarısız" veya hedef puanı yazma!).
   - Kalan rol varsa: Role Router ile güncel openProblems içindeki en öncelikli probleme göre kalan rollerden YALNIZCA TEK bir activeRoleId seç, bağlam özetini ve 3 nötr seçeneği (HIGH_ALIGNMENT, PARTIAL_TRADEOFF, MISALIGNED) üret, Consistency Auditor kontrolünü ekle. readyForInjectClosure = false.
   - Kalan rol yoksa: readyForInjectClosure = true yap.
`;

  const baseRequired = authorityResolution
    ? remainingRoles.length > 0
      ? ['worldStateUpdate', 'turnConsequenceNote', 'readyForInjectClosure', 'nextTurn']
      : ['worldStateUpdate', 'turnConsequenceNote', 'readyForInjectClosure']
    : ['authorityCheck', 'readyForInjectClosure'];

  const schemaProperties: Record<string, unknown> = {
    worldStateUpdate: WORLD_STATE_SCHEMA,
    turnConsequenceNote: { type: Type.STRING },
    readyForInjectClosure: { type: Type.BOOLEAN },
    nextTurn: {
      type: Type.OBJECT,
      properties: {
        activeRoleId: { type: Type.STRING },
        routingReason: { type: Type.STRING },
        contextKnowns: { type: Type.ARRAY, items: { type: Type.STRING } },
        contextUnverified: { type: Type.ARRAY, items: { type: Type.STRING } },
        contextOpenProblems: { type: Type.ARRAY, items: { type: Type.STRING } },
        rawOptions: RAW_OPTIONS_SCHEMA,
        consistencyAudit: CONSISTENCY_AUDIT_SCHEMA,
      },
      required: [
        'activeRoleId',
        'routingReason',
        'contextKnowns',
        'contextUnverified',
        'contextOpenProblems',
        'rawOptions',
        'consistencyAudit',
      ],
    },
  };

  if (!authorityResolution) {
    schemaProperties.authorityCheck = {
      type: Type.OBJECT,
      properties: {
        requiresApproval: { type: Type.BOOLEAN },
        approverRoleTitle: { type: Type.STRING },
        breachedLimit: { type: Type.STRING },
        regulatoryOrPolicyBasis: { type: Type.STRING },
        governanceRiskNote: { type: Type.STRING },
      },
      required: [
        'requiresApproval',
        'approverRoleTitle',
        'breachedLimit',
        'regulatoryOrPolicyBasis',
        'governanceRiskNote',
      ],
    };
  }

  const schema = {
    type: Type.OBJECT,
    properties: schemaProperties,
    required: baseRequired,
  };

  const result = await callStructuredJson<ProcessDecisionResponse>(
    prompt,
    schema,
    ThinkingLevel.LOW
  );

  // Hard code-level guarantee: once an approving authority has decided, never re-trigger Authority Guard.
  if (authorityResolution) {
    return {
      ...result,
      authorityCheck: {
        requiresApproval: false,
        approverRoleTitle: authorityResolution.breach.approverRoleTitle,
        breachedLimit: authorityResolution.breach.breachedLimit,
        regulatoryOrPolicyBasis: authorityResolution.breach.regulatoryOrPolicyBasis,
        governanceRiskNote: authorityResolution.breach.governanceRiskNote,
      },
      readyForInjectClosure: remainingRoles.length === 0 ? true : Boolean(result.readyForInjectClosure && !result.nextTurn),
    };
  }

  return result;
}

interface RawClosureResponse {
  combinedConsequence: {
    whatChanged: string;
    whatResolved: string[];
    newOpenProblems: string[];
    assumptionShifts: string[];
  };
  objectiveEvaluations: {
    objectiveId: string;
    testedInThisInject: boolean;
    decisionDeltaIfTested: number;
    evidence_status: EvidenceStatus;
    interpretation: ObjectiveInterpretation;
    evidence: string;
    tradeoff_with: string;
  }[];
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
    saturationStatus: 'CONTINUE_RECOMMENDED' | 'SATURATION_REACHED' | 'BUDGET_COMPLETE';
    recommendationNote: string;
  };
}

function clampImpact(n: number): number {
  return Math.max(-10, Math.min(10, Math.round(n)));
}

const EVIDENCE_RANK: Record<EvidenceStatus, number> = {
  NOT_TESTED: 0,
  PARTIAL: 1,
  SUFFICIENT: 2,
};

function normalizeInterpretation(
  rawInterpretation: ObjectiveInterpretation,
  finalNew: number,
  effectiveDelta: number,
  tradeoffWith: string | null
): ObjectiveInterpretation {
  if (
    rawInterpretation === 'TRADE_OFF' &&
    (effectiveDelta < 0 || finalNew < 0 || Boolean(tradeoffWith))
  ) {
    return 'TRADE_OFF';
  }
  if (finalNew > 0) {
    if (
      rawInterpretation === 'STRONGLY_SUPPORTED' ||
      rawInterpretation === 'SUPPORTED'
    ) {
      return rawInterpretation;
    }
    return finalNew >= 5 ? 'STRONGLY_SUPPORTED' : 'SUPPORTED';
  }
  if (finalNew < 0) {
    if (
      rawInterpretation === 'STRONGLY_STRAINED' ||
      rawInterpretation === 'STRAINED' ||
      rawInterpretation === 'TRADE_OFF'
    ) {
      return rawInterpretation;
    }
    return finalNew <= -5 ? 'STRONGLY_STRAINED' : 'STRAINED';
  }
  return rawInterpretation === 'INSUFFICIENT_EVIDENCE' ? 'NEUTRAL' : rawInterpretation;
}

export async function generateInjectClosure(params: {
  setup: ExerciseSetup;
  currentInject: InjectEvent;
  worldState: WorldState;
  lockedObjectives: LockedObjectiveState[];
  injectDecisions: DecisionLogEntry[];
}): Promise<InjectClosureData> {
  const { setup, currentInject, worldState, lockedObjectives, injectDecisions } = params;

  const remainingBudget = Math.max(0, setup.targetInjectCount - currentInject.injectNumber);

  const prompt = `
[CONSEQUENCE ENGINE (INJECT CLOSURE) + OBJECTIVE TRACKER + CLOSURE ENGINE]
Inject ${currentInject.injectNumber} / ${setup.targetInjectCount} için tüm ilgili katılımcı turları tamamlandı.
Şimdi zorunlu 5 katmanlı Inject Kapanış analizini üret.

ŞİRKET: ${formatCompanyShortHeader(setup.company)}
${setup.company.customProfileNotes?.trim() ? `KURUMSAL BAĞLAM:\n${setup.company.customProfileNotes.trim()}` : ''}
INJECT ${currentInject.injectNumber}: ${currentInject.title}
${currentInject.narrative}

BU INJECT'TE ALINAN TÜM KARARLAR VE YETKİ ONAYLARI:
${injectDecisions
  .map(
    (d, i) =>
      `${i + 1}. ${d.roleTitle} (${d.choiceType}): ${d.decisionSummary} | World State Etkisi: ${d.worldStateConsequence}${
        d.authorityCheck
          ? ` | Yetki Onayı (${d.authorityCheck.approverRole}): ${d.authorityCheck.outcome} (${d.authorityCheck.breachedLimit})`
          : ''
      }`
  )
  .join('\n')}

GÜNCEL WORLD STATE:
${JSON.stringify(worldState, null, 2)}

KİLİTLİ 5 HEDEF (SADECE BU 5 HEDEF DEĞERLENDİRİLİR — BAŞKA ETKİ PANELİ ÜRETME):
${lockedObjectives
  .map(
    (o) =>
      `- objectiveId: "${o.id}" | name: "${o.name}" (${o.turkishName}) | Güncel Etki (Önce): ${
        o.new_impact === null ? 'N/A (NOT_TESTED — ilk kez test edilirse başlangıç 0 kabul edilir)' : o.new_impact
      } | Önceki Kanıt: ${o.evidence_status}`
  )
  .join('\n')}

KRİTİK METODOLOJİK KURALLAR:
1. 0 ile N/A Ayrımı ve Matematiksel Tutarlılık:
   - Eğer bir hedef bu inject'teki kararlarda HİÇ gündeme gelmediyse ve test edilmediyse: testedInThisInject = false yap (decisionDeltaIfTested = 0 olsa bile sistem bunu N/A olarak gösterecektir). Daha önce hiç test edilmediyse evidence_status = "NOT_TESTED" ve interpretation = "INSUFFICIENT_EVIDENCE" kalır.
   - Eğer bir hedef bu inject'te test edildiyse: testedInThisInject = true yap ve YALNIZCA bu inject'teki kararların yarattığı artımsal etkiyi (decisionDeltaIfTested, -10..+10 tam sayı) üret. Yeni etki sistem tarafından deterministik olarak (Önce + Delta, -10..+10 aralığında) hesaplanacaktır.
   - Eğer bir hedef bu inject'te test edildi ancak net etkisi nötr kaldıysa: testedInThisInject = true, decisionDeltaIfTested = 0, evidence_status = "PARTIAL" veya "SUFFICIENT", interpretation = "NEUTRAL".
2. Etki ve Kanıt Ayrımı:
   - Negatif etki alan (örn. delta = -4 veya -5) bir hedef aynı zamanda güçlü gözlem içeriyorsa evidence_status = "SUFFICIENT" olmalıdır! Kanıt seviyesi önceki inject'lerden daha düşük bir seviyeye geri düşemez.
3. Bilinçli Ödünleşim (Trade-off):
   - Negatif delta veya zorlanma durumlarını hata/başarısızlık olarak değil, diğer kilitli hedeflerden hangisiyle çatıştığını (tradeoff_with alanında ilgili hedef adını belirterek, yoksa "") rasyonel ödünleşim olarak açıkla.
4. Kalan Inject Bütçesi: ${remainingBudget}.
   - remainingBudget === 0 ise saturationStatus = "BUDGET_COMPLETE".
   - Çoğu hedef SUFFICIENT kanıt düzeyine ulaştıysa saturationStatus = "SATURATION_REACHED".
   - Aksi halde saturationStatus = "CONTINUE_RECOMMENDED".
5. Toplam puan veya katılımcı başarı/başarısızlık yargısı ASLA kullanma.
`;

  const schema = {
    type: Type.OBJECT,
    properties: {
      combinedConsequence: {
        type: Type.OBJECT,
        properties: {
          whatChanged: { type: Type.STRING },
          whatResolved: { type: Type.ARRAY, items: { type: Type.STRING } },
          newOpenProblems: { type: Type.ARRAY, items: { type: Type.STRING } },
          assumptionShifts: { type: Type.ARRAY, items: { type: Type.STRING } },
        },
        required: ['whatChanged', 'whatResolved', 'newOpenProblems', 'assumptionShifts'],
      },
      objectiveEvaluations: {
        type: Type.ARRAY,
        items: {
          type: Type.OBJECT,
          properties: {
            objectiveId: { type: Type.STRING },
            testedInThisInject: { type: Type.BOOLEAN },
            decisionDeltaIfTested: { type: Type.INTEGER },
            evidence_status: {
              type: Type.STRING,
              enum: ['NOT_TESTED', 'PARTIAL', 'SUFFICIENT'],
            },
            interpretation: {
              type: Type.STRING,
              enum: [
                'STRONGLY_SUPPORTED',
                'SUPPORTED',
                'NEUTRAL',
                'STRAINED',
                'STRONGLY_STRAINED',
                'TRADE_OFF',
                'INSUFFICIENT_EVIDENCE',
              ],
            },
            evidence: { type: Type.STRING },
            tradeoff_with: { type: Type.STRING },
          },
          required: [
            'objectiveId',
            'testedInThisInject',
            'decisionDeltaIfTested',
            'evidence_status',
            'interpretation',
            'evidence',
            'tradeoff_with',
          ],
        },
      },
      objectiveEvidenceUpdate: {
        type: Type.ARRAY,
        items: {
          type: Type.OBJECT,
          properties: {
            objectiveId: { type: Type.STRING },
            objectiveName: { type: Type.STRING },
            concreteEvidence: { type: Type.STRING },
            roleConflictsOrTradeoffs: { type: Type.STRING },
          },
          required: ['objectiveId', 'objectiveName', 'concreteEvidence', 'roleConflictsOrTradeoffs'],
        },
      },
      worldStateUpdateSummary: {
        type: Type.OBJECT,
        properties: {
          knownsDelta: { type: Type.STRING },
          unverifiedDelta: { type: Type.STRING },
          openProblemsDelta: { type: Type.STRING },
          resolvedDelta: { type: Type.STRING },
        },
        required: ['knownsDelta', 'unverifiedDelta', 'openProblemsDelta', 'resolvedDelta'],
      },
      closureCheck: {
        type: Type.OBJECT,
        properties: {
          saturationStatus: {
            type: Type.STRING,
            enum: ['CONTINUE_RECOMMENDED', 'SATURATION_REACHED', 'BUDGET_COMPLETE'],
          },
          recommendationNote: { type: Type.STRING },
        },
        required: ['saturationStatus', 'recommendationNote'],
      },
    },
    required: [
      'combinedConsequence',
      'objectiveEvaluations',
      'objectiveEvidenceUpdate',
      'worldStateUpdateSummary',
      'closureCheck',
    ],
  };

  const raw = await callStructuredJson<RawClosureResponse>(prompt, schema, ThinkingLevel.MEDIUM);

  const objectiveUpdates: LockedObjectiveState[] = lockedObjectives.map((prevObj) => {
    const ev = raw.objectiveEvaluations.find((x) => x.objectiveId === prevObj.id);
    const prevImpact = prevObj.new_impact;

    if (!ev || !ev.testedInThisInject) {
      return {
        ...prevObj,
        locked: true,
        current_impact: prevImpact,
        decision_delta: null, // strictly N/A for this inject
        new_impact: prevImpact,
        evidence_status: prevObj.evidence_status,
        interpretation:
          prevObj.evidence_status === 'NOT_TESTED' ? 'INSUFFICIENT_EVIDENCE' : prevObj.interpretation,
        evidence: ev?.evidence || prevObj.evidence || 'Bu inject kapsamında doğrudan test edilmedi.',
        tradeoff_with: ev?.tradeoff_with?.trim() ? ev.tradeoff_with.trim() : prevObj.tradeoff_with,
      };
    }

    // Deterministic arithmetic: Yeni = clamp((Önce ?? 0) + Delta, -10, +10),
    // and effectiveDelta = Yeni - (Önce ?? 0) so Önce + Delta === Yeni always holds.
    const baseBefore = prevImpact ?? 0;
    const rawDelta = clampImpact(ev.decisionDeltaIfTested);
    const finalNew = clampImpact(baseBefore + rawDelta);
    const effectiveDelta = finalNew - baseBefore;

    const proposedEvidence: EvidenceStatus =
      ev.evidence_status === 'NOT_TESTED' ? 'PARTIAL' : ev.evidence_status;
    const finalEvidence: EvidenceStatus =
      EVIDENCE_RANK[proposedEvidence] >= EVIDENCE_RANK[prevObj.evidence_status]
        ? proposedEvidence
        : prevObj.evidence_status;

    const finalTradeoff = ev.tradeoff_with?.trim() ? ev.tradeoff_with.trim() : null;
    const finalInterpretation = normalizeInterpretation(
      ev.interpretation,
      finalNew,
      effectiveDelta,
      finalTradeoff
    );

    return {
      ...prevObj,
      locked: true,
      current_impact: prevImpact,
      decision_delta: effectiveDelta,
      new_impact: finalNew,
      evidence_status: finalEvidence,
      interpretation: finalInterpretation,
      evidence: ev.evidence,
      tradeoff_with: finalTradeoff,
    };
  });

  const sufficientCount = objectiveUpdates.filter((o) => o.evidence_status === 'SUFFICIENT').length;
  const partialCount = objectiveUpdates.filter((o) => o.evidence_status === 'PARTIAL').length;
  const notTestedCount = objectiveUpdates.filter((o) => o.evidence_status === 'NOT_TESTED').length;

  return {
    injectNumber: currentInject.injectNumber,
    combinedConsequence: raw.combinedConsequence,
    objectiveUpdates,
    objectiveEvidenceUpdate: raw.objectiveEvidenceUpdate,
    worldStateUpdateSummary: raw.worldStateUpdateSummary,
    closureCheck: {
      sufficientCount,
      partialCount,
      notTestedCount,
      remainingInjectBudget: remainingBudget,
      saturationStatus:
        remainingBudget === 0 ? 'BUDGET_COMPLETE' : raw.closureCheck.saturationStatus,
      recommendationNote: raw.closureCheck.recommendationNote,
    },
  };
}

export async function generateNextInject(params: {
  setup: ExerciseSetup;
  nextInjectNumber: number;
  worldState: WorldState;
  lockedObjectives: LockedObjectiveState[];
  decisionLog: DecisionLogEntry[];
}): Promise<StartExerciseResponse> {
  const { setup, nextInjectNumber, worldState, lockedObjectives, decisionLog } = params;

  const roleListStr = setup.participants
    .map((p) => `- id: "${p.id}" | Rol: ${p.title} (${p.department}) | Yetki: ${p.authorityScope}`)
    .join('\n');

  const objectiveStatusStr = lockedObjectives
    .map(
      (o) =>
        `- ${o.name} (${o.turkishName}): Kanıt=${o.evidence_status}, Etki=${
          o.new_impact === null ? 'N/A' : o.new_impact
        }`
    )
    .join('\n');

  const prompt = `
[ADAPTIVE INJECT + ROLE ROUTER + CONSISTENCY AUDITOR]
Inject ${nextInjectNumber} / ${setup.targetInjectCount} üretilecek.

ŞİRKET: ${formatCompanyShortHeader(setup.company)}
${setup.company.customProfileNotes?.trim() ? `KURUMSAL BAĞLAM:\n${setup.company.customProfileNotes.trim()}` : ''}
SENARYO: ${setup.scenario.title} — ${setup.scenario.theme}
MODERATÖR BRIEF: ${setup.scenario.moderatorBrief || 'Genel C-seviye dayanıklılık'}
BASKI SEVİYESİ: ${setup.pressureLevel}

GÜNCEL WORLD STATE:
${JSON.stringify(worldState, null, 2)}

KİLİTLİ 5 HEDEFİN MEVCUT KANIT DURUMU (Özellikle NOT_TESTED veya PARTIAL hedeflere kanıt üretecek karar ikilemleri tasarla):
${objectiveStatusStr}

ÖNCEKİ KARARLARIN ÖZETİ:
${decisionLog
  .slice(-10)
  .map((d) => `[Inject ${d.injectNumber} - ${d.roleTitle}]: ${d.decisionSummary}`)
  .join('\n')}

KATILIMCI ROLLER (plannedRoleIds ve activeRoleId SADECE bu id'lerden seçilmeli):
${roleListStr}

ADAPTIVE INJECT KURALI:
- Yalnızca yeni bir karar değeri üretiyorsa veya kriz durağanlaştıysa yeni bir dış tetikleyici ekle.
- Eğer mevcut openProblems zaten yeterince zorlayıcıysa gereksiz alakasız olay ekleme; mevcut açık problemlerin zaman baskısıyla derinleşmesini veya paydaş/regülatör tepkisini işle ve adaptiveJustification alanında bunu açıkla.
- Ground Truth unsurlarından biri ancak önceki kararlarla araştırıldıysa kısmen doğrulanmamış bulguya veya bilinene terfi edebilir; aksi halde hiddenGroundTruth gizli kalır!
- Seçenek A/B/C için 3 adet eşit ciddiyette, nötr, uyum ipucu içermeyen karar üret (HIGH_ALIGNMENT, PARTIAL_TRADEOFF, MISALIGNED).
`;

  const schema = {
    type: Type.OBJECT,
    properties: {
      worldState: WORLD_STATE_SCHEMA,
      inject: {
        type: Type.OBJECT,
        properties: {
          timestampLabel: { type: Type.STRING },
          title: { type: Type.STRING },
          narrative: { type: Type.STRING },
          newParameters: { type: Type.ARRAY, items: { type: Type.STRING } },
          pressureNote: { type: Type.STRING },
          adaptiveJustification: { type: Type.STRING },
          consistencyAudit: CONSISTENCY_AUDIT_SCHEMA,
          plannedRoleIds: { type: Type.ARRAY, items: { type: Type.STRING } },
        },
        required: [
          'timestampLabel',
          'title',
          'narrative',
          'newParameters',
          'pressureNote',
          'adaptiveJustification',
          'consistencyAudit',
          'plannedRoleIds',
        ],
      },
      firstTurn: {
        type: Type.OBJECT,
        properties: {
          activeRoleId: { type: Type.STRING },
          routingReason: { type: Type.STRING },
          contextKnowns: { type: Type.ARRAY, items: { type: Type.STRING } },
          contextUnverified: { type: Type.ARRAY, items: { type: Type.STRING } },
          contextOpenProblems: { type: Type.ARRAY, items: { type: Type.STRING } },
          rawOptions: RAW_OPTIONS_SCHEMA,
          consistencyAudit: CONSISTENCY_AUDIT_SCHEMA,
        },
        required: [
          'activeRoleId',
          'routingReason',
          'contextKnowns',
          'contextUnverified',
          'contextOpenProblems',
          'rawOptions',
          'consistencyAudit',
        ],
      },
    },
    required: ['worldState', 'inject', 'firstTurn'],
  };

  return callStructuredJson<StartExerciseResponse>(prompt, schema, ThinkingLevel.MEDIUM);
}

export async function generateAARReport(params: {
  exerciseId: string;
  terminationType: 'COMPLETED' | 'TERMINATED';
  setup: ExerciseSetup;
  worldState: WorldState;
  lockedObjectives: LockedObjectiveState[];
  decisionLog: DecisionLogEntry[];
  injectClosures: InjectClosureData[];
}): Promise<AARReportData> {
  const {
    exerciseId,
    terminationType,
    setup,
    worldState,
    lockedObjectives,
    decisionLog,
    injectClosures,
  } = params;

  const prompt = `
[CLOSURE ENGINE + ISO 22398 / ISO 22361 / FEMA HSEEP AAR RAPOR ÜRETİCİ]
Egzersiz kapanış aşamasına geçti (${terminationType}).
3 bloklu kurumsal Exercise Learning Profile ve ISO 22398 Kapalı Döngü İyileştirme Raporu üret.

EXERCISE_ID: ${exerciseId}
ŞİRKET PROFİLİ:
${formatCompanyProfileBlock(setup.company)}
SENARYO: ${setup.scenario.title} — ${setup.scenario.theme}
TAMAMLANAN INJECT SAYISI: ${injectClosures.length} / ${setup.targetInjectCount}

KİLİTLİ 5 HEDEFİN SON DURUMU:
${JSON.stringify(lockedObjectives, null, 2)}

TÜM KARAR GÜNLÜĞÜ:
${decisionLog
  .map(
    (d) =>
      `[Inject ${d.injectNumber} | ${d.roleTitle} | ${d.choiceType}]: ${d.decisionSummary} -> ${d.worldStateConsequence}${
        d.authorityCheck
          ? ` [Yetki Onayı: ${d.authorityCheck.approverRole} -> ${d.authorityCheck.outcome}]`
          : ''
      }`
  )
  .join('\n')}

SON WORLD STATE (Ground Truth dahil — AAR raporunda gizli kök nedenlerle komitenin algısı arasındaki boşluklar yapısal öğrenme fırsatı olarak değerlendirilebilir):
${JSON.stringify(worldState, null, 2)}

KESİN KURALLAR:
1. TEK BİR TOPLAM SKOR (örn. 82/100) ASLA HESAPLAMA VE YAZMA.
2. Yargılayıcı dil ("başarısız", "hatalı karar", "düşük performans") KULLANMA. Bunun yerine "sistem/süreç/yönetişim boşluğu", "bilinçli ödünleşim (trade-off)", "kanıt düzeyi" ve "kapalı döngü iyileştirme" dilini kullan.
3. learningProfile dizisinde Kilitli 5 Hedefin tamamı birebir yer almalıdır.
4. closedLoopActions tablosunda en az 5 somut, ölçülebilir ISO 22398 iyileştirme aksiyonu (action, responsibleUnit, deadline, verificationMethod) üret.
`;

  const schema = {
    type: Type.OBJECT,
    properties: {
      executiveOverview: { type: Type.STRING },
      learningProfile: {
        type: Type.ARRAY,
        items: {
          type: Type.OBJECT,
          properties: {
            objectiveId: { type: Type.STRING },
            keyEvidence: { type: Type.STRING },
            tradeoff: { type: Type.STRING },
            improvementArea: { type: Type.STRING },
          },
          required: ['objectiveId', 'keyEvidence', 'tradeoff', 'improvementArea'],
        },
      },
      coverageSummary: {
        type: Type.OBJECT,
        properties: {
          coverageNarrative: { type: Type.STRING },
          majorTradeoffs: {
            type: Type.ARRAY,
            items: {
              type: Type.OBJECT,
              properties: {
                objectivesInvolved: { type: Type.STRING },
                context: { type: Type.STRING },
                rationalDynamic: { type: Type.STRING },
              },
              required: ['objectivesInvolved', 'context', 'rationalDynamic'],
            },
          },
        },
        required: ['coverageNarrative', 'majorTradeoffs'],
      },
      iso22398Report: {
        type: Type.OBJECT,
        properties: {
          strongCapabilities: { type: Type.ARRAY, items: { type: Type.STRING } },
          systemicGaps: { type: Type.ARRAY, items: { type: Type.STRING } },
          closedLoopActions: {
            type: Type.ARRAY,
            items: {
              type: Type.OBJECT,
              properties: {
                action: { type: Type.STRING },
                responsibleUnit: { type: Type.STRING },
                deadline: { type: Type.STRING },
                verificationMethod: { type: Type.STRING },
              },
              required: ['action', 'responsibleUnit', 'deadline', 'verificationMethod'],
            },
          },
        },
        required: ['strongCapabilities', 'systemicGaps', 'closedLoopActions'],
      },
    },
    required: ['executiveOverview', 'learningProfile', 'coverageSummary', 'iso22398Report'],
  };

  interface RawAAR {
    executiveOverview: string;
    learningProfile: {
      objectiveId: string;
      keyEvidence: string;
      tradeoff: string;
      improvementArea: string;
    }[];
    coverageSummary: {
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

  const raw = await callStructuredJson<RawAAR>(prompt, schema, ThinkingLevel.MEDIUM);

  const sufficientCount = lockedObjectives.filter((o) => o.evidence_status === 'SUFFICIENT').length;
  const partialCount = lockedObjectives.filter((o) => o.evidence_status === 'PARTIAL').length;
  const notTestedCount = lockedObjectives.filter((o) => o.evidence_status === 'NOT_TESTED').length;

  return {
    generatedAt: new Date().toISOString(),
    terminationType,
    executiveOverview: raw.executiveOverview,
    learningProfile: lockedObjectives.map((obj) => {
      const matched = raw.learningProfile.find((p) => p.objectiveId === obj.id);
      return {
        objectiveId: obj.id,
        objectiveName: obj.name,
        turkishName: obj.turkishName,
        finalImpact: obj.new_impact,
        evidenceStatus: obj.evidence_status,
        interpretation: obj.interpretation,
        keyEvidence: matched?.keyEvidence || obj.evidence || 'Yeterli gözlem oluşmadı.',
        tradeoff: matched?.tradeoff || obj.tradeoff_with || 'Belirgin çatışma gözlemlenmedi',
        improvementArea:
          matched?.improvementArea || 'Sonraki tatbikatta doğrudan karar baskısı ile test edilmesi önerilir.',
      };
    }),
    coverageSummary: {
      sufficientCount,
      partialCount,
      notTestedCount,
      coverageNarrative: raw.coverageSummary.coverageNarrative,
      majorTradeoffs: raw.coverageSummary.majorTradeoffs,
    },
    iso22398Report: raw.iso22398Report,
  };
}

