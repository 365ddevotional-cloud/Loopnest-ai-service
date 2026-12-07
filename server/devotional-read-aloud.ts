import { execFile } from "node:child_process";
import { createHash } from "node:crypto";
import type { Express } from "express";
import { devotionalRecordingScript, type RecordingText } from "@shared/devotional-recording";

function renderWave(script: string, language: "en" | "hi"): Promise<Buffer> {
  return new Promise((resolve, reject) => {
    const child = execFile("espeak-ng", ["--stdin", "--stdout", "-b", "1", "-v", language === "en" ? "en-us" : "hi", "-s", "150"],
      { encoding: "buffer", timeout: 25_000, maxBuffer: 28 * 1024 * 1024 }, (error, output) => {
        if (error) return reject(error);
        if (output.length <= 44 || output.toString("ascii", 0, 4) !== "RIFF" ||
            output.toString("ascii", 8, 12) !== "WAVE" || output.toString("ascii", 36, 40) !== "data") {
          return reject(new Error("Invalid devotional narration"));
        }
        // eSpeak's stdout header uses streaming placeholders. Safari needs exact sizes.
        output.writeUInt32LE(output.length - 8, 4);
        output.writeUInt32LE(output.length - 44, 40);
        resolve(output);
      });
    child.stdin?.on("error", reject);
    child.stdin?.end(script);
  });
}

export function registerDevotionalReadAloud(app: Express, deps: {
  today: () => string;
  read: (id: number) => Promise<(RecordingText & { isDeleted?: boolean | null }) | undefined>;
  translate: (source: RecordingText, lang: string) => Promise<RecordingText & { _translatedTo?: string }>;
}) {
  const rendered = new Map<string, Buffer>();
  const pending = new Map<string, Promise<Buffer>>();
  const byteBudget = 48 * 1024 * 1024;
  let cacheBytes = 0;

  app.get("/api/devotional-read-aloud/:id/:language", async (req, res) => {
    const id = Number(req.params.id);
    const language = req.params.language;
    if (!Number.isSafeInteger(id) || id < 1 || (language !== "en" && language !== "hi")) return void res.sendStatus(404);
    res.set("Cache-Control", "no-store");

    try {
      const source = await deps.read(id);
      if (!source || source.isDeleted || source.date > deps.today()) return void res.sendStatus(404);
      const reading = language === "en" ? source : await deps.translate(source, language);
      if (language === "hi" && !("_translatedTo" in reading && reading._translatedTo === language)) return void res.sendStatus(404);
      const script = devotionalRecordingScript(reading, language).trim();
      if (!script || script.length > 15_000) return void res.sendStatus(422);
      const key = createHash("sha256").update(language).update("\0").update(script).digest("hex");
      let bytes = rendered.get(key);
      if (!bytes) {
        let job = pending.get(key);
        if (!job) {
          if (pending.size >= 3) {
            res.set("Retry-After", "2");
            return void res.sendStatus(503);
          }
          job = renderWave(script, language).then(result => {
            for (const [oldKey, oldBytes] of rendered) {
              if (cacheBytes + result.length <= byteBudget) break;
              rendered.delete(oldKey);
              cacheBytes -= oldBytes.length;
            }
            rendered.set(key, result);
            cacheBytes += result.length;
            return result;
          }).finally(() => pending.delete(key));
          pending.set(key, job);
        }
        bytes = await job;
      }
      res.set({ "Content-Type": "audio/wav", "Accept-Ranges": "bytes" });
      const range = req.range(bytes.length);
      if (range === -1) {
        res.set("Content-Range", `bytes */${bytes.length}`);
        return void res.sendStatus(416);
      }
      if (Array.isArray(range) && range.type === "bytes" && range.length === 1) {
        const { start, end } = range[0];
        res.status(206).set("Content-Range", `bytes ${start}-${end}/${bytes.length}`);
        bytes = bytes.subarray(start, end + 1);
      }
      res.set("Content-Length", String(bytes.length));
      res.end(req.method === "HEAD" ? undefined : bytes);
    } catch (error) {
      const code = error && typeof error === "object" && "code" in error ? error.code : undefined;
      console.warn("[Devotional Read Aloud] Could not serve audio", { id, language, code });
      res.sendStatus(503);
    }
  });
}
