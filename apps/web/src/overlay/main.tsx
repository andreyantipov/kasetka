import { Icon, type IconName, Logo } from "@kasetka/sdk";
import { StrictMode, useCallback, useEffect, useRef, useState, type ReactNode } from "react";
import { createRoot } from "react-dom/client";
import "./overlay.css";

/**
 * The in-game menu (AYA over a running game), shown by GameMenu.kt in a window over the game, which stays where it
 * is. Laid out like the Steam Deck's quick access panel: one column on the right; the game, dimmed, behind it.
 *
 * Division of work, for smoothness: the native side draws the picture of the game behind (already blurred and
 * darkened, no image crosses into JS), fades the whole window in and out, and runs every action after the fade.
 * The native side also slides this page in and out (its panel is its right edge); the page only says which action
 * was picked.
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
const native = (window as unknown as { KasetkaOverlay?: OverlayApi }).KasetkaOverlay;
const api: OverlayApi = native ?? {
  info: () => JSON.stringify(demo[0]),
  running: () => JSON.stringify(demo),
  status: () => JSON.stringify({ battery: 34, charging: false }),
  levels: () => JSON.stringify({ volume: 0.6, brightness: 0.8, canBrightness: true }),
  resume: () => console.info("[overlay] resume"),
  home: () => console.info("[overlay] home"),
  switchTo: (p) => console.info("[overlay] switch", p),
  close: (p) => console.info("[overlay] close", p),
  screenshot: () => console.info("[overlay] screenshot"),
};
// In a desktop browser (no native side) a picture can stand in for the game: ?bg=<url>.
const desktopBg = (window as unknown as { KasetkaOverlay?: unknown }).KasetkaOverlay ? "" : (new URLSearchParams(location.search).get("bg") ?? "");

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
  levels: parse<Levels>(api.levels?.(), { volume: 0.5, brightness: 0.5, canBrightness: false }),
});
const clock = () => new Date().toLocaleTimeString([], { hour: "2-digit", minute: "2-digit", hourCycle: "h23" });
const batteryIcon = (level: number, charging: boolean): IconName =>
  charging ? "battery-charging" : level <= 10 ? "battery-warning" : level <= 30 ? "battery-low" : level <= 70 ? "battery-medium" : "battery-full";

/** One focus position: the tiles row, an open app, or a slider. */
type Spot = { kind: "tiles" } | { kind: "app"; app: App } | { kind: "volume" } | { kind: "brightness" };

