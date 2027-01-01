package app.toomanywatts.tmw;

import android.Manifest;
import android.bluetooth.BluetoothAdapter;
import android.bluetooth.BluetoothDevice;
import android.bluetooth.BluetoothGatt;
import android.bluetooth.BluetoothGattCallback;
import android.bluetooth.BluetoothGattCharacteristic;
import android.bluetooth.BluetoothGattDescriptor;
import android.bluetooth.BluetoothGattService;
import android.bluetooth.BluetoothManager;
import android.bluetooth.BluetoothProfile;
import android.bluetooth.le.ScanCallback;
import android.bluetooth.le.ScanFilter;
import android.bluetooth.le.ScanResult;
import android.bluetooth.le.ScanSettings;
import android.content.Context;
import android.os.Build;
import android.os.Handler;
import android.os.Looper;
import android.os.ParcelUuid;
import android.widget.ArrayAdapter;

import androidx.appcompat.app.AlertDialog;

import com.getcapacitor.JSArray;
import com.getcapacitor.JSObject;
import com.getcapacitor.Plugin;
import com.getcapacitor.PluginCall;
import com.getcapacitor.PermissionState;
import com.getcapacitor.PluginMethod;
import com.getcapacitor.annotation.CapacitorPlugin;
import com.getcapacitor.annotation.Permission;
import com.getcapacitor.annotation.PermissionCallback;

import org.json.JSONArray;
import org.json.JSONObject;

import java.util.ArrayList;
import java.util.HashMap;
import java.util.List;
import java.util.Map;
import java.util.UUID;

/**
 * Bridge between the web app's BleTransport contract (ble-transport.ts) and the Android
 * framework Bluetooth stack. Raw GATT bytes only: service discovery tables, reads, writes
 * and notification payloads cross the bridge unparsed, so every protocol codec stays in
 * TypeScript exactly as on the web. Framework APIs only (no play-services), which keeps
 * the same binary eligible for F-Droid. Both the pre-33 and the API-33 GATT callbacks are
 * overridden because the framework invokes one or the other depending on the version.
 *
 * Everything below runs on the main thread: plugin calls arrive on Capacitor's own thread and
 * GATT callbacks on a binder thread, so both hop over first and no state needs a lock.
 */
@CapacitorPlugin(
        name = "BleTransport",
        permissions = {
                @Permission(alias = "bluetooth", strings = {
                        Manifest.permission.BLUETOOTH_SCAN, Manifest.permission.BLUETOOTH_CONNECT}),
                // Before Android 12 a BLE scan needs the fine-location permission instead.
                @Permission(alias = "location", strings = {Manifest.permission.ACCESS_FINE_LOCATION})
        })
@SuppressWarnings("deprecation")
public class BleTransportPlugin extends Plugin {

    /** Enough for the longest sensor message; the default of 23 bytes cuts some off. */
    private static final int WANTED_MTU = 517;
    /** Continue without the longer messages when a sensor never answers that question. */
    private static final long MTU_WAIT_MS = 2000;
    private static final UUID CCCD = UUID.fromString("00002902-0000-1000-8000-00805f9b34fb");

    /** One live GATT link and the calls waiting on its asynchronous operations. */
    private static class GattConnection {
        String id;
        BluetoothGatt gatt;
        boolean connected;
        PluginCall connectCall;
        PluginCall discoverCall;
        PluginCall readCall;
        PluginCall writeCall;
        PluginCall notifyCall;
    }

    /** One web picker filter: any of these services AND this name prefix (both optional). */
    private static class DeviceFilter {
        final List<String> services = new ArrayList<>();
        String namePrefix;
    }

    private final Map<String, GattConnection> connections = new HashMap<>();
    /** Devices picked during this app session, so listDevices can reopen them without a picker. */
    private final Map<String, String> picked = new HashMap<>();
    private PluginCall pickCall;
    private android.bluetooth.le.BluetoothLeScanner scanner;
    private ScanCallback scanCallback;
    private ArrayAdapter<String> pickAdapter;
    private AlertDialog pickDialog;
    private final List<BluetoothDevice> pickDevices = new ArrayList<>();
    private List<DeviceFilter> pendingFilters = new ArrayList<>();

    private BluetoothAdapter adapter() {
        BluetoothManager manager =
                (BluetoothManager) getContext().getSystemService(Context.BLUETOOTH_SERVICE);
        return manager != null ? manager.getAdapter() : null;
    }

