import { ButtonHint, SectionLabel, Surface, widget } from "@kasetka/sdk";
import { z } from "zod";
import { listing, priceOf, sizeOf } from "./catalog";

const KIND = { rom: "Game", apk: "Android app" } as const;

/**
 * A store listing over home: its cover, title, who made it, the facts (system, year, size, license) and what it
 * costs, with A to get it. The glass is the panel itself (data-panel), so the blur survives its pop-in.
 */
export const StoreListing = widget(
  {
    props: z.object({
      /** Bind to /ext/core.store/listing. */
      listing: listing.nullable(),
      /** The platform's display name, if known. */
      platform: z.string().nullable(),
    }),
    events: ["get"],
    description: "A store listing as a centered card: cover, title, author, facts, price, and footer hints (A Get, B Back). Bind `listing` to /ext/core.store/listing. Tapping Get emits `get`.",
  },
  ({ props, emit }) => {
    const l = props.listing;
    if (!l) return null;
    const cover = l.cover;
    const facts: Array<[string, string]> = [
      ["System", props.platform ?? l.platform],
      ["Type", KIND[l.kind]],
      ["Year", String(l.year)],
      ["Size", sizeOf(l.size)],
      ["Version", l.version],
      ["License", l.license],
    ];
    return (
      <Surface
        variant="glass"
        data-panel
        style={{
          position: "absolute",
          top: "50%",
          left: "50%",
          transform: "translate(-50%, -50%)",
          width: "min(520px, 92vw)",
          display: "grid",
          gridTemplateColumns: "148px 1fr",
          gap: "var(--k-space-lg)",
          padding: "var(--k-space-lg)",
          fontSize: "var(--k-text-body)",
        }}
      >
        <img src={cover} alt="" style={{ width: 148, height: 148, borderRadius: "var(--k-radius-md)", objectFit: "cover", background: "var(--k-highlight)" }} />
        <div style={{ minWidth: 0, display: "flex", flexDirection: "column", gap: "var(--k-space-xs)" }}>
          <div style={{ fontSize: "var(--k-text-display)", fontWeight: 700, lineHeight: 1.2 }}>{l.title}</div>
          <div style={{ opacity: 0.7 }}>{l.author}</div>
          <div style={{ marginTop: "var(--k-space-xs)", lineHeight: 1.35 }}>{l.summary}</div>
          {l.tags.length > 0 && <div style={{ opacity: 0.55, fontSize: "var(--k-text-caption)" }}>{l.tags.join(" · ")}</div>}
        </div>
        <div style={{ gridColumn: "1 / -1", display: "grid", gridTemplateColumns: "repeat(3, 1fr)", gap: "var(--k-space-xs) var(--k-space-md)" }}>
          {facts.map(([k, v]) => (
            <div key={k} style={{ minWidth: 0 }}>
              <SectionLabel style={{ paddingInline: 0, paddingBlock: 0 }}>{k}</SectionLabel>
              <div style={{ overflow: "hidden", textOverflow: "ellipsis", whiteSpace: "nowrap" }}>{v}</div>
            </div>
          ))}
        </div>
        <div style={{ gridColumn: "1 / -1", display: "flex", alignItems: "center", gap: "var(--k-space-xs)" }}>
          <span style={{ fontSize: "var(--k-text-title)", fontWeight: 700, marginRight: "var(--k-space-sm)" }}>{priceOf(l)}</span>
          <ButtonHint button="a" label={l.price === 0 ? "Get" : "Buy"} onClick={() => emit("get")} />
          <span style={{ flex: 1 }} />
          <ButtonHint button="b" label="Back" />
        </div>
      </Surface>
    );
  },
);
