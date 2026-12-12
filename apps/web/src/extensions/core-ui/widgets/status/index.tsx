import { useEffect, useState, type ReactNode } from "react";
import { css } from "styled-system/css";
import { z } from "zod";
import { Pill, widget } from "@kasetka/sdk";
import { statusTone } from "../props";

/** A status value as a pill, or as bare text for bars. */
function Status({ text, tone }: { text: ReactNode; tone: z.infer<typeof statusTone> }) {
  if (tone !== "plain") return <Pill text={text} tone={tone} />;
  return <span className={css({ display: "inline-flex", alignItems: "center", gap: "1.5", fontVariantNumeric: "tabular-nums" })}>{text}</span>;
}

/** Gauge colour by level, as handhelds do: amber at 20% and under, red at 10% and under, green while charging. */
const gaugeColor = (level: number, charging: boolean) =>
  charging ? "var(--k-good)" : level <= 10 ? "var(--k-critical)" : level <= 20 ? "var(--k-warn)" : "currentColor";

/** A small battery outline filled to `level`%, with a bolt while charging. */
function Gauge({ level, charging }: { level: number; charging: boolean }) {
  const color = gaugeColor(level, charging);
  return (
    <span className={css({ position: "relative", display: "inline-block", width: "20px", height: "10px", borderRadius: "3px", border: "1px solid currentColor", opacity: 0.85 })}>
      <span
        className={css({ position: "absolute", top: "1px", bottom: "1px", left: "1px", borderRadius: "1px", transition: "width 300ms, background 300ms" })}
        style={{ width: `max(2px, calc(${level}% - 2px))`, background: color }}
      />
      <span className={css({ position: "absolute", right: "-3px", top: "2.5px", width: "2px", height: "3px", borderRadius: "0 1px 1px 0", background: "currentColor" })} />
      {charging && (
        <svg viewBox="0 0 10 10" className={css({ position: "absolute", inset: "0", margin: "auto", width: "8px", height: "8px" })} aria-hidden>
          <path d="M5.8 0.5 2 5.6h2.6L3.9 9.5 8 4.2H5.3z" fill="#fff" stroke="rgba(0,0,0,0.55)" strokeWidth="0.7" strokeLinejoin="round" />
        </svg>
      )}
    </span>
  );
}

export const Clock = widget(
  {
    props: z.object({ tone: statusTone, hour12: z.boolean().nullable(), date: z.boolean().nullable() }),
    description: "Current time (with weekday and date when `date` is true), in a pill or as plain text.",
  },
  ({ props }) => {
    const [now, setNow] = useState(() => new Date());
    useEffect(() => {
      const t = setInterval(() => setNow(new Date()), 10_000);
      return () => clearInterval(t);
    }, []);
    const time = now.toLocaleTimeString([], props.hour12 ? { hour: "2-digit", minute: "2-digit", hour12: true } : { hour: "2-digit", minute: "2-digit", hourCycle: "h23" });
    const text = props.date ? `${now.toLocaleDateString([], { weekday: "short", day: "numeric", month: "short" })}  ${time}` : time;
    return <Status text={text} tone={props.tone} />;
  },
);

export const Battery = widget(
  {
    props: z.object({ tone: statusTone, battery: z.object({ level: z.number(), charging: z.boolean() }).nullable() }),
    description: "Battery level with a gauge (bind `battery` to /battery); amber at 20% and under, red at 10%, bolt while charging. Hidden where the platform does not report it.",
  },
  ({ props }) => {
    if (!props.battery) return null;
    const { level, charging } = props.battery;
    return <Status text={<>{`${level}%`}<Gauge level={level} charging={charging} /></>} tone={props.tone} />;
  },
);
