import { HOLD_EVENT, type HoldCue } from "../feedback";

/** One input vocabulary for the whole UI: native gamepad, keyboard (dev) and touch map onto it. */
/** Same names as @kasetka/sdk Button. */
export type Button =
  | "a" | "b" | "x" | "y"
  | "l1" | "r1" | "l2" | "r2"
  | "start" | "select"
  | "up" | "down" | "left" | "right";

/** A shoulder held down rather than tapped (Hold in @kasetka/sdk). */
export type Hold = "l1Hold" | "r1Hold";
export type Press = Button | Hold;

export interface PadEvent {
  type: "button";
  button: Button;
  pressed: boolean;
}

/** Returns false to pass the press to the screen below (e.g. a menu that is closing). */
type Listener = (button: Press) => void | false;

/**
 * Who gets a press: the top screen first (e.g. an open menu), else the ones under it. Listeners that name their
 * element are ordered by where it is in the page — screens stack in document order, so the last one is on top — and
 * the others by when they were added; a listener re-added on a re-render keeps its place.
 */
const listeners: Array<{ listener: Listener; element?: Element }> = [];

export function onPress(listener: Listener, element?: Element | null): () => void {
  const entry = { listener, element: element ?? undefined };
  listeners.push(entry);
  return () => {
    const i = listeners.lastIndexOf(entry);
    if (i >= 0) listeners.splice(i, 1);
  };
}

/** Top first: a later element in the page before an earlier one; without elements, the last added first. */
function topFirst(): Listener[] {
  const order = listeners.map((entry, i) => ({ ...entry, i }));
  order.sort((x, y) => {
    if (x.element && y.element && x.element !== y.element) {
      const pos = x.element.compareDocumentPosition(y.element);
      if (pos & Node.DOCUMENT_POSITION_FOLLOWING) return 1; // y comes later in the page: y is on top
      if (pos & Node.DOCUMENT_POSITION_PRECEDING) return -1;
    }
    return y.i - x.i;
  });
  return order.map((e) => e.listener);
}

/** Presses a button as if on the gamepad (e.g. tapping a hint that shows it). */
export function press(button: Press): void {
  // Announced to anything drawing buttons (hint icons animate the press); see PRESS_EVENT in @kasetka/sdk.
  window.dispatchEvent(new CustomEvent("kasetka:press", { detail: button }));
  for (const listener of topFirst()) if (listener(button) !== false) return;
}

const keyboard: Record<string, Button> = {
  ArrowUp: "up",
  ArrowDown: "down",
  ArrowLeft: "left",
  ArrowRight: "right",
  Enter: "a",
  Escape: "b",
  q: "l1",
  e: "r1",
  "1": "l2",
  "3": "r2",
  x: "x",
  y: "y",
  m: "start",
  Tab: "start",
  r: "select",
};

/** How long a shoulder must stay down to count as held. */
export const HOLD_MS = 450;
const shoulders = new Set<Button>(["l1", "r1"]);
const holdCue = (detail: HoldCue) => window.dispatchEvent(new CustomEvent(HOLD_EVENT, { detail }));
const down = new Map<Button, { timer: ReturnType<typeof setTimeout>; held: boolean }>();

/**
 * A button went down or up. Most buttons act on the way down; a shoulder waits: released before HOLD_MS it is a tap
 * (`r1`), kept down it is a hold (`r1Hold`, sent at HOLD_MS, and the release then does nothing).
 */
export function pad(button: Button, pressed: boolean): void {
  if (!shoulders.has(button)) {
    if (pressed) press(button);
    return;
  }
  const state = down.get(button);
  if (pressed) {
    if (state) return; // key repeat
    const s = { held: false, timer: setTimeout(() => {
      s.held = true;
      holdCue({ button, phase: "done", ms: HOLD_MS });
      press(`${button}Hold` as Hold);
    }, HOLD_MS) };
    down.set(button, s);
    holdCue({ button, phase: "start", ms: HOLD_MS });
    return;
  }
  if (!state) return;
  clearTimeout(state.timer);
  down.delete(button);
  if (!state.held) {
    holdCue({ button, phase: "cancel", ms: HOLD_MS });
    press(button);
  }
}

/** Called by the Android shell (GamepadForwarder.kt) and, in a browser, by the keyboard. */
export function installPad(): void {
  window.kasetka = {
    ...window.kasetka,
    onPad: (event: PadEvent) => pad(event.button, event.pressed),
    onBack: () => press("b"),
    // A handheld button (AYA) pressed in any app brought kasetka to the front: open its menu, like Start.
    onSystemKey: () => press("start"),
  };
  window.addEventListener("keydown", (e) => {
    const button = keyboard[e.key];
    if (!button || e.repeat) return;
    e.preventDefault();
    pad(button, true);
  });
  window.addEventListener("keyup", (e) => {
    const button = keyboard[e.key];
    if (button) pad(button, false);
  });
}

declare global {
  interface Window {
    kasetka?: {
      onPad?: (event: PadEvent) => void;
      onBack?: () => void;
      onSystemKey?: (key: string) => void;
      onResume?: () => void;
      onNet?: (id: string, ok: boolean, payload: string) => void;
      /** Bluetooth or Wi-Fi changed (Connectivity.kt): read them again. */
      onConnectivity?: () => void;
    };
  }
}
