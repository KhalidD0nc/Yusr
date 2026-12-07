import type { ErrorCode, PlanId } from "@/index";

/**
 * Strings for the result cards, in the five demo languages. The cards follow the language
 * of the reply they belong to. Page chrome stays in English.
 */
export const LANGS = ["id", "ar", "en", "tr", "zh"] as const;
export type Lang = (typeof LANGS)[number];

export const LANG_LABEL: Record<Lang, string> = {
  id: "Bahasa",
  ar: "العربية",
  en: "English",
  tr: "Türkçe",
  zh: "中文",
};

export const LANG_NAME: Record<Lang, string> = {
  id: "Bahasa Indonesia",
  ar: "العربية",
  en: "English",
  tr: "Türkçe",
  zh: "中文",
};

export function toLang(code: string | null | undefined): Lang {
  return (LANGS as readonly string[]).includes(code ?? "") ? (code as Lang) : "en";
}

export const isRtl = (lang: Lang) => lang === "ar";

const PLAN_NAMES: Record<PlanId, { ar: string; latin: string }> = {
  "TEL-UM-ARR-05": { ar: "عمرة وصول", latin: "Umrah Arrival" },
  "TEL-UM-FLEX-03": { ar: "عمرة فليكس", latin: "Umrah Flex" },
  "TEL-UM-OPEN-05": { ar: "عمرة نت مفتوح", latin: "Umrah Open Net" },
};

/** Arabic name in Arabic; the Latin name everywhere else (matches what the agent says). */
export function planName(id: PlanId | string, lang: Lang): string {
  const names = PLAN_NAMES[id as PlanId];
  if (!names) return id;
  return lang === "ar" ? names.ar : names.latin;
}

export function arabicPlanName(id: PlanId | string): string {
  return PLAN_NAMES[id as PlanId]?.ar ?? "";
}

export function formatDate(iso: string, lang: Lang): string {
  const locale = lang === "zh" ? "zh-CN" : lang === "ar" ? "ar-SA-u-nu-latn" : lang;
  return new Intl.DateTimeFormat(locale, { day: "numeric", month: "short", hour: "2-digit", minute: "2-digit" }).format(
    new Date(iso),
  );
}

interface Strings {
  plansTitle: string;
  days: (n: number) => string;
  gb: (n: number) => string;
  unlimited: string;
  sar: (n: number) => string;
  qrTitle: string;
  qrBody: (email: string) => string;
  demoNote: string;
  manualTitle: string;
  smdp: string;
  activationCode: string;
  lpa: string;
  copy: string;
  copied: string;
  validUntil: (date: string) => string;
  steps: string;
  quoteTitle: string;
  extraGb: (n: number) => string;
  toUnlimited: string;
  pay: (n: number) => string;
  sameExpiry: string;
  confirm: string;
  confirming: string;
  confirmed: string;
  doneTitle: string;
  doneBody: (plan: string) => string;
  charged: (n: number) => string;
  replayed: string;
  blockedTitle: string;
  errors: Partial<Record<ErrorCode, string>> & { generic: string };
}

const en: Strings = {
  plansTitle: "Umrah eSIM plans",
  days: (n) => `${n} days`,
  gb: (n) => `${n} GB`,
  unlimited: "Unlimited data",
  sar: (n) => `${n} SAR`,
  qrTitle: "QR code sent",
  qrBody: (email) => `Your eSIM QR code was sent to ${email}.`,
  demoNote: "Demo: no real email is sent.",
  manualTitle: "Install your eSIM manually",
  smdp: "SM-DP+ address",
  activationCode: "Activation code",
  lpa: "Full activation code",
  copy: "Copy",
  copied: "Copied",
  validUntil: (d) => `Valid until ${d}`,
  steps: "Settings → Mobile data → Add eSIM → Enter details manually",
  quoteTitle: "Upgrade offer",
  extraGb: (n) => `+${n} GB more data`,
  toUnlimited: "Unlimited data",
  pay: (n) => `Pay ${n} SAR`,
  sameExpiry: "Your expiry date stays the same.",
  confirm: "Confirm upgrade",
  confirming: "Confirming…",
  confirmed: "Upgrade confirmed",
  doneTitle: "Plan upgraded",
  doneBody: (plan) => `Your line is now on ${plan}.`,
  charged: (n) => `${n} SAR charged (demo).`,
  replayed: "This upgrade was already confirmed.",
  blockedTitle: "Can't do that yet",
  errors: {
    ORDER_NOT_FOUND: "There's no eSIM order on this account yet.",
    ORDER_NOT_IN_SESSION: "This order isn't linked to your account.",
    VERIFICATION_PENDING: "Your identity check isn't finished yet. Complete it, then try again.",
    ACTIVATION_EXPIRED: "Your installation details have expired. A new eSIM needs to be issued.",
    LINE_NOT_ACTIVE: "There's no active line to upgrade.",
    PLAN_NOT_FOUND: "That plan isn't available.",
    PLAN_NOT_HIGHER: "You're already on this plan or a bigger one.",
    QUOTE_NOT_FOUND: "This offer is no longer valid. Ask Yusr for a new one.",
    QUOTE_STALE: "Your plan changed since this offer. Ask Yusr for a new one.",
    generic: "Something went wrong. Please try again.",
  },
};

