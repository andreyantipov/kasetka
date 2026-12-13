import { useBoundProp } from "@json-render/react";
import { ButtonHint, Icon, ListRow, SectionLabel, Surface, widget } from "@kasetka/sdk";
import { useEffect, useRef } from "react";
import { z } from "zod";
import { rowsOf } from "./rows";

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
