import { defineRegistry, useBoundProp } from "@json-render/react";
import { Tabs, TabsList, TabsTab } from "@ui-sdk/react/tabs";
import { useEffect, useState, type ReactNode } from "react";
import { css, cx } from "styled-system/css";
import { onPress } from "../input/pad";
import { actions } from "../state/store";
import { catalog, type Button } from "./catalog";
import { Carousel } from "./Carousel";

const justify = { start: "flex-start", center: "center", end: "flex-end", between: "space-between" } as const;
const align = { start: "flex-start", center: "center", end: "flex-end" } as const;
const fontSize = { sm: "sm", md: "md", lg: "xl", xl: "3xl" } as const;

/** Glyphs for button badges; anything else is shown as its name. */
const glyph: Partial<Record<Button, string>> = { l1: "L", r1: "R", l2: "L2", r2: "R2", start: "☰", select: "⧉" };

const corner = {
  "top-left": { top: 0, left: 0 },
  "top-right": { top: 0, right: 0 },
  "bottom-left": { bottom: 0, left: 0 },
  "bottom-right": { bottom: 0, right: 0 },
  top: { top: 0, left: "50%", transform: "translateX(-50%)" },
  bottom: { bottom: 0, left: "50%", transform: "translateX(-50%)" },
} as const;

const pill = css({
  display: "inline-flex",
  alignItems: "center",
  gap: "1.5",
  borderRadius: "full",
  whiteSpace: "nowrap",
  lineHeight: "1",
  boxShadow: "0 1px 0 rgba(0,0,0,0.12)",
});
const pillTone = {
  light: css({ background: "pill", color: "pillFg" }),
  dark: css({ background: "pillDark", color: "pillDarkFg" }),
};
const pillSize = {
  sm: css({ fontSize: "xs", paddingInline: "2.5", paddingBlock: "1.5" }),
  md: css({ fontSize: "md", paddingInline: "3.5", paddingBlock: "2" }),
};

function Badge({ button, tone }: { button: Button; tone: "light" | "dark" }) {
  return (
    <span
      className={css({
        display: "inline-grid",
        placeItems: "center",
        minWidth: "1.3em",
        height: "1.3em",
        paddingInline: "0.3em",
        borderRadius: "full",
        fontSize: "0.75em",
        fontWeight: "bold",
        textTransform: "uppercase",
      })}
      style={{
        background: tone === "light" ? "var(--k-pill-fg)" : "var(--k-pill-dark-fg)",
        color: tone === "light" ? "var(--k-pill)" : "var(--k-pill-dark)",
      }}
    >
      {glyph[button] ?? button}
    </span>
  );
}

function Pill(props: { text: ReactNode; button?: Button | null; tone: "light" | "dark"; size?: "sm" | "md" | null }) {
  return (
    <span className={cx(pill, pillTone[props.tone], pillSize[props.size ?? "sm"])}>
      {props.button && <Badge button={props.button} tone={props.tone} />}
      {props.text}
    </span>
  );
}

/** A status value as a pill, or as bare text for bars. */
function Status({ text, tone }: { text: ReactNode; tone: "light" | "dark" | "plain" }) {
  if (tone !== "plain") return <Pill text={text} tone={tone} />;
  return <span className={css({ display: "inline-flex", alignItems: "center", gap: "1.5", fontVariantNumeric: "tabular-nums" })}>{text}</span>;
}

/** A small battery outline filled to `level`%, drawn in the current text color. */
function Gauge({ level }: { level: number }) {
  return (
    <span className={css({ position: "relative", display: "inline-block", width: "20px", height: "10px", borderRadius: "3px", border: "1px solid currentColor", opacity: 0.85 })}>
      <span className={css({ position: "absolute", top: "1px", bottom: "1px", left: "1px", borderRadius: "1px", background: "currentColor" })} style={{ width: `calc(${level}% - 2px)` }} />
      <span className={css({ position: "absolute", right: "-3px", top: "2.5px", width: "2px", height: "3px", borderRadius: "0 1px 1px 0", background: "currentColor" })} />
    </span>
  );
}

/** A faint button badge for bars: tells which shoulder button walks the menu. */
function Hint({ button }: { button: Button }) {
  return (
    <span className={css({ fontSize: "0.65rem", fontWeight: "bold", opacity: 0.45, paddingInline: "1.5" })}>
      {glyph[button] ?? button}
    </span>
  );
}

