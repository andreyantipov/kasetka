import { defineConfig } from "@pandacss/dev";

// Colors are semantic tokens backed by CSS variables, so a theme.json on the device
// (applied at runtime by src/theme.ts) restyles the launcher without a rebuild.
export default defineConfig({
  presets: ["@pandacss/preset-base", "@pandacss/preset-panda"],
  preflight: true,
  include: ["./src/**/*.{ts,tsx}"],
  outdir: "styled-system",
  jsxFramework: "react",
  theme: {
    extend: {
      semanticTokens: {
        colors: {
          bg: { value: "var(--k-bg)" },
          fg: { value: "var(--k-fg)" },
          muted: { value: "var(--k-muted)" },
          accent: { value: "var(--k-accent)" },
          surface: { value: "var(--k-surface)" },
        },
        fonts: {
          body: { value: "var(--k-font)" },
        },
      },
    },
  },
});
