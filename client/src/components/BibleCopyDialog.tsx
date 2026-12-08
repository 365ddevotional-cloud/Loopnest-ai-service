import { useState } from "react";
import { Button } from "@/components/ui/button";
import { Dialog, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import { useToast } from "@/hooks/use-toast";
import { formatVerseCopy } from "@/lib/bible-markup";
import type { ChapterVerse } from "@/lib/bible-data";

type Props = {
  book: string;
  chapter: number;
  translation: string;
  verses: ChapterVerse[];
  verse: number;
  onClose: () => void;
};

export function BibleCopyDialog({ book, chapter, translation, verses, verse, onClose }: Props) {
  const [start, setStart] = useState(verse);
  const [end, setEnd] = useState(verse);
  const [style, setStyle] = useState("regular");
  const [manual, setManual] = useState<string>();
  const [copying, setCopying] = useState(false);
  const { toast } = useToast();
  const text = formatVerseCopy(book, chapter, translation, verses.filter(item => item.verse >= start && item.verse <= end));
  const packed = text.lastIndexOf("\n\n");
  const passage = text.slice(0, packed);
  const reference = text.slice(packed + 2);
  const styleClass = style === "bold" ? "font-bold" : style === "italic" ? "italic" : "";
  const inputClass = "block w-full rounded-md border bg-background px-3 py-2";

  async function copy(whatsApp = false) {
    const marker = style === "bold" ? "*" : "_";
    const plain = whatsApp && style !== "regular"
      ? passage.split("\n").map(line => line ? marker + line + marker : line).join("\n") + "\n\n" + reference
      : text;
    setManual(undefined);
    setCopying(true);
    try {
      if (whatsApp || style === "regular") {
        await navigator.clipboard.writeText(plain);
      } else {
        const formatted = document.createElement(style === "bold" ? "strong" : "em");
        for (const [index, line] of passage.split("\n").entries()) {
          if (index) formatted.append(document.createElement("br"));
          formatted.append(line);
        }
        const citation = document.createElement("p");
        citation.textContent = reference;
        try {
          if (!navigator.clipboard?.write || typeof ClipboardItem === "undefined") throw new Error("Rich clipboard unavailable");
          await navigator.clipboard.write([new ClipboardItem({
            "text/plain": new Blob([text], { type: "text/plain" }),
            "text/html": new Blob([formatted.outerHTML + citation.outerHTML], { type: "text/html" }),
          })]);
        } catch {
          await navigator.clipboard.writeText(text);
          toast({ title: "Copied as plain text", description: "Use Copy for WhatsApp to paste with WhatsApp formatting." });
          return;
        }
      }
      toast({ title: "Copied to clipboard" });
    } catch {
      setManual(plain);
    } finally {
      setCopying(false);
    }
  }

  return (
    <Dialog open onOpenChange={open => { if (!open) onClose(); }}>
      <DialogContent className="max-h-[85dvh] overflow-y-auto sm:max-w-lg">
        <DialogHeader>
          <DialogTitle>Copy Bible verses</DialogTitle>
          <DialogDescription>Choose a verse or range in {book} {chapter} ({translation}).
            Use Copy for WhatsApp to add WhatsApp formatting.</DialogDescription>
        </DialogHeader>
        <div className="grid grid-cols-2 gap-3">
          <label className="space-y-1 text-sm">Start verse
            <select className={inputClass} value={start} onChange={event => {
              const next = Number(event.target.value);
              setStart(next);
              setEnd(Math.max(end, next));
              setManual(undefined);
            }}>
              {verses.map(item => <option key={item.verse} value={item.verse}>{item.verse}</option>)}
            </select>
          </label>
          <label className="space-y-1 text-sm">End verse
            <select className={inputClass} value={end} onChange={event => {
              setEnd(Number(event.target.value));
              setManual(undefined);
            }}>
              {verses.filter(item => item.verse >= start).map(item => <option key={item.verse} value={item.verse}>{item.verse}</option>)}
            </select>
          </label>
        </div>
        <label className="space-y-1 text-sm">Text style
          <select className={inputClass} value={style} onChange={event => { setStyle(event.target.value); setManual(undefined); }}>
            <option value="regular">Regular</option>
            <option value="bold">Bold</option>
            <option value="italic">Italic</option>
          </select>
        </label>
        <div className="max-h-44 overflow-auto rounded-md border p-3" aria-label="Copy preview">
          <p dir="auto" className={`whitespace-pre-wrap font-serif ${styleClass}`}>{passage}</p>
          <p className="mt-2 text-sm text-muted-foreground">{reference}</p>
        </div>
        {manual !== undefined && <label className="text-sm">Clipboard unavailable. Select and copy this text.
          <textarea className={inputClass} value={manual} readOnly onFocus={event => event.currentTarget.select()} />
        </label>}
        <DialogFooter className="gap-2">
          <Button variant="outline" disabled={copying} onClick={() => void copy(true)}>Copy for WhatsApp</Button>
          <Button disabled={copying} onClick={() => void copy()}>Copy to clipboard</Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}
