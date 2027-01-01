import { FeatureArt, Features } from "./ShopShelf";
import { trackFeatureUsage } from "@/lib/feature-usage";
import { useChristmasBackground } from "@/hooks/useChristmasBackground";
import { ChristmasInstrumentalLink } from "@/components/ChristmasInstrumentalLink";
import { musicEdition } from "@shared/song-editions";
import { RecordingLanguages } from "./RecordingLanguages";
import { isAndroidReader } from "@/lib/android-reader";
import { useState, useRef, useEffect, useCallback } from "react";
import { Link, useLocation } from "wouter";
import { useQuery, useMutation } from "@tanstack/react-query";
import { apiRequest } from "@/lib/queryClient";
import {
  Dialog,
  DialogContent,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";
import { Button } from "@/components/ui/button";
import { Textarea } from "@/components/ui/textarea";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Checkbox } from "@/components/ui/checkbox";
import { useToast } from "@/hooks/use-toast";
import {
  Play,
  Pause,
  Heart,
  Share2,
  FileText,
  Download,
  MessageCircle,
  HandHeart,
  Loader2,
  Music2,
  Volume2,
  Volume1,
  VolumeX,
} from "lucide-react";
import type { Song } from "@shared/schema";
import { useMusicPlayer } from "@/contexts/MusicPlayerContext";

// ── Helpers ───────────────────────────────────────────────────────────────────

function formatTime(secs: number): string {
  if (!isFinite(secs) || secs < 0) return "0:00";
  const m = Math.floor(secs / 60);
  const s = Math.floor(secs % 60);
  return `${m}:${s.toString().padStart(2, "0")}`;
}

// ── Audio Player Hook ─────────────────────────────────────────────────────────

function useAudioPlayer(song: Song | undefined) {
  // Featured music and SpiritTone share one audio element, gain and session.
  const player = useMusicPlayer();
  const active = !!song && player.currentSong?.id === song.id;
  const prevVolumeRef = useRef(1);
  const togglePlay = useCallback(() => {
    if (!song) return;
    if (active) player.togglePlay();
    else player.playSong(song);
  }, [song, active, player.togglePlay, player.playSong]);
  const seek = useCallback((time: number) => {
    if (active) player.seek(time);
  }, [active, player.seek]);
  const toggleMute = useCallback(() => {
    if (player.volume === 0) player.setVolume(prevVolumeRef.current || 1);
    else {
      prevVolumeRef.current = player.volume;
      player.setVolume(0);
    }
  }, [player.volume, player.setVolume]);
  return {
    isPlaying: active && player.isPlaying,
    currentTime: active ? player.currentTime : 0,
    duration: active ? player.duration : 0,
    loading: active && player.isLoading,
    error: active ? player.playbackError : null,
    togglePlay, seek, volume: player.volume, isMuted: player.volume === 0,
    setVolume: player.setVolume, toggleMute,
  };
}

// ── Lyrics Modal ──────────────────────────────────────────────────────────────

function LyricsModal({ song, open, onClose }: { song: Song; open: boolean; onClose: () => void }) {
  const paragraphs = song.lyrics?.trim().split(/\r?\n\s*\n+/) ?? [];
  return (
    <Dialog open={open} onOpenChange={onClose}>
      <DialogContent className="max-w-lg max-h-[80dvh] overflow-y-auto overscroll-contain">
        <DialogHeader>
          <DialogTitle className="font-serif text-xl text-primary">{song.title}</DialogTitle>
          {song.artist && (
            <p className="text-sm text-muted-foreground">Performed by {song.artist}</p>
          )}
          <div className="flex items-center gap-2 mt-1">
            {song.labelLogoUrl && (
              <img
                src={song.labelLogoUrl}
                alt={song.labelName}
                className="h-5 object-contain"
                onError={(e) => { (e.target as HTMLImageElement).style.display = "none"; }}
              />
            )}
            <span className="text-xs font-semibold text-muted-foreground">{song.labelName}</span>
          </div>
          <p className="text-xs text-muted-foreground">Produced by {song.producer}</p>
          {song.scriptureText && (
            <p className="text-xs italic text-muted-foreground border-l-2 border-primary/30 pl-2 mt-1">
              "{song.scriptureText}" — {song.scriptureReference}
            </p>
          )}
        </DialogHeader>
        <div className="mt-4 min-w-0 space-y-4" translate="no" data-testid="weekly-lyrics">
          {paragraphs.map((para, i) => (
            <p dir="auto" key={i} className="text-base leading-7 whitespace-pre-line break-words text-foreground">
              {para}
            </p>
          ))}
        </div>
        <Button
          variant="outline"
          className="mt-4 w-full"
          onClick={onClose}
          data-testid="button-close-lyrics"
        >
          Close
        </Button>
      </DialogContent>
    </Dialog>
  );
}

