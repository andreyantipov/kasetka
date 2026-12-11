import react from "@vitejs/plugin-react";
import { fileURLToPath } from "node:url";
import { defineConfig } from "vite";

// The build goes straight into the Android shell's assets; the APK serves it from
// https://appassets.androidplatform.net/web/. In `pnpm dev` the bridge falls back to a mock.
export default defineConfig({
  base: "./",
  plugins: [react()],
  resolve: {
    alias: { "styled-system": fileURLToPath(new URL("./styled-system", import.meta.url)) },
  },
  build: {
    outDir: "../android/app/src/main/assets/web",
    emptyOutDir: true,
    // The launcher, and the in-game menu KeyService shows over games (a small page of its own, quick to open).
    rollupOptions: { input: { index: "index.html", overlay: "overlay.html" } },
  },
});
