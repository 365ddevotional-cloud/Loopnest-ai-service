import { usableLyrics } from "./lyrics";

// The seven selected recordings retain their original Houston calendar slots.
// The New Year weekend keeps the latest December release available; the existing January 4 rotation is unchanged.
const holiday: Record<string,string[]> = {
  "2026-12-15":["leave-a-light-in-the-window"],
  "2026-12-16":["pull-up-one-more-chair"],
  "2026-12-18":["the-shepherds-couldnt-keep-still"],
  "2026-12-20":["come-and-see-what-love-has-done"],
  "2026-12-22":["bethlehem-pass-the-joy-along"],
  "2026-12-24":["manger-light-midnight-groove"],
  "2026-12-27":["we-went-home-another-way"],
  "2027-01-01":["we-went-home-another-way"],
  "2027-01-02":["we-went-home-another-way"],
  "2027-01-03":["we-went-home-another-way"],
};
// Keep existing paid previews protected even after leaving the calendar.
const archive = [
  "christmas-grace-christmas-a2-original",
  "congas-in-bethlehem",
  "christmas-joy-christmas-a2-remix",
  "sway-beneath-the-christmas-star",
  "whistle-for-the-king-christmas-a2-baritone-remix",
  "dance-for-emmanuel",
  "christmas-crosses-the-ocean",
  "bethlehem-don-wake",
  "follow-that-star-tonight",
  "a-cradle-for-the-king",
  "silent-night-holy-grace-christmas-a2-original",
  "sing-it-out-the-child-is-here",
  "joy-came-dancing-through-the-night",
  "the-light-has-come-to-bethlehem",
  "we-three-kings-instrumental",
  "glory-round-the-manger",
  "joy-overflow-for-christmas-christmas-a2-remix",
  "navidad-na-celebration-christmas-a2-remix",
  "jesus-dey-reign-for-christmas-christmas-a2-remix",
  "christmas-joy-has-set-us-free-christmas-a2-remix",
  "your-mercy-carries-all-our-christmas-a2-remix",
  "the-night-mercy-came-near",
];
const ordinary = [
  "the-fruit-of-the-spirit-based-on-galatians-5-22-23", "green-pastures", "run-the-race-remastered",
  "the-lord-is-my-refuge","the-burning-bush-is-calling","i-got-the-victory",
  "i-can-do-all-things-based-on-philippians-4-13-1","he-walked-on-water","baba-god-na-our-father",
  "your-name-is-to-be-hallowed","you-never-fail-extended-baritone","lift-him-high","shine-your-light-on-me",
  "the-armor-of-god-based-on-ephesians-6-10-18","theres-a-way-out","the-lord-is-my-shepherd-king",
  "cloud-by-day-fire-by-night","the-ten-commandments-song-english-spanish","wrestled-until-the-blessing-came","my-savior-lives",
  "the-peace-that-passes-understanding-based-on-philippians-4-6-7","my-head-carries-oil-english-edition",
  "not-by-might-not-by-power","the-blessing-of-abraham","i-have-decided-to-follow-jesus",
  "josephs-dream-came-true","the-joy-of-the-lord-is-my-strength",
  "i-am-the-way-john-14-6","he-dey-answer-sharp-sharp","rivers-of-living-water","levanto-mi-voz",
  "power-from-on-high","httpssunocomszwxru9zibzreqhly","the-lord-is-my-light--el-seor-es-mi-luz",
  "he-never-fails-remix","oluwa-na-my-confidence-mandarin","when-i-remember-calvary","the-lord-is-my-shepherd",
  "joy-overflow","moono-jesus-me-limpio","this-is-my-fathers-house-mandarin","no-weapon-shall-prosper",
];
export const protectedSongs = new Set([...Object.values(holiday).flat(),...archive,...ordinary]);
export function houstonDate(now = new Date()) {
  return new Intl.DateTimeFormat("sv-SE",{ timeZone:"America/Chicago",year:"numeric",month:"2-digit",day:"2-digit" }).format(now);
}
export function dailySongs<T extends {slug:string, isActive:boolean, audioUrl:string|null, lyrics:string|null}>(library:T[],date=houstonDate()):T[] {
  const active = new Map(library.filter(song=>song.isActive && song.audioUrl).map(song=>[song.slug,song]));
  // Check after choosing the date so a missing text never shifts the rotation.
  function ready(slug: string) {
    const song = active.get(slug);
    return song && usableLyrics(song.lyrics) ? [song] : [];
  }
  if (holiday[date]) return holiday[date].flatMap(ready);
  const day = Math.floor((Date.parse(date)-Date.parse("2027-01-04"))/86400000);
  if(day<0 || !Number.isFinite(day)) return [];
  const available = ordinary.filter(slug=>active.has(slug));
  return available.length ? ready(available[day % available.length]) : [];
}
export const seasonalCover = new Map<string,string>([
  ["pull-up-one-more-chair","/music/pull-up-one-more-chair.png"],
  ["we-went-home-another-way","/music/we-went-home-another-way.png"],
  ["bethlehem-pass-the-joy-along","/music/bethlehem-pass-the-joy-along.png"],
  ["leave-a-light-in-the-window","/music/leave-a-light-in-the-window.png"],
  ["the-shepherds-couldnt-keep-still","/music/the-shepherds-couldnt-keep-still.png"],
  ["manger-light-midnight-groove","/music/manger-light-midnight-groove.png"],
  ["come-and-see-what-love-has-done","/music/come-and-see-what-love-has-done.png"],
]);
