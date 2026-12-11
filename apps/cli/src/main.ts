#!/usr/bin/env -S node --experimental-strip-types
/**
 * kasetka CLI: everything a person or an AI agent needs to set up the launcher on a device, over adb.
 * Commands are thin, scriptable and print plain text, so agents can read the result.
 */
import { execFileSync } from "node:child_process";
import { existsSync, readFileSync } from "node:fs";
import { join } from "node:path";
import type { ExtensionManifest } from "@kasetka/schema";

const APK = "apps/android/app/build/outputs/apk/debug/app-debug.apk";
const PACKAGE = "app.kasetka";
const EXTENSIONS = "/sdcard/kasetka/extensions";

function adb(...args: string[]): string {
  return execFileSync("adb", args, { encoding: "utf8" }).trim();
}

const commands: Record<string, (args: string[]) => void> = {
  install() {
    if (!existsSync(APK)) throw new Error(`No APK at ${APK}; run \`pnpm build:apk\` first.`);
    console.log(adb("install", "-r", APK));
    // Reinstalls drop this grant; without it the launcher cannot read library.json, ROMs or extensions.
    adb("shell", "appops", "set", PACKAGE, "MANAGE_EXTERNAL_STORAGE", "allow");
  },
  "set-home"() {
    console.log(adb("shell", "cmd", "package", "set-home-activity", `${PACKAGE}/.MainActivity`));
  },
  apps() {
    console.log(adb("shell", "pm", "list", "packages", "-3").replaceAll("package:", ""));
  },
  /** kasetka ext <extension folder> — push a built extension (manifest.json + its main file) to the device. */
  ext([dir]) {
    if (!dir) throw new Error("usage: kasetka ext <extension folder>");
    const manifest = JSON.parse(readFileSync(join(dir, "manifest.json"), "utf8")) as ExtensionManifest;
    const main = join(dir, "dist", manifest.main);
    if (!existsSync(main)) throw new Error(`No ${main}; build the extension first.`);
    const target = `${EXTENSIONS}/${manifest.id}`;
    adb("shell", "mkdir", "-p", target);
    adb("push", join(dir, "manifest.json"), `${target}/manifest.json`);
    adb("push", main, `${target}/${manifest.main}`);
    console.log(`${manifest.id} ${manifest.version} → ${target} (permissions: ${(manifest.permissions ?? []).join(", ") || "none"})`);
    console.log("Restart the launcher (or press Select → Reload) to load it.");
  },
  "ext-list"() {
    console.log(adb("shell", "ls", EXTENSIONS) || "(none)");
  },
  "ext-remove"([id]) {
    if (!id || !/^[\w.-]+$/.test(id)) throw new Error("usage: kasetka ext-remove <extension id>");
    adb("shell", "rm", "-r", `${EXTENSIONS}/${id}`);
    console.log(`removed ${id}`);
  },
  doctor() {
    console.log(adb("devices", "-l"));
    console.log("installed:", adb("shell", "pm", "path", PACKAGE) || "no");
  },
};

const [name, ...rest] = process.argv.slice(2);
const command = name ? commands[name] : undefined;
if (!command) {
  console.log(`usage: kasetka <${Object.keys(commands).join("|")}>`);
  process.exit(name ? 1 : 0);
}
command(rest);
