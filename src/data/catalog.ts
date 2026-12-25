import type {
  CompanyProfile,
  EvidenceStatus,
  ObjectiveInterpretation,
  ParticipantRole,
  PressureLevel,
  StandardObjective,
} from '../types/simulation';

export const STANDARD_OBJECTIVES: StandardObjective[] = [
  {
    id: 'speed_timeliness',
    code: 1,
    name: 'Speed & Timeliness',
    turkishName: 'Hız ve Zamanındalık',
    description: 'Kritik eşiklerde gecikmeden karar alma, ilk müdahale süresi ve tırmandırma temposu.',
  },
  {
    id: 'stakeholder_alignment',
    code: 2,
    name: 'Stakeholder Alignment & Collaboration',
    turkishName: 'Paydaş Uyumu ve İş Birliği',
    description: 'Yönetim kurulu, fonksiyonlar, iş ortakları ve kamu paydaşları arasında eşgüdüm.',
  },
  {
    id: 'resource_efficiency',
    code: 3,
    name: 'Resource Efficiency',
    turkishName: 'Kaynak Verimliliği',
    description: 'Kısıtlı insan kaynağı, teknik kapasite ve acil bütçenin öncelikli alanlara tahsisi.',
  },
  {
    id: 'legal_regulatory_compliance',
    code: 4,
    name: 'Legal, Regulatory & Compliance',
    turkishName: 'Hukuk, Regülasyon ve Uyum',
    description: 'SPK, KVKK, sektörel düzenleyici bildirimleri, sözleşme yükümlülükleri ve imza yetkisi uyumu.',
  },
  {
    id: 'customer_public_trust',
    code: 5,
    name: 'Customer & Public Trust',
    turkishName: 'Müşteri ve Kamuoyu Güveni',
    description: 'Müşteri bağlılığı, kamuoyu nezdinde kurumsal itibar ve şeffaf güven yönetimi.',
  },
  {
    id: 'operational_continuity',
    code: 6,
    name: 'Operational Continuity',
    turkishName: 'Operasyonel Süreklilik',
    description: 'Kritik üretim, hizmet ve tedarik süreçlerinin kabul edilebilir kesinti eşiği içinde sürdürülmesi.',
  },
  {
    id: 'financial_impact',
    code: 7,
    name: 'Financial Impact',
    turkishName: 'Finansal Etki ve Likidite',
    description: 'Nakit akışı, kredi limitleri, gelir kaybı kontrolü ve bilanço dayanıklılığı.',
  },
  {
    id: 'ethics',
    code: 8,
    name: 'Ethics',
    turkishName: 'Etik ve Kurumsal Dürüstlük',
    description: 'Çıkar çatışmasından uzak, insan odaklı, dürüst ve hesap verebilir karar ilkeleri.',
  },
  {
    id: 'data_privacy_security',
    code: 9,
    name: 'Data Privacy & Security',
    turkishName: 'Veri Gizliliği ve Bilgi Güvenliği',
    description: 'Kişisel verilerin korunması, siber tehdit izolasyonu ve dijital varlık bütünlüğü.',
  },
  {
    id: 'adaptability',
    code: 10,
    name: 'Adaptability',
    turkishName: 'Uyum Sağlama ve Esneklik',
    description: 'Değişen kriz dinamikleri ve yeni bulgular karşısında planları çevik biçimde revize etme.',
  },
  {
    id: 'communication',
    code: 11,
    name: 'Communication',
    turkishName: 'İç ve Dış İletişim Etkinliği',
    description: 'Çalışanlar, medya, yatırımcılar ve düzenleyiciler için tutarlı, tek sesli ve doğru bilgi akışı.',
  },
  {
    id: 'decision_quality',
    code: 12,
    name: 'Decision Quality',
    turkishName: 'Karar Kalitesi ve Muhakeme',
    description: 'Belirsizlik altında varsayımları ayrıştırma, kanıta dayalı muhakeme ve ikinci derece etkileri öngörme.',
  },
  {
    id: 'risk_awareness',
    code: 13,
    name: 'Risk Awareness',
    turkishName: 'Risk Farkındalığı ve Öngörü',
    description: 'Zincirleme riskleri, erken uyarı sinyallerini ve ikincil tehdit vektörlerini zamanında tespit etme.',
  },
];

export interface CorporateTemplate {
  id: string;
  label: string;
  summary: string;
  profile: CompanyProfile;
}

