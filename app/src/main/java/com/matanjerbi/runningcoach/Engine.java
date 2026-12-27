package com.matanjerbi.runningcoach;

import java.util.ArrayList;
import java.util.List;

/**
 * מנוע ההחלטות של המאמן. Java טהור בלי תלות באנדרואיד, כדי שאפשר יהיה לבדוק אותו בסימולציה.
 * נקרא פעם בשנייה (tick) ומחזיר את רשימת המשפטים שצריך להשמיע.
 */
public class Engine {
    public static final String WARM = "warm", RUN = "run", WALK = "walk", COOL = "cool", DONE = "done";

    public static class Step {
        public final String type;   // warm / run / walk / cool
        public final String kind;   // easy / fast / hill / tempo / steady
        public final int sec;
        public Step(String type, String kind, int sec) { this.type = type; this.kind = kind; this.sec = sec; }
    }

    public static class Config {
        public int hrMax = 188, hrRest = 60;
        public int verbosity = 1;       // 0 רק מעברים, 1 רגיל, 2 הרבה
        public boolean allowBonus = true;
    }

    /** משפט להשמעה. urgent = קוטע טיפים שממתינים בתור */
    public static class Cue {
        public final String key; public final boolean urgent;
        Cue(String key, boolean urgent) { this.key = key; this.urgent = urgent; }
        @Override public String toString() { return key; }
    }

    static final int MAX_WALK_EXTENSION = 90, HR_STALE_SEC = 12, BONUS_WINDOW = 75;

    final List<Step> steps;
    final Config cfg;
    int idx = 0;
    double inStep = 0;            // שניות בתוך השלב
    double total = 0;
    boolean paused = false, finished = false;
    int stepLen;                  // אורך בפועל, כולל הארכת הליכה
    int extension = 0;
    int runCount = 0, runTotal = 0;
    double plannedRunSec = 0, runSec = 0, walkSec = 0;
    // דופק
    double hrSmooth = 0; boolean hrOk = false, hrEver = false, hrLostSaid = false;
    double overSlow = 0, overHigh = 0, lastSlowCue = -999, slowCount = 0, lastTalk = 0;
    int peakRunHr = 0; double walkStartHr = 0; int recoverySum = 0, recoveryN = 0;
    double hrRunSum = 0, hrRunN = 0;
    // תוצאות
    int earlyWalks = 0, slowCues = 0, hardPresses = 0; boolean painPressed = false, endedEarly = false, bonusDone = false;
    boolean bonusOffer = false;
    int nextKm = 1, tipIdx = 0; double lastKmTime = 0, lastKmRun = 0; int talkIdx = 0; boolean halfSaid = false;
    final int plannedTotal;

    public Engine(List<Step> s, Config c, int tipSeed) {
        steps = new ArrayList<>(s); cfg = c; tipIdx = tipSeed;
        int t = 0;
        for (Step x : steps) { t += x.sec; if (x.type.equals(RUN)) { runTotal++; plannedRunSec += x.sec; } }
        plannedTotal = t;
        stepLen = steps.get(0).sec;
    }

    int hrAt(double reserve) { return (int) Math.round(cfg.hrRest + reserve * (cfg.hrMax - cfg.hrRest)); }

    double slowLimit() {
        String k = cur().kind;
        if (k.equals("tempo")) return 0.90;
        if (k.equals("fast") || k.equals("hill")) return 9;   // קצר ומהיר: לא מעירים על דופק
        return 0.77;
    }
    double highLimit() {
        String k = cur().kind;
        return (k.equals("fast") || k.equals("hill") || k.equals("tempo")) ? 0.97 : 0.90;
    }

    public Step cur() { return steps.get(Math.min(idx, steps.size() - 1)); }

    public List<Cue> start() {
        List<Cue> out = new ArrayList<>();
        enter(out, false);
        return out;
    }

    /** dt שניות מאז הקריאה הקודמת, hr=0 אם אין, hrAge שניות מאז הדגימה האחרונה, dist מטרים מצטברים */
    public List<Cue> tick(double dt, int hr, double hrAge, double dist) {
        List<Cue> out = new ArrayList<>();
        if (paused || finished) return out;
        inStep += dt; total += dt;
        String type = cur().type;
        if (type.equals(RUN)) runSec += dt; else if (type.equals(WALK)) walkSec += dt;

        updateHr(dt, hr, hrAge, out);

        double left = stepLen - inStep;
        if (type.equals(RUN) && hrOk) runHrLogic(dt, out);
        if (idx < steps.size() && !cur().type.equals(type)) return out; // הדופק העביר אותנו להליכה

        if (bonusOffer && inStep > BONUS_WINDOW) bonusOffer = false;

        if (type.equals(WALK) && hrOk && left <= 11 && left + dt > 11 && hrSmooth > hrAt(0.62)) {
            if (extension < MAX_WALK_EXTENSION) {
                if (extension == 0) say(out, "hr.wait", true);
                extension += 30; stepLen += 30; left += 30;
            } else if (hrSmooth > hrAt(0.72)) {
                say(out, "hr.stop", true); endedEarly = true; gotoCool(out, false);
                return out;
            }
        }

        // הכנה למעבר
        if (left <= 10 && left + dt > 10 && stepLen >= 30) {
            Step next = idx + 1 < steps.size() ? steps.get(idx + 1) : null;
            if (next == null) say(out, "soon.end", true);
            else if (next.type.equals(RUN)) say(out, extension > 0 ? "hr.ready" : "soon.run", true);
            else if (type.equals(RUN) && next.type.equals(WALK)) say(out, "soon.walk", true);
        }
        if (left <= 0) { advance(out); return out; }

        progressTalk(dt, dist, left, type, out);
        return out;
    }

