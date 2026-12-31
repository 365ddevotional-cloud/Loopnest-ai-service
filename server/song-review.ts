import { mkdtemp, rm, writeFile, readFile } from "node:fs/promises";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { execFile } from "node:child_process";
import { promisify } from "node:util";
import ffmpeg from "@ffmpeg-installer/ffmpeg";
const exec=promisify(execFile);
import { createHash } from "node:crypto";
import { GetObjectCommand, HeadObjectCommand, PutObjectCommand, type S3Client } from "@aws-sdk/client-s3";

type FileInfo={object_key:string,size_bytes:string,file_name:string,content_type:string};
// Only a verified edition, not an arbitrary source asset, carries this checksum.
type EditionFileInfo=FileInfo & {digest:string};
const profile:Record<string,[number,number]>={
  dMC6L:[193.94,-14],uo7BE:[187.46,-13.8],soB3H:[349.87,-10.5]
};
const hash=(b:Uint8Array)=>createHash("sha256").update(b).digest("hex");
export async function master(id:string,bytes:Buffer){
  const dir=await mkdtemp(join(tmpdir(),"song-master-"));
  const run=async(file:string,args:string[])=> (await exec(ffmpeg.path,[
    "-nostdin","-hide_banner","-nostats","-protocol_whitelist","file","-f","mp3","-i",file,
    "-map","0:a:0","-vn","-threads","1","-filter_threads","1",...args
  ],{cwd:dir,timeout:90000,maxBuffer:1000000})).stderr;
  try {
    await writeFile(join(dir,"in.mp3"),bytes,{mode:0o600});
    const [seconds,level]=profile[id];
    // Preserve dynamics. Trim subsonic rumble and gently reduce low-mid buildup.
    const filters="highpass=f=24,equalizer=f=310:t=q:w=0.9:g=-0.65";
    const measure=async(file:string,filter="")=>{
      const log=await run(file,["-af",filter+"ebur128=peak=true:framelog=verbose","-f","null","-"]);
      const t=log.match(/Duration: (\d+):(\d+):([\d.]+)/);
      const duration=t?Number(t[1])*3600+Number(t[2])*60+Number(t[3]):NaN;
      const loud=Number(log.match(/I:\s*([-\d.]+) LUFS/)?.[1]);
      const peak=Number(log.match(/Peak:\s*([-\d.]+)/)?.[1]);
      if(!log.includes("48000 Hz, stereo") || !(Math.abs(duration-seconds)<0.15) ||
         !Number.isFinite(loud+peak))throw Error("format");
      return {duration,loud,peak};
    };
    const input=await measure("in.mp3",filters+",");
    if(Math.abs(input.loud-level)>1)throw Error("unexpected edition");
    const gain=Math.min(-15.5-input.loud,-2.5-input.peak);
    await run("in.mp3",["-af",filters+",volume="+gain.toFixed(2)+"dB","-ar","48000","-ac","2","-c:a","libmp3lame","-b:a","320k","full.mp3"]);
    const out=await measure("full.mp3");
    console.info("[Song review] output",id,out.duration,out.loud,out.peak);
    if(Math.abs(out.loud+15.5)>0.5 || out.peak > -1)throw Error("level");
    await run("full.mp3",["-map_metadata","-1","-t","29.95","-c:a","copy","sample.mp3"]);
    const full=await readFile(join(dir,"full.mp3"));
    const sample=await readFile(join(dir,"sample.mp3"));
    if(sample.length<1150000||sample.length>1210000)throw Error("sample");
    return {full,sample};
  } finally {await rm(dir,{recursive:true,force:true});}
}

export function songEditions(client:S3Client,bucket:string){
  const ready=new Map<string,Promise<{file:EditionFileInfo,sample:Buffer}>>();
  async function read(key:string,digest:string){
    const obj=await client.send(new GetObjectCommand({Bucket:bucket,Key:key}));
    const data=await obj.Body?.transformToByteArray();
    if(!data || hash(data)!==digest)throw Error("integrity");
    return Buffer.from(data);
  }
  async function prepare(id:string,source:FileInfo){
    const digest=source.object_key.split("/").pop()!;
    if(!Object.hasOwn(profile,id)||!/^([a-f0-9]{64})$/.test(digest)||source.object_key!=="ministry-shop/"+id+"/"+digest||source.content_type!=="audio/mpeg")throw Error("source");
    const root="song-editions/pt-v1/"+id+"/"+digest+"/";
    const Key=root+"full.mp3";
    const sampleKey=root+"sample.mp3";
    let head;
    try{head=await client.send(new HeadObjectCommand({Bucket:bucket,Key}));}
    catch(e:any){if(e.$metadata?.httpStatusCode!==404)throw e;}
    if(!head){
      const {full,sample}=await master(id,await read(source.object_key,digest));
      for(const [key,data] of [[sampleKey,sample],[Key,full]] as const)
        await client.send(new PutObjectCommand({Bucket:bucket,Key:key,Body:data,ContentType:"audio/mpeg",
          Metadata:{sha256:hash(data),sample:hash(sample)}}));
      head=await client.send(new HeadObjectCommand({Bucket:bucket,Key}));
      if(head.Metadata?.sha256!==hash(full)||head.ContentLength!==full.length)throw Error("upload");
      await read(Key,hash(full));
    }
    if(!head.Metadata?.sha256||!head.Metadata.sample||
       !/^[a-f0-9]{64}$/.test(head.Metadata.sha256)||!/^[a-f0-9]{64}$/.test(head.Metadata.sample)||!head.ContentLength)throw Error("metadata");
    const sample=await read(sampleKey,head.Metadata.sample);
    if(sample.length>1210000 || sample.length<1150000)throw Error("preview size");
    return {file:{...source,object_key:Key,size_bytes:String(head.ContentLength),digest:head.Metadata.sha256},sample};
  }
  return (id:string,source:FileInfo)=>{
    const key=id+":"+source.object_key;
    let job=ready.get(key);
    if(!job){
      job=prepare(id,source).catch(e=>{ready.delete(key);throw e;});
      ready.set(key,job);
    }
    return job;
  };
}
