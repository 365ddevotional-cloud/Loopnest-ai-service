import { useEffect, useState } from "react";
import { useUser } from "@/contexts/UserContext";

const songs = [
  ["dMC6L","Jesus sempre vence"],
  ["uo7BE","Jesus É Firme Pra Mim"],
  ["soB3H","Deus é minha confiança"]
];
const path="/api/ministry-shop/presente";
export default function SongGift(){
  const {user,loading,emailVerified,getIdToken}=useUser();
  const [used,setUsed]=useState<string[]|null>(null);
  const [message,setMessage]=useState("");
  const [busy,setBusy]=useState(false);
  useEffect(()=>{
    let active=true;
    setUsed(null);
    setMessage("");
    if(user && emailVerified) void (async()=>{
      const token=await getIdToken();
      const r=await fetch(path,{headers:{Authorization:"Bearer "+token},cache:"no-store"});
      if(!r.ok) throw Error();
      const data=await r.json();
      if(active) setUsed(data.used);
    })().catch(()=>{if(active)setMessage("Confira se entrou com o e-mail do convite e recarregue a página.");});
    return ()=>{active=false};
  },[user,emailVerified]);
  async function save(id:string,title:string){
    if(busy || !window.confirm("Baixar “"+title+"” agora? Este download só pode ser feito uma vez."))return;
    setBusy(true);
    setMessage("");
    try {
      const token=await getIdToken();
      const r=await fetch(path,{method:"POST",headers:{Authorization:"Bearer "+token,"Content-Type":"application/json"},body:JSON.stringify({id})});
      if(!r.ok || !r.headers.get("content-type")?.includes("audio/mpeg"))throw Error();
      const a=document.createElement("a");
      a.href=URL.createObjectURL(await r.blob());
      a.download=title+".mp3";
      document.body.appendChild(a);
      a.click();
      a.remove();
      setTimeout(()=>URL.revokeObjectURL(a.href),120000);
      setUsed(prev=>[...(prev??[]),id]);
      setMessage("Confira a pasta de downloads e guarde o MP3.");
    } catch{setMessage("Não foi possível confirmar o download. Recarregue a página para consultar o saldo.");}
    finally{setBusy(false);}
  }
  return <main lang="pt" className="max-w-xl mx-auto px-6 py-10 space-y-5">
    <p className="font-bold text-orange-600">365 Daily Devotional</p>
    <h1 className="text-3xl font-bold">Duas canções de presente</h1>
    <p>Estamos melhorando o áudio. Volte em breve para escolher duas das três canções. Cada MP3 pode ser baixado uma única vez. Guarde os arquivos no seu aparelho.</p>
    {loading ? "Aguarde…" : !user || !emailVerified ?
      <a className="inline-block rounded-xl bg-teal-800 text-white p-4" href="/signin?return=%2Fpresente">Entrar com o e-mail verificado do convite</a>
      : used ? <>
      <p className="font-semibold">Downloads restantes: {2-used.length}</p>
      {songs.map(([id,title])=><section key={id} className="flex items-center gap-3 border rounded-xl p-3">
        <img src={"/shop-art/editions/"+id+".webp"} alt="" className="w-14 h-14 object-cover rounded-lg"/>
        <a className="flex-1 underline" href={"/shop/"+id} target="_blank" rel="noreferrer">{title}</a>
        <button className="rounded-lg bg-teal-800 text-white p-3 disabled:opacity-50" disabled onClick={()=>save(id,title)}>{used.includes(id)?"Baixado":used.length>=2?"—":"Baixar"}</button>
      </section>)}</> : !message && "Aguarde…"}
    <p role="status">{message}</p>
  </main>;
}
