import {getChildrenDevotional} from "@/data/children-daily-calendar";
import {getLocalDateString} from "@/lib/date-utils";
import {useEffect,useState} from "react";
import {Link} from "wouter";
import {ArrowLeft, BookOpen, Heart, CheckCircle2, ChevronRight, RotateCcw} from "lucide-react";
import {childrensLessons} from "@/data/childrens-lessons";
import {Button} from "@/components/ui/button";

function BibleStories({onBack}:{onBack:()=>void}){
  const [lessonId,setLessonId]=useState<string|null>(null);
  const [answers,setAnswers]=useState<Record<number,number>>({});
  const lesson=childrensLessons.find(l=>l.id===lessonId);
  const open=(id:string|null)=>{setLessonId(id);setAnswers({});window.scrollTo({top:0,behavior:"instant"});};
  return <main className="min-h-screen bg-background text-foreground">
    <div className="max-w-5xl mx-auto px-4 py-6 sm:px-8 space-y-6">
      <nav><Button variant="outline" onClick={onBack}><ArrowLeft size={18}/> Back to today’s children’s devotional</Button></nav>
      {!lesson?<><header className="rounded-2xl bg-gradient-to-br from-amber-100 via-orange-50 to-emerald-100 text-slate-900 p-6 sm:p-10 space-y-3"><p className="font-semibold text-emerald-900 flex gap-2 items-center"><BookOpen size={20}/> Learn together</p><h1 className="font-serif text-4xl sm:text-5xl font-bold">Bible stories and activities</h1><p className="max-w-xl text-lg">Discover Bible stories, learn about God's love, say a little prayer and try a fun quiz with your family.</p><p className="text-sm">Free to explore. No account or personal information needed in this corner.</p></header>
        <h2 className="font-serif text-2xl font-bold">Pick a Bible adventure</h2>
        <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3">{childrensLessons.map(l=><button key={l.id} onClick={()=>open(l.id)} className="text-left rounded-xl overflow-hidden border bg-card shadow-sm hover:shadow-md focus-visible:outline focus-visible:outline-2 focus-visible:outline-primary"><img src={`/branding/verse-card-${l.image}.webp`} alt={l.alt} className="aspect-video w-full object-cover" loading="lazy"/><div className="p-4 space-y-2"><p className="text-sm font-semibold text-primary">{l.theme} · {l.reference}</p><h3 className="font-bold text-xl">{l.title}</h3><p className="flex items-center gap-1 text-sm font-medium">Read and play <ChevronRight size={17}/></p></div></button>)}</div>
      </>:<article className="mx-auto max-w-2xl space-y-6">
        <Button variant="outline" onClick={()=>open(null)}><ArrowLeft size={18}/> All stories</Button>
        <img src={`/branding/verse-card-${lesson.image}.webp`} alt={lesson.alt} className="w-full rounded-2xl max-h-72 object-cover"/>
        <header><p className="font-medium text-primary">{lesson.reference} · {lesson.theme}</p><h1 className="mt-2 font-serif text-3xl sm:text-4xl font-bold">{lesson.title}</h1></header>
        <p className="text-lg leading-relaxed">{lesson.story}</p>
        <section className="rounded-xl bg-muted p-5 space-y-2"><h2 className="font-bold text-xl">What can I learn?</h2><p className="text-lg">{lesson.lesson}</p></section>
        <section className="rounded-xl border p-5 space-y-2"><h2 className="flex items-center gap-2 font-bold text-xl"><Heart size={22} className="text-primary"/> Let's pray</h2><p className="text-lg">{lesson.prayer}</p></section>
        <section className="space-y-4"><h2 className="font-serif text-2xl font-bold">Try the quiz!</h2>{lesson.questions.map((q,i)=><fieldset key={i} className="rounded-xl border p-4 space-y-3"><legend className="font-semibold text-lg px-1">{i+1}. {q.prompt}</legend>{q.choices.map((c,j)=><button key={j} type="button" aria-pressed={answers[i]===j} onClick={()=>setAnswers(a=>({...a,[i]:j}))} className={`w-full text-left rounded-lg border p-3 text-base font-medium ${answers[i]===j?"border-primary bg-primary/10":"bg-card hover:bg-muted"}`}>{c}</button>)}{answers[i]!==undefined&&<p role="status" className="rounded-md bg-muted p-3 text-sm">{answers[i]===q.answer?<><CheckCircle2 size={18} className="inline mr-1 text-green-600"/> Great job! {q.explanation}</>:<>Nice try! Pick another answer.</>}</p>}</fieldset>)}
        {lesson.questions.every((q,i)=>answers[i]===q.answer)&&<p role="status" className="rounded-xl bg-emerald-100 text-emerald-950 p-4 font-semibold">Wonderful! You finished this Bible adventure.</p>}
        <div className="flex flex-wrap gap-3"><Button variant="outline" onClick={()=>setAnswers({})}><RotateCcw size={16}/> Try again</Button><Button onClick={()=>open(childrensLessons[(childrensLessons.indexOf(lesson)+1)%childrensLessons.length].id)}>Next story <ChevronRight size={18}/></Button></div></section>
      </article>}
      <footer className="border-t pt-5 text-sm text-muted-foreground">For children to enjoy with a parent, caregiver or teacher. Quiz answers stay in this page and are not saved. <Link href="/" className="underline">Main devotional</Link></footer>
    </div>
  </main>;
}

