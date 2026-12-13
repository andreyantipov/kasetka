import type { AndroidApp, Item, Library, ShelfRule, SourceRef } from "@kasetka/schema";
import type { Shelf } from "@kasetka/sdk";

/** The platform installed apps belong to. */
export const ANDROID = "android";

/**
 * Where a shelf's extension-provided items come from: its `source`/`sources`, and its `roms` folder
 * (shorthand for the core.roms "folder" source).
 */
export function sourcesOf(rule: ShelfRule): SourceRef[] {
  const refs = [...(rule.source ? [rule.source] : []), ...(rule.sources ?? [])];
  if (rule.roms) refs.push({ from: "core.roms/folder", params: { ...rule.roms } });
  return refs;
}

/**
 * Turns shelf rules into concrete shelves. Pure: the caller supplies the installed apps and, by shelf id,
 * the items its sources produced.
 */
export function buildShelves(library: Library, installed: ReadonlyArray<AndroidApp>, sourced: Record<string, ReadonlyArray<Item>>): Shelf[] {
  const hidden = new Set(library.hide ?? []);
  const apps = installed.filter((a) => !hidden.has(a.package));
  const byPackage = new Map(apps.map((a) => [a.package, a]));
  const appItem = (a: AndroidApp): Item => ({ kind: "app", title: a.label, package: a.package, icon: a.icon, platform: ANDROID });

  // Specific filters (include, category) match on every shelf that asks; they also keep those apps out of `rest`.
  const matched = new Set<string>();
  const specific = library.shelves.map((rule) => {
    const f = rule.apps;
    if (!f || f.rest) return [];
    const picked: AndroidApp[] = [];
    for (const pkg of f.include ?? []) {
      const app = byPackage.get(pkg);
      if (app && !picked.includes(app)) picked.push(app);
    }
    for (const app of apps) if (!picked.includes(app) && f.category?.includes(app.category ?? "")) picked.push(app);
    picked.forEach((a) => matched.add(a.package));
    return picked;
  });
  const taken = new Set(matched);
  const rest = (rule: ShelfRule): AndroidApp[] => {
    const picked = apps.filter((a) => !taken.has(a.package) && (rule.apps?.system === undefined || rule.apps.system === a.system));
    picked.forEach((a) => taken.add(a.package));
    return picked;
  };

  return library.shelves
    .map((rule, i): Shelf => {
      const appItems = (rule.apps?.rest ? rest(rule) : specific[i]).map(appItem);
      const items: Item[] = [...(rule.items ?? []), ...appItems, ...(sourced[rule.id] ?? [])];
      return { id: rule.id, title: rule.title, bar: rule.bar !== false, ...(rule.screen ? { screen: rule.screen } : {}), items };
    })
    .filter((shelf) => shelf.items.length > 0);
}