    /** The permission Bluetooth needs on this API level, by its alias above. */
    private String permission() {
        return Build.VERSION.SDK_INT >= 31 ? "bluetooth" : "location";
    }

    private boolean hasPermissions() {
        return getPermissionState(permission()) == PermissionState.GRANTED;
    }

    /** Run on the main thread, in the order of arrival. */
    private void onMain(Runnable runnable) {
        getBridge().executeOnMainThread(runnable);
    }

    private GattConnection find(BluetoothGatt gatt) {
        for (GattConnection connection : connections.values()) {
            if (connection.gatt == gatt) return connection;
        }
        return null;
    }

    private JSObject success() {
        JSObject result = new JSObject();
        result.put("ok", true);
        return result;
    }

    private JSObject success(JSObject value) {
        JSObject result = success();
        result.put("value", value);
        return result;
    }

    private JSObject failure(String reason, String message) {
        JSObject error = new JSObject();
        error.put("reason", reason);
        error.put("message", message);
        JSObject result = new JSObject();
        result.put("ok", false);
        result.put("error", error);
        return result;
    }

    /** Unsigned bytes as a JS array; this is the only payload form the bridge moves. */
    private JSArray bytesOf(byte[] bytes) {
        JSArray result = new JSArray();
        if (bytes != null) {
            for (byte b : bytes) result.put(b & 0xFF);
        }
        return result;
    }

    private JSObject deviceOf(BluetoothDevice device) {
        JSObject result = new JSObject();
        result.put("id", device.getAddress());
        String name = nameOf(device);
        result.put("name", name != null ? name : JSONObject.NULL);
        return result;
    }

    private BluetoothGattCharacteristic characteristic(GattConnection connection,
                                                      String service, String characteristic) {
        BluetoothGattService gattService =
                connection.gatt.getService(UUID.fromString(service));
        if (gattService == null) return null;
        return gattService.getCharacteristic(UUID.fromString(characteristic));
    }

    /** Fail every operation still waiting on a connection that just went down. */
    private void failPending(GattConnection connection, String message) {
        PluginCall[] pending = {
                connection.connectCall, connection.discoverCall, connection.readCall,
                connection.writeCall, connection.notifyCall};
        for (PluginCall call : pending) {
            if (call != null) call.resolve(failure("unavailable", message));
        }
        connection.connectCall = null;
        connection.discoverCall = null;
        connection.readCall = null;
        connection.writeCall = null;
        connection.notifyCall = null;
    }

    @PluginMethod
    public void isSupported(PluginCall call) {
        call.resolve(new JSObject().put("supported", adapter() != null));
    }

    /** Ask, and answer only once the rider has answered. */
    @PluginMethod
    public void requestPermissions(PluginCall call) {
        if (hasPermissions()) answerPermission(call);
        else requestPermissionForAlias(permission(), call, "answerPermission");
    }

    @PermissionCallback
    private void answerPermission(PluginCall call) {
        call.resolve(new JSObject().put("granted", hasPermissions()));
    }

    @PluginMethod
    public void listDevices(PluginCall call) {
        onMain(() -> listDevicesNow(call));
    }

    private void listDevicesNow(PluginCall call) {
        JSArray devices = new JSArray();
        BluetoothAdapter bluetooth = adapter();
        if (bluetooth != null && hasPermissions()) {
            try {
                for (BluetoothDevice device : bluetooth.getBondedDevices()) {
                    devices.put(deviceOf(device));
                    picked.put(device.getAddress(), nameOf(device));
                }
            } catch (SecurityException ignored) {
                // No connect permission yet: an empty list simply asks for a new pick.
            }
        }
        for (Map.Entry<String, String> entry : picked.entrySet()) {
            boolean known = false;
            for (int i = 0; i < devices.length(); i++) {
                JSONObject existing = devices.optJSONObject(i);
                if (existing != null && existing.optString("id").equals(entry.getKey())) known = true;
            }
            if (!known) {
                JSObject device = new JSObject();
                device.put("id", entry.getKey());
                device.put("name", entry.getValue() != null ? entry.getValue() : JSONObject.NULL);
                devices.put(device);
            }
        }
        call.resolve(new JSObject().put("devices", devices));
    }

