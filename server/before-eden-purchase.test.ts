import {test,mock} from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {gunzipSync} from 'node:zlib';
import {createHash} from 'node:crypto';
import express from 'express';
import request from 'supertest';
import Stripe from 'stripe';
import {PDFDocument} from 'pdf-lib';
import {PgDialect} from 'drizzle-orm/pg-core';
import {S3Client,HeadObjectCommand} from '@aws-sdk/client-s3';

// This fixture never reads deployment variables or calls live Stripe, R2, or Postgres.
Object.assign(process.env,{DATABASE_URL:'postgres://fixture:fixture@localhost/unused',NODE_ENV:'test',
 R2_ACCOUNT_ID:'fixture',R2_BUCKET_NAME:'public-fixture',SHOP_R2_PRIVATE_BUCKET:'private-fixture',
 SHOP_R2_ACCESS_KEY_ID:'fixture',SHOP_R2_SECRET_ACCESS_KEY:'fixture',STRIPE_SECRET_KEY:'sk_test_fixture',
 STRIPE_SHOP_WEBHOOK_SECRET:'whsec_isolated_before_eden',SHOP_STRIPE_COUNTRIES:'US,NG',SHOP_CHECKOUT_ENABLED:'true',
 MUSIC_REGIONAL_PRICES_JSON:JSON.stringify({US:{single:50,five:299},NG:{single:20000,five:100000}})});
const {db,pool}=await import('./db');
const {registerMinistryShopCommerce}=await import('./ministry-shop-commerce');

