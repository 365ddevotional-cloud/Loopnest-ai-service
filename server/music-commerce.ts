import { isAndroidReaderRequest } from "./android-reader";
import { regionalMusicPrice, musicRegions, readMusicPrices } from "./music-regions";
import { musicCountryFromRequest } from "./music-location";
import type { Express, Request, Response, NextFunction } from "express";
import Stripe from "stripe";
import { createHash, randomUUID } from "crypto";
import { getMusicProduct, musicProducts, heavenBundleId, fiveSongCollectionPriceCents } from "../shared/music-products";
import { albumProductId, musicAlbumSchema, parseAlbumProductId, type AlbumFormat, type StoredMusicAlbum } from "../shared/music-albums";
import type { musicAlbumStorage } from "./music-album-storage";
import { protectedSongs } from "../shared/featured-calendar";
import { getDownloadAccess } from "./download-access";

export type MusicOrder = {
  sessionId: string; uid: string; productId: string; amountCents: number; currency?: string;
  status: string; paymentIntentId: string | null; createdAt?: string; downloadWindowHours?: number | null; downloadExpiresAt?: string | null;
};
export type MusicCommerceServices = {
  verifyToken: (token: string) => Promise<{ uid: string; email?: string; email_verified?: boolean }>;
  getSong: (slug: string) => Promise<any>;
  createOrder: (order: MusicOrder) => Promise<void>;
  getOrder: (id: string) => Promise<MusicOrder | undefined>;
  listOrders: (uid: string) => Promise<MusicOrder[]>;
  updateOrder: (id: string, status: string, paymentIntentId?: string, downloadExpiresAt?: string) => Promise<void>;
  revokeByPaymentIntent: (id: string) => Promise<void>;
  getArchive: () => Promise<string | null>;
  setArchive: (path: string) => Promise<void>;
  signDownload: (path: string, title: string, extension: "mp3" | "mp4" | "zip", expiresInSeconds?: number) => Promise<string>;
  albums?: typeof musicAlbumStorage;
  activeLyrics?: () => Promise<Map<string, {lyrics?: string | null}>>;
  verifyAlbumFile?: (path: string, format: AlbumFormat) => Promise<boolean>;
  recordDownloadLinks?: (req: Request, songs: any[], kind: "audio_download" | "video_download") => Promise<void>;
  requireAdmin: (req: Request, res: Response, next: NextFunction) => void;
  env?: Record<string, string | undefined>;
  stripe?: Stripe;
  now?: () => number;
  resolveCountry?: (req: Request) => string | null;
};

const archivePattern = /^\/objects\/uploads\/[a-f0-9-]{36}$/;
export function validBundleArchive(path: unknown): path is string {
  return typeof path === "string" && archivePattern.test(path);
}

