import { dump as yamlDump, load as yamlLoad } from 'js-yaml';
import type { ExerciseSession } from '../types/simulation';

function formatImpactValue(val: number | null): string {
  if (val === null || val === undefined) return 'N/A';
  return val > 0 ? `+${val}` : String(val);
}

/**
 * Generates the compact SIMULATION CHECKPOINT YAML block containing the complete
 * resumable state machine (including WORLD_STATE with hidden_ground_truth,
 * LOCKED_OBJECTIVES, active inject/role, and decision log).
 */
export function buildCheckpointYaml(session: ExerciseSession): string {
  const checkpointObject = {
    SIMULATION_CHECKPOINT_VERSION: '1.0',
    EXERCISE_ID: session.exerciseId,
    STATUS: session.status,
    STAGE: session.stage,
    OBJECTIVES_LOCKED: true,
    UPDATED_AT: session.updatedAt,
    CREATED_AT: session.createdAt,
    INJECT_PROGRESS: `${session.currentInjectNumber} / ${session.setup.targetInjectCount}`,
    CURRENT_INJECT_NUMBER: session.currentInjectNumber,
    ACTIVE_ROLE: session.activeTurn?.activeRole.title ?? null,
    SETUP: session.setup,
    WORLD_STATE: {
      knowns: session.worldState.knowns,
      unverified: session.worldState.unverifiedFindings,
      hidden_ground_truth: session.worldState.hiddenGroundTruth,
      open_problems: session.worldState.openProblems,
      resolved: session.worldState.resolvedItems,
    },
    LOCKED_OBJECTIVES: session.lockedObjectives,
    CURRENT_INJECT: session.currentInject,
    ACTIVE_TURN: session.activeTurn,
    PENDING_AUTHORITY_CHECK: session.pendingAuthorityCheck,
    LAST_TURN_NOTE: session.lastTurnNeutralNote,
    INJECT_CLOSURES: session.injectClosures,
    DECISION_LOG: session.decisionLog,
    AAR_REPORT: session.aarReport,
  };

  return yamlDump(checkpointObject, {
    noRefs: true,
    lineWidth: 110,
    sortKeys: false,
  });
}

/**
 * Generates the Google Drive `KrizEgsersizleri` compatible Markdown status packet (`KE-YYYYMMDD_HHMM.md`)
 * containing all 5 mandatory sections from the ISO 22398 methodology.
 */