    @PluginMethod
    public void pickDevice(PluginCall call) {
        onMain(() -> pickDeviceNow(call));
    }

    private void pickDeviceNow(PluginCall call) {
        if (pickCall != null) {
            call.resolve(failure("unavailable", "A device picker is already open."));
            return;
        }
        if (!hasPermissions()) {
            call.resolve(failure("refused", "Bluetooth permission is required to scan."));
            return;
        }
        BluetoothAdapter bluetooth = adapter();
        if (bluetooth == null || !bluetooth.isEnabled()) {
            call.resolve(failure("unavailable", "Bluetooth is turned off. Turn it on and try again."));
            return;
        }
        pendingFilters = parseFilters(call);
        // A filter on the name alone matches any service, so then the radio may not filter.
        boolean anyService = pendingFilters.isEmpty();
        // One radio filter per service UUID; name prefixes and the AND/OR semantics are
        // matched exactly in matchesFilters, because ScanFilter has no prefix matcher.
        List<ScanFilter> radio = new ArrayList<>();
        List<String> seen = new ArrayList<>();
        for (DeviceFilter filter : pendingFilters) {
            if (filter.services.isEmpty()) anyService = true;
            for (String service : filter.services) {
                if (!seen.contains(service)) {
                    seen.add(service);
                    radio.add(new ScanFilter.Builder()
                            .setServiceUuid(ParcelUuid.fromString(service))
                            .build());
                }
            }
        }
        pickCall = call;
        pickDevices.clear();
        showPicker(anyService ? new ArrayList<>() : radio);
    }

    /** Read the web picker filters through org.json; empty services or prefix means any. */
    private List<DeviceFilter> parseFilters(PluginCall call) {
        List<DeviceFilter> result = new ArrayList<>();
        JSArray requested = call.getArray("filters", new JSArray());
        for (int i = 0; i < requested.length(); i++) {
            JSONObject filter = requested.optJSONObject(i);
            if (filter == null) continue;
            DeviceFilter parsed = new DeviceFilter();
            JSONArray services = filter.optJSONArray("services");
            if (services != null) {
                for (int j = 0; j < services.length(); j++) {
                    parsed.services.add(services.optString(j));
                }
            }
            String prefix = filter.optString("namePrefix", null);
            parsed.namePrefix = prefix == null || prefix.isEmpty() ? null : prefix;
            result.add(parsed);
        }
        return result;
    }

    /** The exact web filter semantics: every filter is an OR alternative, each an AND. */
    private boolean matchesFilters(ScanResult result) {
        String name;
        List<ParcelUuid> advertised;
        try {
            name = result.getDevice().getName();
            advertised = result.getScanRecord() != null
                    ? result.getScanRecord().getServiceUuids() : null;
        } catch (SecurityException error) {
            return false;
        }
        if (pendingFilters.isEmpty()) return true;
        for (DeviceFilter filter : pendingFilters) {
            boolean serviceMatch = filter.services.isEmpty();
            if (!serviceMatch && advertised != null) {
                for (ParcelUuid uuid : advertised) {
                    if (filter.services.contains(uuid.getUuid().toString())) {
                        serviceMatch = true;
                        break;
                    }
                }
            }
            boolean nameMatch = filter.namePrefix == null
                    || (name != null && name.startsWith(filter.namePrefix));
            if (serviceMatch && nameMatch) return true;
        }
        return false;
    }

