import { useQuery } from "@tanstack/react-query";
import { Link } from "wouter";
import { christmasInstrumentals } from "@/lib/christmas-instrumentals";

export function ChristmasInstrumentalLink({ slug }: { slug: string }) {
  const edition = christmasInstrumentals.find(item => item.songSlug === slug);
  const { data: catalog } = useQuery<{ id: string }[]>({
    queryKey: ["/api/ministry-shop/catalog"],
    enabled: Boolean(edition),
    staleTime: 30000,
  });
  if (!edition || !catalog?.some(item => item.id === edition.instrumentalId)) return null;
  return (
    <Link
      href={`/shop/${edition.instrumentalId}`}
      onClick={event => event.stopPropagation()}
      className="my-1 inline-flex min-h-10 items-center rounded-md bg-background px-3 text-sm font-semibold text-primary underline"
    >
      Remix Instrumental
    </Link>
  );
}
