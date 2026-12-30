import { useEffect, useState } from "react";
import { useUser } from "@/contexts/UserContext";

type Item = { slot:"book"|"song"; title:string; state:string };
const path = "/api/ministry-gifts";
export default function MinistryGifts() {
  const {user,loading,emailVerified,getIdToken} = useUser();
  const [items,setItems] = useState<Item[]>([]);
  const [busy,setBusy] = useState(false);
  const [notice,setNotice] = useState("");
  const [reload,setReload] = useState(0);
  useEffect(() => {
    let active = true;
    setItems([]);
    setNotice("");
    if (user) void (async () => {
      const token = await getIdToken();
      const r = await fetch(path,{headers:{Authorization:"Bearer "+token},cache:"no-store"});
      const data = await r.json();
      if (active) {
        if (r.ok) setItems(data);
        else setNotice(data.message);
      }
    })().catch(() => { if(active) setNotice("Could not check your gifts. Please try again."); });
    return () => { active=false; };
  },[user,emailVerified,reload]);

  async function save(item:Item) {
    if (busy || !window.confirm("Download “"+item.title+"” now? Save the file on this device. This is your one download of this gift.")) return;
    setBusy(true);
    setNotice("");
    const ext = item.slot === "book" ? "pdf" : "mp3";
    try {
      const token = await getIdToken();
      const r = await fetch(path,{method:"POST",cache:"no-store",headers:{
        Authorization:"Bearer "+token,"Content-Type":"application/json"
      },body:JSON.stringify({slot:item.slot})});
      if (!r.ok || !r.headers.get("content-type")?.includes(ext === "pdf" ? "application/pdf" : "audio/mpeg")) throw Error();
      const blob = await r.blob();
      if (!blob.size) throw Error();
      const a = document.createElement("a");
      a.href = URL.createObjectURL(blob);
      a.download = item.title.replace(/[\\/:*?"<>|]/g,"-")+"."+ext;
      document.body.appendChild(a);
      a.click();
      a.remove();
      setTimeout(() => URL.revokeObjectURL(a.href),120000);
      setItems(prev => prev.map(i => i.slot === item.slot ? {...i,state:"delivered"} : i));
      setNotice("Save the "+ext.toUpperCase()+" in Files or Downloads. You can open your saved copy whenever you like.");
    } catch { setNotice("Please refresh your gift status and check your Downloads folder."); }
    finally { setBusy(false); }
  }
  return <main className="mx-auto max-w-xl space-y-5 px-5 py-10">
    <p className="font-bold text-orange-600">365 Daily Devotional</p>
    <h1 className="text-3xl font-bold">A gift for you</h1>
    <p>One book and one song, with our prayers. Each file is free to download once. Keep both files so you can read and listen again.</p>
    {loading ? <p>Checking your account…</p> : !user ?
      <a className="inline-block rounded-xl bg-teal-800 text-white p-4" href="/signin?return=%2Fgifts">Sign in with your invitation email</a>
      : <>
      {items.map(item => <section key={item.slot} className="space-y-2 rounded-xl border p-4">
        <p className="text-sm">{item.slot === "book" ? "Book · PDF" : "Song · MP3"}</p>
        <h2 className="text-xl font-semibold">{item.title}</h2>
        <button className="rounded-lg bg-teal-800 text-white p-3 disabled:opacity-60" disabled={busy || !["ready","interrupted"].includes(item.state)} onClick={() => save(item)}>
          {item.state === "delivered" ? "Downloaded" : item.state === "sending" ? "Transfer in progress" : item.state === "interrupted" ? "Retry interrupted download" : "Download "+item.slot+" free"}
        </button>
      </section>)}
      <button className="underline" disabled={busy} onClick={() => setReload(v => v+1)}>Refresh gift status</button>
    </>}
    <p role="status">{notice}</p>
  </main>;
}
