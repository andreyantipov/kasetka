import { type RefObject, useEffect, useState } from "react";
import { CUE_EVENT, type Cue, HOLD_EVENT, type HoldCue } from "./feedback";

/** Calls `on` for every feedback cue (a step, a bump). */
export function useCue(on: (c: Cue) => void): void {
  useEffect(() => {
    const f = (e: Event) => on((e as CustomEvent<Cue>).detail);
    window.addEventListener(CUE_EVENT, f);
    return () => window.removeEventListener(CUE_EVENT, f);
  }, [on]);
}

/** The shoulder being held now: its direction (-1 for L1, +1 for R1), phase and length; null when none. */
export function useHold(): { dir: number; phase: HoldCue["phase"]; ms: number } | null {
  const [hold, setHold] = useState<{ dir: number; phase: HoldCue["phase"]; ms: number } | null>(null);
  useEffect(() => {
    let clear: ReturnType<typeof setTimeout> | undefined;
    const f = (e: Event) => {
      const h = (e as CustomEvent<HoldCue>).detail;
      clearTimeout(clear);
      setHold({ dir: h.button === "l1" ? -1 : 1, phase: h.phase, ms: h.ms });
      if (h.phase !== "start") clear = setTimeout(() => setHold(null), 320);
    };
    window.addEventListener(HOLD_EVENT, f);
    return () => {
      window.removeEventListener(HOLD_EVENT, f);
      clearTimeout(clear);
    };
  }, []);
  return hold;
}

/** A short pop (a step landed here) or shake (a bump: nothing there) on an element. */
export function pop(el: Element | null | undefined): void {
  el?.animate([{ transform: "scale(1)" }, { transform: "scale(1.14)" }, { transform: "scale(1)" }], { duration: 240, easing: "cubic-bezier(.2,.9,.3,1.2)" });
}
export function shake(el: Element | null | undefined, dir = 1): void {
  el?.animate(
    [{ transform: "translateX(0)" }, { transform: `translateX(${6 * dir}px)` }, { transform: `translateX(${-3 * dir}px)` }, { transform: "translateX(0)" }],
    { duration: 260, easing: "ease-out" },
  );
}
export type { RefObject };

/**
 * While L1/R1 is held: which of `ids` the hold will open (the neighbour of `value` that way), and a bar to put
 * under it that fills over the hold — starting after 150 ms, so a tap never flashes it — and fades when it counts.
 */
export function useHoldTarget(ids: ReadonlyArray<string>, value: string | null | undefined) {
  const hold = useHold();
  const [filling, setFilling] = useState(false);
  useEffect(() => {
    if (hold?.phase !== "start") return setFilling(hold?.phase === "done");
    setFilling(false);
    const f = requestAnimationFrame(() => requestAnimationFrame(() => setFilling(true)));
    return () => cancelAnimationFrame(f);
  }, [hold?.phase, hold?.dir]);
  const n = ids.length;
  const at = Math.max(0, ids.indexOf(value ?? ""));
  const target = hold && n > 1 ? ids[(((at + hold.dir) % n) + n) % n] : null;
  const bar = (id: string) => {
    if (id !== target || !hold) return null;
    const transition =
      hold.phase === "start" ? `width ${hold.ms - 150}ms linear 150ms` : hold.phase === "cancel" ? "width 120ms ease-out" : "opacity 250ms ease-out 80ms";
    return (
      <span
        aria-hidden
        data-hold-bar
        style={{
          position: "absolute",
          left: 0,
          bottom: 0,
          height: 2,
          pointerEvents: "none",
          background: "var(--k-accent)",
          width: filling && hold.phase !== "cancel" ? "100%" : "0%",
          opacity: hold.phase === "done" ? 0 : 1,
          transition,
        }}
      />
    );
  };
  return { target, bar, filling: filling && hold?.phase === "start" };
}
