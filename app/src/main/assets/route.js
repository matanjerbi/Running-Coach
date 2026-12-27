/* ניתוח מסלול: סיבובים, הלוך ושוב, נקודת הסיבוב. בלי DOM, נבדק ב-node */
(function (g) {
  const STEP = 10, NEAR = 24, MIN = 120;
  /** samples: [t, lat, lon, hr, dist, run]. מחזיר {kind:'laps'|'back'|'loop'|'line', laps, lapLen, splits, turn} */
  function analyze(samples) {
    const s = samples.filter(x => x[1] != null); if (s.length < 8) return { kind: 'line' };
    const k = 111320, c = Math.cos(s[0][1] * Math.PI / 180) * k, raw = s.map(x => [(x[2] - s[0][2]) * c, (x[1] - s[0][1]) * k, x[0]]);
    // החלקה קלה ואז נקודה כל 10 מטרים, כדי שקצב ורעש GPS לא ישפיעו
    const sm = raw.map((p, i) => { let x = 0, y = 0, n = 0; for (let j = Math.max(0, i - 2); j <= Math.min(raw.length - 1, i + 2); j++) { x += raw[j][0]; y += raw[j][1]; n++; } return [x / n, y / n, p[2]]; });
    const P = [sm[0]]; let last = sm[0];
    for (const q of sm) { let d = Math.hypot(q[0] - last[0], q[1] - last[1]); while (d >= STEP) { const f = STEP / d; last = [last[0] + (q[0] - last[0]) * f, last[1] + (q[1] - last[1]) * f, last[2] + (q[2] - last[2]) * f]; P.push(last); d = Math.hypot(q[0] - last[0], q[1] - last[1]); } }
    const n = P.length; if (n * STEP < 200) return { kind: 'line' };
    const H = P.map((_, i) => { const a = P[Math.max(0, i - 2)], b = P[Math.min(n - 1, i + 2)], d = Math.hypot(b[0] - a[0], b[1] - a[1]) || 1; return [(b[0] - a[0]) / d, (b[1] - a[1]) / d]; });
    const D = (i, j) => Math.hypot(P[i][0] - P[j][0], P[i][1] - P[j][1]), dot = (i, j) => H[i][0] * H[j][0] + H[i][1] * H[j][1], gap = MIN / STEP;
    // לכל נקודה: הפעם הבאה שעברנו כאן באותו כיוון
    const lag = []; for (let i = 0; i < n; i++) for (let j = i + gap; j < n; j++) if (D(i, j) < NEAR && dot(i, j) > .6) { let b = j; for (let q = j; q < Math.min(n, j + 6); q++) if (D(i, q) < D(i, b)) b = q; lag.push([i, b - i]); break; }
    if (lag.length) {
      const L = lag.map(x => x[1]).sort((a, b) => a - b)[lag.length >> 1], ok = lag.filter(x => Math.abs(x[1] - L) <= Math.max(4, L * .12));
      if (ok.length >= Math.max(5, L * .3)) {
        const a = ok[0][0], marks = [a]; let cur = a;
        for (;;) { let b = -1; for (let j = cur + Math.round(L * .8); j <= Math.min(n - 1, cur + Math.round(L * 1.2)); j++) if (D(a, j) < NEAR * 1.3 && dot(a, j) > .3 && (b < 0 || D(a, j) < D(a, b))) b = j; if (b < 0) break; marks.push(b); cur = b; }
        // סיבוב אחרון שנעצר ממש לפני קו הסיום
        if (n - 1 - cur >= L * .9 && D(a, n - 1) < 45) { marks.push(n - 1); cur = n - 1; }
        if (marks.length > 1) return { kind: 'laps', laps: marks.length - 1, lapLen: Math.round((marks[marks.length - 1] - a) / (marks.length - 1) * STEP), extra: Math.round((n - 1 - cur) * STEP), splits: marks.slice(1).map((m, i) => Math.round(P[m][2] - P[marks[i]][2])) };
      }
    }
    // הלוך ושוב: רוב הדרך חזרה באותו רחוב בכיוון ההפוך
    let far = 0; for (let i = 1; i < n; i++) if (D(0, i) > D(0, far)) far = i;
    if (far > 8 && far < n - 8) { let m = 0, t = 0; for (let j = far + 5; j < n; j++) { t++; for (let i = 0; i < far; i++) if (D(i, j) < NEAR && dot(i, j) < -.5) { m++; break; } } if (t && m / t > .65) return { kind: 'back', turnT: Math.round(P[far][2]), back: (n - 1 - far) * STEP, out: far * STEP }; }
    if (D(0, n - 1) < 45) return { kind: 'loop', laps: 1, lapLen: (n - 1) * STEP };
    return { kind: 'line' };
  }
  g.Route = { analyze }; if (typeof module !== 'undefined') module.exports = g.Route;
})(typeof window !== 'undefined' ? window : globalThis);
