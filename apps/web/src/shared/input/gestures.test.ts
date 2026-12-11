import { describe, expect, it } from "vitest";
import { classify } from "./gestures";

describe("classify", () => {
  it("tells taps and swipes apart", () => {
    expect(classify({ x: 100, y: 300 }, { x: 104, y: 303 })).toBeNull();
    expect(classify({ x: 300, y: 300 }, { x: 120, y: 320 })).toBe("swipeLeft");
    expect(classify({ x: 120, y: 300 }, { x: 300, y: 280 })).toBe("swipeRight");
    expect(classify({ x: 300, y: 400 }, { x: 310, y: 200 })).toBe("swipeUp");
    expect(classify({ x: 300, y: 200 }, { x: 290, y: 400 })).toBe("swipeDown");
  });

  it("ignores diagonal moves", () => {
    expect(classify({ x: 0, y: 0 }, { x: 100, y: 100 })).toBeNull();
  });
});
