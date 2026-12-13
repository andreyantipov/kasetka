import { useBoundProp } from "@json-render/react";
import { ButtonHint, type Button, Icon, KeyboardPanel, Surface, widget } from "@kasetka/sdk";
import { type CSSProperties, type ReactNode, useEffect, useRef } from "react";
import { z } from "zod";
import { apiUrl, front as frontSchema, type Game, results as resultsSchema, sizeOf } from "./catalog";
import { colOf, type FrontRow, freshUi, gameById, owns, rowsOf, type Ui } from "./model";

const anyState = z.any().nullable();

/** Platforms as /library/platforms publishes them: id → { title, short }. */
type Platforms = Record<string, { title: string; short: string }>;

const CARD_W = 96;

/** Keeps the focused element in view as the D-pad moves. */
function useFocusInView(key: string) {
  const root = useRef<HTMLDivElement>(null);
  useEffect(() => {
    root.current?.querySelector<HTMLElement>("[data-focused=true]")?.scrollIntoView({ block: "nearest", inline: "nearest", behavior: "smooth" });
  }, [key]);
  return root;
}

function Cover({ api, g, size, style }: { api: string; g: Game; size: number; style?: CSSProperties }) {
  return (
    <img
      src={apiUrl(api, g.cover)}
      alt=""
      loading="lazy"
      style={{ width: size, height: size * 0.9, objectFit: "cover", imageRendering: "pixelated", borderRadius: "var(--k-radius-md)", background: "var(--k-highlight)", display: "block", ...style }}
    />
  );
}

const ring = (on: boolean): CSSProperties => ({
  outline: on ? "3px solid var(--k-accent)" : "3px solid transparent",
  outlineOffset: 2,
  transform: on ? "scale(1.04)" : "none",
  transition: "transform var(--k-motion-fast), outline-color var(--k-motion-fast)",
});

function Badge({ children, tone }: { children: ReactNode; tone?: "accent" }) {
  return (
    <span
      style={{
        fontSize: "var(--k-text-caption)",
        padding: "1px 6px",
        borderRadius: 999,
        background: tone === "accent" ? "var(--k-accent)" : "var(--k-highlight)",
        color: tone === "accent" ? "var(--k-on-accent)" : undefined,
        whiteSpace: "nowrap",
      }}
    >
      {children}
    </span>
  );
}

function GameCard(p: { api: string; g: Game; focused: boolean; owned: boolean; platforms: Platforms; onClick: () => void }) {
  return (
    <div data-focused={p.focused} onClick={p.onClick} style={{ width: CARD_W, flex: "none", cursor: "pointer" }}>
      <div style={{ position: "relative", borderRadius: "var(--k-radius-md)", ...ring(p.focused) }}>
        <Cover api={p.api} g={p.g} size={CARD_W} />
        {p.owned && (
          <span style={{ position: "absolute", right: 4, top: 4 }}>
            <Badge tone="accent">Installed</Badge>
          </span>
        )}
      </div>
      <div style={{ marginTop: 6, fontWeight: 600, overflow: "hidden", textOverflow: "ellipsis", whiteSpace: "nowrap" }}>{p.g.title}</div>
      <div style={{ fontSize: "var(--k-text-caption)", color: "var(--k-muted)", whiteSpace: "nowrap" }}>
        {p.platforms[p.g.platform]?.short ?? p.g.platform.toUpperCase()} · Free
      </div>
    </div>
  );
}

function Strip(p: { row: FrontRow; col: number; focused: boolean; genre: string | null; titles: Record<string, string>; onPick: (i: number) => void }) {
  return (
    <div style={{ display: "flex", gap: "var(--k-space-xs)", padding: "var(--k-space-sm) var(--k-edge)", overflowX: "auto", scrollbarWidth: "none" }}>
      {p.row.entries.map((e, i) => {
        const on = p.focused && i === p.col;
        const chosen = e === (p.genre ?? "all");
        return (
          <div
            key={e}
            data-focused={on}
            onClick={() => p.onPick(i)}
            style={{
              display: "flex",
              alignItems: "center",
              gap: 6,
              flex: "none",
              padding: "4px 12px",
              borderRadius: 999,
              cursor: "pointer",
              fontWeight: 600,
              background: on ? "var(--k-accent)" : chosen ? "var(--k-fg)" : "var(--k-highlight)",
              color: on ? "var(--k-on-accent)" : chosen ? "var(--k-bg)" : undefined,
              transition: "background-color var(--k-motion-fast)",
            }}
          >
            {e === "search" && <Icon name="search" size={14} />}
            {e === "search" ? "Search" : e === "all" ? "All" : (p.titles[e] ?? e)}
          </div>
        );
      })}
    </div>
  );
}

