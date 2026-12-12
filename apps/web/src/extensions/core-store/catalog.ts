import type { Item } from "@kasetka/sdk";
import { z } from "zod";

/**
 * The store's catalog as kasetka reads it (version 1). The store owns the shape; this is the part the Store tab
 * uses, checked on arrival so a broken or newer catalog shows a notice instead of a broken shelf. Platform ids are
 * kasetka's own, so a listing takes its system's media (a GB cartridge, a PS1 case, an Android card).
 */
export const listing = z.object({
  id: z.string(),
  title: z.string(),
  platform: z.string(),
  kind: z.enum(["rom", "apk"]),
  author: z.string(),
  license: z.string(),
  year: z.number(),
  version: z.string(),
  size: z.number(),
  summary: z.string(),
  tags: z.array(z.string()),
  price: z.number(),
  currency: z.string(),
  cover: z.string(),
});
export type Listing = z.infer<typeof listing>;

export const catalog = z.object({
  version: z.literal(1),
  updated: z.string(),
  sections: z.array(z.object({ id: z.string(), title: z.string(), items: z.array(z.string()) })),
  items: z.array(listing),
});
export type Catalog = z.infer<typeof catalog>;

/** A listing as an item on the shelf; its cover is resolved against the catalog's address. */
export const itemOf = (l: Listing, base: string): Item => ({
  kind: "custom",
  type: "store-listing",
  id: l.id,
  title: l.title,
  platform: l.platform,
  cover: new URL(l.cover, base).href,
  data: l,
});

/** "Free", or the price in its currency ("£4.99"). */
export const priceOf = (l: Pick<Listing, "price" | "currency">): string => {
  if (l.price === 0) return "Free";
  try {
    return new Intl.NumberFormat("en-GB", { style: "currency", currency: l.currency }).format(l.price / 100);
  } catch {
    return `${(l.price / 100).toFixed(2)} ${l.currency}`;
  }
};

/** Bytes as people read them: "250 KB", "8.7 MB". */
export const sizeOf = (bytes: number): string =>
  bytes < 1_000_000 ? `${Math.max(1, Math.round(bytes / 1000))} KB` : bytes < 1_000_000_000 ? `${(bytes / 1_000_000).toFixed(1)} MB` : `${(bytes / 1_000_000_000).toFixed(2)} GB`;
