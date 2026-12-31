import { NATURAL_VOICE_MONTHLY_LABEL } from "@shared/natural-voice";
import { BookPreviewReader } from "@/components/BookPreviewReader";
import { WeeklyMusicFeature } from "@/components/SongOfTheWeek";
import { FeatureArt, Features, ShopShelf } from "@/components/ShopShelf";
import { useMusicPlayer } from "@/contexts/MusicPlayerContext";
import { heavenTrackSlugs } from "@shared/music-products";
import { formatMusicPrice } from "@shared/music-regions";
import MusicAlbums, { type Album } from "@/components/MusicAlbums";
import MusicPurchasePanel, { useMusicCatalog } from "@/components/MusicPurchasePanel";
import { seasonalCover, protectedSongs } from "@shared/featured-calendar";
import { shopCurrencies } from "@shared/shop-countries";
import { getBookTopic, WEEKLY_BOOKS_PATH } from "@/lib/shop-books";
import { useWeeklyBooks } from "@/hooks/useWeeklyBooks";

import { christmasInstrumentals } from "@/lib/christmas-instrumentals";
import { productEdition, recordingTitle, recordingGroups } from "@shared/song-editions";
import { RecordingLanguages } from "@/components/RecordingLanguages";
import { orderReleases, useReleaseFavorites } from "@/lib/release-order";
import { EnglishLyrics } from "@/components/EnglishLyrics";
import { christmasPreview } from "@shared/christmas-2026-releases";
import { translateAppText as tx } from "@/utils/i18n";
import { useI18n } from "@/hooks/useI18n";
import { isAndroidReader } from "@/lib/android-reader";
import SpiritToneTimedPreview from "@/components/SpiritToneTimedPreview";
import { songLanguageCategories } from "@shared/song-languages";
import { createContext, useContext, useEffect, useState } from "react";
import { Link, useRoute } from "wouter";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import { BookOpen, Eye, Headphones, Music2, Search, Sparkles } from "lucide-react";
import { Helmet } from "react-helmet-async";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { checkoutNotice, shopProductPath, OwnerLibraryFiles, GoldMemberDownloads, GoldSandboxCheckout, formatShopPrice, MinistryShopPurchases, ShopCheckout, useShopPrices } from "@/components/MinistryShopCheckout";
import { useAuth } from "@/contexts/AuthContext";
import { useUser } from "@/contexts/UserContext";
import { isMinistryShopAdminEmail } from "@shared/ministry-shop-access";
import staticCatalog from "@/data/ministry-shop-catalog.json";
type CatalogProduct = (typeof staticCatalog)[number] & { artworkUrl?: string; description?: string; author?: string; lyrics?: string; instrumental?: boolean; previewTitle?: string; previewText?: string; previewEnding?: string; pageCount?: number };
const CatalogContext = createContext<CatalogProduct[]>(staticCatalog);
import bookPreviewData from "@/data/ministry-shop-book-previews.json";

const bookPreviews: Record<string, { section: string; quote?: string; excerpt: string; exercise?: string }> = bookPreviewData;
const audioPreviews = import.meta.glob<string>("/src/assets/shop-previews/*.mp3", {
  eager: true, import: "default", query: "?url",
});

const filters = ["All", "Book", "Music", "Membership"] as const;
const icons = { Book: BookOpen, Music: Headphones, Membership: Sparkles };

const viewKey = ["/api/ministry-shop/views"] as const;
type ShopProduct = CatalogProduct;
type ShopMusicMetadata = { language: string; genre: string; songType: string };
type ShopArtworkResponse = {
  recordings?: Recording[];
  artwork: Record<string, string>;
  metadata: Record<string, ShopMusicMetadata>;
};

function ProductViews({ total }: { total?: number }) {
  useI18n();
  if (total === undefined) return null;
  return (
    <span className="inline-flex items-center gap-1 text-xs text-muted-foreground">
      <Eye size={13} aria-hidden="true" /> {total.toLocaleString()} {total === 1 ? tx("visit") : tx("visits")}
    </span>
  );
}

function ProductArtwork({ product, detail = false, artworkUrl }: { product: CatalogProduct; detail?: boolean; artworkUrl?: string }) {
  useI18n();
  const Icon = icons[product.kind as keyof typeof icons];
  const [failed, setFailed] = useState(false);
  const slug = "spiritToneSlug" in product && typeof product.spiritToneSlug === "string" ? product.spiritToneSlug : null;
  const { data: sourceSong } = useQuery<SpiritToneSongDetails>({
    queryKey: ["spirit-tone-shop-release", slug],
    queryFn: async ({ signal }) => {
      const response = await fetch(`/api/songs/by-slug/${encodeURIComponent(slug!)}`, { signal });
      if (!response.ok) throw new Error("Original artwork unavailable");
      return response.json();
    },
    enabled: detail && !!slug,
    retry: false,
    staleTime: 5 * 60 * 1000,
  });
  const resolvedArtwork = seasonalCover.get(slug || "") || (product.id==="christmasinmotion" ? "/music/christmas-in-motion.png" : null) || productEdition.get(product.id)?.art || product.artworkUrl || (detail && slug ? sourceSong?.coverImageUrl : undefined) || artworkUrl || `/shop-art/${product.id}.webp`;
  // A 404 on the placeholder may occur before the source artwork query resolves.
  // Reset fallback state when the real artwork becomes available.
  useEffect(() => { setFailed(false); }, [resolvedArtwork]);
  const detailAspect = product.kind === "Book" ? "aspect-[2/3]" : "aspect-square";
  const frame = detail
    ? `w-full max-w-md self-start justify-self-center rounded-xl ${detailAspect}`
    : `w-full rounded-xl ${detailAspect}`;

  return (
    <div className={`flex items-center justify-center overflow-hidden bg-muted/60 text-muted-foreground ${frame}`}>
      {!failed ? (
        <img
          src={resolvedArtwork}
          alt={detail ? `${product.title} artwork` : ""}
          loading={detail ? "eager" : "lazy"}
          decoding="async"
          className={product.kind==="Book" || detail ? "h-full w-full object-contain" : "h-full w-full object-cover"}
          onError={() => setFailed(true)}
        />
      ) : "spiritToneSlug" in product ? (
        <div className="relative flex h-full w-full flex-col items-center justify-center overflow-hidden bg-gradient-to-br from-slate-950 via-indigo-900 to-amber-800 p-3 text-center text-white">
          <div aria-hidden="true" className="absolute -right-8 -top-8 h-28 w-28 rounded-full border-2 border-amber-300/40" />
          <Music2 className="mb-2 size-7 text-amber-200" aria-hidden="true" />
          <span className="line-clamp-3 break-words font-serif text-sm font-bold leading-tight sm:text-base">{product.title}</span>
          <span className="mt-2 text-[10px] font-bold uppercase tracking-wider text-amber-200">SpiritTone Records</span>
        </div>
      ) : <Icon className="size-9" aria-hidden="true" />}
    </div>
  );
}

const praisePackTracks = [
  "Dance for the Miracle (Remastered)",
  "Oluwa Too Sure",
  "Praise Explosion",
  "Testimonio Vibe!",
  "You Never Fail",
];


