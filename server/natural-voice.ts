import {edenId,edenSha,completeEdition,plan,progress,nextEden} from './eden-audio';
import type {Express,Request} from 'express';
import type Stripe from 'stripe';
import {GetObjectCommand,type S3Client} from '@aws-sdk/client-s3';
import {sql} from 'drizzle-orm';
import {z} from 'zod';
import {db,pool} from './db';
import {getShopProduct,getShopCatalog} from './ministry-shop-catalog';
import {createNaturalBilling,naturalFail,type NaturalIdentity} from './natural-voice-billing';
import {naturalHash,naturalParts} from './natural-voice-policy';
import {createNaturalRecordingCache,type NaturalCacheStore} from './natural-voice-cache';
import {privateRecordingStore} from './devotional-recordings';
import {createGoogleDevotionalNarrator,googleVoiceConfig,reserveGoogleRecording,DEVOTIONAL_GOOGLE_MODEL,GoogleNarrationError} from './devotional-google-voice';
import type {ReaderParagraph} from '../shared/shop-audiobook';
import {musicCountryFromRequest} from './music-location';
import {compactNarration} from './natural-voice-encoding';
import legacyPreviews from '../client/src/data/ministry-shop-book-previews.json';

type Book={id:string;product_id:string;asset_sha256:string;title:string;paragraphs:ReaderParagraph[]};
export function registerNaturalVoice(app:Express,options:{stripe:Stripe|null;viewer:(req:Request)=>Promise<NaturalIdentity>;r2:S3Client|null;bucket?:string;verifyPackages:()=>Promise<void>}){
 const {r2,bucket}=options;const recordings=privateRecordingStore();
 const freeConfigured=()=>!!r2&&!!bucket&&!!recordings?.generationLedger&&!!googleVoiceConfig();
 let webhookReady=process.env.NODE_ENV!=='production';
 let voiceReady=process.env.NODE_ENV!=='production';
 const configured=()=>webhookReady&&voiceReady&&freeConfigured();
 const billing=createNaturalBilling(options.stripe,options.viewer,configured,options.verifyPackages);billing.register(app);
 const narrator=createGoogleDevotionalNarrator();
 const synthesize=async(text:string)=>{try{return await compactNarration(await narrator(text));}catch(e){if(e instanceof GoogleNarrationError&&e.reason==='http'&&e.detail==='429')throw Object.assign(new Error('The free voice allowance is exhausted. This section is queued for the next allowance reset.'),{status:429});throw e;}};
 const makeParagraphs=(text:string)=>naturalParts(text).map((text,index)=>({id:'p'+index+'_'+naturalHash(text).slice(0,12),text}));
 const readingBooks=new Map<string,Promise<Book>>();
 async function book(productId:string,req:Request):Promise<Book>{
  const country=musicCountryFromRequest(req);
  if(productId==='1bba40cc97204b8aa57361330939018b'&&(!country||country==='GB'))naturalFail(403,'Choose the edition available in your country.');
  if(productId==='536bc4bfe47844c987ddf092ac569032'&&country!=='US')naturalFail(403,'This edition is available in the United States.');
  if(readingBooks.has(productId))return readingBooks.get(productId)!;
  if(readingBooks.size>=2)naturalFail(429,'Other books are being prepared. Please try again shortly.');
  const work=(async()=>{
   const item=await getShopProduct(productId);if(item?.kind!=='Book')naturalFail(404,'Choose an available book.');
   const {rows:assets}=await pool.query('SELECT object_key,content_type,size_bytes FROM ministry_shop_assets WHERE product_id=$1',[productId]);
   if(assets.length!==1||assets[0].content_type!=='application/pdf'||!r2||!bucket)naturalFail(409,'This book is not available in the reader yet.');
   const asset=assets[0],sha=asset.object_key.split('/').pop();
   const {rows}=await pool.query('SELECT * FROM natural_voice_books WHERE product_id=$1 AND asset_sha256=$2',[productId,sha]);if(rows[0])return completeEdition(rows[0] as Book);
   // Reviewed manuscripts already match their original PDF byte hash.
   const drafts=await pool.query('SELECT paragraphs FROM ministry_shop_reader_editions WHERE product_id=$1 AND asset_sha256=$2 AND reviewed=true ORDER BY created_at DESC LIMIT 1',[productId,sha]);
   let paragraphs:ReaderParagraph[]=drafts.rows[0]?.paragraphs;
   if(!paragraphs){
    if(Number(asset.size_bytes)>64*1024*1024)naturalFail(409,'This large book needs reader preparation before listening.');
    const object=await r2.send(new GetObjectCommand({Bucket:bucket,Key:asset.object_key}));
    if(!object.Body||object.ContentLength!==Number(asset.size_bytes))naturalFail(503,'Book storage is unavailable.');
    const bytes=await object.Body.transformToByteArray();if(naturalHash(Buffer.from(bytes))!==sha)naturalFail(503,'The book file could not be verified.');
    const {getDocumentProxy}=await import('unpdf');
    const pdf=await getDocumentProxy(new Uint8Array(bytes));
    try{
     if(pdf.numPages>2000)naturalFail(409,'This book needs reader preparation.');
     paragraphs=[];
     // Bound memory by extracting one page at a time; never execute embedded PDF scripts.
     for(let page=1;page<=pdf.numPages;page++){
      const content=await (await pdf.getPage(page)).getTextContent();
      const text=content.items.map(item=>'str' in item?item.str+(item.hasEOL?'\n':' '):'').join('');
      for(const part of naturalParts(text))paragraphs.push({id:'p'+paragraphs.length+'_'+naturalHash(part).slice(0,12),text:part,page});
      if(paragraphs.length>5000||paragraphs.reduce((n,p)=>n+p.text.length,0)>1000000)naturalFail(409,'This book needs reader preparation.');
     }
    }finally{await pdf.destroy();}
    if(paragraphs.reduce((n,p)=>n+p.text.length,0)<100)naturalFail(409,'This scanned book needs a readable text edition before listening.');
   }
   paragraphs=paragraphs.flatMap(p=>naturalParts(p.text).map((text,i)=>({...p,id:p.id+'_'+i,text})));
   const id=naturalHash(JSON.stringify([productId,sha,paragraphs]));
   await pool.query('INSERT INTO natural_voice_books(id,product_id,asset_sha256,title,paragraphs) VALUES($1,$2,$3,$4,$5::jsonb) ON CONFLICT(product_id,asset_sha256) DO NOTHING',[id,productId,sha,item!.title,JSON.stringify(paragraphs)]);
   return {id,product_id:productId,asset_sha256:sha,title:item!.title,paragraphs};
  })();readingBooks.set(productId,work);try{return await work;}finally{readingBooks.delete(productId);}
 }
 async function preview(productId:string){
  const item=await getShopProduct(productId);if(item?.kind!=='Book')naturalFail(404,'Preview unavailable.');
  const legacy=(legacyPreviews as Record<string,any>)[productId];
  const text=item!.previewText?.trim()?[item!.previewTitle,item!.previewText,item!.previewEnding].filter(Boolean).join('\n\n'):legacy?[legacy.section,legacy.quote,legacy.excerpt,legacy.exercise].filter(Boolean).join('\n\n'):'';
  if(!text)naturalFail(404,'A sample has not been prepared for this book.');
  return {id:'sample-'+productId,productId,title:item!.title,paragraphs:makeParagraphs(text),audioOwned:true,voice:'Sola · Natural · English'};
 }
 const recordingStore:NaturalCacheStore={
 read:async id=>(await pool.query('SELECT * FROM natural_voice_recordings WHERE id=$1',[id])).rows[0],
 claim:async(id,characters,script)=>(await pool.query("INSERT INTO natural_voice_recordings(id,status,characters,script) VALUES($1,'generating',$2,$3) ON CONFLICT DO NOTHING RETURNING id",[id,characters,script])).rows.length>0,
 releaseBusy:async id=>{await pool.query("DELETE FROM natural_voice_recordings WHERE id=$1 AND status='generating'",[id]);},
 unclaim:async id=>{await pool.query("UPDATE natural_voice_recordings SET status='queued',retry_at=((date_trunc('day',now() AT TIME ZONE 'UTC')+interval '1 day 9 hours') AT TIME ZONE 'UTC') WHERE id=$1 AND status='generating'",[id]);},
 ready:async(id,key)=>{await pool.query("UPDATE natural_voice_recordings SET status='ready',object_key=$2 WHERE id=$1",[id,key]);},
 failed:async id=>{await pool.query("UPDATE natural_voice_recordings SET status='failed' WHERE id=$1",[id]);},
 reserve:async(id:string,characters:number)=>{const day=new Date().toISOString().slice(0,10);return reserveGoogleRecording(recordings!.generationLedger!,id+':'+day,characters,googleVoiceConfig()!.cap,day);},
 save:async(key:string,bytes:Buffer)=>recordings!.saveAudio(key,bytes,'mp3'),
 sign:async key=>{if(!recordings)naturalFail(503,'Audio storage is unavailable.');return recordings!.signAudio(key);},
 };
 const freeAudio=createNaturalRecordingCache(recordingStore,synthesize,DEVOTIONAL_GOOGLE_MODEL+':mp3-64k-v1',freeConfigured,'Sola','mp3');
 async function audio(text:string){const result=await freeAudio(text);if(result.url)voiceReady=true;return {...result,voice:'Sola · Natural · English'};}
 let batchState='waiting for worker';
 let cachedCoverage:ReturnType<typeof progress>|undefined,checked=0;
 app.get('/api/natural-voice/before-eden/coverage',billing.wrap(async(req:Request,res:any)=>{
  if(cachedCoverage&&Date.now()-checked<60000)return res.json({...cachedCoverage,batchState});
  const b=await book(edenId,req);
  if(b.asset_sha256!==edenSha||b.paragraphs.length!==1910)naturalFail(409,'Edition changed.');
  const ids=plan(b.paragraphs).unique.map(e=>e.id);
  const {rows}=await pool.query('SELECT id,status,object_key FROM natural_voice_recordings WHERE id=ANY($1::text[])',[ids]);
  cachedCoverage=progress(b.paragraphs,rows);checked=Date.now();res.json({...cachedCoverage,batchState});
 }));
 app.get('/api/natural-voice/library',billing.wrap(async(_req:Request,res:any)=>{
  res.json((await getShopCatalog()).filter(item=>item.kind==='Book'&&!item.replacedBy).map(item=>({id:item.id,title:item.title,author:item.author,artworkUrl:item.artworkUrl})));
 }));
 app.get('/api/natural-voice/books/:productId',billing.wrap(async(req:Request,res:any)=>{
  const access=await billing.requireAccess(req);const b=await book(String(req.params.productId),req);
  const position=await pool.query('SELECT paragraph_id AS "paragraphId",seconds,speed FROM natural_voice_positions WHERE firebase_uid=$1 AND book_id=$2',[access.user.uid,b.id]);
  res.json({...b,productId:b.product_id,audioOwned:true,voice:'Sola · Natural · English',position:position.rows[0]});
 }));
 app.put('/api/natural-voice/books/:productId/position',billing.wrap(async(req:Request,res:any)=>{
  const access=await billing.requireAccess(req);const b=await book(String(req.params.productId),req);
  const data=z.object({paragraphId:z.string(),seconds:z.number().finite().min(0).max(86400),speed:z.number().min(.5).max(2)}).strict().parse(req.body);
  if(!b.paragraphs.some(p=>p.id===data.paragraphId))naturalFail(400,'Choose a section in this book.');
  await pool.query('INSERT INTO natural_voice_positions(firebase_uid,book_id,paragraph_id,seconds,speed) VALUES($1,$2,$3,$4,$5) ON CONFLICT(firebase_uid,book_id) DO UPDATE SET paragraph_id=excluded.paragraph_id,seconds=excluded.seconds,speed=excluded.speed,updated_at=now()',[access.user.uid,b.id,data.paragraphId,data.seconds,data.speed]);res.json({saved:true});
 }));
 app.post('/api/natural-voice/books/:productId/audio',billing.wrap(async(req:Request,res:any)=>{
  await billing.requireAccess(req);const b=await book(String(req.params.productId),req);
  const p=b.paragraphs.find(p=>p.id===req.body?.paragraphId);if(!p)naturalFail(400,'Choose a section in this book.');
  const result=await audio(p!.text);res.status(result.pending?202:200).json(result);
 }));
 app.get('/api/natural-voice/previews/:productId',billing.wrap(async(req:Request,res:any)=>{await billing.requireAccess(req);res.json(await preview(String(req.params.productId)));}));
 app.post('/api/natural-voice/previews/:productId/audio',billing.wrap(async(req:Request,res:any)=>{
  await billing.requireAccess(req);const sample=await preview(String(req.params.productId));const p=sample.paragraphs.find(p=>p.id===req.body?.paragraphId);if(!p)naturalFail(400,'Choose a preview section.');
  const result=await audio(p!.text);res.status(result.pending?202:200).json(result);
 }));
 async function prepareBilling(){
  if(process.env.NODE_ENV!=='production')return;
  if(!options.stripe)return;
  const id='we_1UZp78E6cL8k2huLQvOyBRtY';
  const endpoint=await options.stripe.webhookEndpoints.retrieve(id);
  if(endpoint.url!=='https://365dailydevotional.com/api/ministry-shop/webhook'||endpoint.status!=='enabled')throw Error('Shop payment notifications unavailable');
  const required=['invoice.paid','invoice.payment_failed','customer.subscription.created','customer.subscription.updated','customer.subscription.deleted','customer.subscription.paused','customer.subscription.resumed','radar.early_fraud_warning.created'] as const;
  if(!endpoint.enabled_events.includes('*')&&required.some(event=>!endpoint.enabled_events.includes(event)))await options.stripe.webhookEndpoints.update(id,{enabled_events:[...new Set([...endpoint.enabled_events,...required])] as Stripe.WebhookEndpointUpdateParams.EnabledEvent[]});
  webhookReady=true;
  // One short sentence from the approved new chapter verifies real synthesis,
  // storage and playback links before accepting any subscriptions. It is cached
  // once and remains behind subscriber/owner access, never a free trial.
  try{await audio('Perhaps the question has changed while you have been reading.');}
  catch{console.error('[Natural Voice] Enrollment waits for the free-allowance voice check. Saved recordings are retained.');}
  let busy=false,backgroundAfter=0;
  batchState=freeConfigured()?'scheduled on free allowance':'disabled';
  const worker=setInterval(async()=>{
   if(busy||!freeConfigured())return;busy=true;
   try{
    const config=googleVoiceConfig()!,day=new Date().toISOString().slice(0,10),ledger=await recordings!.generationLedger!.readLedger();
    const remaining=config.cap-(ledger?.ledger.days[day]??0);if(remaining<1)return;
    const next=await pool.query("DELETE FROM natural_voice_recordings WHERE id=(SELECT id FROM natural_voice_recordings WHERE status='queued' AND retry_at<=now() AND characters<=$1 ORDER BY created_at LIMIT 1) AND status='queued' RETURNING script",[remaining]);
    if(next.rows[0]){batchState='serving queued requests';await audio(next.rows[0].script);return;}
    if(Date.now()<backgroundAfter)return;
    const held=await pool.query("SELECT 1 FROM natural_voice_recordings WHERE status='queued' LIMIT 1");
    if(held.rowCount){batchState='waiting for queued requests or allowance reset';backgroundAfter=Date.now()+300000;return;}
    const edition=await pool.query("SELECT b.product_id,b.asset_sha256,b.paragraphs FROM natural_voice_books b JOIN ministry_shop_assets a ON a.product_id=b.product_id AND right(a.object_key,65)='/'||b.asset_sha256 WHERE b.product_id=$1 AND b.asset_sha256=$2",[edenId,edenSha]);
    backgroundAfter=Date.now()+3600000;
    if(edition.rows.length!==1){batchState='edition check required';return;}
    const parts=completeEdition(edition.rows[0] as Book).paragraphs;
    const ids=plan(parts).unique.map(x=>x.id);
    const current=await pool.query("SELECT id,status,object_key FROM natural_voice_recordings WHERE id=ANY($1::text[])",[ids]);
    const item=nextEden(parts,new Set<string>(current.rows.map(r=>r.id)),remaining);
    if(!item){batchState=progress(parts,current.rows).allSaved?'complete':'waiting for capacity or recording review';return;}
    // Space out requests for listeners, then use spare free capacity before Pacific midnight.
    const now=new Date();
    batchState='preparing free narration';
    try{
     const result=await audio(item.script);
     if(result.url){checked=0;batchState='saved section';backgroundAfter=Date.now()+(now.getUTCHours()===6?120000:10800000);}
     else batchState='waiting for recording';
    }catch(error:any){batchState=error?.status===429?'waiting for free allowance reset':'recording review required';backgroundAfter=Date.now()+86400000;}
   }catch{ /* Failed or ambiguous generations stay claimed for repair. */ }finally{busy=false;}
  },60000);worker.unref();
 }
 return {handleEvent:billing.handleEvent,prepareBilling,reconcile:billing.reconcile};
}


