package app.kasetka.bridge

import android.annotation.SuppressLint
import android.bluetooth.BluetoothAdapter
import android.bluetooth.BluetoothClass
import android.bluetooth.BluetoothDevice
import android.bluetooth.BluetoothManager
import android.content.BroadcastReceiver
import android.content.Context
import android.content.Intent
import android.content.IntentFilter
import android.net.wifi.ScanResult
import android.net.wifi.WifiConfiguration
import android.net.wifi.WifiManager
import android.util.Log
import org.json.JSONArray
import org.json.JSONObject

/**
 * Bluetooth and Wi-Fi for kasetka's Settings, without Android's settings app: what is on, what is around, and
 * pairing, connecting, disconnecting, forgetting. Several of these are system-app operations (switching the radios,
 * connecting a profile, forgetting a device, adding a network): they work when kasetka is installed as a privileged
 * system app with BLUETOOTH_PRIVILEGED allow-listed (the kasetka-system Magisk module); otherwise they fail and the
 * result says so.
 *
 * State is read on demand as JSON; any change (a radio switched, a device found or connected, a scan finished)
 * calls [listener], which tells the page to read again.
 */
@SuppressLint("MissingPermission")
class Connectivity private constructor(private val context: Context) {
    @Volatile var listener: (() -> Unit)? = null

    private val bt: BluetoothAdapter? = context.getSystemService(BluetoothManager::class.java)?.adapter
    private val wifi: WifiManager? = context.getSystemService(WifiManager::class.java)
    /** Devices found by the current or last scan (paired ones are always listed). */
    private val found = LinkedHashMap<String, BluetoothDevice>()
    /** Devices with a live link, from the ACL broadcasts (a fallback when the system call is unavailable). */
    private val links = mutableSetOf<String>()
    /** Devices a pairing was started for here: their pairing requests are confirmed without a system dialog. */
    private val pairing = mutableSetOf<String>()

    private val receiver = object : BroadcastReceiver() {
        override fun onReceive(c: Context, intent: Intent) {
            val device: BluetoothDevice? = intent.getParcelableExtra(BluetoothDevice.EXTRA_DEVICE, BluetoothDevice::class.java)
            when (intent.action) {
                BluetoothDevice.ACTION_FOUND -> device?.let { found[it.address] = it }
                BluetoothDevice.ACTION_ACL_CONNECTED -> device?.let { links += it.address }
                BluetoothDevice.ACTION_ACL_DISCONNECTED -> device?.let { links -= it.address }
                BluetoothDevice.ACTION_BOND_STATE_CHANGED -> device?.let { if (it.bondState != BluetoothDevice.BOND_BONDING) pairing -= it.address }
                BluetoothDevice.ACTION_PAIRING_REQUEST -> if (device != null && device.address in pairing) confirm(device, intent)
            }
            listener?.invoke()
        }
    }

    init {
        val filter = IntentFilter().apply {
            listOf(
                BluetoothAdapter.ACTION_STATE_CHANGED, BluetoothAdapter.ACTION_DISCOVERY_STARTED, BluetoothAdapter.ACTION_DISCOVERY_FINISHED,
                BluetoothDevice.ACTION_FOUND, BluetoothDevice.ACTION_NAME_CHANGED, BluetoothDevice.ACTION_BOND_STATE_CHANGED,
                BluetoothDevice.ACTION_ACL_CONNECTED, BluetoothDevice.ACTION_ACL_DISCONNECTED, BluetoothDevice.ACTION_PAIRING_REQUEST,
                WifiManager.WIFI_STATE_CHANGED_ACTION, WifiManager.SCAN_RESULTS_AVAILABLE_ACTION, WifiManager.NETWORK_STATE_CHANGED_ACTION,
                WifiManager.RSSI_CHANGED_ACTION,
            ).forEach(::addAction)
            // Ahead of Android's settings app, so a pairing started here is confirmed here.
            priority = IntentFilter.SYSTEM_HIGH_PRIORITY - 1
        }
        context.registerReceiver(receiver, filter, Context.RECEIVER_EXPORTED)
    }

    // ---- Bluetooth ----

