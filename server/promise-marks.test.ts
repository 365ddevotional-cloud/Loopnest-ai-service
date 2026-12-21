import assert from "node:assert/strict";
import { once } from "node:events";
import { test } from "node:test";
import express from "express";
import type { Pool } from "pg";
import { promiseKey, promiseKeys, TAP_THE_PROMISE_DATA } from "../shared/promise-marks";
import { registerPromiseMarks } from "./promise-marks";

test("promise excerpts resolve to canonical Bible verse keys", () => {
  assert.equal(promiseKey("Psalm 119:105"), "psalms:119:105");
  assert.equal(promiseKey("1 John 4:4"), "1 john:4:4");
  assert.equal(promiseKey("2 Corinthians 12:9"), "2 corinthians:12:9");
  assert.equal(TAP_THE_PROMISE_DATA.filter(v => v.ref === "Matthew 11:28").length, 2);
  assert.ok(promiseKeys.has("matthew:11:28"));
});

test("only the authenticated uid can supply the owner of a bounded, validated batch", async t => {
  const calls: unknown[][] = [];
  const pool = { query: async (_sql: string, values?: unknown[]) => {
    if (values) calls.push(values);
    return { rows: [] };
  }} as unknown as Pick<Pool, "query">;
  const app = express();
  app.use(express.json());
  registerPromiseMarks(app, pool, async token => {
    if (token === "invalid") throw new Error("invalid token");
    return {
      uid: token === "missing-id" ? "" : "reader-a",
      email: token === "missing-email" ? undefined : "a@example.test",
      email_verified: token !== "unverified",
    };
  });
  const server = app.listen(0, "127.0.0.1");
  t.after(() => { server.close(); });
  await once(server, "listening");
  const address = server.address();
  assert.ok(address && typeof address !== "string");
  const url = "http://127.0.0.1:" + address.port + "/api/user/bible/promise-marks";
  const send = (method: string, body?: object, token = "valid") => fetch(url, {
    method, headers: { "Content-Type": "application/json", Authorization: "Bearer " + token },
    body: JSON.stringify(body),
  });
  const key = "matthew:11:28";
  const style = { bold: true, ink: "Blue", highlight: "Yellow" };
  for (const method of ["GET", "DELETE", "PUT"]) {
    for (const token of ["unverified", "invalid", "missing-email", "missing-id"]) {
      assert.equal((await send(method, undefined, token)).status, 401);
    }
  }
  for (const body of [
    {keys:[key], style, uid:"other"}, {keys:[], style}, {keys:Array(8).fill(key), style},
    {keys:["unlisted:1:1"], style}, {keys:[key], style:{...style, ink:"constructor"}},
  ]) assert.equal((await send("PUT", body)).status, 400);
  assert.equal(calls.length, 0);
  const response = await send("GET");
  assert.match(response.headers.get("Cache-Control") ?? "", /no-store/);
  assert.deepEqual(await response.json(), {});
  assert.equal((await send("PUT", {keys:[key,key,"psalms:23:1"], style})).status, 204);
  assert.equal((await send("DELETE", {key})).status, 204);
  assert.deepEqual(calls, [["reader-a"], ["reader-a",[key,"psalms:23:1"],JSON.stringify(style)], ["reader-a",key]]);
});
