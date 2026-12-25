import { createHash, randomUUID } from "node:crypto";
import { createPreparationTranslator, preparationPrefix, preparationSourceHash, type ArtifactStore, type Language } from "./content-preparation";
import type { RecordingStore } from "./devotional-recordings";
import { createGoogleDevotionalNarrator, googleGenerationId, googleVoiceConfig, GoogleNarrationError, reserveGoogleRecording } from "./devotional-google-voice";
import { devotionalRecordingScript, devotionalRecordingSnapshot, scheduledNarrationLanguages, type RecordingText } from "../shared/devotional-recording";

const digest = (input: string | Buffer) => createHash("sha256").update(input).digest("hex");

export function startNaturalDevotionalNarration(deps: {
  store: RecordingStore | null;
  translations: ArtifactStore | null;
  onTranslationReady: (source: RecordingText, language: Language) => void;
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
  const textFailures = new Map<string, number>();
  const prepareTranslation = createPreparationTranslator(process.env, fetch, deps.translations, {preserveUnverifiedScripture:true});

  async function prepare() {
    if (busy || Date.now() < resumeAt) return;
    busy = true;
    try {
      const original = await deps.read(deps.today());
      if (!original || original.isDeleted) return;
      for (const language of scheduledNarrationLanguages) {
        let reading = await deps.translate(original, language);
        if (language !== "en" && reading._translatedTo !== language) {
          if (!deps.translations || ["hi","he","ar","zh","ko","pt"].includes(language)) continue;
          const hash = preparationSourceHash("devotional", original);
          const prefix = preparationPrefix("devotional", original.id, language as Language, hash);
          const key = `${prefix}/translation.json`;
          if ((textFailures.get(key) ?? 0) >= 3) continue;
          try {
            if (!await deps.translations.read(key)) {
              const prepared = await prepareTranslation("devotional", original, language as Language);
              await deps.translations.write(key, prepared);
              deps.onTranslationReady(original, language as Language);
              console.info("[Natural devotional narration] Text ready", original.id, language);
            }
            // The reader can briefly cache a miss. Use the same saved fields immediately.
            const saved = await deps.translations.read<Awaited<ReturnType<typeof prepareTranslation>>>(key);
            if (!saved || saved.value.sourceHash !== hash ||
                saved.value.translationHash !== digest(JSON.stringify(saved.value.fields))) continue;
            const document = saved.value;
            reading = {...original, ...document.fields, _translatedTo: language,
              ...(document.originalScripture ? {_originalScripture:true} : {}),
              ...(document.scripture ? {scriptureReference:document.scripture.reference} : {})};
          } catch (error) {
            textFailures.set(key, (textFailures.get(key) ?? 0) + 1);
            console.warn("[Natural devotional narration] Text pending", original.id, language,
              error instanceof Error && /^[A-Z_0-9]+$/.test(error.message) ? error.message : "translation-unavailable");
            continue;
          }
        }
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
          if (preparationSourceHash("devotional", latest) !== preparationSourceHash("devotional", original)) return;
          if ((language === "en" || current._translatedTo === language) && digest(devotionalRecordingSnapshot(current, language)) !== version) return;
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

  const timer = setInterval(() => void prepare(), 25_000);
  timer.unref();
  void prepare();
}
