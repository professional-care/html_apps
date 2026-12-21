/* Lokaler Speicher (IndexedDB): nutzbar im Fenster und im Service Worker. */
(function (g) {
  'use strict';
  var dbp = null;
  function db() {
    if (!dbp) dbp = new Promise(function (res, rej) {
      var r = indexedDB.open('hautplan', 1);
      r.onupgradeneeded = function () {
        r.result.createObjectStore('kv');
        r.result.createObjectStore('photos', { keyPath: 'id', autoIncrement: true });
      };
      r.onsuccess = function () { res(r.result); };
      r.onerror = function () { rej(r.error); };
    });
    return dbp;
  }
  function run(store, mode, fn) {
    return db().then(function (d) {
      return new Promise(function (res, rej) {
        var tx = d.transaction(store, mode), rq = fn(tx.objectStore(store));
        tx.oncomplete = function () { res(rq && rq.result); };
        tx.onerror = tx.onabort = function () { rej(tx.error); };
      });
    });
  }
  g.Store = {
    get: function (k) { return run('kv', 'readonly', function (s) { return s.get(k); }); },
    set: function (k, v) { return run('kv', 'readwrite', function (s) { return s.put(v, k); }); },
    del: function (k) { return run('kv', 'readwrite', function (s) { return s.delete(k); }); },
    photos: function () { return run('photos', 'readonly', function (s) { return s.getAll(); }); },
    addPhoto: function (p) { return run('photos', 'readwrite', function (s) { return s.add(p); }); },
    delPhoto: function (id) { return run('photos', 'readwrite', function (s) { return s.delete(id); }); },
    clearPhotos: function () { return run('photos', 'readwrite', function (s) { return s.clear(); }); }
  };
})(typeof self !== 'undefined' ? self : globalThis);
