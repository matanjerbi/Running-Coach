import subprocess as sp, time, re, sys, xml.etree.ElementTree as E, os
os.makedirs("shots", exist_ok=True); PKG = "com.matanjerbi.runningcoach"
def adb(*a, **k): return sp.run(["adb", *a], capture_output=True, **k).stdout
def shot(n): open(f"shots/{n}.png", "wb").write(adb("exec-out", "screencap", "-p"))
def nodes():
    adb("shell", "uiautomator", "dump", "/sdcard/u.xml"); x = adb("exec-out", "cat", "/sdcard/u.xml").decode("utf-8", "ignore")
    try: return [(n.get("text") or n.get("content-desc") or "", list(map(int, re.findall(r"\d+", n.get("bounds"))))) for n in E.fromstring(x[x.index("<"):]).iter("node")]
    except Exception: return []
def tap(t, wait=25):
    for _ in range(wait // 3):
        for s, b in nodes():
            if t in s and b[3] > b[1]: adb("shell", "input", "tap", str((b[0]+b[2])//2), str((b[1]+b[3])//2)); time.sleep(2); return print("tap", t)
        time.sleep(1)
    print("NOT FOUND", t, [s for s, _ in nodes() if s][:40])
adb("logcat", "-c"); adb("install", "-g", "RunningCoach.apk"); adb("emu", "geo", "fix", "34.8338", "32.0840")
adb("shell", "am", "start", "-n", PKG + "/.MainActivity"); time.sleep(12); shot("1-open")
tap("פחות משתי"); tap("לתוכנית שלי"); shot("2-today"); tap("יוצאים לרוץ"); time.sleep(2); shot("3-pre"); tap("להתחיל בלי")
for i in range(14): adb("emu", "geo", "fix", str(34.8338 + i * .00004), "32.0840"); time.sleep(1.5)
shot("4-live"); tap("לשלב הבא"); time.sleep(3); shot("5-run")
adb("shell", "input", "keyevent", "26")
for i in range(40): adb("emu", "geo", "fix", str(34.8344 + i * .00004), "32.0840"); time.sleep(1.5)
adb("shell", "input", "keyevent", "26"); time.sleep(3); shot("6-after-screen-off")
tap("כואב לי"); tap("לסיים עכשיו"); time.sleep(4); shot("7-summary")
log = adb("logcat", "-d").decode("utf-8", "ignore"); open("shots/log.txt", "w").write(log)
print(adb("shell", "dumpsys", "audio").decode("utf-8", "ignore").count(PKG), "audio refs")
bad = [l for l in log.splitlines() if "FATAL EXCEPTION" in l or ("AndroidRuntime" in l and PKG in l) or ("chromium" in l and "Uncaught" in l)]
print("\n".join(bad) or "NO CRASH"); sys.exit(bool(bad))
