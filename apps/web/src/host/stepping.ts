import { cue, haptic } from "../shared/feedback";
import * as view from "./view";

/** A hint shown when a step goes nowhere, at most this many times per hint ever (then it is assumed learned). */
const HINT_LIMIT = 3;
const HINTS_KEY = "kasetka.hints";

function hintOnce(text: string): void {
  try {
    const seen = JSON.parse(localStorage.getItem(HINTS_KEY) ?? "{}") as Record<string, number>;
    if ((seen[text] ?? 0) >= HINT_LIMIT) return;
    seen[text] = (seen[text] ?? 0) + 1;
    localStorage.setItem(HINTS_KEY, JSON.stringify(seen));
  } catch {}
  view.notify({ text, tone: "info", icon: "i", key: "hint" });
}

/**
 * Steps the filter row or the category, and gives the feel of it: a tick for a filter, a heavier click for a
 * category, a double bump when it wrapped round or had nowhere to go (then also `hint`, the first few times).
 */
export function stepWithFeedback(what: "filter" | "shelf", delta: number, hint?: string): void {
  const result = what === "filter" ? view.stepFilter(delta) : view.stepShelf(delta);
  if (result === "none") {
    haptic("double");
    cue({ cue: "bump", what, delta });
    if (hint) hintOnce(hint);
    return;
  }
  haptic(result === "wrapped" ? "double" : what === "filter" ? "tick" : "heavy");
  cue({ cue: what, delta, wrapped: result === "wrapped" });
  if (result === "wrapped" && hint) hintOnce(hint);
}
