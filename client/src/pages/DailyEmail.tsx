import { useEffect, useState } from "react";
import { Link } from "wouter";
import { Mail, CheckCircle2, ArrowLeft } from "lucide-react";
import { useUser } from "@/contexts/UserContext";
import { Button } from "@/components/ui/button";

type Format = "full" | "link";
type Status = {subscribed:boolean;format:Format|null;email:string|null;configured:boolean};

export default function DailyEmail() {
  const {user, loading, emailVerified, getIdToken} = useUser();
  const [status,setStatus] = useState<Status|null>(null);
  const [format,setFormat] = useState<Format>("full");
  const [consent,setConsent] = useState(false);
  const [busy,setBusy] = useState(false);
  const [message,setMessage] = useState("");
  const [problem,setProblem] = useState("");
  const [retry,setRetry] = useState(0);
  useEffect(()=>{
    let cancelled=false;
    setStatus(null); setConsent(false); setProblem(""); setMessage("");
    if (!user) return;
    (async()=>{
      try {
        const token=await getIdToken();
        if(!token) throw new Error("Please sign in again.");
        const r=await fetch("/api/daily-email/status",{headers:{Authorization:"Bearer "+token},cache:"no-store"});
        const data=await r.json();
        if(!r.ok) throw new Error(data.message || "Subscription status unavailable.");
        if(!cancelled){setStatus(data);setFormat(data.format ?? "full");}
      } catch(e){if(!cancelled) setProblem(e instanceof Error?e.message:"Please try again.");}
    })();
    return ()=>{cancelled=true;};
  },[user,getIdToken,retry]);
  async function update(remove:boolean){
    if(busy || !status || (!remove && (!consent || !emailVerified))) return;
    setBusy(true);setProblem("");setMessage("");
    try{
      const token=await getIdToken(); if(!token) throw new Error("Please sign in again.");
      const r=await fetch("/api/daily-email/subscription",{method:remove?"DELETE":"PUT",headers:{Authorization:"Bearer "+token,"Content-Type":"application/json"},...(remove?{}:{body:JSON.stringify({format,consent:true})})});
      const data=await r.json(); if(!r.ok) throw new Error(data.message || "Unable to save your choice.");
      setStatus({...status,subscribed:!remove,format:remove?null:data.format,email:data.email??status.email});
      setConsent(false);
      setMessage(remove?"You have unsubscribed from daily devotional emails.":
        data.deliveryStatus==="sent"?"Subscribed! Today's devotional has been accepted by the email provider. Check your inbox or Spam folder.":
        data.deliveryStatus==="already"?"Your preference is saved. Today's devotional was already sent; no duplicate will be sent.":
        ["attempted","failed"].includes(data.deliveryStatus)?"Subscribed. Today's delivery was attempted but could not be confirmed. Please check your inbox; we won't send a duplicate.":
        "Subscribed! Today's devotional will be sent automatically when the reading and free email allowance are available.");
    }catch(e){setProblem(e instanceof Error?e.message:"Please try again.");}
    finally{setBusy(false);}
  }
  return <article className="mx-auto max-w-xl space-y-5 py-5">
    <Link href="/" className="inline-flex items-center gap-2 text-primary font-medium"><ArrowLeft size={18}/> Today's devotional</Link>
    <header className="space-y-3"><Mail className="size-10 text-primary" aria-hidden="true"/><h1 className="font-serif text-3xl font-bold">Daily devotional by email</h1><p className="text-muted-foreground">Receive Scripture and encouragement in your inbox, free of charge. Choose the full English devotional or a short reading with a link.</p></header>
    <div className="rounded-xl border bg-card p-5 space-y-4">
      {loading ? <p role="status">Checking your account…</p> : !user ? <><p>Sign in with a verified email address to choose whether to receive daily devotionals.</p><Link href="/signin?return=%2Fdaily-email"><Button>Sign in or create an account</Button></Link><p className="text-sm text-muted-foreground">After signing in, return to Daily devotional by email.</p></> : !status ? <><p role="status">{problem ? "Could not load your subscription." : "Checking subscription…"}</p>{problem && <Button variant="outline" onClick={()=>setRetry(x=>x+1)}>Try again</Button>}</> : <>
        {status.subscribed && <p role="status" className="flex items-center gap-2 font-medium"><CheckCircle2 size={20}/> Subscribed · {status.format==="full"?"Full devotional":"Short reading and link"}</p>}
        <p className="break-all text-sm"><strong>Email:</strong> {status.email ?? user.email}</p>
        {!emailVerified && <p>Verify your account email before subscribing. <Link href="/account" className="text-primary underline">Manage account</Link>.</p>}
        {!status.configured && <p className="text-sm text-muted-foreground">New subscriptions are temporarily unavailable.</p>}
        <fieldset disabled={busy || !status.configured || !emailVerified} className="space-y-3">
          <legend className="font-semibold mb-2">Choose your email format</legend>
          <label className="flex gap-3 items-start rounded-md border p-3"><input type="radio" name="format" value="full" checked={format==="full"} onChange={()=>setFormat("full")} className="mt-1"/><span><strong>Full devotional</strong><br/><span className="text-sm text-muted-foreground">Scripture, reflection, prayer points and declarations.</span></span></label>
          <label className="flex gap-3 items-start rounded-md border p-3"><input type="radio" name="format" value="link" checked={format==="link"} onChange={()=>setFormat("link")} className="mt-1"/><span><strong>Short reading and link</strong><br/><span className="text-sm text-muted-foreground">Scripture and a link to the full reading.</span></span></label>
          <label className="flex items-start gap-3 py-1"><input className="mt-1" type="checkbox" checked={consent} onChange={e=>setConsent(e.target.checked)}/><span>I agree to receive a daily devotional email at my verified account address. I can unsubscribe anytime.</span></label>
        </fieldset>
        <Button disabled={busy || !consent || !emailVerified || !status.configured} onClick={()=>void update(false)}>{status.subscribed?"Save email preferences":"Subscribe for free"}</Button>
        {status.subscribed && <Button variant="outline" disabled={busy} onClick={()=>void update(true)}>Unsubscribe</Button>}
      </>}
      {problem && <p role="alert" className="text-destructive">{problem}</p>}
      {message && <p role="status" className="font-medium">{message}</p>}
    </div>
    <section className="rounded-xl border p-4 text-sm space-y-2"><h2 className="font-semibold">When will I receive it?</h2><p>After you subscribe, today’s reading is sent automatically. Future daily emails are attempted between 7 and 11 a.m. US Central time, when the reading is available. One delivery attempt per address each day. There are 50 free subscription places in this first release. Delivery may pause when the free email allowance is low; all devotionals remain available in the app.</p><Link href="/privacy-policy" className="text-primary underline">Privacy policy</Link></section>
  </article>;
}