export const { registry, handlers } = defineRegistry(catalog, {
  components: {
    Screen: ({ props, children, emit }) => {
      // Every gamepad press becomes an event on the root; the spec decides what each one does.
      useEffect(() => onPress((button) => emit(button)), [emit]);
      return (
        <div
          className={css({
            position: "relative",
            display: "flex",
            height: "100vh",
            width: "100vw",
            overflow: "hidden",
            color: "fg",
            fontFamily: "body",
          })}
          style={{
            flexDirection: props.direction ?? "column",
            gap: props.gap ?? undefined,
            padding: props.padding ?? undefined,
            background: "var(--k-bg)",
            backgroundImage: "radial-gradient(var(--k-dot) 1px, transparent 1.2px)",
            backgroundSize: "var(--k-dot-gap) var(--k-dot-gap)",
          }}
        >
          {children}
        </div>
      );
    },

    Row: ({ props, children }) => (
      <div
        className={css({ display: "flex" })}
        style={{
          justifyContent: justify[props.justify ?? "start"],
          alignItems: align[props.align ?? "center"],
          gap: props.gap ?? undefined,
          flexGrow: props.grow ? 1 : undefined,
          minHeight: 0,
        }}
      >
        {children}
      </div>
    ),

    Corner: ({ props, children }) => (
      <div
        className={css({ position: "absolute", display: "flex", alignItems: "center", zIndex: 1 })}
        style={{ ...corner[props.position], margin: props.inset ?? undefined, gap: props.gap ?? undefined }}
      >
        {children}
      </div>
    ),

    Text: ({ props }) => (
      <div
        className={css({ fontWeight: "bold", letterSpacing: "0.01em" })}
        style={{
          fontSize: `var(--font-sizes-${fontSize[props.size ?? "md"]})`,
          color: `var(--k-${props.tone ?? "fg"})`,
          textAlign: props.align ?? "start",
          width: "100%",
        }}
      >
        {props.text}
      </div>
    ),

    Pill: ({ props }) => (props.text ? <Pill {...props} /> : null),

    Clock: ({ props }) => {
      const [now, setNow] = useState(() => new Date());
      useEffect(() => {
        const t = setInterval(() => setNow(new Date()), 10_000);
        return () => clearInterval(t);
      }, []);
      const time = now.toLocaleTimeString([], { hour: "2-digit", minute: "2-digit", hour12: props.hour12 ?? false });
      const text = props.date
        ? `${now.toLocaleDateString([], { weekday: "short", day: "numeric", month: "short" })}  ${time}`
        : time;
      return <Status text={text} tone={props.tone} />;
    },

    Battery: ({ props }) => {
      const [level, setLevel] = useState<number | null>(null);
      useEffect(() => {
        const nav = navigator as Navigator & {
          getBattery?: () => Promise<{ level: number; addEventListener: (e: string, f: () => void) => void }>;
        };
        nav.getBattery?.().then((b) => {
          const update = () => setLevel(Math.round(b.level * 100));
          update();
          b.addEventListener("levelchange", update);
        });
      }, []);
      if (level === null) return null;
      return <Status text={<>{`${level}%`}<Gauge level={level} /></>} tone={props.tone} />;
    },

    MenuBar: ({ props, children, bindings }) => {
      const [value, setValue] = useBoundProp(props.value, bindings?.value);
      return (
        <div
          className={css({
            position: "absolute",
            top: 0,
            left: 0,
            right: 0,
            zIndex: 2,
            display: "flex",
            alignItems: "center",
            gap: "1",
            height: "30px",
            paddingInline: "2.5",
            fontSize: "xs",
            whiteSpace: "nowrap",
          })}
          style={{
            background: "var(--k-bar)",
            color: "var(--k-bar-fg)",
            backdropFilter: "blur(18px) saturate(1.6)",
            WebkitBackdropFilter: "blur(18px) saturate(1.6)",
            boxShadow: "0 1px 0 var(--k-bar-edge)",
          }}
        >
          {props.brand && <span className={css({ fontWeight: "bold", paddingInline: "2" })}>{props.brand}</span>}
          <Tabs value={value ?? undefined} onValueChange={(v: unknown) => setValue(String(v))}>
            <TabsList aria-label={props.label} className={css({ display: "flex", alignItems: "center" })}>
              {props.prevButton && <Hint button={props.prevButton} />}
              {props.shelves.map((shelf) => (
                <TabsTab
                  key={shelf.id}
                  value={shelf.id}
                  className={css({
                    fontSize: "xs",
                    fontFamily: "body",
                    color: "inherit",
                    background: "transparent",
                    border: "none",
                    outline: "none", // focus is driven by the gamepad, not by DOM focus
                    borderRadius: "sm",
                    paddingInline: "2",
                    paddingBlock: "1",
                    cursor: "pointer",
                    transition: "background 120ms",
                  })}
                  style={shelf.id === value ? { background: "var(--k-highlight)", fontWeight: 700 } : undefined}
                >
                  {shelf.title}
                </TabsTab>
              ))}
              {props.nextButton && <Hint button={props.nextButton} />}
            </TabsList>
          </Tabs>
          <div className={css({ marginLeft: "auto", display: "flex", alignItems: "center", gap: "3", paddingInline: "1.5" })}>
            {children}
          </div>
        </div>
      );
    },

    ShelfTabs: ({ props, bindings }) => {
      const [value, setValue] = useBoundProp(props.value, bindings?.value);
      return (
        <div className={css({ display: "flex", alignItems: "center", gap: "3" })}>
          {props.prevButton && <Badge button={props.prevButton} tone="dark" />}
          <Tabs value={value ?? undefined} onValueChange={(v: unknown) => setValue(String(v))}>
            <TabsList aria-label={props.label} className={css({ display: "flex", gap: "3.5" })}>
              {props.shelves.map((shelf) => (
                <TabsTab
                  key={shelf.id}
                  value={shelf.id}
                  className={css({
                    fontSize: "sm",
                    fontFamily: "body",
                    letterSpacing: "0.04em",
                    color: "muted",
                    background: "transparent",
                    border: "none",
                    outline: "none", // focus is driven by the gamepad, not by DOM focus
                    padding: "0",
                    cursor: "pointer",
                    "&[data-selected]": { color: "fg", fontWeight: "bold" },
                  })}
                  style={{ textTransform: props.uppercase ? "uppercase" : undefined }}
                >
                  {shelf.title}
                </TabsTab>
              ))}
            </TabsList>
          </Tabs>
          {props.nextButton && <Badge button={props.nextButton} tone="dark" />}
        </div>
      );
    },

    Carousel: ({ props, emit }) => <Carousel {...props} onActivate={() => emit("activate")} />,

    HintBar: ({ props }) => (
      <div className={css({ display: "flex", gap: "2" })}>
        {props.hints.map((hint) => (
          <Pill key={hint.button} text={hint.label} button={hint.button} tone={props.tone} />
        ))}
      </div>
    ),
  },
  actions,
});
