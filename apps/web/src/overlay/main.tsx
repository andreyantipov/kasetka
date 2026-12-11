import { StrictMode, useCallback, useEffect, useRef, useState } from "react";
import { createRoot } from "react-dom/client";
import "./overlay.css";

/**
 * The in-game menu (AYA over a running game), shown by GameMenu.kt in a window over the game, which stays where it
 * is. Laid out like a console's pause screen: rows you move between with ▲▼ — the actions for this game, the other
 * open apps, then volume and brightness (◀▶ to change). Native side: window.KasetkaOverlay.
 */
interface App {
  package: string;
  title: string;
  icon?: string;
}
interface Levels {
  volume: number;
  brightness: number;
  canBrightness: boolean;
}
interface OverlayApi {
  info(): string;
  running(): string;
  status(): string;
  backdrop?(): string;
  levels?(): string;
  setVolume?(v: number): void;
  setBrightness?(v: number): void;
  resume(): void;
  home(): void;
  switchTo(pkg: string): void;
  close(pkg: string): void;
  screenshot(): void;
}
type PadEvent = { button: string; pressed: boolean };

const demo: App[] = [
  { package: "eu.vcmi.vcmi", title: "VCMI" },
  { package: "com.retroarch", title: "RetroArch" },
  { package: "com.example.fallout", title: "Fallout 2" },
];
const api: OverlayApi = (window as unknown as { KasetkaOverlay?: OverlayApi }).KasetkaOverlay ?? {
  info: () => JSON.stringify(demo[0]),
  running: () => JSON.stringify(demo),
  status: () => JSON.stringify({ battery: 34, charging: false }),
  backdrop: () => (new URLSearchParams(location.search).get("bg") ?? ""),
  levels: () => JSON.stringify({ volume: 0.6, brightness: 0.8, canBrightness: true }),
  resume: () => console.info("[overlay] resume"),
  home: () => console.info("[overlay] home"),
  switchTo: (p) => console.info("[overlay] switch", p),
  close: (p) => console.info("[overlay] close", p),
  screenshot: () => console.info("[overlay] screenshot"),
};

try {
  const saved = JSON.parse(localStorage.getItem("kasetka.palette") ?? "{}") as Record<string, string>;
  if (saved.accent) document.documentElement.style.setProperty("--k-accent", saved.accent);
} catch {}

const parse = <T,>(s: string | undefined, fallback: T): T => {
  try {
    return s ? (JSON.parse(s) as T) : fallback;
  } catch {
    return fallback;
  }
};
const read = () => ({
  current: parse<App>(api.info(), { package: "", title: "" }),
  apps: parse<App[]>(api.running(), []),
  status: parse(api.status(), { battery: 0, charging: false }),
  backdrop: api.backdrop?.() ?? "",
  levels: parse<Levels>(api.levels?.(), { volume: 0.5, brightness: 0.5, canBrightness: false }),
});
const clock = () => new Date().toLocaleTimeString([], { hour: "2-digit", minute: "2-digit" });
const ROWS = ["actions", "apps", "volume", "brightness"] as const;
type Row = (typeof ROWS)[number];

