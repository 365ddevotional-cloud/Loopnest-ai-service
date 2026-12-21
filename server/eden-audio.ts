import supplement from './eden-supplement.json';
import {naturalHash} from './natural-voice-policy';
import type {ReaderParagraph} from '../shared/shop-audiobook';
import {DEVOTIONAL_GOOGLE_MODEL} from './devotional-google-voice';
export const edenId='676c25eeca3c4de3ab5417f64d6947b6',edenSha='a07995e7212d3547d5145548f7195e5717017db500afb21af32da70ef2aed47e';
export function completeEdition<T extends {product_id:string;asset_sha256:string;paragraphs:ReaderParagraph[]}>(b:T):T{
 if(b.product_id!==edenId||b.asset_sha256!==edenSha||b.paragraphs.length!==1875)return b;
 return {...b,paragraphs:[...b.paragraphs.slice(0,4),...supplement.pre,...b.paragraphs.slice(4),...supplement.post]};
}
export function plan(parts:ReaderParagraph[]){
 let chapter=0;
 const entries=parts.map(p=>{
  if(p.heading&&/^Chapter \d+ —/.test(p.text))chapter=Number(p.text.split(' ')[1]);
  if(p.heading&&p.text==='A Study Guide for Reading Together')chapter=0;
  const script=p.text.replace(/\s+/g,' ').trim();
  const id=naturalHash(JSON.stringify([DEVOTIONAL_GOOGLE_MODEL+':mp3-64k-v1','Sola','en',script]));
  return {id,script,chapter};
 });
 const unique=[...new Map(entries.map(e=>[e.id,e])).values()];
 return {entries,unique};
}
export function progress(parts:ReaderParagraph[],rows:{id:string;status:string;object_key?:string}[]){
 const {entries,unique}=plan(parts);
 const available=new Set(rows.filter(r=>r.status==='ready'&&r.object_key).map(r=>r.id));
 const ready=entries.filter(e=>available.has(e.id)).length;
 const chapters=Array.from({length:31},(_,i)=>entries.filter(e=>e.chapter===i+1));
 const complete=chapters.filter(c=>c.length&&c.every(e=>available.has(e.id))).length;
 return {title:'Before Eden',voice:'Shola',pages:293,sections:entries.length,savedSections:ready,uniqueRecordings:unique.length,
 savedRecordings:unique.filter(e=>available.has(e.id)).length,chapters:31,completeChapters:complete,
 allSaved:complete===31&&ready===entries.length};
}

export function nextEden(parts:ReaderParagraph[],claimed:Set<string>,remaining:number){
 if(parts.length!==1910)return;
 const {entries,unique}=plan(parts);
 if(unique.length!==1861||new Set(entries.filter(x=>x.chapter).map(x=>x.chapter)).size!==31)return;
 const item=entries.find(x=>x.chapter&&!claimed.has(x.id))??unique.find(x=>!claimed.has(x.id));
 if(item&&item.script.length>0&&item.script.length<=Math.min(1800,remaining))return item;
}
