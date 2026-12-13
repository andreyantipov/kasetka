import { readdirSync, readFileSync } from "node:fs";
import { join, relative, resolve } from "node:path";
import { describe, expect, it } from "vitest";

/** House rules for the UI that a reviewer keeps forgetting, checked over the source. */
const src = resolve(__dirname);
const files = (dir: string): string[] =>
  readdirSync(dir, { withFileTypes: true }).flatMap((e) => (e.isDirectory() ? files(join(dir, e.name)) : /\.tsx$/.test(e.name) ? [join(dir, e.name)] : []));

describe("UI rules", () => {
  it("a see-through full-screen backdrop always blurs: modals use Scrim / scrimStyle, never a bare dark tint", () => {
    const bare: string[] = [];
    for (const file of files(src))
      readFileSync(file, "utf8")
        .split("\n")
        .forEach((line, i) => {
          if (/inset:\s*0/.test(line) && /rgba\(0,\s*0,\s*0,/.test(line) && !/backdropFilter|scrimStyle/.test(line)) bare.push(`${relative(src, file)}:${i + 1}`);
        });
    expect(bare).toEqual([]);
  });
});
