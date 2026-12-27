package com.matanjerbi.runningcoach;

import android.Manifest;
import android.annotation.SuppressLint;
import android.app.*;
import android.content.*;
import android.content.pm.*;
import android.location.*;
import android.os.*;
import org.json.*;
import java.io.File;
import java.util.*;

/** הריצה עצמה: GPS, דופק, מנוע ההחלטות והקריינות. רץ כשירות בחזית ולכן ממשיך גם כשהמסך כבוי. */
public class RunService extends Service implements LocationListener {
    static volatile RunService live;
    static volatile String pending;      // הגדרות הריצה שעומדת להתחיל
    static volatile String lastError = "";

    private HandlerThread th; private Handler h; private PowerManager.WakeLock wl;
    private Engine eng; private HeartRate hr; private Narrator nar; private LocationManager lm;
    private JSONObject meta; private long startWall, lastTick; private String id;
    private double dist = 0; private Location anchor, lastLoc; private long lastFixAt = 0; private float acc = -1; private boolean gpsLostSaid = false;
    private final ArrayDeque<double[]> win = new ArrayDeque<>();
    private final JSONArray samples = new JSONArray(), segs = new JSONArray(), kms = new JSONArray();
    private int secs = 0, segIdx = -1, hrMaxSeen = 0; private double segT = 0, segD = 0, hrSum = 0, hrN = 0, kmT = 0, segHrSum = 0, segHrN = 0;
    private Engine.Step segStep; private boolean closed = false;
    double weight = 75;

    static File runs(Context c) { File f = new File(c.getFilesDir(), "runs"); f.mkdirs(); return f; }
    static File current(Context c) { return new File(c.getFilesDir(), "current.json"); }

    @Override public IBinder onBind(Intent i) { return null; }

    @Override public int onStartCommand(Intent in, int flags, int sid) {
        if (live != null) return START_NOT_STICKY;
        if (pending == null) { stopSelf(); return START_NOT_STICKY; }
        try {
            NotificationManager nm = getSystemService(NotificationManager.class);
            nm.createNotificationChannel(new NotificationChannel("run", "ריצה פעילה", NotificationManager.IMPORTANCE_LOW));
            int type = 0;
            if (Build.VERSION.SDK_INT >= 29) {
                type = ServiceInfo.FOREGROUND_SERVICE_TYPE_LOCATION;
                if (HeartRate.get(this).allowed()) type |= ServiceInfo.FOREGROUND_SERVICE_TYPE_CONNECTED_DEVICE;
                startForeground(1, note("מתחילים"), type);
            } else startForeground(1, note("מתחילים"));
            begin(new JSONObject(pending));
        } catch (Exception e) { lastError = String.valueOf(e.getMessage()); live = null; stopSelf(); }
        pending = null;
        return START_NOT_STICKY;
    }

    private Notification note(String text) {
        PendingIntent pi = PendingIntent.getActivity(this, 0, new Intent(this, MainActivity.class).setFlags(Intent.FLAG_ACTIVITY_SINGLE_TOP), PendingIntent.FLAG_IMMUTABLE);
        return new Notification.Builder(this, "run").setSmallIcon(R.drawable.ic_note).setContentTitle("מאמן הריצה").setContentText(text)
            .setContentIntent(pi).setOngoing(true).setOnlyAlertOnce(true).setCategory(Notification.CATEGORY_WORKOUT).build();
    }

    @SuppressLint("MissingPermission")
    private void begin(JSONObject c) throws JSONException {
        meta = c.optJSONObject("meta"); if (meta == null) meta = new JSONObject();
        weight = c.optDouble("weight", 75);
        List<Engine.Step> st = new ArrayList<>(); JSONArray a = c.getJSONArray("steps");
        for (int i = 0; i < a.length(); i++) { JSONObject s = a.getJSONObject(i); st.add(new Engine.Step(s.getString("t"), s.optString("k", "easy"), s.getInt("s"))); }
        Engine.Config cfg = new Engine.Config();
        cfg.hrMax = c.optInt("hrMax", 188); cfg.hrRest = c.optInt("hrRest", 60); cfg.verbosity = c.optInt("verbosity", 1);
        eng = new Engine(st, cfg, new Random().nextInt(8));
        hr = HeartRate.get(this); hr.start(); nar = Narrator.get(this);
        startWall = System.currentTimeMillis(); id = String.valueOf(startWall);
        wl = ((PowerManager) getSystemService(POWER_SERVICE)).newWakeLock(PowerManager.PARTIAL_WAKE_LOCK, "runningcoach:run");
        wl.acquire(4 * 3600 * 1000L);
        th = new HandlerThread("run"); th.start(); h = new Handler(th.getLooper());
        live = this;
        lm = (LocationManager) getSystemService(LOCATION_SERVICE);
        if (checkSelfPermission(Manifest.permission.ACCESS_FINE_LOCATION) == PackageManager.PERMISSION_GRANTED)
            try { lm.requestLocationUpdates(LocationManager.GPS_PROVIDER, 1000, 0, this, th.getLooper()); } catch (Exception ignored) {}
        lastTick = SystemClock.elapsedRealtime();
        h.post(() -> { synchronized (this) { segStep = eng.cur(); segIdx = 0; nar.say(eng.start()); } });
        h.postDelayed(tick, 1000);
    }

