import { trackContinueReading, trackFeatureUsage } from "@/lib/feature-usage";
import { getContinueReading } from "@/lib/continue-reading";
import { useTodayDevotional } from "@/hooks/use-devotionals";
import { DevotionalCard } from "@/components/DevotionalCard";
import { DailyBibleVerse } from "@/components/DailyBibleVerse";
import { SongOfTheWeek, SongMiniCard } from "@/components/SongOfTheWeek";
import { useState } from "react";
import { Loader2, BookX, WifiOff, Globe2, Bell, BookOpen, Mail, Heart } from "lucide-react";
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
import { getNewYearGreeting } from "@/lib/new-year-greetings";

const readingTypography = [
  "[&_.text-xs]:text-[0.9375rem] [&_.text-sm]:text-[1.0625rem]",
  "[&_.font-normal]:font-medium [&_.font-medium]:font-semibold",
  "[&_:where(p,li,button,summary)]:font-semibold",
  "[&_.prose_:where(p,li)]:text-[1.125em]",
  "[&_.grid:has(>button[data-testid=button-lyrics])]:max-sm:grid-cols-2",
].join(" ");

const shortcutTile = "flex min-h-16 min-w-0 flex-col items-center justify-center gap-1 break-words px-1.5 py-2 text-center text-[0.875rem] font-semibold leading-tight focus-visible:z-10 focus-visible:outline focus-visible:outline-2 focus-visible:-outline-offset-2 focus-visible:outline-current sm:px-3 sm:text-base";

