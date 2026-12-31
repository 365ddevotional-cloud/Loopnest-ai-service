
import { createHash } from "node:crypto";
import { GetObjectCommand, HeadObjectCommand, ListObjectsV2Command, S3Client } from "@aws-sdk/client-s3";
import { getShopCatalog } from "./ministry-shop-catalog";
import { shopAssetsMatchProduct } from "../shared/ministry-shop-asset-readiness";
import { shopBundleId } from "./ministry-shop-pricing";
import { pool } from "./db";

// Scope deliberately limited to the 72 existing published listings reported missing.
// Never create storage objects, alter pricing, switch formats, or override sales pauses.
const targetIds = [...Array.from({ length: 59 }, (_, i) => "st" + String(i + 2).padStart(3, "0")),
  "st062", "st149", "st150", "st152", "st154", "st174", "st175", "st176",
  "christmasinmotion", "OzmMJ", "tKgAC", "tRDg7", "unx3y"];
const repairName = "20261231-private-originals-recovery";

export async function recoverMissingShopFiles() {
  const env = process.env;
  const bucket = env.SHOP_R2_PRIVATE_BUCKET;
  if (env.NODE_ENV !== "production" || !bucket || bucket === env.R2_BUCKET_NAME ||
      !env.R2_ACCOUNT_ID || !env.SHOP_R2_ACCESS_KEY_ID || !env.SHOP_R2_SECRET_ACCESS_KEY) return;
  const connection = await pool.connect();
  const r2 = new S3Client({
    region: "auto", endpoint: `https://${env.R2_ACCOUNT_ID}.r2.cloudflarestorage.com`,
    credentials: { accessKeyId: env.SHOP_R2_ACCESS_KEY_ID, secretAccessKey: env.SHOP_R2_SECRET_ACCESS_KEY },
    maxAttempts: 2,
  });
  let locked = false;
  let recovered = 0, alreadyRegistered = 0, unresolved = 0, errors = 0;
  try {
    locked = (await connection.query("SELECT pg_try_advisory_lock(365, 3112) AS locked")).rows[0].locked;
    if (!locked) return;
    await connection.query("CREATE TABLE IF NOT EXISTS ministry_shop_repair_runs (name text PRIMARY KEY, completed_at timestamptz NOT NULL DEFAULT now())");
    if ((await connection.query("SELECT 1 FROM ministry_shop_repair_runs WHERE name=$1", [repairName])).rowCount) return;
    const catalog = new Map((await getShopCatalog()).map(item => [item.id, item]));
    for (const id of targetIds) {
      try {
        const product = catalog.get(id);
        if (!product || product.replacedBy || product.kind === "Membership") { unresolved++; continue; }
        const registered = await connection.query("SELECT 1 FROM ministry_shop_assets WHERE product_id=$1 LIMIT 1", [id]);
        if (registered.rowCount) { alreadyRegistered++; continue; }
        const prefix = `ministry-shop/${id}/`;
        const uploads = await connection.query(
          "SELECT object_key, sha256, file_name, content_type, size_bytes, completed FROM ministry_shop_uploads WHERE product_id=$1 AND slot='download'", [id]);
        // Never choose between multiple versions. Exclude incomplete browser uploads.
        const objects = await r2.send(new ListObjectsV2Command({Bucket:bucket, Prefix:prefix, MaxKeys:10}), {abortSignal:AbortSignal.timeout(12000)});
        const candidates = (objects.Contents ?? []).filter(object => {
          if (!object.Key?.startsWith(prefix)) return false;
          const sha = object.Key.slice(prefix.length);
          return /^[a-f0-9]{64}$/.test(sha) && !uploads.rows.some(u => u.object_key === object.Key && !u.completed);
        });
        if (objects.IsTruncated || candidates.length !== 1 || uploads.rows.some(u=>u.completed && u.object_key !== candidates[0]?.Key)) {
          unresolved++; console.log("[Shop recovery]", id, candidates.length ? "ambiguous-objects" : "no-original-package"); continue;
        }
        const key = candidates[0].Key!;
        const sha = key.slice(prefix.length);
        const head = await r2.send(new HeadObjectCommand({Bucket:bucket, Key:key}), {abortSignal:AbortSignal.timeout(12000)});
        const size = Number(head.ContentLength);
        const type = head.ContentType ?? "";
        const matchingUpload = uploads.rows.find(u => u.object_key === key && u.completed);
        // All registered originals use the same immutable key and SHA metadata.
        if (head.Metadata?.sha256 !== sha || !Number.isSafeInteger(size) || size < 8 || size > 250000000 ||
            (matchingUpload && (matchingUpload.sha256 !== sha || Number(matchingUpload.size_bytes) !== size || matchingUpload.content_type !== type))) {
          unresolved++; console.log("[Shop recovery]",id,"object-metadata-mismatch"); continue;
        }
        const extension = type === "application/pdf" ? "pdf" : type === "application/zip" ? "zip" : "";
        if (!extension) { unresolved++; console.log("[Shop recovery]",id,"not-original-package"); continue; }
        const filename = matchingUpload?.file_name ?? product.title.replace(/[^\p{L}\p{N} ._-]/gu,"").trim().slice(0,100).replace(/\.(pdf|zip)$/i,"") + "." + extension;
        const asset = {object_key:key,file_name:filename,content_type:type,size_bytes:String(size)};
        if (!shopAssetsMatchProduct(product,[asset],shopBundleId)) {
          unresolved++; console.log("[Shop recovery]",id,"format-mismatch"); continue;
        }
        // Verify all bytes of the original package, not just the object name.
        const data = await r2.send(new GetObjectCommand({Bucket:bucket, Key:key, IfMatch:head.ETag}), {abortSignal:AbortSignal.timeout(60000)});
        const hash = createHash("sha256");
        let bytes = 0;
        let signature = Buffer.alloc(0);
        let tail = Buffer.alloc(0);
        for await (const chunk of data.Body as AsyncIterable<Uint8Array>) {
          bytes += chunk.length;
          if (signature.length < 8) signature = Buffer.concat([signature, Buffer.from(chunk.subarray(0,8-signature.length))]);
          hash.update(chunk);
          if (extension === "zip") tail = Buffer.concat([tail, Buffer.from(chunk.subarray(Math.max(0,chunk.length-65557)))]).subarray(-65557);
          if (bytes > size) throw new Error("size mismatch");
        }
        const end = tail.lastIndexOf(Buffer.from([0x50,0x4b,0x05,0x06]));
        const zipEndValid = end >= 0 && tail.length >= end+22 && tail.readUInt16LE(end+10)>0 &&
          end+22+tail.readUInt16LE(end+20) === tail.length &&
          tail.readUInt32LE(end+12)+tail.readUInt32LE(end+16) === size-tail.length+end;
        const validMagic = extension === "pdf" ? signature.subarray(0,5).toString() === "%PDF-"
          : signature.length >= 4 && signature.readUInt32LE(0) === 0x04034b50 && zipEndValid;
        if (bytes !== size || hash.digest("hex") !== sha || !validMagic) {
          unresolved++; console.log("[Shop recovery]",id,"checksum-mismatch"); continue;
        }
        await connection.query("BEGIN");
        try {
          await connection.query("SELECT pg_advisory_xact_lock(hashtext($1))",[id]);
          // Preserve all current assets, orders and administrative pauses.
          const result = await connection.query(`INSERT INTO ministry_shop_assets
            (product_id,sha256,object_key,file_name,content_type,size_bytes)
            SELECT $1,$2,$3,$4,$5,$6 WHERE NOT EXISTS
              (SELECT 1 FROM ministry_shop_assets WHERE product_id=$1)
              AND NOT EXISTS (SELECT 1 FROM ministry_shop_managed_products WHERE id=$1 AND NOT published)
            ON CONFLICT DO NOTHING`,[id,sha,key,filename,type,size]);
          await connection.query("COMMIT");
          if (result.rowCount) { recovered++; console.log("[Shop recovery]",id,"restored"); }
          else alreadyRegistered++;
        } catch (error) { await connection.query("ROLLBACK"); throw error; }
      } catch (error) {
        errors++;
        console.warn("[Shop recovery]",id,"verification-error", (error as {name?:string}).name ?? "Error");
      }
    }
    // Record the run even if individual objects were missing. No recurring reads on restart.
    await connection.query("INSERT INTO ministry_shop_repair_runs(name) VALUES($1) ON CONFLICT DO NOTHING",[repairName]);
    console.log("[Shop recovery] complete",JSON.stringify({target:targetIds.length,recovered,alreadyRegistered,unresolved,errors}));
  } finally {
    if (locked) await connection.query("SELECT pg_advisory_unlock(365, 3112)").catch(()=>{});
    connection.release();
    r2.destroy();
  }
}
