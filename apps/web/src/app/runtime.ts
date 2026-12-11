import { Layer, ManagedRuntime } from "effect";
import { Host } from "../host/Host";
import { Theme } from "../host/Theme";
import { DeviceConfig } from "../shared/config/DeviceConfig";
import { NativeBridge } from "../shared/native/NativeBridge";

/** Host and theme over shared services over the native bridge (real device, or the mock in a browser). */
export const AppLayer = Theme.layer.pipe(
  Layer.provideMerge(Host.layer),
  Layer.provideMerge(DeviceConfig.layer),
  Layer.provideMerge(NativeBridge.layer),
);

export const runtime = ManagedRuntime.make(AppLayer);
