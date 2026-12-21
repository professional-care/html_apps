// Ausloeser fuer die Erinnerungen.
//   /api/tick            prueft die Uhrzeit: sendet, sobald die eingestellte Zeit erreicht ist
//                        (dafuer alle paar Minuten aufrufen: Vercel Pro oder Mac Mini)
//   /api/tick?slot=am    sendet die Morgen-Erinnerung sofort (ein Aufruf pro Tag, Vercel Hobby)
// Pro Tag und Tageszeit geht hoechstens eine Nachricht raus.
const { ready, store, send, localNow } = require('./_lib');

const WINDOW = 180; // Minuten, in denen eine verpasste Erinnerung noch nachgeholt wird
const mins = (t) => +t.slice(0, 2) * 60 + +t.slice(3);

module.exports = async (req, res) => {
  const secret = process.env.CRON_SECRET;
  const given = (req.headers.authorization || '').replace(/^Bearer /, '');
  if (!secret || given !== secret) return res.status(401).json({ error: 'Nicht erlaubt' });
  const forced = ['am', 'pm'].includes(req.query.slot) ? req.query.slot : null;
  try {
    const data = await ready();
    const before = JSON.stringify(data.subs);
    let sent = 0;
    for (const key of Object.keys(data.subs)) {
      const rec = data.subs[key], now = localNow(rec.tz);
      rec.last = rec.last || {};
      for (const slot of forced ? [forced] : ['am', 'pm']) {
        if (!data.subs[key] || rec.last[slot] === now.date) continue;
        const late = now.minutes - mins(rec[slot]);
        if (!forced && (late < 0 || late > WINDOW)) continue;
        if (await send(data, key, slot)) { rec.last[slot] = now.date; sent++; }
      }
    }
    if (JSON.stringify(data.subs) !== before) await store(data);
    res.status(200).json({ ok: true, sent });
  } catch (e) {
    console.error(e);
    res.status(500).json({ error: 'Das hat nicht geklappt' });
  }
};
