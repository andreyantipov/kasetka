import type { CSSProperties, ReactNode, Ref } from "react";
import type { Button } from "./extension";
import { glyph } from "./ui";
import { type NoticeToneName, toneColor } from "./tokens";

/*
 * The base components every kasetka surface is built from — launcher widgets, the in-game menu, extensions.
 * They draw only from the theme palette (`--k-<name>`) and the tokens (tokens.ts), so a theme restyles all of
 * them at once and no surface invents its own look. One focus style everywhere: the accent, with `on-accent` text.
 */

const ellipsis: CSSProperties = { overflow: "hidden", textOverflow: "ellipsis", whiteSpace: "nowrap", minWidth: 0 };

/**
 * A panel: menus, the in-game menu, sheets. `glass` blurs what is behind it (in the launcher); `solid` is for
 * when there is nothing to blur or it is blurred already (the in-game menu, over the natively blurred game).
 * Make the Surface itself the element that animates (data-panel), never a wrapper around it: an ancestor with
 * opacity cuts the blur off in older WebViews (Chrome 114 on the Pocket Micro), while desktop Chrome still blurs.
 */
export function Surface(props: { ref?: Ref<HTMLDivElement>; variant?: "glass" | "solid"; radius?: "md" | "lg" | "none"; style?: CSSProperties; className?: string; children?: ReactNode } & Record<`data-${string}`, unknown>) {
  const { ref, variant = "glass", radius = "lg", style, className, children, ...data } = props;
  const glass = variant === "glass";
  return (
    <div
      {...data}
      ref={ref}
      className={className}
      style={{
        borderRadius: radius === "none" ? 0 : `var(--k-radius-${radius})`,
        color: "var(--k-bar-fg)",
        background: glass
          ? "linear-gradient(180deg, rgba(255,255,255,0.10), rgba(255,255,255,0.02) 40%), color-mix(in srgb, var(--k-bar) 55%, transparent)"
          : "linear-gradient(180deg, rgba(255,255,255,0.06), rgba(255,255,255,0) 30%), color-mix(in srgb, var(--k-bar) 100%, var(--k-bg) 60%)",
        backdropFilter: glass ? "blur(28px) saturate(1.8) brightness(0.9)" : undefined,
        WebkitBackdropFilter: glass ? "blur(28px) saturate(1.8) brightness(0.9)" : undefined,
        boxShadow: "0 18px 50px rgba(0,0,0,0.4), inset 0 1px 0 rgba(255,255,255,0.18), inset 0 0 0 1px var(--k-bar-edge)",
        ...style,
      }}
    >
      {children}
    </div>
  );
}

/**
 * What dims the screen under a modal: a dark tint plus a blur of what is behind it. Every modal backdrop uses it, so
 * a see-through backdrop is never a plain tint. `dim` is the tint's opacity (0–1).
 */
export const scrimStyle = (dim = 0.35): CSSProperties => ({
  background: `rgba(0,0,0,${dim})`,
  backdropFilter: "blur(10px) saturate(1.2)",
  WebkitBackdropFilter: "blur(10px) saturate(1.2)",
});

/** A full-screen modal backdrop (scrimStyle) centring its children: dialogs. */
export function Scrim({ dim, style, children }: { dim?: number; style?: CSSProperties; children?: ReactNode }) {
  return <div style={{ position: "absolute", inset: 0, display: "grid", placeItems: "center", zIndex: 2, ...scrimStyle(dim), ...style }}>{children}</div>;
}

/** A quiet heading over a group of rows ("Also open", a menu section). */
export function SectionLabel({ children, style }: { children: ReactNode; style?: CSSProperties }) {
  return <div style={{ paddingInline: "var(--k-space-md)", paddingBlock: "var(--k-space-xs)", fontSize: "var(--k-text-caption)", opacity: 0.55, ...style }}>{children}</div>;
}

/** A hairline between groups. */
export function Divider() {
  return <div style={{ height: 1, marginBlock: "var(--k-space-xs)", marginInline: "var(--k-space-sm)", background: "var(--k-bar-edge)" }} />;
}

