import {
  AppWindow,
  ArrowsClockwise,
  BatteryCharging,
  BatteryFull,
  BatteryLow,
  BatteryMedium,
  BatteryWarning,
  Bluetooth,
  BluetoothConnected,
  BluetoothSlash,
  Camera,
  Check,
  Desktop,
  DeviceMobile,
  GameController,
  Gear,
  Headphones,
  House,
  Info,
  Keyboard,
  Lightning,
  Lock,
  MagnifyingGlass,
  Pause,
  Play,
  Power,
  type IconWeight,
  SpeakerHigh,
  SpeakerLow,
  SpeakerX,
  Star,
  Stop,
  Sun,
  SunDim,
  Warning,
  WifiHigh,
  WifiLow,
  WifiMedium,
  WifiNone,
  WifiSlash,
  X,
} from "@phosphor-icons/react";
import type { CSSProperties } from "react";
import { z } from "zod";

/**
 * Icons, from Phosphor (phosphoricons.com), by name — so specs and notifications can name one as data. Only the
 * ones listed here are bundled; add a line to use another.
 */
const icons = {
  app: AppWindow,
  reload: ArrowsClockwise,
  "battery-charging": BatteryCharging,
  "battery-full": BatteryFull,
  "battery-low": BatteryLow,
  "battery-medium": BatteryMedium,
  "battery-warning": BatteryWarning,
  bluetooth: Bluetooth,
  "bluetooth-connected": BluetoothConnected,
  "bluetooth-off": BluetoothSlash,
  camera: Camera,
  check: Check,
  computer: Desktop,
  phone: DeviceMobile,
  gamepad: GameController,
  gear: Gear,
  headphones: Headphones,
  home: House,
  info: Info,
  keyboard: Keyboard,
  lightning: Lightning,
  lock: Lock,
  search: MagnifyingGlass,
  pause: Pause,
  play: Play,
  power: Power,
  "speaker-high": SpeakerHigh,
  "speaker-low": SpeakerLow,
  "speaker-off": SpeakerX,
  star: Star,
  stop: Stop,
  sun: Sun,
  "sun-dim": SunDim,
  warning: Warning,
  "wifi-high": WifiHigh,
  "wifi-medium": WifiMedium,
  "wifi-low": WifiLow,
  "wifi-none": WifiNone,
  "wifi-off": WifiSlash,
  close: X,
} as const;

export type IconName = keyof typeof icons;
export const iconName = z.enum(Object.keys(icons) as [IconName, ...IconName[]]);
export const isIconName = (s: string): s is IconName => s in icons;

/** One icon, in the current text colour. `weight`: regular lines, bold, or fill (Phosphor's weights). */
export function Icon({ name, size = 16, weight = "bold", style }: { name: IconName; size?: number | string; weight?: IconWeight; style?: CSSProperties }) {
  const C = icons[name];
  return <C size={size} weight={weight} style={{ flex: "none", ...style }} aria-hidden />;
}