    void updateHr(double dt, int hr, double age, List<Cue> out) {
        boolean ok = hr > 30 && age <= HR_STALE_SEC;
        if (ok) {
            if (!hrEver || !hrOk) hrSmooth = hr;
            else hrSmooth += (hr - hrSmooth) * Math.min(1, dt / 5.0);
            if (hrLostSaid) { say(out, "hr.back", false); hrLostSaid = false; }
            hrEver = true;
        } else if (hrEver && !hrLostSaid && age > 30) { say(out, "hr.lost", false); hrLostSaid = true; }
        hrOk = ok;
        if (!ok) { overSlow = 0; overHigh = 0; return; }
        String t = cur().type;
        if (t.equals(RUN)) {
            if (hrSmooth > peakRunHr) peakRunHr = (int) hrSmooth;
            if (inStep > 60 || stepLen <= 60 && inStep > 30) { hrRunSum += hr * dt; hrRunN += dt; }
        } else if (t.equals(WALK) && inStep >= 60 && inStep - dt < 60 && walkStartHr > 0) {
            recoverySum += (int) (walkStartHr - hrSmooth); recoveryN++;
        }
    }

    void runHrLogic(double dt, List<Cue> out) {
        if (hrSmooth >= hrAt(highLimit())) overHigh += dt; else overHigh = Math.max(0, overHigh - 2 * dt);
        if (hrSmooth >= hrAt(slowLimit())) overSlow += dt; else overSlow = Math.max(0, overSlow - dt);
        if (overHigh >= 15 && inStep > 20) {
            earlyWalks++; overHigh = 0; overSlow = 0;
            if (earlyWalks < 3) say(out, "hr.high", true);
            if (earlyWalks >= 3) { endedEarly = true; say(out, "hard.end", true); gotoCool(out, false); }
            else toWalk(out);
        } else if (overSlow >= 12 && inStep > 25 && stepLen - inStep > 15 && total - lastSlowCue > 50) {
            say(out, slowCount % 2 == 0 ? "hr.slow" : "hr.slow2", true);
            slowCount++; slowCues++; lastSlowCue = total; overSlow = 0; lastTalk = total;
        }
    }

    void progressTalk(double dt, double dist, double left, String type, List<Cue> out) {
        if (dist >= nextKm * 1000.0) {
            int km = nextKm; nextKm = (int) (dist / 1000) + 1;
            if (km <= 21) say(out, "km." + km, false);
            if (cfg.verbosity > 0) {
                int pace = (int) (Math.round((total - lastKmTime) / 10.0) * 10);
                if (pace >= 210 && pace < 900 && runSec - lastKmRun > 0.85 * (total - lastKmTime)) say(out, "pace." + pace, false);
            }
            lastKmTime = total; lastKmRun = runSec; lastTalk = total;
        }
        if (!halfSaid && cfg.verbosity > 0 && total >= plannedTotal / 2.0 && left > 20 && inStep > 10) {
            halfSaid = true; say(out, "half", false); lastTalk = total;
        }
        if (type.equals(RUN) && stepLen >= 480) {
            for (int m : new int[]{20, 10, 5, 1})
                if (stepLen >= m * 60 * 1.8 && left <= m * 60 && left + dt > m * 60) { say(out, "left." + m, false); lastTalk = total; }
        }
        if (type.equals(RUN) && cfg.verbosity > 0) {
            double every = cfg.verbosity == 2 ? 75 : 170;
            if (inStep > 25 && left > 20 && total - lastTalk > every) {
                lastTalk = total;
                if (hrOk && talkIdx++ % 2 == 1) {
                    int r = (int) (Math.round(hrSmooth / 5.0) * 5);
                    if (r >= 80 && r <= 205) say(out, "hr." + r, false);
                    if (hrSmooth < hrAt(slowLimit() > 1 ? 0.9 : slowLimit() - 0.03)) say(out, "hr.good", false);
                } else say(out, "tip." + (tipIdx++ % 8), false);
            }
        }
    }

