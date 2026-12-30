import type { Express, Request, RequestHandler, Response } from "express";
import { createHash } from "node:crypto";
import { GetObjectCommand, type S3Client } from "@aws-sdk/client-s3";
import { pool } from "./db";
import { getShopProduct } from "./ministry-shop-catalog";
import type { ShopAsset } from "./ministry-shop-admin";
import { shopAssetsMatchProduct } from "../shared/ministry-shop-asset-readiness";
import { shopBundleId } from "./ministry-shop-pricing";

type Identity = { uid: string; email?: string; email_verified?: boolean };
type Dependencies = {
  viewer: (req: Request) => Promise<Identity>;
  verifyStoredAssets: (assets: ShopAsset[]) => Promise<void>;
  r2: S3Client | null;
  bucket?: string;
};
type Slot = "book" | "song";
const adminPath = "/api/admin/ministry-gifts";
const giftPath = "/api/ministry-gifts";
const digest = (s: string) => createHash("sha256").update(s).digest("hex");
const emailKey = (s?: string) => s?.trim() ? digest(s.trim().toLowerCase()) : null;
const uidKey = (s?: string) => s?.trim() ? digest(s.trim()) : null;

const ddl = `CREATE TABLE IF NOT EXISTS ministry_care_gifts (
  request_id integer PRIMARY KEY,
  email_key text UNIQUE, uid_key text UNIQUE,
  book text NOT NULL, song text NOT NULL,
  prepared_at timestamptz NOT NULL DEFAULT now(), released_at timestamptz,
  book_state text NOT NULL DEFAULT 'ready', song_state text NOT NULL DEFAULT 'ready',
  book_delivered_at timestamptz, song_delivered_at timestamptz,
  CHECK (book <> song),
  CHECK (released_at IS NULL OR email_key IS NOT NULL OR uid_key IS NOT NULL),
  CHECK (book_state IN ('ready','sending','interrupted','delivered')),
  CHECK (song_state IN ('ready','sending','interrupted','delivered'))
)`;

const columns = "request_id,book,song,released_at,book_state,song_state,book_delivered_at,song_delivered_at";
const requestFields = "id, email, firebase_uid, full_name, created_at, is_anonymous";
function problem(status: number, message: string): never {
  throw Object.assign(new Error(message), { giftStatus: status });
}

