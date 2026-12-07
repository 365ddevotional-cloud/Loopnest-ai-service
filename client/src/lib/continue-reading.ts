const key = "continue-reading";

type ReadingDestination =
  | { kind: "bible"; label: string }
  | { kind: "school"; id: number; label: string };

export function rememberReading(destination: ReadingDestination) {
  try {
    localStorage.setItem(key, JSON.stringify(destination));
  } catch {}
}

export function getContinueReading(): { href: string; label: string } | null {
  try {
    const saved = JSON.parse(localStorage.getItem(key) ?? "null");
    if (!saved || typeof saved.label !== "string" || !saved.label.trim()) return null;
    if (saved.kind === "bible") return { href: "/bible", label: saved.label };
    if (saved.kind === "school" && Number.isSafeInteger(saved.id) && saved.id > 0) {
      return { href: `/sunday-school/${saved.id}`, label: saved.label };
    }
  } catch {}
  return null;
}
