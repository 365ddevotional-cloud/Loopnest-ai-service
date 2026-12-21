import {Volume2} from 'lucide-react';
import {useEffect,useRef,useState} from 'react';
import {BookOpen} from 'lucide-react';
import {NaturalVoicePreview} from '@/components/NaturalVoicePreview';
import {useAudioReader} from '@/hooks/useAudioReader';
import {READING_LANGUAGES} from '@shared/reading-languages';
import {externalPreviewTranslation,previewTranslationAPI,translationParts,type PreviewTranslator} from '@/lib/book-preview-language';

type Props={productId:string;title:string;text:string;ending?:string;quote?:string;initialOpen?:boolean};
type Language=typeof READING_LANGUAGES[number]['code'];

export function BookPreviewReader({productId,title,text,ending,quote,initialOpen=false}:Props){
  const [language,setLanguage]=useState<Language>('en');
  const [shown,setShown]=useState({language:'en',title,text,ending:ending||'',quote:quote||''});
  const [availability,setAvailability]=useState('checking');
  const [busy,setBusy]=useState(false);
  const [notice,setNotice]=useState('');
  const [open,setOpen]=useState(initialOpen);
  const [started,setStarted]=useState(false);
  const revision=useRef(0);const [voiceSession,setVoiceSession]=useState(0);
  const abort=useRef<AbortController>();
  const translator=useRef<PreviewTranslator>();
  const translationTimer=useRef<ReturnType<typeof setTimeout>>();
  const audio=useAudioReader();
  const audioLabel=`Book preview · ${productId} · ${shown.language}`;
  const ownsAudio=audio.currentLabel===audioLabel;
  const audioSnapshot=useRef(audio);audioSnapshot.current=audio;
  const translated=shown.language!=='en';
  const cancel=()=>{revision.current++;clearTimeout(translationTimer.current);abort.current?.abort();translator.current?.destroy();translator.current=undefined;};

  useEffect(()=>{
    let active=true;
    const api=previewTranslationAPI();
    if(language==='en'){setAvailability('original');return;}
    setAvailability('checking');
    if(!api){setAvailability('unavailable');return;}
    const timeout=setTimeout(()=>{if(active){active=false;setAvailability('unavailable');}},10000);
    api.availability({sourceLanguage:'en',targetLanguage:language})
      .then(result=>{clearTimeout(timeout);if(active)setAvailability(result);})
      .catch(()=>{clearTimeout(timeout);if(active)setAvailability('unavailable');});
    return()=>{active=false;clearTimeout(timeout);};
  },[language]);

  useEffect(()=>()=>{
    cancel();
    const current=audioSnapshot.current;
    if(current.currentLabel.startsWith(`Book preview · ${productId} ·`))current.stop();
  },[productId,title,text,ending,quote]);

  function choose(next:Language){
    cancel();if(ownsAudio)audio.stop();setBusy(false);setLanguage(next);setNotice('');
    setShown({language:'en',title,text,ending:ending||'',quote:quote||''});
  }
  async function translate(){
    const api=previewTranslationAPI();if(!api||language==='en')return;
    cancel();if(ownsAudio)audio.stop();const request=revision.current;
    const controller=new AbortController();abort.current=controller;setBusy(true);setNotice('Preparing this preview’s translation…');
    translationTimer.current=setTimeout(()=>{if(request===revision.current){cancel();setBusy(false);setAvailability('unavailable');setNotice('Translation is taking too long. Use the complete sample links below, or try again later.');}},45000);
    try{
      // create() stays in the user gesture; a language pack is never downloaded on page load.
      const session=await api.create({sourceLanguage:'en',targetLanguage:language,signal:controller.signal,monitor(monitor){monitor.addEventListener('downloadprogress',event=>{if(request===revision.current)setNotice(`Downloading language pack · ${Math.round(event.loaded*100)}%`);});}});
      if(request!==revision.current){session.destroy();return;}translator.current=session;
      const paragraphs=text.split(/\n\n+/);const output:string[]=[];
      for(const paragraph of paragraphs){
        const result=await session.translate(paragraph);
        if(request!==revision.current)return;
        if(!result.trim())throw new Error('Empty translation');output.push(result);
      }
      const translatedTitle=await session.translate(title);
      const translatedEnding=ending?await session.translate(ending):'';
      const translatedQuote=quote?await session.translate(quote):'';
      if(request!==revision.current)return;
      setShown({language,title:translatedTitle,text:output.join('\n\n'),ending:translatedEnding,quote:translatedQuote});
      setNotice('Automatic translation for this preview. Check important Bible wording against the English original. Your purchased PDF stays in English.');
    }catch(error){
      if(request===revision.current){setAvailability('unavailable');setNotice('Translation could not finish on this device. The English original is still here. You can use the Google Translate links below.');}
    }finally{
      if(request===revision.current){clearTimeout(translationTimer.current);translator.current?.destroy();translator.current=undefined;setBusy(false);}
    }
  }
  const readText=[shown.title,shown.quote,shown.text,shown.ending].filter(Boolean).join('\n\n');
  const original=[title,quote,text,ending].filter(Boolean).join('\n\n');
  const parts=translationParts(original);
  const fallback=language!=='en'&&shown.language!==language;
  const langLabel=READING_LANGUAGES.find(item=>item.code===language)?.label||language;
  const deviceCanTranslate=['available','downloadable','downloading'].includes(availability);
  return <section className="mt-5 rounded-xl border border-orange-200 bg-orange-50/40 p-5 dark:border-orange-900 dark:bg-orange-950/10" aria-label="Book preview">
    <h2 className="flex items-center gap-2 text-lg font-bold"><BookOpen size={20} aria-hidden="true"/>Read a chapter sample</h2>
    <p className="mt-1 text-sm text-muted-foreground">An excerpt from inside the book. The complete chapter is included in your purchase.</p>
    <details className="mt-4 text-base leading-8" open={open} onToggle={event=>{const next=event.currentTarget.open;setOpen(next);if(!next){if(ownsAudio)audio.stop();if(busy){cancel();setBusy(false);setNotice('Translation cancelled. The complete sample links remain available below.');}}}}>
      <summary className="cursor-pointer font-semibold text-primary">{shown.title}</summary>
      {open&&<>
        <div className="my-4 flex flex-wrap items-end gap-3" role="group" aria-label="Preview language and audio">
          <label className="text-sm font-medium">Preview language<select aria-label="Preview language" className="mt-1 block min-h-11 max-w-full rounded-md border bg-background p-2" value={language} onChange={event=>choose(event.target.value as Language)}>
            {READING_LANGUAGES.map(item=><option key={item.code} value={item.code}>{item.label}</option>)}
          </select></label>
          {language!=='en'&&deviceCanTranslate&&<button type="button" className="min-h-11 rounded-md border px-3 text-sm font-semibold" disabled={busy||shown.language===language} onClick={()=>void translate()}>{busy?'Translating…':`Translate preview to ${langLabel}`}</button>}
          {busy&&<button type="button" className="min-h-11 rounded-md border px-3 text-sm" onClick={()=>{cancel();setBusy(false);setAvailability('unavailable');setNotice('Translation cancelled. The complete sample links remain available below.');}}>Cancel translation</button>}
          <button type="button" className="min-h-11 rounded-md border px-3 text-sm font-semibold" disabled={busy} onClick={()=>{setVoiceSession(n=>n+1);setStarted(false);audio.play(readText,audioLabel,{language:shown.language,onStarted:()=>setStarted(true)});}}><Volume2 size={18} aria-hidden className="mr-2 inline"/>Listen to automated voice{translated?' · translated':''}</button>
          {ownsAudio&&audio.isSpeaking&&<>
            <button type="button" className="min-h-11 rounded-md border px-3" onClick={audio.isPaused?audio.resume:audio.pause}>{audio.isPaused?'Resume':'Pause'}</button>
            <button type="button" className="min-h-11 rounded-md border px-3" onClick={audio.stop}>Stop</button>
          </>}
          <label className="text-sm font-medium">Speed<select aria-label="Preview reading speed" value={audio.rate} className="ml-2 min-h-11 rounded-md border bg-background p-2" onChange={event=>audio.setSpeed(Number(event.target.value))}>
            {[0.7,0.9,0.92,1,1.1,1.25].map(rate=><option key={rate} value={rate}>{rate}×</option>)}
          </select></label>
        </div>
        <p className="text-xs leading-5 text-muted-foreground">Read-aloud uses voices installed on your device. Keep this page open while listening and check your media volume. Translation support varies by browser and language. A translation language pack may require a download.</p>
        <NaturalVoicePreview key={productId+voiceSession} productId={productId} onStart={()=>{if(ownsAudio)audio.stop();}}/>
        {ownsAudio&&audio.isSpeaking&&<p role="status" className="mt-2 text-sm">{audio.isPaused?'Reading paused.':started?'Reading preview aloud.':'Starting audio…'}</p>}
        {notice&&<p role="status" className="mt-2 text-sm">{notice}</p>}
        {language!=='en'&&shown.language==='en'&&<p className="mt-2 text-sm">Showing the English original{availability==='checking'?' while checking translation support.':'.'}</p>}
        {fallback&&<div className="my-3 rounded-lg border p-3 text-sm">
          <p>{availability==='unavailable'?'This browser cannot translate this language here. ':''}You can also open the complete public sample in Google Translate, where you can read it and use its Listen button when available. Only this free preview is shared; the purchased PDF stays in English.</p>
          <div className="mt-2 flex flex-wrap gap-3">{parts.map((part,index)=><a key={index} className="min-h-10 underline" href={externalPreviewTranslation(part,language)} target="_blank" rel="noopener noreferrer">{parts.length===1?`Open ${langLabel} translation`:`Translate part ${index+1} of ${parts.length}`}</a>)}</div>
        </div>}
        {ownsAudio&&audio.error&&<div className="my-3 rounded-lg border p-3 text-sm">
          <p role="alert" className="text-destructive">{audio.error}</p>
          <button type="button" className="mt-2 min-h-11 rounded-md border px-3" onClick={()=>{setVoiceSession(n=>n+1);setStarted(false);audio.play(readText,audioLabel,{language:shown.language,useDefaultVoice:true,onStarted:()=>setStarted(true)});}}><Volume2 size={17} aria-hidden className="mr-2 inline"/>Try device default voice</button>
          <p className="mt-2">If your device has no working voice, open the free sample below and use Google Translate’s Listen button when available.</p>
          <div className="mt-2 flex flex-wrap gap-3">{translationParts(readText).map((part,index)=><a key={index} className="min-h-10 underline" href={externalPreviewTranslation(part,shown.language)} target="_blank" rel="noopener noreferrer"><Volume2 size={17} aria-hidden className="mr-2 inline"/>Listen externally · part {index+1}</a>)}</div>
        </div>}
        <div className="mt-4 space-y-4 break-words" lang={shown.language} dir={['ar','he'].includes(shown.language)?'rtl':'auto'} data-testid="book-preview-text" translate="no">
          {shown.quote&&<blockquote className="border-l-2 border-orange-500 pl-3">{shown.quote}</blockquote>}
          {shown.text.split(/\n\n+/).map((paragraph,index)=><p className="whitespace-pre-wrap" key={index}>{paragraph}</p>)}
          {shown.ending&&<p className="border-t pt-4 font-semibold">{shown.ending}</p>}
        </div>
      </>}
    </details>
  </section>;
}