    /** Scan with the radio filters and list exact matches in a native picker dialog. */
    private void showPicker(List<ScanFilter> radio) {
        scanner = adapter().getBluetoothLeScanner();
        if (scanner == null) {
            endPick(failure("unavailable", "Bluetooth is turned off. Turn it on and try again."));
            return;
        }
        pickAdapter = new ArrayAdapter<>(getContext(), android.R.layout.simple_list_item_1);
        pickDialog = new AlertDialog.Builder(getActivity())
                .setTitle(R.string.pick_device)
                .setAdapter(pickAdapter, (ignored, which) -> selectPicked(which))
                .setNegativeButton(R.string.cancel, (ignored, which) -> cancelPick())
                .create();
        pickDialog.setOnCancelListener(ignored -> cancelPick());
        pickDialog.show();
        scanCallback = new ScanCallback() {
            @Override
            public void onScanResult(int callbackType, ScanResult result) {
                if (matchesFilters(result)) addPicked(result.getDevice());
            }

            @Override
            public void onBatchScanResults(List<ScanResult> results) {
                for (ScanResult result : results) {
                    if (matchesFilters(result)) addPicked(result.getDevice());
                }
            }

            @Override
            public void onScanFailed(int errorCode) {
                onMain(() -> endPick(failure("unavailable",
                        "The search for Bluetooth devices failed (" + errorCode + ").")));
            }
        };
        ScanSettings settings = new ScanSettings.Builder()
                .setScanMode(ScanSettings.SCAN_MODE_LOW_LATENCY)
                .build();
        try {
            scanner.startScan(radio.isEmpty() ? null : radio, settings, scanCallback);
        } catch (SecurityException error) {
            endPick(failure("refused", "Bluetooth permission is required to scan."));
        } catch (IllegalStateException error) {
            endPick(failure("unavailable", "Bluetooth is turned off. Turn it on and try again."));
        }
    }

    /** Add a scanned device to the open picker, on the main thread. */
    private void addPicked(BluetoothDevice device) {
        onMain(() -> {
            if (pickCall == null) return;
            for (BluetoothDevice known : pickDevices) {
                if (known.getAddress().equals(device.getAddress())) return;
            }
            String name = nameOf(device);
            pickDevices.add(device);
            pickAdapter.add((name != null ? name : getContext().getString(R.string.unnamed_device))
                    + "  (" + device.getAddress() + ")");
        });
    }

    /** Close the picker and answer its call; a second answer for the same picker does nothing. */
    private void endPick(JSObject answer) {
        stopScan();
        if (pickDialog != null) pickDialog.dismiss();
        pickDialog = null;
        if (pickCall != null) pickCall.resolve(answer);
        pickCall = null;
    }

    /** The device's own name; null when it has none or the permission was taken back. */
    private String nameOf(BluetoothDevice device) {
        try {
            return device.getName();
        } catch (SecurityException error) {
            return null;
        }
    }

    /** Answer the picker call with the chosen device. */
    private void selectPicked(int which) {
        BluetoothDevice device = pickDevices.get(which);
        picked.put(device.getAddress(), nameOf(device));
        endPick(success(deviceOf(device)));
    }

    /** Report the cancellation like the browser chooser does. */
    private void cancelPick() {
        endPick(failure("cancelled", "Device selection cancelled."));
    }

    private void stopScan() {
        if (scanner != null && scanCallback != null) {
            try {
                scanner.stopScan(scanCallback);
            } catch (SecurityException | IllegalStateException ignored) {
                // Permission or Bluetooth already gone; there is nothing left to stop.
            }
        }
        scanner = null;
        scanCallback = null;
    }

    @PluginMethod
    public void connect(PluginCall call) {
        onMain(() -> connectNow(call));
    }

    private void connectNow(PluginCall call) {
        String id = call.getString("id");
        if (!hasPermissions()) {
            call.resolve(failure("refused", "Bluetooth permission is required to connect."));
            return;
        }
        BluetoothAdapter bluetooth = adapter();
        if (bluetooth == null || !bluetooth.isEnabled()) {
            call.resolve(failure("unavailable", "Bluetooth is turned off. Turn it on and try again."));
            return;
        }
        GattConnection existing = connections.get(id);
        if (existing != null && existing.connected) {
            call.resolve(success());
            return;
        }
        // A connect that is still under way makes place for this one, and hears so.
        if (existing != null) release(existing, "Connecting started again.");
        try {
            GattConnection connection = new GattConnection();
            connection.id = id;
            connection.connectCall = call;
            connection.gatt = bluetooth.getRemoteDevice(id)
                    .connectGatt(getContext(), false, gattCallback(), BluetoothDevice.TRANSPORT_LE);
            connections.put(id, connection);
        } catch (IllegalArgumentException | SecurityException error) {
            call.resolve(failure("unavailable", String.valueOf(error.getMessage())));
        }
    }

    @PluginMethod
    public void disconnect(PluginCall call) {
        onMain(() -> disconnectNow(call));
    }

    private void disconnectNow(PluginCall call) {
        String id = call.getString("id");
        GattConnection connection = connections.get(id);
        if (connection != null) release(connection, "The device was disconnected.");
        call.resolve();
    }

