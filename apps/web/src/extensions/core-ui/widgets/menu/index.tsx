import { useBoundProp } from "@json-render/react";
import { button, gesture, hold, Logo, widget } from "@kasetka/sdk";
import { watchGestures } from "../../../../shared/input/gestures";
import { useEffect, useRef, useState } from "react";
import { css } from "styled-system/css";
import { z } from "zod";
import { onPress } from "../../../../shared/input/pad";

/** Full-screen layer for screens opened over home: takes every button while it is open, dims what is below. */
export const Overlay = widget(
  {
    props: z.object({ dim: z.number().nullable() }),
    slots: ["default"],
    events: [...button.options, ...hold.options, ...gesture.options, "dismiss"],
    description:
      "Root for screens opened over home (menus, dialogs). Receives every gamepad button and gesture as an event while open; tapping outside emits `dismiss`.",
  },
  ({ props, children, emit }) => {
    const root = useRef<HTMLDivElement>(null);
    useEffect(
      () =>
        onPress((b) => {
          if (root.current?.closest('[data-state="leave"]')) return false; // closing: let home have it
          emit(b);
        }),
      [emit],
    );
    useEffect(() => (root.current ? watchGestures(root.current, (g) => emit(g)) : undefined), [emit]);
    return (
      <div
        ref={root}
        className={css({ position: "fixed", inset: 0, zIndex: 10 })}
        data-backdrop
        style={{ background: `rgba(0,0,0,${props.dim ?? 0.2})`, touchAction: "none" }}
        onClick={(e) => e.target === e.currentTarget && emit("dismiss")}
      >
        {children}
      </div>
    );
  },
);

const entry = z.object({ title: z.string(), action: z.string(), params: z.record(z.string(), z.unknown()).optional(), checked: z.boolean().optional() });

/** A dropdown under the logo, like a desktop menu: sections of entries, one highlighted. */
export const Menu = widget(
  {
    props: z.object({
      sections: z.array(z.object({ title: z.string(), entries: z.array(entry) })),
      /** Highlighted entry, counted across sections. */
      index: z.number().nullable(),
      /** Heading; the kasetka mark when empty. */
      title: z.string().nullable().optional(),
      /** "bar": a dropdown under the logo; "center": a panel in the middle of the screen (an item's options). */
      placement: z.enum(["bar", "center"]).nullable().optional(),
    }),
    events: ["select"],
    description: "Menu panel — a dropdown under the logo or, with placement \"center\", in the middle of the screen: sections with entries (sections with an empty title get no heading); `index` ($bindState) is the highlighted entry across all sections. Tapping an entry highlights it and emits `select`.",
  },
  ({ props, emit, bindings }) => {
    const panel = useRef<HTMLDivElement>(null);
    const [bound, setIndex] = useBoundProp(props.index, bindings?.index);
    const index = bound ?? 0;
    useEffect(() => {
      panel.current?.querySelector<HTMLElement>(`[data-entry="${index}"]`)?.scrollIntoView({ block: "nearest" });
    }, [index]);
    let n = 0;
    return (
      <div
        ref={panel}
        data-panel
        data-gesture-owner="y"
        className={css({ position: "absolute", minWidth: "260px", maxWidth: "min(420px, 90vw)", maxHeight: "calc(100vh - 44px)", overflowY: "auto", borderRadius: "lg", padding: "1.5", fontSize: "sm", scrollbarWidth: "none" })}
        style={{
          ...(props.placement === "center"
            ? { top: "50%", left: "50%", transform: "translate(-50%, -50%)", transformOrigin: "center" }
            : { top: "26px", left: "4px", transformOrigin: "top left" }),
          // Glass: a thin tint of the bar color over a strong blur of whatever is behind, with a lit top edge.
          background: "linear-gradient(180deg, rgba(255,255,255,0.10), rgba(255,255,255,0.02) 40%), color-mix(in srgb, var(--k-bar) 55%, transparent)",
          color: "var(--k-bar-fg)",
          backdropFilter: "blur(28px) saturate(1.8) brightness(0.9)",
          WebkitBackdropFilter: "blur(28px) saturate(1.8) brightness(0.9)",
          boxShadow: "0 18px 50px rgba(0,0,0,0.4), inset 0 1px 0 rgba(255,255,255,0.18), inset 0 0 0 1px rgba(255,255,255,0.07)",
          touchAction: "pan-y",
        }}
      >
        <div className={css({ display: "flex", alignItems: "center", gap: "2", paddingInline: "2.5", paddingBlock: "1.5", fontWeight: "bold" })}>
          {props.title ? (
            <span className={css({ overflow: "hidden", textOverflow: "ellipsis", whiteSpace: "nowrap" })}>{props.title}</span>
          ) : (
            <>
              <Logo size={13} /> kasetka
            </>
          )}
        </div>
        {props.sections.map((section) => (
          <div key={section.title || "_"}>
            <div className={css({ height: "1px", marginBlock: "1", marginInline: "2" })} style={{ background: "var(--k-bar-edge)" }} />
            {section.title && <div className={css({ paddingInline: "2.5", paddingBlock: "1", fontSize: "xs", opacity: 0.55 })}>{section.title}</div>}
            {section.entries.map((e) => {
              const i = n++;
              const active = i === index;
              return (
                <div
                  key={`${section.title}/${e.title}`}
                  data-entry={i}
                  onClick={() => {
                    setIndex(i);
                    // Let the bound index land in state before the action reads it.
                    setTimeout(() => emit("select"), 0);
                  }}
                  className={css({ display: "flex", alignItems: "center", gap: "2", paddingInline: "2.5", paddingBlock: "1.5", borderRadius: "md", cursor: "pointer", whiteSpace: "nowrap" })}
                  style={active ? { background: "var(--k-accent)", color: "#fff" } : undefined}
                >
                  <span className={css({ overflow: "hidden", textOverflow: "ellipsis" })}>{e.title}</span>
                  {/* The check sits at the end, so entries line up with the title instead of leaving a gutter. */}
                  {e.checked && <span className={css({ marginLeft: "auto", paddingLeft: "3", flex: "none" })}>✓</span>}
                </div>
              );
            })}
          </div>
        ))}
      </div>
    );
  },
);

