export function usableLyrics(value?: string | null) {
  const text = value?.trim() || "";
  return /[\p{L}\p{N}]/u.test(text) &&
    !/^(?:lyrics\s+)?(?:not (?:yet )?available|unavailable|coming soon|pending|tbd|n\/a|instrumental)[.!…]*$/i.test(text)
    ? text : "";
}