// Video URLs may be stored as an object path or as the public R2 URL. Only
// known uploads in our own bucket can become paid download products.
export function videoDownloadPath(url: unknown): string | null {
  if (typeof url !== "string") return null;
  const key = url.replace(/^https?:\/\/[^/]+\/?/, "").replace(/^\/?objects\//, "")
    .replace(/^\/?\.private\//, "").replace(/^\/+/, "");
  const path = `/objects/${key}`;
  return validBundleArchive(path) ? path : null;
}

export function paymentMatchesOrder(session: any, order: MusicOrder, app = "365-music-v1"): boolean {
  const intent = session.payment_intent;
  const charge = typeof intent === "object" && intent?.latest_charge;
  return order.status !== "revoked" && order.status !== "expired" &&
    session.id === order.sessionId && session.mode === "payment" &&
    session.status === "complete" && session.payment_status === "paid" &&
    session.currency === (order.currency ?? "USD").toLowerCase() && session.amount_total === order.amountCents &&
    session.client_reference_id === order.uid &&
    session.metadata?.app === app &&
    session.metadata?.productId === order.productId &&
    session.metadata?.uid === order.uid &&
    intent?.status === "succeeded" && charge?.paid === true &&
    charge.amount_refunded === 0 && charge.disputed === false;
}

export function registerMusicCommerceRoutes(app: Express, services: MusicCommerceServices) {
  const now = services.now ?? Date.now;
  const localCountry = (req: Request, selectedCountry?: unknown) => {
    const country = typeof selectedCountry === "string" && selectedCountry ? selectedCountry : (services.resolveCountry ?? musicCountryFromRequest)(req);
    if (!country || !musicRegions[country] || !readMusicPrices(services.env?.MUSIC_REGIONAL_PRICES_JSON ?? process.env.MUSIC_REGIONAL_PRICES_JSON)[country]) throw Object.assign(new Error("We could not confirm a configured local music price. Choose your country or contact support."), {status: 409});
    return country;
  };
  const env = services.env ?? process.env;
  const prices = readMusicPrices(env.MUSIC_REGIONAL_PRICES_JSON);
  const key = env.STRIPE_SECRET_KEY;
  const webhookSecret = env.STRIPE_MUSIC_WEBHOOK_SECRET;
  const live = !!key && /^(sk|rk)_live_/.test(key);
  const credentialsReady = !!key && !!webhookSecret &&
    (live || env.NODE_ENV !== "production");
  const storageReady = ["R2_ACCOUNT_ID", "R2_ACCESS_KEY_ID", "R2_SECRET_ACCESS_KEY", "R2_BUCKET_NAME"].every(n => !!env[n]);
  const stripe = services.stripe ?? (key ? new Stripe(key, { maxNetworkRetries: 2, timeout: 20000 }) : null);
  const uidOf = async (req: Request) => {
    const header = req.headers.authorization;
    if (!header?.startsWith("Bearer ")) throw Object.assign(new Error("Please sign in to buy or access your downloads."), { status: 401 });
    try { return await services.verifyToken(header.slice(7)); }
    catch { throw Object.assign(new Error("Please sign in again."), { status: 401 }); }
  };
  const respondError = (res: Response, err: any) => {
    const status = err?.status ?? 503;
    res.status(status).json({ message: status < 500 ? err.message : "Checkout or download verification is temporarily unavailable. Please try again." });
  };
  const materialFor = async (productId: string) => {
    const product = getMusicProduct(productId);
    if (!product) throw Object.assign(new Error("Unknown music product."), { status: 400 });
    const songs = await Promise.all(product.slugs.map(services.getSong));
    const video = product.id.startsWith("video:");
    if (songs.some(s => !s?.isActive || (video
      ? s.videoDownloadStatus === "disabled" || !videoDownloadPath(s.videoUrl)
      : !validBundleArchive(s.audioUrl)))) throw Object.assign(new Error("This release is currently unavailable for paid download."), { status: 409 });
    // Generic single-track products take the public song title from the
    // database, never from the browser or a slug-derived placeholder.
    if (product.slugs.length === 1 && !musicProducts.some(p => p.id === product.id)) {
      return { product: { ...product, title: video ? `${songs[0].title} — Video (MP4)` : songs[0].title }, songs };
    }
    return { product, songs };
  };
  const downloadExpired = (order: MusicOrder) => !!order.downloadExpiresAt && new Date(order.downloadExpiresAt).getTime() <= now();
  const confirm = async (order: MusicOrder) => {
    if (!stripe || !credentialsReady) throw new Error("Stripe unavailable");
    const session = await stripe.checkout.sessions.retrieve(order.sessionId, { expand: ["payment_intent.latest_charge", "line_items"] });
    if (!paymentMatchesOrder(session, order)) {
      const intent = session.payment_intent as Stripe.PaymentIntent | null;
      const charge = typeof intent === "object" ? intent?.latest_charge as Stripe.Charge | null : null;
      if (charge && (charge.amount_refunded > 0 || charge.disputed)) await services.updateOrder(order.sessionId, "revoked");
      throw Object.assign(new Error("A completed, valid payment is required for this download."), { status: 403 });
    }
    // Use the successful charge time, not a browser timer or confirmation retry.
    // Legacy purchases have no window because they were sold without this policy.
    const intent = session.payment_intent as Stripe.PaymentIntent;
    let expiresAt = order.downloadExpiresAt ?? undefined;
    if (order.downloadWindowHours === 2 && !expiresAt) {
      const charge = intent.latest_charge as Stripe.Charge;
      if (!Number.isFinite(charge.created) || charge.created <= 0) throw new Error("Payment time unavailable");
      expiresAt = new Date(charge.created * 1000 + 2 * 60 * 60 * 1000).toISOString();
    }
    await services.updateOrder(order.sessionId, "paid", intent.id, expiresAt);
    // Read the stored deadline: concurrent confirmations must never extend it.
    const recorded = await services.getOrder(order.sessionId);
    if (!recorded || recorded.status !== "paid") throw Object.assign(new Error("Download access is not available for this purchase."), { status: 403 });
    return recorded;
  };
  const requireDownloadWindow = (order: MusicOrder) => {
    if (downloadExpired(order)) throw Object.assign(new Error("Your two-hour download window has ended."), { status: 410 });
    if (order.downloadWindowHours === 2 && !order.downloadExpiresAt) throw new Error("Download deadline unavailable");
    return order.downloadExpiresAt ? Math.min(900, Math.floor((new Date(order.downloadExpiresAt).getTime() - now()) / 1000)) : 900;
  };
  const signedDownload = (order: MusicOrder, path: string, title: string, extension: "mp3" | "mp4" | "zip") => {
    const seconds = requireDownloadWindow(order);
    if (seconds < 1) throw Object.assign(new Error("Your two-hour download window has ended."), { status: 410 });
    return services.signDownload(path, title, extension, seconds);
  };

  const albumPrice = (album: StoredMusicAlbum, format: AlbumFormat, country: string) => {
    const cents = album[format][country] ?? null;
    return { cents, currency: musicRegions[country].currency,
      ready: cents !== null && musicRegions[country].stripe,
      message: cents === null ? "An album price is unavailable for your location." : undefined };
  };
  const albumFor = async (id: string, forCheckout: boolean) => {
    const parsed = parseAlbumProductId(id);
    if (!parsed || !services.albums) return null;
    const album = await services.albums.get(parsed.revision, forCheckout);
    if (!album || (forCheckout && (!album.published || !Object.keys(album[parsed.format]).length))) {
      throw Object.assign(new Error("This album edition is unavailable."), { status: 409 });
    }
    const files = album.tracks.map(track => ({ title: track.title, path: parsed.format === "mp4" ? track.video : track.audio }));
    if (files.some(file => !validBundleArchive(file.path))) throw Object.assign(new Error("This album edition is incomplete."), { status: 409 });
    if (forCheckout && services.verifyAlbumFile) {
      const ready = await Promise.all(files.map(file => services.verifyAlbumFile!(file.path!, parsed.format)));
      if (ready.some(value => !value)) throw Object.assign(new Error("Some album files are temporarily unavailable."), { status: 409 });
    }
    return { album, files, format: parsed.format,
      product: { id, title: `${album.title} — ${parsed.format.toUpperCase()} album`, slugs: album.slugs, cents: 0 } };
  };
  if (services.albums) {
    const albums = services.albums;
    app.get("/api/music-albums", async (_req, res) => {
      try {
        const [list, texts] = await Promise.all([albums.list(), services.activeLyrics?.()]);
        res.json(list.filter(album => album.published).map(album => ({
          slug: album.slug, title: album.title, description: album.description, cover: album.cover,
          tracks: album.tracks.map(({ slug, title }) => ({ slug, title, lyrics: texts?.get(slug)?.lyrics })),
          editions: (["mp3", "mp4"] as const).filter(format => Object.keys(album[format]).length)
            .map(format => ({ format, productId: albumProductId(album.revision, format) })),
        })));
      } catch (e) { respondError(res, e); }
    });
    app.get("/api/admin/music-albums", services.requireAdmin, async (_req, res) => {
      try { res.json({ albums: await albums.list(), stats: await albums.stats() }); }
      catch (e) { respondError(res, e); }
    });
    app.put("/api/admin/music-albums", services.requireAdmin, async (req, res) => {
      const parsed = musicAlbumSchema.safeParse(req.body);
      if (!parsed.success) return res.status(400).json({ message: parsed.error.issues[0]?.message ?? "Check album details." });
      const album = parsed.data;
      try {
        const songs = await Promise.all(album.slugs.map(services.getSong));
        if (songs.some(song => !song?.isActive)) return res.status(409).json({ message: "Choose active songs from the catalog." });
        const tracks = songs.map((song, index) => ({
          slug: album.slugs[index], title: song.title,
          audio: validBundleArchive(song.audioUrl) ? song.audioUrl : null,
          video: song.videoDownloadStatus !== "disabled" ? videoDownloadPath(song.videoUrl) : null,
        }));
        for (const format of ["mp3", "mp4"] as const) {
          if (Object.keys(album[format]).some(country => !musicRegions[country]?.stripe)) {
            return res.status(400).json({ message: "Choose regions with configured Stripe support." });
          }
          if (!album.published || !Object.keys(album[format]).length) continue;
          const paths = tracks.map(track => format === "mp4" ? track.video : track.audio);
          if (paths.some(path => !path) || !services.verifyAlbumFile ||
              (await Promise.all(paths.map(path => services.verifyAlbumFile!(path!, format)))).some(ready => !ready)) {
            return res.status(409).json({ message: `Every ${format.toUpperCase()} file must be available before publication.` });
          }
        }
        const revision = randomUUID().replaceAll("-", "");
        await albums.save({ ...album, revision, tracks });
        res.json({ revision });
      } catch (e) { respondError(res, e); }
    });
  }

  app.get("/api/music-commerce/catalog", async (req, res) => {
    res.setHeader("Cache-Control", "private, no-store, max-age=0");
    res.setHeader("Vary", "X-Forwarded-For");
    try {
      const country = localCountry(req, typeof req.query.country === "string" ? req.query.country : undefined);
      const archive = await services.getArchive();
      const products = await Promise.all(musicProducts.map(async product => {
        const songs = await Promise.all(product.slugs.map(services.getSong));
        const filesReady = songs.every(s => s?.isActive && s.audioUrl) &&
          (product.id !== heavenBundleId || validBundleArchive(archive));
        const price = regionalMusicPrice(country, product.slugs.length, prices, product);
        return { ...product, ...price, ready: price.ready && credentialsReady && storageReady && filesReady };
      }));
      const five = regionalMusicPrice(country, 5, prices), single = regionalMusicPrice(country, 1, prices);
      const video = regionalMusicPrice(country, 1, prices, getMusicProduct("video:standard"));
      const fixedVideos = await Promise.all(musicProducts.filter(item => item.slugs.length === 1).map(async product => {
        const videoProduct = getMusicProduct(`video:${product.id}`)!;
        const song = await services.getSong(product.slugs[0]);
        const price = regionalMusicPrice(country, 1, prices, videoProduct);
        const filesReady = song?.isActive && song.videoDownloadStatus !== "disabled" && !!videoDownloadPath(song.videoUrl);
        return { ...videoProduct, ...price, ready: price.ready && credentialsReady && storageReady && filesReady };
      }));
      products.push(...fixedVideos);
      for (const album of await services.albums?.list() ?? []) {
        if (!album.published) continue;
        for (const format of ["mp3", "mp4"] as const) {
          if (!Object.keys(album[format]).length) continue;
          const price = albumPrice(album, format, country);
          products.push({ id: albumProductId(album.revision, format), title: `${album.title} — ${format.toUpperCase()} album`,
            slugs: album.slugs, ...price, ready: price.ready && credentialsReady && storageReady });
        }
      }
      res.json({ country, countryName: musicRegions[country].name, fiveSongOffer: { ...five, ready: five.ready && credentialsReady && storageReady }, singleSongOffer: { ...single, ready: single.ready && credentialsReady && storageReady }, videoSongOffer: { ...video, ready: video.ready && credentialsReady && storageReady }, currency: five.currency, mode: live ? "live" : key ? "test" : "unconfigured", products });
    } catch (err) { respondError(res, err); }
  });

  app.post("/api/music-commerce/checkout", async (req, res) => {
    try {
      const claims = await uidOf(req);
      if (isAndroidReaderRequest(req) && !getDownloadAccess(claims).lifetimeFreeDownloads) {
        return res.status(403).json({ message: "Purchasing is unavailable in this app." });
      }
      // Reject client prices, quantities, currency and URLs; only a catalog ID is accepted.
      if (!req.body || Object.keys(req.body).some(k => !["productId", "email", "downloadPolicyAccepted", "expectedCountry", "selectedCountry"].includes(k)) || typeof req.body.productId !== "string") {
        return res.status(400).json({ message: "Choose a music product." });
      }
      if (!claims.email || !claims.email_verified) return res.status(403).json({ message: "Please verify your account email before buying music." });
      if (typeof req.body.email !== "string" || req.body.email.trim().toLowerCase() !== claims.email.toLowerCase()) {
        return res.status(400).json({ message: "Confirm the email of your signed-in account before checkout." });
      }
      if (!getDownloadAccess(claims).lifetimeFreeDownloads && req.body.downloadPolicyAccepted !== true) {
        return res.status(400).json({ message: "Please confirm the two-hour download policy before paying." });
      }
      const edition = await albumFor(req.body.productId, true);
      const material = edition ? null : await materialFor(req.body.productId);
      const product = edition?.product ?? material!.product;
      if (material && product.id.startsWith("video:") && services.verifyAlbumFile) {
        const path = videoDownloadPath(material.songs[0].videoUrl);
        if (!path || !await services.verifyAlbumFile(path, "mp4")) {
          return res.status(409).json({ message: "This MP4 file is temporarily unavailable." });
        }
      }
      const paidFeature = product.slugs.some(slug=>protectedSongs.has(slug));
      if(paidFeature && isAndroidReaderRequest(req)) return res.sendStatus(403);
      if(paidFeature && req.body.downloadPolicyAccepted!==true) return res.status(400).json({message:"Please confirm the download policy before paying."});
      if (!paidFeature && getDownloadAccess(claims).lifetimeFreeDownloads) {
        if (edition) {
          const downloads = await Promise.all(edition.files.map(file => services.signDownload(file.path!, file.title, edition.format)
            .then(url => ({ title: file.title, url }))));
          return res.json({ downloads });
        }
        const { songs } = await materialFor(product.id);
        if (product.id.startsWith("five:")) {
          const downloads = await Promise.all(songs.map(async s => ({ title: s.title, url: await services.signDownload(s.audioUrl, s.title, "mp3") })));
          await services.recordDownloadLinks?.(req, songs, "audio_download");
          return res.json({ downloads });
        }
        const archive = product.id === heavenBundleId ? await services.getArchive() : null;
        if (product.id === heavenBundleId && !validBundleArchive(archive)) throw new Error("Archive unavailable");
        const video = product.id.startsWith("video:");
        const path = video ? videoDownloadPath(songs[0].videoUrl) : archive ?? songs[0].audioUrl;
        if (!path) throw new Error("Video download is unavailable");
        const downloadUrl = await services.signDownload(path, video ? songs[0].title : product.title,
          video ? "mp4" : product.id === heavenBundleId ? "zip" : "mp3");
        await services.recordDownloadLinks?.(req, product.id === heavenBundleId ? songs.slice(0, 1) : songs, video ? "video_download" : "audio_download");
        return res.json({ downloadUrl });
      }
      if (!credentialsReady || !storageReady || !stripe) return res.status(503).json({ message: "Paid downloads are not available yet. You can still listen and watch for free." });
      if (product.id === heavenBundleId && !validBundleArchive(await services.getArchive())) return res.status(503).json({ message: "The bundle download is not ready yet." });
      const orders = await services.listOrders(claims.uid);
      if (orders.some(o => o.status === "paid" && !downloadExpired(o) && (o.productId === product.id ||
        (o.productId === heavenBundleId && product.slugs.length === 1)))) {
        return res.json({ purchaseUrl: "/music/purchases" });
      }
      const country = localCountry(req, req.body.selectedCountry);
      if (req.body.expectedCountry && req.body.expectedCountry !== country) return res.status(409).json({message: "Your location changed. Refresh to see your current local price before paying."});
      const price = edition ? albumPrice(edition.album, edition.format, country) : regionalMusicPrice(country, product.slugs.length, prices, product);
      if (!price.ready || price.cents === null) return res.status(409).json({ message: price.message });
      const pending = orders.filter(o => o.productId === product.id && o.amountCents === price.cents && (o.currency ?? "USD") === price.currency && o.status === "pending" && o.downloadWindowHours === 2);
      // Reuse an open checkout to avoid duplicate sessions on mobile double-taps/retries.
      for (const order of pending.slice(0, 3)) {
        const previous = await stripe.checkout.sessions.retrieve(order.sessionId);
        if (previous.status === "open" && previous.url && previous.currency === price.currency.toLowerCase() && previous.amount_total === price.cents) return res.json({ checkoutUrl: previous.url });
      }
      const base = "https://365dailydevotional.com";
      const idempotencyKey = createHash("sha256").update(`${claims.uid}:${product.id}:${price.currency}:${price.cents}:regional-v1:${Math.floor(now() / 1200000)}`).digest("hex");
      const session = await stripe.checkout.sessions.create({
        mode: "payment", adaptive_pricing: { enabled: false },
        client_reference_id: claims.uid,
        customer_email: claims.email,
        custom_text: { submit: { message: "Download every purchased file within 2 hours after payment. You may retry during that window. Download access disappears afterward. Sign in with the same email to return to your downloads." } },
        metadata: { app: "365-music-v1", uid: claims.uid, productId: product.id, country, download_window_hours: "2" },
        payment_intent_data: { metadata: { app: "365-music-v1", uid: claims.uid, productId: product.id, country, download_window_hours: "2" } },
        line_items: [{ quantity: 1, price_data: { currency: price.currency.toLowerCase(), unit_amount: price.cents,
          product_data: { name: product.title, description: edition ? `${edition.files.length} ${edition.format.toUpperCase()} tracks. One-time purchase.` : product.id.startsWith("video:") ? "One MP4 video. One-time purchase." : product.slugs.length === 5 ? "Five selected MP3 tracks. One-time purchase." : product.slugs.length === 3 ? "Original, Instrumental, and Remix MP3s in one ZIP. One-time purchase." : "One MP3 track. One-time purchase." } } }],
        success_url: `${base}/music/purchases?session_id={CHECKOUT_SESSION_ID}`,
        cancel_url: `${base}/music/purchases?cancelled=1`,
      }, { idempotencyKey: `365-music-${idempotencyKey}` });
      await services.createOrder({ sessionId: session.id, uid: claims.uid, productId: product.id,
        amountCents: price.cents, currency: price.currency, status: "pending", paymentIntentId: null, downloadWindowHours: 2 });
      res.json({ checkoutUrl: session.url });
    } catch (err) { respondError(res, err); }
  });

  app.get("/api/music-commerce/purchases", async (req, res) => {
    res.setHeader("Cache-Control", "private, no-store");
    try {
      const { uid } = await uidOf(req);
      const orders = await services.listOrders(uid);
      res.json(await Promise.all(orders.filter(order => !downloadExpired(order)).map(async order => {
        const product = (await albumFor(order.productId, false))?.product ?? getMusicProduct(order.productId);
        const title = product?.slugs.length === 1 && !musicProducts.some(p => p.id === order.productId)
          ? ((await services.getSong(product.slugs[0]))?.title ?? product.slugs[0]) + (order.productId.startsWith("video:") ? " — Video (MP4)" : "")
          : product?.title ?? "Music purchase";
        return { sessionId: order.sessionId, productId: order.productId, title, status: order.status,
          amountCents: order.amountCents, currency: order.currency ?? "USD", createdAt: order.createdAt, downloadExpiresAt: order.downloadExpiresAt ?? null };
      })));
    } catch (err) { respondError(res, err); }
  });

  app.post("/api/music-commerce/confirm", async (req, res) => {
    try {
      const { uid } = await uidOf(req);
      const order = typeof req.body?.sessionId === "string" ? await services.getOrder(req.body.sessionId) : null;
      if (!order || order.uid !== uid) return res.status(404).json({ message: "Purchase not found for this account." });
      const paidOrder = await confirm(order);
      requireDownloadWindow(paidOrder);
      res.json({ paid: true, downloadExpiresAt: paidOrder.downloadExpiresAt ?? null });
    } catch (err) { respondError(res, err); }
  });

  app.post("/api/music-commerce/download", async (req, res) => {
    res.setHeader("Cache-Control", "private, no-store");
    try {
      const { uid } = await uidOf(req);
      const order = typeof req.body?.sessionId === "string" ? await services.getOrder(req.body.sessionId) : null;
      if (!order || order.uid !== uid) return res.status(404).json({ message: "Purchase not found for this account." });
      if (downloadExpired(order)) requireDownloadWindow(order);
      const paidOrder = await confirm(order); // Re-check refunds/disputes before issuing download URLs.
      requireDownloadWindow(paidOrder);
      const edition = await albumFor(order.productId, false);
      if (edition) {
        const downloads = await Promise.all(edition.files.map(file => signedDownload(paidOrder, file.path!, file.title, edition.format)
          .then(url => ({ title: file.title, url }))));
        await services.albums?.recordDownload(order.sessionId);
        return res.json({ downloads, downloadExpiresAt: paidOrder.downloadExpiresAt ?? null });
      }
      const { product, songs } = await materialFor(order.productId);
      if (product.id.startsWith("five:")) {
        const downloads = await Promise.all(songs.map(async s => ({ title: s.title, url: await signedDownload(paidOrder, s.audioUrl, s.title, "mp3") })));
        await services.recordDownloadLinks?.(req, songs, "audio_download");
        return res.json({ downloads, downloadExpiresAt: paidOrder.downloadExpiresAt ?? null });
      }
      if (product.id === heavenBundleId) {
        const archive = await services.getArchive();
        if (!validBundleArchive(archive)) throw new Error("Archive unavailable");
        const downloadUrl = await signedDownload(paidOrder, archive, product.title, "zip");
        await services.recordDownloadLinks?.(req, songs.slice(0, 1), "audio_download");
        return res.json({ downloadUrl, downloadExpiresAt: paidOrder.downloadExpiresAt ?? null });
      }
      if (product.id.startsWith("video:")) {
        const path = videoDownloadPath(songs[0].videoUrl);
        if (!path) throw new Error("Video download is unavailable");
        const downloadUrl = await signedDownload(paidOrder, path, songs[0].title, "mp4");
        await services.recordDownloadLinks?.(req, songs, "video_download");
        return res.json({ downloadUrl, downloadExpiresAt: paidOrder.downloadExpiresAt ?? null });
      }
      const downloadUrl = await signedDownload(paidOrder, songs[0].audioUrl, songs[0].title, "mp3");
      await services.recordDownloadLinks?.(req, songs, "audio_download");
      res.json({ downloadUrl, downloadExpiresAt: paidOrder.downloadExpiresAt ?? null });
    } catch (err) { respondError(res, err); }
  });

  app.post("/api/music-commerce/webhook", async (req, res) => {
    if (!stripe || !webhookSecret) return res.status(503).json({ message: "Webhook is not configured." });
    let event: Stripe.Event;
    try {
      const rawBody = (req as Request & { rawBody?: Buffer }).rawBody;
      if (!Buffer.isBuffer(rawBody) || typeof req.headers["stripe-signature"] !== "string") throw new Error("Missing signature");
      event = stripe.webhooks.constructEvent(rawBody, req.headers["stripe-signature"], webhookSecret);
    } catch { return res.status(400).json({ message: "Invalid webhook signature." }); }
    try {
      if (["checkout.session.completed", "checkout.session.async_payment_succeeded"].includes(event.type)) {
        const session = event.data.object as Stripe.Checkout.Session;
        const order = await services.getOrder(session.id);
        if (session.metadata?.app === "365-music-v1") {
          if (!order) return res.status(503).json({ message: "Order is not yet recorded; retry delivery." });
          if (order.status !== "revoked" && session.payment_status === "paid") await confirm(order);
        }
      } else if (event.type === "checkout.session.expired") {
        const session = event.data.object as Stripe.Checkout.Session;
        const order = await services.getOrder(session.id);
        if (order?.status === "pending") await services.updateOrder(session.id, "expired");
      } else if (["charge.refunded", "charge.dispute.created"].includes(event.type)) {
        const object = event.data.object as Stripe.Charge | Stripe.Dispute;
        const intent = typeof object.payment_intent === "string" ? object.payment_intent : object.payment_intent?.id;
        if (intent) await services.revokeByPaymentIntent(intent);
      }
      res.json({ received: true });
    } catch (err) { respondError(res, err); }
  });

  app.get("/api/admin/music-commerce", services.requireAdmin, async (_req, res) => {
    try { res.json({ secretKeySet: !!key, liveKey: live, webhookSecretSet: !!webhookSecret,
      storageReady, archivePath: await services.getArchive(), webhookUrl: "https://365dailydevotional.com/api/music-commerce/webhook" }); }
    catch (err) { respondError(res, err); }
  });
  app.put("/api/admin/music-commerce/archive", services.requireAdmin, async (req, res) => {
    if (!validBundleArchive(req.body?.objectPath)) return res.status(400).json({ message: "Upload a ZIP archive first." });
    try { await services.setArchive(req.body.objectPath); res.json({ saved: true }); }
    catch (err) { respondError(res, err); }
  });
}
