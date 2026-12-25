import { Type } from '@google/genai';
import type {
  AgentAdviceEntry,
  DecisionOption,
  ExerciseSetup,
  ParticipantRole,
  SubmittedDecisionPayload,
} from '../../src/types/simulation.ts';
import { callFastAgentJson, formatCompanyProfileBlock } from './aiClient.ts';

const ROLE_AGENT_SYSTEM_PROMPT = `
Sen kurumsal kriz masası tatbikatında belirli bir C-seviye veya fonksiyonel yöneticiyi canlandıran bağımsız bir Rol Ajanısın.
Sana yalnızca o rolün departmanı, yetki kapsamı ve masadaki görünen epistemik bağlam (Bilinenler, Doğrulanmamış Bulgular, Açık Problemler) verilir.
Gizli kök nedenlere (hiddenGroundTruth) erişimin yoktur; gerçek bir yönetici gibi belirsizlik altında kendi uzmanlık önceliklerini savunarak net, somut ve kurumsal Türkçe ile görüş bildir veya karar al.
`;

const ADVISOR_BRIEF_SCHEMA = {
  type: Type.OBJECT,
  properties: {
    stance: {
      type: Type.STRING,
      description: 'Rolün bu turdaki temel duruşu (1 kısa cümle, örn. "Likidite koruması öncelikli").',
    },
    recommendation: {
      type: Type.STRING,
      description: 'Aktif karar vericiye yönelik somut tavsiye (1-2 cümle).',
    },
    riskAlert: {
      type: Type.STRING,
      description: 'Bu rolün kendi alanından gördüğü en kritik risk uyarısı (1 kısa cümle).',
    },
  },
  required: ['stance', 'recommendation', 'riskAlert'],
};

const AUTONOMOUS_DECISION_SCHEMA = {
  type: Type.OBJECT,
  properties: {
    selectedSlot: {
      type: Type.STRING,
      enum: ['A', 'B', 'C', 'E'],
      description: 'Seçilen karar slotu (A, B, C veya özel/hibrit karar için E).',
    },
    hybridSlots: {
      type: Type.ARRAY,
      items: { type: Type.STRING, enum: ['A', 'B', 'C'] },
      description: 'Yalnızca selectedSlot=E ise birleştirilen slotlar (boş olabilir).',
    },
    customText: {
      type: Type.STRING,
      description: 'selectedSlot=E ise ajanın kendi yetki alanından ürettiği somut karar metni; A/B/C için boş bırak.',
    },
    rationale: {
      type: Type.STRING,
      description: 'Ajanın bu kararı neden seçtiğini açıklayan 1-2 cümlelik rol gerekçesi.',
    },
  },
  required: ['selectedSlot', 'hybridSlots', 'customText', 'rationale'],
};

/**
 * Aktif karar turu başlamadan önce masadaki AI_ADVISOR rollerinden paralel istişare görüşleri toplar.
 * Hiçbir zaman hiddenGroundTruth almaz.
 */
export async function generateAdvisorBriefs(params: {
  setup: ExerciseSetup;
  injectTitle: string;
  injectNarrative: string;
  activeRole: ParticipantRole;
  contextKnowns: string[];
  contextUnverified: string[];
  contextOpenProblems: string[];
}): Promise<AgentAdviceEntry[]> {
  const advisors = params.setup.participants
    .filter((p) => p.controlMode === 'AI_ADVISOR' && p.id !== params.activeRole.id)
    .slice(0, 3);

  if (advisors.length === 0) {
    return [];
  }

  const results = await Promise.all(
    advisors.map(async (advisor): Promise<AgentAdviceEntry | null> => {
      const prompt = `
Sen "${advisor.title}" (${advisor.department}) rolünü canlandıran AI Danışman ajanısın.
Yetki ve sorumluluk kapsamın: ${advisor.authorityScope}

Şirket Bağlamı:
${formatCompanyProfileBlock(params.setup.company)}

Mevcut Gelişme (${params.injectTitle}):
${params.injectNarrative}

Şu an söz hakkı "${params.activeRole.title}" rolünde. Karar verilmeden önce kendi uzmanlık pencerenden kısa bir masa içi istişare notu paylaş:
- Bilinenler: ${params.contextKnowns.join(' | ') || 'Yok'}
- Doğrulanmamış Bulgular: ${params.contextUnverified.join(' | ') || 'Yok'}
- Açık Problemler: ${params.contextOpenProblems.join(' | ') || 'Yok'}

Kısa, somut ve kendi departman çıkarlarını/risklerini yansıtan bir görüş üret.
`;
      try {
        const res = await callFastAgentJson<{
          stance: string;
          recommendation: string;
          riskAlert: string;
        }>(prompt, ADVISOR_BRIEF_SCHEMA, ROLE_AGENT_SYSTEM_PROMPT);

        return {
          roleId: advisor.id,
          roleTitle: advisor.title,
          department: advisor.department,
          stance: res.stance,
          recommendation: res.recommendation,
          riskAlert: res.riskAlert,
        };
      } catch {
        return null;
      }
    })
  );

  return results.filter((item): item is AgentAdviceEntry => item !== null);
}

