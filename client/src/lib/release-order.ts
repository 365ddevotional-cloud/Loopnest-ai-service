import { useQuery } from "@tanstack/react-query";

type Favorites = { products: string[]; songs: string[] };
export function useReleaseFavorites() {
  return useQuery<Favorites>({
    queryKey: ["/api/ministry-shop/favorites"],
    staleTime: 5 * 60 * 1000,
  }).data;
}

export function orderReleases<T>(
  items: readonly T[],
  id: (item: T) => string,
  postedAt: (item: T) => string | Date | null | undefined,
  favorites: readonly string[] = [],
): T[] {
  const timestamp = (item: T) => {
    const date = postedAt(item);
    return date instanceof Date ? date.getTime() : Date.parse(date ?? "") || 0;
  };
  const ordered = [...items].sort((a, b) => timestamp(b) - timestamp(a) || id(a).localeCompare(id(b)));
  // Reserve up to three discovery spots. A favorite already near the front stays there.
  const candidates = favorites.filter(key => ordered.some(item => id(item) === key)).slice(0, 3);
  let slot = 4;
  for (const key of candidates) {
    const index = ordered.findIndex(item => id(item) === key);
    if (index <= slot || timestamp(ordered[index]) >= timestamp(ordered[slot])) continue;
    const [favorite] = ordered.splice(index, 1);
    ordered.splice(slot, 0, favorite);
    slot += 5;
  }
  return ordered;
}
