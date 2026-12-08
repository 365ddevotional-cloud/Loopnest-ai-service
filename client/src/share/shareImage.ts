import { CARD_WEBSITE_URL, renderVerseCard, type VerseCardTheme } from "./verseCardArtwork";

export type ImageTheme = VerseCardTheme;
export interface ShareImageOptions {
  verseText: string;
  reference: string;
  translation: string;
  theme?: ImageTheme;
  sourceUrl?: string;
  attribution?: string;
}

export function generateVerseImage(options: ShareImageOptions) {
  return renderVerseCard(options);
}

export async function shareCardFile(blob: Blob, filename: string, title: string, text?: string): Promise<{ success: boolean; method: "share" | "download" }> {
  const file = new File([blob], filename, { type: "image/png" });
  if (navigator.share && navigator.canShare?.({ files: [file] })) {
    try {
      await navigator.share({ title, text: text ? `${text}\n\n${CARD_WEBSITE_URL}` : CARD_WEBSITE_URL, files: [file] });
      return { success: true, method: "share" };
    } catch (error) {
      if ((error as Error).name === "AbortError") return { success: false, method: "share" };
    }
  }

  const url = URL.createObjectURL(blob);
  const link = document.createElement("a");
  link.href = url;
  link.download = filename;
  document.body.appendChild(link);
  link.click();
  link.remove();
  window.setTimeout(() => URL.revokeObjectURL(url), 1000);
  return { success: true, method: "download" };
}

export async function shareAsImage(opts: ShareImageOptions, preview?: Blob) {
  const blob = preview ?? await generateVerseImage(opts);
  if (!blob) return { success: false, method: "download" as const };
  const filename = `${opts.reference.replace(/[:\s]/g, "-")}.png`;
  const source = opts.sourceUrl ? `\n${opts.attribution ? `${opts.attribution}\n` : ""}${opts.sourceUrl}` : "";
  const text = `"${opts.verseText}"\n\n— ${opts.reference} (${opts.translation})${source}\n\nShared from 365 Daily Devotional`;
  return shareCardFile(blob, filename, opts.reference, text);
}