function Hero(p: { api: string; g: Game; focused: boolean; owned: boolean; platforms: Platforms; genres: Record<string, string>; onClick: () => void }) {
  const g = p.g;
  return (
    <div style={{ padding: "6px var(--k-edge)" }}>
      <div
        data-focused={p.focused}
        onClick={p.onClick}
        style={{ display: "flex", gap: "var(--k-space-md)", padding: "var(--k-space-sm)", borderRadius: "var(--k-radius-lg)", background: "var(--k-highlight)", cursor: "pointer", ...ring(p.focused) }}
      >
        <Cover api={p.api} g={g} size={132} />
        <div style={{ minWidth: 0, display: "flex", flexDirection: "column", gap: 6 }}>
          <div style={{ fontSize: "var(--k-text-caption)", color: "var(--k-muted)", textTransform: "uppercase", letterSpacing: 1 }}>Featured</div>
          <div style={{ fontSize: "var(--k-text-title)", fontWeight: 700, lineHeight: 1.15 }}>{g.title}</div>
          <div style={{ color: "var(--k-muted)", fontSize: "var(--k-text-caption)" }}>
            {g.author}
            {g.year ? ` · ${g.year}` : ""} · {p.platforms[g.platform]?.title ?? g.platform}
          </div>
          <div style={{ lineHeight: 1.35, display: "-webkit-box", WebkitLineClamp: 2, WebkitBoxOrient: "vertical", overflow: "hidden" }}>{g.summary}</div>
          <div style={{ display: "flex", gap: 6, marginTop: "auto" }}>
            {p.owned ? <Badge tone="accent">Installed</Badge> : <Badge tone="accent">Free</Badge>}
            {g.genres.map((x) => (
              <Badge key={x}>{p.genres[x] ?? x}</Badge>
            ))}
          </div>
        </div>
      </div>
    </div>
  );
}

function GameRow(p: { title: string; children: ReactNode }) {
  return (
    <div style={{ padding: "var(--k-space-xs) 0" }}>
      {p.title && <div style={{ fontWeight: 700, fontSize: "var(--k-text-title)", padding: "0 var(--k-edge) var(--k-space-xs)" }}>{p.title}</div>}
      <div style={{ display: "flex", gap: "var(--k-space-md)", overflowX: "auto", scrollbarWidth: "none", padding: "6px var(--k-edge)" }}>{p.children}</div>
    </div>
  );
}

function GamePage(p: { api: string; g: Game; owned: boolean; downloading: boolean; platforms: Platforms; genres: Record<string, string>; onGet: () => void }) {
  const g = p.g;
  const facts: Array<[string, string]> = [
    ["System", p.platforms[g.platform]?.title ?? g.platform],
    ["Year", g.year ? String(g.year) : "—"],
    ["Size", sizeOf(g.size)],
    ["License", g.license],
  ];
  const label = p.downloading ? "Downloading…" : p.owned ? "Installed" : "Get · Free";
  return (
    <div style={{ display: "flex", gap: "var(--k-space-lg)", padding: "var(--k-space-lg) var(--k-edge)" }}>
      <Cover api={p.api} g={g} size={168} />
      <div style={{ minWidth: 0, flex: 1, display: "flex", flexDirection: "column", gap: "var(--k-space-sm)" }}>
        <div style={{ fontSize: "var(--k-text-display)", fontWeight: 700, lineHeight: 1.15 }}>{g.title}</div>
        <div style={{ color: "var(--k-muted)" }}>{g.author}</div>
        <div style={{ display: "flex", gap: 6, flexWrap: "wrap" }}>
          {g.genres.map((x) => (
            <Badge key={x}>{p.genres[x] ?? x}</Badge>
          ))}
        </div>
        <div style={{ lineHeight: 1.4 }}>{g.summary}</div>
        <div style={{ display: "grid", gridTemplateColumns: "repeat(4, auto)", justifyContent: "start", gap: "2px var(--k-space-lg)", marginTop: "var(--k-space-xs)" }}>
          {facts.map(([k]) => (
            <div key={k} style={{ fontSize: "var(--k-text-caption)", color: "var(--k-muted)" }}>
              {k}
            </div>
          ))}
          {facts.map(([k, v]) => (
            <div key={k} style={{ whiteSpace: "nowrap" }}>
              {v}
            </div>
          ))}
        </div>
        <div
          onClick={p.onGet}
          style={{
            alignSelf: "flex-start",
            marginTop: "var(--k-space-sm)",
            display: "flex",
            alignItems: "center",
            gap: 8,
            padding: "8px 18px",
            borderRadius: 999,
            fontWeight: 700,
            cursor: "pointer",
            background: p.owned ? "var(--k-highlight)" : "var(--k-accent)",
            color: p.owned ? undefined : "var(--k-on-accent)",
            opacity: p.downloading ? 0.7 : 1,
          }}
        >
          <Icon name={p.owned ? "check" : p.downloading ? "reload" : "play"} size={14} />
          {label}
        </div>
      </div>
    </div>
  );
}

