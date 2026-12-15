import { eq } from "drizzle-orm";
import { songs } from "../shared/schema";
import { db } from "./db";
import { publicSongTexts } from "./song-lyrics";

// One query for all editions. Never include media paths or inactive songs.
export async function activeLyrics() {
  const rows = await db.select({ id: songs.id, slug: songs.slug, title: songs.title,
    lyrics: songs.lyrics, songType: songs.songType }).from(songs).where(eq(songs.isActive, true));
  return new Map(publicSongTexts(rows).map(s => [s.slug, s]));
}
