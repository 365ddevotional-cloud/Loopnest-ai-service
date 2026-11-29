import editions from "./song-editions.json";

export type Edition = (typeof editions)[number];
export const productEdition = new Map(editions.map(row => [row.product, row]));
export const musicEdition = new Map(editions.filter(row => row.slug).map(row => [row.slug, row]));

function preference(row?: Edition) {
  if (!row) return 4;
  if (row.languages.length === 1 && row.languages[0] === "U.S. English") return 0;
  if (row.languages.length === 1 && row.languages[0] === "Nigerian Pidgin") return 1;
  if (row.languages.includes("Nigerian Pidgin")) return 2;
  return 3;
}

// Input is already filtered and ranked. The newest sibling sets the family's
// position, even when its English recording is older.
export function recordingGroups<T>(items: readonly T[], identify: (item: T) => Edition | undefined) {
  const groups: { item: T; newest: T; editions: Edition[] }[] = [];
  const families = new Map<string, (typeof groups)[number]>();
  for (const item of items) {
    const edition = identify(item);
    const group = edition && families.get(edition.family);
    if (group && edition) {
      group.editions.push(edition);
      if (preference(edition) < preference(identify(group.item))) group.item = item;
    } else {
      const next = { item, newest: item, editions: edition ? [edition] : [] };
      groups.push(next);
      if (edition) families.set(edition.family, next);
    }
  }
  return groups;
}

export function recordingTitle(edition: Edition | undefined, fallback: string) {
  return edition ? [edition.title, edition.version].filter(Boolean).join(" — ") : fallback;
}