export const CORPORATE_TEMPLATES: CorporateTemplate[] = [
  {
    id: 'bist30_energy_industrial',
    label: 'BIST-30 Sanayi ve Enerji Holdingi',
    summary: 'Halka açık, çoklu üretim tesisli, SPK & EPDK regülasyonuna tabi büyük ölçekli sanayi grubu.',
    profile: {
      templateId: 'bist30_energy_industrial',
      companyName: 'Anadolu Enerji ve Sanayi Holding A.Ş.',
      sector: 'Enerji Üretimi, Rafineri ve Ağır Sanayi',
      financialScale: 'Yıllık 145 Milyar TL ciro · 12.400 çalışan · BIST-30 halka açık',
      marketPosition: 'Ulusal enerji arzında %18 pazar payı, 4 Avrupa ülkesine ihracat',
      regulatoryFramework: 'SPK (Özel Durum Açıklamaları / KAP), EPDK, KVKK, Çevre Mevzuatı, İSG',
      authorityAndBudgetLimits:
        'Fonksiyon Direktörleri: 10 Milyon TL acil harcama; CEO: 50 Milyon TL ve geçici tesis durdurma; Yönetim Kurulu: 50 Milyon TL üzeri taahhüt, KAP stratejik açıklaması ve kredi yeniden yapılandırma.',
    },
  },
  {
    id: 'commercial_bank',
    label: 'Ulusal Ticari Banka ve Ödeme Altyapısı',
    summary: 'Yüksek regülasyonlu finans kurumu; BDDK, TCMB, MASAK ve 7/24 dijital bankacılık baskısı.',
    profile: {
      templateId: 'commercial_bank',
      companyName: 'Marmara Finans Bankası A.Ş.',
      sector: 'Bankacılık ve Ödeme Sistemleri',
      financialScale: 'Aktif büyüklük 920 Milyar TL · 6,8 Milyon aktif dijital müşteri · 8.900 çalışan',
      marketPosition: 'Türkiye’nin ilk 6 özel ticari bankasından biri',
      regulatoryFramework: 'BDDK, TCMB, MASAK, SPK, KVKK, ISO 27001 / PCI-DSS',
      authorityAndBudgetLimits:
        'CISO/CTO: Sistem izolasyonu (4 saate kadar kısmi kesinti); CFO: 75 Milyon TL likidite tamponu; CEO: Genel kanal durdurma ve BDDK acil bildirim onayı; YK Başkanı: Kamuya duyuru ve 250 Milyon TL üzeri finansal taahhüt.',
    },
  },
  {
    id: 'healthcare_group',
    label: 'Çok Uluslu Sağlık Grubu ve Hastane Zinciri',
    summary: 'Hasta güvenliği, kritik medikal veri (KVKK özel nitelikli veri) ve yüksek kamuoyu hassasiyeti.',
    profile: {
      templateId: 'healthcare_group',
      companyName: 'Ege Medikal Sağlık Grubu A.Ş.',
      sector: 'Özel Hastanecilik ve Klinik Laboratuvar Hizmetleri',
      financialScale: '18 hastane, 3.200 yatak kapasitesi · 22 Milyar TL ciro · 14.500 sağlık personeli',
      marketPosition: 'Bölgesel lider sağlık ağı ve uluslararası medikal turizm merkezi',
      regulatoryFramework: 'Sağlık Bakanlığı, KVKK (Özel Nitelikli Sağlık Verisi), TİTCK, JCI Akreditasyonu',
      authorityAndBudgetLimits:
        'COO/Başhekimlik: Klinik sevk ve acil protokol; CISO: Sunucu karantinası; CEO: 25 Milyon TL acil tedarik ve basın açıklaması; Yönetim Kurulu: 25 Milyon TL üzeri tazminat/uzlaşma ve hastane geçici kapatma.',
    },
  },
  {
    id: 'aviation_logistics',
    label: 'Küresel Havacılık ve Tedarik Zinciri Operatörü',
    summary: 'Zaman kritik uluslararası kargo/yolcu ağı, gümrük ve SHGM/EASA emniyet mevzuatı.',
    profile: {
      templateId: 'aviation_logistics',
      companyName: 'Avrasya Hava Lojistik ve Taşımacılık A.Ş.',
      sector: 'Havacılık, Kargo ve Entegre Lojistik',
      financialScale: '68 uçaklık filo · 84 Milyar TL ciro · 34 ülkede operasyon',
      marketPosition: 'Bölgenin en büyük hava kargo ve soğuk zincir taşıyıcısı',
      regulatoryFramework: 'SHGM, EASA, IATA Emniyet Standartları, Gümrük Mevzuatı, KVKK',
      authorityAndBudgetLimits:
        'COO: Rota değişikliği ve 15 Milyon TL acil charter; CLO: Otorite ön bildirimi; CEO: 60 Milyon TL operasyonel bütçe ve filo kısmi durdurma; Yönetim Kurulu: Stratejik hat iptali ve sigorta/tazminat fonu onayı.',
    },
  },
  {
    id: 'ecommerce_cloud',
    label: 'Yüksek Ölçekli E-Ticaret ve Bulut Platformu',
    summary: 'Milyonlarca son kullanıcı, satıcı ekosistemi, anlık sosyal medya yayılımı ve BTK/KVKK uyumu.',
    profile: {
      templateId: 'ecommerce_cloud',
      companyName: 'Kuzey Dijital Ticaret ve Teknoloji A.Ş.',
      sector: 'E-Ticaret Pazaryeri, Fintek Cüzdan ve Bulut Altyapı',
      financialScale: 'Yıllık 180 Milyar TL GMV · 24 Milyon kayıtlı kullanıcı · 4.100 çalışan',
      marketPosition: 'Ulusal pazaryeri ilk 2 oyuncusundan biri',
      regulatoryFramework: 'KVKK, BTK, Ticaret Bakanlığı (E-Ticaret Kanunu), TCMB (Ödeme Kuruluşu), Rekabet Kurumu',
      authorityAndBudgetLimits:
        'CTO/CISO: API ve ödeme geçidi kesme; CCO: Müşteri bilgilendirme taslağı (CEO/CLO onaylı); CFO: 30 Milyon TL müşteri telafi bütçesi; CEO/YK: 30 Milyon TL üzeri tazminat ve 72 saatlik KVKK kurul bildirimi nihai onayı.',
    },
  },
];

