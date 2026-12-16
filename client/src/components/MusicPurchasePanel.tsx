import { protectedSongs } from "@shared/featured-calendar";
import { isAndroidReader } from "@/lib/android-reader";
import { formatMusicPrice } from "../../../shared/music-regions";
import { auth } from "@/lib/firebase";
import { getMusicProduct } from "../../../shared/music-products";
import { useEffect, useId, useState, useSyncExternalStore } from "react";
import { useQuery } from "@tanstack/react-query";
import { Link, useLocation } from "wouter";
import { Button } from "@/components/ui/button";
import { useUser } from "@/contexts/UserContext";
import { useToast } from "@/hooks/use-toast";

export type MusicCatalog = { country: string; countryName: string; currency: string; mode: string; fiveSongOffer?: { cents: number; ready: boolean; message?: string }; singleSongOffer?: { cents: number; ready: boolean; message?: string }; videoSongOffer?: { cents: number | null; ready: boolean; message?: string }; products: { id: string; title: string; cents: number | null; slugs: string[]; ready: boolean; message?: string }[] };

function detectDeviceMusicCountry(): Promise<string | null> {
  return new Promise<string | null>(finish => {
    const resolve = (code:string|null) => {clearTimeout(deadline); finish(code);};
    const deadline = setTimeout(() => resolve(null), 16000);
    if (typeof navigator === "undefined" || !navigator.geolocation) { resolve(null); return; }
    navigator.geolocation.getCurrentPosition(async position => {
      try {
        const params = new URLSearchParams({
          latitude: position.coords.latitude.toFixed(2),
          longitude: position.coords.longitude.toFixed(2),
          localityLanguage: "en",
        });
        const response = await fetch("https://api.bigdatacloud.net/data/reverse-geocode-client?" + params.toString(), { cache: "no-store", credentials:"omit", referrerPolicy:"no-referrer", signal:AbortSignal.timeout(5500) });
        if (!response.ok) { resolve(null); return; }
        const result = await response.json();
        const code = typeof result.countryCode === "string" ? result.countryCode.toUpperCase() : "";
        resolve(/^[A-Z]{2}$/.test(code) ? code : null);
      } catch { resolve(null); }
    }, () => resolve(null), { enableHighAccuracy: false, timeout: 7000, maximumAge: 300000 });
  });
}

// Network pricing is available immediately, including on Android. Only a
// direct tap can request device location. Share one result across product cards.
let locationState = {country:"", checking:false, failed:false};
const watchers = new Set<()=>void>();
function observe(fn:()=>void) {
  watchers.add(fn);
  return () => { watchers.delete(fn); };
}
function updateLocation(next:typeof locationState) {
  locationState=next;
  watchers.forEach(fn=>fn());
}
let attempt=0;
function resetLocation() {
  attempt++;
  updateLocation({country:"",checking:false,failed:false});
}
async function retryDeviceLocation() {
  if (locationState.checking) return;
  const id=++attempt;
  updateLocation({...locationState,checking:true,failed:false});
  const country=await detectDeviceMusicCountry().catch(()=>null);
  if (attempt===id) updateLocation({country:country || "", checking:false, failed:!country});
}
export function useDeviceMusicCountry() {
  const state=useSyncExternalStore(observe,()=>locationState,()=>locationState);
  return {deviceCountry:state.country, locationResolved:true, retryDeviceLocation, resetLocation,
    locating:state.checking, locationFailed:state.failed};
}

// A Nigerian phone can use US English and a carrier with a foreign IP.
export function prefersNaira() {
  try {
    if (Intl.DateTimeFormat().resolvedOptions().timeZone === "Africa/Lagos") return true;
  } catch {}
  return typeof navigator !== "undefined" && /^[a-z]{2,3}(?:-[a-z]{4})?-NG(?:-|$)/i.test(navigator.language || "");
}

