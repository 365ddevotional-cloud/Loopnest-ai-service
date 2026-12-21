import {execFile} from 'node:child_process';
import {promisify} from 'node:util';
import {mkdtemp,writeFile,readFile,rm} from 'node:fs/promises';
import {tmpdir} from 'node:os';
import path from 'node:path';
import ffmpeg from '@ffmpeg-installer/ffmpeg';
const run=promisify(execFile);
// Compact cached MP3s keep mobile listening and private storage affordable.
export async function compactNarration(wave:Buffer){
 const directory=await mkdtemp(path.join(tmpdir(),'natural-voice-'));
 try{
  const input=path.join(directory,'voice.wav'),output=path.join(directory,'voice.mp3');await writeFile(input,wave);
  await run(ffmpeg.path,['-nostdin','-hide_banner','-loglevel','error','-i',input,'-ac','1','-ar','24000','-codec:a','libmp3lame','-b:a','64k',output],{timeout:30000,maxBuffer:1024*1024});
  const bytes=await readFile(output);
  if(bytes.length<100||bytes.length>10*1024*1024||!(bytes.subarray(0,3).toString()==='ID3'||bytes[0]===255))throw Error('Invalid compact narration');
  return bytes;
 }finally{await rm(directory,{recursive:true,force:true});}
}
