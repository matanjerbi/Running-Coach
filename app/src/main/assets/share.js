'use strict';
/* תמונת סיכום לסטטוס, 1080×1920 */
(function () {
  const W = 1080, H = 1920, C = { run: '#C93A22', ink: '#15202B', walk: '#1F5FA8' };
  const X = lon => (lon + 180) / 360, Y = lat => { const s = Math.sin(lat * Math.PI / 180); return .5 - Math.log((1 + s) / (1 - s)) / (4 * Math.PI); };
  let st = null;
  const img = src => new Promise((ok, no) => { const i = new Image(); i.crossOrigin = 'anonymous'; const t = setTimeout(no, 9000); i.onload = () => { clearTimeout(t); ok(i); }; i.onerror = () => { clearTimeout(t); no(); }; i.src = src; });

  /** מסתיר את סביבת ההתחלה והסיום, כדי לא לחשוף איפה גרים */
  const hideR = d => Math.round(Math.max(60, Math.min(200, d * .1)) / 10) * 10;
  function trim(p, rad) {
    const far = (a, b) => Math.hypot((a[1] - b[1]) * 111320, (a[2] - b[2]) * 111320 * Math.cos(a[1] * Math.PI / 180)) > rad, F = p[0], E = p[p.length - 1];
    const parts = []; let cur = []; for (const s of p) { if (far(s, F) && far(s, E)) cur.push(s); else if (cur.length) { parts.push(cur); cur = []; } } if (cur.length) parts.push(cur);
    return parts.filter(x => x.length > 2);
  }
  /** מהירות מוחלקת לכל נקודה, מנורמלת ל-0..1. null אם הקצב כמעט אחיד */
  function speeds(p) {
    const v = p.map((_, i) => { const a = p[Math.max(0, i - 4)], b = p[Math.min(p.length - 1, i + 4)]; return (b[4] - a[4]) / Math.max(1, b[0] - a[0]); }), o = [...v].sort((x, y) => x - y), lo = o[Math.floor(o.length * .08)], hi = o[Math.floor(o.length * .92)];
    return hi - lo < .35 ? null : new Map(p.map((s, i) => [s, Math.max(0, Math.min(1, (v[i] - lo) / (hi - lo)))]));
  }
  const RAMP = [[37, 99, 235], [16, 170, 110], [255, 170, 30], [240, 62, 30]];
  const ramp = t => { const k = Math.min(2.999, t * 3), i = Math.floor(k), f = k - i; return `rgb(${RAMP[i].map((c, j) => Math.round(c + (RAMP[i + 1][j] - c) * f)).join()})`; };
  function text(g, t, x, y, size, o = {}) { g.font = `${o.w || 700} ${size}px ${o.f || 'Karantina'}`; g.fillStyle = o.c || C.ink; g.textAlign = o.a || 'right'; g.direction = o.d || 'rtl'; g.textBaseline = 'alphabetic'; g.fillText(t, x, y); return g.measureText(t).width; }
  const rr = (g, x, y, w, h, r) => { g.beginPath(); g.roundRect(x, y, w, h, r); };

  /** מפה עם המסלול בתוך מלבן rc. box = האזור שהמסלול צריך להיכנס אליו */
  async function mapInto(g, rc, box, parts, o) {
    const all = parts.flat(); g.save(); rr(g, rc.x, rc.y, rc.w, rc.h, rc.r || 0); g.clip(); g.fillStyle = o.night ? '#1B2733' : '#E9EDE6'; g.fillRect(rc.x, rc.y, rc.w, rc.h);
    const xs = all.map(s => X(s[2])), ys = all.map(s => Y(s[1])), a = Math.min(...xs), b = Math.max(...xs), c = Math.min(...ys), d = Math.max(...ys);
    const sc = Math.min(box.w / Math.max(b - a, 5e-6), box.h / Math.max(d - c, 5e-6)), ox = box.x + box.w / 2 - (a + b) / 2 * sc, oy = box.y + box.h / 2 - (c + d) / 2 * sc;
    const z = Math.max(3, Math.min(19, Math.round(Math.log2(sc / 256) - .95))), n = 2 ** z, ts = sc / n, jobs = [];
    for (let tx = Math.floor((rc.x - ox) / ts); tx * ts + ox < rc.x + rc.w; tx++) for (let ty = Math.floor((rc.y - oy) / ts); ty * ts + oy < rc.y + rc.h; ty++) { const u = `https://tile.openstreetmap.org/${z}/${tx}/${ty}.png`; jobs.push((st.tiles[u] = st.tiles[u] || img(u)).then(i => [i, tx, ty], () => { delete st.tiles[u]; return null; })); }
    const T = (await Promise.all(jobs)).filter(Boolean); st.mapFail = !T.length;
    g.imageSmoothingQuality = 'high'; g.filter = o.night ? 'invert(1) hue-rotate(180deg) brightness(1.35) contrast(.85) saturate(.7)' : 'saturate(1.25) contrast(1.04)';
    for (const [i, tx, ty] of T) { const x0 = Math.floor(tx * ts + ox), y0 = Math.floor(ty * ts + oy); g.drawImage(i, x0, y0, Math.floor((tx + 1) * ts + ox) - x0, Math.floor((ty + 1) * ts + oy) - y0); }
    g.filter = 'none';
    if (o.night) { g.fillStyle = 'rgba(24,64,120,.26)'; g.fillRect(rc.x, rc.y, rc.w, rc.h); }
    const at = s => [X(s[2]) * sc + ox, Y(s[1]) * sc + oy], k = o.k || 1; g.lineJoin = g.lineCap = 'round';
    const path = p => { g.beginPath(); p.forEach((s, i) => { const q = at(s); i ? g.lineTo(...q) : g.moveTo(...q); }); };
    g.save(); g.shadowColor = 'rgba(10,20,30,.45)'; g.shadowBlur = 22 * k; g.shadowOffsetY = 6 * k; for (const p of parts) { path(p); g.lineWidth = 32 * k; g.strokeStyle = '#fff'; g.stroke(); } g.restore();
    const sp = st.speed; for (const p of parts) for (let i = 1; i < p.length; i++) { const A = at(p[i - 1]), B = at(p[i]); g.beginPath(); g.moveTo(...A); g.lineTo(...B); g.lineWidth = 19 * k; g.strokeStyle = sp ? ramp(sp.get(p[i])) : '#F03E1E'; g.stroke(); }
    const badge = (s, fill, fn, rad = 36) => { const [x, y] = at(s); g.save(); g.shadowColor = 'rgba(10,20,30,.4)'; g.shadowBlur = 14 * k; g.beginPath(); g.arc(x, y, rad * k, 0, 7); g.fillStyle = '#fff'; g.fill(); g.restore(); g.beginPath(); g.arc(x, y, (rad - 7) * k, 0, 7); g.fillStyle = fill; g.fill(); g.save(); g.translate(x, y); g.scale(k, k); fn(); g.restore(); };
    if (o.km) { let nx = 1; for (const s of all) if (s[4] >= nx * 1000) { const m = Math.floor(s[4] / 1000); nx = m + 1; if (m <= 21) badge(s, C.ink, () => text(g, String(m), 0, 12, 36, { a: 'center', c: '#fff' }), 30); } }
    if (!st.hide) {
      badge(all[all.length - 1], C.ink, () => { g.fillStyle = '#fff'; for (let i = 0; i < 3; i++) for (let j = 0; j < 3; j++) if ((i + j) % 2 === 0) g.fillRect(-15 + i * 10, -15 + j * 10, 10, 10); });
      const E = at(all[all.length - 1]), F = at(all[0]); if (Math.hypot(E[0] - F[0], E[1] - F[1]) > 50 * k) badge(all[0], '#10AA6E', () => { g.fillStyle = '#fff'; g.beginPath(); g.moveTo(-9, -14); g.lineTo(15, 0); g.lineTo(-9, 14); g.fill(); });
    }
    g.restore();
  }

  async function draw(cv) {
    const me = ++st.seq, g = document.createElement('canvas').getContext('2d'); g.canvas.width = W; g.canvas.height = H;
    const r = st.run, style = st.style, night = style === 'night', gps = st.pts.length > 5, parts = gps ? (st.hide ? trim(st.pts, hideR(r.dist)) : [st.pts]) : [], has = parts.length > 0;
    await Promise.all(['700 100px Karantina', '600 40px Assistant', '700 40px Assistant'].map(f => document.fonts.load(f, 'אב12'))); st.mapFail = false;
    g.fillStyle = C.ink; g.fillRect(0, 0, W, H);
    if (style === 'photo' && st.photo) {
      const i = st.photo, k = Math.max(W / i.width, H / i.height); g.drawImage(i, (W - i.width * k) / 2, (H - i.height * k) / 2, i.width * k, i.height * k);
      if (has) { const x = Math.max(30, Math.min(W - 490, 60 + st.dx)), y = Math.max(30, Math.min(720, 690 + st.dy)); g.save(); g.shadowColor = 'rgba(0,0,0,.45)'; g.shadowBlur = 40; rr(g, x - 10, y - 10, 480, 480, 54); g.fillStyle = '#fff'; g.fill(); g.restore(); await mapInto(g, { x, y, w: 460, h: 460, r: 44 }, { x: x + 65, y: y + 65, w: 330, h: 330 }, parts, { k: .62 }); }
    } else if (has) await mapInto(g, { x: 0, y: 0, w: W, h: H }, { x: 150, y: 270, w: 780, h: 740 }, parts, { night, km: r.dist >= 2000 });
    if (me !== st.seq) return;

    // כרטיס הנתונים
    const cy = 1216, ch = 560, bg = night ? '#15202B' : '#fff', fg = night ? '#fff' : C.ink, mu = night ? '#A9B7C2' : '#566573', R = W - 104, Lx = 104;
    g.save(); g.shadowColor = 'rgba(10,20,30,.38)'; g.shadowBlur = 50; g.shadowOffsetY = 14; rr(g, 44, cy, W - 88, ch, 56); g.fillStyle = bg; g.fill(); g.restore();
    const t = new Date(r.start), d1 = t.toLocaleDateString('he-IL', { weekday: 'long', day: 'numeric', month: 'long' }), d2 = t.toLocaleTimeString('he-IL', { hour: '2-digit', minute: '2-digit' });
    const kmT = (r.dist / 1000).toFixed(2), w = text(g, kmT, R, cy + 238, 260, { d: 'ltr', c: fg }); text(g, 'ק״מ', R - w - 20, cy + 238, 90, { c: mu });
    let size = 96; const place = r.place || 'ריצה'; for (; size > 44; size -= 4) { g.font = `700 ${size}px Karantina`; if (g.measureText(place).width <= W - 208 - w - 150) break; }
    text(g, place, Lx, cy + 120, size, { a: 'left', c: fg });
    text(g, d1, Lx, cy + 176, 32, { f: 'Assistant', w: 600, a: 'left', c: mu });
    const q = st.route; text(g, q.kind === 'laps' && q.laps > 1 ? `${d2} · ${q.laps} סיבובים` : d2, Lx, cy + 220, 32, { f: 'Assistant', w: 600, a: 'left', c: mu });
    g.fillStyle = night ? '#ffffff22' : '#15202b1c'; g.fillRect(Lx, cy + 296, W - 208, 3);
    const cells = [[mmss(r.total), 'זמן'], [r.runDist > 100 ? mmss(r.runSec / r.runDist * 1000) : r.dist > 100 ? mmss(r.total / r.dist * 1000) : '–', 'קצב ריצה'], r.runHr || r.hrAvg ? [String(r.runHr || r.hrAvg), 'דופק'] : [String(Math.round(r.runSec / 60)), 'דק׳ ריצה'], [String(r.kcal), 'קלוריות']], cw = (W - 208) / 4;
    cells.forEach(([v, l], i) => { const x = R - cw * i - cw / 2; text(g, v, x, cy + 420, 104, { d: 'ltr', a: 'center', c: fg }); text(g, l, x, cy + 474, 34, { f: 'Assistant', w: 600, a: 'center', c: mu }); });
    if (has && style !== 'photo' && st.speed) { const x = W - 44 - 330, y = cy - 92; g.save(); g.shadowColor = 'rgba(10,20,30,.3)'; g.shadowBlur = 18; rr(g, x, y, 330, 62, 31); g.fillStyle = bg; g.fill(); g.restore(); text(g, 'לאט', x + 302, y + 41, 30, { f: 'Assistant', c: fg }); text(g, 'מהר', x + 28, y + 41, 30, { f: 'Assistant', a: 'left', c: fg }); const l = g.createLinearGradient(x + 240, 0, x + 92, 0); [0, 1, 2, 3].forEach(i => l.addColorStop(i / 3, ramp(i / 3))); g.fillStyle = l; rr(g, x + 92, y + 25, 148, 13, 7); g.fill(); }
    if (has && !st.mapFail) { const y = H - 36; g.font = '600 24px Assistant'; const m = g.measureText('© OpenStreetMap').width; g.fillStyle = 'rgba(255,255,255,.75)'; rr(g, 34, y - 26, m + 24, 36, 8); g.fill(); text(g, '© OpenStreetMap', 46, y, 24, { f: 'Assistant', w: 600, a: 'left', d: 'ltr' }); }
    cv.width = W; cv.height = H; cv.getContext('2d').drawImage(g.canvas, 0, 0);
    cv.setAttribute('aria-label', `כרטיס ריצה, אריחי מפה: ${has ? Object.keys(st.tiles).length : 0}, ${st.mapFail ? 'המפה לא נטענה' : 'המפה נטענה'}, ${r.place || 'בלי שם עיר'}`); cv.setAttribute('role', 'img');
    const m = $('#shmsg'); if (m) m.textContent = has && st.mapFail ? 'המפה לא נטענה. צריך אינטרנט.' : gps && !has ? 'המסלול קצר מדי להסתרה. בטל אותה כדי לראות אותו.' : style === 'photo' && has ? 'אפשר לגרור את המפה על התמונה' : '';
  }

  window.onPlace = (id, name) => { const r = S.runs.find(x => x.id === id); if (r && name) { r.place = name; save(); if (st && st.run === r && $('#cv')) draw($('#cv')); } };
  ACT.share = id => {
    const r = S.runs.find(x => x.id === id), pts = (J(N.loadRun(id)).samples || []).filter(s => s[1] != null);
    st = { run: r, runs: S.runs, pts, route: Route.analyze(pts), style: 'map', speed: pts.length > 5 ? speeds(pts) : null, tiles: {}, hide: true, photo: null, dx: 0, dy: 0, seq: 0 };
    const d = document.createElement('section'); d.id = 'share';
    d.innerHTML = `<div class="head"><b>תמונה לסטטוס</b><button data-a="shclose">סגירה</button></div><div class="cv"><canvas id="cv" width="1080" height="1920"></canvas></div><p id="shmsg" class="small"></p>
    <div class="pick c3" id="shst">${[['map', 'מפה'], ['night', 'לילה'], ['photo', 'תמונה שלי']].map(([k, t]) => `<button data-a="shstyle:${k}">${t}</button>`).join('')}</div>
    ${pts.length > 5 ? '<button class="hide" data-a="shhide" id="shhide"></button>' : ''}<div class="two"><button class="btn" data-a="shgo:share">לשתף</button><button class="btn line" data-a="shgo:save">לשמור בגלריה</button></div><input type="file" accept="image/*" id="shfile" hidden>`;
    document.body.append(d); const cv = $('#cv'); let p0 = null;
    cv.addEventListener('pointerdown', e => { if (st.style === 'photo') { p0 = [e.clientX, e.clientY, st.dx, st.dy]; cv.setPointerCapture(e.pointerId); } });
    cv.addEventListener('pointermove', e => { if (!p0) return; const k = W / cv.clientWidth; st.dx = p0[2] + (e.clientX - p0[0]) * k; st.dy = p0[3] + (e.clientY - p0[1]) * k; draw(cv); });
    cv.addEventListener('pointerup', () => p0 = null);
    $('#shfile').addEventListener('change', async e => { const f = e.target.files[0]; if (!f) return; try { st.photo = await createImageBitmap(f, { imageOrientation: 'from-image' }); st.style = 'photo'; paint(); } catch (x) { $('#shmsg').textContent = 'לא הצלחתי לפתוח את התמונה הזאת.'; } e.target.value = ''; });
    paint(); if (pts.length && !r.place && N.place) N.place(id, pts[pts.length >> 1][1], pts[pts.length >> 1][2]);
  };
  function paint() { $('#shst').querySelectorAll('button').forEach(b => b.classList.toggle('on', b.dataset.a.endsWith(st.style))); const h = $('#shhide'); if (h) h.innerHTML = `<i class="${st.hide ? 'on' : ''}"></i><span><b>להסתיר את ההתחלה והסיום</b><span class="small">${hideR(st.run.dist)} מטר מכל צד, כדי שלא יראו איפה אתה גר</span></span>`; draw($('#cv')); }
  ACT.shstyle = k => { if (k === 'photo') { if (!st.photo || st.style === 'photo') return $('#shfile').click(); } st.style = k; paint(); };
  ACT.shhide = () => { st.hide = !st.hide; paint(); };
  ACT.shclose = () => { st.seq++; const e = $('#share'); e && e.remove(); };
  ACT.shgo = how => { try { N.image($('#cv').toDataURL('image/jpeg', .93).split(',')[1], how); if (how === 'save') $('#shmsg').textContent = 'נשמר בגלריה, באלבום מאמן ריצה.'; } catch (e) { $('#shmsg').textContent = 'יצירת התמונה נכשלה. נסה סגנון אחר.'; } };
})();
