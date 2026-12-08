export type Holiday = "christmas" | "new-year";

const dayInHouston = new Intl.DateTimeFormat("en-US", {
  timeZone: "America/Chicago", month: "numeric", day: "numeric",
});

export function getHolidayWelcome(now: Date, search = ""): Holiday | null {
  const preview = new URLSearchParams(search).get("holiday-preview");
  if (preview === "christmas" || preview === "new-year") return preview;
  const day = dayInHouston.format(now);
  if (day === "12/25") return "christmas";
  if (day === "1/1") return "new-year";
  return null;
}

export const HOLIDAY_WELCOME_TIMING = { fade: 450, greeting: 3000, scripture: 4000 };
