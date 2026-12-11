/** One input vocabulary for the whole UI: native gamepad, keyboard (dev) and touch map onto it. */
/** Same names as @kasetka/sdk Button. */
export type Button =
  | "a" | "b" | "x" | "y"
  | "l1" | "r1" | "l2" | "r2"
  | "start" | "select"
  | "up" | "down" | "left" | "right";

export interface PadEvent {
  type: "button";
  button: Button;
  pressed: boolean;
}

/** Returns false to pass the press to the screen below (e.g. a menu that is closing). */
type Listener = (button: Button) => void | false;

/** A stack: the most recently added listener (the top screen, e.g. an open menu) gets presses first. */
const listeners: Listener[] = [];

export function onPress(listener: Listener): () => void {
  listeners.push(listener);
  return () => {
    const i = listeners.lastIndexOf(listener);
    if (i >= 0) listeners.splice(i, 1);
  };
}

/** Presses a button as if on the gamepad (e.g. tapping a hint that shows it). */
export function press(button: Button): void {
  // Announced to anything drawing buttons (hint icons animate the press); see PRESS_EVENT in @kasetka/sdk.
  window.dispatchEvent(new CustomEvent("kasetka:press", { detail: button }));
  for (let i = listeners.length - 1; i >= 0; i--) if (listeners[i](button) !== false) return;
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
  x: "x",
  y: "y",
  m: "start",
  Tab: "start",
  r: "select",
};

/** Called by the Android shell (GamepadForwarder.kt) and, in a browser, by the keyboard. */
export function installPad(): void {
  window.kasetka = {
    ...window.kasetka,
    onPad: (event: PadEvent) => {
      if (event.pressed) press(event.button);
    },
    onBack: () => press("b"),
    // A handheld button (AYA) pressed in any app brought kasetka to the front: open its menu, like Start.
    onSystemKey: () => press("start"),
  };
  window.addEventListener("keydown", (e) => {
    const button = keyboard[e.key];
    if (!button || e.repeat) return;
    e.preventDefault();
    press(button);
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
    };
  }
}
