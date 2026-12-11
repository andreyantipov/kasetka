import { readdirSync, readFileSync } from "node:fs";
import { join, relative, resolve } from "node:path";
import { describe, expect, it } from "vitest";

/**
 * Layers import downward only: app → widgets → features → shared.
 * Within a layer, slices (e.g. features/library, features/launch) may use each other only from features
 * (a feature can build on another feature's service), never sideways between widgets.
 */
const order = ["shared", "features", "widgets", "app"] as const;
const src = resolve(__dirname);

function files(dir: string): string[] {
  return readdirSync(dir, { withFileTypes: true }).flatMap((e) =>
    e.isDirectory() ? files(join(dir, e.name)) : /\.tsx?$/.test(e.name) ? [join(dir, e.name)] : [],
  );
}

const layerOf = (path: string) => relative(src, path).split("/")[0] as (typeof order)[number];
const sliceOf = (path: string) => relative(src, path).split("/").slice(0, 2).join("/");

describe("architecture", () => {
  const violations: string[] = [];
  for (const file of files(src)) {
    const from = layerOf(file);
    if (!order.includes(from)) continue;
    for (const [, spec] of readFileSync(file, "utf8").matchAll(/from "(\.[^"]+)"/g)) {
      const target = resolve(file, "..", spec);
      const to = layerOf(target);
      if (!order.includes(to)) continue;
      const rel = `${relative(src, file)} → ${relative(src, target)}`;
      if (order.indexOf(to) > order.indexOf(from)) violations.push(`upward: ${rel}`);
      if (to === from && from === "widgets" && sliceOf(file) !== sliceOf(target)) violations.push(`sideways: ${rel}`);
    }
  }

  it("imports only go down the layers", () => {
    expect(violations).toEqual([]);
  });
});
