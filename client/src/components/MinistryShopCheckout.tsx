import { zoneCountries } from "./shop-zones";
import { shopCurrencies } from "@shared/shop-countries";
import { isMinistryShopAdminEmail } from "@shared/ministry-shop-access";
import { translateAppText as tx } from "@/utils/i18n";
import { useI18n } from "@/hooks/useI18n";
import {audioOwnership} from "@shared/shop-audiobook";
import { isAndroidReader } from "@/lib/android-reader";
import { useState, useSyncExternalStore } from "react";
import { useMutation, useQuery } from "@tanstack/react-query";
import { Link } from "wouter";
import { Button } from "@/components/ui/button";
import { useUser } from "@/contexts/UserContext";
import { formatMusicPrice } from "@shared/music-regions";
import { prefersNaira, useDeviceMusicCountry } from "./MusicPurchasePanel";

type Price = { unavailableReason?: 'paused' | 'files' | 'region'; confirmNigeria?:boolean; estimateMajor?:number; estimateCurrency?:string; audioEditionId?: string; audioAmount?: number; readListenAmount?: number; amount: number; currency: string; country: string; ready: boolean; usdFallback?: boolean };
type ShopPrices = { country?: string; products: Record<string, Price> };

export function checkoutNotice(price?: Price) {
  if (price?.unavailableReason === "paused") return tx("Sales paused");
  if (price?.unavailableReason === "files") return tx("Download not ready");
  if (price?.unavailableReason === "region") return tx("This edition requires a verified, eligible country.");
  return tx("Checkout unavailable");
}

export function shopProductPath(id: string, country?: string) {
  return `/shop/${encodeURIComponent(id)}${country === "NG" ? "?country=NG" : ""}`;
}

export function formatShopPrice(price: Price) {
  if (price.estimateMajor !== undefined) {
    const currency = price.estimateCurrency || price.currency;
    return "≈ " + new Intl.NumberFormat("en", {style:"currency",currency,currencyDisplay:"code"}).format(price.estimateMajor);
  }
  const amount = formatMusicPrice(price.amount, price.currency);
  return price.usdFallback ? `${amount} USD` : amount;
}

// Display only. Checkout still independently verifies the region and amount.
const preferenceKey = "365-shop-country-v1";
function initialCountry() {
  if (typeof window === "undefined") return "";
  if (/^\/shop(?:\/[^/]+)?\/?$/.test(window.location.pathname) && new URLSearchParams(window.location.search).get("country") === "NG") {
    try { window.sessionStorage.setItem(preferenceKey, "NG"); } catch {}
    return "NG";
  }
  try {
    const code = window.sessionStorage.getItem(preferenceKey) || "";
    return /^[A-Z]{2}$/.test(code) && shopCurrencies[code] ? code : "";
  } catch { return ""; }
}
let browsingCountry = initialCountry();
const listeners = new Set<() => void>();
function subscribeCountry(fn:()=>void) {
  listeners.add(fn);
  return () => { listeners.delete(fn); };
}
function countryHint() {
  if (prefersNaira()) return "NG";
  let zone = "";
  try { zone = Intl.DateTimeFormat().resolvedOptions().timeZone; } catch {}
  if (zoneCountries[zone]) return zoneCountries[zone];
  const code = typeof navigator === "undefined" ? "" : navigator.language.split("-").pop() || "";
  return code !== "US" && shopCurrencies[code] ? code : "";
}
export function useShopPrices() {
  const selected = useSyncExternalStore(subscribeCountry,()=>browsingCountry,()=>"");
  const { deviceCountry, locationResolved, retryDeviceLocation, resetLocation, locating, locationFailed } = useDeviceMusicCountry();
  const selectCountry = (code:string) => {
    resetLocation();
    browsingCountry = code;
    try {
      if (code) window.sessionStorage.setItem(preferenceKey, code);
      else window.sessionStorage.removeItem(preferenceKey);
      const url = new URL(window.location.href);
      if (url.searchParams.has("country")) {
        url.searchParams.delete("country");
        window.history.replaceState(window.history.state, "", url);
      }
    } catch {}
    listeners.forEach(fn=>fn());
  };
  const useLocationNow = () => {
    selectCountry("");
    void retryDeviceLocation();
  };
  const hint = countryHint();
  const country = selected || deviceCountry || (hint === "NG" ? "NG" : "");
  const query = useQuery<ShopPrices>({
    queryKey: ["ministry-shop-local-v4", country, hint],
    enabled: locationResolved || !!selected,
    refetchOnWindowFocus: "always", refetchOnMount:"always", refetchOnReconnect:"always",
    staleTime: 60_000,
    queryFn: async () => {
      const params = new URLSearchParams();
      if (country) params.set("country", country);
      else if (hint) params.set("hint", hint);
      const result = await shopRequest<ShopPrices>(`/api/ministry-shop/prices?${params}`);
      if (country && result.country !== country) throw new Error("Country mismatch");
      return result;
    },
  });
  return { ...query, data: query.isError || (!locationResolved && !selected) ? undefined : query.data, selected, selectCountry, locating, locationFailed, useLocationNow, deviceCountry };
}

