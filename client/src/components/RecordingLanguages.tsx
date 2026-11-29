import { Link } from "wouter";
import type { Edition } from "@shared/song-editions";

export function RecordingLanguages({ editions, shop = false }: { editions: Edition[]; shop?: boolean }) {
  if (editions.length < 2) return null;
  const seen = new Map<string, number>();
  return (
    <details className="mt-2 rounded-lg border border-border bg-card px-2.5 py-2 text-sm text-card-foreground">
      <summary className="cursor-pointer font-semibold text-primary">Tap here for more languages</summary>
      <ul className="mt-2 space-y-1">
        {editions.map(edition => {
          const label = [edition.languages.join(" + "), edition.version].filter(Boolean).join(" · ");
          const number = (seen.get(label) ?? 0) + 1;
          seen.set(label, number);
          return <li key={edition.product}><Link className="block rounded py-2 underline" href={shop ? `/shop/${edition.product}` : `/music/${edition.slug}`}>
            {edition.flags} {label}{number > 1 && ` · Recording ${number}`}
          </Link></li>;
        })}
      </ul>
    </details>
  );
}
