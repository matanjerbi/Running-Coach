package com.matanjerbi.runningcoach;

import android.Manifest;
import android.annotation.SuppressLint;
import android.content.*;
import android.content.pm.PackageManager;
import android.media.AudioManager;
import android.net.Uri;
import android.os.*;
import android.view.*;
import android.webkit.*;
import androidx.activity.ComponentActivity;
import androidx.activity.OnBackPressedCallback;
import androidx.activity.result.ActivityResultLauncher;
import androidx.activity.result.contract.ActivityResultContracts;
import androidx.core.graphics.Insets;
import androidx.core.view.*;
import androidx.health.connect.client.PermissionController;
import androidx.webkit.WebViewAssetLoader;
import org.json.*;
import java.io.File;
import java.util.*;

public class MainActivity extends ComponentActivity {
    private WebView web;
    private ActivityResultLauncher<String[]> askPerms;
    private ActivityResultLauncher<Set<String>> askHealth;
    private ActivityResultLauncher<String> pickImage;
    private ValueCallback<Uri[]> fileCb;

    @SuppressLint({"SetJavaScriptEnabled"})
    @Override protected void onCreate(Bundle b) {
        super.onCreate(b);
        askPerms = registerForActivityResult(new ActivityResultContracts.RequestMultiplePermissions(), r -> js("window.onPerms&&onPerms()"));
        askHealth = registerForActivityResult(PermissionController.createRequestPermissionResultContract(), r -> js("window.onHealthPerm&&onHealthPerm(" + !r.isEmpty() + ")"));
        pickImage = registerForActivityResult(new ActivityResultContracts.GetContent(), u -> { if (fileCb != null) { fileCb.onReceiveValue(u == null ? null : new Uri[]{u}); fileCb = null; } });
        setVolumeControlStream(AudioManager.STREAM_MUSIC);
        web = new WebView(this);
        web.setBackgroundColor(0xFFEDF1F2);
        WebSettings s = web.getSettings();
        s.setJavaScriptEnabled(true); s.setDomStorageEnabled(true); s.setTextZoom(100);
        s.setUserAgentString(s.getUserAgentString() + " MatanRunningCoach/1.0 (+https://github.com/matanjerbi/Running-Coach)");
        WebViewAssetLoader al = new WebViewAssetLoader.Builder().addPathHandler("/assets/", new WebViewAssetLoader.AssetsPathHandler(this)).build();
        web.setWebViewClient(new WebViewClient() {
            @Override public WebResourceResponse shouldInterceptRequest(WebView v, WebResourceRequest r) { return al.shouldInterceptRequest(r.getUrl()); }
            @Override public boolean shouldOverrideUrlLoading(WebView v, WebResourceRequest r) {
                if ("appassets.androidplatform.net".equals(r.getUrl().getHost())) return false;
                try { startActivity(new Intent(Intent.ACTION_VIEW, r.getUrl())); } catch (Exception ignored) {}
                return true;
            }
        });
        web.setWebChromeClient(new WebChromeClient() {
            @Override public boolean onShowFileChooser(WebView v, ValueCallback<Uri[]> cb, FileChooserParams p) {
                if (fileCb != null) fileCb.onReceiveValue(null);
                fileCb = cb;
                try { pickImage.launch("image/*"); } catch (Exception e) { fileCb = null; return false; }
                return true;
            }
        });
        web.addJavascriptInterface(new Bridge(), "Native");
        setContentView(web);
        WindowCompat.setDecorFitsSystemWindows(getWindow(), false);
        ViewCompat.setOnApplyWindowInsetsListener(web, (v, in) -> {
            Insets i = in.getInsets(WindowInsetsCompat.Type.systemBars() | WindowInsetsCompat.Type.displayCutout());
            float d = getResources().getDisplayMetrics().density;
            top = (int) (i.top / d); bottom = (int) (i.bottom / d);
            js("window.setInsets&&setInsets(" + top + "," + bottom + ")");
            return WindowInsetsCompat.CONSUMED;
        });
        getOnBackPressedDispatcher().addCallback(this, new OnBackPressedCallback(true) {
            @Override public void handleOnBackPressed() {
                web.evaluateJavascript("window.goBack?goBack():false", r -> { if (!"true".equals(r)) moveTaskToBack(true); });
            }
        });
        web.loadUrl("https://appassets.androidplatform.net/assets/index.html");
    }
    private volatile int top = 0, bottom = 0;
    void js(String c) { runOnUiThread(() -> web.evaluateJavascript(c, null)); }
    @Override protected void onResume() { super.onResume(); js("window.onResumeApp&&onResumeApp()"); }
    @Override protected void onDestroy() { if (RunService.live == null) HeartRate.get(this).stop(); web.destroy(); super.onDestroy(); }

    boolean has(String p) { return checkSelfPermission(p) == PackageManager.PERMISSION_GRANTED; }

