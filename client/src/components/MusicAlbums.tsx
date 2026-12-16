import { useState } from "react";
import { useQuery } from "@tanstack/react-query";
import { Button } from "@/components/ui/button";
import { Link } from "wouter";
import MusicPurchasePanel, { useMusicCatalog } from "./MusicPurchasePanel";
import { formatMusicPrice } from "../../../shared/music-regions";
import { isAndroidReader } from "@/lib/android-reader";

export type Album = {
  slug: string; title: string; description: string; cover: string;
  tracks: { slug: string; title: string; lyrics?: string | null }[];
  editions: { format: "mp3" | "mp4"; productId: string }[];
};

export default function MusicAlbums({ only, country }: { only?: string; country?: string } = {}) {
  const [selected, setSelected] = useState<string>();
  const { data: catalog } = useMusicCatalog(country);
  const { data } = useQuery<Album[]>({ queryKey: ["/api/music-albums"] });
  const albums = data?.filter(a=>!only || a.slug===only);
  if (!albums?.length) return null;
  return <section id="music-albums" className="space-y-4">
    <h2 className="font-serif text-2xl font-bold">Music Albums</h2>
    {albums.map(album => <article key={album.slug} className="rounded-xl border p-4 space-y-4">
      <div className="flex flex-wrap gap-4">
        <img src={album.cover} alt={`${album.title} album cover`} className="h-36 w-36 rounded-lg object-cover" />
        <div className="min-w-48 flex-1">
          <h3 className="text-xl font-semibold">{album.title}</h3>
          <p>{album.description}</p><p>{album.tracks.length} tracks</p>
        </div>
      </div>
      <details open={!!only}>
        <summary className="cursor-pointer font-semibold">Tracklist</summary>
        <ol className="list-decimal pl-6">{album.tracks.map(track => <li key={track.slug}>
          <Link className="underline" href={`/music/${track.slug}`}>{track.title}</Link>
          {track.lyrics && (
            <details className="mb-2">
              <summary className="cursor-pointer py-2 font-semibold text-primary" aria-label={`Lyrics — ${track.title}`}>Lyrics</summary>
              <div dir="auto" translate="no" className="max-h-[55dvh] overflow-y-auto overscroll-contain whitespace-pre-wrap break-words rounded-lg bg-muted/30 p-3 leading-7">{track.lyrics}</div>
            </details>
          )}
        </li>)}</ol>
      </details>
      {!isAndroidReader() && <div className="flex flex-wrap gap-2">{album.editions.map(edition => {
        const quote = catalog?.products.find(product => product.id === edition.productId);
        const single = edition.format === "mp4" ? catalog?.videoSongOffer : catalog?.singleSongOffer;
        const individualPrices = album.tracks.map(track => catalog?.products.find(product =>
          product.id === (edition.format === "mp4" ? `video:${track.slug}` : track.slug))?.cents ?? single?.cents);
        const savings = quote?.cents != null && individualPrices.every(cents => cents != null)
          ? individualPrices.reduce<number>((total, cents) => total + (cents ?? 0), 0) - quote.cents : 0;
        return <Button key={edition.productId} variant="outline" onClick={() => setSelected(selected === edition.productId ? undefined : edition.productId)}>
          {edition.format.toUpperCase()} Album{quote?.cents != null && catalog ? ` · ${formatMusicPrice(quote.cents, catalog.currency)}` : ""}
          {savings > 0 && catalog ? ` · Save ${formatMusicPrice(savings, catalog.currency)}` : ""}
        </Button>;
      })}</div>}
      {album.editions.some(edition => edition.productId === selected) && selected && <MusicPurchasePanel key={selected} country={country} productId={selected} />}
    </article>)}
  </section>;
}
