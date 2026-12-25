import {narrationScripture} from './devotional-narration-scripture';
// Keep this identical on the server and client. A recording belongs to this
// exact text, language and devotional, never merely a title or a calendar day.
export interface RecordingText {
  id: number; date: string; title: string; scriptureText: string; scriptureReference: string;
  content: string; prayerPoints: string[]; faithDeclarations?: string[] | null;
  _originalScripture?: boolean;
  christianQuotes?: string | null; propheticDeclaration?: string | null;
}
export const naturalNarrationLanguages = ["hi", "he", "ar", "zh", "ko", "pt"] as const;

export const scheduledNarrationLanguages = ["en", "ha", "ig", "yo", "pcm", "fr", "es", ...naturalNarrationLanguages] as const;

export function devotionalRecordingScript(d: RecordingText, language='en') {
  return [d.title, d._originalScripture ? null : narrationScripture(d.scriptureReference,language,d.scriptureText).replace(/\[\/?(?:DIVINE|red)\]/gi, ''), (d._originalScripture || naturalNarrationLanguages.some(code => code === language)) ? null : d.scriptureReference, d.content,
    ...d.prayerPoints, ...(d.faithDeclarations || []), d.christianQuotes, d.propheticDeclaration]
    .filter(Boolean).join('\n\n');
}
export function devotionalRecordingSnapshot(d: RecordingText, language: string) {
  return JSON.stringify({version: 1, id: d.id, date: d.date, language, script: devotionalRecordingScript(d,language)});
}