/**
 * The focus ring of anything selectable that is not a filled row (cards, buttons, chips): drawn inside the element's
 * edge and without scaling, so a focused item never grows into its neighbours or the gap between them.
 */
export const focusRing = (on: boolean): CSSProperties => ({
  outline: `3px solid ${on ? "var(--k-accent)" : "transparent"}`,
  outlineOffset: -3,
  transition: "outline-color var(--k-motion-fast)",
});

/** The focus look shared by rows, tiles and sliders. */
export const focusStyle = (on: boolean): CSSProperties => (on ? { background: "var(--k-accent)", color: "var(--k-on-accent)" } : {});

/** A picture in a row or a header: an app icon, or a placeholder of the same size. */
export function Thumb({ src, size, radius = "sm" }: { src?: string | null; size: number; radius?: "sm" | "md" | "lg" }) {
  const style: CSSProperties = { width: size, height: size, borderRadius: `var(--k-radius-${radius})`, flex: "none", objectFit: "cover" };
  return src ? <img src={src} alt="" style={style} /> : <div style={{ ...style, background: "var(--k-highlight)" }} />;
}

/**
 * One line of a list: menu entries, open apps. `leading` (an icon or Thumb) and `trailing` (a check, a hint)
 * are optional; `trailing` shows only when focused if `trailingOnFocus`.
 */
export function ListRow(props: { title: ReactNode; focused?: boolean; leading?: ReactNode; trailing?: ReactNode; trailingOnFocus?: boolean; onClick?: () => void } & Record<`data-${string}`, unknown>) {
  const { title, focused = false, leading, trailing, trailingOnFocus, onClick, ...data } = props;
  return (
    <div
      {...data}
      onClick={onClick}
      style={{
        display: "flex",
        alignItems: "center",
        gap: "var(--k-space-md)",
        minHeight: 28,
        paddingInline: "var(--k-space-md)",
        paddingBlock: "var(--k-space-xs)",
        borderRadius: "var(--k-radius-md)",
        cursor: onClick ? "pointer" : undefined,
        transition: "background-color var(--k-motion-fast), color var(--k-motion-fast)",
        ...focusStyle(focused),
      }}
    >
      {leading}
      <span style={{ ...ellipsis, flex: 1 }}>{title}</span>
      {trailing != null && <span style={{ flex: "none", display: "inline-flex", alignItems: "center", gap: "var(--k-space-xs)", opacity: trailingOnFocus && !focused ? 0 : 1 }}>{trailing}</span>}
    </div>
  );
}

/** A square action button with a glyph over a short title (the in-game menu's Home, Resume, Capture, Close). */
export function Tile(props: { glyph: ReactNode; title: string; focused?: boolean; danger?: boolean; onClick?: () => void }) {
  const on = props.focused ?? false;
  return (
    <div
      onClick={props.onClick}
      style={{
        height: 54,
        display: "flex",
        flexDirection: "column",
        alignItems: "center",
        justifyContent: "center",
        gap: "var(--k-space-sm)",
        borderRadius: "var(--k-radius-lg)",
        fontSize: "var(--k-text-caption)",
        cursor: props.onClick ? "pointer" : undefined,
        background: "var(--k-highlight)",
        boxShadow: "inset 0 0 0 1px var(--k-bar-edge)",
        transition: "background-color var(--k-motion-fast), color var(--k-motion-fast), transform var(--k-motion-fast) var(--k-motion-out)",
        transform: on ? "scale(1.05)" : undefined,
        ...(on ? (props.danger ? { background: "var(--k-critical)", color: "var(--k-on-accent)" } : focusStyle(true)) : {}),
      }}
    >
      <span style={{ height: 18, display: "grid", placeItems: "center" }}>{props.glyph}</span>
      {props.title}
    </div>
  );
}

