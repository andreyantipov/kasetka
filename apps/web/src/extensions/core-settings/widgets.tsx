import { useBoundProp } from "@json-render/react";
import { ButtonHint, Icon, ListRow, SectionLabel, Surface, widget } from "@kasetka/sdk";
import { useEffect, useRef } from "react";
import { z } from "zod";
import { isSpecial, keyboardOf, type KeyState, rowsOf } from "./rows";

const anyState = z.any().nullable();

/**
 * A settings page as a list in the middle of the screen (Bluetooth, Wi-Fi): a heading, rows with an icon, a title and
 * a quiet state, and at the bottom what A and X do on the highlighted row. Rows come from rows.ts, the same model the
 * actions use.
 */
export const SettingsList = widget(
  {
    props: z.object({
      kind: z.enum(["bluetooth", "wifi"]),
      title: z.string(),
      /** Bind to /bluetooth. */
      bluetooth: anyState,
      /** Bind to /wifi. */
      wifi: anyState,
      /** Highlighted row ($bindState). */
      index: z.number().nullable(),
    }),
    events: ["select"],
    description:
      "A settings page (kind bluetooth or wifi) as a centered list: bind `bluetooth` to /bluetooth, `wifi` to /wifi, `index` ($bindState) to the highlighted row. Tapping a row highlights it and emits `select`.",
  },
  ({ props, emit, bindings }) => {
    const [bound, setIndex] = useBoundProp(props.index, bindings?.index);
    const rows = rowsOf(props.kind, props.bluetooth, props.wifi);
    const index = Math.max(0, Math.min(rows.length - 1, bound ?? 0));
    const list = useRef<HTMLDivElement>(null);
    useEffect(() => {
      list.current?.querySelector<HTMLElement>(`[data-row="${index}"]`)?.scrollIntoView({ block: "nearest" });
    }, [index]);
    const row = rows[index];
    return (
      <Surface
        variant="glass"
        style={{
          position: "absolute",
          top: "50%",
          left: "50%",
          transform: "translate(-50%, -50%)",
          width: "min(380px, 90vw)",
          maxHeight: "calc(100vh - 2 * var(--k-bar-h))",
          display: "flex",
          flexDirection: "column",
          padding: "var(--k-space-sm)",
          fontSize: "var(--k-text-title)",
        }}
      >
        <div style={{ display: "flex", alignItems: "center", gap: "var(--k-space-md)", padding: "var(--k-space-sm) var(--k-space-md)", fontWeight: 700 }}>
          <Icon name={props.kind === "bluetooth" ? "bluetooth" : "wifi-high"} size={16} />
          {props.title}
        </div>
        <div ref={list} style={{ overflowY: "auto", scrollbarWidth: "none", minHeight: 0 }}>
          {rows.map((r, i) => (
            <div key={r.key}>
              {r.section && <SectionLabel style={{ marginTop: "var(--k-space-xs)" }}>{r.section}</SectionLabel>}
              <ListRow
                data-row={i}
                focused={i === index}
                leading={<Icon name={r.icon} size={16} />}
                title={r.title}
                trailing={r.detail ? <span style={{ fontSize: "var(--k-text-caption)", opacity: 0.75 }}>{r.detail}</span> : undefined}
                onClick={() => {
                  setIndex(i);
                  setTimeout(() => emit("select"), 0);
                }}
              />
            </div>
          ))}
        </div>
        <div style={{ display: "flex", gap: "var(--k-space-xs)", padding: "var(--k-space-sm) var(--k-space-xs) var(--k-space-xs)" }}>
          {row?.a && <ButtonHint button="a" label={row.a.label} />}
          {row?.x && <ButtonHint button="x" label={row.x.label} />}
          <span style={{ flex: 1 }} />
          <ButtonHint button="b" label="Back" />
        </div>
      </Surface>
    );
  },
);

const keyLabel: Record<string, string> = { "{shift}": "⇧", "{del}": "⌫", "{space}": "space", "{done}": "Done", "{sym}": "#+=" };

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
    const k: KeyState = boundKey ?? { row: 1, col: 0, shift: false, symbols: false };
    const rows = keyboardOf(k);
    const text = props.text ?? "";
    return (
      <Surface
        variant="glass"
        style={{ position: "absolute", left: "50%", bottom: "var(--k-edge)", transform: "translateX(-50%)", width: "min(600px, 96vw)", padding: "var(--k-space-md)", fontSize: "var(--k-text-body)" }}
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
                const on = r === Math.min(k.row, rows.length - 1) && c === Math.min(k.col, row.length - 1);
                const wide = key === "{space}" ? 3 : isSpecial(key) ? 1.5 : 1;
                const lit = (key === "{shift}" && k.shift) || (key === "{sym}" && k.symbols);
                return (
                  <div
                    key={key + c}
                    onClick={() => {
                      setKey({ ...k, row: r, col: c });
                      setTimeout(() => emit("press"), 0);
                    }}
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
        <div style={{ display: "flex", gap: "var(--k-space-xs)", marginTop: "var(--k-space-md)" }}>
          <ButtonHint button="a" label="Type" />
          <ButtonHint button="x" label="Delete" />
          <ButtonHint button="y" label="Shift" />
          <span style={{ flex: 1 }} />
          <ButtonHint button="b" label="Cancel" />
          <ButtonHint button="start" label="Done" />
        </div>
      </Surface>
    );
  },
);
