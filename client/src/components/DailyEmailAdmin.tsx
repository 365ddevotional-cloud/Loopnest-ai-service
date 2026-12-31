import {useQuery} from "@tanstack/react-query";
import {Mail, Users, CheckCircle2, AlertCircle} from "lucide-react";

type Stats={date:string;active:number;full:number;link:number;accepted:number;failed:number;uncertain:number;capacity:number;reservedCredits:number};
export function DailyEmailAdmin(){
  const {data,isLoading,isError,dataUpdatedAt}=useQuery<Stats>({
    queryKey:["/api/admin/daily-email/stats"],
    queryFn:async()=>{const response=await fetch("/api/admin/daily-email/stats",{credentials:"include",cache:"no-store"});if(!response.ok)throw new Error("Email statistics unavailable");return response.json();},
    refetchInterval:60000,refetchOnWindowFocus:true,retry:1,
  });
  if(isLoading)return <p role="status" className="p-5">Loading daily email statistics…</p>;
  if(!data||isError)return <p role="alert" className="p-5 text-muted-foreground">Could not load current email statistics. Please try refreshing.</p>;
  const metrics=[
    {name:"Active subscribers",value:data.active,icon:Users,detail:`${data.full} full · ${data.link} short reading`},
    {name:"Accepted today",value:data.accepted,icon:CheckCircle2,detail:"Confirmed by email provider"},
    {name:"Unsuccessful / uncertain",value:data.failed+data.uncertain,icon:AlertCircle,detail:`${data.failed} declined · ${data.uncertain} uncertain`},
    {name:"Free places remaining",value:Math.max(0,data.capacity-data.active),icon:Mail,detail:`${data.capacity} maximum subscribers`},
  ];
  return <section className="space-y-5 rounded-xl border bg-card p-5">
    <header><h2 className="font-serif text-2xl font-bold flex items-center gap-2"><Mail className="text-primary"/> Daily devotional email</h2><p className="mt-1 text-sm text-muted-foreground">Delivery date: {data.date} · US Central time</p></header>
    <div className="grid gap-3 sm:grid-cols-2">{metrics.map(({name,value,icon:Icon,detail})=><div key={name} className="rounded-lg border p-4"><p className="flex gap-2 items-center text-sm text-muted-foreground"><Icon size={17}/>{name}</p><p className="text-3xl font-semibold tabular-nums my-2">{value.toLocaleString()}</p><p className="text-xs text-muted-foreground">{detail}</p></div>)}</div>
    <p className="text-sm leading-relaxed text-muted-foreground">First deliveries are automatic; regular deliveries run between 7 and 11 a.m. Central time. Each address receives at most one delivery attempt per day. A provider acceptance is not proof of inbox delivery. The service uses only free email credits and pauses when the reserve reaches {data.reservedCredits}.</p>
    <p className="text-xs text-muted-foreground">Refreshes every minute when open · Updated {new Date(dataUpdatedAt).toLocaleTimeString()}</p>
  </section>;
}
