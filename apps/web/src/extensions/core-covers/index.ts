import { type Item, itemId } from "@kasetka/schema";
import { action, defineExtension, Files, Library, Net, Shell } from "@kasetka/sdk";
import { Effect, Option } from "effect";
import { z } from "zod";
import { bestMatch, buildIndex, repoOf } from "./match";

const COVERS = "kasetka/covers";
const IMAGE = ["png", "jpg", "jpeg", "webp"];

const base = (path: string) => (path.split("/").pop() ?? path).replace(/\.[^.]+$/, "");
const dir = (path: string) => path.slice(0, path.lastIndexOf("/"));

/** Where an item's cover may be, without extension and lowercased, most specific first. */
function keysOf(item: Item): string[] {
  if (item.kind === "rom") {
    const name = base(item.path).toLowerCase();
    return [`${COVERS}/${item.platform ?? ""}/${name}`.toLowerCase(), `${COVERS}/${name}`, `${dir(item.path)}/${name}`.toLowerCase()];
  }
  if (item.kind === "app") return [`${COVERS}/android/${item.package}`.toLowerCase()];
  return [`${COVERS}/${item.type}/${item.id}`.toLowerCase()];
}

/** Downloads libretro-thumbnails art for these games and reloads the library. */
const fetchCovers = (games: ReadonlyArray<Item>) =>
  Effect.gen(function* () {
    const library = yield* Library;
    const net = yield* Net;
    const shell = yield* Shell;
    const platforms = yield* library.platforms;
    const roms = games.filter((g) => g.kind === "rom");
    if (roms.length === 0) return yield* shell.notify("Every game has a cover");
    yield* shell.notify(roms.length === 1 ? `Looking for a cover for ${roms[0].title}…` : `Looking for ${roms.length} covers…`);

    let saved = 0;
    const byPlatform = new Map<string, Item[]>();
    for (const rom of roms) byPlatform.set(rom.platform ?? "", [...(byPlatform.get(rom.platform ?? "") ?? []), rom]);
    for (const [platform, list] of byPlatform) {
      const system = platforms[platform]?.libretro;
      if (!system) continue;
      const repo = repoOf(system);
      const tree = yield* net.get(`https://api.github.com/repos/libretro-thumbnails/${repo}/git/trees/master?recursive=1`).pipe(
        Effect.map((text) => (JSON.parse(text) as { tree?: { path: string }[] }).tree?.map((t) => t.path) ?? []),
        Effect.catch(() => Effect.succeed([] as string[])),
      );
      const index = buildIndex(tree);
      for (const game of list) {
        if (game.kind !== "rom") continue;
        const path = bestMatch(index, game.title);
        if (!path) continue;
        const url = `https://raw.githubusercontent.com/libretro-thumbnails/${repo}/master/${path.split("/").map(encodeURIComponent).join("/")}`;
        const ok = yield* net.download(url, `covers/${platform}/${base(game.path)}.png`).pipe(
          Effect.as(true),
          Effect.catch(() => Effect.succeed(false)),
        );
        if (ok) saved++;
      }
    }
    yield* library.reload;
    if (roms.length === 1) yield* shell.notify(saved ? `Cover saved for ${roms[0].title}` : `No cover found for ${roms[0].title}`);
    else yield* shell.notify(saved ? `Saved ${saved} of ${roms.length} covers` : `No covers found for ${roms.length} games`);
  });

/**
 * Covers: your own images (in /sdcard/kasetka/covers/<platform>/<game>.png, or next to the ROM with the same name),
 * and, when you ask for it in the menu, art from the libretro-thumbnails project saved there.
 */
export default defineExtension({
  id: "core.covers",
  name: "Covers",
  permissions: ["files", "net", "library", "shell"],
  artwork: {
    local: {
      description: "Images under /sdcard/kasetka/covers or next to ROMs, by file name.",
      resolve: (items) =>
        Effect.gen(function* () {
          const files = yield* Files;
          const romDirs = [...new Set(items.flatMap((i) => (i.kind === "rom" ? [dir(i.path)] : [])))];
          const found = (yield* Effect.forEach([COVERS, ...romDirs], (d) => files.list(d, IMAGE))).flat();
          const byKey = new Map(found.map((p) => [p.replace(/\.[^.]+$/, "").toLowerCase(), p]));
          const out: Record<string, string> = {};
          for (const item of items) {
            const hit = keysOf(item).map((k) => byKey.get(k)).find(Boolean);
            if (hit) out[itemId(item)] = files.url(hit);
          }
          return out;
        }),
    },
  },
  actions: {
    fetch: action({
      params: z.object({}),
      description: "Download missing game covers from libretro-thumbnails (box art, else the title screen) into /sdcard/kasetka/covers.",
      run: () =>
        Effect.gen(function* () {
          const library = yield* Library;
          const roms = [...new Map((yield* library.shelves).flatMap((s) => s.items).filter((i) => i.kind === "rom" && !i.cover).map((i) => [itemId(i), i])).values()];
          yield* fetchCovers(roms);
        }),
    }),
    fetchOne: action({
      params: z.object({}),
      description: "Look for a cover for the focused game (again, if it has one).",
      run: () =>
        Effect.gen(function* () {
          const focused = yield* (yield* Library).focused;
          if (Option.isSome(focused)) yield* fetchCovers([focused.value]);
        }),
    }),
  },
  itemMenu: {
    entries: (item) =>
      Effect.succeed(item.kind === "rom" ? [{ title: item.cover ? "Find another cover" : "Find cover", action: "core.covers/fetchOne" }] : []),
  },
  menu: [{ section: "Covers", title: "Download missing covers", action: "core.covers/fetch" }],
});