export function buildStatusPacketMarkdown(session: ExerciseSession): string {
  const lines: string[] = [];

  lines.push(`# Kriz Egzersizi Durum Paketi — ${session.exerciseId}`);
  lines.push('');
  lines.push('> Google Drive `KrizEgsersizleri` klasörü uyumlu ISO 22398 / ISO 22361 / FEMA HSEEP durum paketi.');
  lines.push('');

  // Section 1: Egzersiz Üst Bilgileri
  lines.push('## 1. Egzersiz Üst Bilgileri');
  lines.push('');
  lines.push(`- **EXERCISE_ID:** \`${session.exerciseId}\``);
  lines.push(`- **STATUS:** \`${session.status}\``);
  lines.push(`- **Oluşturulma / Güncelleme:** ${session.createdAt} / ${session.updatedAt}`);
  const companyHeader = session.setup.company.sector?.trim()
    ? `${session.setup.company.companyName} (${session.setup.company.sector})`
    : session.setup.company.companyName;
  lines.push(`- **Şirket:** ${companyHeader}`);
  if (session.setup.company.financialScale?.trim()) {
    lines.push(`- **Finansal Ölçek:** ${session.setup.company.financialScale}`);
  }
  if (session.setup.company.marketPosition?.trim()) {
    lines.push(`- **Pazar Konumu:** ${session.setup.company.marketPosition}`);
  }
  if (session.setup.company.regulatoryFramework?.trim()) {
    lines.push(`- **Regülasyon Yapısı:** ${session.setup.company.regulatoryFramework}`);
  }
  if (session.setup.company.authorityAndBudgetLimits?.trim()) {
    lines.push(`- **Yetki / Bütçe Limitleri:** ${session.setup.company.authorityAndBudgetLimits}`);
  }
  if (session.setup.company.customProfileNotes?.trim()) {
    lines.push(`- **Serbest Şirket Profili / Notlar:** ${session.setup.company.customProfileNotes}`);
  }
  lines.push(`- **Senaryo Başlığı:** ${session.setup.scenario.title}`);
  lines.push(`- **Kriz Teması:** ${session.setup.scenario.theme}`);
  lines.push(`- **Moderatör Brief:** ${session.setup.scenario.moderatorBrief || 'Belirtilmedi'}`);
  lines.push(`- **Baskı Seviyesi:** ${session.setup.pressureLevel}`);
  lines.push(`- **INJECT_PROGRESS:** Inject ${session.currentInjectNumber} / ${session.setup.targetInjectCount}`);
  lines.push(`- **Aktif Aşama / Rol:** ${session.stage} / ${session.activeTurn?.activeRole.title ?? '—'}`);
  lines.push(`- **Komite Rolleri:** ${session.setup.participants.map((p) => p.title).join(', ')}`);
  lines.push('');

  // Section 2: Kilitli 5 Hedef Tablosu
  lines.push('## 2. Kilitli 5 Hedef Tablosu (OBJECTIVES_LOCKED = true)');
  lines.push('');
  lines.push('| Seçilen Hedef | Önce | Karar Etkisi (Delta) | Yeni | Kanıt Seviyesi | Yorum | Çatışan Hedef (Trade-off) |');
  lines.push('| :--- | :---: | :---: | :---: | :---: | :--- | :--- |');
  for (const obj of session.lockedObjectives) {
    lines.push(
      `| ${obj.name} (${obj.turkishName}) | ${formatImpactValue(obj.current_impact)} | ${formatImpactValue(
        obj.decision_delta
      )} | ${formatImpactValue(obj.new_impact)} | ${obj.evidence_status} | ${obj.interpretation} | ${
        obj.tradeoff_with || '—'
      } |`
    );
  }
  lines.push('');

  // Section 3: Karar Günlüğü
  lines.push('## 3. Karar Günlüğü (Decision Log)');
  lines.push('');
  if (session.decisionLog.length === 0) {
    lines.push('_Henüz kaydedilmiş katılımcı kararı bulunmamaktadır._');
  } else {
    for (const entry of session.decisionLog) {
      const authText = entry.authorityCheck
        ? ` | **Authority Guard (${entry.authorityCheck.approverRole}):** ${entry.authorityCheck.outcome} (${entry.authorityCheck.breachedLimit})`
        : '';
      lines.push(
        `- **Inject ${entry.injectNumber} · ${entry.roleTitle}** (${entry.choiceType}): ${entry.decisionSummary} — *World State Etkisi:* ${entry.worldStateConsequence}${authText}`
      );
    }
  }
  lines.push('');

  // Section 4: SIMULATION CHECKPOINT YAML
  lines.push('## 4. SIMULATION CHECKPOINT');
  lines.push('');
  lines.push('```yaml');
  lines.push(buildCheckpointYaml(session).trimEnd());
  lines.push('```');
  lines.push('');

  // Section 5: AAR Raporu (varsa)
  lines.push('## 5. Exercise Learning Profile ve ISO 22398 AAR Raporu');
  lines.push('');
  if (!session.aarReport) {
    lines.push('_Egzersiz henüz kapanmadığı için AAR raporu oluşturulmamıştır._');
  } else {
    lines.push(`**Kapanış Türü:** \`${session.aarReport.terminationType}\``);
    lines.push('');
    lines.push(session.aarReport.executiveOverview);
    lines.push('');
    lines.push('### Exercise Learning Profile');
    lines.push('');
    lines.push('| Seçilen Hedef | Son Etki | Kanıt Seviyesi | Yorum | Ana Kanıt | Trade-off | İyileştirme Alanı |');
    lines.push('| :--- | :---: | :---: | :--- | :--- | :--- | :--- |');
    for (const row of session.aarReport.learningProfile) {
      lines.push(
        `| ${row.objectiveName} (${row.turkishName}) | ${formatImpactValue(row.finalImpact)} | ${row.evidenceStatus} | ${row.interpretation} | ${row.keyEvidence} | ${row.tradeoff} | ${row.improvementArea} |`
      );
    }
    lines.push('');
    lines.push('### Objective Coverage & Major Trade-offs');
    lines.push('');
    lines.push(
      `- **Kanıt Dağılımı:** SUFFICIENT: ${session.aarReport.coverageSummary.sufficientCount} · PARTIAL: ${session.aarReport.coverageSummary.partialCount} · NOT_TESTED: ${session.aarReport.coverageSummary.notTestedCount}`
    );
    lines.push(`- ${session.aarReport.coverageSummary.coverageNarrative}`);
    for (const t of session.aarReport.coverageSummary.majorTradeoffs) {
      lines.push(`- **${t.objectivesInvolved}:** ${t.context} (${t.rationalDynamic})`);
    }
    lines.push('');
    lines.push('### ISO 22398 Kapalı Döngü İyileştirme Raporu');
    lines.push('');
    lines.push('**Güçlü Kurumsal Kabiliyetler:**');
    for (const item of session.aarReport.iso22398Report.strongCapabilities) {
      lines.push(`- ${item}`);
    }
    lines.push('');
    lines.push('**Sistem, Süreç ve Yönetişim Boşlukları:**');
    for (const item of session.aarReport.iso22398Report.systemicGaps) {
      lines.push(`- ${item}`);
    }
    lines.push('');
    lines.push('| Aksiyon | Sorumlu Birim | Termin | Doğrulama Yöntemi |');
    lines.push('| :--- | :--- | :--- | :--- |');
    for (const act of session.aarReport.iso22398Report.closedLoopActions) {
      lines.push(`| ${act.action} | ${act.responsibleUnit} | ${act.deadline} | ${act.verificationMethod} |`);
    }
  }

  return lines.join('\n');
}

