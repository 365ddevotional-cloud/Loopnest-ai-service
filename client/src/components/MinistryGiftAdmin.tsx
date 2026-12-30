import { useState } from "react";
import { useQuery } from "@tanstack/react-query";
import { apiRequest } from "@/lib/queryClient";
import { Button } from "@/components/ui/button";

const path = "/api/admin/ministry-gifts";
type Product = {id:string; title:string; kind:string; filesReady:boolean; paused:boolean; fileCount:number};
type Gift = {
  request_id:number; linked:boolean; book:string; song:string; released_at:string|null;
  book_state:string; song_state:string;
};
type Data = {
  requests:{id:number; name:string|null; date:string; channel:string; existing?:number}[];
  gifts:Gift[];
};
export function useGiftReport(){
  return useQuery<Data>({queryKey:[path],refetchOnMount:"always",refetchOnWindowFocus:true});
}
export function giftCounts(data:Data|undefined,id:string) {
  if (!data) return "—";
  const issued = data.gifts.filter(g => g.released_at && (g.book===id || g.song===id));
  const sent = issued.filter(g => (g.book===id ? g.book_state : g.song_state)==="delivered");
  return sent.length+" / "+issued.length;
}

export default function MinistryGiftAdmin({products,report}:{products:Product[];report:ReturnType<typeof useGiftReport>}) {
  const [requestId,select] = useState("");
  const [book,setBook] = useState("");
  const [song,setSong] = useState("");
  const [editing,setEditing] = useState(false);
  const [busy,setBusy] = useState(false);
  const [message,setMessage] = useState("");
  const data = report.data;
  const current = data?.requests.find(r => r.id===Number(requestId));
  const prior = data?.gifts.find(g => g.request_id===current?.existing);
  const title = (id:string) => products.find(p => p.id===id)?.title || id;
  const options = (kind:string) => products.filter(p => p.kind===kind && p.filesReady && !p.paused && p.fileCount===1)
    .sort((a,b) => a.title.localeCompare(b.title)).map(p => <option key={p.id} value={p.id}>{p.title}</option>);
  async function save(release?:Gift){
    if (busy || !current) return;
    if (release && !window.confirm("Release both gifts to the selected account now? No message will be sent.")) return;
    setBusy(true);
    setMessage("");
    try {
      await apiRequest("POST",path,{requestId:current.id,book:release?.book || book,song:release?.song || song,action:release?"release":editing?"edit":"prepare"});
      setMessage(release ? "Available in the recipient’s account. No message sent." : "Draft saved privately. No message sent.");
      setBook(""); setSong(""); setEditing(false);
    } catch(err) { setMessage(err instanceof Error ? err.message : "Could not save these gifts."); }
    finally { await report.refetch(); setBusy(false); }
  }
  const cls = "block w-full min-w-0 rounded-md border bg-background p-2 my-1";
  return <details className="min-w-0 rounded-xl border p-4">
    <summary className="cursor-pointer font-semibold">Free gifts · one PDF and one MP3</summary>
    <div className="mt-3 space-y-3 text-sm">
      <p>Drafts stay private until you release them. Each file allows one completed transfer per recipient. Sending a reply is a separate step.</p>
      <p>Product counts show completed server transfers / released gifts. Interrupted transfers can be retried. Paid orders are separate.</p>
      <Button type="button" variant="outline" onClick={() => void report.refetch()}>Refresh gift counts</Button>
      {report.isError && <p role="alert">Gift data could not be loaded.</p>}
      <label className="block">Prayer request
        <select className={cls} value={requestId} disabled={busy} onChange={e=>{select(e.target.value);setEditing(false);setMessage("");setBook("");setSong("");}}>
          <option value="">Choose a request</option>
          {data?.requests.map(r => <option key={r.id} value={r.id}>#{r.id} · {r.name || "Anonymous"} · {new Date(r.date).toLocaleString()} · {r.channel}{r.existing?" · Gift on #"+r.existing:""}</option>)}
        </select>
      </label>
      {current && (prior && !editing ? <>
        <p>Request #{prior.request_id} · {prior.released_at?"Released":prior.linked?"Private draft":"On hold · no private account"}</p>
        <p>{title(prior.book)} · {prior.book_state}</p>
        <p>{title(prior.song)} · {prior.song_state}</p>
        <p>Private account link · https://365dailydevotional.com/gifts</p>
        {!prior.released_at && current.id===prior.request_id && <Button type="button" variant="outline" disabled={busy} onClick={()=>{setEditing(true);setBook(prior.book);setSong(prior.song);setMessage("");}}>Edit draft</Button>}
        {prior.linked && !prior.released_at && current.id===prior.request_id &&
          <Button type="button" disabled={busy} onClick={() => save(prior)}>Release both to account</Button>}
      </> : <>
        <label className="block">Book<select className={cls} disabled={busy} value={book} onChange={e=>setBook(e.target.value)}><option value="">Choose a book</option>{options("Book")}</select></label>
        <label className="block">Song<select className={cls} disabled={busy} value={song} onChange={e=>setSong(e.target.value)}><option value="">Choose a song</option>{options("Music")}</select></label>
        <Button type="button" disabled={busy || !book || !song} onClick={()=>save()}>Save private gift draft</Button>
      </>)}
      <p role="status">{message}</p>
    </div>
  </details>;
}
