// Localized 2027 greeting cards; defaults to English for unsupported codes.
const greetings = {
  "en": {
    "title": "2027 — The Year of Divine Ability",
    "cta": "Free New Year greeting · Download & share",
    "url": "/new-year-2027.html",
    "image": "/greetings/new-year-2027.jpg",
    "dir": "ltr"
  },
  "yo": {
    "title": "2027 — Ọdún agbára àtọ̀runwá",
    "cta": "Ìkíni ọdún tuntun ọ̀fẹ́ · Ṣe ìgbàsílẹ̀ kí o sì pín",
    "url": "/greetings/new-year-2027-yo.html",
    "image": "/greetings/new-year-2027-yo.jpg",
    "dir": "ltr"
  },
  "es": {
    "title": "2027 — El año del poder divino",
    "cta": "Tarjeta gratuita de Año Nuevo · Descargar y compartir",
    "url": "/greetings/new-year-2027-es.html",
    "image": "/greetings/new-year-2027-es.jpg",
    "dir": "ltr"
  },
  "ha": {
    "title": "2027 — Shekarar ikon Allah",
    "cta": "Gaisuwar sabuwar shekara kyauta · Sauke kuma raba",
    "url": "/greetings/new-year-2027-ha.html",
    "image": "/greetings/new-year-2027-ha.jpg",
    "dir": "ltr"
  },
  "pt": {
    "title": "2027 — O ano do poder divino",
    "cta": "Cartão gratuito de Ano Novo · Baixar e compartilhar",
    "url": "/greetings/new-year-2027-pt.html",
    "image": "/greetings/new-year-2027-pt.jpg",
    "dir": "ltr"
  },
  "fr": {
    "title": "2027 — L’année de la puissance divine",
    "cta": "Carte de vœux gratuite · Télécharger et partager",
    "url": "/greetings/new-year-2027-fr.html",
    "image": "/greetings/new-year-2027-fr.jpg",
    "dir": "ltr"
  },
  "pcm": {
    "title": "2027 — Year of God power",
    "cta": "Free New Year card · Download and share",
    "url": "/greetings/new-year-2027-pcm.html",
    "image": "/greetings/new-year-2027-pcm.jpg",
    "dir": "ltr"
  },
  "ig": {
    "title": "2027 — Afọ ike Chineke",
    "cta": "Kaadị afọ ọhụrụ n’efu · Budata ma kesaa",
    "url": "/greetings/new-year-2027-ig.html",
    "image": "/greetings/new-year-2027-ig.jpg",
    "dir": "ltr"
  },
  "he": {
    "title": "2027 — שנת היכולת האלוהית",
    "cta": "ברכת שנה חדשה בחינם · הורדה ושיתוף",
    "url": "/greetings/new-year-2027-he.html",
    "image": "/greetings/new-year-2027-he.jpg",
    "dir": "rtl"
  },
  "hi": {
    "title": "2027 — ईश्वरीय सामर्थ्य का वर्ष",
    "cta": "निःशुल्क नव वर्ष कार्ड · डाउनलोड और साझा करें",
    "url": "/greetings/new-year-2027-hi.html",
    "image": "/greetings/new-year-2027-hi.jpg",
    "dir": "ltr"
  },
  "ar": {
    "title": "2027 — عام القدرة الإلهية",
    "cta": "بطاقة تهنئة مجانية · تنزيل ومشاركة",
    "url": "/greetings/new-year-2027-ar.html",
    "image": "/greetings/new-year-2027-ar.jpg",
    "dir": "rtl"
  },
  "zh": {
    "title": "2027 — 神圣大能之年",
    "cta": "免费新年贺卡 · 下载和分享",
    "url": "/greetings/new-year-2027-zh.html",
    "image": "/greetings/new-year-2027-zh.jpg",
    "dir": "ltr"
  },
  "ko": {
    "title": "2027 — 하나님의 능력이 임하는 해",
    "cta": "무료 새해 인사 카드 · 다운로드 및 공유",
    "url": "/greetings/new-year-2027-ko.html",
    "image": "/greetings/new-year-2027-ko.jpg",
    "dir": "ltr"
  }
} as const;
export function getNewYearGreeting(language: string) {
  return greetings[language as keyof typeof greetings] ?? greetings.en;
}