async function shopRequest<T>(path: string, token?: string, body?: object): Promise<T> {
  const response = await fetch(path, {
    cache: "no-store",
    method: body ? "POST" : "GET",
    headers: { ...(token ? { Authorization: `Bearer ${token}` } : {}), ...(body ? { "Content-Type": "application/json" } : {}) },
    ...(body ? { body: JSON.stringify(body) } : {}),
  });
  const data = await response.json().catch(() => null);
  if (!response.ok || data === null) throw new Error(data?.message ?? "The shop is temporarily unavailable.");
  return data as T;
}

export function ShopCheckout({ productId, price }: { productId: string; price?: Price }) {
  useI18n();
  const { user, emailVerified, getIdToken } = useUser();
  const [confirmedFor, setConfirmedFor] = useState("");
  const confirmationKey = JSON.stringify([user?.uid,productId,price?.currency,price?.amount]);
  const confirmed = !price?.confirmNigeria || confirmedFor === confirmationKey;
  const [accepted, setAccepted] = useState(false);
  const [choice,setChoice]=useState<"ebook"|"read-listen">("ebook");
  const ownership=useQuery<ShopPurchase[]>({queryKey:["ministry-shop-purchases",user?.uid],enabled:!!user && !!emailVerified && !!price?.audioEditionId && !isAndroidReader(),queryFn:async()=>{
    const token=await getIdToken();if(!token)throw new Error("Sign in to view purchases.");return shopRequest("/api/ministry-shop/purchases",token);
  }});
  const {ownedBook,ownedAudio}=audioOwnership(productId,price?.audioEditionId,ownership.data);
  const purchaseKind=ownedBook ? "audio" : choice;
  const selectedPrice = price && {...price,amount:purchaseKind === "audio" ? price.audioAmount ?? price.amount : purchaseKind === "read-listen" ? price.readListenAmount ?? price.amount : price.amount};
  const purchase = useMutation({
    mutationFn: async () => {
      const token = await getIdToken();
      if (!token || !price?.ready || !accepted || !confirmed || isAndroidReader()) throw new Error("Checkout is unavailable.");
      return shopRequest<{checkoutUrl?: string; purchaseUrl?: string}>("/api/ministry-shop/checkout", token, {
        productId, country: price.country, amount: selectedPrice!.amount, currency: price.currency, acceptedDownloadPolicy: accepted, ...(price.confirmNigeria ? {confirmNigeria:true} : {}), purchaseKind, ...(ownedBook ? {bookSessionId:ownedBook.sessionId}:{}),
      });
    },
    onSuccess: result => {
      const target = result.checkoutUrl ?? result.purchaseUrl;
      if (target) window.location.assign(target);
    },
  });

  if (isAndroidReader()) return <p className="mt-4 text-sm text-muted-foreground">{tx("Browse the collection here. Your completed purchases are available in Shop purchases.")}</p>;
  if (!price?.ready) return <p className="mt-4 text-sm text-muted-foreground">{checkoutNotice(price)}</p>;
  const currencyNotice = price.usdFallback && <p className="text-sm text-muted-foreground">{tx("Your card will be charged in US dollars. Your bank may charge a currency conversion fee.")}</p>;
  if (!user || !emailVerified) return (
    <div className="mt-4 space-y-2">
      {currencyNotice}
      <Button asChild><Link href={`/signin?return=${encodeURIComponent(shopProductPath(productId, price.country))}`}>{user ? tx("Verify email to buy") : tx("Sign in to buy")}</Link></Button>
    </div>
  );
  return (
    <div className="mt-5 space-y-3">
      {currencyNotice}
      {ownedBook ? <div className="space-y-2 rounded-lg border p-3"><p className="text-sm font-semibold">{tx("You already own this book.")}</p><Button asChild variant="outline"><Link href={`/shop/read/${ownedBook.readerEditionId}`}>{ownedAudio?tx("Read and listen"):tx("Read your book")}</Link></Button>{!ownedAudio && <p className="text-sm">{tx("Add the audiobook for")} {formatShopPrice({...price,amount:price.audioAmount!})} {tx("once.")}</p>}</div> : price.audioAmount && price.readListenAmount && <fieldset className="space-y-2 rounded-lg border p-3"><legend className="px-1 font-semibold">{tx("Choose your edition")}</legend>
        {(["ebook","read-listen"] as const).map(kind=><label key={kind} className="flex items-center gap-2 text-sm"><input type="radio" name={`shop-edition-${productId}`} value={kind} checked={choice===kind} onChange={()=>{setChoice(kind);setAccepted(false);}} />{kind==="ebook"?tx("Read — eBook"):tx("Read + Listen")} · {formatShopPrice({...price,amount:kind==="read-listen"?price.readListenAmount!:price.amount})}</label>)}
      </fieldset>}
      {price.audioAmount && <p className="text-xs text-muted-foreground">{tx("Audiobook: digitally narrated in English, US male voice. One payment, repeat listening in your account. No monthly subscription.")}</p>}
      {!(ownedBook && ownedAudio) && <>
      {price.confirmNigeria && <label className="flex items-start gap-2 text-sm text-muted-foreground">
        <input type="checkbox" className="mt-1" checked={confirmed} onChange={e=>setConfirmedFor(e.target.checked ? confirmationKey : "")} />
        {tx("I confirm that I live in Nigeria and want to pay in Nigerian naira (₦).")}
      </label>}
      <label className="flex items-start gap-2 text-sm text-muted-foreground">
        <input className="mt-1" type="checkbox" checked={accepted} onChange={event => setAccepted(event.target.checked)} />
        {purchaseKind === "audio" ? tx("I understand this is an in-app audiobook upgrade for a book I already purchased, using this same account.") : purchaseKind === "read-listen" ? tx("I understand that my PDF download window is two hours from payment. Audiobook listening has no two-hour limit.") : tx("I understand that my download window is two hours from payment.")}
      </label>
      <Button disabled={!accepted || !confirmed || purchase.isPending || ownership.isLoading} onClick={() => purchase.mutate()}>
        {purchase.isPending ? tx("Opening Stripe…") : tx(ownedBook ? "Add audiobook for {price}" : "Buy for {price}", {price: formatShopPrice({...selectedPrice!,estimateMajor:undefined})})}
      </Button>
      {purchase.error && <p role="alert" className="text-sm text-destructive">{purchase.error.message}</p>}
      </>}
    </div>
  );
}

