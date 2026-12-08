import { getContinueReading } from "@/lib/continue-reading";
import { useTodayDevotional } from "@/hooks/use-devotionals";
import { DevotionalCard } from "@/components/DevotionalCard";
import { DailyBibleVerse } from "@/components/DailyBibleVerse";
import { SongOfTheWeek, SongMiniCard } from "@/components/SongOfTheWeek";
import { Loader2, BookX, WifiOff, Globe2 } from "lucide-react";
import { GameConsoleIcon } from "@/interactive/GameConsoleIcon";
import { Button } from "@/components/ui/button";
import { Link } from "wouter";
import { motion } from "framer-motion";
import { ShopFeature } from "@/components/ShopFeature";
import { featureTileClass } from "@/components/homeFeatureTile";
import { useChristmasBackground } from "@/hooks/useChristmasBackground";
import { translateAppText as tx } from "@/utils/i18n";
import { BibleCardAnnouncement } from "@/components/BibleCardAnnouncement";
import { useI18n } from "@/hooks/useI18n";

export default function Home() {
  useI18n();
  const { className: christmasBackground, style: christmasStyle } = useChristmasBackground();
  const { data: devotional, isLoading, error } = useTodayDevotional();
  const continuation = getContinueReading();

  if (isLoading) {
    return (
      <div className="min-h-[80vh] flex items-center justify-center">
        <Loader2 className="w-12 h-12 animate-spin text-primary" />
      </div>
    );
  }

  if (error) {
    const isOfflineNoData = error instanceof Error && error.message === "offline_no_data";

    if (isOfflineNoData) {
      return (
        <div className="min-h-[60vh] flex flex-col items-center justify-center text-center p-8">
          <div className="bg-muted p-4 rounded-full mb-4">
            <WifiOff className="w-8 h-8 text-muted-foreground" />
          </div>
          <h2 className="text-2xl font-bold text-foreground mb-2" data-testid="text-offline-heading">You Are Offline</h2>
          <p className="text-muted-foreground mb-6" data-testid="text-offline-message">
            Content will be available after first online visit.
          </p>
        </div>
      );
    }

    return (
      <div className="min-h-[60vh] flex flex-col items-center justify-center text-center p-8">
        <div className="bg-destructive/10 p-4 rounded-full mb-4">
          <BookX className="w-8 h-8 text-destructive" />
        </div>
        <h2 className="text-2xl font-bold text-foreground mb-2">Unable to Load</h2>
        <p className="text-muted-foreground mb-6">Something went wrong while loading today's message.</p>
        <Button onClick={() => window.location.reload()} data-testid="button-retry">Try Again</Button>
      </div>
    );
  }

  if (!devotional) {
    return (
      <div className="min-h-[70vh] flex flex-col items-center justify-center text-center p-8 max-w-lg mx-auto">
        <div className="bg-primary/10 p-6 rounded-full mb-6">
          <BookX className="w-12 h-12 text-primary/60" />
        </div>
        <h1 className="font-serif text-3xl font-bold text-foreground mb-4">No Devotional for Today</h1>
        <p className="text-muted-foreground mb-8 text-lg">
          Today's message hasn't been published yet. You can explore our archive for past messages of faith and encouragement.
        </p>
        <Link href="/archive">
          <Button size="lg" className="shadow-lg shadow-primary/20">
            Browse Archive
          </Button>
        </Link>
      </div>
    );
  }

  return (
    <div className={`pb-12 space-y-3 sm:space-y-4 ${christmasBackground}`} style={christmasStyle}>
      <div className="grid grid-cols-3 divide-x overflow-hidden rounded-xl border border-border/70" data-testid="home-feature-strip">
        <SongMiniCard compact />
        <ShopFeature compact />
        <Link href="/today/translation" className={`${featureTileClass} flex-col gap-0.5 text-center`}>
            <Globe2 className="h-4 w-4 text-primary" aria-hidden="true" />
            <span>{tx("Try a translation")}</span>
            <span className="text-[10px] font-bold leading-tight sm:text-xs">Read in your language.</span>
        </Link>
      </div>
      <BibleCardAnnouncement seasonal={!!christmasBackground} />
      <div className="flex flex-wrap items-center gap-x-4 gap-y-1 text-sm">
        {continuation && <Link href={continuation.href} className="py-2 font-semibold text-primary underline" data-testid="continue-reading">
          Continue Reading · {continuation.label}
        </Link>}
        <Link href="/reading-plans/learning-to-pray" className="py-2 font-semibold text-primary underline">
          Learning to Pray · 7-day plan
        </Link>
      </div>
      <div className="grid grid-cols-2 items-start gap-2" data-testid="home-compact-tools">
      <details className="rounded-lg border border-primary/20 bg-primary/5 px-3 py-2.5 text-xs" data-testid="home-quick-help">
        <summary className="cursor-pointer font-semibold text-foreground">New here? Quick guide</summary>
        <p className="mt-2 text-muted-foreground">Scroll to the daily message for Scripture, reflection, prayer points, and declarations. Use the menu for the Bible, past devotionals, prayer requests, and music.</p>
        <Link href="/how-to-use" className="mt-2 inline-block font-medium underline text-primary">See all tips and replay the tour</Link>
      </details>
      <motion.div
        initial={{ opacity: 0, y: 12 }}
        animate={{ opacity: 1, y: 0 }}
        transition={{ duration: 0.3, ease: "easeOut" }}
      >
        <Link href="/interactive/tap-the-promise">
          <div
            className="group cursor-pointer rounded-lg border border-border/60 bg-card px-3 py-2.5 shadow-sm hover:shadow-md transition-all duration-200 flex items-center gap-2"
            data-testid="link-tap-the-promise"
          >
            <div className="flex-shrink-0 flex items-center justify-center">
              <GameConsoleIcon size={16} />
            </div>
            <div className="flex-1 min-w-0">
              <span className="text-xs font-semibold text-foreground group-hover:text-primary transition-colors">
                Tap The Promise
              </span>
              <span className="sr-only">Interactive Faith Game</span>
            </div>
          </div>
        </Link>
      </motion.div>
      </div>
      <motion.div 
        initial={{ opacity: 0, y: 20 }}
        animate={{ opacity: 1, y: 0 }}
        transition={{ duration: 0.4, ease: "easeOut", delay: 0.05 }}
      >
        <DailyBibleVerse />
      </motion.div>
      <motion.div 
        initial={{ opacity: 0, y: 20 }}
        animate={{ opacity: 1, y: 0 }}
        transition={{ duration: 0.5, ease: "easeOut", delay: 0.15 }}
      >
        <DevotionalCard devotional={devotional} today hideLanguageNotice headerClassName={christmasBackground} />
      </motion.div>
      <motion.div
        initial={{ opacity: 0, y: 20 }}
        animate={{ opacity: 1, y: 0 }}
        transition={{ duration: 0.5, ease: "easeOut", delay: 0.25 }}
      >
        <SongOfTheWeek />
      </motion.div>
    </div>
  );
}
