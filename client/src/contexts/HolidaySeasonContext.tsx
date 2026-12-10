import { createContext, useContext, useEffect, useState, type ReactNode } from "react";
import { getHolidayStage, type HolidayStage } from "@/lib/holiday-season";

const pauseKey = "365-holiday-effects-paused";
const reducedMotionQuery = "(prefers-reduced-motion: reduce)";

interface HolidaySeason {
  date: Date;
  stage: HolidayStage;
  paused: boolean;
  reducedMotion: boolean;
  togglePause: () => void;
}

const HolidaySeasonContext = createContext<HolidaySeason | null>(null);

export function useHolidaySeason(): HolidaySeason {
  const season = useContext(HolidaySeasonContext);
  if (!season) throw new Error("HolidaySeasonProvider is required");
  return season;
}

export function HolidaySeasonProvider({ children, previewDate }: { children: ReactNode; previewDate?: Date }) {
  const [today, setToday] = useState(() => new Date());
  const [paused, setPaused] = useState(() => {
    try { return window.localStorage.getItem(pauseKey) === "true"; } catch { return false; }
  });
  const [reducedMotion, setReducedMotion] = useState(() => window.matchMedia(reducedMotionQuery).matches);

  useEffect(() => {
    if (previewDate) return;
    let timer: number;
    function update() {
      window.clearTimeout(timer);
      const now = new Date();
      setToday(now);
      // Houston midnight always falls on an exact UTC minute, including seasonal clock changes.
      timer = window.setTimeout(update, 60_000 - now.getTime() % 60_000);
    }
    function onVisibility() {
      if (document.visibilityState === "visible") update();
    }
    update();
    window.addEventListener("focus", update);
    document.addEventListener("visibilitychange", onVisibility);
    return () => {
      window.clearTimeout(timer);
      window.removeEventListener("focus", update);
      document.removeEventListener("visibilitychange", onVisibility);
    };
  }, [previewDate]);

  useEffect(() => {
    const media = window.matchMedia(reducedMotionQuery);
    const update = () => setReducedMotion(media.matches);
    media.addEventListener("change", update);
    update();
    return () => media.removeEventListener("change", update);
  }, []);

  function togglePause() {
    const next = !paused;
    setPaused(next);
    try { window.localStorage.setItem(pauseKey, String(next)); } catch {}
  }

  const date = previewDate ?? today;
  return <HolidaySeasonContext.Provider value={{ date, stage: getHolidayStage(date), paused, reducedMotion, togglePause }}>
    {children}
  </HolidaySeasonContext.Provider>;
}
