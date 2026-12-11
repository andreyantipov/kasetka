import { useBoundProp } from "@json-render/react";
import { button, gesture, Logo, widget } from "@kasetka/sdk";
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
    events: [...button.options, ...gesture.options, "dismiss"],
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

/** A short message (bind to /notice) that shows for a few seconds under the bar. */
export const Notice = widget(
  {
    props: z.object({ notice: z.object({ text: z.string(), at: z.number() }).nullable() }),
    description: "Transient message under the top bar and the filter row; shows whenever /notice changes.",
  },
  ({ props }) => {
    const [visible, setVisible] = useState(false);
    useEffect(() => {
      if (!props.notice) return;
      setVisible(true);
      const t = setTimeout(() => setVisible(false), 2800);
      return () => clearTimeout(t);
    }, [props.notice?.at]);
    if (!props.notice) return null;
    return (
      <div
        className={css({ position: "absolute", top: "60px", left: "50%", zIndex: 3, paddingInline: "3.5", paddingBlock: "2", borderRadius: "full", fontSize: "sm", maxWidth: "80vw", overflow: "hidden", textOverflow: "ellipsis", whiteSpace: "nowrap", transition: "opacity 200ms, transform 200ms", pointerEvents: "none" })}
        style={{
          background: "var(--k-pill-dark)",
          color: "var(--k-pill-dark-fg)",
          opacity: visible ? 1 : 0,
          transform: `translate(-50%, ${visible ? 0 : -8}px)`,
        }}
      >
        {props.notice.text}
      </div>
    );
  },
);
