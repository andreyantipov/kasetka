import type { ItemView, MarkStyle } from "@kasetka/sdk";

export type Finish = NonNullable<MarkStyle["finish"]>;

/** Special shells: metal reflects a soft studio environment; clear plastic shows the scene through. */
const FINISHES: Record<Finish, { color: string; metalness: number; roughness: number; opacity: number }> = {
  gold: { color: "#c8901c", metalness: 1, roughness: 0.3, opacity: 1 },
  silver: { color: "#d4d8e0", metalness: 1, roughness: 0.22, opacity: 1 },
  clear: { color: "#9b8cff", metalness: 0, roughness: 0.12, opacity: 0.55 },
};

/** Every material property, always all of them: a property left out would keep its old value when a finish goes. */
export interface ShellLook {
  color: string;
  metalness: number;
  roughness: number;
  opacity: number;
  transparent: boolean;
  /** Whether it reflects the studio environment. */
  reflective: boolean;
  envMapIntensity: number;
}

export function shellLook(color: string, roughness: number, finish: Finish | undefined): ShellLook {
  if (!finish) return { color, metalness: 0.05, roughness, opacity: 1, transparent: false, reflective: false, envMapIntensity: 0 };
  const f = FINISHES[finish];
  return { color: f.color, metalness: f.metalness, roughness: f.roughness, opacity: f.opacity, transparent: f.opacity < 1, reflective: true, envMapIntensity: 1.1 };
}

/** The finish an item gets from its marks (the first mark with one), and the marks drawn as badges. */
export function markLook(item: Pick<ItemView, "marks">, styles: Readonly<Record<string, MarkStyle>>): { finish?: Finish; badges: string[] } {
  return {
    finish: item.marks.map((k) => styles[k]?.finish).find((f): f is Finish => Boolean(f)),
    // A mark with its own look (a finish) is not also a badge unless it asks to be.
    badges: item.marks.filter((k) => styles[k]?.badge ?? !styles[k]?.finish),
  };
}

/** A card on screen: which item, where, and how far from the focus. */
export interface Placed {
  item: ItemView;
  x: number;
  offset: number;
}

/**
 * What a change of the row does to the cards that were on screen: items still in the row stay (they glide to
 * their new place), the others leave. Items new to the row arrive.
 */
export function rowChange(before: ReadonlyArray<Placed>, after: ReadonlyArray<Pick<ItemView, "id">>): { leaving: Placed[]; staying: Set<string> } {
  const next = new Set(after.map((i) => i.id));
  return {
    leaving: before.filter((c) => !next.has(c.item.id)),
    staying: new Set(before.filter((c) => next.has(c.item.id)).map((c) => c.item.id)),
  };
}

/** From this many items the row is a ring (fewer: a plain row with ends). */
export const RING_MIN = 3;

/** An item's place relative to the focus: in a ring, the shorter way round (…-2, -1, 0, 1, 2…). */
export function ringOffset(i: number, selected: number, n: number): number {
  const d = i - selected;
  if (n < RING_MIN) return d;
  const half = Math.floor(n / 2);
  return ((((d + half) % n) + n) % n) - half;
}
