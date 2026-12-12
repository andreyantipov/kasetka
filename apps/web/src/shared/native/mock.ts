import type { AndroidApp } from "@kasetka/schema";
import type { NativeApi } from "./NativeBridge";

const apps: AndroidApp[] = [
  { package: "is.xyz.vcmi", label: "VCMI", category: "game", system: false, icon: "" },
  { package: "com.shatteredpixel.shatteredpixeldungeon", label: "Shattered Pixel Dungeon", category: "game", system: false, icon: "" },
  { package: "com.retroarch.aarch64", label: "RetroArch", category: null, system: false, icon: "" },
  { package: "com.android.settings", label: "Settings", category: null, system: true, icon: "" },
];

const files: Record<string, string[]> = {
  "ROMs/gb": ["ROMs/gb/Deadeus.gb", "ROMs/gb/Libbet and the Magic Floor.gb"],
  "ROMs/gbc": ["ROMs/gbc/Tobu Tobu Girl Deluxe.gbc"],
  "ROMs/gba": ["ROMs/gba/Apotris.zip", "ROMs/gba/Goodboy Galaxy DEMO.zip"],
  "ROMs/psx": ["ROMs/psx/Emotion.iso"],
};

/** What a desktop browser sees instead of Android. */
export function mockDevice(): NativeApi {
  const answer = (id: string, ok: boolean, payload: string) => setTimeout(() => window.kasetka?.onNet?.(id, ok, payload), 50);
  return {
    listApps: () => JSON.stringify(apps),
    listFiles: (dir) => JSON.stringify(files[dir] ?? []),
    launchApp: (pkg) => (console.info("[mock] launch", pkg), true),
    // The desktop pretends the first app is running, so the indicator and the Running filter can be seen.
    runningPackages: () => JSON.stringify(apps.slice(0, 1).map((a) => a.package)),
    stopApp: (pkg) => (console.info("[mock] stop", pkg), true),
    device: () => JSON.stringify({ system: false, tasks: false, overlay: false }),
    resumeApp: (pkg) => (console.info("[mock] resume", pkg), true),
    launchIntent: (json) => (console.info("[mock] intent", json), true),
    // A config file can be tried on the desktop from localStorage ("kasetka:config:store.json"); none by default.
    readConfig: (name) => {
      try {
        return localStorage.getItem(`kasetka:config:${name}`);
      } catch {
        return null;
      }
    },
    // The browser's own fetch: works against anything that allows CORS (the store's API does).
    httpGet: (url, id) => {
      fetch(url).then(
        async (r) => answer(id, r.ok, r.ok ? await r.text() : url),
        () => answer(id, false, url),
      );
    },
    download: (url, _dest, id) => answer(id, false, url),
  };
}
