import MusicAlbums from "@/components/MusicAlbums";
import MusicPurchasePanel from "@/components/MusicPurchasePanel";
import { seasonalCover, protectedSongs } from "@shared/featured-calendar";
import { shopCurrencies } from "@shared/shop-countries";
import { getBookTopic, WEEKLY_BOOKS_PATH } from "@/lib/shop-books";
import { useWeeklyBooks } from "@/hooks/useWeeklyBooks";
import { useChristmasBackground } from "@/hooks/useChristmasBackground";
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
import { Bell, BookOpen, Eye, Headphones, Music2, Search, ShoppingBag, Sparkles, TreePine } from "lucide-react";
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
    : "aspect-[4/3] w-full rounded-lg";

  return (
    <div className={`flex items-center justify-center overflow-hidden bg-muted/60 text-muted-foreground ${frame}`}>
      {!failed ? (
        <img
          src={resolvedArtwork}
          alt={detail ? `${product.title} artwork` : ""}
          loading={detail ? "eager" : "lazy"}
          decoding="async"
          className={`h-full w-full ${detail || product.kind === "Book" || product.id==="christmasinmotion" || seasonalCover.has(slug || "") ? "object-contain p-1.5" : "object-cover"}`}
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
    const src = releasePreview ?? audioPreviews[`/src/assets/shop-previews/${name}.mp3`];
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

function ProductPreview({ product }: { product: CatalogProduct }) {
  useI18n();
  if (product.kind === "Book" && product.previewText?.trim()) {
    return (
      <section className="mt-5 rounded-xl border border-orange-200 bg-orange-50/40 p-5 dark:border-orange-900 dark:bg-orange-950/10" aria-label={tx("Book preview")}>
        <h2 className="flex items-center gap-2 text-lg font-bold"><BookOpen size={20} aria-hidden="true" /> {tx("Read a chapter sample")}</h2>
        <p className="mt-1 text-sm text-muted-foreground">{tx("An excerpt from inside the book. The complete chapter is included in your purchase.")}</p>
        <details className="mt-4 text-base leading-8">
          <summary className="cursor-pointer font-semibold text-primary">{product.previewTitle || tx("Open the book preview")}</summary>
          <div className="mt-4 space-y-4 break-words">
            {product.previewText.split(/\n\n+/).map((paragraph, index) => <p className="whitespace-pre-wrap" key={index}>{paragraph}</p>)}
            <p className="border-t pt-4 font-semibold">{product.previewEnding || tx("The chapter continues in the complete book.")}</p>
          </div>
        </details>
      </section>
    );
  }
  const book = product.kind === "Book" ? bookPreviews[product.id] : undefined;
  if (book) {
    return (
      <section className="mt-4 rounded-xl border border-border bg-muted/30 p-4" aria-label={tx("Book preview")}>
        <h2 className="flex items-center gap-2 text-sm font-semibold">
          <BookOpen size={16} aria-hidden="true" /> {tx("Read a sample")} </h2>
        {book.quote && <blockquote className="mt-2 border-l-2 border-orange-500 pl-3 text-base font-medium">“{book.quote}”</blockquote>}
        <details className="mt-3 text-sm leading-relaxed">
          <summary className="min-h-8 cursor-pointer font-semibold text-primary">{book.section}</summary>
          <div className="mt-2 space-y-3">
            {book.excerpt.split("\n\n").map((paragraph, index) => <p key={index}>{paragraph}</p>)}
            {book.exercise && <p><strong className="mr-1">{tx("Try this.")}</strong> {book.exercise}</p>}
          </div>
        </details>
      </section>
    );
  }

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

function ProductDetail({ id, views, sales, price, checking }: { checking: boolean; sales?: Record<string,number>; id: string; views?: Record<string, number>; price?: { amount: number; currency: string; country: string; ready: boolean } }) {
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
      <Link href="/shop" className="text-sm font-semibold text-primary hover:underline">{tx("← Back to 365 Ministry Shop")}</Link>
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
                {!separateFormats && price && <p className="mt-2 text-xl font-bold text-orange-800 dark:text-orange-300">{formatShopPrice(price)}</p>}
                {!separateFormats && !price && product.sourcePrice && /^\$\d+\.\d{2}$/.test(product.sourcePrice) && (
                  <p className="mt-2 text-sm font-semibold text-orange-800 dark:text-orange-300">{checking ? tx("Checking prices…") : tx("Local price unavailable")}
                  </p>
                )}
                {!separateFormats && isSpiritTonePreview && !completePackageReady && <p className="mt-2 text-sm font-semibold text-orange-700 dark:text-orange-300">{tx("Catalog preview · Complete purchase package being prepared")}</p>}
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
                {separateFormats && !isAndroidReader() && <>
                  <MusicPurchasePanel productId={`single:${product.spiritToneSlug}`} songTitle={product.title} />
                  <MusicPurchasePanel productId={`video:${product.spiritToneSlug}`} songTitle={product.title} />
                </>}
                {product.kind !== "Membership" && !protectedSongs.has(product.spiritToneSlug || "") && <OwnerLibraryFiles key={`owner-files-${product.id}`} productId={product.id} />}
                {!separateFormats && isSpiritTonePreview && !completePackageReady && product.spiritToneSlug && !isAndroidReader() && (
                  <Link href={`/music/${encodeURIComponent(product.spiritToneSlug)}`} className="mt-3 inline-flex min-h-11 items-center rounded-lg bg-teal-800 px-4 text-sm font-semibold text-white hover:bg-teal-900">
                    {tx("View MP3 purchase options")}
                  </Link>
                )}
                {product.id === "sOkZu" && <><GoldSandboxCheckout /><GoldMemberDownloads /></>}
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
                  : <p>{isSpiritTonePreview && !completePackageReady ? tx("Explore this SpiritTone recording and its original credits below. The downloadable package will be available after original master, artwork, and lyrics verification.") : isPending ? tx("Loading description…") : tx("The description is currently unavailable.")}</p>}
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
function ShopCatalog() {
  const christmas = Boolean(useChristmasBackground().className);
  useI18n();
  const catalog = useContext(CatalogContext);
  const [, params] = useRoute("/shop/:productId");
  const { data: prices, selected, selectCountry, isFetching, locating, locationFailed, useLocationNow, deviceCountry } = useShopPrices();
  const { user, emailVerified, getIdToken } = useUser();
  const { isAdmin } = useAuth();
  const canViewVisits = isAdmin || (emailVerified && isMinistryShopAdminEmail(user?.email));
  const countIdentity = isAdmin ? "admin-session" : user?.uid;
  const { data: spiritToneArt } = useQuery<ShopArtworkResponse>({
    queryKey: ["/api/ministry-shop/spirit-tone-artwork"],
    queryFn: async ({ signal }) => {
      const response = await fetch("/api/ministry-shop/spirit-tone-artwork", { signal });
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
  const [filter, setFilter] = useState<(typeof filters)[number]>("All");
  const [topic, setTopic] = useState("");
  const [query, setQuery] = useState("");
  const [musicLanguage, setMusicLanguage] = useState("all");
  const [musicGenre, setMusicGenre] = useState("all");
  const favorites = useReleaseFavorites();
  const [musicOrder, setMusicOrder] = useState<"newest" | "az">("newest");
  const normalizedQuery = query.trim().toLocaleLowerCase();
  const musicMetadata = spiritToneArt?.metadata ?? {};
  const musicLanguageFor = (p: ShopProduct) =>
    productEdition.get(p.id)?.languages.map(l => l === "U.S. English" ? "English" : l).join(", ") || musicMetadata[p.id]?.language || "Unspecified";
  const musicGenreFor = (p: ShopProduct) =>
    "spiritToneSlug" in p ? musicMetadata[p.id]?.genre !== "Unspecified" && musicMetadata[p.id]?.genre ? musicMetadata[p.id].genre : musicMetadata[p.id]?.songType || "Unspecified" : "Unspecified";
  const musicProducts = catalog.filter(p => p.kind === "Music" && !p.replacedBy);
  const languages = Array.from(new Set(musicProducts.flatMap(p => songLanguageCategories(musicLanguageFor(p))))).sort();
  const genres = Array.from(new Set(musicProducts.map(musicGenreFor))).sort();
  const eligibleProducts = catalog.filter(item => !item.replacedBy && (item.id !== "sOkZu" || filter === "Membership") &&
    (filter === "All" || item.kind === filter) &&
    [item.title, productEdition.get(item.id)?.title, productEdition.get(item.id)?.languages.join(" ")].join(" ").toLocaleLowerCase().includes(normalizedQuery) &&
    (item.kind !== "Music" || (
      (musicLanguage === "all" || songLanguageCategories(musicLanguageFor(item)).includes(musicLanguage)) &&
      (musicGenre === "all" || musicGenreFor(item) === musicGenre)
    )));
  const showTopics = filter === "Book" || filter === "Music";
  const topicCounts = new Map<string, number>();
  if (showTopics) for (const {item} of recordingGroups(eligibleProducts, p => productEdition.get(p.id))) {
    const name = shopTopic(item);
    topicCounts.set(name, (topicCounts.get(name) ?? 0) + 1);
  }
  const topicNames = [...new Set([...topicCounts.keys(), ...(filter === "Book" ? ["Christmas"] : []), ...(topic ? [topic] : [])])].sort((a, b) =>
    a === b ? 0 : a === "Christmas" ? -1 : b === "Christmas" ? 1 : a.localeCompare(b));
  const visibleProducts = showTopics && topic ? eligibleProducts.filter(item => shopTopic(item) === topic) : eligibleProducts;
  const newest = orderReleases(visibleProducts, p => p.id, p => p.postedAt);
  const families = recordingGroups(newest, p => productEdition.get(p.id));
  const familyKey = (id: string) => productEdition.get(id)?.family ?? id;
  const groups = filter === "Music" && musicOrder === "az"
    ? families.sort((a, b) => (productEdition.get(a.item.id)?.family ?? a.item.title).localeCompare(productEdition.get(b.item.id)?.family ?? b.item.title))
    : orderReleases(families, g => familyKey(g.item.id), g => g.newest.postedAt,
        [...new Set(favorites?.products.map(familyKey))]);
  if (params?.productId === "christmasinmotion") return (
    <main className="mx-auto max-w-3xl space-y-4 px-3 py-6">
      <Helmet><title>Christmas in Motion | 365 Ministry Shop</title></Helmet>
      <Link href="/shop" className="text-primary underline">← Back to 365 Ministry Shop</Link>
      <MusicAlbums only="christmas-in-motion" />
      <p className="text-sm">Choose a song in the tracklist to hear a preview or explore individual editions.</p>
    </main>
  );
  if (params?.productId === "romans-series") return <RomansSeries prices={prices} />;
  if (params) return <ProductDetail checking={isFetching && !prices} id={params.productId} views={views} sales={sales} price={prices?.products[params.productId]} />;

  return (
    <main className="mx-auto max-w-6xl space-y-4 py-3 sm:space-y-5 sm:px-5 sm:py-6">
      <Helmet>
        <title>365 Ministry Shop | 365 Daily Devotional</title>
        <meta name="description" content="Browse books, worship music and digital resources from 365 Daily Devotional." />
      </Helmet>

      <header className={`rounded-xl px-4 py-3 text-white sm:px-5 sm:py-4 ${christmas
        ? "relative mt-4 border border-[#17603d] bg-[#103b2a] pt-7 sm:pt-7"
        : "bg-gradient-to-br from-slate-950 to-teal-950"}`}>
        {christmas && <div aria-hidden="true" className="pointer-events-none absolute -top-5 left-1/2 flex -translate-x-1/2 items-center gap-1 rounded-full border border-[#e2b95e] bg-[#fff2c9] px-2 py-0.5" data-testid="shop-christmas-decoration">
          <span className="mt-1 size-2 rounded-full bg-[#b4233b]" />
          <span className="relative">
            <TreePine className="size-7 fill-[#17603d] text-[#17603d]" />
            <span className="absolute left-[9px] top-[13px] size-1 rounded-full bg-[#e84354]" />
            <span className="absolute left-[16px] top-[17px] size-1 rounded-full bg-[#e84354]" />
          </span>
          <span className="mt-1 size-2 rounded-full bg-[#b4233b]" />
          <Bell className="ml-0.5 size-4 fill-[#17603d] text-[#17603d]" />
        </div>}
        <div className="flex flex-wrap items-center justify-between gap-x-2 gap-y-1">
          <Link href="/shop/sOkZu" className="inline-flex w-full justify-center sm:w-auto min-h-10 items-center gap-2 rounded-lg bg-amber-300 px-3 text-sm font-bold text-slate-950 hover:bg-amber-200"><Sparkles size={16} aria-hidden="true" />{tx("SpiritTone Gold membership")}</Link>
          <h1 className="flex items-center gap-2 font-sans text-lg font-bold tracking-tight text-white sm:text-2xl">
            <ShoppingBag size={17} className="shrink-0 text-orange-300" aria-hidden="true" /> 365 Ministry Shop
          </h1>

          {!isAndroidReader() && <Link href="/music#music-albums" className="inline-flex min-h-9 items-center rounded-md px-1.5 text-xs font-semibold text-white underline decoration-white/40 underline-offset-4 hover:bg-white/10 sm:text-sm">Music albums and singles</Link>}
          <Link href="/shop/purchases" className="inline-flex min-h-9 items-center rounded-md px-1.5 text-xs font-semibold text-white underline decoration-white/40 underline-offset-4 hover:bg-white/10 sm:text-sm">{tx("Shop purchases")}</Link>
        </div>
        {!isAndroidReader() && prices && !Object.values(prices.products).some(price => price.ready) && (
          <p className="text-xs leading-tight text-orange-200">{tx("Checkout is currently unavailable.")}</p>
        )}
      </header>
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
      {(filter === "All" || filter === "Book") && (!normalizedQuery || "romans apostolic scripture commentary moses afolabi".includes(normalizedQuery)) &&
        catalog.some(item => item.kind === "Book" && !item.replacedBy && romansVolumes.some(volume => volume.id === item.id)) && (
          <section aria-labelledby="shop-romans-series" className="flex flex-wrap items-center justify-between gap-3 rounded-xl border border-teal-800/30 bg-teal-50 px-4 py-3 dark:bg-teal-950/30">
            <div>
              <h2 id="shop-romans-series" className="font-serif text-lg font-bold">{romansSeriesTitle}</h2>
              <p className="text-sm text-muted-foreground">Moses Afolabi · Romans 1–16</p>
            </div>
            <Button asChild size="sm" className={christmas ? "bg-[#a51f32] text-white hover:bg-[#8f1928]" : undefined}><Link href={romansSeriesPath}>{tx("Browse the five-volume series")}</Link></Button>
          </section>
        )}

      <section aria-labelledby="shop-catalog">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <h2 id="shop-catalog" className="sr-only sm:not-sr-only sm:font-sans sm:text-lg sm:font-bold">{tx("Explore the catalog")}</h2>
          <label className="relative w-full sm:max-w-xs">
            <span className="sr-only">{tx("Search books and music")}</span>
            <Search className="absolute left-3 top-1/2 size-4 -translate-y-1/2 text-muted-foreground" aria-hidden="true" />
            <Input value={query} onChange={event => setQuery(event.target.value)} placeholder={tx("Search books and music")} className="h-9 pl-9" />
          </label>
        </div>
        <div className="my-2 flex flex-wrap items-center gap-1.5" aria-label={tx("Product categories")}>
          {filters.map(value => (
            <Button type="button" key={value} size="sm" className={`px-2.5 text-xs sm:text-sm ${christmas && filter === value ? "bg-[#17603d] text-white hover:bg-[#134e33]" : ""}`} variant={filter === value ? "default" : "outline"} aria-pressed={filter === value} onClick={() => { setFilter(value); setTopic(""); }}>
              {value === "Book" ? tx("Books") : tx(value)}
            </Button>
          ))}
        </div>
        {showTopics && (
          <fieldset className="mb-3 rounded-xl border border-teal-800/20 bg-teal-50/60 px-3 pb-3 dark:bg-teal-950/25">
            <legend className="px-1 text-xs font-semibold tracking-wide text-teal-900 dark:text-teal-200">{tx(filter === "Music" ? "Music collections" : "Book topics")}</legend>
            <div className="mt-1 flex flex-wrap gap-1.5">
              {["", ...topicNames].map(name => (
                <button key={name} type="button" aria-pressed={topic === name} onClick={() => setTopic(name)}
                  className={`inline-flex min-h-9 items-center gap-2 rounded-full border px-3 text-xs font-semibold focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-teal-600 ${topic === name
                    ? "border-teal-900 bg-teal-900 text-white dark:border-teal-300 dark:bg-teal-300 dark:text-teal-950"
                    : "border-border bg-background text-foreground hover:border-teal-500"}`}>
                  {tx(name || (filter === "Music" ? "All music" : "All books"))}
                  <span className="tabular-nums opacity-75">{name ? topicCounts.get(name) ?? 0 : eligibleProducts.length}</span>
                </button>
              ))}
            </div>
          </fieldset>
        )}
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
        <p aria-live="polite" className="mb-2 text-xs text-muted-foreground">
          {groups.length ? tx(groups.length === 1 ? "{count} item" : "{count} items", {count: groups.length}) : tx("No matching items. Try a different title or category.")}
        </p>
        <ul className="grid grid-cols-2 gap-3 sm:grid-cols-3 sm:gap-4 lg:grid-cols-4 xl:grid-cols-5">
          {groups.map(({item: product, editions}) => {
            const edition = productEdition.get(product.id);
            const title = recordingTitle(edition, product.title);
            const price = prices?.products[product.id];
            return (
              <li key={product.id} className="flex flex-col">
                <Link href={shopProductPath(product.id, price?.country)} className="flex flex-1 min-w-0 flex-col rounded-xl border border-border bg-card p-2.5 font-sans shadow-sm transition-colors hover:border-teal-600 focus-visible:outline focus-visible:outline-2 focus-visible:outline-primary sm:p-3">
                  <ProductArtwork product={product} artworkUrl={spiritToneArt?.artwork[product.id]} />
                  <p className="mt-2 text-[11px] font-semibold uppercase tracking-wide text-muted-foreground">{tx(product.kind)}</p>
                  <h3 title={title} className="mb-2 mt-0.5 break-words text-sm font-bold leading-snug text-teal-900 dark:text-teal-200 sm:text-base">{title}</h3>
                  <BookPageCount product={product} />
                  {edition && <p className="mb-2 text-xs">{edition.flags} {edition.languages.join(" + ")}</p>}
                  <div className="mt-auto flex flex-wrap items-baseline justify-between gap-x-2 gap-y-1">
                    <div className="min-w-0 space-y-1">
                      {product.id==="christmasinmotion" ? <span className="text-sm font-semibold">7 songs · MP3 and MP4 albums</span> : seasonalCover.has(product.spiritToneSlug || "") ? <span className="block text-sm font-semibold">MP3 · MP4</span> : price
                        ? <span className="block text-sm font-bold tabular-nums text-orange-800 dark:text-orange-300">{formatShopPrice(price)}</span>
                        : /^\$\d+\.\d{2}$/.test(product.sourcePrice || "")
                          ? <span className="block text-xs text-muted-foreground">{isFetching && !prices ? tx("Checking prices…") : tx("Local price unavailable")}</span>
                          : null}
                      {"spiritToneSlug" in product && !price?.ready &&
                        <span className="block text-xs font-semibold text-muted-foreground">{tx("45-sec preview · View recording options")}</span>}
                    </div>
                    {!isAndroidReader() && !!prices && product.id!=="christmasinmotion" && !product.spiritToneSlug && !!product.requiredFileCount && !price?.ready && <span className="text-xs font-semibold text-orange-800 dark:text-orange-300">{checkoutNotice(price)}</span>}
                    <ProductViews total={views?.[product.id]} />
                {sales && <span className="ml-2 text-xs text-muted-foreground">{sales[product.id] ?? 0} paid sales</span>}
                  </div>
                </Link>
                <RecordingLanguages shop editions={editions} />
              </li>
            );
          })}
        </ul>
      </section>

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

function WeeklyBooks() {
  const { books, isPending, isError } = useWeeklyBooks();
  const { data: prices } = useShopPrices();
  return (
    <main className="mx-auto max-w-3xl space-y-4 px-4 py-6">
      <Helmet><title>{tx("Books of the Week")} | 365 Ministry Shop</title></Helmet>
      <Link href="/shop" className="text-sm font-semibold text-primary underline">{tx("Browse the ministry shop")}</Link>
      <h1 className="font-serif text-3xl font-bold">{tx("Books of the Week")}</h1>
      {isPending && <p role="status">{tx("Loading books…")}</p>}
      {!books.length && !isPending && <p>{tx(isError ? "The featured books are temporarily unavailable." : "No books are featured this week.")}</p>}
      <ol className="space-y-3">
        {books.map(book => {
          const price = prices?.products[book.id];
          return (
            <li key={book.id}>
              <Link href={shopProductPath(book.id, price?.country)} className="grid grid-cols-[min(44%,12rem)_minmax(0,1fr)] items-center gap-3 rounded-xl border bg-card p-3 hover:border-primary focus-visible:outline focus-visible:outline-2 focus-visible:outline-primary sm:gap-5 sm:p-4">
                <img src={book.artworkUrl || book.image} alt="" width={192} height={288} className="aspect-[2/3] w-full rounded object-contain" />
                <div className="min-w-0">
                  <h2 className="break-words text-lg font-semibold leading-tight text-primary sm:text-xl md:text-2xl">{book.title}</h2>
                  <p className="text-sm text-muted-foreground">{book.pageCount ? tx(book.pageCount === 1 ? "{count} page" : "{count} pages", { count: book.pageCount }) : tx("Page count unavailable")}</p>
                  <p className="mt-1 font-semibold">{price ? formatShopPrice(price) : tx("Price unavailable")}</p>
                </div>
              </Link>
            </li>
          );
        })}
      </ol>
    </main>
  );
}

export default function MinistryShop() {
  useI18n();
  const catalog = useQuery<CatalogProduct[]>({ queryKey: ["/api/ministry-shop/catalog"], staleTime: 30000 });
  const [purchases] = useRoute("/shop/purchases");
  const [weekly] = useRoute(WEEKLY_BOOKS_PATH);
  if (weekly) return <WeeklyBooks />;
  return <CatalogContext.Provider value={catalog.data ?? staticCatalog}>{purchases ? <MinistryShopPurchases /> : <ShopCatalog />}</CatalogContext.Provider>;
}