/** A level from 0 to 1 with an icon and the percentage (volume, brightness). Left/right adjust it. */
export function Slider(props: { icon: ReactNode; value: number; focused?: boolean }) {
  const on = props.focused ?? false;
  return (
    <div
      style={{
        height: 28,
        display: "grid",
        gridTemplateColumns: "16px 1fr 24px",
        alignItems: "center",
        gap: "var(--k-space-md)",
        paddingInline: "var(--k-space-md)",
        borderRadius: "var(--k-radius-md)",
        transition: "background-color var(--k-motion-fast), color var(--k-motion-fast)",
        ...focusStyle(on),
      }}
    >
      {props.icon}
      <div style={{ position: "relative", height: 4, borderRadius: 99, overflow: "hidden", background: "color-mix(in srgb, currentColor 22%, transparent)" }}>
        <div
          style={{ position: "absolute", inset: 0, borderRadius: 99, background: "currentColor", transformOrigin: "left center", transform: `scaleX(${props.value})`, transition: "transform 90ms ease-out" }}
        />
      </div>
      <span style={{ textAlign: "right", fontSize: "var(--k-text-caption)", opacity: 0.75 }}>{Math.round(props.value * 100)}</span>
    </div>
  );
}

/**
 * A notification card: a tone-colored round badge, a bold title and a line of text. `shown` drives its enter and
 * leave. The native cards over games (Toast.kt, the volume card) are drawn to match it from the same tokens.
 */
export function ToastCard(props: { tone: NoticeToneName; icon?: string; title?: string; text: string; shown?: boolean; style?: CSSProperties }) {
  const shown = props.shown ?? true;
  const critical = props.tone === "critical";
  return (
    <div
      role={critical ? "alert" : "status"}
      style={{
        display: "flex",
        alignItems: "center",
        gap: "var(--k-space-md)",
        minHeight: "var(--k-row)",
        maxWidth: "min(360px, 80vw)",
        paddingBlock: "var(--k-space-sm)",
        paddingInline: "var(--k-space-md) var(--k-space-lg)",
        borderRadius: "var(--k-radius-lg)",
        fontSize: "var(--k-text-body)",
        lineHeight: 1.25,
        background: "var(--k-pill-dark)",
        color: "var(--k-pill-dark-fg)",
        boxShadow: `${critical ? "0 0 0 1.5px var(--k-critical), " : ""}0 8px 24px rgba(0,0,0,0.28)`,
        opacity: shown ? 1 : 0,
        transform: `translateY(${shown ? 0 : -10}px) scale(${shown ? 1 : 0.96})`,
        transition: "opacity 220ms, transform 260ms cubic-bezier(.2,.9,.3,1.15)",
        ...props.style,
      }}
    >
      <span
        style={{ flex: "none", display: "inline-grid", placeItems: "center", width: 18, height: 18, borderRadius: 99, fontSize: "var(--k-text-caption)", fontWeight: 700, background: toneColor(props.tone), color: "var(--k-on-accent)" }}
      >
        {props.icon || "•"}
      </span>
      <span style={{ minWidth: 0 }}>
        {props.title && <span style={{ display: "block", fontWeight: 700 }}>{props.title}</span>}
        <span style={{ ...ellipsis, display: "block", opacity: props.title ? 0.75 : 1 }}>{props.text}</span>
      </span>
    </div>
  );
}

/** A footer hint: what a button does ("Ⓐ Select"). A touch target when `onClick` is given. */
/**
 * The hints along the bottom edge, the same on every screen: small floating pills, a left group and a right group,
 * over the content (no bar). `onPress` makes a tapped hint press its button. Give scrolling content
 * HINT_FOOTER_SPACE of bottom padding so its end is not under the pills.
 */
export function HintFooter(p: { left?: ReadonlyArray<readonly [Button, ReactNode]>; right?: ReadonlyArray<readonly [Button, ReactNode]>; onPress?: (b: Button) => void; style?: CSSProperties }) {
  const hint = ([b, label]: readonly [Button, ReactNode]) => <ButtonHint key={b} button={b} label={label} onClick={p.onPress ? () => p.onPress!(b) : undefined} />;
  return (
    <div style={{ position: "absolute", bottom: "var(--k-edge)", left: "var(--k-edge)", right: "var(--k-edge)", zIndex: 3, display: "flex", alignItems: "center", gap: "var(--k-space-xs)", whiteSpace: "nowrap", pointerEvents: "none", ...p.style }}>
      {(p.left ?? []).map(hint)}
      <span style={{ flex: 1 }} />
      {(p.right ?? []).map(hint)}
    </div>
  );
}
export const HINT_FOOTER_SPACE = "calc(var(--k-row) + 2 * var(--k-edge))";

