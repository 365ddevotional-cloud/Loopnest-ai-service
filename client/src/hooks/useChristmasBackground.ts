import { useEffect, useState, type CSSProperties } from "react";

const seasonClock = new Intl.DateTimeFormat("en-US", {
  timeZone: "America/Chicago",
  year: "numeric",
  month: "numeric",
  day: "numeric",
});

export function getChristmasBackground(now = new Date()) {
  const [month, day, year] = seasonClock.format(now).split("/").map(Number);
  if (month !== 12 && (month !== 1 || day > 14)) return null;

  const seasonYear = month === 1 ? year - 1 : year;
  const seasonDay = month === 12 ? day - 1 : 30 + day;
  const week = Math.floor(seasonDay / 7);
  let seed = seasonYear;
  let previousLast = -1;
  let selected = 0;

  // Replay the season's shuffle so both pages agree even after reopening the app.
  for (let block = 0; block <= week; block++) {
    const order = [0, 1, 2, 3, 4, 5, 6];
    for (let index = order.length - 1; index > 0; index--) {
      seed = (Math.imul(seed, 1664525) + 1013904223) >>> 0;
      const swap = Math.floor((seed / 2 ** 32) * (index + 1));
      [order[index], order[swap]] = [order[swap], order[index]];
    }
    if (order[0] === previousLast) [order[0], order[1]] = [order[1], order[0]];
    previousLast = order[6];
    selected = order[seasonDay % 7];
  }

  return selected === 0 ? "christmas-reading.webp" : `christmas-reading-${selected}.webp`;
}

export function useChristmasBackground() {
  const [image, setImage] = useState(() => getChristmasBackground());
  useEffect(() => {
    const update = () => setImage(getChristmasBackground());
    const timer = window.setInterval(update, 60_000);
    window.addEventListener("focus", update);
    return () => {
      window.clearInterval(timer);
      window.removeEventListener("focus", update);
    };
  }, []);
  return {
    className: image ? "christmas-reading-background" : "",
    style: image ? { "--christmas-reading-image": `url("/branding/${image}")` } as CSSProperties : undefined,
  };
}
