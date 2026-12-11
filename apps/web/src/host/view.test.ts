import type { Item } from "@kasetka/schema";
import { describe, expect, it } from "vitest";
import { focusedItem, setFilter, setLibrary, setMarks, step, stepFilter, store } from "./view";

const rom = (title: string, platform: string): Item => ({ kind: "rom", title, path: `ROMs/${platform}/${title}`, emulator: "x", platform });
const media = { width: 1, height: 1, depth: 0.1, radius: 0, notch: 0, shoulder: 0, ridges: 0, color: "#000", label: { inset: [0, 0, 0, 0] as [number, number, number, number], background: "#fff", text: "#000", spine: 0, spineColor: "#000" } };

describe("platform filter", () => {
  setLibrary(
    [
      { id: "games", title: "Games", bar: true, items: [rom("A", "gb"), rom("B", "gba"), rom("C", "gb")] },
      { id: "apps", title: "Apps", bar: true, items: [rom("D", "gb")] },
    ],
    { gb: { title: "Game Boy", short: "GB", media }, gba: { title: "Game Boy Advance", short: "GBA", media } },
  );

  it("offers All plus each platform on a mixed shelf, and none on a single-platform one", () => {
    expect(store.get("/library/current/filters")).toEqual([
      { id: "", title: "All", count: 3 },
      { id: "gb", title: "GB", count: 2 },
      { id: "gba", title: "GBA", count: 1 },
    ]);
    store.set("/focus/shelf", "apps");
    expect(store.get("/library/current/filters")).toEqual([]);
    store.set("/focus/shelf", "games");
  });

  it("filters items, keeps focus per filter, and remembers the filter per shelf", () => {
    step(2);
    expect(focusedItem()?.title).toBe("C");
    setFilter("gb");
    expect((store.get("/library/current/items") as Array<{ label: string }>).map((i) => i.label)).toEqual(["A", "C"]);
    stepFilter(1); // → gba
    expect(store.get("/focus/filter")).toBe("gba");
    expect(focusedItem()?.title).toBe("B");
    stepFilter(1); // wraps to All, where focus was C
    expect(focusedItem()?.title).toBe("C");
    store.set("/focus/filter", "gba"); // a tapped chip
    store.set("/focus/shelf", "apps");
    store.set("/focus/shelf", "games");
    expect(store.get("/focus/filter")).toBe("gba");
  });
});

describe("marks", () => {
  it("shows an extension's mark on exactly the items it names", () => {
    setFilter("");
    setMarks("★", ["rom:ROMs/gba/B"]);
    const items = store.get("/library/current/items") as Array<{ label: string; marks: string[] }>;
    expect(items.map((i) => `${i.label}${i.marks.join("")}`)).toEqual(["A", "B★", "C"]);
    setMarks("★", []);
    expect((store.get("/library/current/items") as Array<{ marks: string[] }>).every((i) => i.marks.length === 0)).toBe(true);
  });
});
