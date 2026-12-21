const { ready, store, id, send } = require('./_lib');

const TIME = /^([01]\d|2[0-3]):[0-5]\d$/;
const MAX = 10; // mehr Geraete braucht diese App nicht

module.exports = async (req, res) => {
  if (req.method !== 'POST') return res.status(405).json({ error: 'POST erwartet' });
  const b = req.body || {};
  const sub = b.subscription;
  if (!sub || typeof sub.endpoint !== 'string' || !sub.endpoint.startsWith('https://') || sub.endpoint.length > 1000 ||
      !sub.keys || typeof sub.keys.p256dh !== 'string' || typeof sub.keys.auth !== 'string' ||
      !TIME.test(b.am) || !TIME.test(b.pm)) return res.status(400).json({ error: 'Ungültige Daten' });
  let tz = 'Europe/Vienna';
  try { if (b.tz) { new Intl.DateTimeFormat('en', { timeZone: b.tz }); tz = b.tz; } } catch (e) { /* Standard */ }
  try {
    const data = await ready();
    const key = id(sub.endpoint);
    if (!data.subs[key] && Object.keys(data.subs).length >= MAX) return res.status(429).json({ error: 'Zu viele Geräte' });
    data.subs[key] = { subscription: { endpoint: sub.endpoint, keys: { p256dh: sub.keys.p256dh, auth: sub.keys.auth } },
      am: b.am, pm: b.pm, tz, last: (data.subs[key] || {}).last || {} };
    await store(data);
    if (b.test) await send(data, key, 'test');
    res.status(200).json({ ok: true });
  } catch (e) {
    console.error(e);
    res.status(500).json({ error: 'Das hat nicht geklappt' });
  }
};
