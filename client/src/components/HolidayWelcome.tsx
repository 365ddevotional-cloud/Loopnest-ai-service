import { useEffect, useRef, useState } from "react";
import { motion, useReducedMotion } from "framer-motion";
import { Volume2, VolumeX } from "lucide-react";
import { Dialog, DialogContent, DialogDescription, DialogTitle } from "@/components/ui/dialog";
import { HOLIDAY_WELCOME_TIMING, type Holiday } from "@/lib/holiday-welcome";

const scripture = "For God so loved the world that He gave His only begotten Son, that whosoever believeth in Him should not perish but have everlasting life.";
const bursts = [{ x: 12, y: 24, delay: 0 }, { x: 87, y: 22, delay: .45 }, { x: 13, y: 76, delay: .9 }, { x: 86, y: 79, delay: 1.35 }];
const christmasNotes = [67, 72, 72, 74, 72, 71, 69, 69, 69, 74, 74, 76, 74, 72, 71, 67, 67, 76, 76, 77, 76, 74, 72, 69, 67, 67, 69, 74, 71, 72];

function playChimes(context: AudioContext) {
  const start = context.currentTime + .04;
  christmasNotes.forEach((note, index) => {
    const time = start + index * .216;
    const osc = context.createOscillator();
    const gain = context.createGain();
    osc.type = "sine";
    osc.frequency.value = 440 * 2 ** ((note - 69) / 12);
    gain.gain.setValueAtTime(.001, time);
    gain.gain.exponentialRampToValueAtTime(.085, time + .018);
    gain.gain.exponentialRampToValueAtTime(.001, time + .21);
    osc.connect(gain).connect(context.destination);
    osc.start(time);
    osc.stop(time + .22);
  });
}

export function HolidayWelcome({ holiday, onClose }: { holiday: Holiday; onClose: () => void }) {
  const christmas = holiday === "christmas";
  const reducedMotion = useReducedMotion();
  const [muted, setMuted] = useState(true);
  const audioRef = useRef<AudioContext>();
  const closeRef = useRef(onClose);
  closeRef.current = onClose;
  const { fade, greeting, scripture: reading } = HOLIDAY_WELCOME_TIMING;
  const greetingEnd = 2 * fade + greeting;
  const total = greetingEnd + 2 * fade + reading;

  useEffect(() => {
    const timer = window.setTimeout(() => closeRef.current(), total);
    return () => {
      window.clearTimeout(timer);
      void audioRef.current?.close().catch(() => {});
      audioRef.current = undefined;
    };
  }, [total]);

  useEffect(() => {
    if (!christmas || reducedMotion || !window.AudioContext) return;
    const context = new AudioContext();
    if (context.state !== "running") {
      void context.close().catch(() => {});
      return;
    }
    audioRef.current = context;
    playChimes(context);
    setMuted(false);
  }, [christmas, reducedMotion]);

  async function toggleAudio() {
    if (audioRef.current) {
      const previous = audioRef.current;
      audioRef.current = undefined;
      await previous.close().catch(() => {});
      setMuted(true);
      return;
    }
    if (!window.AudioContext) return;
    const context = new AudioContext();
    audioRef.current = context;
    try {
      await context.resume();
      if (audioRef.current !== context) return;
      playChimes(context);
      setMuted(false);
    } catch {
      if (audioRef.current === context) audioRef.current = undefined;
      await context.close().catch(() => {});
    }
  }

  const greetingText = christmas ? "We wish you a Merry Christmas" : "We wish you a Happy New Year";
  const colors = christmas ? ["#ff5265", "#62e5a2", "#ffd575"] : ["#ffe099", "#e3c9ff", "#76d8ff"];
  const textTransition = (hold: number, delay = 0) => {
    const length = hold + 2 * fade;
    return { duration: length / 1000, delay: delay / 1000, times: [0, fade / length, 1 - fade / length, 1] };
  };

  return (
    <Dialog open onOpenChange={open => { if (!open) onClose(); }}>
      <DialogContent className={`z-[80] w-[calc(100%-2rem)] max-w-xl overflow-hidden rounded-2xl border-amber-200/40 text-white ${christmas ? "bg-[#09281f]" : "bg-[#15142c]"}`} data-testid="holiday-welcome">
        <DialogTitle className="sr-only">{greetingText}</DialogTitle>
        <DialogDescription className="sr-only">{scripture} John 3:16.</DialogDescription>
        {!reducedMotion && <div aria-hidden="true" className="pointer-events-none absolute inset-0 overflow-hidden">
          {bursts.map(({ x, y, delay }, index) => Array.from({ length: 16 }, (_, spoke) => {
            const angle = spoke * Math.PI / 8;
            const radius = 56 + (spoke % 4) * 12;
            return <motion.span key={`${index}-${spoke}`} className="absolute size-1.5 rounded-full"
              style={{ left: `${x}%`, top: `${y}%`, backgroundColor: colors[spoke % colors.length] }}
              initial={{ opacity: 0 }} animate={{ x: [0, Math.cos(angle) * radius], y: [0, Math.sin(angle) * radius], opacity: [0, .9, 0] }}
              transition={{ duration: 1.8, delay, ease: "easeOut" }} />;
          }))}
        </div>}
        <div className="relative grid min-h-64 place-items-center px-2 py-8 text-center sm:min-h-72" aria-hidden="true">
          <motion.p className={`col-start-1 row-start-1 font-serif text-4xl font-bold leading-tight sm:text-5xl ${christmas ? "text-[#ffcbd0]" : "text-[#ffe099]"}`}
            initial={{ opacity: 0 }} animate={{ opacity: [0, 1, 1, 0] }} transition={textTransition(greeting)}>
            {christmas ? <>We wish you a <span className="text-[#ff8293]">Merry</span>{" "}<span className="text-[#85e4a9]">Christmas</span></> : greetingText}
          </motion.p>
          <motion.div className="col-start-1 row-start-1 max-w-md"
            initial={{ opacity: 0 }} animate={{ opacity: [0, 1, 1, 0] }} transition={textTransition(reading, greetingEnd)}>
            <blockquote className="font-serif text-xl font-semibold leading-relaxed sm:text-2xl">{scripture}</blockquote>
            <p className={`mt-3 font-bold ${christmas ? "text-[#a7efc0]" : "text-[#ffe099]"}`}>John 3:16</p>
          </motion.div>
        </div>
        {christmas && <button type="button" onClick={() => void toggleAudio()}
          className="relative mx-auto inline-flex min-h-10 items-center gap-2 rounded-full border border-white/60 px-4 text-sm font-semibold hover:bg-white/10">
          {muted ? <Volume2 className="size-4" aria-hidden="true" /> : <VolumeX className="size-4" aria-hidden="true" />}
          {muted ? "Play Christmas instrumental" : "Mute instrumental"}
        </button>}
      </DialogContent>
    </Dialog>
  );
}
