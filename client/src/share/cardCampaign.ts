const everydayCard = {
  verseText: "Yahweh will keep your going out and your coming in, from this time forward, and forever more.",
  reference: "Psalm 121:8",
  translation: "WEB",
  theme: "sunrise",
  title: "Be Encouraged",
} as const;

const christmasCard = {
  verseText: "For there is born to you today, in David’s city, a Savior, who is Christ the Lord.",
  reference: "Luke 2:11",
  translation: "WEB",
  theme: "celebration-18",
  title: "Merry Christmas",
} as const;

export const BIBLE_CARD_EDITOR_PATH = "/bible/card";

export function getCardCampaign(Christmas: boolean) {
  return Christmas ? christmasCard : everydayCard;
}
