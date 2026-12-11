import type { Emulators, IntentSpec, Item } from "@kasetka/schema";

export type Rom = Extract<Item, { kind: "rom" }>;

/** Fills an emulator's intent template ({path}, {absPath}, {uri}, plus the shelf's args) for one ROM. */
export function romIntent(emulators: Emulators, rom: Rom): IntentSpec | null {
  const emulator = emulators[rom.emulator];
  if (!emulator) return null;
  const absPath = `/storage/emulated/0/${rom.path}`;
  const vars: Record<string, string> = { path: rom.path, absPath, uri: `file://${encodeURI(absPath)}`, ...(rom.args ?? {}) };
  const fill = (s: string) => s.replace(/\{(\w+)\}/g, (m, k: string) => vars[k] ?? m);
  const t = emulator.intent;
  return {
    ...t,
    data: t.data && fill(t.data),
    extras: t.extras && Object.fromEntries(Object.entries(t.extras).map(([k, v]) => [k, typeof v === "string" ? fill(v) : v])),
  };
}

/** "ROMs/gba/Goodboy Galaxy DEMO.zip" → "Goodboy Galaxy DEMO" */
export function romTitle(path: string): string {
  return (path.split("/").pop() ?? path).replace(/\.[^.]+$/, "");
}
