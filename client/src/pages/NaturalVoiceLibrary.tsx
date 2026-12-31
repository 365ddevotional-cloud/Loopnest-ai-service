import {Volume2} from 'lucide-react';
import {useState} from 'react';
import {useQuery,useMutation} from '@tanstack/react-query';
import {Link} from 'wouter';
import {useUser} from '@/contexts/UserContext';
import {Button} from '@/components/ui/button';
import {isAndroidReader} from '@/lib/android-reader';
import {NATURAL_VOICE_PATH,NATURAL_VOICE_MONTHLY_LABEL,type NaturalVoiceStatus,AUDIOBOOK_MUSIC_COMBO_MONTHLY_LABEL,type ComboPreviewQuote} from '@shared/natural-voice';

export default function NaturalVoiceLibrary(){
 const {user,getIdToken,emailVerified}=useUser();const [accepted,setAccepted]=useState(false);const [search,setSearch]=useState('');
 async function call(path:string,body?:object){const token=await getIdToken();const response=await fetch('/api/natural-voice/'+path,{method:body?'POST':'GET',headers:{...(token?{Authorization:`Bearer ${token}`}:{ }),...(body?{'Content-Type':'application/json'}:{})},body:body?JSON.stringify(body):undefined});const data=await response.json();if(!response.ok)throw Error(data.message||'Please try again shortly.');return data;}
 const status=useQuery<NaturalVoiceStatus>({queryKey:['natural-voice',user?.uid],queryFn:()=>call('status'),staleTime:0,retry:false,refetchInterval:30000});
 const books=useQuery<{id:string;title:string;author?:string;artworkUrl?:string}[]>({queryKey:['natural-voice-library'],queryFn:()=>call('library'),retry:false});
 const combo=useQuery<ComboPreviewQuote>({queryKey:['audiobook-music-combo-preview'],queryFn:()=>call('combo-preview'),enabled:!isAndroidReader(),retry:false,staleTime:300000});
 const subscribe=useMutation({mutationFn:()=>call('checkout',{acceptedMonthlyPrice:accepted}),onSuccess:data=>window.location.assign(data.url)});
 const cancel=useMutation({mutationFn:()=>call('cancel',{}),onSuccess:()=>void status.refetch()});
 const active=status.data?.active;const visible=books.data?.filter(b=>b.title.toLowerCase().includes(search.toLowerCase()));
 if(isAndroidReader()&&!active)return <main className="mx-auto max-w-3xl py-6"><h1 className="font-serif text-3xl font-bold">Audiobook Library</h1><p className="mt-4">Sign in to access your existing Audiobook Membership.</p>{!user&&<Button asChild className="mt-4"><Link href={'/signin?return='+encodeURIComponent(NATURAL_VOICE_PATH)}>Sign in</Link></Button>}{status.isPending&&<p role="status">Checking access…</p>}{status.error&&<p role="alert">{status.error.message}</p>}</main>;
 return <main className="mx-auto max-w-5xl py-5">
  <Link className="underline" href="/shop">← Ministry Shop</Link>
  <h1 className="mt-5 font-serif text-3xl font-bold">Audiobook Library</h1>
  <p className="mt-3 text-lg">Read and listen to books in English at your own pace.</p>
  <section className="mt-6 space-y-4 rounded-xl border border-orange-300 p-5" aria-label="Audiobook monthly plan">
   <h2 className="text-xl font-bold">Audiobook Membership</h2><p className="text-2xl font-bold">{NATURAL_VOICE_MONTHLY_LABEL} USD per month</p>
   <p>Read books in the app and listen as often as you like during your subscription. Your place saves automatically. Newly requested narration is saved section by section and reused for other readers.</p>
   <p className="text-sm">No free trial. Renews monthly until cancelled. Cancel renewal at any time; access continues through your paid period. PDF book downloads and music purchases are sold separately. English digital narration is available now; your existing preview language options remain available.</p>
   <p className="text-sm">New recordings may need preparation time. If the voice service reaches its allowance, saved audio remains available while new sections wait for preparation.</p>
   {status.isPending&&<p role="status">Checking your membership…</p>}
   {status.error&&<p role="alert">{status.error.message}</p>}
   {active?<>
    <p role="status" className="font-semibold">{status.data?.owner?'Owner access is active.':'Your Audiobook Membership is active.'}</p>
    {status.data?.paidUntil&&<p>Access through {new Date(status.data.paidUntil).toLocaleDateString()}.</p>}
    {!status.data?.owner&&(status.data?.cancelAtPeriodEnd?<p>Renewal cancelled. You can listen through your paid period.</p>:<Button variant="outline" disabled={cancel.isPending} onClick={()=>cancel.mutate()}>Cancel monthly renewal</Button>)}
   </>:!user?<Button asChild><Link href={'/signin?return='+encodeURIComponent(NATURAL_VOICE_PATH)}>Sign in to subscribe</Link></Button>:!emailVerified?<p>Verify your email in My Account before subscribing.</p>:isAndroidReader()?<p>Visit 365dailydevotional.com in your browser to manage your subscription.</p>:<>
    <label className="flex items-start gap-3"><input className="mt-1" type="checkbox" checked={accepted} onChange={e=>setAccepted(e.target.checked)}/><span>I agree to pay {NATURAL_VOICE_MONTHLY_LABEL} USD every month until I cancel. There is no free trial.</span></label>
    <Button disabled={!accepted||!status.data?.enabled||subscribe.isPending} onClick={()=>subscribe.mutate()}>{subscribe.isPending?'Opening secure checkout…':`Subscribe for ${NATURAL_VOICE_MONTHLY_LABEL}/month`}</Button>
    {status.data&&!status.data.enabled&&<p role="status">Enrollment will open when the audiobook service is ready.</p>}
   </>}
   {(subscribe.error||cancel.error)&&<p role="alert">{subscribe.error?.message||cancel.error?.message}</p>}
  </section>
  {!isAndroidReader()&&<section className="mt-6 space-y-3 rounded-xl border border-orange-300 p-5" aria-label="Audiobook and music combo">
   <h2 className="text-xl font-bold">Audiobook &amp; SpiritTone Gold Combo</h2>
   <p className="text-2xl font-bold">{AUDIOBOOK_MUSIC_COMBO_MONTHLY_LABEL} USD per month</p>
   {combo.data?.currency&&combo.data.currency!=='USD'&&typeof combo.data.estimateMajor==='number'&&<p className="text-sm">Estimated local price: {new Intl.NumberFormat(undefined,{style:'currency',currency:combo.data.currency}).format(combo.data.estimateMajor)} per month.</p>}
   <ul className="list-disc space-y-1 pl-5"><li>Audiobook Membership benefits</li><li>Ten eligible gospel songs each billing month, in two selections of five</li><li>Music downloads in MP3 and MP4 where the selected edition supports them, with artwork, lyrics and English translations where available</li><li>Cancel monthly renewal at any time</li></ul>
   <p role="status" className="text-sm font-semibold">Coming soon — enrollment is not open. Regional prices and download eligibility will be confirmed before checkout.</p>
   <p className="text-sm text-muted-foreground">PDF book downloads are separate.</p>
  </section>}
  <h2 className="mt-8 font-serif text-2xl font-bold">Choose a book</h2>
  <label className="mt-4 block">Search books<input className="mt-1 block min-h-11 w-full rounded border bg-background p-3" value={search} onChange={e=>setSearch(e.target.value)}/></label>
  {books.error&&<p role="alert">{books.error.message}</p>}
  <ul className="mt-5 grid gap-4 sm:grid-cols-2 lg:grid-cols-3">{visible?.map(book=><li key={book.id} className="flex flex-col rounded-xl border p-4">
   {book.artworkUrl&&<img src={book.artworkUrl} alt="" loading="lazy" className="mx-auto h-40 max-w-full object-contain"/>}
   <h3 className="mt-3 font-semibold">{book.title}</h3><p className="text-sm text-muted-foreground">Digitally narrated</p>{book.author&&<p className="text-sm">{book.author}</p>}
   <Link href={active?'/shop/listen/'+encodeURIComponent(book.id):'/shop/'+encodeURIComponent(book.id)} className="mt-4 inline-flex min-h-11 items-center underline">{active?<><Volume2 size={18} className="mr-2" aria-hidden/>Listen to book</>:'View book'}</Link>
  </li>)}</ul>
 </main>;
}