    /** Close a link on request: answer every waiting call; the late callback stays silent. */
    private void release(GattConnection connection, String message) {
        connections.remove(connection.id);
        failPending(connection, message);
        if (connection.gatt == null) return;
        try {
            connection.gatt.disconnect();
            connection.gatt.close();
        } catch (SecurityException ignored) {
            // The permission was taken back, and Android closed the link with it.
        }
    }

    /** The app closes: no link, scan or dialog may stay behind. */
    @Override
    protected void handleOnDestroy() {
        endPick(failure("cancelled", "The app was closed."));
        for (GattConnection connection : new ArrayList<>(connections.values())) {
            release(connection, "The app was closed.");
        }
        super.handleOnDestroy();
    }

    @PluginMethod
    public void discover(PluginCall call) {
        onMain(() -> discoverNow(call));
    }

    private void discoverNow(PluginCall call) {
        GattConnection connection = connections.get(call.getString("id"));
        if (connection == null || !connection.connected) {
            call.resolve(failure("unavailable", "The device is not connected."));
            return;
        }
        if (connection.gatt.getServices().size() > 0) {
            call.resolve(success(tableOf(connection.gatt)));
            return;
        }
        if (connection.discoverCall != null) {
            call.resolve(failure("unavailable", "The device is busy."));
            return;
        }
        connection.discoverCall = call;
        if (!connection.gatt.discoverServices()) {
            connection.discoverCall = null;
            call.resolve(failure("unavailable", "Service discovery could not start."));
        }
    }

    /** The full GATT table as the contract expects it: UUID strings, lowercase. */
    private JSObject tableOf(BluetoothGatt gatt) {
        JSArray services = new JSArray();
        for (BluetoothGattService service : gatt.getServices()) {
            JSArray characteristics = new JSArray();
            for (BluetoothGattCharacteristic characteristic : service.getCharacteristics()) {
                characteristics.put(characteristic.getUuid().toString());
            }
            JSObject entry = new JSObject();
            entry.put("uuid", service.getUuid().toString());
            entry.put("characteristics", characteristics);
            services.put(entry);
        }
        JSObject result = new JSObject();
        result.put("services", services);
        return result;
    }

    @PluginMethod
    public void read(PluginCall call) {
        onMain(() -> readNow(call));
    }

    private void readNow(PluginCall call) {
        GattConnection connection = connections.get(call.getString("id"));
        if (connection == null || !connection.connected) {
            call.resolve(failure("unavailable", "The device is not connected."));
            return;
        }
        BluetoothGattCharacteristic characteristic = characteristic(
                connection, call.getString("service"), call.getString("characteristic"));
        if (characteristic == null) {
            call.resolve(failure("unavailable", "Characteristic not found on this device."));
            return;
        }
        if (connection.readCall != null) {
            call.resolve(failure("unavailable", "The device is busy."));
            return;
        }
        connection.readCall = call;
        if (!connection.gatt.readCharacteristic(characteristic)) {
            connection.readCall = null;
            call.resolve(failure("unavailable", "The read could not start."));
        }
    }

    @PluginMethod
    public void write(PluginCall call) {
        onMain(() -> writeNow(call));
    }

    private void writeNow(PluginCall call) {
        GattConnection connection = connections.get(call.getString("id"));
        if (connection == null || !connection.connected) {
            call.resolve(failure("unavailable", "The device is not connected."));
            return;
        }
        BluetoothGattCharacteristic characteristic = characteristic(
                connection, call.getString("service"), call.getString("characteristic"));
        if (characteristic == null) {
            call.resolve(failure("unavailable", "Characteristic not found on this device."));
            return;
        }
        JSArray bytes = call.getArray("bytes", new JSArray());
        byte[] payload = new byte[bytes.length()];
        for (int i = 0; i < payload.length; i++) payload[i] = (byte) (bytes.optInt(i) & 0xFF);
        characteristic.setValue(payload);
        boolean withResponse = call.getBoolean("withResponse", true);
        characteristic.setWriteType(withResponse
                ? BluetoothGattCharacteristic.WRITE_TYPE_DEFAULT
                : BluetoothGattCharacteristic.WRITE_TYPE_NO_RESPONSE);
        if (connection.writeCall != null) {
            call.resolve(failure("unavailable", "The device is busy."));
            return;
        }
        connection.writeCall = call;
        if (!connection.gatt.writeCharacteristic(characteristic)) {
            connection.writeCall = null;
            call.resolve(failure("unavailable", "The write could not start."));
        }
    }

