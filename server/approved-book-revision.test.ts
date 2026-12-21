import {test} from 'node:test';import assert from 'node:assert/strict';import {readFileSync} from 'node:fs';import {gunzipSync} from 'node:zlib';import {PDFDocument} from 'pdf-lib';import {naturalHash} from './natural-voice-policy';
test('the expanded Before Eden contains the complete 293-page book and its 31st chapter',async()=>{
 const base=new URL('./book-revisions/',import.meta.url),manifest=JSON.parse(readFileSync(new URL('before-eden-advocate.json',base),'utf8'));
 const bytes=gunzipSync(readFileSync(new URL('before-eden-advocate.pdf.gz',base)));
 assert.equal(bytes.length,manifest.bytes);assert.equal(naturalHash(bytes),manifest.sha256);assert.equal((await PDFDocument.load(bytes)).getPageCount(),293);assert.equal(manifest.pages,293);assert.equal(manifest.chapters,31);
 assert.ok(manifest.paragraphs.some((p:any)=>p.heading&&p.text.includes('Chapter 31')));assert.ok(manifest.paragraphs.some((p:any)=>p.text.includes('I have prayed for thee')));assert.ok(manifest.paragraphs.some((p:any)=>p.text.includes('him that cometh to me')));assert.ok(manifest.paragraphs.every((p:any)=>p.text.length<=1800));
});