export function downloadStatusPacketMarkdown(session: ExerciseSession): void {
  const mdContent = buildStatusPacketMarkdown(session);
  const blob = new Blob([mdContent], { type: 'text/markdown;charset=utf-8' });
  const url = URL.createObjectURL(blob);
  const anchor = document.createElement('a');
  anchor.href = url;
  anchor.download = `${session.exerciseId}.md`;
  document.body.appendChild(anchor);
  anchor.click();
  document.body.removeChild(anchor);
  URL.revokeObjectURL(url);
}

/**
 * Parses either a full `.md` status packet or a raw `SIMULATION CHECKPOINT` YAML block
 * and restores the exact ExerciseSession ready to resume immediately without re-running setup.
 */
export function parseCheckpointInput(input: string): ExerciseSession {
  const trimmed = input.trim();
  if (!trimmed) {
    throw new Error('Lütfen bir .md durum paketi veya SIMULATION CHECKPOINT YAML bloğu girin.');
  }

  let yamlSource = trimmed;
  const fencedYamlMatch = trimmed.match(/```ya?ml\s*\n([\s\S]*?)```/i);
  if (fencedYamlMatch?.[1]) {
    yamlSource = fencedYamlMatch[1].trim();
  }
  yamlSource = yamlSource
    .replace(/[\u201C\u201D]/g, '"')
    .replace(/[\u2018\u2019]/g, "'");

  let parsed: Record<string, unknown>;
  try {
    const loaded = yamlLoad(yamlSource);
    if (!loaded || typeof loaded !== 'object') {
      throw new Error('YAML içeriği geçerli bir nesne değil.');
    }
    parsed = loaded as Record<string, unknown>;
  } catch (err) {
    throw new Error(
      `YAML ayrıştırma hatası: ${err instanceof Error ? err.message : 'Geçersiz biçim'}`
    );
  }

  const exerciseId = String(parsed.EXERCISE_ID || '').trim();
  const setup = parsed.SETUP as ExerciseSession['setup'] | undefined;
  const worldStateRaw = parsed.WORLD_STATE as Record<string, unknown> | undefined;
  const lockedObjectives = parsed.LOCKED_OBJECTIVES as ExerciseSession['lockedObjectives'] | undefined;

  if (!exerciseId || !setup || !worldStateRaw || !Array.isArray(lockedObjectives) || lockedObjectives.length !== 5) {
    throw new Error(
      'Durum paketinde zorunlu SIMULATION CHECKPOINT alanları (EXERCISE_ID, SETUP, WORLD_STATE, tam 5 LOCKED_OBJECTIVES) eksik.'
    );
  }

  const statusVal = String(parsed.STATUS || 'PAUSED') as ExerciseSession['status'];
  const stageVal = String(parsed.STAGE || 'ACTIVE_TURN') as ExerciseSession['stage'];

  const restored: ExerciseSession = {
    exerciseId,
    createdAt: String(parsed.CREATED_AT || new Date().toISOString()),
    updatedAt: new Date().toISOString(),
    status: statusVal === 'PAUSED' ? 'ACTIVE' : statusVal,
    objectivesLocked: true,
    setup,
    currentInjectNumber: Number(parsed.CURRENT_INJECT_NUMBER || 1),
    stage: stageVal,
    worldState: {
      hiddenGroundTruth: Array.isArray(worldStateRaw.hidden_ground_truth)
        ? (worldStateRaw.hidden_ground_truth as string[])
        : [],
      knowns: Array.isArray(worldStateRaw.knowns) ? (worldStateRaw.knowns as string[]) : [],
      unverifiedFindings: Array.isArray(worldStateRaw.unverified)
        ? (worldStateRaw.unverified as string[])
        : [],
      openProblems: Array.isArray(worldStateRaw.open_problems)
        ? (worldStateRaw.open_problems as string[])
        : [],
      resolvedItems: Array.isArray(worldStateRaw.resolved)
        ? (worldStateRaw.resolved as string[])
        : [],
    },
    lockedObjectives,
    currentInject: (parsed.CURRENT_INJECT as ExerciseSession['currentInject']) ?? null,
    activeTurn: (parsed.ACTIVE_TURN as ExerciseSession['activeTurn']) ?? null,
    pendingAuthorityCheck:
      (parsed.PENDING_AUTHORITY_CHECK as ExerciseSession['pendingAuthorityCheck']) ?? null,
    lastTurnNeutralNote: (parsed.LAST_TURN_NOTE as string | null) ?? null,
    injectClosures: Array.isArray(parsed.INJECT_CLOSURES)
      ? (parsed.INJECT_CLOSURES as ExerciseSession['injectClosures'])
      : [],
    decisionLog: Array.isArray(parsed.DECISION_LOG)
      ? (parsed.DECISION_LOG as ExerciseSession['decisionLog'])
      : [],
    aarReport: (parsed.AAR_REPORT as ExerciseSession['aarReport']) ?? null,
  };

  return restored;
}
