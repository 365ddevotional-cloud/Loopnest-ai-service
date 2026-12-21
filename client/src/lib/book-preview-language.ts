export interface PreviewTranslator {
  translate(text: string): Promise<string>;
  destroy(): void;
}
export interface PreviewTranslationAPI {
  availability(options: {sourceLanguage: string; targetLanguage: string}): Promise<string>;
  create(options: {sourceLanguage: string; targetLanguage: string; signal?: AbortSignal; monitor?: (monitor: {addEventListener(type: 'downloadprogress', listener: (event: {loaded: number})=>void): void})=>void}): Promise<PreviewTranslator>;
}
export function previewTranslationAPI(): PreviewTranslationAPI | undefined {
  return typeof window === 'undefined' ? undefined : (window as unknown as {Translator?: PreviewTranslationAPI}).Translator;
}

// Keep every character, including long unbroken passages and surrogate pairs.
// Conservative chunks also keep external translation URLs usable on phones.
export function translationParts(text: string, limit = 1800): string[] {
  if (!Number.isInteger(limit) || limit < 2) throw new Error('Invalid translation part size');
  const parts: string[] = [];
  let rest = text;
  while (rest.length > limit) {
    let end = rest.lastIndexOf('\n\n', limit - 2);
    if (end > limit / 2) end += 2;
    else {
      end = rest.lastIndexOf(' ', limit - 1);
      if (end < limit / 2) end = limit;
      else end++;
    }
    if (/[\uD800-\uDBFF]/.test(rest[end - 1])) end--;
    parts.push(rest.slice(0, end)); rest = rest.slice(end);
  }
  if (rest) parts.push(rest);
  return parts;
}

export function externalPreviewTranslation(text: string, language: string) {
  const query = new URLSearchParams({sl:'en',tl:language,text,op:'translate'});
  return `https://translate.google.com/?${query}`;
}
