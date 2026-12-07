import { useId, useRef, useState } from "react";
import { Button } from "@/components/ui/button";
import { Dialog, DialogContent, DialogDescription, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import { useToast } from "@/hooks/use-toast";
import { formatVerseCopy, highlightAppearance, type HighlightStyle, type TextRange } from "@/lib/bible-markup";
import type { ChapterVerse } from "@/lib/bible-data";

const shades = [
  ["Yellow", "#e8a500"], ["Blue", "#2371d4"], ["Green", "#13854c"], ["Pink", "#cc3e80"],
] as const;

interface Props {
  book: string;
  chapter: number;
  translation: string;
  verse: ChapterVerse;
  verses: ChapterVerse[];
  bold: TextRange[];
  highlight?: HighlightStyle;
  onBold: (range: TextRange) => void;
  onHighlight: (style: HighlightStyle) => void;
  onClose: () => void;
}

export function BibleVerseTools({ book, chapter, translation, verse, verses, bold, highlight, onBold, onHighlight, onClose }: Props) {
  const id = useId();
  const { toast } = useToast();
  const selectionInput = useRef<HTMLTextAreaElement>(null);
  const [rangeStart, setRangeStart] = useState(verse.verse);
  const [rangeEnd, setRangeEnd] = useState(verse.verse);
  const [selection, setSelection] = useState<TextRange>();
  const [manualCopy, setManualCopy] = useState("");
  const [color, setColor] = useState(highlight?.color ?? "#e8a500");
  const [endColor, setEndColor] = useState(highlight?.endColor ?? "#ed6097");
  const [gradient, setGradient] = useState(!!highlight?.endColor);
  const [strength, setStrength] = useState(highlight?.strength ?? 65);
  const style = { color, endColor: gradient ? endColor : undefined, strength };
  const hasWholeBold = bold.some(range => range.start === 0 && range.end === verse.text.length);
  const currentSelection = () => {
    const field = selectionInput.current;
    if (field && field.selectionStart < field.selectionEnd) return { start: field.selectionStart, end: field.selectionEnd };
    return selection;
  };

  async function copy(items: ChapterVerse[]) {
    const text = formatVerseCopy(book, chapter, translation, items);
    if (!text) return;
    setManualCopy("");
    try {
      await navigator.clipboard.writeText(text);
      toast({ title: "Copied to clipboard" });
    } catch {
      setManualCopy(text);
    }
  }

  return <Dialog open onOpenChange={open => { if (!open) onClose(); }}>
    <DialogContent className="max-h-[90dvh] w-[calc(100%_-_1.5rem)] max-w-lg overflow-y-auto sm:rounded-lg">
      <DialogHeader>
        <DialogTitle>Verse tools</DialogTitle>
        <DialogDescription>{book} {chapter}:{verse.verse} ({translation})</DialogDescription>
      </DialogHeader>
      <section className="space-y-2" aria-labelledby={id + "-highlight"}>
        <h3 id={id + "-highlight"} className="font-semibold">Custom highlight</h3>
        <div className="flex flex-wrap gap-2">
          {shades.map(([name, value]) => <button type="button" key={value} aria-label={name}
            aria-pressed={color === value} onClick={() => setColor(value)}
            className="h-9 w-9 rounded-full border border-border aria-pressed:ring-2 aria-pressed:ring-ring aria-pressed:ring-offset-2" style={{ background: value }} />)}
        </div>
        <div className="flex flex-wrap items-center gap-3 text-sm">
          <label className="flex items-center gap-2">Color<input type="color" value={color} onChange={event => setColor(event.target.value)} /></label>
          <label className="flex items-center gap-2"><input type="checkbox" checked={gradient} onChange={event => setGradient(event.target.checked)} /> Gradient</label>
          {gradient && <label className="flex items-center gap-2">End color<input type="color" value={endColor} onChange={event => setEndColor(event.target.value)} /></label>}
        </div>
        <label className="flex items-center gap-3 text-sm">Strength
          <input className="min-w-0 flex-1 accent-primary" type="range" min={10} max={100} value={strength}
            onChange={event => setStrength(Number(event.target.value))} />
          <span>{strength}%</span>
        </label>
        <p className="rounded px-3 py-2 text-sm" style={highlightAppearance(style)}>Highlight preview</p>
        <Button variant="outline" size="sm" onClick={() => onHighlight(style)}>Save highlight</Button>
      </section>

      <section className="space-y-2 border-t pt-3" aria-labelledby={id + "-bold"}>
        <h3 id={id + "-bold"} className="font-semibold">Bold text</h3>
        <label htmlFor={id + "-selection"} className="text-sm text-muted-foreground">Select words here to bold or copy them.</label>
        <textarea id={id + "-selection"} ref={selectionInput} value={verse.text} readOnly rows={3}
          className="block w-full select-text rounded-md border bg-background p-2 text-base"
          onSelect={event => {
            const { selectionStart: start, selectionEnd: end } = event.currentTarget;
            setSelection(start < end ? { start, end } : undefined);
          }} />
        <div className="flex flex-wrap gap-2">
          <Button variant="outline" size="sm" onClick={() => onBold({ start: 0, end: verse.text.length })}>
            {hasWholeBold ? "Unbold whole verse" : "Bold whole verse"}
          </Button>
          <Button variant="outline" size="sm" disabled={!selection} onClick={() => {
            const range = currentSelection();
            if (range) onBold(range);
          }}>{selection && bold.some(range => range.start <= selection.start && range.end >= selection.end) ? "Unbold selection" : "Bold selection"}</Button>
        </div>
      </section>

      <section className="space-y-2 border-t pt-3" aria-labelledby={id + "-copy"}>
        <h3 id={id + "-copy"} className="font-semibold">Copy to clipboard</h3>
        <div className="flex flex-wrap gap-2">
          <Button variant="outline" size="sm" onClick={() => copy([verse])}>Copy verse</Button>
          <Button variant="outline" size="sm" disabled={!selection} onClick={() => {
            const range = currentSelection();
            if (range) void copy([{ ...verse, text: verse.text.slice(range.start, range.end) }]);
          }}>Copy selection</Button>
          <Button variant="outline" size="sm" disabled={!bold.length}
            onClick={() => copy([{ ...verse, text: bold.map(range => verse.text.slice(range.start, range.end)).join(" … ") }])}>
            Copy bold text
          </Button>
        </div>
        <div className="flex flex-wrap items-end gap-2">
          <label className="grid gap-1 text-sm">From verse
            <select className="rounded border bg-background p-2" value={rangeStart} onChange={event => {
              const start = Number(event.target.value);
              setRangeStart(start);
              if (start > rangeEnd) setRangeEnd(start);
            }}>{verses.map(item => <option key={item.verse} value={item.verse}>{item.verse}</option>)}</select>
          </label>
          <label className="grid gap-1 text-sm">To verse
            <select className="rounded border bg-background p-2" value={rangeEnd} onChange={event => setRangeEnd(Number(event.target.value))}>
              {verses.filter(item => item.verse >= rangeStart).map(item => <option key={item.verse} value={item.verse}>{item.verse}</option>)}
            </select>
          </label>
          <Button size="sm" onClick={() => copy(verses.filter(item => item.verse >= rangeStart && item.verse <= rangeEnd))}>Copy range</Button>
        </div>
        {manualCopy && <label className="block text-sm">Select and copy this text
          <textarea className="block w-full select-text rounded border bg-background p-2" value={manualCopy} readOnly onFocus={event => event.currentTarget.select()} />
        </label>}
      </section>
    </DialogContent>
  </Dialog>;
}
