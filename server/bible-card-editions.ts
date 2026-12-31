import { inflateRawSync } from "node:zlib";
import { getAsvChapter } from "./asv-chapters";

export const cardEditions = {
  es: { id: "spaRV1909", name: "Reina Valera 1909" },
  pt: { id: "porbr2018", name: "Bíblia Livre", copyright: "© 2018 Diego Santos, Mario Sérgio, e Marco Teles", license: "CC BY 3.0 BR · creativecommons.org/licenses/by/3.0/br" },
  fr: { id: "fraLSG", name: "Louis Segond 1910" },
  yo: { id: "yor", name: "Biblica® Open Yoruba Contemporary Bible", copyright: "© 2009, 2017 Biblica, Inc." },
  ha: { id: "hausa", name: "Biblica® Open Hausa Contemporary Bible", copyright: "© 2009, 2020 Biblica, Inc." },
  ig: { id: "ibo", name: "Biblica® Open Igbo Contemporary Bible", copyright: "© 2020 Biblica, Inc." },
  he: { id: "heb", name: "Modern Hebrew Bible" },
  hi: { id: "hincv", name: "Biblica® Open Hindi Contemporary Version", copyright: "© 1978, 2009, 2016, 2019 Biblica, Inc." },
  ar: { id: "arb-vd", name: "Arabic Van Dyck Bible" },
  zh: { id: "cmn-cu89s", name: "Chinese Union Version (Simplified)" },
  ko: { id: "kor", name: "Korean Bible 1910" },
} satisfies Record<string, { id: string; name: string; copyright?: string; license?: string }>;

type Edition = { id: string; name: string; copyright?: string; license?: string };
const books = "genesis|exodus|leviticus|numbers|deuteronomy|joshua|judges|ruth|1 samuel|2 samuel|1 kings|2 kings|1 chronicles|2 chronicles|ezra|nehemiah|esther|job|psalms|proverbs|ecclesiastes|song of solomon|isaiah|jeremiah|lamentations|ezekiel|daniel|hosea|joel|amos|obadiah|jonah|micah|nahum|habakkuk|zephaniah|haggai|zechariah|malachi|matthew|mark|luke|john|acts|romans|1 corinthians|2 corinthians|galatians|ephesians|philippians|colossians|1 thessalonians|2 thessalonians|1 timothy|2 timothy|titus|philemon|hebrews|james|1 peter|2 peter|1 john|2 john|3 john|jude|revelation".split("|");
const codes = "GEN EXO LEV NUM DEU JOS JDG RUT 1SA 2SA 1KI 2KI 1CH 2CH EZR NEH EST JOB PSA PRO ECC SOL ISA JER LAM EZE DAN HOS JOE AMO OBA JON MIC NAH HAB ZEP HAG ZEC MAL MAT MAR LUK JOH ACT ROM 1CO 2CO GAL EPH PHI COL 1TH 2TH 1TI 2TI TIT PHM HEB JAM 1PE 2PE 1JO 2JO 3JO JUD REV".split(" ");
const maxArchiveSize = 12 * 1024 * 1024;
const maxVerseFileSize = 20 * 1024 * 1024;

export function parseCardReference(reference: string) {
  const match = /^(.+) (\d+):(\d+)$/.exec(reference);
  if (!match) return null;
  const book = match[1].toLowerCase().replace(/^psalm$/, "psalms");
  const index = books.indexOf(book);
  const chapter = Number(match[2]);
  const verse = Number(match[3]);
  if (index < 0 || chapter < 1 || chapter > 150 || verse < 1 || verse > 176) return null;
  return { book: index + 1, code: codes[index], chapter, verse, key: `${codes[index]} ${chapter}:${verse}` };
}

