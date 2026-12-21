# Hautplan

Kleine installierbare Web-App: Behandlungsplan in Stufen, tägliches Abhaken, Hautcheck,
Wochencheck mit Stufenvorschlag, Verlauf mit Fotos, Push-Erinnerungen.

## Aufbau

- `public/` die App (ohne Build-Schritt). Alle Einträge und Fotos liegen nur am Gerät (IndexedDB).
- `api/` drei kleine Vercel-Funktionen für Push. Der Server speichert nur das Push-Abo und die
  zwei Erinnerungszeiten. Er schickt nur "morgens" oder "abends"; den Text berechnet die App am Gerät.
- `ops/` Vorlage, um den Mac Mini als genauen Taktgeber zu nutzen.
- `test/` Tests der Planlogik: `npm test`.

## Einrichten auf Vercel

1. Neues Vercel-Projekt aus diesem Repository, **Root Directory: `hautplan`**, Framework: Other.
2. Im Projekt unter Storage eine Upstash-Redis-Datenbank verbinden (setzt `KV_REST_API_URL` und
   `KV_REST_API_TOKEN` oder `UPSTASH_REDIS_REST_URL` und `UPSTASH_REDIS_REST_TOKEN`).
3. Schlüssel erzeugen: `npx web-push generate-vapid-keys`
4. Umgebungsvariablen setzen:
   - `VAPID_PUBLIC_KEY`, `VAPID_PRIVATE_KEY`
   - `VAPID_SUBJECT` z. B. `mailto:eine-adresse@example.com`
   - `CRON_SECRET` ein langer Zufallswert
5. Deployen.

## Wer löst die Erinnerungen aus?

Eine der drei Varianten wählen:

| Variante | Genauigkeit | Was zu tun ist |
|---|---|---|
| Vercel Hobby | irgendwann in der eingestellten Stunde, feste Zeiten | nichts, `vercel.json` ist so eingestellt (5 Uhr und 18 Uhr UTC) |
| Vercel Pro | auf 5 Minuten genau, Zeiten aus der App | in `vercel.json` die zwei Crons durch `{ "path": "/api/tick", "schedule": "*/5 * * * *" }` ersetzen |
| Mac Mini | auf 5 Minuten genau, Zeiten aus der App | Crons aus `vercel.json` entfernen, `ops/at.hautplan.tick.plist` einrichten; der Mac muss wach sein |

## Am iPhone

1. Adresse in Safari öffnen, Teilen, "Zum Home-Bildschirm".
2. App vom Home-Bildschirm öffnen, Starttag wählen.
3. Im Reiter Plan "Erinnerungen einschalten", dann "Test senden".

Push funktioniert am iPhone nur aus der installierten App (ab iOS 16.4), nicht im Safari-Tab.
