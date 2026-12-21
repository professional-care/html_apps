const assert = require('assert');
require('../public/plan.js');
const P = globalThis.Plan;

// Kalenderwochen: 21.12.2026 ist KW 52, 28.12. ist KW 53, 4.1.2027 ist KW 1
assert.equal(P.isoWeek('2026-12-21'), 52);
assert.equal(P.isoWeek('2026-12-28'), 53);
assert.equal(P.isoWeek('2027-01-04'), 1);
assert.equal(P.monday('2026-12-27'), '2026-12-21');

const st = P.defaults('2026-12-22');
// Montag immer Papa; gerade KW: Fr bis So bei Papa
assert.equal(P.eveningAt(st, '2026-12-21'), 'papa');
assert.equal(P.eveningAt(st, '2026-12-22'), 'mama');
assert.equal(P.eveningAt(st, '2026-12-25'), 'papa');
assert.equal(P.eveningAt(st, '2026-12-27'), 'papa');
assert.equal(P.eveningAt(st, '2027-01-02'), 'mama');     // KW 53, ungerade
assert.equal(P.morningAt(st, '2026-12-29'), 'papa');     // Dienstag frueh
assert.equal(P.morningAt(st, '2026-12-25'), 'mama');     // Freitag frueh

// Stufe 1: Gel Mi abends, Suspension Fr morgens
assert.ok(P.day(st, '2026-12-23').gelDue);
assert.ok(!P.day(st, '2026-12-22').gelDue);
assert.ok(P.day(st, '2026-12-25').susDue);
assert.ok(P.day(st, '2026-12-24').checkDue);             // Morgen nach dem Gel
assert.ok(!P.day(st, '2026-12-16').gelDue);              // vor dem Start

// Stufe 3: Samstag nur am Mama-Wochenende
P.setLevel(st, '2026-12-21', 3, 3);
assert.ok(P.day(st, '2026-12-26').gelBlocked && !P.day(st, '2026-12-26').gelDue);
assert.ok(P.day(st, '2027-01-02').gelDue);
assert.ok(P.day(st, '2026-12-27').susBlocked);           // Sonntag frueh bei Papa
assert.ok(P.day(st, '2027-01-03').susDue);

// Ausnahme fuer einen Tag
st.overrides['2026-12-26'] = 'mama';
assert.ok(P.day(st, '2026-12-26').gelDue);

// Wochencheck
const s2 = P.defaults('2026-12-22');
assert.equal(P.recommend(s2, '2026-12-21').decision, 'hold');           // keine Daten
s2.log['2026-12-23'] = { gel: true };
s2.log['2026-12-24'] = { check: { r: 1, t: 1, b: 0 } };
s2.log['2026-12-25'] = { sus: true };
assert.equal(P.recommend(s2, '2026-12-21').decision, 'up');
s2.log['2026-12-26'] = { check: { r: 2, t: 0, b: 0 } };
assert.equal(P.recommend(s2, '2026-12-21').decision, 'hold');
s2.log['2026-12-26'].check.b = 3;
assert.equal(P.recommend(s2, '2026-12-21').decision, 'down');
assert.equal(P.pendingWeek(s2, '2026-12-26'), null);
assert.equal(P.pendingWeek(s2, '2026-12-27'), '2026-12-21');            // Sonntag
assert.equal(P.pendingWeek(s2, '2026-12-30'), '2026-12-21');            // nachholen
s2.log['2026-12-26'].check = { r: 1, t: 0, b: 0 };
P.decide(s2, '2026-12-21', 'up', '2026-12-27');
assert.deepEqual([P.levelAt(s2, '2026-12-28').gel, P.levelAt(s2, '2026-12-27').gel], [2, 1]);
assert.equal(P.pendingWeek(s2, '2026-12-30'), null);
assert.ok(P.day(s2, '2026-12-29').gelDue && P.day(s2, '2026-12-31').gelDue);   // Di, Do

// Pause
s2.pauseUntil = '2026-12-29';
assert.ok(!P.day(s2, '2026-12-29').gelDue && P.day(s2, '2026-12-31').gelDue);

// Texte
assert.match(P.slotMessage(P.defaults('2026-12-22'), '2026-12-23', 'pm').title, /Gel/);
assert.match(P.slotMessage(st, '2026-12-21', 'pm').body, /Dein Plan startet/);
assert.equal(P.slotMessage(P.defaults('2026-12-22'), '2026-12-23', 'pm').go, 'pm');
assert.equal(P.slotMessage(P.defaults('2026-12-22'), '2026-12-24', 'am').go, 'check');
assert.equal(P.slotMessage(P.defaults('2026-12-22'), '2026-12-27', 'pm').go, 'week');
console.log('Planlogik: alle Tests bestanden');
