import { mkdtemp, rm, writeFile } from "node:fs/promises";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { execFile } from "node:child_process";
import { promisify } from "node:util";
import ffmpeg from "@ffmpeg-installer/ffmpeg";
const exec=promisify(execFile);
export async function measureSong(id:string,bytes:Buffer){
  const dir=await mkdtemp(join(tmpdir(),"song-check-"));
  try {
    await writeFile(join(dir,"in.mp3"),bytes,{mode:0o600});
    const {stderr}=await exec(ffmpeg.path,["-nostdin","-hide_banner","-nostats","-protocol_whitelist","file","-f","mp3","-i","in.mp3","-map","0:a:0","-vn","-threads","1","-filter_threads","1","-af","ebur128=peak=true:framelog=verbose","-f","null","-"],{cwd:dir,timeout:90000,maxBuffer:1000000});
    console.info("[Song review]",id,stderr.match(/Duration: ([\d:.]+)/)?.[1],stderr.match(/Audio: mp3[^,\n]*, (\d+ Hz, [^,\n]+, [^,\n]+, \d+ kb\/s)/)?.[1],stderr.match(/I:\s*([-\d.]+) LUFS/)?.[1],stderr.match(/LRA:\s*([\d.]+) LU/)?.[1],stderr.match(/Peak:\s*([-\d.]+)/)?.[1]);
  } finally {await rm(dir,{recursive:true,force:true});}
}