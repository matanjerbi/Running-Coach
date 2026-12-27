package com.matanjerbi.runningcoach;

import android.Manifest;
import android.annotation.SuppressLint;
import android.bluetooth.*;
import android.bluetooth.le.*;
import android.content.Context;
import android.content.SharedPreferences;
import android.content.pm.PackageManager;
import android.os.*;
import org.json.*;
import java.util.*;

/** דופק חי מהצמיד בתקן Bluetooth Heart Rate (0x180D). מתחבר מחדש לבד כשהקליטה נופלת. */
@SuppressLint("MissingPermission")
public class HeartRate {
    static final UUID SVC = UUID.fromString("0000180d-0000-1000-8000-00805f9b34fb");
    static final UUID CHR = UUID.fromString("00002a37-0000-1000-8000-00805f9b34fb");
    static final UUID CCCD = UUID.fromString("00002902-0000-1000-8000-00805f9b34fb");
    private static HeartRate inst;
    static synchronized HeartRate get(Context c) { if (inst == null) inst = new HeartRate(c.getApplicationContext()); return inst; }

    private final Context ctx; private final SharedPreferences sp;
    private final Handler h = new Handler(Looper.getMainLooper());
    private final LinkedHashMap<String, String> found = new LinkedHashMap<>();
    private BluetoothGatt gatt; private boolean scanning = false, wanted = false;
    volatile int bpm = 0; volatile long at = 0; volatile String status = "idle", name = "";

    private HeartRate(Context c) { ctx = c; sp = c.getSharedPreferences("hr", 0); }

    boolean allowed() {
        if (Build.VERSION.SDK_INT >= 31)
            return ctx.checkSelfPermission(Manifest.permission.BLUETOOTH_SCAN) == PackageManager.PERMISSION_GRANTED
                && ctx.checkSelfPermission(Manifest.permission.BLUETOOTH_CONNECT) == PackageManager.PERMISSION_GRANTED;
        return ctx.checkSelfPermission(Manifest.permission.ACCESS_FINE_LOCATION) == PackageManager.PERMISSION_GRANTED;
    }
    private BluetoothManager mgr() { return (BluetoothManager) ctx.getSystemService(Context.BLUETOOTH_SERVICE); }
    private BluetoothAdapter adapter() { BluetoothManager m = mgr(); return m == null ? null : m.getAdapter(); }

    double age() { return at == 0 ? 9999 : (SystemClock.elapsedRealtime() - at) / 1000.0; }
    int fresh() { return age() < 12 ? bpm : 0; }

    void start() { h.post(() -> { wanted = true; if (gatt == null) scan(); }); }
    void stop() { h.post(() -> { wanted = false; stopScan(); close(); status = "idle"; bpm = 0; at = 0; }); }

