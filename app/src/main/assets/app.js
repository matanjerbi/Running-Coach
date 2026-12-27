'use strict';
const N = window.Native, P = window.Plan, $ = s => document.querySelector(s), view = $('#view'), sheet = $('#sheet');
let S; try { S = Object.assign(P.fresh(), JSON.parse(N.loadState() || '{}')); } catch (e) { S = P.fresh(); }
S.profile = Object.assign(P.fresh().profile, S.profile);
let tab = 'today', health = S.health || null, timer = null, openRun = null, map = null, startTries = 0;
const save = () => N.saveState(JSON.stringify(S));
const J = s => { try { return JSON.parse(s); } catch (e) { return {}; } };
const esc = s => String(s).replace(/[&<>"]/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c]));
const mmss = s => { s = Math.max(0, Math.round(s)); const h = Math.floor(s / 3600), m = Math.floor(s % 3600 / 60); return (h ? h + ':' + String(m).padStart(2, '0') : m) + ':' + String(s % 60).padStart(2, '0'); };
const km = d => (d / 1000).toFixed(2), pace = (s, d) => d > 100 ? mmss(s / d * 1000) : '–';
const dateHe = t => new Date(t).toLocaleDateString('he-IL', { weekday: 'long', day: 'numeric', month: 'numeric' });
window.setInsets = (t, b) => { document.documentElement.style.setProperty('--top', t + 'px'); document.documentElement.style.setProperty('--bot', b + 'px'); };
setInsets(...JSON.parse(N.insets()));

const ACT = {};
document.addEventListener('click', e => { const b = e.target.closest('[data-a]'); if (b) { const [a, ...r] = b.dataset.a.split(':'); ACT[a] && ACT[a](...r, b); } else if (e.target === sheet && !sheet.dataset.lock) closeSheet(); });
const openSheet = (h, lock) => { sheet.innerHTML = `<div>${h}</div>`; sheet.hidden = false; lock ? sheet.dataset.lock = 1 : delete sheet.dataset.lock; };
const closeSheet = () => { sheet.hidden = true; clearInterval(preT); if (!$('.live')) N.hrStop(); };
ACT.close = closeSheet;

const profileBar = st => `<div class="profile" aria-hidden="true">${st.map(s => `<i class="${s.t} ${s.k || ''}" style="flex:${s.s}"></i>`).join('')}</div>`;
const total = st => st.reduce((a, s) => a + s.s, 0);
const summary = r => { const { samples, segs, kms, ...o } = r; o.vo2 = P.vo2(r, S.profile); return o; };

/* ריצות שנשמרו בשירות אבל עוד לא נכנסו ליומן */
function syncRuns() {
  let fresh = null;
  for (const id of J(N.runIds())) if (!S.runs.some(r => r.id === id)) { const r = J(N.loadRun(id)); if (r.id) { if (r.total < 60) { N.deleteRun(id); continue; } S.runs.push(summary(r)); fresh = id; } }
  S.runs.sort((a, b) => b.start - a.start); if (fresh) save(); return fresh;
}

const V = {
  today() {
    const x = P.session(S), r = P.readiness(S, Date.now(), health), adv = P.isAdv(S), week = S.runs.filter(q => q.start > P.addDays(Date.now(), -6));
    return `<div class="head"><b>${adv ? 'סבב המשך, אימון ' + (S.adv + 1) : 'שלב ' + (S.level + 1) + ' מתוך ' + P.LEVELS.length}</b><button data-a="go:settings">הגדרות</button></div>
    <h1>${x.title}</h1><p class="mute" style="margin-top:8px">${x.sub}</p>
    ${profileBar(x.steps)}<div class="legend"><span>5 דק׳ חימום</span><span>${Math.round(total(x.steps) / 60)} דקות סך הכול</span><span>5 דק׳ שחרור</span></div>
    ${r.map(q => `<div class="note">${q.text}</div>`).join('')}
    <button class="btn ${r.some(q => q.k === 'rest') ? 'line' : ''}" data-a="pre">${r.some(q => q.k === 'rest') ? 'לצאת בכל זאת' : 'יוצאים לרוץ'}</button>
    <p class="mute" style="margin-top:16px">${x.why}</p>
    ${adv ? '' : `<div class="stars">${[0, 1, 2].map(i => `<i class="${i < S.stars ? 'on' : ''}"></i>`).join('')}<span class="small mute">${S.stars} מתוך 3 ריצות טובות לשלב הבא</span></div>`}
    <h2>שבעה ימים אחרונים</h2><div class="grid"><div><div class="num">${week.length}</div><span>ריצות</span></div><div><div class="num">${km(week.reduce((a, q) => a + q.dist, 0))}</div><span>ק״מ</span></div>
    <div><div class="num">${Math.round(week.reduce((a, q) => a + q.runSec, 0) / 60)}</div><span>דקות ריצה</span></div><div><div class="num">${week.reduce((a, q) => a + q.kcal, 0)}</div><span>קלוריות, הערכה</span></div></div>
    <h2>מגרמין</h2>${healthBlock()}`;
  },
  path() {
    return `<h1>המסלול</h1><p class="mute" style="margin:8px 0 18px">שלוש ריצות טובות מעלות שלב. שתי ריצות קלות ברצף מעלות מוקדם. ריצה קשה חוזרת על עצמה.</p>
    ${P.LEVELS.map((l, i) => `<button class="lane ${i < S.level ? 'done' : i === S.level ? 'now' : ''}" data-a="level:${i}"><span class="num">${l.n}</span><span><b>${P.levelTitle(l)}</b><span class="small mute">${l.reps > 1 ? l.reps + ' סיבובים' : 'בלי הליכה באמצע'}</span></span></button>`).join('')}
    <div class="lane ${P.isAdv(S) ? 'now' : ''}"><span class="num">+</span><span><b>המשך בלי סוף</b><span class="small mute">האצות, עליות, קצב, אינטרוולים וריצה ארוכה עד 70 דקות. שבוע קל כל שבוע רביעי.</span></span></div>`;
  },
  log() {
    if (!S.runs.length) return `<h1>הריצות שלך</h1><p class="mute" style="margin-top:12px">אחרי הריצה הראשונה יופיעו כאן המסלול, גרף הדופק וההתקדמות.</p><button class="btn line sm" style="margin-top:20px" data-a="demoAdd">להכניס ריצות דמה</button><p class="mute small" style="margin-top:10px">כדי לראות איך הכול נראה. אפשר למחוק את כולן בלחיצה.</p>`;
    const b = S.runs.map(r => ({ d: r.start, v: P.beats(r) })).filter(x => x.v).slice(0, 20).reverse(), vo = S.runs.filter(r => r.vo2).slice(0, 5), rec = S.runs.filter(r => r.recovery > 0).slice(0, 20).reverse().map(r => ({ v: r.recovery }));
    return `<h1>הריצות שלך</h1>${S.runs.some(r => r.demo) ? '<div class="note">מוצגות גם ריצות דמה. הן לא משפיעות על התוכנית.<button class="btn dark sm" style="margin-top:10px" data-a="demoDel">למחוק את ריצות הדמה</button></div>' : ''}
    ${b.length > 1 ? `<h2>פעימות לקילומטר</h2><p class="mute small">כמה פעימות לב עולה לך כל קילומטר ריצה. יורד? הכושר עולה.</p>${spark(b)}` : ''}
    ${rec.length > 1 ? `<h2>התאוששות בדקה</h2><p class="mute small">בכמה פעימות הדופק יורד בדקה הראשונה של ההליכה. גבוה יותר טוב יותר.</p>${spark(rec)}` : ''}
    ${vo.length ? `<h2>צריכת חמצן מרבית</h2><div class="rows"><div><span>הערכה לפי קצב ודופק, ממוצע ${vo.length} ריצות אחרונות</span><span class="num">${Math.round(vo.reduce((a, r) => a + r.vo2, 0) / vo.length)}</span></div></div>` : ''}
    <h2>יומן</h2><div class="rows">${S.runs.map(r => `<button data-a="run:${r.id}"><span><b>${dateHe(r.start)}</b><span class="small mute">${r.demo ? 'דמה · ' : ''}${esc(r.meta.title || 'ריצה')}${r.effort ? '' : ' · לא סומן איך היה'}</span></span><span class="num">${km(r.dist)}</span></button>`).join('')}</div>`;
  },
  strength() {
    const f = P.strengthPhase(S), wk = S.strength.filter(t => t > P.addDays(Date.now(), -6)).length, today = S.strength.some(t => P.day(t) === P.day(Date.now()));
    return `<h1>כוח וקפיצה</h1><p class="mute" style="margin:8px 0 4px">פעמיים בשבוע, כעשר דקות. לא ממש לפני ריצה.</p><h2>${f.name}</h2><p>${f.note}</p><div class="rows" style="margin:14px 0">
    ${f.items.map(([n, d, t]) => `<div><span><b>${n}</b><span class="small mute">${t}</span></span><span style="font-weight:700;text-align:left">${d}</span></div>`).join('')}</div>
    <button class="btn ${today ? 'line' : 'dark'}" data-a="didStrength">${today ? 'נרשם להיום. לבטל?' : 'סיימתי את האימון'}</button><p class="mute" style="margin-top:12px">השבוע: ${wk} מתוך 2</p>
    ${P.STRENGTH.filter(x => x.from > S.level).map(x => `<p class="mute" style="margin-top:12px">"${x.name}" נפתח בשלב ${x.from + 1}.</p>`).join('')}`;
  },
  settings() {
    const p = S.profile, i = (k, l, sub, ph) => `<label><span><b>${l}</b>${sub ? `<span class="small mute">${sub}</span>` : ''}</span><input inputmode="numeric" type="number" data-k="${k}" value="${p[k] || ''}" placeholder="${ph || ''}"></label>`;
    return `<div class="head"><h1>הגדרות</h1><button data-a="go:today">חזרה</button></div>
    <h2>הגוף שלך</h2><div class="rows">${i('age', 'גיל')}${i('weight', 'משקל', 'לחישוב קלוריות')}${i('hrRest', 'דופק במנוחה')}${i('hrMax', 'דופק מרבי', 'ריק = הערכה לפי גיל', P.hrMax({ ...p, hrMax: 0 }))}</div>
    <p class="mute small" style="margin-top:10px">מתחת ל-${P.reserve(p, .77)} זה קל. מעל ${P.reserve(p, .77)} המאמן יבקש להאט. מעל ${P.reserve(p, .9)} עוברים להליכה. חוזרים לרוץ כשהדופק יורד מ-${P.reserve(p, .62)}.</p>
    <h2>המאמן</h2><p>כמה הוא מדבר</p><div class="pick c3">${['רק מעברים', 'רגיל', 'הרבה'].map((t, k) => `<button class="${p.verbosity === k ? 'on' : ''}" data-a="verb:${k}">${t}</button>`).join('')}</div>
    <p>קול</p><div class="pick" style="grid-template-columns:1fr 1fr">${['מוקלט', 'הקול של הטלפון'].map((t, k) => `<button class="${+p.phoneVoice === k ? 'on' : ''}" data-a="vtype:${k}">${t}</button>`).join('')}</div>
    <button class="btn dark sm" data-a="test">להשמיע דוגמה</button>
    <h2>צמיד</h2><div class="rows" id="hrbox"></div><h2>גרמין</h2>${healthBlock()}
    <h2>ריצות דמה</h2><p class="mute">כמה ריצות לדוגמה, כדי לבדוק איך המפה והסיכום נראים. לא משפיעות על התוכנית.</p><button class="btn line sm" style="margin-top:12px" data-a="${S.runs.some(r => r.demo) ? 'demoDel' : 'demoAdd'}">${S.runs.some(r => r.demo) ? 'למחוק את ריצות הדמה' : 'להכניס ריצות דמה'}</button>
    <p class="mute small" style="margin-top:26px">גרסה ${N.version()}. הקריינות נוצרה במודל Phonikud, לשימוש לא מסחרי. מפה: תורמי OpenStreetMap. האפליקציה אינה תחליף לייעוץ רפואי.</p>`;
  },
};
function healthBlock() {
  if (!health || health.error) return `<p class="mute">שינה, דופק במנוחה ומשקל מגיעים מ-Garmin Connect דרך Health Connect.${health && health.error && health.error !== 'noperm' ? ' הקריאה האחרונה נכשלה.' : ''}</p><button class="btn line sm" style="margin-top:12px" data-a="health">לחבר</button>`;
  const r = []; if (health.sleepMin) r.push(['שינה בלילה האחרון', Math.floor(health.sleepMin / 60) + ':' + String(health.sleepMin % 60).padStart(2, '0')]); if (health.rest) r.push([health.restEstimated ? 'דופק במנוחה, הערכה' : 'דופק במנוחה', health.rest]); if (health.steps != null) r.push(['צעדים היום', health.steps.toLocaleString()]);
  return r.length ? `<div class="rows">${r.map(([a, b]) => `<div><span>${a}</span><span class="num">${b}</span></div>`).join('')}</div>` : `<p class="mute">מחובר, אבל עוד אין נתונים. באפליקציית Garmin Connect: הגדרות, Health Connect, ולאשר שיתוף.</p><button class="btn line sm" style="margin-top:12px" data-a="health">לבדוק שוב</button>`;
}
function spark(a) {
  const v = a.map(x => x.v), lo = Math.min(...v), hi = Math.max(...v), r = hi - lo || 1, X = i => 316 - i / (a.length - 1) * 292 - 4, pts = v.map((y, i) => [312 - X(i) + 8, 74 - (y - lo) / r * 56]);
  return `<svg viewBox="0 0 330 92" style="width:100%;direction:ltr"><polyline points="${pts.map(p => p.join()).join(' ')}" fill="none" stroke="var(--run)" stroke-width="3" stroke-linejoin="round"/>${[0, pts.length - 1].map(i => `<circle cx="${pts[i][0]}" cy="${pts[i][1]}" r="5" fill="var(--run)"/><text x="${pts[i][0]}" y="${pts[i][1] - 10 < 14 ? pts[i][1] + 20 : pts[i][1] - 10}" font-size="15" font-weight="700" fill="var(--ink)" text-anchor="${i ? 'end' : 'start'}">${v[i]}</text>`).join('')}</svg>`;
}
function render() {
  openRun = null; if (map) { map.remove(); map = null; }
  view.innerHTML = V[tab](); view.scrollTop = 0;
  $('#tabs').innerHTML = [['today', 'היום'], ['path', 'המסלול'], ['log', 'ריצות'], ['strength', 'כוח']].map(([k, t]) => `<button class="${tab === k ? 'on' : ''}" data-a="go:${k}">${t}</button>`).join('');
  clearInterval(hrT); if (tab === 'settings') { N.hrStart(); drawHr(); hrT = setInterval(drawHr, 1000); }
}
let hrT = 0, preT = 0;
const HRS = { on: 'קולט', scan: 'מחפש שידור דופק', connecting: 'מתחבר', lost: 'הקליטה נפלה, מחפש שוב', off: 'Bluetooth כבוי', noperm: 'חסרה הרשאת Bluetooth', nobroadcast: 'הצמיד נמצא, אבל לא משדר דופק', idle: 'לא מחובר' };
function drawHr() {
  const h = J(N.hr()), box = $('#hrbox'); if (!box) return;
  const html = `<div><span class="state"><i class="dot ${h.status === 'on' ? 'ok' : ''}"></i><span><b>${esc(h.name || 'חיישן דופק')}</b><span class="small mute">${HRS[h.status] || ''}</span></span></span><span class="num">${h.bpm || '–'}</span></div>
  ${h.status === 'noperm' ? '<button data-a="bleperm"><span class="link">לאשר גישה ל-Bluetooth</span></button>' : h.status !== 'on' ? h.found.map(f => `<button data-a="hrpick:${f.addr.replace(/:/g, '_')}"><span>${esc(f.name)}</span><span class="link">לחבר</span></button>`).join('') + `<div class="small mute">בצמיד: לחיצה על הכפתור, תפריט הדופק, שידור דופק.</div>` : `<button data-a="hrforget"><span class="link">להחליף חיישן</span></button>`}`;
  if (box.dataset.h !== html) { box.innerHTML = html; box.dataset.h = html; }
}
ACT.bleperm = () => { window.onPerms = () => { if (J(N.perms()).ble) { N.hrStart(); return; } openSheet(`<h1>חסר אישור</h1><p style="margin:10px 0 20px">כדי לקרוא את הצמיד: הרשאות, מכשירים בקרבת מקום, אישור.</p><button class="btn dark" data-a="appset">להגדרות</button><button class="btn line" data-a="close">סגירה</button>`); }; N.requestPerms(); };
ACT.hrpick = a => N.hrChoose(a.replace(/_/g, ':')); ACT.hrforget = () => N.hrForget();
ACT.go = t => { if (tab === 'settings' && t !== 'settings') N.hrStop(); tab = t; render(); };
ACT.verb = k => { S.profile.verbosity = +k; save(); N.voice(S.profile.phoneVoice, +k); keep(); };
ACT.vtype = k => { S.profile.phoneVoice = !!+k; save(); N.voice(!!+k, S.profile.verbosity); keep(); N.say('test'); };
const keep = () => { const y = view.scrollTop; render(); view.scrollTop = y; };
ACT.test = () => N.say('test');
ACT.didStrength = () => { const d = P.day(Date.now()), had = S.strength.some(t => P.day(t) === d); S.strength = S.strength.filter(t => P.day(t) !== d); if (!had) S.strength.push(Date.now()); save(); keep(); };
view.addEventListener('change', e => { const k = e.target.dataset.k; if (!k) return; const v = parseFloat(e.target.value) || 0, R = { age: [14, 90], weight: [35, 200], hrRest: [35, 100], hrMax: [140, 220] }[k]; if (v >= R[0] && v <= R[1] || k === 'hrMax' && !v) { S.profile[k] = v; if (k === 'hrRest') S.restManual = true; save(); } keep(); });
ACT.level = i => { i = +i; const l = P.levelSession(i); openSheet(`<h1>שלב ${i + 1}</h1><p style="margin-top:8px">${l.title}. ${l.sub}.</p>${profileBar(l.steps)}<p class="mute" style="margin:12px 0 20px">${l.why}</p>${i !== S.level ? `<button class="btn dark" data-a="setLevel:${i}">לעבור לשלב הזה</button>` : ''}<button class="btn line" data-a="close">סגירה</button>`); };
ACT.setLevel = i => { S.level = +i; S.stars = S.easy = S.hardStreak = 0; save(); closeSheet(); render(); };
ACT.health = () => N.healthRequest();
window.onHealthPerm = ok => { if (ok) N.healthRead(); else openSheet(`<h1>לא חובר</h1><p style="margin:10px 0 20px">בלי אישור הכול עובד, רק בלי שינה ודופק במנוחה. אם החלון לא נפתח, אפשר לאשר בהגדרות הטלפון, Health Connect, הרשאות אפליקציות.</p><button class="btn dark" data-a="close">הבנתי</button>`); };
window.onHealth = h => {
  if (h.error === 'noperm') { health = null; return; } health = h; S.health = h;
  if (h.rest >= 35 && h.rest <= 100 && !S.restManual) S.profile.hrRest = h.rest;
  if (h.weight > 35 && !S.weightManual) S.profile.weight = h.weight;
  save(); if (!openRun && !$('.live') && sheet.hidden && (tab === 'today')) keep();
};

/* ---- לפני הריצה ---- */
ACT.pre = () => { const p = J(N.perms()); if (!p.loc || !p.ble) { window.onPerms = () => { const q = J(N.perms()); q.loc ? pre() : openSheet(`<h1>צריך מיקום</h1><p style="margin:10px 0 20px">בלי מיקום מדויק אין מרחק, קצב או מסלול. אפשר לאשר בהגדרות האפליקציה.</p><button class="btn dark" data-a="appset">להגדרות</button><button class="btn line" data-a="close">סגירה</button>`); }; N.requestPerms(); } else pre(); };
ACT.appset = () => { N.openSettings(); closeSheet(); }; ACT.gps = () => N.openGps();
function pre() {
  N.hrStart(); openSheet('<div id="pre"></div>'); drawPre(); clearInterval(preT); preT = setInterval(drawPre, 1000);
}
function drawPre() {
  const el = $('#pre'); if (!el) return clearInterval(preT); const h = J(N.hr()), p = J(N.perms()), on = h.status === 'on' && h.bpm;
  const others = h.status === 'noperm' ? '<button data-a="bleperm"><span class="link">לאשר גישה ל-Bluetooth</span></button>' : !on && h.found ? h.found.map(f => `<button data-a="hrpick:${f.addr.replace(/:/g, '_')}"><span>${esc(f.name)}</span><span class="link">לחבר</span></button>`).join('') : '';
  const html = `<h1>מוכנים?</h1><div class="rows" style="margin:18px 0"><div><span class="state"><i class="dot ${on ? 'ok' : ''}"></i><span><b>דופק</b><span class="small mute">${on ? esc(h.name) : HRS[h.status] || ''}</span></span></span><span class="num">${on ? h.bpm : ''}</span></div>${others}
  <div><span class="state"><i class="dot ${p.gps ? 'ok' : 'bad'}"></i><span><b>מיקום</b><span class="small mute">${p.gps ? 'דלוק' : 'כבוי בטלפון'}</span></span></span>${p.gps ? '' : '<button class="link" data-a="gps">להדליק</button>'}</div>
  <div><span><b>מוזיקה</b><span class="small mute">נחלשת כשהמאמן מדבר</span></span><button class="link" data-a="music">לפתוח</button></div></div>
  ${on ? '' : '<p class="mute" style="margin-bottom:16px">בצמיד: לחיצה על הכפתור, תפריט הדופק, שידור דופק. אפשר גם לצאת בלי, ואז הולכים לפי זמן.</p>'}
  <button class="btn" data-a="start">${on ? 'להתחיל' : 'להתחיל בלי דופק'}</button><button class="btn line" data-a="close">עוד לא</button>`;
  if (el.dataset.h !== html) { el.innerHTML = html; el.dataset.h = html; }
}
ACT.music = () => N.openMusic();
ACT.start = () => {
  const x = P.session(S), p = S.profile; clearInterval(preT);
  const err = N.start(JSON.stringify({ steps: x.steps, meta: { key: x.key, title: x.title }, hrMax: P.hrMax(p), hrRest: p.hrRest, verbosity: p.verbosity, weight: p.weight }));
  if (err) return openSheet(`<h1>לא התחיל</h1><p style="margin:10px 0 20px">${esc(err)}</p><button class="btn dark" data-a="close">סגירה</button>`);
  sheet.hidden = true; startTries = 0; live();
};

/* ---- הריצה ---- */
const PH = { warm: 'חימום', run: 'ריצה', walk: 'הליכה', cool: 'שחרור' }, KD = { fast: 'מהר', hill: 'עלייה', tempo: 'קצב' };
function live() {
  if (!$('.live')) { const d = document.createElement('section'); d.className = 'live warm'; d.innerHTML = `<div class="phase num"><span id="ph"></span><small id="rp"></small><button id="lmbtn" class="mbtn" data-a="lmap">מפה</button></div><div id="mini"></div><div class="clock num" id="ck"></div><div id="lmwrap"><div id="lmap"></div><b id="lapn"></b></div><div class="say" id="sy" aria-live="polite"></div><div id="hrb"></div><div class="trio"><div><div class="num" id="lh"></div><span>דופק</span></div><div><div class="num" id="lp"></div><span>דק׳ לק״מ</span></div><div><div class="num" id="ld"></div><span>ק״מ</span></div></div><div class="music"><button data-a="media:prev">הקודם</button><button data-a="media:play">נגן / עצור</button><button data-a="media:next">הבא</button></div><div class="ctl" id="ctl"></div>`; document.body.append(d); }
  N.runScreen(true); N.bars(false); clearInterval(timer); timer = setInterval(tickLive, 500); tickLive();
}
function tickLive() {
  const o = J(N.live()), el = $('.live'); if (!el) return clearInterval(timer);
  if (!o.on) { const e = N.startError(); if (++startTries < 8 && !el.dataset.on && !e) return; clearInterval(timer); if (lm) { lm.remove(); lm = lg = null; } lp = []; el.remove(); N.runScreen(false); N.bars(true); const id = syncRuns(); render(); if (id) ACT.run(id); else if (e) openSheet(`<h1>הריצה לא נשמרה</h1><p style="margin:10px 0 20px">${esc(e)}</p><button class="btn dark" data-a="close">סגירה</button>`); return; }
  el.dataset.on = 1; el.className = 'live ' + (o.paused ? 'paused' : o.type);
  if (el.dataset.map) drawLive();
  const set = (i, t) => { const x = $(i); if (x.innerHTML !== String(t)) x.innerHTML = t; };
  set('#ph', o.paused ? 'השהיה' : KD[o.kind] && o.type === 'run' ? KD[o.kind] : PH[o.type]); set('#rp', o.type === 'run' && o.reps > 1 ? `${o.rep} מתוך ${o.reps}` : o.ext ? 'מחכים לדופק' : `${mmss(o.total)} בסך הכול`);
  set('#ck', mmss(o.left)); set('#sy', o.say || '');
  set('#mini', `<div class="bar" style="direction:rtl;display:flex;gap:2px;background:none">${o.steps.map(([t, s], i) => `<b style="flex:${s};height:100%;border-radius:2px;background:#fff;opacity:${i < o.idx ? 1 : i === o.idx ? .75 : t === 'run' ? .4 : .2}"></b>`).join('')}</div>`);
  const W = h => Math.max(0, Math.min(100, (h - 60) / (o.highAt + 12 - 60) * 100));
  set('#hrb', o.hr ? `<div class="bar"><i style="width:${W(o.hr)}%"></i><u style="left:${W(o.type === 'walk' ? o.goAt : o.slowAt)}%"></u></div>` : `<div class="small" style="text-align:center">${HRS[o.hrStatus] || ''}</div>`);
  set('#lh', o.hr || '–'); set('#lp', o.pace && o.pace < 1500 ? mmss(o.pace) : '–'); set('#ld', o.fix || o.dist ? km(o.dist) : 'GPS…');
  set('#ctl', o.paused ? `<button class="big" data-a="act:resume">להמשיך</button><button data-a="endAsk">לסיים</button><button data-a="discardAsk">למחוק ריצה</button>`
    : (o.bonus ? `<button class="big" data-a="act:bonus">עוד סיבוב</button>` : '') + (o.type === 'cool' ? `<button data-a="act:finish">לסיים עכשיו</button><button data-a="act:pause">השהיה</button>` : `<button data-a="act:hard">קשה לי</button><button data-a="act:pain">כואב לי</button><button data-a="act:pause">השהיה</button><button data-a="act:skip">לשלב הבא</button>`));
}
ACT.act = a => { N.vibrate(35); N.action(a); setTimeout(tickLive, 150); }; ACT.media = c => N.media(c);
ACT.endAsk = () => openSheet(`<h1>לסיים?</h1><p style="margin:10px 0 20px">הריצה תישמר עד הנקודה הזאת.</p><button class="btn" data-a="sure:finish">לסיים ולשמור</button><button class="btn line" data-a="close">חזרה לריצה</button>`);
ACT.discardAsk = () => openSheet(`<h1>למחוק?</h1><p style="margin:10px 0 20px">הריצה הזאת לא תישמר ואי אפשר לשחזר אותה.</p><button class="btn" data-a="sure:discard">למחוק</button><button class="btn line" data-a="close">חזרה לריצה</button>`);
ACT.sure = a => { sheet.hidden = true; N.action(a); };

/* ---- אחרי הריצה ---- */
ACT.run = id => {
  const r = S.runs.find(x => x.id === id), full = J(N.loadRun(id)); if (!r) return; openRun = id; if (map) { map.remove(); map = null; }
  const pts = (full.samples || []).filter(s => s[1] != null), hrs = (full.samples || []).filter(s => s[3] > 0);
  view.innerHTML = `<div class="head"><b>${dateHe(r.start)}</b><button data-a="back">חזרה</button></div><h1>${esc(r.meta.title || 'ריצה')}</h1>
  ${r.effort ? (r.result ? `<div class="note" style="background:${{ up: '#CFE8DC', ok: '#DCE8F5' }[r.result.tone] || '#FFE9B8'}"><b>${r.result.title}</b><br>${r.result.text}</div>` : '') : fbForm(r)}
  <button class="btn ${r.effort ? '' : 'line'}" style="margin-top:16px" data-a="share:${id}">תמונה לסטטוס</button>
  ${pts.length > 5 ? mapBlock(full, pts) : '<p class="mute" style="margin:14px 0">לא נקלט מיקום בריצה הזאת.</p>'}
  <div class="grid">${[[km(r.dist), 'ק״מ'], [mmss(r.total), 'זמן'], [Math.round(r.runSec / 60), 'דקות ריצה'], [pace(r.runSec, r.runDist), 'קצב בריצה'], [r.runHr || '–', 'דופק בריצה'], [r.hrMax || '–', 'דופק שיא'], [r.recovery || '–', 'ירידת דופק בדקה'], [r.kcal, 'קלוריות, הערכה']].map(([a, b]) => `<div><div class="num">${a}</div><span>${b}</span></div>`).join('')}</div>
  ${hrs.length > 10 ? `<h2>דופק</h2>${hrChart(full.samples)}` : ''}
  ${full.kms && full.kms.length ? `<h2>קילומטרים</h2><div class="rows">${full.kms.map((t, i) => `<div><span>ק״מ ${i + 1}</span><span class="num">${mmss(t)}</span></div>`).join('')}</div>` : ''}
  <button class="btn line sm" style="margin-top:28px" data-a="delAsk:${id}">למחוק את הריצה</button>`;
  view.scrollTop = 0; if (pts.length > 5) drawMap(pts, full);
};
const fb = {};
const fbForm = r => { fb.e = fb.p = null; return `<div style="background:var(--card);border-radius:14px;padding:18px 16px;margin:18px 0"><b>איך היה?</b><div class="pick c4" data-g="e">${['קל', 'טוב', 'קשה', 'קשה מדי'].map((t, i) => `<button data-a="fb:e:${i + 1}">${t}</button>`).join('')}</div><b>כאב?</b><div class="pick c3" data-g="p">${['אין', 'קל', 'משמעותי'].map((t, i) => `<button data-a="fb:p:${i}">${t}</button>`).join('')}</div><button class="btn dark sm" data-a="sendFb:${r.id}">לעדכן את התוכנית</button></div>`; };
ACT.fb = (g, v, b) => { fb[g] = +v; b.parentNode.querySelectorAll('button').forEach(x => x.classList.toggle('on', x === b)); };
ACT.sendFb = id => { if (fb.e == null || fb.p == null) { N.vibrate(60); return openSheet(`<h1>חסר סימון</h1><p style="margin:10px 0 20px">סמן גם איך היה וגם אם כאב. לפי זה נקבעת הריצה הבאה.</p><button class="btn dark" data-a="close">הבנתי</button>`); } const r = S.runs.find(x => x.id === id); r.effort = fb.e; r.painLevel = fb.p; if (r.demo) { const c = JSON.parse(JSON.stringify(S)); r.result = P.feedback(c, { ...r, meta: { key: P.session(c).key } }, fb.e, fb.p); } else r.result = P.feedback(S, r, fb.e, fb.p); save(); ACT.run(id); };
ACT.back = () => { tab = 'log'; render(); };
ACT.delAsk = id => openSheet(`<h1>למחוק?</h1><p style="margin:10px 0 20px">הריצה תימחק מהיומן ואי אפשר לשחזר אותה.</p><button class="btn" data-a="del:${id}">למחוק</button><button class="btn line" data-a="close">ביטול</button>`);
ACT.del = id => { N.deleteRun(id); S.runs = S.runs.filter(r => r.id !== id); save(); closeSheet(); ACT.back(); };
const TILES = () => L.tileLayer('https://tile.openstreetmap.org/{z}/{x}/{y}.png', { maxZoom: 19, attribution: '© OpenStreetMap' });
const routeText = q => q.kind === 'laps' ? [`${q.laps === 1 ? 'סיבוב מלא אחד' : q.laps + ' סיבובים מלאים'}`, `${q.lapLen} מטר לסיבוב${q.extra > 60 ? `, ועוד ${q.extra} מטר אחרי האחרון` : ''}`] : q.kind === 'back' ? ['הלוך ושוב', `הסתובבת אחרי ${km(q.out)} ק״מ, בדקה ${mmss(q.turnT)}`] : q.kind === 'loop' ? ['סיבוב אחד', 'חזרת לנקודת ההתחלה'] : ['מנקודה לנקודה', 'התחלה וסיום במקומות שונים'];
function mapBlock(full, pts) {
  const q = Route.analyze(pts), [a, b] = routeText(q);
  return `<h2>המסלול שעשית</h2><p><b>${a}</b><br><span class="mute">${b}</span></p>
  <div id="mapwrap"><div class="map" id="map"></div><div class="scrub"><div class="now"><span id="stime"></span><span id="sinfo"></span></div><input type="range" id="scrub" min="0" max="${pts.length - 1}" value="${pts.length - 1}" aria-label="איפה הייתי בכל רגע"><div class="now small mute"><span>גרור כדי לראות איפה היית</span><button class="link" data-a="mapbig" id="mapbig">מסך מלא</button></div></div></div>
  ${q.splits && q.splits.length > 1 ? `<h2>זמני סיבוב</h2><div class="rows" style="margin-bottom:20px">${q.splits.map((t, i) => `<div><span>סיבוב ${i + 1}</span><span class="num">${mmss(t)}</span></div>`).join('')}</div>` : ''}`;
}
const pin = (ll, t, c) => L.marker(ll, { icon: L.divIcon({ className: '', html: `<span class="pin" style="background:${c}">${t}</span>`, iconSize: [0, 0] }), interactive: false });
function trace(m, p, arrows) {
  const all = p.map(s => [s[1], s[2]]), g = L.featureGroup().addTo(m); if (!all.length) return g;
  L.polyline(all, { color: '#fff', weight: 9 }).addTo(g);
  let cur = [all[0]]; for (let i = 1; i < p.length; i++) { cur.push(all[i]); if (i === p.length - 1 || p[i + 1][5] !== p[i][5]) { L.polyline(cur, { color: p[i][5] ? '#C93A22' : '#1F5FA8', weight: 5 }).addTo(g); cur = [all[i]]; } }
  if (arrows) { const tot = p[p.length - 1][4] - p[0][4], gap = Math.max(120, tot / 14); let nx = p[0][4] + gap / 2;
    for (let i = 3; i < p.length - 3; i++) if (p[i][4] >= nx) { nx += gap; const a = all[i - 3], b = all[i + 3], ang = Math.atan2((b[1] - a[1]) * Math.cos(a[0] * Math.PI / 180), b[0] - a[0]) * 180 / Math.PI; L.marker(all[i], { icon: L.divIcon({ className: '', html: `<svg width="18" height="18" viewBox="-9 -9 18 18" style="transform:rotate(${ang.toFixed(0)}deg)"><path d="M0-7L6 6L0 3L-6 6Z" fill="#15202B" stroke="#fff" stroke-width="1.5"/></svg>`, iconSize: [18, 18], iconAnchor: [9, 9] }), interactive: false }).addTo(g); } }
  return g;
}
function drawMap(p, full) {
  map = L.map('map', { zoomControl: false }); TILES().addTo(map); const g = trace(map, p, true), q = Route.analyze(p), F = p[0], E = p[p.length - 1], same = map.distance([F[1], F[2]], [E[1], E[2]]) < 35;
  const fit = () => map.fitBounds(g.getBounds(), { padding: [34, 34], maxZoom: 18 }); fit(); map.fitRoute = fit;
  if (same) pin([F[1], F[2]], 'התחלה וסיום', '#22705A').addTo(map); else { pin([F[1], F[2]], 'התחלה', '#22705A').addTo(map); pin([E[1], E[2]], 'סיום', '#15202B').addTo(map); }
  if (q.kind === 'back') { const t = p.find(s => s[0] >= q.turnT); t && pin([t[1], t[2]], 'כאן הסתובבת', '#7A5A00').addTo(map); }
  const dot = L.circleMarker([E[1], E[2]], { radius: 9, color: '#15202B', weight: 3, fillColor: '#FFD34D', fillOpacity: 1 }).addTo(map), sc = $('#scrub');
  const move = () => { const s = p[+sc.value]; dot.setLatLng([s[1], s[2]]); $('#stime').textContent = 'דקה ' + mmss(s[0]); $('#sinfo').textContent = `${km(s[4])} ק״מ${s[3] ? ' · דופק ' + s[3] : ''} · ${s[5] ? 'ריצה' : 'הליכה'}`; if (!map.getBounds().contains(dot.getLatLng())) map.panTo(dot.getLatLng()); };
  sc.addEventListener('input', move); move();
}
ACT.mapbig = () => { const w = $('#mapwrap'), on = w.classList.toggle('big'); $('#mapbig').textContent = on ? 'סגירה' : 'מסך מלא'; map.invalidateSize(); map.fitRoute(); };

/* מפה חיה בזמן הריצה */
let lm = null, lp = [], lg = null, lt = 0;
ACT.lmap = () => { const el = $('.live'), on = !el.dataset.map; if (on) el.dataset.map = 1; else delete el.dataset.map; $('#lmbtn').textContent = on ? 'שעון' : 'מפה'; if (on && !lm) { lm = L.map('lmap', { zoomControl: false }); lm.setView([32.08, 34.82], 16); TILES().addTo(lm); } if (on) { lm.invalidateSize(); lt = 0; drawLive(); } };
function drawLive() {
  if (!lm || Date.now() - lt < 3000) return; lt = Date.now();
  const add = J(N.path(lp.length)); if (Array.isArray(add)) lp.push(...add); const p = lp.filter(s => s[1] != null); if (!p.length) { $('#lapn').textContent = 'מחכה למיקום'; return; }
  if (lg) lm.removeLayer(lg); lg = trace(lm, p, false); const F = p[0], E = p[p.length - 1]; pin([F[1], F[2]], 'התחלה', '#22705A').addTo(lg); L.circleMarker([E[1], E[2]], { radius: 9, color: '#15202B', weight: 3, fillColor: '#FFD34D', fillOpacity: 1 }).addTo(lg); lm.setView([E[1], E[2]]);
  const q = Route.analyze(p); $('#lapn').textContent = q.kind === 'laps' ? routeText(q)[0] : '';
}
function hrChart(sm) {
  const s = sm.filter(x => x[3] > 0), T = sm[sm.length - 1][0], lo = Math.min(...s.map(x => x[3])) - 5, hi = Math.max(...s.map(x => x[3])) + 5, X = t => 34 + t / T * 292, Y = h => 128 - (h - lo) / (hi - lo) * 116;
  let bands = '', st = null; sm.forEach((x, i) => { if (x[5] && st == null) st = x[0]; if (st != null && (!x[5] || i === sm.length - 1)) { bands += `<rect x="${X(st)}" y="8" width="${Math.max(1, X(x[0]) - X(st))}" height="120" fill="#C93A22" opacity=".13"/>`; st = null; } });
  const g = [Math.ceil(lo / 20) * 20, Math.floor(hi / 20) * 20];
  return `<svg viewBox="0 0 330 150" style="width:100%;direction:ltr">${bands}${[...new Set(g)].map(v => `<line x1="34" x2="326" y1="${Y(v)}" y2="${Y(v)}" stroke="#D3DBDE"/><text x="28" y="${Y(v) + 5}" font-size="13" text-anchor="end" fill="#566573">${v}</text>`).join('')}<polyline fill="none" stroke="#15202B" stroke-width="2" points="${s.map(x => X(x[0]).toFixed(1) + ',' + Y(x[3]).toFixed(1)).join(' ')}"/><text x="34" y="146" font-size="13" fill="#566573">0:00</text><text x="326" y="146" font-size="13" text-anchor="end" fill="#566573">${mmss(T)}</text></svg><p class="small mute">הרקע האדום הוא קטעי הריצה.</p>`;
}

/* ---- פתיחה ראשונה ---- */
function onboard() {
  const ob = { a: null }; $('#tabs').innerHTML = '';
  view.innerHTML = `<h1>נתחיל<br>מאיפה שאתה</h1><p style="margin:14px 0 24px">כמה זמן אתה מצליח לרוץ היום ברצף, בקצב שאפשר לדבר בו?</p>
  <div class="pick" id="ab">${[['פחות משתי דקות, או לא יודע', 0], ['בערך חמש דקות', 2], ['בערך עשר דקות', 5], ['עשרים דקות ומעלה', 8]].map(([t, l]) => `<button data-a="ab:${l}">${t}</button>`).join('')}</div>
  <div class="rows"><label><span><b>גיל</b></span><input id="oa" type="number" inputmode="numeric" value="${S.profile.age}"></label><label><span><b>משקל</b><span class="small mute">לחישוב קלוריות</span></span><input id="ow" type="number" inputmode="numeric" placeholder="ק״ג"></label></div>
  <p class="mute small" style="margin:16px 0">יש לך מחלת לב, כאבים בחזה או סחרחורות במאמץ? קודם לדבר עם רופא. ואם זה קורה תוך כדי ריצה: עוצרים ופונים לעזרה, גם אם המאמן אומר שהכול בסדר.</p><button class="btn" data-a="obDone">לתוכנית שלי</button>`;
  ACT.ab = (l, b) => { ob.a = +l; $('#ab').querySelectorAll('button').forEach(x => x.classList.toggle('on', x === b)); };
  ACT.obDone = () => { const a = +$('#oa').value, w = +$('#ow').value; if (a >= 14 && a <= 90) S.profile.age = a; if (w >= 35 && w <= 200) { S.profile.weight = w; S.weightManual = true; } S.level = ob.a || 0; S.onboarded = true; save(); render(); };
}
window.goBack = () => { if (!sheet.hidden) { closeSheet(); return true; } if ($('.live')) return false; if ($('#share')) { ACT.shclose(); return true; } if ($('#mapwrap.big')) { ACT.mapbig(); return true; } if (openRun) { ACT.back(); return true; } if (tab !== 'today') { ACT.go('today'); return true; } return false; };
window.onResumeApp = () => { if ((tab === 'settings' || $('#pre')) && J(N.hr()).status === 'noperm' && J(N.perms()).ble) N.hrStart(); if (J(N.live()).on) { if (!$('.live')) live(); } else if (S.onboarded && S.health) N.healthRead(); };
N.bars(true); N.voice(S.profile.phoneVoice, S.profile.verbosity);
if (J(N.live()).on) { render(); live(); } else { const id = syncRuns(); S.onboarded ? render() : onboard(); if (id && S.onboarded) setTimeout(() => ACT.run(id)); if (S.health) N.healthRead(); }
