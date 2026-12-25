import { Type } from '@google/genai';
import type {
  ConsistencyAuditResult,
  DecisionOption,
  ParticipantRole,
  WorldState,
} from '../../src/types/simulation.ts';
import { callFastAgentJson } from './aiClient.ts';

const AUDITOR_SYSTEM_PROMPT = `
Sen ISO 22398 Kriz Simülasyon Motorunun bağımsız "Consistency & Guardrail Auditor" ajanısın.
Görevin, Senaryo Yönetmeni (Director) tarafından üretilen inject anlatımını, katılımcı bağlamını ve karar seçeneklerini denetlemektir:
1. Ground Truth Sızıntısı: hiddenGroundTruth içindeki keşfedilmemiş kök nedenler katılımcıya görünen metinlere sızmış mı?
2. Rol & Yetki Uyumu: Seçenekler aktif rolün authorityScope sınırlarıyla uyumlu mu (veya bilinçli bir yetki sınırı testi mi)?
3. Nötrlük & Kronoloji: Seçenekler dışarıdan bakıldığında eşit ciddiyette mi, yoksa "doğru/yanlış" ipucu veriyor mu?
`;

const AUDITOR_SCHEMA = {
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

/**
 * Üretilen inject/tur içeriğini bağımsız denetçi ajanla doğrular.
 * Hata durumunda akışı bloklamaz, mevcut denetim sonucunu korur.
 */
export async function runConsistencyAuditor(params: {
  worldState: WorldState;
  injectNarrative: string;
  activeRole: ParticipantRole;
  contextKnowns: string[];
  contextUnverified: string[];
  contextOpenProblems: string[];
  options: Pick<DecisionOption, 'slot' | 'title' | 'actionText'>[];
  fallbackAudit: ConsistencyAuditResult;
}): Promise<ConsistencyAuditResult> {
  const prompt = `
Aşağıdaki üretilmiş tur verisini bağımsız olarak denetle:

GİZLİ KÖK NEDENLER (ASLA SIZMAMALI):
${params.worldState.hiddenGroundTruth.map((g, i) => `${i + 1}. ${g}`).join('\n')}

KATILIMCIYA GÖRÜNEN INJECT ANLATIMI:
${params.injectNarrative}

AKTİF ROL: ${params.activeRole.title} (${params.activeRole.department})
YETKİ KAPSAMI: ${params.activeRole.authorityScope}

KATILIMCIYA GÖRÜNEN BAĞLAM:
- Bilinenler: ${params.contextKnowns.join(' | ')}
- Doğrulanmamış: ${params.contextUnverified.join(' | ')}
- Açık Problemler: ${params.contextOpenProblems.join(' | ')}

ÜRETİLEN SEÇENEKLER:
${params.options.map((o) => `${o.slot}) ${o.title}: ${o.actionText}`).join('\n')}

Denetim sonucunu kısa, net Türkçe notlarla döndür.
`;

  try {
    return await callFastAgentJson<ConsistencyAuditResult>(
      prompt,
      AUDITOR_SCHEMA,
      AUDITOR_SYSTEM_PROMPT
    );
  } catch {
    return params.fallbackAudit;
  }
}
