import type { AndroidApp } from "@kasetka/schema";

/** Shape of `window.KasetkaNative`, implemented in apps/android/.../bridge/Bridge.kt. */
interface NativeBridge {
  listApps(): string;
  launchApp(packageName: string): boolean;
  readConfig(name: string): string | null | undefined;
}

declare global {
  interface Window {
    KasetkaNative?: NativeBridge;
  }
}

/** In a desktop browser (`pnpm dev`) there is no native side, so a small fake library stands in. */
const mock: NativeBridge = {
  listApps: () =>
    JSON.stringify([
      { package: "is.xyz.vcmi", label: "VCMI" },
      { package: "com.alexbatalov.fallout2ce", label: "Fallout 2" },
      { package: "com.shatteredpixel.shatteredpixeldungeon", label: "Shattered Pixel Dungeon" },
      { package: "com.retroarch.aarch64", label: "RetroArch" },
    ] satisfies AndroidApp[]),
  launchApp: (pkg) => {
    console.info("[mock] launch", pkg);
    return true;
  },
  readConfig: () => null,
};

const native = (): NativeBridge => window.KasetkaNative ?? mock;

export const isNative = (): boolean => window.KasetkaNative !== undefined;

export function listApps(): AndroidApp[] {
  return JSON.parse(native().listApps()) as AndroidApp[];
}

export function launchApp(packageName: string): boolean {
  return native().launchApp(packageName);
}

export function readConfig<T>(name: string): T | null {
  const text = native().readConfig(name);
  return text == null ? null : (JSON.parse(text) as T); // the Android bridge returns undefined for a Java null
}