export const PRESET_ROLES: ParticipantRole[] = [
  {
    id: 'role_ceo',
    title: 'CEO (Genel Müdür)',
    department: 'İcra Kurulu',
    category: 'C-Seviye',
    authorityScope: 'Üst icra yetkisi, kriz komitesi liderliği, kurum dışı ana sözcülük ve yüksek limitli acil bütçe onayı',
  },
  {
    id: 'role_board_chair',
    title: 'Yönetim Kurulu Başkanı',
    department: 'Yönetim Kurulu',
    category: 'Fonksiyon & YK',
    authorityScope: 'Stratejik risk kabulü, imza sirküleri üstü finansal taahhütler, KAP/hissedar stratejik onayları',
  },
  {
    id: 'role_cfo',
    title: 'CFO (Finans Direktörü)',
    department: 'Finans ve Hazine',
    category: 'C-Seviye',
    authorityScope: 'Likidite yönetimi, acil harcama ve kredi limitleri, sigorta teminatları ve finansal raporlama',
  },
  {
    id: 'role_coo',
    title: 'COO (Operasyon Direktörü)',
    department: 'Operasyon ve İş Sürekliliği',
    category: 'C-Seviye',
    authorityScope: 'Üretim/hizmet sürekliliği, alternatif tedarik, saha acil durum ve kapasite yönlendirme',
  },
  {
    id: 'role_ciso',
    title: 'CISO / CTO (Bilgi Güvenliği ve Teknoloji)',
    department: 'Bilgi Teknolojileri ve Siber Güvenlik',
    category: 'C-Seviye',
    authorityScope: 'Sistem izolasyonu, veri ihlali teknik analizi, yedek sistem geçişi ve siber müdahale',
  },
  {
    id: 'role_clo',
    title: 'CLO (Baş Hukuk Müşaviri)',
    department: 'Hukuk ve Regülasyon',
    category: 'C-Seviye',
    authorityScope: 'SPK/KVKK/BDDK yasal bildirim değerlendirmesi, sözleşme yükümlülükleri, ceza/tazminat risk yönetimi',
  },
  {
    id: 'role_cco',
    title: 'CCO (Kurumsal İletişim Direktörü)',
    department: 'Kurumsal İletişim ve Medya',
    category: 'C-Seviye',
    authorityScope: 'Basın bülteni taslakları, sosyal medya izleme, iç iletişim ve paydaş mesaj mimarisi (yasal onay tabi)',
  },
  {
    id: 'role_chro',
    title: 'CHRO (İnsan Kaynakları Direktörü)',
    department: 'İnsan ve Kültür',
    category: 'C-Seviye',
    authorityScope: 'Çalışan güvenliği, sendika/iç iletişim, nöbet ve vardiya planlaması, psikososyal destek',
  },
  {
    id: 'role_cro',
    title: 'CRO (Risk ve Uyum Direktörü)',
    department: 'Kurumsal Risk Yönetimi',
    category: 'C-Seviye',
    authorityScope: 'Risk iştahı takibi, iç kontrol uyumu, regülasyon denetim koordinasyonu ve BCM standartları',
  },
  {
    id: 'role_supply_chain',
    title: 'Tedarik Zinciri Direktörü',
    department: 'Tedarik ve Lojistik',
    category: 'Fonksiyon & YK',
    authorityScope: 'Kritik tedarikçi yönetimi, alternatif kaynak devreye alma ve sevkiyat önceliklendirme',
  },
  {
    id: 'role_cx',
    title: 'Müşteri Deneyimi ve Çağrı Merkezi Direktörü',
    department: 'Müşteri İlişkileri',
    category: 'Fonksiyon & YK',
    authorityScope: 'Müşteri şikayet yönetimi, çağrı merkezi kriz senaryoları ve saha destek koordinasyonu',
  },
  {
    id: 'role_ext_pr',
    title: 'Dış Kriz İletişimi Danışmanı',
    department: 'Dış Danışmanlık',
    category: 'Dış Danışman',
    authorityScope: 'İtibar analizi ve stratejik iletişim önerisi (icra/yayın yetkisi yoktur, tavsiye verir)',
  },
  {
    id: 'role_ext_legal',
    title: 'Dış Regülasyon / KVKK Hukuk Danışmanı',
    department: 'Dış Hukuk Bürosu',
    category: 'Dış Danışman',
    authorityScope: 'Bağımsız mevzuat görüşü ve otorite süreç danışmanlığı (imza yetkisi yoktur)',
  },
  {
    id: 'role_ext_dfir',
    title: 'Adli Bilişim (DFIR) Danışmanı',
    department: 'Dış Siber Müdahale',
    category: 'Dış Danışman',
    authorityScope: 'Bağımsız teknik kök neden ve delil koruma incelemesi (sistem kapatma onayı CISO/CEO’ya aittir)',
  },
];

