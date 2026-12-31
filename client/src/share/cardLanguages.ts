import type { READING_LANGUAGES } from "@shared/reading-languages";

// Each row follows the editor's preset title order, then the recipient and sender labels.
export const CARD_TITLES = ["", "Be Encouraged", "God's Word for You", "Daily Promise", "Happy Birthday", "Congratulations", "Merry Christmas"] as const;
export const CARD_LABELS = {
  en: [...CARD_TITLES.slice(1), "To", "From"],
  es: ["Cobra ánimo", "La Palabra de Dios para ti", "Promesa diaria", "Feliz cumpleaños", "Felicidades", "Feliz Navidad", "Para", "De"],
  pt: ["Tenha coragem", "A Palavra de Deus para você", "Promessa diária", "Feliz aniversário", "Parabéns", "Feliz Natal", "Para", "De"],
  fr: ["Prends courage", "La Parole de Dieu pour toi", "Promesse du jour", "Joyeux anniversaire", "Félicitations", "Joyeux Noël", "À", "De"],
  yo: ["Mú ọkàn le", "Ọ̀rọ̀ Ọlọ́run fún ọ", "Ìlérí ojoojúmọ́", "Ẹ kú ọjọ́ ìbí", "Oríire", "Ẹ kú Kérésìmesì", "Sí", "Láti ọ̀dọ̀"],
  pcm: ["Make Your Mind Strong", "God Word for You", "Promise for Today", "Happy Birthday", "Congratulations", "Merry Christmas", "To", "From"],
  ha: ["Ka ƙarfafa", "Kalmar Allah gare ka", "Alkawarin yau", "Barka da ranar haihuwa", "Ina taya ka murna", "Barka da Kirsimeti", "Zuwa ga", "Daga"],
  ig: ["Nwee obi ike", "Okwu Chineke maka gị", "Nkwa nke ụbọchị", "Ezi ncheta ọmụmụ", "Ekele", "Ezi ekeresimesi", "Nye", "Site na"],
  he: ["חזקו ואמצו", "דבר אלוהים בשבילך", "הבטחה יומית", "יום הולדת שמח", "ברכות", "חג מולד שמח", "אל", "מאת"],
  hi: ["हिम्मत रखिए", "आपके लिए परमेश्वर का वचन", "आज की प्रतिज्ञा", "जन्मदिन मुबारक", "बधाई", "क्रिसमस की शुभकामनाएँ", "प्रति", "की ओर से"],
  ar: ["تشجّع", "كلمة الله لك", "وعد اليوم", "عيد ميلاد سعيد", "تهانينا", "ميلاد مجيد", "إلى", "من"],
  zh: ["请振作", "上帝给你的话语", "每日应许", "生日快乐", "恭喜", "圣诞快乐", "致", "来自"],
  ko: ["힘내세요", "당신을 위한 하나님의 말씀", "오늘의 약속", "생일 축하합니다", "축하합니다", "메리 크리스마스", "받는 분", "보내는 분"],
} as const satisfies Record<typeof READING_LANGUAGES[number]["code"], readonly string[]>;

export const CHRISTMAS_CARD_VERSES = {
  es: "Hoy les ha nacido en la ciudad de David un Salvador, que es Cristo el Señor.",
  fr: "Aujourd’hui, dans la ville de David, un Sauveur vous est né, c’est le Christ, le Seigneur.",
  yo: "Lónìí ni a bí Olùgbàlà kan fún yín ní ìlú Dáfídì. Òun ni Kristi Olúwa.",
  pcm: "Today for David town, dem don born one Saviour for una. Na Christ the Lord be am.",
  ha: "Yau an haifa muku Mai Ceto a birnin Dawuda. Shi ne Almasihu, Ubangiji.",
  ig: "Taa, a mụrụ unu Onye Nzọpụta n’obodo Devid. Ọ bụ Kraịst, Onyenwe anyị.",
  he: "היום נולד לכם בעיר דוד מושיע, הוא המשיח, האדון.",
  hi: "आज दाऊद के नगर में तुम्हारे लिए एक उद्धारकर्ता जन्मा है, जो मसीह प्रभु है।",
  ar: "وُلد لكم اليوم في مدينة داود مخلّص، هو المسيح الرب.",
  zh: "今天在大卫的城里，为你们诞生了一位救主，就是主基督。",
  ko: "오늘 다윗의 동네에서 여러분을 위해 구원자가 태어나셨습니다. 그분은 주 그리스도이십니다.",
} as const;
