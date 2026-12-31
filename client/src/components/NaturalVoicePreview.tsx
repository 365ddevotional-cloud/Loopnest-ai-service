import {Volume2} from 'lucide-react';
import {SholaPlayer} from './SholaPlayer';
import {useQuery} from '@tanstack/react-query';
import {Link} from 'wouter';
import {useUser} from '@/contexts/UserContext';
import {NATURAL_VOICE_PATH,NATURAL_VOICE_MONTHLY_LABEL,type NaturalVoiceStatus} from '@shared/natural-voice';

import {isAndroidReader} from '@/lib/android-reader';

export function NaturalVoicePreview({productId,onStart}:{productId:string;onStart?:()=>void}){
 const {user,getIdToken}=useUser();
 async function call(path:string,body?:object,signal?:AbortSignal){
  const token=await getIdToken();const res=await fetch('/api/natural-voice/'+path,{signal,method:body?'POST':'GET',headers:{...(token?{Authorization:`Bearer ${token}`}:{ }),...(body?{'Content-Type':'application/json'}:{})},body:body?JSON.stringify(body):undefined});
  const data=await res.json();if(!res.ok)throw Object.assign(Error(data.message||'Natural voice is unavailable.'),{status:res.status});return data;
 }
 const access=useQuery<NaturalVoiceStatus>({queryKey:['natural-voice',user?.uid],queryFn:()=>call('status'),retry:false,staleTime:15000});

 const path='previews/'+encodeURIComponent(productId);
 return <section className="my-4 rounded-xl border border-orange-300 p-3" aria-label="Natural voice preview">
  <p className="flex items-center gap-2 font-semibold"><Volume2 size={18} aria-hidden/>Natural voice (Narrator – Sophia)</p>
  <p className="mb-3 mt-1 text-sm">AI narration in English. We prepare up to four sections before playback and keep loading as you listen.</p>
  {access.data?.active?<SholaPlayer key={productId+':'+user?.uid} onStart={onStart}
   load={async()=>(await call(path)).paragraphs}
   request={(paragraphId,signal)=>call(path+'/audio',{paragraphId},signal)}/>
   :<Link href={NATURAL_VOICE_PATH} className="inline-flex min-h-11 items-center gap-2 rounded-md border px-3 font-semibold"><Volume2 size={18} aria-hidden/>{isAndroidReader()?'Natural Voice subscriber access':`Choose natural voice · ${NATURAL_VOICE_MONTHLY_LABEL}/month`}</Link>}
 </section>;
}
