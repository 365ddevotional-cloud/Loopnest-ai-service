import { useEffect, useMemo, useState } from "react";
import { Download, Loader2, Share2 } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Dialog, DialogContent, DialogDescription, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import { Input } from "@/components/ui/input";
import { useToast } from "@/hooks/use-toast";
import { generateGreetingCard, shareAsCard, type CardTitle } from "@/share/shareCard";
import { generateVerseImage, shareAsImage } from "@/share/shareImage";
import { BIBLE_STORY_THEMES, CARD_PHOTO_MAX_BYTES, VERSE_CARD_THEMES, type VerseCardTheme } from "@/share/verseCardArtwork";

const titles: CardTitle[] = ["", "Be Encouraged", "God's Word for You", "Daily Promise", "Happy Birthday", "Congratulations", "Merry Christmas"];

interface Props {
  mode: "image" | "card";
  verseText: string;
  reference: string;
  translation: string;
  onClose: () => void;
}

export function VerseCardDialog({ mode, verseText, reference, translation, onClose }: Props) {
  const { toast } = useToast();
  const greeting = mode === "card";
  const [theme, setTheme] = useState<VerseCardTheme>("sunrise");
  const [photo, setPhoto] = useState<File>();
  const [fileError, setFileError] = useState("");
  const [title, setTitle] = useState<CardTitle>("");
  const [recipientName, setRecipientName] = useState("");
  const [senderName, setSenderName] = useState("");
  const [fontSize, setFontSize] = useState(62);
  const [isBold, setBold] = useState(true);
  const [isItalic, setItalic] = useState(false);
  const [textColor, setTextColor] = useState("#fffaf0");
  const [textOutline, setOutline] = useState(false);
  const [busy, setBusy] = useState(false);
  const options = useMemo(() => ({
    verseText, reference, translation, theme, photo, title, fontSize, isBold, isItalic, textColor, textOutline,
    recipientName: recipientName.trim(), senderName: senderName.trim(),
  }), [verseText, reference, translation, theme, photo, title, fontSize, isBold, isItalic, textColor, textOutline, recipientName, senderName]);
  const [result, setResult] = useState<{ options: typeof options; blob?: Blob; url?: string; error?: string }>();
  const preview = result?.options === options ? result : undefined;

  useEffect(() => {
    let active = true;
    let url: string | undefined;
    const timer = window.setTimeout(async () => {
      try {
        const blob = await (greeting ? generateGreetingCard(options) : generateVerseImage(options));
        if (!active) return;
        if (!blob) throw new Error("The preview could not be created.");
        url = URL.createObjectURL(blob);
        setResult({ options, blob, url });
      } catch (error) {
        if (active) setResult({ options, error: error instanceof Error ? error.message : "The preview could not be created." });
      }
    }, 100);
    return () => {
      active = false;
      window.clearTimeout(timer);
      if (url) URL.revokeObjectURL(url);
    };
  }, [options, greeting]);

  async function share() {
    if (!preview?.blob) return;
    setBusy(true);
    try {
      const outcome = greeting ? await shareAsCard(options, preview.blob) : await shareAsImage(options, preview.blob);
      if (outcome.success && outcome.method === "download") toast({ title: greeting ? "Greeting card downloaded" : "Verse image downloaded" });
    } catch {
      toast({ title: "Could not share this card", description: "Try downloading it instead.", variant: "destructive" });
    } finally {
      setBusy(false);
    }
  }

  function themeButtons(items: readonly (typeof VERSE_CARD_THEMES)[number][]) {
    return items.map(item => (
      <button key={item.id} type="button" aria-pressed={theme === item.id} onClick={() => setTheme(item.id)}
        className="overflow-hidden rounded-lg border bg-card text-xs font-semibold aria-pressed:ring-2 aria-pressed:ring-primary"
        data-testid={`${mode}-theme-${item.id}`}>
        <img src={item.image} alt="" className="h-12 w-full object-cover" loading="lazy" />
        <span className="block px-1 py-2">{item.label}</span>
      </button>
    ));
  }

  return (
    <Dialog open onOpenChange={open => { if (!open) onClose(); }}>
      <DialogContent className="max-h-[88dvh] overflow-y-auto sm:max-w-lg">
        <DialogHeader>
          <DialogTitle className="font-serif">{greeting ? "Create Greeting Card" : "Share as Image"}</DialogTitle>
          <DialogDescription>{reference} ({translation})</DialogDescription>
        </DialogHeader>
        <div className="space-y-4">
          <div className="flex min-h-36 items-center justify-center rounded-lg bg-muted p-2" aria-busy={!preview}>
            {preview?.url ? <img src={preview.url} className="max-h-80 w-full object-contain" alt={`Card preview for ${reference}`} /> :
              preview?.error ? <p role="alert" className="text-sm">{preview.error}</p> :
                <p role="status" className="text-sm text-muted-foreground">Preparing preview…</p>}
          </div>
          <fieldset>
            <legend className="mb-2 text-sm font-semibold">Background</legend>
            <div className="grid grid-cols-3 gap-2">
              {themeButtons(VERSE_CARD_THEMES.slice(0, -BIBLE_STORY_THEMES.length))}
            </div>
            <details className="mt-3 rounded-md border p-3">
              <summary className="cursor-pointer text-sm font-semibold">Bible Stories</summary>
              <div className="mt-3 grid grid-cols-2 gap-2">
                {themeButtons(BIBLE_STORY_THEMES)}
              </div>
            </details>
          </fieldset>
          {greeting && <>
            <div className="space-y-2">
              <label className="block text-sm font-semibold">Add your photo (optional)
                <Input className="mt-1" type="file" accept="image/*" onChange={event => {
                  const file = event.currentTarget.files?.[0];
                  event.currentTarget.value = "";
                  if (!file) return;
                  setFileError(file.size > CARD_PHOTO_MAX_BYTES ? "Choose a photo under 20 MB." : "");
                  if (file.size <= CARD_PHOTO_MAX_BYTES) setPhoto(file);
                }} />
              </label>
              <p className="text-xs text-muted-foreground">Your photo stays on this device until you share the finished card.</p>
              {fileError && <p role="alert" className="text-sm text-destructive">{fileError}</p>}
              {photo && <Button type="button" variant="outline" size="sm" onClick={() => { setPhoto(undefined); setFileError(""); }}>Remove photo</Button>}
            </div>
            <label className="block text-sm font-semibold">Title (optional)
              <select className="mt-1 w-full rounded-md border bg-background p-2 text-sm" value={title} onChange={event => setTitle(event.target.value as CardTitle)}>
                {titles.map(item => <option key={item} value={item}>{item || "None"}</option>)}
              </select>
            </label>
            <div className="grid grid-cols-2 gap-2">
              <label className="text-sm font-semibold">To (optional)
                <Input className="mt-1" value={recipientName} maxLength={72} onChange={e => setRecipientName(e.target.value)} placeholder="Recipient name" />
              </label>
              <label className="text-sm font-semibold">From (optional)
                <Input className="mt-1" value={senderName} maxLength={72} onChange={e => setSenderName(e.target.value)} placeholder="Your name" />
              </label>
            </div>
            <details className="rounded-md border p-3">
              <summary className="cursor-pointer text-sm font-semibold">Text settings</summary>
              <div className="mt-3 space-y-3">
                <label className="flex items-center gap-3 text-sm">
                  Text size <input className="min-w-0 flex-1 accent-primary" type="range" min={34} max={82} step={2} value={fontSize} onChange={e => setFontSize(Number(e.target.value))} /> {fontSize}
                </label>
                <div className="flex flex-wrap gap-3 text-sm">
                  <label><input type="checkbox" checked={isBold} onChange={e => setBold(e.target.checked)} /> Bold</label>
                  <label><input type="checkbox" checked={isItalic} onChange={e => setItalic(e.target.checked)} /> Italic</label>
                  <label><input type="checkbox" checked={textOutline} onChange={e => setOutline(e.target.checked)} /> Outline</label>
                  <label className="flex items-center gap-1">Color <input type="color" value={textColor} onChange={e => setTextColor(e.target.value)} /></label>
                </div>
              </div>
            </details>
          </>}
          <div className="flex flex-wrap justify-end gap-2">
            <Button variant="outline" disabled={!preview?.url || busy} asChild={!!preview?.url}>
              {preview?.url ? <a href={preview.url} download={`${greeting ? "greeting-" : ""}${reference.replace(/[:\s]/g, "-")}.png`}><Download className="mr-1 size-4" />Download</a> :
                <><Download className="mr-1 size-4" />Download</>}
            </Button>
            <Button onClick={share} disabled={!preview?.blob || busy} data-testid={`button-create-${mode}`}>
              {busy ? <Loader2 className="mr-1 size-4 animate-spin" /> : <Share2 className="mr-1 size-4" />}
              {greeting ? "Share card" : "Share image"}
            </Button>
          </div>
        </div>
      </DialogContent>
    </Dialog>
  );
}
