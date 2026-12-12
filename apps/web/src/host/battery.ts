import type { BatteryState, NoticeInit } from "@kasetka/sdk";
import { paths } from "@kasetka/sdk";
import * as view from "./view";

/**
 * Battery: publishes /battery for widgets and posts the notifications people expect from a handheld — low at 20%,
 * again at 10%, critical at 5% (each once per discharge), "Charging" when plugged in, "Fully charged" at 100%.
 * While a game is in front the same alerts come from the native side (KeyService), drawn over the game.
 */
export const LOW_STEPS = [20, 10, 5] as const;

/** What has been said already, so each alert fires once. */
export interface BatteryMemo {
  /** Lowest step announced in this discharge; null after plugging in. */
  announced: number | null;
  charging: boolean | null;
  full: boolean;
}
export const freshMemo: BatteryMemo = { announced: null, charging: null, full: false };

/** The step a level is at (20 for 11–20 %, 10 for 6–10 %, 5 for 0–5 %), or null above 20 %. */
export const stepOf = (level: number): number | null => LOW_STEPS.filter((s) => level <= s).at(-1) ?? null;

/** Which notification (if any) a new reading deserves, and the updated memo. Pure, for tests. */
export function batteryAlert(memo: BatteryMemo, b: BatteryState): { memo: BatteryMemo; notice?: NoticeInit } {
  const key = "battery";
  if (b.charging) {
    const next = { announced: null, charging: true, full: b.level >= 100 };
    if (memo.charging === false) return { memo: next, notice: { key, tone: "good", icon: "⚡", title: "Charging", text: `${b.level}%` } };
    if (b.level >= 100 && !memo.full && memo.charging) return { memo: next, notice: { key, tone: "good", icon: "⚡", title: "Fully charged", text: "100%" } };
    return { memo: next };
  }
  const step = stepOf(b.level);
  const next = { announced: memo.announced, charging: false, full: false };
  if (step === null || (memo.announced !== null && step >= memo.announced)) return { memo: next };
  const notice: NoticeInit =
    step <= 5
      ? { key, tone: "critical", icon: "!", title: "Battery critically low", text: `${b.level}% left — save your game` }
      : { key, tone: "warn", icon: "!", title: "Battery low", text: step <= 10 ? `${b.level}% left — plug in soon` : `${b.level}% left` };
  return { memo: { ...next, announced: step }, notice };
}

type WebBattery = { level: number; charging: boolean; addEventListener: (e: string, f: () => void) => void };

/** Starts watching the battery (where the platform reports it); call once at startup. */
export function watchBattery(): void {
  const nav = navigator as Navigator & { getBattery?: () => Promise<WebBattery> };
  let memo = freshMemo;
  nav
    .getBattery?.()
    .then((b) => {
      const update = () => {
        const state: BatteryState = { level: Math.round(b.level * 100), charging: b.charging };
        view.put(paths.battery, state);
        const r = batteryAlert(memo, state);
        memo = r.memo;
        // Only while kasetka is on screen; over a game the native side shows it.
        if (r.notice && document.visibilityState === "visible") view.notify(r.notice);
      };
      update();
      b.addEventListener("levelchange", update);
      b.addEventListener("chargingchange", update);
    })
    .catch(() => {});
}
