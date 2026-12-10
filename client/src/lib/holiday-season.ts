export type HolidayStage = "normal" | "christmas" | "lights" | "fireworks";

const houstonDate = new Intl.DateTimeFormat("en-US", {
  timeZone: "America/Chicago",
  year: "numeric", month: "numeric", day: "numeric",
});

export function getHoustonDate(now: Date) {
  const [month, day, year] = houstonDate.format(now).split("/").map(Number);
  return { month, day, year };
}

export function getHolidayStage(now: Date): HolidayStage {
  const { month, day } = getHoustonDate(now);
  if (month === 12) return day >= 21 ? "lights" : "christmas";
  if (month === 1 && day <= 7) return "fireworks";
  if (month === 1 && day <= 14) return "christmas";
  return "normal";
}

export function isChristmasArtworkSeason(now: Date) {
  const stage = getHolidayStage(now);
  return stage === "christmas" || stage === "lights";
}
