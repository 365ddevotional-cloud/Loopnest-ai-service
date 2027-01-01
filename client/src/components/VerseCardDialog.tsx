import { useQuery } from "@tanstack/react-query";
import { useI18n } from "@/hooks/useI18n";
import { getNewYearGreeting } from "@/lib/new-year-greetings";
import { READING_LANGUAGES, type AppLanguage } from "@/utils/i18n";
import { CARD_TITLES, CARD_LABELS, CHRISTMAS_CARD_VERSES } from "@/share/cardLanguages";
import { useEffect, useMemo, useRef, useState } from "react";
import { Link2, Download, Loader2, Share2 } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Dialog, DialogContent, DialogDescription, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import { Input } from "@/components/ui/input";
import { useToast } from "@/hooks/use-toast";
import { shareAsCard, type CardTitle } from "@/share/shareCard";
import { shareAsImage } from "@/share/shareImage";
import { CARD_WEBSITE_URL, CARD_PHOTO_MAX_BYTES, NAME_POSITIONS, renderVerseCard, type CardLayer, type CardLayout, type CardPoint, type NamePosition } from "@/share/verseCardArtwork";
import { BIBLE_STORY_COLLECTIONS, VERSE_CARD_COLLECTIONS, type CardTheme } from "@/share/verseCardThemes";

const layerLabels: Record<CardLayer, string> = { panel: "Text background", writeup: "Verse text", recipient: "Recipient name", sender: "Sender name" };

const titles = CARD_TITLES;

interface Props {
  mode: "image" | "card";
  verseText: string;
  reference: string;
  translation: string;
  initialTheme?: string;
  initialTitle?: CardTitle;
  onClose: () => void;
}