// ── Testimony Modal ───────────────────────────────────────────────────────────

function TestimonyModal({ song, open, onClose }: { song: Song; open: boolean; onClose: () => void }) {
  const { toast } = useToast();
  const [name, setName] = useState("");
  const [isAnonymous, setIsAnonymous] = useState(false);
  const [email, setEmail] = useState("");
  const [testimony, setTestimony] = useState("");
  const [consent, setConsent] = useState(false);
  const [submitted, setSubmitted] = useState(false);

  const mutation = useMutation({
    mutationFn: (data: unknown) => apiRequest("POST", "/api/song-testimonies", data),
    onSuccess: () => setSubmitted(true),
    onError: () =>
      toast({ title: "Error", description: "Could not submit. Please try again.", variant: "destructive" }),
  });

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    if (!isAnonymous && !name.trim()) {
      toast({ title: "Name required", description: "Please enter your name or submit anonymously.", variant: "destructive" });
      return;
    }
    if (testimony.trim().length < 10) {
      toast({ title: "Too short", description: "Please write at least 10 characters.", variant: "destructive" });
      return;
    }
    mutation.mutate({
      songId: song.id,
      songTitle: song.title,
      name: isAnonymous ? "Anonymous" : name.trim(),
      isAnonymous,
      email: email.trim() || null,
      testimony: testimony.trim(),
      consentToPublish: consent,
    });
  };

  return (
    <Dialog open={open} onOpenChange={onClose}>
      <DialogContent className="max-w-md">
        <DialogHeader>
          <DialogTitle className="font-serif text-lg text-primary">Share Your Testimony</DialogTitle>
          <p className="text-sm text-muted-foreground">
            Were you blessed by "{song.title}"? Share how this song ministered to you.
          </p>
        </DialogHeader>

        {submitted ? (
          <div className="py-6 text-center space-y-3">
            <div className="text-4xl">🙏</div>
            <p className="font-semibold text-foreground">Thank you for sharing!</p>
            <p className="text-sm text-muted-foreground">
              Your testimony has been received and will be reviewed before publishing.
            </p>
            <Button variant="outline" className="mt-2" onClick={onClose}>Close</Button>
          </div>
        ) : (
          <form onSubmit={handleSubmit} className="space-y-4 mt-2">
            <div className="flex items-center gap-2">
              <Checkbox
                id="testimony-anon"
                checked={isAnonymous}
                onCheckedChange={(v) => setIsAnonymous(!!v)}
              />
              <Label htmlFor="testimony-anon" className="text-sm cursor-pointer">Submit anonymously</Label>
            </div>

            {!isAnonymous && (
              <div className="space-y-1">
                <Label htmlFor="testimony-name" className="text-sm">Your Name *</Label>
                <Input
                  id="testimony-name"
                  value={name}
                  onChange={(e) => setName(e.target.value)}
                  placeholder="Your name"
                  maxLength={100}
                  data-testid="input-testimony-name"
                />
              </div>
            )}

            <div className="space-y-1">
              <Label htmlFor="testimony-email" className="text-sm">Email (optional, private)</Label>
              <Input
                id="testimony-email"
                type="email"
                value={email}
                onChange={(e) => setEmail(e.target.value)}
                placeholder="your@email.com"
                data-testid="input-testimony-email"
              />
              <p className="text-xs text-muted-foreground">Your email will never be shared publicly.</p>
            </div>

            <div className="space-y-1">
              <Label htmlFor="testimony-text" className="text-sm">Your Testimony *</Label>
              <Textarea
                id="testimony-text"
                value={testimony}
                onChange={(e) => setTestimony(e.target.value)}
                placeholder="Share how this song blessed you..."
                rows={4}
                maxLength={2000}
                data-testid="textarea-testimony"
              />
              <p className="text-xs text-muted-foreground">{testimony.length}/2000 characters</p>
            </div>

            <div className="flex items-start gap-2">
              <Checkbox
                id="testimony-consent"
                checked={consent}
                onCheckedChange={(v) => setConsent(!!v)}
              />
              <Label htmlFor="testimony-consent" className="text-xs text-muted-foreground cursor-pointer leading-relaxed">
                I consent to having my testimony potentially published by SpiritTone Records or 365 Daily Devotional.
              </Label>
            </div>

            <div className="flex gap-2 pt-1">
              <Button
                type="submit"
                className="flex-1 bg-primary hover:bg-primary/90"
                disabled={mutation.isPending}
                data-testid="button-submit-testimony"
              >
                {mutation.isPending && <Loader2 className="w-4 h-4 mr-2 animate-spin" />}
                Submit Testimony
              </Button>
              <Button type="button" variant="outline" onClick={onClose}>Cancel</Button>
            </div>
          </form>
        )}
      </DialogContent>
    </Dialog>
  );
}

