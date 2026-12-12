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
const clock = () => new Date().toLocaleTimeString([], { hour: "2-digit", minute: "2-digit", hourCycle: "h23" });
/** kasetka's mark (the same drawing as the launcher's logo). */
const Logo = () => (
  <svg width="24" height="16" viewBox="0 0 24 16" fill="none" stroke="currentColor" aria-label="kasetka" role="img">
    <rect x="1" y="1" width="22" height="14" rx="2.6" strokeWidth="1.7" />
    <circle cx="7.6" cy="6.6" r="2.3" fill="currentColor" stroke="none" />
    <circle cx="16.4" cy="6.6" r="2.3" fill="currentColor" stroke="none" />
    <path d="M7.6 8.9h8.8" strokeWidth="1.1" />
    <path d="M5.6 15l1.6-3.2h9.6l1.6 3.2" strokeWidth="1.4" strokeLinejoin="round" />
  </svg>
);

/** One focus position: the tiles row, an open app, or a slider. */
type Spot = { kind: "tiles" } | { kind: "app"; app: App } | { kind: "volume" } | { kind: "brightness" };

function Overlay() {
  const [s, setS] = useState(read);
  const [time, setTime] = useState(clock);
  const [at, setAt] = useState(0);
  const [tile, setTile] = useState(1); // Resume: A right away goes back to the game
  const [leaving, setLeaving] = useState(false);
  const levels = useRef(s.levels);
  levels.current = s.levels;

  const others = s.apps.filter((a) => a.package !== s.current.package);
  const spots: Spot[] = [
    { kind: "tiles" },
    ...others.map((app) => ({ kind: "app" as const, app })),
    { kind: "volume" },
    ...(s.levels.canBrightness ? [{ kind: "brightness" as const }] : []),
  ];
  const spot = spots[Math.min(at, spots.length - 1)];
  const leave = useCallback((then: () => void) => {
    setLeaving(true);
    setTimeout(then, 100);
  }, []);
  const close = useCallback(
    (pkg: string) => {
      if (pkg === s.current.package) return leave(() => api.close(pkg));
      api.close(pkg);
      setS((x) => ({ ...x, apps: x.apps.filter((a) => a.package !== pkg) }));
    },
    [s.current.package, leave],
  );
  // kasetka first: it is where the button leads home.
  const tiles = [
    { id: "home", glyph: <Logo />, title: "kasetka", run: () => leave(api.home) },
    { id: "resume", glyph: <span className="g">▶</span>, title: "Resume", run: () => leave(api.resume) },
    { id: "shot", glyph: <span className="g">◎</span>, title: "Capture", run: () => leave(api.screenshot) },
    { id: "close", glyph: <span className="g">✕</span>, title: "Close", run: () => close(s.current.package), danger: true },
  ];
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
      if (b === "up" || b === "down") return setAt((i) => wrap(Math.min(i, spots.length - 1) + (b === "down" ? 1 : -1), spots.length));
      const d = b === "left" ? -1 : b === "right" ? 1 : 0;
      if (spot.kind === "tiles") {
        if (d) setTile((i) => wrap(i + d, tiles.length));
        else if (b === "a") tiles[tile].run();
        else if (b === "x") close(s.current.package);
      } else if (spot.kind === "app") {
        if (b === "a") leave(() => api.switchTo(spot.app.package));
        else if (b === "x") close(spot.app.package);
      } else if (d) adjust(spot.kind, d);
    };
    (window as unknown as { kasetka: unknown }).kasetka = {
      onPad: (e: PadEvent) => e.pressed && press(e.button),
      onBack: () => press("b"),
      onShow: () => {
        setS(read());
        setTime(clock());
        setAt(0);
        setTile(1);
        setLeaving(false);
      },
    };
    const keys: Record<string, string> = { ArrowUp: "up", ArrowDown: "down", ArrowLeft: "left", ArrowRight: "right", Enter: "a", Escape: "b", x: "x" };
    const onKey = (e: KeyboardEvent) => keys[e.key] && press(keys[e.key]);
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  });

  const on = (k: Spot["kind"], pkg?: string) => spot.kind === k && (k !== "app" || (spot.kind === "app" && spot.app.package === pkg));
  const pct = (v: number) => `${Math.round(v * 100)}`;
  return (
    <div className={`screen${leaving ? " leaving" : ""}`}>
      <div className="game-bg" style={s.backdrop ? { backgroundImage: `url(${s.backdrop})` } : { background: "#1a1822" }} />
      <div className="panel">
        <div className="head">
          <Logo />
          <span className="sp" />
          <span>
            {s.status.charging ? "⚡" : ""}
            {s.status.battery}%
          </span>
          <span>{time}</span>
        </div>
        <div className="now">
          {s.current.icon ? <img src={s.current.icon} alt="" /> : <div className="ph" />}
          <div style={{ minWidth: 0 }}>
            <div className="t">{s.current.title}</div>
            <div className="s">Paused</div>
          </div>
        </div>
        <div className="tiles">
          {tiles.map((t, i) => (
            <div key={t.id} className={`tile${t.danger ? " danger" : ""}${on("tiles") && tile === i ? " focus" : ""}`} onClick={t.run}>
              {t.glyph}
              {t.title}
            </div>
          ))}
        </div>
        {others.length > 0 && (
          <>
            <div className="label">Also open</div>
            <div className="list">
              {others.map((a) => (
                <div key={a.package} className={`row${on("app", a.package) ? " focus" : ""}`} onClick={() => leave(() => api.switchTo(a.package))}>
                  {a.icon ? <img src={a.icon} alt="" /> : <div className="ph" />}
                  <span className="n">{a.title}</span>
                  <span className="x">X close</span>
                </div>
              ))}
            </div>
          </>
        )}
        <div className="grow" />
        <div className="list">
          <div className={`slider${on("volume") ? " focus" : ""}`}>
            <span>🔊</span>
            <div className="track">
              <div className="fill" style={{ width: `${s.levels.volume * 100}%` }} />
            </div>
            <span className="v">{pct(s.levels.volume)}</span>
          </div>
          {s.levels.canBrightness && (
            <div className={`slider${on("brightness") ? " focus" : ""}`}>
              <span>☀</span>
              <div className="track">
                <div className="fill" style={{ width: `${s.levels.brightness * 100}%` }} />
              </div>
              <span className="v">{pct(s.levels.brightness)}</span>
            </div>
          )}
        </div>
        <div className="hints">
          <span>
            <b>A</b>Select
          </span>
          <span>
            <b>X</b>Close
          </span>
          <span>
            <b>B</b>Back to game
          </span>
        </div>
      </div>
    </div>
  );
}

createRoot(document.getElementById("root") as HTMLElement).render(
  <StrictMode>
    <Overlay />
  </StrictMode>,
);
