import { defineConfig } from "vite";

// The build goes straight into the Android shell's assets; the APK serves it from
// https://appassets.androidplatform.net/web/. In `pnpm dev` the bridge falls back to a mock.
export default defineConfig({
  base: "./",
  build: {
    outDir: "../android/app/src/main/assets/web",
    emptyOutDir: true,
  },
});
