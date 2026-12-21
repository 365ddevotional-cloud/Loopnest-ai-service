import {readFile} from 'node:fs/promises';
import {gunzipSync} from 'node:zlib';
import {randomUUID} from 'node:crypto';
import {GetObjectCommand,HeadObjectCommand,PutObjectCommand,type S3Client} from '@aws-sdk/client-s3';
import {PDFDocument} from 'pdf-lib';
import {pool} from './db';
import {naturalHash} from './natural-voice-policy';

// Explicit owner-approved revision; never overwrite a concurrently changed edition.
export async function publishApprovedBookRevision(r2:S3Client|null,bucket:string|undefined){
 if(!r2||!bucket)throw Error('Book storage is not configured');
 const directory=process.env.NODE_ENV==='production'?'dist/shop-migrations/book-revisions':'server/book-revisions';
 const manifest=JSON.parse(await readFile(directory+'/before-eden-advocate.json','utf8'));
 const id='676c25eeca3c4de3ab5417f64d6947b6';
 if(manifest.productId!==id||manifest.chapters!==31||manifest.pages<275||!/^[a-f0-9]{64}$/.test(manifest.sha256))throw Error('Invalid approved book manifest');
 const {rows:current}=await pool.query('SELECT sha256 FROM ministry_shop_assets WHERE product_id=$1',[id]);
 if(current.length===1&&current[0].sha256===manifest.sha256)return;
 const allowed=new Set(['965204304913c8bb63f7a4dad0b040b386fb0c660366751eb5f40a32fce9caca','599f8f76a838f4b20d64c4178985786ff03172a8e047517554a2ce628ca882f0']);
 if(current.length!==1||!allowed.has(current[0].sha256))throw Error('The book changed; publisher review is required');
 const bytes=gunzipSync(await readFile(directory+'/before-eden-advocate.pdf.gz'),{maxOutputLength:20*1024*1024});
 if(naturalHash(bytes)!==manifest.sha256||bytes.length!==manifest.bytes||(await PDFDocument.load(bytes)).getPageCount()!==manifest.pages)throw Error('Book revision verification failed');
 const key=`ministry-shop/${id}/${manifest.sha256}`;
 try{await r2.send(new PutObjectCommand({Bucket:bucket,Key:key,Body:bytes,ContentType:'application/pdf',Metadata:{sha256:manifest.sha256},IfNoneMatch:'*'}));}catch(e:any){if(e?.$metadata?.httpStatusCode!==412)throw e;}
 const head=await r2.send(new HeadObjectCommand({Bucket:bucket,Key:key}));if(head.ContentLength!==bytes.length||head.Metadata?.sha256!==manifest.sha256)throw Error('Stored revision metadata differs');
 const object=await r2.send(new GetObjectCommand({Bucket:bucket,Key:key}));if(!object.Body||naturalHash(Buffer.from(await object.Body.transformToByteArray()))!==manifest.sha256)throw Error('Stored revision bytes differ');
 const client=await pool.connect();
 try{
  await client.query('BEGIN');await client.query('SELECT pg_advisory_xact_lock(hashtext($1))',[id]);
  const state=await client.query('SELECT sha256 FROM ministry_shop_assets WHERE product_id=$1 FOR UPDATE',[id]);
  if(state.rows[0]?.sha256===manifest.sha256){await client.query('COMMIT');return;}
  if(state.rows.length!==1||!allowed.has(state.rows[0].sha256))throw Error('Concurrent book revision detected');
  await client.query('DELETE FROM ministry_shop_assets WHERE product_id=$1',[id]);
  await client.query('INSERT INTO ministry_shop_assets(product_id,sha256,object_key,file_name,content_type,size_bytes,page_count) VALUES($1,$2,$3,$4,$5,$6,$7)',[id,manifest.sha256,key,'Before-Eden-Complete-Book.pdf','application/pdf',bytes.length,manifest.pages]);
  await client.query('INSERT INTO ministry_shop_uploads(id,product_id,slot,object_key,sha256,file_name,content_type,size_bytes,completed) VALUES($1,$2,$3,$4,$5,$6,$7,$8,true)',[randomUUID(),id,'download',key,manifest.sha256,'Before-Eden-Complete-Book.pdf','application/pdf',bytes.length]);
  await client.query(`UPDATE ministry_shop_managed_products SET payload=payload || jsonb_build_object('pageCount',$2::int,'description',regexp_replace(regexp_replace(COALESCE(payload->>'description',''),'275-page',$2::text || '-page','g'),'30 chapters','31 chapters','g') || ' Expanded with Jesus Our Advocate: an in-depth closing chapter on Christ’s sacrifice, intercession, Peter’s restoration, forgiveness, and the invitation to receive Jesus as Lord and Saviour.'),updated_at=now() WHERE id=$1`,[id,manifest.pages]);
  const bookId=naturalHash(JSON.stringify([id,manifest.sha256,manifest.paragraphs]));
  await client.query('INSERT INTO natural_voice_books(id,product_id,asset_sha256,title,paragraphs) VALUES($1,$2,$3,$4,$5::jsonb) ON CONFLICT(product_id,asset_sha256) DO NOTHING',[bookId,id,manifest.sha256,manifest.title,JSON.stringify(manifest.paragraphs)]);
  await client.query('COMMIT');
 }catch(e){await client.query('ROLLBACK');throw e;}finally{client.release();}
 console.log('[Before Eden] Approved 293-page edition published; original purchase files retained.');
}
