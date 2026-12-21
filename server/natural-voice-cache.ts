import {naturalHash} from './natural-voice-policy';
type Row={status:string;object_key?:string|null};
export type NaturalCacheStore={read(id:string):Promise<Row|undefined>;claim(id:string,characters:number,script:string):Promise<boolean>;releaseBusy?(id:string):Promise<void>;unclaim(id:string):Promise<void>;ready(id:string,key:string):Promise<void>;failed(id:string):Promise<void>;reserve(id:string,characters:number,utf8Bytes:number):Promise<string>;save(key:string,bytes:Buffer):Promise<void>;sign(key:string):Promise<string>};
const fail=(status:number,message:string)=>Object.assign(new Error(message),{status});
export function createNaturalRecordingCache(store:NaturalCacheStore,synthesize:(text:string)=>Promise<Buffer>,model:string,canGenerate:()=>boolean,voice='Sola',format='wav'){
 let generating=0;
 return async(text:string):Promise<{url?:string;pending?:boolean;queued?:boolean}>=>{
  const script=text.replace(/\s+/g,' ').trim();
  if(!script||script.length>1800)throw fail(400,'Choose a valid book section.');
  const id=naturalHash(JSON.stringify([model,voice,'en',script]));
  const row=await store.read(id);
  if(row?.status==='ready'&&row.object_key)return {url:await store.sign(row.object_key)};
  if(row?.status==='failed')throw fail(409,'This recording needs a repair. Please choose another section for now.');
  if(row?.status==='queued')return {pending:true,queued:true};
  if(row||generating>=2)return {pending:true};
  if(!canGenerate())throw Object.assign(fail(503,'New natural narration is temporarily unavailable. Saved recordings remain available.'),{providerUnavailable:true});
  if(!await store.claim(id,script.length,script))return {pending:true};
  generating++;
  try{
   const reservation=await store.reserve(id,script.length,Buffer.byteLength(script,'utf8'));
   if(reservation==='busy'&&store.releaseBusy){
    // No free allowance was claimed. A competing ledger writer is temporary.
    await store.releaseBusy(id);return {pending:true};
   }
   if(['capacity','busy'].includes(reservation)){
    throw fail(429,'New narration is queued until the voice allowance resets. Your saved recordings and reading access remain available.');
   }
   if(reservation!=='reserved')throw fail(409,'This recording needs a repair before it can be generated again.');
   const bytes=await synthesize(script),key=`natural-voice/${voice.toLowerCase()}/en/${id}.${format}`;
   await store.save(key,bytes);await store.ready(id,key);
   return {url:await store.sign(key)};
  }catch(e:any){if(e.status===429)await store.unclaim(id);else await store.failed(id);throw e;}finally{generating--;}
 };
}
