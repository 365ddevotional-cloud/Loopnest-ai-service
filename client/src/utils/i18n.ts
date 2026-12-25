import en from "@/locales/en.json";
import es from "@/locales/es.json";
import fr from "@/locales/fr.json";
import yo from "@/locales/yo.json";
import pcm from "@/locales/pcm.json";
import ha from "@/locales/ha.json";
import ig from "@/locales/ig.json";

export type LocaleKeys = keyof typeof en;
import { READING_LANGUAGES } from "@shared/reading-languages";
export { READING_LANGUAGES };
export const APP_LANGUAGE_CODES = READING_LANGUAGES.map(({ code }) => code);
export type AppLanguage = typeof APP_LANGUAGE_CODES[number];
const locales: Record<AppLanguage, Partial<Record<LocaleKeys, string>>> = {
  en, es, fr, yo, pcm, ha, ig,
  pt: {
    today: "Hoje",
    dailyDevotional: "Devocional diário",
    sundaySchool: "Escola Dominical",
    archive: "Arquivo",
    bible: "Bíblia",
    listen: "Ouvir",
    share: "Compartilhar",
    scripture: "Texto bíblico",
    title: "Título",
    date: "Data",
    prayerPoints: "Motivos de oração",
    faithDeclaration: "Declaração de fé",
    christianQuotes: "Citações cristãs",
    propheticDeclaration: "Declaração profética",
    devotional: "Devocional",
    writtenBy: "Escrito por",
    ui_language: "Idioma",
    ui_back: "Voltar",
    ui_originalContent: "Este texto ainda não está disponível em português. Por enquanto, você pode ler o original.",
    ui_scriptureReading: "Leitura bíblica",
    ui_lesson: "Lição",
    ui_discussion: "Perguntas para discussão",
    ui_prayerFocus: "Tema de oração",
    ui_assignment: "Tarefa da semana",
    ui_copyLesson: "Copiar lição",
    ui_copied: "Copiado",
    ui_audioDidNotStart: "O áudio não começou.",
    ui_listenEnglishOriginal: "Ouvir o original em inglês",
    ui_preparingEnglishAudio: "Preparando o áudio em inglês",
    ui_englishAudioUnavailable: "Áudio em inglês indisponível",
    loadingScripture: "Carregando o texto bíblico…",
    darkMode: "Modo escuro",
    lightMode: "Modo claro",
    sharedFrom: "Compartilhado de",
  },
  he: {
    ui_language: "שפה", ui_back: "חזרה", listen: "האזנה", title: "כותרת", scripture: "כתבי הקודש", prayerPoints: "נושאים לתפילה",
    ui_originalContent: "הטקסט מוצג בשפת המקור. עדיין אין תרגום שעבר בדיקה.",
  },
  hi: {
    ui_language: "भाषा", ui_back: "वापस", listen: "सुनें", title: "शीर्षक", scripture: "पवित्र शास्त्र", prayerPoints: "प्रार्थना के विषय",
    ui_originalContent: "यह पाठ मूल भाषा में दिखाया गया है। समीक्षा किया हुआ अनुवाद अभी उपलब्ध नहीं है।",
  },
  ar: {
    ui_language: "اللغة", ui_back: "رجوع", listen: "استمع", title: "العنوان", scripture: "الكتاب المقدس", prayerPoints: "مواضيع للصلاة",
    ui_originalContent: "يُعرض هذا النص بلغته الأصلية. لم تتوفر بعد ترجمة خضعت للمراجعة.",
  },
  zh: {
    ui_language: "语言", ui_back: "返回", listen: "聆听", title: "标题", scripture: "经文", prayerPoints: "祷告事项",
    ui_originalContent: "此处显示原文。经审核的译文尚未提供。",
  },
  ko: {
    ui_language: "언어", ui_back: "뒤로", listen: "듣기", title: "제목", scripture: "성경 말씀", prayerPoints: "기도 제목",
    ui_originalContent: "이 글은 원문으로 표시됩니다. 검토를 마친 번역은 아직 제공되지 않습니다.",
  },
};

