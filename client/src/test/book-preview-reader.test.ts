import {test,after} from 'node:test';
import assert from 'node:assert/strict';
import {mkdirSync,readFileSync} from 'node:fs';
import path from 'node:path';
import {pathToFileURL} from 'node:url';
import React,{act} from 'react';
import {JSDOM} from 'jsdom';
import {build} from 'esbuild';

const dom=new JSDOM('<!doctype html><html><body></body></html>',{url:'https://example.invalid/shop/before-eden'});
for(const key of ['window','document','navigator','location','HTMLElement','Element','Node','Event','MutationObserver','CustomEvent','localStorage'])Object.defineProperty(globalThis,key,{configurable:true,value:(dom.window as any)[key]});
Object.assign(globalThis,{React,IS_REACT_ACT_ENVIRONMENT:true});
const spoken:any[]=[];let pauses=0;
(dom.window as any).speechSynthesis={getVoices:()=>[{lang:'en-US',name:'English',voiceURI:'en',localService:true},{lang:'es-ES',name:'Spanish',voiceURI:'es',localService:true}],addEventListener(){},removeEventListener(){},cancel(){},pause(){pauses++;},resume(){},speak(u:any){spoken.push(u);u.onstart?.();}};
(globalThis as any).SpeechSynthesisUtterance=class{constructor(public text:string){}};
globalThis.fetch=(async()=>{throw new Error('Preview reading must not call a paid or production service');}) as typeof fetch;
const directory=path.resolve('node_modules/.cache/book-preview-reader');mkdirSync(directory,{recursive:true});const file=path.join(directory,'screen.mjs');
await build({stdin:{contents:`export {BookPreviewReader} from '@/components/BookPreviewReader';export {translationParts,externalPreviewTranslation} from '@/lib/book-preview-language';export {stopAudioOnNavigate} from '@/hooks/useAudioReader';`,resolveDir:process.cwd(),loader:'tsx'},outfile:file,bundle:true,plugins:[{name:'isolate-premium-reader',setup(b){b.onResolve({filter:/NaturalVoicePreview$/},()=>({path:'premium',namespace:'stub'}));b.onLoad({filter:/.*/,namespace:'stub'},()=>({contents:'export const NaturalVoicePreview=()=>null;'}));}}],format:'esm',platform:'node',jsx:'automatic',tsconfig:'tsconfig.json',external:['react','react/*','react-dom','react-dom/*'],banner:{js:"import {createRequire} from 'node:module';const require=createRequire(import.meta.url);"}});
const screen=await import(pathToFileURL(file).href);const {createRoot}=await import('react-dom/client');
const source={productId:'before-eden',title:'Lucifer and the Fallen King',text:'Read the next verse.\n\nKeep the passage in context.',ending:'Continue in the complete book.'};
async function mount(){const box=document.createElement('div');document.body.append(box);const root=createRoot(box);await act(async()=>root.render(React.createElement(screen.BookPreviewReader,source)));await act(async()=>{const details=box.querySelector('details')!;details.open=true;details.dispatchEvent(new Event('toggle'));});return {box,root,cleanup:async()=>{await act(async()=>{screen.stopAudioOnNavigate();root.unmount();});box.remove();}};}
function button(box:Element,text:string){const found=[...box.querySelectorAll('button')].find(b=>b.textContent===text);assert.ok(found,`Missing button ${text}`);return found;}
async function choose(box:Element,language:string){await act(async()=>{const select=box.querySelector<HTMLSelectElement>('[aria-label="Preview language"]')!;select.value=language;select.dispatchEvent(new Event('change',{bubbles:true}));});}