/**
 * A chip in the row under the bar (Search, All, a platform or genre), the same in every module: `active` is the one
 * chosen (dark), `focused` has the gamepad's focus (focusRing). The row itself is CHIP_ROW: fixed under the bar.
 */
export function Chip(p: { active?: boolean; focused?: boolean; icon?: ReactNode; count?: number; onClick?: () => void; children: ReactNode } & Record<`data-${string}`, unknown>) {
  const { active, focused, icon, count, onClick, children, ...data } = p;
  return (
    <button
      type="button"
      {...data}
      data-active={active || undefined}
      data-focused={focused || undefined}
      onClick={onClick}
      style={{
        flex: "none",
        display: "inline-flex",
        alignItems: "center",
        gap: 6,
        height: "var(--k-row)",
        paddingInline: 10,
        border: "none",
        borderRadius: 999,
        fontFamily: "inherit",
        fontSize: "var(--k-text-body)",
        cursor: "pointer",
        transition: "background 160ms, color 160ms",
        ...(active ? { background: "var(--k-pill-dark)", color: "var(--k-pill-dark-fg)", fontWeight: 700 } : { background: "var(--k-pill)", color: "var(--k-muted)" }),
        ...focusRing(!!focused),
      }}
    >
      {icon}
      {children}
      {count !== undefined && <span style={{ opacity: 0.6, fontWeight: 400 }}>{count}</span>}
    </button>
  );
}

/** Where the chip row sits: under the bar, at the edge gap, over the content (which scrolls under it, faded). */
export const CHIP_ROW: CSSProperties = {
  position: "absolute",
  top: "calc(var(--k-bar-h) + var(--k-edge))",
  left: "var(--k-edge)",
  right: "var(--k-edge)",
  zIndex: 2,
  display: "flex",
  alignItems: "center",
  gap: "var(--k-space-xs)",
  overflowX: "auto",
  scrollbarWidth: "none",
};
/** Space a scrolling page leaves above its content for CHIP_ROW. */
export const CHIP_ROW_SPACE = "calc(var(--k-row) + 2 * var(--k-edge))";
/** A scrolling page between CHIP_ROW and HintFooter: content fades out under both instead of being cut. */
export const fadeUnderChrome = (top: boolean): CSSProperties => {
  const t = top ? CHIP_ROW_SPACE : "0px";
  const mask = `linear-gradient(to bottom, transparent calc(${t} - var(--k-edge)), #000 ${t}, #000 calc(100% - ${HINT_FOOTER_SPACE}), transparent calc(100% - ${HINT_FOOTER_SPACE} + var(--k-edge) + 4px))`;
  return { maskImage: mask, WebkitMaskImage: mask, paddingTop: t, paddingBottom: HINT_FOOTER_SPACE, scrollPaddingTop: t, scrollPaddingBottom: HINT_FOOTER_SPACE };
};

export function ButtonHint({ button, label, onClick }: { button: Button; label: ReactNode; onClick?: () => void }) {
  return (
    <span
      onClick={onClick}
      style={{
        display: "inline-flex",
        alignItems: "center",
        gap: "var(--k-space-sm)",
        height: "var(--k-row)",
        paddingInline: "var(--k-space-xs) 10px",
        borderRadius: 999,
        fontSize: "var(--k-text-body)",
        whiteSpace: "nowrap",
        cursor: onClick ? "pointer" : undefined,
        pointerEvents: onClick ? "auto" : undefined,
        background: "var(--k-pill)",
        color: "var(--k-pill-fg)",
      }}
    >
      <span
        style={{ display: "inline-grid", placeItems: "center", minWidth: 14, height: 14, paddingInline: 4, borderRadius: 999, fontSize: 9, fontWeight: 700, textTransform: "uppercase", flex: "none", background: "var(--k-pill-fg)", color: "var(--k-pill)" }}
      >
        {glyph[button] ?? button}
      </span>
      {label}
    </span>
  );
}