    private final Runnable tick = new Runnable() {
        @Override public void run() {
            if (closed) return;
            h.postDelayed(this, 1000);
            synchronized (RunService.this) { step(); }
        }
    };

    private void step() {
        long t = SystemClock.elapsedRealtime(); double dt = Math.min(5, (t - lastTick) / 1000.0); lastTick = t;
        int b = hr.fresh();
        if (!eng.paused) {
            secs++;
            if (b > 0) { hrSum += b; hrN++; segHrSum += b; segHrN++; hrMaxSeen = Math.max(hrMaxSeen, b); }
            win.addLast(new double[]{eng.total, dist});
            while (win.size() > 1 && eng.total - win.peekFirst()[0] > 25) win.removeFirst();
        }
        List<Engine.Cue> cues = eng.tick(dt, b, hr.age(), dist);
        syncSeg();
        if (dist >= (kms.length() + 1) * 1000.0) { try { kms.put(Math.round(eng.total - kmT)); } catch (Exception ignored) {} kmT = eng.total; }
        if (!eng.paused && secs % 3 == 0) sample(b);
        if (!gpsLostSaid && lastFixAt > 0 && t - lastFixAt > 25000 && !eng.paused) { gpsLostSaid = true; cues.add(new Engine.Cue("gps.lost", false)); }
        nar.say(cues);
        if (secs % 20 == 0) Store.write(current(this), result().toString());
        if (secs % 5 == 0) getSystemService(NotificationManager.class).notify(1, note(noteText(b)));
        if (eng.finished) finish();
    }

    private String noteText(int b) {
        String p = eng.paused ? "בהשהיה" : eng.cur().type.equals(Engine.RUN) ? "ריצה" : "הליכה";
        int left = (int) Math.max(0, eng.stepLen - eng.inStep);
        return p + "  " + left / 60 + ":" + String.format(Locale.US, "%02d", left % 60) + (b > 0 ? "  דופק " + b : "") + String.format(Locale.US, "  %.2f", dist / 1000) + " ק״מ";
    }

    private void sample(int b) {
        try {
            JSONArray s = new JSONArray(); s.put(Math.round(eng.total));
            boolean fix = lastLoc != null && SystemClock.elapsedRealtime() - lastFixAt < 8000;
            s.put(fix ? Math.round(lastLoc.getLatitude() * 1e6) / 1e6 : JSONObject.NULL).put(fix ? Math.round(lastLoc.getLongitude() * 1e6) / 1e6 : JSONObject.NULL);
            s.put(b).put(Math.round(dist)).put(eng.cur().type.equals(Engine.RUN) ? 1 : 0);
            samples.put(s);
        } catch (Exception ignored) {}
    }

    private void syncSeg() { if (segStep != eng.cur()) { closeSeg(); segStep = eng.cur(); } }
    private void closeSeg() {
        if (segStep == null) return;
        double d = eng.total - segT;
        if (d >= 1) try {
            segs.put(new JSONObject().put("t", segStep.type).put("k", segStep.kind).put("s", Math.round(d)).put("d", Math.round(dist - segD)).put("hr", segHrN > 0 ? Math.round(segHrSum / segHrN) : 0));
        } catch (Exception ignored) {}
        segT = eng.total; segD = dist; segHrSum = 0; segHrN = 0;
    }

    private JSONObject result() {
        JSONObject o = new JSONObject();
        try {
            double runD = 0, walkD = 0;
            for (int i = 0; i < segs.length(); i++) { JSONObject s = segs.getJSONObject(i); if (s.getString("t").equals("run")) runD += s.getDouble("d"); else walkD += s.getDouble("d"); }
            if (segStep != null && !closed) { if (segStep.type.equals("run")) runD += dist - segD; else walkD += dist - segD; }
            o.put("id", id).put("start", startWall).put("meta", meta).put("total", Math.round(eng.total)).put("dist", Math.round(dist))
             .put("runSec", Math.round(eng.runSec)).put("walkSec", Math.round(eng.walkSec)).put("runDist", Math.round(runD)).put("planned", Math.round(eng.plannedRunSec))
             .put("hrAvg", hrN > 0 ? Math.round(hrSum / hrN) : 0).put("hrMax", hrMaxSeen).put("runHr", eng.hrRunN > 0 ? Math.round(eng.hrRunSum / eng.hrRunN) : 0)
             .put("recovery", eng.recoveryN > 0 ? Math.round((float) eng.recoverySum / eng.recoveryN) : 0)
             .put("early", eng.earlyWalks).put("slow", eng.slowCues).put("hard", eng.hardPresses).put("pain", eng.painPressed).put("ended", eng.endedEarly).put("bonus", eng.bonusDone)
             .put("kcal", Math.round(weight * (runD * 1.03 + walkD * 0.75) / 1000)).put("segs", segs).put("kms", kms).put("samples", samples);
        } catch (Exception ignored) {}
        return o;
    }

