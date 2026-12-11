#!/usr/bin/env -S node --experimental-strip-types
/**
 * kasetka CLI: everything a person or an AI agent needs to set up the launcher on a device, over adb.
 * Commands are thin, scriptable and print plain text, so agents can read the result.
 */
import { execFileSync } from "node:child_process";
import { existsSync, mkdirSync, readdirSync, readFileSync, writeFileSync } from "node:fs";
import { dirname, join } from "node:path";
import { tmpdir } from "node:os";
import type { ExtensionManifest } from "@kasetka/schema";

const APK = "apps/android/app/build/outputs/apk/debug/app-debug.apk";
const PACKAGE = "app.kasetka";
const EXTENSIONS = "/sdcard/kasetka/extensions";
const CONFIG = "/sdcard/kasetka";
const PROFILES = "profiles";
/** Config files a profile carries (paths under /sdcard/kasetka); anything missing is skipped. */
const PROFILE_FILES = ["library.json", "ui.json", "theme.json", "emulators.json", "systems.json", "ui/home.json"];

/**
 * A device profile (profiles/<id>/): the launcher's config for one kind of device, its extensions, and the
 * Android settings it needs. The device's own state (favorites, covers, saves) is never part of it.
 */
interface Profile {
  name: string;
  description?: string;
  match?: { manufacturer?: string; model?: string };
  extensions?: string[];
  android?: {
    settings?: Array<{ namespace: "global" | "system" | "secure"; key: string; value: string; why?: string }>;
    /** Packages turned off for this user (pm disable-user; undo with pm enable). Applied after kasetka is home. */
    disable?: Array<{ package: string; why?: string }>;
    /** Magisk modules (folders in the profile), zipped and installed; they take effect after a reboot. */
    magisk?: Array<{ module: string; why?: string; add?: Record<string, string> }>;
    /** adb shell commands run last (fixed strings from the profile, in the repo). */
    commands?: Array<{ run: string; why?: string }>;
    home?: boolean;
  };
}

const readProfile = (id: string): Profile => JSON.parse(readFileSync(join(PROFILES, id, "profile.json"), "utf8"));

/** The profile whose `match` fits the connected device. */
function detectProfile(): string | undefined {
  const manufacturer = adb("shell", "getprop", "ro.product.manufacturer");
  const model = adb("shell", "getprop", "ro.product.model");
  return readdirSync(PROFILES).find((id) => {
    const m = existsSync(join(PROFILES, id, "profile.json")) ? readProfile(id).match : undefined;
    return m && (!m.manufacturer || m.manufacturer === manufacturer) && (!m.model || m.model === model);
  });
}

function profileId(arg: string | undefined): string {
  const id = arg ?? detectProfile();
  if (!id) throw new Error("No profile matches this device; pass one: kasetka profile-push <id> (see profiles/).");
  if (!/^[\w.-]+$/.test(id) || !existsSync(join(PROFILES, id, "profile.json"))) throw new Error(`No profile ${id} in ${PROFILES}/.`);
  return id;
}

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
  /** kasetka profile — which profile fits the connected device. */
  profile() {
    const id = detectProfile();
    console.log(id ? `${id}: ${readProfile(id).name}` : "no matching profile");
  },
  /** kasetka profile-pull [id] — save the device's launcher config into profiles/<id>/kasetka/ (commit it to keep it). */
  "profile-pull"([arg]) {
    const id = profileId(arg);
    for (const file of PROFILE_FILES) {
      if (adb("shell", `test -f ${CONFIG}/${file} && echo yes || true`) !== "yes") continue; // not on the device
      const content = adb("shell", "cat", `${CONFIG}/${file}`);
      const local = join(PROFILES, id, "kasetka", file);
      mkdirSync(dirname(local), { recursive: true });
      writeFileSync(local, `${content}\n`);
      console.log(`${CONFIG}/${file} → ${local}`);
    }
  },
  /** kasetka profile-push [id] — put a profile on the device: config files, extensions, Android settings. */
  "profile-push"([arg]) {
    const id = profileId(arg);
    const profile = readProfile(id);
    console.log(`profile ${id}: ${profile.name}`);
    for (const file of PROFILE_FILES) {
      const local = join(PROFILES, id, "kasetka", file);
      if (!existsSync(local)) continue;
      adb("shell", "mkdir", "-p", dirname(`${CONFIG}/${file}`));
      adb("push", local, `${CONFIG}/${file}`);
      console.log(`${local} → ${CONFIG}/${file}`);
    }
    for (const dir of profile.extensions ?? []) commands.ext([dir]);
    for (const s of profile.android?.settings ?? []) {
      adb("shell", "settings", "put", s.namespace, s.key, s.value);
      console.log(`settings ${s.namespace} ${s.key}=${s.value}${s.why ? `  (${s.why})` : ""}`);
    }
    if (profile.android?.home) commands["set-home"]([]);
    // Only once kasetka is the home app, so the device is never left without one.
    const home = adb("shell", "cmd", "package", "resolve-activity", "--brief", "-a", "android.intent.action.MAIN", "-c", "android.intent.category.HOME");
    for (const d of profile.android?.disable ?? []) {
      if (!home.includes(PACKAGE)) {
        console.log(`not disabling ${d.package}: kasetka is not the home app`);
        continue;
      }
      if (!/^[\w.]+$/.test(d.package)) throw new Error(`bad package name ${d.package}`);
      adb("shell", "pm", "disable-user", "--user", "0", d.package);
      console.log(`disabled ${d.package}${d.why ? `  (${d.why})` : ""}`);
    }
    for (const m of profile.android?.magisk ?? []) {
      const dir = join(PROFILES, id, m.module);
      const zip = join(tmpdir(), `${m.module.replace(/\W/g, "_")}.zip`);
      // Build artifacts (e.g. the APK) join the module's own files in a staging copy, never in the repo.
      const stage = join(tmpdir(), `${m.module.replace(/\W/g, "_")}-stage`);
      execFileSync("sh", ["-c", `rm -rf "$1" && cp -R "$2" "$1"`, "sh", stage, dir]);
      for (const [to, from] of Object.entries(m.add ?? {})) {
        if (!existsSync(from)) throw new Error(`${from} is missing: build it first (pnpm build:apk)`);
        mkdirSync(dirname(join(stage, to)), { recursive: true });
        execFileSync("cp", [from, join(stage, to)]);
      }
      execFileSync("sh", ["-c", `rm -f "$1" && cd "$2" && zip -qr "$1" .`, "sh", zip, stage]);
      adb("push", zip, "/data/local/tmp/kasetka-module.zip");
      adb("shell", "su", "-c", "magisk --install-module /data/local/tmp/kasetka-module.zip");
      console.log(`magisk module ${m.module} installed${m.why ? `  (${m.why})` : ""} — reboot to apply`);
    }
    for (const c of profile.android?.commands ?? []) {
      adb("shell", c.run);
      console.log(`ran ${c.run}${c.why ? `  (${c.why})` : ""}`);
    }
  },
  /** kasetka setup [profile] — install the launcher and apply the device's profile. */
  setup([arg]) {
    commands.install([]);
    commands["profile-push"]([arg]);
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