// Read only the named VPL entry from these single-disk publisher archives.
function readVerseFile(zip: Buffer, name: string) {
  let directory = zip.length - 22;
  const minimum = Math.max(0, directory - 65535);
  while (directory >= minimum && zip.readUInt32LE(directory) !== 0x06054b50) directory--;
  if (directory < minimum) throw new Error("Missing Bible archive directory");
  let offset = zip.readUInt32LE(directory + 16);
  for (let i = 0; i < zip.readUInt16LE(directory + 10); i++) {
    if (offset + 46 > directory || zip.readUInt32LE(offset) !== 0x02014b50) break;
    const length = zip.readUInt16LE(offset + 28);
    const entry = zip.toString("utf8", offset + 46, offset + 46 + length);
    if (entry === name) {
      const method = zip.readUInt16LE(offset + 10);
      const compressed = zip.readUInt32LE(offset + 20);
      const size = zip.readUInt32LE(offset + 24);
      const local = zip.readUInt32LE(offset + 42);
      if (size > maxVerseFileSize || local + 30 > directory || zip.readUInt32LE(local) !== 0x04034b50) break;
      const start = local + 30 + zip.readUInt16LE(local + 26) + zip.readUInt16LE(local + 28);
      if (start + compressed > directory || (method !== 8 && method !== 0)) break;
      const bytes = zip.subarray(start, start + compressed);
      const text = method === 8 ? inflateRawSync(bytes, { maxOutputLength: maxVerseFileSize }) : bytes;
      if (text.length !== size) break;
      return text.toString("utf8");
    }
    offset += 46 + length + zip.readUInt16LE(offset + 30) + zip.readUInt16LE(offset + 32);
  }
  throw new Error("Missing or invalid Bible verse file");
}

type ChapterVerses = Map<number, string>;
const editions = new Map<string, Promise<Map<string, ChapterVerses>>>();
async function loadEdition(edition: Edition) {
  const response = await fetch(`https://ebible.org/Scriptures/${edition.id}_vpl.zip`, { signal: AbortSignal.timeout(15000) });
  if (!response.ok || !response.body) throw new Error(`Bible source HTTP ${response.status}`);
  const reader = response.body.getReader();
  let size = 0;
  const chunks: Buffer[] = [];
  try {
    while (true) {
      const { done, value } = await reader.read();
      if (done) break;
      size += value.length;
      if (size > maxArchiveSize) throw new Error("Bible source archive too large");
      chunks.push(Buffer.from(value));
    }
  } finally {
    await reader.cancel().catch(() => {});
    reader.releaseLock();
  }
  const text = readVerseFile(Buffer.concat(chunks), `${edition.id}_vpl.txt`);
  const result = new Map<string, ChapterVerses>();
  for (const line of text.split(/\r?\n/)) {
    const match = /^\uFEFF?([A-Z0-9]{3} \d+):(\d+)\s+(.+)/u.exec(line);
    if (!match) continue;
    const chapter = result.get(match[1]) ?? new Map<number, string>();
    chapter.set(Number(match[2]), match[3].trim());
    result.set(match[1], chapter);
  }
  return result;
}

export function canonicalCardChapter(location: NonNullable<ReturnType<typeof parseCardReference>>) {
  return getAsvChapter(location.book, location.chapter) as { verses: { verse: number; text: string }[] } | null;
}

export async function findPublishedCardVerse(edition: Edition, location: NonNullable<ReturnType<typeof parseCardReference>>) {
  let pending = editions.get(edition.id);
  if (!pending) {
    pending = loadEdition(edition);
    editions.set(edition.id, pending);
  }
  let bible;
  try {
    bible = await pending;
  } catch (error) {
    if (editions.get(edition.id) === pending) editions.delete(edition.id);
    throw error;
  }
  const chapter = bible.get(`${location.code} ${location.chapter}`);
  const canonical = canonicalCardChapter(location);
  // A different verse sequence can indicate shifted verse numbering, for example in French Psalms.
  if (!chapter || !canonical || chapter.size !== canonical.verses.length || !canonical.verses.every(({ verse }) => chapter.has(verse))) return null;
  const verse = chapter.get(location.verse);
  return verse ? {
    verse, edition: edition.name,
    attribution: edition.copyright ? `${edition.copyright} · ${edition.license ?? "CC BY-SA 4.0"}` : undefined,
    sourceUrl: `https://ebible.org/${edition.id}/copyright.htm`,
  } : null;
}

export function allCanonicalCardVerses() {
  return books.flatMap((_, index) => {
    const verses: { key: string; text: string; reference: string }[] = [];
    for (let chapter = 1; chapter <= 150; chapter++) {
      const data = getAsvChapter(index + 1, chapter) as { book: string; verses: { verse: number; text: string }[] } | null;
      if (!data) break;
      for (const { verse, text } of data.verses) {
        verses.push({ key: `${codes[index]} ${chapter}:${verse}`, reference: `${data.book} ${chapter}:${verse}`, text });
      }
    }
    return verses;
  });
}
