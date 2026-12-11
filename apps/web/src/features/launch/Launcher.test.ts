import type { IntentSpec } from "@kasetka/schema";
import { Effect, Exit, Layer } from "effect";
import { describe, expect, it } from "vitest";
import { NativeBridge } from "../../shared/native/NativeBridge";
import { Launcher } from "./Launcher";
import { romIntent } from "./model";

const emulators = {
  retroarch: {
    title: "RetroArch",
    intent: { package: "com.retroarch.aarch64", extras: { ROM: "{absPath}", LIBRETRO: "/cores/{core}_libretro_android.so", KEEP: 1 }, data: "{uri}" },
  },
};
const rom = { kind: "rom" as const, title: "A B", path: "ROMs/gb/A B.gb", emulator: "retroarch", args: { core: "gambatte" } };

describe("romIntent", () => {
  it("fills path, uri and args placeholders", () => {
    const intent = romIntent(emulators, rom);
    expect(intent?.extras).toEqual({ ROM: "/storage/emulated/0/ROMs/gb/A B.gb", LIBRETRO: "/cores/gambatte_libretro_android.so", KEEP: 1 });
    expect(intent?.data).toBe("file:///storage/emulated/0/ROMs/gb/A%20B.gb");
  });
});

describe("Launcher service", () => {
  const sent: IntentSpec[] = [];
  const layer = Launcher.layer.pipe(
    Layer.provide(
      NativeBridge.layerTest({
        launchIntent: (json) => (sent.push(JSON.parse(json)), true),
        launchApp: (pkg) => pkg !== "gone.app",
      }),
    ),
  );
  const launch = (...args: Parameters<Launcher["Service"]["launch"]>) =>
    Effect.runPromiseExit(Effect.gen(function* () { return yield* (yield* Launcher).launch(...args); }).pipe(Effect.provide(layer)));

  it("sends a ROM to its emulator as an intent", async () => {
    expect(Exit.isSuccess(await launch(rom, emulators))).toBe(true);
    expect(sent.at(-1)?.package).toBe("com.retroarch.aarch64");
  });

  it("fails with typed errors for unknown emulators and refused apps", async () => {
    const unknown = await launch({ ...rom, emulator: "nope" }, emulators);
    expect(Exit.isFailure(unknown) && JSON.stringify(unknown.cause)).toContain("UnknownEmulator");
    const refused = await launch({ kind: "app", title: "Gone", package: "gone.app" }, emulators);
    expect(Exit.isFailure(refused) && JSON.stringify(refused.cause)).toContain("LaunchRefused");
  });
});