function Overlay() {
  const [s, setS] = useState(read);
  const [time, setTime] = useState(clock);
  const [row, setRow] = useState<Row>("actions");
  const [col, setCol] = useState({ actions: 0, apps: 0 });
  const [leaving, setLeaving] = useState(false);
  const levels = useRef(s.levels);
  levels.current = s.levels;

  const others = s.apps.filter((a) => a.package !== s.current.package);
  const leave = useCallback((then: () => void) => {
    setLeaving(true);
    setTimeout(then, 100);
  }, []);
  const close = useCallback(
    (pkg: string) => {
      if (pkg === s.current.package) return leave(() => api.close(pkg));
      api.close(pkg);
      setS((x) => ({ ...x, apps: x.apps.filter((a) => a.package !== pkg) }));
      setCol((c) => ({ ...c, apps: Math.max(0, c.apps - 1) }));
    },
    [s.current.package, leave],
  );
  const actions = [
    { id: "resume", icon: "▶", title: "Resume", run: () => leave(api.resume), kind: "primary" },
    { id: "home", icon: "⌂", title: "kasetka", run: () => leave(api.home) },
    { id: "shot", icon: "◎", title: "Screenshot", run: () => leave(api.screenshot) },
    { id: "close", icon: "✕", title: "Close game", run: () => close(s.current.package), kind: "danger" },
  ];
  const rows: Row[] = ROWS.filter((r) => (r === "apps" ? others.length > 0 : r === "brightness" ? s.levels.canBrightness : true));

  const adjust = (key: "volume" | "brightness", d: number) => {
    const v = Math.min(1, Math.max(0, Math.round((levels.current[key] + d * 0.1) * 10) / 10));
    setS((x) => ({ ...x, levels: { ...x.levels, [key]: v } }));
    if (key === "volume") api.setVolume?.(v);
    else api.setBrightness?.(v);
  };

  useEffect(() => {
    const t = setInterval(() => setTime(clock), 10_000);
    return () => clearInterval(t);
  }, []);

  useEffect(() => {
    const wrap = (i: number, n: number) => (n ? (i + n) % n : 0);
    const press = (b: string) => {
      if (leaving) return;
      if (b === "b" || b === "start") return leave(api.resume);
      if (b === "up" || b === "down") {
        const i = rows.indexOf(row);
        return setRow(rows[wrap(i + (b === "down" ? 1 : -1), rows.length)]);
      }
      const d = b === "left" ? -1 : b === "right" ? 1 : 0;
      if (row === "volume" || row === "brightness") {
        if (d) adjust(row, d);
        return;
      }
      if (d) return setCol((c) => ({ ...c, [row]: wrap(c[row] + d, row === "apps" ? others.length : actions.length) }));
      if (row === "actions" && b === "a") return actions[col.actions].run();
      if (row === "apps") {
        const app = others[col.apps];
        if (!app) return;
        if (b === "a") leave(() => api.switchTo(app.package));
        if (b === "x") close(app.package);
      }
      if (row === "actions" && b === "x") close(s.current.package);
    };
    (window as unknown as { kasetka: unknown }).kasetka = {
      onPad: (e: PadEvent) => e.pressed && press(e.button),
      onBack: () => press("b"),
      onShow: () => {
        setS(read());
        setTime(clock());
        setRow("actions");
        setCol({ actions: 0, apps: 0 });
        setLeaving(false);
      },
    };
    const keys: Record<string, string> = { ArrowUp: "up", ArrowDown: "down", ArrowLeft: "left", ArrowRight: "right", Enter: "a", Escape: "b", x: "x" };
    const onKey = (e: KeyboardEvent) => keys[e.key] && press(keys[e.key]);
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  });

  const pct = (v: number) => `${Math.round(v * 100)}`;
  return (
    <div className={`screen${leaving ? " leaving" : ""}`}>
      <div className="backdrop" style={s.backdrop ? { backgroundImage: `url(${s.backdrop})` } : { background: "#1a1822" }} />
      <div className="shade" />
      <div className="bar">
        kasetka
        <span className="status">
          <span>
            {s.status.charging ? "⚡" : ""}
            {s.status.battery}%
          </span>
          <span>{time}</span>
        </span>
      </div>

      <div className="now">
        <div className="game">
          {s.current.icon ? <img src={s.current.icon} alt="" /> : <div className="ph" />}
          <div style={{ minWidth: 0 }}>
            <div className="t">{s.current.title}</div>
            <div className="s">Paused</div>
          </div>
        </div>
        <div className="actions">
          {actions.map((a, i) => (
            <div key={a.id} className={`btn ${a.kind ?? ""}${row === "actions" && col.actions === i ? " focus" : ""}`} onClick={a.run}>
              <span className="i">{a.icon}</span>
              {a.title}
            </div>
          ))}
        </div>
      </div>

      <div className="panel">
        <h4>Quick settings</h4>
        <div className={`slider${row === "volume" ? " focus" : ""}`} onClick={() => setRow("volume")}>
          <span>🔊</span>
          <div className="track">
            <div className="fill" style={{ width: `${s.levels.volume * 100}%` }} />
          </div>
          <span className="v">{pct(s.levels.volume)}</span>
        </div>
        <div className={`slider${row === "brightness" ? " focus" : ""}${s.levels.canBrightness ? "" : " off"}`} onClick={() => s.levels.canBrightness && setRow("brightness")}>
          <span>☀</span>
          <div className="track">
            <div className="fill" style={{ width: `${s.levels.brightness * 100}%` }} />
          </div>
          <span className="v">{pct(s.levels.brightness)}</span>
        </div>
      </div>

      {others.length > 0 && (
        <div className="open">
          <h4>Also open</h4>
          <div className="apps">
            {others.map((a, i) => (
              <div key={a.package} className={`app${row === "apps" && col.apps === i ? " focus" : ""}`} onClick={() => leave(() => api.switchTo(a.package))}>
                {a.icon ? <img src={a.icon} alt="" /> : <div className="ph" />}
                <span className="n">{a.title}</span>
              </div>
            ))}
          </div>
        </div>
      )}

      <div className="footer">
        <span className="hint">
          <b>A</b>Select
        </span>
        <span className="hint">
          <b>X</b>Close app
        </span>
        <span className="hint">
          <b>▲▼</b>Rows
        </span>
        <span className="sp" />
        <span className="hint">
          <b>B</b>Back to game
        </span>
      </div>
    </div>
  );
}

createRoot(document.getElementById("root") as HTMLElement).render(
  <StrictMode>
    <Overlay />
  </StrictMode>,
);