export function registerMinistryGifts(app: Express, admin: RequestHandler, deps: Dependencies) {
  // Lazy initialization isolates this feature from checkout and other gift programs.
  let setup: Promise<unknown> | undefined;
  function handle(fn: (req: Request, res: Response) => Promise<void>): RequestHandler {
    return async (req, res) => {
      res.set("Cache-Control", "private, no-store");
      try {
        if (req.method === "POST" && !req.is("application/json")) problem(415,"JSON required.");
        setup ??= pool.query(ddl).catch(err => { setup = undefined; throw err; });
        await setup;
        await fn(req, res);
      } catch (error: any) {
        if (res.headersSent || res.destroyed) return;
        if (error.giftStatus) res.status(error.giftStatus).json({ message: error.message });
        else if (error.status === 401) res.status(401).json({ message: "Please sign in again." });
        else res.status(503).json({ message: "Gift service unavailable. Please refresh to check your downloads." });
      }
    };
  }

  async function asset(id: string, slot: Slot) {
    const item = await getShopProduct(id);
    const { rows } = await pool.query<ShopAsset>(`
      SELECT a.object_key, a.file_name, a.content_type, a.size_bytes
      FROM ministry_shop_assets a LEFT JOIN ministry_shop_sales_controls c ON c.product_id=a.product_id
      WHERE a.product_id=$1 AND NOT coalesce(c.paused,false)`, [id]);
    if (!item || item.kind !== (slot === "book" ? "Book" : "Music") || rows.length !== 1 ||
        rows[0].content_type !== (slot === "book" ? "application/pdf" : "audio/mpeg") ||
        Number(rows[0].size_bytes) > 64000000 || !shopAssetsMatchProduct(item,rows,shopBundleId))
      problem(409, "Choose a published, available single " + (slot === "book" ? "PDF." : "MP3."));
    await deps.verifyStoredAssets(rows);
    return { title: item.title, file: rows[0] };
  }

  app.get(adminPath, admin, handle(async (_req,res) => {
    const { rows: gifts } = await pool.query("SELECT " + columns + ",email_key,uid_key FROM ministry_care_gifts ORDER BY prepared_at DESC");
    const { rows } = await pool.query("SELECT " + requestFields + " FROM prayer_requests WHERE status='new' OR id IN (SELECT request_id FROM ministry_care_gifts) ORDER BY created_at DESC");
    const requests = rows.map(r => {
      const email = emailKey(r.email), uid = uidKey(r.firebase_uid);
      const prior = gifts.find(g => g.request_id === r.id || (email && email === g.email_key) || (uid && uid === g.uid_key));
      return { id:r.id, name:r.is_anonymous ? null : r.full_name, date:r.created_at,
        channel:email ? "Email on file" : uid ? "App account" : "No address or account",
        existing:prior?.request_id };
    });
    res.json({requests, gifts:gifts.map(({email_key,uid_key,...g}) => ({...g, linked:!!(email_key || uid_key)}))});
  }));

  app.post(adminPath, admin, handle(async (req,res) => {
    const { requestId, book, song, action } = req.body || {};
    if (!Number.isSafeInteger(requestId) || typeof book !== "string" || typeof song !== "string" ||
        book === song || !["prepare","edit","release"].includes(action)) problem(400,"Choose one request, one book and one song.");
    const {rows:[r]} = await pool.query("SELECT " + requestFields + " FROM prayer_requests WHERE id=$1",[requestId]);
    if (!r) problem(404,"Request not found.");
    const email = emailKey(r.email), uid = uidKey(r.firebase_uid);
    await Promise.all([asset(book,"book"),asset(song,"song")]);
    if (action === "edit") {
      const updated = await pool.query(`UPDATE ministry_care_gifts SET book=$2, song=$3 WHERE request_id=$1 AND released_at IS NULL`,[requestId,book,song]);
      if (!updated.rowCount) problem(409,"Only a private draft can be changed.");
    } else if (action === "prepare") {
      const saved = await pool.query(`INSERT INTO ministry_care_gifts(request_id,email_key,uid_key,book,song)
        VALUES($1,$2,$3,$4,$5) ON CONFLICT DO NOTHING`,[requestId,email,uid,book,song]);
      if (!saved.rowCount) problem(409,"This request or recipient already has a gift.");
    } else {
      if (!email && !uid) problem(409,"No private account for this request.");
      const saved = await pool.query(`UPDATE ministry_care_gifts SET released_at=now()
        WHERE request_id=$1 AND email_key IS NOT DISTINCT FROM $2 AND uid_key IS NOT DISTINCT FROM $3
        AND book=$4 AND song=$5 AND released_at IS NULL`,[requestId,email,uid,book,song]);
      if (!saved.rowCount) problem(409,"Check the recipient and draft again.");
    }
    res.json({ok:true});
  }));

  async function findGift(req: Request) {
    const person = await deps.viewer(req);
    const email = person.email_verified ? emailKey(person.email) : null;
    const { rows:[gift] } = await pool.query("SELECT " + columns + ` FROM ministry_care_gifts
      WHERE released_at IS NOT NULL AND (email_key=$1 OR (email_key IS NULL AND uid_key=$2))`,
      [email,uidKey(person.uid)]);
    if (!gift) problem(403,"No gift is available for this account. Check that you signed in with the verified email that received the invitation.");
    return gift;
  }

  app.get(giftPath, handle(async (req,res) => {
    const gift = await findGift(req);
    res.json(await Promise.all((["book","song"] as const).map(async slot => ({
      slot, title:(await getShopProduct(gift[slot]))?.title || slot, state:gift[slot+"_state"]
    }))));
  }));

  app.post(giftPath, handle(async (req,res) => {
    const slot: Slot = req.body?.slot;
    if (slot !== "book" && slot !== "song") problem(400,"Select the book or the song.");
    const gift = await findGift(req);
    const {r2,bucket} = deps;
    if (!r2 || !bucket) problem(503,"Storage unavailable.");
    const state = slot + "_state";
    const key = [gift.request_id];
    // The only interpolated identifiers come from the two literal slots above.
    const claim = await pool.query("UPDATE ministry_care_gifts SET "+state+"='sending' WHERE request_id=$1 AND released_at IS NOT NULL AND "+state+" IN ('ready','interrupted')",key);
    if (!claim.rowCount) problem(409,"This download has already started. Refresh to see its status.");
    let settled = false;
    const settle = (completed: boolean) => {
      if (settled) return;
      settled = true;
      // Fail closed if the database is unavailable after a transfer.
      const update = completed ? state+"='delivered', "+slot+"_delivered_at=now()" : state+"='interrupted'";
      void pool.query("UPDATE ministry_care_gifts SET "+update+" WHERE request_id=$1 AND "+state+"='sending'",key)
        .catch(() => console.error("[Care gift] Status update failed", gift.request_id, slot));
    };
    try {
      const {file,title} = await asset(gift[slot],slot);
      const obj = await r2.send(new GetObjectCommand({Bucket:bucket,Key:file.object_key}));
      const bytes = await obj.Body?.transformToByteArray();
      if (!bytes || bytes.length !== Number(file.size_bytes) ||
          createHash("sha256").update(bytes).digest("hex") !== file.object_key.split("/").pop())
        problem(503,"The file could not be verified.");
      if (res.destroyed) { settle(false); return; }
      const name = title.replace(/[^a-zA-Z0-9 _-]/g,"").slice(0,100) + (slot === "book" ? ".pdf" : ".mp3");
      res.set("Content-Disposition",'attachment; filename="'+name+'"');
      res.set("Content-Type",file.content_type);
      res.set("Content-Length",String(bytes.length));
      res.once("finish",() => settle(true));
      res.once("close",() => settle(res.writableFinished));
      res.end(Buffer.from(bytes.buffer,bytes.byteOffset,bytes.length));
    } catch (err) { settle(false); throw err; }
  }));
}
