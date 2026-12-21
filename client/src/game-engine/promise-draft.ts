import { DEFAULT_AFFIRMATIONS, DEFAULT_SESSION_SIZE, type ClaimedItem } from "./GameTypes";
import { promiseKey, TAP_THE_PROMISE_DATA } from "@shared/promise-marks";

const draftKey = "tap-promise:sign-in";
export interface PromiseDraft {
  claimed: ClaimedItem[];
  selected: string[];
}

// Carry only the completed round through the app's usual email verification flow.
export function rememberRound(round: PromiseDraft) {
  sessionStorage.setItem(draftKey, JSON.stringify({...round, expires: Date.now() + 3600000}));
}
export function clearRound() {
  try { sessionStorage.removeItem(draftKey); } catch {}
}
export function resumeRound(): PromiseDraft | undefined {
  try {
    const draft = JSON.parse(sessionStorage.getItem(draftKey) || "null");
    if (!draft || !(draft.expires > Date.now()) || !Array.isArray(draft.claimed) ||
      draft.claimed.length > DEFAULT_SESSION_SIZE || !Array.isArray(draft.selected)) return;
    const claimed: ClaimedItem[] = [];
    for (const item of draft.claimed) {
      const source = TAP_THE_PROMISE_DATA.find(p => p.ref === item.ref && p.text === item.text);
      if (!source || !DEFAULT_AFFIRMATIONS.includes(item.affirmation)) return;
      claimed.push({...source, affirmation: item.affirmation});
    }
    const selected = Array.from(new Set(claimed.map(p => promiseKey(p.ref))))
      .filter(key => draft.selected.includes(key));
    if (selected.length) return {claimed, selected};
  } catch { /* Storage unavailable or expired. Start a normal round. */ }
}
