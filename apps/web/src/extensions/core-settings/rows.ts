import type { BluetoothDevice, BluetoothState, IconName, WifiNetwork, WifiState } from "@kasetka/sdk";

/**
 * What the Bluetooth and Wi-Fi screens list, row by row, and what A and X do on each. One model for the widget
 * (what is drawn) and the actions (what a press does), so they can never disagree.
 */
export type Op =
  | { op: "bluetoothEnable"; on: boolean }
  | { op: "bluetoothScan" }
  | { op: "bluetoothPair" | "bluetoothConnect" | "bluetoothDisconnect" | "bluetoothForget"; address: string; name: string }
  | { op: "wifiEnable"; on: boolean }
  | { op: "wifiScan" }
  | { op: "wifiConnect"; ssid: string }
  | { op: "wifiPassword"; ssid: string }
  | { op: "wifiForget"; ssid: string };

export interface Row {
  key: string;
  /** A heading drawn above this row ("Paired", "Nearby", "Networks"). */
  section?: string;
  icon: IconName;
  title: string;
  /** Quiet text at the end: a state ("On", "Connected", "Searching…") or a hint. */
  detail: string;
  /** What A does (and its hint label); null when nothing. */
  a: { label: string; run: Op } | null;
  /** What X does. */
  x: { label: string; run: Op } | null;
}

export type Kind = "bluetooth" | "wifi";

const deviceIcon = (d: BluetoothDevice): IconName =>
  d.kind === "audio" ? "headphones" : d.kind === "input" ? "gamepad" : d.kind === "phone" ? "phone" : d.kind === "computer" ? "computer" : "bluetooth";

export function bluetoothRows(s: BluetoothState | null | undefined): Row[] {
  if (!s?.available) return [{ key: "none", icon: "bluetooth-off", title: "No Bluetooth on this device", detail: "", a: null, x: null }];
  const rows: Row[] = [
    {
      key: "power",
      icon: s.enabled ? "bluetooth" : "bluetooth-off",
      title: "Bluetooth",
      detail: s.enabled ? "On" : "Off",
      a: { label: s.enabled ? "Turn off" : "Turn on", run: { op: "bluetoothEnable", on: !s.enabled } },
      x: null,
    },
  ];
  if (!s.enabled) return rows;
  const paired = s.devices.filter((d) => d.paired);
  const nearby = s.devices.filter((d) => !d.paired);
  paired.forEach((d, i) =>
    rows.push({
      key: d.address,
      section: i === 0 ? "Paired" : undefined,
      icon: d.connected ? "bluetooth-connected" : deviceIcon(d),
      title: d.name,
      detail: d.connected ? "Connected" : "",
      a: d.connected
        ? { label: "Disconnect", run: { op: "bluetoothDisconnect", address: d.address, name: d.name } }
        : { label: "Connect", run: { op: "bluetoothConnect", address: d.address, name: d.name } },
      x: { label: "Forget", run: { op: "bluetoothForget", address: d.address, name: d.name } },
    }),
  );
  rows.push({
    key: "scan",
    section: "Nearby — put the device in pairing mode",
    icon: "search",
    title: s.scanning ? "Searching…" : "Search for devices",
    detail: "",
    a: s.scanning ? null : { label: "Search", run: { op: "bluetoothScan" } },
    x: null,
  });
  for (const d of nearby)
    rows.push({
      key: d.address,
      icon: deviceIcon(d),
      title: d.name,
      detail: d.pairing ? "Pairing…" : "",
      a: d.pairing ? null : { label: "Pair", run: { op: "bluetoothPair", address: d.address, name: d.name } },
      x: null,
    });
  return rows;
}

const wifiIcon = (n: WifiNetwork): IconName => (n.level >= 3 ? "wifi-high" : n.level === 2 ? "wifi-medium" : n.level === 1 ? "wifi-low" : "wifi-none");

export function wifiRows(s: WifiState | null | undefined): Row[] {
  if (!s?.available) return [{ key: "none", icon: "wifi-off", title: "No Wi-Fi on this device", detail: "", a: null, x: null }];
  const rows: Row[] = [
    {
      key: "power",
      icon: s.enabled ? "wifi-high" : "wifi-off",
      title: "Wi-Fi",
      detail: s.enabled ? (s.connected ?? "On") : "Off",
      a: { label: s.enabled ? "Turn off" : "Turn on", run: { op: "wifiEnable", on: !s.enabled } },
      x: null,
    },
  ];
  if (!s.enabled) return rows;
  s.networks.forEach((n, i) =>
    rows.push({
      key: n.ssid,
      section: i === 0 ? "Networks" : undefined,
      icon: wifiIcon(n),
      title: n.ssid,
      detail: n.connected ? "Connected" : n.saved ? "Saved" : n.secure ? "Locked" : "Open",
      a: n.connected
        ? null
        : n.secure && !n.saved
          ? { label: "Join", run: { op: "wifiPassword", ssid: n.ssid } }
          : { label: "Join", run: { op: "wifiConnect", ssid: n.ssid } },
      x: n.saved ? { label: "Forget", run: { op: "wifiForget", ssid: n.ssid } } : null,
    }),
  );
  rows.push({ key: "scan", section: s.networks.length ? undefined : "Networks", icon: "reload", title: "Look again", detail: "", a: { label: "Look", run: { op: "wifiScan" } }, x: null });
  return rows;
}

export const rowsOf = (kind: Kind, bluetooth: BluetoothState | null | undefined, wifi: WifiState | null | undefined): Row[] =>
  kind === "bluetooth" ? bluetoothRows(bluetooth) : wifiRows(wifi);
