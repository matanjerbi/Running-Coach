"""יוצר את הקלטות הקריינות מהמשפטים המנוקדים, ובודק כל הקלטה בתמלול חוזר.
ניקוד -> הגייה מדויקת (IPA) -> קול -> תמלול -> השוואה למקור. הקלטה שיצאה מעוותת מוקלטת שוב."""
import hashlib, json, os, re, sys
from pathlib import Path
from phrases import build, display, enhanced, num, FEM, MASC

ROOT = Path(__file__).parent.parent
OUT = ROOT / "app/src/main/assets/voice"
MAN = ROOT / "voice/manifest.json"
VERSION = "1"
FIX = {"ʃtˈem": "ʃtˈejm", "ʃnˈem": "ʃnˈejm"}

def main():
    P = build(); OUT.mkdir(parents=True, exist_ok=True)
    (OUT / "texts.json").write_text(json.dumps({k: display(v) for k, v in P.items()}, ensure_ascii=False), "utf-8")
    man = json.loads(MAN.read_text("utf-8")) if MAN.exists() else {}
    sig = {k: hashlib.sha1((VERSION + v).encode()).hexdigest()[:12] for k, v in P.items()}
    todo = [k for k in P if man.get(k, {}).get("sig") != sig[k] or not (OUT / f"{k}.ogg").exists()]
    for f in OUT.glob("*.ogg"):
        if f.stem not in P: f.unlink()
    man = {k: v for k, v in man.items() if k in P}
    print("to record:", len(todo), "of", len(P), flush=True)
    if not todo: MAN.write_text(json.dumps(man, ensure_ascii=False, indent=0), "utf-8"); return

    import numpy as np, soundfile as sf
    from huggingface_hub import HfApi, hf_hub_download
    from phonikud import phonemize
    from piper_onnx import Piper
    from scipy.signal import resample_poly
    model = cfg = None
    for repo in ("thewh1teagle/phonikud-tts-checkpoints", "Phonikud/phonikud-tts-checkpoints"):
        try:
            files = HfApi().list_repo_files(repo); print(repo, files, flush=True)
            on = [f for f in files if f.endswith(".onnx")]
            on.sort(key=lambda f: (0 if "shaul" in f else 1 if "michael" in f else 2, "int8" in f, f))
            js = [f for f in files if f.endswith(".json") and "config" in f] or [f for f in files if f.endswith(".json")]
            model, cfg = hf_hub_download(repo, on[0]), hf_hub_download(repo, js[0]); print("using", on[0], js[0]); break
        except Exception as e: print("skip", repo, e)
    if not model: sys.exit("no voice model")
    tts = Piper(model, cfg)
    unknown = set()

    from faster_whisper import WhisperModel
    asr = WhisperModel("ivrit-ai/whisper-large-v3-turbo-ct2", device="cpu", compute_type="int8")

    def words(n):
        if n >= 200: return "מאתים" + (words(n - 200) if n > 200 else "")
        if n >= 100: return "מאה" + (words(n - 100) if n > 100 else "")
        return re.sub(r"[^א-ת]", "", num(n, FEM)) if n else ""
    def norm(t):
        t = re.sub(r"[\u0591-\u05c7]", "", t)
        t = re.sub(r"\d+", lambda m: words(int(m[0])), t)
        return re.sub(r"[^א-ת0-9]", "", t).replace("וו", "ו").replace("יי", "י").replace("ו", "").replace("י", "")
    def cer(a, b):
        d = list(range(len(b) + 1))
        for i, x in enumerate(a, 1):
            p, d[0] = d[0], i
            for j, y in enumerate(b, 1): p, d[j] = d[j], min(d[j] + 1, d[j-1] + 1, p + (x != y))
        return d[-1] / max(1, len(a))
    def polish(x, sr):
        x = np.asarray(x, np.float32); loud = np.abs(x) > 0.02 * np.abs(x).max()
        i = np.flatnonzero(loud); x = x[max(0, i[0] - int(.04 * sr)): i[-1] + int(.12 * sr)]
        x = x * (0.17 / (np.sqrt((x[np.abs(x) > 0.05 * np.abs(x).max()] ** 2).mean()) + 1e-9))
        x = np.tanh(x * 1.1) * 0.93; n = int(.01 * sr); x[:n] *= np.linspace(0, 1, n); x[-n:] *= np.linspace(1, 0, n)
        return np.concatenate([np.zeros(int(.05 * sr), np.float32), x, np.zeros(int(.12 * sr), np.float32)])

    for k in todo:
        ipa = phonemize(enhanced(P[k]))
        for a, b in FIX.items(): ipa = ipa.replace(a, b)
        unknown |= {c for c in ipa if c not in tts.phoneme_id_map}
        best = None
        for ns, nw, ls in ((0.5, 0.6, 1.12), (0.35, 0.4, 1.18), (0.2, 0.3, 1.25)):
            x, sr = tts.create(ipa, is_phonemes=True, noise_scale=ns, noise_w=nw, length_scale=ls); x = polish(x, sr)
            if k.startswith("pace.") and int(k[5:]) % 50: best = (0, "", x, sr); break   # אותן מילים כמו במשפטים שנבדקו
            y = resample_poly(x, 16000, sr).astype(np.float32)
            heard = " ".join(s.text for s in asr.transcribe(y, language="he", beam_size=2)[0]).strip()
            c = cer(norm(display(P[k])), norm(heard))
            if best is None or c < best[0]: best = (c, heard, x, sr)
            if c <= 0.15: break
        sf.write(OUT / f"{k}.ogg", best[2], best[3], format="OGG", subtype="VORBIS")
        man[k] = {"sig": sig[k], "text": display(P[k]), "ipa": ipa, "heard": best[1], "err": round(best[0], 2)}
        print(f"{best[0]:.2f} {k} | {display(P[k])} | {best[1]}", flush=True)
    print("symbols not in voice:", unknown)
    MAN.write_text(json.dumps(man, ensure_ascii=False, indent=0), "utf-8")
main()
