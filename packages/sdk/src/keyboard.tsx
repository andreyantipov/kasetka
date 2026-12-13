import { useBoundProp } from "@json-render/react";
import type { CSSProperties } from "react";
import { z } from "zod";
import { ButtonHint, Surface } from "./components";
import { widget } from "./extension";

/** The on-screen keyboard: rows of keys; specials are named in braces. */
export const KEYS: ReadonlyArray<ReadonlyArray<string>> = [
  ["1", "2", "3", "4", "5", "6", "7", "8", "9", "0"],
  ["q", "w", "e", "r", "t", "y", "u", "i", "o", "p"],
  ["a", "s", "d", "f", "g", "h", "j", "k", "l", "-"],
  ["{shift}", "z", "x", "c", "v", "b", "n", "m", "_", "{del}"],
  ["{sym}", "@", ".", "{space}", "!", "?", "#", "{done}"],
];
export const SYMBOLS: ReadonlyArray<ReadonlyArray<string>> = [
  ["1", "2", "3", "4", "5", "6", "7", "8", "9", "0"],
  ["!", "@", "#", "$", "%", "^", "&", "*", "(", ")"],
  ["~", "`", "+", "=", "[", "]", "{", "}", "|", "\\"],
  ["{shift}", "<", ">", "/", ":", ";", "'", "\"", ",", "{del}"],
  ["{sym}", "-", "_", "{space}", ".", "?", "€", "{done}"],
];
export interface KeyState {
  row: number;
  col: number;
  shift: boolean;
  symbols: boolean;
}
export const keyboardOf = (k: KeyState) => (k.symbols ? SYMBOLS : KEYS);
/** The key under the cursor (the column clamped to a shorter row). */
export function keyAt(k: KeyState): string {
  const rows = keyboardOf(k);
  const row = rows[Math.max(0, Math.min(rows.length - 1, k.row))];
  return row[Math.max(0, Math.min(row.length - 1, k.col))];
}
/** What a key types (letters follow shift); specials type nothing. */
export const isSpecial = (key: string): boolean => key.length > 1 && key.startsWith("{") && key.endsWith("}");
export const typed = (key: string, shift: boolean): string => (isSpecial(key) ? "" : shift ? key.toUpperCase() : key);

/** The cursor moved by rows and columns, wrapping around (the column clamped to the new row). */
export function keyMoved(k: KeyState, rows: number, cols: number): KeyState {
  const grid = keyboardOf(k);
  const row = (((k.row + rows) % grid.length) + grid.length) % grid.length;
  const len = grid[row].length;
  const col = (((Math.min(k.col, len - 1) + cols) % len) + len) % len;
  return { ...k, row, col };
}

export const FRESH_KEY: KeyState = { row: 1, col: 0, shift: false, symbols: false };

const keyLabel: Record<string, string> = { "{shift}": "⇧", "{del}": "⌫", "{space}": "space", "{done}": "Done", "{sym}": "#+=" };


