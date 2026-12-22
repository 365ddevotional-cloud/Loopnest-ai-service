import {forwardRef,useEffect,useImperativeHandle,useRef,useState} from 'react';
import {Volume2,Pause,Play,RotateCcw,RotateCw,SkipBack,SkipForward,X} from 'lucide-react';

type Part={id:string;text?:string};
type Recording={url?:string;pending?:boolean;queued?:boolean};
type Props={
 parts?:Part[]; load?:()=>Promise<Part[]>; request:(id:string,signal:AbortSignal)=>Promise<Recording>;
 initial?:number; seconds?:number; rate?:number; onRate?:(speed:number)=>void;
 onSection?:(index:number)=>void; onStart?:()=>void; onPauseSave?:()=>void;
};
export type SholaHandle={jump:(index:number)=>void; pause:()=>void; seconds:()=>number};
type Clip={url:string;until:number;release:()=>void};
const control='inline-flex min-h-11 min-w-11 items-center justify-center gap-1 rounded-xl border px-2 text-sm font-medium disabled:opacity-40';
const clock=(s:number)=>Math.floor(s/60)+':'+String(Math.floor(s%60)).padStart(2,'0');

// Warm the same signed media URL the player uses. Native media loading
// supports range requests and private stores without cross-origin fetch.
// Renew before the two-minute signature expires, even during long sections.
async function preload(url:string,signal:AbortSignal,direct:boolean):Promise<Clip>{
 const until=Date.now()+90000;
 if(direct)return {url,until,release:()=>{}};
 const media=new window.Audio();
 media.preload='auto';
 const release=()=>{media.pause();media.removeAttribute('src');};
 await new Promise<void>(resolve=>{
  const finish=()=>{
   clearTimeout(timeout);media.oncanplaythrough=null;media.onerror=null;
   signal.removeEventListener('abort',finish);resolve();
  };
  // iOS may defer hidden media until a tap. Never block the queue on it.
  const timeout=setTimeout(finish,3500);
  media.oncanplaythrough=finish;media.onerror=finish;
  signal.addEventListener('abort',finish,{once:true});media.src=url;
  if(signal.aborted||media.readyState===4)finish();
 });
 return {url,until,release};
}

