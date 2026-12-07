import { sql } from "drizzle-orm";
import { db } from "./db";
import type { StoredMusicAlbum } from "../shared/music-albums";

export async function ensureMusicAlbumsTable() {
  await db.execute(sql`CREATE TABLE IF NOT EXISTS music_album_revisions (
    revision text PRIMARY KEY, album_slug text NOT NULL, payload jsonb NOT NULL
  )`);
  await db.execute(sql`CREATE TABLE IF NOT EXISTS music_album_downloads (session_id text PRIMARY KEY REFERENCES music_purchase_orders(session_id), issued_at timestamptz NOT NULL DEFAULT now())`);
  await db.execute(sql`CREATE TABLE IF NOT EXISTS music_albums (
    slug text PRIMARY KEY, revision text NOT NULL REFERENCES music_album_revisions(revision)
  )`);
}

export const musicAlbumStorage = {
  async list() {
    const rows = await db.execute(sql`SELECT payload FROM music_albums a
      JOIN music_album_revisions r ON a.revision=r.revision ORDER BY a.slug`);
    return rows.rows.map(row => row.payload as StoredMusicAlbum);
  },
  async get(revision: string, currentOnly: boolean) {
    const rows = await db.execute(sql`SELECT payload FROM music_album_revisions r WHERE r.revision=${revision}
      AND (${!currentOnly} OR EXISTS (SELECT 1 FROM music_albums a WHERE a.revision=r.revision))`);
    return rows.rows[0]?.payload as StoredMusicAlbum | undefined;
  },
  async save(album: StoredMusicAlbum) {
    await db.transaction(async tx => {
      await tx.execute(sql`INSERT INTO music_album_revisions (revision, album_slug, payload)
        VALUES (${album.revision},${album.slug},${JSON.stringify(album)}::jsonb)
        ON CONFLICT (revision) DO NOTHING`);
      await tx.execute(sql`INSERT INTO music_albums (slug, revision) VALUES (${album.slug},${album.revision})
        ON CONFLICT (slug) DO UPDATE SET revision=EXCLUDED.revision`);
    });
  },
  async recordDownload(sessionId: string) {
    await db.execute(sql`INSERT INTO music_album_downloads (session_id) VALUES (${sessionId}) ON CONFLICT DO NOTHING`);
  },
  async stats() {
    const rows = await db.execute(sql`SELECT r.album_slug AS slug, split_part(o.product_id,':',2) AS format, count(*)::int AS sales, count(d.session_id)::int AS downloads
      FROM music_purchase_orders o JOIN music_album_revisions r ON r.revision=split_part(o.product_id,':',3)
      LEFT JOIN music_album_downloads d ON d.session_id=o.session_id
      WHERE o.product_id LIKE 'album:%' AND o.status='paid' GROUP BY 1,2`);
    return rows.rows;
  },
};