// ── Support Modal ─────────────────────────────────────────────────────────────

const songControlColors = {
  christmas: {
    play: "#A51F32",
    mute: "#6F4674",
    seek: "#AC294F",
    volume: "#367546",
    lyrics: "#17603D",
    favorite: "#8B294F",
    share: "#2D537E",
    testimony: "#F3CC6B",
    download: "#18555B",
  },
  regular: {
    play: "#843E2D",
    mute: "#435772",
    seek: "#996031",
    volume: "#217773",
    lyrics: "#294C80",
    favorite: "#923653",
    share: "#126361",
    testimony: "#633E83",
    download: "#365E2A",
  },
};

const controlInteraction = "font-semibold transition hover:brightness-110 active:scale-95 focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-ring";
const songActionClass = `flex min-w-0 flex-col items-center gap-1 break-words rounded-lg border border-black/10 px-1 py-2 text-sm ${controlInteraction}`;

export function useDailySongs() {
  return useQuery<Song[]>({queryKey:["/api/songs/featured","list"], staleTime:30000,
    refetchInterval:60000,refetchOnWindowFocus:true,retry:1,
    queryFn:async()=>{
      const r=await fetch("/api/songs/featured?list=1",{cache:"no-store"});
      if(!r.ok) throw Error("Song selection unavailable");
      const data=await r.json();
      return Array.isArray(data)?data:[data];
    }
  });
}