function SongPreview({ product }: { product: CatalogProduct }) {
  useI18n();
  const [selected, setSelected] = useState(0);
  const [audioFailed, setAudioFailed] = useState(false);
  const titles = product.id === "x29Tw" ? praisePackTracks : [product.title];
  const instrumental = christmasInstrumentals.find(edition => edition.instrumentalId === product.id);
  const releasePreview = instrumental ? `/christmas-instrumental-previews/${instrumental.preview}.mp3` : "spiritToneSlug" in product && typeof product.spiritToneSlug === "string" ? christmasPreview(product.spiritToneSlug) : undefined;
  const tracks = titles.flatMap((title, index) => {
    const name = product.id === "x29Tw" ? `${product.id}-${index + 1}` : product.id;
    const src = ["dMC6L","uo7BE","soB3H"].includes(product.id) ? "/api/ministry-shop/pt-sample/"+product.id : releasePreview ?? audioPreviews[`/src/assets/shop-previews/${name}.mp3`];
    return src ? [{ title, src }] : [];
  });
  const track = tracks[selected];
  if (!track && "spiritToneSlug" in product && typeof product.spiritToneSlug === "string" &&
      "spiritToneSongId" in product && typeof product.spiritToneSongId === "number") {
    return <SpiritToneTimedPreview songId={product.spiritToneSongId} title={product.title} slug={product.spiritToneSlug} />;
  }
  if (!track) return null;

  return (
    <section className="mt-4 rounded-xl border border-border bg-muted/30 p-4" aria-label={tx("Song preview")}>
      <h2 className="mb-2 flex items-center gap-2 text-sm font-semibold">
        <Headphones size={16} aria-hidden="true" /> {releasePreview ? tx("45-second stereo preview") : tracks.length > 1 ? tx("30-second samples") : tx("30-second sample")}
      </h2>
      {tracks.length > 1 && (
        <label className="mb-3 block text-sm font-medium"> {tx("Choose a track")} <select
            className="mt-1 min-h-10 w-full rounded-md border border-input bg-background px-2"
            value={selected}
            onChange={event => {
              setSelected(Number(event.target.value));
              setAudioFailed(false);
            }}
          >
            {tracks.map((item, index) => <option key={item.src} value={index}>{item.title}</option>)}
          </select>
        </label>
      )}
      {audioFailed ? (
        <p role="status" className="text-sm text-muted-foreground">{tx("The sample is temporarily unavailable.")}</p>
      ) : (
        <audio
          key={track.src}
          controls
          preload="none"
          aria-label={`Play a sample of ${track.title}`}
          className="w-full"
          src={track.src}
          onError={() => setAudioFailed(true)}
        > {tx("Your browser does not support this audio player.")} </audio>
      )}
    </section>
  );
}

function ProductPreview({ product, initialOpen=false }: { product: CatalogProduct; initialOpen?:boolean }) {
  useI18n();
  if (product.kind === "Book" && product.previewText?.trim()) {
    return <BookPreviewReader key={product.id} initialOpen={initialOpen} productId={product.id} title={product.previewTitle || tx("Open the book preview")} text={product.previewText} ending={product.previewEnding || tx("The chapter continues in the complete book.")} />;
  }
  const book = product.kind === "Book" ? bookPreviews[product.id] : undefined;
  if (book) return <BookPreviewReader key={product.id} initialOpen={initialOpen} productId={product.id} title={book.section} text={book.excerpt} quote={book.quote} ending={book.exercise ? tx("Try this.") + " " + book.exercise : undefined}/>;
  return product.kind === "Music" ? <SongPreview product={product} /> : null;
}

type SpiritToneSongDetails = {
  title: string; slug: string; artist?: string | null; featuredArtist?: string | null;
  composer?: string | null; producer?: string | null; lyricist?: string | null; sampler?: string | null;
  labelName?: string | null; genre?: string | null; language?: string | null;
  songType?: string | null; scriptureReference?: string | null;
  coverImageUrl?: string | null;
  scriptureText?: string | null; copyrightNotice?: string | null;
  releaseYear?: number | null; lyrics?: string | null;
};

function SpiritToneReleaseDetails({ slug }: { slug: string }) {
  useI18n();
  const { data: song, isLoading } = useQuery<SpiritToneSongDetails>({
    queryKey: ["spirit-tone-shop-release", slug],
    queryFn: async ({ signal }) => {
      const response = await fetch(`/api/songs/by-slug/${encodeURIComponent(slug)}`, { signal });
      if (!response.ok) throw new Error("SpiritTone release information unavailable");
      return response.json();
    },
    staleTime: 5 * 60 * 1000,
    retry: false,
  });
  if (!song || song.slug !== slug) {
    return isLoading ? <p className="mt-3 text-sm text-muted-foreground">{tx("Loading original song credits…")}</p> : null;
  }
  const credits = [
    // Song records historically mislabeled the producer as a performer.
    // Keep verified performers only; the producer appears in the correct field.
    ["Artist", song.artist && !/^(?:reverend |rev\.? |pastor )?moses afolabi$/i.test(song.artist.trim()) ? song.artist : null],
    ["Featured artist", song.featuredArtist && !/^(?:reverend |rev\.? |pastor )?moses afolabi$/i.test(song.featuredArtist.trim()) ? song.featuredArtist : null],
    ["Record label", song.labelName], ["Producer", song.producer],
    ["Composer", song.composer], ["Lyricist", song.lyricist], ["Sampler", song.sampler],
    ["Genre", song.genre], ["Language", song.language],
    ["Song type", song.songType], ["Scripture", song.scriptureReference],
    ["Release year", song.releaseYear], ["Copyright", song.copyrightNotice],
  ].filter((entry): entry is [string, string | number] => entry[1] !== null && entry[1] !== undefined && entry[1] !== "");
  return (
    <section className="mt-5 rounded-xl border border-border p-4" aria-label={tx("SpiritTone Records release details")}>
      <h2 className="text-lg font-bold">{tx("SpiritTone Records — Song information")}</h2>
      <dl className="mt-3 grid gap-x-4 gap-y-2 text-sm sm:grid-cols-2">
        {credits.map(([label, value]) => <div key={label}><dt className="font-semibold text-foreground">{label}</dt><dd className="break-words text-muted-foreground">{value}</dd></div>)}
      </dl>
      {song.scriptureText && <p className="mt-3 text-sm italic">{song.scriptureText}</p>}
      <EnglishLyrics slug={slug} />
      <p className="mt-3 text-xs text-muted-foreground">{tx("Complete packages are provided only for recordings with verified original audio, artwork, and lyrics.")}</p>
    </section>
  );
}

const romansSeriesPath = "/shop/romans-series";
const romansSeriesTitle = "Romans — An Apostolic Scripture Commentary";
const romansVolumes = [
  { id: "998199d4804e496c828f8910e4fe7e82", chapters: "1–2", title: "The Gospel and God’s Righteous Judgment" },
  { id: "b3e4dcf778ed4222b7246bc34665d552", chapters: "3–5", title: "Justification, Faith, and Peace with God" },
  { id: "2da45bb5989b4fc88b37d66db2a35bd8", chapters: "6–8", title: "Freedom from Sin and Life in the Spirit" },
  { id: "2339c3f6faff43cc9193bb3bf234371e", chapters: "9–11", title: "Israel, the Nations, and the Mercy of God" },
  { id: "7b4cdb9d0cd74e5a98e44b0952f86559", chapters: "12–16", title: "Living the Gospel Together" },
];

