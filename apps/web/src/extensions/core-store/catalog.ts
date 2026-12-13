import { z } from "zod";

/**
 * What a store's API serves (kasetka-infra's apps/store, /v1): the storefront — a featured game, genres, rows — and
 * search results. Covers and files are paths relative to the API's root; `apiUrl` resolves them.
 */
export const game = z.object({
  id: z.string(),
  title: z.string(),
  author: z.string(),
  year: z.number().nullable(),
  platform: z.string(),
  genres: z.array(z.string()),
  summary: z.string(),
  license: z.string(),
  licenseUrl: z.string().nullable(),
  homepage: z.string().nullable(),
  fileName: z.string(),
  /** Android games: the app's package, installed from the APK at `file`; ROMs have none. */
  package: z.string().nullish(),
  size: z.number().nullable(),
  sha256: z.string().nullable(),
  cover: z.string(),
  file: z.string(),
  added: z.string(),
});
export type Game = z.infer<typeof game>;

export const genre = z.object({ id: z.string(), title: z.string(), count: z.number() });
export type Genre = z.infer<typeof genre>;

export const front = z.object({
  version: z.literal(1),
  featured: z.string().nullable(),
  genres: z.array(genre),
  rows: z.array(z.object({ id: z.string(), title: z.string(), games: z.array(z.string()) })),
  games: z.array(game),
});
export type Front = z.infer<typeof front>;

export const results = z.object({ query: z.string(), genre: z.string().nullable(), games: z.array(game) });
export type Results = z.infer<typeof results>;

/** The API's root from store.json: { "api": "https://…/" } (an older { "catalog": "https://…/v1/catalog" } works too). */
export function apiRoot(config: { api?: string; catalog?: string } | undefined): string | undefined {
  const raw = config?.api ?? config?.catalog?.replace(/\/v1\/[^/]*$/, "/");
  if (!raw || !/^https?:\/\//.test(raw)) return undefined;
  return raw.endsWith("/") ? raw : `${raw}/`;
}

export const apiUrl = (root: string, path: string) => new URL(path, root).toString();

export function sizeOf(bytes: number | null): string {
  if (bytes === null) return "—";
  if (bytes < 1024 * 1024) return `${Math.max(1, Math.round(bytes / 1024))} KB`;
  return `${(bytes / 1024 / 1024).toFixed(bytes < 10 * 1024 * 1024 ? 1 : 0)} MB`;
}