test('all current and legacy book samples share the preview reader',()=>{
 const page=readFileSync('client/src/pages/MinistryShop.tsx','utf8');assert.match(page,/product\.previewText.*trim/);assert.ok(page.includes('text={product.previewText}'));assert.ok(page.includes('text={book.excerpt}'));assert.ok(page.includes('quote={book.quote}'));assert.ok(page.includes('SongPreview product={product}'));
 assert.ok(page.includes('<ProductPreview product={book} initialOpen/>'),'Weekly book samples must use the same reader');
});
test('weekly samples can open directly with their audio and language controls visible',async()=>{
 const box=document.createElement('div');document.body.append(box);const root=createRoot(box);
 try{
  await act(async()=>root.render(React.createElement(screen.BookPreviewReader,{...source,initialOpen:true})));
  assert.equal(box.querySelector('details')?.open,true);assert.ok(box.querySelector('[aria-label="Preview language"]'));assert.ok(button(box,'Listen to automated voice'));
 }finally{await act(async()=>root.unmount());box.remove();}
});
test('preview speech starts on a tap, pauses, changes speed and stops when closed',async()=>{
 delete (dom.window as any).Translator;const {box,cleanup}=await mount();
 try{
  assert.equal(box.querySelectorAll('[aria-label="Preview language"] option').length,12);
  const before=spoken.length;await act(async()=>button(box,'Listen to automated voice').click());assert.equal(spoken.length,before+1);assert.equal(spoken.at(-1).lang,'en-US');assert.ok(spoken.at(-1).text.includes('Lucifer'));
  await act(async()=>button(box,'Pause').click());assert.ok(pauses>0);assert.ok(button(box,'Resume'));
  await act(async()=>{const speed=box.querySelector<HTMLSelectElement>('[aria-label="Preview reading speed"]')!;speed.value='0.9';speed.dispatchEvent(new Event('change',{bubbles:true}));});assert.equal(spoken.at(-1).rate,0.9);
  await act(async()=>{const details=box.querySelector('details')!;details.open=false;details.dispatchEvent(new Event('toggle'));});assert.equal(box.querySelector('[data-testid="book-preview-text"]'),null);
 }finally{await cleanup();}
});
test('native translation is user initiated and speech reads the displayed language',async()=>{
 let created=0;let destroyed=0;
 (dom.window as any).Translator={availability:async()=> 'available',create:async(opts:any)=>{created++;assert.equal(opts.sourceLanguage,'en');assert.equal(opts.targetLanguage,'es');return {translate:async(text:string)=>'Español: '+text,destroy(){destroyed++;}};}};
 const {box,cleanup}=await mount();
 try{
  assert.equal(created,0);await choose(box,'es');assert.equal(created,0,'selection alone must not download a model');
  assert.match(box.textContent||'',/Showing the English original/);
  await act(async()=>button(box,'Translate preview to Español').click());assert.equal(created,1);assert.equal(destroyed,1);
  assert.equal(box.querySelector('[data-testid="book-preview-text"]')?.getAttribute('lang'),'es');
  assert.match(box.querySelector('[data-testid="book-preview-text"]')?.textContent||'',/Español: Read the next verse/);
  await act(async()=>button(box,'Listen to automated voice · translated').click());assert.equal(spoken.at(-1).lang,'es-ES');assert.match(spoken.at(-1).text,/Español:/);
  await choose(box,'en');assert.equal(box.querySelector('[data-testid="book-preview-text"]')?.getAttribute('lang'),'en');assert.match(box.textContent||'',/Lucifer and the Fallen King/);
 }finally{await cleanup();}
});
test('Safari-style fallback preserves the original and offers the complete public preview in bounded parts',async()=>{
 delete (dom.window as any).Translator;const {box,cleanup}=await mount();
 try{
  await choose(box,'fr');const links=[...box.querySelectorAll<HTMLAnchorElement>('a[href^="https://translate.google.com/"]')];assert.ok(links.length);
  const shared=links.map(a=>new URL(a.href).searchParams.get('text')).join('');assert.equal(shared,[source.title,source.text,source.ending].join('\n\n'));
  assert.ok(links.every(a=>new URL(a.href).searchParams.get('tl')==='fr'));
  assert.equal(box.querySelector('[data-testid="book-preview-text"]')?.getAttribute('lang'),'en');assert.ok(button(box,'Listen to automated voice'));
  assert.match(box.textContent||'',/purchased PDF stays in English/);
 }finally{await cleanup();}
});
test('a superseded translation never overwrites a later language choice',async()=>{
 let resolve:((text:string)=>void)|undefined;
 (dom.window as any).Translator={availability:async()=> 'available',create:async()=>({translate:()=>new Promise<string>(r=>{resolve=r;}),destroy(){}})};
 const {box,cleanup}=await mount();
 try{
  await choose(box,'es');await act(async()=>button(box,'Translate preview to Español').click());assert.ok(resolve);
  await choose(box,'en');await act(async()=>resolve!('Obsolete translation'));
  assert.equal(box.querySelector('[data-testid="book-preview-text"]')?.getAttribute('lang'),'en');assert.ok(!box.textContent?.includes('Obsolete translation'));
 }finally{await cleanup();}
});
test('translation parts preserve long text and Unicode without losing any content',()=>{
 for(const value of ['long paragraph '.repeat(900),'中'.repeat(8000),'😀'.repeat(3000)]){const parts=screen.translationParts(value);assert.equal(parts.join(''),value);assert.ok(parts.every((p:string)=>p.length<=1801&&!/[\uD800-\uDBFF]$/.test(p)));}
});
test('a failed selected voice offers a user-initiated device-default retry',async()=>{
 delete (dom.window as any).Translator;const {box,cleanup}=await mount();
 try{
  await act(async()=>button(box,'Listen to automated voice').click());
  await act(async()=>spoken.at(-1).onerror({error:'synthesis-failed'}));
  assert.match(box.querySelector('[role="alert"]')?.textContent||'',/Unable to read aloud/);
  assert.ok(box.querySelector('a[href^="https://translate.google.com/"]'));
  await act(async()=>button(box,'Try device default voice').click());
  assert.equal(spoken.at(-1).voice,undefined);
  assert.match(box.textContent||'',/Reading preview aloud/);
 }finally{await cleanup();}
});
test('an unsupported speech engine still shows the error in the preview',async()=>{
 const engine=(dom.window as any).speechSynthesis;const {box,cleanup}=await mount();
 try{
  delete (dom.window as any).speechSynthesis;
  await act(async()=>button(box,'Listen to automated voice').click());
  assert.match(box.querySelector('[role="alert"]')?.textContent||'',/unavailable in this browser/);
  assert.ok(button(box,'Try device default voice'));
 }finally{(dom.window as any).speechSynthesis=engine;await cleanup();}
});
test('a stalled translation can be cancelled without losing the complete fallback',async()=>{
 (dom.window as any).Translator={availability:async()=> 'downloadable',create:()=>new Promise(()=>{})};
 const {box,cleanup}=await mount();
 try{
  await choose(box,'es');await act(async()=>button(box,'Translate preview to Español').click());
  assert.ok(box.querySelector('a[href^="https://translate.google.com/"]'));
  await act(async()=>button(box,'Cancel translation').click());
  assert.ok(button(box,'Listen to automated voice'));
  assert.match(box.textContent||'',/Translation cancelled/);
 }finally{await cleanup();}
});
test('closing the sample cancels a pending translation and permits a fresh attempt',async()=>{
 (dom.window as any).Translator={availability:async()=> 'downloadable',create:()=>new Promise(()=>{})};
 const {box,cleanup}=await mount();
 try{
  await choose(box,'es');await act(async()=>button(box,'Translate preview to Español').click());
  await act(async()=>{const details=box.querySelector('details')!;details.open=false;details.dispatchEvent(new Event('toggle'));});
  await act(async()=>{const details=box.querySelector('details')!;details.open=true;details.dispatchEvent(new Event('toggle'));});
  assert.equal(button(box,'Translate preview to Español').disabled,false);
  assert.match(box.textContent||'',/Translation cancelled/);
 }finally{await cleanup();}
});
after(()=>dom.window.close());


