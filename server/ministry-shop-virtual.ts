import {createHash,createHmac,timingSafeEqual} from "node:crypto";
import {readFile} from "node:fs/promises";
import path from "node:path";
import {S3Client,HeadObjectCommand,GetObjectCommand} from "@aws-sdk/client-s3";
import {getSignedUrl} from "@aws-sdk/s3-request-presigner";
import type {Express} from "express";
import {pool} from "./db";
import {getShopCatalog,type ShopCatalogProduct} from "./ministry-shop-catalog";
import {withLyrics,shopSongText} from "./song-lyrics";
import seasonal from "./christmas-motion.json";
import durations from "./song-durations.json";

const origin="https://365dailydevotional.com";
const ids=[...Array.from({length:59},(_,i)=>"st"+String(i+2).padStart(3,"0")),"st062","st149","st150","st152","st154","st174","st175","st176"];
const marker="20261231-virtual-master-packages-v2-historical";
type Asset={object_key:string;file_name:string;content_type:string;size_bytes:string};
type Part={name:string;size:number;sha:string;source:"media"|"shop"|"local"|"text";key:string;etag?:string};
type Manifest={name:string;files:Part[];size:number};
type Song={id:number;slug:string;title:string;audio_url:string;cover_image_url:string;lyrics:string|null;song_type:string|null;language:string|null;is_active:boolean};
const sha=(data:Buffer|string)=>createHash("sha256").update(data).digest("hex");
const fileName=(s:string)=>s.replace(/[^\p{L}\p{N} ._-]/gu,"").trim().slice(0,85)||"Song";
const virtualPattern=/^virtual-shop\/(st\d{3}|christmasinmotion)\/([a-f0-9]{64})$/;
export const isVirtualShopAsset=(a:Asset)=>virtualPattern.test(a.object_key);
function sizeOf(files:Part[]){return 22+files.reduce((n,f)=>n+76+2*Buffer.byteLength(f.name)+f.size,0);}
const safeCover=/^\/music\/[a-zA-Z0-9_.-]+\.(?:png|jpg|jpeg|webp)$/;
const upload=/^\/objects\/uploads\/([a-f0-9-]{36})$/;
function clients(){
  const e=process.env;
  if(e.R2_ACCOUNT_ID!=="cc4e6a054571dc00970a90e321cc4bfb"||e.SHOP_R2_PRIVATE_BUCKET!=="365dailydevotional-shop-private"||e.R2_BUCKET_NAME!=="365dailydevotional-media"||
    !e.SHOP_R2_ACCESS_KEY_ID||!e.SHOP_R2_SECRET_ACCESS_KEY||!e.R2_ACCESS_KEY_ID||!e.R2_SECRET_ACCESS_KEY)return null;
  const make=(accessKeyId:string,secretAccessKey:string)=>new S3Client({region:"auto",endpoint:`https://${e.R2_ACCOUNT_ID}.r2.cloudflarestorage.com`,credentials:{accessKeyId,secretAccessKey},maxAttempts:2});
  return {media:make(e.R2_ACCESS_KEY_ID,e.R2_SECRET_ACCESS_KEY),shop:make(e.SHOP_R2_ACCESS_KEY_ID,e.SHOP_R2_SECRET_ACCESS_KEY)};
}
type Clients=NonNullable<ReturnType<typeof clients>>;
function bucket(s:"shop"|"media"){return s==="shop"?"365dailydevotional-shop-private":"365dailydevotional-media";}
async function sourcePart(cs:Clients,source:"media"|"shop",key:string,name:string,expected?:{bytes:number;sha:string}):Promise<Part>{
  const client=cs[source], Bucket=bucket(source);
  const head=await client.send(new HeadObjectCommand({Bucket,Key:key}),{abortSignal:AbortSignal.timeout(15000)});
  const size=Number(head.ContentLength), etag=head.ETag;
  if(!Number.isSafeInteger(size)||size<10000||size>64000000||!etag||(expected&&(size!==expected.bytes||head.Metadata?.sha256!==expected.sha)))throw Error("source-metadata");
  // Require a successful direct browser download, not a server proxy.
  const url=await getSignedUrl(client,new GetObjectCommand({Bucket,Key:key}),{expiresIn:60});
  const probe=await fetch(url,{headers:{Origin:origin,Range:"bytes=0-15"},redirect:"error",signal:AbortSignal.timeout(15000)});
  const cors=probe.headers.get("access-control-allow-origin");
  await probe.body?.cancel();
  if(!probe.ok||(cors!==origin&&cors!=="*"))throw Error("browser-cors");
  const obj=await client.send(new GetObjectCommand({Bucket,Key:key,IfMatch:etag}),{abortSignal:AbortSignal.timeout(90000)});
  const hash=createHash("sha256");let total=0;let magic=Buffer.alloc(0);
  for await(const chunk of obj.Body as AsyncIterable<Uint8Array>){
    if(magic.length<16)magic=Buffer.concat([magic,Buffer.from(chunk.subarray(0,16-magic.length))]);
    total+=chunk.length;if(total>size)throw Error("source-size");hash.update(chunk);
  }
  const digest=hash.digest("hex");
  const audio=name.endsWith(".mp3");
  const valid=audio?(magic.subarray(0,3).toString()==="ID3"||(magic[0]===255&&(magic[1]&0xe0)===0xe0))
    :(magic.subarray(0,4).equals(Buffer.from([137,80,78,71]))||magic.subarray(0,2).equals(Buffer.from([255,216]))||magic.subarray(0,4).toString()==="RIFF"&&magic.subarray(8,12).toString()==="WEBP");
  if(total!==size||!valid||(expected&&digest!==expected.sha))throw Error("source-integrity");
  return {name,size,sha:digest,source,key,etag};
}
function textPart(name:string,key:string):Part{return {name,key,source:"text",size:Buffer.byteLength(key),sha:sha(key)};}
async function coverPart(cs:Clients,song:Song,prefix:string):Promise<Part>{
  const cover=song.cover_image_url;
  if(safeCover.test(cover??"")){
    const bytes=await readFile(path.join(__dirname,"public",cover.slice(1)));
    const type=path.extname(cover).toLowerCase();
    const valid=type===".png"?bytes.subarray(0,4).equals(Buffer.from([137,80,78,71])):type===".webp"?bytes.subarray(0,4).toString()==="RIFF"&&bytes.subarray(8,12).toString()==="WEBP":bytes.subarray(0,2).equals(Buffer.from([255,216]));
    if(!valid||bytes.length<1000||bytes.length>5000000)throw Error("artwork-integrity");
    return {name:prefix+"Cover"+type,key:cover,source:"local",size:bytes.length,sha:sha(bytes)};
  }
  const m=upload.exec(cover??"");if(!m)throw Error("artwork-missing");
  const meta=await cs.media.send(new HeadObjectCommand({Bucket:bucket("media"),Key:".private/uploads/"+m[1]}),{abortSignal:AbortSignal.timeout(15000)});
  const ext=({"image/jpeg":".jpg","image/png":".png","image/webp":".webp"} as Record<string,string>)[meta.ContentType??""];
  if(!ext||Number(meta.ContentLength)>5000000)throw Error("artwork-format");
  return sourcePart(cs,"media",".private/uploads/"+m[1],prefix+"Cover"+ext);
}
async function songParts(cs:Clients,item:ShopCatalogProduct,song:Song,prefix=""):Promise<Part[]>{
  if(!song.is_active||item.spiritToneSongId!==song.id||item.spiritToneSlug!==song.slug||item.title!==song.title||!upload.test(song.audio_url??""))throw Error("edition-mismatch");
  const motion=seasonal.find(x=>x.slug===song.slug);
  const d=(durations as Record<string,{path:string;seconds:number}>)[song.slug];
  // An exact historical slug-to-file index identifies the complete master even when the current player points at a newer preview. Never use an unindexed replacement.
  if(motion? song.audio_url!=="/objects/uploads/"+motion.mp3.uuid : !d||!upload.test(d.path)||!Number.isFinite(d.seconds)||d.seconds<60)throw Error("full-recording-unverified");
  const s=withLyrics({id:song.id,slug:song.slug,title:song.title,lyrics:song.lyrics,songType:song.song_type});
  const words=shopSongText(item,new Map([[s.slug,s]]));
  if(!words.instrumental&&!words.lyrics)throw Error("lyrics-missing");
  const audio=motion?await sourcePart(cs,"shop","music-releases/"+motion.mp3.sha+".mp3",prefix+"Recording.mp3",motion.mp3)
    :await sourcePart(cs,"media",".private"+d.path.replace("/objects",""),prefix+"Recording.mp3");
  if(!motion&&(audio.size<d.seconds*2000||audio.size>d.seconds*45000))throw Error("source-duration-size");
  const cover=await coverPart(cs,song,prefix);
  return [audio,cover,textPart(prefix+"Lyrics.txt",words.lyrics||"Instrumental recording — no sung lyrics."),
    textPart(prefix+"Song information.txt",[song.title,"SpiritTone Records",song.language||"", "365 Daily Devotional", "Full MP3 recording"].filter(Boolean).join("\n"))];
}
async function ensure(){await pool.query("CREATE TABLE IF NOT EXISTS ministry_shop_virtual_manifests (digest text PRIMARY KEY, product_id text NOT NULL, manifest jsonb NOT NULL, created_at timestamptz NOT NULL DEFAULT now())");}
export async function restoreVirtualShopPackages(){
  if(process.env.NODE_ENV!=="production")return;
  const cs=clients();if(!cs){console.log("[Virtual shop] account mismatch; no changes");return;}
  const conn=await pool.connect();let lock=false;
  try{
    await ensure();lock=(await conn.query("SELECT pg_try_advisory_lock(365,3113) AS locked")).rows[0].locked;if(!lock)return;
    if((await conn.query("SELECT 1 FROM ministry_shop_repair_runs WHERE name=$1",[marker])).rowCount)return;
    const items=await getShopCatalog(), songs=(await conn.query<Song>("SELECT id,slug,title,audio_url,cover_image_url,lyrics,song_type,language,is_active FROM songs WHERE is_active")).rows;
    const existing=new Set((await conn.query("SELECT DISTINCT product_id FROM ministry_shop_assets")).rows.map(r=>r.product_id));
    const blocked=new Set((await conn.query("SELECT product_id FROM ministry_shop_sales_controls WHERE paused")).rows.map(r=>r.product_id));
    const seen=new Set<string>();
    const prior=(await conn.query("SELECT manifest FROM ministry_shop_virtual_manifests WHERE product_id ~ '^st[0-9]{3}
    const register=async(item:ShopCatalogProduct,files:Part[])=>{
      const name=fileName(item.title)+".zip",size=sizeOf(files);
      if(size>100000000||files.length>35||files.some(f=>Buffer.byteLength(f.name)>255)||new Set(files.map(f=>f.name)).size!==files.length)throw Error("package-size");
      const manifest={name,size,files:files.map(f=>({name:f.name,size:f.size,sha:f.sha,source:f.source,key:f.key,...(f.etag?{etag:f.etag}:{})}))};const digest=sha(JSON.stringify(manifest));
      await conn.query("BEGIN");
      try{
        await conn.query("SELECT pg_advisory_xact_lock(hashtext($1))",[item.id]);
        const r=await conn.query("SELECT 1 FROM ministry_shop_assets WHERE product_id=$1",[item.id]);
        if(r.rowCount){await conn.query("ROLLBACK");return false;}
        await conn.query("INSERT INTO ministry_shop_virtual_manifests(digest,product_id,manifest) VALUES($1,$2,$3::jsonb) ON CONFLICT DO NOTHING",[digest,item.id,JSON.stringify(manifest)]);
        if(item.id==="christmasinmotion"){
          const update=await conn.query("UPDATE ministry_shop_managed_products SET payload=payload||'{\"packageFormat\":\"zip\",\"requiredFileCount\":1}'::jsonb WHERE id=$1 AND published",[item.id]);
          if(update.rowCount!==1)throw Error("album-not-published");
        }
        const insert=await conn.query(`INSERT INTO ministry_shop_assets(product_id,sha256,object_key,file_name,content_type,size_bytes)
          SELECT $1,$2,$3,$4,'application/zip',$5 WHERE NOT EXISTS(SELECT 1 FROM ministry_shop_sales_controls WHERE product_id=$1 AND paused)
          AND NOT EXISTS(SELECT 1 FROM ministry_shop_managed_products WHERE id=$1 AND NOT published) ON CONFLICT DO NOTHING`,[item.id,digest,"virtual-shop/"+item.id+"/"+digest,name,size]);
        if(!insert.rowCount){await conn.query("ROLLBACK");return false;}
        await conn.query("COMMIT");return true;
      }catch(e){await conn.query("ROLLBACK");throw e;}
    };
    const partsBySlug=new Map<string,Part[]>();
    for(const id of ids){
      if(existing.has(id)||blocked.has(id)){already++;continue;}
      try{
        const item=items.find(i=>i.id===id);const song=songs.find(s=>s.id===item?.spiritToneSongId);
        if(!item||!song||item.replacedBy||item.kind!=="Music"||item.packageFormat!=="zip")throw Error("product-mismatch");
        const files=await songParts(cs,item,song);
        if(seen.has(files[0].sha))throw Error("duplicate-master");
        seen.add(files[0].sha);partsBySlug.set(song.slug,files);
        if(await register(item,files)){good++;console.log("[Virtual shop]",id,"restored");}else already++;
      }catch(e:any){missing++;const reason=/^[a-z-]+$/.test(e.message)?e.message:e.name??"error";if(reason==="browser-cors")corsBlocked++;console.log("[Virtual shop]",id,reason);}
    }
    if(!existing.has("christmasinmotion")&&!blocked.has("christmasinmotion")){
      try{
        const album=items.find(i=>i.id==="christmasinmotion");if(!album)throw Error("album-missing");
        const files:Part[]=[];
        for(const s of seasonal){
          let p=partsBySlug.get(s.slug);
          if(!p){const item=items.find(i=>i.spiritToneSlug===s.slug&&i.spiritToneSongId);const song=songs.find(x=>x.id===item?.spiritToneSongId);if(!item||!song)throw Error("album-track-missing");p=await songParts(cs,item,song);}
          files.push(...p.map(f=>({...f,name:String(s.number).padStart(2,"0")+" "+fileName(s.title)+" - "+f.name})));
        }
        if(await register(album,files)){good++;console.log("[Virtual shop] christmasinmotion restored");}else already++;
      }catch(e:any){missing++;console.log("[Virtual shop] christmasinmotion",/^[a-z-]+$/.test(e.message)?e.message:e.name??"error");}
    }
    await conn.query("INSERT INTO ministry_shop_repair_runs(name) VALUES($1) ON CONFLICT DO NOTHING",[marker]);
    console.log("[Virtual shop] completed",JSON.stringify({good,missing,already,corsBlocked,missingBooks:4,storageWrites:0}));
  }finally{if(lock)await conn.query("SELECT pg_advisory_unlock(365,3113)").catch(()=>{});conn.release();cs.media.destroy();cs.shop.destroy();}
}
async function manifestFor(a:Asset):Promise<Manifest>{
  const m=virtualPattern.exec(a.object_key);if(!m)throw Error("Invalid manifest key");
  const r=await pool.query("SELECT manifest FROM ministry_shop_virtual_manifests WHERE digest=$1 AND product_id=$2",[m[2],m[1]]);
  const p=r.rows[0]?.manifest as Manifest|undefined;
  // jsonb can reorder properties; normalize back to the canonical order used at registration.
  if(!p||!Array.isArray(p.files))throw Error("Missing manifest");
  const canon={name:p.name,size:p.size,files:p.files.map(f=>({name:f.name,size:f.size,sha:f.sha,source:f.source,key:f.key,...(f.etag?{etag:f.etag}:{})}))};
  if(sha(JSON.stringify(canon))!==m[2]||p.name!==a.file_name||p.size!==Number(a.size_bytes)||sizeOf(p.files)!==p.size)throw Error("Manifest mismatch");
  return canon;
}
async function checkParts(p:Manifest,cs:Clients){
  for(const f of p.files){
    if(f.source==="text"){if(sha(f.key)!==f.sha||Buffer.byteLength(f.key)!==f.size)throw Error("Text changed");continue;}
    if(f.source==="local"){
      if(!safeCover.test(f.key))throw Error("Invalid cover");const b=await readFile(path.join(__dirname,"public",f.key.slice(1)));if(b.length!==f.size||sha(b)!==f.sha)throw Error("Cover changed");continue;
    }
    if(f.source!=="shop"&&f.source!=="media")throw Error("Invalid source");
    const head=await cs[f.source].send(new HeadObjectCommand({Bucket:bucket(f.source),Key:f.key}),{abortSignal:AbortSignal.timeout(12000)});
    if(head.ContentLength!==f.size||head.ETag!==f.etag)throw Error("Original changed");
  }
}
export async function verifyVirtualShopAsset(a:Asset){
  const cs=clients();if(!cs)throw Error("Storage unavailable");
  try{await checkParts(await manifestFor(a),cs);}finally{cs.media.destroy();cs.shop.destroy();}
}
function hmac(payload:string){
  const secret=process.env.SHOP_R2_SECRET_ACCESS_KEY;if(!secret)throw Error("Storage unavailable");
  return createHmac("sha256",secret).update("365-virtual-shop-link-v1:"+payload).digest("hex");
}
export function virtualShopUrl(a:Asset,seconds:number){
  if(!isVirtualShopAsset(a))throw Error("Invalid link");
  const payload=Buffer.from(JSON.stringify({a,exp:Math.floor(Date.now()/1000)+Math.min(seconds,900)})).toString("base64url");
  return origin+"/shop-package.html#"+payload+"."+hmac(payload);
}
export function registerVirtualShopDelivery(app:Express){
  app.post("/api/ministry-shop/virtual-manifest",async(req,res)=>{
    res.set("Cache-Control","private, no-store").set("Referrer-Policy","no-referrer");
    try{
      if(!req.is("application/json")||typeof req.body?.token!=="string"||req.body.token.length>2000)return res.sendStatus(400);
      const [payload,sig,extra]=req.body.token.split(".");
      if(extra||!sig||!/^[a-f0-9]{64}$/.test(sig)||!timingSafeEqual(Buffer.from(hmac(payload),"hex"),Buffer.from(sig,"hex")))return res.sendStatus(403);
      const {a,exp}=JSON.parse(Buffer.from(payload,"base64url").toString());
      const seconds=exp-Math.floor(Date.now()/1000);
      if(!Number.isSafeInteger(seconds)||seconds<1||seconds>900||!isVirtualShopAsset(a))return res.sendStatus(410);
      const cs=clients();if(!cs)return res.sendStatus(503);
      try{
        const p=await manifestFor(a);await checkParts(p,cs);
        const files=await Promise.all(p.files.map(async f=>{
          const {name,size,sha}=f;
          if(f.source==="text")return {name,size,sha,text:f.key};
          if(f.source==="local")return {name,size,sha,url:f.key};
          return {name,size,sha,url:await getSignedUrl(cs[f.source],new GetObjectCommand({Bucket:bucket(f.source),Key:f.key}),{expiresIn:seconds})};
        }));
        res.json({name:p.name,size:p.size,files});
      }finally{cs.media.destroy();cs.shop.destroy();}
    }catch{res.sendStatus(503);}
  });
}
")).rows;
    for(const row of prior){ const audio=row.manifest?.files?.find((f:Part)=>f.name==="Recording.mp3");if(audio?.sha)seen.add(audio.sha); }
    let good=0,missing=0,already=0;let corsBlocked=0;
    const register=async(item:ShopCatalogProduct,files:Part[])=>{
      const name=fileName(item.title)+".zip",size=sizeOf(files);
      if(size>100000000||files.length>35||files.some(f=>Buffer.byteLength(f.name)>255)||new Set(files.map(f=>f.name)).size!==files.length)throw Error("package-size");
      const manifest={name,size,files:files.map(f=>({name:f.name,size:f.size,sha:f.sha,source:f.source,key:f.key,...(f.etag?{etag:f.etag}:{})}))};const digest=sha(JSON.stringify(manifest));
      await conn.query("BEGIN");
      try{
        await conn.query("SELECT pg_advisory_xact_lock(hashtext($1))",[item.id]);
        const r=await conn.query("SELECT 1 FROM ministry_shop_assets WHERE product_id=$1",[item.id]);
        if(r.rowCount){await conn.query("ROLLBACK");return false;}
        await conn.query("INSERT INTO ministry_shop_virtual_manifests(digest,product_id,manifest) VALUES($1,$2,$3::jsonb) ON CONFLICT DO NOTHING",[digest,item.id,JSON.stringify(manifest)]);
        if(item.id==="christmasinmotion"){
          const update=await conn.query("UPDATE ministry_shop_managed_products SET payload=payload||'{\"packageFormat\":\"zip\",\"requiredFileCount\":1}'::jsonb WHERE id=$1 AND published",[item.id]);
          if(update.rowCount!==1)throw Error("album-not-published");
        }
        const insert=await conn.query(`INSERT INTO ministry_shop_assets(product_id,sha256,object_key,file_name,content_type,size_bytes)
          SELECT $1,$2,$3,$4,'application/zip',$5 WHERE NOT EXISTS(SELECT 1 FROM ministry_shop_sales_controls WHERE product_id=$1 AND paused)
          AND NOT EXISTS(SELECT 1 FROM ministry_shop_managed_products WHERE id=$1 AND NOT published) ON CONFLICT DO NOTHING`,[item.id,digest,"virtual-shop/"+item.id+"/"+digest,name,size]);
        if(!insert.rowCount){await conn.query("ROLLBACK");return false;}
        await conn.query("COMMIT");return true;
      }catch(e){await conn.query("ROLLBACK");throw e;}
    };
    const partsBySlug=new Map<string,Part[]>();
    for(const id of ids){
      if(existing.has(id)||blocked.has(id)){already++;continue;}
      try{
        const item=items.find(i=>i.id===id);const song=songs.find(s=>s.id===item?.spiritToneSongId);
        if(!item||!song||item.replacedBy||item.kind!=="Music"||item.packageFormat!=="zip")throw Error("product-mismatch");
        const files=await songParts(cs,item,song);
        if(seen.has(files[0].sha))throw Error("duplicate-master");
        seen.add(files[0].sha);partsBySlug.set(song.slug,files);
        if(await register(item,files)){good++;console.log("[Virtual shop]",id,"restored");}else already++;
      }catch(e:any){missing++;const reason=/^[a-z-]+$/.test(e.message)?e.message:e.name??"error";if(reason==="browser-cors")corsBlocked++;console.log("[Virtual shop]",id,reason);}
    }
    if(!existing.has("christmasinmotion")&&!blocked.has("christmasinmotion")){
      try{
        const album=items.find(i=>i.id==="christmasinmotion");if(!album)throw Error("album-missing");
        const files:Part[]=[];
        for(const s of seasonal){
          let p=partsBySlug.get(s.slug);
          if(!p){const item=items.find(i=>i.spiritToneSlug===s.slug&&i.spiritToneSongId);const song=songs.find(x=>x.id===item?.spiritToneSongId);if(!item||!song)throw Error("album-track-missing");p=await songParts(cs,item,song);}
          files.push(...p.map(f=>({...f,name:String(s.number).padStart(2,"0")+" "+fileName(s.title)+" - "+f.name})));
        }
        if(await register(album,files)){good++;console.log("[Virtual shop] christmasinmotion restored");}else already++;
      }catch(e:any){missing++;console.log("[Virtual shop] christmasinmotion",/^[a-z-]+$/.test(e.message)?e.message:e.name??"error");}
    }
    await conn.query("INSERT INTO ministry_shop_repair_runs(name) VALUES($1) ON CONFLICT DO NOTHING",[marker]);
    console.log("[Virtual shop] completed",JSON.stringify({good,missing,already,corsBlocked,missingBooks:4,storageWrites:0}));
  }finally{if(lock)await conn.query("SELECT pg_advisory_unlock(365,3113)").catch(()=>{});conn.release();cs.media.destroy();cs.shop.destroy();}
}
async function manifestFor(a:Asset):Promise<Manifest>{
  const m=virtualPattern.exec(a.object_key);if(!m)throw Error("Invalid manifest key");
  const r=await pool.query("SELECT manifest FROM ministry_shop_virtual_manifests WHERE digest=$1 AND product_id=$2",[m[2],m[1]]);
  const p=r.rows[0]?.manifest as Manifest|undefined;
  // jsonb can reorder properties; normalize back to the canonical order used at registration.
  if(!p||!Array.isArray(p.files))throw Error("Missing manifest");
  const canon={name:p.name,size:p.size,files:p.files.map(f=>({name:f.name,size:f.size,sha:f.sha,source:f.source,key:f.key,...(f.etag?{etag:f.etag}:{})}))};
  if(sha(JSON.stringify(canon))!==m[2]||p.name!==a.file_name||p.size!==Number(a.size_bytes)||sizeOf(p.files)!==p.size)throw Error("Manifest mismatch");
  return canon;
}
async function checkParts(p:Manifest,cs:Clients){
  for(const f of p.files){
    if(f.source==="text"){if(sha(f.key)!==f.sha||Buffer.byteLength(f.key)!==f.size)throw Error("Text changed");continue;}
    if(f.source==="local"){
      if(!safeCover.test(f.key))throw Error("Invalid cover");const b=await readFile(path.join(__dirname,"public",f.key.slice(1)));if(b.length!==f.size||sha(b)!==f.sha)throw Error("Cover changed");continue;
    }
    if(f.source!=="shop"&&f.source!=="media")throw Error("Invalid source");
    const head=await cs[f.source].send(new HeadObjectCommand({Bucket:bucket(f.source),Key:f.key}),{abortSignal:AbortSignal.timeout(12000)});
    if(head.ContentLength!==f.size||head.ETag!==f.etag)throw Error("Original changed");
  }
}
export async function verifyVirtualShopAsset(a:Asset){
  const cs=clients();if(!cs)throw Error("Storage unavailable");
  try{await checkParts(await manifestFor(a),cs);}finally{cs.media.destroy();cs.shop.destroy();}
}
function hmac(payload:string){
  const secret=process.env.SHOP_R2_SECRET_ACCESS_KEY;if(!secret)throw Error("Storage unavailable");
  return createHmac("sha256",secret).update("365-virtual-shop-link-v1:"+payload).digest("hex");
}
export function virtualShopUrl(a:Asset,seconds:number){
  if(!isVirtualShopAsset(a))throw Error("Invalid link");
  const payload=Buffer.from(JSON.stringify({a,exp:Math.floor(Date.now()/1000)+Math.min(seconds,900)})).toString("base64url");
  return origin+"/shop-package.html#"+payload+"."+hmac(payload);
}
export function registerVirtualShopDelivery(app:Express){
  app.post("/api/ministry-shop/virtual-manifest",async(req,res)=>{
    res.set("Cache-Control","private, no-store").set("Referrer-Policy","no-referrer");
    try{
      if(!req.is("application/json")||typeof req.body?.token!=="string"||req.body.token.length>2000)return res.sendStatus(400);
      const [payload,sig,extra]=req.body.token.split(".");
      if(extra||!sig||!/^[a-f0-9]{64}$/.test(sig)||!timingSafeEqual(Buffer.from(hmac(payload),"hex"),Buffer.from(sig,"hex")))return res.sendStatus(403);
      const {a,exp}=JSON.parse(Buffer.from(payload,"base64url").toString());
      const seconds=exp-Math.floor(Date.now()/1000);
      if(!Number.isSafeInteger(seconds)||seconds<1||seconds>900||!isVirtualShopAsset(a))return res.sendStatus(410);
      const cs=clients();if(!cs)return res.sendStatus(503);
      try{
        const p=await manifestFor(a);await checkParts(p,cs);
        const files=await Promise.all(p.files.map(async f=>{
          const {name,size,sha}=f;
          if(f.source==="text")return {name,size,sha,text:f.key};
          if(f.source==="local")return {name,size,sha,url:f.key};
          return {name,size,sha,url:await getSignedUrl(cs[f.source],new GetObjectCommand({Bucket:bucket(f.source),Key:f.key}),{expiresIn:seconds})};
        }));
        res.json({name:p.name,size:p.size,files});
      }finally{cs.media.destroy();cs.shop.destroy();}
    }catch{res.sendStatus(503);}
  });
}
