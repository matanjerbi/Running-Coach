'use strict';
/* תמונת סיכום לסטטוס, 1080×1920 */
(function () {
  const W = 1080, H = 1920, C = { run: '#C93A22', ink: '#15202B', walk: '#1F5FA8' };
  const X = lon => (lon + 180) / 360, Y = lat => { const s = Math.sin(lat * Math.PI / 180); return .5 - Math.log((1 + s) / (1 - s)) / (4 * Math.PI); };
  let st = null;
  const img = src => new Promise((ok, no) => { const i = new Image(); i.crossOrigin = 'anonymous'; const t = setTimeout(no, 9000); i.onload = () => { clearTimeout(t); ok(i); }; i.onerror = () => { clearTimeout(t); no(); }; i.src = src; });

  /** מוריד מההתחלה והסוף כל נקודה בטווח 200 מטר, כדי לא לחשוף איפה גרים */
  function trim(p) {
    const far = (a, b) => Math.hypot((a[1] - b[1]) * 111320, (a[2] - b[2]) * 111320 * Math.cos(a[1] * Math.PI / 180)) > 200, F = p[0], E = p[p.length - 1];
    const parts = []; let cur = []; for (const s of p) { if (far(s, F) && far(s, E)) cur.push(s); else if (cur.length) { parts.push(cur); cur = []; } } if (cur.length) parts.push(cur);
    return parts.filter(x => x.length > 2);
  }
  function text(g, t, x, y, size, o = {}) { g.font = `${o.w || 700} ${size}px ${o.f || 'Karantina'}`; g.fillStyle = o.c || '#fff'; g.textAlign = o.a || 'right'; g.direction = o.d || 'rtl'; g.textBaseline = 'alphabetic'; g.fillText(t, x, y); }
  function fitText(g, t, x, y, size, max, o) { do { g.font = `700 ${size}px Karantina`; if (g.measureText(t).width <= max) break; size -= 6; } while (size > 50); text(g, t, x, y, size, o); }

  async function draw(cv) {
    const me = ++st.seq, g = document.createElement('canvas').getContext('2d'); g.canvas.width = W; g.canvas.height = H;
    const r = st.run, style = st.style, parts = st.pts.length > 5 ? (st.hide ? trim(st.pts) : [st.pts]) : [], all = parts.flat();
    await Promise.all(['700 100px Karantina', '600 40px Assistant', '700 40px Assistant'].map(f => document.fonts.load(f, 'אב12')));
    const box = style === 'photo' ? { x: 230, y: 560, w: 620, h: 620 } : { x: 130, y: 500, w: 820, h: 800 };
    let sc = 0, ox = 0, oy = 0;
    if (all.length) {
      const xs = all.map(s => X(s[2])), ys = all.map(s => Y(s[1])), a = Math.min(...xs), b = Math.max(...xs), c = Math.min(...ys), d = Math.max(...ys);
      sc = Math.min(box.w / Math.max(b - a, 4e-6), box.h / Math.max(d - c, 4e-6)); ox = box.x + box.w / 2 - (a + b) / 2 * sc; oy = box.y + box.h / 2 - (c + d) / 2 * sc;
    }
    // רקע
    g.fillStyle = style === 'poster' ? C.run : C.ink; g.fillRect(0, 0, W, H); st.mapFail = false;
    if (style === 'poster') { g.strokeStyle = 'rgba(255,255,255,.13)'; g.lineWidth = 5; for (let i = 0; i < 9; i++) { const q = 150 + i * 92; g.beginPath(); g.moveTo(W / 2 - q, H + 10); g.lineTo(W / 2 - q, 900); g.arc(W / 2, 900, q, Math.PI, 0); g.lineTo(W / 2 + q, H + 10); g.stroke(); } }
    if (style === 'photo' && st.photo) { const i = st.photo, k = Math.max(W / i.width, H / i.height); g.drawImage(i, (W - i.width * k) / 2, (H - i.height * k) / 2, i.width * k, i.height * k); }
    if (style === 'map' && all.length) {
      const z = Math.max(3, Math.min(19, Math.round(Math.log2(sc / 256) - .75))), n = 2 ** z, ts = sc / n, jobs = [];
      for (let tx = Math.floor(-ox / ts); tx * ts + ox < W; tx++) for (let ty = Math.floor(-oy / ts); ty * ts + oy < H; ty++) jobs.push(img(`https://tile.openstreetmap.org/${z}/${tx}/${ty}.png`).then(i => [i, tx, ty], () => null));
      const T = (await Promise.all(jobs)).filter(Boolean); if (me !== st.seq) return; st.mapFail = !T.length;
      g.save(); g.filter = 'grayscale(1) brightness(.54) contrast(5) brightness(.62)'; for (const [i, tx, ty] of T) g.drawImage(i, Math.floor(tx * ts + ox), Math.floor(ty * ts + oy), Math.ceil(ts) + 1, Math.ceil(ts) + 1); g.restore();
      g.fillStyle = 'rgba(21,60,95,.34)'; g.fillRect(0, 0, W, H);
    }
    if (style !== 'poster') for (const [y0, y1, o] of [[0, 620, .82], [H, 1180, .92]]) { const l = g.createLinearGradient(0, y0, 0, y1); l.addColorStop(0, `rgba(14,22,30,${o})`); l.addColorStop(1, 'rgba(14,22,30,0)'); g.fillStyle = l; g.fillRect(0, Math.min(y0, y1), W, Math.abs(y1 - y0)); }
    // מסלול
    const dx = style === 'photo' ? st.dx : 0, dy = style === 'photo' ? st.dy : 0, at = s => [X(s[2]) * sc + ox + dx, Y(s[1]) * sc + oy + dy];
    g.lineJoin = g.lineCap = 'round';
    const line = (p, w, c) => { g.beginPath(); p.forEach((s, i) => { const q = at(s); i ? g.lineTo(...q) : g.moveTo(...q); }); g.lineWidth = w; g.strokeStyle = c; g.stroke(); };
    for (const p of parts) line(p, 34, style === 'poster' ? C.ink : 'rgba(14,22,30,.75)');
    for (const p of parts) { let c = [p[0]]; for (let i = 1; i < p.length; i++) { c.push(p[i]); if (i === p.length - 1 || p[i + 1][5] !== p[i][5]) { line(c, 18, p[i][5] ? (style === 'poster' ? '#fff' : '#FF5A3C') : (style === 'poster' ? '#F3B3A6' : '#fff')); c = [p[i]]; } } }
    if (all.length && !st.hide) for (const [s, f] of [[all[0], '#38B98A'], [all[all.length - 1], C.ink]]) { const q = at(s); g.beginPath(); g.arc(...q, 24, 0, 7); g.fillStyle = f; g.fill(); g.lineWidth = 8; g.strokeStyle = '#fff'; g.stroke(); }
    // טקסט
    const q = st.route, best = st.runs.length > 1 && r.dist >= Math.max(...st.runs.map(x => x.dist)), R = W - 80;
    const head = best ? 'הריצה הארוכה שלי עד היום' : q.kind === 'laps' && q.laps > 1 ? `${q.laps} סיבובים` : (r.meta.key && /^L(11|12|13)$/.test(r.meta.key) ? r.meta.title : 'יצאתי לרוץ');
    text(g, new Date(r.start).toLocaleDateString('he-IL', { weekday: 'long', day: 'numeric', month: 'long' }), R, 230, 44, { f: 'Assistant', w: 600 });
    fitText(g, head, R, 372, 150, W - 160);
    if (!all.length) fitText(g, mmss(r.total), W / 2, 1010, 420, W - 160, { a: 'center', d: 'ltr' });
    const kmT = (r.dist / 1000).toFixed(2); text(g, kmT, R, 1532, 300, { d: 'ltr' }); const wd = g.measureText(kmT).width; text(g, 'ק״מ', R - wd - 28, 1532, 110);
    const cells = [[mmss(r.runSec), 'זמן ריצה'], [r.runDist > 100 ? mmss(r.runSec / r.runDist * 1000) : '–', 'קצב לק״מ'], r.runHr ? [String(r.runHr), 'דופק ממוצע'] : [String(r.kcal), 'קלוריות']];
    cells.forEach(([v, l], i) => { const x = R - i * 320; text(g, v, x, 1668, 100, { d: 'ltr' }); text(g, l, x, 1720, 38, { f: 'Assistant', w: 600 }); });
    if (style === 'map' && !st.mapFail && all.length) text(g, '© OpenStreetMap', 40, H - 34, 24, { f: 'Assistant', w: 400, a: 'left', d: 'ltr' });
    if (me !== st.seq) return; cv.width = W; cv.height = H; cv.getContext('2d').drawImage(g.canvas, 0, 0);
    const m = $('#shmsg'); if (m) m.textContent = style === 'map' && st.mapFail ? 'המפה לא נטענה. צריך אינטרנט.' : style === 'photo' ? 'אפשר לגרור את המסלול על התמונה' : '';
    if (st.hide && st.pts.length > 5 && !all.length && m) m.textContent = 'המסלול קצר מדי להסתרה. בטל את ההסתרה כדי לראות אותו.';
  }

  ACT.share = id => {
    const r = S.runs.find(x => x.id === id), pts = (J(N.loadRun(id)).samples || []).filter(s => s[1] != null);
    st = { run: r, runs: S.runs, pts, route: Route.analyze(pts), style: pts.length > 5 ? 'map' : 'poster', hide: true, photo: null, dx: 0, dy: 0, seq: 0 };
    const d = document.createElement('section'); d.id = 'share';
    d.innerHTML = `<div class="head"><b>תמונה לסטטוס</b><button data-a="shclose">סגירה</button></div><div class="cv"><canvas id="cv" width="1080" height="1920"></canvas></div><p id="shmsg" class="small"></p>
    <div class="pick c3" id="shst">${[['photo', 'תמונה שלי'], ['map', 'מפה'], ['poster', 'פוסטר']].map(([k, t]) => `<button data-a="shstyle:${k}">${t}</button>`).join('')}</div>
    ${pts.length > 5 ? '<button class="hide" data-a="shhide" id="shhide"></button>' : ''}<div class="two"><button class="btn" data-a="shgo:share">לשתף</button><button class="btn line" data-a="shgo:save">לשמור בגלריה</button></div><input type="file" accept="image/*" id="shfile" hidden>`;
    document.body.append(d); const cv = $('#cv'); let p0 = null;
    cv.addEventListener('pointerdown', e => { if (st.style === 'photo') { p0 = [e.clientX, e.clientY, st.dx, st.dy]; cv.setPointerCapture(e.pointerId); } });
    cv.addEventListener('pointermove', e => { if (!p0) return; const k = W / cv.clientWidth; st.dx = p0[2] + (e.clientX - p0[0]) * k; st.dy = p0[3] + (e.clientY - p0[1]) * k; draw(cv); });
    cv.addEventListener('pointerup', () => p0 = null);
    $('#shfile').addEventListener('change', async e => { const f = e.target.files[0]; if (!f) return; try { st.photo = await createImageBitmap(f, { imageOrientation: 'from-image' }); st.style = 'photo'; paint(); } catch (x) { $('#shmsg').textContent = 'לא הצלחתי לפתוח את התמונה הזאת.'; } e.target.value = ''; });
    paint();
  };
  function paint() { $('#shst').querySelectorAll('button').forEach(b => b.classList.toggle('on', b.dataset.a.endsWith(st.style))); const h = $('#shhide'); if (h) h.innerHTML = `<i class="${st.hide ? 'on' : ''}"></i><span><b>להסתיר את ההתחלה והסיום</b><span class="small">200 מטר, כדי שלא יראו איפה אתה גר</span></span>`; draw($('#cv')); }
  ACT.shstyle = k => { if (k === 'photo') { if (!st.photo || st.style === 'photo') return $('#shfile').click(); } st.style = k; paint(); };
  ACT.shhide = () => { st.hide = !st.hide; paint(); };
  ACT.shclose = () => { st.seq++; const e = $('#share'); e && e.remove(); };
  ACT.shgo = how => { try { N.image($('#cv').toDataURL('image/jpeg', .93).split(',')[1], how); if (how === 'save') $('#shmsg').textContent = 'נשמר בגלריה, באלבום מאמן ריצה.'; } catch (e) { $('#shmsg').textContent = 'יצירת התמונה נכשלה. נסה סגנון אחר.'; } };
})();