function RomansSeries({ prices }: { prices?: ReturnType<typeof useShopPrices>["data"] }) {
  const catalog = useContext(CatalogContext);
  const volumes = romansVolumes.flatMap((volume, index) => {
    const product = catalog.find(item => item.id === volume.id && item.kind === "Book" && !item.replacedBy);
    return product ? [{ ...volume, number: index + 1, product }] : [];
  });

  return (
    <main className="mx-auto max-w-6xl space-y-4 px-3 py-4 sm:px-5 sm:py-6">
      <Helmet>
        <title>{romansSeriesTitle} | 365 Ministry Shop</title>
        <meta name="description" content="Explore all five volumes of Moses Afolabi’s verse-by-verse commentary on Romans." />
      </Helmet>
      <Link href="/shop" className="text-sm font-semibold text-primary hover:underline">{tx("← Back to 365 Ministry Shop")}</Link>
      <header className="rounded-xl bg-gradient-to-br from-slate-900 to-teal-950 p-5 text-white sm:p-7">
        <h1 className="font-serif text-2xl font-bold sm:text-4xl">{romansSeriesTitle}</h1>
        <p className="mt-2 text-amber-200">Moses Afolabi</p>
        <p className="mt-2 text-sm text-slate-100">Five volumes covering Romans 1–16, with at least five detailed explanations for every verse.</p>
      </header>
      {volumes.length === 0 && <p className="text-sm text-muted-foreground">{tx("Loading books…")}</p>}
      <ol className="grid grid-cols-2 gap-3 sm:grid-cols-3 lg:grid-cols-5" aria-label={tx("Volumes in reading order")}>
        {volumes.map(({ id, number, chapters, title, product }) => {
          const price = prices?.products[id];
          return (
            <li key={id} className="flex min-w-0">
              <Link href={shopProductPath(id, price?.country)} className="flex w-full flex-col rounded-xl border border-border bg-card p-2.5 shadow-sm hover:border-teal-600 focus-visible:outline focus-visible:outline-2 focus-visible:outline-primary">
                <ProductArtwork product={product} />
                <p className="mt-2 text-xs font-semibold text-muted-foreground">Volume {number} · Romans {chapters}</p>
                <h2 className="mb-2 mt-1 text-sm font-bold leading-snug">{title}</h2>
                {(price || /^\$\d+\.\d{2}$/.test(product.sourcePrice || "")) && (
                  <p className="mt-auto text-sm font-semibold text-orange-800 dark:text-orange-300">
                    {price ? formatShopPrice(price) : tx("Local price unavailable")}
                  </p>
                )}
              </Link>
            </li>
          );
        })}
      </ol>
    </main>
  );
}