type ShopPurchase = { productId:string; readerEditionId?:string; purchaseKind?:string; sessionId: string; title: string; status: string; downloadExpiresAt: string | null };

export function MinistryShopPurchases() {
  useI18n();
  const { user, loading } = useUser();
  const returnTo = window.location.pathname + window.location.search;
  const returnedSession = new URLSearchParams(window.location.search).get("session_id");

  return (
    <main className="mx-auto max-w-3xl space-y-5 px-4 py-10">
      <Link href="/shop" className="text-sm font-semibold text-primary hover:underline">{tx("← Back to 365 Ministry Shop")}</Link>
      <h1 className="font-serif text-3xl font-bold">{tx("Shop purchases")}</h1>
      {loading ? <p>{tx("Loading account…")}</p> : user ? (
        <ShopPurchaseList key={user.uid} uid={user.uid} returnedSession={returnedSession} />
      ) : (
        <Button asChild><Link href={`/signin?return=${encodeURIComponent(returnTo)}`}>{tx("Sign in to view purchases")}</Link></Button>
      )}
    </main>
  );
}

function ShopPurchaseList({ uid, returnedSession }: { uid: string; returnedSession: string | null }) {
  useI18n();
  const { getIdToken } = useUser();
  const [retrySession, setRetrySession] = useState<string | null>(null);
  const lookup = retrySession ?? returnedSession;
  const purchases = useQuery<ShopPurchase[]>({
    queryKey: ["ministry-shop-purchases", uid, lookup],
    refetchOnMount: "always",
    queryFn: async () => {
      const token = await getIdToken();
      if (!token) throw new Error("Sign in to see your shop purchases.");
      if (lookup && /^cs_(test|live)_[A-Za-z0-9_]+$/.test(lookup)) {
        // Still show the order list and manual retry if Stripe hasn't confirmed yet.
        await shopRequest("/api/ministry-shop/confirm-return", token, { sessionId: lookup }).catch(() => undefined);
      }
      return shopRequest("/api/ministry-shop/purchases", token);
    },
  });
  const download = useMutation({
    mutationFn: async (sessionId: string) => {
      const token = await getIdToken();
      if (!token) throw new Error("Sign in to access downloads.");
      return shopRequest<{ files: { name: string; url: string }[] }>("/api/ministry-shop/download", token, { sessionId });
    },
    onSuccess: () => { void purchases.refetch(); },
  });
  const orders = purchases.data ?? [];
  const returnedOrder = orders.find(order => order.sessionId === returnedSession);
  const visibleOrders = returnedOrder ? [returnedOrder, ...orders.filter(order => order !== returnedOrder)] : orders;

  return (
    <>
      {purchases.isLoading && <p>{tx("Loading purchases…")}</p>}
      {purchases.error && <p role="alert">{purchases.error.message}</p>}
      {purchases.data && !returnedOrder && returnedSession && (
        <p className="text-muted-foreground">{tx("This order is not listed. Use the account you checked out with, or refresh purchases if you just paid.")}</p>
      )}
      {purchases.data && !visibleOrders.length && <p className="text-muted-foreground">{tx("There are no shop purchases on this account.")}</p>}
      {(purchases.error || (returnedSession && !returnedOrder && purchases.data)) && (
        <Button variant="outline" disabled={purchases.isFetching} onClick={() => void purchases.refetch()}>{tx("Refresh purchases")}</Button>
      )}
      {visibleOrders.map(order => {
        const expired = !!order.downloadExpiresAt && Date.parse(order.downloadExpiresAt) <= Date.now();
        const selected = download.variables === order.sessionId;
        return (
          <section className="space-y-3 rounded-xl border p-4" key={order.sessionId}>
            <h2 className="font-semibold">{order.title}</h2>
            {order.status === "paid" && order.readerEditionId && <Button asChild><Link href={`/shop/read/${order.readerEditionId}`}>{order.purchaseKind === "audio" || order.purchaseKind === "read-listen" ? tx("Read and listen") : tx("Read book")}</Link></Button>}
            {order.status === "pending" && <p role="status" className="text-sm text-muted-foreground">{tx("Payment is still pending. If you just paid, refresh purchases before trying to pay again.")} <button className="underline" disabled={purchases.isFetching} onClick={() => order.sessionId === lookup ? void purchases.refetch() : setRetrySession(order.sessionId)}>{tx("Refresh purchases")}</button></p>}
            {order.purchaseKind === "audio" ? order.status === "paid" && <p className="text-sm text-muted-foreground">{tx("Audiobook access stays in this account. Open the reader to listen.")}</p> : expired ? <p className="text-sm text-muted-foreground">{tx("Your two-hour download window has ended.")}</p> : (
              <>
                <Button variant="outline" disabled={download.isPending} onClick={() => download.mutate(order.sessionId)}>
                  {selected && download.isPending ? tx("Checking payment…") : tx("Get download links")}
                </Button>
                {selected && download.error && <p role="alert" className="text-sm text-destructive">{download.error.message}</p>}
                {selected && download.data && <ul className="space-y-1">
                  {download.data.files.map(file => <li key={file.url}><a href={file.url} className="text-primary underline">{file.name}</a></li>)}
                </ul>}
              </>
            )}
          </section>
        );
      })}
    </>
  );
}