    @PluginMethod
    public void startNotifications(PluginCall call) {
        onMain(() -> subscribe(call, true));
    }

    @PluginMethod
    public void stopNotifications(PluginCall call) {
        onMain(() -> subscribe(call, false));
    }

    /** Subscribe or unsubscribe; enabling also writes the CCCD so the device sends packets. */
    private void subscribe(PluginCall call, boolean enable) {
        GattConnection connection = connections.get(call.getString("id"));
        if (connection == null || !connection.connected) {
            call.resolve(failure("unavailable", "The device is not connected."));
            return;
        }
        BluetoothGattCharacteristic characteristic = characteristic(
                connection, call.getString("service"), call.getString("characteristic"));
        if (characteristic == null) {
            call.resolve(failure("unavailable", "Characteristic not found on this device."));
            return;
        }
        if (!connection.gatt.setCharacteristicNotification(characteristic, enable)) {
            call.resolve(failure("unavailable", "Notifications could not be enabled."));
            return;
        }
        BluetoothGattDescriptor cccd = characteristic.getDescriptor(CCCD);
        if (cccd == null || !enable) {
            call.resolve(success());
            return;
        }
        boolean indicate = (characteristic.getProperties()
                & BluetoothGattCharacteristic.PROPERTY_INDICATE) != 0;
        cccd.setValue(indicate
                ? BluetoothGattDescriptor.ENABLE_INDICATION_VALUE
                : BluetoothGattDescriptor.ENABLE_NOTIFICATION_VALUE);
        if (connection.notifyCall != null) {
            call.resolve(failure("unavailable", "The device is busy."));
            return;
        }
        connection.notifyCall = call;
        if (!connection.gatt.writeDescriptor(cccd)) {
            connection.notifyCall = null;
            call.resolve(failure("unavailable", "The notification subscription could not start."));
        }
    }