export default function Home() {
  const [quickGuideOpen, setQuickGuideOpen] = useState(false);
  const {lang} = useI18n();
  const newYearGreeting = getNewYearGreeting(lang);
  const { className: christmasBackground, style: christmasStyle } = useChristmasBackground();
  const christmas = Boolean(christmasBackground);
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
    <div className={`pb-12 space-y-3 sm:space-y-4 text-lg font-medium ${readingTypography} ${christmasBackground}`} style={christmasStyle}>
      <div className="grid grid-cols-3 divide-x overflow-hidden rounded-xl border border-border/70" data-testid="home-feature-strip">
        <SongMiniCard compact />
        <ShopFeature compact christmas={christmas} />
        <Link href="/today/translation" onClick={() => trackFeatureUsage("language_open")} className={`${featureTileClass} flex-col gap-0.5 text-center`}>
            <Globe2 className="h-4 w-4 text-primary" aria-hidden="true" />
            <span>{lang === "pt" ? "Escolha o idioma" : tx("Try a translation")}</span>
            <span className="text-xs font-bold leading-tight sm:text-sm">{lang === "pt" ? "Leia no seu idioma." : "Read in your language."}</span>
        </Link>
      </div>
      <div className="grid grid-cols-3 divide-x divide-border overflow-hidden rounded-xl border border-border/70" data-testid="home-compact-tools">
        <button
          type="button"
          className={`${shortcutTile} ${christmas ? "bg-[#a51f32] text-white hover:bg-[#8f1928]" : "bg-primary/5 text-primary hover:bg-primary/10"}`}
          data-testid="home-quick-help"
          aria-expanded={quickGuideOpen}
          aria-controls="home-quick-guide-panel"
          onClick={() => setQuickGuideOpen(open => !open)}
        >
          <BookOpen className="size-4 shrink-0" aria-hidden="true" />
          <span>New here? Quick guide</span>
        </button>
        <BibleCardAnnouncement seasonal={christmas} compactClassName={shortcutTile} />
        <Link href="/interactive/tap-the-promise"
          className={`${shortcutTile} ${christmas ? "bg-[#17603d] text-white hover:bg-[#134e33]" : "bg-card text-foreground hover:bg-muted"}`}
          data-testid="link-tap-the-promise">
          <span aria-hidden="true"><GameConsoleIcon size={16} /></span>
          <span>Tap the Promise</span>
        </Link>
      </div>
      <a href={newYearGreeting.url} dir={newYearGreeting.dir} data-testid="home-free-new-year-card" className="flex items-center gap-3 rounded-xl border border-amber-500/50 bg-amber-50 px-4 py-3 text-[#6b1427] shadow-sm hover:bg-amber-100 focus-visible:ring-2 focus-visible:ring-amber-600">
        <img src={newYearGreeting.image} alt="" className="h-16 w-11 shrink-0 rounded object-cover" loading="lazy" />
        <span className="min-w-0 flex-1"><span className="block text-sm font-bold">{newYearGreeting.title}</span><span className="block text-xs">{newYearGreeting.cta}</span></span>
        <span aria-hidden="true">→</span>
      </a>
      <div id="home-quick-guide-panel" hidden={!quickGuideOpen} className="rounded-lg border border-border/70 bg-card px-3 py-2 text-sm">
        <p>Scroll to the daily message for Scripture, reflection, prayer points, and declarations. Use the menu for the Bible, past devotionals, prayer requests, and music.</p>
        <Link href="/how-to-use" className="mt-2 inline-block font-medium text-primary underline">See all tips and replay the tour</Link>
      </div>
      <div className="grid grid-cols-2 gap-2 sm:gap-3" data-testid="home-community-links">
        <Link href="/daily-email" className="flex min-w-0 items-center gap-2 rounded-lg border bg-card p-3 text-sm font-semibold text-foreground hover:bg-muted"><Mail className="size-5 shrink-0 text-primary" aria-hidden="true"/><span>Daily devotional by email</span></Link>
        <Link href="/childrens-corner" className="flex min-w-0 items-center gap-2 rounded-lg border bg-card p-3 text-sm font-semibold text-foreground hover:bg-muted"><Heart className="size-5 shrink-0 text-primary" aria-hidden="true"/><span>Children’s Daily Devotional</span></Link>
      </div>
      <div className="grid grid-cols-2 gap-2 sm:gap-4" data-testid="home-reading-links">
        {continuation && <Link href={continuation.href} onClick={() => trackContinueReading(continuation.href)} className="flex min-w-0 items-start gap-1.5 rounded py-1 text-[0.875rem] font-semibold leading-tight text-primary underline focus-visible:outline focus-visible:outline-2 focus-visible:outline-primary sm:text-base" data-testid="continue-reading">
          {christmas && <Bell aria-hidden="true" className="size-4 shrink-0 fill-[#17603d] text-[#17603d] dark:fill-[#79d7a1] dark:text-[#79d7a1]" />}
          <span className="min-w-0 break-words">Continue Reading · {continuation.label}</span>
        </Link>}
        <Link href="/reading-plans/learning-to-pray" onClick={() => trackFeatureUsage("prayer_plan_click")} className="flex min-w-0 items-start gap-1.5 rounded py-1 text-[0.875rem] font-semibold leading-tight text-primary underline focus-visible:outline focus-visible:outline-2 focus-visible:outline-primary sm:text-base">
          {christmas && <span aria-hidden="true" className="relative h-4 w-5 shrink-0">
            <span className="absolute bottom-0 left-0 size-3 rounded-full bg-[#b4233b] before:absolute before:-top-0.5 before:left-1 before:h-1 before:w-1 before:rounded-sm before:bg-[#9b651c] after:absolute after:left-0.5 after:top-0.5 after:size-1 after:rounded-full after:bg-white/60" />
            <span className="absolute right-0 top-0.5 size-2.5 rounded-full bg-[#d23a4e] before:absolute before:-top-0.5 before:left-[3px] before:h-1 before:w-1 before:rounded-sm before:bg-[#9b651c] after:absolute after:left-0.5 after:top-0.5 after:size-0.5 after:rounded-full after:bg-white/60" />
          </span>}
          <span className="min-w-0 break-words">Learning to Pray · 7-day plan</span>
        </Link>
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