const ar: Strings = {
  plansTitle: "باقات شريحة العمرة",
  days: (n) => `${n} أيام`,
  gb: (n) => `${n} جيجا`,
  unlimited: "بيانات بلا حدود",
  sar: (n) => `${n} ريال`,
  qrTitle: "تم إرسال الرمز",
  qrBody: (email) => `أرسلنا رمز QR للشريحة إلى ${email}.`,
  demoNote: "تجريبي: ما يتم إرسال بريد فعلي.",
  manualTitle: "ثبّت الشريحة يدويًا",
  smdp: "عنوان SM-DP+",
  activationCode: "رمز التفعيل",
  lpa: "رمز التفعيل الكامل",
  copy: "نسخ",
  copied: "تم النسخ",
  validUntil: (d) => `صالح حتى ${d}`,
  steps: "الإعدادات ← بيانات الجوال ← إضافة eSIM ← إدخال البيانات يدويًا",
  quoteTitle: "عرض الترقية",
  extraGb: (n) => `+${n} جيجا بيانات إضافية`,
  toUnlimited: "بيانات بلا حدود",
  pay: (n) => `ادفع ${n} ريال`,
  sameExpiry: "تاريخ انتهاء باقتك يبقى نفسه.",
  confirm: "تأكيد الترقية",
  confirming: "جارٍ التأكيد…",
  confirmed: "تم تأكيد الترقية",
  doneTitle: "تمت ترقية الباقة",
  doneBody: (plan) => `خطك الآن على باقة ${plan}.`,
  charged: (n) => `تم خصم ${n} ريال (تجريبي).`,
  replayed: "هذي الترقية مؤكدة من قبل.",
  blockedTitle: "ما نقدر ننفذ الطلب الحين",
  errors: {
    ORDER_NOT_FOUND: "ما فيه طلب شريحة على هذا الحساب.",
    ORDER_NOT_IN_SESSION: "هذا الطلب مو مرتبط بحسابك.",
    VERIFICATION_PENDING: "التحقق من هويتك ما اكتمل للحين. كمّله وحاول مرة ثانية.",
    ACTIVATION_EXPIRED: "بيانات التثبيت انتهت صلاحيتها. تحتاج إصدار شريحة جديدة.",
    LINE_NOT_ACTIVE: "ما فيه خط فعّال للترقية.",
    PLAN_NOT_FOUND: "هذي الباقة غير متوفرة.",
    PLAN_NOT_HIGHER: "أنت على هذي الباقة أو أكبر منها.",
    QUOTE_NOT_FOUND: "هذا العرض ما عاد صالح. اطلب من يُسر عرض جديد.",
    QUOTE_STALE: "باقتك تغيّرت بعد هذا العرض. اطلب من يُسر عرض جديد.",
    generic: "صار خطأ. حاول مرة ثانية.",
  },
};

