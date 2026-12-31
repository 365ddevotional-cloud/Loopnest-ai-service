import { registerMinistryGifts } from "./ministry-gifts";
import { songEditions } from "./song-review";
import { protectedSongs } from "../shared/featured-calendar";
import { shopCurrencies } from "../shared/shop-countries";
import { estimateShopPrice, shopRate } from "./shop-estimates";
import { getDownloadAccess } from "./download-access";
import { registerNaturalVoice } from "./natural-voice";
import { publishApprovedBookRevision, signedBookFile, correctedEdenKey } from './approved-book-revision';
import { storage } from "./storage";
import { getMusicDownloadUrl } from "./integrations/object_storage/routes";
import { registerGoldBilling } from "./spirittone-gold-billing";
import { goldPeriod } from "./spirittone-gold-invoice";
import { registerShopAudiobooks, assetHash, type ShopOrder } from "./ministry-shop-audio";
import { audioTotal } from "../shared/shop-audiobook";
import { isAndroidReaderRequest } from "./android-reader";
import { createHash } from "node:crypto";
import type { Express, Request, RequestHandler, Response } from "express";
import Stripe from "stripe";
import { GetObjectCommand, HeadObjectCommand, S3Client } from "@aws-sdk/client-s3";
import { getSignedUrl } from "@aws-sdk/s3-request-presigner";
import { sql } from "drizzle-orm";
import { z } from "zod";
import { getShopCatalog, getShopProduct, type ShopCatalogProduct } from "./ministry-shop-catalog";
import { registerShopUploads } from "./ministry-shop-upload";
import { db } from "./db";
import { paymentMatchesOrder } from "./music-commerce";
import { musicCountryFromRequest } from "./music-location";
import { musicRegions, readMusicPrices } from "./music-regions";
import { ministryShopPrice, shopBundleId, supportsMinistryShopStripe } from "./ministry-shop-pricing";
import { registerMinistryShopAdmin, type ShopAsset as Asset } from "./ministry-shop-admin";
import { shopAssetsMatchProduct } from "../shared/ministry-shop-asset-readiness";
import { isVirtualShopAsset, verifyVirtualShopAsset, virtualShopUrl, registerVirtualShopDelivery, restoreVirtualShopPackages } from "./ministry-shop-virtual";

const appTag = "365-ministry-shop-v1";
const base = "https://365dailydevotional.com";
const ephesiansKjvProductId = "1bba40cc97204b8aa57361330939018b";

const earlyChurchStudyEditionId = "536bc4bfe47844c987ddf092ac569032";
const earlyChurchSalesCountries = new Set(["US"]);

function checkoutPrice(product: Parameters<typeof ministryShopPrice>[0], country: string, prices: Parameters<typeof ministryShopPrice>[2]) {
  const price = ministryShopPrice(product, country, prices);
  if (product.id !== earlyChurchStudyEditionId || !price) return price;
  return { ...price, amount: 499, currency: "USD", usdFallback: true };
}

function canSellInCountry(productId: string, country: string, detectedCountry: string | null) {
  if (productId === earlyChurchStudyEditionId) {
    return detectedCountry === country && earlyChurchSalesCountries.has(country);
  }
  if (productId !== ephesiansKjvProductId) return true;
  // This edition may only be sold outside the UK. Require a server-resolved
  // country so selecting a currency cannot bypass the restriction.
  return detectedCountry !== null && detectedCountry === country && country !== "GB";
}

// A Nigerian carrier can route traffic abroad. For NGN web purchases
// accept an explicit buyer declaration when the network is inconclusive.
// Edition restrictions in canSellInCountry still require a network match.
function needsNigeriaConfirmation(country: string, detected: string | null) {
  return country === "NG" && detected !== "NG";
}

const checkoutInput = z.object({
  productId: z.string(),
  purchaseKind: z.enum(["ebook","read-listen","audio"]).default("ebook"),
  bookSessionId: z.string().max(180).optional(),
  country: z.string().regex(/^[A-Z]{2}$/),
  amount: z.number().int().positive(),
  currency: z.string().regex(/^[A-Z]{3}$/),
  confirmNigeria: z.literal(true).optional(),
  acceptedDownloadPolicy: z.literal(true),
}).strict();
const sessionInput = z.object({ sessionId: z.string().regex(/^cs_(test|live)_[A-Za-z0-9_]+$/) }).strict();

type Order = ShopOrder;
type VerifyToken = (token: string) => Promise<{ uid: string; email?: string; email_verified?: boolean }>;

function sendError(res: Response, error: unknown) {
  const e = error as { status?: number; message?: string };
  const status = e?.status && e.status >= 400 && e.status < 500 ? e.status : 503;
  return res.status(status).json({ message: status < 500 ? e.message : "Shop checkout or downloads are temporarily unavailable." });
}

function issue(status: number, message: string): never {
  throw Object.assign(new Error(message), { status });
}

async function canSell(id: string, assets: Asset[], product?: ShopCatalogProduct) {
  return shopAssetsMatchProduct(product ?? await getShopProduct(id, true), assets, shopBundleId);
}

