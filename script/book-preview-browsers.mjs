// Real browser DOM/control tests. Speech and native translation use deterministic
// adapters: headless Linux cannot certify a customer's installed OS voice/audio.
import assert from 'node:assert/strict';
import {createServer} from 'node:http';
import {readFileSync} from 'node:fs';
import {pathToFileURL} from 'node:url';
import path from 'node:path';
import {build} from 'esbuild';

const modulePath=process.env.BOOK_BROWSER_MODULE;
const {chromium,webkit}=await import(modulePath?pathToFileURL(path.resolve(modulePath)).href:'playwright');
const legacy=JSON.parse(readFileSync('client/src/data/ministry-shop-book-previews.json','utf8'));
const eden=JSON.parse(readFileSync('client/src/test/before-eden-preview.fixture.json','utf8'));
const managed=JSON.parse(readFileSync('client/src/test/shop-preview-samples.fixture.json','utf8'));
const samples=[eden,...managed.filter(b=>b.productId!==eden.productId),...Object.entries(legacy).map(([productId,b])=>({productId,title:b.section,text:b.excerpt,quote:b.quote,ending:b.exercise}))];
const output=await build({stdin:{contents:`import React from 'react';import {createRoot} from 'react-dom/client';import {BookPreviewReader} from '@/components/BookPreviewReader';const samples=${JSON.stringify(samples)};const index=Number(new URLSearchParams(location.search).get('sample')||0);createRoot(document.getElementById('root')).render(<BookPreviewReader {...samples[index]}/>);`,resolveDir:process.cwd(),loader:'tsx'},bundle:true,plugins:[{name:'isolate-premium-reader',setup(build){build.onResolve({filter:/NaturalVoicePreview$/},()=>({path:'premium',namespace:'stub'}));build.onLoad({filter:/.*/,namespace:'stub'},()=>({contents:'export const NaturalVoicePreview=()=>null;'}));}}],write:false,format:'iife',jsx:'automatic',tsconfig:'tsconfig.json'});
const server=createServer((req,res)=>{res.setHeader('Content-Type',req.url?.startsWith('/reader.js')?'application/javascript':'text/html');res.end(req.url?.startsWith('/reader.js')?output.outputFiles[0].contents:'<!doctype html><html><head><meta name="viewport" content="width=device-width,initial-scale=1"></head><body><div id="root"></div><script src="/reader.js"></script></body></html>');});
await new Promise(resolve=>server.listen(0,'127.0.0.1',resolve));
const origin=`http://127.0.0.1:${server.address().port}`;
const codes=['en','es','fr','yo','ha','pcm','ig','he','hi','ar','zh','ko'];
const normalized=value=>value.replace(/\s+/g,' ').trim();
function speechAdapter(){
 const records=[];let active;let paused=false;let cancellations=0;
 const voices=['en-US','es-ES','fr-FR','yo-NG','ha-NG','pcm-NG','ig-NG','he-IL','hi-IN','ar','zh-CN','ko-KR'].map(lang=>({lang,name:lang,voiceURI:lang,localService:true,default:lang==='en-US'}));
 Object.defineProperty(window,'Translator',{configurable:true,value:undefined,writable:true});
 window.SpeechSynthesisUtterance=class{constructor(text){this.text=text;}};
 Object.defineProperty(window,'speechSynthesis',{configurable:true,value:{getVoices:()=>voices,addEventListener(){},removeEventListener(){},get speaking(){return !!active;},get pending(){return false;},get paused(){return paused;},speak(u){records.push({text:u.text,lang:u.lang,rate:u.rate,voice:u.voice?.voiceURI,gesture:navigator.userActivation.isActive});active=u;setTimeout(()=>{if(active===u)u.onstart?.();},0);},cancel(){active=undefined;paused=false;cancellations++;},pause(){paused=true;},resume(){paused=false;}}});
 window.readerTest={records,get cancellations(){return cancellations;},finish(){const u=active;active=undefined;u?.onend?.();},fail(){active?.onerror?.({error:'synthesis-failed'});},translator(mode){window.Translator={availability:async()=>mode==='stalled'?'downloadable':'available',create:async({targetLanguage})=>mode==='stalled'?new Promise(()=>{}):({translate:async text=>`[${targetLanguage}] ${text}`,destroy(){}})};}};
}
let checks=0;
try{
 for(const [name,engine] of [['Chromium',chromium],['WebKit',webkit]]){
  const browser=await engine.launch({headless:true});
  try{
   const context=await browser.newContext({viewport:{width:390,height:844},isMobile:true});
   await context.addInitScript(speechAdapter);
   const page=await context.newPage();
   const open=async(index=0)=>{await page.goto(`${origin}/?sample=${index}`);await page.locator('summary').click();await page.getByLabel('Preview language',{exact:true}).waitFor();};
   for(let index=0;index<samples.length;index++){
    await open(index);
    await page.getByRole('button',{name:'Listen to English preview',exact:true}).click();
    await page.getByRole('status').filter({hasText:'Reading preview aloud.'}).waitFor();
    await page.getByRole('button',{name:'Pause',exact:true}).click();await page.getByRole('status').filter({hasText:'Reading paused.'}).waitFor();
    await page.getByRole('button',{name:'Resume',exact:true}).click();
    const total=await page.evaluate(()=>{for(let i=0;i<1000&&speechSynthesis.speaking;i++)window.readerTest.finish();return window.readerTest.records;});
    const source=[samples[index].title,samples[index].quote,samples[index].text,samples[index].ending].filter(Boolean).join('\n\n');
    assert.equal(normalized(total.map(x=>x.text).join(' ')),normalized(source),'Entire preview must be read, including its ending');
    assert.ok(total[0].gesture,'Speech must start from the real click gesture');
    checks++;console.log(`PASS ${name}: complete reading and pause/resume · ${samples[index].productId}`);
   }
   await open();
   for(const code of codes.filter(x=>x!=='en')){
    await page.getByLabel('Preview language',{exact:true}).selectOption(code);
    const links=page.locator('a[href^="https://translate.google.com/"]');await links.first().waitFor();
    const urls=await links.evaluateAll(a=>a.map(x=>x.href));
    assert.equal(urls.map(u=>new URL(u).searchParams.get('text')).join(''),[eden.title,eden.text,eden.ending].filter(Boolean).join('\n\n'));
    assert.ok(urls.every(u=>new URL(u).searchParams.get('tl')===code));checks++;
   }
   console.log(`PASS ${name}: complete external fallback in all 11 translated languages`);
   await page.evaluate(()=>window.readerTest.translator('working'));
   await page.getByLabel('Preview language',{exact:true}).selectOption('en');
   for(const code of codes.filter(x=>x!=='en')){
    await page.getByLabel('Preview language',{exact:true}).selectOption(code);
    await page.getByRole('button',{name:/^Translate preview to/}).click();
    await page.locator(`[data-testid="book-preview-text"][lang="${code}"]`).waitFor();
    await page.getByRole('button',{name:'Listen to translated preview',exact:true}).click();
    const last=await page.evaluate(()=>window.readerTest.records.at(-1));assert.equal(last.lang.split('-')[0],code);assert.ok(last.text.startsWith(`[${code}]`));
    if(['he','ar'].includes(code))assert.equal(await page.getByTestId('book-preview-text').getAttribute('dir'),'rtl');
    await page.getByRole('button',{name:'Stop',exact:true}).click();checks++;
   }
   console.log(`PASS ${name}: translated text, matching speech language, and right-to-left layout in all 11 languages (test adapter)`);
   await page.getByLabel('Preview language',{exact:true}).selectOption('en');
   await page.getByRole('button',{name:'Listen to English preview',exact:true}).click();
   await page.getByLabel('Preview reading speed',{exact:true}).selectOption('0.7');
   assert.equal(await page.evaluate(()=>window.readerTest.records.at(-1).rate),0.7);
   await page.evaluate(()=>window.readerTest.fail());await page.getByRole('alert').waitFor();
   await page.getByRole('button',{name:'Try device default voice',exact:true}).click();
   assert.equal(await page.evaluate(()=>window.readerTest.records.at(-1).voice),undefined);
   await page.locator('summary').click();await page.getByLabel('Preview language',{exact:true}).waitFor({state:'hidden'});await page.waitForFunction(()=>!speechSynthesis.speaking);assert.equal(await page.evaluate(()=>speechSynthesis.speaking),false);checks++;
   await open();await page.evaluate(()=>{Object.defineProperty(window,'speechSynthesis',{configurable:true,value:undefined});});await page.getByRole('button',{name:'Listen to English preview',exact:true}).click();await page.getByRole('alert').filter({hasText:'unavailable in this browser'}).waitFor();checks++;
   await open();await page.evaluate(()=>window.readerTest.translator('stalled'));await page.getByLabel('Preview language',{exact:true}).selectOption('es');await page.getByRole('button',{name:/^Translate preview to/}).click();await page.getByRole('button',{name:'Cancel translation',exact:true}).click();await page.getByRole('status').filter({hasText:'Translation cancelled'}).waitFor();assert.ok(await page.locator('a[href^="https://translate.google.com/"]').count());checks++;
   console.log(`PASS ${name}: speed, error recovery, close cancellation, missing speech, and stalled translation`);
   await context.close();
  }finally{await browser.close();}
 }
 console.log(`PASS: ${checks} browser cases across Chromium and WebKit. Native OS audio output and production translation services are not simulated as verified.`);
}finally{await new Promise(resolve=>server.close(resolve));}