export default function ChildrensCorner(){
  const [today,setToday]=useState(getLocalDateString);
  const [chosen,setChosen]=useState<string|null>(null);
  const [stories,setStories]=useState(false);
  useEffect(()=>{const refresh=()=>setToday(getLocalDateString());const id=window.setInterval(refresh,30000);document.addEventListener("visibilitychange",refresh);return ()=>{clearInterval(id);document.removeEventListener("visibilitychange",refresh);};},[]);
  const date=chosen&&chosen<=today?chosen:today;
  const reading=getChildrenDevotional(date)!;
  const changeDay=(step:number)=>{const d=new Date(date+"T12:00:00");d.setDate(d.getDate()+step);const next=`${d.getFullYear()}-${String(d.getMonth()+1).padStart(2,"0")}-${String(d.getDate()).padStart(2,"0")}`;if(next<=today)setChosen(next===today?null:next);};
  if(stories)return <BibleStories onBack={()=>{setStories(false);window.scrollTo(0,0);}}/>;
  return <main className="min-h-screen bg-background text-foreground"><div className="max-w-2xl mx-auto px-4 sm:px-8 py-6 space-y-6">
    <nav><Link href="/" className="inline-flex items-center gap-2 font-semibold text-primary"><ArrowLeft size={18}/> Back to 365 Daily Devotional</Link></nav>
    <header className="space-y-2"><p className="text-primary font-semibold flex items-center gap-2"><Heart size={18}/> Growing in faith every day</p><h1 className="font-serif text-3xl sm:text-4xl font-bold">Children’s Daily Devotional</h1><p className="text-muted-foreground">A daily Bible reading, reflection and prayer for children and families.</p></header>
    <div className="rounded-xl border bg-card p-3 space-y-3">
      <div className="flex flex-wrap items-center justify-between gap-2"><Button variant="outline" size="sm" onClick={()=>changeDay(-1)}><ArrowLeft size={15}/> Previous</Button><Button size="sm" variant={date===today?"default":"outline"} onClick={()=>setChosen(null)}>Today</Button><Button variant="outline" size="sm" disabled={date===today} onClick={()=>changeDay(1)}>Next <ChevronRight size={15}/></Button></div>
      <label className="flex flex-wrap items-center gap-2 text-sm"><span>Choose a day</span><input type="date" value={date} max={today} min="1900-01-01" className="border rounded-md bg-background px-2 py-1 text-foreground" onChange={e=>{const v=e.target.value;if(v<=today&&getChildrenDevotional(v))setChosen(v===today?null:v);}}/></label>
    </div>
    <article key={date} className="space-y-5">
      <div className="rounded-2xl overflow-hidden border bg-card"><img src={`/branding/verse-card-${reading.image}.webp`} alt="" className="w-full aspect-[16/7] object-cover"/><header className="p-5 space-y-2"><p className="text-sm text-muted-foreground">{new Intl.DateTimeFormat("en-US",{dateStyle:"full"}).format(new Date(date+"T12:00:00"))}</p><p className="text-sm text-primary font-semibold">{reading.theme}</p><h2 className="font-serif text-3xl sm:text-4xl font-bold">{reading.title}</h2></header></div>
      <section className="rounded-xl bg-amber-50 border border-amber-200 text-slate-900 p-5 space-y-2"><h3 className="font-bold text-lg flex items-center gap-2"><BookOpen size={20}/> Bible reading</h3><p className="font-serif text-2xl font-bold">{reading.reference}</p><p>Read this passage with a parent, caregiver or teacher.</p></section>
      <section className="space-y-3"><h3 className="font-serif font-bold text-2xl">Today’s message</h3><p className="text-lg leading-relaxed">{reading.reflection}</p></section>
      <section className="rounded-xl bg-muted p-5 space-y-2"><h3 className="font-bold text-xl flex items-center gap-2"><Heart size={20}/> Let's pray</h3><p className="text-lg leading-relaxed">{reading.prayer}</p></section>
      <section className="rounded-xl border p-5 space-y-2"><h3 className="font-bold text-xl">My faith declaration</h3><p className="text-lg font-semibold">{reading.declaration}</p></section>
      <section className="rounded-xl bg-emerald-50 border border-emerald-200 p-5 text-emerald-950 space-y-2"><h3 className="font-bold text-xl">Live it out today</h3><p className="text-lg">Today I will {reading.action}.</p></section>
    </article>
    <section className="border-t pt-5 space-y-3"><p className="text-sm text-muted-foreground">A different devotional for every calendar day, including February 29. This annual cycle repeats each year. No account or personal information is needed.</p><Button variant="outline" onClick={()=>{setStories(true);window.scrollTo(0,0);}}>Optional Bible stories and activities <ChevronRight size={17}/></Button></section>
  </div></main>;
}
