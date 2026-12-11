import type { AndroidApp, Item, Library, ShelfRule } from "@kasetka/schema";

export interface Shelf {
  id: string;
  title: string;
  items: Item[];
}

/** ROM folders a library needs scanned, by shelf id. */
export function romSources(library: Library): Array<{ shelf: string; dir: string; extensions: string[] }> {
  return library.shelves.flatMap((r) => (r.roms ? [{ shelf: r.id, dir: r.roms.dir, extensions: r.roms.extensions }] : []));
}

/**
 * Turns shelf rules into concrete shelves from what is installed and what was found on storage.
 * Pure: the caller supplies the installed apps and the scanned ROM paths (by shelf id).
 */
export function buildShelves(library: Library, installed: ReadonlyArray<AndroidApp>, roms: Record<string, ReadonlyArray<string>>): Shelf[] {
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
      const items: Item[] = [...(rule.items ?? []), ...specific[i], ...(rule.apps?.rest ? claim(rule) : [])];
      if (rule.roms) {
        const { emulator, args } = rule.roms;
        for (const path of roms[rule.id] ?? []) items.push({ kind: "rom", title: romTitle(path), path, emulator, args });
      }
      return { id: rule.id, title: rule.title, items };
    })
    .filter((shelf) => shelf.items.length > 0);
}

/** "ROMs/gba/Goodboy Galaxy DEMO.zip" → "Goodboy Galaxy DEMO" */
export function romTitle(path: string): string {
  return (path.split("/").pop() ?? path).replace(/\.[^.]+$/, "");
}