export function DailyEmailUnsubscribe(){
  const [token] = useState(()=>window.location.hash.slice(1));
  const [busy,setBusy]=useState(false);
  const [done,setDone]=useState(false);
  const [error,setError]=useState("");
  async function unsubscribe(){
    setBusy(true);setError("");
    try{
      const r=await fetch("/api/daily-email/unsubscribe",{method:"POST",headers:{"Content-Type":"application/json"},body:JSON.stringify({token})});
      const data=await r.json();if(!r.ok)throw new Error(data.message||"Could not unsubscribe.");
      setDone(true);
      window.history.replaceState(null,"",window.location.pathname);
    }catch(e){setError(e instanceof Error?e.message:"Please try again.");}
    finally{setBusy(false);}
  }
  return <main className="mx-auto max-w-lg p-6 pt-12 space-y-5">
    <h1 className="font-serif text-3xl font-bold">Unsubscribe from devotional emails</h1>
    {done?<p role="status">You have unsubscribed. You can still read every daily devotional in the app.</p>:<>
      <p>Confirm below to stop receiving daily devotional emails.</p>
      <Button disabled={busy||!token} onClick={()=>void unsubscribe()}>Confirm unsubscribe</Button>
      {!token&&<p>This link is incomplete. Sign in to manage your email preferences instead.</p>}
    </>}
    {error&&<p role="alert" className="text-destructive">{error}</p>}
    <p><Link href="/daily-email" className="text-primary underline">Manage email preferences</Link></p>
    <Link href="/" className="text-primary underline">Return to the devotional</Link>
  </main>;
}