export function SongOfTheWeek() {
  const {data}=useDailySongs();
  return <>{data?.map((song,index)=><DailySong key={song.id} song={song} index={index}/>)}</>;
}
export function WeeklyMusicFeature() {
  const {data,isPending,isError}=useDailySongs();
  if (!data?.length) return <p role="status">{isPending?"Loading music…":isError?"Weekly music is unavailable.":"No song is scheduled today. Explore the music below."}</p>;
  return <Features label="Song of the Week">{data.map((song,index)=><DailySong key={song.id} song={song} index={index} shop />)}</Features>;
}
function DailySong({song,index,shop=false}:{song:Song,index:number,shop?:boolean}) {
  const { className: christmasBackground } = useChristmasBackground();
  const christmas = Boolean(christmasBackground);
  const colors = songControlColors[christmas ? "christmas" : "regular"];
  const controlColor = (control: Exclude<keyof typeof colors, "seek" | "volume">) => ({
    backgroundColor: colors[control],
    color: christmas && control === "testimony" ? "#332307" : "#FFFFFF",
  });
  const { toast } = useToast();
  const family = song && musicEdition.get(song.slug)?.family;
  const { data: library } = useQuery<Song[]>({ queryKey: ["/api/songs/library"], enabled: !!family });
  const editions = family ? (library ?? []).flatMap(s => {
    const edition = musicEdition.get(s.slug);
    return edition?.family === family ? [edition] : [];
  }) : [];

  const { isPlaying, currentTime, duration, loading: audioLoading, error: audioError, togglePlay, seek, volume, isMuted, setVolume, toggleMute } =
    useAudioPlayer(song);

  const playerSection = useRef<HTMLDivElement>(null);
  useEffect(() => {
    if (!song || !playerSection.current || typeof IntersectionObserver === "undefined") return;
    const observer = new IntersectionObserver((entries) => {
      if (entries.some(entry => entry.isIntersecting)) {
        trackFeatureUsage("weekly_song_view");
        observer.disconnect();
      }
    });
    observer.observe(playerSection.current);
    return () => observer.disconnect();
  }, [song?.id]);

  const [isFavorite, setIsFavorite] = useState(false);
  const [showLyrics, setShowLyrics] = useState(false);
  const [showTestimony, setShowTestimony] = useState(false);

  useEffect(() => {
    if (song) {
      const favs = JSON.parse(localStorage.getItem("song-favorites") || "{}");
      setIsFavorite(!!favs[song.id]);
    }
  }, [song]);

  const toggleFavorite = () => {
    if (!song) return;
    const favs = JSON.parse(localStorage.getItem("song-favorites") || "{}");
    if (isFavorite) {
      delete favs[song.id];
    } else {
      favs[song.id] = { id: song.id, title: song.title, savedAt: new Date().toISOString() };
    }
    localStorage.setItem("song-favorites", JSON.stringify(favs));
    setIsFavorite(!isFavorite);
  };

  const handleShare = async () => {
    if (!song) return;
    const text = [
      `🎵 "${song.title}"`,
      song.artist ? `Performed by ${song.artist}` : "",
      song.labelName,
      `Produced by ${song.producer}`,
      song.scriptureText
        ? `\n"${song.scriptureText}" — ${song.scriptureReference}`
        : `\n${song.scriptureReference}`,
      "\nBlessed by SpiritTone Records & 365 Daily Devotional",
    ]
      .filter(Boolean)
      .join("\n");

    if (navigator.share) {
      try {
        await navigator.share({ title: song.title, text, url: window.location.href });
        return;
      } catch { /* cancelled */ }
    }
    try {
      await navigator.clipboard.writeText(`${text}\n${window.location.href}`);
      toast({ title: "Copied!", description: "Share text copied to clipboard." });
    } catch {
      toast({ title: "Share", description: text, duration: 6000 });
    }
  };


  if (!song) return null;

  const hasCover = !!song.coverImageUrl;
  if (shop) return <div ref={playerSection} className="space-y-2">
    <Link href={`/music/${song.slug}`} className="block">
      <FeatureArt title={song.title} label="Song of the Week" credit={song.artist || song.labelName} image={song.coverImageUrl}/>
    </Link>
    <div className="flex items-center gap-2 text-xs tabular-nums">
      {formatTime(currentTime)}
      <input type="range" className="min-w-0 flex-1 accent-teal-800" aria-label="Playback position" min={0} max={duration||1} value={Math.min(currentTime,duration||1)} disabled={!duration} onChange={e=>seek(Number(e.target.value))}/>
      {duration?formatTime(duration):"–:––"}
    </div>
    <div className="flex gap-2">
      <Button className="min-h-11 flex-1 gap-2 bg-teal-800 text-white hover:bg-teal-900" onClick={togglePlay} disabled={audioLoading}>
        {isPlaying?<Pause size={17}/>:<Play size={17}/>}{audioLoading?"Loading…":isPlaying?"Pause":"Play"}
      </Button>
      <Button className="min-h-11 flex-1 gap-2" variant="outline" onClick={()=>setShowLyrics(true)}><FileText size={16}/>Lyrics</Button>
      <Button variant="outline" className="size-11" aria-label="Favorite" aria-pressed={isFavorite} onClick={toggleFavorite}><Heart size={18} className={isFavorite?"fill-current":""}/></Button>
    </div>
    {audioError && <p role="alert">{audioError}</p>}
    <div className="flex flex-wrap justify-between gap-x-3 text-sm font-semibold text-primary">
      <button className="min-h-10" onClick={handleShare}>Share</button>
      <button className="min-h-10" onClick={()=>setShowTestimony(true)}>Testimony</button>
      <Link className="inline-flex min-h-10 items-center underline" href={`/music/${song.slug}`}>{isAndroidReader()?"Song details":"Buy & Download"}</Link>
    </div>
    <RecordingLanguages editions={editions}/>
    <ChristmasInstrumentalLink slug={song.slug} />
    <LyricsModal song={song} open={showLyrics} onClose={()=>setShowLyrics(false)} />
    <TestimonyModal song={song} open={showTestimony} onClose={()=>setShowTestimony(false)} />
  </div>;

  return (
    <>
      <div
        ref={playerSection}
        id={index ? "song-of-the-week-second" : "song-of-the-week-full"}
        className="rounded-2xl overflow-hidden shadow-xl border border-border/30"
        data-testid="section-song-of-the-week"
      >
        <Link href={`/music/${song.slug}`} className="block bg-card focus-visible:outline focus-visible:outline-2 focus-visible:-outline-offset-2 focus-visible:outline-primary">
          {hasCover && (
            <img
              src={song.coverImageUrl!}
              alt=""
              className="block h-auto max-h-[32rem] w-full bg-muted object-contain"
              data-testid="weekly-song-poster"
              onError={(event) => { event.currentTarget.style.display = "none"; }}
            />
          )}
          <div className="border-b border-border/50 px-4 py-3 text-center">
            <p className="text-sm font-semibold text-primary">Song of the Week</p>
            <h2 className="mt-1 break-words text-xl font-bold text-foreground sm:text-2xl">{song.title}</h2>
            {song.artist && <p className="mt-1 text-sm text-muted-foreground">Performed by {song.artist}</p>}
          </div>
        </Link>

        {/* ── Song Metadata ── */}
        <div className="bg-card px-4 py-4 space-y-3">
          {/* Label row */}
          <div className="flex items-center gap-2 flex-wrap">
            {song.labelLogoUrl ? (
              <img
                src={song.labelLogoUrl}
                alt={song.labelName}
                className="h-7 object-contain"
                onError={(e) => { (e.target as HTMLImageElement).style.display = "none"; }}
                data-testid="img-label-logo"
              />
            ) : (
              <div className="flex items-center gap-1.5 rounded-full bg-primary/10 px-2.5 py-1">
                <Music2 className="w-3.5 h-3.5 text-primary" />
                <span className="text-xs font-bold text-primary" data-testid="text-label-name">
                  {song.labelName}
                </span>
              </div>
            )}
            {song.labelLogoUrl && (
              <span className="text-xs font-bold text-primary" data-testid="text-label-name">
                {song.labelName}
              </span>
            )}
          </div>

          <p className="text-sm text-muted-foreground" data-testid="text-producer">
            Produced by {song.producer}
          </p>
          {song.composer && song.composer !== song.producer && (
            <p className="text-sm text-muted-foreground">Composed by {song.composer}</p>
          )}

          {/* Scripture */}
          <div className="border-l-2 border-primary/40 pl-3 py-1">
            {song.scriptureText ? (
              <p className="text-sm italic text-foreground/80 leading-relaxed" data-testid="text-song-scripture">
                "{song.scriptureText}"
              </p>
            ) : null}
            <p className="text-sm font-semibold text-primary mt-0.5" data-testid="text-song-scripture-ref">
              — {song.scriptureReference}
            </p>
          </div>

          {/* ── Audio Player ── */}
          <div className="rounded-xl bg-muted/50 dark:bg-muted/20 border border-border/40 p-3 space-y-2" data-testid="section-audio-player">
            {/* Play/pause + seek row */}
            <div className="flex items-center gap-3">
              <button
                onClick={togglePlay}
                disabled={audioLoading}
                aria-label={isPlaying ? "Pause" : "Play"}
                data-testid="button-play-pause"
                className={`flex h-10 w-10 shrink-0 items-center justify-center rounded-full shadow-md ${controlInteraction}`}
                style={controlColor("play")}
              >
                {audioLoading ? (
                  <Loader2 className="w-5 h-5 animate-spin" />
                ) : isPlaying ? (
                  <Pause className="w-5 h-5" />
                ) : (
                  <Play className="w-5 h-5 ml-0.5" />
                )}
              </button>

              <div className="flex-1 space-y-1">
                <input
                  type="range"
                  min={0}
                  max={duration || 0}
                  step={0.1}
                  value={currentTime}
                  onChange={(e) => seek(Number(e.target.value))}
                  aria-label="Seek audio"
                  data-testid="range-audio-seek"
                  className="w-full h-1.5 rounded-full cursor-pointer"
                  style={{ accentColor: colors.seek }}
                />
                <div className="flex justify-between text-xs text-muted-foreground">
                  <span data-testid="text-current-time">{formatTime(currentTime)}</span>
                  <span data-testid="text-duration">{duration > 0 ? formatTime(duration) : "--:--"}</span>
                </div>
              </div>
            </div>

            {/* Volume + equalizer row */}
            <div className="flex items-center gap-2">
              {/* Speaker icon — tap to mute/unmute */}
              <button
                onClick={toggleMute}
                aria-label={isMuted || volume === 0 ? "Unmute" : "Mute"}
                data-testid="button-mute"
                className={`flex h-9 w-9 shrink-0 items-center justify-center rounded-full ${controlInteraction}`}
                style={controlColor("mute")}
              >
                {isMuted || volume === 0 ? (
                  <VolumeX className="w-4 h-4" />
                ) : volume < 0.5 ? (
                  <Volume1 className="w-4 h-4" />
                ) : (
                  <Volume2 className="w-4 h-4" />
                )}
              </button>

              {/* Volume slider */}
              <input
                type="range"
                min={0}
                max={1}
                step={0.01}
                value={volume}
                onChange={(e) => setVolume(Number(e.target.value))}
                aria-label="Volume"
                data-testid="range-volume"
                className="w-20 h-1.5 rounded-full cursor-pointer"
                style={{ accentColor: colors.volume }}
              />

              {/* Animated equalizer — plays when song is playing */}
              {isPlaying && (
                <div
                  className="flex items-end gap-[2px] ml-1"
                  aria-hidden="true"
                  style={{ height: 14 }}
                >
                  <style>{`
                    @keyframes eq-bar {
                      0%, 100% { height: 3px; }
                      50% { height: 12px; }
                    }
                  `}</style>
                  {[
                    { delay: "0s",    dur: "0.55s" },
                    { delay: "0.12s", dur: "0.7s"  },
                    { delay: "0.25s", dur: "0.5s"  },
                    { delay: "0.08s", dur: "0.65s" },
                  ].map((bar, i) => (
                    <span
                      key={i}
                      style={{
                        display: "inline-block",
                        width: 3,
                        borderRadius: 2,
                        backgroundColor: "hsl(var(--primary))",
                        animation: `eq-bar ${bar.dur} ${bar.delay} ease-in-out infinite`,
                        opacity: 0.85,
                        alignSelf: "flex-end",
                      }}
                    />
                  ))}
                </div>
              )}
            </div>

            {audioError && (
              <p className="text-xs text-destructive text-center" data-testid="text-audio-error">
                {audioError}
              </p>
            )}
          </div>

          {/* ── Action Buttons Row 1 ── */}
          <div className="grid grid-cols-4 gap-2">
            <button
              onClick={() => setShowLyrics(true)}
              aria-label="Show Lyrics"
              data-testid="button-lyrics"
              className={songActionClass}
              style={controlColor("lyrics")}
            >
              <FileText className="w-4 h-4" />
              Lyrics
            </button>

            <button
              onClick={toggleFavorite}
              aria-label={isFavorite ? "Unfavorite" : "Favorite"}
              data-testid="button-favorite"
              aria-pressed={isFavorite}
              className={songActionClass}
              style={controlColor("favorite")}
            >
              <Heart className={`w-4 h-4 ${isFavorite ? "fill-current" : ""}`} />
              {isFavorite ? "Saved" : "Favorite"}
            </button>

            <button
              onClick={handleShare}
              aria-label="Share"
              data-testid="button-share-song"
              className={songActionClass}
              style={controlColor("share")}
            >
              <Share2 className="w-4 h-4" />
              Share
            </button>

            <button
              onClick={() => setShowTestimony(true)}
              aria-label="Share Testimony"
              data-testid="button-testimony"
              className={songActionClass}
              style={controlColor("testimony")}
            >
              <MessageCircle className="w-4 h-4" />
              Testimony
            </button>
          </div>

          <ChristmasInstrumentalLink slug={song.slug} />
          <RecordingLanguages editions={editions} />
          {/* ── Action Buttons Row 2 ── */}
          <div className="space-y-2">
            <div className="grid gap-2">

              <Link
                href={`/music/${song.slug}`}
                aria-label={isAndroidReader() ? `View ${song.title}` : `Buy and download ${song.title}`}
                data-testid={isAndroidReader() ? "button-view-song" : "button-buy-download-song"}
                className={`flex items-center justify-center gap-2 rounded-lg border border-black/10 px-3 py-2.5 text-center text-sm ${controlInteraction}`}
                style={controlColor("download")}
              >
                <Download className="w-4 h-4" />
                {isAndroidReader() ? "Song details" : "Buy & Download"}
              </Link>
            </div>
          </div>

          {/* Copyright */}
          {song.copyrightNotice && (
            <p className="text-xs text-muted-foreground/60 text-center pt-1" data-testid="text-copyright">
              {song.copyrightNotice}
            </p>
          )}
        </div>
      </div>

      {/* ── Modals ── */}
      <LyricsModal song={song} open={showLyrics} onClose={() => setShowLyrics(false)} />
      <TestimonyModal song={song} open={showTestimony} onClose={() => setShowTestimony(false)} />
    </>
  );
}

