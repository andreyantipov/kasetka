import type { AndroidApp, Item, Library, ShelfRule, SourceRef } from "@kasetka/schema";

export interface Shelf {
  id: string;
  title: string;
  items: Item[];
}

/**
 * Where a shelf's extension-provided items come from: its `source`, or its `roms` folder
 * (shorthand for the core.roms "folder" source).
 */
export function sourceOf(rule: ShelfRule): SourceRef | undefined {
  if (rule.source) return rule.source;
  if (rule.roms) return { from: "core.roms/folder", params: { ...rule.roms } };
  return undefined;
}

/**
 * Turns shelf rules into concrete shelves. Pure: the caller supplies the installed apps and, by shelf id,
 * the items each shelf's source produced.
 */
export function buildShelves(library: Library, installed: ReadonlyArray<AndroidApp>, sourced: Record<string, ReadonlyArray<Item>>): Shelf[] {
  const hidden = new Set(library.hide ?? []);
  const apps = installed.filter((a) => !hidden.has(a.package));
  const byPackage = new Map(apps.map((a) => [a.package, a]));
  const claimed = new Set<string>();
  const appItem = (a: AndroidApp): Item => ({ kind: "app", title: a.label, package: a.package, icon: a.icon });

  const claim = (rule: ShelfRule): Item[] => {
    const f = rule.apps;
    if (!f) return [];
    const picked: AndroidApp[] = [];
    for (const pkg of f.include ?? []) {
      const app = byPackage.get(pkg);
      if (app && !claimed.has(pkg)) picked.push(app);
    }
    for (const app of apps) {
      if (claimed.has(app.package) || picked.includes(app)) continue;
      const byCategory = f.category?.includes(app.category ?? "") ?? false;
      const byRest = f.rest === true && (f.system === undefined || f.system === app.system);
      if (byCategory || byRest) picked.push(app);
    }
    picked.forEach((a) => claimed.add(a.package));
    return picked.map(appItem);
  };

  // Explicit includes and categories claim first, in shelf order; `rest` shelves take what is left.
  const specific = library.shelves.map((rule) => (rule.apps && !rule.apps.rest ? claim(rule) : []));
  return library.shelves
    .map((rule, i): Shelf => {
      const items: Item[] = [...(rule.items ?? []), ...specific[i], ...(rule.apps?.rest ? claim(rule) : []), ...(sourced[rule.id] ?? [])];
      return { id: rule.id, title: rule.title, items };
    })
    .filter((shelf) => shelf.items.length > 0);
}
