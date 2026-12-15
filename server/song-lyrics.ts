import { usableLyrics } from "../shared/lyrics";
import { createHash } from "node:crypto";
import { productEdition } from "../shared/song-editions";
import recordings from "./recording-lyrics.json";
import products from "./shop-lyrics.json";

type SongText = { slug: string; id?: number; lyrics?: string | null; title: string; songType?: string | null };
type ProductText = { id: string; title: string; lyrics?: string | null; spiritToneSlug?: string | null };

// Only use the selected edition. Similar names can refer to different languages or mixes.
const sources: Record<string, { id: number; lyrics: string; supersedes?: string }> = recordings;
const legacy: Record<string, {title: string; lyrics: string}> = products;
const singAlong: Record<string, string> = {
  "the-burning-bush-is-calling-combined-instrumental": "the-burning-bush-is-calling",
  "power-from-on-high-instrumental": "power-from-on-high",
  "i-have-decided-to-follow-jesus-instrumental": "i-have-decided-to-follow-jesus",
  "he-walked-on-water-instrumental": "he-walked-on-water",
  "not-by-might-not-by-power-instrumental": "not-by-might-not-by-power",
  "christmas-don-land-remix-instrumental": "christmas-don-land-christmas-a2-remix",
  "silba-para-el-rey-remix-instrumental": "silba-para-el-rey-christmas-a2-baritone-remix",
  "in-his-arms-we-find-our-remix-instrumental": "in-his-arms-we-find-our-christmas-a2-remix",
  "glory-hallelujah-born-this-day-remix-instrumental": "glory-hallelujah-born-this-day-christmas-a2-baritone-remix",
  "whistle-for-the-king-remix-instrumental": "whistle-for-the-king-christmas-a2-baritone-remix",
  "jes-s-dey-reign-for-christmas-remix-instrumental": "jesus-dey-reign-for-christmas-christmas-a2-remix",
  "fire-for-praise-remix-instrumental": "fire-for-praise-christmas-a2-remix",
  "navidad-na-celebration-remix-instrumental": "navidad-na-celebration-christmas-a2-remix",
  "joy-overflow-remix-instrumental": "joy-overflow-christmas-a2-baritone-remix",
  "joy-overflow-for-christmas-remix-instrumental": "joy-overflow-for-christmas-christmas-a2-remix",
  "christmas-joy-remix-instrumental": "christmas-joy-christmas-a2-remix",
  "christmas-joy-has-set-us-free-remix-instrumental": "christmas-joy-has-set-us-free-christmas-a2-remix",
  "my-head-dey-carry-oil-sax-cello-instrumental": "my-head-dey-carry-oil-vocal-edition",
  "you-never-fail-extended-instrumental": "you-never-fail-extended-baritone"
};
const linked: Record<string, string> = {
  "04a7c0f02501473191a399e7903c71fc": "your-mercy-carries-all-our-christmas-a2-remix",
  "5c9a5508c7f346a18c3e182874031034": "jes-s-dey-reign-for-christmas-remix-instrumental",
  "cfc1849df4f949419d00bda4d7db6589": "whistle-for-the-king-remix-instrumental",
  "23e019c2201a437a819a4676b490b36c": "fire-for-praise-remix-instrumental",
  "2c56423b50b94f7c8acf33f247b3279f": "whistle-past-the-sheepfold-us-english"
};

export function withLyrics<T extends SongText>(song: T): T {
  const source = sources[song.slug];
  const text = usableLyrics(song.lyrics);
  // Only replace the three known rough alignment transcripts. Later edits win.
  if (!source || source.id !== song.id || (text && (!source.supersedes ||
    createHash("sha256").update(text).digest("hex") !== source.supersedes))) return song;
  return { ...song, lyrics: source.lyrics };
}

export function publicSongTexts<T extends SongText>(rows: T[]) {
  const songs = rows.map(withLyrics);
  const lyrics = new Map(songs.map(s => [s.slug, usableLyrics(s.lyrics)]));
  return songs.map(s => {
    const companion = lyrics.get(singAlong[s.slug]);
    return companion && !usableLyrics(s.lyrics) ? { ...s, lyrics: companion } : s;
  });
}

export function shopSongText(item: ProductText, songs: Map<string, SongText>) {
  const slug = item.spiritToneSlug || productEdition.get(item.id)?.slug || linked[item.id];
  const song = songs.get(slug);
  const archived = legacy[item.id];
  return {
    instrumental: /\binstrumental\b/i.test(item.title + " " + (song?.songType || "")),
    lyrics: usableLyrics(item.lyrics) || usableLyrics(song?.lyrics) ||
      (archived?.title === item.title ? archived.lyrics : ""),
  };
}
