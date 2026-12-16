import { validBundleArchive, videoDownloadPath } from "./music-commerce";
import { isPaidMusicSlug } from "../shared/music-products";
import { seasonalCover } from "../shared/featured-calendar";
import { getShopSalesCounts } from "./ministry-shop-sales-counts";
import { createHmac } from "node:crypto";
import type { Express } from "express";
import { sql } from "drizzle-orm";
import { getShopCatalog, getShopProduct } from "./ministry-shop-catalog";
import { db } from "./db";
import { isMinistryShopAdminEmail } from "../shared/ministry-shop-access";



type VerifyToken = (token: string) => Promise<{ uid: string; email?: string; email_verified?: boolean }>;

export function registerMinistryShopRoutes(app: Express, verifyToken: VerifyToken) {
  // Minimal public metadata for shop artwork + language and genre filters.
  // Do not include source audio paths, lyrics, buyer records or private assets.
  app.get("/api/ministry-shop/spirit-tone-artwork", async (_req, res) => {
    res.set("Cache-Control", "public, max-age=180, stale-while-revalidate=300");
    try {
      const { rows } = await db.execute<{
        id: number; slug: string; title: string; audio_url: string | null; video_url: string | null; video_download_status: string; cover_image_url: string | null; language: string | null;
        genre: string | null; song_type: string | null;
      }>(sql`
        SELECT id, slug, title, cover_image_url, language, genre, song_type,
          audio_url, video_url, video_download_status
        FROM songs WHERE is_active = true ORDER BY created_at DESC, id DESC
      `);
      const catalog = await getShopCatalog();
      const bySlug = new Map(catalog.filter(p => p.spiritToneSlug).map(p => [p.spiritToneSlug, p.id]));
      const byId = new Map(catalog.filter(p => p.spiritToneSongId).map(p => [p.spiritToneSongId, p.id]));
      const recordings = [];
      const artwork: Record<string, string> = {};
      const metadata: Record<string, { language: string; genre: string; songType: string }> = {};
      for (const row of rows) {
        const key = bySlug.get(row.slug) || byId.get(row.id) || `song-${row.id}`;
        // Never expose the media path. Checkout rechecks the file and entitlement.
        const mp3 = validBundleArchive(row.audio_url);
        const mp4 = row.video_download_status !== "disabled" && !!videoDownloadPath(row.video_url);
        if (isPaidMusicSlug(row.slug) && (mp3 || mp4)) {
          recordings.push({ key, slug: row.slug, title: row.title, mp3, mp4 });
        }
        metadata[key] = {
          language: row.language || "Unspecified",
          genre: row.genre || "Unspecified",
          songType: row.song_type || "Unspecified",
        };
        // This specific original image already exists in the app. Do not
        // assign this cover to the other version of God Got Me (song #2).
        const source = row.id === 24 && !row.cover_image_url
          ? "/music/god-got-me.jpg" : seasonalCover.get(row.slug) ?? row.cover_image_url?.trim();
        if (source && ((source.startsWith("/") && !source.startsWith("//")) || /^https:\/\//i.test(source))) {
          artwork[key] = source;
        }
      }
      res.json({ artwork, metadata, recordings });
    } catch {
      res.status(503).json({ message: "SpiritTone catalog metadata is temporarily unavailable." });
    }
  });

  app.get("/api/ministry-shop/sales-counts", async (req,res) => {
    res.set("Cache-Control","private, no-store");
    if (!req.session?.isAdmin) {
      const token=req.get("authorization")?.match(/^Bearer (\S+)$/i)?.[1];
      const account=token ? await verifyToken(token).catch(()=>null) : null;
      if (!account) return res.sendStatus(401);
      if (account.email_verified !== true || !isMinistryShopAdminEmail(account.email)) return res.sendStatus(403);
    }
    try { res.json(await getShopSalesCounts(await getShopCatalog())); }
    catch { res.status(503).json({message:"Sales counts are temporarily unavailable."}); }
  });

  app.get("/api/ministry-shop/favorites", async (_req, res) => {
    try {
      const [catalog, visits] = await Promise.all([
        getShopCatalog(),
        db.execute<{ product_id: string }>(sql`
          SELECT product_id FROM ministry_shop_product_views
          WHERE total > 1 ORDER BY total DESC, product_id ASC
        `),
      ]);
      const published = new Map(catalog.filter(item => !item.replacedBy).map(item => [item.id, item]));
      const products = visits.rows.map(row => row.product_id).filter(id => published.has(id));
      const songs = products.flatMap(id => published.get(id)?.spiritToneSlug || []);
      res.set("Cache-Control", "public, max-age=300");
      res.json({ products, songs });
    } catch {
      res.status(503).json({ message: "Popular releases are temporarily unavailable." });
    }
  });

  app.get("/api/ministry-shop/views", async (req, res) => {
    res.set("Cache-Control", "private, no-store");
    if (req.session?.isAdmin !== true) {
      const token = req.get("authorization")?.match(/^Bearer (\S+)$/i)?.[1];
      if (!token) return res.status(401).json({ message: "Sign in to view product visit counts." });
  
      const account = await verifyToken(token).catch(() => null);
      if (!account) return res.status(401).json({ message: "Sign in to view product visit counts." });
      if (account.email_verified !== true || !isMinistryShopAdminEmail(account.email)) {
        return res.status(403).json({ message: "Admin access required." });
      }
    }

    try {
      const { rows } = await db.execute<{ product_id: string; total: string }>(sql`
        SELECT product_id, total FROM ministry_shop_product_views
      `);
      const catalog = await getShopCatalog();
      const productIds = new Set(catalog.map(item => item.id));
      const views: Record<string, number> = Object.fromEntries(catalog.map(item => [item.id, 0]));
      for (const row of rows) {
        if (productIds.has(row.product_id)) views[row.product_id] = Number(row.total);
      }
      res.json(views);
    } catch {
      res.status(503).json({ message: "Product visit counts are temporarily unavailable." });
    }
  });

  app.post("/api/ministry-shop/:id/visit", async (req, res) => {
    const id = req.params.id;
    let product;
    try { product = await getShopProduct(id); }
    catch { return res.status(503).json({ message: "The shop is temporarily unavailable." }); }
    if (!product) return res.status(404).json({ message: "Product not found." });

    const browserId = req.body?.browserId;
    if (typeof browserId !== "string" || !/^[0-9a-f]{8}-[0-9a-f]{4}-4[0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i.test(browserId)) {
      return res.status(400).json({ message: "Invalid visitor identifier." });
    }

    const secret = process.env.SESSION_SECRET ?? process.env.DATABASE_URL;
    if (!secret) return res.status(503).json({ message: "Product visit counts are temporarily unavailable." });

    const day = new Date().toISOString().slice(0, 10);
    const visitorHash = createHmac("sha256", secret).update(`ministry-shop:${day}:${id}:${browserId.toLowerCase()}`).digest("hex");
    try {
      // The unique visit insert and counter increment commit together, even across replicas.
      await db.execute(sql`
        WITH visit AS (
          INSERT INTO ministry_shop_daily_visits (day, product_id, visitor_hash)
          VALUES (${day}, ${id}, ${visitorHash})
          ON CONFLICT DO NOTHING RETURNING product_id
        )
        INSERT INTO ministry_shop_product_views (product_id, total)
        SELECT product_id, 1 FROM visit
        ON CONFLICT (product_id) DO UPDATE SET total = ministry_shop_product_views.total + 1
      `);
      res.sendStatus(204);
    } catch {
      res.status(503).json({ message: "Product visit counts are temporarily unavailable." });
    }
  });
}
