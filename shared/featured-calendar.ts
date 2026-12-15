// Each nested array is a single slot. The second slug is used only until
// the corresponding new master has been released. Never shift later dates.
const holiday: Record<string,string[][]> = {
  "2026-12-15":[["leave-a-light-in-the-window"]],
  "2026-12-16":[["pull-up-one-more-chair","christmas-grace-christmas-a2-original"],["congas-in-bethlehem"]],
  "2026-12-17":[["christmas-joy-christmas-a2-remix"]],
  "2026-12-18":[["the-shepherds-couldnt-keep-still"],["sway-beneath-the-christmas-star"]],
  "2026-12-19":[["whistle-for-the-king-christmas-a2-baritone-remix"]],
  "2026-12-20":[["come-and-see-what-love-has-done"],["dance-for-emmanuel"]],
  "2026-12-21":[["christmas-crosses-the-ocean"]],
  "2026-12-22":[["bethlehem-pass-the-joy-along","bethlehem-don-wake"],["follow-that-star-tonight"]],
  "2026-12-23":[["a-cradle-for-the-king"]],
  "2026-12-24":[["manger-light-midnight-groove"],["silent-night-holy-grace-christmas-a2-original"]],
  "2026-12-25":[["sing-it-out-the-child-is-here"]],
  "2026-12-26":[["joy-came-dancing-through-the-night"],["the-light-has-come-to-bethlehem"]],
  "2026-12-27":[["we-went-home-another-way","we-three-kings-instrumental"]],
  "2026-12-28":[["glory-round-the-manger"]],
  "2026-12-29":[["joy-overflow-for-christmas-christmas-a2-remix"]],
  "2026-12-30":[["navidad-na-celebration-christmas-a2-remix"]],
  "2026-12-31":[["jesus-dey-reign-for-christmas-christmas-a2-remix"]],
  "2027-01-01":[["christmas-joy-has-set-us-free-christmas-a2-remix"]],
  "2027-01-02":[["your-mercy-carries-all-our-christmas-a2-remix"]],
  "2027-01-03":[["the-night-mercy-came-near"]],
};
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
export const protectedSongs = new Set([...Object.values(holiday).flat(2),...ordinary]);
export function houstonDate(now = new Date()) {
  return new Intl.DateTimeFormat("sv-SE",{ timeZone:"America/Chicago",year:"numeric",month:"2-digit",day:"2-digit" }).format(now);
}
export function dailySongs<T extends {slug:string, isActive:boolean, audioUrl:string|null}>(library:T[],date=houstonDate()):T[] {
  const active = new Map(library.filter(song=>song.isActive && song.audioUrl).map(song=>[song.slug,song]));
  if(holiday[date]) return holiday[date].flatMap(slot=>{
    const slug = slot.find(s=>active.has(s));
    return slug ? [active.get(slug)!] : [];
  });
  const day = Math.floor((Date.parse(date)-Date.parse("2027-01-04"))/86400000);
  if(day<0 || !Number.isFinite(day)) return [];
  const available = ordinary.filter(slug=>active.has(slug));
  return available.length ? [active.get(available[day % available.length])!] : [];
}
export const seasonalCover = new Map<string,string>([
  ["leave-a-light-in-the-window","/music/leave-a-light-in-the-window.png"],
  ["the-shepherds-couldnt-keep-still","/music/the-shepherds-couldnt-keep-still.png"],
  ["manger-light-midnight-groove","/music/manger-light-midnight-groove.png"],
  ["come-and-see-what-love-has-done","/music/come-and-see-what-love-has-done.png"],
]);
