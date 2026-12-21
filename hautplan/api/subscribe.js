const { configure, id, put, send } = require('./_lib');

const TIME = /^([01]\d|2[0-3]):[0-5]\d$/;

module.exports = async (req, res) => {
  if (req.method !== 'POST') return res.status(405).json({ error: 'POST erwartet' });
  const b = req.body || {};
  const sub = b.subscription;
  if (!sub || typeof sub.endpoint !== 'string' || !sub.endpoint.startsWith('https://') || !sub.keys ||
      !TIME.test(b.am) || !TIME.test(b.pm)) return res.status(400).json({ error: 'Ungültige Daten' });
  let tz = 'Europe/Vienna';
  try { new Intl.DateTimeFormat('en', { timeZone: b.tz }); tz = b.tz || tz; } catch (e) { /* Standard */ }
  try {
    configure();
    const rec = { id: id(sub.endpoint), subscription: { endpoint: sub.endpoint, keys: sub.keys }, am: b.am, pm: b.pm, tz, last: {} };
    await put(rec);
    if (b.test) await send(rec, 'test');
    res.status(200).json({ ok: true });
  } catch (e) {
    res.status(500).json({ error: e.message });
  }
};
