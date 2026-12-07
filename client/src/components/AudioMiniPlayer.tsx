import { Play, Pause, Square, ChevronDown, X } from "lucide-react";
import { Button } from "@/components/ui/button";
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuTrigger,
} from "@/components/ui/dropdown-menu";
import { useAudioReader } from "@/hooks/useAudioReader";
import { useI18n } from '@/hooks/useI18n';

const SPEED_OPTIONS = [
  { label: "0.75x", value: 0.75 },
  { label: "0.88x", value: 0.88 },
  { label: "0.92x", value: 0.92 },
  { label: "1x", value: 1 },
  { label: "1.25x", value: 1.25 },
  { label: "1.5x", value: 1.5 },
  { label: "2x", value: 2 },
];

export function AudioMiniPlayer() {
  const { isSpeaking, isPaused, rate, currentLabel, error, errorCode, language, pause, resume, stop, setSpeed, retryDefaultVoice } = useAudioReader();
  const {t} = useI18n();
  const retryLabel = language === 'en-US' ? t('ui_retryDefaultVoice') : 'No sound? Retry in this language';
  const isAppleMobile = typeof navigator !== 'undefined' && (
    /iPhone|iPad|iPod/i.test(navigator.userAgent) ||
    (navigator.platform === 'MacIntel' && navigator.maxTouchPoints > 1)
  );
  const soundHelp = isAppleMobile && <p className="basis-full text-xs text-muted-foreground" data-testid="audio-reader-ios-help">{t('ui_audioIphoneSilentMode')}</p>;

  if (error) return (
    <div role="alert" className="fixed bottom-4 left-1/2 -translate-x-1/2 z-50 flex flex-wrap items-center gap-3 bg-card border border-border rounded-md shadow-lg px-4 py-3 w-[90vw] max-w-lg" data-testid="audio-reader-error">
      <p className="text-sm">{errorCode === 'voice-unavailable' ? t('ui_audioMissingVoice').replace('{language}', language) : errorCode === 'start-timeout' ? t('ui_audioDidNotStart') : error}</p>
      {errorCode !== 'voice-unavailable' && <Button variant="outline" size="sm" onClick={retryDefaultVoice} data-testid="button-audio-retry-default">{retryLabel}</Button>}
      <Button variant="ghost" size="icon" onClick={stop} aria-label="Dismiss audio message" className="shrink-0">
        <X className="h-4 w-4" />
      </Button>
      {errorCode !== 'voice-unavailable' && soundHelp}
    </div>
  );

  if (!isSpeaking) return null;

  const currentSpeedLabel = SPEED_OPTIONS.find((o) => o.value === rate)?.label || `${rate}x`;

  return (
    <div
      className="fixed bottom-4 left-1/2 -translate-x-1/2 z-50 flex flex-wrap justify-center items-center gap-2 bg-card border border-border rounded-md shadow-lg px-3 py-2 w-max max-w-[90vw]"
      data-testid="audio-mini-player"
    >
      <span className="text-xs text-muted-foreground truncate max-w-[120px] sm:max-w-[200px]" data-testid="text-audio-label">
        {currentLabel}
      </span>
      <Button variant="outline" size="sm" className="whitespace-normal text-xs" onClick={retryDefaultVoice} data-testid="button-audio-retry-default">{retryLabel}</Button>

      {isPaused ? (
        <Button
          variant="ghost"
          size="icon"
          onClick={resume}
          aria-label="Resume"
          data-testid="button-audio-resume"
        >
          <Play className="h-4 w-4" />
        </Button>
      ) : (
        <Button
          variant="ghost"
          size="icon"
          onClick={pause}
          aria-label="Pause"
          data-testid="button-audio-pause"
        >
          <Pause className="h-4 w-4" />
        </Button>
      )}

      <Button
        variant="ghost"
        size="icon"
        onClick={stop}
        aria-label="Stop"
        data-testid="button-audio-stop"
      >
        <Square className="h-4 w-4" />
      </Button>

      <DropdownMenu>
        <DropdownMenuTrigger asChild>
          <Button variant="outline" size="sm" className="gap-1 text-xs" data-testid="button-audio-speed">
            {currentSpeedLabel}
            <ChevronDown className="h-3 w-3" />
          </Button>
        </DropdownMenuTrigger>
        <DropdownMenuContent align="end">
          {SPEED_OPTIONS.map((opt) => (
            <DropdownMenuItem
              key={opt.value}
              onClick={() => setSpeed(opt.value)}
              className={rate === opt.value ? "font-bold" : ""}
              data-testid={`speed-option-${opt.value}`}
            >
              {opt.label}
            </DropdownMenuItem>
          ))}
        </DropdownMenuContent>
      </DropdownMenu>
      {soundHelp}
    </div>
  );
}