    class Bridge {
        @JavascriptInterface public String insets() { return "[" + top + "," + bottom + "]"; }
        @JavascriptInterface public String version() { try { return getPackageManager().getPackageInfo(getPackageName(), 0).versionName; } catch (Exception e) { return ""; } }
        @JavascriptInterface public String loadState() { return Store.read(new File(getFilesDir(), "state.json")); }
        @JavascriptInterface public void saveState(String s) { Store.write(new File(getFilesDir(), "state.json"), s); }
        @JavascriptInterface public String loadRun(String id) { return id.matches("\\d+") ? Store.read(new File(RunService.runs(MainActivity.this), id + ".json")) : ""; }
        @JavascriptInterface public void saveRun(String id, String s) { if (id.matches("\\d+")) Store.write(new File(RunService.runs(MainActivity.this), id + ".json"), s); }
        @JavascriptInterface public void deleteRun(String id) { if (id.matches("\\d+")) new File(RunService.runs(MainActivity.this), id + ".json").delete(); }
        /** ריצות שנשמרו בדיסק, כולל ריצה שנקטעה כי המערכת סגרה את האפליקציה */
        @JavascriptInterface public String runIds() {
            if (RunService.live == null) {
                File cur = RunService.current(MainActivity.this);
                if (cur.exists()) try { JSONObject o = new JSONObject(Store.read(cur)); o.put("ended", true); Store.write(new File(RunService.runs(MainActivity.this), o.getString("id") + ".json"), o.toString()); } catch (Exception ignored) {} finally { cur.delete(); }
            }
            JSONArray a = new JSONArray(); String[] l = RunService.runs(MainActivity.this).list();
            if (l != null) for (String f : l) if (f.endsWith(".json")) a.put(f.replace(".json", ""));
            return a.toString();
        }
        @JavascriptInterface public String perms() {
            try {
                return new JSONObject().put("loc", has(Manifest.permission.ACCESS_FINE_LOCATION)).put("ble", HeartRate.get(MainActivity.this).allowed())
                    .put("gps", ((android.location.LocationManager) getSystemService(LOCATION_SERVICE)).isProviderEnabled(android.location.LocationManager.GPS_PROVIDER))
                    .put("hc", HealthReader.available(MainActivity.this)).toString();
            } catch (Exception e) { return "{}"; }
        }
        @JavascriptInterface public void requestPerms() {
            List<String> p = new ArrayList<>(Arrays.asList(Manifest.permission.ACCESS_FINE_LOCATION, Manifest.permission.ACCESS_COARSE_LOCATION));
            if (Build.VERSION.SDK_INT >= 31) { p.add(Manifest.permission.BLUETOOTH_SCAN); p.add(Manifest.permission.BLUETOOTH_CONNECT); }
            if (Build.VERSION.SDK_INT >= 33) p.add(Manifest.permission.POST_NOTIFICATIONS);
            runOnUiThread(() -> askPerms.launch(p.toArray(new String[0])));
        }
        @JavascriptInterface public void openSettings() { startActivity(new Intent(android.provider.Settings.ACTION_APPLICATION_DETAILS_SETTINGS, Uri.parse("package:" + getPackageName()))); }
        @JavascriptInterface public void openGps() { startActivity(new Intent(android.provider.Settings.ACTION_LOCATION_SOURCE_SETTINGS)); }
        @JavascriptInterface public void healthRequest() {
            runOnUiThread(() -> {
                try {
                    if (HealthReader.available(MainActivity.this)) askHealth.launch(HealthReader.PERMS);
                    else startActivity(new Intent(Intent.ACTION_VIEW, Uri.parse("market://details?id=com.google.android.apps.healthdata")));
                } catch (Exception e) { js("window.onHealthPerm&&onHealthPerm(false)"); }
            });
        }
        @JavascriptInterface public void healthRead() { HealthReader.read(MainActivity.this, j -> js("window.onHealth&&onHealth(" + j + ")")); }

        @JavascriptInterface public String start(String cfg) {
            if (RunService.live != null) return "";
            RunService.pending = cfg; RunService.lastError = "";
            try { startForegroundService(new Intent(MainActivity.this, RunService.class)); return ""; } catch (Exception e) { return String.valueOf(e.getMessage()); }
        }
        @JavascriptInterface public String live() { RunService r = RunService.live; return r == null ? "{\"on\":false}" : r.liveJson(); }
        @JavascriptInterface public String path(int from) { RunService r = RunService.live; return r == null ? "[]" : r.pathJson(from); }
        @JavascriptInterface public String startError() { return RunService.lastError; }
        @JavascriptInterface public void action(String a) { RunService r = RunService.live; if (r != null) r.action(a); }

        @JavascriptInterface public void hrStart() { HeartRate.get(MainActivity.this).start(); }
        @JavascriptInterface public void hrStop() { if (RunService.live == null) HeartRate.get(MainActivity.this).stop(); }
        @JavascriptInterface public String hr() { return HeartRate.get(MainActivity.this).json().toString(); }
        @JavascriptInterface public void hrChoose(String a) { HeartRate.get(MainActivity.this).choose(a); }
        @JavascriptInterface public void hrForget() { HeartRate.get(MainActivity.this).forget(); }

