import { describe, expect, it } from "vitest";
import { mergeTheme, pickPalette } from "./theme-model";

const base = { mode: "system" as const, light: { bg: "white", fg: "black" }, dark: { bg: "black", fg: "white" } };

describe("theme model", () => {
  it("follows the OS in system mode and pins otherwise", () => {
    expect(pickPalette(base, true).bg).toBe("black");
    expect(pickPalette(base, false).bg).toBe("white");
    expect(pickPalette({ ...base, mode: "light" }, true).bg).toBe("white");
    expect(pickPalette({ ...base, mode: "dark" }, false).bg).toBe("black");
  });

  it("merges a device override key by key", () => {
    expect(mergeTheme(base, { mode: "dark", dark: { bg: "#111" } })).toEqual({ mode: "dark", light: base.light, dark: { bg: "#111", fg: "white" } });
    expect(mergeTheme(base, null)).toEqual(base);
  });
});
