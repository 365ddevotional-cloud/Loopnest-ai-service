import {test} from 'node:test';import assert from 'node:assert/strict';
import {createNaturalRecordingCache} from './natural-voice-cache';
function fixture(){
 const rows=new Map<string,any>();let generated=0,saved=0,reservation='reserved',enabled=true;
 const store={read:async(id:string)=>rows.get(id),claim:async(id:string)=>{if(rows.has(id))return false;rows.set(id,{status:'generating'});return true;},releaseBusy:async(id:string)=>{rows.delete(id);},unclaim:async(id:string)=>{rows.delete(id);},ready:async(id:string,key:string)=>{rows.set(id,{status:'ready',object_key:key});},failed:async(id:string)=>{rows.set(id,{status:'failed'});},reserve:async()=>reservation,save:async()=>{saved++;},sign:async(key:string)=>'signed:'+key};
 const cache=createNaturalRecordingCache(store,async()=>{generated++;return Buffer.from('wave bytes');},'model',()=>enabled);
 return {cache,rows,get generated(){return generated;},get saved(){return saved;},reserve(value:string){reservation=value;},disable(){enabled=false;}};
}
test('one saved section is reused across listeners, previews, books and sessions',async()=>{
 const f=fixture();const first=await f.cache('Jesus is our Advocate.');const next=await f.cache('Jesus  is our Advocate.');assert.equal(first.url,next.url);assert.equal(f.generated,1);assert.equal(f.saved,1);
 f.disable();assert.equal((await f.cache('Jesus is our Advocate.')).url,first.url);assert.equal(f.generated,1);
});
test('concurrent listeners cannot synthesize the same section twice',async()=>{
 const f=fixture();const results=await Promise.all(Array.from({length:8},()=>f.cache('The same requested passage.')));assert.equal(f.generated,1);assert.equal(f.saved,1);assert.ok(results.some(r=>r.url));assert.ok(results.some(r=>r.pending));
});
test('voice allowance exhaustion makes no generation request and leaves a section retryable',async()=>{
 const f=fixture();f.reserve('capacity');await assert.rejects(f.cache('A fresh chapter.'),(e:any)=>e.status===429);assert.equal(f.generated,0);assert.equal(f.rows.size,0);
 f.reserve('reserved');assert.ok((await f.cache('A fresh chapter.')).url);assert.equal(f.generated,1);
});
test('an ambiguous prior generation is never automatically billed again',async()=>{
 const f=fixture();f.reserve('claimed');await assert.rejects(f.cache('An uncertain recording.'),(e:any)=>e.status===409);await assert.rejects(f.cache('An uncertain recording.'),(e:any)=>e.status===409);assert.equal(f.generated,0);
});

test('queued recordings explain the allowance instead of polling indefinitely',async()=>{
 const f=fixture();await f.cache('A queued section');
 const first=Array.from(f.rows.keys())[0];f.rows.set(first,{status:'queued'});
 assert.deepEqual(await f.cache('A queued section'),{pending:true,queued:true});
 assert.equal(f.generated,1);
});

test('a temporary ledger conflict retries without consuming the voice allowance',async()=>{
 const f=fixture();f.reserve('busy');assert.deepEqual(await f.cache('Temporary contention'),{pending:true});
 assert.equal(f.generated,0);f.reserve('reserved');assert.ok((await f.cache('Temporary contention')).url);assert.equal(f.generated,1);
});