    /** `{ available, enabled, scanning, devices: [{ address, name, kind, paired, pairing, connected }] }`, paired first. */
    fun bluetooth(): JSONObject {
        val a = bt ?: return JSONObject().put("available", false)
        val on = a.isEnabled
        val paired = if (on) safe { a.bondedDevices.toList() } ?: emptyList() else emptyList()
        val all = LinkedHashMap<String, BluetoothDevice>()
        paired.forEach { all[it.address] = it }
        if (on) found.values.forEach { all.putIfAbsent(it.address, it) }
        val devices = JSONArray()
        for (d in all.values) {
            val bonded = d.bondState == BluetoothDevice.BOND_BONDED
            devices.put(
                JSONObject()
                    .put("address", d.address)
                    .put("name", safe { d.alias } ?: safe { d.name } ?: d.address)
                    .put("kind", kind(d))
                    .put("paired", bonded)
                    .put("pairing", d.bondState == BluetoothDevice.BOND_BONDING)
                    .put("connected", bonded && connected(d)),
            )
        }
        return JSONObject()
            .put("available", true)
            .put("enabled", on)
            .put("scanning", on && a.isDiscovering)
            .put("devices", devices)
    }

    /** Switches Bluetooth on or off (a system-app operation). */
    @Suppress("DEPRECATION")
    fun bluetoothEnable(on: Boolean): Boolean = safe { if (on) bt?.enable() else bt?.disable() } ?: false

    /** Starts looking for devices nearby (about 12 seconds), or stops. */
    fun bluetoothScan(on: Boolean): Boolean {
        val a = bt ?: return false
        if (!on) return safe { a.cancelDiscovery() } ?: false
        found.clear()
        return safe { if (a.isDiscovering) a.cancelDiscovery(); a.startDiscovery() } ?: false
    }

    /** Pairs with a device found nearby; the pairing request it raises is confirmed here (see [confirm]). */
    fun bluetoothPair(address: String): Boolean {
        val d = device(address) ?: return false
        safe { bt?.cancelDiscovery() } // discovery slows pairing down
        pairing += address
        return safe { d.createBond() } ?: false
    }

    /** Connects a paired device's profiles (audio, controller…) — a system-app operation. */
    fun bluetoothConnect(address: String): Boolean = hidden(address, "connect")

    fun bluetoothDisconnect(address: String): Boolean = hidden(address, "disconnect")

    /** Unpairs a device. */
    fun bluetoothForget(address: String): Boolean = hidden(address, "removeBond")

    private fun device(address: String): BluetoothDevice? =
        if (BluetoothAdapter.checkBluetoothAddress(address)) safe { bt?.getRemoteDevice(address) } else null

    /** A system method of BluetoothDevice (connect, disconnect, removeBond): open to system apps only. */
    private fun hidden(address: String, method: String): Boolean {
        val d = device(address) ?: return false
        return try {
            when (val r = d.javaClass.getMethod(method).invoke(d)) {
                is Boolean -> r
                is Int -> r == 0 // BluetoothStatusCodes.SUCCESS
                else -> true
            }
        } catch (e: Exception) {
            Log.w("kasetka", "bluetooth $method failed: ${e.cause ?: e}")
            false
        }
    }

    private fun connected(d: BluetoothDevice): Boolean =
        try { d.javaClass.getMethod("isConnected").invoke(d) as Boolean } catch (_: Exception) { d.address in links }

    /** Accepts a pairing kasetka started: confirms the code, or answers the common PIN for old devices. */
    private fun confirm(d: BluetoothDevice, intent: Intent) {
        val variant = intent.getIntExtra(BluetoothDevice.EXTRA_PAIRING_VARIANT, -1)
        val done = safe {
            when (variant) {
                BluetoothDevice.PAIRING_VARIANT_PIN -> d.setPin("0000".toByteArray())
                else -> d.setPairingConfirmation(true)
            }
        } ?: false
        Log.i("kasetka", "pairing ${d.address} variant=$variant confirmed=$done")
        if (done && isOrderedBroadcast(receiver)) receiver.abortBroadcast()
    }

