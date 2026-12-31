import type Stripe from 'stripe';
import type {Express,Request} from 'express';
import {pool} from './db';
import {getDownloadAccess} from './download-access';
import {isAndroidReaderRequest} from './android-reader';
import {NATURAL_VOICE_MONTHLY_CENTS,NATURAL_VOICE_MONTHLY_LABEL,NATURAL_VOICE_PLAN,NATURAL_VOICE_PATH} from '../shared/natural-voice';
import {musicCountryFromRequest} from './music-location';
import {shopRate} from './shop-estimates';
import {shopCurrencies} from '../shared/shop-countries';
import {comboPreviewQuote,membershipOffer,membershipTag,COMBO_PLAN,GOLD_PLAN,type MembershipPlan} from '../shared/natural-voice';
import {naturalHash,naturalPaidPeriod,paidGoldPeriod} from './natural-voice-policy';

export type NaturalIdentity={uid:string;email?:string;email_verified?:boolean};
export function naturalFail(status:number,message:string):never{throw Object.assign(new Error(message),{status});}
export function createNaturalBilling(stripe:Stripe|null,viewer:(req:Request)=>Promise<NaturalIdentity>,configured:()=>boolean,verifyPackages:()=>Promise<void>){
 const origin='https://365dailydevotional.com';
 let lastPackageCheck=0;let pendingPackageCheck:Promise<void>|undefined;
 function checkPackages(){if(Date.now()-lastPackageCheck<300000)return Promise.resolve();if(!pendingPackageCheck)pendingPackageCheck=verifyPackages().then(()=>{lastPackageCheck=Date.now();}).finally(()=>{pendingPackageCheck=undefined;});return pendingPackageCheck;}
 async function reconcile(uid:string){
  const {rows}=await pool.query('SELECT * FROM natural_voice_memberships WHERE firebase_uid=$1',[uid]);const row=rows[0];
  if(!row||!stripe)return {active:false};
  const session=await stripe.checkout.sessions.retrieve(row.checkout_session_id);
  if(session.client_reference_id!==uid||![NATURAL_VOICE_PLAN,COMBO_PLAN,GOLD_PLAN].includes(session.metadata?.app??'')||session.mode!=='subscription')return {active:false};
  const subscriptionId=typeof session.subscription==='string'?session.subscription:session.subscription?.id;
  if(!subscriptionId)return {active:false};
  const sub=await stripe.subscriptions.retrieve(subscriptionId,{expand:['latest_invoice']});
  if(row.subscription_id&&row.subscription_id!==sub.id)return {active:false};
  const bound=await pool.query('UPDATE natural_voice_memberships SET subscription_id=$2,customer_id=$3,updated_at=now() WHERE firebase_uid=$1 AND checkout_session_id=$4',[uid,sub.id,typeof sub.customer==='string'?sub.customer:sub.customer.id,row.checkout_session_id]);if(!bound.rowCount)return {active:false};
  const customerId=typeof sub.customer==='string'?sub.customer:sub.customer.id;
  const risks=await pool.query('SELECT customer_id FROM natural_voice_risks WHERE customer_id=$1',[customerId]);
  if(sub.metadata.app!==session.metadata?.app)return {active:false};
  const paid=!row.revoked&&!risks.rows.length&&naturalPaidPeriod(sub,uid);
  const gold=paid&&paidGoldPeriod(sub,uid);
  const end=sub.metadata.app===NATURAL_VOICE_PLAN?paid:(gold?paid:false);
  if(gold)await pool.query('INSERT INTO spirittone_gold_periods(invoice_id,subscription_id,firebase_uid,starts_at,ends_at) VALUES($1,$2,$3,to_timestamp($4),to_timestamp($5)) ON CONFLICT DO NOTHING',[gold.invoice,sub.id,uid,gold.start,gold.end]);
  if(!end&&(row.revoked||risks.rows.length||['canceled','unpaid','incomplete_expired'].includes(sub.status)))await pool.query('UPDATE spirittone_gold_periods SET revoked_at=now() WHERE subscription_id=$1 AND ends_at>now() AND revoked_at IS NULL',[sub.id]);
  return {active:!!end&&sub.metadata.app!==GOLD_PLAN,plan:sub.metadata.app===COMBO_PLAN?'combo':sub.metadata.app===GOLD_PLAN?'gold':'audiobook',membershipActive:!!end,...(end?{paidUntil:new Date(end).toISOString()}:{}),cancelAtPeriodEnd:sub.cancel_at_period_end};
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
   const countryCode=country||'US';
   const offers={audiobook:membershipOffer('audiobook',countryCode),gold:membershipOffer('gold',countryCode),combo:membershipOffer('combo',countryCode)};
   let goldAvailable=false; if(configured()&&stripe&&!isAndroidReaderRequest(req)){try{await checkPackages();goldAvailable=true;}catch{}}
   res.json({...comboPreviewQuote(currency,['NGN','GHS'].includes(currency)?undefined:await shopRate(currency)),country:countryCode,offers,available:goldAvailable,goldAvailable});
  }));
  app.get('/api/natural-voice/status',wrap(async(req:Request,res:any)=>{
   const access=req.get('authorization')?await entitlement(req):{active:false};
   res.json({enabled:configured()&&!!stripe,...access,user:undefined,monthlyCents:NATURAL_VOICE_MONTHLY_CENTS,currency:'USD',trialDays:0,voice:'Sola · Natural · English'});
  }));
  app.post('/api/natural-voice/checkout',wrap(async(req:Request,res:any)=>{
   if(!configured()||!stripe||isAndroidReaderRequest(req))naturalFail(403,'Open the website to subscribe when audiobook listening is available.');
   const plan:MembershipPlan=req.body?.plan??'audiobook';
   if(!['audiobook','gold','combo'].includes(plan))naturalFail(400,'Choose a valid membership.');
   const country=musicCountryFromRequest(req)||'US',offer=membershipOffer(plan,country),tag=membershipTag(plan);
   if(req.body?.acceptedMonthlyPrice!==true||req.body?.amount!==offer.amount||req.body?.currency!==offer.currency)naturalFail(400,'Review and accept the current regional monthly price.');
   if(plan!=='audiobook')await verifyPackages();
   const user=await viewer(req);if(!user.email||user.email_verified!==true)naturalFail(403,'Sign in and verify your email before subscribing.');
   if(getDownloadAccess(user).lifetimeFreeDownloads)naturalFail(409,'Your owner account already has access.');
   const client=await pool.connect();
   try{
    await client.query('BEGIN');await client.query('SELECT pg_advisory_xact_lock(hashtext($1),365899)',[user.uid]);
    const legacy=await client.query('SELECT session_id FROM spirittone_gold_checkout WHERE firebase_uid=$1',[user.uid]);
    if(legacy.rows[0]){const oldGold=await stripe.checkout.sessions.retrieve(legacy.rows[0].session_id,{expand:['subscription']});if(oldGold.status==='open')await stripe.checkout.sessions.expire(oldGold.id);if(oldGold.status==='complete'&&oldGold.subscription){const sub=typeof oldGold.subscription==='string'?await stripe.subscriptions.retrieve(oldGold.subscription):oldGold.subscription;if(!['canceled','incomplete_expired'].includes(sub.status))naturalFail(409,'An existing Gold membership must end before purchasing another plan.');}}
    const {rows}=await client.query('SELECT checkout_session_id FROM natural_voice_memberships WHERE firebase_uid=$1',[user.uid]);
    const oldId=rows[0]?.checkout_session_id;
    if(oldId){const old=await stripe.checkout.sessions.retrieve(oldId,{expand:['subscription']});
     if(old.status==='open'){
      if(old.url&&old.amount_total===offer.amount&&old.currency===offer.currency.toLowerCase()&&old.metadata?.app===tag){await client.query('COMMIT');return res.json({url:old.url});}
      await stripe.checkout.sessions.expire(old.id);
     }
     if(old.status==='complete'&&old.subscription){const sub=typeof old.subscription==='string'?await stripe.subscriptions.retrieve(old.subscription):old.subscription;if(!['canceled','incomplete_expired'].includes(sub.status))naturalFail(409,'A subscription or payment is already in progress. Check your membership.');}
    }
    const metadata={app:tag,uid:user.uid,country};
    const name=plan==='combo'?'Audiobook & SpiritTone Gold Combo':plan==='gold'?'SpiritTone Gold Music Membership':'Audiobook Membership';
    const session=await stripe.checkout.sessions.create({mode:'subscription',adaptive_pricing:{enabled:false},client_reference_id:user.uid,customer_email:user.email,metadata,subscription_data:{metadata},
     line_items:[{quantity:1,price_data:{currency:offer.currency.toLowerCase(),unit_amount:offer.amount,tax_behavior:'inclusive',recurring:{interval:'month',interval_count:1},product_data:{name:name+' — Monthly',description:'Monthly membership. No free trial. Cancel renewal any time.'}}}],
     success_url:origin+NATURAL_VOICE_PATH+'?subscribed=1',cancel_url:origin+NATURAL_VOICE_PATH},
     {idempotencyKey:'natural-'+naturalHash(JSON.stringify([user.uid,oldId??null,tag,offer.currency,offer.amount]))});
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
  if(event.type.startsWith('checkout.session.')&&![NATURAL_VOICE_PLAN,COMBO_PLAN,GOLD_PLAN].includes(object.metadata?.app??''))return;
  if(['charge.refunded','charge.dispute.created','radar.early_fraud_warning.created'].includes(event.type)){
   const chargeId=typeof object.charge==='string'?object.charge:object.charge?.id;
   if(event.type!=='charge.refunded'&&!chargeId)return;
   const charge=event.type==='charge.refunded'?object:await stripe.charges.retrieve(chargeId);
   const customer=typeof charge.customer==='string'?charge.customer:charge.customer?.id;
   if(customer){await pool.query('INSERT INTO natural_voice_risks(customer_id) VALUES($1) ON CONFLICT DO NOTHING',[customer]);await pool.query('UPDATE natural_voice_memberships SET revoked=true,updated_at=now() WHERE customer_id=$1',[customer]);await pool.query('UPDATE spirittone_gold_periods SET revoked_at=now() WHERE subscription_id IN (SELECT subscription_id FROM natural_voice_memberships WHERE customer_id=$1) AND revoked_at IS NULL',[customer]);}
   return;
  }
  if(event.type.startsWith('customer.subscription.')||['invoice.paid','invoice.payment_failed','checkout.session.completed','checkout.session.async_payment_succeeded'].includes(event.type)){
   const sub=event.type.startsWith('customer.subscription.')?object.id:object.parent?.subscription_details?.subscription??object.subscription;
   const {rows}=await pool.query('SELECT firebase_uid FROM natural_voice_memberships WHERE checkout_session_id=$1 OR subscription_id=$2 OR customer_id=$3',[object.id,typeof sub==='string'?sub:sub?.id??null,typeof object.customer==='string'?object.customer:object.customer?.id??null]);
   for(const row of rows)await reconcile(row.firebase_uid);
  }
 }
 return {register,requireAccess,entitlement,handleEvent,wrap,reconcile};
}