export function VerseCardDialog({ mode, verseText, reference, translation, initialTheme = "sunrise", initialTitle = "", onClose }: Props) {
  const { toast } = useToast();
  const { lang } = useI18n();
  const [language, setLanguage] = useState<AppLanguage>(lang);
  const newYearGreeting = getNewYearGreeting(language);
  const labels = CARD_LABELS[language];
  const seasonalVerse = language === "pcm" && reference === "Luke 2:11" ? CHRISTMAS_CARD_VERSES[language] : undefined;
  const translated = useQuery({
    queryKey: ["bible-card-translation", language, reference, verseText],
    enabled: language !== "en" && !seasonalVerse,
    retry: false,
    staleTime: Infinity,
    queryFn: async ({ signal }): Promise<{ verse: string; edition?: string; attribution?: string; sourceUrl?: string }> => {
      const response = await fetch("/api/bible/cards/translation", {
        method: "POST", signal, headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ reference, verse: verseText, language }),
      });
      if (!response.ok) throw new Error("Verse translation unavailable.");
      return response.json();
    },
  });
  const cardVerse = language === "en" ? verseText : seasonalVerse ?? translated.data?.verse;
  const cardEdition = language === "en" ? translation
    : translated.data?.edition ?? `${READING_LANGUAGES.find(item => item.code === language)?.label} · ${seasonalVerse ? "Card translation" : "AI translation"}`;
  const greeting = mode === "card";
  const [theme, setTheme] = useState(initialTheme);
  const [photo, setPhoto] = useState<File>();
  const [fileError, setFileError] = useState("");
  const [title, setTitle] = useState<CardTitle>(initialTitle);
  const [recipientName, setRecipientName] = useState("");
  const [senderName, setSenderName] = useState("");
  const [fontSize, setFontSize] = useState(62);
  const [isBold, setBold] = useState(true);
  const [isItalic, setItalic] = useState(false);
  const [textColor, setTextColor] = useState<string>();
  const [panelColor, setPanelColor] = useState("#0f1519");
  const [panelOpacity, setPanelOpacity] = useState(88);
  const [recipientPosition, setRecipientPosition] = useState<NamePosition>("top-center");
  const [senderPosition, setSenderPosition] = useState<NamePosition>("bottom-center");
  const [textOutline, setOutline] = useState(false);
  const [busy, setBusy] = useState(false);
  const [writeupScale, setWriteupScale] = useState(100);
  const [panelScale, setPanelScale] = useState(100);
  const [layoutPositions, setLayoutPositions] = useState<Partial<Record<CardLayer, CardPoint>>>({});
  const [activeLayer, setActiveLayer] = useState<CardLayer>();
  const [dragPoint, setDragPoint] = useState<CardPoint>();
  const drag = useRef<{ pointer: number; start: CardPoint; origin: CardPoint; width: number; height: number }>();
  const options = useMemo(() => ({
    verseText: cardVerse ?? "", reference, translation: cardEdition, theme, photo,
    title: title ? labels[titles.indexOf(title) - 1] : "", fontSize, isBold, isItalic, textColor, textOutline,
    recipientLabel: labels[6], senderLabel: labels[7], attribution: translated.data?.attribution, sourceUrl: translated.data?.sourceUrl,
    direction: language === "ar" || language === "he" ? "rtl" as const : "ltr" as const,
    recipientName: recipientName.trim(), senderName: senderName.trim(),
    recipientPosition, senderPosition, panelColor, panelOpacity: panelOpacity / 100,
    layoutPositions, panelScale: panelScale / 100, writeupScale: writeupScale / 100,
  }), [cardVerse, reference, cardEdition, labels, language, translated.data?.attribution, translated.data?.sourceUrl, theme, photo, title, fontSize, isBold, isItalic, textColor, textOutline, recipientName, senderName, recipientPosition, senderPosition, panelColor, panelOpacity, layoutPositions, panelScale, writeupScale]);
  const [result, setResult] = useState<{ options: typeof options; blob?: Blob; url?: string; error?: string; layout?: CardLayout }>();
  const preview = result?.options === options ? result : undefined;

  useEffect(() => {
    if (!cardVerse) return;
    let active = true;
    const timer = window.setTimeout(async () => {
      try {
        let layout: CardLayout | undefined;
        const blob = await renderVerseCard(options, value => { layout = value; });
        if (!active) return;
        if (!blob) throw new Error("The preview could not be created.");
        const url = URL.createObjectURL(blob);
        setResult({ options, blob, url, layout });
      } catch (error) {
        if (active) setResult({ options, error: error instanceof Error ? error.message : "The preview could not be created." });
      }
    }, 100);
    return () => {
      active = false;
      window.clearTimeout(timer);
    };
  }, [options, cardVerse]);

  useEffect(() => {
    const url = result?.url;
    return () => { if (url) URL.revokeObjectURL(url); };
  }, [result?.url]);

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

  function themeButtons(items: CardTheme[]) {
    return items.map(item => (
      <button key={item.id} type="button" aria-pressed={theme === item.id} onClick={() => setTheme(item.id)}
        className="overflow-hidden rounded-lg border bg-card text-xs font-semibold aria-pressed:ring-2 aria-pressed:ring-primary"
        data-testid={`${mode}-theme-${item.id}`}>
        {item.tile === undefined
          ? <img src={item.image} alt="" className="aspect-square w-full object-cover" loading="lazy" />
          : <span aria-hidden="true" className="block aspect-square w-full" style={{
              backgroundImage: `url(${item.image})`, backgroundSize: "500% 500%",
              backgroundPosition: `${item.tile % 5 * 25}% ${Math.floor(item.tile / 5) * 25}%`,
            }} />}
        <span className="block px-1 py-2">{item.label}</span>
      </button>
    ));
  }

  return (
    <Dialog open onOpenChange={open => { if (!open) onClose(); }}>
      <DialogContent className="max-h-[88dvh] overflow-y-auto sm:max-w-lg"
        onClickCapture={event => {
          if (event.target instanceof Element && !event.target.closest("[data-card-placement-control]")) {
            setActiveLayer(undefined);
          }
        }}>
        <DialogHeader>
          <DialogTitle className="font-serif">{greeting ? "Create Greeting Card" : "Share as Image"}</DialogTitle>
          <DialogDescription>{reference} ({cardVerse ? cardEdition : translation})</DialogDescription>
          {translated.data?.sourceUrl && <a className="text-sm underline" href={translated.data.sourceUrl} target="_blank" rel="noreferrer">
            {translated.data.attribution ?? "Bible edition source"}
          </a>}
        </DialogHeader>
        {greeting && <a href={newYearGreeting.url} dir={newYearGreeting.dir} data-testid="studio-free-new-year-card" className="block rounded-lg border border-amber-500/50 bg-amber-50 px-3 py-2 text-sm font-semibold text-[#6b1427] underline">{newYearGreeting.cta}</a>}
        <div className="space-y-4">
          <label className="block text-sm font-semibold">
            Card language
            <select className="ml-2 rounded border bg-background p-2" value={language}
              onChange={event => { setLanguage(event.target.value as AppLanguage); setActiveLayer(undefined); }}>
              {READING_LANGUAGES.map(({ code, label }) => <option value={code} key={code}>{label}</option>)}
            </select>
          </label>
          {!cardVerse && (translated.isError
            ? <p role="alert" className="text-sm">This verse is unavailable in the selected language right now. Choose another language or <button type="button" className="underline" onClick={() => void translated.refetch()}>try again</button>.</p>
            : <p role="status" className="text-sm">Translating verse…</p>)}
          <div className="flex min-h-36 items-center justify-center rounded-lg bg-muted p-2" aria-busy={!preview}>
            {cardVerse && result?.url && result.layout && result.options.direction === options.direction && result.options.verseText === options.verseText ? (
              <div className="relative">
                <img src={result.url} draggable={false} className="block max-h-80 max-w-full" alt={`Card preview for ${reference}`} />
                {(["panel", "writeup", "recipient", "sender"] as const).map(layer => {
                  const box = result.layout?.layers[layer];
                  if (!box) return null;
                  const position = activeLayer === layer && dragPoint ? dragPoint : box;
                  const clamp = (point: CardPoint) => ({
                    x: Math.max(.008, Math.min(1 - box.width - .008, point.x)),
                    y: Math.max(.008, Math.min((result.layout?.contentBottom ?? 1) - box.height - .008, point.y)),
                  });
                  const moveTo = (point: CardPoint) => setLayoutPositions(current => ({ ...current, [layer]: point }));
                  return <button key={layer} type="button" data-card-placement-control aria-label={`Move ${layerLabels[layer]}`}
                    className="absolute touch-none cursor-grab rounded focus-visible:outline focus-visible:outline-2 focus-visible:outline-white aria-pressed:border-2 aria-pressed:border-dashed aria-pressed:border-white active:cursor-grabbing"
                    aria-pressed={activeLayer === layer}
                    style={{ left: `${position.x * 100}%`, top: `${position.y * 100}%`, width: `${box.width * 100}%`, height: `${box.height * 100}%`, zIndex: activeLayer === layer ? 1 : undefined }}
                    onClick={() => setActiveLayer(layer)}
                    onPointerDown={event => {
                      if (event.button !== 0 || drag.current) return;
                      const bounds = event.currentTarget.parentElement!.getBoundingClientRect();
                      event.currentTarget.setPointerCapture(event.pointerId);
                      drag.current = { pointer: event.pointerId, start: { x: event.clientX, y: event.clientY }, origin: box, width: bounds.width, height: bounds.height };
                      setActiveLayer(layer);
                    }}
                    onPointerMove={event => {
                      const current = drag.current;
                      if (!current || current.pointer !== event.pointerId) return;
                      setDragPoint(clamp({
                        x: current.origin.x + (event.clientX - current.start.x) / current.width,
                        y: current.origin.y + (event.clientY - current.start.y) / current.height,
                      }));
                    }}
                    onPointerUp={event => {
                      const current = drag.current;
                      if (!current || current.pointer !== event.pointerId) return;
                      const dx = event.clientX - current.start.x;
                      const dy = event.clientY - current.start.y;
                      if (Math.hypot(dx, dy) >= 3) moveTo(clamp({ x: current.origin.x + dx / current.width, y: current.origin.y + dy / current.height }));
                      drag.current = undefined;
                      setDragPoint(undefined);
                    }}
                    onLostPointerCapture={() => { drag.current = undefined; setDragPoint(undefined); }}
                    onKeyDown={event => {
                      const direction = { ArrowLeft: [-1, 0], ArrowRight: [1, 0], ArrowUp: [0, -1], ArrowDown: [0, 1] }[event.key];
                      if (!direction) return;
                      event.preventDefault();
                      moveTo(clamp({ x: box.x + direction[0] * .025, y: box.y + direction[1] * .025 }));
                    }}
                  />;
                })}
              </div>
            ) : preview?.error ? <p role="alert" className="text-sm">{preview.error}</p> :
                <p role="status" className="text-sm text-muted-foreground">Preparing preview…</p>}
          </div>
          <div className="space-y-2">
            <p className="text-sm text-muted-foreground">Drag a layer to move it. Tap outside the layers to hide the guide, then tap a layer to edit it again.</p>
            <label className="flex items-center gap-2 text-sm">
              Layer to move
              <select data-card-placement-control className="rounded border bg-background p-2" value={activeLayer ?? ""} onChange={event => setActiveLayer((event.target.value || undefined) as CardLayer | undefined)}>
                <option value="">Tap a layer</option>
                {(["writeup", "panel", "recipient", "sender"] as const).filter(layer => result?.layout?.layers[layer]).map(layer =>
                  <option key={layer} value={layer}>{layerLabels[layer]}</option>)}
              </select>
            </label>
            <label className="flex items-center gap-2 text-sm">
              Verse text size
              <input type="range" className="min-w-0 flex-1 accent-primary" min={75} max={100} value={writeupScale} onChange={event => setWriteupScale(Number(event.target.value))} />
              <output>{writeupScale}%</output>
            </label>
            <label className="flex items-center gap-2 text-sm">
              Text background size
              <input type="range" className="min-w-0 flex-1 accent-primary" min={75} max={100} value={panelScale} onChange={event => setPanelScale(Number(event.target.value))} />
              <output>{panelScale}%</output>
            </label>
            <Button type="button" variant="outline" size="sm" onClick={() => {
              setLayoutPositions({});
              setPanelScale(100);
              setWriteupScale(100);
              setActiveLayer(undefined);
            }}>Reset placement</Button>
          </div>
          <fieldset>
            <legend className="mb-2 text-sm font-semibold">Background</legend>
            {VERSE_CARD_COLLECTIONS.map(({label, themes}, index) => (
              <details key={label} className="mb-2 rounded-md border p-2" open={index === 0 ? true : undefined}>
                <summary className="cursor-pointer px-1 text-sm font-semibold">{label} ({themes.length})</summary>
                <div className="mt-2 grid max-h-52 grid-cols-3 gap-2 overflow-y-auto p-1 sm:grid-cols-4">{themeButtons(themes)}</div>
              </details>
            ))}
            <details className="rounded-md border p-2">
              <summary className="cursor-pointer px-1 text-sm font-semibold">Bible Stories (52)</summary>
              {BIBLE_STORY_COLLECTIONS.map(({label, themes}) => (
                <details key={label} className="mt-2 border-t p-2">
                  <summary className="cursor-pointer text-sm font-medium">{label} ({themes.length})</summary>
                  <div className="mt-2 grid max-h-64 grid-cols-3 gap-2 overflow-y-auto p-1 sm:grid-cols-4">{themeButtons(themes)}</div>
                </details>
              ))}
            </details>
          </fieldset>
          <fieldset className="space-y-2 rounded-md border p-3">
            <legend className="px-1 text-sm font-semibold">Text background</legend>
            <div className="flex flex-wrap items-center gap-2">
              <label className="flex items-center gap-2 text-sm">Panel color
                <input type="color" value={panelColor} onChange={e => setPanelColor(e.target.value)} />
              </label>
              <Button type="button" variant="outline" size="sm" aria-pressed={panelOpacity === 0} onClick={() => setPanelOpacity(0)}>Transparent</Button>
              <Button type="button" variant="outline" size="sm" aria-pressed={panelOpacity === 100} onClick={() => setPanelOpacity(100)}>Solid</Button>
            </div>
            <label className="flex items-center gap-2 text-sm">Panel opacity
              <input type="range" className="min-w-0 flex-1 accent-primary" min={0} max={100} value={panelOpacity} onChange={e => setPanelOpacity(Number(e.target.value))} />
              <output>{panelOpacity}%</output>
            </label>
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
                {titles.map(item => <option key={item} value={item}>{item ? labels[titles.indexOf(item) - 1] : "None"}</option>)}
              </select>
            </label>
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
                  <label className="flex items-center gap-1">Color <input type="color" value={textColor ?? "#fffaf0"} onChange={e => setTextColor(e.target.value)} /></label>
                  {textColor && <button type="button" className="underline" onClick={() => setTextColor(undefined)}>Use automatic color</button>}
                </div>
              </div>
            </details>
          </>}
          <fieldset className="grid grid-cols-2 gap-2 rounded-md border p-3">
            <legend className="px-1 text-sm font-semibold">Names (optional)</legend>
            <label className="text-sm font-semibold">To
              <Input className="mt-1" value={recipientName} maxLength={72} onChange={e => setRecipientName(e.target.value)} placeholder="Recipient name" />
            </label>
            <label className="text-sm font-semibold">From
              <Input className="mt-1" value={senderName} maxLength={72} onChange={e => setSenderName(e.target.value)} placeholder="Your name" />
            </label>
            <label className="text-sm">To position
              <select className="mt-1 w-full rounded border bg-background p-2" value={recipientPosition} onChange={e => { setRecipientPosition(e.target.value as NamePosition); setLayoutPositions(current => ({ ...current, recipient: undefined })); }}>
                {NAME_POSITIONS.map(([value, label]) => <option key={value} value={value}>{label}</option>)}
              </select>
            </label>
            <label className="text-sm">From position
              <select className="mt-1 w-full rounded border bg-background p-2" value={senderPosition} onChange={e => { setSenderPosition(e.target.value as NamePosition); setLayoutPositions(current => ({ ...current, sender: undefined })); }}>
                {NAME_POSITIONS.map(([value, label]) => <option key={value} value={value}>{label}</option>)}
              </select>
            </label>
          </fieldset>
          <div className="flex flex-wrap justify-end gap-2">
            <Button variant="outline" onClick={async () => {
              try {
                await navigator.clipboard.writeText(CARD_WEBSITE_URL);
                toast({ title: "Website link copied", description: "Paste it in the message with your card." });
              } catch {
                toast({ title: "Could not copy the website link", description: CARD_WEBSITE_URL });
              }
            }}>
              <Link2 className="mr-1 size-4" />Copy website link
            </Button>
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