        @JavascriptInterface public void say(String key) { Narrator.get(MainActivity.this).say(Collections.singletonList(new Engine.Cue(key, true))); }
        @JavascriptInterface public void voice(boolean phone, int verbosity) { Narrator.get(MainActivity.this).phoneVoice = phone; RunService r = RunService.live; if (r != null) r.setVerbosity(verbosity); }
        @JavascriptInterface public boolean musicOn() { return ((AudioManager) getSystemService(AUDIO_SERVICE)).isMusicActive(); }
        @JavascriptInterface public void media(String c) {
            int k = c.equals("next") ? KeyEvent.KEYCODE_MEDIA_NEXT : c.equals("prev") ? KeyEvent.KEYCODE_MEDIA_PREVIOUS : KeyEvent.KEYCODE_MEDIA_PLAY_PAUSE;
            AudioManager am = (AudioManager) getSystemService(AUDIO_SERVICE);
            am.dispatchMediaKeyEvent(new KeyEvent(KeyEvent.ACTION_DOWN, k)); am.dispatchMediaKeyEvent(new KeyEvent(KeyEvent.ACTION_UP, k));
        }
        @JavascriptInterface public void openMusic() {
            for (String p : new String[]{"com.spotify.music", "com.google.android.apps.youtube.music"}) {
                Intent i = getPackageManager().getLaunchIntentForPackage(p);
                if (i != null) { startActivity(i); return; }
            }
            try { startActivity(Intent.makeMainSelectorActivity(Intent.ACTION_MAIN, Intent.CATEGORY_APP_MUSIC).addFlags(Intent.FLAG_ACTIVITY_NEW_TASK)); } catch (Exception ignored) {}
        }
        /** שם העיר לכרטיס הסיכום */
        @SuppressWarnings("deprecation")
        @JavascriptInterface public void place(String id, double lat, double lon) {
            new Thread(() -> {
                try {
                    List<android.location.Address> l = new android.location.Geocoder(MainActivity.this, new Locale("he", "IL")).getFromLocation(lat, lon, 1);
                    if (l == null || l.isEmpty()) return;
                    String n = l.get(0).getLocality(); if (n == null) n = l.get(0).getSubAdminArea();
                    if (n != null) js("window.onPlace&&onPlace(" + JSONObject.quote(id) + "," + JSONObject.quote(n) + ")");
                } catch (Exception ignored) {}
            }).start();
        }
        /** תמונת הסיכום: שיתוף (וואטסאפ, אינסטגרם וכו') או שמירה לגלריה */
        @JavascriptInterface public void image(String b64, String how) {
            try {
                byte[] d = android.util.Base64.decode(b64, android.util.Base64.DEFAULT);
                if (how.equals("save") && Build.VERSION.SDK_INT >= 29) {
                    ContentValues v = new ContentValues();
                    v.put(android.provider.MediaStore.Images.Media.DISPLAY_NAME, "run-" + System.currentTimeMillis() + ".jpg");
                    v.put(android.provider.MediaStore.Images.Media.MIME_TYPE, "image/jpeg");
                    v.put(android.provider.MediaStore.Images.Media.RELATIVE_PATH, "Pictures/מאמן ריצה");
                    Uri u = getContentResolver().insert(android.provider.MediaStore.Images.Media.EXTERNAL_CONTENT_URI, v);
                    try (java.io.OutputStream o = getContentResolver().openOutputStream(u)) { o.write(d); }
                    return;
                }
                File dir = new File(getCacheDir(), "share"); dir.mkdirs(); File f = new File(dir, "run.jpg");
                java.nio.file.Files.write(f.toPath(), d);
                Uri u = androidx.core.content.FileProvider.getUriForFile(MainActivity.this, getPackageName() + ".files", f);
                Intent i = new Intent(Intent.ACTION_SEND).setType("image/jpeg").putExtra(Intent.EXTRA_STREAM, u).addFlags(Intent.FLAG_GRANT_READ_URI_PERMISSION);
                i.setClipData(ClipData.newRawUri("", u));
                startActivity(Intent.createChooser(i, "לשתף את הריצה"));
            } catch (Exception e) { js("(document.querySelector('#shmsg')||{}).textContent='השמירה נכשלה'"); }
        }
        @JavascriptInterface public void runScreen(boolean on) {
            runOnUiThread(() -> {
                if (on) getWindow().addFlags(WindowManager.LayoutParams.FLAG_KEEP_SCREEN_ON); else getWindow().clearFlags(WindowManager.LayoutParams.FLAG_KEEP_SCREEN_ON);
                if (Build.VERSION.SDK_INT >= 27) setShowWhenLocked(on);
            });
        }
        @JavascriptInterface public void bars(boolean darkIcons) { runOnUiThread(() -> { WindowInsetsControllerCompat c = WindowCompat.getInsetsController(getWindow(), web); c.setAppearanceLightStatusBars(darkIcons); c.setAppearanceLightNavigationBars(darkIcons); }); }
        @JavascriptInterface public void vibrate(int ms) { ((Vibrator) getSystemService(VIBRATOR_SERVICE)).vibrate(VibrationEffect.createOneShot(ms, VibrationEffect.DEFAULT_AMPLITUDE)); }
    }
}
