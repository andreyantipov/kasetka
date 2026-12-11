import { describe, expect, it } from "vitest";
import { rewriteImports, shimSource } from "./modules";

describe("shared modules", () => {
  it("points bare imports of shared modules at their shims and leaves others alone", () => {
    const code = `import{Effect as e}from"effect";import x from 'react';import "zod";const m=import("react/jsx-runtime");import y from "./local.js";import z from "lodash";`;
    const out = rewriteImports(code, { effect: "blob:1", react: "blob:2", zod: "blob:3", "react/jsx-runtime": "blob:4" });
    expect(out).toBe(`import{Effect as e}from"blob:1";import x from 'blob:2';import "blob:3";const m=import("blob:4");import y from "./local.js";import z from "lodash";`);
  });

  it("re-exports every identifier-named export", () => {
    const src = shimSource("lib", { a: 1, catch: 2, default: 3, "not-an-id": 4 });
    expect(src).toContain("export { _0 as a, _1 as catch };");
    expect(src).not.toContain("not-an-id");
    expect(src).toContain('globalThis.__kasetkaShared["lib"]');
  });
});
