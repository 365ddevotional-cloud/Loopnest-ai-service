import { useEffect, useRef, useState, type ReactNode } from "react";
import { BookOpen, Check, ChevronLeft, Highlighter, X } from "lucide-react";
import { useLocation } from "wouter";
import { highlights, inks, promiseKey, type PromiseStyle } from "@shared/promise-marks";
import { promiseAppearance, promiseSyncMessage, usePromiseMarks } from "@/hooks/usePromiseMarks";
import type { ClaimedItem } from "./GameTypes";
import { rememberRound } from "./promise-draft";
import "./promise-highlights.css";

type Props = {
  enabled: boolean;
  claimed: ClaimedItem[];
  resume?: string[];
  dark: boolean;
  children: (action: (item: ClaimedItem) => ReactNode) => ReactNode;
};
type Step = "select" | "format" | "saved";
const defaultStyle: PromiseStyle = {bold: false, ink: "Auto", highlight: "Yellow"};
const countText = (n: number) => n + (n === 1 ? " verse" : " verses");
const bibleUrl = (key: string) => "/bible?promise=" + encodeURIComponent(key);

export function PromiseHighlights(props: Props) {
  return props.enabled ? <HighlightFlow {...props} /> : props.children(() => null);
}

function HighlightFlow({claimed, resume, dark, children}: Props) {
  const [, navigate] = useLocation();
  const {uid, loading, marks, save} = usePromiseMarks();
  const dialog = useRef<HTMLDialogElement>(null);
  const heading = useRef<HTMLHeadingElement>(null);
  const [step, setStep] = useState<Step | null>(resume ? "format" : null);
  const [selected, setSelected] = useState<string[]>(resume ?? []);
  const [style, setStyle] = useState<PromiseStyle>(defaultStyle);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const unique = new Map<string, ClaimedItem>();
  for (const item of claimed) {
    const key = promiseKey(item.ref);
    const earlier = unique.get(key);
    unique.set(key, earlier ? {...item, text: earlier.text + " … " + item.text} : item);
  }
  const keys = Array.from(unique.keys());
  const first = unique.get(selected[0]);
  const hasFormat = style.bold || style.ink !== "Auto" || style.highlight !== "None";
  const accountStep = step === "format" && !uid;
  const title = step === "select" ? "Which verses would you like to highlight?" :
    step === "saved" ? "Saved to your Bible" : accountStep ? "Save with your email account" : "Style your verses";

  useEffect(() => {
    const el = dialog.current;
    if (!el) return;
    if (!step) { el.close(); return; }
    if (!el.open) el.showModal();
    el.scrollTop = 0;
    heading.current?.focus({preventScroll: true});
  }, [step, accountStep]);

  function open(item: ClaimedItem) {
    const key = promiseKey(item.ref);
    setSelected([key]);
    setStyle(marks?.[key] ?? defaultStyle);
    setError("");
    setStep("select");
  }
  function signIn(create: boolean) {
    try {
      rememberRound({claimed, selected});
      const params = new URLSearchParams({return: "/interactive/tap-the-promise", tab: create ? "signup" : "signin"});
      navigate("/signin?" + params);
    } catch {
      setError("Allow site storage to keep your choices while you sign in.");
    }
  }
  async function apply() {
    if (!selected.length || !hasFormat || !uid || busy) return;
    setBusy(true);
    setError("");
    try {
      await save(selected, style);
      setStep("saved");
    } catch (error) {
      setError(promiseSyncMessage(error));
    } finally { setBusy(false); }
  }

  return <>
    {children(p => {
      const key = promiseKey(p.ref);
      const saved = !!marks?.[key];
      return <div className="pm-action">
        <button type="button" aria-haspopup="dialog" onClick={() => open(p)}
          aria-label={(saved ? "Edit Bible highlight for " : "Highlight in my Bible, ") + p.ref}>
          {saved ? <Check size={16}/> : <Highlighter size={16}/>}
          {saved ? "Edit Bible highlight" : "Highlight in my Bible"}
        </button>
        {saved && <a href={bibleUrl(key)} aria-label={"Read " + p.ref + " in my Bible"}>Read verse</a>}
      </div>;
    })}
    <dialog ref={dialog} className="pm-dialog" aria-labelledby="pm-heading"
      onCancel={event => {event.preventDefault(); if (!busy) setStep(null);}}>
      {step && <>
        <div className="pm-top">
          <span><BookOpen size={18}/> My Bible</span>
          <button type="button" disabled={busy} aria-label="Close" onClick={() => setStep(null)}><X size={21}/></button>
        </div>
        <h2 id="pm-heading" tabIndex={-1} ref={heading}>{title}</h2>
        {step === "select" && <>
          <div className="pm-row">
            <span aria-live="polite">{countText(selected.length)} selected</span>
            <button type="button" onClick={() => setSelected(selected.length === keys.length ? [] : keys)}>
              {selected.length === keys.length ? "Clear all" : "Select all"}
            </button>
          </div>
          {keys.length < claimed.length && <p>Promises from the same verse are grouped together.</p>}
          <div className="pm-choices">
            {keys.map(key => {
              const verse = unique.get(key)!;
              return <label key={key}>
                <input type="checkbox" checked={selected.includes(key)} onChange={() =>
                  setSelected(prev => prev.includes(key) ? prev.filter(k => k !== key) : [...prev, key])}/>
                <span><strong>{verse.ref}</strong>{verse.text}</span>
              </label>;
            })}
          </div>
        </>}
        {accountStep && <p>{loading ? "Checking your account…" :
          "Sign in or create an account and verify your email. Your selections will be waiting here, and your highlights will follow you across devices."}</p>}
        {step === "format" && uid && first && <>
          <p>Style {selected.length === 1 ? "the full verse" : "all " + countText(selected.length)} in your Bible.</p>
          {selected.some(key => marks?.[key]) && <p>This replaces the previous promise formatting.</p>}
          <div className="pm-preview" style={promiseAppearance(style, dark)}>{first.text}<small>{first.ref}</small></div>
          <fieldset aria-label="Verse formatting" disabled={busy}>
            <label className="pm-bold"><input type="checkbox" checked={style.bold}
              onChange={e => setStyle({...style, bold: e.target.checked})}/> Bold verse text</label>
            <div className="pm-palette" role="group" aria-label="Text color">
              <strong>Text color</strong>
              {(Object.keys(inks) as Array<keyof typeof inks>).map(ink =>
                <button key={ink} type="button" aria-pressed={style.ink === ink} onClick={() => setStyle({...style, ink})}>
                  <i style={{background: inks[ink][dark ? 1 : 0]}}/>{ink}
                </button>)}
            </div>
            <div className="pm-palette" role="group" aria-label="Highlight color">
              <strong>Highlight color</strong>
              {(Object.keys(highlights) as Array<keyof typeof highlights>).map(highlight =>
                <button key={highlight} type="button" aria-pressed={style.highlight === highlight}
                  onClick={() => setStyle({...style, highlight})}>
                  <i style={{background: highlights[highlight]}}/>{highlight}
                </button>)}
            </div>
          </fieldset>
          {!hasFormat && <p>Choose bold, a text color or a highlight color to save.</p>}
        </>}
        {step === "saved" && uid && <>
          <p>{countText(selected.length)} saved. Choose a reference to open the full verse in your Bible.</p>
          <div className="pm-links">
            {selected.map(key => <a key={key} href={bibleUrl(key)}><BookOpen size={16}/>{unique.get(key)?.ref}</a>)}
          </div>
        </>}
        {error && <p role="alert">{error}</p>}
        <div className="pm-bottom">
          {step === "select" && <button className="pm-primary" type="button" disabled={!selected.length}
            onClick={() => { setError(""); setStep("format"); }}>Continue</button>}
          {step === "format" && <>
            <button type="button" aria-label="Back to verse selection" disabled={busy}
              onClick={() => { setError(""); setStep("select"); }}><ChevronLeft size={20}/> Back</button>
            {uid ? <button type="button" className="pm-primary" disabled={!hasFormat || busy} onClick={apply}>
              {busy ? "Saving…" : "Save to my Bible"}</button> : !loading && <>
              <button type="button" onClick={() => signIn(true)}>Create account</button>
              <button className="pm-primary" type="button" onClick={() => signIn(false)}>Sign in</button>
            </>}
          </>}
          {step === "saved" && uid && <>
            <button type="button" onClick={() => setStep(null)}>Done</button>
            <a className="pm-primary" href={bibleUrl(selected[0])}><BookOpen size={18}/> Open in my Bible</a>
          </>}
        </div>
      </>}
    </dialog>
  </>;
}
