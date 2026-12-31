import { createHmac, randomUUID, timingSafeEqual } from "node:crypto";
import type { Express, Request, Response } from "express";
import type { Pool, PoolClient } from "pg";
import { brandEmailHtml } from "./email-branding";

// A deliberately small first release, with a separate reserve for ordinary ministry mail.
export const MAX_DAILY_EMAILS = 50;
export const RESERVED_EMAIL_CREDITS = 100;
export const DELIVERY_TIMEZONE = "America/Chicago";
const LOCK_ID = 365202701;
const BASE = "https://365dailydevotional.com";
const TABLES = `
  CREATE TABLE IF NOT EXISTS daily_devotional_email_subscribers (
    id uuid PRIMARY KEY, uid text UNIQUE NOT NULL, email text UNIQUE NOT NULL,
    format text NOT NULL CHECK (format IN ('full','link')),
    consented_at timestamptz NOT NULL DEFAULT now()
  );
  CREATE TABLE IF NOT EXISTS daily_devotional_email_attempts (
    delivery_date date NOT NULL, recipient_hash text NOT NULL,
    outcome text NOT NULL DEFAULT 'attempted', PRIMARY KEY(delivery_date,recipient_hash)
  );
`;
export type DeliveryFormat = "full" | "link";
type Devotional = { title: string; scriptureReference: string; scriptureText: string; content: string; prayerPoints: string[]; faithDeclarations: string[] };
type Subscriber = { id: string; uid: string; email: string; format: DeliveryFormat };
type Identity = { uid: string; email?: string; email_verified?: boolean };
type Dependencies = { pool: Pool; verifyToken(token: string): Promise<Identity>; readDevotional(date: string): Promise<Devotional | undefined>; fetcher?: typeof fetch; now?: () => Date };

export function deliveryWindow(now: Date) {
  const parts = new Intl.DateTimeFormat("en-US", {timeZone: DELIVERY_TIMEZONE, year:"numeric",month:"2-digit",day:"2-digit",hour:"2-digit",hourCycle:"h23"}).formatToParts(now);
  const get = (type: string) => parts.find(part => part.type === type)?.value ?? "";
  const hour = Number(get("hour"));
  return { date: `${get("year")}-${get("month")}-${get("day")}`, open: hour >= 7 && hour < 11 };
}

export function freeCreditBalance(account: unknown): number | null {
  const plans = (account as {plan?: unknown})?.plan;
  if (!Array.isArray(plans)) return null;
  // Only the documented free email plan is accepted. No paid email plans or add-on credit balances.
  const emailPlans = plans.filter(p => p?.type !== "sms");
  if (emailPlans.length !== 1) return null;
  const p = emailPlans[0];
  return p?.type === "free" && p.creditsType === "sendLimit" &&
    Number.isInteger(p.credits) && p.credits >= 0 && p.credits <= 300 ? p.credits : null;
}

