import {useState} from "react";
import {Link} from "wouter";
import {ArrowLeft, BookOpen, Heart, CheckCircle2, ChevronRight, RotateCcw} from "lucide-react";
import {childrensLessons} from "@/data/childrens-lessons";
import {Button} from "@/components/ui/button";

export default function ChildrensCorner(){
  const [lessonId,setLessonId]=useState<string|null>(null);
  const [answers,setAnswers]=useState<Record<number,number>>({});
  const lesson=childrensLessons.find(l=>l.id===lessonId);
  const open=(id:string|null)=>{setLessonId(id);setAnswers({});window.scrollTo({top:0,behavior:"instant"});};
  return <main className="min-h-screen bg-background text-foreground">
    <div className="max-w-5xl mx-auto px-4 py-6 sm:px-8 space-y-6">
      <nav><Link href="/" className="inline-flex items-center gap-2 font-semibold text-primary"><ArrowLeft size={18}/> Back to 365 Daily Devotional</Link></nav>
      {!lesson?<><header className="rounded-2xl bg-gradient-to-br from-amber-100 via-orange-50 to-emerald-100 text-slate-900 p-6 sm:p-10 space-y-3"><p className="font-semibold text-emerald-900 flex gap-2 items-center"><BookOpen size={20}/> Learn together</p><h1 className="font-serif text-4xl sm:text-5xl font-bold">Children’s Corner</h1><p className="max-w-xl text-lg">Discover Bible stories, learn about God's love, say a little prayer and try a fun quiz with your family.</p><p className="text-sm">Free to explore. No account or personal information needed in this corner.</p></header>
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
