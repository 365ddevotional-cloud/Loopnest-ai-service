import assert from "node:assert/strict";
import { test } from "node:test";
import { createHash } from "node:crypto";
import { HeadObjectCommand, GetObjectCommand, type S3Client } from "@aws-sdk/client-s3";
import { songEditions } from "./song-review";

const hash = (data: Uint8Array) => createHash("sha256").update(data).digest("hex");
const id = "dMC6L";
const source = { object_key: `ministry-shop/${id}/${"a".repeat(64)}`, size_bytes: "12345", file_name: "fixture.mp3", content_type: "audio/mpeg" };
const sample = Buffer.alloc(1180000, 1);
const full = Buffer.from("synthetic file fixture");
function fixture(metadata = { sha256: hash(full), sample: hash(sample) }, body = sample) {
  const requests: string[] = [];
  const client = { send: async (command: HeadObjectCommand | GetObjectCommand) => {
    requests.push(command.input.Key!);
    if (command instanceof HeadObjectCommand) return { Metadata: metadata, ContentLength: full.length };
    if (command instanceof GetObjectCommand) return { Body: { transformToByteArray: async () => body } };
    throw Error("No real uploads, payments, or audio processing allowed in this test");
  }} as unknown as S3Client;
  return { prepare: songEditions(client, "fixture"), requests };
}

test("existing edition returns required full-file hash, size and verified preview; reuse makes no additional storage requests", async () => {
  const { prepare, requests } = fixture();
  const result = await prepare(id, source);
  assert.equal(result.file.digest, hash(full));
  assert.equal(result.file.size_bytes, String(full.length));
  assert.match(result.file.object_key, /\/full\.mp3$/);
  assert.deepEqual(result.sample, sample);
  assert.deepEqual(await prepare(id, source), result);
  assert.equal(requests.length, 2);
});

test("invalid master checksum or corrupted sample fails closed before delivering an edition", async () => {
  await assert.rejects(fixture({ sha256: "not-a-sha256", sample: hash(sample) }).prepare(id, source), /metadata/);
  await assert.rejects(fixture({ sha256: hash(full), sample: hash(sample) }, Buffer.alloc(sample.length, 2)).prepare(id, source), /integrity/);
});
