#!/usr/bin/env -S node --experimental-strip-types
/**
 * kasetka CLI: everything a person or an AI agent needs to set up the launcher on a device, over adb.
 * Commands are thin, scriptable and print plain text, so agents can read the result.
 */
import { execFileSync } from "node:child_process";
import { existsSync } from "node:fs";

const APK = "apps/android/app/build/outputs/apk/debug/app-debug.apk";
const PACKAGE = "app.kasetka";

function adb(...args: string[]): string {
  return execFileSync("adb", args, { encoding: "utf8" }).trim();
}

const commands: Record<string, (args: string[]) => void> = {
  install() {
    if (!existsSync(APK)) throw new Error(`No APK at ${APK}; run \`pnpm build:apk\` first.`);
    console.log(adb("install", "-r", APK));
  },
  "set-home"() {
    console.log(adb("shell", "cmd", "package", "set-home-activity", `${PACKAGE}/.MainActivity`));
  },
  apps() {
    console.log(adb("shell", "pm", "list", "packages", "-3").replaceAll("package:", ""));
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
