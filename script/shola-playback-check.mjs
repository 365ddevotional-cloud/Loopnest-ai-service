import {build} from 'esbuild';
import assert from 'node:assert/strict';
import {createServer} from 'node:http';
const {chromium,webkit}=await import(process.env.PLAYWRIGHT_MODULE);
const app=await build({stdin:{contents:`
import {createRoot} from 'react-dom/client';
import {SholaPlayer} from './client/src/components/SholaPlayer';
const calls=[];let active=0,peak=0;
window.stats={calls,sections:[],peak:0};
const test=location.search.slice(1);
const parts=Array.from({length:29},(_,i)=>({id:String(i+1),text:'Passage '+(i+1)}));
async function request(id,signal){
 calls.push(id);active++;window.stats.peak=Math.max(window.stats.peak,active);
 await new Promise(r=>setTimeout(r,35));active--;
 if(test==='quota'&&id==='2')return {queued:true,pending:true};
 if(test==='delay'&&id==='9'&&calls.filter(x=>x===id).length===1)return {pending:true};
 return {url:'/sound/'+test+'/'+id};
}
createRoot(document.getElementById('root')).render(<SholaPlayer parts={parts} request={request} onSection={i=>window.stats.sections.push(i+1)}/>);
`,loader:'tsx',resolveDir:process.cwd()},write:false,bundle:true,jsx:'automatic',define:{'process.env.NODE_ENV':'"production"'}});
function wav(seconds){
 const size=16000*seconds,b=Buffer.alloc(44+size);
 b.write('RIFF');b.writeUInt32LE(size+36,4);b.write('WAVEfmt ',8);b.writeUInt32LE(16,16);
 b.writeUInt16LE(1,20);b.writeUInt16LE(1,22);b.writeUInt32LE(8000,24);b.writeUInt32LE(16000,28);
 b.writeUInt16LE(2,32);b.writeUInt16LE(16,34);b.write('data',36);b.writeUInt32LE(size,40);
 for(let i=0;i<size/2;i++)b.writeInt16LE(Math.round(100*Math.sin(i*0.15)),44+i*2);
 return b;
}
const short=wav(.35),long=wav(45);
const server=createServer((req,res)=>{
 if(req.url==='/bundle.js'){res.setHeader('content-type','text/javascript');res.end(app.outputFiles[0].contents);}
 else if(req.url.startsWith('/sound/')){res.setHeader('content-type','audio/wav');const data=req.url.startsWith('/sound/seek/')?long:short;
 res.setHeader('Accept-Ranges','bytes');
 const range=/^bytes=(\d+)-(\d*)/.exec(req.headers.range||'');
 if(range){
  const start=Number(range[1]),end=Math.min(data.length-1,Number(range[2]||data.length-1));
  if(start>end){res.writeHead(416,{'Content-Range':'bytes */'+data.length});res.end();return;}
  res.writeHead(206,{'Content-Length':end-start+1,'Content-Range':'bytes '+start+'-'+end+'/'+data.length});
  res.end(data.subarray(start,end+1));
 }else {res.setHeader('Content-Length',data.length);res.end(data);}}
 else{res.setHeader('content-type','text/html');res.end('<div id="root"></div><script src="/bundle.js"></script>');}
});
await new Promise(r=>server.listen(0,'127.0.0.1',r));
const base='http://127.0.0.1:'+server.address().port+'/?';
try{
for(const engine of [chromium,webkit]){
 const browser=await engine.launch({headless:true});
 const page=await browser.newPage({viewport:{width:390,height:844}});
 page.on('pageerror',e=>console.log('Error',e.message));
 const click=name=>page.getByRole('button',{name,exact:true}).click({timeout:6000});
 try{
  await page.goto(base+'delay');await click('Listen to Sophia');
  await page.getByText('Listening complete.').waitFor({timeout:45000});
  const stats=await page.evaluate(()=>window.stats);
  assert.deepEqual(stats.sections,Array.from({length:29},(_,i)=>i+1));assert.equal(stats.peak,2);
  assert.equal(stats.calls.filter(x=>x==='9').length,2);
  console.log(engine.name(),'all 29 in sequence with temporary delay at 9, two requests maximum');
  await page.goto(base+'seek');await click('Listen to Sophia');await click('Pause');
  assert.equal(await page.locator('audio').evaluate(a=>a.duration),45);await click('Forward 15 seconds');assert.ok(await page.locator('audio').evaluate(a=>a.currentTime>=15));
  await click('Rewind 15 seconds');assert.ok(await page.locator('audio').evaluate(a=>a.currentTime<3));
  await click('Resume');await click('Next section');await page.getByText('Section 2 of 29').waitFor();await click('Previous section');
  await page.getByText('Section 1 of 29').waitFor();
  console.log(engine.name(),'seek, pause/resume, next/previous passed');
  await page.addInitScript(()=>{
    window.readAloud=[];
    Object.defineProperty(window,'SpeechSynthesisUtterance',{value:class{constructor(text){this.text=text}}});
    Object.defineProperty(window,'speechSynthesis',{value:{cancel(){},resume(){},pause(){},speak(part){window.readAloud.push(part.text);setTimeout(()=>part.onend(),10)}}});
  });
  await page.goto(base+'quota');await click('Listen to Sophia');
  await page.getByText(/free voice allowance/).waitFor({timeout:7000});
  assert.deepEqual(await page.evaluate(()=>window.stats.sections),[1,2]);
  await click('Continue with automated voice from section 2');
  await page.getByText('Listening complete.').waitFor({timeout:6000});
  assert.deepEqual(await page.evaluate(()=>window.readAloud),Array.from({length:28},(_,i)=>'Passage '+(i+2)));
  await page.goto(base+'quota');await page.getByRole('checkbox').check();await click('Listen to Sophia');
  await page.getByText('Listening complete.').waitFor({timeout:8000});
  assert.deepEqual(await page.evaluate(()=>window.readAloud),Array.from({length:28},(_,i)=>'Passage '+(i+2)));
  console.log(engine.name(),'quota pause preserved section 2, manual and opt-in device fallback passed');
 }catch(e){console.log(await page.locator('body').innerText(),await page.evaluate(()=>window.stats));throw e;}
 finally{await browser.close();}
}
}finally{server.close();}
