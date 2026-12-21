import type { Express, RequestHandler } from "express";
import type { Pool } from "pg";
import { z } from "zod";
import { highlights, inks, promiseKeys } from "../shared/promise-marks";

const key = z.string().max(64).refine(value => promiseKeys.has(value));
const update = z.object({
  keys: z.array(key).min(1).max(7),
  style: z.object({
    bold: z.boolean(),
    ink: z.string().refine(value => Object.hasOwn(inks, value)),
    highlight: z.string().refine(value => Object.hasOwn(highlights, value)),
  }).strict().refine(s => s.bold || s.ink !== "Auto" || s.highlight !== "None"),
}).strict();

export function registerPromiseMarks(app: Express, pool: Pick<Pool, "query">,
  verify: (token: string) => Promise<{ uid: string; email?: string; email_verified?: boolean }>) {
  const path = "/api/user/bible/promise-marks";
  let ready: Promise<unknown> | undefined;
  const account: RequestHandler = async (req, res, next) => {
    res.set("Cache-Control", "private, no-store");
    const bearer = req.headers.authorization;
    if (!bearer?.startsWith("Bearer ")) {
      res.sendStatus(401);
      return;
    }
    try {
      const claims = await verify(bearer.slice(7));
      if (!claims.uid || !claims.email || claims.email_verified !== true) throw new Error();
      res.locals.promiseUid = claims.uid;
    } catch {
      res.status(401).json({ message: "Sign in with a verified email account." });
      return;
    }
    try {
      // Initialize only on first use, without blocking app startup.
      ready ??= pool.query(`CREATE TABLE IF NOT EXISTS user_promise_marks (
        uid text NOT NULL, verse_key text NOT NULL, style jsonb NOT NULL,
        PRIMARY KEY (uid, verse_key)
      )`);
      await ready;
    } catch {
      ready = undefined;
      res.sendStatus(503);
      return;
    }
    next();
  };
  app.get(path, account, async (_req, res) => {
    try {
      const { rows } = await pool.query("SELECT verse_key, style FROM user_promise_marks WHERE uid = $1",
        [res.locals.promiseUid]);
      res.json(Object.fromEntries(rows.map(row => [row.verse_key, row.style])));
    } catch { res.sendStatus(503); }
  });
  app.put(path, account, async (req, res) => {
    const parsed = update.safeParse(req.body);
    if (!parsed.success) { res.sendStatus(400); return; }
    const { keys, style } = parsed.data;
    try {
      // One statement makes a multi-verse save atomic, including repeated saves.
      await pool.query(`INSERT INTO user_promise_marks (uid, verse_key, style)
        SELECT $1, entry, $3::jsonb FROM unnest($2::text[]) AS items(entry)
        ON CONFLICT (uid, verse_key) DO UPDATE SET style = EXCLUDED.style`,
        [res.locals.promiseUid, Array.from(new Set(keys)), JSON.stringify(style)]);
      res.sendStatus(204);
    } catch { res.sendStatus(503); }
  });
  app.delete(path, account, async (req, res) => {
    const parsed = key.safeParse(req.body?.key);
    if (!parsed.success) { res.sendStatus(400); return; }
    try {
      await pool.query("DELETE FROM user_promise_marks WHERE uid = $1 AND verse_key = $2",
        [res.locals.promiseUid, parsed.data]);
      res.sendStatus(204);
    } catch { res.sendStatus(503); }
  });
}
