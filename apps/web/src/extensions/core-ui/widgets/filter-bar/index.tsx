import { useBoundProp } from "@json-render/react";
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
    if (props.filters.length === 0) return null;
    return (
      <div
        data-gesture-owner="x"
        className={css({ position: "absolute", top: "24px", left: 0, right: 0, zIndex: 2, display: "flex", alignItems: "center", gap: "0", height: "22px", paddingInline: "1", overflowX: "auto", scrollbarWidth: "none", fontSize: "xs" })}
        style={{ touchAction: "pan-x", background: "color-mix(in srgb, var(--k-bar) 20%, #000)", boxShadow: "0 1px 0 var(--k-bar-edge)" }}
      >
        {props.prevButton && props.nextButton && <PairHint prev={props.prevButton} next={props.nextButton} />}
        {props.filters.map((f) => {
          const active = f.id === (value ?? "");
          return (
            <button
              key={f.id || "all"}
              type="button"
              onClick={() => setValue(f.id)}
              className={css({ flex: "none", display: "inline-flex", alignItems: "center", gap: "1.5", height: "22px", border: "none", outline: "none", borderRadius: "0", paddingInline: "2.5", fontFamily: "body", fontSize: "xs", cursor: "pointer", transition: "background 160ms, color 160ms, box-shadow 160ms" })}
              style={
                active
                  ? { background: "rgba(255,255,255,0.08)", color: "var(--k-bar-fg)", fontWeight: 700, boxShadow: "inset 0 -2px 0 var(--k-accent)" }
                  : { background: "transparent", color: "var(--k-bar-fg)", opacity: 0.55 }
              }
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
