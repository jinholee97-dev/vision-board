/* Standalone storage: everything lives in this browser's IndexedDB. */
(function () {
'use strict';
var SEED = __SEED__;
var idb = null, docs = {}, blobs = {}, subs = [];
window.__vbBlobs = blobs;
function open() {
  return new Promise(function (res, rej) {
    var r = indexedDB.open('vision-board', 1);
    r.onupgradeneeded = function () { r.result.createObjectStore('docs'); r.result.createObjectStore('blobs'); };
    r.onsuccess = function () { res(r.result); };
    r.onerror = function () { rej(r.error); };
  });
}
function tx(stores, fn) {
  return new Promise(function (res, rej) {
    var t = idb.transaction(stores, 'readwrite');
    fn(t);
    t.oncomplete = function () { res(); };
    t.onerror = t.onabort = function () { rej(t.error); };
  });
}
function all(store) {
  return new Promise(function (res, rej) {
    var out = {}, t = idb.transaction(store, 'readonly'), c = t.objectStore(store).openCursor();
    c.onsuccess = function () { var k = c.result; if (k) { out[k.key] = k.value; k.continue(); } };
    t.oncomplete = function () { res(out); };
    t.onerror = function () { rej(t.error); };
  });
}
var rawBlobs = {};
var ready = open().then(function (d) { idb = d; return Promise.all([all('docs'), all('blobs')]); }).then(function (r) {
  docs = r[0]; rawBlobs = r[1];
  Object.keys(rawBlobs).forEach(function (id) { blobs[id] = URL.createObjectURL(rawBlobs[id]); });
  if (navigator.storage && navigator.storage.persist) navigator.storage.persist().catch(function () {});
  if (!docs['board/meta'] && !Object.keys(docs).length) {
    docs['board/meta'] = { example: true, year: SEED.year, tagline: SEED.tagline };
    SEED.cards.forEach(function (c) { var o = JSON.parse(JSON.stringify(c)); delete o.id; docs['cards/' + c.id] = o; });
    return tx(['docs'], function (t) { Object.keys(docs).forEach(function (k) { t.objectStore('docs').put(docs[k], k); }); });
  }
});
function fire() { subs.slice().forEach(function (f) { setTimeout(f, 0); }); }
function snap(p) {
  var d = docs[p];
  return { id: p.split('/').pop(), exists: d !== undefined, data: function () { return d; }, metadata: { fromCache: false, hasPendingWrites: false } };
}
function docRef(p) {
  return {
    id: p.split('/').pop(), path: p,
    get: function () { return Promise.resolve(snap(p)); },
    set: function (d) { var v = JSON.parse(JSON.stringify(d)); docs[p] = v; return tx(['docs'], function (t) { t.objectStore('docs').put(v, p); }).then(fire); },
    delete: function () { delete docs[p]; return tx(['docs'], function (t) { t.objectStore('docs').delete(p); }).then(fire); },
    onSnapshot: function (next) { var f = function () { next(snap(p)); }; subs.push(f); setTimeout(f, 0); return function () { var i = subs.indexOf(f); if (i >= 0) subs.splice(i, 1); }; }
  };
}
function colRef(c) {
  var depth = c.split('/').length + 1;
  return {
    path: c,
    doc: function (id) { return docRef(c + '/' + id); },
    onSnapshot: function (next) {
      var f = function () { next({ docs: Object.keys(docs).filter(function (k) { return k.indexOf(c + '/') === 0 && k.split('/').length === depth; }).map(snap) }); };
      subs.push(f); setTimeout(f, 0);
      return function () { var i = subs.indexOf(f); if (i >= 0) subs.splice(i, 1); };
    }
  };
}
var db = { doc: docRef, collection: colRef };
var assets = {
  upload: function (blob) {
    var id = 'b' + Date.now().toString(36) + Math.floor(Math.random() * 1e9).toString(36);
    return tx(['blobs'], function (t) { t.objectStore('blobs').put(blob, id); }).then(function () {
      rawBlobs[id] = blob; blobs[id] = URL.createObjectURL(blob);
      return { id: id, url: blobs[id], sizeBytes: blob.size, contentType: blob.type };
    });
  }
};
window.claude = { use: function (name) { return ready.then(function () { return name === 'db' ? db : name === 'assets' ? assets : null; }, function () { return null; }); } };

/* ---------- backup and restore ---------- */
function toDataUrl(blob) { return new Promise(function (res, rej) { var r = new FileReader(); r.onload = function () { res(r.result); }; r.onerror = function () { rej(r.error); }; r.readAsDataURL(blob); }); }
function fromDataUrl(u) { return fetch(u).then(function (r) { return r.blob(); }); }
function usedBlobIds() {
  var ids = {};
  Object.keys(docs).forEach(function (k) { var d = docs[k]; if (d && d.img && d.img.id && rawBlobs[d.img.id]) ids[d.img.id] = 1; });
  return Object.keys(ids);
}
function exportBackup() {
  var ids = usedBlobIds();
  return Promise.all(ids.map(function (id) { return toDataUrl(rawBlobs[id]); })).then(function (urls) {
    var photos = {}; ids.forEach(function (id, i) { photos[id] = urls[i]; });
    return new Blob([JSON.stringify({ app: 'vision-board', v: 1, savedAt: new Date().toISOString(), docs: docs, photos: photos })], { type: 'application/json' });
  });
}
function importBackup(file) {
  return file.text().then(function (txt) {
    var b = JSON.parse(txt);
    if (!b || b.app !== 'vision-board' || !b.docs || typeof b.docs !== 'object') throw new Error('not a backup');
    var ids = Object.keys(b.photos || {}).filter(function (id) { return /^[\w.\-]+$/.test(id) && /^data:image\//.test(b.photos[id]); });
    return Promise.all(ids.map(function (id) { return fromDataUrl(b.photos[id]); })).then(function (bl) {
      return tx(['docs', 'blobs'], function (t) {
        var ds = t.objectStore('docs'), bs = t.objectStore('blobs');
        ds.clear(); bs.clear();
        Object.keys(b.docs).forEach(function (k) { if (/^[\w.\-]+(\/[\w.\-~]+)+$/.test(k) && b.docs[k] && typeof b.docs[k] === 'object') ds.put(b.docs[k], k); });
        ids.forEach(function (id, i) { bs.put(bl[i], id); });
      });
    });
  });
}
function say(msg) {
  var t = document.querySelector('.toast'); if (!t) return;
  t.textContent = msg; t.hidden = false; setTimeout(function () { t.hidden = true; }, 6000);
}
function button(label, fn) { var b = document.createElement('button'); b.className = 'btn quiet'; b.type = 'button'; b.textContent = label; b.addEventListener('click', fn); return b; }
window.addEventListener('load', function () {
  var end = document.querySelector('.bar .grp.end'); if (!end) return;
  var pick = document.createElement('input'); pick.type = 'file'; pick.accept = 'application/json,.json'; pick.hidden = true; pick.id = 'restore-input';
  var panel = document.createElement('div'); panel.className = 'hint'; panel.hidden = true;
  var p = document.createElement('p'); panel.appendChild(p);
  var row = document.createElement('div'); row.className = 'grp'; panel.appendChild(row);
  var pendingFile = null;
  row.appendChild(button('Replace my board', function () {
    if (!pendingFile) return;
    importBackup(pendingFile).then(function () { location.reload(); }, function () { panel.hidden = true; say('That file is not a vision board backup.'); });
  }));
  row.appendChild(button('Cancel', function () { panel.hidden = true; pendingFile = null; }));
  pick.addEventListener('change', function () {
    pendingFile = pick.files && pick.files[0]; if (!pendingFile) return;
    p.textContent = 'Restoring "' + pendingFile.name + '" replaces every page, card and photo on this device with the ones in the backup.';
    panel.hidden = false; panel.scrollIntoView({ block: 'nearest' });
  });
  end.insertBefore(button('Back up', function () {
    exportBackup().then(function (blob) {
      var name = 'vision-board-' + new Date().toISOString().slice(0, 10) + '.json', file = null;
      try { file = new File([blob], name, { type: 'application/json' }); } catch (e) {}
      if (file && navigator.canShare && navigator.canShare({ files: [file] })) return navigator.share({ files: [file] }).catch(function () {});
      var a = document.createElement('a'); a.href = URL.createObjectURL(blob); a.download = name; document.body.appendChild(a); a.click(); a.remove();
      say('Backup saved as ' + name + '.');
    }, function () { say('The backup could not be made.'); });
  }), end.firstChild);
  end.insertBefore(button('Restore', function () { pick.value = ''; pick.click(); }), end.children[1]);
  document.body.appendChild(pick);
  var bar = document.querySelector('.bar'); bar.parentNode.insertBefore(panel, bar.nextSibling);
});
if ('serviceWorker' in navigator && /^https?:$/.test(location.protocol)) {
  window.addEventListener('load', function () { navigator.serviceWorker.register('sw.js').catch(function () {}); });
}
})();
