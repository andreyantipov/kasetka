import { useEffect, useState, type ReactNode } from "react";
import { css } from "styled-system/css";
import { z } from "zod";
import { Pill } from "../../../../shared/ui/Pill";
import { statusTone, widget } from "../../../../shared/ui/widget";

/** A status value as a pill, or as bare text for bars. */
function Status({ text, tone }: { text: ReactNode; tone: z.infer<typeof statusTone> }) {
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
    const time = now.toLocaleTimeString([], { hour: "2-digit", minute: "2-digit", hour12: props.hour12 ?? false });
    const text = props.date ? `${now.toLocaleDateString([], { weekday: "short", day: "numeric", month: "short" })}  ${time}` : time;
    return <Status text={text} tone={props.tone} />;
  },
);

export const Battery = widget(
  {
    props: z.object({ tone: statusTone }),
    description: "Battery level with a gauge (hidden where the platform does not report it).",
  },
  ({ props }) => {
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
);
