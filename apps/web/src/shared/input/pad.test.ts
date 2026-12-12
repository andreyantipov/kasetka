import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { HOLD_MS, onPress, pad, type Press } from "./pad";

describe("pad: shoulder tap vs hold", () => {
  let got: Press[] = [];
  let off: () => void;
  beforeEach(() => {
    vi.stubGlobal("window", new EventTarget()); // press() announces each press on window
    vi.useFakeTimers();
    got = [];
    off = onPress((b) => void got.push(b));
  });
  afterEach(() => {
    off();
    vi.useRealTimers();
    vi.unstubAllGlobals();
  });

  it("a tap is sent on release", () => {
    pad("r1", true);
    expect(got).toEqual([]);
    vi.advanceTimersByTime(HOLD_MS - 100);
    pad("r1", false);
    expect(got).toEqual(["r1"]);
  });
  it("a hold is sent while still down, and the release is swallowed", () => {
    pad("l2", true);
    vi.advanceTimersByTime(HOLD_MS);
    expect(got).toEqual(["l2Hold"]);
    pad("l2", false);
    expect(got).toEqual(["l2Hold"]);
  });
  it("other buttons act on the way down", () => {
    pad("a", true);
    pad("a", false);
    expect(got).toEqual(["a"]);
  });
});
