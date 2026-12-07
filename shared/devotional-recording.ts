import {narrationScripture} from './devotional-narration-scripture';
// Keep this identical on the server and client. A recording belongs to this
// exact text, language and devotional, never merely a title or a calendar day.
export interface RecordingText {
  id: number; date: string; title: string; scriptureText: string; scriptureReference: string;
  content: string; prayerPoints: string[]; faithDeclarations?: string[] | null;
  christianQuotes?: string | null; propheticDeclaration?: string | null;
}
export const naturalNarrationLanguages = ["hi", "he", "ar", "zh", "ko"] as const;

export function devotionalRecordingScript(d: RecordingText, language='en') {
  return [d.title, narrationScripture(d.scriptureReference,language,d.scriptureText).replace(/\[\/?(?:DIVINE|red)\]/gi, ''), naturalNarrationLanguages.some(code => code === language) ? null : d.scriptureReference, d.content,
    ...d.prayerPoints, ...(d.faithDeclarations || []), d.christianQuotes, d.propheticDeclaration]
    .filter(Boolean).join('\n\n');
}
export function devotionalRecordingSnapshot(d: RecordingText, language: string) {
  return JSON.stringify({version: 1, id: d.id, date: d.date, language, script: devotionalRecordingScript(d,language)});
}

