import { useBoundProp } from "@json-render/react";
import {
  defineExtension,
  type ItemView,
  loadImage,
  paintLabel,
  widget,
} from "@kasetka/sdk";
import { useEffect, useRef } from "react";
import { z } from "zod";
import home from "./home.json";

/**
 * A second layout, written as a third-party extension: the open shelf as a flat grid of covers.
 * It uses only @kasetka/sdk, the shell's state contract (/library/...) and core.ui's widgets — no shell code.
 */

const itemView = z.object({
  id: z.string(),
  label: z.string(),
  kind: z.string(),
  platform: z.string(),
  icon: z.string(),
  cover: z.string(),
  marks: z.array(z.string()).default([]),
  verb: z.string().default(""),
});

/** "var(--k-x)" → its current value, for canvas drawing. */
const css = (v: string) => {
  const m = /^var\((--[\w-]+)\)$/.exec(v);
  return m
    ? getComputedStyle(document.documentElement).getPropertyValue(m[1]).trim()
    : v;
};

const METAL: Record<string, string> = {
  gold: "linear-gradient(155deg, #fff1b8 0%, #e0b23a 28%, #8a5f12 55%, #f3cf63 78%, #a87a1e 100%)",
  silver: "linear-gradient(155deg, #ffffff 0%, #c9cdd6 30%, #7d828c 55%, #e6e9ef 80%, #9aa0aa 100%)",
  clear: "linear-gradient(155deg, rgba(190,180,255,0.9), rgba(120,100,255,0.5))",
};

function Tile({
  item,
  tag,
  selected,
  order,
  finish,
  badges,
  onClick,
}: {
  finish?: string;
  badges: string[];
  item: ItemView;
  tag: string;
  selected: boolean;
  /** Position in the grid: tiles arrive one after another. */
  order: number;
  onClick: () => void;
}) {
  const canvas = useRef<HTMLCanvasElement>(null);
  const tile = useRef<HTMLDivElement>(null);
  useEffect(() => {
    const c = canvas.current;
    if (!c) return;
    const ctx = c.getContext("2d")!;
    let live = true;
    const paint = (
      icon: HTMLImageElement | null,
      cover: HTMLImageElement | null,
    ) =>
      live &&
      paintLabel(ctx, c.width, c.height, {
        label: item.label,
        platform: tag,
        icon,
        cover,
        background: css("var(--k-cart-label)"),
        text: css("var(--k-cart-label-fg)"),
        font: css("var(--k-font)") || "monospace",
        marks: badges,
      });
    paint(null, null);
    Promise.all([loadImage(item.icon), loadImage(item.cover)]).then(
      ([i, co]) => (i || co) && paint(i, co),
    );
    return () => {
      live = false;
    };
  }, [item.label, item.icon, item.cover, badges.join(""), tag]);
  useEffect(() => {
    if (selected)
      tile.current?.scrollIntoView({ block: "nearest", behavior: "smooth" });
  }, [selected]);
  return (
    <div
      ref={tile}
      onClick={onClick}
      style={{
        borderRadius: 10,
        overflow: "hidden",
        transform: selected ? "scale(1.06)" : "none",
        animation: `grid-tile-in 260ms ${Math.min(order, 24) * 22}ms cubic-bezier(0.2, 0.9, 0.3, 1) both`,
        transition: "transform 140ms, box-shadow 140ms",
        // A finish frames the tile in metal: a gold edge with a lit top, like a special-edition box.
        padding: finish ? 4 : 0,
        background: METAL[finish ?? ""] ?? "transparent",
        boxShadow: selected
          ? "0 0 0 3px var(--k-accent), 0 10px 24px rgba(0,0,0,0.35)"
          : "0 2px 6px rgba(0,0,0,0.2)",
        cursor: "pointer",
      }}
    >
      <canvas
        ref={canvas}
        width={240}
        height={320}
        style={{ display: "block", width: "100%", height: "auto", borderRadius: finish ? 7 : 0 }}
      />
    </div>
  );
}

const CoverGrid = widget(
  {
    props: z.object({
      items: z.array(itemView),
      selected: z.number(),
      platforms: z.record(
        z.string(),
        z.object({ short: z.string() }).passthrough(),
      ),
      columns: z.number(),
      /** Bind to /library/marks: a finish (gold…) frames the tile in that metal. */
      marks: z.record(z.string(), z.object({ badge: z.boolean().optional(), finish: z.string().optional(), glow: z.string().optional() })).nullable().optional(),
      /** Bind to /library/current/id and /focus/filter: a change replays the arrival animation. */
      group: z.string().nullable().optional(),
      filter: z.string().nullable().optional(),
    }),
    events: ["activate"],
    description:
      "The open shelf as a grid of covers, `columns` wide; the selected one (bind with $bindState to /focus/index) is outlined. Touch: scroll vertically, tap a cover to focus it, tap the focused one to emit `activate`.",
  },
  ({ props, emit, bindings }) => {
    const [selected, setSelected] = useBoundProp(
      props.selected,
      bindings?.selected,
    );
    return (
      <div
        data-gesture-owner="y"
        style={{
          position: "absolute",
          inset: "var(--k-bar-h) 0 0 0",
          paddingTop: "calc(var(--k-edge) + var(--k-row))", // room for the platform filter row
          overflowY: "auto",
          scrollbarWidth: "none",
          scrollPadding: "16px 0 96px",
          touchAction: "pan-y",
        }}
      >
        <style>{"@keyframes grid-tile-in { from { opacity: 0; translate: 0 18px; scale: 0.96; } }"}</style>
        <div
          key={`${props.group ?? ""}|${props.filter ?? ""}`}
          style={{
            display: "grid",
            gridTemplateColumns: `repeat(${props.columns}, 1fr)`,
            gap: 14,
            padding: "var(--k-edge) var(--k-edge) calc(var(--k-content-bottom) + 48px)",
          }}
        >
          {props.items.map((item, i) => (
            <Tile
              key={item.id}
              order={i}
              item={item}
              tag={props.platforms[item.platform]?.short ?? ""}
              finish={item.marks.map((k) => props.marks?.[k]?.finish).find(Boolean)}
              badges={item.marks.filter((k) => props.marks?.[k]?.badge ?? !(props.marks?.[k]?.finish || props.marks?.[k]?.glow))}
              selected={i === selected}
              onClick={() =>
                i === selected ? emit("activate") : setSelected(i)
              }
            />
          ))}
        </div>
      </div>
    );
  },
);

export default defineExtension({
  id: "grid",
  name: "Grid",
  widgets: { CoverGrid },
  screens: { home },
});
