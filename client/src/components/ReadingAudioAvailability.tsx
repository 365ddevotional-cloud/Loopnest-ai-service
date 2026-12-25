import { useEffect, useState } from "react";
import { getAvailableReaderVoices } from "@/hooks/useAudioReader";
import { READING_LANGUAGES } from "@/utils/i18n";

const deviceLanguages = new Set(["he", "hi", "ar", "zh", "ko", "pt"]);

export function ReadingAudioAvailability({ requested, available }: { requested: string; available: string }) {
  const [voice, setVoice] = useState<{ language: string; ready: boolean }>();
  useEffect(() => {
    if (!deviceLanguages.has(requested) || requested !== available) return;
    const update = () => setVoice({ language: requested, ready: getAvailableReaderVoices(requested).length > 0 });
    update();
    window.speechSynthesis?.addEventListener?.("voiceschanged", update);
    return () => window.speechSynthesis?.removeEventListener?.("voiceschanged", update);
  }, [requested, available]);

  if (!deviceLanguages.has(requested)) return null;
  const language = READING_LANGUAGES.find(({ code }) => code === requested)?.label ?? requested;
  const message = requested === "pt"
    ? requested !== available ? "A leitura em português ficará disponível com a tradução. Por enquanto, o áudio está no idioma original."
      : voice?.language !== requested ? null
      : voice.ready ? "Você pode ouvir a leitura com a voz em português do seu dispositivo."
      : "Se não ouvir o áudio, ative uma voz em português nas configurações de fala do seu dispositivo."
    : requested !== available
    ? `${language} audio will be available when this reading is translated. Listen currently reads the original.`
    : voice?.language !== requested ? null
    : voice.ready ? `Read Aloud uses your device’s ${language} voice.`
    : `If you hear no sound, enable a ${language} voice in your device’s speech settings.`;
  return message ? <p className="my-2 text-xs text-muted-foreground" data-testid="reading-audio-availability">{message}</p> : null;
}
