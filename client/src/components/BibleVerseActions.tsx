import { useState, useCallback } from "react";
import { Star, Highlighter, MessageSquare, Share2, X, Check, Type, Image, CreditCard, Loader2, Volume2, Copy } from "lucide-react";
import { useAudioReader } from "@/hooks/useAudioReader";
import { Button } from "@/components/ui/button";
import {
  Popover,
  PopoverContent,
  PopoverTrigger,
} from "@/components/ui/popover";
import {
  Dialog,
  DialogContent,
  DialogHeader,
  DialogTitle,
  DialogDescription,
} from "@/components/ui/dialog";
import { Textarea } from "@/components/ui/textarea";
import { useToast } from "@/hooks/use-toast";
import type { BibleTranslation } from "@shared/schema";
import {
  type VerseKey,
  type HighlightColor,
  type Bookmark,
  type VerseNote,
  isBookmarked,
  saveBookmark,
  removeBookmark,
  getHighlight,
  saveHighlight,
  removeHighlight,
  getNote,
  saveNote,
  removeNote,
} from "@/lib/bible-storage";
import { getBookById } from "@/lib/bible-data";
import { getChristmasBackground } from "@/hooks/useChristmasBackground";
import { VerseCardDialog } from "@/components/VerseCardDialog";

interface BibleVerseActionsProps {
  bookId: string;
  chapter: number;
  verse: number;
  verseText: string;
  translation: BibleTranslation;
  onHighlightChange?: (color: HighlightColor | null) => void;
  currentHighlight?: HighlightColor | null;
  onVerseTools?: () => void;
}

const HIGHLIGHT_COLORS: { color: HighlightColor; bg: string; label: string }[] = [
  { color: "yellow", bg: "bg-yellow-200 dark:bg-yellow-900/50", label: "Yellow" },
  { color: "blue", bg: "bg-blue-200 dark:bg-blue-900/50", label: "Blue" },
  { color: "green", bg: "bg-green-200 dark:bg-green-900/50", label: "Green" },
  { color: "pink", bg: "bg-pink-200 dark:bg-pink-900/50", label: "Pink" },
];

const SHARE_FORMATS = [
  { id: "text", label: "Share as Text", icon: Type },
  { id: "image", label: "Share as Image", icon: Image },
  { id: "card", label: "Greeting Card", icon: CreditCard },
];