export function GoldSandboxCheckout() {
  const { user, getIdToken } = useUser();
  const [accepted, setAccepted] = useState(false);
  const availability = useQuery({
    queryKey: ["gold-sandbox-availability"],
    queryFn: () => shopRequest<{enabled:boolean;sandbox:boolean}>("/api/spirittone-gold/availability"),
    enabled: !isAndroidReader(),
  });
  const action = useMutation({
    mutationFn: async (mode: "checkout" | "cancel") => {
      const token = await getIdToken();
      if (!token) throw new Error("Sign in to manage membership.");
      return shopRequest<{url?:string; cancelAtPeriodEnd?:boolean}>(`/api/spirittone-gold/${mode}`,token,
        mode === "checkout" ? {acceptedMonthlyPrice:accepted} : {});
    },
    onSuccess: result => { if (result.url) window.location.assign(result.url); },
  });
  if (!availability.data?.enabled) return isAndroidReader()?null:<section className="mt-4 space-y-3"><Link className="underline" href="/shop/natural-voice">View regional Gold and combo membership prices</Link>{user&&<Button variant="outline" disabled={action.isPending} onClick={()=>action.mutate('cancel')}>Cancel existing Gold renewal</Button>}{action.error&&<p role="alert">{action.error.message}</p>}{action.data?.cancelAtPeriodEnd&&<p>Renewal cancelled.</p>}</section>;
  if (!user) return <Link href="/signin?return=%2Fshop%2FsOkZu">Sign in to join SpiritTone Gold</Link>;
  return <section className="mt-4 space-y-3">
    <label className="flex items-center gap-2"><input type="checkbox" checked={accepted}
      onChange={e=>setAccepted(e.target.checked)} />{availability.data.sandbox ? "Test a $4.99 monthly membership in the sandbox" : "I agree to pay $4.99 each month until I cancel."}</label>
    <Button disabled={!accepted || action.isPending} onClick={()=>action.mutate("checkout")}>{availability.data.sandbox ? "Open sandbox checkout" : "Join SpiritTone Gold"}</Button>
    <Button variant="outline" disabled={action.isPending} onClick={()=>action.mutate("cancel")}>Cancel renewal</Button>
    {action.error && <p role="alert">{action.error.message}</p>}
    {action.data?.cancelAtPeriodEnd && <p role="status">Renewal canceled. Your current paid period continues.</p>}
  </section>;
}

