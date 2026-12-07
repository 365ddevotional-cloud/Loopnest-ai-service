import { ChristmasInstrumentalLink } from "@/components/ChristmasInstrumentalLink";
import { EnglishLyrics } from "@/components/EnglishLyrics";
import { songLanguageCategories } from "@shared/song-languages";
import MusicPurchasePanel from "@/components/MusicPurchasePanel";
import SpiritToneTimedPreview from "@/components/SpiritToneTimedPreview";
import { heavenTrackSlugs, isPaidMusicSlug } from "@shared/music-products";
import { useState, useEffect, useRef } from "react";
import { useRoute, Link, useLocation } from "wouter";
import { useQuery, useMutation } from "@tanstack/react-query";
import { apiRequest, queryClient } from "@/lib/queryClient";
import {
  Play, Pause, Volume2, VolumeX, Share2,
  Heart, ChevronLeft, Music2, BookOpen, Loader2, ExternalLink,
  Gift, X, AlertCircle, BookMarked, SkipForward, SkipBack, Settings2,
  Copy, Check, Calendar, Send, CheckCircle2, RefreshCw,
} from "lucide-react";
import { SiPaypal, SiCashapp, SiVenmo } from "react-icons/si";
import { Button } from "@/components/ui/button";
import { Dialog, DialogContent, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import { useToast } from "@/hooks/use-toast";
import { useUser } from "@/contexts/UserContext";
import { useMusicPlayer } from "@/contexts/MusicPlayerContext";
import MusicSettings from "@/components/MusicSettings";
import PlaybackModeBar from "@/components/PlaybackModeBar";
import MusicVisualizer from "@/components/MusicVisualizer";
import type { Song } from "@shared/schema";

const LOCAL_FAV_KEY = "spirittone-song-favorites";

function getLocalFavorites(): number[] {
  try { return JSON.parse(localStorage.getItem(LOCAL_FAV_KEY) ?? "[]"); } catch { return []; }
}
function setLocalFavorites(ids: number[]) {
  localStorage.setItem(LOCAL_FAV_KEY, JSON.stringify(ids));
}

function formatTime(sec: number) {
  if (!isFinite(sec)) return "0:00";
  const m = Math.floor(sec / 60);
  const s = Math.floor(sec % 60);
  return `${m}:${s.toString().padStart(2, "0")}`;
}

export default function SongDetail() {
  const [, params] = useRoute("/music/:slug");
  const slug = params?.slug;
  const [, setLocation] = useLocation();
  const { toast } = useToast();
  const { user, emailVerified, getIdToken } = useUser();
  const isSignedIn = !!user && emailVerified;
  const [showLyrics, setShowLyrics] = useState(false);
  const [showMusicSettings, setShowMusicSettings] = useState(false);
  const [videoDuration, setVideoDuration] = useState<{ slug: string; seconds: number }>();
  const [localFav, setLocalFav] = useState(false);

  const { data: song, isLoading, error } = useQuery<Song & { durationSeconds?: number }>({
    queryKey: ["/api/songs/by-slug", slug],
    queryFn: () => fetch(`/api/songs/by-slug/${slug}`).then((r) => r.json()),
    enabled: !!slug,
  });

  useEffect(() => {
    if (song && !isSignedIn) {
      setLocalFav(getLocalFavorites().includes(song.id));
    }
  }, [song?.id, isSignedIn]);

  // DB-backed favorites list (only when signed in)
  const { data: dbFavorites = [] } = useQuery<{ songId: number }[]>({
    queryKey: ["/api/user/library/favorites"],
    queryFn: async () => {
      const token = await getIdToken();
      if (!token) return [];
      const res = await fetch("/api/user/library/favorites", {
        headers: { Authorization: `Bearer ${token}` },
      });
      return res.ok ? res.json() : [];
    },
    enabled: isSignedIn,
  });

  // DB-backed saved list (only when signed in)
  const { data: dbSaved = [] } = useQuery<{ songId: number }[]>({
    queryKey: ["/api/user/library/saved"],
    queryFn: async () => {
      const token = await getIdToken();
      if (!token) return [];
      const res = await fetch("/api/user/library/saved", {
        headers: { Authorization: `Bearer ${token}` },
      });
      return res.ok ? res.json() : [];
    },
    enabled: isSignedIn,
  });

  const isFavorite = isSignedIn
    ? dbFavorites.some((f) => f.songId === song?.id)
    : localFav;

  const isSaved = isSignedIn && dbSaved.some((s) => s.songId === song?.id);

  const favoriteMutation = useMutation({
    mutationFn: async ({ songId, add }: { songId: number; add: boolean }) => {
      const token = await getIdToken();
      if (!token) throw new Error("Not signed in");
      const res = await fetch(add ? "/api/user/library/favorites" : `/api/user/library/favorites/${songId}`, {
        method: add ? "POST" : "DELETE",
        headers: { "Content-Type": "application/json", Authorization: `Bearer ${token}` },
        body: add ? JSON.stringify({ songId }) : undefined,
      });
      if (!res.ok) throw new Error("Failed");
    },
    onSuccess: () => queryClient.invalidateQueries({ queryKey: ["/api/user/library/favorites"] }),
  });

  const saveMutation = useMutation({
    mutationFn: async ({ songId, save }: { songId: number; save: boolean }) => {
      const token = await getIdToken();
      if (!token) throw new Error("Not signed in");
      const res = await fetch(save ? "/api/user/library/saved" : `/api/user/library/saved/${songId}`, {
        method: save ? "POST" : "DELETE",
        headers: { "Content-Type": "application/json", Authorization: `Bearer ${token}` },
        body: save ? JSON.stringify({ songId }) : undefined,
      });
      if (!res.ok) throw new Error("Failed");
    },
    onSuccess: () => queryClient.invalidateQueries({ queryKey: ["/api/user/library/saved"] }),
  });

  const {
    currentSong: playerSong, isPlaying: playerIsPlaying, currentTime, duration, volume,
    isLoading: audioLoading, playSong, togglePlay, seek, setVolume, nextSong, playNext, playPrev,
    activeQueue, queueIndex, audioElement, settings, playbackError,
  } = useMusicPlayer();
  const isCurrentSong = playerSong?.id === song?.id;
  const isPlaying = isCurrentSong && playerIsPlaying;
  const displayTime = isCurrentSong ? currentTime : 0;
  const displayDuration = isCurrentSong ? duration : 0;
  const recordingDuration = song?.durationSeconds ?? (videoDuration?.slug === slug ? videoDuration?.seconds : undefined);
  const displayVolume = isCurrentSong ? volume : 1;
  const displayLoading = isCurrentSong && audioLoading;

  // Platform detection for volume control
  const ua = navigator.userAgent;
  const isIOSDevice = /iPad|iPhone|iPod/.test(ua) && !(window as any).MSStream;
  const isAndroidDevice = /Android/i.test(ua);

  // Remember last non-zero volume for mute/unmute toggle
  const prevVolumeRef = useRef<number>(1);
  const handleMuteToggle = () => {
    if (displayVolume === 0) {
      // Unmute — restore previous volume (at least 0.2 if ref was never set)
      setVolume(prevVolumeRef.current > 0 ? prevVolumeRef.current : 0.7);
    } else {
      prevVolumeRef.current = displayVolume;
      setVolume(0);
    }
  };

  const handlePlayPause = () => {
    if (!song) return;
    if (isCurrentSong) togglePlay();
    else playSong(song);
  };

  const handleShare = async () => {
    const url = window.location.href;
    if (navigator.share) {
      try {
        await navigator.share({ title: song?.title, url });
        return;
      } catch (error) {
        if (error instanceof DOMException && error.name === "AbortError") return;
      }
    }
    try {
      await navigator.clipboard.writeText(url);
      toast({ title: "Link copied!" });
    } catch {
      toast({ title: "Share this song", description: "Copy this page's address from your browser to share the song." });
    }
  };

  const toggleFavorite = async () => {
    if (!song) return;
    if (isSignedIn) {
      const adding = !isFavorite;
      favoriteMutation.mutate({ songId: song.id, add: adding });
      toast({ title: adding ? "Added to favorites" : "Removed from favorites" });
    } else {
      const ids = getLocalFavorites();
      const wasIn = ids.includes(song.id);
      const updated = wasIn ? ids.filter((id) => id !== song.id) : [...ids, song.id];
      setLocalFavorites(updated);
      setLocalFav(!wasIn);
      toast({ title: wasIn ? "Removed from favorites" : "Added to favorites" });
    }
  };

  const toggleSave = async () => {
    if (!song) return;
    if (!isSignedIn) {
      setLocation(`/signin?return=/music/${song.slug}&action=save&songId=${song.id}`);
      return;
    }
    const adding = !isSaved;
    saveMutation.mutate({ songId: song.id, save: adding });
    toast({ title: adding ? "Saved to My Library" : "Removed from library" });
  };

  if (isLoading) {
    return (
      <div className="flex items-center justify-center py-20">
        <Loader2 className="w-8 h-8 animate-spin text-primary" />
      </div>
    );
  }

  if (error || !song) {
    return (
      <div className="max-w-xl mx-auto py-12 text-center space-y-4">
        <Music2 className="w-12 h-12 mx-auto text-muted-foreground" />
        <h2 className="font-serif text-2xl text-foreground">Song Not Found</h2>
        <p className="text-muted-foreground">This song doesn't exist or has been removed.</p>
        <Link href="/music">
          <Button variant="outline">Back to Music Library</Button>
        </Link>
      </div>
    );
  }

  const hasCover = !!song.coverImageUrl;
  const paidRelease = isPaidMusicSlug(song.slug);

  return (
    <div className="max-w-2xl mx-auto space-y-6 pb-12">
      {/* Back link */}
      <Link href="/music">
        <button className="flex items-center gap-1.5 text-sm text-muted-foreground hover:text-foreground transition-colors" data-testid="link-back-to-music">
          <ChevronLeft className="w-4 h-4" />
          All Songs
        </button>
      </Link>

      {/* Hero card */}
      <div
        className="relative rounded-2xl overflow-hidden flex flex-col items-center justify-center text-center"
        style={{
          minHeight: "300px",
          background: hasCover
            ? "#0a0602"
            : "linear-gradient(145deg, #120400 0%, #3b1000 22%, #7c3200 48%, #c07c0a 76%, #d9a818 100%)",
        }}
      >
        {/* Cover image — object-contain so artwork edges are never cropped */}
        {hasCover && (
          <img
            src={song.coverImageUrl!}
            alt={song.title}
            className={`absolute inset-0 w-full h-full ${song.slug === "god-got-me" ? "object-cover object-right" : "object-contain"}`}
            onError={(e) => { (e.target as HTMLImageElement).style.display = "none"; }}
          />
        )}

        {/* Depth overlay */}
        <div
          className="absolute inset-0"
          style={{
            background: hasCover
              ? "linear-gradient(to bottom, rgba(0,0,0,0.12) 0%, rgba(0,0,0,0.72) 100%)"
              : "radial-gradient(ellipse 80% 70% at 50% 45%, rgba(220,165,30,0.14) 0%, rgba(0,0,0,0.48) 100%)",
          }}
        />

        {/* Inset decorative border — placeholder only */}
        {!hasCover && (
          <div
            className="absolute pointer-events-none"
            style={{
              inset: "14px",
              border: "1px solid rgba(205,155,25,0.28)",
              borderRadius: "10px",
            }}
          />
        )}

        {/* Content */}
        <div className="relative z-10 pointer-events-none select-none px-10 py-10 flex flex-col items-center gap-4 w-full">

          {/* Musical note icon — placeholder only */}
          {!hasCover && (
            <svg width="34" height="34" viewBox="0 0 24 24" fill="rgba(210,158,30,0.55)" aria-hidden="true">
              <path d="M9 3v10.55A4 4 0 1 0 11 17V7h4V3H9z"/>
            </svg>
          )}

          {/* Song title */}
          <div
            className="font-serif font-black uppercase"
            style={{
              fontSize: "clamp(1.75rem, 7.5vw, 3.2rem)",
              lineHeight: "1.08",
              letterSpacing: "0.07em",
              color: hasCover ? "#ffffff" : "#f0cc48",
              textShadow: "0 2px 18px rgba(0,0,0,0.95), 0 5px 36px rgba(0,0,0,0.70)",
            }}
          >
            {song.title}
          </div>

          <ChristmasInstrumentalLink slug={song.slug} />
          {/* Divider — placeholder only */}
          {!hasCover && (
            <div
              style={{
                width: "44px",
                height: "2px",
                background: "rgba(205,155,25,0.55)",
                borderRadius: "1px",
                flexShrink: 0,
              }}
            />
          )}

          {/* Label name */}
          {song.labelName && (
            <div
              style={{
                fontSize: "clamp(0.72rem, 2.2vw, 0.88rem)",
                letterSpacing: "0.30em",
                textTransform: "uppercase",
                color: hasCover ? "rgba(255,255,255,0.65)" : "rgba(225,185,85,0.72)",
                textShadow: "0 1px 8px rgba(0,0,0,0.85)",
              }}
            >
              {song.labelName}
            </div>
          )}
        </div>
      </div>

      {!!recordingDuration && (
        <p className="text-sm text-muted-foreground">Duration {formatTime(recordingDuration)}</p>
      )}

      {/* Audio player */}
      {song.audioUrl && (
        <div className="rounded-xl border border-border/40 bg-card p-4 space-y-3" data-testid="section-audio-player">

          {/* Visualizer — shown only when this song is active (Phase 3) */}
          {isCurrentSong && (
            <MusicVisualizer
              audioElement={audioElement}
              isPlaying={isPlaying}
              barCount={16}
              height={48}
              className="mx-auto block"
            />
          )}

          {isCurrentSong && playbackError && <p role="alert" className="text-sm text-destructive">{playbackError}</p>}

          {/* Row 1: Prev · Play/Pause · Scrubber · Next */}
          <div className="flex items-center gap-2.5">
            {/* Skip Prev — always shown when song is active; restarts if at beginning or within 3 s */}
            {isCurrentSong && (
              <button
                onClick={playPrev}
                className="w-8 h-8 rounded-full flex items-center justify-center text-muted-foreground hover:text-primary transition-colors flex-shrink-0"
                data-testid="button-play-prev"
                aria-label="Previous track"
                title={activeQueue.length > 0 && queueIndex > 0 ? "Previous track" : "Restart song"}
              >
                <SkipBack className="w-4 h-4" />
              </button>
            )}

            {/* Play / Pause */}
            <button
              onClick={handlePlayPause}
              className="w-10 h-10 rounded-full bg-primary flex items-center justify-center flex-shrink-0 hover:bg-primary/90 transition-colors"
              data-testid="button-play-song"
              aria-label={isPlaying ? "Pause" : "Play"}
            >
              {displayLoading ? (
                <Loader2 className="w-4 h-4 animate-spin text-white" />
              ) : isPlaying ? (
                <Pause className="w-4 h-4 text-white" />
              ) : (
                <Play className="w-4 h-4 text-white ml-0.5" />
              )}
            </button>

            {/* Scrubber + timestamps */}
            <div className="flex-1 space-y-1 min-w-0">
              <input
                type="range"
                min={0}
                max={displayDuration || 100}
                value={displayTime}
                onChange={(e) => isCurrentSong && seek(Number(e.target.value))}
                onInput={(e) => isCurrentSong && seek(Number((e.target as HTMLInputElement).value))}
                className="w-full h-1.5 accent-primary cursor-pointer"
                style={{ touchAction: "pan-y" }}
                data-testid="input-song-scrubber"
              />
              <div className="flex justify-between text-[10px] text-muted-foreground tabular-nums">
                <span>{formatTime(displayTime)}</span>
                {isCurrentSong && activeQueue.length > 1 && (
                  <span className="text-muted-foreground/50" title={`Track ${queueIndex + 1} of ${activeQueue.length}`}>
                    {queueIndex + 1} / {activeQueue.length}
                  </span>
                )}
                <span>{formatTime(displayDuration)}</span>
              </div>
            </div>

            {/* Skip Next — disabled only at last song when mode won't wrap */}
            {isCurrentSong && (activeQueue.length > 0 || nextSong) && (
              <button
                onClick={playNext}
                disabled={
                  activeQueue.length > 0 &&
                  queueIndex >= activeQueue.length - 1 &&
                  settings.repeatMode !== "all"
                }
                className="w-8 h-8 rounded-full flex items-center justify-center text-muted-foreground hover:text-primary disabled:opacity-30 transition-colors flex-shrink-0"
                data-testid="button-play-next"
                aria-label="Next track"
                title="Next track"
              >
                <SkipForward className="w-4 h-4" />
              </button>
            )}
          </div>

          {/* Row 2: Volume */}
          <div className="flex items-center gap-2 px-0.5">
            {isIOSDevice ? (
              <p className="text-[11px] text-muted-foreground italic">
                Use iPhone volume buttons to adjust volume.
              </p>
            ) : (
              <>
                <button
                  onClick={handleMuteToggle}
                  aria-label={displayVolume === 0 ? "Unmute" : "Mute"}
                  className="text-muted-foreground hover:text-foreground transition-colors flex-shrink-0 p-1 -m-1"
                  data-testid="button-mute-toggle"
                >
                  {displayVolume === 0
                    ? <VolumeX className="w-3.5 h-3.5" />
                    : <Volume2 className="w-3.5 h-3.5" />
                  }
                </button>
                <input
                  type="range"
                  min={0}
                  max={1}
                  step={0.02}
                  value={displayVolume}
                  onInput={(e) => {
                    const v = Number((e.target as HTMLInputElement).value);
                    if (v > 0) prevVolumeRef.current = v;
                    setVolume(v);
                  }}
                  onChange={(e) => {
                    const v = Number(e.target.value);
                    if (v > 0) prevVolumeRef.current = v;
                    setVolume(v);
                  }}
                  aria-label="Volume"
                  aria-valuetext={`${Math.round(displayVolume * 100)}%`}
                  style={{ height: "44px", touchAction: "pan-y", cursor: "pointer" }}
                  className="flex-1 max-w-[120px] accent-primary"
                  data-testid="input-song-volume"
                />
                <span className="text-xs text-muted-foreground/60 tabular-nums w-7 flex-shrink-0">
                  {Math.round(displayVolume * 100)}%
                </span>
                {isAndroidDevice && (
                  <span className="text-xs text-muted-foreground/50 hidden sm:block">
                    Volume buttons also work
                  </span>
                )}
              </>
            )}
          </div>

          {/* Row 3: Playback mode bar + Settings */}
          <div className="flex items-center justify-between px-0.5 pt-1 border-t border-border/20">
            <PlaybackModeBar size="sm" />
            <button
              onClick={() => setShowMusicSettings(true)}
              className="flex items-center gap-1 text-xs text-muted-foreground hover:text-primary transition-colors"
              data-testid="button-open-music-settings"
            >
              <Settings2 className="w-3 h-3" />
              Settings
            </button>
          </div>

          {/* Up next — queue or recommendations */}
          {isCurrentSong && activeQueue.length > 0 && queueIndex < activeQueue.length - 1 && (
            <div className="flex items-center justify-between px-0.5 text-xs text-muted-foreground border-t border-border/20 pt-2">
              <span>Up next: <span className="font-medium text-foreground">{activeQueue[queueIndex + 1]?.title}</span></span>
              <button onClick={playNext} className="text-primary hover:text-primary/80 font-medium flex items-center gap-1 transition-colors">
                <SkipForward className="w-3.5 h-3.5" /> Skip
              </button>
            </div>
          )}
          {isCurrentSong && activeQueue.length === 0 && nextSong && (
            <div className="flex items-center justify-between px-0.5 pt-1 border-t border-border/30">
              <div className="text-xs text-muted-foreground">
                Up next: <span className="font-medium text-foreground">{nextSong.title}</span>
              </div>
              <button
                onClick={playNext}
                className="flex items-center gap-1 text-xs text-primary hover:text-primary/80 font-medium transition-colors"
                data-testid="button-play-next-rec"
              >
                <SkipForward className="w-3.5 h-3.5" />
                Play
              </button>
            </div>
          )}
        </div>
      )}

      <MusicSettings open={showMusicSettings} onClose={() => setShowMusicSettings(false)} />

      {/* Watch uploaded lyric videos independently of paid download availability. */}
      {song.videoUrl && (
        <section className="rounded-xl border border-border/40 bg-card p-4 space-y-3" data-testid="section-song-video">
          <h3 className="font-serif text-base font-bold text-foreground">Watch Video</h3>
          <video
            key={song.videoUrl}
            src={song.videoUrl}
            controls
            controlsList="nodownload"
            playsInline
            preload="metadata"
            aria-label={`${song.title} video`}
            className="w-full aspect-video rounded-lg bg-black object-contain"
            onPlay={() => {
              if (playerIsPlaying) togglePlay();
            }}
            onLoadedMetadata={(event) => {
              const seconds = event.currentTarget.duration;
              if (Number.isFinite(seconds) && seconds > 0) setVideoDuration({ slug: song.slug, seconds });
            }}
            data-testid="video-song"
          />
        </section>
      )}

      {/* Scripture */}
      {song.scriptureReference && (
        <div className="rounded-xl border border-amber-200/50 dark:border-amber-800/30 bg-amber-50/60 dark:bg-amber-950/20 p-4 space-y-1" data-testid="section-scripture">
          <div className="flex items-center gap-2">
            <BookOpen className="w-4 h-4 text-primary" />
            <span className="font-semibold text-base text-primary">{song.scriptureReference}</span>
          </div>
          {song.scriptureText && (
            <p className="text-base text-foreground/80 italic pl-6">"{song.scriptureText}"</p>
          )}
        </div>
      )}

      {/* Action buttons */}
      <div className="flex flex-wrap gap-2" data-testid="section-song-actions">
        {/* Favorite */}
        <Button
          variant="outline"
          size="sm"
          onClick={toggleFavorite}
          disabled={favoriteMutation.isPending}
          className={isFavorite ? "border-rose-400 text-rose-500 bg-rose-50 dark:bg-rose-950/20" : ""}
          data-testid="button-favorite-song"
        >
          <Heart className={`w-4 h-4 mr-1.5 ${isFavorite ? "fill-rose-500 text-rose-500" : ""}`} />
          {isFavorite ? "Favorited" : "Favorite"}
        </Button>

        {/* Save to My Library */}
        <Button
          variant="outline"
          size="sm"
          onClick={toggleSave}
          disabled={saveMutation.isPending}
          className={isSaved ? "border-amber-500 text-amber-700 bg-amber-50 dark:bg-amber-950/20" : ""}
          data-testid="button-save-song"
        >
          <BookMarked className={`w-4 h-4 mr-1.5 ${isSaved ? "fill-amber-500 text-amber-700" : ""}`} />
          {isSaved ? "Saved" : "Save to Library"}
        </Button>

        <Button variant="outline" size="sm" onClick={handleShare} data-testid="button-share-song">
          <Share2 className="w-4 h-4 mr-1.5" />
          Share
        </Button>

        {/* Watch on YouTube */}
        {(song as any).youtubeUrl && (
          <Button
            variant="outline"
            size="sm"
            asChild
            data-testid="button-watch-youtube"
          >
            <a
              href={(song as any).youtubeUrl}
              target="_blank"
              rel="noopener noreferrer"
              className="flex items-center gap-1.5"
            >
              <ExternalLink className="w-4 h-4" />
              Watch on YouTube
            </a>
          </Button>
        )}

      </div>

      {paidRelease && (
        <div className="grid gap-3 lg:grid-cols-2 lg:items-start" aria-label="Listen before purchasing">
          <SpiritToneTimedPreview songId={song.id} title={song.title} slug={song.slug} />
          <MusicPurchasePanel productId={heavenTrackSlugs.includes(song.slug) ? song.slug : `single:${song.slug}`} songTitle={song.title} />
        </div>
      )}
      {paidRelease && song.videoUrl && song.videoDownloadStatus !== "disabled" && (
        <MusicPurchasePanel productId={`video:${song.slug}`} songTitle={song.title} />
      )}

      {/* Short Description */}
      {song.shortDescription && (
        <p className="text-base text-foreground/80 leading-relaxed italic border-l-2 border-primary/30 pl-3">
          {song.shortDescription}
        </p>
      )}

      {/* Credits */}
      <div className="rounded-xl border border-border/40 bg-muted/20 p-4 space-y-2">
        <h3 className="font-serif text-base font-bold text-foreground uppercase tracking-wider">Credits</h3>
        <div className="grid grid-cols-2 gap-x-4 gap-y-1.5 text-sm">
          {song.producer && (
            <>
              <span className="text-muted-foreground">Producer</span>
              <span className="text-foreground">{song.producer}</span>
            </>
          )}
          {song.composer && (
            <>
              <span className="text-muted-foreground">Composer</span>
              <span className="text-foreground">{song.composer}</span>
            </>
          )}
          {song.lyricist && (
            <>
              <span className="text-muted-foreground">Lyricist</span>
              <span className="text-foreground">{song.lyricist}</span>
            </>
          )}
          {song.sampler && (
            <>
              <span className="text-muted-foreground">Sampler</span>
              <span className="text-foreground">{song.sampler}</span>
            </>
          )}
          {(song as any).choir && (
            <>
              <span className="text-muted-foreground">Choir / Group</span>
              <span className="text-foreground">{(song as any).choir}</span>
            </>
          )}
          {(song as any).instrumentalist && (
            <>
              <span className="text-muted-foreground">Instrumentalist</span>
              <span className="text-foreground">{(song as any).instrumentalist}</span>
            </>
          )}
          {(song as any).language && (
            <>
              <span className="text-muted-foreground">Language</span>
              <span className="text-foreground">{songLanguageCategories(song.language).join(", ")}</span>
            </>
          )}
          {song.releaseYear && (
            <>
              <span className="text-muted-foreground">Year</span>
              <span className="text-foreground">{song.releaseYear}</span>
            </>
          )}
          {(song as any).genre && (
            <>
              <span className="text-muted-foreground">Genre</span>
              <span className="text-foreground">{(song as any).genre}</span>
            </>
          )}
        </div>
      </div>

      {/* Lyrics */}
      <EnglishLyrics slug={song.slug} />
      {song.lyrics && (
        <div className="rounded-xl border border-border/40 bg-card p-4 space-y-3" data-testid="section-lyrics">
          <div className="flex items-center justify-between">
            <h3 className="font-serif text-base font-bold text-foreground uppercase tracking-wider">Lyrics</h3>
            <button
              onClick={() => setShowLyrics((v) => !v)}
              className="text-sm text-muted-foreground hover:text-foreground transition-colors"
              data-testid="button-toggle-lyrics"
            >
              {showLyrics ? "Hide" : "Show"}
            </button>
          </div>
          {showLyrics && (
            <pre className="text-base text-foreground/80 whitespace-pre-wrap font-sans leading-relaxed">
              {song.lyrics}
            </pre>
          )}
        </div>
      )}

      {/* Description */}
      {song.description && (
        <p className="text-base text-foreground/75 leading-relaxed">{song.description}</p>
      )}

      {/* Copyright */}
      {song.copyrightNotice && (
        <p className="text-xs text-muted-foreground/60 text-center pt-2">{song.copyrightNotice}</p>
      )}

    </div>
  );
}

