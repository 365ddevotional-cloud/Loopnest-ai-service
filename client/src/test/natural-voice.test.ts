import {test,after} from 'node:test';import assert from 'node:assert/strict';import {mkdirSync} from 'node:fs';import path from 'node:path';import {pathToFileURL} from 'node:url';
import React,{act} from 'react';import {JSDOM} from 'jsdom';import {build} from 'esbuild';
const dom=new JSDOM('<html><body></body></html>',{url:'https://example.invalid/shop/natural-voice'});
for(const key of ['window','document','navigator','location','HTMLElement','Element','Node','Event','MutationObserver','CustomEvent','localStorage'])Object.defineProperty(globalThis,key,{configurable:true,value:(dom.window as any)[key]});
Object.assign(globalThis,{React,IS_REACT_ACT_ENVIRONMENT:true});
Object.assign(globalThis,{addEventListener:dom.window.addEventListener.bind(dom.window),removeEventListener:dom.window.removeEventListener.bind(dom.window)});
const {QueryClient,QueryClientProvider}=await import('@tanstack/react-query');
let active=false,paused=0;const calls:string[]=[];
(globalThis as any).naturalUser={user:{uid:'customer',email:'customer@example.invalid'},emailVerified:true,getIdToken:async()=> 'fixture'};
Object.defineProperty(dom.window.HTMLMediaElement.prototype,'pause',{value(){paused++;},configurable:true});Object.defineProperty(dom.window.HTMLMediaElement.prototype,'play',{value:async()=>{},configurable:true});
Object.defineProperty(dom.window.HTMLMediaElement.prototype,'readyState',{get(){return 4;},configurable:true});
Object.defineProperty(dom.window.HTMLMediaElement.prototype,'load',{value(){},configurable:true});
globalThis.fetch=(async(input:any)=>{const url=String(input);calls.push(url);const data=url.endsWith('/status')?{enabled:true,active,monthlyCents:499,currency:'USD',trialDays:0,voice:'Sola'}:url.endsWith('/combo-preview')?{currency:'NGN',country:'NG',estimateMajor:8000,available:false,goldAvailable:false,offers:{audiobook:{currency:'NGN',amount:400000},gold:{currency:'NGN',amount:400000},combo:{currency:'NGN',amount:800000}}}:url.endsWith('/library')?[{id:'book',title:'Before Eden'}]:url.endsWith('/audio')?{url:'https://example.invalid/saved-audio.mp3',voice:'Sola'}:{paragraphs:[{id:'p1',text:'Jesus is our Advocate.'}]};return {ok:true,json:async()=>data} as any;}) as any;
const directory=path.resolve('node_modules/.cache/natural-voice-ui');mkdirSync(directory,{recursive:true});const file=path.join(directory,'screen.mjs');
await build({stdin:{contents:`export {NaturalVoicePreview} from '@/components/NaturalVoicePreview';export {default as NaturalVoiceLibrary} from '@/pages/NaturalVoiceLibrary';`,resolveDir:process.cwd(),loader:'tsx'},outfile:file,bundle:true,format:'esm',platform:'node',jsx:'automatic',tsconfig:'tsconfig.json',external:['lucide-react','react','react/*','react-dom','react-dom/*','@tanstack/react-query','wouter'],plugins:[{name:'account-and-display-adapters',setup(b){b.onResolve({filter:/contexts\/UserContext|components\/ui\/button|lib\/android-reader/},args=>({path:args.path,namespace:'adapter'}));b.onLoad({filter:/.*/,namespace:'adapter'},args=>({contents:args.path.includes('UserContext')?'export const useUser=()=>globalThis.naturalUser;':args.path.includes('android-reader')?'export const isAndroidReader=()=>false;':`import React from 'react';export const Button=({children,asChild,...props})=>React.createElement('button',props,children);`}));}}]});
const screen=await import(pathToFileURL(file).href);const {createRoot}=await import('react-dom/client');
async function mount(component:any){const box=document.createElement('div');document.body.append(box);const root=createRoot(box);const client=new QueryClient({defaultOptions:{queries:{retry:false,gcTime:0},mutations:{retry:false}}});const render=async()=>{await act(async()=>root.render(React.createElement(QueryClientProvider,{client},React.createElement(component,{productId:'book'}))));await act(async()=>{await new Promise(r=>setTimeout(r,20));});};await render();return {box,render,cleanup:async()=>{await act(async()=>root.unmount());client.clear();box.remove();}};}
test('natural-voice preview requires subscription and never generates audio for an unpaid visitor',async()=>{
 active=false;calls.length=0;const {box,cleanup}=await mount(screen.NaturalVoicePreview);try{assert.match(box.textContent||'',/\$4\.99\/month/);assert.ok(!box.textContent?.includes('Listen to Sophia'));assert.ok(!calls.some(x=>x.endsWith('/audio')));}finally{await cleanup();}
});
test('paid preview plays saved audio and switching accounts removes playback access',async()=>{
 active=true;const {box,render,cleanup}=await mount(screen.NaturalVoicePreview);
 try{
  const button=[...box.querySelectorAll('button')].find(x=>x.textContent==='Listen to Sophia');assert.ok(button);await act(async()=>button.click());await act(async()=>{await new Promise(r=>setTimeout(r,20));});assert.ok(box.querySelector('audio')?.src.includes('saved-audio'));
  const previous=paused;active=false;(globalThis as any).naturalUser={user:{uid:'other',email:'other@example.invalid'},emailVerified:true,getIdToken:async()=> 'other-fixture'};await render();assert.ok(!box.querySelector('audio'));assert.ok(paused>previous);assert.match(box.textContent||'',/\$4\.99\/month/);
 }finally{await cleanup();}
});
test('the monthly plan explains recurring price, no trial, and preparation limits before purchase',async()=>{
 active=false;const {box,cleanup}=await mount(screen.NaturalVoiceLibrary);try{assert.match(box.textContent||'',/4,000\.00 per month/);assert.match(box.textContent||'',/No free trial/);assert.ok(box.textContent?.includes('Digitally narrated'));assert.ok(box.textContent?.includes('Audiobook Membership'));assert.ok(!box.textContent?.includes('AI narrator'));assert.match(box.textContent||'',/saved audio remains available/);const subscribe=[...box.querySelectorAll('button')].find(x=>x.textContent?.includes('Subscribe for'));assert.ok(subscribe);assert.equal(subscribe.disabled,true);}finally{await cleanup();}
});
test('combo preview displays price, MP4 eligibility and does not offer checkout before launch',async()=>{
 active=false;const {box,cleanup}=await mount(screen.NaturalVoiceLibrary);try{assert.match(box.textContent||'',/8,000\.00 per month/);assert.match(box.textContent||'',/MP3 and MP4/);assert.match(box.textContent||'',/Enrollment is temporarily unavailable/);assert.match(box.textContent||'',/8,000/);assert.ok(box.querySelector('option[value=combo]')?.hasAttribute('disabled'));}finally{await cleanup();}
});
after(()=>dom.window.close());
