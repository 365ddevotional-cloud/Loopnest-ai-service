import assert from "node:assert/strict";
import { test } from "node:test";
import express from "express";
import request from "supertest";
import type { Pool } from "pg";
import { registerBibleCardTranslation } from "./bible-card-translation";

// A minimal in-memory VPL archive fixture; no external API calls or writes.
function zipFixture(name: string, text: string) {
  const filename = Buffer.from(name), content = Buffer.from(text);
  const local = Buffer.alloc(30), central = Buffer.alloc(46), end = Buffer.alloc(22);
  local.writeUInt32LE(0x04034b50, 0); local.writeUInt32LE(content.length, 18); local.writeUInt32LE(content.length, 22); local.writeUInt16LE(filename.length, 26);
  central.writeUInt32LE(0x02014b50, 0); central.writeUInt32LE(content.length, 20); central.writeUInt32LE(content.length, 24); central.writeUInt16LE(filename.length, 28);
  end.writeUInt32LE(0x06054b50, 0); end.writeUInt16LE(1, 8); end.writeUInt16LE(1, 10); end.writeUInt32LE(central.length + filename.length, 12); end.writeUInt32LE(local.length + filename.length + content.length, 16);
  return Buffer.concat([local, filename, content, central, filename, end]);
}

test("Portuguese card endpoint uses the published edition with correct credits and caches it without AI", async (t) => {
  const prior = process.env.BIBLE_CARD_PIDGIN_PREPARATION_DISABLED;
  process.env.BIBLE_CARD_PIDGIN_PREPARATION_DISABLED = "true";
  t.after(() => { if (prior === undefined) delete process.env.BIBLE_CARD_PIDGIN_PREPARATION_DISABLED; else process.env.BIBLE_CARD_PIDGIN_PREPARATION_DISABLED = prior; });
  const data = new Map<string, object>();
  const pool = { query: async (sql: string, args: any[] = []) => {
    if (sql.includes("SELECT translation FROM")) return { rows: data.has(args[0]) ? [{ translation: data.get(args[0]) }] : [] };
    if (sql.includes("VALUES ($1, $2)")) data.set(args[0], JSON.parse(args[1]));
    return { rows: [] };
  } } as unknown as Pool;
  const fetch = t.mock.method(globalThis, "fetch", async (url: string) => {
    assert.equal(url, "https://ebible.org/Scriptures/porbr2018_vpl.zip", "only the free publisher may be contacted");
    const fixture = zipFixture("porbr2018_vpl.txt", "PSA 117:1 Primeiro versículo de teste.\nPSA 117:2 Segundo versículo de teste.\n");
    return new Response(new Uint8Array(fixture));
  });
  const app = express(); app.use(express.json()); registerBibleCardTranslation(app, pool);
  const payload = { language: "pt", reference: "Psalm 117:1", verse: "Test verse" };
  const res = await request(app).post("/api/bible/cards/translation").send(payload).expect(200);
  assert.equal(res.body.verse, "Primeiro versículo de teste.");
  assert.equal(res.body.edition, "Bíblia Livre");
  assert.match(res.body.attribution, /Diego Santos, Mario Sérgio, e Marco Teles.*CC BY 3\.0 BR/);
  assert.equal(res.body.sourceUrl, "https://ebible.org/porbr2018/copyright.htm");
  assert.deepEqual((await request(app).post("/api/bible/cards/translation").send(payload).expect(200)).body, res.body);
  assert.equal(fetch.mock.callCount(), 1);
  // A missing publisher chapter must not fall back to a potentially costly API.
  await request(app).post("/api/bible/cards/translation").send({...payload, reference: "John 3:16"}).expect(503);
  assert.equal(fetch.mock.callCount(), 1);
  await request(app).post("/api/bible/cards/translation").send({...payload, language: "bad"}).expect(400);
});
