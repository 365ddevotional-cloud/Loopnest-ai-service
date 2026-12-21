import {useEffect,useRef,useState} from 'react';
import {useQuery} from '@tanstack/react-query';
import {Link} from 'wouter';
import {useUser} from '@/contexts/UserContext';
import {NATURAL_VOICE_PATH,type NaturalVoiceStatus} from '@shared/natural-voice';
import type {ReaderParagraph} from '@shared/shop-audiobook';
import {isAndroidReader} from '@/lib/android-reader';

export function NaturalVoicePreview({productId}:{productId:string}){
 const {user,getIdToken}=useUser();
 const [error,setError]=useState('');const [busy,setBusy]=useState(false);const [index,setIndex]=useState(0);
 const player=useRef<HTMLAudioElement>(null);const parts=useRef<ReaderParagraph[]>([]);const version=useRef(0);
 const [source,setSource]=useState('');
 const [voice,setVoice]=useState('Sola');
 async function call(path:string,body?:object){
  const token=await getIdToken();const res=await fetch('/api/natural-voice/'+path,{method:body?'POST':'GET',headers:{...(token?{Authorization:`Bearer ${token}`}:{ }),...(body?{'Content-Type':'application/json'}:{})},body:body?JSON.stringify(body):undefined});
  const data=await res.json();if(!res.ok)throw Error(data.message||'Natural voice is unavailable.');return data;
 }
 const access=useQuery<NaturalVoiceStatus>({queryKey:['natural-voice',user?.uid],queryFn:()=>call('status'),retry:false,staleTime:15000});
 useEffect(()=>{const media=player.current;return()=>media?.pause();},[access.data?.active,productId,user?.uid]);
 useEffect(()=>{version.current++;parts.current=[];setSource('');setBusy(false);setError('');return()=>{version.current++;player.current?.pause();};},[productId,user?.uid]);
 async function play(next=0){
  const current=++version.current;setBusy(true);setError('');player.current?.pause();
  try{
   if(!parts.current.length){const sample=await call('previews/'+encodeURIComponent(productId));if(current!==version.current)return;parts.current=sample.paragraphs;}
   const paragraph=parts.current[next];if(!paragraph)return;
   const result=await call('previews/'+encodeURIComponent(productId)+'/audio',{paragraphId:paragraph.id});if(current!==version.current)return;
   if(result.pending){setError('This recording is being prepared. Tap Listen with Sola again shortly.');return;}
   setIndex(next);setSource(result.url);setVoice(result.voice||'Natural English voice');
   if(player.current){player.current.src=result.url;try{await player.current.play();}catch{setError('Your natural-voice recording is ready. Tap the audio player’s Play button.');}}
  }catch(e){if(current===version.current)setError(e instanceof Error?e.message:'Natural voice is unavailable.');}finally{if(current===version.current)setBusy(false);}
 }
 return <section className="my-4 rounded-lg border border-orange-300 p-3" aria-label="Natural voice preview">
  <p className="font-semibold">Natural voice · {voice}</p>
  <p className="mt-1 text-sm">Warm, realistic English narration with Sola. Saved recordings are reused for future listeners. New sections may wait when the voice allowance is exhausted.</p>
  {access.data?.active?<>
   <button type="button" className="mt-3 min-h-11 rounded-md border px-3 font-semibold" disabled={busy} onClick={()=>void play(0)}>{busy?'Preparing Sola…':'Listen with Sola'}</button>
   <audio ref={player} controls className={source?'mt-3 w-full':'hidden'} onEnded={()=>{if(index+1<parts.current.length)void play(index+1);}} onError={()=>setError('The recording could not load. Tap Listen with Sola to request a fresh link.')}/>
   {source&&<p className="text-xs">Part {index+1} of {parts.current.length} · Natural voice</p>}
  </>:<Link href={NATURAL_VOICE_PATH} className="mt-3 inline-flex min-h-11 items-center rounded-md border px-3 font-semibold">{isAndroidReader()?'Natural Voice subscriber access':'Choose natural voice · $8.99/month'}</Link>}
  {error&&<p role="status" className="mt-2 text-sm">{error}</p>}
 </section>;
}