function Overlay() {
  const [s, setS] = useState(read);
  const [time, setTime] = useState(clock);
  const [at, setAt] = useState(0);
  const [tile, setTile] = useState(1); // Resume: A right away goes back to the game
  const [open, setOpen] = useState(false); // the panel slid in
  // An action was picked: ignore further presses until the native side has hidden the menu (it calls onHidden).
  const busy = useRef(false);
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
  /** Every way out goes through here: once, and the native side fades out and then does it. */
  const leave = useCallback((run: () => void) => {
    if (busy.current) return;
    busy.current = true;
    setOpen(false);
    try {
      run();
    } catch (e) {
      // Never stay stuck half-closed: if the native call failed, the menu still works.
      console.error("[overlay]", e);
      busy.current = false;
      setOpen(true);
    }
  }, []);
  const close = useCallback(
    (pkg: string) => {
      if (pkg === s.current.package) return leave(() => api.close(pkg));
      api.close(pkg); // another app: the menu stays, so several can be closed in a row
      setS((x) => ({ ...x, apps: x.apps.filter((a) => a.package !== pkg) }));
    },
    [s.current.package, leave],
  );
  const tiles: Array<{ id: string; glyph: ReactNode; title: string; run: () => void; danger?: boolean }> = [
    { id: "home", glyph: <Logo size={13} />, title: "kasetka", run: () => leave(() => api.home()) },
    { id: "resume", glyph: <Icon name="play" weight="fill" size={18} />, title: "Resume", run: () => leave(() => api.resume()) },
    { id: "shot", glyph: <Icon name="camera" size={18} />, title: "Capture", run: () => leave(() => api.screenshot()) },
    { id: "close", glyph: <Icon name="close" size={18} />, title: "Close", run: () => close(s.current.package), danger: true },
  ];
  const adjust = (key: "volume" | "brightness", d: number) => {
    const v = Math.min(1, Math.max(0, Math.round((levels.current[key] + d * 0.1) * 10) / 10));
    setS((x) => ({ ...x, levels: { ...x.levels, [key]: v } }));
    if (key === "volume") api.setVolume?.(v);
    else api.setBrightness?.(v);
  };

  useEffect(() => {
    const t = setInterval(() => setTime(clock), 10_000);
    // First load: slide in (later showings call onShow).
    const f = requestAnimationFrame(() => setOpen(true));
    return () => {
      clearInterval(t);
      cancelAnimationFrame(f);
    };
  }, []);

  useEffect(() => {
    const wrap = (i: number, n: number) => (n ? (i + n) % n : 0);
    const press = (b: string) => {
      if (busy.current) return;
      if (b === "b" || b === "start") return leave(() => api.resume());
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
      // Native: the window is about to fade in. Fresh state, panel out, then slide it in on the next frame.
      onShow: () => {
        busy.current = false;
        setS(read());
        setTime(clock());
        setAt(0);
        setTile(1);
        setOpen(false);
        requestAnimationFrame(() => requestAnimationFrame(() => setOpen(true)));
      },
      // Native: the volume keys changed a level while the menu is open.
      onLevels: () => setS((x) => ({ ...x, levels: parse<Levels>(api.levels?.(), x.levels) })),
      // Native: the window is gone (by an action here, or AYA again). Ready for next time, panel out.
      onHidden: () => {
        busy.current = false;
        setOpen(false);
      },
    };
    const keys: Record<string, string> = { ArrowUp: "up", ArrowDown: "down", ArrowLeft: "left", ArrowRight: "right", Enter: "a", Escape: "b", x: "x" };
    const onKey = (e: KeyboardEvent) => keys[e.key] && press(keys[e.key]);
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  });

  const on = (k: Spot["kind"], pkg?: string) => spot.kind === k && (k !== "app" || (spot.kind === "app" && spot.app.package === pkg));
  const pct = (v: number) => `${Math.round(v * 100)}`;
  const volumeIcon: IconName = s.levels.volume === 0 ? "speaker-off" : s.levels.volume < 0.5 ? "speaker-low" : "speaker-high";
  return (
    // A tap on the game side goes back to the game.
    <div className={`screen${open ? " open" : ""}${native ? "" : " desktop"}`} onClick={(e) => e.target === e.currentTarget && leave(() => api.resume())} style={desktopBg ? { backgroundImage: `url(${desktopBg})` } : undefined}>
      <div className="panel">
        <div className="head">
          <Logo size={12} />
          <span className="sp" />
          <span className="stat">
            <Icon name={batteryIcon(s.status.battery, s.status.charging)} size={14} />
            {s.status.battery}%
          </span>
          <span>{time}</span>
        </div>
        <div className="now">
          {s.current.icon ? <img src={s.current.icon} alt="" /> : <div className="ph" />}
          <div style={{ minWidth: 0 }}>
            <div className="t">{s.current.title}</div>
            <div className="s">
              <Icon name="pause" weight="fill" size={9} /> Paused
            </div>
          </div>
        </div>
        <div className="tiles">
          {tiles.map((t, i) => (
            <div key={t.id} className={`tile${t.danger ? " danger" : ""}${on("tiles") && tile === i ? " focus" : ""}`} onClick={t.run}>
              <span className="g">{t.glyph}</span>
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
                  <span className="x">
                    <b>X</b> close
                  </span>
                </div>
              ))}
            </div>
          </>
        )}
        <div className="grow" />
        <div className="list">
          <div className={`slider${on("volume") ? " focus" : ""}`}>
            <Icon name={volumeIcon} size={15} />
            <div className="track">
              <div className="fill" style={{ transform: `scaleX(${s.levels.volume})` }} />
            </div>
            <span className="v">{pct(s.levels.volume)}</span>
          </div>
          {s.levels.canBrightness && (
            <div className={`slider${on("brightness") ? " focus" : ""}`}>
              <Icon name={s.levels.brightness < 0.4 ? "sun-dim" : "sun"} size={15} />
              <div className="track">
                <div className="fill" style={{ transform: `scaleX(${s.levels.brightness})` }} />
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
