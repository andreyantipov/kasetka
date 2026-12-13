import { useBoundProp } from "@json-render/react";
import { button, Divider, focusRing, gesture, hold, ListRow, Logo, scrimStyle, SectionLabel, Surface, ToastCard, widget } from "@kasetka/sdk";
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
        }, root.current),
      [emit],
    );
    useEffect(() => (root.current ? watchGestures(root.current, (g) => emit(g)) : undefined), [emit]);
    return (
      <div
        ref={root}
        className={css({ position: "fixed", inset: 0, zIndex: 10 })}
        data-backdrop
        // dim 0: nothing over what is below (the search keyboard, which shows the shelf filtering as you type).
        style={{ ...((props.dim ?? 0.2) > 0 ? scrimStyle(props.dim ?? 0.2) : {}), touchAction: "none" }}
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
      // The glass is the animated panel itself: a wrapper that fades would cut the blur off in older WebViews.
      <Surface
        ref={panel}
        variant="glass"
        data-panel
        data-gesture-owner="y"
        className={css({ position: "absolute", minWidth: "260px", maxWidth: "min(420px, 90vw)", maxHeight: "calc(100vh - 44px)", overflowY: "auto", scrollbarWidth: "none" })}
        style={{
          ...(props.placement === "center"
            ? { top: "50%", left: "50%", transform: "translate(-50%, -50%)", transformOrigin: "center" }
            : { top: "26px", left: "4px", transformOrigin: "top left" }),
          touchAction: "pan-y",
          padding: "var(--k-space-sm)",
          fontSize: "var(--k-text-title)",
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
            <Divider />
            {section.title && <SectionLabel>{section.title}</SectionLabel>}
            {section.entries.map((e) => {
              const i = n++;
              const active = i === index;
              return (
                <ListRow
                  key={`${section.title}/${e.title}`}
                  data-entry={i}
                  focused={active}
                  title={e.title}
                  // The check sits at the end, so entries line up with the title instead of leaving a gutter.
                  trailing={e.checked ? "✓" : undefined}
                  onClick={() => {
                    setIndex(i);
                    // Let the bound index land in state before the action reads it.
                    setTimeout(() => emit("select"), 0);
                  }}
                />
              );
            })}
          </div>
        ))}
      </Surface>
    );
  },
);

/** Ask before something destructive: title, a line of text, Cancel and a red confirm button (focused by `index`). */
export const Confirm = widget(
  {
    props: z.object({ title: z.string(), text: z.string().nullable().optional(), confirm: z.string(), index: z.number().nullable() }),
    events: ["pick"],
    description: "Confirm dialog panel: `title`, `text`, buttons Cancel and `confirm` (red). `index` ($bindState) is the focused button: 0 Cancel, 1 confirm. Tapping a button focuses it and emits `pick`.",
  },
  ({ props, emit, bindings }) => {
    const [bound, setIndex] = useBoundProp(props.index, bindings?.index);
    const at = bound ?? 0;
    return (
      <Surface
        variant="glass"
        data-panel
        className={css({ position: "absolute" })}
        style={{ top: "50%", left: "50%", transform: "translate(-50%, -50%)", transformOrigin: "center", minWidth: 360, maxWidth: "70vw", padding: "var(--k-space-lg)" }}
      >
        <div style={{ fontSize: "var(--k-text-title)", fontWeight: 700 }}>{props.title}</div>
        {props.text && <div style={{ opacity: 0.7, marginTop: 6 }}>{props.text}</div>}
        <div style={{ display: "flex", gap: "var(--k-space-xs)", justifyContent: "flex-end", marginTop: "var(--k-space-lg)" }}>
          {["Cancel", props.confirm].map((label, i) => (
            <div
              key={label}
              data-focused={i === at}
              onClick={() => {
                setIndex(i);
                setTimeout(() => emit("pick"), 0);
              }}
              style={{
                padding: "8px 18px",
                borderRadius: 999,
                fontWeight: 700,
                cursor: "pointer",
                background: i === 1 ? "var(--k-critical)" : "var(--k-highlight)",
                color: i === 1 ? "#fff" : undefined,
                ...focusRing(i === at),
              }}
            >
              {label}
            </div>
          ))}
        </div>
      </Surface>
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
  return <ToastCard tone={n.tone} icon={n.icon} title={n.title} text={n.text} shown={phase === "on"} />;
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