    private fun isOrderedBroadcast(r: BroadcastReceiver) = try { r.isOrderedBroadcast } catch (_: Exception) { false }

    private fun kind(d: BluetoothDevice): String = when (safe { d.bluetoothClass?.majorDeviceClass }) {
        BluetoothClass.Device.Major.AUDIO_VIDEO -> "audio"
        BluetoothClass.Device.Major.PERIPHERAL -> "input"
        BluetoothClass.Device.Major.PHONE -> "phone"
        BluetoothClass.Device.Major.COMPUTER -> "computer"
        else -> "other"
    }

    // ---- Wi-Fi ----

    /**
     * `{ available, enabled, scanning, connected: ssid|null, networks: [{ ssid, level (0–4), secure, saved, connected }] }`,
     * the connected network first, then by signal.
     */
    @Suppress("DEPRECATION")
    fun wifi(): JSONObject {
        val w = wifi ?: return JSONObject().put("available", false)
        val on = w.isWifiEnabled
        val current = if (on) safe { w.connectionInfo }?.ssid?.removeSurrounding("\"")?.takeIf { it.isNotEmpty() && it != WifiManager.UNKNOWN_SSID } else null
        val saved = if (on) savedNetworks().keys else emptySet()
        val best = LinkedHashMap<String, ScanResult>()
        if (on) for (r in safe { w.scanResults } ?: emptyList()) {
            val ssid = r.SSID ?: continue
            if (ssid.isEmpty()) continue
            val had = best[ssid]
            if (had == null || r.level > had.level) best[ssid] = r
        }
        val networks = best.values
            .sortedWith(compareByDescending<ScanResult> { it.SSID == current }.thenByDescending { it.level })
            .map { r ->
                JSONObject()
                    .put("ssid", r.SSID)
                    .put("level", w.calculateSignalLevel(r.level).coerceIn(0, 4))
                    .put("secure", SECURE.any { r.capabilities.contains(it) })
                    .put("saved", r.SSID in saved)
                    .put("connected", r.SSID == current)
            }
        return JSONObject()
            .put("available", true)
            .put("enabled", on)
            .put("connected", current ?: JSONObject.NULL)
            .put("networks", JSONArray(networks))
    }

    @Suppress("DEPRECATION")
    fun wifiEnable(on: Boolean): Boolean = safe { wifi?.setWifiEnabled(on) } ?: false

    @Suppress("DEPRECATION")
    fun wifiScan(): Boolean = safe { wifi?.startScan() } ?: false

    /** Joins a network: a saved one as it is, a new one with `password` (empty for an open network). */
    @Suppress("DEPRECATION")
    fun wifiConnect(ssid: String, password: String): Boolean {
        val w = wifi ?: return false
        val id = savedNetworks()[ssid] ?: safe {
            w.addNetwork(
                WifiConfiguration().apply {
                    SSID = "\"$ssid\""
                    if (password.isEmpty()) allowedKeyManagement.set(WifiConfiguration.KeyMgmt.NONE) else preSharedKey = "\"$password\""
                },
            )
        } ?: -1
        if (id < 0) return false
        return safe { w.enableNetwork(id, true).also { w.reconnect() } } ?: false
    }

    @Suppress("DEPRECATION")
    fun wifiForget(ssid: String): Boolean {
        val id = savedNetworks()[ssid] ?: return false
        return safe { wifi?.removeNetwork(id) } ?: false
    }

    @Suppress("DEPRECATION")
    private fun savedNetworks(): Map<String, Int> =
        (safe { wifi?.configuredNetworks } ?: emptyList()).associate { it.SSID.removeSurrounding("\"") to it.networkId }

    private inline fun <T> safe(block: () -> T): T? = try {
        block()
    } catch (e: Exception) {
        Log.w("kasetka", "connectivity: $e")
        null
    }

    companion object {
        private val SECURE = listOf("WEP", "PSK", "SAE", "EAP", "OWE_TRANSITION")

        @Volatile private var instance: Connectivity? = null
        fun get(context: Context): Connectivity = instance ?: synchronized(this) {
            instance ?: Connectivity(context.applicationContext).also { instance = it }
        }
    }
}