export const SholaPlayer=forwardRef<SholaHandle,Props>(function SholaPlayer(props,ref){
 const latest=useRef(props);latest.current=props;
 const audio=useRef<HTMLAudioElement>(null);
 const [state,setState]=useState<'idle'|'loading'|'playing'|'paused'|'done'|'error'>('idle');
 const [device,setDevice]=useState(false);
 const auto=useRef(false);
 const speech=useRef<SpeechSynthesisUtterance|null>(null);
 const [message,setMessage]=useState('');
 const [index,setIndex]=useState(props.initial??0);
 const [count,setCount]=useState(props.parts?.length??0);
 const [time,setTime]=useState(props.seconds??0),[duration,setDuration]=useState(0);
 const [speed,setSpeed]=useState(props.rate??1);
 const session=useRef({parts:props.parts??[],at:props.initial??0,offset:props.seconds??0,
  selected:-1,run:0,rate:props.rate??1,clips:new Map<number,Clip>(),playing:false,
  requests:new Map<number,AbortController>(),errors:new Map<number,string>(),attempts:new Map<number,number>(),
  retry:new Map<number,number>(),timer:undefined as ReturnType<typeof setTimeout>|undefined,
  deadline:0,started:false,loading:false,repaired:false}).current;

 function position(){return session.selected===session.at&&audio.current?.readyState?audio.current.currentTime:session.offset;}
 function stop(){
  session.run++;session.playing=false;
  if(speech.current){speech.current=null;window.speechSynthesis?.cancel();}session.loading=false;clearTimeout(session.timer);
  for(const c of session.requests.values())c.abort();
  session.requests.clear();session.retry.clear();session.attempts.clear();session.errors.clear();
  audio.current?.pause();
 }
 function pause(){
  session.offset=position();stop();setState('paused');setMessage('');latest.current.onPauseSave?.();
 }
 useImperativeHandle(ref,()=>({jump:i=>void start(i),pause,seconds:position}));
 useEffect(()=>{const el=audio.current;return()=>{stop();el?.pause();el?.removeAttribute('src');
  for(const clip of session.clips.values())clip.release();session.clips.clear();
 };},[]);
 function automated(i:number){
  const text=session.parts[i]?.text;
  if(!text||!window.speechSynthesis||!window.SpeechSynthesisUtterance){
   stop();setDevice(false);setState('error');setMessage('Device speech is unavailable here. Retry Sophia later.');return;
  }
  stop();latest.current.onStart?.();session.at=i;session.selected=-1;session.offset=0;
  setTime(0);setDuration(0);setIndex(i);setDevice(true);setState('playing');setMessage('Automated voice · Section '+(i+1)+' of '+session.parts.length);
  latest.current.onSection?.(i);
  const run=session.run;
  const chunks=text.match(/[\s\S]{1,170}(?:\s+|$)|[\s\S]{1,170}/g)??[text];
  function speak(n:number){
   if(run!==session.run)return;
   const part=new window.SpeechSynthesisUtterance(chunks[n]);
   speech.current=part;part.lang='en-US';part.rate=session.rate;
   part.onend=()=>{
    if(run!==session.run)return;
    speech.current=null;
    if(n+1<chunks.length)speak(n+1);
    else if(i+1<session.parts.length)automated(i+1);
    else{setDevice(false);setState('done');setMessage('Listening complete.');latest.current.onPauseSave?.();}
   };
   part.onerror=()=>{if(run===session.run){speech.current=null;setDevice(false);setState('error');setMessage('Device speech stopped. Try the automated voice again or retry Sophia.');}};
   window.speechSynthesis.speak(part);
  }
  window.speechSynthesis.resume();speak(0);
 }
 function failure(message:string){
  if(auto.current&&/allowance|queued/i.test(message)&&session.parts[session.at]?.text){automated(session.at);return;}
  stop();setState('error');setMessage(message);
 }
 function drop(i:number){session.clips.get(i)?.release();session.clips.delete(i);}
 function clip(i:number){
  const c=session.clips.get(i);
  if(c&&c.until<=Date.now()&&session.selected!==i){drop(i);return;}
  return c;
 }
 async function prepare(i:number,run:number){
  const controller=new AbortController();session.requests.set(i,controller);
  const timeout=setTimeout(()=>controller.abort(),35000);
  try{
   const result=await latest.current.request(session.parts[i].id,controller.signal);
   if(run!==session.run)return;
   if(result.queued){session.errors.set(i,'The free voice allowance has been reached. This section is queued. Retry here after the allowance resets.');return;}
   if(result.pending){
    const tries=(session.attempts.get(i)??0)+1;session.attempts.set(i,tries);
    if(tries>=45){session.errors.set(i,'This section is taking longer than expected. Retry here or choose another section.');return;}
    session.retry.set(i,Date.now()+2000);return;}
   if(!result.url)throw Error('No recording was returned.');
   const ready=await preload(result.url,controller.signal,session.repaired&&i===session.at);
   if(run!==session.run){ready.release();return;}
   session.clips.set(i,ready);
  }catch(e:any){
   if(run!==session.run)return;
   const n=(session.attempts.get(i)??0)+1;session.attempts.set(i,n);
   if(n<4&&(!e.status||e.status>=500))session.retry.set(i,Date.now()+n*1500);
   else session.errors.set(i,e.status?e.message:'Connection interrupted. Retry this section to continue.');
  }finally{
   clearTimeout(timeout);
   if(run===session.run){session.requests.delete(i);pump(run);}
  }
 }
 function pump(run:number){
  if(run!==session.run||!session.playing)return;
  clearTimeout(session.timer);
  const at=session.at,total=session.parts.length,end=Math.min(total,at+5);
  for(const i of session.clips.keys())if(i<at-1||i>=end)drop(i);
  if(session.errors.has(at)){failure(session.errors.get(at)!);return;}
  let ready=0;
  for(let i=at;i<end;i++){
   if(session.errors.has(i))break;
   if(clip(i)){if(i===at+ready)ready++;continue;}
   if(!session.requests.has(i)&&session.requests.size<2&&(session.retry.get(i)??0)<=Date.now())void prepare(i,run);
  }
  if(!session.started){
   const target=Math.min(4,total-at),left=Math.ceil((session.deadline-Date.now())/1000);
   if(ready&&(ready>=target||left<=0||session.errors.has(at+ready))){
    session.started=true;void playReady(run);
   }else{
    setMessage(left>0?'Preparing Sophia · '+ready+' of '+target+' ready · up to '+left+'s':'Preparing section '+(at+1)+' · continuing automatically');
   }
  }
  if(ready<end-at&&!session.errors.has(at+ready))session.timer=setTimeout(()=>pump(run),500);
  else if(ready>1)session.timer=setTimeout(()=>pump(run),15000);
 }
 async function playReady(run:number){
  const el=audio.current;if(!el)return;
  if(session.selected!==session.at){
   session.selected=session.at;el.src=session.clips.get(session.at)!.url;el.load();
  }else if(el.ended)el.currentTime=0;
  el.playbackRate=session.rate;
  try{
   await el.play();
   if(run===session.run){session.loading=false;setState('playing');setMessage('');}
  }catch(e:any){
   if(run!==session.run)return;
   if(e.name==='NotAllowedError'){stop();setState('paused');setMessage('Sophia is ready. Tap Resume to listen.');}
   else repair(e.name);
  }
 }
 function repair(reason:string){
  console.warn('Sophia playback',reason,audio.current?.error?.code,session.at+1);
  if(!session.playing||session.selected!==session.at)return;
  const offset=position();session.offset=offset;
  drop(session.at);session.selected=-1;
  if(session.repaired){failure('This recording could not load. Retry this section. ('+reason+')');return;}
  void start(session.at,offset,true);
 }
 async function start(i:number,offset=0,repairing=false){
  stop();setDevice(false);latest.current.onStart?.();
  const run=session.run;session.playing=true;session.loading=true;session.repaired=repairing;
  session.at=i;session.offset=offset;session.started=false;session.deadline=repairing?0:Date.now()+30000;
  setIndex(i);setTime(offset);setDuration(0);setState('loading');setMessage('Preparing Sophia…');
  session.selected=-1;
  try{
   if(!session.parts.length){
    const parts=await latest.current.load?.();
    if(run!==session.run)return;
    if(!parts?.length)throw Error('No recording is available for this sample.');
    session.parts=parts;setCount(parts.length);
   }
   latest.current.onSection?.(i);pump(run);
  }catch(e:any){if(run===session.run)failure(e.message);}
 }
 function toggle(){
  if(device){
   if(state==='playing'){window.speechSynthesis.pause();setState('paused');latest.current.onPauseSave?.();}
   else{window.speechSynthesis.resume();setState('playing');}
   return;
  }
  if(session.playing){pause();return;}
  if(state==='done'){void start(0);return;}
  if(state==='error'||session.selected!==session.at||!audio.current?.src){void start(session.at,session.offset);return;}
  latest.current.onStart?.();session.playing=true;session.started=true;setState('loading');
  void playReady(session.run);pump(session.run);
 }
 function advance(){
  if(!session.playing||!audio.current?.ended)return;
  if(session.at+1>=session.parts.length){stop();setState('done');setMessage('Listening complete.');latest.current.onPauseSave?.();return;}
  session.loading=true;session.at++;session.offset=0;session.started=false;session.repaired=false;session.deadline=0;
  session.selected=-1;setTime(0);setDuration(0);setIndex(session.at);setState('loading');
  latest.current.onSection?.(session.at);pump(session.run);
 }
 function seek(n:number){
  if(!audio.current||!duration)return;
  const t=Math.max(0,Math.min(duration,n));audio.current.currentTime=t;setTime(t);session.offset=t;
 }
 const busy=state==='loading',live=state==='playing';
 const label=busy?'Cancel':live?'Pause':state==='paused'?'Resume':state==='error'?'Retry section':state==='done'?'Replay':'Listen to Sophia';
 return <div className="space-y-2 text-sm leading-normal">
  <audio ref={audio} preload="auto" onEnded={advance} onError={()=>{if(audio.current?.error)repair('media '+audio.current.error.code);}}
   onLoadedMetadata={e=>{const a=e.currentTarget;if(session.selected!==session.at||!Number.isFinite(a.duration))return;
    setDuration(a.duration);a.playbackRate=session.rate;a.currentTime=Math.min(session.offset,Math.max(0,a.duration-.05));}}
   onTimeUpdate={e=>{if(session.selected===session.at)setTime(e.currentTarget.currentTime);}}
   onPause={e=>{if(session.playing&&!session.loading&&!e.currentTarget.ended&&session.started&&!e.currentTarget.error&&e.currentTarget.paused&&e.currentTarget.readyState>=2)pause();}}/>
  <div className="flex items-center justify-between gap-2">
   <button type="button" onClick={toggle} className="inline-flex min-h-11 items-center justify-center gap-2 rounded-xl bg-orange-700 px-3 font-semibold text-white">
    {busy?<X size={18} aria-hidden/>:live?<Pause size={18} aria-hidden/>:state==='paused'?<Play size={18} aria-hidden/>:<Volume2 size={19} aria-hidden/>}{label}
   </button>
   <select aria-label="Sophia playback speed" className="min-h-11 rounded-lg border bg-background px-2" value={speed} onChange={e=>{const s=Number(e.target.value);session.rate=s;setSpeed(s);if(audio.current)audio.current.playbackRate=s;latest.current.onRate?.(s);}}>
    {[.75,.9,1,1.25,1.5,1.75,2].map(s=><option key={s} value={s}>{s}×</option>)}
   </select>
  </div>
  {state==='idle'&&<label className="flex min-h-9 items-center gap-2 text-xs"><input className="h-4 w-4 accent-orange-700" type="checkbox" defaultChecked={auto.current} onChange={e=>auto.current=e.target.checked}/>Continue with automated voice if Sophia runs out of free recordings</label>}
  {state==='error'&&session.parts[index]?.text&&<button type="button" className={control+' w-full'} onClick={()=>automated(index)}><Volume2 aria-hidden size={18}/>Continue with automated voice from section {index+1}</button>}
  {device&&<button type="button" className={control} onClick={()=>void start(index)}><Volume2 aria-hidden size={18}/>Retry Sophia here</button>}
  {count>0&&!device&&<>
   <div className="flex items-center justify-between text-xs tabular-nums"><span>Section {index+1} of {count}</span><span>{clock(time)} / {duration?clock(duration):'–:––'}</span></div>
   <input type="range" aria-label="Position in section" className="block h-5 w-full accent-orange-600" min={0} max={duration||1} step={.1} value={Math.min(time,duration)} disabled={!duration} onChange={e=>seek(Number(e.target.value))}/>
   <div className="flex items-center justify-between gap-1">
    <button type="button" className={control} aria-label="Previous section" disabled={!index} onClick={()=>void start(index-1)}><SkipBack size={18}/></button>
    <button type="button" className={control} aria-label="Rewind 15 seconds" disabled={!duration} onClick={()=>seek(position()-15)}><RotateCcw size={17}/>15s</button>
    <button type="button" className={control} aria-label="Forward 15 seconds" disabled={!duration} onClick={()=>seek(position()+15)}><RotateCw size={17}/>15s</button>
    <button type="button" className={control} aria-label="Next section" disabled={index+1>=count} onClick={()=>void start(index+1)}><SkipForward size={18}/></button>
   </div>
  </>}
  <p role="status" className="text-xs">{message}</p>
 </div>;
});