type GoldLibrary = {
  period: { invoice_id:string; ends_at:string; used:number } | null;
  songs: { id:string; title:string; owned:boolean }[];
};

export function GoldMemberDownloads() {
  const {user,getIdToken} = useUser();
  const [songs,setSongs] = useState<string[]>([]);
  const [request,setRequest] = useState(()=>crypto.randomUUID());
  const library = useQuery({
    queryKey:["gold-download-library",user?.uid], enabled:!!user,
    queryFn:async()=>{
      const token = await getIdToken();
      if (!token) throw new Error("Sign in to view your songs.");
      return shopRequest<GoldLibrary>("/api/spirittone-gold/library",token);
    },
  });
  const claim = useMutation({
    mutationFn:async()=>{
      const token = await getIdToken();
      if (!token || !library.data?.period) throw new Error("Sign in to your membership.");
      return shopRequest<{files:{id:string;title:string;url:string}[]}>("/api/spirittone-gold/select",token,
        {invoice:library.data.period.invoice_id,request,songs});
    },
    onSuccess:()=>{void library.refetch();},
  });
  const period = library.data?.period;
  if (!period) return null;
  return <section className="mt-5 space-y-3">
    <h2 className="text-lg font-bold">Your Gold downloads</h2>
    <p>{2-period.used} of 2 sets remaining through {new Date(period.ends_at).toLocaleDateString()}.</p>
    {claim.data ? <><ul>{claim.data.files.map(f=><li key={f.id}><a className="underline" href={f.url}>Download {f.title}</a></li>)}</ul>
      {period.used < 2 && <Button onClick={()=>{claim.reset();setSongs([]);setRequest(crypto.randomUUID());}}>Choose another set</Button>}</>
      : period.used < 2 && <fieldset disabled={claim.isPending}><legend>Choose five songs</legend>
        {library.data?.songs.map(song=><label className="flex items-center gap-2 py-1" key={song.id}>
          <input type="checkbox" checked={songs.includes(song.id)} disabled={songs.length===5 && !songs.includes(song.id)}
            onChange={e=>{setSongs(e.target.checked?[...songs,song.id]:songs.filter(id=>id!==song.id));setRequest(crypto.randomUUID());}}/>
          {song.title}{song.owned && " (already owned)"}</label>)}
        <Button disabled={songs.length!==5 || claim.isPending} onClick={()=>claim.mutate()}>Confirm five songs</Button></fieldset>}
    {claim.error && <p role="alert">{claim.error.message}</p>}
  </section>;
}


