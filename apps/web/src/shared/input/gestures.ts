import type { Gesture } from "@kasetka/sdk";

/** Thresholds in CSS pixels / milliseconds. */
export const SWIPE = 48;
export const LONG_PRESS = 550;
const SLOP = 10;

export interface Point {
  x: number;
  y: number;
}

/** What a finished touch was, from where it started and ended; null for a tap or an unclear move. */
export function classify(start: Point, end: Point): Exclude<Gesture, "longPress"> | null {
  const dx = end.x - start.x;
  const dy = end.y - start.y;
  if (Math.hypot(dx, dy) < SWIPE) return null;
  if (Math.abs(dx) > Math.abs(dy) * 1.3) return dx < 0 ? "swipeLeft" : "swipeRight";
  if (Math.abs(dy) > Math.abs(dx) * 1.3) return dy < 0 ? "swipeUp" : "swipeDown";
  return null;
}

const axisOf = (g: Gesture) => (g === "swipeLeft" || g === "swipeRight" ? "x" : "y");

/**
 * Recognizes gestures on `el` and reports them. A touch that starts inside an element with
 * data-gesture-owner="x" | "y" | "xy" leaves swipes along those axes to that element. A long press swallows the
 * click that would follow, so it does not also tap.
 */
export function watchGestures(el: HTMLElement, report: (g: Gesture) => void): () => void {
  let start: (Point & { owner: string; id: number }) | null = null;
  let timer: ReturnType<typeof setTimeout> | undefined;
  let longPressed = false;

  const down = (e: PointerEvent) => {
    if (!e.isPrimary) return;
    const owner = (e.target as Element | null)?.closest?.("[data-gesture-owner]")?.getAttribute("data-gesture-owner") ?? "";
    start = { x: e.clientX, y: e.clientY, owner, id: e.pointerId };
    longPressed = false;
    clearTimeout(timer);
    timer = setTimeout(() => {
      if (!start) return;
      longPressed = true;
      report("longPress");
    }, LONG_PRESS);
  };
  const move = (e: PointerEvent) => {
    if (start && e.pointerId === start.id && Math.hypot(e.clientX - start.x, e.clientY - start.y) > SLOP) clearTimeout(timer);
  };
  const up = (e: PointerEvent) => {
    clearTimeout(timer);
    if (!start || e.pointerId !== start.id) return;
    const g = longPressed ? null : classify(start, { x: e.clientX, y: e.clientY });
    if (g && !start.owner.includes(axisOf(g))) report(g);
    start = null;
  };
  const cancel = () => {
    clearTimeout(timer);
    start = null;
  };
  const click = (e: MouseEvent) => {
    if (!longPressed) return;
    longPressed = false;
    e.stopPropagation();
    e.preventDefault();
  };
  // The browser's own long-press menu would fight ours.
  const menu = (e: Event) => e.preventDefault();
  el.addEventListener("contextmenu", menu);
  el.addEventListener("pointerdown", down);
  el.addEventListener("pointermove", move);
  el.addEventListener("pointerup", up);
  el.addEventListener("pointercancel", cancel);
  el.addEventListener("click", click, true);
  return () => {
    clearTimeout(timer);
    el.removeEventListener("contextmenu", menu);
    el.removeEventListener("pointerdown", down);
    el.removeEventListener("pointermove", move);
    el.removeEventListener("pointerup", up);
    el.removeEventListener("pointercancel", cancel);
    el.removeEventListener("click", click, true);
  };
}
