import { Layer, ManagedRuntime } from "effect";
import { Launcher } from "../features/launch/Launcher";
import { Library } from "../features/library/Library";
import { Theme } from "../features/theme/Theme";
import { DeviceConfig } from "../shared/config/DeviceConfig";
import { NativeBridge } from "../shared/native/NativeBridge";

/** Features over shared services over the native bridge (real device, or the mock in a browser). */
export const AppLayer = Layer.mergeAll(Library.layer, Launcher.layer, Theme.layer).pipe(
  Layer.provideMerge(DeviceConfig.layer),
  Layer.provideMerge(NativeBridge.layer),
);

export const runtime = ManagedRuntime.make(AppLayer);
