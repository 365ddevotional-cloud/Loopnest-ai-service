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
  const wordPicker = useRef<HTMLDivElement>(null);
  const [rangeStart, setRangeStart] = useState(verse.verse);
  const [rangeEnd, setRangeEnd] = useState(verse.verse);
  const [selection, setSelection] = useState<TextRange>();
  const [firstWord, setFirstWord] = useState<TextRange>();
  const [selectionHint, setSelectionHint] = useState("");
  const [manualCopy, setManualCopy] = useState("");
  const [color, setColor] = useState(highlight?.color ?? "#e8a500");
  const [endColor, setEndColor] = useState(highlight?.endColor ?? "#ed6097");
  const [gradient, setGradient] = useState(!!highlight?.endColor);
  const [strength, setStrength] = useState(highlight?.strength ?? 65);
  const style = { color, endColor: gradient ? endColor : undefined, strength };
  const hasWholeBold = bold.some(range => range.start === 0 && range.end === verse.text.length);
  const words = [...verse.text.matchAll(/\S+/g)];
  function selectWord(word: TextRange) {
    if (firstWord) {
      setSelection({ start: Math.min(firstWord.start, word.start), end: Math.max(firstWord.end, word.end) });
      setFirstWord(undefined);
    } else {
      setSelection(word);
      setFirstWord(word);
    }
    setSelectionHint("");
  }

  function withSelection(action: (range: TextRange) => void) {
    if (selection) {
      action(selection);
      return;
    }
    setSelectionHint("Tap a word to select it. Tap another word to select the words between them.");
    wordPicker.current?.focus();
  }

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
        <p id={id + "-selection-help"} className="text-sm text-muted-foreground">
          Tap one word, then tap the last word if you want a phrase.
        </p>
        <div ref={wordPicker} role="group" aria-label="Choose words" aria-describedby={id + "-selection-help"} tabIndex={-1}
          className="flex flex-wrap gap-1 rounded-md border bg-background p-2 text-base focus-visible:outline focus-visible:outline-ring">
          {words.map(word => {
            const start = word.index;
            const end = start + word[0].length;
            const active = !!selection && selection.start <= start && selection.end >= end;
            const isBold = bold.some(range => range.start < end && range.end > start);
            return <button key={start} type="button" aria-pressed={active}
              className={`min-h-8 touch-manipulation rounded px-1.5 py-1 hover:bg-muted aria-pressed:bg-primary aria-pressed:text-primary-foreground ${isBold ? "font-bold" : ""}`}
              onClick={() => selectWord({ start, end })}>{word[0]}</button>;
          })}
        </div>
        {selection && <Button variant="ghost" size="sm" onClick={() => {
          setSelection(undefined);
          setFirstWord(undefined);
          setSelectionHint("");
        }}>Clear selection</Button>}
        {selectionHint && <p role="status" className="text-sm text-primary">{selectionHint}</p>}
        <div className="flex flex-wrap gap-2">
          <Button variant="outline" size="sm" onClick={() => onBold({ start: 0, end: verse.text.length })}>
            {hasWholeBold ? "Unbold whole verse" : "Bold whole verse"}
          </Button>
          <Button variant="outline" size="sm" onClick={() => withSelection(onBold)}>{selection && bold.some(range => range.start <= selection.start && range.end >= selection.end) ? "Unbold selection" : "Bold selection"}</Button>
        </div>
      </section>

      <section className="space-y-2 border-t pt-3" aria-labelledby={id + "-copy"}>
        <h3 id={id + "-copy"} className="font-semibold">Copy to clipboard</h3>
        <div className="flex flex-wrap gap-2">
          <Button variant="outline" size="sm" onClick={() => copy([verse])}>Copy verse</Button>
          <Button variant="outline" size="sm" onClick={() => withSelection(range => {
            void copy([{ ...verse, text: verse.text.slice(range.start, range.end) }]);
          })}>Copy selection</Button>
          <Button variant="outline" size="sm" onClick={() => {
            if (bold.length) {
              void copy([{ ...verse, text: bold.map(range => verse.text.slice(range.start, range.end)).join(" … ") }]);
              return;
            }
            setSelectionHint("Bold the whole verse or selected words first, then tap Copy bold text.");
            wordPicker.current?.focus();
          }}>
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
