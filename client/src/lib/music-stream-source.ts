import type Hls from "hls.js";

type HlsConstructor = typeof Hls;
export type MusicSource = { kind: "direct"; url: string } | { kind: "hls"; url: string; Hls: HlsConstructor };
type HlsLoader = () => Promise<HlsConstructor>;

let pendingHls: Promise<HlsConstructor> | undefined;
function loadHls(): Promise<HlsConstructor> {
  // Safari/iOS and regular MP3 playback never need to download this engine.
  return pendingHls ??= import("hls.js").then(module => module.default).catch(error => {
    pendingHls = undefined;
    throw error;
  });
}

export function selectMusicSource(
  songId: number,
  full: boolean,
  nativeHls: boolean,
  loader: HlsLoader = loadHls,
): MusicSource | Promise<MusicSource> {
  const fallback: MusicSource = { kind: "direct", url: `/api/songs/${songId}/audio` };
  if (!full) return fallback;
  const stream = `/api/songs/${songId}/listen/index.m3u8`;
  if (nativeHls) return { kind: "direct", url: stream };
  return loader().then(Hls => Hls.isSupported()
    ? { kind: "hls", url: stream, Hls } : fallback);
}

/** Ignore a superseded load rather than attaching its media to a new track. */
export function onCurrentMusicSource(
  source: MusicSource | Promise<MusicSource>,
  isCurrent: () => boolean,
  ready: (source: MusicSource) => void,
  failed: (error: unknown) => void,
): void {
  const apply = (resolved: MusicSource) => { if (isCurrent()) ready(resolved); };
  const reject = (error: unknown) => { if (isCurrent()) failed(error); };
  // Keep direct playback synchronous, inside the original tap.
  if (source instanceof Promise) void source.then(apply).catch(reject);
  else apply(source);
}
