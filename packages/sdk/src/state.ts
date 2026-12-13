/**
 * The state the shell keeps for screens, addressed by JSON Pointer from specs (`{ "$state": "/library/current/items" }`).
 * This is the whole contract between the shell and a layout: a layout reads these and triggers actions,
 * nothing else. Extensions keep their own UI state under /ext/<id>/ (the State capability).
 */
export const paths = {
  /** DeviceInfo — what this install of kasetka can do here (system app or not, see DeviceFeature). */
  device: "/device",
  /** ShelfView[] — every shelf. */
  shelves: "/library/shelves",
  /** ShelfView[] — the shelves shown in the bar. */
  bar: "/library/bar",
  /** CurrentShelf — the open shelf with its items and focus. */
  current: "/library/current",
  /** Record<platform id, PlatformView>. */
  platforms: "/library/platforms",
  /** Record<mark, MarkStyle> — how layouts show each mark set with Library.mark. */
  marks: "/library/marks",
  /** string — id of the open shelf; writable (bind tabs to it with $bindState). */
  shelf: "/focus/shelf",
  /** number — index of the focused item on the open shelf; writable (a tapped item binds it with $bindState). */
  index: "/focus/index",
  /** string — platform filter of the open shelf, "" for all; writable (bind filter chips with $bindState). */
  filter: "/focus/filter",
  /** MenuSection[] — the menu, built from extensions' entries, hidden shelves and layouts. */
  menu: "/menu/sections",
  /** boolean — a screen is open over home (e.g. the menu). */
  overlay: "/nav/overlay",
  /** boolean — the main menu (core.ui/menu) is open: the logo is lit only then. */
  menuOpen: "/nav/menu",
  /** boolean — the Search chip has the focus (▲ from the first filter); A opens the search, ▼ goes back to the items. */
  searchFocus: "/focus/search",
  /** Notice[] — notifications on screen now, oldest first (Shell.notify). */
  notices: "/notices",
  /** BatteryState | null — null where the platform does not report it. */
  battery: "/battery",
  /** BluetoothState — the radio and the devices paired or found nearby (Settings). */
  bluetooth: "/bluetooth",
  /** WifiState — the radio and the networks around (Settings). */
  wifi: "/wifi",
} as const;

export interface BluetoothDevice {
  address: string;
  name: string;
  /** What it is, for its icon: "audio" (headphones, speakers), "input" (controllers, keyboards), "phone", "computer", "other". */
  kind: string;
  paired: boolean;
  /** A pairing is under way. */
  pairing: boolean;
  connected: boolean;
}
export interface BluetoothState {
  /** The device has Bluetooth at all. */
  available: boolean;
  enabled: boolean;
  /** Looking for devices nearby now. */
  scanning: boolean;
  /** Paired ones first, then the ones found nearby. */
  devices: BluetoothDevice[];
}
export interface WifiNetwork {
  ssid: string;
  /** Signal, 0–4. */
  level: number;
  /** Needs a password. */
  secure: boolean;
  /** Joined before (no password needed again). */
  saved: boolean;
  connected: boolean;
}
export interface WifiState {
  available: boolean;
  enabled: boolean;
  /** The network joined now, if any. */
  connected: string | null;
  /** The joined network first, then by signal. */
  networks: WifiNetwork[];
}

export interface ItemView {
  /** Stable id (itemId). */
  id: string;
  label: string;
  kind: string;
  platform: string;
  /** App icon URL, or "". */
  icon: string;
  /** Cover image URL, or "" (layouts then generate one: see paintLabel). */
  cover: string;
  /** Marks extensions put on the item (Library.mark), e.g. ["★"]; layouts show them as badges. */
  marks: string[];
  /** What A does to it when a mark says so (MarkStyle.verb, e.g. "Resume"); "" for the usual. */
  verb: string;
}

export interface ShelfView {
  id: string;
  title: string;
  count: number;
}

/**
 * How a mark looks. `finish` changes the media itself (a gold cartridge, like the special editions of old);
 * `badge` draws the mark's glyph on the label. Layouts honour what they can.
 */
/**
 * Things only some installs can do. kasetka runs as a regular app or as a privileged system app:
 * - "system": installed as a system app;
 * - "tasks": sees which apps are really open (system app); without it "open" means what kasetka started;
 * - "overlay": its button service is on (the handheld's own buttons, the in-game menu over games).
 */
export type DeviceFeature = "system" | "tasks" | "overlay";
export type DeviceInfo = Record<DeviceFeature, boolean>;

export interface MarkStyle {
  badge?: boolean;
  finish?: "gold" | "silver" | "clear";
  /** Also offer a filter chip with this title, listing only the marked items (e.g. "Running"). */
  filter?: string;
  /** Where the chip goes among the mark chips after All: lower first (default 0). */
  order?: number;
  /** What A does to a marked item, shown with its title (ItemView.verb), e.g. "Resume". */
  verb?: string;
}

/** One platform filter of a shelf ("" = All), with how many items it shows. */
export interface FilterView {
  id: string;
  title: string;
  count: number;
}

export interface CurrentShelf extends ShelfView {
  /** The items the filter lets through. */
  items: ItemView[];
  /** Filters: All, then mark chips (★, Running), then platforms when the shelf mixes two or more; empty when none apply. */
  filters: FilterView[];
  filter: string;
  /** Text search on the open shelf ("" = none): only items whose title contains it are shown. */
  query: string;
  /** Index of the focused item. */
  index: number;
  /** The focused item, with an empty label when the shelf is empty. */
  item: ItemView;
}

export interface MenuEntry {
  title: string;
  action: string;
  params?: Record<string, unknown>;
  /** Shown checked (the current layout, the open shelf). */
  checked?: boolean;
}

export interface MenuSection {
  title: string;
  entries: MenuEntry[];
}

/** How a notification looks: info (neutral), good (done, charging), warn (act soon), critical (act now). */
export type NoticeTone = "info" | "good" | "warn" | "critical";

/** What a caller passes to Shell.notify; a bare string is `{ text }`. */
export interface NoticeInit {
  text: string;
  /** Bold first line; `text` goes under it. */
  title?: string;
  tone?: NoticeTone;
  /** A short glyph shown first (e.g. "★"). */
  icon?: string;
  /** Milliseconds on screen; default 3000 (6000 for critical). */
  ttl?: number;
  /** A notice with the same key replaces the one on screen instead of stacking (e.g. "battery"). */
  key?: string;
}

export interface Notice extends Required<Omit<NoticeInit, "title" | "icon" | "key">> {
  id: string;
  title: string;
  icon: string;
  key: string;
  /** When it was posted (ms); it is gone at `at + ttl`. */
  at: number;
}

export interface BatteryState {
  /** 0–100. */
  level: number;
  charging: boolean;
}
