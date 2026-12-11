import type { AndroidApp, IntentSpec } from "@kasetka/schema";

/** Shape of `window.KasetkaNative`, implemented in apps/android/.../bridge/Bridge.kt. */
interface NativeBridge {
  listApps(): string;
  listFiles(dir: string, extensionsJson: string): string;
  launchApp(packageName: string): boolean;
  launchIntent(json: string): boolean;
  readConfig(name: string): string | null | undefined;
}

declare global {
  interface Window {
    KasetkaNative?: NativeBridge;
  }
}

/** In a desktop browser (`pnpm dev`) there is no native side, so a small fake device stands in. */
const mockApps: AndroidApp[] = [
  { package: "is.xyz.vcmi", label: "VCMI", category: "game", system: false, icon: "" },
  { package: "com.shatteredpixel.shatteredpixeldungeon", label: "Shattered Pixel Dungeon", category: "game", system: false, icon: "" },
  { package: "com.retroarch.aarch64", label: "RetroArch", category: null, system: false, icon: "" },
  { package: "com.android.settings", label: "Settings", category: null, system: true, icon: "" },
];
const mock: NativeBridge = {
  listApps: () => JSON.stringify(mockApps),
  listFiles: (dir) => JSON.stringify(dir.endsWith("gba") ? [`${dir}/Apotris.zip`, `${dir}/Goodboy Galaxy.gba`] : []),
  launchApp: (pkg) => (console.info("[mock] launch", pkg), true),
  launchIntent: (json) => (console.info("[mock] intent", json), true),
  readConfig: () => null,
};

const native = (): NativeBridge => window.KasetkaNative ?? mock;

export const isNative = (): boolean => window.KasetkaNative !== undefined;

export function listApps(): AndroidApp[] {
  return JSON.parse(native().listApps()) as AndroidApp[];
}

/** Paths relative to /sdcard. */
export function listFiles(dir: string, extensions: string[]): string[] {
  return JSON.parse(native().listFiles(dir, JSON.stringify(extensions))) as string[];
}

export function launchApp(packageName: string): boolean {
  return native().launchApp(packageName);
}

export function launchIntent(intent: IntentSpec): boolean {
  return native().launchIntent(JSON.stringify(intent));
}

export function readConfig<T>(name: string): T | null {
  const text = native().readConfig(name);
  if (text == null) return null; // the Android bridge returns undefined for a Java null
  try {
    return JSON.parse(text) as T;
  } catch (e) {
    console.error(`kasetka: ${name} is not valid JSON, using defaults:`, e);
    return null;
  }
}
