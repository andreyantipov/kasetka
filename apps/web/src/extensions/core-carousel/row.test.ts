import { describe, expect, it } from "vitest";
import { markLook, type Placed, ringOffset, rowChange, shellLook } from "./row";

const item = (id: string, marks: string[] = []) => ({ id, label: id, kind: "rom", platform: "gb", icon: "", cover: "", marks, verb: "" });
const placed = (...ids: string[]): Placed[] => ids.map((id, i) => ({ item: item(id), x: i * 2, offset: i }));

describe("shell finish", () => {
  it("a finish changes the whole material, and dropping it restores the plastic completely", () => {
    const plastic = shellLook("#888", 0.55, undefined);
    const gold = shellLook("#888", 0.55, "gold");
    expect(gold).toMatchObject({ metalness: 1, reflective: true, transparent: false, opacity: 1 });
    expect(gold.color).not.toBe("#888");
    // Unpinning: back to exactly the media's own plastic, nothing of the metal left.
    expect(shellLook("#888", 0.55, undefined)).toEqual(plastic);
    expect(plastic).toEqual({ color: "#888", metalness: 0.05, roughness: 0.55, opacity: 1, transparent: false, reflective: false, envMapIntensity: 0 });
    // Every property is always present, so a renderer that only applies given props cannot keep stale ones.
    expect(Object.keys(gold).sort()).toEqual(Object.keys(plastic).sort());
    expect(shellLook("#888", 0.55, "clear")).toMatchObject({ transparent: true, reflective: true });
  });

  it("reads finish and badges from an item's marks", () => {
    const styles = { "★": { finish: "gold" as const }, "!": { badge: true }, "?": {} };
    expect(markLook(item("a", ["★"]), styles)).toEqual({ finish: "gold", badges: [] });
    expect(markLook(item("a", []), styles)).toEqual({ finish: undefined, badges: [] });
    expect(markLook(item("a", ["!", "★", "?"]), styles)).toEqual({ finish: "gold", badges: ["!", "?"] });
  });
});

describe("row change", () => {
  it("narrowing a filter: shared items stay and glide, the rest leave", () => {
    const { leaving, staying } = rowChange(placed("a", "b", "c", "d"), [item("b"), item("d")]);
    expect(leaving.map((c) => c.item.id)).toEqual(["a", "c"]);
    expect([...staying]).toEqual(["b", "d"]);
  });

  it("another shelf: every card leaves, from where it was", () => {
    const before = placed("a", "b");
    const { leaving, staying } = rowChange(before, [item("x"), item("y")]);
    expect(leaving).toEqual(before);
    expect(staying.size).toBe(0);
  });

  it("unpinning on the ★ shelf: only that one leaves", () => {
    expect(rowChange(placed("a", "b", "c"), [item("a"), item("c")]).leaving.map((c) => c.item.id)).toEqual(["b"]);
  });

  it("browsing (same items) moves nothing out", () => {
    expect(rowChange(placed("a", "b"), [item("a"), item("b")]).leaving).toEqual([]);
  });
});

describe("mark looks", () => {
  it("a mark shown as a verb only (badge: false) is not drawn on the item", () => {
    const look = markLook({ marks: ["▶", "★"] }, { "▶": { badge: false, verb: "Resume" }, "★": { finish: "gold" } });
    expect(look).toEqual({ finish: "gold", badges: [] });
  });
});

describe("ring", () => {
  it("wrapping is a one-step move: from the first item the last one is the left neighbour", () => {
    expect([0, 1, 2, 3, 4, 5].map((i) => ringOffset(i, 0, 6))).toEqual([0, 1, 2, -3, -2, -1]);
    expect([0, 1, 2, 3, 4, 5].map((i) => ringOffset(i, 5, 6))).toEqual([1, 2, -3, -2, -1, 0]);
    expect([0, 1].map((i) => ringOffset(i, 1, 2))).toEqual([-1, 0]); // two items: a plain row
  });
});
