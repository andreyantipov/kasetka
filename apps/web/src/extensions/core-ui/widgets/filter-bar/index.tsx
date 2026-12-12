import { useBoundProp } from "@json-render/react";
import { useCallback, useRef } from "react";
import { pop, shake, useCue, useHold } from "../../../../shared/feedback-hooks";
import { type Button, button, type Direction, DpadIcon, Hint, widget } from "@kasetka/sdk";
import { css } from "styled-system/css";
import { z } from "zod";

/** Platform filter of the open shelf: All · Android · GB · …, shown only when the shelf mixes platforms. */
export const FilterBar = widget(
  {
    props: z.object({
      filters: z.array(z.object({ id: z.string(), title: z.string(), count: z.number() })),
      value: z.string().nullable(),
      prevButton: button.nullable(),
      nextButton: button.nullable(),
    }),
    description:
      "Row of platform chips under the bar (bind `filters` to /library/current/filters and `value` with $bindState to /focus/filter). Hidden when the shelf has one platform. Tapping a chip filters.",
  },
  ({ props, bindings }) => {
    const [value, setValue] = useBoundProp(props.value, bindings?.value);
    const row = useRef<HTMLDivElement>(null);
    // A shoulder just went down: ring the chip a tap would move to (the tap itself lands on release).
    const hold = useHold();
    const at = Math.max(0, props.filters.findIndex((f) => f.id === (value ?? "")));
    const n = props.filters.length;
    const next = hold?.phase === "start" && n > 1 ? props.filters[(((at + hold.dir) % n) + n) % n].id : null;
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
    if (props.filters.length === 0) return null;
    return (
      <div
        ref={row}
        data-gesture-owner="x"
        className={css({ position: "absolute", top: "calc(var(--k-bar-h) + var(--k-edge))", left: "var(--k-edge)", right: "var(--k-edge)", zIndex: 2, display: "flex", alignItems: "center", gap: "1", overflowX: "auto", scrollbarWidth: "none", fontSize: "xs" })}
        style={{ touchAction: "pan-x" }}
      >
        {props.prevButton && props.nextButton && <PairHint prev={props.prevButton} next={props.nextButton} />}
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
                boxShadow: f.id === next ? "inset 0 0 0 1.5px var(--k-accent)" : "none",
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

const directions: ReadonlyArray<string> = ["up", "down", "left", "right"];
/** One icon for the pair: a D-pad with both arms lit, or "L2 R2". */
function PairHint({ prev, next }: { prev: Button; next: Button }) {
  const style = { color: "var(--k-fg)", paddingInline: "0.25rem", fontSize: "0.85rem", opacity: 0.8 };
  if (directions.includes(prev) && directions.includes(next)) {
    return (
      <span style={{ display: "inline-flex", color: "var(--k-fg)", paddingInline: "0.4rem" }}>
        <DpadIcon lit={[prev as Direction, next as Direction]} size={18} />
      </span>
    );
  }
  return (
    <span style={{ display: "inline-flex" }}>
      <Hint button={prev} style={{ ...style, paddingInline: "0.15rem" }} />
      <Hint button={next} style={{ ...style, paddingInline: "0.15rem" }} />
    </span>
  );
}
