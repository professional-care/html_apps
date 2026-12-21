// Gemeinsame Helfer. Der Server kennt nur das Push-Abo und die zwei Uhrzeiten,
// keine Gesundheitsdaten: der Inhalt der Benachrichtigung entsteht am Geraet.
// Gespeichert wird in einem privaten Vercel-Blob-Store (BLOB_READ_WRITE_TOKEN).
const crypto = require('crypto');
const webpush = require('web-push');
const { put, get } = require('@vercel/blob');

const FILE = 'hautplan/state.json';

async function load() {
  const r = await get(FILE, { access: 'private', useCache: false }).catch((e) => {
    if (/not.?found|404/i.test(String(e && e.message))) return null;
    throw e;
  });
  if (!r || r.statusCode !== 200) return { subs: {} };
  const data = JSON.parse(await new Response(r.stream).text());
  data.subs = data.subs || {};
  return data;
}
const store = (data) => put(FILE, JSON.stringify(data), {
  access: 'private', allowOverwrite: true, addRandomSuffix: false, contentType: 'application/json'
});

// Das Schluesselpaar fuer Push entsteht beim ersten Aufruf und bleibt im privaten Speicher.
async function ready() {
  const data = await load();
  if (!data.vapid) { data.vapid = webpush.generateVAPIDKeys(); await store(data); }
  webpush.setVapidDetails(process.env.VAPID_SUBJECT || 'https://' + (process.env.VERCEL_PROJECT_PRODUCTION_URL || 'hautplan.vercel.app'),
    data.vapid.publicKey, data.vapid.privateKey);
  return data;
}

const id = (endpoint) => crypto.createHash('sha256').update(endpoint).digest('hex').slice(0, 32);

// Schickt eine Nachricht; abgelaufene Abos werden aus data entfernt.
async function send(data, key, slot) {
  try {
    await webpush.sendNotification(data.subs[key].subscription, JSON.stringify({ slot }), { TTL: 3 * 3600, urgency: 'high' });
    return true;
  } catch (e) {
    if (e.statusCode === 404 || e.statusCode === 410) delete data.subs[key];
    else console.error('push failed', e.statusCode || e.message);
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

module.exports = { ready, store, id, send, localNow };