const id: Strings = {
  plansTitle: "Paket eSIM Umrah",
  days: (n) => `${n} hari`,
  gb: (n) => `${n} GB`,
  unlimited: "Data tanpa batas",
  sar: (n) => `${n} SAR`,
  qrTitle: "Kode QR terkirim",
  qrBody: (email) => `Kode QR eSIM Anda sudah dikirim ke ${email}.`,
  demoNote: "Demo: tidak ada email sungguhan yang dikirim.",
  manualTitle: "Pasang eSIM secara manual",
  smdp: "Alamat SM-DP+",
  activationCode: "Kode aktivasi",
  lpa: "Kode aktivasi lengkap",
  copy: "Salin",
  copied: "Tersalin",
  validUntil: (d) => `Berlaku sampai ${d}`,
  steps: "Pengaturan → Seluler → Tambah eSIM → Masukkan detail secara manual",
  quoteTitle: "Penawaran upgrade",
  extraGb: (n) => `+${n} GB data tambahan`,
  toUnlimited: "Data tanpa batas",
  pay: (n) => `Bayar ${n} SAR`,
  sameExpiry: "Tanggal berakhir paket Anda tetap sama.",
  confirm: "Konfirmasi upgrade",
  confirming: "Mengonfirmasi…",
  confirmed: "Upgrade dikonfirmasi",
  doneTitle: "Paket di-upgrade",
  doneBody: (plan) => `Nomor Anda sekarang memakai paket ${plan}.`,
  charged: (n) => `${n} SAR ditagihkan (demo).`,
  replayed: "Upgrade ini sudah dikonfirmasi sebelumnya.",
  blockedTitle: "Belum bisa dilakukan",
  errors: {
    ORDER_NOT_FOUND: "Belum ada pesanan eSIM di akun ini.",
    ORDER_NOT_IN_SESSION: "Pesanan ini tidak terhubung dengan akun Anda.",
    VERIFICATION_PENDING: "Verifikasi identitas Anda belum selesai. Selesaikan dulu, lalu coba lagi.",
    ACTIVATION_EXPIRED: "Detail pemasangan sudah kedaluwarsa. Perlu eSIM baru.",
    LINE_NOT_ACTIVE: "Tidak ada nomor aktif untuk di-upgrade.",
    PLAN_NOT_FOUND: "Paket itu tidak tersedia.",
    PLAN_NOT_HIGHER: "Anda sudah memakai paket ini atau yang lebih besar.",
    QUOTE_NOT_FOUND: "Penawaran ini sudah tidak berlaku. Minta penawaran baru ke Yusr.",
    QUOTE_STALE: "Paket Anda berubah sejak penawaran ini. Minta penawaran baru ke Yusr.",
    generic: "Terjadi kesalahan. Silakan coba lagi.",
  },
};

const tr: Strings = {
  plansTitle: "Umre eSIM paketleri",
  days: (n) => `${n} gün`,
  gb: (n) => `${n} GB`,
  unlimited: "Sınırsız internet",
  sar: (n) => `${n} SAR`,
  qrTitle: "QR kodu gönderildi",
  qrBody: (email) => `eSIM QR kodunuz ${email} adresine gönderildi.`,
  demoNote: "Demo: gerçek e-posta gönderilmez.",
  manualTitle: "eSIM'i elle kurun",
  smdp: "SM-DP+ adresi",
  activationCode: "Etkinleştirme kodu",
  lpa: "Tam etkinleştirme kodu",
  copy: "Kopyala",
  copied: "Kopyalandı",
  validUntil: (d) => `${d} tarihine kadar geçerli`,
  steps: "Ayarlar → Hücresel → eSIM ekle → Bilgileri elle gir",
  quoteTitle: "Yükseltme teklifi",
  extraGb: (n) => `+${n} GB ek internet`,
  toUnlimited: "Sınırsız internet",
  pay: (n) => `${n} SAR öde`,
  sameExpiry: "Paketinizin bitiş tarihi aynı kalır.",
  confirm: "Yükseltmeyi onayla",
  confirming: "Onaylanıyor…",
  confirmed: "Yükseltme onaylandı",
  doneTitle: "Paket yükseltildi",
  doneBody: (plan) => `Hattınız artık ${plan} paketinde.`,
  charged: (n) => `${n} SAR tahsil edildi (demo).`,
  replayed: "Bu yükseltme zaten onaylandı.",
  blockedTitle: "Şu an yapılamıyor",
  errors: {
    ORDER_NOT_FOUND: "Bu hesapta henüz eSIM siparişi yok.",
    ORDER_NOT_IN_SESSION: "Bu sipariş hesabınıza bağlı değil.",
    VERIFICATION_PENDING: "Kimlik doğrulamanız henüz tamamlanmadı. Tamamlayıp tekrar deneyin.",
    ACTIVATION_EXPIRED: "Kurulum bilgilerinin süresi doldu. Yeni bir eSIM gerekiyor.",
    LINE_NOT_ACTIVE: "Yükseltilecek aktif bir hat yok.",
    PLAN_NOT_FOUND: "Bu paket mevcut değil.",
    PLAN_NOT_HIGHER: "Zaten bu pakette veya daha büyüğündesiniz.",
    QUOTE_NOT_FOUND: "Bu teklif artık geçerli değil. Yusr'dan yeni bir teklif isteyin.",
    QUOTE_STALE: "Bu tekliften sonra paketiniz değişti. Yusr'dan yeni bir teklif isteyin.",
    generic: "Bir sorun oluştu. Lütfen tekrar deneyin.",
  },
};

