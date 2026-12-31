import {test,mock} from 'node:test';import assert from 'node:assert/strict';import express from 'express';import request from 'supertest';import {NATURAL_VOICE_PLAN} from '../shared/natural-voice';
process.env.DATABASE_URL='postgres://fixture:fixture@localhost/unused';process.env.NODE_ENV='test';
const {pool}=await import('./db');const {createNaturalBilling}=await import('./natural-voice-billing');
test('isolated monthly checkout: no trial, no duplicate subscriptions, paid access, cancellation, failed renewals and refunds',async()=>{
 const members=new Map<string,any>(),sessions=new Map<string,any>(),subs=new Map<string,any>(),risks=new Set<string>();let created=0;
 const query=async(sql:string,p:any[]=[])=>{
  if(/^(BEGIN|COMMIT|ROLLBACK)|pg_advisory/.test(sql))return {rows:[]};
  if(sql.startsWith('SELECT * FROM natural_voice_memberships'))return {rows:members.has(p[0])?[members.get(p[0])]:[]};
  if(sql.startsWith('SELECT customer_id FROM natural_voice_risks'))return {rows:risks.has(p[0])?[{customer_id:p[0]}]:[]};
  if(sql.startsWith('INSERT INTO natural_voice_risks')){risks.add(p[0]);return {rows:[]};}
  if(sql.startsWith('SELECT checkout_session_id'))return {rows:members.has(p[0])?[members.get(p[0])]:[]};
  if(sql.startsWith('SELECT subscription_id'))return {rows:members.has(p[0])?[members.get(p[0])]:[]};
  if(sql.startsWith('INSERT INTO natural_voice_memberships')){members.set(p[0],{firebase_uid:p[0],checkout_session_id:p[1],revoked:false});return {rows:[]};}
  if(sql.startsWith('UPDATE natural_voice_memberships SET subscription_id')){Object.assign(members.get(p[0]),{subscription_id:p[1],customer_id:p[2]});return {rows:[]};}
  if(sql.startsWith('UPDATE natural_voice_memberships SET revoked')){for(const m of members.values())if(m.customer_id===p[0])m.revoked=true;return {rows:[]};}
  if(sql.startsWith('SELECT firebase_uid'))return {rows:[...members.values()].filter(m=>m.checkout_session_id===p[0]||m.subscription_id===p[1]||m.customer_id===p[2])};
  throw Error('Unexpected isolated membership query: '+sql);
 };
 const qm=mock.method(pool,'query',query as any),cm=mock.method(pool,'connect',async()=>({query,release(){}}) as any);
 const stripe:any={checkout:{sessions:{retrieve:async(id:string)=>sessions.get(id),expire:async(id:string)=>{sessions.get(id).status='expired';},create:async(data:any)=>{
  assert.equal(data.mode,'subscription');assert.equal(data.line_items[0].price_data.unit_amount,499);assert.equal(data.line_items[0].price_data.currency,'usd');assert.equal(data.line_items[0].price_data.recurring.interval,'month');
  assert.equal(data.subscription_data.trial_period_days,undefined);assert.equal(data.subscription_data.trial_end,undefined);
  const id='cs_test_natural'+(++created),session={...data,id,status:'open',amount_total:499,currency:'usd',url:'https://checkout.stripe.com/isolated-natural',subscription:null};sessions.set(id,session);return session;
 }}},subscriptions:{retrieve:async(id:string)=>subs.get(id),update:async(id:string,changes:any)=>Object.assign(subs.get(id),changes)}};
 const viewer=async(req:any)=>{const uid=req.get('authorization')?.replace('Bearer ','');if(!uid)throw Object.assign(Error('Sign in.'),{status:401});return {uid,email:uid==='owner1'?'365ddevotional@gmail.com':uid==='owner2'?'smefas37@gmail.com':uid+'@example.invalid',email_verified:uid!=='unverified'};};
 const billing=createNaturalBilling(stripe,viewer,()=>true),app=express();app.use(express.json());billing.register(app);
 app.get('/private',billing.wrap(async(req:any,res:any)=>{const access=await billing.requireAccess(req);res.json({uid:access.user.uid});}));
 const get=(path:string,uid='reader')=>request(app).get(path).set('authorization','Bearer '+uid);
 const checkout=(body:any={acceptedMonthlyPrice:true},uid='reader')=>request(app).post('/api/natural-voice/checkout').set('authorization','Bearer '+uid).send(body);
 try{
  assert.equal((await get('/api/natural-voice/status')).body.monthlyCents,499);assert.equal((await get('/private')).status,402);assert.equal((await get('/private','owner1')).status,200);assert.equal((await get('/private','owner2')).status,200);assert.equal((await get('/private','unverified')).status,403);
  assert.equal((await checkout({acceptedMonthlyPrice:false})).status,400);assert.equal((await checkout(undefined,'unverified')).status,403);assert.equal((await checkout(undefined,'owner1')).status,409);
  assert.equal((await checkout()).status,200);assert.equal((await checkout()).status,200);assert.equal(created,1);const stale=sessions.get(members.get('reader').checkout_session_id);stale.amount_total=899;assert.equal((await checkout()).status,200);assert.equal(stale.status,'expired');assert.equal(created,2);assert.equal((await get('/private')).status,402,'checkout creation is not payment');
  const session=sessions.get(members.get('reader').checkout_session_id);Object.assign(session,{status:'complete',subscription:'sub_fixture'});
  const end=Math.floor(Date.now()/1000)+86400;
  const sub={id:'sub_fixture',customer:'cus_fixture',metadata:{app:NATURAL_VOICE_PLAN,uid:'reader'},status:'active',trial_end:null,cancel_at_period_end:false,items:{data:[{quantity:1,price:{unit_amount:499,currency:'usd',recurring:{interval:'month',interval_count:1}}}]},latest_invoice:{status:'paid',amount_paid:499,currency:'usd',lines:{data:[{period:{end}}]}}};subs.set(sub.id,sub);
  assert.equal((await get('/private')).status,200);assert.equal((await get('/private','other-reader')).status,402);assert.equal((await checkout()).status,409,'an active membership cannot be bought twice');
  assert.equal((await request(app).post('/api/natural-voice/cancel').set('authorization','Bearer reader').send({})).status,200);assert.equal(sub.cancel_at_period_end,true);assert.equal((await get('/private')).status,200,'cancelled renewal retains the paid period');
  sub.status='past_due';assert.equal((await get('/private')).status,402,'failed renewal does not grant access');sub.status='active';
  await billing.handleEvent({type:'charge.refunded',data:{object:{customer:'cus_fixture'}}} as any);assert.equal((await get('/private')).status,402,'refund revokes access even if Stripe status is active');
  await billing.handleEvent({type:'invoice.paid',data:{object:{id:'in_fixture',customer:'cus_fixture',parent:{subscription_details:{subscription:sub.id}}}}} as any);assert.equal((await get('/private')).status,402,'a replay does not undo revocation');
 }finally{qm.mock.restore();cm.mock.restore();await pool.end();}
});
