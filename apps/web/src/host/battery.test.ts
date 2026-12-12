import { describe, expect, it } from "vitest";
import { batteryAlert, freshMemo, stepOf, type BatteryMemo } from "./battery";

/** Feeds readings in order and returns the titles of the notifications they produce. */
const run = (readings: Array<[number, boolean]>) => {
  let memo: BatteryMemo = freshMemo;
  const said: string[] = [];
  for (const [level, charging] of readings) {
    const r = batteryAlert(memo, { level, charging });
    memo = r.memo;
    if (r.notice) said.push(`${r.notice.title} ${r.notice.text}`);
  }
  return said;
};

describe("battery", () => {
  it("steps", () => {
    expect([100, 21, 20, 11, 10, 6, 5, 0].map(stepOf)).toEqual([null, null, 20, 20, 10, 10, 5, 5]);
  });
  it("warns once per step while discharging", () => {
    expect(run([[23, false], [20, false], [19, false], [12, false], [10, false], [9, false], [5, false], [4, false]])).toEqual([
      "Battery low 20% left",
      "Battery low 10% left — plug in soon",
      "Battery critically low 5% left — save your game",
    ]);
  });
  it("warns at start when already low, then not again for the same step", () => {
    expect(run([[8, false], [7, false]])).toEqual(["Battery low 8% left — plug in soon"]);
  });
  it("plugging in resets the warnings and says so; full once", () => {
    expect(run([[15, false], [15, true], [99, true], [100, true], [100, true], [100, false], [20, false]])).toEqual([
      "Battery low 15% left",
      "Charging 15%",
      "Fully charged 100%",
      "Battery low 20% left",
    ]);
  });
  it("a healthy battery only says when it is plugged in", () => {
    expect(run([[80, false], [79, false], [80, true], [81, true]])).toEqual(["Charging 80%"]);
  });
});
