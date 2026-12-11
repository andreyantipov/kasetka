import { readdirSync, readFileSync } from "node:fs";
import { join, relative, resolve } from "node:path";
import { describe, expect, it } from "vitest";

/**
 * Who may import whom (relative imports only; packages like @kasetka/sdk are always fine):
 * - shared      → shared
 * - host        → shared, host            (the kernel knows no particular extension)
 * - extensions  → shared, its own folder  (everything else through @kasetka/sdk, like third-party ones)
 * - app         → anything                (composition root)
 */
const allowed: Record<string, (from: string, to: string) => boolean> = {
  shared: (_, to) => to.startsWith("shared/"),
  host: (_, to) => to.startsWith("shared/") || to.startsWith("host/"),
  extensions: (from, to) => to.startsWith("shared/") || to.split("/").slice(0, 2).join("/") === from.split("/").slice(0, 2).join("/"),
  app: () => true,
};
const src = resolve(__dirname);

function files(dir: string): string[] {
  return readdirSync(dir, { withFileTypes: true }).flatMap((e) =>
    e.isDirectory() ? files(join(dir, e.name)) : /\.tsx?$/.test(e.name) ? [join(dir, e.name)] : [],
  );
}

describe("architecture", () => {
  it("imports respect the layers", () => {
    const violations: string[] = [];
    for (const file of files(src)) {
      const from = relative(src, file);
      const rule = allowed[from.split("/")[0]];
      if (!rule) continue;
      for (const [, spec] of readFileSync(file, "utf8").matchAll(/from "(\.[^"]+)"/g)) {
        const to = relative(src, resolve(file, "..", spec));
        if (!rule(from, to)) violations.push(`${from} → ${to}`);
      }
    }
    expect(violations).toEqual([]);
  });
});
