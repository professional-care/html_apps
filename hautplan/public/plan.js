/* Planlogik: laeuft im Fenster und im Service Worker. Keine DOM-Zugriffe. */
(function (g) {
  'use strict';

  var GEL = { 1: [3], 2: [2, 4], 3: [2, 4, 6] };      // Abende: Mi | Di, Do | Di, Do, Sa
  var SUS = { 1: [5], 2: [3, 5], 3: [3, 5, 0] };      // Morgen: Fr | Mi, Fr | Mi, Fr, So
  var MAX_LEVEL = 3;
  var DOW = ['So', 'Mo', 'Di', 'Mi', 'Do', 'Fr', 'Sa'];

  function parse(s) { var p = s.split('-'); return new Date(+p[0], +p[1] - 1, +p[2], 12); }
  function fmt(d) {
    return d.getFullYear() + '-' + ('0' + (d.getMonth() + 1)).slice(-2) + '-' + ('0' + d.getDate()).slice(-2);
  }
  function add(s, n) { var d = parse(s); d.setDate(d.getDate() + n); return fmt(d); }
  function dow(s) { return parse(s).getDay(); }
  function diff(a, b) { return Math.round((parse(a) - parse(b)) / 864e5); }
  function monday(s) { return add(s, -((dow(s) + 6) % 7)); }
  function isoWeek(s) {
    var d = parse(s); d.setDate(d.getDate() + 3 - ((d.getDay() + 6) % 7)); // Donnerstag der Woche
    var jan4 = new Date(d.getFullYear(), 0, 4, 12);
    return 1 + Math.round(((d - jan4) / 864e5 - 3 + ((jan4.getDay() + 6) % 7)) / 7);
  }

  function defaults(start) {
    return {
      v: 1,
      start: start,
      parity: 'even',                       // Papa-Wochenende in geraden Kalenderwochen
      levels: [{ from: monday(start), gel: 1, sus: 1 }],
      overrides: {},                        // Datum -> 'mama' | 'papa' (wo er an dem Abend schlaeft)
      log: {},                              // Datum -> { gel, sus, amCream, pmCream, check:{r,t,b,note} }
      weeks: {},                            // Montag -> { decision, at }
      pauseUntil: null,
      control: null,
      times: { am: '06:45', pm: '20:00' },
      push: false
    };
  }

  function eveningAt(st, date) {
    if (st.overrides[date]) return st.overrides[date];
    var w = dow(date);
    if (w === 1) return 'papa';
    if (w === 5 || w === 6 || w === 0) {
      var even = isoWeek(date) % 2 === 0;
      return even === (st.parity === 'even') ? 'papa' : 'mama';
    }
    return 'mama';
  }
  function morningAt(st, date) { return eveningAt(st, add(date, -1)); }

  function levelAt(st, date) {
    var cur = st.levels[0];
    for (var i = 0; i < st.levels.length; i++) if (st.levels[i].from <= date) cur = st.levels[i];
    return cur;
  }
  function isPaused(st, date) { return !!st.pauseUntil && date <= st.pauseUntil; }

  function planned(st, date) {
    var L = levelAt(st, date), w = dow(date), active = date >= st.start;
    return {
      gel: active && GEL[L.gel].indexOf(w) >= 0,
      sus: active && SUS[L.sus].indexOf(w) >= 0
    };
  }

  function day(st, date) {
    var p = planned(st, date), am = morningAt(st, date), pm = eveningAt(st, date);
    var paused = isPaused(st, date), y = add(date, -1), py = planned(st, y);
    var yGel = py.gel && eveningAt(st, y) === 'mama' && !isPaused(st, y);
    var ySus = py.sus && morningAt(st, y) === 'mama' && !isPaused(st, y);
    return {
      date: date, active: date >= st.start, am: am, pm: pm, paused: paused,
      level: levelAt(st, date),
      susDue: p.sus && am === 'mama' && !paused,
      gelDue: p.gel && pm === 'mama' && !paused,
      susBlocked: p.sus && am !== 'mama',
      gelBlocked: p.gel && pm !== 'mama',
      checkDue: date >= st.start && (yGel || ySus),
      log: st.log[date] || {}
    };
  }

  function weekNo(st, date) { return Math.floor(diff(monday(date), monday(st.start)) / 7) + 1; }

  function weekSummary(st, mon) {
    var s = { monday: mon, no: weekNo(st, mon), level: levelAt(st, mon),
      gelPlanned: 0, gelDone: 0, susPlanned: 0, susDone: 0, checks: 0,
      max: { r: 0, t: 0, b: 0 }, worst: 0, days: [] };
    for (var i = 0; i < 7; i++) {
      var d = day(st, add(mon, i)); s.days.push(d);
      if (d.gelDue) { s.gelPlanned++; if (d.log.gel) s.gelDone++; }
      if (d.susDue) { s.susPlanned++; if (d.log.sus) s.susDone++; }
      var c = d.log.check;
      if (c) { s.checks++; ['r', 't', 'b'].forEach(function (k) { s.max[k] = Math.max(s.max[k], c[k] || 0); }); }
    }
    s.worst = Math.max(s.max.r, s.max.t, s.max.b);
    return s;
  }

  function recommend(st, mon) {
    var s = weekSummary(st, mon), L = s.level;
    if (s.worst >= 3) return { decision: 'down', reason: 'Die Haut war diese Woche stark gereizt. Eine Stufe zurück und gut eincremen.' };
    if (s.worst === 2) return { decision: 'hold', reason: 'Die Haut hat deutlich reagiert. Stufe halten, bis sie sich beruhigt.' };
    if (s.checks === 0) return { decision: 'hold', reason: 'Es gibt keinen Hautcheck aus dieser Woche. Ohne Daten lieber halten.' };
    if (s.gelDone < s.gelPlanned || s.susDone < s.susPlanned) return { decision: 'hold', reason: 'Nicht alle Anwendungen gemacht. Erst die Stufe eine Woche sauber durchziehen.' };
    if (s.gelDone + s.susDone === 0) return { decision: 'hold', reason: 'Diese Woche gab es keine Anwendung.' };
    if (L.gel >= MAX_LEVEL && L.sus >= MAX_LEVEL) return { decision: 'hold', reason: 'Höchste Stufe erreicht. Mehr geht erst nach dem Kontrolltermin.' };
    return { decision: 'up', reason: 'Die Haut verträgt es gut. Du kannst eine Stufe höher gehen.' };
  }

  function clamp(n) { return Math.max(1, Math.min(MAX_LEVEL, n)); }
  function setLevel(st, from, gel, sus) {
    st.levels = st.levels.filter(function (l) { return l.from < from; });
    st.levels.push({ from: from, gel: clamp(gel), sus: clamp(sus) });
  }
  function decide(st, mon, decision, at) {
    var L = levelAt(st, mon), step = decision === 'up' ? 1 : decision === 'down' ? -1 : 0;
    setLevel(st, add(mon, 7), L.gel + step, L.sus + step);
    st.weeks[mon] = { decision: decision, at: at };
  }

  /* Welche Woche wartet auf den Wochencheck? */
  function pendingWeek(st, today) {
    var first = monday(st.start), cur = monday(today), prev = add(cur, -7);
    if (prev >= first && !st.weeks[prev]) return prev;
    if (dow(today) === 0 && !st.weeks[cur]) return cur;
    return null;
  }

  function slotMessage(st, date, slot) {
    var d = day(st, date);
    if (!d.active) return { title: 'Hautplan', body: 'Dein Plan startet bald. Schau kurz rein.', go: 'heute' };
    if (slot === 'am') {
      if (d.susDue && !d.log.sus) return { title: 'Heute früh: Suspension', body: 'Unter der Dusche auftragen, 1 bis 5 Minuten einwirken lassen, gründlich abwaschen. Danach eincremen.', go: 'am' };
      if (d.checkDue && !d.log.check) return { title: 'Kurzer Hautcheck', body: 'Wie geht es deiner Haut heute? Zehn Sekunden, dann eincremen.', go: 'check' };
      return { title: 'Guten Morgen', body: 'Eincremen nicht vergessen.', go: 'am' };
    }
    if (d.gelDue && !d.log.gel) return { title: 'Heute Abend: Gel', body: 'Gesicht waschen, gut abtrocknen, erbsengroße Menge dünn auftragen. Danach eincremen.', go: 'pm' };
    if (pendingWeek(st, date)) return { title: 'Wochencheck', body: 'Kurz anschauen, wie die Woche war, und die nächste Stufe festlegen.', go: 'week' };
    return { title: 'Guten Abend', body: 'Eincremen nicht vergessen.', go: 'pm' };
  }

  g.Plan = {
    GEL: GEL, SUS: SUS, MAX_LEVEL: MAX_LEVEL, DOW: DOW,
    parse: parse, fmt: fmt, add: add, dow: dow, diff: diff, monday: monday, isoWeek: isoWeek,
    defaults: defaults, eveningAt: eveningAt, morningAt: morningAt, levelAt: levelAt, isPaused: isPaused,
    day: day, weekNo: weekNo, weekSummary: weekSummary, recommend: recommend,
    setLevel: setLevel, decide: decide, pendingWeek: pendingWeek, slotMessage: slotMessage
  };
})(typeof self !== 'undefined' ? self : globalThis);
