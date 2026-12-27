/* התוכנית וההתקדמות. בלי DOM, כדי שאפשר יהיה לבדוק ב-node */
(function (g) {
  const m = 60;
  const LEVELS = [
    [8, 1 * m, 2 * m], [8, 1.5 * m, 2 * m], [7, 2 * m, 2 * m], [6, 3 * m, 2 * m], [5, 4 * m, 2 * m], [4, 5 * m, 2 * m], [4, 6 * m, 2 * m],
    [3, 8 * m, 2 * m], [3, 10 * m, 2 * m], [2, 15 * m, 2 * m], [1, 20 * m, 0], [1, 25 * m, 0], [1, 30 * m, 0],
  ].map(([reps, run, walk], i) => ({ n: i + 1, reps, run, walk }));
  const NEED = 3;
  const mins = s => s === 60 ? 'דקה' : s === 90 ? 'דקה וחצי' : s === 120 ? 'שתי דקות' : s / 60 + ' דקות';
  const levelTitle = l => l.reps > 1 ? `${mins(l.run)} ריצה, ${mins(l.walk)} הליכה` : `${l.run / 60} דקות ריצה ברצף`;

  function levelSession(i) {
    const l = LEVELS[i], st = [{ t: 'warm', s: 300 }];
    for (let r = 0; r < l.reps; r++) { st.push({ t: 'run', k: 'easy', s: l.run }); if (r < l.reps - 1) st.push({ t: 'walk', s: l.walk }); }
    st.push({ t: 'cool', s: 300 });
    return { key: 'L' + l.n, title: levelTitle(l), sub: l.reps > 1 ? `${l.reps} סיבובים, ${l.reps * l.run / 60} דקות ריצה בסך הכול` : 'קצב שאפשר לדבר בו', steps: st, why: WHY[i] };
  }
  const WHY = [
    'הלב מסתגל מהר, הגידים לאט. מתחילים קצר כדי שהרגליים יעמדו בקצב.', 'מאריכים מעט את הריצה, ההליכה נשארת.', 'ריצה והליכה שוות. שים לב כמה מהר הדופק יורד.',
    'הפעם הראשונה שרצים יותר משהולכים.', 'שומרים על קצב שיחה גם בדקה הרביעית.', 'חמש דקות זה כבר קצב יציב. תן לו להתייצב.', 'פחות עצירות, אותו מאמץ.',
    'שמונה דקות ברצף. מכאן הראש עובד קשה יותר מהרגליים.', 'חצי שעת ריצה, עם שתי הפסקות.', 'הפסקה אחת באמצע וזהו.', 'ריצה ראשונה בלי הליכה באמצע.', 'עוד חמש דקות, באותו קצב.', 'חצי שעה ברצף. זאת הייתה המטרה.'];

  // אחרי חצי שעה ברצף: סבב של שלוש ריצות בשבוע, עם שבוע קל כל שבוע רביעי
  function advanced(k) {
    const week = Math.floor(k / 3), slot = k % 3, block = Math.floor(week / 4), rest = week % 4 === 3;
    const warm = { t: 'warm', s: 300 }, cool = { t: 'cool', s: 300 }, run = (s, kind = 'easy') => ({ t: 'run', k: kind, s }), walk = s => ({ t: 'walk', s });
    const rep = (n, a, b) => { const o = []; for (let i = 0; i < n; i++) { o.push(a); if (i < n - 1 || b.t === 'run') o.push(b); } return o; };
    if (slot === 0) return rest
      ? { key: 'EASY', title: '25 דקות קלות', sub: 'שבוע קל', steps: [warm, run(1500), cool], why: 'כל שבוע רביעי מורידים עומס. שם הגוף מתחזק.' }
      : { key: 'STRIDES', title: 'ריצה קלה והאצות', sub: '20 דקות קלות ואז 6 האצות של 20 שניות', steps: [warm, run(1200), ...rep(6, run(20, 'fast'), walk(75)), cool], why: 'האצות קצרות מלמדות את הרגליים לזוז מהר בלי להעמיס.' };
    if (slot === 1) {
      if (rest) return { key: 'EASY', title: '30 דקות קלות', sub: 'שבוע קל', steps: [warm, run(1800), cool], why: 'קצב שיחה מתחילתה ועד סופה.' };
      const q = week % 4;
      if (q === 0) return { key: 'HILLS', title: 'עליות', sub: '6 עליות של 45 שניות', steps: [warm, run(600), ...rep(6, run(45, 'hill'), walk(90)), cool], why: 'עלייה בונה כוח וקפיצה עם פחות זעזוע מריצה מהירה במישור.' };
      if (q === 1) return { key: 'TEMPO', title: 'קצב מאתגר', sub: '3 קטעים של 6 דקות', steps: [warm, run(300), ...rep(3, run(360, 'tempo'), walk(120)), cool], why: 'קצב שאפשר להגיד בו כמה מילים, לא משפט שלם.' };
      return { key: 'INTERVALS', title: 'אינטרוולים', sub: '8 קטעים מהירים של דקה', steps: [warm, run(300), ...rep(8, run(60, 'fast'), walk(90)), cool], why: 'מעלה את צריכת החמצן המרבית. חזק, אבל לא ספרינט.' };
    }
    const long = Math.min(4200, 2100 + (block * 2 + Math.min(week % 4, 2)) * 300);
    const s = rest ? 2100 : long;
    return { key: 'LONG', title: `ריצה ארוכה, ${s / 60} דקות`, sub: 'לאט יותר מהרגיל', steps: [warm, run(s), cool], why: 'זאת הריצה שבונה סיבולת. לאט זה נכון.' };
  }

  const fresh = () => ({ v: 1, onboarded: false, profile: { age: 28, weight: 75, hrRest: 60, hrMax: 0, verbosity: 1, phoneVoice: false }, level: 0, stars: 0, easy: 0, hardStreak: 0, adv: 0, notBefore: 0, runs: [], strength: [] });
  const isAdv = s => s.level >= LEVELS.length;
  const session = s => isAdv(s) ? advanced(s.adv) : levelSession(s.level);
  const hrMax = p => p.hrMax || Math.round(208 - 0.7 * p.age);
  const reserve = (p, f) => Math.round(p.hrRest + f * (hrMax(p) - p.hrRest));
  const day = t => { const d = new Date(t); return new Date(d.getFullYear(), d.getMonth(), d.getDate()).getTime(); };
  const addDays = (t, n) => { const d = new Date(day(t)); d.setDate(d.getDate() + n); return d.getTime(); };

  /** effort: 1 קל, 2 טוב, 3 קשה, 4 קשה מדי. pain: 0 אין, 1 קל, 2 משמעותי. מחזיר הסבר למשתמש */
  function feedback(s, run, effort, pain) {
    const key = run.meta && run.meta.key, wasLevel = key && key[0] === 'L' && key !== 'LONG';
    const current = session(s).key === key;
    const done = run.planned ? run.runSec / run.planned : 0;
    s.notBefore = addDays(run.start, 2);
    if (pain === 2) {
      s.notBefore = addDays(run.start, 5); s.stars = 0; s.easy = 0; s.hardStreak = 0;
      if (wasLevel && current && s.level > 0) s.level--;
      return { tone: 'stop', title: 'קודם שזה יעבור', text: 'לא רצים עד שאפשר ללכת מהר בלי כאב, ולפחות חמישה ימים. אם זה לא משתפר בתוך שבוע, או אם יש נפיחות או כאב בנקודה אחת בעצם, כדאי להיבדק.' };
    }
    if (pain === 1) { s.notBefore = addDays(run.start, 3); s.easy = 0; return { tone: 'hold', title: 'נשארים באותו שלב', text: 'שני ימי מנוחה במקום אחד. אם הכאב חוזר בריצה הבאה באותו מקום, תסמן "כאב משמעותי".' }; }
    if (!current) return { tone: 'ok', title: 'נרשם', text: 'הריצה נשמרה ביומן.' };
    if (!wasLevel) {
      if (done < 0.6 || effort === 4) return { tone: 'hold', title: 'חוזרים על האימון הזה', text: 'לא נורא. בפעם הבאה להתחיל לאט יותר.' };
      s.adv++; return { tone: 'up', title: 'הלאה', text: 'האימון הבא: ' + session(s).title + '.' };
    }
    const hard = effort === 4 || done < 0.8 || run.early >= 2 || run.ended;
    if (hard) {
      s.easy = 0; s.hardStreak++;
      if (s.hardStreak >= 2 && s.level > 0) { s.level--; s.stars = 1; s.hardStreak = 0; return { tone: 'hold', title: 'יורדים שלב אחד', text: 'שתי ריצות קשות ברצף. שבוע בשלב הקודם יעשה לך טוב יותר מלהתעקש.' }; }
      return { tone: 'hold', title: 'חוזרים על השלב', text: run.early >= 2 ? 'הדופק טיפס מהר מדי. בפעם הבאה לרוץ לאט עד שזה מרגיש כמעט מצחיק.' : 'הריצה הזאת לא נספרת להתקדמות, אבל היא בנתה כושר.' };
    }
    s.hardStreak = 0; s.stars++; s.easy = effort === 1 ? s.easy + 1 : 0;
    if (s.stars >= NEED || s.easy >= 2) {
      const fast = s.stars < NEED; s.level++; s.stars = 0; s.easy = 0;
      if (isAdv(s)) return { tone: 'up', title: 'חצי שעה ברצף. הגעת.', text: 'מכאן האפליקציה עוברת לאימונים מגוונים: האצות, עליות, קצב וריצה ארוכה.' };
      return { tone: 'up', title: 'עלית לשלב ' + (s.level + 1), text: (fast ? 'שתי ריצות קלות ברצף, אז מתקדמים מוקדם. ' : '') + 'הבא: ' + levelTitle(LEVELS[s.level]) + '.' };
    }
    const n = NEED - s.stars;
    return { tone: 'ok', title: 'נספר', text: n === 1 ? 'עוד ריצה טובה אחת ועולים שלב.' : `עוד ${n} ריצות טובות ועולים שלב.` };
  }

  function vo2(run, p) {
    let w = 0, sum = 0;
    for (const s of run.segs || []) {
      if (s.t !== 'run' || s.s < 180 || !s.hr || s.d < 200) continue;
      const v = s.d / s.s * 60, f = (s.hr - p.hrRest) / (hrMax(p) - p.hrRest);
      if (f < 0.45 || f > 0.97) continue;
      const x = 0.2 * v / f + 3.5; sum += x * s.s; w += s.s;
    }
    const r = w ? sum / w : 0; return r > 18 && r < 80 ? Math.round(r) : 0;
  }
  const beats = r => r.runHr && r.runDist > 300 ? Math.round(r.runHr * r.runSec / 60 / (r.runDist / 1000)) : 0;

  function readiness(s, now, health) {
    const out = [];
    if (s.notBefore && day(now) < s.notBefore) {
      const d = Math.round((s.notBefore - day(now)) / 864e5);
      out.push({ k: 'rest', text: d === 1 ? 'היום מנוחה. הריצה הבאה מחר.' : `מנוחה. הריצה הבאה בעוד ${d === 2 ? 'יומיים' : d + ' ימים'}.` });
    }
    if (health && health.sleepMin && health.sleepMin < 330) out.push({ k: 'sleep', text: `ישנת ${Math.floor(health.sleepMin / 60)}:${String(health.sleepMin % 60).padStart(2, '0')} שעות. אם יוצאים, לאט מהרגיל.` });
    if (health && health.lows && health.lows.length >= 4) {
      const v = health.lows.map(x => x.v), last = v[v.length - 1], base = v.slice(0, -1).sort((a, b) => a - b)[Math.floor((v.length - 1) / 2)];
      if (last - base >= 7) out.push({ k: 'hr', text: 'הדופק במנוחה גבוה מהרגיל. יכול להיות עייפות או התחלה של מחלה. ריצה קלה או יום מנוחה.' });
    }
    return out;
  }

  const STRENGTH = [
    { name: 'בסיס', from: 0, note: 'בלי קפיצות. בונים שוקיים וקרסוליים שיחזיקו את הריצה.', items: [['עליות על קצות האצבעות', '3 × 12', 'לרדת לאט, שלוש שניות'], ['הרמת קצות הרגליים בישיבה או עמידה', '3 × 15', 'הגב לקיר, העקבים על הרצפה'], ['גשר ישבן', '3 × 12', 'לעצור שנייה למעלה'], ['עמידה על רגל אחת', '2 × 40 שניות לכל רגל', 'ברך מעט כפופה'], ['מכרע לאחור', '3 × 8 לכל רגל', 'גב זקוף']] },
    { name: 'קפיץ', from: 4, note: 'מתחילים לקפוץ, נמוך ורך.', items: [['קפיצות קטנות במקום על קצות האצבעות', '3 × 20', 'מגע קצר ברצפה, ברכיים כמעט ישרות'], ['נחיתה מהירה לחצי סקוואט', '3 × 5', 'לנחות בשקט ולהחזיק שתי שניות'], ['עליות על רגל אחת', '3 × 8 לכל רגל', 'אפשר להיעזר בקיר'], ['מכרע בולגרי', '3 × 8 לכל רגל', 'הרגל האחורית על ספסל'], ['פלאנק צד', '2 × 30 שניות לכל צד', 'אגן גבוה']] },
    { name: 'כוח מתפרץ', from: 9, note: 'קפיצות של ממש. רק כשאין כאבים, ולא ביום שאחרי ריצה קשה.', items: [['קפיצה לגובה', '4 × 4', 'מקסימום, דקה וחצי מנוחה'], ['קפיצה לרוחק ונחיתה רכה', '4 × 3', 'להחזיק את הנחיתה'], ['דילוגים מרגל לרגל', '3 × 10', 'לגובה, לא מהר'], ['קפיצות קטנות על רגל אחת', '3 × 12 לכל רגל', 'נמוך וקצבי'], ['סקוואט על רגל אחת לספסל', '3 × 6 לכל רגל', 'ירידה איטית']] },
  ];
  const strengthPhase = s => STRENGTH.filter(x => s.level >= x.from).pop();

  g.Plan = { LEVELS, NEED, levelTitle, levelSession, advanced, fresh, isAdv, session, hrMax, reserve, feedback, vo2, beats, readiness, STRENGTH, strengthPhase, day, addDays };
  if (typeof module !== 'undefined') module.exports = g.Plan;
})(typeof window !== 'undefined' ? window : globalThis);
