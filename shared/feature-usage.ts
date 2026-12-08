import { isMinistryShopAdminEmail } from "./ministry-shop-access";

export const featureUsageLabels = {
  prayer_plan_click: "Learning to Pray clicks",
  prayer_plan_visit: "Learning to Pray page visits",
  continue_reading_click: "Continue Reading clicks",
  continue_reading_arrival: "Continue Reading arrivals",
  weekly_song_open: "Song of the Week tile clicks",
  weekly_song_view: "Song of the Week player views",
  weekly_song_play: "Song of the Week listens (10+ seconds)",
  language_open: "Language chooser opens",
  language_select: "Language selections",
} as const;

export type FeatureUsageEvent = keyof typeof featureUsageLabels;

export function canViewOwnerFeatureUsage(email: string | null | undefined) {
  return isMinistryShopAdminEmail(email) || email?.trim().toLowerCase() === "365daydevotional@gmail.com";
}
