import type { UserConfig } from "vite";

/**
 * Modules the shell shares with extensions at runtime: an extension must not bundle its own copy
 * (one React, one Effect runtime). The shell rewrites these imports when it loads the bundle.
 */
export const shared = ["react", "react/jsx-runtime", "effect", "zod", "@json-render/react", "@kasetka/sdk"] as const;

/** Vite config for an extension: one ES module, shared modules left as imports. */
export function extensionConfig(entry = "src/index.ts"): UserConfig {
  return {
    build: {
      lib: { entry, formats: ["es"], fileName: () => "index.js" },
      outDir: "dist",
      emptyOutDir: true,
      rollupOptions: {
        external: (id: string) => shared.some((m) => id === m || id.startsWith(`${m}/`)),
        output: { inlineDynamicImports: true },
      },
    },
  };
}
