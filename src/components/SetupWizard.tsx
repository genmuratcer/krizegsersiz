import { useState } from 'react';
import { ArrowLeft, ArrowRight, Bot, Check, Clock, Lock, Plus, RefreshCw, Sparkles, User, X } from 'lucide-react';
import {
  CORPORATE_TEMPLATES,
  PRESET_ROLES,
  PRESSURE_LEVELS,
  STANDARD_OBJECTIVES,
} from '../data/catalog';
import { apiSuggestScenarios } from '../services/simApi';
import type {
  CompanyProfile,
  ExerciseSetup,
  ParticipantRole,
  PressureLevel,
  RoleControlMode,
  ScenarioSuggestion,
} from '../types/simulation';

interface SetupWizardProps {
  onCancel: () => void;
  onCompleteSetup: (setup: ExerciseSetup) => void;
  isStarting: boolean;
}

const STEP_LABELS = [
  '1. Şirket Profili',
  '2. Kriz Senaryosu',
  '3. Komite Rolleri',
  '4. Inject ve Baskı',
  '5. 5 Egzersiz Hedefi',
];

export function SetupWizard({ onCancel, onCompleteSetup, isStarting }: SetupWizardProps) {
  const [step, setStep] = useState<number>(1);

  // Step 1 state: supports direct free-text entry (default) or structured corporate templates
  const [profileMode, setProfileMode] = useState<'FREE_TEXT' | 'TEMPLATE'>('FREE_TEXT');
  const [freeCompanyName, setFreeCompanyName] = useState('');
  const [freeProfileText, setFreeProfileText] = useState('');
  const [company, setCompany] = useState<CompanyProfile>({
    ...CORPORATE_TEMPLATES[0].profile,
    customProfileNotes: '',
  });

  // Step 2 state
  const [scenarioTitle, setScenarioTitle] = useState('');
  const [scenarioTheme, setScenarioTheme] = useState('');
  const [moderatorBrief, setModeratorBrief] = useState('');
  const [suggestions, setSuggestions] = useState<ScenarioSuggestion[]>([]);
  const [loadingSuggestions, setLoadingSuggestions] = useState(false);
  const [suggestionError, setSuggestionError] = useState<string | null>(null);

  // Step 3 state
  const [selectedRoles, setSelectedRoles] = useState<ParticipantRole[]>([
    PRESET_ROLES[0], // CEO
    PRESET_ROLES[2], // CFO
    PRESET_ROLES[3], // COO
    PRESET_ROLES[4], // CISO/CTO
    PRESET_ROLES[5], // CLO
    PRESET_ROLES[6], // CCO
  ]);
  const [customRoleTitle, setCustomRoleTitle] = useState('');
  const [customRoleDept, setCustomRoleDept] = useState('');
  const [customRoleAuth, setCustomRoleAuth] = useState('');

  // Step 4 state
  const [targetInjectCount, setTargetInjectCount] = useState<number>(4);
  const [pressureLevel, setPressureLevel] = useState<PressureLevel>('Yüksek');
  const [decisionTimeLimitSeconds, setDecisionTimeLimitSeconds] = useState<number>(120);

  // Step 5 state (EXACTLY 5 objectives required)
  const [selectedObjectiveIds, setSelectedObjectiveIds] = useState<string[]>([]);

  const applyTemplate = (templateId: string) => {
    const found = CORPORATE_TEMPLATES.find((t) => t.id === templateId);
    if (found) {
      setCompany({ ...found.profile, customProfileNotes: company.customProfileNotes || '' });
    }
  };

  const clearTemplateFields = () => {
    setCompany({
      templateId: undefined,
      companyName: '',
      sector: '',
      financialScale: '',
      marketPosition: '',
      regulatoryFramework: '',
      authorityAndBudgetLimits: '',
      customProfileNotes: '',
    });
  };

  const buildEffectiveCompanyProfile = (): CompanyProfile => {
    if (profileMode === 'FREE_TEXT') {
      const trimmedName = freeCompanyName.trim();
      const trimmedNotes = freeProfileText.trim();
      return {
        inputMode: 'FREE_TEXT',
        companyName: trimmedName || 'Özel Kurum Profili',
        sector: '',
        financialScale: '',
        marketPosition: '',
        regulatoryFramework: '',
        authorityAndBudgetLimits: '',
        customProfileNotes: trimmedNotes,
      };
    }

    return {
      ...company,
      inputMode: 'TEMPLATE',
      companyName: company.companyName.trim(),
      sector: company.sector.trim(),
      financialScale: company.financialScale.trim(),
      marketPosition: company.marketPosition.trim(),
      regulatoryFramework: company.regulatoryFramework.trim(),
      authorityAndBudgetLimits: company.authorityAndBudgetLimits.trim(),
      customProfileNotes: (company.customProfileNotes || '').trim() || undefined,
    };
  };

  const effectiveCompanyName =
    profileMode === 'FREE_TEXT'
      ? freeCompanyName.trim() || 'Özel Kurum Profili'
      : company.companyName.trim() || 'Kurum';

  const fetchScenarioSuggestions = async () => {
    setLoadingSuggestions(true);
    setSuggestionError(null);
    try {
      const list = await apiSuggestScenarios(buildEffectiveCompanyProfile());
      setSuggestions(list);
    } catch (err) {
      setSuggestionError(
        err instanceof Error ? err.message : 'Senaryo önerileri alınamadı.'
      );
    } finally {
      setLoadingSuggestions(false);
    }
  };

  const toggleRole = (role: ParticipantRole) => {
    setSelectedRoles((prev) =>
      prev.some((r) => r.id === role.id)
        ? prev.filter((r) => r.id !== role.id)
        : [...prev, { ...role, controlMode: 'HUMAN' }]
    );
  };

  const setRoleControlMode = (roleId: string, controlMode: RoleControlMode) => {
    setSelectedRoles((prev) =>
      prev.map((r) => (r.id === roleId ? { ...r, controlMode } : r))
    );
  };

  const addCustomRole = () => {
    const title = customRoleTitle.trim();
    if (!title) return;
    const newRole: ParticipantRole = {
      id: `role_custom_${Date.now()}`,
      title,
      department: customRoleDept.trim() || 'Özel Fonksiyon',
      category: 'Özel Rol',
      authorityScope:
        customRoleAuth.trim() || 'Tanımlı fonksiyonel icra ve tavsiye yetkisi',
    };
    setSelectedRoles((prev) => [...prev, newRole]);
    setCustomRoleTitle('');
    setCustomRoleDept('');
    setCustomRoleAuth('');
  };

  const toggleObjective = (objectiveId: string) => {
    setSelectedObjectiveIds((prev) => {
      if (prev.includes(objectiveId)) {
        return prev.filter((id) => id !== objectiveId);
      }
      if (prev.length >= 5) {
        return prev;
      }
      return [...prev, objectiveId];
    });
  };

  const canProceedStep = (): boolean => {
    if (step === 1) {
      if (profileMode === 'FREE_TEXT') {
        return Boolean(freeProfileText.trim());
      }
      return Boolean(
        company.companyName.trim() &&
          (company.sector.trim() ||
            company.financialScale.trim() ||
            company.regulatoryFramework.trim() ||
            company.authorityAndBudgetLimits.trim() ||
            (company.customProfileNotes || '').trim())
      );
    }
    if (step === 2) {
      return Boolean(scenarioTitle.trim() && scenarioTheme.trim());
    }
    if (step === 3) {
      return selectedRoles.length >= 2;
    }
    if (step === 4) {
      return targetInjectCount >= 2 && targetInjectCount <= 8;
    }
    if (step === 5) {
      return selectedObjectiveIds.length === 5;
    }
    return false;
  };

  const handleLaunch = () => {
    if (selectedObjectiveIds.length !== 5 || isStarting) return;
    onCompleteSetup({
      company: buildEffectiveCompanyProfile(),
      scenario: {
        title: scenarioTitle.trim(),
        theme: scenarioTheme.trim(),
        moderatorBrief: moderatorBrief.trim(),
      },
      participants: selectedRoles.map((r) => ({ ...r, controlMode: r.controlMode ?? 'HUMAN' })),
      targetInjectCount,
      pressureLevel,
      decisionTimeLimitSeconds,
      selectedObjectiveIds,
    });
  };

  return (
    <div className="mx-auto max-w-6xl px-6 py-8">
      {/* Top Wizard Header */}
      <div className="flex flex-wrap items-center justify-between gap-4 border-b border-slate-200 pb-6">
        <div>
          <p className="font-mono text-xs text-slate-500">
            Aşama 1 · Etkileşimli Egzersiz Kurulumu
          </p>
          <h1 className="mt-1 text-2xl font-bold text-slate-950">
            Yeni Kriz Egzersizi Tasarımı
          </h1>
        </div>
        <button
          type="button"
          onClick={onCancel}
          className="inline-flex items-center gap-1.5 border border-slate-300 bg-white px-4 py-2 text-xs font-medium text-slate-700 transition-colors hover:bg-slate-100"
        >
          <X className="h-4 w-4" />
          Kurulumdan Çık
        </button>
      </div>

      {/* 5-Step Progress Bar */}
      <nav aria-label="Kurulum adımları" className="mt-6 grid grid-cols-5 gap-2 border-b border-slate-200 pb-6">
        {STEP_LABELS.map((label, index) => {
          const stepNumber = index + 1;
          const isCurrent = step === stepNumber;
          const isCompleted = step > stepNumber;
          return (
            <button
              key={label}
              type="button"
              onClick={() => {
                if (stepNumber < step) setStep(stepNumber);
              }}
              disabled={stepNumber > step}
              className={`border px-3 py-2.5 text-left transition-colors ${
                isCurrent
                  ? 'border-slate-900 bg-slate-900 text-white'
                  : isCompleted
                  ? 'border-slate-300 bg-white text-slate-900 hover:bg-slate-50'
                  : 'cursor-not-allowed border-slate-200 bg-slate-50 text-slate-400'
              }`}
            >
              <div className="flex items-center justify-between gap-1">
                <span className="truncate text-xs font-medium">{label}</span>
                {isCompleted && <Check className="h-3.5 w-3.5 shrink-0 text-teal-700" />}
              </div>
            </button>
          );
        })}
      </nav>

      {/* Step Body */}
      <div className="mt-8 border border-slate-200 bg-white p-6 sm:p-8">
        {/* STEP 1: COMPANY PROFILE */}
        {step === 1 && (
          <div className="space-y-6">
            <div className="flex flex-wrap items-start justify-between gap-4">
              <div className="max-w-2xl">
                <h2 className="text-xl font-semibold text-slate-950">
                  Adım 1 — Şirket Profili ve Ölçeği
                </h2>
                <p className="mt-1 text-sm text-slate-600">
                  Kurumunuzun profilini, ölçeğini, regülasyon ve yetki yapısını doğrudan serbest metinle yazın ya da isterseniz hazır şablonlardan birini seçip özelleştirin.
                </p>
              </div>

              <div className="inline-flex border border-slate-200 bg-slate-100 p-0.5">
                <button
                  type="button"
                  onClick={() => setProfileMode('FREE_TEXT')}
                  className={`px-3.5 py-1.5 text-xs font-medium transition-colors whitespace-nowrap ${
                    profileMode === 'FREE_TEXT'
                      ? 'bg-slate-900 text-white'
                      : 'text-slate-600 hover:text-slate-950'
                  }`}
                >
                  Serbest Yazım
                </button>
                <button
                  type="button"
                  onClick={() => setProfileMode('TEMPLATE')}
                  className={`px-3.5 py-1.5 text-xs font-medium transition-colors whitespace-nowrap ${
                    profileMode === 'TEMPLATE'
                      ? 'bg-slate-900 text-white'
                      : 'text-slate-600 hover:text-slate-950'
                  }`}
                >
                  Hazır Şablonlar (5)
                </button>
              </div>
            </div>

            {profileMode === 'FREE_TEXT' ? (
              <div className="space-y-5 border-t border-slate-200 pt-6">
                <div>
                  <label className="block text-xs font-semibold text-slate-700">
                    Şirket / Kurum Adı <span className="font-normal text-slate-400">(İsteğe bağlı)</span>
                  </label>
                  <input
                    type="text"
                    value={freeCompanyName}
                    onChange={(e) => setFreeCompanyName(e.target.value)}
                    placeholder="Örn: Yıldız Gıda Sanayi A.Ş. veya kısa bir kurum etiketi"
                    className="mt-1.5 w-full border border-slate-300 px-3.5 py-2.5 text-sm text-slate-900 placeholder:text-slate-400 focus:border-slate-900 focus:outline-none"
                  />
                </div>

                <div>
                  <label className="block text-xs font-semibold text-slate-700">
                    Şirket Profili, Ölçeği ve Kurumsal Çerçeve (Serbest Metin)
                  </label>
                  <textarea
                    rows={8}
                    value={freeProfileText}
                    onChange={(e) => setFreeProfileText(e.target.value)}
                    placeholder={
                      'Kurumunuzu istediğiniz formatta serbestçe tanımlayın. Örn:\n• Sektör, faaliyet alanı ve pazar konumu (ör. Bursa merkezli otomotiv yan sanayi, %70 AB ihracatı)\n• Finansal ölçek, çalışan sayısı, tesis/şube yapısı\n• Tabi olunan mevzuat ve düzenleyiciler (ör. SPK/KAP, KVKK, BDDK, EPDK, İSG, uluslararası standartlar)\n• İmza sirküleri, yetki ve acil bütçe limitleri (ör. direktör 5M TL, CEO 25M TL, üzeri Yönetim Kurulu onayı)'
                    }
                    className="mt-1.5 w-full border border-slate-300 px-3.5 py-3 text-sm leading-relaxed text-slate-900 placeholder:text-slate-400 focus:border-slate-900 focus:outline-none"
                  />
                  <p className="mt-2 text-xs text-slate-500">
                    Buraya yazdığınız tüm kurumsal bilgiler, regülasyonlar ve yetki/bütçe limitleri senaryo üretimi, <span className="font-mono">Authority Guard</span> denetimi ve tüm simülasyon akışı tarafından doğrudan kullanılır.
                  </p>
                </div>
              </div>
            ) : (
              <>
                <div className="grid grid-cols-1 gap-3 md:grid-cols-2 lg:grid-cols-3">
                  {CORPORATE_TEMPLATES.map((tpl) => {
                    const selected = company.templateId === tpl.id;
                    return (
                      <button
                        key={tpl.id}
                        type="button"
                        onClick={() => applyTemplate(tpl.id)}
                        className={`border p-4 text-left transition-colors ${
                          selected
                            ? 'border-slate-900 bg-slate-50'
                            : 'border-slate-200 bg-white hover:border-slate-400'
                        }`}
                      >
                        <p className="text-sm font-semibold text-slate-900">{tpl.label}</p>
                        <p className="mt-1 text-xs leading-relaxed text-slate-600">{tpl.summary}</p>
                      </button>
                    );
                  })}
                </div>

                <div className="border-t border-slate-200 pt-6">
                  <div className="mb-4 flex items-center justify-between gap-2">
                    <p className="text-xs font-medium text-slate-500">
                      Tüm alanları kurumunuza göre serbestçe düzenleyebilir veya temizleyebilirsiniz.
                    </p>
                    <button
                      type="button"
                      onClick={clearTemplateFields}
                      className="text-xs font-medium text-slate-600 underline underline-offset-2 hover:text-slate-950"
                    >
                      Alanları Temizle
                    </button>
                  </div>

                  <div className="grid grid-cols-1 gap-5 md:grid-cols-2">
                    <div>
                      <label className="block text-xs font-semibold text-slate-700">Şirket / Kurum Adı</label>
                      <input
                        type="text"
                        value={company.companyName}
                        onChange={(e) => setCompany({ ...company, companyName: e.target.value })}
                        className="mt-1.5 w-full border border-slate-300 px-3.5 py-2.5 text-sm text-slate-900 focus:border-slate-900 focus:outline-none"
                      />
                    </div>
                    <div>
                      <label className="block text-xs font-semibold text-slate-700">Sektör</label>
                      <input
                        type="text"
                        value={company.sector}
                        onChange={(e) => setCompany({ ...company, sector: e.target.value })}
                        className="mt-1.5 w-full border border-slate-300 px-3.5 py-2.5 text-sm text-slate-900 focus:border-slate-900 focus:outline-none"
                      />
                    </div>
                    <div>
                      <label className="block text-xs font-semibold text-slate-700">Finansal Büyüklük ve Ölçek</label>
                      <input
                        type="text"
                        value={company.financialScale}
                        onChange={(e) => setCompany({ ...company, financialScale: e.target.value })}
                        className="mt-1.5 w-full border border-slate-300 px-3.5 py-2.5 text-sm text-slate-900 focus:border-slate-900 focus:outline-none"
                      />
                    </div>
                    <div>
                      <label className="block text-xs font-semibold text-slate-700">Pazar Konumu</label>
                      <input
                        type="text"
                        value={company.marketPosition}
                        onChange={(e) => setCompany({ ...company, marketPosition: e.target.value })}
                        className="mt-1.5 w-full border border-slate-300 px-3.5 py-2.5 text-sm text-slate-900 focus:border-slate-900 focus:outline-none"
                      />
                    </div>
                    <div className="md:col-span-2">
                      <label className="block text-xs font-semibold text-slate-700">
                        Regülasyon ve Mevzuat Yapısı (SPK, KVKK, BDDK, EPDK vb.)
                      </label>
                      <input
                        type="text"
                        value={company.regulatoryFramework}
                        onChange={(e) => setCompany({ ...company, regulatoryFramework: e.target.value })}
                        className="mt-1.5 w-full border border-slate-300 px-3.5 py-2.5 text-sm text-slate-900 focus:border-slate-900 focus:outline-none"
                      />
                    </div>
                    <div className="md:col-span-2">
                      <label className="block text-xs font-semibold text-slate-700">
                        İmza Sirküleri, Yetki ve Acil Bütçe Limitleri (Authority Guard Referansı)
                      </label>
                      <textarea
                        rows={3}
                        value={company.authorityAndBudgetLimits}
                        onChange={(e) =>
                          setCompany({ ...company, authorityAndBudgetLimits: e.target.value })
                        }
                        className="mt-1.5 w-full border border-slate-300 px-3.5 py-2.5 text-sm text-slate-900 focus:border-slate-900 focus:outline-none"
                      />
                    </div>
                    <div className="md:col-span-2">
                      <label className="block text-xs font-semibold text-slate-700">
                        Ek Serbest Kurum Notları <span className="font-normal text-slate-400">(İsteğe bağlı)</span>
                      </label>
                      <textarea
                        rows={3}
                        value={company.customProfileNotes || ''}
                        onChange={(e) =>
                          setCompany({ ...company, customProfileNotes: e.target.value })
                        }
                        placeholder="Şablonda yer almayan kuruma özel dinamikleri, ortaklık yapısını veya hassas süreçleri serbestçe ekleyin."
                        className="mt-1.5 w-full border border-slate-300 px-3.5 py-2.5 text-sm text-slate-900 placeholder:text-slate-400 focus:border-slate-900 focus:outline-none"
                      />
                    </div>
                  </div>
                </div>
              </>
            )}
          </div>
        )}

        {/* STEP 2: CRISIS SCENARIO & MODERATOR BRIEF */}
        {step === 2 && (
          <div className="space-y-6">
            <div className="flex flex-wrap items-start justify-between gap-4">
              <div>
                <h2 className="text-xl font-semibold text-slate-950">
                  Adım 2 — Kriz Senaryosu Teması ve Moderatör Brief&apos;i
                </h2>
                <p className="mt-1 text-sm text-slate-600">
                  <span className="font-medium text-slate-900">{effectiveCompanyName}</span> profiline uygun adaptif senaryo önerileri alın veya kendi özel kriz senaryonuzu girin.
                </p>
              </div>
              <button
                type="button"
                onClick={fetchScenarioSuggestions}
                disabled={loadingSuggestions}
                className="inline-flex items-center gap-2 border border-slate-900 bg-slate-900 px-4 py-2 text-xs font-medium text-white transition-colors hover:bg-slate-800 disabled:opacity-50 whitespace-nowrap"
              >
                {loadingSuggestions ? (
                  <RefreshCw className="h-3.5 w-3.5 animate-spin" />
                ) : (
                  <Sparkles className="h-3.5 w-3.5" />
                )}
                {loadingSuggestions ? 'Senaryolar Üretiliyor...' : 'Kuruma Uygun Senaryo Öner'}
              </button>
            </div>

            {suggestionError && (
              <div className="border border-rose-200 bg-rose-50 px-4 py-3 text-sm text-rose-900">
                {suggestionError}
              </div>
            )}

            {suggestions.length > 0 && (
              <div className="grid grid-cols-1 gap-3 md:grid-cols-2">
                {suggestions.map((item) => {
                  const isSelected = scenarioTitle === item.title;
                  return (
                    <button
                      key={item.title}
                      type="button"
                      onClick={() => {
                        setScenarioTitle(item.title);
                        setScenarioTheme(item.theme);
                        setModeratorBrief(item.suggestedBrief);
                      }}
                      className={`border p-4 text-left transition-colors ${
                        isSelected
                          ? 'border-slate-900 bg-slate-50'
                          : 'border-slate-200 bg-white hover:border-slate-400'
                      }`}
                    >
                      <p className="text-sm font-semibold text-slate-900">{item.title}</p>
                      <p className="mt-1 text-xs text-slate-600">{item.theme}</p>
                      <p className="mt-2 font-mono text-[11px] text-slate-500">
                        Temas: {item.regulatoryTouchpoints}
                      </p>
                    </button>
                  );
                })}
              </div>
            )}

            <div className="space-y-5 border-t border-slate-200 pt-6">
              <div>
                <label className="block text-xs font-semibold text-slate-700">
                  Senaryo Başlığı
                </label>
                <input
                  type="text"
                  value={scenarioTitle}
                  onChange={(e) => setScenarioTitle(e.target.value)}
                  placeholder="Örn: Kritik Veri İhlali ve Eşzamanlı Operasyonel Fidye Yazılımı Saldırısı"
                  className="mt-1.5 w-full border border-slate-300 px-3.5 py-2.5 text-sm text-slate-900 placeholder:text-slate-400 focus:border-slate-900 focus:outline-none"
                />
              </div>

              <div>
                <label className="block text-xs font-semibold text-slate-700">
                  Kriz Senaryosu Teması ve Kapsamı
                </label>
                <textarea
                  rows={3}
                  value={scenarioTheme}
                  onChange={(e) => setScenarioTheme(e.target.value)}
                  placeholder="Krizin ana tetikleyicisini, etkilenen iş kollarını ve paydaş baskısını tanımlayın."
                  className="mt-1.5 w-full border border-slate-300 px-3.5 py-2.5 text-sm text-slate-900 placeholder:text-slate-400 focus:border-slate-900 focus:outline-none"
                />
              </div>

              <div>
                <label className="block text-xs font-semibold text-slate-700">
                  Moderatör Brief&apos;i (Odaklanılacak Kurumsal Gerilim / Test Alanı)
                </label>
                <textarea
                  rows={3}
                  value={moderatorBrief}
                  onChange={(e) => setModeratorBrief(e.target.value)}
                  placeholder="Örn: 72 saatlik KVKK bildirim eşiği ile operasyonel süreklilik ve SPK özel durum açıklaması arasındaki yetki çatışmasını test etmek istiyoruz."
                  className="mt-1.5 w-full border border-slate-300 px-3.5 py-2.5 text-sm text-slate-900 placeholder:text-slate-400 focus:border-slate-900 focus:outline-none"
                />
              </div>
            </div>
          </div>
        )}

        {/* STEP 3: CRISIS COMMITTEE ROLES */}
        {step === 3 && (
          <div className="space-y-6">
            <div className="flex flex-wrap items-baseline justify-between gap-2">
              <div>
                <h2 className="text-xl font-semibold text-slate-950">
                  Adım 3 — Kriz Komitesi Katılımcı Seçimi
                </h2>
                <p className="mt-1 text-sm text-slate-600">
                  Masaya dahil edilecek C-seviye, yönetim kurulu, fonksiyon yöneticisi ve dış danışman rollerini seçin (en az 2 rol).
                </p>
              </div>
              <span className="font-mono text-xs tabular-nums text-slate-700">
                Seçili Rol: {selectedRoles.length}
              </span>
            </div>

            {(['C-Seviye', 'Fonksiyon & YK', 'Dış Danışman'] as const).map((category) => (
              <div key={category} className="space-y-3">
                <h3 className="text-xs font-semibold text-slate-500">{category}</h3>
                <div className="grid grid-cols-1 gap-2.5 md:grid-cols-2">
                  {PRESET_ROLES.filter((r) => r.category === category).map((role) => {
                    const isChecked = selectedRoles.some((r) => r.id === role.id);
                    return (
                      <button
                        key={role.id}
                        type="button"
                        onClick={() => toggleRole(role)}
                        className={`flex items-start justify-between gap-3 border p-3.5 text-left transition-colors ${
                          isChecked
                            ? 'border-slate-900 bg-slate-50'
                            : 'border-slate-200 bg-white hover:border-slate-400'
                        }`}
                      >
                        <div className="min-w-0">
                          <p className="text-sm font-semibold text-slate-900">{role.title}</p>
                          <p className="mt-0.5 text-xs text-slate-500">{role.department}</p>
                          <p className="mt-1 text-xs leading-relaxed text-slate-600">
                            {role.authorityScope}
                          </p>
                        </div>
                        <span
                          className={`mt-0.5 flex h-5 w-5 shrink-0 items-center justify-center border ${
                            isChecked
                              ? 'border-slate-900 bg-slate-900 text-white'
                              : 'border-slate-300 bg-white'
                          }`}
                        >
                          {isChecked && <Check className="h-3.5 w-3.5" />}
                        </span>
                      </button>
                    );
                  })}
                </div>
              </div>
            ))}

            {/* Custom Roles Added */}
            {selectedRoles.some((r) => r.category === 'Özel Rol') && (
              <div className="space-y-2 border-t border-slate-200 pt-4">
                <h3 className="text-xs font-semibold text-slate-500">Eklenen Özel Roller</h3>
                <div className="divide-y divide-slate-200 border border-slate-200">
                  {selectedRoles
                    .filter((r) => r.category === 'Özel Rol')
                    .map((role) => (
                      <div
                        key={role.id}
                        className="flex items-center justify-between gap-4 px-4 py-3 text-sm"
                      >
                        <div>
                          <span className="font-semibold text-slate-900">{role.title}</span>
                          <span className="mx-2 text-slate-400">·</span>
                          <span className="text-xs text-slate-600">{role.authorityScope}</span>
                        </div>
                        <button
                          type="button"
                          onClick={() => toggleRole(role)}
                          className="text-xs font-medium text-rose-800 hover:underline"
                        >
                          Kaldır
                        </button>
                      </div>
                    ))}
                </div>
              </div>
            )}

            {/* Selected Roles Control Mode (Human vs AI Agent) */}
            {selectedRoles.length > 0 && (
              <div className="space-y-3 border-t border-slate-200 pt-5">
                <div>
                  <h3 className="text-sm font-semibold text-slate-900">
                    Rol Kontrol Modu (İnsan / AI Ajanı)
                  </h3>
                  <p className="mt-0.5 text-xs text-slate-600">
                    <strong>İnsan:</strong> Kararı katılımcı verir.{' '}
                    <strong>AI Otonom:</strong> Sıra geldiğinde ajan kendi yetkisiyle karar alır.{' '}
                    <strong>AI Danışman:</strong> Aktif karar vericiye tur öncesi görüş sunar.
                  </p>
                </div>
                <div className="divide-y divide-slate-200 border border-slate-200">
                  {selectedRoles.map((role) => {
                    const mode: RoleControlMode = role.controlMode ?? 'HUMAN';
                    return (
                      <div
                        key={`mode-${role.id}`}
                        className="flex flex-wrap items-center justify-between gap-3 px-4 py-2.5 text-xs"
                      >
                        <div>
                          <span className="font-semibold text-slate-900">{role.title}</span>
                          <span className="ml-2 text-slate-500">({role.department})</span>
                        </div>
                        <div className="inline-flex border border-slate-200 bg-slate-100 p-0.5">
                          <button
                            type="button"
                            onClick={() => setRoleControlMode(role.id, 'HUMAN')}
                            className={`inline-flex items-center gap-1 px-2.5 py-1 font-medium transition-colors ${
                              mode === 'HUMAN'
                                ? 'bg-white text-slate-950 shadow-xs'
                                : 'text-slate-600 hover:text-slate-900'
                            }`}
                          >
                            <User className="h-3 w-3" />
                            İnsan
                          </button>
                          <button
                            type="button"
                            onClick={() => setRoleControlMode(role.id, 'AI_AUTONOMOUS')}
                            className={`inline-flex items-center gap-1 px-2.5 py-1 font-medium transition-colors ${
                              mode === 'AI_AUTONOMOUS'
                                ? 'bg-slate-900 text-white'
                                : 'text-slate-600 hover:text-slate-900'
                            }`}
                          >
                            <Bot className="h-3 w-3" />
                            AI Otonom
                          </button>
                          <button
                            type="button"
                            onClick={() => setRoleControlMode(role.id, 'AI_ADVISOR')}
                            className={`inline-flex items-center gap-1 px-2.5 py-1 font-medium transition-colors ${
                              mode === 'AI_ADVISOR'
                                ? 'bg-teal-800 text-white'
                                : 'text-slate-600 hover:text-slate-900'
                            }`}
                          >
                            <Sparkles className="h-3 w-3" />
                            AI Danışman
                          </button>
                        </div>
                      </div>
                    );
                  })}
                </div>
              </div>
            )}

            {/* Add Custom Role Form */}
            <div className="border-t border-slate-200 pt-5">
              <h3 className="text-sm font-semibold text-slate-900">Özel Katılımcı Rolü Ekle</h3>
              <div className="mt-3 grid grid-cols-1 gap-3 md:grid-cols-4">
                <input
                  type="text"
                  value={customRoleTitle}
                  onChange={(e) => setCustomRoleTitle(e.target.value)}
                  placeholder="Rol Adı (Örn: İş Güvenliği Direktörü)"
                  className="border border-slate-300 px-3 py-2 text-sm focus:border-slate-900 focus:outline-none"
                />
                <input
                  type="text"
                  value={customRoleDept}
                  onChange={(e) => setCustomRoleDept(e.target.value)}
                  placeholder="Departman"
                  className="border border-slate-300 px-3 py-2 text-sm focus:border-slate-900 focus:outline-none"
                />
                <input
                  type="text"
                  value={customRoleAuth}
                  onChange={(e) => setCustomRoleAuth(e.target.value)}
                  placeholder="Yetki ve karar kapsamı"
                  className="border border-slate-300 px-3 py-2 text-sm focus:border-slate-900 focus:outline-none"
                />
                <button
                  type="button"
                  onClick={addCustomRole}
                  disabled={!customRoleTitle.trim()}
                  className="inline-flex items-center justify-center gap-1.5 border border-slate-900 bg-white px-4 py-2 text-xs font-semibold text-slate-900 transition-colors hover:bg-slate-900 hover:text-white disabled:opacity-40"
                >
                  <Plus className="h-4 w-4" />
                  Rol Ekle
                </button>
              </div>
            </div>
          </div>
        )}

        {/* STEP 4: INJECT COUNT & PRESSURE LEVEL */}
        {step === 4 && (
          <div className="space-y-8">
            <div>
              <h2 className="text-xl font-semibold text-slate-950">
                Adım 4 — Hedef Inject Sayısı ve Baskı Seviyesi
              </h2>
              <p className="mt-1 text-sm text-slate-600">
                Egzersizin planlanan inject bütçesini ve kriz yoğunluk profilini belirleyin. <span className="font-mono text-xs">Closure Engine</span> her inject sonunda kanıt doygunluğunu ve kalan bütçeyi raporlayacaktır.
              </p>
            </div>

            <div>
              <div className="flex items-baseline justify-between">
                <label className="text-sm font-semibold text-slate-900">
                  Hedef Inject Sayısı
                </label>
                <span className="font-mono text-sm font-semibold tabular-nums text-slate-900">
                  {targetInjectCount} Inject
                </span>
              </div>
              <div className="mt-3 grid grid-cols-7 gap-2">
                {[2, 3, 4, 5, 6, 7, 8].map((num) => (
                  <button
                    key={num}
                    type="button"
                    onClick={() => setTargetInjectCount(num)}
                    className={`border py-3 font-mono text-sm font-semibold tabular-nums transition-colors ${
                      targetInjectCount === num
                        ? 'border-slate-900 bg-slate-900 text-white'
                        : 'border-slate-200 bg-white text-slate-800 hover:border-slate-400'
                    }`}
                  >
                    {num}
                  </button>
                ))}
              </div>
              <p className="mt-2 text-xs text-slate-500">
                C-seviye masa başı tatbikatlar için genellikle 3 ila 5 inject önerilir.
              </p>
            </div>

            <div className="border-t border-slate-200 pt-6">
              <label className="block text-sm font-semibold text-slate-900">
                Kriz Baskı ve Zorluk Düzeyi
              </label>
              <div className="mt-3 grid grid-cols-1 gap-3 md:grid-cols-2">
                {PRESSURE_LEVELS.map((lvl) => {
                  const selected = pressureLevel === lvl.value;
                  return (
                    <button
                      key={lvl.value}
                      type="button"
                      onClick={() => setPressureLevel(lvl.value)}
                      className={`border p-4 text-left transition-colors ${
                        selected
                          ? 'border-slate-900 bg-slate-50'
                          : 'border-slate-200 bg-white hover:border-slate-400'
                      }`}
                    >
                      <div className="flex items-center justify-between">
                        <span className="text-sm font-semibold text-slate-900">{lvl.value}</span>
                        {selected && <Check className="h-4 w-4 text-slate-900" />}
                      </div>
                      <p className="mt-1.5 text-xs leading-relaxed text-slate-600">
                        {lvl.description}
                      </p>
                    </button>
                  );
                })}
              </div>
            </div>
            <div className="border-t border-slate-200 pt-6">
              <div className="flex items-baseline justify-between">
                <label className="inline-flex items-center gap-2 text-sm font-semibold text-slate-900">
                  <Clock className="h-4 w-4 text-slate-700" />
                  Katılımcı Karar Süresi (Sayaç)
                </label>
                <span className="font-mono text-sm font-semibold tabular-nums text-slate-900">
                  {decisionTimeLimitSeconds === 0
                    ? 'Sınırsız'
                    : `${decisionTimeLimitSeconds} sn`}
                </span>
              </div>
              <div className="mt-3 grid grid-cols-3 gap-2 sm:grid-cols-6">
                {[
                  { label: '60 sn', value: 60 },
                  { label: '90 sn', value: 90 },
                  { label: '120 sn', value: 120 },
                  { label: '180 sn', value: 180 },
                  { label: '300 sn', value: 300 },
                  { label: 'Sınırsız', value: 0 },
                ].map((opt) => (
                  <button
                    key={opt.value}
                    type="button"
                    onClick={() => setDecisionTimeLimitSeconds(opt.value)}
                    className={`border py-2.5 font-mono text-xs font-semibold tabular-nums transition-colors ${
                      decisionTimeLimitSeconds === opt.value
                        ? 'border-slate-900 bg-slate-900 text-white'
                        : 'border-slate-200 bg-white text-slate-800 hover:border-slate-400'
                    }`}
                  >
                    {opt.label}
                  </button>
                ))}
              </div>
              <p className="mt-2 text-xs text-slate-500">
                İnsan katılımcı tanımlanan süre içinde karar vermezse, tur otomatik olarak <strong>Cevap Verilemiyor (Seçenek D)</strong> şeklinde kaydedilir ve sonraki aşamaya geçilir.
              </p>
            </div>
          </div>
        )}

        {/* STEP 5: EXACTLY 5 LOCKED OBJECTIVES */}
        {step === 5 && (
          <div className="space-y-6">
            <div className="flex flex-wrap items-start justify-between gap-4">
              <div className="max-w-2xl">
                <h2 className="text-xl font-semibold text-slate-950">
                  Adım 5 — Tam 5 Egzersiz Hedefi Seçimi
                </h2>
                <p className="mt-1 text-sm text-slate-600">
                  13 maddelik standart katalogdan <strong>tam olarak 5 hedef</strong> seçin. Egzersiz başlatıldığında bu 5 hedef kilitlenir (<span className="font-mono text-xs">OBJECTIVES_LOCKED = true</span>) ve tüm Inject Kapanışı ile AAR değerlendirmeleri yalnızca bu 5 hedef üzerinden yapılır.
                </p>
              </div>
              <div className="border border-slate-900 bg-slate-900 px-4 py-2 font-mono text-sm font-semibold tabular-nums text-white">
                {selectedObjectiveIds.length} / 5 Seçildi
              </div>
            </div>

            <div className="grid grid-cols-1 gap-3 md:grid-cols-2 lg:grid-cols-3">
              {STANDARD_OBJECTIVES.map((obj) => {
                const isSelected = selectedObjectiveIds.includes(obj.id);
                const isMaxReached = !isSelected && selectedObjectiveIds.length >= 5;
                return (
                  <button
                    key={obj.id}
                    type="button"
                    disabled={isMaxReached}
                    onClick={() => toggleObjective(obj.id)}
                    className={`flex flex-col justify-between border p-4 text-left transition-colors ${
                      isSelected
                        ? 'border-slate-900 bg-slate-900 text-white'
                        : isMaxReached
                        ? 'cursor-not-allowed border-slate-200 bg-slate-50 text-slate-400 opacity-60'
                        : 'border-slate-200 bg-white text-slate-900 hover:border-slate-500'
                    }`}
                  >
                    <div>
                      <div className="flex items-start justify-between gap-2">
                        <span
                          className={`font-mono text-xs tabular-nums ${
                            isSelected ? 'text-slate-300' : 'text-slate-400'
                          }`}
                        >
                          {String(obj.code).padStart(2, '0')}
                        </span>
                        {isSelected && <Lock className="h-3.5 w-3.5 text-teal-300" />}
                      </div>
                      <p className="mt-1.5 text-sm font-semibold">{obj.name}</p>
                      <p
                        className={`mt-0.5 text-xs ${
                          isSelected ? 'text-slate-300' : 'text-slate-600'
                        }`}
                      >
                        {obj.turkishName}
                      </p>
                    </div>
                    <p
                      className={`mt-3 text-xs leading-relaxed ${
                        isSelected ? 'text-slate-300' : 'text-slate-500'
                      }`}
                    >
                      {obj.description}
                    </p>
                  </button>
                );
              })}
            </div>

            {/* Summary Strip before locking */}
            <div className="border-t border-slate-200 pt-5 text-xs text-slate-600">
              <span className="font-semibold text-slate-900">Kurulum Özeti:</span>{' '}
              {effectiveCompanyName} · {scenarioTitle} · {selectedRoles.length} katılımcı rol ·{' '}
              {targetInjectCount} Inject · {pressureLevel} Baskı
            </div>
          </div>
        )}
      </div>

      {/* Footer Navigation Controls */}
      <div className="mt-6 flex items-center justify-between gap-4">
        <button
          type="button"
          onClick={() => (step === 1 ? onCancel() : setStep((s) => s - 1))}
          className="inline-flex items-center gap-2 border border-slate-300 bg-white px-4 py-2.5 text-sm font-medium text-slate-700 transition-colors hover:bg-slate-100"
        >
          <ArrowLeft className="h-4 w-4" />
          {step === 1 ? 'Merkeze Dön' : 'Önceki Adım'}
        </button>

        {step < 5 ? (
          <button
            type="button"
            disabled={!canProceedStep()}
            onClick={() => setStep((s) => s + 1)}
            className="inline-flex items-center gap-2 bg-slate-900 px-5 py-2.5 text-sm font-medium text-white transition-colors hover:bg-slate-800 disabled:cursor-not-allowed disabled:opacity-45"
          >
            Sonraki Adım
            <ArrowRight className="h-4 w-4" />
          </button>
        ) : (
          <button
            type="button"
            disabled={selectedObjectiveIds.length !== 5 || isStarting}
            onClick={handleLaunch}
            className="inline-flex items-center gap-2 bg-slate-900 px-6 py-2.5 text-sm font-semibold text-white transition-colors hover:bg-slate-800 disabled:cursor-not-allowed disabled:opacity-45"
          >
            <Lock className="h-4 w-4" />
            Hedefleri Kilitle ve Inject 1&apos;i Başlat ({selectedObjectiveIds.length} / 5)
          </button>
        )}
      </div>
    </div>
  );
}