    private void scan() {
        if (!wanted || scanning || gatt != null) return;
        BluetoothAdapter a = adapter();
        if (!allowed()) { status = "noperm"; return; }
        if (a == null || !a.isEnabled() || a.getBluetoothLeScanner() == null) { status = "off"; h.postDelayed(this::scan, 4000); return; }
        status = "scan"; found.clear();
        try {
            // צמיד שכבר מחובר לטלפון (דרך Garmin Connect) לא תמיד מופיע בסריקה
            for (BluetoothDevice d : mgr().getConnectedDevices(BluetoothProfile.GATT)) seen(d, d.getName());
            if (gatt != null) return;
            scanning = true;
            a.getBluetoothLeScanner().startScan(
                Collections.singletonList(new ScanFilter.Builder().setServiceUuid(new ParcelUuid(SVC)).build()),
                new ScanSettings.Builder().setScanMode(ScanSettings.SCAN_MODE_LOW_LATENCY).build(), cb);
            h.removeCallbacks(rescan); h.postDelayed(rescan, 25000);
        } catch (Exception e) { status = "off"; scanning = false; h.postDelayed(this::scan, 5000); }
    }
    private final Runnable rescan = () -> { if (scanning) { stopScan(); h.postDelayed(this::scan, 6000); } };
    private void stopScan() {
        h.removeCallbacks(rescan);
        if (scanning) try { adapter().getBluetoothLeScanner().stopScan(cb); } catch (Exception ignored) {}
        scanning = false;
    }
    private final ScanCallback cb = new ScanCallback() {
        @Override public void onScanResult(int t, ScanResult r) {
            String n = r.getScanRecord() == null ? null : r.getScanRecord().getDeviceName();
            final String nm = n != null ? n : r.getDevice().getName();
            h.post(() -> seen(r.getDevice(), nm));
        }
        @Override public void onScanFailed(int e) { h.post(() -> { scanning = false; status = "off"; h.postDelayed(HeartRate.this::scan, 8000); }); }
    };
    private void seen(BluetoothDevice d, String n) {
        String nm = n == null ? "חיישן דופק" : n, low = nm.toLowerCase(Locale.ROOT);
        found.put(d.getAddress(), nm);
        boolean mine = nm.equals(sp.getString("name", null)) || d.getAddress().equals(sp.getString("addr", null))
            || (sp.getString("name", null) == null && (low.contains("vivosmart") || low.contains("vívosmart")));
        if (mine && gatt == null) open(d, nm);
    }
    void choose(String addr) {
        h.post(() -> {
            String nm = found.get(addr); if (nm == null) nm = "חיישן דופק";
            close(); wanted = true;
            sp.edit().putString("name", nm).putString("addr", addr).apply();
            open(adapter().getRemoteDevice(addr), nm);
        });
    }
    void forget() { sp.edit().clear().apply(); h.post(() -> { close(); scan(); }); }

    private void open(BluetoothDevice d, String nm) {
        stopScan(); name = nm; status = "connecting";
        gatt = d.connectGatt(ctx, false, gcb, BluetoothDevice.TRANSPORT_LE);
        h.removeCallbacks(giveUp); h.postDelayed(giveUp, 15000);
    }
    private final Runnable giveUp = () -> { if (gatt != null && !"on".equals(status)) { close(); h.postDelayed(this::scan, 2000); } };
    private void close() {
        h.removeCallbacks(giveUp);
        if (gatt != null) { try { gatt.disconnect(); gatt.close(); } catch (Exception ignored) {} gatt = null; }
    }
    private final BluetoothGattCallback gcb = new BluetoothGattCallback() {
        @Override public void onConnectionStateChange(BluetoothGatt g, int st, int s) {
            if (s == BluetoothProfile.STATE_CONNECTED) g.discoverServices();
            else if (s == BluetoothProfile.STATE_DISCONNECTED)
                h.post(() -> { if (g == gatt) { close(); status = "lost"; h.postDelayed(HeartRate.this::scan, 1500); } });
        }
        @Override public void onServicesDiscovered(BluetoothGatt g, int st) {
            BluetoothGattService s = g.getService(SVC);
            BluetoothGattCharacteristic c = s == null ? null : s.getCharacteristic(CHR);
            if (c == null) { h.post(() -> { if (g == gatt) { status = "nobroadcast"; close(); h.postDelayed(HeartRate.this::scan, 8000); } }); return; }
            g.setCharacteristicNotification(c, true);
            BluetoothGattDescriptor d = c.getDescriptor(CCCD);
            if (d != null) { d.setValue(BluetoothGattDescriptor.ENABLE_NOTIFICATION_VALUE); g.writeDescriptor(d); }
        }
        @Override public void onCharacteristicChanged(BluetoothGatt g, BluetoothGattCharacteristic c) {
            byte[] v = c.getValue();
            if (v == null || v.length < 2) return;
            int b = (v[0] & 1) == 0 ? v[1] & 0xff : v.length > 2 ? (v[1] & 0xff) | (v[2] & 0xff) << 8 : 0;
            if (b > 30 && b < 240) { bpm = b; at = SystemClock.elapsedRealtime(); status = "on"; }
        }
    };

    JSONObject json() {
        JSONObject o = new JSONObject();
        try {
            o.put("status", status).put("name", name).put("bpm", fresh());
            JSONArray a = new JSONArray();
            for (Map.Entry<String, String> e : new ArrayList<>(found.entrySet())) a.put(new JSONObject().put("addr", e.getKey()).put("name", e.getValue()));
            o.put("found", a);
        } catch (Exception ignored) {}
        return o;
    }
}
