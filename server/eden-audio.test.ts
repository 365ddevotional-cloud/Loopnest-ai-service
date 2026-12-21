import {test} from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {completeEdition,plan,progress,edenId,edenSha} from './eden-audio';
import {createNaturalRecordingCache} from './natural-voice-cache';
import {DEVOTIONAL_GOOGLE_MODEL} from './devotional-google-voice';
const m=JSON.parse(readFileSync(new URL('./book-revisions/before-eden-advocate.json',import.meta.url),'utf8'));
const b=completeEdition({product_id:edenId,asset_sha256:edenSha,paragraphs:m.paragraphs as {text:string;id:string;heading?:boolean}[]});
test('corrected edition adds contents and both indexes without invalidating saved positions',()=>{
 assert.equal(m.sha256,edenSha);assert.equal(b.paragraphs.length,1910);assert.equal(completeEdition(b),b);
 assert.deepEqual(b.paragraphs.filter(p=>!p.id.startsWith('eden-')),m.paragraphs);
 assert.equal(new Set(b.paragraphs.map(p=>p.id)).size,1910);
 assert.ok(b.paragraphs.at(-1)?.text.includes('worship, page 106'));
});
test('all chapters and end matter must have saved recordings with matching live keys',async()=>{
 const {entries,unique}=plan(b.paragraphs);assert.equal(unique.length,1861);
 const rows=unique.map(e=>({id:e.id,status:'ready',object_key:'saved'}));
 const ids=new Set(rows.map(r=>r.id));
 const cache=createNaturalRecordingCache({read:async(id:string)=>ids.has(id)?{status:'ready',object_key:'saved'}:undefined,sign:async()=> 'signed'} as any,async()=>{throw Error()},DEVOTIONAL_GOOGLE_MODEL+':mp3-64k-v1',()=>false);
 for(const p of b.paragraphs)assert.equal((await cache(p.text)).url,'signed');
 assert.equal(progress(b.paragraphs,rows).allSaved,true);
 assert.equal(progress(b.paragraphs,rows.slice(0,-1)).allSaved,false);
 const miss=entries.find(e=>e.chapter===9)!;
 assert.equal(progress(b.paragraphs,rows.filter(r=>r.id!==miss.id)).completeChapters,30);
});

import {nextEden} from './eden-audio';
test('background batch resumes with unclaimed chapter text, respects remaining allowance and stops at completion',()=>{
 const parts=b.paragraphs;
 const first=nextEden(parts,new Set(),1800)!;
 assert.equal(first.chapter,1);
 assert.equal(nextEden(parts,new Set(),first.script.length-1),undefined);
 assert.notEqual(nextEden(parts,new Set([first.id]),1800)?.id,first.id);
 assert.equal(nextEden(parts,new Set(plan(parts).unique.map(e=>e.id)),1800),undefined);
 assert.equal(nextEden(parts.slice(1),new Set(),1800),undefined);
});
