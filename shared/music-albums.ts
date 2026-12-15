import { z } from "zod";

const slug = z.string().regex(/^[a-z0-9][a-z0-9-]{0,99}$/);
const prices = z.record(z.string().regex(/^[A-Z]{2}$/), z.number().int().min(50).max(10000000));
export const musicAlbumSchema = z.object({
  slug,
  title: z.string().trim().min(1).max(180),
  description: z.string().trim().min(1).max(3000),
  cover: z.union([z.literal("/music/christmas-in-motion.png"),z.string().regex(/^\/objects\/uploads\/[a-f0-9-]{36}$/)]),
  slugs: z.array(slug).min(7).max(50).refine(items => new Set(items).size === items.length, "Choose distinct songs."),
  mp3: prices,
  mp4: prices,
  published: z.boolean(),
}).strict().refine(album => !album.published || Object.keys(album.mp3).length + Object.keys(album.mp4).length > 0, "Set at least one edition price before publication.");

export type MusicAlbum = z.infer<typeof musicAlbumSchema>;
export type AlbumFormat = "mp3" | "mp4";
export type AlbumTrack = { slug: string; title: string; audio: string | null; video: string | null };
export type StoredMusicAlbum = MusicAlbum & { revision: string; tracks: AlbumTrack[] };
export function albumProductId(revision: string, format: AlbumFormat) {
  return `album:${format}:${revision}`;
}
export function parseAlbumProductId(id: string): { format: AlbumFormat; revision: string } | null {
  const match = /^album:(mp3|mp4):([a-f0-9]{32})$/.exec(id);
  return match ? { format: match[1] as AlbumFormat, revision: match[2] } : null;
}