const zh: Strings = {
  plansTitle: "副朝 eSIM 套餐",
  days: (n) => `${n} 天`,
  gb: (n) => `${n} GB`,
  unlimited: "无限流量",
  sar: (n) => `${n} 里亚尔`,
  qrTitle: "二维码已发送",
  qrBody: (email) => `您的 eSIM 二维码已发送至 ${email}。`,
  demoNote: "演示：不会发送真实邮件。",
  manualTitle: "手动安装 eSIM",
  smdp: "SM-DP+ 地址",
  activationCode: "激活码",
  lpa: "完整激活码",
  copy: "复制",
  copied: "已复制",
  validUntil: (d) => `有效期至 ${d}`,
  steps: "设置 → 蜂窝网络 → 添加 eSIM → 手动输入信息",
  quoteTitle: "升级优惠",
  extraGb: (n) => `额外增加 ${n} GB 流量`,
  toUnlimited: "无限流量",
  pay: (n) => `支付 ${n} 里亚尔`,
  sameExpiry: "套餐到期日保持不变。",
  confirm: "确认升级",
  confirming: "正在确认…",
  confirmed: "已确认升级",
  doneTitle: "套餐已升级",
  doneBody: (plan) => `您的号码现已使用 ${plan} 套餐。`,
  charged: (n) => `已扣费 ${n} 里亚尔（演示）。`,
  replayed: "此升级之前已确认。",
  blockedTitle: "暂时无法办理",
  errors: {
    ORDER_NOT_FOUND: "此账户还没有 eSIM 订单。",
    ORDER_NOT_IN_SESSION: "此订单未关联到您的账户。",
    VERIFICATION_PENDING: "您的身份验证尚未完成。完成后请重试。",
    ACTIVATION_EXPIRED: "安装信息已过期，需要重新签发 eSIM。",
    LINE_NOT_ACTIVE: "没有可升级的有效号码。",
    PLAN_NOT_FOUND: "该套餐不可用。",
    PLAN_NOT_HIGHER: "您已在使用此套餐或更高的套餐。",
    QUOTE_NOT_FOUND: "此优惠已失效，请向 Yusr 获取新的优惠。",
    QUOTE_STALE: "您的套餐在此优惠之后已变更，请向 Yusr 获取新的优惠。",
    generic: "出现问题，请重试。",
  },
};

export const STRINGS: Record<Lang, Strings> = { en, ar, id, tr, zh };

export function errorText(code: string, lang: Lang): string {
  const errors = STRINGS[lang].errors;
  return errors[code as ErrorCode] ?? errors.generic;
}

/** Example phrases from docs/05-languages.md, tappable in the widget (also the mic fallback). */
export const SUGGESTIONS: Record<"resend" | "manual" | "upgrade" | "plans", Record<Lang, string>> = {
  resend: {
    id: "Kode QR SIM saya hilang, bisa dikirim ulang?",
    ar: "ضاع مني رمز الشريحة، ممكن ترسله مرة ثانية؟",
    en: "I lost my eSIM QR code, can you send it again?",
    tr: "eSIM QR kodumu kaybettim, tekrar gönderebilir misiniz?",
    zh: "我的eSIM二维码丢了，可以再发一次吗？",
  },
  manual: {
    id: "Saya tidak bisa memindai kode QR-nya.",
    ar: "ما قدرت أمسح الرمز.",
    en: "I can't scan the QR code.",
    tr: "QR kodunu tarayamıyorum.",
    zh: "我扫不了二维码。",
  },
  upgrade: {
    id: "Saya butuh kuota lebih, tolong upgrade paket saya.",
    ar: "أبي بيانات أكثر، رقّ باقتي.",
    en: "I need more data, please upgrade my plan.",
    tr: "Daha fazla internete ihtiyacım var, paketimi yükseltir misiniz?",
    zh: "我需要更多流量，请帮我升级套餐。",
  },
  plans: {
    id: "Paket apa saja yang ada?",
    ar: "وش الباقات المتوفرة؟",
    en: "Which plans do you have?",
    tr: "Hangi paketler var?",
    zh: "有哪些套餐？",
  },
};

/** English toasts for API and device errors (page chrome is English). */
export function turnErrorText(code: string): string {
  switch (code) {
    case "NO_SPEECH":
      return "I didn't catch that. Try again a little closer to the mic.";
    case "STT_FAILED":
      return "Couldn't hear that clearly. Try again, or type your question.";
    case "AGENT_FAILED":
      return "Yusr couldn't answer just now. Please try again.";
    case "AUDIO_TOO_LARGE":
      return "That recording was too long. Try a shorter question.";
    case "TEXT_TOO_LONG":
      return "That message is too long.";
    case "NETWORK":
      return "No connection. Check the Wi-Fi and try again.";
    default:
      return "Something went wrong. Please try again.";
  }
}
