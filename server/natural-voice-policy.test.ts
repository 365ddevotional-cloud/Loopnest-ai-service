import {test} from 'node:test';
import assert from 'node:assert/strict';
import {naturalPaidPeriod,naturalParts,naturalHash} from './natural-voice-policy';
import {NATURAL_VOICE_PLAN} from '../shared/natural-voice';
import {readFileSync} from 'node:fs';
const now=Date.now(),end=Math.floor(now/1000)+86400;
function subscription(){return {metadata:{app:NATURAL_VOICE_PLAN,uid:'reader'},status:'active',trial_end:null,items:{data:[{quantity:1,price:{unit_amount:499,currency:'usd',recurring:{interval:'month',interval_count:1}}}]},latest_invoice:{status:'paid',amount_paid:499,currency:'usd',lines:{data:[{period:{end}}]}}};}
test('natural-voice access requires this account’s paid $4.99 monthly subscription with no trial',()=>{
 assert.equal(naturalPaidPeriod(subscription(),'reader',now),end*1000);
 const cancelled={...subscription(),cancel_at_period_end:true};assert.equal(naturalPaidPeriod(cancelled,'reader',now),end*1000);
 for(const field of [{status:'trialing'},{trial_end:end},{status:'past_due'},{status:'canceled'},{latest_invoice:{status:'open',amount_paid:0,currency:'usd'}},{metadata:{app:NATURAL_VOICE_PLAN,uid:'another-reader'}}])assert.equal(naturalPaidPeriod({...subscription(),...field},'reader',now),null);
 assert.equal(naturalPaidPeriod(subscription(),'other',now),null);
 assert.equal(naturalPaidPeriod(subscription(),'reader',end*1000+1),null);
 const legacy=subscription();legacy.items.data[0].price.unit_amount=899;legacy.latest_invoice.amount_paid=899;assert.equal(naturalPaidPeriod(legacy,'reader',now),end*1000);legacy.latest_invoice.amount_paid=499;assert.equal(naturalPaidPeriod(legacy,'reader',now),null);
 const wrong=subscription();wrong.items.data[0].price.unit_amount=398;assert.equal(naturalPaidPeriod(wrong,'reader',now),null);
});
test('natural narration splits complete Unicode text into bounded reusable sections',()=>{
 for(const text of ['word '.repeat(2000),'中'.repeat(6000),'😀'.repeat(1500)]){
  const parts=naturalParts(text);assert.equal(parts.join('').replace(/\s/g,''),text.replace(/\s/g,''));assert.ok(parts.every(p=>p.length<=1800&&!/[\uD800-\uDBFF]$/.test(p)));
 }
 assert.equal(naturalHash('same script'),naturalHash('same script'));assert.notEqual(naturalHash('old edition'),naturalHash('new edition'));
});
test('the monthly plan has no paid synthesis fallback and retains a persistent free-allowance queue',()=>{
 const source=readFileSync(new URL('./natural-voice.ts',import.meta.url),'utf8');
 assert.ok(!source.includes('googleNarrator'));assert.ok(!source.includes('paidAudio'));assert.ok(!source.includes('SHOP_AUDIO_ENABLED'));
 assert.ok(source.includes("status='queued'"));assert.ok(source.includes('reserveGoogleRecording'));assert.ok(source.includes('GoogleNarrationError'));
});
