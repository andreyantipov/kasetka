import type { AndroidApp, Emulators, IntentSpec, Item, Library, ShelfRule } from "@kasetka/schema";
import { listApps, listFiles, readConfig } from "../bridge";
import defaultEmulators from "../specs/emulators.json";
import defaultLibrary from "../specs/library.json";

export interface Shelf {
  id: string;
  title: string;
  items: Item[];
}

/** library.json on the device replaces the bundled rules; emulators.json is merged over the defaults by key. */
export function loadRules(): { library: Library; emulators: Emulators } {
  return {
    library: readConfig<Library>("library.json") ?? (defaultLibrary as Library),
    emulators: { ...(defaultEmulators as Emulators), ...(readConfig<Emulators>("emulators.json") ?? {}) },
  };
}

/** Turns shelf rules into concrete shelves using what is installed and what is on storage. */
export function buildShelves(library: Library): Shelf[] {
  const hidden = new Set(library.hide ?? []);
  const apps = listApps().filter((a) => !hidden.has(a.package));
  const claimed = new Set<string>();
  const appItem = (a: AndroidApp): Item => ({ kind: "app", title: a.label, package: a.package, icon: a.icon });

  const claim = (rule: ShelfRule): Item[] => {
    const f = rule.apps;
    if (!f) return [];
    const byPackage = new Map(apps.map((a) => [a.package, a]));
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
        const { dir, extensions, emulator, args } = rule.roms;
        for (const path of listFiles(dir, extensions)) {
          items.push({ kind: "rom", title: romTitle(path), path, emulator, args });
        }
      }
      return { id: rule.id, title: rule.title, items };
    })
    .filter((shelf) => shelf.items.length > 0);
}

/** "ROMs/gba/Goodboy Galaxy DEMO.zip" → "Goodboy Galaxy DEMO" */
function romTitle(path: string): string {
  return (path.split("/").pop() ?? path).replace(/\.[^.]+$/, "");
}

/** Fills an emulator's intent template for one ROM. */
export function romIntent(emulators: Emulators, item: Extract<Item, { kind: "rom" }>): IntentSpec | null {
  const emulator = emulators[item.emulator];
  if (!emulator) return null;
  const absPath = `/storage/emulated/0/${item.path}`;
  const vars: Record<string, string> = {
    path: item.path,
    absPath,
    uri: `file://${encodeURI(absPath)}`,
    ...(item.args ?? {}),
  };
  const fill = (s: string) => s.replace(/\{(\w+)\}/g, (m, k: string) => vars[k] ?? m);
  const t = emulator.intent;
  return {
    ...t,
    data: t.data && fill(t.data),
    extras: t.extras && Object.fromEntries(Object.entries(t.extras).map(([k, v]) => [k, typeof v === "string" ? fill(v) : v])),
  };
}