// ── Mini Preview Card (placed above the devotional) ───────────────────────────

export function SongMiniCard({ compact = false }: { compact?: boolean } = {}) {
  const {data}=useDailySongs();
  const song=data?.[0];
  const [,openShop]=useLocation();
  const { isPlaying: miniIsPlaying, togglePlay } = useAudioPlayer(song);

  const handlePlayPause = () => {
    trackFeatureUsage("weekly_song_open");
    // Start inside the tap so iPhone keeps user activation. Navigation and
    // scrolling must not delay or synthesize the audio-start gesture.
    if(data?.length===1 && !miniIsPlaying) togglePlay();
    openShop("/shop/music");
  };

  if (compact) {
    const tileClass = "flex min-w-0 flex-col items-stretch justify-center gap-1 bg-card/80 px-1.5 py-1.5 text-center text-[0.875rem] font-semibold leading-tight text-foreground hover:bg-accent/40 focus-visible:z-10 focus-visible:outline focus-visible:outline-2 focus-visible:-outline-offset-2 focus-visible:outline-ring sm:px-2 sm:text-base";
    const label = <>
      {song?.coverImageUrl ? (
        <img src={song.coverImageUrl} alt="" width={240} height={240}
          className="mx-auto aspect-square w-full max-w-60 rounded object-contain" />
      ) : <Music2 className="mx-auto size-6 shrink-0 text-primary" aria-hidden="true" />}
      <span>{data?.length===2?"2 Songs Today":"Song of the Week"}</span>
      {song && <span className="block break-words text-xs font-bold leading-tight text-primary" data-testid="home-weekly-song-title">{song.title}</span>}
    </>;
    return song ? (
      <button type="button" className={tileClass} onClick={handlePlayPause} aria-pressed={miniIsPlaying}
        aria-label={`Song of the Week: ${song.title}`} data-testid="home-weekly-song">
        {label}
      </button>
    ) : <Link href="/shop/music" className={tileClass} onClick={() => trackFeatureUsage("weekly_song_open")}>{label}</Link>;
  }
  if (!song) return null;

  return (
    <div
      className="flex items-center gap-2 px-3 py-2 rounded-xl border border-amber-200/70 dark:border-amber-800/30 shadow-sm"
      style={{
        background: "linear-gradient(135deg, rgba(253,245,232,0.9) 0%, rgba(240,216,152,0.7) 100%)",
      }}
      data-testid="section-song-mini-card"
    >
      {/* Thumbnail + Info — clicking opens song detail page */}
      <Link href={`/music/${song.slug}`} className="flex items-center gap-3 flex-1 min-w-0 cursor-pointer">
        <div className="flex-shrink-0 w-10 h-10 rounded-lg overflow-hidden flex items-center justify-center"
          style={{ background: "linear-gradient(135deg, #f0d080 0%, #c89820 100%)" }}
        >
          {song.coverImageUrl ? (
            <img
              src={song.coverImageUrl}
              alt={song.title}
               className={`w-full h-full object-cover ${song.slug === "god-got-me" ? "object-right" : ""}`}
              onError={(e) => { (e.target as HTMLImageElement).style.display = "none"; }}
            />
          ) : (
            <Music2 className="w-6 h-6 text-amber-900" />
          )}
        </div>

        <div className="flex-1 min-w-0">
          <div
            className="mb-0.5"
            style={{
              fontSize: "9px",
              fontWeight: 800,
              letterSpacing: "0.18em",
              textTransform: "uppercase",
              color: "#7a4a00",
            }}
          >
            🎵 Song of the Week
          </div>
          <div
            className="truncate leading-tight"
            style={{
              fontFamily: "'Playfair Display', Georgia, serif",
              fontWeight: 700,
              fontSize: "0.875rem",
              color: "#2d1400",
            }}
          >
            {song.title}
          </div>
          <div className="hidden sm:block text-xs truncate" style={{ color: "#7a4a00" }}>
            {song.labelName} · {song.scriptureReference}
          </div>
        </div>
      </Link>

      {/* Controls */}
      <div className="flex items-center gap-2 flex-shrink-0">
        <button
          onClick={handlePlayPause}
          aria-label={miniIsPlaying ? "Pause song" : "Play song"}
          data-testid="button-mini-play-pause"
          className="w-9 h-9 rounded-full flex items-center justify-center shadow-sm transition-all active:scale-95"
          style={{ background: "linear-gradient(135deg, #d4a020 0%, #a07010 100%)" }}
        >
          {miniIsPlaying ? (
            <Pause className="w-4 h-4 text-white" />
          ) : (
            <Play className="w-4 h-4 text-white ml-0.5" />
          )}
        </button>
        <Link href={`/music/${song.slug}`}>
          <button
            data-testid="button-view-song"
            className="hidden sm:block text-xs font-semibold transition-colors whitespace-nowrap"
            style={{ color: "#7a4a00" }}
          >
            View Song →
          </button>
        </Link>
      </div>
    </div>
  );
}
