import { type BluetoothState, paths, Radios, type WifiState } from "@kasetka/sdk";
import { Effect } from "effect";
import * as view from "./view";

/**
 * Bluetooth and Wi-Fi: publishes /bluetooth and /wifi for widgets and implements the Radios capability. The native
 * side (Connectivity.kt) reports every change through window.kasetka.onConnectivity; in a desktop browser a small
 * fake device stands in, so Settings can be tried with `pnpm dev`.
 */
interface RadioApi {
  bluetooth(): string;
  bluetoothEnable(on: boolean): boolean;
  bluetoothScan(on: boolean): boolean;
  bluetoothPair(address: string): boolean;
  bluetoothConnect(address: string): boolean;
  bluetoothDisconnect(address: string): boolean;
  bluetoothForget(address: string): boolean;
  wifi(): string;
  wifiEnable(on: boolean): boolean;
  wifiScan(): boolean;
  wifiConnect(ssid: string, password: string): boolean;
  wifiForget(ssid: string): boolean;
}

const offBluetooth: BluetoothState = { available: false, enabled: false, scanning: false, devices: [] };
const offWifi: WifiState = { available: false, enabled: false, connected: null, networks: [] };

/** A pretend device for the desktop: a controller, headphones and a few networks, answering after a moment. */
function fakeRadios(changed: () => void): RadioApi {
  const bt: BluetoothState = {
    available: true,
    enabled: true,
    scanning: false,
    devices: [
      { address: "AA:00:00:00:00:01", name: "8BitDo Pro 2", kind: "input", paired: true, pairing: false, connected: true },
      { address: "AA:00:00:00:00:02", name: "Headphones", kind: "audio", paired: true, pairing: false, connected: false },
    ],
  };
  const wifi: WifiState = {
    available: true,
    enabled: true,
    connected: "Home",
    networks: [
      { ssid: "Home", level: 4, secure: true, saved: true, connected: true },
      { ssid: "Cafe", level: 2, secure: false, saved: false, connected: false },
      { ssid: "Neighbours", level: 1, secure: true, saved: false, connected: false },
    ],
  };
  const later = (f: () => void, ms = 600) => setTimeout(() => (f(), changed()), ms);
  const dev = (a: string) => bt.devices.find((d) => d.address === a);
  return {
    bluetooth: () => JSON.stringify(bt),
    bluetoothEnable: (on) => (later(() => (bt.enabled = on)), true),
    bluetoothScan: (on) => {
      bt.scanning = on;
      if (on)
        later(() => {
          bt.scanning = false;
          if (!dev("AA:00:00:00:00:03")) bt.devices.push({ address: "AA:00:00:00:00:03", name: "Speaker", kind: "audio", paired: false, pairing: false, connected: false });
        }, 2000);
      return true;
    },
    bluetoothPair: (a) => (later(() => Object.assign(dev(a) ?? {}, { paired: true, connected: true }), 1200), true),
    bluetoothConnect: (a) => (later(() => Object.assign(dev(a) ?? {}, { connected: true })), true),
    bluetoothDisconnect: (a) => (later(() => Object.assign(dev(a) ?? {}, { connected: false })), true),
    bluetoothForget: (a) => (later(() => (bt.devices = bt.devices.filter((d) => d.address !== a))), true),
    wifi: () => JSON.stringify(wifi),
    wifiEnable: (on) => (later(() => (wifi.enabled = on)), true),
    wifiScan: () => true,
    wifiConnect: (ssid, password) => {
      const n = wifi.networks.find((x) => x.ssid === ssid);
      if (!n || (n.secure && !n.saved && password.length < 8)) return false;
      later(() => {
        for (const x of wifi.networks) x.connected = x === n;
        n.saved = true;
        wifi.connected = ssid;
      }, 1200);
      return true;
    },
    wifiForget: (ssid) => (later(() => Object.assign(wifi.networks.find((x) => x.ssid === ssid) ?? {}, { saved: false, connected: false })), true),
  };
}

const parse = <T,>(s: string | undefined, fallback: T): T => {
  try {
    return s ? (JSON.parse(s) as T) : fallback;
  } catch {
    return fallback;
  }
};

let api: RadioApi | null = null;
const publish = () => {
  if (!api) return;
  view.put(paths.bluetooth, parse(api.bluetooth(), offBluetooth));
  view.put(paths.wifi, parse(api.wifi(), offWifi));
};

/** Starts publishing /bluetooth and /wifi; call once at startup. */
export function watchRadios(): void {
  const native = window.KasetkaNative as unknown as Partial<RadioApi> | undefined;
  api = native?.bluetooth && native.wifi ? (native as RadioApi) : fakeRadios(publish);
  window.kasetka = { ...window.kasetka, onConnectivity: publish };
  publish();
}

const call = (f: (a: RadioApi) => boolean) =>
  Effect.sync(() => {
    try {
      return api ? f(api) : false;
    } catch {
      return false;
    } finally {
      publish();
    }
  });

/** The Radios capability (for extensions with the "radios" permission). */
export const radios = Radios.of({
  bluetoothEnable: (on) => call((a) => a.bluetoothEnable(on)),
  bluetoothScan: (on) => call((a) => a.bluetoothScan(on)),
  bluetoothPair: (address) => call((a) => a.bluetoothPair(address)),
  bluetoothConnect: (address) => call((a) => a.bluetoothConnect(address)),
  bluetoothDisconnect: (address) => call((a) => a.bluetoothDisconnect(address)),
  bluetoothForget: (address) => call((a) => a.bluetoothForget(address)),
  wifiEnable: (on) => call((a) => a.wifiEnable(on)),
  wifiScan: call((a) => a.wifiScan()),
  wifiConnect: (ssid, password) => call((a) => a.wifiConnect(ssid, password)),
  wifiForget: (ssid) => call((a) => a.wifiForget(ssid)),
});