export function isAppLanguage(value: unknown): value is AppLanguage {
  return typeof value === "string" && APP_LANGUAGE_CODES.includes(value as AppLanguage);
}

export function getUIText(key: LocaleKeys, lang?: string): string {
  return (isAppLanguage(lang) ? locales[lang][key] : undefined) || en[key] || key;
}

export function getCurrentLang(): AppLanguage {
  if (typeof window === "undefined") return "en";
  const urlLang = new URLSearchParams(window.location.search).get("lang");
  if (isAppLanguage(urlLang)) return urlLang;
  try {
    const stored = localStorage.getItem("devotionalLang");
    if (isAppLanguage(stored)) return stored;
  } catch { /* Storage can be unavailable in private browsers. */ }
  return "en";
}

export function applyAppLanguage(lang: AppLanguage) {
  if (!isAppLanguage(lang)) return;
  try { localStorage.setItem("devotionalLang", lang); } catch {}
  const url = new URL(window.location.href);
  if (lang === "en") url.searchParams.delete("lang");
  else url.searchParams.set("lang", lang);
  try {
    window.history.replaceState(window.history.state, "", url.pathname + url.search + url.hash);
  } catch {}
  document.documentElement.lang = lang;
  window.dispatchEvent(new Event("app-languagechange"));
}

// Exact interface phrases only: never pass user messages, book text, IDs or prices.
const uiKeysByEnglish = new Map<string, LocaleKeys>();
for (const [key, value] of Object.entries(en)) {
  if (!uiKeysByEnglish.has(value)) uiKeysByEnglish.set(value, key as LocaleKeys);
}
export function translateAppText(source: string, values: Record<string, string | number> = {}, lang = getCurrentLang()): string {
  if (typeof source !== "string") return "";
  const key = uiKeysByEnglish.get(source);
  const text = key ? getUIText(key, lang) : source;
  return text.replace(/\{(\w+)\}/g, (match, name) => Object.hasOwn(values, name) ? String(values[name]) : match);
}

// Localize only recognized account-service messages. Keep diagnostic codes intact.
export function translateAccountError(message: string): string {
  const reset = /^Could not send reset email \(([^)]+)\)\. Please try again\.$/.exec(message);
  if (reset) return `${translateAppText("Could not send reset email. Please try again.")} (${reset[1]})`;
  const domain = /^Email delivery unavailable on this domain \(([^)]+)\)\. Try on the production site\.$/.exec(message);
  if (domain) return `${translateAppText("Email delivery unavailable on this domain. Try on the production site.")} (${domain[1]})`;
  const send = /^Could not send email \(([^)]+)\)\. Please try again\.$/.exec(message);
  if (send) return `${translateAppText("Could not send email. Please try again.")} (${send[1]})`;
  return translateAppText(message);
}

const enumDisplayLabels: Record<string,string> = {
  owner:"Church Owner", lead_pastor:"Lead Pastor", administrator:"Administrator",
  associate_pastor:"Associate Pastor", ministry_leader:"Ministry Leader", group_leader:"Group Leader",
  counselor:"Counselor", prayer_team:"Prayer Team", moderator:"Moderator", member:"Member",
  private:"Private", anonymous:"Anonymous Public", public:"Public",
  new:"New", open:"Open", replied:"Replied", answered:"Answered", closed:"Closed",
  prayer:"Prayer", counseling:"Counseling", healing:"Healing", marriage:"Marriage",
  finance:"Finance", deliverance:"Deliverance", guidance:"Guidance", family:"Family",
  salvation:"Salvation", other:"Other",
};
export function translateEnumLabel(value: string): string {
  return translateAppText(Object.hasOwn(enumDisplayLabels, value) ? enumDisplayLabels[value] : value);
}