function ProductDetail({ id, views, sales, price, checking, track, country }: { track?:Recording; country?:string; checking: boolean; sales?: Record<string,number>; id: string; views?: Record<string, number>; price?: { amount: number; currency: string; country: string; ready: boolean } }) {
  useI18n();
  const catalog = useContext(CatalogContext);
  const product = catalog.find(item => item.id === id);
  const edition = christmasInstrumentals.find(item => item.instrumentalId === id || item.sourceId === id);
  const pairedId = edition && (edition.sourceId === id ? edition.instrumentalId : edition.sourceId);
  const pairedRecording = pairedId && catalog.find(item => item.id === pairedId);
  const queryClient = useQueryClient();
  const { data: descriptions, isPending } = useQuery({
    queryKey: ["ministry-shop-descriptions"],
    queryFn: async (): Promise<Record<string, string[]>> => (await import("@/data/ministry-shop-content.json")).default,
    enabled: !!product,
    staleTime: Infinity,
    retry: false,
  });
  const description = product?.description ? product.description.split(/\n\n+/) : descriptions?.[id];
  const isSpiritTonePreview = !!product && "spiritToneSlug" in product && typeof product.spiritToneSlug === "string";
  const separateFormats = !!product?.spiritToneSlug && seasonalCover.has(product.spiritToneSlug);
  const completePackageReady = isSpiritTonePreview && price?.ready === true;

  useEffect(() => {
    if (!product || product.replacedBy) return;
    try {
      let browserId = localStorage.getItem("audience-browser-id");
      if (!browserId) {
        browserId = crypto.randomUUID();
        localStorage.setItem("audience-browser-id", browserId);
      }
      void fetch(`/api/ministry-shop/${encodeURIComponent(product.id)}/visit`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ browserId }),
        keepalive: true,
      }).then(response => {
        if (response.ok) void queryClient.invalidateQueries({ queryKey: viewKey });
      }).catch(() => {});
    } catch {
      // Browsing must still work when local storage is disabled.
    }
  }, [product, queryClient]);

  const replacements = product?.replacedBy;
  if (replacements) {
    return (
      <main className="mx-auto max-w-4xl space-y-4 py-6">
        <Link href="/shop" className="text-sm font-semibold text-primary hover:underline">{tx("← Back to 365 Ministry Shop")}</Link>
        <h1 className="text-2xl font-bold">{product.title}</h1>
        <p>{product.kind === "Music"
          ? tx("The available recording is listed below. Open it to listen to the sample.")
          : tx("The Old and New Testament volumes are now listed separately.")}</p>
        <ul className="space-y-2">
          {catalog.filter(item => replacements.includes(item.id)).map(item => (
            <li key={item.id}><Link href={shopProductPath(item.id, price?.country)} className="text-primary underline">{item.title}</Link></li>
          ))}
        </ul>
        <Link href="/shop/purchases" className="text-primary underline">{tx("View past shop purchases")}</Link>
      </main>
    );
  }

  return (
    <main className="mx-auto max-w-6xl py-3 sm:px-4 sm:py-6">
      <Link href={product?.kind==="Music"?"/shop/music":product?.kind==="Book"?WEEKLY_BOOKS_PATH:"/shop"} className="text-sm font-semibold text-primary hover:underline">{tx("← Back to 365 Ministry Shop")}</Link>
      <section className="mt-4 rounded-2xl border border-border bg-card p-4 sm:p-7">
        {product ? (
          <>
            <Helmet><title>{product.title} {tx("| 365 Ministry Shop")}</title></Helmet>
            <div className="grid gap-5 md:grid-cols-2 md:gap-8">
              <ProductArtwork key={product.id} product={product} detail />
              <div className="min-w-0">
                <p className="text-xs font-semibold uppercase tracking-wider text-muted-foreground">{tx(product.kind)}</p>
                <h1 className="mb-2 mt-1 break-words text-2xl font-bold tracking-tight text-teal-900 dark:text-teal-200 sm:text-3xl">{recordingTitle(productEdition.get(id), product.title)}</h1>
                {romansVolumes.some(volume => volume.id === id) && (
                  <Link href={romansSeriesPath} className="mb-2 block text-sm font-semibold text-primary underline">{tx("View all five Romans volumes")}</Link>
                )}
                {productEdition.has(id) && <p>{productEdition.get(id)?.flags} {productEdition.get(id)?.languages.join(" + ")}</p>}
                <BookPageCount product={product} />
                <ProductViews total={views?.[product.id]} />
                {sales && <span className="ml-2 text-xs text-muted-foreground">{sales[product.id] ?? 0} paid sales</span>}
                {!separateFormats && (!track || completePackageReady) && price && <p className="mt-2 text-xl font-bold text-orange-800 dark:text-orange-300">{track && tx("Complete package") + " · "}{formatShopPrice(price)}</p>}
                {!track && !separateFormats && !price && product.sourcePrice && /^\$\d+\.\d{2}$/.test(product.sourcePrice) && (
                  <p className="mt-2 text-sm font-semibold text-orange-800 dark:text-orange-300">{checking ? tx("Checking prices…") : tx("Local price unavailable")}
                  </p>
                )}
                {!track && !separateFormats && isSpiritTonePreview && !completePackageReady && <p className="mt-2 text-sm font-semibold text-orange-700 dark:text-orange-300">{tx("Catalog preview · Complete purchase package being prepared")}</p>}
                <ProductPreview key={`preview-${product.id}`} product={product} />
                {product.kind === "Music" && product.lyrics && (
                  <details key={product.id} className="mt-4 rounded-xl border border-primary/30 bg-card">
                    <summary className="cursor-pointer rounded-xl px-4 py-3 font-semibold text-primary">
                      {product.instrumental ? tx("Sing-along lyrics (instrumental)") : tx("Lyrics")}
                    </summary>
                    <div dir="auto" translate="no" className="max-h-[55dvh] overflow-y-auto overscroll-contain whitespace-pre-wrap break-words px-4 pb-5 text-base leading-7">
                      {product.lyrics}
                    </div>
                  </details>
                )}
                {pairedRecording && (
                  <Link href={shopProductPath(pairedRecording.id, price?.country)} className="mt-3 block text-primary underline">
                    {pairedRecording.title}
                  </Link>
                )}
                {!isAndroidReader() && track && <section aria-label={tx("Recording options")} className="mt-4 space-y-2">
                  {track.mp4 && <MusicPurchasePanel country={country} productId={`video:${track.slug}`} songTitle={product.title}/>}
                  {track.mp3 && <MusicPurchasePanel country={country} productId={audioId(track.slug)} songTitle={product.title}/>}
                </section>}
                {separateFormats && !track && <Link className="block py-3 underline" href={`/music/${product.spiritToneSlug}`}>{tx("View song details")}</Link>}
                {product.kind !== "Membership" && !protectedSongs.has(product.spiritToneSlug || "") && <OwnerLibraryFiles key={`owner-files-${product.id}`} productId={product.id} />}
                {!track && !separateFormats && isSpiritTonePreview && !completePackageReady && product.spiritToneSlug && !isAndroidReader() && (
                  <Link href={`/music/${encodeURIComponent(product.spiritToneSlug)}`} className="mt-3 inline-flex min-h-11 items-center rounded-lg bg-teal-800 px-4 text-sm font-semibold text-white hover:bg-teal-900">
                    {tx("View MP3 purchase options")}
                  </Link>
                )}
                {product.id === "sOkZu" && <><GoldSandboxCheckout /><GoldMemberDownloads /></>}
                {completePackageReady && product.kind === "Music" && !separateFormats && <p className="mt-3 text-sm text-muted-foreground">{tx("Complete ZIP packages contain the verified original recording (MP3 audio or MP4 music video), cover artwork and lyrics. Separate MP3 and MP4 purchases are listed where available.")}</p>}
                {!separateFormats && !checking && product.kind !== "Membership" && (!isSpiritTonePreview || completePackageReady) && (
                  isAndroidReader() || product.sourcePrice
                    ? <ShopCheckout key={`checkout-${product.id}`} productId={product.id} price={price} />
                    : <p className="mt-3 text-sm font-semibold text-orange-800 dark:text-orange-300">{tx("Coming soon. Pricing and downloads are being prepared.")}</p>
                )}
              </div>
            </div>
            {product.kind === "Music" && "spiritToneSlug" in product && typeof product.spiritToneSlug === "string" && (
              <SpiritToneReleaseDetails slug={product.spiritToneSlug} />
            )}
            <div className="mt-6 border-t border-border pt-5">
              <h2 className="text-lg font-bold">{product.kind === "Book" ? tx("About this book") : product.kind === "Music" ? tx("About this release") : tx("About this membership")}</h2>
              <div className="mt-3 space-y-3 break-words text-sm leading-relaxed text-muted-foreground sm:text-base">
                {description?.length
                  ? description.map((paragraph, index) => <p className="whitespace-pre-wrap" key={index}>{paragraph}</p>)
                  : <p>{!track && isSpiritTonePreview && !completePackageReady ? tx("Explore this SpiritTone recording and its original credits below. The downloadable package will be available after original master, artwork, and lyrics verification.") : isPending ? tx("Loading description…") : tx("The description is currently unavailable.")}</p>}
              </div>
            </div>
          </>
        ) : <h1 className="font-serif text-3xl font-bold">{tx("Product not found")}</h1>}
      </section>
    </main>
  );
}

const seasonalRecordings = new Set(["str8b10f8f5", "stra124aabe", "strfb6b9417", "str02fec75c"]);
function shopTopic(item: CatalogProduct) {
  if (item.kind === "Book") return getBookTopic(item);
  if (seasonalCover.has(item.spiritToneSlug || "") || seasonalRecordings.has(item.id) || /christmas|navidad|nativity/i.test(item.title)) return "Christmas";
  if (/instrumental/i.test(item.title)) return "Instrumentals";
  if (/reloaded|reloded|reloa?ded|remix|remaster/i.test(item.title)) return "Remixes & new versions";
  if (/shepherd|pastures|commandments|lazarus|moses|burning bush|abraham|joseph|walked on water|cloud by day|not by might|no weapon|the way, the truth/i.test(item.title)) return "Scripture songs";
  if (/praise|dance|celebration|victory|joy|bounce|groove|hosanna/i.test(item.title)) return "Praise & celebration";
  return "Worship & faith";
}

