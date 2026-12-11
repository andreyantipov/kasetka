import { StrictMode, useCallback, useEffect, useState } from "react";
import { createRoot } from "react-dom/client";
import "./overlay.css";

/**
 * The in-game menu (AYA over a running game), in a window GameMenu.kt puts over the game. The game stays where it is.
 * Top: the apps left open (the one under the menu first) to switch between or close; below: what to do with the
 * focused one. Native side: window.KasetkaOverlay.
 */
interface App {
  package: string;
  title: string;
  icon?: string;
}
interface OverlayApi {
  info(): string;
  running(): string;
  status(): string;
  resume(): void;
  home(): void;
  switchTo(pkg: string): void;
  close(pkg: string): void;
  screenshot(): void;
}
type PadEvent = { button: string; pressed: boolean };

const demo: App[] = [
  { package: "com.example.fallout", title: "Fallout 2" },
  { package: "com.retroarch", title: "RetroArch" },
  { package: "com.example.vcmi", title: "VCMI" },
];
const api: OverlayApi = (window as unknown as { KasetkaOverlay?: OverlayApi }).KasetkaOverlay ?? {
  info: () => JSON.stringify(demo[0]),
  running: () => JSON.stringify(demo),
  status: () => JSON.stringify({ battery: 76, charging: false }),
  resume: () => console.info("[overlay] resume"),
  home: () => console.info("[overlay] home"),
  switchTo: (p) => console.info("[overlay] switch", p),
  close: (p) => console.info("[overlay] close", p),
  screenshot: () => console.info("[overlay] screenshot"),
};

// The palette the launcher painted last (same origin, so the same localStorage).
try {
  const saved = JSON.parse(localStorage.getItem("kasetka.palette") ?? "{}") as Record<string, string>;
  for (const [k, v] of Object.entries(saved)) document.documentElement.style.setProperty(`--k-${k}`, v);
} catch {}

const read = () => ({
  current: (JSON.parse(api.info()) as App).package,
  apps: JSON.parse(api.running()) as App[],
  status: JSON.parse(api.status()) as { battery: number; charging: boolean },
});
const clock = () => new Date().toLocaleTimeString([], { hour: "2-digit", minute: "2-digit" });

type Action = { title: string; run: () => void; danger?: boolean };

function Overlay() {
  const [state, setState] = useState(read);
  const [time, setTime] = useState(clock);
  const [zone, setZone] = useState<"apps" | "actions">("apps");
  const [app, setApp] = useState(0);
  const [act, setAct] = useState(0);
  const [leaving, setLeaving] = useState(false);

  const focused = state.apps[Math.min(app, state.apps.length - 1)];
  const isCurrent = focused?.package === state.current;
  const leave = useCallback((then: () => void) => {
    setLeaving(true);
    setTimeout(then, 110);
  }, []);
  const close = useCallback(
    (pkg: string) => {
      if (pkg === state.current) return leave(() => api.close(pkg));
      api.close(pkg);
      // Another app: closed in place, the menu stays for the next one.
      setState((s) => ({ ...s, apps: s.apps.filter((a) => a.package !== pkg) }));
      setApp((i) => Math.max(0, i - 1));
    },
    [state.current, leave],
  );
  const actions: Action[] = !focused
    ? [{ title: "kasetka", run: () => leave(api.home) }]
    : isCurrent
      ? [
          { title: "Resume", run: () => leave(api.resume) },
          { title: "Screenshot", run: () => leave(api.screenshot) },
          { title: "kasetka", run: () => leave(api.home) },
          { title: "Close", run: () => close(focused.package), danger: true },
        ]
      : [
          { title: `Switch to ${focused.title}`, run: () => leave(() => api.switchTo(focused.package)) },
          { title: "kasetka", run: () => leave(api.home) },
          { title: "Close", run: () => close(focused.package), danger: true },
        ];

  useEffect(() => {
    const t = setInterval(() => setTime(clock), 10_000);
    return () => clearInterval(t);
  }, []);

  useEffect(() => {
    const wrap = (i: number, n: number) => (n ? (i + n) % n : 0);
    const press = (button: string) => {
      if (leaving) return;
      if (button === "b" || button === "start") return leave(api.resume);
      if (button === "up" || button === "down") return setZone((z) => (z === "apps" ? "actions" : "apps"));
      const d = button === "left" ? -1 : button === "right" ? 1 : 0;
      if (d && zone === "apps") {
        setApp((i) => wrap(i + d, state.apps.length));
        setAct(0);
      } else if (d) setAct((i) => wrap(i + d, actions.length));
      else if (button === "x" && focused) close(focused.package);
      else if (button === "a") {
        if (zone === "actions") actions[act]?.run();
        else if (focused) leave(() => (isCurrent ? api.resume() : api.switchTo(focused.package)));
        else leave(api.home);
      }
    };
    (window as unknown as { kasetka: unknown }).kasetka = {
      onPad: (e: PadEvent) => e.pressed && press(e.button),
      onBack: () => press("b"),
      // Shown again (the window is kept between showings): fresh state.
      onShow: () => {
        setState(read());
        setTime(clock());
        setZone("apps");
        setApp(0);
        setAct(0);
        setLeaving(false);
      },
    };
    const keys: Record<string, string> = { ArrowUp: "up", ArrowDown: "down", ArrowLeft: "left", ArrowRight: "right", Enter: "a", Escape: "b", x: "x" };
    const onKey = (e: KeyboardEvent) => keys[e.key] && press(keys[e.key]);
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [zone, act, actions, focused, isCurrent, state.apps.length, leaving, leave, close]);

  return (
    <div className={`screen zone-${zone}${leaving ? " leaving" : ""}`}>
      <div className="bar">
        <span className="brand">kasetka</span>
        <span className="status">
          <span>
            {state.status.charging ? "⚡" : ""}
            {state.status.battery}%
          </span>
          <span>{time}</span>
        </span>
      </div>
      <div className="body">
        <div className="heading">Open</div>
        <div className="apps">
          {state.apps.map((a, i) => (
            <div
              key={a.package}
              className={`tile${i === app ? " focus" : ""}`}
              onClick={() => {
                setApp(i);
                setZone("apps");
                leave(() => (a.package === state.current ? api.resume() : api.switchTo(a.package)));
              }}
            >
              {a.icon ? <img src={a.icon} alt="" /> : <div style={{ width: 64, height: 64, borderRadius: 14, background: "var(--k-pill)" }} />}
              <span className="name">{a.title}</span>
              <span className={`tag${a.package === state.current ? "" : " muted"}`}>{a.package === state.current ? "Playing" : "Paused"}</span>
            </div>
          ))}
        </div>
        <div className="actions">
          {actions.map((x, i) => (
            <div key={x.title} className={`action${x.danger ? " danger" : ""}${zone === "actions" && i === act ? " focus" : ""}`} onClick={x.run}>
              {x.title}
            </div>
          ))}
        </div>
      </div>
      <div className="footer">
        <span className="hint">
          <b>A</b>
          {isCurrent ? "Resume" : "Switch"}
        </span>
        <span className="hint">
          <b>X</b>Close
        </span>
        <span className="hint">
          <b>▲▼</b>Actions
        </span>
        <span className="spacer" />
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
