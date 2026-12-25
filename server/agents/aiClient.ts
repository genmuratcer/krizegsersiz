import { GoogleGenAI, ThinkingLevel } from '@google/genai';
import type { AlignmentTier, CompanyProfile } from '../../src/types/simulation.ts';

export const PRIMARY_MODEL = 'gemini-4-hydrogen';
export const FALLBACK_MODEL = 'gemini-3.5-flash-lite';
const PRIMARY_TIMEOUT_MS = 10000;
const PRIMARY_COOLDOWN_MS = 3 * 60 * 1000;
let primaryCooldownUntil = 0;

export interface RawDecisionOption {
  optionId: string;
  title: string;
  actionText: string;
  hiddenAlignmentTier: AlignmentTier;
  hiddenRationale: string;
}

export function getAiClient(): GoogleGenAI {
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

export const CORE_METHODOLOGY_SYSTEM_PROMPT = `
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
  timeoutMs?: number,
  systemInstruction: string = CORE_METHODOLOGY_SYSTEM_PROMPT
): Promise<T> {
  const req = ai.models.generateContent({
    model,
    contents: prompt,
    config: {
      systemInstruction,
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

export function isTransientError(err: unknown): boolean {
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

/**
 * Hızlı yan ajanlar (Role Agent, Auditor Agent) için düşük gecikmeli çağrı.
 */
export async function callFastAgentJson<T>(
  prompt: string,
  responseSchema: Record<string, unknown>,
  systemInstruction: string = CORE_METHODOLOGY_SYSTEM_PROMPT
): Promise<T> {
  const ai = getAiClient();
  try {
    return await generateWithModel<T>(
      ai,
      FALLBACK_MODEL,
      prompt,
      responseSchema,
      ThinkingLevel.MINIMAL,
      20000,
      systemInstruction
    );
  } catch {
    return await generateWithModel<T>(
      ai,
      PRIMARY_MODEL,
      prompt,
      responseSchema,
      ThinkingLevel.LOW,
      15000,
      systemInstruction
    );
  }
}

export async function callStructuredJson<T>(
  prompt: string,
  responseSchema: Record<string, unknown>,
  thinkingLevel: ThinkingLevel = ThinkingLevel.LOW,
  systemInstruction: string = CORE_METHODOLOGY_SYSTEM_PROMPT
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
        step.timeoutMs,
        systemInstruction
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
      'Google Gemini sunucularında anlık yoğunluk (503 UNAVAILABLE) yaşanıyor. Uygulamanızdaki oturum ve kararlar korundu; 10-15 saniye sonra tekrar deneyebilirsiniz.'
    );
  }

  const finalMessage =
    lastError instanceof Error ? lastError.message : 'Gemini API çağrısı başarısız oldu.';
  throw new Error(finalMessage);
}

export function formatCompanyProfileBlock(company: CompanyProfile): string {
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

export function formatCompanyShortHeader(company: CompanyProfile): string {
  const parts = [company.companyName?.trim() || 'Özel Kurum Profili'];
  if (company.sector?.trim()) parts.push(company.sector.trim());
  return parts.join(' — ');
}
