/**
 * Matching game titles to libretro-thumbnails file names, e.g. "Thin Ice Rescue" →
 * "Named_Titles/Thin Ice Rescue, The (World) (Aftermarket) (Unl).png". Pure.
 */

/** Kinds of art, best first: box art, then the title screen, then a screenshot. */
export const KINDS = ["Named_Boxarts", "Named_Titles", "Named_Snaps"] as const;

const demo = /\bdemo\b/i;

/** Lowercase letters and digits only, without tags in brackets, a trailing ", The" or a leading "The", or "demo". */
export function normalize(title: string): string {
  return title
    .replace(/\([^)]*\)|\[[^\]]*\]/g, " ")
    .replace(/,\s*the\b/i, " ")
    .replace(/^\s*the\s+/i, " ")
    .replace(/&/g, " and ")
    .replace(demo, " ")
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, "");
}

export type Index = Map<string, string[]>;

/** Index of a libretro-thumbnails repository tree (paths like "Named_Boxarts/Name (Region).png") by normalized title. */
export function buildIndex(paths: ReadonlyArray<string>): Index {
  const index: Index = new Map();
  for (const path of paths) {
    const m = /^(Named_\w+)\/(.+)\.png$/.exec(path);
    if (!m || !(KINDS as ReadonlyArray<string>).includes(m[1])) continue;
    const key = normalize(m[2]);
    if (!key) continue;
    const list = index.get(key) ?? [];
    list.push(path);
    index.set(key, list);
  }
  return index;
}

/** The best art for a title: by kind, then a demo only for a demo, English or unmarked before other languages, newest version last wins. */
export function bestMatch(index: Index, title: string): string | undefined {
  const candidates = index.get(normalize(title));
  if (!candidates) return undefined;
  const wantDemo = demo.test(title);
  const score = (path: string) => {
    const kind = KINDS.findIndex((k) => path.startsWith(`${k}/`));
    const isDemo = /\(Demo\)/i.test(path);
    const lang = /\((?:[A-Z][a-z](?:,[A-Z][a-z])*)\)/.exec(path)?.[0];
    return kind * 100 + (isDemo === wantDemo ? 0 : 10) + (!lang || /En/.test(lang) ? 0 : 1);
  };
  return [...candidates].sort((a, b) => score(a) - score(b) || b.localeCompare(a))[0];
}

/** "Nintendo - Game Boy" → the GitHub repository "libretro-thumbnails/Nintendo_-_Game_Boy". */
export const repoOf = (system: string) => system.replace(/ /g, "_");
