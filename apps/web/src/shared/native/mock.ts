import type { AndroidApp } from "@kasetka/schema";
import type { NativeApi } from "./NativeBridge";

const apps: AndroidApp[] = [
  { package: "is.xyz.vcmi", label: "VCMI", category: "game", system: false, icon: "" },
  { package: "com.shatteredpixel.shatteredpixeldungeon", label: "Shattered Pixel Dungeon", category: "game", system: false, icon: "" },
  { package: "com.retroarch.aarch64", label: "RetroArch", category: null, system: false, icon: "" },
  { package: "com.android.settings", label: "Settings", category: null, system: true, icon: "" },
];

/** What a desktop browser sees instead of Android. */
export function mockDevice(): NativeApi {
  return {
    listApps: () => JSON.stringify(apps),
    listFiles: (dir) => JSON.stringify(dir.endsWith("gba") ? [`${dir}/Apotris.zip`, `${dir}/Goodboy Galaxy.gba`] : []),
    launchApp: (pkg) => (console.info("[mock] launch", pkg), true),
    launchIntent: (json) => (console.info("[mock] intent", json), true),
    readConfig: () => null,
  };
}