    void advance(List<Cue> out) {
        idx++;
        if (idx >= steps.size()) { idx = steps.size() - 1; finished = true; say(out, "done", true); return; }
        enter(out, false);
    }

    void enter(List<Cue> out, boolean quiet) {
        Step s = cur();
        inStep = 0; stepLen = s.sec; extension = 0; overSlow = 0; overHigh = 0; lastTalk = total;
        bonusOffer = false;
        switch (s.type) {
            case WARM: say(out, "warm.start", true); break;
            case RUN:
                runCount++;
                if (quiet) break;
                if (s.kind.equals("fast")) say(out, "fast.go", true);
                else if (s.kind.equals("hill")) say(out, "hill.go", true);
                else if (s.kind.equals("tempo")) { say(out, "tempo.go", true); say(out, "dur." + s.sec, true); }
                else if (idx > 0 && steps.get(idx - 1).type.equals(RUN)) say(out, "easy.go", true);
                else {
                    if (runCount == runTotal && runTotal > 2) say(out, "run.last", true);
                    else say(out, runCount % 2 == 1 ? "run.go" : "run.go2", true);
                    if (cfg.verbosity > 0 && runCount > 1 && runCount < runTotal && runCount <= 12) say(out, "rep." + runCount, true);
                    say(out, "dur." + s.sec, true);
                }
                break;
            case WALK:
                walkStartHr = hrOk ? hrSmooth : 0;
                if (!quiet) { say(out, idx % 4 == 2 ? "walk.go" : "walk.go2", true); say(out, "dur." + s.sec, true); }
                break;
            case COOL:
                if (!quiet) say(out, "cool.start", true);
                if (canOfferBonus()) { bonusOffer = true; say(out, "bonus.ask", false); }
                break;
        }
    }

    boolean canOfferBonus() {
        if (!cfg.allowBonus || bonusDone || endedEarly || painPressed || hardPresses > 0 || earlyWalks > 0 || slowCues > 1) return false;
        if (runTotal < 3 || !steps.get(idx - 1).type.equals(RUN)) return false;
        return hrOk && hrRunN > 0 && hrRunSum / hrRunN < hrAt(0.74);
    }

    /** מעבר מיידי להליכה מתוך ריצה. אם השלב הבא הוא לא הליכה, נוסיף הליכה */
    void toWalk(List<Cue> out) {
        if (idx + 1 < steps.size() && steps.get(idx + 1).type.equals(RUN)) steps.add(idx + 1, new Step(WALK, "easy", 120));
        idx++;
        double startHr = hrOk ? hrSmooth : 0;
        enter(out, !cur().type.equals(COOL));
        walkStartHr = startHr;
    }

    void gotoCool(List<Cue> out, boolean announce) {
        int c = steps.size() - 1;
        while (c > idx && !steps.get(c).type.equals(COOL)) c--;
        if (c <= idx) { if (cur().type.equals(COOL)) return; steps.add(new Step(COOL, "easy", 300)); c = steps.size() - 1; }
        idx = c;
        enter(out, !announce);
        bonusOffer = false;
    }

    // ---- כפתורים ----
    public List<Cue> pressHard() {
        List<Cue> out = new ArrayList<>();
        if (finished || cur().type.equals(COOL)) return out;
        hardPresses++;
        if (cur().type.equals(RUN) && hardPresses < 3) { say(out, "hard", true); toWalk(out); }
        else { say(out, "hard.end", true); endedEarly = true; gotoCool(out, false); }
        return out;
    }
    public List<Cue> pressPain() {
        List<Cue> out = new ArrayList<>();
        if (finished) return out;
        painPressed = true; endedEarly = true; say(out, "pain", true); gotoCool(out, false);
        return out;
    }
    public List<Cue> pressBonus() {
        List<Cue> out = new ArrayList<>();
        if (!bonusOffer) return out;
        Step lastRun = null;
        for (int i = 0; i < idx; i++) if (steps.get(i).type.equals(RUN)) lastRun = steps.get(i);
        bonusOffer = false; bonusDone = true;
        steps.add(idx, new Step(WALK, "easy", 90));
        steps.add(idx + 1, new Step(RUN, "easy", lastRun == null ? 60 : Math.min(300, lastRun.sec)));
        runTotal++;
        enter(out, false);
        return out;
    }
    public List<Cue> skip() {
        List<Cue> out = new ArrayList<>();
        if (!finished) advance(out);
        return out;
    }
    public List<Cue> setPaused(boolean p) {
        List<Cue> out = new ArrayList<>();
        if (p != paused && !finished) { paused = p; say(out, p ? "pause" : "resume", true); }
        return out;
    }

    static void say(List<Cue> out, String k, boolean urgent) { out.add(new Cue(k, urgent)); }
}
