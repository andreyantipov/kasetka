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

type Listener = (button: Button) => void;

const listeners = new Set<Listener>();

export function onPress(listener: Listener): () => void {
  listeners.add(listener);
  return () => listeners.delete(listener);
}

function press(button: Button): void {
  for (const listener of listeners) listener(button);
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
};

/** Called by the Android shell (GamepadForwarder.kt) and, in a browser, by the keyboard. */
export function installPad(): void {
  window.kasetka = {
    ...window.kasetka,
    onPad: (event: PadEvent) => {
      if (event.pressed) press(event.button);
    },
    onBack: () => press("b"),
  };
  window.addEventListener("keydown", (e) => {
    const button = keyboard[e.key];
    if (button && !e.repeat) press(button);
  });
}

declare global {
  interface Window {
    kasetka?: {
      onPad?: (event: PadEvent) => void;
      onBack?: () => void;
      onResume?: () => void;
    };
  }
}