    synchronized String liveJson() {
        JSONObject o = new JSONObject();
        try {
            Engine.Step s = eng.cur(); double pace = 0;
            if (win.size() > 5) { double[] f = win.peekFirst(), l = win.peekLast(); double d = l[1] - f[1]; if (d > 12) pace = (l[0] - f[0]) / d * 1000; }
            o.put("on", true).put("id", id).put("type", s.type).put("kind", s.kind).put("left", Math.max(0, Math.ceil(eng.stepLen - eng.inStep))).put("len", eng.stepLen)
             .put("idx", eng.idx).put("ext", eng.extension).put("rep", eng.runCount).put("reps", eng.runTotal).put("total", Math.round(eng.total)).put("dist", Math.round(dist)).put("pace", Math.round(pace))
             .put("hr", hr.fresh()).put("hrStatus", hr.status).put("slowAt", eng.hrAt(0.77)).put("highAt", eng.hrAt(0.90)).put("goAt", eng.hrAt(0.62))
             .put("paused", eng.paused).put("bonus", eng.bonusOffer).put("acc", acc).put("fix", lastFixAt > 0 && SystemClock.elapsedRealtime() - lastFixAt < 10000).put("say", nar.lastText);
            JSONArray st = new JSONArray(); for (Engine.Step x : eng.steps) st.put(new JSONArray().put(x.type).put(x.sec)); o.put("steps", st);
            if (lastLoc != null) o.put("lat", lastLoc.getLatitude()).put("lon", lastLoc.getLongitude());
        } catch (Exception ignored) {}
        return o.toString();
    }

    /** נקודות המסלול מהדגימה from והלאה, למפה החיה */
    synchronized String pathJson(int from) {
        JSONArray a = new JSONArray();
        for (int i = Math.max(0, from); i < samples.length(); i++) a.put(samples.optJSONArray(i));
        return a.toString();
    }

    void action(String a) {
        h.post(() -> { synchronized (this) {
            if (closed) return;
            List<Engine.Cue> c;
            switch (a) {
                case "pause": c = eng.setPaused(true); break;
                case "resume": c = eng.setPaused(false); anchor = null; break;
                case "hard": c = eng.pressHard(); break;
                case "pain": c = eng.pressPain(); break;
                case "bonus": c = eng.pressBonus(); break;
                case "skip": c = eng.skip(); break;
                case "finish": eng.finished = true; if (!eng.cur().type.equals(Engine.COOL)) eng.endedEarly = true; c = new ArrayList<>(); c.add(new Engine.Cue("done", true)); break;
                case "discard": closed = true; current(this).delete(); end(); return;
                default: return;
            }
            syncSeg(); nar.say(c);
            if (eng.finished) finish();
        } });
    }
    void setVerbosity(int v) { eng.cfg.verbosity = v; }

    private void finish() {
        if (closed) return;
        closeSeg(); closed = true;
        Store.write(new File(runs(this), id + ".json"), result().toString());
        current(this).delete();
        end();
    }
    private void end() {
        try { lm.removeUpdates(this); } catch (Exception ignored) {}
        hr.stop();
        if (wl != null && wl.isHeld()) wl.release();
        live = null;
        stopForeground(true); stopSelf(); th.quitSafely();
    }

    // ---- GPS ----
    @Override public void onLocationChanged(Location l) {
        synchronized (this) {
            acc = l.getAccuracy();
            if (acc > 28) return;
            lastFixAt = SystemClock.elapsedRealtime(); gpsLostSaid = false; lastLoc = l;
            if (eng.paused) { anchor = null; return; }
            if (anchor == null) { anchor = l; return; }
            double d = anchor.distanceTo(l), s = Math.max(0.5, (l.getElapsedRealtimeNanos() - anchor.getElapsedRealtimeNanos()) / 1e9);
            if (d / s > 9.5) { if (s > 15) anchor = l; return; }     // קפיצת GPS
            if (d >= Math.max(3.5, acc * 0.3)) { dist += d; anchor = l; }
        }
    }
    @Override public void onProviderDisabled(String p) {}
    @Override public void onProviderEnabled(String p) {}
    @Override public void onStatusChanged(String p, int s, Bundle b) {}
}