function Message({ title, text }: { title: string; text: string }) {
  return (
    <div style={{ display: "grid", placeItems: "center", height: "100%", textAlign: "center" }}>
      <div>
        <div style={{ fontSize: "var(--k-text-display)", fontWeight: 700 }}>{title}</div>
        <div style={{ color: "var(--k-muted)", marginTop: 6 }}>{text}</div>
      </div>
    </div>
  );
}

/**
 * The store: a full screen under the tab bar. The front page has a strip (Search, All, the genres) and rows — the
 * featured game, New, a row per genre, or a genre's games as a grid; a game's page has its facts and Get; search has
 * results over an on-screen keyboard. The buttons go to core.store's actions, which move `ui` ($bindState); taps
 * move it here and emit `press`.
 */
export const Storefront = widget(
  {
    props: z.object({
      /** /ext/core.store/status: { state: "loading" | "ok" | "setup" | "offline" | "unknown", text }. */
      status: anyState,
      /** /ext/core.store/front */
      front: anyState,
      /** /ext/core.store/ui ($bindState) */
      ui: anyState,
      /** /ext/core.store/results */
      results: anyState,
      /** /ext/core.store/owned: file names of the ROMs in the library, lower case. */
      owned: anyState,
      /** /ext/core.store/downloading: the id of the game being downloaded. */
      downloading: anyState,
      /** /ext/core.store/api: the API's root URL. */
      api: anyState,
      /** /library/platforms */
      platforms: anyState,
    }),
    events: ["press"],
    description:
      "The store screen (front page with genres and rows, a game's page, search with a keyboard). Bind the props to core.store's state; `ui` with $bindState. Taps move `ui` and emit `press`.",
  },
  ({ props, emit, bindings }) => {
    const [bound, setUi] = useBoundProp(props.ui as Ui | null, bindings?.ui);
    const ui: Ui = { ...freshUi, ...(bound ?? {}) };
    const parsedFront = frontSchema.safeParse(props.front);
    const front = parsedFront.success ? parsedFront.data : null;
    const parsedResults = resultsSchema.safeParse(props.results);
    const results = parsedResults.success ? parsedResults.data : null;
    const owned: string[] = Array.isArray(props.owned) ? props.owned : [];
    const platforms: Platforms = props.platforms ?? {};
    const api: string = typeof props.api === "string" ? props.api : "";
    const genres = Object.fromEntries((front?.genres ?? []).map((g) => [g.id, g.title]));
    const rows = rowsOf(front, ui.genre);
    const tap = (next: Partial<Ui>) => {
      setUi({ ...ui, ...next });
      setTimeout(() => emit("press"), 0);
    };
    const root = useFocusInView(`${ui.view}:${ui.row}:${JSON.stringify(ui.cols)}:${ui.result}:${ui.onResults}`);
    const status = props.status as { state: string; text?: string } | null;

    let body: ReactNode;
    let hints: Array<[Button, string]> = [];
    if (!front || status?.state !== "ok") {
      const s = status?.state ?? "loading";
      body =
        s === "loading" ? (
          <Message title="Store" text="Loading…" />
        ) : (
          <Message title={s === "setup" ? "Set up the store" : s === "unknown" ? "Store needs an update" : "Store offline"} text={status?.text ?? ""} />
        );
      hints = [["select", "Refresh"]];
    } else if (ui.view === "game") {
      const g = gameById(front, results?.games ?? [], ui.game);
      body = g ? <GamePage api={api} g={g} owned={owns(owned, g)} downloading={props.downloading === g.id} platforms={platforms} genres={genres} onGet={() => tap({})} /> : null;
      hints = [["a", g && owns(owned, g) ? "Open in Games" : "Get"], ["b", "Back"]];
    } else if (ui.view === "search") {
      const found = results?.query === ui.query ? results.games : [];
      body = (
        <div style={{ display: "flex", flexDirection: "column", height: "100%" }}>
          <div style={{ padding: "var(--k-space-sm) var(--k-edge) 0", color: "var(--k-muted)" }}>
            {ui.query ? `${found.length} found for “${ui.query}”` : "Type to search by title, author or description"}
          </div>
          <GameRow title="">
            {found.map((g, i) => (
              <GameCard key={g.id} api={api} g={g} focused={ui.onResults && i === ui.result} owned={owns(owned, g)} platforms={platforms} onClick={() => tap({ onResults: true, result: i })} />
            ))}
          </GameRow>
          <KeyboardPanel
            text={ui.query}
            k={ui.key}
            hints={false}
            active={!ui.onResults}
            onKey={(row, col) => tap({ onResults: false, key: { ...ui.key, row, col } })}
            style={{ position: "relative", left: 0, bottom: 0, transform: "none", margin: "auto auto var(--k-space-sm)" }}
          />
        </div>
      );
      hints = ui.onResults ? [["a", "Open"], ["b", "Keyboard"]] : [["a", "Type"], ["x", "Delete"], ["start", "Results"], ["b", "Back"]];
    } else {
      body = rows.map((row, r) => {
        const focused = r === ui.row;
        const col = colOf(ui, row);
        if (row.kind === "strip") return <Strip key={row.id} row={row} col={col} focused={focused} genre={ui.genre} titles={genres} onPick={(i) => tap({ row: r, cols: { ...ui.cols, [row.id]: i } })} />;
        if (row.kind === "hero") {
          const g = gameById(front, [], row.entries[0]);
          return g ? <Hero key={row.id} api={api} g={g} focused={focused} owned={owns(owned, g)} platforms={platforms} genres={genres} onClick={() => tap({ row: r })} /> : null;
        }
        return (
          <GameRow key={row.id} title={row.title}>
            {row.entries.map((id, i) => {
              const g = gameById(front, [], id);
              return g ? (
                <GameCard key={id} api={api} g={g} focused={focused && i === col} owned={owns(owned, g)} platforms={platforms} onClick={() => tap({ row: r, cols: { ...ui.cols, [row.id]: i } })} />
              ) : null;
            })}
          </GameRow>
        );
      });
      const on = rows[ui.row];
      hints = on?.kind === "strip" ? [["a", "Select"]] : [["a", "Open"]];
      if (ui.genre) hints.push(["b", "All games"]);
      hints.push(["select", "Refresh"]);
    }

    return (
      <div style={{ position: "absolute", inset: 0, background: "var(--k-bg)", color: "var(--k-fg)", fontSize: "var(--k-text-body)", display: "flex", flexDirection: "column" }}>
        <div ref={root} style={{ flex: 1, minHeight: 0, marginTop: "var(--k-bar-h)", overflowY: "auto", scrollbarWidth: "none", paddingBottom: "var(--k-space-md)" }}>
          {body}
        </div>
        <Surface variant="solid" radius="none" style={{ display: "flex", gap: "var(--k-space-xs)", padding: "6px var(--k-edge)" }}>
          <ButtonHint button="l1" label="Tabs" />
          <span style={{ flex: 1 }} />
          {hints.map(([b, l]) => (
            <ButtonHint key={b} button={b} label={l} />
          ))}
        </Surface>
      </div>
    );
  },
);