const names = typeof Intl.DisplayNames === "function" ? new Intl.DisplayNames(["en"], {type:"region"}) : null;
const regionLabel = (code:string) => (names?.of(code) || code) + " · " + shopCurrencies[code];
const regions = Object.keys(shopCurrencies).sort((a,b)=>regionLabel(a).localeCompare(regionLabel(b)));
const badge="absolute bottom-1.5 right-1.5 max-w-[94%] rounded-lg bg-black/80 px-2 py-1 text-right text-xs font-bold tabular-nums text-white sm:text-sm";
const audioId=(slug:string)=>heavenTrackSlugs.includes(slug)?slug:"single:"+slug;
type Recording={key:string;title:string;slug:string;mp4:boolean;mp3:boolean};
function musicTopic(p:ShopProduct,genre:string){
  if (shopTopic(p)==="Christmas") return "Christmas Songs";
  const description=[genre,p.title].join(" ");
  if(p.instrumental||/instrumental/i.test(description)) return "Instrumentals";
  if(/caribbean|calypso|soca|kompa/i.test(description)) return "Caribbean Gospel";
  if(/reggae|dancehall/i.test(description)) return "Reggae Gospel";
  if(/\brap\b|hip[ -]?hop/i.test(description)) return "Gospel Rap";
  if(/worship|praise/i.test(description)) return "Praise & Worship";
  return shopTopic(p);
}
function readHistory(uid?:string):{id:string;editionId:string}[]{
  if(!uid) return [];
  try{
    const rows=JSON.parse(localStorage.getItem("365-reader-history:"+uid)||"[]");
    return Array.isArray(rows)?rows.filter(r=>typeof r?.id==="string"&&typeof r?.editionId==="string"):[];
  }catch{return []}
}
function ListeningRows(){
  const {recentlyPlayed,recommendations}=useMusicPlayer();
  const rows = [
    {title:"Recently Played",list:recentlyPlayed},
    {title:"You May Also Like",list:recommendations}
  ];
  return <>{rows.map(({title,list})=>{
    const label=tx(title);
    return <ShopShelf title={label} count={list.length} key={label}>{list.map(s=><li key={s.slug}>
      <Link className="block" href={"/music/"+s.slug}>
        {s.coverImageUrl?<img src={s.coverImageUrl} alt="" loading="lazy" className="aspect-square w-full rounded-xl object-cover"/>:<Music2 className="aspect-square h-auto w-full rounded-xl bg-muted p-8"/>}
        <h3 className="mt-1 line-clamp-2 text-sm font-semibold">{s.title}</h3>
      </Link></li>)}</ShopShelf>;
  })}</>;
}
function WeeklyBook({book,price}:{book:CatalogProduct;price?:NonNullable<ReturnType<typeof useShopPrices>["data"]>["products"][string]}){
  const [open,setOpen]=useState(false);
  const sample=book.previewText?.trim()||bookPreviews[book.id]?.excerpt;
  const excerpt=sample||book.description?.trim();
  const image=book.artworkUrl||("image" in book && typeof book.image==="string"?book.image:"/shop-art/"+book.id+".webp");
  const href=shopProductPath(book.id,price?.country);
  return <div className="space-y-2">
    <Link href={href} className="block"><FeatureArt label={tx("Book of the Week")} image={image} book title={book.title} credit={book.author||undefined} price={!isAndroidReader()&&price?.ready?formatShopPrice(price):undefined}/></Link>
    <div className="flex gap-2">
      {excerpt && <Button className="min-h-11 flex-1 gap-2 bg-teal-800 text-white hover:bg-teal-900" aria-expanded={open} onClick={()=>setOpen(!open)}><BookOpen size={17}/>{tx(open?"Close":sample?"Read sample":"About this book")}</Button>}
      <Button variant="outline" className="min-h-11 flex-1" asChild><Link href={href}>{tx("View book")}</Link></Button>
    </div>
    {open && (sample ? <div className="max-h-[36rem] overflow-y-auto"><ProductPreview product={book} initialOpen/></div> : <div className="max-h-60 overflow-y-auto whitespace-pre-wrap rounded-xl border bg-card p-4 leading-7">{excerpt}</div>)}
  </div>;
}

