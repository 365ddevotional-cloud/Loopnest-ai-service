import type Stripe from 'stripe';
import type {Express,Request} from 'express';
import {pool} from './db';
import {getDownloadAccess} from './download-access';
import {isAndroidReaderRequest} from './android-reader';
import {NATURAL_VOICE_MONTHLY_CENTS,NATURAL_VOICE_MONTHLY_LABEL,NATURAL_VOICE_PLAN,NATURAL_VOICE_PATH} from '../shared/natural-voice';
import {musicCountryFromRequest} from './music-location';
import {shopRate} from './shop-estimates';
import {shopCurrencies} from '../shared/shop-countries';
import {comboPreviewQuote} from '../shared/natural-voice';
import {naturalHash,naturalPaidPeriod} from './natural-voice-policy';

export type NaturalIdentity={uid:string;email?:string;email_verified?:boolean};
export function naturalFail(status:number,message:string):never{throw Object.assign(new Error(message),{status});}
export function createNaturalBilling(stripe:Stripe|null,viewer:(req:Request)=>Promise<NaturalIdentity>,configured:()=>boolean){
 const origin='https://365dailydevotional.com';
 async function reconcile(uid:string){
  const {rows}=await pool.query('SELECT * FROM natural_voice_memberships WHERE firebase_uid=$1',[uid]);const row=rows[0];
  if(!row||!stripe)return {active:false};
  const session=await stripe.checkout.sessions.retrieve(row.checkout_session_id);
  if(session.client_reference_id!==uid||session.metadata?.app!==NATURAL_VOICE_PLAN||session.mode!=='subscription')return {active:false};
  const subscriptionId=typeof session.subscription==='string'?session.subscription:session.subscription?.id;
  if(!subscriptionId)return {active:false};
  const sub=await stripe.subscriptions.retrieve(subscriptionId,{expand:['latest_invoice']});
  if(row.subscription_id&&row.subscription_id!==sub.id)return {active:false};
  await pool.query('UPDATE natural_voice_memberships SET subscription_id=$2,customer_id=$3,updated_at=now() WHERE firebase_uid=$1',[uid,sub.id,typeof sub.customer==='string'?sub.customer:sub.customer.id]);
  const customerId=typeof sub.customer==='string'?sub.customer:sub.customer.id;
  const risks=await pool.query('SELECT customer_id FROM natural_voice_risks WHERE customer_id=$1',[customerId]);
  const end=!row.revoked&&!risks.rows.length&&naturalPaidPeriod(sub,uid);
  return {active:!!end,...(end?{paidUntil:new Date(end).toISOString()}:{}),cancelAtPeriodEnd:sub.cancel_at_period_end};
 }
 async function entitlement(req:Request){
  const user=await viewer(req);
  if(user.email_verified!==true)naturalFail(403,'Verify your account email to use audiobooks.');
  if(getDownloadAccess(user).lifetimeFreeDownloads)return {user,active:true,owner:true};
  const status=await reconcile(user.uid);return {user,...status,owner:false};
 }
 async function requireAccess(req:Request){const access=await entitlement(req);if(!access.active)naturalFail(402,`An active ${NATURAL_VOICE_MONTHLY_LABEL} monthly Audiobook Membership is required.`);return access;}
 const wrap=(handler:any)=>async(req:any,res:any)=>{res.set('Cache-Control','private, no-store');try{await handler(req,res);}catch(e:any){res.status(e.status>=400&&e.status<500?e.status:503).json({message:e.status>=400&&e.status<500?e.message:'Audiobooks are temporarily unavailable. Please try again shortly.'});}};
 function register(app:Express){
  app.get('/api/natural-voice/combo-preview',wrap(async(req:Request,res:any)=>{
   const country=musicCountryFromRequest(req);const currency=country?shopCurrencies[country]||'USD':'USD';
   res.json(comboPreviewQuote(currency,currency==='NGN'?undefined:await shopRate(currency)));
  }));
  app.get('/api/natural-voice/status',wrap(async(req:Request,res:any)=>{
   const access=req.get('authorization')?await entitlement(req):{active:false};
   res.json({enabled:configured()&&!!stripe,...access,user:undefined,monthlyCents:NATURAL_VOICE_MONTHLY_CENTS,currency:'USD',trialDays:0,voice:'Sola · Natural · English'});
  }));
  app.post('/api/natural-voice/checkout',wrap(async(req:Request,res:any)=>{
   if(!configured()||!stripe||isAndroidReaderRequest(req))naturalFail(403,'Open the website to subscribe when audiobook listening is available.');
   if(req.body?.acceptedMonthlyPrice!==true)naturalFail(400,`Accept ${NATURAL_VOICE_MONTHLY_LABEL} USD per month, recurring until cancelled, with no free trial.`);
   const user=await viewer(req);if(!user.email||user.email_verified!==true)naturalFail(403,'Sign in and verify your email before subscribing.');
   if(getDownloadAccess(user).lifetimeFreeDownloads)naturalFail(409,'Your owner account already has access.');
   const client=await pool.connect();
   try{
    await client.query('BEGIN');await client.query('SELECT pg_advisory_xact_lock(hashtext($1),365899)',[user.uid]);
    const {rows}=await client.query('SELECT checkout_session_id FROM natural_voice_memberships WHERE firebase_uid=$1',[user.uid]);
    const oldId=rows[0]?.checkout_session_id;
    if(oldId){const old=await stripe.checkout.sessions.retrieve(oldId,{expand:['subscription']});
     if(old.status==='open'){
      if(old.url&&old.amount_total===NATURAL_VOICE_MONTHLY_CENTS&&old.currency==='usd'){await client.query('COMMIT');return res.json({url:old.url});}
      await stripe.checkout.sessions.expire(old.id);
     }
     if(old.status==='complete'&&old.subscription){const sub=typeof old.subscription==='string'?await stripe.subscriptions.retrieve(old.subscription):old.subscription;if(!['canceled','incomplete_expired'].includes(sub.status))naturalFail(409,'A subscription or payment is already in progress. Check your membership.');}
    }
    const metadata={app:NATURAL_VOICE_PLAN,uid:user.uid};
    const session=await stripe.checkout.sessions.create({mode:'subscription',adaptive_pricing:{enabled:false},client_reference_id:user.uid,customer_email:user.email,metadata,subscription_data:{metadata},
     line_items:[{quantity:1,price_data:{currency:'usd',unit_amount:NATURAL_VOICE_MONTHLY_CENTS,recurring:{interval:'month',interval_count:1},product_data:{name:'Audiobook Membership — Monthly',description:`In-app reading and digitally narrated audiobooks. ${NATURAL_VOICE_MONTHLY_LABEL} USD monthly. No free trial. Cancel renewal any time.`}}}],
     success_url:origin+NATURAL_VOICE_PATH+'?subscribed=1',cancel_url:origin+NATURAL_VOICE_PATH},
     {idempotencyKey:'natural-'+naturalHash(JSON.stringify([user.uid,oldId??null,NATURAL_VOICE_MONTHLY_CENTS]))});
    if(!session.url)naturalFail(503,'Checkout could not start.');
    await client.query('INSERT INTO natural_voice_memberships(firebase_uid,checkout_session_id) VALUES($1,$2) ON CONFLICT(firebase_uid) DO UPDATE SET checkout_session_id=excluded.checkout_session_id,subscription_id=NULL,customer_id=NULL,revoked=false,updated_at=now()',[user.uid,session.id]);
    await client.query('COMMIT');res.json({url:session.url});
   }catch(e){await client.query('ROLLBACK');throw e;}finally{client.release();}
  }));
  app.post('/api/natural-voice/cancel',wrap(async(req:Request,res:any)=>{
   const user=await viewer(req);if(!stripe)naturalFail(503,'Membership management is unavailable.');
   await reconcile(user.uid);const {rows}=await pool.query('SELECT subscription_id FROM natural_voice_memberships WHERE firebase_uid=$1',[user.uid]);
   if(!rows[0]?.subscription_id)naturalFail(404,'No subscription was found.');
   await stripe.subscriptions.update(rows[0].subscription_id,{cancel_at_period_end:true});res.json({cancelAtPeriodEnd:true});
  }));
 }
 async function handleEvent(event:Stripe.Event){
  if(!stripe)return;
  const object:any=event.data.object;
  if(event.type.startsWith('checkout.session.')&&object.metadata?.app!==NATURAL_VOICE_PLAN)return;
  if(['charge.refunded','charge.dispute.created','radar.early_fraud_warning.created'].includes(event.type)){
   const chargeId=typeof object.charge==='string'?object.charge:object.charge?.id;
   if(event.type!=='charge.refunded'&&!chargeId)return;
   const charge=event.type==='charge.refunded'?object:await stripe.charges.retrieve(chargeId);
   const customer=typeof charge.customer==='string'?charge.customer:charge.customer?.id;
   if(customer){await pool.query('INSERT INTO natural_voice_risks(customer_id) VALUES($1) ON CONFLICT DO NOTHING',[customer]);await pool.query('UPDATE natural_voice_memberships SET revoked=true,updated_at=now() WHERE customer_id=$1',[customer]);}
   return;
  }
  if(event.type.startsWith('customer.subscription.')||['invoice.paid','invoice.payment_failed','checkout.session.completed','checkout.session.async_payment_succeeded'].includes(event.type)){
   const sub=event.type.startsWith('customer.subscription.')?object.id:object.parent?.subscription_details?.subscription??object.subscription;
   const {rows}=await pool.query('SELECT firebase_uid FROM natural_voice_memberships WHERE checkout_session_id=$1 OR subscription_id=$2 OR customer_id=$3',[object.id,typeof sub==='string'?sub:sub?.id??null,typeof object.customer==='string'?object.customer:object.customer?.id??null]);
   for(const row of rows)await reconcile(row.firebase_uid);
  }
 }
 return {register,requireAccess,entitlement,handleEvent,wrap};
}
