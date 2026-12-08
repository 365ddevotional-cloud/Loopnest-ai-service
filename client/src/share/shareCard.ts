import { shareCardFile } from "./shareImage";
import { renderVerseCard, type VerseCardArtworkOptions, type VerseCardTheme } from "./verseCardArtwork";

export type CardTheme = VerseCardTheme;
export type CardTitle = "" | "Be Encouraged" | "God's Word for You" | "Daily Promise" | "Merry Christmas" | "Happy Birthday" | "Congratulations";
export interface ShareCardOptions extends VerseCardArtworkOptions {
  theme: CardTheme;
}

export function generateGreetingCard(options: ShareCardOptions) {
  return renderVerseCard(options);
}

export async function shareAsCard(opts: ShareCardOptions, preview?: Blob) {
  const blob = preview ?? await generateGreetingCard(opts);
  if (!blob) return { success: false, method: "download" as const };
  const filename = `greeting-${opts.reference.replace(/[:\s]/g, "-")}.png`;
  const source = opts.sourceUrl ? `${opts.translation}${opts.attribution ? ` · ${opts.attribution}` : ""}\n${opts.sourceUrl}` : undefined;
  return shareCardFile(blob, filename, `${opts.reference} Greeting Card`, source);
}