/** The keyboard as a plain component: a field and a grid of keys; `onKey` gets the tapped key's row and column. */
export function KeyboardPanel(props: {
  title?: string | null;
  text: string;
  k: KeyState;
  secret?: boolean | null;
  hints?: boolean | null;
  active?: boolean | null;
  onKey?: (row: number, col: number) => void;
  style?: CSSProperties;
}) {
  const { k, text } = props;
  const rows = keyboardOf(k);
  return (
    <Surface
      variant="glass"
      style={{ position: "absolute", left: "50%", bottom: "var(--k-edge)", transform: "translateX(-50%)", width: "min(600px, 96vw)", padding: "var(--k-space-md)", fontSize: "var(--k-text-body)", ...props.style }}
    >
      {props.title && <div style={{ fontWeight: 700, padding: "0 var(--k-space-xs) var(--k-space-sm)" }}>{props.title}</div>}
      <div
        style={{
          display: "flex",
          alignItems: "center",
          minHeight: 28,
          padding: "0 var(--k-space-md)",
          marginBottom: "var(--k-space-md)",
          borderRadius: "var(--k-radius-md)",
          background: "var(--k-highlight)",
          fontSize: "var(--k-text-title)",
          overflow: "hidden",
          whiteSpace: "nowrap",
        }}
      >
        {props.secret ? "•".repeat(text.length) : text}
        <span style={{ width: 2, height: "1.1em", marginLeft: 1, background: "var(--k-accent)", animation: "k-blink 1s steps(1) infinite" }} />
      </div>
      <style>{"@keyframes k-blink { 50% { opacity: 0 } }"}</style>
      <div style={{ display: "flex", flexDirection: "column", gap: 4 }}>
        {rows.map((row, r) => (
          <div key={r} style={{ display: "flex", gap: 4 }}>
            {row.map((key, c) => {
              const on = props.active !== false && r === Math.min(k.row, rows.length - 1) && c === Math.min(k.col, row.length - 1);
              const wide = key === "{space}" ? 3 : isSpecial(key) ? 1.5 : 1;
              const lit = (key === "{shift}" && k.shift) || (key === "{sym}" && k.symbols);
              return (
                <div
                  key={key + c}
                  onClick={() => props.onKey?.(r, c)}
                  style={{
                    flex: wide,
                    height: 30,
                    display: "grid",
                    placeItems: "center",
                    borderRadius: "var(--k-radius-sm)",
                    cursor: "pointer",
                    background: on ? "var(--k-accent)" : lit ? "color-mix(in srgb, var(--k-accent) 35%, transparent)" : "var(--k-highlight)",
                    color: on ? "var(--k-on-accent)" : undefined,
                    transition: "background-color var(--k-motion-fast)",
                  }}
                >
                  {keyLabel[key] ?? (k.shift ? key.toUpperCase() : key)}
                </div>
              );
            })}
          </div>
        ))}
      </div>
      {props.hints !== false && (
        <div style={{ display: "flex", gap: "var(--k-space-xs)", marginTop: "var(--k-space-md)" }}>
          <ButtonHint button="a" label="Type" />
          <ButtonHint button="x" label="Delete" />
          <ButtonHint button="y" label="Shift" />
          <span style={{ flex: 1 }} />
          <ButtonHint button="b" label="Cancel" />
          <ButtonHint button="start" label="Done" />
        </div>
      )}
    </Surface>
  );
}

/**
 * An on-screen keyboard for the gamepad: a field and a grid of keys. The D-pad moves (`key`, $bindState), A types the
 * highlighted key; the actions do the typing, so the spec decides the buttons. A tap on a key highlights it and
 * emits `press`.
 */
export const Keyboard = widget(
  {
    props: z.object({
      title: z.string().nullable(),
      /** The text typed so far ($bindState). */
      text: z.string().nullable(),
      /** Cursor and modes: { row, col, shift, symbols } ($bindState). */
      key: z.object({ row: z.number(), col: z.number(), shift: z.boolean(), symbols: z.boolean() }).nullable(),
      /** Show the text as dots. */
      secret: z.boolean().nullable(),
    }),
    events: ["press"],
    description:
      "On-screen keyboard for gamepads: bind `text` and `key` ({row, col, shift, symbols}) with $bindState; the spec's actions move the cursor and type. Tapping a key highlights it and emits `press`.",
  },
  ({ props, emit, bindings }) => {
    const [boundKey, setKey] = useBoundProp(props.key, bindings?.key);
    const k: KeyState = boundKey ?? FRESH_KEY;
    return (
      <KeyboardPanel
        title={props.title}
        text={props.text ?? ""}
        k={k}
        secret={props.secret}
        onKey={(row, col) => {
          setKey({ ...k, row, col });
          setTimeout(() => emit("press"), 0);
        }}
      />
    );
  },
);
