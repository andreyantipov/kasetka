/**
 * Feedback for moves the player makes with buttons: a vibration (the device's own predefined effects) and a cue
 * that widgets animate on. One place decides what each outcome feels like:
 *   tick   — a small step (the filter row)
 *   heavy  — a big step (a category), or a hold that just counted
 *   double — nothing to do / wrapped around (a "bump")
 */
export type Haptic = "tick" | "click" | "heavy" | "double";

/** Window event widgets listen to (detail: Cue). */
export const CUE_EVENT = "kasetka:cue";
export type Cue =
  | { cue: "filter"; delta: number; wrapped: boolean }
  | { cue: "shelf"; delta: number; wrapped: boolean }
  | { cue: "bump"; what: "filter" | "shelf"; delta: number };

/** Window event of a shoulder being held (detail: HoldCue): start, then done or cancel. */
export const HOLD_EVENT = "kasetka:hold";
export interface HoldCue {
  button: string;
  phase: "start" | "done" | "cancel";
  /** How long the hold takes in total (ms). */
  ms: number;
}

export function haptic(kind: Haptic): void {
  try {
    window.KasetkaNative?.haptic?.(kind);
  } catch {}
}

export function cue(c: Cue): void {
  window.dispatchEvent(new CustomEvent(CUE_EVENT, { detail: c }));
}