export const PRESSURE_LEVELS: {
  value: PressureLevel;
  description: string;
}[] = [
  {
    value: 'Düşük',
    description: 'Temel prosedür ve rol netliği testi; sınırlı eşzamanlı gelişme.',
  },
  {
    value: 'Orta',
    description: 'Çoklu paydaş baskısı, kısıtlı bilgi ve standart regülasyon süreleri.',
  },
  {
    value: 'Yüksek',
    description: 'Hızlı tırmanan kriz, çelişkili saha verileri ve keskin hedef ödünleşimleri.',
  },
  {
    value: 'Ekstrem',
    description: 'Yönetim Kurulu düzeyinde eşzamanlı şoklar, yoğun kamuoyu ve likidite/yetki baskısı.',
  },
];

export const INTERPRETATION_META: Record<
  ObjectiveInterpretation,
  { label: string; toneClass: string }
> = {
  STRONGLY_SUPPORTED: {
    label: 'STRONGLY_SUPPORTED',
    toneClass: 'text-teal-800 font-semibold',
  },
  SUPPORTED: {
    label: 'SUPPORTED',
    toneClass: 'text-teal-700 font-medium',
  },
  NEUTRAL: {
    label: 'NEUTRAL',
    toneClass: 'text-slate-600 font-medium',
  },
  STRAINED: {
    label: 'STRAINED',
    toneClass: 'text-amber-800 font-medium',
  },
  STRONGLY_STRAINED: {
    label: 'STRONGLY_STRAINED',
    toneClass: 'text-rose-900 font-semibold',
  },
  TRADE_OFF: {
    label: 'TRADE_OFF',
    toneClass: 'text-amber-900 font-semibold',
  },
  INSUFFICIENT_EVIDENCE: {
    label: 'INSUFFICIENT_EVIDENCE',
    toneClass: 'text-slate-400 font-normal',
  },
};

export const EVIDENCE_META: Record<
  EvidenceStatus,
  { label: string; description: string; toneClass: string }
> = {
  SUFFICIENT: {
    label: 'SUFFICIENT',
    description: 'Karar kalitesini değerlendirmek için yeterli kanıt oluştu',
    toneClass: 'text-slate-900 font-semibold',
  },
  PARTIAL: {
    label: 'PARTIAL',
    description: 'Kısmi gözlem var; ek karar baskısı kanıtı güçlendirir',
    toneClass: 'text-slate-600 font-medium',
  },
  NOT_TESTED: {
    label: 'NOT_TESTED',
    description: 'Bu hedef henüz karar baskısı altında test edilmedi',
    toneClass: 'text-slate-400 font-normal',
  },
};
