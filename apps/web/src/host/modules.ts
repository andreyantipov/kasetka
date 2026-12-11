import * as JsonRender from "@json-render/react";
import * as Sdk from "@kasetka/sdk";
import * as Effect from "effect";
import * as React from "react";
import * as JsxRuntime from "react/jsx-runtime";
import * as Zod from "zod";

/** The shell's own module instances, handed to extensions (one React, one Effect runtime). Keep in sync with @kasetka/sdk/vite `shared`. */
export const sharedModules: Record<string, Record<string, unknown>> = {
  react: React,
  "react/jsx-runtime": JsxRuntime,
  effect: Effect,
  zod: Zod,
  "@json-render/react": JsonRender,
  "@kasetka/sdk": Sdk,
};

const GLOBAL = "__kasetkaShared";
const identifier = /^[A-Za-z_$][\w$]*$/;

/**
 * ES module source that re-exports one shared module from the global registry.
 * Exports go through aliases, so names that are reserved words (zod's `catch`, `enum`, `null`) work too.
 */
export function shimSource(name: string, module: Record<string, unknown>): string {
  const names = Object.keys(module).filter((k) => k !== "default" && identifier.test(k));
  return [
    `const m = globalThis.${GLOBAL}[${JSON.stringify(name)}];`,
    `export default ("default" in m ? m.default : m);`,
    ...names.map((n, i) => `const _${i} = m[${JSON.stringify(n)}];`),
    names.length ? `export { ${names.map((n, i) => `_${i} as ${n}`).join(", ")} };` : "",
  ].join("\n");
}

/**
 * Points an extension bundle's bare imports of shared modules at the given URLs.
 * Handles `from "x"`, `import "x"` and `import("x")`; other bare imports are left as they are (and fail loudly).
 */
export function rewriteImports(code: string, urls: Record<string, string>): string {
  return code.replace(/(\bfrom\s*|\bimport\s*\(\s*|\bimport\s+)(["'])([^"']+)\2/g, (whole, lead: string, quote: string, spec: string) =>
    spec in urls ? `${lead}${quote}${urls[spec]}${quote}` : whole,
  );
}

let shimUrls: Record<string, string> | null = null;

/** Blob URLs of the shims, created once. */
export function sharedModuleUrls(): Record<string, string> {
  if (shimUrls) return shimUrls;
  (globalThis as Record<string, unknown>)[GLOBAL] = sharedModules;
  shimUrls = Object.fromEntries(
    Object.entries(sharedModules).map(([name, mod]) => [
      name,
      URL.createObjectURL(new Blob([shimSource(name, mod)], { type: "text/javascript" })),
    ]),
  );
  return shimUrls;
}