    /** All GATT callbacks converge here; stale links (already disconnected) are ignored. */
    private BluetoothGattCallback gattCallback() {
        return new BluetoothGattCallback() {
            @Override
            public void onConnectionStateChange(BluetoothGatt gatt, int status, int newState) {
                onMain(() -> {
                    GattConnection connection = find(gatt);
                    if (connection == null) return;
                    if (newState == BluetoothProfile.STATE_CONNECTED) {
                        connection.connected = true;
                        // Ask for longer messages first; the answer, or no answer, opens the link.
                        if (!gatt.requestMtu(WANTED_MTU)) opened(connection);
                        else new Handler(Looper.getMainLooper())
                                .postDelayed(() -> opened(connection), MTU_WAIT_MS);
                    } else if (newState == BluetoothProfile.STATE_DISCONNECTED) {
                        boolean wasOpen = connection.connected && connection.connectCall == null;
                        connection.connected = false;
                        connections.remove(connection.id);
                        failPending(connection, "The Bluetooth link was lost.");
                        gatt.close();
                        if (wasOpen) {
                            JSObject event = new JSObject();
                            event.put("id", connection.id);
                            notifyListeners("disconnect", event);
                        }
                    }
                });
            }

            @Override
            public void onMtuChanged(BluetoothGatt gatt, int mtu, int status) {
                onMain(() -> {
                    GattConnection connection = find(gatt);
                    if (connection != null) opened(connection);
                });
            }

            /** Answer the connect once; a later call finds nothing waiting. */
            private void opened(GattConnection connection) {
                if (connection.connectCall == null) return;
                connection.connectCall.resolve(success());
                connection.connectCall = null;
            }

            @Override
            public void onServicesDiscovered(BluetoothGatt gatt, int status) {
                onMain(() -> {
                    GattConnection connection = find(gatt);
                    if (connection == null || connection.discoverCall == null) return;
                    connection.discoverCall.resolve(status == BluetoothGatt.GATT_SUCCESS
                            ? success(tableOf(gatt))
                            : failure("unavailable", "Service discovery failed."));
                    connection.discoverCall = null;
                });
            }

            // Callback signatures changed across Android releases (value moved between the
            // read/write/descriptor callbacks). Every known variant is declared so the
            // framework finds one on any runtime; @Override appears only where the compile
            // SDK declares the method, and the rest are plain methods on purpose.
            @Override
            public void onCharacteristicRead(BluetoothGatt gatt, BluetoothGattCharacteristic characteristic,
                                             byte[] value, int status) {
                onRead(gatt, status, value);
            }

            @Override
            public void onCharacteristicRead(BluetoothGatt gatt, BluetoothGattCharacteristic characteristic,
                                             int status) {
                onRead(gatt, status, characteristic.getValue());
            }

            public void onCharacteristicRead(BluetoothGatt gatt, BluetoothGattCharacteristic characteristic,
                                             int status, byte[] value) {
                onRead(gatt, status, value);
            }

            public void onCharacteristicRead(BluetoothGatt gatt, BluetoothGattCharacteristic characteristic,
                                             byte[] value) {
                onRead(gatt, BluetoothGatt.GATT_SUCCESS, value);
            }

            private void onRead(BluetoothGatt gatt, int status, byte[] value) {
                JSObject result = new JSObject();
                result.put("bytes", bytesOf(value));
                onMain(() -> {
                    GattConnection connection = find(gatt);
                    if (connection == null || connection.readCall == null) return;
                    connection.readCall.resolve(status == BluetoothGatt.GATT_SUCCESS
                            ? success(result)
                            : failure("unavailable", "The read failed."));
                    connection.readCall = null;
                });
            }

            @Override
            public void onCharacteristicWrite(BluetoothGatt gatt, BluetoothGattCharacteristic characteristic,
                                              int status) {
                onWritten(gatt, status);
            }

            public void onCharacteristicWrite(BluetoothGatt gatt, BluetoothGattCharacteristic characteristic,
                                              byte[] value, int status) {
                onWritten(gatt, status);
            }

            private void onWritten(BluetoothGatt gatt, int status) {
                onMain(() -> {
                    GattConnection connection = find(gatt);
                    if (connection == null || connection.writeCall == null) return;
                    connection.writeCall.resolve(status == BluetoothGatt.GATT_SUCCESS
                            ? success()
                            : failure("unavailable", "The write failed."));
                    connection.writeCall = null;
                });
            }

            @Override
            public void onDescriptorWrite(BluetoothGatt gatt, BluetoothGattDescriptor descriptor, int status) {
                onDescriptorWritten(gatt, status);
            }

            public void onDescriptorWrite(BluetoothGatt gatt, BluetoothGattDescriptor descriptor,
                                          byte[] value, int status) {
                onDescriptorWritten(gatt, status);
            }

            public void onDescriptorWrite(BluetoothGatt gatt, BluetoothGattDescriptor descriptor,
                                          int status, byte[] value) {
                onDescriptorWritten(gatt, status);
            }

            private void onDescriptorWritten(BluetoothGatt gatt, int status) {
                onMain(() -> {
                    GattConnection connection = find(gatt);
                    if (connection == null || connection.notifyCall == null) return;
                    connection.notifyCall.resolve(status == BluetoothGatt.GATT_SUCCESS
                            ? success()
                            : failure("unavailable", "The notification subscription failed."));
                    connection.notifyCall = null;
                });
            }

            /** The form Android 13 and later calls; the bytes come along. */
            @Override
            public void onCharacteristicChanged(BluetoothGatt gatt,
                                                BluetoothGattCharacteristic characteristic, byte[] value) {
                onChanged(gatt, characteristic, value);
            }

            /** The form older versions call; the next message overwrites the bytes, so read them now. */
            @Override
            public void onCharacteristicChanged(BluetoothGatt gatt,
                                                BluetoothGattCharacteristic characteristic) {
                if (Build.VERSION.SDK_INT < 33) onChanged(gatt, characteristic, characteristic.getValue());
            }

            /** Raw bytes only: the TS codecs decode them, exactly as on the web. */
            private void onChanged(BluetoothGatt gatt, BluetoothGattCharacteristic characteristic,
                                   byte[] value) {
                JSObject event = new JSObject();
                event.put("service", characteristic.getService().getUuid().toString());
                event.put("characteristic", characteristic.getUuid().toString());
                event.put("bytes", bytesOf(value));
                onMain(() -> {
                    GattConnection connection = find(gatt);
                    if (connection == null) return;
                    event.put("id", connection.id);
                    notifyListeners("notification", event);
                });
            }
        };
    }
}
