export type HighlightStyle = { color: string; endColor?: string; strength: number };
export type TextRange = { start: number; end: number };
const hex = /^#[a-f\d]{6}$/i;

function rgb(color: string) {
  return [1, 3, 5].map(index => parseInt(color.slice(index, index + 2), 16));
}

function luminance(channels: number[]) {
  return channels.reduce((total, byte, index) => {
    const c = byte / 255;
    return total + (c <= 0.04045 ? c / 12.92 : ((c + 0.055) / 1.055) ** 2.4) * [0.2126, 0.7152, 0.0722][index];
  }, 0);
}

export function highlightAppearance(style?: HighlightStyle) {
  if (!style || typeof style.color !== "string" || !hex.test(style.color) ||
      (style.endColor !== undefined && (typeof style.endColor !== "string" || !hex.test(style.endColor))) ||
      !Number.isFinite(style.strength)) return undefined;

  const strength = Math.min(1, Math.max(0.1, style.strength / 100));
  let stops = [style.color, ...(style.endColor ? [style.endColor] : [])]
    .map(color => rgb(color).map(channel => Math.round(255 + (channel - 255) * strength)));
  const lightest = Math.max(...stops.map(luminance));
  const darkest = Math.min(...stops.map(luminance));
  const white = 1.05 / (lightest + 0.05) > (darkest + 0.05) / 0.05;
  // Bring a mixed light/dark gradient into a readable range with one text color.
  const target = white ? 0 : 255;
  const readable = () => stops.every(stop => white ? 1.05 / (luminance(stop) + 0.05) >= 4.5 : (luminance(stop) + 0.05) / 0.05 >= 4.5);
  while (!readable()) stops = stops.map(stop => stop.map(channel => channel + Math.sign(target - channel) * Math.ceil(Math.abs(target - channel) * 0.08)));
  const colors = stops.map(stop => `rgb(${stop.join(",")})`);
  return { background: colors.length === 2 ? `linear-gradient(110deg, ${colors.join(", ")})` : colors[0], color: white ? "#ffffff" : "#000000" };
}

export function toggleBoldRange(ranges: TextRange[], selected: TextRange): TextRange[] {
  if (selected.start >= selected.end) return ranges;
  if (ranges.some(range => range.start <= selected.start && range.end >= selected.end)) {
    return ranges.flatMap(range => {
      if (range.end <= selected.start || range.start >= selected.end) return [range];
      const remaining: TextRange[] = [];
      if (range.start < selected.start) remaining.push({ start: range.start, end: selected.start });
      if (range.end > selected.end) remaining.push({ start: selected.end, end: range.end });
      return remaining;
    });
  }
  return [...ranges, selected].sort((a,b) => a.start - b.start).reduce<TextRange[]>((merged, range) => {
    const previous = merged.at(-1);
    if (previous && previous.end >= range.start) previous.end = Math.max(previous.end, range.end);
    else merged.push({ ...range });
    return merged;
  }, []);
}

export function formatVerseCopy(book: string, chapter: number, translation: string, verses: { verse: number; text: string }[]) {
  if (!verses.length) return "";
  const first = verses[0].verse, last = verses[verses.length - 1].verse;
  const reference = `${book} ${chapter}:${first}${last === first ? "" : `–${last}`} (${translation})`;
  const text = verses.map(verse => verses.length === 1 ? verse.text : `${verse.verse} ${verse.text}`).join("\n");
  return `${text}\n\n— ${reference}`;
}

const BOLD_KEY = "bible-bold-v1";
export function readBold() {
  try {
    const stored: unknown = JSON.parse(localStorage.getItem(BOLD_KEY) ?? "{}");
    if (stored && typeof stored === "object" && !Array.isArray(stored)) return stored as Record<string, { text: string; ranges: TextRange[] }>;
  } catch {}
  return {};
}

export function loadVerseBold(key: string, text: string, saved = readBold()): TextRange[] {
  const entry = saved[key];
  return entry?.text === text && Array.isArray(entry.ranges) ? entry.ranges.filter(range =>
    Number.isInteger(range?.start) && Number.isInteger(range?.end) &&
    range.start >= 0 && range.end <= text.length && range.start < range.end) : [];
}

export function saveVerseBold(key: string, text: string, ranges: TextRange[]) {
  const saved = readBold();
  if (ranges.length) saved[key] = { text, ranges };
  else delete saved[key];
  localStorage.setItem(BOLD_KEY, JSON.stringify(saved));
}