const noticeShape = z.object({
  id: z.string(),
  text: z.string(),
  title: z.string(),
  icon: z.string(),
  tone: z.enum(["info", "good", "warn", "critical"]),
  ttl: z.number(),
  key: z.string(),
  at: z.number(),
});
/** The dot/icon colour of each tone. */
const toneColor = { info: "var(--k-accent)", good: "#3fb950", warn: "#f0a020", critical: "#e5484d" } as const;

/** One notification: slides in, stays `ttl`, slides out. */
function Toast({ n }: { n: z.infer<typeof noticeShape> }) {
  const [phase, setPhase] = useState<"in" | "on" | "out">("in");
  useEffect(() => {
    const left = n.at + n.ttl - Date.now();
    const on = requestAnimationFrame(() => setPhase("on"));
    const out = setTimeout(() => setPhase("out"), Math.max(0, left));
    return () => {
      cancelAnimationFrame(on);
      clearTimeout(out);
    };
  }, [n.at, n.ttl]);
  const shown = phase === "on";
  return (
    <div
      role={n.tone === "critical" ? "alert" : "status"}
      className={css({ display: "flex", alignItems: "center", gap: "2", minHeight: "var(--k-row)", maxWidth: "min(360px, 80vw)", paddingBlock: "1.5", paddingInline: "2.5", borderRadius: "12px", fontSize: "xs", lineHeight: "1.25", boxShadow: "0 8px 24px rgba(0,0,0,0.28)", transition: "opacity 220ms, transform 260ms cubic-bezier(.2,.9,.3,1.15)" })}
      style={{
        background: "var(--k-pill-dark)",
        color: "var(--k-pill-dark-fg)",
        opacity: shown ? 1 : 0,
        transform: `translateY(${shown ? 0 : -10}px) scale(${shown ? 1 : 0.96})`,
        boxShadow: n.tone === "critical" ? `0 0 0 1.5px ${toneColor.critical}, 0 8px 24px rgba(0,0,0,0.28)` : undefined,
      }}
    >
      <span
        className={css({ flex: "none", display: "inline-grid", placeItems: "center", width: "18px", height: "18px", borderRadius: "full", fontSize: "10px", fontWeight: "bold" })}
        style={{ background: toneColor[n.tone], color: "#fff" }}
      >
        {n.icon || "•"}
      </span>
      <span className={css({ minWidth: 0 })}>
        {n.title && <span className={css({ display: "block", fontWeight: "bold" })}>{n.title}</span>}
        <span className={css({ display: "block", opacity: n.title ? 0.75 : 1, overflow: "hidden", textOverflow: "ellipsis", whiteSpace: "nowrap" })}>{n.text}</span>
      </span>
    </div>
  );
}

/** Notifications (bind `notices` to /notices): a stack under the top bar, newest at the bottom, each leaving on its own. */
export const Notice = widget(
  {
    props: z.object({ notices: z.array(noticeShape).nullable() }),
    description: "Notifications from Shell.notify (battery, covers, pins…): a stack of toasts under the top bar and the filter row; bind `notices` to /notices.",
  },
  ({ props }) => {
    const live = (props.notices ?? []).filter((n) => n.at + n.ttl + 400 > Date.now());
    if (!live.length) return null;
    return (
      <div
        className={css({ position: "absolute", top: "calc(var(--k-bar-h) + var(--k-edge) + var(--k-row) + var(--k-edge))", left: "50%", transform: "translateX(-50%)", zIndex: 3, display: "flex", flexDirection: "column", alignItems: "center", gap: "1.5", pointerEvents: "none" })}
      >
        {live.map((n) => (
          <Toast key={n.id} n={n} />
        ))}
      </div>
    );
  },
);
