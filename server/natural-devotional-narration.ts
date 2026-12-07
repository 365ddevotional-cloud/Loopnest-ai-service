import { createHash, randomUUID } from "node:crypto";
import type { RecordingStore } from "./devotional-recordings";
import { createGoogleDevotionalNarrator, googleGenerationId, googleVoiceConfig, GoogleNarrationError, reserveGoogleRecording } from "./devotional-google-voice";
import { devotionalRecordingScript, devotionalRecordingSnapshot, naturalNarrationLanguages, type RecordingText } from "../shared/devotional-recording";

const digest = (input: string | Buffer) => createHash("sha256").update(input).digest("hex");

export function startNaturalDevotionalNarration(deps: {
  store: RecordingStore | null;
  today: () => string;
  read: (date: string) => Promise<(RecordingText & { isDeleted?: boolean | null }) | undefined>;
  translate: (reading: RecordingText, lang: string) => Promise<RecordingText & { _translatedTo?: string }>;
}) {
  const config = googleVoiceConfig();
  const store = deps.store;
  if (!config || !store?.generationLedger || process.env.CONTENT_PREPARATION_OWNER_AUTHORIZED !== "true") return;
  const ledger = store.generationLedger;
  const synthesize = createGoogleDevotionalNarrator();
  let busy = false;
  let resumeAt = 0;
  const checked = new Set<string>();

  async function prepare() {
    if (busy || Date.now() < resumeAt) return;
    busy = true;
    try {
      const original = await deps.read(deps.today());
      if (!original || original.isDeleted) return;
      for (const language of naturalNarrationLanguages) {
        const reading = await deps.translate(original, language);
        if (reading._translatedTo !== language) continue;
        const version = digest(devotionalRecordingSnapshot(reading, language));
        const prefix = `devotional-recordings/${reading.id}/${language}/${version}`;
        if (checked.has(prefix)) continue;
        const manifestKey = `${prefix}/manifest.json`;
        if (await store!.read(manifestKey)) {
          checked.add(prefix);
          continue;
        }
        const script = devotionalRecordingScript(reading, language);
        if (!script.trim() || script.length > 6000) {
          checked.add(prefix);
          continue;
        }
        const day = new Date().toISOString().slice(0, 10);
        const claim = await reserveGoogleRecording(ledger, `${googleGenerationId(prefix)}:natural:${day}`, script.length, config!.cap, day);
        if (claim === "claimed") continue;
        if (claim !== "reserved") return;
        try {
          const bytes = await synthesize(script);
          const latest = await deps.read(original.date);
          if (!latest || latest.isDeleted) return;
          const current = await deps.translate(latest, language);
          if (current._translatedTo !== language || digest(devotionalRecordingSnapshot(current, language)) !== version) return;
          if (await store!.read(manifestKey)) return;
          const key = `${prefix}/audio-${randomUUID()}.wav`;
          await store!.saveAudio(key, bytes, "wav");
          await store!.saveManifest(manifestKey, {
            key, audioHash: digest(bytes), bytes: bytes.length, format: "wav", published: true,
            provider: "google-sola", reviewMethod: "owner-authorized-automated-review",
          });
          checked.add(prefix);
          console.info("[Natural devotional narration] Published", reading.id, language);
        } catch (error) {
          if (error instanceof GoogleNarrationError && error.detail === "429") {
            const reset = new Date();
            reset.setUTCHours(9, 0, 0, 0);
            if (reset.getTime() <= Date.now()) reset.setUTCDate(reset.getUTCDate() + 1);
            resumeAt = reset.getTime();
          } else {
            checked.add(prefix);
          }
          console.warn("[Natural devotional narration] Pending", reading.id, language,
            error instanceof GoogleNarrationError ? `${error.reason}:${error.detail}` : "storage-or-generation");
        }
        break;
      }
    } catch {
      console.warn("[Natural devotional narration] Could not check today's edition.");
    } finally {
      busy = false;
    }
  }

  const timer = setInterval(() => void prepare(), 75_000);
  timer.unref();
  void prepare();
}
