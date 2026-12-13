import { describe, expect, it } from "vitest";
import { keyAt, typed } from "@kasetka/sdk";
import { bluetoothRows, wifiRows } from "./rows";

describe("settings rows", () => {
  it("bluetooth: off shows only the switch; on lists paired, then search, then nearby", () => {
    expect(bluetoothRows({ available: true, enabled: false, scanning: false, devices: [] }).map((r) => r.key)).toEqual(["power"]);
    const rows = bluetoothRows({
      available: true,
      enabled: true,
      scanning: false,
      devices: [
        { address: "A", name: "Pad", kind: "input", paired: true, pairing: false, connected: true },
        { address: "B", name: "Speaker", kind: "audio", paired: false, pairing: false, connected: false },
      ],
    });
    expect(rows.map((r) => r.key)).toEqual(["power", "A", "scan", "B"]);
    expect(rows[1].a?.run.op).toBe("bluetoothDisconnect");
    expect(rows[1].x?.run.op).toBe("bluetoothForget");
    expect(rows[3].a?.run.op).toBe("bluetoothPair");
  });

  it("wifi: a locked network asks for a password, a saved one joins, the joined one does nothing", () => {
    const rows = wifiRows({
      available: true,
      enabled: true,
      connected: "Home",
      networks: [
        { ssid: "Home", level: 4, secure: true, saved: true, connected: true },
        { ssid: "Work", level: 3, secure: true, saved: true, connected: false },
        { ssid: "Cafe", level: 2, secure: true, saved: false, connected: false },
      ],
    });
    expect(rows[1].a).toBeNull();
    expect(rows[2].a?.run.op).toBe("wifiConnect");
    expect(rows[3].a?.run.op).toBe("wifiPassword");
    expect(rows[3].x).toBeNull();
  });

  it("keyboard: the cursor clamps to short rows; shift types capitals; specials type nothing", () => {
    expect(keyAt({ row: 4, col: 9, shift: false, symbols: false })).toBe("{done}");
    expect(typed("a", true)).toBe("A");
    expect(typed("{space}", false)).toBe("");
    expect(keyAt({ row: 2, col: 7, shift: false, symbols: true })).toBe("}");
    expect(typed("}", false)).toBe("}");
  });
});