export async function registerMinistryShopCommerce(app: Express, verifyToken: VerifyToken, requireAdmin: RequestHandler, services: {stripe?: Stripe} = {}) {
  registerShopUploads(app, requireAdmin);
  registerVirtualShopDelivery(app);
  void restoreVirtualShopPackages().catch(()=>console.warn("[Virtual shop] recovery could not complete"));
  const env = process.env;
  const bucket = env.SHOP_R2_PRIVATE_BUCKET;
  const r2 = env.R2_ACCOUNT_ID && env.R2_BUCKET_NAME && bucket && bucket !== env.R2_BUCKET_NAME &&
    env.SHOP_R2_ACCESS_KEY_ID && env.SHOP_R2_SECRET_ACCESS_KEY
    ? new S3Client({
      region: "auto", endpoint: `https://${env.R2_ACCOUNT_ID}.r2.cloudflarestorage.com`,
      credentials: { accessKeyId: env.SHOP_R2_ACCESS_KEY_ID, secretAccessKey: env.SHOP_R2_SECRET_ACCESS_KEY },
    }) : null;
  const key = env.STRIPE_SECRET_KEY;
  const secret = env.STRIPE_SHOP_WEBHOOK_SECRET;
  const stripe = services.stripe ?? (key ? new Stripe(key, { maxNetworkRetries: 2, timeout: 20000 }) : null);
  const countries = new Set((env.SHOP_STRIPE_COUNTRIES ?? "").split(",").map(value => value.trim()));
  const enabled = env.SHOP_CHECKOUT_ENABLED === "true" && !!secret && !!stripe && !!r2 &&
    (env.NODE_ENV !== "production" || /^(sk|rk)_live_/.test(key ?? ""));
  const prices = () => readMusicPrices(env.MUSIC_REGIONAL_PRICES_JSON);
  registerMinistryShopAdmin(app, requireAdmin, {
    checkoutConfigured: enabled,
    storageConfigured: !!r2,
    stripeConfigured: !!stripe,
    webhookConfigured: !!secret,
    countries: [...countries].filter(supportsMinistryShopStripe),
  }, canSell);

  async function viewer(req: Request) {
    const header = req.get("authorization");
    if (!header?.startsWith("Bearer ")) issue(401, "Sign in to buy or access your downloads.");
    try { return await verifyToken(header.slice(7)); }
    catch { return issue(401, "Please sign in again."); }
  }

  async function verifyStoredAssets(assets: Asset[]) {
    if (!r2 || !bucket) issue(503, "Shop storage is unavailable.");
    await Promise.all(assets.map(async asset => {
      if(isVirtualShopAsset(asset)) return verifyVirtualShopAsset(asset);
      const object = await r2.send(new HeadObjectCommand({ Bucket: bucket, Key: asset.object_key }));
      if (object.ContentLength !== Number(asset.size_bytes) ||
          object.Metadata?.sha256 !== asset.object_key.split("/").pop()) throw new Error("Stored file differs from catalog.");
    }));
  }

  registerMinistryGifts(app,requireAdmin,{ viewer,verifyStoredAssets,r2,bucket });

  async function orderFor(sessionId: string) {
    const result = await db.execute<Order>(sql`SELECT * FROM ministry_shop_orders WHERE session_id = ${sessionId}`);
    return result.rows[0];
  }

  async function revoke(intentId: string) {
    await db.execute(sql`UPDATE ministry_shop_orders SET status='revoked' WHERE payment_intent_id=${intentId}`);
  }

  async function confirm(order: Order) {
    if (!stripe) issue(503, "Stripe unavailable.");
    const session = await stripe.checkout.sessions.retrieve(order.session_id, { expand: ["payment_intent.latest_charge"] });
    const intent = session.payment_intent as Stripe.PaymentIntent | null;
    const charge = intent?.latest_charge as Stripe.Charge | null;
    if (intent?.id && charge && (charge.amount_refunded > 0 || charge.disputed)) await revoke(intent.id);
    const audioMetadataMatches = order.purchase_kind === "ebook" || (
      session.metadata?.purchaseKind === order.purchase_kind && session.metadata?.editionId === order.reader_edition_id &&
      (order.purchase_kind !== "audio" || session.metadata?.bookSessionId === order.book_session_id));
    if (!audioMetadataMatches || !paymentMatchesOrder(session, {
      sessionId: order.session_id, uid: order.firebase_uid, productId: order.product_id,
      amountCents: order.amount, currency: order.currency, status: order.status, paymentIntentId: order.payment_intent_id,
    }, appTag) || !intent || !charge || !Number.isSafeInteger(charge.created) || charge.created <= 0) {
      issue(403, "A completed payment is required for this download.");
    }

    const expiry = new Date((charge.created + 7200) * 1000).toISOString();
    await db.execute(sql`UPDATE ministry_shop_orders SET status='paid', payment_intent_id=${intent.id},
      download_expires_at=COALESCE(download_expires_at,${expiry}::timestamptz)
      WHERE session_id=${order.session_id} AND status IN ('pending','paid')`);
    const latest = await orderFor(order.session_id);
    if (latest?.status !== "paid" || !latest.download_expires_at) issue(403, "Download access is unavailable.");
    return latest;
  }

  async function canOpenLibrary(req: Request) {
    // A browser's admin cookie must never turn another signed-in buyer into
    // an owner. Only verified account identity can grant free downloads.
    if (!req.get("authorization")) return false;
    const claims = await viewer(req);
    return getDownloadAccess(claims).lifetimeFreeDownloads;
  }

  app.get("/api/ministry-shop/owner-access", async (req,res) => {
    res.set("Cache-Control","private, no-store");
    try { res.json({allowed: await canOpenLibrary(req)}); } catch(error) {sendError(res,error);}
  });

  app.post("/api/ministry-shop/owner-files", async (req,res) => {
    res.set("Cache-Control","private, no-store");
    try {
      if (!await canOpenLibrary(req)) issue(403,"Owner library access is required.");
      const id = z.string().min(1).max(160).safeParse(req.body?.productId);
      if (!id.success) issue(400,"Choose a book or song.");
      const item = await getShopProduct(id.data);
      if (!item || !["Book","Music"].includes(item.kind)) issue(404,"Item unavailable.");
      if (item.spiritToneSlug && protectedSongs.has(item.spiritToneSlug)) issue(402,"Purchase this featured recording to download it.");
      const files: {name:string; url:string; type:string}[] = [];
      const {rows} = await db.execute<Asset>(sql`SELECT object_key,file_name,content_type,size_bytes FROM ministry_shop_assets WHERE product_id=${item.id} ORDER BY object_key`);
      if (r2 && bucket && rows.length && await canSell(item.id,rows,item)) {
        await verifyStoredAssets(rows);
        for (const original of rows) {
          const asset=choices.includes(item.id)?(await corrected(item.id,original)).file:original;
          const url = isVirtualShopAsset(asset) ? virtualShopUrl(asset,900) : await getSignedUrl(r2,new GetObjectCommand({Bucket:bucket,Key:asset.object_key,
            ResponseContentType:asset.content_type,ResponseContentDisposition:"inline; filename*=UTF-8''"+encodeURIComponent(asset.file_name).replace(/['()*]/g,c=>"%"+c.charCodeAt(0).toString(16))}),{expiresIn:900});
          files.push({name:asset.file_name,url,type:asset.content_type});
        }
      }
      if (item.kind === "Music" && item.spiritToneSlug) {
        const song = await storage.getSongBySlug(item.spiritToneSlug);
        if (song?.isActive && song.audioUrl && /^\/objects\/uploads\/[a-f0-9-]{36}$/.test(song.audioUrl)) {
          files.push({name:song.title,url:await getMusicDownloadUrl(song.audioUrl,song.title,"mp3",900,true),type:"audio/mpeg"});
          files.push({name:song.title+".mp3",url:await getMusicDownloadUrl(song.audioUrl,song.title,"mp3"),type:"application/octet-stream"});
        }
      }
      if (!files.length) issue(404,"The publisher has not uploaded a file for this item yet.");
      res.json({files});
    } catch(error) {sendError(res,error);}
  });

  // One invitation, shared across devices. Never issue reusable object URLs.
  const invitation = "d8e1554045fa2e174d7d6d51d155c3b18f69cf64a0abee8828450f9e658869d9";
  const choices = ["dMC6L","uo7BE","soB3H"];
  async function checkInvitation(req: Request) {
    const claims = await viewer(req);
    if (!claims.email_verified || !claims.email ||
        createHash("sha256").update(claims.email.trim().toLowerCase()).digest("hex") !== invitation)
      issue(403,"Entre com o e-mail verificado que recebeu o convite.");
  }
  async function giftFile(id: string) {
    if (!choices.includes(id)) issue(404,"Canção indisponível.");
    const item = await getShopProduct(id);
    const {rows} = await db.execute<Asset>(sql`
      SELECT a.object_key,a.file_name,a.content_type,a.size_bytes FROM ministry_shop_assets a
      LEFT JOIN ministry_shop_sales_controls c ON a.product_id=c.product_id
      WHERE a.product_id=${id} AND NOT coalesce(c.paused,false)`);
    if (item?.kind !== "Music" || rows.length !== 1 || rows[0].content_type !== "audio/mpeg" ||
        !shopAssetsMatchProduct(item,rows,shopBundleId) || Number(rows[0].size_bytes)>64000000)
      issue(409,"Arquivo indisponível.");
    await verifyStoredAssets(rows);
    return rows[0];
  }
  const editions=r2 && bucket ? songEditions(r2,bucket) : null;
  async function corrected(id:string,asset:Asset){
    if(!editions)issue(503,"Audio unavailable");
    return editions(id,asset);
  }
  app.get("/api/ministry-shop/pt-sample/:id",async(req,res)=>{
    try{
      const id=req.params.id;
      const {sample}=await corrected(id,await giftFile(id));
      res.set("Cache-Control","public, max-age=3600").type("audio/mpeg").send(sample);
    }catch{res.sendStatus(503);}
  });
  async function prepareInvitation() {
    await db.execute(sql`CREATE TABLE IF NOT EXISTS ministry_song_gift_claims (
      invitation text NOT NULL, slot smallint NOT NULL CHECK(slot IN (1,2)),
      product_id text NOT NULL, claimed_at timestamptz NOT NULL DEFAULT now(),
      PRIMARY KEY(invitation,slot), UNIQUE(invitation,product_id))`);
    const redeemed=await db.execute<{product_id:string}>(sql`SELECT product_id FROM ministry_song_gift_claims WHERE invitation=${invitation} ORDER BY claimed_at`);
    console.info("[PT gift] claimed",JSON.stringify(redeemed.rows.map(r=>r.product_id).filter(id=>choices.includes(id))));
    for(const id of choices){
      try{
        await corrected(id,await giftFile(id));
        console.info("[Song review] verified",id);
      }catch(e:any){
        console.warn("[Song review] unavailable",id,["upload","format","level","metadata","integrity","source","sample","unexpected edition"].includes(e.message)?e.message:e.name);
      }
    }
  }
  if (env.NODE_ENV==="production") void prepareInvitation().catch(()=>console.warn("[Song gift] Setup unavailable"));
  const giftPath="/api/ministry-shop/presente";
  app.get(giftPath,async(req,res)=>{
    res.set("Cache-Control","private, no-store");
    try {
      await checkInvitation(req);
      const {rows}=await db.execute<{product_id:string}>(sql`SELECT product_id FROM ministry_song_gift_claims WHERE invitation=${invitation}`);
      res.json({used:rows.map(x=>x.product_id)});
    } catch(e){sendError(res,e);}
  });
  app.post(giftPath,async(req,res)=>{
    res.set("Cache-Control","private, no-store");
    try {
      await checkInvitation(req);
      const id=req.body?.id;
      if(!choices.includes(id)) issue(404,"Canção indisponível.");
      const prior=await db.execute<{product_id:string}>(sql`SELECT product_id FROM ministry_song_gift_claims WHERE invitation=${invitation}`);
      if(prior.rows.length>=2 || prior.rows.some(r=>r.product_id===id)) issue(409,"Download já utilizado.");
      const {file}=await corrected(id,await giftFile(id));
      if(!r2 || !bucket) issue(503,"Arquivo indisponível.");
      const obj=await r2.send(new GetObjectCommand({Bucket:bucket,Key:file.object_key}));
      const bytes=await obj.Body?.transformToByteArray();
      if(!bytes || bytes.length!==Number(file.size_bytes) ||
        createHash("sha256").update(bytes).digest("hex")!==file.digest)
        issue(503,"Arquivo indisponível.");
      if(res.destroyed) return;
      // Both unique constraints apply even when two devices submit at once.
      for(const slot of [1,2]){
        const claim=await db.execute(sql`INSERT INTO ministry_song_gift_claims(invitation,slot,product_id)
          VALUES (${invitation},${slot},${id}) ON CONFLICT DO NOTHING RETURNING slot`);
        if(claim.rows.length){
          res.once("finish",()=>console.info("[PT gift] delivered",id,slot));
          res.once("close",()=>{if(!res.writableFinished)console.warn("[PT gift] interrupted",id,slot);});
          res.set("Content-Disposition",'attachment; filename="'+id+'.mp3"');
          return res.type("audio/mpeg").send(Buffer.from(bytes));
        }
      }
      issue(409,"Download já utilizado.");
    } catch(e){sendError(res,e);}
  });

  async function eligibleGoldSongs() {
    const products = await getShopCatalog();
    const {rows} = await db.execute<Asset & {product_id: string}>(sql`
      SELECT a.product_id,a.object_key,a.file_name,a.content_type,a.size_bytes
      FROM ministry_shop_assets a LEFT JOIN ministry_shop_sales_controls c ON c.product_id=a.product_id
      WHERE coalesce(c.paused,false)=false`);
    const assets = new Map<string, Asset[]>();
    for (const row of rows) {
      const list = assets.get(row.product_id) ?? [];
      list.push(row);
      assets.set(row.product_id,list);
    }
    return products.flatMap(product => {
      const files = assets.get(product.id) ?? [];
      return product.kind === "Music" && product.spiritToneSlug && product.packageFormat === "zip"
        && shopAssetsMatchProduct(product, files, shopBundleId)
        ? [{id:product.id,title:product.title,file:files[0]}] : [];
    });
  }

  app.get("/api/spirittone-gold/library", async (req,res) => {
    res.set("Cache-Control","private, no-store");
    try {
      const {uid} = await viewer(req);
      await naturalVoice.reconcile(uid);
      // A returning buyer may arrive before the Stripe webhook or after a missed renewal event.
      if (stripe && process.env.SPIRITTONE_GOLD_PRICE_ID) {
        const checkout = await db.execute<{session_id:string}>(sql`SELECT session_id FROM spirittone_gold_checkout WHERE firebase_uid=${uid}`);
        if (checkout.rows[0]) {
          const session = await stripe.checkout.sessions.retrieve(checkout.rows[0].session_id, {expand:["subscription.latest_invoice"]});
          const sub = session.subscription;
          if (session.status === "complete" && session.client_reference_id === uid && sub && typeof sub !== "string" &&
              sub.latest_invoice && typeof sub.latest_invoice !== "string") {
            const period = goldPeriod(sub.latest_invoice, process.env.SPIRITTONE_GOLD_PRICE_ID);
            if (period && period.uid === uid && period.subscription === sub.id) {
              await db.execute(sql`INSERT INTO spirittone_gold_periods(invoice_id,subscription_id,firebase_uid,starts_at,ends_at)
                VALUES (${period.invoice},${sub.id},${uid},to_timestamp(${period.start}),to_timestamp(${period.end}))
                ON CONFLICT DO NOTHING`);
            }
          }
        }
      }
      const {rows} = await db.execute<{invoice_id:string; ends_at:string; used:number}>(sql`
        SELECT p.invoice_id,p.ends_at,count(s.slot)::int AS used FROM spirittone_gold_periods p
        LEFT JOIN spirittone_gold_selections s USING(invoice_id) WHERE p.firebase_uid=${uid}
        AND p.revoked_at IS NULL AND now() >= p.starts_at AND now() < p.ends_at
        GROUP BY p.invoice_id ORDER BY p.ends_at DESC LIMIT 1`);
      if (!rows[0]) return res.json({period:null,songs:[]});
      const owned = await db.execute<{id:string}>(sql`
        SELECT unnest(s.product_ids) AS id FROM spirittone_gold_selections s
        JOIN spirittone_gold_periods p USING(invoice_id) WHERE p.firebase_uid=${uid} AND p.revoked_at IS NULL
        UNION SELECT product_id FROM ministry_shop_orders WHERE firebase_uid=${uid} AND status='paid'`);
      const ids = new Set(owned.rows.map(row=>row.id));
      const songs = (await eligibleGoldSongs()).map(({id,title})=>({id,title,owned:ids.has(id)}));
      res.json({period:rows[0],songs});
    } catch(error) {sendError(res,error);}
  });

  app.post("/api/spirittone-gold/select", async (req,res) => {
    res.set("Cache-Control","private, no-store");
    try {
      const {uid} = await viewer(req);
      await naturalVoice.reconcile(uid);
      const parsed = z.object({invoice:z.string().min(1).max(255),request:z.string().uuid(),
        songs:z.array(z.string().min(1).max(128)).length(5)}).strict().safeParse(req.body);
      if (!parsed.success || new Set(parsed.data.songs).size !== 5) issue(400,"Choose five different songs.");
      const {invoice,request,songs} = parsed.data;
      const allowed = new Map((await eligibleGoldSongs()).map(song=>[song.id,song]));
      if (!r2 || !bucket) issue(503,"Music downloads are unavailable.");
      const files = await Promise.all(songs.map(async id=>{
        const item = allowed.get(id);
        if (!item) issue(409,"A selected song is no longer available.");
        await verifyStoredAssets([item.file]);
        const url = isVirtualShopAsset(item.file) ? virtualShopUrl(item.file,900) : await getSignedUrl(r2,new GetObjectCommand({Bucket:bucket,Key:item.file.object_key,
          ResponseContentDisposition:"attachment; filename*=UTF-8''"+encodeURIComponent(item.file.file_name)
            .replace(/['()*]/g,char=>"%"+char.charCodeAt(0).toString(16))}),{expiresIn:900});
        return {id,title:item.title,url};
      }));
      try {
        await db.execute(sql`SELECT spirittone_gold_choose(${uid},${invoice},${request}::uuid,
          ARRAY[${sql.join(songs.map(id=>sql`${id}`),sql`,`)}]::text[])`);
      } catch(error) {
        const cause = (error as {cause?:{code?:string}}).cause;
        if (cause?.code === "P0001") issue(409,"This selection could not be claimed. Refresh your membership to see the remaining sets.");
        throw error;
      }
      res.json({files});
    } catch(error) {sendError(res,error);}
  });

  const verifyPackages = async () => {
    const songs = await eligibleGoldSongs();
    if (songs.length < 10) issue(409,"Ten eligible song packages are required to open enrollment.");
    await verifyStoredAssets(songs.slice(0,10).map(song=>song.file));
  };
  registerGoldBilling(app, { stripe, viewer, sendError, verifyPackages });
  const audiobooks = registerShopAudiobooks(app, {viewer,confirm,r2,bucket,requireAdmin});
  const naturalVoice = registerNaturalVoice(app,{stripe,viewer,r2,bucket,verifyPackages});

  app.get("/api/ministry-shop/prices", async (req, res) => {
    res.setHeader("Cache-Control", "private, no-store");
    try {
      const detectedCountry = musicCountryFromRequest(req);
      const hint = typeof req.query.hint === "string" ? req.query.hint : null;
      const country = typeof req.query.country === "string" ? req.query.country :
        hint === "NG" ? "NG" : detectedCountry || hint;
      if (!country || !/^[A-Z]{2}$/.test(country) || !shopCurrencies[country]) return res.json({ products: {} });
      const local = prices();
      const currency = shopCurrencies[country];
      const configured = !!local[country] && musicRegions[country]?.currency === currency;
      const rate = !configured || ["GH","KW","OM"].includes(country) ? await shopRate(currency) : undefined;
      const catalog = await getShopCatalog();
      const byId = new Map(catalog.map(item => [item.id,item]));
      const purchasable = new Set<string>();
      const paused = new Set<string>();
      if (configured && enabled && countries.has(country)) {
        const { rows } = await db.execute<Asset & {product_id: string; paused: boolean}>(sql`
          SELECT assets.*, coalesce(control.paused, false) AS paused
          FROM ministry_shop_assets assets LEFT JOIN ministry_shop_sales_controls control
            ON control.product_id = assets.product_id`);
        const groups = new Map<string, Asset[]>();
        for (const asset of rows) {
          if (asset.paused) { paused.add(asset.product_id); continue; }
          const group = groups.get(asset.product_id) ?? [];
          group.push(asset);
          groups.set(asset.product_id, group);
        }
        for (const [id, files] of groups) if (byId.has(id) && await canSell(id, files, byId.get(id))) purchasable.add(id);
      }
      res.json({ country, products: Object.fromEntries((await Promise.all(catalog.map(async item => {
        if (item.id === earlyChurchStudyEditionId && country !== "US") return [];
        if (!configured) {
          const estimate = estimateShopPrice(item, country, currency, rate);
          return estimate ? [[item.id, estimate]] : [];
        }
        const price = checkoutPrice(item, country, local);
        const conversion = price?.usdFallback && currency !== "USD" && rate
          ? {estimateMajor:price.amount / 100 * rate, estimateCurrency:currency} : {};
        if (price?.usdFallback && currency !== "USD" && !rate) return [];
        const countryAllowed = canSellInCountry(item.id, country, detectedCountry);
        const edition = countryAllowed && item.kind === "Book" && audiobooks.configured() ? await audiobooks.currentEdition(item.id) : undefined;
        const audioReady = !!price && price.currency === "USD" && audiobooks.ready(edition);
        const unavailableReason = !countryAllowed ? "region"
          : !enabled || !countries.has(country) || !price?.stripeSupported ? undefined
          : paused.has(item.id) ? "paused" : !purchasable.has(item.id) ? "files" : undefined;
        return price ? [[item.id, { ...price, ...conversion, unavailableReason, confirmNigeria: needsNigeriaConfirmation(country, detectedCountry),
          ready: countryAllowed && (!detectedCountry || country===detectedCountry || (price.currency === "NGN" && needsNigeriaConfirmation(country, detectedCountry))) && price.stripeSupported && purchasable.has(item.id),
          ...(audioReady ? {audioEditionId:edition!.id,audioAmount:299,readListenAmount:price.amount+299} : {}) }]] : [];
      }))).flat()) });
    } catch (error) { sendError(res, error); }
  });

  app.post("/api/ministry-shop/checkout", async (req, res) => {
    res.setHeader("Cache-Control", "private, no-store");
    try {
      if (isAndroidReaderRequest(req)) issue(403, "Purchasing is unavailable in this app.");
      const parsed = checkoutInput.safeParse(req.body);
      if (!parsed.success) issue(400, "Review the local price and accept the download policy.");
      if (!enabled || !stripe || !r2 || !bucket) issue(503, "Shop checkout is not open yet.");
      const { productId, country, amount, currency, purchaseKind, bookSessionId } = parsed.data;
      const detected = musicCountryFromRequest(req);
      if (!canSellInCountry(productId, country, detected)) {
        if (productId === earlyChurchStudyEditionId) issue(403, "This edition is available for purchase in the United States.");
        if (country === "GB" || detected === "GB") issue(403, "This edition is unavailable for purchase in the United Kingdom.");
        issue(409, "We couldn't verify your country for this edition. Refresh before paying.");
      }
      const confirmNigeria = needsNigeriaConfirmation(country, detected);
      if (confirmNigeria) {
        if (!parsed.data.confirmNigeria || currency !== "NGN") issue(409, "Refresh the shop and confirm your country before paying in naira.");
      } else if (detected && detected !== country) issue(409, "Your network location differs from your displayed country. Refresh before paying.");
      const item = await getShopProduct(productId);
      const price = item && checkoutPrice(item, country, prices());
      if (!item || !price?.stripeSupported || !countries.has(country)) issue(409, "Stripe checkout is unavailable for this product and currency.");
      if (price.usdFallback && !detected) issue(409, "We couldn't confirm your country for this price. Refresh before paying.");
      const expectedAmount = purchaseKind === "ebook" ? price.amount : audioTotal(price.amount,purchaseKind,price.currency);
      if (expectedAmount !== amount || price.currency !== currency) issue(409, "The local price changed. Refresh before paying.");
      const user = await viewer(req);
      if (!user.email || !user.email_verified) issue(403, "Verify your account email before checking out.");
      const sales = await db.execute<{ paused: boolean }>(sql`SELECT paused FROM ministry_shop_sales_controls
        WHERE product_id=${productId}`);
      if (sales.rows[0]?.paused) issue(409, "New sales for this product are paused.");

      const { rows: assets } = await db.execute<Asset>(sql`SELECT object_key, file_name, content_type, size_bytes
        FROM ministry_shop_assets WHERE product_id=${productId} ORDER BY object_key`);
      if (!await canSell(productId, assets)) issue(409, "The original download for this product is not ready.");
      await verifyStoredAssets(assets);
      const edition = purchaseKind !== "ebook" ? await audiobooks.currentEdition(productId) : undefined;
      if (purchaseKind !== "ebook" && (!audiobooks.ready(edition) || !edition || assetHash({assets}) !== edition.asset_sha256)) issue(409,"This audiobook is not ready for sale.");
      const sourceBook = purchaseKind === "audio" && edition ? await audiobooks.bookOrder(user.uid,productId,edition,bookSessionId) : undefined;
      if (edition) await audiobooks.reserve(edition);
      const { rows: existingOrders } = await db.execute<Pick<Order, "session_id" | "status">>(sql`
        SELECT session_id, status FROM ministry_shop_orders
        WHERE firebase_uid=${user.uid} AND product_id=${productId} AND amount=${amount} AND currency=${currency}
        AND purchase_kind=${purchaseKind}
        AND (reader_edition_id IS NOT DISTINCT FROM ${edition?.id ?? null})
        AND (status='pending' OR (status='paid' AND (purchase_kind != 'ebook' OR download_expires_at > now())))
        ORDER BY created_at DESC LIMIT 5
      `);
      for (const order of existingOrders) {
        if (order.status === "paid") return res.json({ purchaseUrl: "/shop/purchases" });
        const prior = await stripe.checkout.sessions.retrieve(order.session_id);
        if (prior.status === "open" && prior.url && prior.amount_total === amount && prior.currency === currency.toLowerCase()) {
          return res.json({ checkoutUrl: prior.url });
        }
        if (prior.status === "complete") return res.json({ purchaseUrl: "/shop/purchases" });
      }

      const metadata = { app: appTag, productId, uid: user.uid, country, purchaseKind, ...(confirmNigeria ? {regionSource:"buyer-confirmed-NG"} : {}),
        ...(edition ? {editionId:edition.id} : {}), ...(sourceBook ? {bookSessionId:sourceBook.session_id} : {}) };
      const fingerprint = createHash("sha256")
        .update(JSON.stringify([user.uid, productId, country, amount, currency, assets, purchaseKind, edition?.id, sourceBook?.session_id, confirmNigeria, Math.floor(Date.now() / 1200000)]))
        .digest("hex");
      const session = await stripe.checkout.sessions.create({
        mode: "payment", adaptive_pricing: { enabled: false }, client_reference_id: user.uid,
        customer_email: user.email, metadata, payment_intent_data: { metadata },
        custom_text: { submit: { message: purchaseKind === "audio" ? "Audiobook access is saved to this account. Digitally narrated in English (US male voice)." : `Download within two hours of payment using this same account.${purchaseKind === "read-listen" ? " Audiobook access stays in your account. Digitally narrated in English (US male voice)." : ""}` } },
        line_items: [{ quantity: 1, price_data: { currency: currency.toLowerCase(), unit_amount: amount, product_data: { name: item.title + (purchaseKind === "audio" ? " — Audiobook upgrade" : purchaseKind === "read-listen" ? " — Read + Listen" : "") } } }],
        success_url: `${base}/shop/purchases?session_id={CHECKOUT_SESSION_ID}`,
        cancel_url: `${base}/shop/${productId}${country === "NG" ? "?country=NG" : ""}`,
      }, { idempotencyKey: `365-shop-${fingerprint}` });
      if (session.status !== "open" || !session.url) issue(409, "Checkout is already complete or expired. Check your shop purchases.");
      await db.execute(sql`INSERT INTO ministry_shop_orders
        (session_id, firebase_uid, product_id, amount, currency, assets, purchase_kind, reader_edition_id, book_session_id)
        VALUES (${session.id}, ${user.uid}, ${productId}, ${amount}, ${currency}, ${JSON.stringify(assets)}::jsonb, ${purchaseKind}, ${edition?.id ?? null}, ${sourceBook?.session_id ?? null})
        ON CONFLICT (session_id) DO NOTHING`);
      res.json({ checkoutUrl: session.url });
    } catch (error) { sendError(res, error); }
  });

  // A buyer can return before the webhook arrives. Never trust the redirect as proof of payment.
  app.post("/api/ministry-shop/confirm-return", async (req, res) => {
    res.setHeader("Cache-Control", "private, no-store");
    try {
      const user = await viewer(req);
      const parsed = sessionInput.safeParse(req.body);
      if (!parsed.success) issue(400, "Invalid purchase reference.");
      const order = await orderFor(parsed.data.sessionId);
      if (!order || order.firebase_uid !== user.uid) issue(404, "Purchase not found.");
      const latest = order.status === "pending" ? await confirm(order) : order;
      res.json({ status: latest.status });
    } catch (error) { sendError(res, error); }
  });

  app.get("/api/ministry-shop/purchases", async (req, res) => {
    res.setHeader("Cache-Control", "private, no-store");
    try {
      const user = await viewer(req);
      const { rows } = await db.execute<Order>(sql`SELECT *
        FROM ministry_shop_orders WHERE firebase_uid=${user.uid} AND status IN ('paid','pending')
        ORDER BY created_at DESC LIMIT 100`);
      const byId = new Map((await getShopCatalog(true)).map(item => [item.id, item]));
      res.json(await Promise.all(rows.map(async row => {
        const edition = row.reader_edition_id ? await audiobooks.editionById(row.reader_edition_id) : undefined;
        const current = edition ?? (byId.get(row.product_id)?.kind === "Book" ? await audiobooks.editionForAssets(row.product_id,row.assets) : undefined);
        const readerEditionId = current?.reviewed && assetHash(row) === current.asset_sha256 ? current.id : undefined;
        return {
          sessionId: row.session_id, productId:row.product_id,
          title: byId.get(row.product_id)?.title ?? "Shop purchase", status: row.status,
          downloadExpiresAt: row.download_expires_at, purchaseKind:row.purchase_kind,
          readerEditionId,
        };
      })));
    } catch (error) { sendError(res, error); }
  });

  app.post("/api/ministry-shop/download", async (req, res) => {
    res.setHeader("Cache-Control", "private, no-store");
    try {
      const user = await viewer(req);
      const parsed = sessionInput.safeParse(req.body);
      if (!parsed.success) issue(400, "Invalid purchase reference.");
      const order = await orderFor(parsed.data.sessionId);
      if (!order || order.firebase_uid !== user.uid) issue(404, "Purchase not found.");
      if (order.purchase_kind === "audio") issue(409,"Open this audiobook in your book reader.");
      if (order.download_expires_at && new Date(order.download_expires_at).getTime() <= Date.now()) {
        issue(410, "Your two-hour download window has ended.");
      }
      if (!r2 || !bucket || !await canSell(order.product_id, order.assets)) issue(503, "The original download is unavailable.");
      const paid = await confirm(order);
      let delivery=paid.assets;
      // Keep the purchase record and expiry intact. Upgrade only known copies of this book.
      if(paid.product_id==='676c25eeca3c4de3ab5417f64d6947b6' && delivery.length===1 &&
         ['d1f96de4fe612bbb5b729a78a53310c9f391ec0e26525d55c3edb2fbd6d3e3a2','965204304913c8bb63f7a4dad0b040b386fb0c660366751eb5f40a32fce9caca','599f8f76a838f4b20d64c4178985786ff03172a8e047517554a2ce628ca882f0'].some(hash=>delivery[0].object_key==='ministry-shop/'+paid.product_id+'/'+hash)){
        const {rows}=await db.execute<Asset>(sql`SELECT object_key,file_name,content_type,size_bytes FROM ministry_shop_assets WHERE product_id=${paid.product_id} ORDER BY object_key`);
        if(rows.length===1 && rows[0].object_key===correctedEdenKey) delivery=rows;
      }
      await verifyStoredAssets(delivery);
      if(choices.includes(paid.product_id) && delivery.length===1){
        delivery=[(await corrected(paid.product_id,delivery[0])).file];
      }
      const seconds = Math.min(900, Math.floor((new Date(paid.download_expires_at!).getTime() - Date.now()) / 1000));
      if (seconds < 1) issue(410, "Your two-hour download window has ended.");
      const files = await Promise.all(delivery.map(async asset => ({
        name: asset.file_name,
        url: isVirtualShopAsset(asset) ? virtualShopUrl(asset,seconds) : await signedBookFile(r2,bucket,asset,seconds),
      })));
      res.json({ files });
    } catch (error) { sendError(res, error); }
  });

  if(process.env.NODE_ENV==='production'){
    try{await naturalVoice.prepareBilling();}catch{console.error('[Natural Voice] Enrollment remains closed: payment notifications could not be confirmed.');}
    try{await publishApprovedBookRevision(r2,bucket);}catch{console.error('[Before Eden] Approved revision could not be published; existing purchases and edition retained.');}
  }

  app.post("/api/ministry-shop/webhook", async (req, res) => {
    if (!stripe || !secret) return res.sendStatus(503);
    let event: Stripe.Event;
    try {
      const signature = req.get("stripe-signature");
      if (!signature || !Buffer.isBuffer(req.rawBody)) return res.sendStatus(400);
      event = stripe.webhooks.constructEvent(req.rawBody, signature, secret);
    } catch { return res.sendStatus(400); }
    try {
      await naturalVoice.handleEvent(event);
      if (event.type === "invoice.paid" && env.SPIRITTONE_GOLD_PRICE_ID &&
          event.livemode === /^(sk|rk)_live_/.test(key ?? "")) {
        const period = goldPeriod(event.data.object, env.SPIRITTONE_GOLD_PRICE_ID);
        if (period) {
          await db.execute(sql`INSERT INTO spirittone_gold_periods
            (invoice_id, subscription_id, firebase_uid, starts_at, ends_at)
            VALUES (${period.invoice}, ${period.subscription}, ${period.uid},
              to_timestamp(${period.start}), to_timestamp(${period.end}))
            ON CONFLICT DO NOTHING`);
        }
      }
      if (["checkout.session.completed", "checkout.session.async_payment_succeeded", "checkout.session.async_payment_failed", "checkout.session.expired"].includes(event.type)) {
        const session = event.data.object as Stripe.Checkout.Session;
        if (session.metadata?.app === appTag) {
          const order = await orderFor(session.id);
          if (!order) return res.sendStatus(503);
          if (event.type === "checkout.session.expired" || event.type === "checkout.session.async_payment_failed") {
            await db.execute(sql`UPDATE ministry_shop_orders SET status='expired' WHERE session_id=${order.session_id} AND status='pending'`);
          } else if (session.payment_status === "paid" && order.status !== "revoked" && order.status !== "expired") {
            try { await confirm(order); }
            catch (error) { if ((error as { status?: number }).status !== 403) throw error; }
          }
        }
      } else if (event.type === "charge.refunded" || event.type === "charge.dispute.created") {
        const charge = event.data.object as Stripe.Charge | Stripe.Dispute;
        const id = typeof charge.payment_intent === "string" ? charge.payment_intent : charge.payment_intent?.id;
        if (id) await revoke(id);
      }
      res.sendStatus(204);
    } catch { res.sendStatus(503); }
  });
}


