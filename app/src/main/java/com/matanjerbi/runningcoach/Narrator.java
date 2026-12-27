package com.matanjerbi.runningcoach;

import android.content.Context;
import android.content.res.AssetFileDescriptor;
import android.media.*;
import android.os.*;
import android.speech.tts.*;
import org.json.JSONObject;
import java.io.InputStream;
import java.util.*;

/** משמיע את המשפטים המוקלטים ומנמיך את המוזיקה בזמן הדיבור. אם הקלטה חסרה, קורא את המשפט המנוקד בקול של הטלפון. */
public class Narrator {
    private static Narrator inst;
    static synchronized Narrator get(Context c) { if (inst == null) inst = new Narrator(c.getApplicationContext()); return inst; }

    private final Context ctx; private final AudioManager am;
    private final Handler h = new Handler(Looper.getMainLooper());
    private final ArrayList<Engine.Cue> q = new ArrayList<>();
    private JSONObject texts = new JSONObject();
    private Engine.Cue now; private MediaPlayer mp; private TextToSpeech tts; private boolean ttsReady = false;
    private AudioFocusRequest focus; private boolean hasFocus = false;
    volatile boolean phoneVoice = false; volatile String lastText = "";
    private final AudioAttributes attrs = new AudioAttributes.Builder()
        .setUsage(AudioAttributes.USAGE_ASSISTANCE_NAVIGATION_GUIDANCE).setContentType(AudioAttributes.CONTENT_TYPE_SPEECH).build();

    private Narrator(Context c) {
        ctx = c; am = (AudioManager) c.getSystemService(Context.AUDIO_SERVICE);
        try (InputStream in = c.getAssets().open("voice/texts.json")) {
            java.io.ByteArrayOutputStream b = new java.io.ByteArrayOutputStream(); byte[] buf = new byte[8192]; int n;
            while ((n = in.read(buf)) > 0) b.write(buf, 0, n);
            texts = new JSONObject(b.toString("UTF-8"));
        } catch (Exception ignored) {}
        focus = new AudioFocusRequest.Builder(AudioManager.AUDIOFOCUS_GAIN_TRANSIENT_MAY_DUCK).setAudioAttributes(attrs).build();
        tts = new TextToSpeech(c, st -> {
            if (st != TextToSpeech.SUCCESS) return;
            int r = tts.setLanguage(new Locale("he", "IL"));
            ttsReady = r >= TextToSpeech.LANG_AVAILABLE;
            tts.setAudioAttributes(attrs);
            tts.setOnUtteranceProgressListener(new UtteranceProgressListener() {
                @Override public void onStart(String id) {}
                @Override public void onDone(String id) { h.post(Narrator.this::next); }
                @Override public void onError(String id) { h.post(Narrator.this::next); }
            });
        });
    }

    void say(List<Engine.Cue> cues) {
        if (cues.isEmpty()) return;
        h.post(() -> {
            boolean urgent = false;
            for (Engine.Cue c : cues) urgent |= c.urgent;
            if (urgent) {
                q.removeIf(c -> !c.urgent);
                if (now != null && !now.urgent) { stopPlayer(); now = null; }
            }
            q.addAll(cues);
            if (now == null) next();
        });
    }
    void silence() { h.post(() -> { q.clear(); stopPlayer(); now = null; release(); }); }

    private void next() {
        stopPlayer();
        if (q.isEmpty()) { now = null; h.postDelayed(() -> { if (now == null) release(); }, 350); return; }
        now = q.remove(0);
        lastText = texts.optString(now.key, "");
        if (!hasFocus) hasFocus = am.requestAudioFocus(focus) == AudioManager.AUDIOFOCUS_REQUEST_GRANTED;
        if (phoneVoice && ttsReady) { speakTts(); return; }
        try (AssetFileDescriptor fd = ctx.getAssets().openFd("voice/" + now.key + ".ogg")) {
            mp = new MediaPlayer();
            mp.setAudioAttributes(attrs);
            mp.setDataSource(fd.getFileDescriptor(), fd.getStartOffset(), fd.getLength());
            mp.setOnCompletionListener(m -> next());
            mp.setOnErrorListener((m, a, b) -> { next(); return true; });
            mp.prepare(); mp.start();
        } catch (Exception e) { stopPlayer(); if (ttsReady) speakTts(); else h.postDelayed(this::next, 50); }
    }
    private void speakTts() {
        if (lastText.isEmpty() || tts.speak(lastText, TextToSpeech.QUEUE_FLUSH, null, "u" + SystemClock.uptimeMillis()) != TextToSpeech.SUCCESS) h.postDelayed(this::next, 50);
    }
    private void stopPlayer() {
        if (mp != null) { try { mp.release(); } catch (Exception ignored) {} mp = null; }
        if (ttsReady && tts.isSpeaking()) tts.stop();
    }
    private void release() { if (hasFocus) { am.abandonAudioFocusRequest(focus); hasFocus = false; } }
}