export function OwnerLibraryFiles({productId}:{productId:string}) {
  const {user,emailVerified} = useUser();
  if (!user || !emailVerified || !isMinistryShopAdminEmail(user.email)) return null;
  // Switching accounts/products destroys prior owner results and signed links.
  return <AuthorizedOwnerLibraryFiles key={`${user.uid}:${productId}`} productId={productId}/>;
}

function AuthorizedOwnerLibraryFiles({productId}:{productId:string}) {
  const {user,getIdToken} = useUser();
  const access = useQuery({queryKey:["owner-library",user!.uid],staleTime:0,gcTime:0,retry:false,
    queryFn:async()=>shopRequest<{allowed:boolean}>("/api/ministry-shop/owner-access",(await getIdToken()) ?? undefined)});
  const open = useMutation({mutationFn:async()=>shopRequest<{files:{name:string;type:string;url:string}[]}>(
    "/api/ministry-shop/owner-files",(await getIdToken()) ?? undefined,{productId})});
  if (!access.data?.allowed) return null;
  return <section className="mt-4 space-y-2">
    <Button onClick={()=>open.mutate()} disabled={open.isPending}>Open owner files</Button>
    {open.error && <p role="alert">{open.error.message}</p>}
    {open.data?.files.map(file=><div key={file.url}>
      {file.type==="audio/mpeg" && <audio controls preload="none" src={file.url} />}
      <a className="underline" href={file.url} target="_blank" rel="noopener noreferrer">
        {file.type==="application/pdf"?"Read or save PDF":file.type==="audio/mpeg"?"Open full recording":"Download"} · {file.name}
      </a></div>)}
  </section>;
}

