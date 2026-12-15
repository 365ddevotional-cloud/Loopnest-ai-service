import type { Express,Response } from "express";
import { createHash } from "node:crypto";
import { mkdtemp, rm, readFile, writeFile } from "node:fs/promises";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { execFile } from "node:child_process";
import { promisify } from "node:util";
import ffmpeg from "@ffmpeg-installer/ffmpeg";
import { dailySongs, protectedSongs } from "../shared/featured-calendar";
import type { Song } from "../shared/schema";

type Library = {getSong(id:number):Promise<Song|undefined>,getPublicSongs():Promise<Song[]>};
const cache = new Map<string,Promise<string>>();
let encoding = 0;
const exec = promisify(execFile);
export async function renderStream(input:Buffer, full:boolean) {
  const dir = await mkdtemp(join(tmpdir(),"devotional-stream-"));
  try {
    const file = join(dir,"source.mp3");
    await writeFile(file,input,{mode:0o600});
    // Decode only local MP3 bytes, never an arbitrary URL or media playlist.
    await exec(ffmpeg.path,["-nostdin","-loglevel","error","-protocol_whitelist","file","-f","mp3","-i",file,
      "-map","0:a:0","-map_metadata","-1","-vn","-ac","2","-ar","44100","-threads","1",
      ...(full ? ["-t","1800","-c:a","aac","-b:a","112k","-f","hls","-hls_time","8","-hls_playlist_type","vod",
        "-hls_segment_filename","part%d.ts","index.m3u8"] :
        ["-t","45","-c:a","libmp3lame","-b:a","96k","preview.mp3"])],
      {cwd:dir,timeout:75000,maxBuffer:100000});
    await rm(file);
    return dir;
  } catch(e) {await rm(dir,{recursive:true,force:true}); throw e;}
}
async function prepare(path:string,full:boolean,sign:(path:string)=>Promise<string>){
  if(!/^\/objects\/uploads\/[a-f0-9-]{36}$/.test(path)) throw Error("Unavailable recording");
  const key = createHash("sha256").update(path+String(full)).digest("hex");
  const pending = cache.get(key);
  if(pending) return pending;
  if(encoding>=3) throw Error("Busy");
  encoding++;
  const job = (async()=>{
    const response=await fetch(await sign(path),{redirect:"error",signal:AbortSignal.timeout(30000),
      headers:full?{}:{Range:"bytes=0-3145727"}});
    const size=Number(response.headers.get("content-length"));
    if(!response.ok || !size || size>64000000){await response.body?.cancel();throw Error("Unavailable recording");}
    return renderStream(Buffer.from(await response.arrayBuffer()),full);
  })();
  cache.set(key,job);
  try {
    const dir=await job;
    setTimeout(()=>{cache.delete(key);void rm(dir,{recursive:true,force:true}).catch(()=>{});},full?3600000:1200000).unref();
    return dir;
  }catch(e){cache.delete(key);throw e;}finally{encoding--;}
}
function headers(res:Response){
  res.set({"Cache-Control":"private, no-store","X-Content-Type-Options":"nosniff","Content-Disposition":"inline"});
}
export function registerWeeklyPlayback(app:Express, library:Library, sign:(path:string)=>Promise<string>){
  let recent: {time:number; songs:Song[]}|undefined;
  async function current(id:number){
    if (!recent || Date.now()-recent.time>30000)
      recent={songs:await library.getPublicSongs(),time:Date.now()};
    return dailySongs(recent.songs).some(s=>s.id===id);
  }
  app.get("/api/songs/:id/listen/:part",async(req,res)=>{
    headers(res);
    try{
      if(!/^[1-9]\d{0,8}$/.test(req.params.id))return res.sendStatus(400);
      const song=await library.getSong(Number(req.params.id));
      if(!song?.isActive || !song.audioUrl || !protectedSongs.has(song.slug)) return res.sendStatus(404);
      const part=req.params.part;
      if(!/^(index\.m3u8|part\d{1,3}\.ts)$/.test(part)) return res.sendStatus(404);
      const featured=await current(song.id);
      if(!featured)return res.sendStatus(403);
      const dir=await prepare(song.audioUrl,true,sign);
      res.type(part.endsWith(".ts")?"video/mp2t":"application/vnd.apple.mpegurl");
      return res.send(await readFile(join(dir,part)));
    }catch{res.status(503).set("Retry-After","5").end();}
  });
  app.get("/api/songs/:id/audio",async(req,res,next)=>{
    try{
      if(!/^[1-9]\d{0,8}$/.test(req.params.id))return res.sendStatus(400);
      const song=await library.getSong(Number(req.params.id));
      if(!song || !protectedSongs.has(song.slug))return next();
      headers(res);
      if(!song.isActive || !song.audioUrl)return res.sendStatus(404);
      const dir=await prepare(song.audioUrl,false,sign);
      res.type("audio/mpeg").sendFile("preview.mp3",{root:dir,cacheControl:false});
    }catch{res.status(503).set("Retry-After","5").end();}
  });
}