/**
 * Sıra AI_AUTONOMOUS modundaki bir role geldiğinde, gizli alignment etiketlerini görmeden karar üretir.
 */
export async function decideForAutonomousRole(params: {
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
  const sanitizedOptions = params.options
    .map((o) => `Seçenek ${o.slot} — ${o.title}: ${o.actionText}`)
    .join('\n');

  const advisorBlock =
    params.advisorBriefs && params.advisorBriefs.length > 0
      ? params.advisorBriefs
          .map((a) => `- ${a.roleTitle}: ${a.recommendation} (Risk: ${a.riskAlert})`)
          .join('\n')
      : 'Danışman notu yok.';

  const prompt = `
Sen "${params.activeRole.title}" (${params.activeRole.department}) rolünü otonom yöneten AI Rol Ajanısın.
Yetki ve Sorumluluk Kapsamın: ${params.activeRole.authorityScope}

Şirket Profili:
${formatCompanyProfileBlock(params.setup.company)}

Güncel Kriz Gelişmesi (${params.injectTitle}):
${params.injectNarrative}

Masadaki Epistemik Durum:
- Bilinenler: ${params.contextKnowns.join(' | ') || 'Yok'}
- Doğrulanmamış Bulgular: ${params.contextUnverified.join(' | ') || 'Yok'}
- Öncelikli Açık Problemler: ${params.contextOpenProblems.join(' | ') || 'Yok'}

AI Danışman Görüşleri:
${advisorBlock}

Önündeki Karar Seçenekleri:
${sanitizedOptions}

Kendi rolünün yetki sınırlarını, departman önceliklerini ve şirket kısıtlarını gözeterek A, B, C seçeneklerinden birini seç veya gerekirse E ile hibrit/özel bir karar oluştur.
`;

  const res = await callFastAgentJson<{
    selectedSlot: 'A' | 'B' | 'C' | 'E';
    hybridSlots: ('A' | 'B' | 'C')[];
    customText: string;
    rationale: string;
  }>(prompt, AUTONOMOUS_DECISION_SCHEMA, ROLE_AGENT_SYSTEM_PROMPT);

  if (res.selectedSlot === 'E') {
    const validSlots = (res.hybridSlots || []).filter(
      (s): s is 'A' | 'B' | 'C' => s === 'A' || s === 'B' || s === 'C'
    );
    const combinedTitles = validSlots
      .map((s) => {
        const found = params.options.find((o) => o.slot === s);
        return found ? `Seçenek ${s} (${found.title})` : `Seçenek ${s}`;
      })
      .join(' + ');

    const parts: string[] = [];
    if (combinedTitles) parts.push(`Hibrit Kombinasyon: ${combinedTitles}`);
    if (res.customText.trim()) parts.push(`Otonom Karar: ${res.customText.trim()}`);

    return {
      payload: {
        choiceType: 'OPTION_E_HYBRID',
        selectedSlots: validSlots,
        customText: res.customText.trim(),
        summaryText: `[AI Ajan — ${params.activeRole.title}] Seçenek E — ${parts.join(' | ')}`,
        actorMode: 'AI_AUTONOMOUS',
      },
      rationale: res.rationale,
    };
  }

  const chosen = params.options.find((o) => o.slot === res.selectedSlot) || params.options[0];
  const slot = chosen.slot;
  const choiceType =
    slot === 'A' ? 'OPTION_A' : slot === 'B' ? 'OPTION_B' : 'OPTION_C';

  return {
    payload: {
      choiceType,
      selectedSlots: [slot],
      customText: '',
      summaryText: `[AI Ajan — ${params.activeRole.title}] Seçenek ${slot} — ${chosen.title}: ${chosen.actionText}`,
      actorMode: 'AI_AUTONOMOUS',
    },
    rationale: res.rationale,
  };
}