export function BibleVerseActions({
  bookId,
  chapter,
  verse,
  verseText,
  translation,
  onHighlightChange,
  currentHighlight,
  onVerseTools,
}: BibleVerseActionsProps) {
  const { toast } = useToast();
  const audio = useAudioReader();
  const [isBookmarkedState, setIsBookmarkedState] = useState(() => 
    isBookmarked({ bookId, chapter, verse })
  );
  const [highlightOpen, setHighlightOpen] = useState(false);
  const [noteDialogOpen, setNoteDialogOpen] = useState(false);
  const [noteText, setNoteText] = useState("");
  const [hasNote, setHasNote] = useState(() => !!getNote({ bookId, chapter, verse }));

  const book = getBookById(bookId);
  const reference = `${book?.name || bookId} ${chapter}:${verse}`;

  const verseKey: VerseKey = { bookId, chapter, verse };

  const handleToggleBookmark = useCallback(() => {
    if (isBookmarkedState) {
      removeBookmark(verseKey);
      setIsBookmarkedState(false);
      toast({ title: "Bookmark removed", description: reference });
    } else {
      const bookmark: Bookmark = {
        ...verseKey,
        translation,
        text: verseText,
        createdAt: new Date().toISOString(),
      };
      saveBookmark(bookmark);
      setIsBookmarkedState(true);
      toast({ title: "Verse bookmarked", description: reference });
    }
  }, [isBookmarkedState, verseKey, translation, verseText, reference, toast]);

  const handleHighlight = useCallback((color: HighlightColor | null) => {
    if (color === null) {
      removeHighlight(verseKey);
      onHighlightChange?.(null);
    } else {
      saveHighlight({
        ...verseKey,
        color,
        createdAt: new Date().toISOString(),
      });
      onHighlightChange?.(color);
    }
    setHighlightOpen(false);
  }, [verseKey, onHighlightChange]);

  const handleOpenNote = useCallback(() => {
    const existingNote = getNote(verseKey);
    setNoteText(existingNote?.note || "");
    setNoteDialogOpen(true);
  }, [verseKey]);

  const handleSaveNote = useCallback(() => {
    if (noteText.trim()) {
      const note: VerseNote = {
        ...verseKey,
        note: noteText.trim(),
        updatedAt: new Date().toISOString(),
      };
      saveNote(note);
      setHasNote(true);
      toast({ title: "Note saved", description: reference });
    } else {
      removeNote(verseKey);
      setHasNote(false);
    }
    setNoteDialogOpen(false);
  }, [noteText, verseKey, reference, toast]);

  const handleDeleteNote = useCallback(() => {
    removeNote(verseKey);
    setHasNote(false);
    setNoteText("");
    setNoteDialogOpen(false);
    toast({ title: "Note deleted", description: reference });
  }, [verseKey, reference, toast]);

  const [shareOpen, setShareOpen] = useState(false);
  const [cardMode, setCardMode] = useState<"image" | "card" | null>(null);
  const [shareLoading, setShareLoading] = useState<string | null>(null);

  const shareOpts = { verseText, reference, translation };

  const handleShareFormat = useCallback(async (format: string) => {
    setShareLoading(format);
    setShareOpen(false);

    try {
      switch (format) {
        case "text": {
          const { shareAsText } = await import("@/share/shareText");
          const result = await shareAsText(shareOpts);
          if (result.success && result.method === "clipboard") {
            toast({ title: "Copied to clipboard", description: "Verse text copied" });
          }
          break;
        }
        case "image": {
          setShareLoading(null);
          setCardMode("image");
          return;
        }
        case "card": {
          setShareLoading(null);
          setCardMode("card");
          return;
        }
      }
    } catch {
      toast({ title: "Share failed", description: "Something went wrong. Please try again.", variant: "destructive" });
    } finally {
      setShareLoading(null);
    }
  }, [shareOpts, toast]);

  return (
    <>
      <span className="inline-flex items-center gap-0.5 ml-2 opacity-0 group-hover:opacity-100 focus-within:opacity-100 [@media(hover:none)]:opacity-100 transition-opacity">
        <Button
          variant="ghost"
          size="icon"
          className="h-6 w-6"
          onClick={() => audio.play(verseText, `${reference}`)}
          aria-label="Listen to verse"
          data-testid={`button-listen-${verse}`}
        >
          <Volume2 className="h-3.5 w-3.5 text-muted-foreground" />
        </Button>

        <Button
          variant="ghost"
          size="icon"
          className="h-6 w-6"
          onClick={handleToggleBookmark}
          aria-label={isBookmarkedState ? "Remove bookmark" : "Bookmark verse"}
          data-testid={`button-bookmark-${verse}`}
        >
          <Star 
            className={`h-3.5 w-3.5 ${isBookmarkedState ? 'fill-amber-400 text-amber-400' : 'text-muted-foreground'}`} 
          />
        </Button>

        <Popover open={highlightOpen} onOpenChange={setHighlightOpen}>
          <PopoverTrigger asChild>
            <Button
              variant="ghost"
              size="icon"
              className="h-6 w-6"
              aria-label="Highlight verse"
              data-testid={`button-highlight-${verse}`}
            >
              <Highlighter 
                className={`h-3.5 w-3.5 ${currentHighlight ? 'text-primary' : 'text-muted-foreground'}`} 
              />
            </Button>
          </PopoverTrigger>
          <PopoverContent className="w-auto p-2" align="start">
            <div className="flex items-center gap-1">
              {HIGHLIGHT_COLORS.map(({ color, bg, label }) => (
                <button
                  key={color}
                  onClick={() => handleHighlight(color)}
                  className={`w-6 h-6 rounded-full ${bg} border-2 ${
                    currentHighlight === color ? 'border-foreground' : 'border-transparent'
                  } hover:scale-110 transition-transform`}
                  aria-label={`Highlight ${label}`}
                  data-testid={`highlight-color-${color}`}
                />
              ))}
              {currentHighlight && (
                <Button
                  variant="ghost"
                  size="icon"
                  className="h-6 w-6 ml-1"
                  onClick={() => handleHighlight(null)}
                  aria-label="Remove highlight"
                  data-testid="button-remove-highlight"
                >
                  <X className="h-3.5 w-3.5" />
                </Button>
              )}
            </div>
            {onVerseTools && <Button variant="ghost" size="sm" className="mt-1 w-full" onClick={() => {
              setHighlightOpen(false);
              onVerseTools();
            }}>Custom color or gradient</Button>}
          </PopoverContent>
        </Popover>
        {onVerseTools && <Button variant="ghost" size="icon" className="h-6 w-6" aria-label="Copy or format verse"
          data-testid={`button-verse-tools-${verse}`} onClick={onVerseTools}>
          <Copy className="h-3.5 w-3.5 text-muted-foreground" />
        </Button>}

        <Button
          variant="ghost"
          size="icon"
          className="h-6 w-6"
          onClick={handleOpenNote}
          aria-label={hasNote ? "Edit note" : "Add note"}
          data-testid={`button-note-${verse}`}
        >
          <MessageSquare 
            className={`h-3.5 w-3.5 ${hasNote ? 'fill-primary/30 text-primary' : 'text-muted-foreground'}`} 
          />
        </Button>

        <Popover open={shareOpen} onOpenChange={setShareOpen}>
          <PopoverTrigger asChild>
            <Button
              variant="ghost"
              size="icon"
              className="h-6 w-6"
              aria-label="Share verse"
              data-testid={`button-share-${verse}`}
            >
              {shareLoading ? (
                <Loader2 className="h-3.5 w-3.5 animate-spin text-muted-foreground" />
              ) : (
                <Share2 className="h-3.5 w-3.5 text-muted-foreground" />
              )}
            </Button>
          </PopoverTrigger>
          <PopoverContent
            className="w-48 p-1.5 rounded-xl shadow-lg animate-in fade-in-0 zoom-in-95 duration-150"
            align="start"
          >
            <div className="flex flex-col gap-0.5">
              {SHARE_FORMATS.map(({ id, label, icon: Icon }) => (
                <Button
                  key={id}
                  variant="ghost"
                  size="sm"
                  className="justify-start gap-2.5 rounded-lg"
                  onClick={() => handleShareFormat(id)}
                  disabled={!!shareLoading}
                  data-testid={`share-${id}-${verse}`}
                >
                  {shareLoading === id ? (
                    <Loader2 className="h-4 w-4 animate-spin" />
                  ) : (
                    <Icon className="h-4 w-4" />
                  )}
                  <span className="flex-1 text-left">{label}</span>
                  {shareOpen && id !== "text" && getChristmasBackground() && (
                    <span className="rounded bg-primary/10 px-1 text-[10px] font-semibold text-primary">New</span>
                  )}
                </Button>
              ))}
            </div>
          </PopoverContent>
        </Popover>
      </span>

      <Dialog open={noteDialogOpen} onOpenChange={setNoteDialogOpen}>
        <DialogContent className="sm:max-w-md">
          <DialogHeader>
            <DialogTitle className="font-serif">{reference}</DialogTitle>
            <DialogDescription>Add your personal note for this verse.</DialogDescription>
          </DialogHeader>
          <div className="space-y-4">
            <p className="text-sm text-muted-foreground italic">"{verseText}"</p>
            <Textarea
              value={noteText}
              onChange={(e) => setNoteText(e.target.value)}
              placeholder="Write your note here..."
              className="min-h-[120px]"
              data-testid="textarea-verse-note"
            />
            <div className="flex items-center justify-between gap-2">
              {hasNote && (
                <Button
                  variant="destructive"
                  size="sm"
                  onClick={handleDeleteNote}
                  data-testid="button-delete-note"
                >
                  Delete Note
                </Button>
              )}
              <div className="flex items-center gap-2 ml-auto">
                <Button
                  variant="outline"
                  size="sm"
                  onClick={() => setNoteDialogOpen(false)}
                  data-testid="button-cancel-note"
                >
                  Cancel
                </Button>
                <Button
                  size="sm"
                  onClick={handleSaveNote}
                  data-testid="button-save-note"
                >
                  <Check className="h-4 w-4 mr-1" />
                  Save Note
                </Button>
              </div>
            </div>
          </div>
        </DialogContent>
      </Dialog>

      {cardMode && <VerseCardDialog mode={cardMode} {...shareOpts} onClose={() => setCardMode(null)} />}
    </>
  );
}
export function getHighlightClass(color: HighlightColor | null): string {
  if (!color) return "";
  const classes: Record<HighlightColor, string> = {
    yellow: "bg-yellow-100 dark:bg-yellow-900/30",
    blue: "bg-blue-100 dark:bg-blue-900/30",
    green: "bg-green-100 dark:bg-green-900/30",
    pink: "bg-pink-100 dark:bg-pink-900/30",
  };
  return classes[color];
}
