import { useEffect, useState } from "react";

const seasonClock = new Intl.DateTimeFormat("en-US", {
  timeZone: "America/Chicago",
  month: "numeric",
  day: "numeric",
});

export function isChristmasBackgroundSeason(now = new Date()) {
  const [month, day] = seasonClock.format(now).split("/").map(Number);
  return month === 12 || (month === 1 && day <= 14);
}

export function useChristmasBackground() {
  const [active, setActive] = useState(() => isChristmasBackgroundSeason());
  useEffect(() => {
    const update = () => setActive(isChristmasBackgroundSeason());
    const timer = window.setInterval(update, 60_000);
    window.addEventListener("focus", update);
    return () => {
      window.clearInterval(timer);
      window.removeEventListener("focus", update);
    };
  }, []);
  return active ? "christmas-reading-background" : "";
}