export function unsubscribeToken(id: string, secret: string) {
  return id + "." + createHmac("sha256",secret).update("365-daily-email:" + id).digest("hex");
}
export function verifyUnsubscribeToken(token: unknown, secret: string): string | null {
  if (typeof token !== "string" || !/^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}\.[0-9a-f]{64}$/.test(token)) return null;
  const id = token.split(".")[0];
  return timingSafeEqual(Buffer.from(token), Buffer.from(unsubscribeToken(id,secret))) ? id : null;
}
const esc = (value: string) => value.replace(/[&<>"']/g, c => ({"&":"&amp;","<":"&lt;",">":"&gt;",'"':"&quot;","'":"&#39;"}[c]!));
const paragraphs = (text: string) => text.split(/\n\s*\n/).map(p=>`<p style="line-height:1.65">${esc(p).replace(/\n/g,"<br>")}</p>`).join("");
const bulletList = (title: string, points: string[]) => points.length ? `<h3 style="font-family:Georgia,serif;color:#13213a;font-size:20px;margin:24px 0 10px">${title}</h3><ul style="padding-left:24px;line-height:1.7">${points.map(point=>`<li style="padding-bottom:7px">${esc(point)}</li>`).join("")}</ul>` : "";
export function makeDevotionalEmail(devotional: Devotional, date: string, sub: Pick<Subscriber,"id"|"format">, secret: string) {
  const link = `${BASE}/devotional/${date}`;
  const unsubscribe = `${BASE}/daily-email/unsubscribe#${unsubscribeToken(sub.id, secret)}`;
  const full = sub.format === "full";
  const displayDate = new Intl.DateTimeFormat("en-US",{dateStyle:"full",timeZone:"UTC"}).format(new Date(date+"T12:00:00Z"));
  const body = `<p style="font-size:12px;letter-spacing:1.5px;font-weight:bold;color:#87501c;margin:0">TODAY'S DEVOTIONAL</p><p style="color:#536078;margin:8px 0 20px;font-size:14px">${esc(displayDate)}</p><h2 style="font-family:Georgia,serif;color:#13213a;font-size:30px;line-height:1.2;margin:0 0 20px">${esc(devotional.title)}</h2><table role="presentation" width="100%" cellpadding="0" cellspacing="0"><tr><td style="background:#fff6ea;border-left:4px solid #ed842c;padding:18px;color:#172033"><p style="font-size:12px;text-transform:uppercase;letter-spacing:1px;font-weight:bold;color:#87501c;margin:0 0 10px">Scripture reading</p><p style="font-family:Georgia,serif;font-size:19px;line-height:1.6;margin:0 0 12px">${esc(devotional.scriptureText)}</p><strong>${esc(devotional.scriptureReference)}</strong></td></tr></table>` +
    (full ? '<h3 style="font-family:Georgia,serif;color:#13213a;font-size:20px;margin:24px 0 10px">Today’s reflection</h3>' + paragraphs(devotional.content) + bulletList("Prayer points", devotional.prayerPoints) + bulletList("Faith declarations", devotional.faithDeclarations) : "") +
    `<p style="text-align:center;margin:28px 0"><a style="display:inline-block;background:#995116;color:white;font-weight:bold;padding:14px 24px;border-radius:8px;text-decoration:none" href="${link}">Read today's devotional in the app</a></p><p style="border-top:1px solid #e5e7eb;padding-top:16px;font-family:Georgia,serif;font-size:17px;color:#13213a">May the Word of God strengthen your faith today.</p><p style="font-size:13px;line-height:1.6;color:#536078">You opted in to daily devotional emails. <a href="${unsubscribe}">Unsubscribe</a> anytime or <a href="${BASE}/daily-email">manage your email preferences</a>.</p>`;

  return { subject: `365 Daily Devotional — ${devotional.title.replace(/[\r\n]/g," ").slice(0,160)}`, html: brandEmailHtml(body), text: ["365 Daily Devotional",displayDate,devotional.title,devotional.scriptureReference,devotional.scriptureText,...(full?[devotional.content,"Prayer points",...devotional.prayerPoints,"Faith declarations",...devotional.faithDeclarations]:[]),link,"Unsubscribe: "+unsubscribe].join("\n\n") };
}

export function createDailyEmailService(deps: Dependencies) {
  const {pool,verifyToken,readDevotional} = deps;
  const fetcher = deps.fetcher ?? fetch;
  const now = deps.now ?? (() => new Date());
  const secret = () => process.env.SESSION_SECRET ?? "";
  const apiKey = () => process.env.BREVO_API_KEY ?? "";
  const sender = () => process.env.EMAIL_FROM ?? "";
  const configured = () => !!secret() && !!apiKey() && /^[^\s<>@]+@(?:[a-z0-9-]+\.)*365dailydevotional\.com$/i.test(sender());
  let available = false;
  let busy = false;
  const DELIVERY_LOCK_ID = LOCK_ID + 1;

  async function credits() {
    // This deliberately never uses a fallback provider, paid add-on, or paid account.
    if (!configured()) return null;
    try {
      const r = await fetcher("https://api.brevo.com/v3/account", {headers:{"api-key":apiKey(),Accept:"application/json"},signal:AbortSignal.timeout(8000)});
      return r.ok ? freeCreditBalance(await r.json()) : null;
    } catch { return null; }
  }

  async function identity(req: Request, res: Response, needsVerified: boolean): Promise<Identity | null> {
    const match = req.headers.authorization?.match(/^Bearer (\S+)$/);
    if (!match) {res.status(401).json({message:"Please sign in."}); return null;}
    try {
      const who = await verifyToken(match[1]);
      if (typeof who.uid !== "string" || !who.uid) throw new Error("Invalid account");
      if (needsVerified && (who.email_verified !== true || typeof who.email !== "string" || !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(who.email) || who.email.length > 254)) {
        res.status(403).json({message:"Please verify your email address before subscribing."}); return null;
      }
      return who;
    } catch {res.status(401).json({message:"Please sign in again."}); return null;}
  }

  async function locked<T>(fn: (client:PoolClient)=>Promise<T>): Promise<T> {
    const c = await pool.connect();
    try {
      await c.query("BEGIN");
      await c.query("SELECT pg_advisory_xact_lock($1)", [LOCK_ID]);
      const result = await fn(c);
      await c.query("COMMIT");
      return result;
    } catch(e) {await c.query("ROLLBACK").catch(()=>{}); throw e;}
    finally {c.release();}
  }

  async function setup() {
    try {await pool.query(TABLES); available = true;}
    catch {console.error("[Daily email] Subscription tables unavailable; delivery disabled.");}
  }

  function register(app: Express) {
    const noCache = (res: Response) => res.setHeader("Cache-Control","no-store");
    app.get("/api/daily-email/status", async (req,res)=>{
      noCache(res);
      const who = await identity(req,res,false); if (!who) return;
      if (!available) return res.status(503).json({message:"Daily email is temporarily unavailable."});
      try {
        const result = await pool.query("SELECT format,email FROM daily_devotional_email_subscribers WHERE uid=$1",[who.uid]);
        const sub = result.rows[0];
        res.json({subscribed:!!sub,format:sub?.format ?? null,email:sub?.email ?? who.email ?? null,configured:configured()});
      } catch {res.status(503).json({message:"Daily email is temporarily unavailable."});}
    });
    app.put("/api/daily-email/subscription", async(req,res)=>{
      noCache(res);
      const who=await identity(req,res,true); if(!who) return;
      if (!available || !configured()) return res.status(503).json({message:"Daily email is temporarily unavailable."});
      const format = req.body?.format;
      if (req.body?.consent !== true || !["full","link"].includes(format)) return res.status(400).json({message:"Choose a format and agree to receive daily emails."});
      try {
        // Check the plan before accepting new opt-ins; existing subscribers can still unsubscribe.
        const balance = await credits();
        if (balance === null) return res.status(503).json({message:"Free email delivery cannot be verified right now. Please try again later."});
        const email = who.email!.trim().toLowerCase();
        const result = await locked(async c=>{
          const old = (await c.query("SELECT id,email FROM daily_devotional_email_subscribers WHERE uid=$1",[who.uid])).rows[0];
          const other = (await c.query("SELECT 1 FROM daily_devotional_email_subscribers WHERE email=$1 AND uid<>$2",[email,who.uid])).rowCount;
          if (other) return "duplicate";
          if (!old && Number((await c.query("SELECT count(*)::int AS n FROM daily_devotional_email_subscribers")).rows[0].n) >= MAX_DAILY_EMAILS) return "full";
          await c.query(`INSERT INTO daily_devotional_email_subscribers(id,uid,email,format) VALUES($1,$2,$3,$4)
            ON CONFLICT(uid) DO UPDATE SET id=EXCLUDED.id,email=EXCLUDED.email,format=EXCLUDED.format,consented_at=now()`, [old?.email === email ? old.id : randomUUID(), who.uid,email,format]);
          return "ok";
        });
        if (result==="full") return res.status(409).json({message:"The free daily email places are full. You can still read every devotional in the app."});
        if (result==="duplicate") return res.status(409).json({message:"This email already has a subscription."});
        // First delivery is automatic, even after the regular morning window.
        // A worker already running, low credits or an unavailable reading will be
        // checked on subsequent ticks. The persisted subscription is not lost.
        let deliveryStatus:string="pending";
        try {
          deliveryStatus=await withWorker(async worker=>{
            const date=deliveryWindow(now()).date;
            const sub=(await worker.query<Subscriber>("SELECT id,uid,email,format FROM daily_devotional_email_subscribers WHERE uid=$1",[who.uid])).rows[0];
            if(!sub || sub.email!==email) return "missing";
            const devotional=await readDevotional(date);
            if(!devotional) return "unpublished";
            return deliverOne(worker,sub,devotional,date,false);
          });
        } catch {console.warn("[Daily email] First delivery could not be confirmed; no duplicate retry.");}
        res.json({subscribed:true,format,email,deliveryStatus});
      } catch {res.status(503).json({message:"Subscription could not be saved. Please try again."});}
    });
    // Aggregate statistics only; never expose addresses or hashes in the dashboard.
    app.get("/api/admin/daily-email/stats",async(req,res)=>{
      noCache(res);
      if(!req.session?.isAdmin) return res.status(401).json({message:"Admin authentication required."});
      if(!available) return res.status(503).json({message:"Statistics unavailable."});
      try{
        const date=deliveryWindow(now()).date;
        const [subscribers,deliveries]=await Promise.all([
          pool.query("SELECT count(*)::int AS active, count(*) FILTER(WHERE format='full')::int AS full, count(*) FILTER(WHERE format='link')::int AS link FROM daily_devotional_email_subscribers"),
          pool.query("SELECT count(*) FILTER(WHERE outcome='sent')::int AS accepted, count(*) FILTER(WHERE outcome='failed')::int AS failed, count(*) FILTER(WHERE outcome='attempted')::int AS uncertain FROM daily_devotional_email_attempts WHERE delivery_date=$1",[date])
        ]);
        res.json({date,...subscribers.rows[0],...deliveries.rows[0],capacity:MAX_DAILY_EMAILS,reservedCredits:RESERVED_EMAIL_CREDITS});
      }catch{res.status(503).json({message:"Statistics unavailable."});}
    });
    app.delete("/api/daily-email/subscription",async(req,res)=>{
      noCache(res);
      const who=await identity(req,res,false); if(!who) return;
      if (!available) return res.status(503).json({message:"Please try again shortly."});
      try {await locked(c=>c.query("DELETE FROM daily_devotional_email_subscribers WHERE uid=$1",[who.uid])); res.json({subscribed:false});}
      catch {res.status(503).json({message:"Could not unsubscribe. Please try again."});}
    });
    // The email link only opens a confirmation page; email scanners cannot unsubscribe with a GET.
    app.post("/api/daily-email/unsubscribe",async(req,res)=>{
      noCache(res);
      if (!available || !secret()) return res.status(503).json({message:"Please try again shortly."});
      const id = verifyUnsubscribeToken(req.body?.token,secret());
      if (!id) return res.status(400).json({message:"This link is invalid. Sign in to manage your subscription."});
      try {await locked(c=>c.query("DELETE FROM daily_devotional_email_subscribers WHERE id=$1",[id])); res.json({subscribed:false});}
      catch {res.status(503).json({message:"Could not unsubscribe. Please try again."});}
    });
  }

  async function withWorker<T>(fn:(worker:PoolClient)=>Promise<T>):Promise<T | "busy"> {
    if(busy) return "busy";
    busy=true;
    let worker:PoolClient|undefined, acquired=false;
    try{
      worker=await pool.connect();
      acquired=(await worker.query("SELECT pg_try_advisory_lock($1) AS acquired",[DELIVERY_LOCK_ID])).rows[0].acquired===true;
      if(!acquired)return "busy";
      return await fn(worker);
    }finally{
      if(worker){
        let discard=false;
        if(acquired)try{await worker.query("SELECT pg_advisory_unlock($1)",[DELIVERY_LOCK_ID]);}catch{discard=true;}
        worker.release(discard);
      }
      busy=false;
    }
  }

  type DeliveryOutcome = "sent"|"already"|"attempted"|"failed"|"paused"|"missing"|"limit";
  async function deliverOne(worker:PoolClient,candidate:Subscriber,devotional:Devotional,date:string,scheduled:boolean):Promise<DeliveryOutcome>{
    const eligible=()=>{const w=deliveryWindow(now());return w.date===date && (!scheduled||w.open);};
    if(!eligible()) return "paused";
    const hash=createHmac("sha256",secret()).update("365-daily-email-recipient:"+candidate.email).digest("hex");
    const existing=(await worker.query("SELECT outcome FROM daily_devotional_email_attempts WHERE delivery_date=$1 AND recipient_hash=$2",[date,hash])).rows[0];
    if(existing)return existing.outcome==="sent"?"already":"attempted";
    const balance=await credits();
    if(balance===null||balance<=RESERVED_EMAIL_CREDITS)return "paused";
    const claim=await locked(async c=>{
      const sub=(await c.query<Subscriber>("SELECT id,uid,email,format FROM daily_devotional_email_subscribers WHERE id=$1",[candidate.id])).rows[0];
      if(!sub||sub.email!==candidate.email||!eligible())return {status:"missing" as const};
      if(Number((await c.query("SELECT count(*)::int AS n FROM daily_devotional_email_attempts WHERE delivery_date=$1",[date])).rows[0].n)>=MAX_DAILY_EMAILS)return {status:"limit" as const};
      const attempt=await c.query("INSERT INTO daily_devotional_email_attempts(delivery_date,recipient_hash) VALUES($1,$2) ON CONFLICT DO NOTHING RETURNING recipient_hash",[date,hash]);
      return attempt.rowCount?{status:"claimed" as const,sub}:{status:"attempted" as const};
    });
    if(claim.status!=="claimed")return claim.status;
    const sub=(await worker.query<Subscriber>("SELECT id,uid,email,format FROM daily_devotional_email_subscribers WHERE id=$1",[claim.sub.id])).rows[0];
    if(!sub||sub.email!==claim.sub.email||!eligible())return "missing";
    let outcome:"sent"|"failed"|"attempted"="failed";
    try{
      const message=makeDevotionalEmail(devotional,date,sub,secret());
      const r=await fetcher("https://api.brevo.com/v3/smtp/email",{method:"POST",headers:{"api-key":apiKey(),"Content-Type":"application/json",Accept:"application/json"},body:JSON.stringify({sender:{name:"365 Daily Devotional",email:sender()},to:[{email:sub.email}],subject:message.subject,htmlContent:message.html,textContent:message.text}),signal:AbortSignal.timeout(12000)});
      if(r.ok)outcome="sent";
      else console.warn("[Daily email] Provider declined delivery:",r.status);
    }catch{outcome="attempted";console.warn("[Daily email] Delivery outcome uncertain; no retry.");}
    await worker.query("UPDATE daily_devotional_email_attempts SET outcome=$3 WHERE delivery_date=$1 AND recipient_hash=$2",[date,hash,outcome]);
    return outcome;
  }

  async function tick(){
    if(!available||!configured())return;
    const window=deliveryWindow(now());
    try{
      await withWorker(async worker=>{
        if(window.open)await worker.query("DELETE FROM daily_devotional_email_attempts WHERE delivery_date < CURRENT_DATE - 30");
        const result=window.open
          ? await worker.query<Subscriber>("SELECT id,uid,email,format FROM daily_devotional_email_subscribers ORDER BY consented_at LIMIT $1",[MAX_DAILY_EMAILS])
          : await worker.query<Subscriber>("SELECT id,uid,email,format FROM daily_devotional_email_subscribers WHERE (consented_at AT TIME ZONE 'America/Chicago')::date=$2::date ORDER BY consented_at LIMIT $1",[MAX_DAILY_EMAILS,window.date]);
        if(!result.rows.length)return;
        const devotional=await readDevotional(window.date);
        if(!devotional)return;
        for(const candidate of result.rows){
          const outcome=await deliverOne(worker,candidate,devotional,window.date,window.open);
          if(["paused","failed","limit"].includes(outcome))break;
        }
      });
    }catch{console.error("[Daily email] Delivery run could not finish; no paid fallback.");}
  }

  function start() {
    // Read-only provider check at startup; never sends a test email or prints credentials.
    void credits().then(balance=>console.info("[Daily email]", !available ? "Storage unavailable." : balance===null ? "Free mail plan not confirmed; subscriptions disabled until verified." : balance<=RESERVED_EMAIL_CREDITS ? "Free mail plan confirmed; delivery paused to preserve reserve." : "Free mail plan confirmed; delivery available."));
    const timer=setInterval(()=>void tick(),15*60_000);timer.unref();void tick();
  }
  return {setup,register,tick,start};
}
