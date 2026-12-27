import subprocess as sp, time, re, sys, xml.etree.ElementTree as E, os
os.makedirs("shots", exist_ok=True); PKG = "com.matanjerbi.runningcoach"
missed = 0
def adb(*a, **k): return sp.run(["adb", *a], capture_output=True, **k).stdout
def shot(n):
    open(f"shots/{n}.png", "wb").write(adb("exec-out", "screencap", "-p"))
    print("SCREEN", n, "|", " / ".join(s.strip() for s, _ in nodes() if s.strip())[-520:], flush=True)
def nodes():
    adb("shell", "uiautomator", "dump", "/sdcard/u.xml"); x = adb("exec-out", "cat", "/sdcard/u.xml").decode("utf-8", "ignore")
    try: return [(n.get("text") or n.get("content-desc") or "", list(map(int, re.findall(r"\d+", n.get("bounds"))))) for n in E.fromstring(x[x.index("<"):]).iter("node")]
    except Exception: return []
def tap(t, wait=25):
    ex = t.startswith("="); t = t.lstrip("=")
    for _ in range(wait // 3):
        L = nodes()
        if ex: L = [x for x in L if x[0].strip() == t][::-1]
        for s, b in L:
            if s == "Wait": adb("shell", "input", "tap", str((b[0]+b[2])//2), str((b[1]+b[3])//2))
        for s, b in L:
            if t in s and b[3] > b[1]: adb("shell", "input", "tap", str((b[0]+b[2])//2), str((b[1]+b[3])//2)); time.sleep(2); return print("tap", t)
        time.sleep(1)
    global missed; missed = 1
    print("NOT FOUND", t, [s for s, _ in nodes() if s][:40])
adb("shell", "settings", "put", "global", "hide_error_dialogs", "1"); time.sleep(45); adb("logcat", "-c"); adb("install", "-g", "RunningCoach.apk"); adb("emu", "geo", "fix", "34.8338", "32.0840")
adb("shell", "am", "start", "-n", PKG + "/.MainActivity"); time.sleep(15); shot("1-open")
tap("פחות משתי"); tap("לתוכנית שלי"); shot("2-today"); tap("=ריצות"); tap("להכניס ריצות דמה"); time.sleep(2); shot("2a-demo"); tap("לולאה בפארק"); time.sleep(6); shot("2b-demo-run"); tap("תמונה לסטטוס"); time.sleep(12); shot("2c-card"); tap("=סגירה"); tap("=ריצות"); tap("למחוק את ריצות הדמה"); shot("2d-deleted"); tap("=היום"); tap("יוצאים לרוץ"); time.sleep(2); shot("3-pre"); tap("להתחיל בלי")
for i in range(14): adb("emu", "geo", "fix", str(34.8338 + i * .00004), "32.0840"); time.sleep(1.5)
shot("4-live"); tap("מפה"); time.sleep(4); shot("4b-map"); tap("שעון"); tap("לשלב הבא"); time.sleep(3); shot("5-run")
adb("shell", "input", "keyevent", "26")
for i in range(40): adb("emu", "geo", "fix", str(34.8344 + i * .00004), "32.0840"); time.sleep(1.5)
adb("shell", "input", "keyevent", "26"); time.sleep(3); shot("6-after-screen-off")
print("SERVICE", b"RunService" in adb("shell", "dumpsys", "activity", "services", PKG)); tap("כואב לי"); tap("לסיים עכשיו"); time.sleep(4); shot("7-summary"); tap("תמונה לסטטוס"); time.sleep(6); shot("8-share"); tap("לשמור בגלריה"); time.sleep(2); shot("9-saved"); print("SAVED", adb("shell", "ls -la /sdcard/Pictures/*/").decode("utf-8", "ignore")[-200:]); tap("לשתף"); time.sleep(4); shot("10-chooser")
log = adb("logcat", "-d").decode("utf-8", "ignore"); open("shots/log.txt", "w").write(log)
print("\n".join(l[:260] for l in log.splitlines() if ("RunService" in l or "MediaPlayer" in l or "chromium" in l or "HealthConnect" in l) and (" E " in l or " W " in l))[:3000])
print(adb("shell", "dumpsys", "audio").decode("utf-8", "ignore").count(PKG), "audio refs")
bad = [l for l in log.splitlines() if "FATAL EXCEPTION" in l or ("AndroidRuntime" in l and PKG in l) or ("chromium" in l and "Uncaught" in l)]
print("\n".join(bad) or "NO CRASH"); sys.exit(bool(bad) or missed)
