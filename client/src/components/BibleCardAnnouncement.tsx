import { useEffect, useState } from "react";
import { ArrowRight, ImagePlus } from "lucide-react";
import { Link, useLocation } from "wouter";
import { Button } from "@/components/ui/button";
import { Dialog, DialogContent, DialogDescription, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import { BIBLE_CARD_EDITOR_PATH, getCardCampaign } from "@/share/cardCampaign";

const seenKey = "bible-card-welcome-v1";

function hasSeenAnnouncement() {
  try { return localStorage.getItem(seenKey) !== null; } catch { return true; }
}

export function BibleCardAnnouncement({ seasonal, compactClassName }: { seasonal: boolean; compactClassName?: string }) {
  const [, navigate] = useLocation();
  const [open, setOpen] = useState(false);
  const [preview, setPreview] = useState<string>();
  const preset = getCardCampaign(seasonal);

  useEffect(() => {
    if (hasSeenAnnouncement()) return;
    let active = true;
    let imageUrl: string | undefined;
    let timer: number;
    let artwork: Promise<Blob | null> | undefined;

    async function show() {
      if (hasSeenAnnouncement()) return;
      const anotherPrompt = '[role="dialog"][data-state="open"], [aria-modal="true"], [data-testid="promise-popup-overlay"], [data-testid="button-close-notification-prompt"]';
      if (document.visibilityState !== "visible" || document.querySelector(anotherPrompt)) {
        timer = window.setTimeout(show, 1500);
        return;
      }
      artwork ??= import("@/share/shareCard").then(module => module.generateGreetingCard(preset)).catch(() => null);
      const blob = await artwork;
      if (!active || hasSeenAnnouncement()) return;
      if (document.visibilityState !== "visible" || document.querySelector(anotherPrompt)) {
        timer = window.setTimeout(show, 1500);
        return;
      }
      try { localStorage.setItem(seenKey, "1"); } catch { return; }
      if (blob) {
        imageUrl = URL.createObjectURL(blob);
        setPreview(imageUrl);
      }
      setOpen(true);
    }

    timer = window.setTimeout(show, 3400);
    return () => {
      active = false;
      window.clearTimeout(timer);
      if (imageUrl) URL.revokeObjectURL(imageUrl);
    };
  }, [preset]);

  return <>
    {compactClassName ? <Link href={BIBLE_CARD_EDITOR_PATH} data-testid="today-bible-card" className={`${compactClassName} bg-card text-primary hover:bg-muted`}>
      <ImagePlus className="size-4 shrink-0" aria-hidden="true" />
      <span>Create a Bible Card</span>
    </Link> : <Link href={BIBLE_CARD_EDITOR_PATH} data-testid="today-bible-card"
      className="group flex items-center gap-3 rounded-xl border border-primary/20 bg-card p-2.5 shadow-sm hover:border-primary/50 focus-visible:ring-2 focus-visible:ring-primary sm:px-4">
      <span className="grid size-9 shrink-0 place-items-center rounded-lg bg-primary/10 text-primary" aria-hidden="true"><ImagePlus className="size-5" /></span>
      <span className="min-w-0 flex-1">
        <span className="block text-sm font-semibold text-foreground">Create a Bible Card</span>
        <span className="block text-xs text-muted-foreground">{seasonal ? "Share a little Christmas encouragement with someone you love." : "Make a verse image or a personal greeting card."}</span>
      </span>
      <ArrowRight className="size-4 shrink-0 text-primary" aria-hidden="true" />
    </Link>}
    <Dialog open={open} onOpenChange={setOpen}>
      <DialogContent className="max-h-[90dvh] max-w-[min(92vw,30rem)] gap-4 overflow-y-auto rounded-2xl p-5 sm:p-6" data-testid="bible-card-welcome">
        <DialogHeader className="gap-1.5 pr-5">
          <DialogTitle className="font-serif text-2xl leading-tight text-primary">
            {seasonal ? "Send someone a Christmas blessing" : "Turn a Bible verse into a card"}
          </DialogTitle>
          <DialogDescription>
            {seasonal ? "Share Scripture with someone you love this Christmas. Add their name, your own photo, or a favorite background." :
              "Choose a background, add a name or family photo, and share a verse with someone who needs encouragement."}
          </DialogDescription>
        </DialogHeader>
        {preview && <figure className="flex justify-center rounded-xl bg-muted/60 p-2">
          <img className="max-h-[42dvh] w-full rounded-lg object-contain" src={preview} alt={`Sample ${seasonal ? "Christmas " : ""}greeting card featuring ${preset.reference}`} />
        </figure>}
        <p className="text-xs text-muted-foreground">Find it anytime on Today under <strong>Create a Bible Card</strong>, or tap Share beside a Bible verse.</p>
        <div className="flex flex-wrap justify-end gap-2">
          <Button type="button" variant="ghost" onClick={() => setOpen(false)}>Maybe later</Button>
          <Button type="button" onClick={() => { setOpen(false); navigate(BIBLE_CARD_EDITOR_PATH); }}>
            Create a card <ArrowRight className="ml-2 size-4" aria-hidden="true" />
          </Button>
        </div>
      </DialogContent>
    </Dialog>
  </>;
}