function ShopCatalog() {

  useI18n();
  const catalog = useContext(CatalogContext);
  const [, params] = useRoute("/shop/:productId");
  const { data: prices, selected, selectCountry, isFetching, locating, locationFailed, useLocationNow, deviceCountry } = useShopPrices();
  const { user, emailVerified, getIdToken } = useUser();
  const { isAdmin } = useAuth();
  const canViewVisits = isAdmin || (emailVerified && isMinistryShopAdminEmail(user?.email));
  const countIdentity = isAdmin ? "admin-session" : user?.uid;
  const { data: spiritToneArt, isPending:artPending, isError:artError, refetch:retryArt } = useQuery<ShopArtworkResponse>({
    queryKey: ["/api/ministry-shop/spirit-tone-artwork"],
    queryFn: async ({ signal }) => {
      const response = await fetch("/api/ministry-shop/spirit-tone-artwork?formats=1", { signal });
      if (!response.ok) throw new Error("Artwork unavailable");
      return response.json();
    },
    staleTime: 3 * 60 * 1000,
    retry: false,
  });
  const { data: visitCounts } = useQuery<Record<string, number>>({
    queryKey: [...viewKey, countIdentity],
    enabled: canViewVisits,
    retry: false,
    gcTime: 0,
    queryFn: async ({ signal }) => {
      const token = isAdmin ? null : await getIdToken();
      if (!isAdmin && !token) throw new Error("Sign in to view product visit counts.");
      const response = await fetch(viewKey[0], {
        credentials: "same-origin",
        headers: token ? { Authorization: `Bearer ${token}` } : undefined,
        cache: "no-store",
        signal,
      });
      if (!response.ok) throw new Error("Product visit counts are unavailable.");
      return response.json();
    },
  });
  const salesQuery = useQuery<Record<string,number>>({
    queryKey:["shop-paid-sales",countIdentity], enabled:canViewVisits, gcTime:0,retry:false,
    queryFn:async({signal})=>{
      const token = isAdmin ? null : await getIdToken();
      if (!isAdmin && !token) throw new Error("Sign in to view paid sales counts.");
      const response = await fetch("/api/ministry-shop/sales-counts", {
        signal, cache: "no-store", credentials: "same-origin",
        headers: token ? { Authorization: `Bearer ${token}` } : undefined,
      });
      if(!response.ok) throw new Error("Sales counts unavailable.");
      return response.json();
    },
  });
  const sales = canViewVisits ? salesQuery.data : undefined;
  const views = canViewVisits ? visitCounts : undefined;
  const page=params?.productId;
  const format=page==="videos"?"mp4":page==="audio"?"mp3":undefined;
  const filter=page==="weekly-books"?"Book":page==="music"||format?"Music":page==="membership"?"Membership":"All";
  const showMusic=filter==="All"||filter==="Music";
  const showBooks=filter==="All"||filter==="Book";
  const android=isAndroidReader();
  const country=selected||deviceCountry||prices?.country;
  const {data:offers}=useMusicCatalog(country);
  const {data:albums=[]}=useQuery<Album[]>({queryKey:["/api/music-albums"]});
  const {books,isPending:weeklyPending}=useWeeklyBooks();
  const favorites=useReleaseFavorites();
  const [query,setQuery]=useState("");
  useEffect(()=>{ if(page) window.scrollTo(0,0); },[page]);
  const [musicLanguage,setMusicLanguage]=useState("all");
  const [musicGenre,setMusicGenre]=useState("all");
  const [musicOrder,setMusicOrder]=useState<"newest"|"az">("newest");
  const search=query.trim().toLocaleLowerCase();
  const matches=(...parts:(string|undefined)[])=>parts.join(" ").toLocaleLowerCase().includes(search);
  const recordings=spiritToneArt?.recordings??[];
  const bySlug=new Map(recordings.map(s=>[s.slug,s]));
  const products=new Map(catalog.filter(p=>!p.replacedBy).map(p=>[p.id,p]));
  const slugFor=(p:ShopProduct)=>p.spiritToneSlug||productEdition.get(p.id)?.slug;
  const metadata=spiritToneArt?.metadata??{};
  const musicLanguageFor=(p:ShopProduct)=>productEdition.get(p.id)?.languages.map(l=>l==="U.S. English"?"English":l).join(", ")||metadata[p.id]?.language||"Unspecified";
  const musicGenreFor=(p:ShopProduct)=>metadata[p.id]?.genre && metadata[p.id].genre!=="Unspecified"?metadata[p.id].genre:metadata[p.id]?.songType||"Unspecified";
  const relevant=(language:string,genre:string)=>(musicLanguage==="all"||songLanguageCategories(language).includes(musicLanguage))&&(musicGenre==="all"||musicGenre===genre);
  const musicProducts=catalog.filter(p=>p.kind==="Music"&&!p.replacedBy);
  const languages=Array.from(new Set([...musicProducts.map(musicLanguageFor),...Object.values(metadata).map(m=>m.language)].flatMap(l=>songLanguageCategories(l)))).sort();
  const genres=Array.from(new Set([...musicProducts.map(musicGenreFor),...Object.values(metadata).map(m=>m.genre==="Unspecified"?m.songType:m.genre)])).sort();
  const eligible=catalog.filter(p=>!p.replacedBy && (filter==="All"?p.kind!=="Membership":p.kind===filter) &&
    matches(p.title,p.author,productEdition.get(p.id)?.title,productEdition.get(p.id)?.languages.join(" ")) &&
    (p.kind!=="Music" || (p.id!=="christmasinmotion" && relevant(musicLanguageFor(p),musicGenreFor(p)))));
  const newest=orderReleases(eligible,p=>p.id,p=>p.postedAt);
  const groups=recordingGroups(newest,p=>productEdition.get(p.id));
  if(musicOrder==="az") groups.sort((a,b)=>a.item.title.localeCompare(b.item.title));
  const tracks=recordings.filter(s=>{
    const p=products.get(s.key);
    const m=metadata[s.key];
    return matches(s.title,p?.title,m?.language) && relevant(p?musicLanguageFor(p):m?.language||"Unspecified",p?musicGenreFor(p):m?.genre==="Unspecified"?m.songType:m?.genre||"Unspecified");
  });
  if(musicOrder==="az") tracks.sort((a,b)=>a.title.localeCompare(b.title));
  const mp4s=tracks.filter(t=>t.mp4);
  const mp3s=tracks.filter(t=>t.mp3);
  const priceFor=(id:string)=>{
    const quote=offers?.products.find(p=>p.id===id)??(id.startsWith("video:")?offers?.videoSongOffer:id.startsWith("single:")?offers?.singleSongOffer:undefined);
    return offers && quote?.ready && quote.cents!=null ? formatMusicPrice(quote.cents,offers.currency):"";
  };
  const albumList=albums.filter(a=>(!format||a.editions.some(e=>e.format===format))&&matches(a.title,...a.tracks.map(t=>t.title))&&
    ((musicLanguage==="all"&&musicGenre==="all")||a.tracks.some(t=>tracks.some(r=>r.slug===t.slug))));
  const albumSlug=page==="christmasinmotion"?"christmas-in-motion":page?.startsWith("album--")?page.slice(7):"";
  if (albumSlug) return <main className="mx-auto max-w-3xl space-y-4 py-4">
    <Link href="/shop/music" className="underline">{tx("← Back to music")}</Link>
    <MusicAlbums only={albumSlug} country={country}/>
  </main>;
  if(page==="romans-series") return <RomansSeries prices={prices}/>;
  if(page?.startsWith("mp4--")||page?.startsWith("mp3--")){
    const video=page.startsWith("mp4--");
    const track=bySlug.get(page.slice(5));
    const product=track && products.get(track.key);
    const back=video?"/shop/videos":"/shop/audio";
    return <main className="mx-auto max-w-xl space-y-4 py-4">
      <Link href={back} className="font-semibold text-primary underline">← {video?tx("Music videos"):tx("MP3 songs")}</Link>
      {track && (video?track.mp4:track.mp3)?<>
        <FeatureArt title={track.title} image={coverFor(track)} label={video?"MP4 · Music video":"MP3 · Audio"} credit="SpiritTone Records"/>
        {!android && <MusicPurchasePanel key={page} country={country} productId={video?"video:"+track.slug:audioId(track.slug)} songTitle={track.title}/>}
        {product && <ProductPreview key={page} product={product}/>}
        {product?.lyrics && <details key={"lyrics-"+page}><summary className="cursor-pointer py-2 font-bold">{tx("Lyrics")}</summary><div dir="auto" className="whitespace-pre-wrap" translate="no">{product.lyrics}</div></details>}
        <Link className="block text-primary underline" href={"/music/"+track.slug}>{tx("Song details and lyrics")}</Link>
        {track.mp3 && track.mp4 && <Link className="block text-primary underline" href={"/shop/"+(video?"mp3--":"mp4--")+track.slug}>{video?tx("View MP3 audio"):tx("View MP4 video")}</Link>}
      </>:<p role="status">{artPending?tx("Loading…"):tx("This edition is temporarily unavailable.")}</p>}
    </main>;
  }
  if(page && !["weekly-books","music","membership","audio","videos"].includes(page)){
    const p=products.get(page);
    const track=p && bySlug.get(slugFor(p)||"");
    return <ProductDetail key={page} checking={isFetching&&!prices} id={page} views={views} sales={sales} price={prices?.products[page]} track={track} country={country}/>;
  }
  function coverFor(track:Recording){
    return seasonalCover.get(track.slug)||productEdition.get(track.key)?.art||products.get(track.key)?.artworkUrl||spiritToneArt?.artwork[track.key]|| (products.has(track.key)?"/shop-art/"+track.key+".webp":undefined);
  }
  function mediaCard(track:Recording,video:boolean){
    const image=coverFor(track);
    const price=priceFor(video?"video:"+track.slug:audioId(track.slug));
    return <li key={track.slug} className="min-w-0">
      <Link className="block" href={"/shop/"+(video?"mp4--":"mp3--")+track.slug}>
        <div className={`relative isolate flex items-center justify-center overflow-hidden rounded-xl bg-teal-950 ${video?"aspect-video":"aspect-square"}`}>
          <Music2 aria-hidden className="absolute -z-10 size-10 text-white/60"/>
          {image && <><img src={image} loading="lazy" alt="" className="absolute inset-0 -z-10 h-full w-full scale-110 object-cover opacity-50 blur-sm" onError={e=>e.currentTarget.style.visibility="hidden"}/>
            <img src={image} loading="lazy" alt="" className="h-full w-full object-contain" onError={e=>e.currentTarget.style.visibility="hidden"}/></>}
          <span className="absolute bottom-1.5 left-1.5 rounded-md bg-black/80 px-2 py-1 text-xs font-bold text-white">{video?"▶ MP4":"♫ MP3"}</span>
          {!android&&price&&<span className={badge}>{price}</span>}
        </div>
        <h3 className="mt-1.5 line-clamp-2 text-sm font-semibold leading-snug">{track.title}</h3>
      </Link>
    </li>;
  }
  function card({item:p,editions}:typeof groups[number],reader?:string){
    const price=prices?.products[p.id];
    const title=recordingTitle(productEdition.get(p.id),p.title);
    const track=bySlug.get(slugFor(p)||"");
    const single=track?.mp3 ? priceFor(audioId(track.slug)):"";
    const label=reader?tx("Resume"):single?"MP3 "+single:price?.ready?formatShopPrice(price):p.kind==="Music"?tx("Preview"):price?checkoutNotice(price):"";
    return <li key={p.id} className="min-w-0">
      <Link href={reader||shopProductPath(p.id,price?.country)} className="block rounded-xl focus-visible:outline focus-visible:outline-2 focus-visible:outline-primary">
        <div className="relative">
          <ProductArtwork product={p} artworkUrl={spiritToneArt?.artwork[p.id]}/>
          {!!label && (!android||reader) && <span className={badge}>{label}</span>}
        </div>
        <h3 className="mt-1 line-clamp-2 break-words text-sm font-semibold leading-snug">{track?.mp4 && <span className="mr-1 inline-block rounded bg-teal-900 px-1.5 py-0.5 text-xs text-white">▶ MP4</span>}{title}</h3>
        {canViewVisits && <div className="flex flex-wrap gap-2 text-xs"><ProductViews total={views?.[p.id]}/>{sales && <span>{sales[p.id]??0} paid sales</span>}</div>}
      </Link>
      <RecordingLanguages shop editions={editions}/>
    </li>;
  }
  function shelf(title:string,items:typeof groups,grid=false){
    return <ShopShelf key={title} title={tx(title)} count={items.length} grid={grid}>{items.map(g=>card(g))}</ShopShelf>;
  }
  const topicRows=new Map<string,typeof groups>();
  for(const g of groups){
    const p=g.item;
    const name=p.kind==="Membership"?"Membership":p.kind==="Book"?getBookTopic(p):musicTopic(p,musicGenreFor(p));
    if (!topicRows.has(name)) topicRows.set(name,[]);
    topicRows.get(name)!.push(g);
  }
  const popular=(favorites?.products??[]).flatMap(id=>groups.filter(g=>g.item.id===id)).slice(0,10);
  const featured=books.flatMap(b=>products.get(b.id)??[]);
  const history=readHistory(user?.uid).flatMap(entry=>{
    const item=products.get(entry.id);
    return item?.kind==="Book"?[card({item,newest:item,editions:[]},"/shop/read/"+encodeURIComponent(entry.editionId))]:[];
  });
  const visibleAlbums=showMusic && albumList.length>0;
  const results=!!search||musicLanguage!=="all"||musicGenre!=="all"||musicOrder==="az";
  const noResults=!(showMusic && (visibleAlbums||(!format?tracks.length:format==="mp4"?mp4s.length:mp3s.length))) && (format||!groups.length);
  return (<main className="mx-auto min-w-0 max-w-6xl space-y-5 pb-8 sm:px-4">
    <Helmet><title>{filter==="Book"?"Books":format==="mp4"?"MP4 Videos":filter==="Music"?"Music":"365 Ministry Shop"} | 365 Daily Devotional</title></Helmet>
    <h1 className="sr-only">365 Ministry Shop</h1>
    {isAndroidReader()?<Link href="/shop/natural-voice" className="mb-4 inline-flex min-h-11 items-center rounded-xl border border-orange-300 px-4 font-semibold">Audiobook Library</Link>:<section className="rounded-xl border border-orange-300 bg-card p-4 sm:p-5" aria-label="Audiobook Library">
      <h2 className="flex items-center gap-2 text-xl font-bold"><Headphones className="size-5 text-orange-600" aria-hidden/> Audiobook Library</h2>
      <p className="mt-2 text-sm text-muted-foreground">Read and listen to books at your own pace. Saved narration and reading position are available during your membership.</p>
      <div className="mt-3 flex flex-wrap items-center gap-3"><Link href="/shop/natural-voice" className="inline-flex min-h-11 items-center rounded-xl bg-orange-700 px-4 font-semibold text-white">Explore the {NATURAL_VOICE_MONTHLY_LABEL}/month plan</Link><Link href="/shop/676c25eeca3c4de3ab5417f64d6947b6" className="inline-flex min-h-11 items-center rounded-xl border px-4 font-semibold">Preview Before Eden</Link></div>
      <p className="mt-2 text-xs text-muted-foreground">No free trial. Renews monthly until cancelled. Book downloads are separate.</p>
    </section>}
    <nav aria-label={tx("Product categories")} className="flex items-center gap-1.5 overflow-x-auto">
      {filters.map(value=><Link key={value} href={value==="Book"?WEEKLY_BOOKS_PATH:value==="Music"?"/shop/music":value==="Membership"?"/shop/membership":"/shop"}
        aria-current={filter===value?"page":undefined} className={`flex min-h-11 flex-1 items-center justify-center rounded-xl border px-2 text-sm font-semibold ${filter===value?"border-teal-900 bg-teal-900 text-white":"bg-card"}`}>{tx(value==="Book"?"Books":value)}</Link>)}
    </nav>
    {filter==="Music" && !format && !results && <WeeklyMusicFeature/>}
    {showBooks && !results && <Features label={tx("Books of the Week")}>{featured.map(book=><WeeklyBook key={book.id} book={book} price={prices?.products[book.id]}/>)}</Features>}
    {filter==="Book"&&!results&&!featured.length&&<p role="status">{weeklyPending?tx("Loading books…"):tx("No books are featured this week.")}</p>}
    {showMusic && <div className="flex gap-2 overflow-x-auto text-sm font-semibold">
      {[["/shop/music","All music"],["/shop/videos","MP4 Videos"],["/shop/audio","MP3 Audio"]].map(([url,text])=>
        <Link key={url} href={url} aria-current={page===url.slice(6)?"page":undefined} className={`inline-flex min-h-11 shrink-0 items-center rounded-full border px-3 ${page===url.slice(6)?"bg-teal-900 text-white":"bg-card"}`}>{tx(text)}</Link>)}
    </div>}
    <details className="text-sm">
      <summary className="min-h-9 cursor-pointer font-semibold text-primary"><Search className="mr-1 inline size-4"/>{tx("Search and filters")} · {prices?.country||tx("Prices")}</summary>
      <div className="space-y-3 py-3">
        <Input aria-label={tx("Search books and music")} value={query} onChange={e=>setQuery(e.target.value)} placeholder={tx("Search books and music")}/>
      <div className="flex flex-wrap items-center gap-2 text-sm">
        <label htmlFor="shop-region">{tx("Prices for")}</label>
        <select id="shop-region" className="max-w-full rounded-md border bg-background p-2" value={selected || deviceCountry}
          onChange={event=>selectCountry(event.target.value)}>
          <option value="">{prices?.country && !selected && !deviceCountry ? regionLabel(prices.country) + " · " : ""}{tx("Automatic")}</option>
          {regions.map(code=><option key={code} value={code}>{regionLabel(code)}</option>)}
        </select>
        {prices?.country !== "NG" && <button type="button" onClick={() => selectCountry("NG")}
          className="rounded-lg border border-teal-700 px-3 py-2 font-semibold text-teal-800 dark:text-teal-200">
          Nigeria (₦)
        </button>}
        <button type="button" disabled={locating} onClick={useLocationNow}
          aria-describedby="shop-location-info" className="rounded-lg border border-teal-700 px-3 py-2 font-semibold text-teal-800 dark:text-teal-200">
          {locating ? tx("Finding country…") : tx("Use my location")}
        </button>
        <p id="shop-location-info" className="w-full text-xs text-muted-foreground">
          {tx("Prices use your device and network settings. You can choose a country or use your location.")}
          {" "}<span>{tx("Using location shares rounded coordinates with BigDataCloud to find your country.")}</span>
        </p>
        <span role="status" className="text-xs text-muted-foreground">
          {locationFailed && tx("Location unavailable. Choose your country above or allow location in your browser settings. ")}
          {isFetching ? tx("Checking prices…") : !prices?.country ? tx("Choose your country to see local prices.") :
            Object.values(prices.products).some(price=>price.estimateMajor!==undefined) ? tx("≈ indicates an estimated local value.") : null}
        </span>
      </div>
        {(filter === "All" || filter === "Music") && (
          <div className="mb-3 flex flex-wrap items-center gap-2 rounded-xl border border-border/60 bg-muted/20 p-2" aria-label={tx("Music discovery filters")}>
            <label className="min-w-28 flex-1 text-xs font-semibold text-muted-foreground sm:max-w-52"> {tx("Song language")} <select value={musicLanguage} onChange={event => setMusicLanguage(event.target.value)}
                className="mt-1 h-9 w-full rounded-md border border-input bg-background px-2 text-sm text-foreground">
                <option value="all">{tx("All languages")}</option>
                {languages.map(value => <option key={value} value={value}>{value}</option>)}
              </select>
            </label>
            <label className="min-w-28 flex-1 text-xs font-semibold text-muted-foreground sm:max-w-52"> {tx("Genre / format")} <select value={musicGenre} onChange={event => setMusicGenre(event.target.value)}
                className="mt-1 h-9 w-full rounded-md border border-input bg-background px-2 text-sm text-foreground">
                <option value="all">{tx("All genres and formats")}</option>
                {genres.map(value => <option key={value} value={value}>{value}</option>)}
              </select>
            </label>
            {filter === "Music" && <label className="min-w-28 flex-1 text-xs font-semibold text-muted-foreground sm:max-w-52"> {tx("Song order")} <select value={musicOrder} onChange={event => setMusicOrder(event.target.value as "newest" | "az")}
                className="mt-1 h-9 w-full rounded-md border border-input bg-background px-2 text-sm text-foreground">
                <option value="newest">{tx("Newest first with popular picks")}</option>
                <option value="az">{tx("Song title A–Z")}</option>
              </select>
            </label>}
          </div>
        )}
      </div>
    </details>
    {results&&<button className="text-sm font-semibold underline" onClick={()=>{setQuery("");setMusicLanguage("all");setMusicGenre("all");setMusicOrder("newest")}}>{tx("Clear filters")}</button>}
    {showMusic && artError && <p role="alert">{tx("Recording formats could not be loaded.")} <button onClick={()=>void retryArt()} className="underline">{tx("Retry")}</button></p>}
    {format && artPending && <p role="status">{tx("Loading music…")}</p>}
    {showMusic && format!=="mp3" && <ShopShelf title={tx("MP4 Music Videos")} count={mp4s.length} wide grid={format==="mp4"}>{mp4s.map(t=>mediaCard(t,true))}</ShopShelf>}
    {showMusic && format!=="mp4" && <ShopShelf title={tx("MP3 Songs")} count={mp3s.length} grid={format==="mp3"}>{mp3s.map(t=>mediaCard(t,false))}</ShopShelf>}
    {visibleAlbums && <ShopShelf title={tx("Music Albums")} count={albumList.length}>{albumList.map(a=>
      <li key={a.slug}><Link href={"/shop/album--"+a.slug} className="block">
        <div className="relative"><img src={a.cover} loading="lazy" className="aspect-square w-full rounded-xl object-cover" alt=""/>
          <span className={badge}>{a.editions.filter(e=>!format||e.format===format).map(e=>[e.format.toUpperCase(),!android&&priceFor(e.productId)].filter(Boolean).join(" ")).join(" · ")}</span></div>
        <h3 className="mt-1 text-sm font-semibold">{a.title}</h3></Link></li>)}</ShopShelf>}
    {noResults && !artPending && !artError && <p role="status">{tx("No matching items. Try a different title or category.")}</p>}
    {!format && (results?shelf("Results",groups,true):<>
      {showBooks && <ShopShelf title={tx("Continue Reading")} count={history.length}>{history}</ShopShelf>}
      {showMusic && <ListeningRows/>}
      {filter!=="Membership" && shelf("Recently Added",groups.slice(0,10))}
      {shelf("Most Popular",popular)}
      {[...topicRows].map(([name,items])=>shelf(name,items))}
      {showBooks && groups.some(g=>romansVolumes.some(v=>v.id===g.item.id)) &&
        <Link className="block rounded-lg border p-3 font-semibold text-primary" href={romansSeriesPath}>{romansSeriesTitle} ›</Link>}
    </>)}
    <nav className="flex flex-wrap gap-4 py-2 font-semibold text-primary underline">
      <Link href="/shop/purchases">{tx("Shop purchases")}</Link>
      <Link href="/music/purchases">{tx("Music purchases")}</Link>
      <Link href="/music">{tx("SpiritTone Music")}</Link>
      <Link href="/shop/sOkZu">{tx("SpiritTone Gold membership")}</Link>
    </nav>
      <section className="rounded-2xl border border-orange-500/25 bg-orange-500/5 p-6 sm:p-8">
        <h2 className="font-serif text-2xl font-semibold">{tx("Have something to share?")}</h2>
        <p className="mt-2 max-w-2xl text-muted-foreground"> {tx("If you create books, music, or other resources, tell us what you would like to sell through the 365 Ministry Shop. We review each proposal before accepting products.")} </p>
        <Button asChild className="mt-4">
          <Link href="/contact/partnership?source=ministry-shop">{tx("Tell us about your product")}</Link>
        </Button>
      </section>
    </main>
  );
}

