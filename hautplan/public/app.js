/* Hautplan: Oberflaeche. Alle Daten bleiben auf dem Geraet (IndexedDB). */
(function () {
  'use strict';
  var P = Plan, app = document.getElementById('app');
  var st = null, tab = 'heute', sheet = null, draft = null, photos = [], flash = '';
  var SCORE = ['nichts', 'leicht', 'deutlich', 'stark'];
  var FIELDS = [['r', 'Rötung'], ['t', 'Trockenheit, Schuppen'], ['b', 'Brennen, Spannen']];
  var MONTHS = ['Jän', 'Feb', 'März', 'Apr', 'Mai', 'Juni', 'Juli', 'Aug', 'Sep', 'Okt', 'Nov', 'Dez'];
  var DAYS = ['Sonntag', 'Montag', 'Dienstag', 'Mittwoch', 'Donnerstag', 'Freitag', 'Samstag'];

  function today() { return P.fmt(new Date()); }
  function esc(s) { return String(s == null ? '' : s).replace(/[&<>"']/g, function (c) { return { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]; }); }
  function nice(d) { var x = P.parse(d); return x.getDate() + '. ' + MONTHS[x.getMonth()]; }
  function save() { return Store.set('state', st); }
  function logOf(d) { return st.log[d] || (st.log[d] = {}); }
  function days(l, map) { return l.map(function (w) { return P.DOW[w]; }).join(', '); }
  function standalone() { return window.matchMedia('(display-mode: standalone)').matches || navigator.standalone === true; }

  /* ---------- Ansichten ---------- */

  function setup() {
    return '<div class="setup"><div class="logo">◐</div><h1>Dein Hautplan</h1>' +
      '<p>Gel, Suspension und Creme in kleinen Schritten. Du hakst ab, checkst kurz deine Haut, und die App schlägt vor, wann es eine Stufe weitergeht.</p>' +
      '<label>Starttag<input type="date" id="s-start" value="' + today() + '"></label>' +
      '<label>Papa-Wochenenden<select id="s-parity"><option value="even">in geraden Kalenderwochen</option><option value="odd">in ungeraden Kalenderwochen</option></select></label>' +
      '<p class="hint">Heute ist Kalenderwoche ' + P.isoWeek(today()) + '. Die Daten bleiben nur auf diesem Gerät.</p>' +
      '<button class="btn primary" data-a="setup">Los geht\'s</button>' +
      '<button class="btn ghost" data-a="import">Sicherung einspielen</button></div>';
  }

  function task(date, key, title, sub, done) {
    return '<button class="task' + (done ? ' done' : '') + '" data-a="toggle" data-k="' + key + '" data-d="' + date + '">' +
      '<span class="box">' + (done ? '✓' : '') + '</span><span><b>' + title + '</b>' + (sub ? '<small>' + sub + '</small>' : '') + '</span></button>';
  }

  function banner(cls, text, action, label) {
    return '<div class="banner ' + cls + '"><span>' + text + '</span>' +
      (action ? '<button class="btn small" data-a="' + action + '">' + label + '</button>' : '') + '</div>';
  }

  function weekStrip(t) {
    var mon = P.monday(t), out = '<div class="strip">';
    for (var i = 0; i < 7; i++) {
      var d = P.day(st, P.add(mon, i)), cls = d.date === t ? ' now' : '';
      function dot(due, blocked, done, ch) {
        if (blocked) return '<i class="dot off">' + ch + '</i>';
        if (!due) return '<i class="dot none"></i>';
        return '<i class="dot ' + (done ? 'ok' : d.date < t ? 'miss' : 'plan') + '">' + ch + '</i>';
      }
      out += '<div class="sd' + cls + '"><span>' + P.DOW[P.dow(d.date)] + '</span>' +
        dot(d.susDue, d.susBlocked, d.log.sus, 'S') + dot(d.gelDue, d.gelBlocked, d.log.gel, 'G') +
        '<em>' + (d.pm === 'papa' ? 'Papa' : '') + '</em></div>';
    }
    return out + '</div><p class="legend">S Suspension morgens · G Gel abends · grau: Sachen sind bei Mama</p>';
  }

  function heute() {
    var t = today(), d = P.day(st, t), L = d.level, x = P.parse(t), h = '';
    h += '<header><div><h1>' + DAYS[x.getDay()] + ', ' + nice(t) + '</h1>' +
      '<p>' + (d.active ? 'Woche ' + P.weekNo(st, t) + ' · Gel Stufe ' + L.gel + ' · Suspension Stufe ' + L.sus : 'Start am ' + nice(st.start)) + '</p></div>' +
      '<button class="chip" data-a="loc">heute Abend bei ' + (d.pm === 'papa' ? 'Papa' : 'Mama') + '</button></header>';

    if (flash) { h += banner('ok', esc(flash)); flash = ''; }
    if (d.paused) h += banner('warn', 'Pause bis ' + nice(st.pauseUntil) + ': nur eincremen, kein Gel, keine Suspension.', 'pause-end', 'Pause beenden');
    var pw = P.pendingWeek(st, t);
    if (pw) h += banner('info', 'Wochencheck für Woche ' + P.weekNo(st, pw) + ' ist offen.', 'open-week', 'Jetzt machen');
    if (d.active && photoDue(t)) h += banner('info', 'Zeit für ein Vergleichsfoto, gleiche Stelle, gleiches Licht.', 'tab-verlauf', 'Zum Verlauf');
    if (!st.control && P.diff(t, st.start) >= 21) h += banner('info', 'Kontrolltermin für Februar ausmachen und im Plan eintragen.', 'tab-plan', 'Eintragen');
    if (st.control && P.diff(st.control, t) >= 0 && P.diff(st.control, t) <= 14) h += banner('info', 'Kontrolltermin am ' + nice(st.control) + '. Im Verlauf findest du die Zusammenfassung.');

    h += '<section class="card" id="card-am"><h2>Morgen <span>bei ' + (d.am === 'papa' ? 'Papa' : 'Mama') + '</span></h2>';
    if (d.susDue) h += task(t, 'sus', 'Suspension', 'unter der Dusche, 1 bis 5 Minuten, gründlich abwaschen', d.log.sus);
    else if (d.susBlocked) h += '<p class="skip">Suspension fällt heute aus, sie liegt bei Mama.</p>';
    h += task(t, 'amCream', 'Eincremen', 'CeraVe, auch an Tagen ohne Behandlung', d.log.amCream) + '</section>';

    h += '<section class="card" id="card-pm"><h2>Abend <span>bei ' + (d.pm === 'papa' ? 'Papa' : 'Mama') + '</span></h2>';
    if (d.gelDue) h += task(t, 'gel', 'Gel', 'Gesicht waschen, ganz trocknen lassen, erbsengroß und dünn', d.log.gel);
    else if (d.gelBlocked) h += '<p class="skip">Gel fällt heute aus, es liegt bei Mama.</p>';
    h += task(t, 'pmCream', 'Eincremen', d.gelDue ? 'ein paar Minuten nach dem Gel' : 'CeraVe', d.log.pmCream) + '</section>';

    var c = d.log.check;
    h += '<section class="card"><h2>Hautcheck' + (d.checkDue && !c ? ' <span class="due">heute fällig</span>' : '') + '</h2>';
    if (c) h += '<p class="scores">' + FIELDS.map(function (f) { return f[1] + ': <b class="s' + c[f[0]] + '">' + SCORE[c[f[0]]] + '</b>'; }).join(' · ') + '</p>';
    else h += '<p class="muted">Zehn Sekunden: Wie fühlt sich deine Haut heute an?</p>';
    h += '<button class="btn' + (d.checkDue && !c ? ' primary' : '') + '" data-a="open-check">' + (c ? 'Ändern' : 'Hautcheck machen') + '</button></section>';

    h += '<section class="card"><h2>Diese Woche</h2>' + weekStrip(t) + '</section>';
    return h;
  }

  function photoDue(t) {
    var last = photos.reduce(function (m, p) { return p.date > m ? p.date : m; }, '');
    return !last ? P.diff(t, st.start) >= 0 : P.diff(t, last) >= 14;
  }

  function chart(t) {
    var n = 56, w = 6, gap = 0, H = 60, out = '', from = P.add(t, -(n - 1));
    for (var i = 0; i < n; i++) {
      var d = P.add(from, i), l = st.log[d] || {}, c = l.check, x = i * w;
      if (c) { var m = Math.max(c.r, c.t, c.b), hh = 6 + m * 16; out += '<rect class="b' + m + '" x="' + (x + 1) + '" y="' + (H - hh) + '" width="' + (w - 2) + '" height="' + hh + '" rx="1.5"/>'; }
      if (l.gel) out += '<circle class="cg" cx="' + (x + w / 2) + '" cy="' + (H + 7) + '" r="2"/>';
      if (l.sus) out += '<circle class="cs" cx="' + (x + w / 2) + '" cy="' + (H + 14) + '" r="2"/>';
    }
    return '<svg class="chart" viewBox="0 0 ' + (n * w + gap) + ' ' + (H + 18) + '" role="img" aria-label="Hautreaktion der letzten 8 Wochen">' +
      '<line x1="0" y1="' + H + '" x2="' + n * w + '" y2="' + H + '"/>' + out + '</svg>' +
      '<p class="legend">Balken: stärkste Hautreaktion pro Tag · <i class="lg cg"></i> Gel · <i class="lg cs"></i> Suspension · letzte 8 Wochen</p>';
  }

  function verlauf() {
    var t = today(), h = '<header><div><h1>Verlauf</h1><p>Seit ' + nice(st.start) + '</p></div></header>';
    h += '<section class="card"><h2>Haut und Anwendungen</h2>' + chart(t) + '</section>';

    h += '<section class="card"><h2>Wochen</h2><table><tr><th>Woche</th><th>Stufe</th><th>Gel</th><th>Susp.</th><th>Haut</th><th></th></tr>';
    for (var m = P.monday(t); m >= P.monday(st.start); m = P.add(m, -7)) {
      var s = P.weekSummary(st, m), dec = st.weeks[m];
      h += '<tr><td>' + s.no + '<small>ab ' + nice(m) + '</small></td><td>' + s.level.gel + ' / ' + s.level.sus + '</td>' +
        '<td>' + s.gelDone + '/' + s.gelPlanned + '</td><td>' + s.susDone + '/' + s.susPlanned + '</td>' +
        '<td>' + (s.checks ? '<b class="s' + s.worst + '">' + SCORE[s.worst] + '</b>' : '<span class="muted">kein Check</span>') + '</td>' +
        '<td>' + (dec ? { up: '↑', hold: '→', down: '↓' }[dec.decision] : '') + '</td></tr>';
    }
    h += '</table><p class="legend">Stufe: Gel / Suspension · Pfeil: Entscheidung im Wochencheck</p></section>';

    h += '<section class="card"><h2>Fotos</h2><div class="photos">';
    photos.slice().sort(function (a, b) { return a.date < b.date ? 1 : -1; }).forEach(function (p) {
      h += '<figure><img src="' + p.url + '" alt="Foto vom ' + nice(p.date) + '"><figcaption>' + nice(p.date) +
        ' <button data-a="photo-del" data-id="' + p.id + '" aria-label="Foto löschen">×</button></figcaption></figure>';
    });
    h += '</div><label class="btn">Foto aufnehmen<input type="file" accept="image/*" id="photo" hidden></label>' +
      '<p class="legend">Alle zwei Wochen, gleiche Stelle, gleiches Licht. Die Fotos bleiben nur auf diesem Gerät.</p></section>';
    return h;
  }

  function levelRow(name, key, table, when) {
    var L = P.levelAt(st, today()), h = '<h3>' + name + ' <span>' + when + '</span></h3><ol class="levels">';
    [1, 2, 3].forEach(function (n) {
      h += '<li class="' + (L[key] === n ? 'cur' : '') + '"><b>Stufe ' + n + '</b> ' + table[n].length + 'x pro Woche: ' + days(table[n]) + '</li>';
    });
    return h + '</ol><div class="row"><button class="btn small" data-a="lvl" data-k="' + key + '" data-n="-1">Stufe zurück</button>' +
      '<button class="btn small" data-a="lvl" data-k="' + key + '" data-n="1">Stufe hoch</button></div>';
  }

  function plan() {
    var h = '<header><div><h1>Plan</h1><p>Stufen, Tipps und Einstellungen</p></div></header>';
    h += '<section class="card"><h2>Deine Stufen</h2>' +
      levelRow('Gel', 'gel', P.GEL, 'abends') + levelRow('Suspension', 'sus', P.SUS, 'morgens') +
      '<p class="legend">Normalerweise entscheidet der Wochencheck am Sonntag. Samstag und Sonntag gelten nur an Mama-Wochenenden. Mehr als Stufe 3 erst nach dem Kontrolltermin.</p></section>';

    h += '<section class="card"><h2>So geht\'s</h2>' +
      '<details><summary>Gel am Abend</summary><ul><li>Gesicht mild waschen und ganz trocknen lassen.</li><li>Eine erbsengroße Menge reicht fürs ganze Gesicht, dünn verteilen, nicht nur auf einzelne Pickel.</li><li>Augen, Nasenwinkel und Mundwinkel aussparen.</li><li>Ein paar Minuten später eincremen.</li><li>Mehr Gel wirkt nicht schneller, reizt nur mehr.</li></ul></details>' +
      '<details><summary>Suspension am Morgen</summary><ul><li>Haut nass machen, Suspension in den Händen verteilen und auftragen.</li><li>1 bis 5 Minuten einwirken lassen, dann gründlich abwaschen.</li><li>Augen, Nasenwinkel und Mundwinkel aussparen.</li><li>Achtung: bleicht Handtücher, Kleidung und Bettwäsche. Am besten ein weißes Handtuch nehmen.</li></ul></details>' +
      '<details><summary>Creme</summary><ul><li>Jeden Tag, morgens und abends, auch an Tagen ohne Behandlung.</li><li>Sie schützt vor Trockenheit und Schuppen.</li></ul></details>' +
      '<details><summary>Was normal ist und was nicht</summary><ul><li>Leichte Rötung, Trockenheit und Spannen in den ersten Wochen sind normal.</li><li>In Woche 2 bis 6 kann es kurz schlechter aussehen. Dranbleiben, die Wirkung kommt nach 8 bis 12 Wochen.</li><li>Kein Sonnenbad und kein Solarium. Nicht auf Sonnenbrand oder wunde Haut auftragen.</li><li><b>Sofort stoppen und Bescheid sagen</b> bei Schwellung, Blasen oder starkem Brennen.</li></ul></details></section>';

    h += '<section class="card"><h2>Erinnerungen</h2>' +
      '<div class="row"><label>Morgens<input type="time" data-set="am" value="' + st.times.am + '"></label><label>Abends<input type="time" data-set="pm" value="' + st.times.pm + '"></label></div>' +
      '<p class="muted" id="push-state">' + pushState() + '</p>' +
      '<div class="row"><button class="btn primary" data-a="push-on">' + (st.push ? 'Zeiten neu speichern' : 'Erinnerungen einschalten') + '</button>' +
      (st.push ? '<button class="btn" data-a="push-test">Test senden</button>' : '') + '</div></section>';

    h += '<section class="card"><h2>Einstellungen</h2>' +
      '<label>Starttag<input type="date" data-set="start" value="' + st.start + '"></label>' +
      '<label>Papa-Wochenenden<select data-set="parity"><option value="even"' + (st.parity === 'even' ? ' selected' : '') + '>in geraden Kalenderwochen</option><option value="odd"' + (st.parity === 'odd' ? ' selected' : '') + '>in ungeraden Kalenderwochen</option></select></label>' +
      '<p class="legend">Heute ist Kalenderwoche ' + P.isoWeek(today()) + '. Einzelne Tage stellst du oben bei „heute Abend bei …" um.</p>' +
      '<label>Kontrolltermin<input type="date" data-set="control" value="' + (st.control || '') + '"></label>' +
      '<div class="row"><button class="btn" data-a="export">Sicherung speichern</button><button class="btn" data-a="import">Sicherung einspielen</button></div>' +
      '<button class="btn danger" data-a="reset">Alles löschen</button></section>';
    return h;
  }

  function pushState() {
    if (!('serviceWorker' in navigator) || !('PushManager' in window)) {
      return standalone() ? 'Dieses Gerät unterstützt keine Push-Erinnerungen.' :
        'Am iPhone zuerst in Safari auf Teilen tippen und „Zum Home-Bildschirm" wählen. Dann die App vom Home-Bildschirm öffnen und hier einschalten.';
    }
    if (window.Notification && Notification.permission === 'denied') return 'Mitteilungen sind für diese App gesperrt. In den iPhone-Einstellungen unter Mitteilungen wieder erlauben.';
    return st.push ? 'Erinnerungen sind eingeschaltet.' : 'Noch nicht eingeschaltet.';
  }

  function checkSheet() {
    var h = '<h2>Hautcheck</h2>';
    FIELDS.forEach(function (f) {
      h += '<p class="q">' + f[1] + '</p><div class="seg">' + SCORE.map(function (s, i) {
        return '<button class="s' + i + (draft[f[0]] === i ? ' on' : '') + '" data-a="score" data-k="' + f[0] + '" data-n="' + i + '">' + s + '</button>';
      }).join('') + '</div>';
    });
    h += '<label>Notiz (optional)<input type="text" id="note" maxlength="200" value="' + esc(draft.note) + '"></label>';
    if (Math.max(draft.r, draft.t, draft.b) >= 3) h += '<p class="alert">Bei „stark": 3 Tage Pause, nur eincremen. Bei Schwellung, Blasen oder sehr starkem Brennen sofort stoppen und Bescheid sagen.</p>';
    return h + '<div class="row"><button class="btn" data-a="close">Abbrechen</button><button class="btn primary" data-a="save-check">Speichern</button></div>';
  }

  function weekSheet() {
    var mon = sheet.monday, s = P.weekSummary(st, mon), r = P.recommend(st, mon), L = s.level;
    var label = { up: 'Eine Stufe hoch', hold: 'Stufe halten', down: 'Eine Stufe zurück' };
    var h = '<h2>Wochencheck, Woche ' + s.no + '</h2>' +
      '<p class="muted">Gel ' + s.gelDone + ' von ' + s.gelPlanned + ' · Suspension ' + s.susDone + ' von ' + s.susPlanned + ' · ' + s.checks + ' Hautchecks</p>' +
      '<p class="scores">' + FIELDS.map(function (f) { return f[1] + ': <b class="s' + s.max[f[0]] + '">' + SCORE[s.max[f[0]]] + '</b>'; }).join(' · ') + '</p>' +
      '<div class="rec"><b>Vorschlag: ' + label[r.decision] + '</b><p>' + r.reason + '</p></div>' +
      '<p class="muted">Aktuell: Gel Stufe ' + L.gel + ', Suspension Stufe ' + L.sus + '. Du entscheidest.</p><div class="col">';
    ['up', 'hold', 'down'].forEach(function (k) {
      h += '<button class="btn' + (k === r.decision ? ' primary' : '') + '" data-a="decide" data-k="' + k + '">' + label[k] + '</button>';
    });
    return h + '<button class="btn ghost" data-a="close">Später</button></div>';
  }

  function render() {
    if (!st) { app.innerHTML = setup(); return; }
    var view = tab === 'heute' ? heute() : tab === 'verlauf' ? verlauf() : plan();
    var nav = '<nav>' + [['heute', 'Heute', '☀'], ['verlauf', 'Verlauf', '▤'], ['plan', 'Plan', '☰']].map(function (n) {
      return '<button class="' + (tab === n[0] ? 'on' : '') + '" data-a="tab-' + n[0] + '"><i>' + n[2] + '</i>' + n[1] + '</button>';
    }).join('') + '</nav>';
    var sh = sheet ? '<div class="scrim" data-a="close"></div><div class="sheet" role="dialog" aria-modal="true">' + (sheet.type === 'check' ? checkSheet() : weekSheet()) + '</div>' : '';
    app.innerHTML = '<main>' + view + '</main>' + nav + sh;
  }

  /* ---------- Aktionen ---------- */

  function loadPhotos() {
    return Store.photos().then(function (list) {
      photos.forEach(function (p) { URL.revokeObjectURL(p.url); });
      photos = list.map(function (p) { return { id: p.id, date: p.date, url: URL.createObjectURL(p.blob) }; });
    });
  }

  function shrink(file) {
    return new Promise(function (res, rej) {
      var img = new Image(), url = URL.createObjectURL(file);
      img.onload = function () {
        var k = Math.min(1, 1280 / Math.max(img.width, img.height)), c = document.createElement('canvas');
        c.width = Math.round(img.width * k); c.height = Math.round(img.height * k);
        c.getContext('2d').drawImage(img, 0, 0, c.width, c.height);
        URL.revokeObjectURL(url);
        c.toBlob(function (b) { b ? res(b) : rej(new Error('Bild konnte nicht verarbeitet werden')); }, 'image/jpeg', 0.82);
      };
      img.onerror = function () { rej(new Error('Bild konnte nicht gelesen werden')); };
      img.src = url;
    });
  }

  function b64key(s) {
    var p = (s + '===='.slice((s.length % 4) || 4)).replace(/-/g, '+').replace(/_/g, '/'), raw = atob(p), a = new Uint8Array(raw.length);
    for (var i = 0; i < raw.length; i++) a[i] = raw.charCodeAt(i);
    return a;
  }

  function api(path, body) {
    return fetch('api/' + path, body ? { method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify(body) } : undefined)
      .then(function (r) { if (!r.ok) throw new Error('Server antwortet mit ' + r.status); return r.json(); });
  }

  function pushOn(test) {
    if (!('serviceWorker' in navigator) || !('PushManager' in window)) return Promise.reject(new Error(pushState()));
    return Notification.requestPermission().then(function (perm) {
      if (perm !== 'granted') throw new Error('Mitteilungen wurden nicht erlaubt.');
      return Promise.all([api('config'), navigator.serviceWorker.ready]);
    }).then(function (r) {
      return r[1].pushManager.getSubscription().then(function (sub) {
        return sub || r[1].pushManager.subscribe({ userVisibleOnly: true, applicationServerKey: b64key(r[0].publicKey) });
      });
    }).then(function (sub) {
      return api('subscribe', { subscription: sub.toJSON(), am: st.times.am, pm: st.times.pm,
        tz: Intl.DateTimeFormat().resolvedOptions().timeZone, test: !!test });
    }).then(function () { st.push = true; return save(); });
  }

  function download(name, text) {
    var a = document.createElement('a');
    a.href = URL.createObjectURL(new Blob([text], { type: 'application/json' })); a.download = name;
    document.body.appendChild(a); a.click(); a.remove();
  }

  function pickFile(cb) {
    var i = document.createElement('input'); i.type = 'file'; i.accept = 'application/json,.json';
    i.onchange = function () { if (i.files[0]) i.files[0].text().then(cb); }; i.click();
  }

  var actions = {
    setup: function () {
      st = P.defaults(document.getElementById('s-start').value || today());
      st.parity = document.getElementById('s-parity').value;
      return save();
    },
    toggle: function (el) { var l = logOf(el.dataset.d); l[el.dataset.k] = !l[el.dataset.k]; return save(); },
    loc: function () {
      var t = today(), cur = P.eveningAt(st, t), next = cur === 'papa' ? 'mama' : 'papa';
      delete st.overrides[t];
      if (P.eveningAt(st, t) !== next) st.overrides[t] = next;
      return save();
    },
    'open-check': function () {
      var c = (st.log[today()] || {}).check || {};
      draft = { r: c.r || 0, t: c.t || 0, b: c.b || 0, note: c.note || '' }; sheet = { type: 'check' };
    },
    score: function (el) { var n = document.getElementById('note'); if (n) draft.note = n.value; draft[el.dataset.k] = +el.dataset.n; },
    'save-check': function () {
      draft.note = document.getElementById('note').value.trim();
      logOf(today()).check = draft; sheet = null;
      if (Math.max(draft.r, draft.t, draft.b) >= 3) { st.pauseUntil = P.add(today(), 2); flash = 'Pause für 3 Tage gestartet. Nur eincremen.'; }
      else flash = 'Hautcheck gespeichert.';
      return save();
    },
    'open-week': function () { var m = P.pendingWeek(st, today()); if (m) sheet = { type: 'week', monday: m }; },
    decide: function (el) {
      P.decide(st, sheet.monday, el.dataset.k, today());
      var L = P.levelAt(st, P.add(sheet.monday, 7));
      flash = 'Ab Montag, ' + nice(P.add(sheet.monday, 7)) + ': Gel Stufe ' + L.gel + ', Suspension Stufe ' + L.sus + '.';
      sheet = null; tab = 'heute'; return save();
    },
    'pause-end': function () { st.pauseUntil = null; return save(); },
    close: function () { sheet = null; },
    lvl: function (el) {
      var t = today(), L = P.levelAt(st, t), n = { gel: L.gel, sus: L.sus };
      n[el.dataset.k] += +el.dataset.n; P.setLevel(st, t, n.gel, n.sus); return save();
    },
    'photo-del': function (el) {
      if (!confirm('Foto löschen?')) return;
      return Store.delPhoto(+el.dataset.id).then(loadPhotos);
    },
    'push-on': function () { return pushOn(false).then(function () { alert('Erinnerungen sind eingeschaltet.'); }); },
    'push-test': function () { return pushOn(true).then(function () { alert('Test ist unterwegs. Er kommt in ein paar Sekunden.'); }); },
    export: function () { download('hautplan-' + today() + '.json', JSON.stringify(st, null, 1)); },
    import: function () {
      pickFile(function (text) {
        try { var o = JSON.parse(text); if (!o.start || !o.levels || !o.log) throw 0; st = o; st.push = false; save().then(render); }
        catch (e) { alert('Das ist keine gültige Sicherung.'); }
      });
    },
    reset: function () {
      if (!confirm('Wirklich alle Einträge und Fotos löschen?')) return;
      st = null; tab = 'heute';
      return Promise.all([Store.del('state'), Store.clearPhotos()]).then(loadPhotos);
    }
  };

  app.addEventListener('click', function (e) {
    var el = e.target.closest('[data-a]'); if (!el) return;
    var a = el.dataset.a;
    if (a.indexOf('tab-') === 0) { tab = a.slice(4); render(); window.scrollTo(0, 0); return; }
    Promise.resolve().then(function () { return actions[a](el); }).catch(function (err) { alert(err.message || 'Das hat nicht geklappt.'); }).then(render);
  });

  app.addEventListener('change', function (e) {
    var el = e.target;
    if (el.id === 'photo' && el.files[0]) {
      shrink(el.files[0]).then(function (blob) { return Store.addPhoto({ date: today(), blob: blob }); })
        .then(loadPhotos).catch(function (err) { alert(err.message); }).then(render);
      return;
    }
    var k = el.dataset.set; if (!k || !st) return;
    if (k === 'am' || k === 'pm') { if (el.value) st.times[k] = el.value; }
    else if (k === 'start') {
      if (!el.value) return;
      st.start = el.value;
      if (st.levels[0].from > P.monday(el.value)) st.levels[0].from = P.monday(el.value);
    }
    else if (k === 'control') st.control = el.value || null;
    else st[k] = el.value;
    save().then(render);
  });

  /* Einstieg aus einer Erinnerung: gleich zum passenden Schritt. */
  function goTo(go) {
    if (!st) return;
    tab = 'heute'; sheet = null;
    if (go === 'check') actions['open-check']();
    else if (go === 'week') actions['open-week']();
    render();
    var card = (go === 'am' || go === 'pm') && document.getElementById('card-' + go);
    if (card) {
      card.scrollIntoView({ block: 'center' });
      card.classList.add('hit');
      setTimeout(function () { card.classList.remove('hit'); }, 1600);
    } else window.scrollTo(0, 0);
  }
  if ('serviceWorker' in navigator) navigator.serviceWorker.addEventListener('message', function (e) {
    if (e.data && e.data.go) goTo(e.data.go);
  });

  document.addEventListener('visibilitychange', function () { if (!document.hidden && !sheet) render(); });

  if ('serviceWorker' in navigator) navigator.serviceWorker.register('sw.js').catch(function () {});
  if (navigator.storage && navigator.storage.persist) navigator.storage.persist();

  Promise.all([Store.get('state'), loadPhotos()]).then(function (r) {
    st = r[0] || null; render();
    var go = new URLSearchParams(location.search).get('go');
    if (go) { history.replaceState(null, '', location.pathname); goTo(go); }
  })
    .catch(function () { app.innerHTML = '<div class="setup"><h1>Hautplan</h1><p>Der Speicher dieses Browsers ist nicht verfügbar. Bitte nicht im privaten Modus öffnen.</p></div>'; });
})();
