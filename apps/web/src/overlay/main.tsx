import { StrictMode, useCallback, useEffect, useState } from "react";
import { createRoot } from "react-dom/client";
import "./overlay.css";

/**
 * The in-game menu (AYA button over a running game), drawn in a window kasetka's KeyService puts over the game.
 * The game keeps running underneath (paused by losing focus); nothing here leaves it unless asked to.
 * Native side: window.KasetkaOverlay (KeyService.kt).
 */
interface OverlayApi {
  /** JSON: { title, icon?, package } of the app under the menu. */
  info(): string;
  resume(): void;
  home(): void;
  close(): void;
  screenshot(): void;
}

type PadEvent = { button: string; pressed: boolean };

declare global {
  interface Window {
    KasetkaOverlay?: OverlayApi;
  }
}

const api: OverlayApi = window.KasetkaOverlay ?? {
  info: () => JSON.stringify({ title: "Fallout 2", package: "com.example.game" }),
  resume: () => console.info("[overlay] resume"),
  home: () => console.info("[overlay] home"),
  close: () => console.info("[overlay] close"),
  screenshot: () => console.info("[overlay] screenshot"),
};

// The palette the launcher painted last (same origin, so the same localStorage).
try {
  const saved = JSON.parse(localStorage.getItem("kasetka.palette") ?? "{}") as Record<string, string>;
  for (const [k, v] of Object.entries(saved)) document.documentElement.style.setProperty(`--k-${k}`, v);
} catch {}

const entries = [
  { title: "Resume", run: () => api.resume(), hint: "B" },
  { title: "kasetka", run: () => api.home() },
  { title: "Screenshot", run: () => api.screenshot() },
  { title: "Close game", run: () => api.close() },
] as const;

function Overlay() {
  const [info, setInfo] = useState(() => JSON.parse(api.info()) as { title: string; icon?: string });
  const [index, setIndex] = useState(0);
  const [leaving, setLeaving] = useState(false);
  const leave = useCallback((then: () => void) => {
    setLeaving(true);
    setTimeout(then, 110);
  }, []);
  useEffect(() => {
    const press = (button: string) => {
      if (leaving) return;
      if (button === "up") setIndex((i) => (i + entries.length - 1) % entries.length);
      else if (button === "down") setIndex((i) => (i + 1) % entries.length);
      else if (button === "a") leave(entries[index].run);
      else if (button === "b" || button === "start") leave(api.resume);
    };
    // What the native side calls (the launcher's own window.kasetka has a different shape).
    (window as unknown as { kasetka: { onPad: (e: PadEvent) => void; onBack: () => void; onShow: () => void } }).kasetka = {
      onPad: (e) => e.pressed && press(e.button),
      onBack: () => press("b"),
      // Shown again (the window is reused): fresh state.
      onShow: () => {
        setInfo(JSON.parse(api.info()));
        setIndex(0);
        setLeaving(false);
      },
    };
    const keys: Record<string, string> = { ArrowUp: "up", ArrowDown: "down", Enter: "a", Escape: "b" };
    const onKey = (e: KeyboardEvent) => keys[e.key] && press(keys[e.key]);
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [index, leaving, leave]);

  return (
    <div className={leaving ? "leaving" : undefined}>
      <div className="dim" onClick={() => leave(api.resume)} />
      <div className="panel">
        <div className="title">
          {info.icon && <img src={info.icon} alt="" />}
          <span>{info.title}</span>
        </div>
        <div className="sep" />
        {entries.map((e, i) => (
          <div
            key={e.title}
            className={`entry${i === index ? " active" : ""}`}
            onClick={() => {
              setIndex(i);
              leave(e.run);
            }}
          >
            {e.title}
            {"hint" in e && <span className="hint">{e.hint}</span>}
          </div>
        ))}
      </div>
    </div>
  );
}

createRoot(document.getElementById("root") as HTMLElement).render(
  <StrictMode>
    <Overlay />
  </StrictMode>,
);