function BookPageCount({ product }: { product: CatalogProduct }) {
  if (product.kind !== "Book") return null;
  return <p className="mb-1 text-xs text-muted-foreground">{product.pageCount
    ? tx(product.pageCount === 1 ? "{count} page" : "{count} pages", { count: product.pageCount })
    : tx("Page count unavailable")}</p>;
}

export default function MinistryShop() {
  useI18n();
  const catalog = useQuery<CatalogProduct[]>({ queryKey: ["/api/ministry-shop/catalog"], staleTime: 30000 });
  const [purchases] = useRoute("/shop/purchases");
  const [,route]=useRoute("/shop/:productId");
  // A newly published book is absent from the bundled fallback catalogue.
  // Keep its page in an honest loading/error state until the public catalogue resolves.
  const needsPublicCatalog=!!route?.productId&&!staticCatalog.some(item=>item.id===route.productId)&&!['purchases','weekly-books','music','membership','audio','videos'].includes(route.productId);
  if(needsPublicCatalog&&catalog.isPending)return <main className="mx-auto max-w-6xl px-4 py-8"><p role="status">Loading book details…</p></main>;
  if(needsPublicCatalog&&catalog.isError&&!catalog.data)return <main className="mx-auto max-w-6xl px-4 py-8"><p role="alert">The shop catalogue could not load. Please try again.</p><button type="button" className="mt-3 rounded border px-4 py-2" onClick={()=>void catalog.refetch()}>Retry book details</button></main>;
  return <CatalogContext.Provider value={catalog.data ?? staticCatalog}>{purchases ? <MinistryShopPurchases /> : <ShopCatalog key={route?.productId||"all"} />}</CatalogContext.Provider>;
}





