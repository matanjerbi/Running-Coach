/* רק לבדיקה בדפדפן. בטלפון קיים Native אמיתי והקובץ הזה לא עושה כלום */
if (!window.Native) (function () {
  const S = {}, t0 = Date.now(); let L = null, hrOn = false; window.__speed = +(new URLSearchParams(location.search).get('speed') || 1);
  const sim = () => {
    if (!L) return; const c = L.cfg; let left = (Date.now() - L.t) / 1000 * window.__speed, i = 0, dist = 0;
    while (i < c.steps.length && left >= c.steps[i].s) { left -= c.steps[i].s; dist += c.steps[i].s * (c.steps[i].t === 'run' ? 2.4 : 1.6); i++; }
    if (i >= c.steps.length || L.fin) { fin(dist); return null; }
    const s = c.steps[i]; dist += left * (s.t === 'run' ? 2.4 : 1.6);
    return { on: true, id: L.id, type: s.t, kind: s.k, left: Math.ceil(s.s - left), len: s.s, idx: i, rep: c.steps.slice(0, i + 1).filter(x => x.t === 'run').length, reps: c.steps.filter(x => x.t === 'run').length, dist: Math.round(dist), pace: s.t === 'run' ? 425 : 640, total: 400, hr: s.t === 'run' ? 148 : 118, hrStatus: 'on', slowAt: 159, highAt: 175, goAt: 139, fix: true, paused: L.paused, bonus: s.t === 'cool', say: s.t === 'run' ? 'רָצִים. לְאַט וּבְנוֹחוּת.' : 'עוֹבְרִים לַהֲלִיכָה. תֵּן לַדּוֹפֶק לָרֶדֶת.', steps: c.steps.map(x => [x.t, x.s]) };
  };
  const fin = () => {
    const c = L.cfg, sm = [], sg = [], T = c.steps.reduce((a, x) => a + x.s, 0); let t = 0, d = 0, h = 80;
    for (const x of c.steps) { const d0 = d; for (let k = 0; k < x.s; k += 3) { t += 3; d += 3 * (x.t === 'run' ? 2.4 : 1.6); h += ((x.t === 'run' ? 156 : 112) - h) * .07; const a = t / T * 6.28; sm.push([t, 32.0853 + .004 * Math.sin(a) + .0006 * Math.sin(5 * a), 34.7818 + .005 * Math.cos(a), Math.round(h), Math.round(d), x.t === 'run' ? 1 : 0]); } sg.push({ t: x.t, k: x.k, s: x.s, d: Math.round(d - d0), hr: x.t === 'run' ? 150 : 115 }); }
    const R = c.steps.filter(x => x.t === 'run').reduce((a, x) => a + x.s, 0);
    S['r' + L.id] = JSON.stringify({ id: L.id, start: +L.id, meta: c.meta, total: T, dist: Math.round(d), runSec: R, planned: R, runDist: R * 2.4, walkSec: T - R, hrAvg: 132, hrMax: 161, runHr: 150, recovery: 31, early: 0, slow: 1, hard: 0, pain: false, ended: false, kcal: 262, segs: sg, kms: [561, 548, 552], samples: sm }); L = null;
  };
  window.Native = { insets: () => '[0,0]', version: () => 'בדיקה', loadState: () => localStorage.rc || '', saveState: s => localStorage.rc = s, loadRun: i => S['r' + i] || '', deleteRun: i => delete S['r' + i], runIds: () => JSON.stringify(Object.keys(S).map(k => k.slice(1))), perms: () => '{"loc":true,"ble":true,"gps":true,"hc":true}', requestPerms() { onPerms() }, openSettings() { }, openGps() { }, healthRequest() { onHealthPerm(true) }, healthRead() { setTimeout(() => onHealth({ sleepMin: 402, rest: 57, steps: 6120, lows: [58, 57, 59, 57, 58].map(v => ({ v })) }), 100) },
    start(c) { L = { cfg: JSON.parse(c), t: Date.now(), id: String(Date.now()) }; return '' }, live: () => JSON.stringify(sim() || { on: false }), path: f => JSON.stringify(L ? Array.from({ length: 70 }, (_, i) => [i * 3, 32.0853 + .0009 * Math.sin(i / 11), 34.7818 + .0011 * Math.cos(i / 11), 140, i * 7, i % 30 > 12 ? 1 : 0]).slice(f) : []), saveRun(i, s) { S['r' + i] = s }, startError: () => '', action(a) { if (a === 'finish') L.fin = 1; if (a === 'pause') L.paused = true; if (a === 'resume') L.paused = false; if (a === 'discard') L = null },
    hrStart() { hrOn = true }, hrStop() { }, hr: () => JSON.stringify({ status: Date.now() - t0 > 1500 ? 'on' : 'scan', name: 'vívosmart 5', bpm: 74, found: [{ addr: 'A', name: 'vívosmart 5' }] }), hrChoose() { }, hrForget() { }, say() { }, voice() { }, musicOn: () => false, media() { }, openMusic() { }, place(i, a, b) { setTimeout(() => onPlace(i, 'תל אביב'), 50) }, image(b, h) { window.__img = b }, runScreen() { }, bars() { }, vibrate() { } };
})();