const revised=process.env.BOOK_REVISION_FIXTURE==='293';
const expectedPages=revised?293:275;
test(`Before Eden: isolated checkout, signed payment confirmation, complete ${expectedPages}-page download, ownership and expiry`,async()=>{
 const bytes=gunzipSync(readFileSync(new URL(revised?'./book-revisions/before-eden-advocate.pdf.gz':'./fixtures/before-eden.pdf.gz',import.meta.url)));
 const sha=createHash('sha256').update(bytes).digest('hex');
 assert.equal(sha,revised?'a07995e7212d3547d5145548f7195e5717017db500afb21af32da70ef2aed47e':'965204304913c8bb63f7a4dad0b040b386fb0c660366751eb5f40a32fce9caca');
 assert.equal((await PDFDocument.load(bytes)).getPageCount(),expectedPages);
 const bookId='676c25eeca3c4de3ab5417f64d6947b6';
 const product={id:bookId,title:'Before Eden: Creation, Satan, and the Questions We Ask',kind:'Book',
  sourcePrice:'$9.99',priceCents:999,useBasePrice:true,requiredFileCount:1,
  previewTitle:'Chapter 19 — Lucifer and the Fallen King',previewText:'What was Satan’s work before his rebellion?'};
 const asset={object_key:`ministry-shop/${bookId}/${sha}`,file_name:'Before-Eden-Complete-Book.pdf',content_type:'application/pdf',size_bytes:String(bytes.length)};
 const orders:any[]=[];const sessions=new Map<string,any>();const dialect=new PgDialect();let creations=0;
 const execute=async(query:any)=>{
  const {sql,params:p}=dialect.sqlToQuery(query);const q=sql.replace(/\s+/g,' ').trim().replace(/\s*=\s*/g,'=');
  if(q==='SELECT id, payload, published FROM ministry_shop_managed_products')return {rows:[{id:bookId,payload:product,published:true}]};
  if(q.includes('FROM ministry_shop_sales_controls'))return {rows:[]};
  if(q.includes('FROM ministry_shop_assets WHERE product_id='))return {rows:[asset]};
  if(q.startsWith('SELECT product_id, SUM(page_count)'))return {rows:[{product_id:bookId,pages:expectedPages,files:1}]};
  if(q.includes('ministry_shop_reader_editions'))return {rows:[]};
  if(q.startsWith('SELECT session_id, status FROM ministry_shop_orders'))return {rows:[]};
  if(q.startsWith('SELECT * FROM ministry_shop_orders WHERE session_id='))return {rows:orders.filter(o=>o.session_id===p[0])};
  if(q.startsWith('SELECT * FROM ministry_shop_orders WHERE firebase_uid='))return {rows:orders.filter(o=>o.firebase_uid===p[0])};
  if(q.startsWith('INSERT INTO ministry_shop_orders')){
   orders.push({session_id:p[0],firebase_uid:p[1],product_id:p[2],amount:p[3],currency:p[4],assets:JSON.parse(p[5] as string),purchase_kind:p[6],reader_edition_id:p[7],book_session_id:p[8],status:'pending',payment_intent_id:null,download_expires_at:null});return {rows:[]};
  }
  if(q.startsWith("UPDATE ministry_shop_orders SET status='paid'")){
   const order=orders.find(o=>o.session_id===p[2]);if(['pending','paid'].includes(order.status)){order.status='paid';order.payment_intent_id=p[0];order.download_expires_at??=p[1];}return {rows:[]};
  }
  if(q.startsWith("UPDATE ministry_shop_orders SET status='revoked'")){orders.filter(o=>o.payment_intent_id===p[0]).forEach(o=>o.status='revoked');return {rows:[]};}
  throw new Error('Unexpected isolated database operation: '+q);
 };
 const dbMock=mock.method(db,'execute',execute);
 const selectMock=mock.method(db,'select',()=>({from:()=>({where:async()=>[]})}));
 const transaction=mock.method(db,'transaction',async(fn:any)=>fn({execute}));
 const storage=mock.method(S3Client.prototype,'send',async(command:any)=>{
  assert.ok(command instanceof HeadObjectCommand,'only metadata verification may reach the storage adapter');
  assert.equal(command.input.Key,asset.object_key);assert.equal(command.input.Bucket,'private-fixture');
  return {ContentLength:bytes.length,Metadata:{sha256:sha}};
 });
 const stripeSDK=new Stripe('sk_test_fixture');
 const stripe:any={webhooks:stripeSDK.webhooks,checkout:{sessions:{retrieve:async(id:string)=>sessions.get(id),create:async(data:any)=>{
  assert.equal(process.env.NODE_ENV,'test');
  const id='cs_test_beforeeden'+(++creations);const session={...data,id,status:'open',payment_status:'unpaid',url:'https://checkout.stripe.com/isolated-fixture',amount_total:data.line_items[0].price_data.unit_amount,currency:data.line_items[0].price_data.currency};
  sessions.set(id,session);return session;
 }}}};
 const app=express();app.use(express.json({verify:(req:any,_res,b)=>{req.rawBody=b;}}));
 app.use((req,_res,next)=>{(req as any).session={isAdmin:req.get('cookie')==='fixture-admin=1'};next();});
 process.env.OWNER_LIBRARY_BACKUP_EMAIL='reader@example.invalid'; // Obsolete overrides cannot grant owner access.
 registerMinistryShopCommerce(app,async token=>{
  if(token==='invalid')throw new Error('Invalid test identity');
  return {uid:token,email:token==='owner1'||token==='unverified-owner'?'365ddevotional@gmail.com':token==='owner2'?'smefas37@gmail.com':token==='buyer'?'reader@example.invalid':`${token}@example.invalid`,email_verified:!['unverified','unverified-owner'].includes(token)};
 },(_req,res)=>{res.sendStatus(401);},{stripe});
 const buy=(overrides:any={},who='buyer')=>request(app).post('/api/ministry-shop/checkout').set('authorization','Bearer '+who).send({productId:bookId,country:'US',currency:'USD',amount:999,acceptedDownloadPolicy:true,...overrides});
 const download=(sessionId:string,who='buyer')=>request(app).post('/api/ministry-shop/download').set('authorization','Bearer '+who).send({sessionId});
 async function event(type:string,object:any,signature=true){
  const payload=JSON.stringify({id:'evt_isolated',type,livemode:false,data:{object}});
  const header=stripeSDK.webhooks.generateTestHeaderString({payload,secret:process.env.STRIPE_SHOP_WEBHOOK_SECRET!});
  return request(app).post('/api/ministry-shop/webhook').set('content-type','application/json').set('stripe-signature',signature?header:'invalid').send(payload);
 }
 try{
  const access=()=>request(app).get('/api/ministry-shop/owner-access').set('Cookie','fixture-admin=1');
  assert.equal((await access()).body.allowed,false,'an admin cookie alone cannot grant owner downloads');
  for(const identity of ['buyer','other-reader','third-reader','fourth-reader','unverified-owner']){
   const who=await access().set('authorization','Bearer '+identity);
   assert.equal(who.status,200);assert.equal(who.body.allowed,false,identity+' must not become an owner');
   const forbidden=await request(app).post('/api/ministry-shop/owner-files').set('Cookie','fixture-admin=1').set('authorization','Bearer '+identity).send({productId:bookId});
   assert.equal(forbidden.status,403,identity+' cannot call owner-files directly');
   assert.equal(forbidden.body.files,undefined);
  }
  assert.equal((await access().set('authorization','Bearer invalid')).status,401);
  for(const identity of ['owner1','owner2']){
   assert.equal((await access().set('authorization','Bearer '+identity)).body.allowed,true);
   const files=await request(app).post('/api/ministry-shop/owner-files').set('authorization','Bearer '+identity).send({productId:bookId});
   assert.equal(files.status,200,JSON.stringify(files.body));assert.equal(files.body.files.length,1);assert.equal(files.body.files[0].name,asset.file_name);
  }
  const catalog=await request(app).get('/api/ministry-shop/catalog');assert.equal(catalog.status,200);
  const publicBook=catalog.body.find((p:any)=>p.id===bookId);assert.equal(publicBook.pageCount,expectedPages);assert.equal(publicBook.previewTitle,product.previewTitle);
  assert.equal((await buy({amount:99})).status,409,'price tampering rejected');
  assert.equal((await buy({},'unverified')).status,403,'verified email required');
  const checkout=await buy();assert.equal(checkout.status,200,JSON.stringify(checkout.body));assert.equal(creations,1);
  const order=orders[0],session=sessions.get(order.session_id);assert.equal(order.status,'pending');assert.equal(order.amount,999);
  assert.equal((await download(order.session_id)).status,403,'an open checkout is not a purchase');
  assert.equal((await download(order.session_id,'other-reader')).status,404,'other readers cannot access the order');
  assert.equal((await event('checkout.session.completed',session,false)).status,400,'invalid webhook signature rejected');
  Object.assign(session,{status:'complete',payment_status:'paid',payment_intent:{id:'pi_isolated',status:'succeeded',latest_charge:{paid:true,amount_refunded:0,disputed:false,created:Math.floor(Date.now()/1000)}}});
  assert.equal((await event('checkout.session.completed',session)).status,204);assert.equal(order.status,'paid');
  const expires=order.download_expires_at;
  assert.equal((await event('checkout.session.completed',session)).status,204);assert.equal(order.download_expires_at,expires,'retries cannot extend access');
  const returned=await request(app).post('/api/ministry-shop/confirm-return').set('authorization','Bearer buyer').send({sessionId:order.session_id});assert.equal(returned.body.status,'paid');
  const purchases=await request(app).get('/api/ministry-shop/purchases').set('authorization','Bearer buyer');assert.equal(purchases.status,200,JSON.stringify(purchases.body));assert.equal(purchases.body[0].title,product.title);
  const result=await download(order.session_id);assert.equal(result.status,200,JSON.stringify(result.body));assert.equal(result.body.files.length,1);assert.equal(result.body.files[0].name,asset.file_name);
  const url=new URL(result.body.files[0].url);assert.ok(decodeURIComponent(url.pathname).endsWith('/'+asset.object_key));assert.ok(Number(url.searchParams.get('X-Amz-Expires'))<=900);
  assert.match(url.searchParams.get('response-content-disposition')||'',/attachment/);
  const objectServer=express();objectServer.get(url.pathname,(_req,res)=>{res.type('application/octet-stream').send(bytes);});
  const customerFile=await request(objectServer).get(url.pathname).buffer(true).parse((res,done)=>{const chunks:Buffer[]=[];res.on('data',b=>chunks.push(b));res.on('end',()=>done(null,Buffer.concat(chunks)));});
  assert.equal(customerFile.status,200);assert.ok(Buffer.from(customerFile.body).equals(bytes),'download returns the complete original, not the sample');
  assert.equal((await PDFDocument.load(customerFile.body)).getPageCount(),expectedPages);
  if(revised){
   assert.equal(createHash('sha256').update(customerFile.body).digest('hex'),'a07995e7212d3547d5145548f7195e5717017db500afb21af32da70ef2aed47e');
   const original=order.assets;
   order.assets=[{...asset,object_key:'ministry-shop/676c25eeca3c4de3ab5417f64d6947b6/d1f96de4fe612bbb5b729a78a53310c9f391ec0e26525d55c3edb2fbd6d3e3a2',size_bytes:'4953381'}];
   const existing=await download(order.session_id);
   assert.equal(existing.status,200);assert.equal(new URL(existing.body.files[0].url).pathname,url.pathname);
   assert.equal(order.download_expires_at,expires);
   order.assets=original;
  }
  order.download_expires_at=new Date(Date.now()-1000).toISOString();assert.equal((await download(order.session_id)).status,410,'expired access rejected');
  order.download_expires_at=expires;assert.equal((await event('charge.refunded',{payment_intent:'pi_isolated'})).status,204);assert.equal((await download(order.session_id)).status,403,'refunded purchase cannot download');
  const nigeria=await buy({country:'NG',currency:'NGN',amount:399600,confirmNigeria:true},'nigerian-reader');
  assert.equal(nigeria.status,200,JSON.stringify(nigeria.body));assert.equal(nigeria.body.checkoutUrl,'https://checkout.stripe.com/isolated-fixture');
  const ngOrder=orders.find(o=>o.firebase_uid==='nigerian-reader');assert.ok(ngOrder);assert.equal(ngOrder.status,'pending');assert.equal(ngOrder.currency,'NGN');assert.equal(ngOrder.amount,399600);
  assert.equal((await download(ngOrder.session_id,'nigerian-reader')).status,403,'Nigeria checkout must also be paid before download');
 }finally{dbMock.mock.restore();selectMock.mock.restore();transaction.mock.restore();storage.mock.restore();await pool.end();}
});