export function useMusicCatalog(country?: string) {
  const { deviceCountry: located, locationResolved, retryDeviceLocation } = useDeviceMusicCountry();
  const deviceCountry = country || located || (prefersNaira() ? "NG" : "");
  const query = useQuery<MusicCatalog>({ queryKey: ["/api/music-commerce/catalog", "device-location-v2", deviceCountry], enabled: locationResolved && !isAndroidReader(), staleTime: 0, retry: false,
    refetchOnMount: "always", refetchOnWindowFocus: "always", refetchOnReconnect: "always", refetchInterval: 60000,
    queryFn: async () => {
      const params = new URLSearchParams({ localPriceVersion: "5" });
      if (deviceCountry) params.set("country", deviceCountry);
      const response = await fetch("/api/music-commerce/catalog?" + params.toString(), {cache: "no-store"});
      const result = await response.json();
      if (!response.ok) throw new Error(result.message ?? "Purchase options could not be loaded.");
      return result;
    } });
  return { ...query, data: query.isError || !locationResolved ? undefined : query.data, deviceCountry, locationResolved, retryDeviceLocation };
}
export default function MusicPurchasePanel({ productId, songTitle, country }: { productId: string; songTitle?: string; country?: string }) {
  const androidReader = isAndroidReader();
  const { data: catalog, isLoading, error, deviceCountry } = useMusicCatalog(country);
  const { user, getIdToken, signUserOut, loading, emailVerified } = useUser();
  const [, setLocation] = useLocation();
  const { toast } = useToast();
  const [busy, setBusy] = useState(false);
  const emailInputId = useId();
  const [confirmedEmail, setConfirmedEmail] = useState(user?.email ?? "");
  const [policyAccepted, setPolicyAccepted] = useState(false);
  useEffect(() => { setConfirmedEmail(user?.email ?? ""); setPolicyAccepted(false); }, [user?.uid, user?.email, productId]);
  async function changeAccount() {
    await signUserOut();
    setLocation(`/signin?return=${encodeURIComponent(window.location.pathname)}`);
  }
  const { data: access } = useQuery<{ lifetimeFreeDownloads: boolean }>({
    queryKey: ["music-download-access", user?.uid], enabled: !!user,
    queryFn: async () => {
      const token = await getIdToken();
      const response = await fetch("/api/user/download-access", { headers: { Authorization: `Bearer ${token}` } });
      if (!response.ok) throw new Error("Download access could not be checked."); return response.json();
    },
  });
  const slugs = catalog?.products.find(p=>p.id===productId)?.slugs ?? getMusicProduct(productId)?.slugs;
  const freeAccess = access?.lifetimeFreeDownloads === true && !!slugs && !slugs.some(slug=>protectedSongs.has(slug));
  const album = productId.startsWith("album:");
  const five = productId.startsWith("five:");
  const video = productId.startsWith("video:");
  const catalogProduct = catalog?.products.find(p => p.id === productId);
  const singleOffer = video ? catalog?.videoSongOffer : catalog?.singleSongOffer;
  const product = five
    ? (getMusicProduct(productId) ? { ...getMusicProduct(productId)!, ...catalog?.fiveSongOffer, ready: catalog?.fiveSongOffer?.ready === true } : undefined)
    : catalogProduct ?? (getMusicProduct(productId) ? { ...getMusicProduct(productId)!, ...singleOffer, title: songTitle ?? productId, ready: singleOffer?.ready === true } : undefined);
  const priceLabel = catalog && product ? (product.cents == null || (video && !singleOffer) ? "Price unavailable" : formatMusicPrice(product.cents, catalog.currency)) : isLoading ? "Loading price…" : "Local price unavailable";
  const [downloads, setDownloads] = useState<{ title: string; url: string }[]>([]);
  async function buy() {
    if (androidReader && !freeAccess) return;
    if (!user) { setLocation(`/signin?return=${encodeURIComponent(window.location.pathname)}`); return; }
    if (!emailVerified) { setLocation(`/signin?return=${encodeURIComponent(window.location.pathname)}`); return; }
    const accountEmail = androidReader ? user.email ?? "" : confirmedEmail.trim();
    if (!accountEmail || accountEmail.toLowerCase() !== user.email?.toLowerCase()) {
      toast({ title: "Confirm your email", description: "Enter the email of your signed-in account, or choose Use another account.", variant: "destructive" });
      return;
    }
    if (!freeAccess && !policyAccepted) {
      toast({ title: "Confirm the download window", description: "Please confirm that you will download your files within two hours after payment." });
      return;
    }
    setBusy(true);
    try {
      const token = await auth.currentUser?.getIdToken(true);
      if (!token) {
        await signUserOut();
        setLocation(`/signin?return=${encodeURIComponent(window.location.pathname)}`);
        return;
      }
      const response = await fetch("/api/music-commerce/checkout", { method: "POST",
        headers: { "Content-Type": "application/json", Authorization: `Bearer ${token}`, ...(androidReader ? { "X-365-Android-Reader": "1" } : {}) },
        body: JSON.stringify({ productId, email: accountEmail, downloadPolicyAccepted: policyAccepted, expectedCountry: catalog?.country, selectedCountry: deviceCountry || undefined }) });
      if (response.status === 401) {
        await signUserOut();
        toast({ title: "Please sign in again", description: "Your selected songs have been saved." });
        setLocation(`/signin?return=${encodeURIComponent(window.location.pathname)}`);
        return;
      }
      const result = await response.json();
      if (!response.ok) throw new Error(result.message ?? "Checkout could not be opened.");
      if (result.purchaseUrl === "/music/purchases") { setLocation(result.purchaseUrl); return; }
      if (result.downloads) { setDownloads(result.downloads); return; }
      if (result.downloadUrl) { window.location.assign(result.downloadUrl); return; }
      if (androidReader) throw new Error("Purchasing is unavailable in this app.");
      const url = new URL(result.checkoutUrl);
      if (url.protocol !== "https:" || url.hostname !== "checkout.stripe.com") throw new Error("Checkout could not be opened.");
      window.location.assign(url.href);
    } catch (err) {
      const code = (err as { code?: string }).code;
      if (code === "auth/user-token-expired" || code === "auth/invalid-user-token" || code === "auth/user-disabled") {
        await signUserOut();
        toast({ title: "Please sign in again", description: "Your selected songs have been saved." });
        setLocation(`/signin?return=${encodeURIComponent(window.location.pathname)}`);
      } else {
        toast({ title: "Checkout unavailable", description: (err as Error).message, variant: "destructive" });
      }
    }
    finally { setBusy(false); }
  }
  if (androidReader) return <div className="flex flex-wrap items-center gap-3">
    {freeAccess && emailVerified && <Button disabled={busy} onClick={buy}>{busy ? "Preparing…" : "Download Free"}</Button>}
    <Link href="/music/purchases" className="text-sm underline">My Music Purchases</Link>
    {downloads.map(file => <a key={file.url} href={file.url} className="block underline">Download {file.title}</a>)}
  </div>;
  return <section className="rounded-xl border border-primary/20 bg-primary/5 p-4 space-y-3" data-testid={`purchase-${productId}`}>
    {catalog && <p className="text-sm text-muted-foreground">Local price for {catalog.countryName}</p>}
    <h3 className="font-semibold">{album ? product?.title ?? "Music album" : five ? "Download your five songs" : productId === "heaven-reigns-bundle" ? "Download all three tracks" : video ? `Download ${songTitle ?? "this song"} video (MP4)` : `Download ${songTitle ?? product?.title ?? "this track"}`} — {priceLabel}</h3>
    <p className="text-sm text-muted-foreground">{album ? `${product?.slugs.length ?? ""} tracks in the selected format.` : five ? "Five distinct tracks of your choice, including tracks from bundles." : productId === "heaven-reigns-bundle" ? "Original, Instrumental, and Remix MP3s in one ZIP." : video ? "One MP4 video." : "One MP3 track."} One-time purchase{catalog ? ` in ${catalog.currency}` : ""}. No subscription.</p>
    {user ? <div className="space-y-2">
      <label htmlFor={emailInputId} className="block text-sm font-semibold">Confirm your account email</label>
      <input id={emailInputId} type="email" autoComplete="email" required value={confirmedEmail} onChange={e => setConfirmedEmail(e.target.value)} className="w-full rounded-md border bg-background p-3 text-foreground" />
      <p className="text-sm">Signed in as {user.email}. Return with this same account to access your downloads.</p>
      <Button variant="outline" disabled={busy} onClick={changeAccount}>Use another account</Button>
      {!emailVerified && <p role="status">Verify your email before buying. The button below takes you to email verification.</p>}
    </div> : <p className="text-sm font-semibold">Sign in or create an account with your email before paying, so your downloads are linked to you.</p>}
    {!freeAccess && <div className="rounded-lg border p-3 space-y-2">
      <p className="text-sm font-semibold">Download every purchased file within 2 hours after payment. You can retry during those 2 hours. Afterward, download access disappears from your account. Files already saved on your device remain yours.</p>
      {user && <label className="flex items-start gap-2 text-sm"><input type="checkbox" className="mt-1" checked={policyAccepted} onChange={e => setPolicyAccepted(e.target.checked)} /><span>I confirm this is my email and understand the two-hour download window.</span></label>}
    </div>}
    {catalog?.mode === "test" && <p className="text-sm font-semibold">Test checkout only. Live purchases are not enabled.</p>}
    {!product?.ready && !freeAccess && <p className="text-sm" role="status">{error ? error.message : isLoading ? "Loading purchase options…" : product?.message ?? "Paid downloads are coming soon. Listen and watch for free now."}</p>}
    {freeAccess && <p className="text-sm">Your verified account has lifetime free download access.</p>}
    <div className="flex flex-wrap items-center gap-3">
      <Button disabled={loading || busy || (!product?.ready && !freeAccess) || (!!user && emailVerified && !freeAccess && !policyAccepted)} onClick={buy} data-testid={`buy-${productId}`}>
        {busy ? "Preparing…" : !user ? "Sign In to Buy" : !emailVerified ? "Verify Email Before Buying" : freeAccess ? "Download Free" : `Buy ${album ? "Album" : five ? "Five Songs" : productId === "heaven-reigns-bundle" ? "Bundle" : video ? "MP4" : "Track"} — ${priceLabel}`}
      </Button>
      <Link href="/music/purchases" className="text-sm underline">My Music Purchases</Link>
    </div>
    {downloads.map(d => <a key={d.title + d.url} href={d.url} className="block underline">Download {d.title}</a>)}
  </section>;
}
