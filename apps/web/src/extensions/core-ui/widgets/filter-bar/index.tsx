import { useBoundProp } from "@json-render/react";
import { useCallback, useRef } from "react";
import { pop, shake, useCue } from "../../../../shared/feedback-hooks";
import { Icon, widget } from "@kasetka/sdk";
import { css } from "styled-system/css";
import { z } from "zod";

/** Platform filter of the open shelf: All · Android · GB · …, shown only when the shelf mixes platforms. */
export const FilterBar = widget(
  {
    props: z.object({
      filters: z.array(z.object({ id: z.string(), title: z.string(), count: z.number() })),
      value: z.string().nullable(),
      /** The open shelf's search (bind to /library/current/query); shown in the Search chip. */
      query: z.string().nullable().optional(),
    }),
    events: ["search"],
    description:
      "Row under the bar: a Search chip (emits `search`; shows `query`, bound to /library/current/query), then the shelf's filter chips (bind `filters` to /library/current/filters and `value` with $bindState to /focus/filter) when it has two or more. Tapping a chip filters.",
  },
  ({ props, bindings, emit }) => {
    const [value, setValue] = useBoundProp(props.value, bindings?.value);
    const row = useRef<HTMLDivElement>(null);
    useCue(
      useCallback((c) => {
        if (c.cue === "filter") {
          const el = row.current?.querySelector("[data-active]");
          pop(el);
          el?.scrollIntoView({ inline: "nearest", block: "nearest", behavior: "smooth" });
        }
        if (c.cue === "bump" && c.what === "filter") shake(row.current, c.delta);
      }, []),
    );
    return (
      <div
        ref={row}
        data-gesture-owner="x"
        className={css({ position: "absolute", top: "calc(var(--k-bar-h) + var(--k-edge))", left: "var(--k-edge)", right: "var(--k-edge)", zIndex: 2, display: "flex", alignItems: "center", gap: "1", overflowX: "auto", scrollbarWidth: "none", fontSize: "xs" })}
        style={{ touchAction: "pan-x" }}
      >
        <button
          type="button"
          data-active={props.query ? true : undefined}
          onClick={() => emit("search")}
          className={css({ flex: "none", display: "inline-flex", alignItems: "center", gap: "1.5", height: "var(--k-row)", border: "none", outline: "none", borderRadius: "full", paddingInline: "2.5", fontFamily: "body", fontSize: "xs", cursor: "pointer" })}
          style={props.query ? { background: "var(--k-pill-dark)", color: "var(--k-pill-dark-fg)", fontWeight: 700 } : { background: "var(--k-pill)", color: "var(--k-muted)" }}
        >
          <Icon name="search" size={12} />
          {props.query || "Search"}
        </button>
        {props.filters.map((f) => {
          const active = f.id === (value ?? "");
          return (
            <button
              key={f.id || "all"}
              type="button"
              data-active={active || undefined}
              onClick={() => setValue(f.id)}
              // As tall as the footer's items (20px), so top and bottom match.
              className={css({ flex: "none", display: "inline-flex", alignItems: "center", gap: "1.5", height: "var(--k-row)", border: "none", outline: "none", borderRadius: "full", paddingInline: "2.5", fontFamily: "body", fontSize: "xs", cursor: "pointer", transition: "background 160ms, color 160ms, box-shadow 120ms" })}
              style={{
                ...(active ? { background: "var(--k-pill-dark)", color: "var(--k-pill-dark-fg)", fontWeight: 700 } : { background: "var(--k-pill)", color: "var(--k-muted)" }),
              }}
            >
              {f.title}
              <span style={{ opacity: 0.6, fontWeight: 400 }}>{f.count}</span>
            </button>
          );
        })}
      </div>
    );
  },
);
