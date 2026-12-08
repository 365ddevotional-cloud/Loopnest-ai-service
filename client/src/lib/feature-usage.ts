import type { FeatureUsageEvent } from "@shared/feature-usage";

export function getAudienceBrowserId() {
  const saved = localStorage.getItem("audience-browser-id");
  if (saved) return saved;
  const id = crypto.randomUUID();
  localStorage.setItem("audience-browser-id", id);
  return id;
}

export function trackFeatureUsage(event: FeatureUsageEvent, language = "") {
  try {
    void fetch("/api/analytics/feature", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ event, language, browserId: getAudienceBrowserId() }),
      keepalive: true,
    }).catch(() => {});
  } catch { /* Tracking must never interrupt navigation or playback. */ }
}

export function trackContinueReading(href: string) {
  trackFeatureUsage("continue_reading_click");
  try {
    sessionStorage.setItem("continue-reading-arrival", JSON.stringify({ href, expires: Date.now() + 30000 }));
  } catch {}
}

export function trackFeatureArrival(location: string) {
  if (location === "/reading-plans/learning-to-pray") trackFeatureUsage("prayer_plan_visit");
  if (location === "/") return;
  try {
    const pending = JSON.parse(sessionStorage.getItem("continue-reading-arrival") ?? "null");
    sessionStorage.removeItem("continue-reading-arrival");
    if (pending?.href === location && pending.expires >= Date.now()) trackFeatureUsage("continue_reading_arrival");
  } catch {}
}
