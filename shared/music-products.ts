// Release-specific prices are server-owned, in USD cents.
export const standardMusicAudioCents = 50;
export const musicVideoPremiumCents = 75;

export const heavenTrackSlugs = ["heaven-reigns-original", "heaven-reigns-instrumental", "heaven-reigns-remix"];
export const heavenBundleId = "heaven-reigns-bundle";
export const musicProducts = [
  { id: heavenTrackSlugs[0], title: "Heaven Reigns — Original", cents: 89, slugs: [heavenTrackSlugs[0]] },
  { id: heavenTrackSlugs[1], title: "Heaven Reigns — Instrumental", cents: 89, slugs: [heavenTrackSlugs[1]] },
  { id: heavenTrackSlugs[2], title: "Heaven Reigns — Remix", cents: 89, slugs: [heavenTrackSlugs[2]] },
  { id: heavenBundleId, title: "Heaven Reigns — Three-Track Bundle", cents: 189, slugs: heavenTrackSlugs },
];
export function getMusicProduct(id: string) {
  const fixed = musicProducts.find(p => p.id === id);
  if (fixed) return fixed;
  if (!id.startsWith("five:")) {
    const video = id.startsWith("video:");
    const single = id.startsWith("single:");
    if (!video && !single) return undefined;
    const slug = id.slice(video ? 6 : 7);
    if (!isPaidMusicSlug(slug)) return undefined;
    const audioCents = musicProducts.find(product => product.id === slug)?.cents ?? standardMusicAudioCents;
    return { id, title: video ? `${slug} — Video (MP4)` : slug, cents: audioCents + (video ? musicVideoPremiumCents : 0), slugs: [slug] };
  }
  const slugs = id.slice(5).split(",");
  if (slugs.length !== 5 || new Set(slugs).size !== 5 || slugs.some(s => !/^[a-z0-9-]{1,100}$/.test(s)) || slugs.join(",") !== [...slugs].sort().join(",")) return undefined;
  return { id, title: "Your Five-Song Collection", cents: fiveSongCollectionPriceCents, slugs };
}
// Every published song is sold through verified checkout; no song slug may use
// the legacy unauthenticated download redirects.
export function isPaidMusicSlug(slug: string) {
  return slug === "-rivers-of-living-water" || /^[a-z0-9](?:[a-z0-9-]{0,98}[a-z0-9])?$/.test(slug);
}

// Approved mix-and-match offer: five distinct tracks, including bundle tracks.
export const fiveSongCollectionPriceCents = 299;
