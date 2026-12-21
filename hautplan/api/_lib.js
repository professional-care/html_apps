// Gemeinsame Helfer. Der Server kennt nur das Push-Abo und die zwei Uhrzeiten,
// keine Gesundheitsdaten: der Inhalt der Benachrichtigung entsteht am Geraet.
const crypto = require('crypto');
const webpush = require('web-push');

const KEY = 'hautplan:subs';
const url = process.env.KV_REST_API_URL || process.env.UPSTASH_REDIS_REST_URL;
const token = process.env.KV_REST_API_TOKEN || process.env.UPSTASH_REDIS_REST_TOKEN;

async function redis(...cmd) {
  if (!url || !token) throw new Error('Redis ist nicht konfiguriert');
  const r = await fetch(url, { method: 'POST', headers: { Authorization: `Bearer ${token}` }, body: JSON.stringify(cmd) });
  const j = await r.json();
  if (!r.ok || j.error) throw new Error(j.error || `Redis ${r.status}`);
  return j.result;
}

function configure() {
  webpush.setVapidDetails(process.env.VAPID_SUBJECT || 'mailto:admin@example.com',
    process.env.VAPID_PUBLIC_KEY, process.env.VAPID_PRIVATE_KEY);
}

const id = (endpoint) => crypto.createHash('sha256').update(endpoint).digest('hex').slice(0, 32);

async function all() {
  const flat = (await redis('HGETALL', KEY)) || [];
  const out = [];
  for (let i = 0; i < flat.length; i += 2) out.push({ id: flat[i], ...JSON.parse(flat[i + 1]) });
  return out;
}
const put = (rec) => { const { id: i, ...rest } = rec; return redis('HSET', KEY, i, JSON.stringify(rest)); };
const drop = (i) => redis('HDEL', KEY, i);

// Schickt eine Nachricht; abgelaufene Abos werden entfernt.
async function send(rec, slot) {
  try {
    await webpush.sendNotification(rec.subscription, JSON.stringify({ slot }), { TTL: 3 * 3600, urgency: 'high' });
    return true;
  } catch (e) {
    if (e.statusCode === 404 || e.statusCode === 410) await drop(rec.id);
    return false;
  }
}

// Datum und Uhrzeit in der Zeitzone des Geraets.
function localNow(tz) {
  const p = Object.fromEntries(new Intl.DateTimeFormat('en-CA', { timeZone: tz, hourCycle: 'h23',
    year: 'numeric', month: '2-digit', day: '2-digit', hour: '2-digit', minute: '2-digit' })
    .formatToParts(new Date()).map((x) => [x.type, x.value]));
  return { date: `${p.year}-${p.month}-${p.day}`, minutes: +p.hour * 60 + +p.minute };
}

module.exports = { configure, id, all, put, drop, send, localNow };
