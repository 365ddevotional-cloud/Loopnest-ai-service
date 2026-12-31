import assert from "node:assert/strict";
import { test } from "node:test";
import type Hls from "hls.js";
import { onCurrentMusicSource, selectMusicSource, type MusicSource } from "./music-stream-source";

const fakeHls = (supported: boolean) => ({ isSupported: () => supported }) as unknown as typeof Hls;

test("native iPhone HLS and MP3 previews stay synchronous and never load HLS.js", () => {
  let loads = 0;
  const loader = async () => { loads++; return fakeHls(true); };
  const calls: MusicSource[] = [];
  onCurrentMusicSource(selectMusicSource(42, true, true, loader), () => true, value => calls.push(value), assert.fail);
  onCurrentMusicSource(selectMusicSource(43, false, false, loader), () => true, value => calls.push(value), assert.fail);
  assert.deepEqual(calls, [
    { kind: "direct", url: "/api/songs/42/listen/index.m3u8" },
    { kind: "direct", url: "/api/songs/43/audio" },
  ]);
  assert.equal(loads, 0);
});

test("non-native weekly playback loads HLS only on request and keeps the exact existing source", async () => {
  let loads = 0;
  const Hls = fakeHls(true);
  const source = selectMusicSource(24, true, false, async () => { loads++; return Hls; });
  assert.ok(source instanceof Promise);
  assert.deepEqual(await source, { kind: "hls", url: "/api/songs/24/listen/index.m3u8", Hls });
  assert.equal(loads, 1);
  assert.deepEqual(await selectMusicSource(25, true, false, async () => fakeHls(false)),
    { kind: "direct", url: "/api/songs/25/audio" });
});

test("switching tracks or closing the player ignores a pending stream engine result and error", async () => {
  let current = true;
  let resolve!: (src: MusicSource) => void;
  let reject!: (error: Error) => void;
  const first = new Promise<MusicSource>(r => { resolve = r; });
  const second = new Promise<MusicSource>((_, r) => { reject = r; });
  const applied: unknown[] = [];
  onCurrentMusicSource(first, () => current, x => applied.push(x), e => applied.push(e));
  onCurrentMusicSource(second, () => current, x => applied.push(x), e => applied.push(e));
  current = false;
  resolve({ kind: "direct", url: "/old" });
  reject(Error("offline"));
  await new Promise(r => setImmediate(r));
  assert.deepEqual(applied, []);
});

test("a current chunk failure reaches the retry handler, while a successful stream attaches once", async () => {
  const error = Error("network");
  const errors: unknown[] = [];
  const applied: MusicSource[] = [];
  onCurrentMusicSource(selectMusicSource(1, true, false, async () => { throw error; }),
    () => true, x => applied.push(x), e => errors.push(e));
  const constructor = fakeHls(true);
  onCurrentMusicSource(selectMusicSource(2, true, false, async () => constructor),
    () => true, x => applied.push(x), e => errors.push(e));
  await new Promise(r => setImmediate(r));
  assert.deepEqual(errors, [error]);
  assert.deepEqual(applied, [{ kind: "hls", url: "/api/songs/2/listen/index.m3u8", Hls: constructor }]);
});
