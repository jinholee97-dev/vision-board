(function () {
'use strict';
var W = 1000, MIN_H = 720, STACK_BELOW = 620, MAX_SCALE = 1.25;
var PALETTE = ['#cda65a', '#d85c40', '#78aebb', '#8fae6b', '#b58ac9', '#d98aa0', '#d9c7a3', '#8d9bb5'];
function defaultCats() {
  return [
    { id: 'career', name: 'Career & money', color: PALETTE[0] },
    { id: 'health', name: 'Health & fitness', color: PALETTE[1] },
    { id: 'travel', name: 'Travel & adventure', color: PALETTE[2] }
  ];
}
var TYPES = { photo: 1, goal: 1, word: 1, note: 1 };
var WHENS = ['Q1', 'Q2', 'Q3', 'Q4', ''];
var SIZE = { photo: 260, goal: 260, word: 290, note: 240 };
var SVG = '<svg viewBox="0 0 16 16" width="16" height="16" fill="none" stroke="currentColor" stroke-width="1.6" stroke-linecap="round" stroke-linejoin="round"';
var ICON = {
  tiltL: SVG + '><path d="M3 8a5 5 0 1 0 1.5-3.5"/><path d="M3 2.5v3h3"/></svg>',
  tiltR: SVG + ' style="transform:scaleX(-1)"><path d="M3 8a5 5 0 1 0 1.5-3.5"/><path d="M3 2.5v3h3"/></svg>',
  dup: SVG + '><rect x="5.5" y="5.5" width="8" height="8" rx="1"/><path d="M10.5 5.5v-3h-8v8h3"/></svg>',
  del: SVG + '><path d="M3 4.5h10M6.5 4.5V3h3v1.5M4.5 4.5l.6 8.5h5.8l.6-8.5"/></svg>',
  close: SVG + '><path d="M4 4l8 8M12 4l-8 8"/></svg>',
  check: '<svg viewBox="0 0 12 12" width="12" height="12" fill="none" stroke="#1a1306" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M2.5 6.5l2.3 2.3 4.7-5.3"/></svg>'
};
var META = '~meta', LOCAL = 'vision-board-local:' + location.pathname, VIEW = 'vision-board-view:' + location.pathname;
function noop() {}

/* ---------- state ---------- */
var state = { example: false, pages: [{ id: 'p1', name: '2027', year: '2027', tagline: '' }], cats: defaultCats(), cards: [] };
var curPage = 'p1', renaming = false, catsOpen = false;
try { curPage = localStorage.getItem(VIEW) || 'p1'; } catch (e) {}
var sel = null, filter = null, stacked = false, scale = 1;
var db = null, mode = 'loading', loadedCards = false, slow = false, readOnly = false, saveErr = '';
var sample = null, claudeOff = false, desktop = null;
var writes = {}, localTimer = 0, slowTimer = 0, pendingRender = false, entered = false;
var sceneCache = {}, toastTimer = 0, suppressClick = false, stepBusy = {};

function byId(id) { for (var i = 0; i < state.cards.length; i++) if (state.cards[i].id === id) return state.cards[i]; return null; }
function page() { for (var i = 0; i < state.pages.length; i++) if (state.pages[i].id === curPage) return state.pages[i]; return state.pages[0]; }
function pageOf(c) { for (var i = 0; i < state.pages.length; i++) if (state.pages[i].id === c.page) return c.page; return state.pages[0].id; }
function visible() { var p = page().id; return state.cards.filter(function (c) { return pageOf(c) === p; }); }
function areaOf(id) { for (var i = 0; i < state.cats.length; i++) if (state.cats[i].id === id) return state.cats[i]; return state.cats[0]; }
function catId(c) { return areaOf(c.area).id; }
function tint(el, id) { var a = areaOf(id); el.dataset.area = a.id; el.style.setProperty('--c', a.color); return el; }
function str(v, d) { return typeof v === 'string' ? v : d; }
function mergeById(old, next) {
  return next.map(function (n) {
    for (var i = 0; i < old.length; i++) if (old[i].id === n.id) {
      var o = old[i], k;
      for (k in o) if (!(k in n)) delete o[k];
      for (k in n) o[k] = n[k];
      return o;
    }
    return n;
  });
}
function applyMeta(d) {
  state.example = !!d.example;
  var pages = (Array.isArray(d.pages) ? d.pages : []).filter(function (p) { return p && typeof p.id === 'string' && /^[\w\-]+$/.test(p.id); })
    .map(function (p) { return { id: p.id, name: str(p.name, 'Page').slice(0, 40) || 'Page', year: str(p.year, ''), tagline: str(p.tagline, '') }; }).slice(0, 12);
  if (!pages.length) pages = [{ id: 'p1', name: str(d.year, '2027') || 'Board', year: str(d.year, '2027'), tagline: str(d.tagline, '') }];
  state.pages = mergeById(state.pages, pages);
  var cats = (Array.isArray(d.cats) ? d.cats : []).filter(function (a) { return a && typeof a.id === 'string' && /^[\w\-]+$/.test(a.id); })
    .map(function (a, i) { return { id: a.id, name: str(a.name, 'Category').slice(0, 28) || 'Category', color: /^#[0-9a-f]{6}$/i.test(a.color) ? a.color : PALETTE[i % PALETTE.length] }; }).slice(0, 8);
  state.cats = mergeById(state.cats, cats.length ? cats : defaultCats());
  if (filter && !state.cats.some(function (a) { return a.id === filter; })) filter = null;
}
function syncHeader() {
  var p = page();
  if (document.activeElement !== yrEl && yrEl.textContent !== p.year) yrEl.textContent = p.year;
  if (document.activeElement !== h1 && h1.textContent !== p.tagline) h1.textContent = p.tagline;
}
function uid() { return 'c' + Date.now().toString(36) + Math.floor(Math.random() * 1e6).toString(36); }
function topZ() { var z = 0; state.cards.forEach(function (c) { if (c.z > z) z = c.z; }); return z; }
function clamp(v, a, b) { return Math.max(a, Math.min(b, v)); }
function num(v, d) { v = Number(v); return isFinite(v) ? v : d; }

/* ---------- capabilities ---------- */
var capCache = {};
function getCap(name) {
  if (capCache[name]) return capCache[name];
  var p;
  try { p = (window.claude && window.claude.use) ? Promise.resolve(window.claude.use(name)).catch(function () { return null; }) : null; } catch (e) { p = null; }
  if (!p) return Promise.resolve(null);
  capCache[name] = p; return p;
}

/* ---------- saving: one document per card, written as you go ---------- */
function cardDoc(c) {
  var o = {}, k;
  for (k in c) if (k !== 'id' && c[k] !== undefined) o[k] = c[k];
  if (c.img) {
    o.img = { ar: c.img.ar };
    if (c.img.id) o.img.id = c.img.id; else if (c.img.data) o.img.data = c.img.data; else o.img = null;
  }
  return JSON.parse(JSON.stringify(o));
}
function cleanCard(id, d) {
  var c = JSON.parse(JSON.stringify(d || {}));
  c.id = id;
  if (!TYPES[c.type]) c.type = 'note';
  c.area = str(c.area, '');
  if (typeof c.page !== 'string') delete c.page;
  c.x = num(c.x, 40); c.y = num(c.y, 40); c.w = clamp(num(c.w, SIZE[c.type]), 140, 720); c.r = clamp(num(c.r, 0), -9, 9); c.z = num(c.z, 1);
  c.text = typeof c.text === 'string' ? c.text : '';
  if (c.img && typeof c.img === 'object') {
    var ok = (typeof c.img.id === 'string' && /^[\w.\-]+$/.test(c.img.id)) || (typeof c.img.data === 'string' && /^data:image\/(jpeg|png|webp|gif);/.test(c.img.data));
    if (ok) c.img.ar = clamp(num(c.img.ar, 1.2), 0.45, 1.7); else c.img = null;
  } else c.img = null;
  if (c.type === 'photo') c.ar = clamp(num(c.ar, 1.2), 0.45, 1.7);
  if (c.type === 'goal') {
    c.done = !!c.done; c.when = WHENS.indexOf(c.when) >= 0 ? c.when : '';
    c.steps = Array.isArray(c.steps) ? c.steps.filter(function (s) { return s && typeof s.t === 'string'; }).map(function (s) { return { t: s.t, d: !!s.d }; }).slice(0, 12) : [];
  }
  return c;
}
function canon(v) {
  if (Array.isArray(v)) return v.map(canon);
  if (v && typeof v === 'object') { var o = {}; Object.keys(v).sort().forEach(function (k) { if (v[k] !== undefined) o[k] = canon(v[k]); }); return o; }
  return v;
}
function sig(o) { return JSON.stringify(canon(o)); }
function isDirty(key) { return !!(writes[key] && writes[key].dirty); }
function bodyFor(key) {
  if (key === META) return JSON.parse(JSON.stringify({ example: !!state.example, pages: state.pages, cats: state.cats, year: state.pages[0].year || '', tagline: state.pages[0].tagline || '' }));
  var c = byId(key); return c ? cardDoc(c) : null;
}
function touch(key) {
  if (readOnly) return;
  var w = writes[key] || (writes[key] = {});
  w.dirty = true; clearTimeout(w.timer);
  w.timer = setTimeout(function () { flush(key); }, 600);
  if (mode === 'local') { clearTimeout(localTimer); localTimer = setTimeout(writeLocal, 300); }
  updateStatus();
}
function flush(key) {
  var w = writes[key]; if (!w || !w.dirty) return;
  if (mode === 'local') { w.dirty = false; updateStatus(); return; }
  if (!db) return;
  if (w.busy) { w.again = true; return; }
  w.busy = true; w.again = false;
  var body = bodyFor(key), ref = key === META ? db.doc('board/meta') : db.collection('cards').doc(key), retry = false;
  var p;
  try { p = body ? ref.set(body) : ref.delete(); } catch (e) { p = Promise.reject(e); }
  p.then(function () {
    w.fails = 0; saveErr = '';
    if (!w.again) w.dirty = false;
  }, function (e) {
    var code = e && e.code;
    w.fails = (w.fails || 0) + 1;
    if (code === 'unavailable' && w.fails < 2) { retry = true; return; }
    if (code === 'quota_exceeded') saveErr = 'The board is full, so this change was not saved. Delete some cards to make room.';
    else if (code === 'revoked' || code === 'not_granted') saveErr = 'This copy of the board can no longer save. Reopen it from Claude.';
    else saveErr = 'A change could not be saved. Edit the card again to retry.';
    toast(saveErr);
  }).then(function () {
    w.busy = false;
    if (retry) setTimeout(function () { flush(key); }, 1200 + Math.random() * 1500);
    else if (w.again) flush(key);
    updateStatus();
  });
}
function readLocal() {
  try {
    var d = JSON.parse(localStorage.getItem(LOCAL) || 'null');
    if (d && Array.isArray(d.cards)) {
      applyMeta(d);
      state.cards = d.cards.map(function (c) { return cleanCard(String(c.id || uid()), c); });
    }
  } catch (e) {}
}
function writeLocal() {
  try {
    var m = bodyFor(META);
    m.cards = state.cards.map(function (c) { var o = cardDoc(c); o.id = c.id; return o; });
    localStorage.setItem(LOCAL, JSON.stringify(m));
  } catch (e) {}
}
function editingOnBoard() { var a = document.activeElement; return !!(a && a.dataset && a.dataset.field && board.contains(a)); }
function softRender() { if (drag || editingOnBoard()) pendingRender = true; else render(); }
function onMeta(snap) {
  if (isDirty(META) || !snap.exists) return;
  applyMeta(snap.data() || {});
  syncHeader(); softRender();
  if (catsOpen && !catPanel.contains(document.activeElement)) renderCats();
}
function onCards(snap) {
  var changed = !loadedCards, seen = {}, before;
  loadedCards = true; slow = false; clearTimeout(slowTimer);
  snap.docs.forEach(function (d) {
    seen[d.id] = 1;
    if (isDirty(d.id)) return;
    var data = d.data() || {}, cur = byId(d.id);
    if (cur && sig(cardDoc(cur)) === sig(data)) return;
    var next = cleanCard(d.id, data);
    if (cur) {
      if (cur.img && cur.img.tmp && next.img && next.img.id && next.img.id === cur.img.id) next.img.tmp = cur.img.tmp;
      state.cards[state.cards.indexOf(cur)] = next;
    } else state.cards.push(next);
    changed = true;
  });
  before = state.cards.length;
  state.cards = state.cards.filter(function (c) { return seen[c.id] || isDirty(c.id); });
  if (state.cards.length !== before) changed = true;
  if (sel && !byId(sel)) sel = null;
  if (changed) softRender();
}
function onDbError(e) {
  if (!loadedCards) { loadedCards = true; clearTimeout(slowTimer); slow = false; render(); }
  saveErr = 'Your saved board could not be reached. Reopen it from Claude to try again.';
  toast(saveErr); updateStatus();
}

/* ---------- dom helper ---------- */
function h(tag, attrs) {
  var el = document.createElement(tag), k, v, i, ch;
  if (attrs) for (k in attrs) {
    v = attrs[k];
    if (v == null || v === false) continue;
    if (k === 'class') el.className = v;
    else if (k === 'text') el.textContent = v;
    else if (k === 'html') el.innerHTML = v;
    else if (k.slice(0, 2) === 'on') el.addEventListener(k.slice(2), v);
    else el.setAttribute(k, v === true ? '' : v);
  }
  for (i = 2; i < arguments.length; i++) {
    ch = arguments[i]; if (ch == null) continue;
    el.appendChild(typeof ch === 'string' ? document.createTextNode(ch) : ch);
  }
  return el;
}
function makeEditable(el, field, ph, multi) {
  el.dataset.field = field; el.dataset.ph = ph;
  if (multi) el.dataset.multi = '1';
  el.setAttribute('aria-label', ph);
  if (readOnly) return el;
  el.setAttribute('role', 'textbox'); el.setAttribute('spellcheck', 'false');
  try { el.contentEditable = 'plaintext-only'; } catch (e) {}
  if (el.contentEditable !== 'plaintext-only') el.contentEditable = 'true';
  return el;
}

/* ---------- shell ---------- */
var app = document.getElementById('app');
var yrEl = makeEditable(h('span', { class: 'yr', text: page().year }), 'year', 'Year');
yrEl.dataset.root = '1';
var h1 = makeEditable(h('h1', { class: 'tagline', text: page().tagline }), 'tagline', 'One line for the year');
h1.dataset.root = '1';
var tally = h('div', { class: 'tally' });
var hint = h('div', { class: 'hint', hidden: true },
  h('p', null, h('b', { text: 'These cards are examples. ' }), 'Click any text to rewrite it, and drop your own photos onto the frames. Drag cards to rearrange them.'),
  h('div', { class: 'grp' },
    h('button', { class: 'btn quiet', type: 'button', text: 'Remove the examples', onclick: clearExamples }),
    h('button', { class: 'btn', type: 'button', text: 'Got it', onclick: function () { state.example = false; renderHint(); touch(META); } })));
var chipGrp = h('div', { class: 'grp', role: 'group', 'aria-label': 'Show one area' });
var statusEl = h('span', { class: 'status', role: 'status' });
var askBtn = h('button', { class: 'btn primary', type: 'button', text: 'Ask Claude', hidden: true, onclick: function () { openDrawer(true); } });
var installBtn = h('button', { class: 'btn quiet', type: 'button', text: 'Install as app', hidden: true });
function addBtn(type, label) { return h('button', { class: 'btn', type: 'button', text: '+ ' + label, onclick: function () { if (type === 'photo') pickPhoto(null); else addCard(type); } }); }
var bar = h('div', { class: 'bar' },
  h('div', { class: 'grp addgrp' }, h('span', { class: 'lbl', text: 'Add' }), addBtn('photo', 'Photo'), addBtn('goal', 'Goal'), addBtn('word', 'Word'), addBtn('note', 'Note')),
  chipGrp,
  h('div', { class: 'grp end' }, statusEl, installBtn, askBtn));
var tabsEl = h('nav', { class: 'pages', 'aria-label': 'Pages' });
var catPanel = h('div', { class: 'catpanel', hidden: true });
var yearBg = h('div', { class: 'year', 'aria-hidden': 'true' });
var board = h('div', { class: 'board', id: 'board' });
var tb = h('div', { class: 'tb', role: 'toolbar', 'aria-label': 'Card actions', hidden: true });
var stage = h('main', { class: 'stage', id: 'stage' }, board, tb);
var fileIn = h('input', { type: 'file', id: 'photo-input', accept: 'image/*', multiple: true, hidden: true, 'aria-label': 'Choose photos' });
var toastEl = h('div', { class: 'toast', role: 'status', hidden: true });
app.appendChild(h('div', { class: 'page' }, tabsEl,
  h('header', { class: 'top' }, h('div', null, h('p', { class: 'eyebrow' }, 'Vision board for', yrEl), h1), tally),
  hint, bar, catPanel, stage));
app.appendChild(fileIn); app.appendChild(toastEl);

/* ---------- rendering ---------- */
function renderTally() {
  var goals = visible().filter(function (c) { return c.type === 'goal'; });
  var done = goals.filter(function (c) { return c.done; }).length;
  tally.textContent = '';
  if (!loadedCards) return;
  tally.appendChild(h('span', { text: goals.length ? done + ' of ' + goals.length + ' goals done' : 'No goals yet' }));
  var m = h('div', { class: 'meter', 'aria-hidden': 'true' });
  state.cats.forEach(function (a) {
    goals.filter(function (c) { return catId(c) === a.id; })
      .sort(function (x, y) { return (y.done ? 1 : 0) - (x.done ? 1 : 0); })
      .forEach(function (c) { m.appendChild(tint(h('span', { class: 'seg' + (c.done ? ' on' : '') }), a.id)); });
  });
  if (goals.length) tally.appendChild(m);
}
function renderChips() {
  chipGrp.textContent = '';
  chipGrp.appendChild(h('span', { class: 'lbl', text: 'Show' }));
  chipGrp.appendChild(h('button', { class: 'chip', type: 'button', 'aria-pressed': String(!filter), text: 'All', onclick: function () { setFilter(null); } }));
  var here = visible();
  state.cats.forEach(function (a) {
    var goals = here.filter(function (c) { return c.type === 'goal' && catId(c) === a.id; });
    var done = goals.filter(function (c) { return c.done; }).length;
    chipGrp.appendChild(tint(h('button', { class: 'chip', type: 'button', 'aria-pressed': String(filter === a.id), onclick: function () { setFilter(filter === a.id ? null : a.id); } },
      h('span', { class: 'dot' }), a.name, goals.length ? h('span', { class: 'n', text: done + '/' + goals.length }) : null), a.id));
  });
  if (!readOnly) chipGrp.appendChild(h('button', { class: 'chip editcats', type: 'button', 'aria-expanded': String(catsOpen), text: 'Edit categories', onclick: function () { catsOpen = !catsOpen; renderCats(); renderChips(); } }));
}
function renderHint() { hint.hidden = !state.example || readOnly || !visible().some(function (c) { return c.ex; }); }
function renderYear() {
  var y = page().year || '';
  yearBg.textContent = y;
  yearBg.style.fontSize = Math.min(430, 1720 / Math.max(4, y.length)) + 'px';
}
function setFilter(f) { filter = f; render(); }
function updateStatus() {
  var busy = false, k;
  for (k in writes) if (writes[k].dirty) { busy = true; break; }
  var t;
  if (readOnly) t = 'View only';
  else if (mode === 'loading' || !loadedCards) t = 'Loading…';
  else if (mode === 'local') t = 'Saved on this device only';
  else if (saveErr && busy) t = 'Not saved';
  else t = busy ? 'Saving…' : (window.__vbBlobs ? 'Saved on this device' : 'Saved');
  statusEl.textContent = t;
  statusEl.classList.toggle('on', t === 'Saving…');
  statusEl.classList.toggle('err', t === 'Not saved');
}
function place(el, c) {
  el.style.setProperty('--x', c.x + 'px'); el.style.setProperty('--y', c.y + 'px');
  el.style.setProperty('--w', c.w + 'px'); el.style.setProperty('--r', (c.r || 0) + 'deg');
  el.style.zIndex = c.z || 1;
}
function wordSize(text) {
  var L = 3; String(text || '').split(/\s+/).forEach(function (w) { if (w.length > L) L = w.length; });
  return clamp(150 / L, 9, 44);
}
function whenLabel(w) { return w ? 'By end of ' + w : 'No deadline'; }
function imgSrc(img) { return img.tmp || (img.id ? ((window.__vbBlobs && window.__vbBlobs[img.id]) || '/_blob/' + img.id) : img.data); }
function ed(cls, c, ph, multi) { return makeEditable(h('div', { class: cls, text: c.text || '' }), 'text', ph, multi); }
function kicker(c) { return h('div', { class: 'kicker' }, h('span', { class: 'dot' }), areaOf(c.area).name); }
function cardEl(c) {
  var cls = 'card ' + c.type + (c.done ? ' done' : '') + (sel === c.id ? ' sel' : '') + (filter && catId(c) !== filter ? ' dim' : '');
  var el = tint(h('article', { class: cls, 'data-id': c.id, tabindex: '0', 'aria-label': c.type + ' card, ' + areaOf(c.area).name }), c.area);
  place(el, c);
  if (c.type === 'photo') {
    var frame = h('div', { class: 'frame' });
    frame.style.aspectRatio = '1 / ' + (c.img ? c.img.ar : (c.ar || 1.2));
    var placeholder = function () {
      frame.textContent = '';
      frame.appendChild(sceneCanvas(c));
      frame.appendChild(h('button', { class: 'addp', type: 'button', 'data-act': 'photo', text: 'Add your photo' }));
    };
    if (c.img) {
      var im = h('img', { alt: c.text || 'Photo', draggable: 'false' });
      im.onerror = function () { frame.style.aspectRatio = '1 / ' + (c.ar || 1.2); placeholder(); fit(); };
      im.src = imgSrc(c.img); frame.appendChild(im);
    } else placeholder();
    el.appendChild(h('div', { class: 'tape' }));
    el.appendChild(h('div', { class: 'print' }, frame, h('div', { class: 'cap' }, ed('txt', c, 'Caption'))));
  } else if (c.type === 'goal') {
    var slip = h('div', { class: 'slip' }, kicker(c), ed('txt gtxt', c, 'What will you do?'));
    if (c.steps && c.steps.length) {
      var ul = h('ul', { class: 'steps' });
      c.steps.forEach(function (s, i) {
        var t = makeEditable(h('div', { class: 'txt stxt', text: s.t }), 'step', 'Step');
        t.dataset.i = i;
        ul.appendChild(h('li', { class: s.d ? 'on' : '' },
          h('button', { class: 'sbox', type: 'button', 'data-act': 'step', 'data-i': i, 'aria-pressed': String(!!s.d), 'aria-label': 'Step done', html: ICON.check }), t));
      });
      slip.appendChild(ul);
    }
    slip.appendChild(h('div', { class: 'foot' },
      h('button', { class: 'when', type: 'button', 'data-act': 'when', title: 'Change the deadline', text: whenLabel(c.when) }),
      h('button', { class: 'tick', type: 'button', 'data-act': 'done', 'aria-pressed': String(!!c.done) }, h('i', { html: ICON.check }), c.done ? 'Done' : 'Mark done')));
    el.appendChild(slip);
  } else if (c.type === 'word') {
    var w = ed('txt', c, 'A word');
    w.style.fontSize = wordSize(c.text) + 'cqw';
    el.appendChild(w);
  } else {
    el.appendChild(h('div', { class: 'tape' }));
    el.appendChild(h('div', { class: 'slip' }, ed('txt', c, 'Write it down', true), kicker(c)));
  }
  el.appendChild(h('span', { class: 'handle', 'aria-hidden': 'true' }));
  return el;
}
function node(id) { return id ? board.querySelector('.card[data-id="' + id + '"]') : null; }
function render() {
  pendingRender = false;
  renderTabs(); renderTally(); renderChips(); renderHint(); renderYear(); updateStatus();
  board.textContent = ''; board.appendChild(yearBg);
  var list = visible();
  if (stacked) list.sort(function (a, b) { return (a.y - b.y) || (a.x - b.x); });
  if (!loadedCards) board.appendChild(h('p', { class: 'empty', text: slow ? 'Your saved board cannot be reached yet. It will appear here when the connection returns.' : 'Loading your board…' }));
  else if (!list.length) board.appendChild(h('p', { class: 'empty', text: readOnly ? 'Nothing is pinned to this board yet.' : 'Nothing pinned yet. Add a photo, a goal, a word or a note from the bar above.' }));
  if (loadedCards && list.length && !entered) { entered = true; board.classList.add('enter'); setTimeout(function () { board.classList.remove('enter'); }, 1800); }
  list.forEach(function (c, i) { var el = cardEl(c); el.style.setProperty('--i', i); board.appendChild(el); });
  fit(); showToolbar();
}
function fit() {
  var sw = stage.clientWidth; if (!sw) return;
  var now = sw < STACK_BELOW;
  if (now !== stacked) { stacked = now; stage.classList.toggle('stacked', stacked); render(); return; }
  if (stacked) {
    scale = 1; board.style.transform = ''; board.style.height = ''; board.style.left = ''; stage.style.height = '';
  } else {
    scale = Math.min(MAX_SCALE, sw / W);
    var maxB = MIN_H;
    board.querySelectorAll('.card').forEach(function (el) { maxB = Math.max(maxB, el.offsetTop + el.offsetHeight + 70); });
    board.style.height = maxB + 'px';
    board.style.transform = 'scale(' + scale + ')';
    board.style.left = Math.max(0, (sw - W * scale) / 2) + 'px';
    stage.style.height = Math.ceil(maxB * scale) + 'px';
  }
  positionToolbar();
}

/* ---------- selection and card toolbar ---------- */
function select(id) {
  if (sel === id) return;
  var old = node(sel); if (old) old.classList.remove('sel');
  sel = id;
  var el = node(sel); if (el) el.classList.add('sel');
  showToolbar();
}
function tbBtn(act, label, html, pressed) {
  var b = h('button', { type: 'button', 'data-act': act, title: label, 'aria-label': label });
  if (html) b.innerHTML = html;
  if (pressed != null) b.setAttribute('aria-pressed', String(pressed));
  return b;
}
function showToolbar() {
  var c = byId(sel);
  tb.textContent = '';
  if (!c || !node(sel) || readOnly) { tb.hidden = true; return; }
  state.cats.forEach(function (a) {
    var b = tint(tbBtn('area:' + a.id, a.name, null, catId(c) === a.id), a.id);
    b.appendChild(h('span', { class: 'dot' })); tb.appendChild(b);
  });
  tb.appendChild(h('span', { class: 'sep' }));
  if (!stacked) { tb.appendChild(tbBtn('tiltL', 'Tilt left', ICON.tiltL)); tb.appendChild(tbBtn('tiltR', 'Tilt right', ICON.tiltR)); }
  if (c.type === 'photo') { var p = tbBtn('photo', 'Change the photo'); p.textContent = c.img ? 'Change photo' : 'Add photo'; tb.appendChild(p); }
  if (c.type === 'goal') {
    var s = tbBtn('addstep', 'Add a step'); s.textContent = '+ Step'; tb.appendChild(s);
    if (sample && !claudeOff) {
      var k = tbBtn('steps', 'Ask Claude to break this goal into steps');
      k.textContent = stepBusy[c.id] ? 'Thinking…' : 'Break into steps'; k.disabled = !!stepBusy[c.id]; tb.appendChild(k);
    }
  }
  if (state.pages.length > 1) {
    var sl = h('select', { id: 'move-page', 'aria-label': 'Move to another page', title: 'Move to another page' });
    state.pages.forEach(function (p) {
      var o = h('option', { value: p.id, text: (p.id === pageOf(c) ? 'On: ' : 'Move to: ') + p.name });
      if (p.id === pageOf(c)) o.selected = true;
      sl.appendChild(o);
    });
    tb.appendChild(sl);
  }
  tb.appendChild(tbBtn('dup', 'Duplicate', ICON.dup));
  tb.appendChild(tbBtn('del', 'Delete', ICON.del));
  tb.hidden = false; positionToolbar();
}
function positionToolbar() {
  var el = node(sel); if (tb.hidden || !el) return;
  var r = el.getBoundingClientRect(), s = stage.getBoundingClientRect(), barB = bar.getBoundingClientRect().bottom;
  var th = tb.offsetHeight, tw = tb.offsetWidth;
  var top = r.top - s.top - th - 12;
  if (r.top - th - 12 < Math.max(barB, s.top)) top = r.bottom - s.top + 12;
  tb.style.top = top + 'px';
  tb.style.left = clamp(r.left - s.left + (r.width - tw) / 2, 4, Math.max(4, s.width - tw - 4)) + 'px';
}
tb.addEventListener('click', function (e) {
  var b = e.target.closest('[data-act]'), c = byId(sel); if (!b || !c) return;
  var act = b.dataset.act;
  if (act.indexOf('area:') === 0) { c.area = act.slice(5); c.ex = false; touch(c.id); render(); }
  else if (act === 'tiltL' || act === 'tiltR') { c.r = clamp((c.r || 0) + (act === 'tiltL' ? -1.5 : 1.5), -9, 9); place(node(sel), c); touch(c.id); positionToolbar(); }
  else if (act === 'photo') pickPhoto(c.id);
  else if (act === 'addstep') {
    c.steps = (c.steps || []).concat([{ t: '', d: false }]); c.ex = false; render();
    var n = node(c.id), all = n && n.querySelectorAll('.stxt'); if (all && all.length) all[all.length - 1].focus();
  }
  else if (act === 'steps') breakDown(c.id);
  else if (act === 'dup') {
    var d = cleanCard(uid(), cardDoc(c)); d.x = c.x + 26; d.y = c.y + 26; d.z = topZ() + 1; d.ex = false;
    if (d.img && c.img.tmp) d.img.tmp = c.img.tmp;
    state.cards.push(d); sel = d.id; touch(d.id); render();
  }
  else if (act === 'del') removeCard(c.id);
});
tb.addEventListener('change', function (e) {
  var c = byId(sel); if (e.target.id !== 'move-page' || !c) return;
  var to = e.target.value, name = '';
  state.pages.forEach(function (p) { if (p.id === to) name = p.name; });
  if (!name || to === pageOf(c)) return;
  c.page = to; c.ex = false; sel = null; touch(c.id); render();
  toast('Moved to "' + name + '".');
});

/* ---------- pages ---------- */
function goPage(id) {
  curPage = id; sel = null; renaming = false;
  try { localStorage.setItem(VIEW, id); } catch (e) {}
  syncHeader(); render();
}
function renderTabs() {
  if (document.activeElement && document.activeElement.id === 'page-name') return;
  tabsEl.textContent = '';
  var p0 = page();
  state.pages.forEach(function (p) {
    var on = p.id === p0.id;
    if (on && renaming && !readOnly) {
      var inp = h('input', { type: 'text', id: 'page-name', value: p.name, maxlength: '40', 'aria-label': 'Page name' }), done = false;
      var commit = function (keep) {
        if (done) return; done = true; renaming = false;
        var v = inp.value.trim();
        if (keep && v && v !== p.name) { p.name = v; touch(META); }
        inp.blur(); renderTabs();
      };
      inp.addEventListener('keydown', function (e) { if (e.key === 'Enter') { e.preventDefault(); commit(true); } else if (e.key === 'Escape') commit(false); });
      inp.addEventListener('blur', function () { setTimeout(function () { commit(true); }, 0); });
      tabsEl.appendChild(inp);
      setTimeout(function () { if (!done) { inp.focus(); inp.select(); } }, 0);
      return;
    }
    tabsEl.appendChild(h('button', { class: 'tab' + (on ? ' on' : ''), type: 'button', 'aria-current': on ? 'page' : null, text: p.name, onclick: function () { goPage(p.id); } }));
  });
  if (readOnly) return;
  if (state.pages.length < 12) tabsEl.appendChild(h('button', { class: 'tab add', type: 'button', text: '+ Page', onclick: addPage }));
  tabsEl.appendChild(h('span', { class: 'gap' }));
  tabsEl.appendChild(h('button', { class: 'btn quiet sm', type: 'button', text: 'Rename page', onclick: function () { renaming = true; renderTabs(); } }));
  if (state.pages.length > 1) tabsEl.appendChild(h('button', { class: 'btn quiet sm', type: 'button', text: 'Delete page', onclick: deletePage }));
}
function addPage() {
  var p = { id: 'p' + uid(), name: 'New page', year: page().year, tagline: '' };
  state.pages.push(p); touch(META);
  goPage(p.id); renaming = true; renderTabs();
}
function deletePage() {
  if (state.pages.length < 2) return;
  var p = page(), i = state.pages.indexOf(p), gone = visible();
  state.pages.splice(i, 1);
  state.cards = state.cards.filter(function (c) { return gone.indexOf(c) < 0; });
  gone.forEach(function (c) { touch(c.id); }); touch(META);
  goPage(state.pages[Math.max(0, i - 1)].id);
  toast('Page "' + p.name + '" deleted' + (gone.length ? ' with its ' + gone.length + ' cards.' : '.'), 'Undo', function () {
    state.pages.splice(i, 0, p); state.cards = state.cards.concat(gone);
    gone.forEach(function (c) { c.page = p.id; touch(c.id); }); touch(META); goPage(p.id);
  });
}

/* ---------- categories ---------- */
function renderCats() {
  catPanel.hidden = !catsOpen || readOnly; catPanel.textContent = '';
  if (catPanel.hidden) return;
  catPanel.appendChild(h('p', { class: 'lbl', text: 'Categories' }));
  state.cats.forEach(function (a, i) {
    var sw = h('button', { class: 'swatch', type: 'button', title: 'Change color', 'aria-label': 'Change the color of ' + a.name });
    sw.style.background = a.color;
    sw.addEventListener('click', function () {
      a.color = PALETTE[(PALETTE.indexOf(a.color) + 1) % PALETTE.length]; touch(META); render(); renderCats();
      var s = catPanel.querySelectorAll('.swatch')[i]; if (s) s.focus();
    });
    var inp = h('input', { type: 'text', id: 'cat-name-' + a.id, value: a.name, maxlength: '28', 'aria-label': 'Category name' });
    inp.addEventListener('input', function () { a.name = inp.value; touch(META); renderChips(); });
    inp.addEventListener('blur', function () { if (!inp.value.trim()) { a.name = 'Untitled'; inp.value = a.name; touch(META); } softRender(); });
    inp.addEventListener('keydown', function (e) { if (e.key === 'Enter') inp.blur(); });
    catPanel.appendChild(h('div', { class: 'catrow' }, sw, inp,
      h('button', { class: 'btn quiet sm', type: 'button', text: 'Delete', disabled: state.cats.length < 2, onclick: function () { deleteCat(a.id); } })));
  });
  catPanel.appendChild(h('div', { class: 'catfoot' },
    h('button', { class: 'btn sm', type: 'button', text: '+ Add category', disabled: state.cats.length >= 8, onclick: addCat }),
    h('button', { class: 'btn sm', type: 'button', text: 'Done', onclick: function () { catsOpen = false; renderCats(); renderChips(); } })));
}
function addCat() {
  if (state.cats.length >= 8) return;
  var used = state.cats.map(function (a) { return a.color; }), color = PALETTE.filter(function (c) { return used.indexOf(c) < 0; })[0] || PALETTE[0];
  var a = { id: 'k' + uid(), name: 'New category', color: color };
  state.cats.push(a); touch(META); render(); renderCats();
  var inp = document.getElementById('cat-name-' + a.id); if (inp) { inp.focus(); inp.select(); }
}
function deleteCat(id) {
  if (state.cats.length < 2) return;
  var a = areaOf(id), i = state.cats.indexOf(a);
  state.cats.splice(i, 1);
  if (filter === id) filter = null;
  touch(META); render(); renderCats();
  toast('"' + a.name + '" deleted. Its cards now show under "' + state.cats[0].name + '".', 'Undo', function () {
    state.cats.splice(i, 0, a); touch(META); render(); renderCats();
  });
}

function removeCard(id) {
  var i = state.cards.findIndex(function (c) { return c.id === id; }); if (i < 0) return;
  var gone = state.cards.splice(i, 1)[0];
  if (sel === id) sel = null;
  touch(id); render();
  toast('Card deleted.', 'Undo', function () { state.cards.splice(i, 0, gone); touch(id); render(); });
}
function clearExamples() {
  var gone = state.cards.filter(function (c) { return c.ex; }), was = state.cards.slice();
  state.cards = state.cards.filter(function (c) { return !c.ex; });
  state.example = false; sel = null;
  gone.forEach(function (c) { touch(c.id); }); touch(META); render();
  if (gone.length) toast(gone.length + ' example cards removed.', 'Undo', function () {
    state.cards = was; state.example = true; gone.forEach(function (c) { touch(c.id); }); touch(META); render();
  });
}

/* ---------- toast ---------- */
function toast(msg, label, fn) {
  clearTimeout(toastTimer); toastEl.textContent = '';
  toastEl.appendChild(h('span', { text: msg }));
  if (label) toastEl.appendChild(h('button', { type: 'button', text: label, onclick: function () { toastEl.hidden = true; fn(); } }));
  toastEl.hidden = false;
  toastTimer = setTimeout(function () { toastEl.hidden = true; }, label ? 8000 : 6000);
}

/* ---------- adding cards ---------- */
function spawnPoint(n) {
  if (stacked) { var maxY = 0; state.cards.forEach(function (c) { if (c.y > maxY) maxY = c.y; }); return { x: 40, y: maxY + 10 + (n || 0) }; }
  var r = board.getBoundingClientRect();
  var vh = window.innerHeight || document.documentElement.clientHeight;
  var cy = (Math.max(r.top, 0) + Math.min(r.bottom, vh)) / 2;
  var x = (r.width / 2) / scale - 130 + ((state.cards.length * 37) % 160) - 80 + (n || 0) * 30;
  var y = (cy - r.top) / scale - 120 + ((state.cards.length * 53) % 120) - 60 + (n || 0) * 30;
  return { x: Math.round(clamp(x, 20, W - 300)), y: Math.round(Math.max(20, y)) };
}
function newCard(type, n, area) {
  var p = spawnPoint(n), cur = byId(sel);
  var c = { id: uid(), type: type, page: page().id, area: area || filter || (cur ? catId(cur) : state.cats[0].id), x: p.x, y: p.y, w: SIZE[type], r: Math.round((Math.random() * 5 - 2.5) * 10) / 10, z: topZ() + 1, text: '' };
  if (type === 'goal') { c.when = ''; c.done = false; c.steps = []; }
  if (type === 'photo') { c.img = null; c.ar = 1.2; c.scene = 'ridge'; }
  state.cards.push(c); return c;
}
function addCard(type) {
  if (readOnly) return;
  var c = newCard(type, 0); sel = c.id; touch(c.id); render();
  var el = node(c.id);
  if (el) { el.scrollIntoView({ block: 'nearest' }); var t = el.querySelector('.txt'); if (t) t.focus(); }
}
var photoTarget = null;
function pickPhoto(id) { if (readOnly) return; photoTarget = id; fileIn.value = ''; fileIn.click(); }
fileIn.addEventListener('change', function () { addPhotos(Array.prototype.slice.call(fileIn.files || []), photoTarget, null); photoTarget = null; });
function addPhotos(files, targetId, at) {
  if (readOnly) return;
  files = files.filter(function (f) { return /^image\//.test(f.type); });
  if (!files.length) { toast('Only image files can go on the board. Try a JPEG or PNG.'); return; }
  var grid = files.length > 2 && !targetId, gridY = 30;
  if (grid) visible().forEach(function (c) { var n = node(c.id); gridY = Math.max(gridY, c.y + (n ? n.offsetHeight : 300) + 40); });
  if (files.length > 24) { files = files.slice(0, 24); toast('The first 24 photos were added. Add the rest in another batch.'); }
  files.forEach(function (f, i) {
    var c = (i === 0 && targetId) ? byId(targetId) : null;
    if (!c) {
      c = newCard('photo', i);
      if (grid) { c.w = 220; c.r = (i % 2 ? 1 : -1) * (1 + (i % 3)); c.x = 28 + (i % 4) * 238; c.y = gridY + Math.floor(i / 4) * 330; }
      else if (at) { c.x = Math.round(clamp(at.x - c.w / 2 + i * 30, 10, W - c.w - 10)); c.y = Math.round(Math.max(10, at.y - 120 + i * 30)); }
      sel = c.id;
    }
    setPhoto(c, f);
  });
  render();
}
function prepImage(file) {
  return createImageBitmap(file).then(function (bmp) {
    var s = Math.min(1, 1600 / Math.max(bmp.width, bmp.height));
    var cv = document.createElement('canvas');
    cv.width = Math.max(1, Math.round(bmp.width * s)); cv.height = Math.max(1, Math.round(bmp.height * s));
    cv.getContext('2d').drawImage(bmp, 0, 0, cv.width, cv.height);
    return new Promise(function (res, rej) {
      cv.toBlob(function (b) { if (b) res({ blob: b, canvas: cv, ar: clamp(cv.height / cv.width, 0.45, 1.7) }); else rej(new Error('encode')); }, 'image/jpeg', 0.86);
    });
  });
}
function smallDataUrl(cv) {
  var s = Math.min(1, 800 / Math.max(cv.width, cv.height));
  var o = document.createElement('canvas'); o.width = Math.round(cv.width * s); o.height = Math.round(cv.height * s);
  o.getContext('2d').drawImage(cv, 0, 0, o.width, o.height);
  return o.toDataURL('image/jpeg', 0.74);
}
function setPhoto(c, file) {
  writes[c.id] = writes[c.id] || {}; writes[c.id].dirty = true; updateStatus();
  prepImage(file).then(function (im) {
    var tmp = URL.createObjectURL(im.blob);
    c.img = { tmp: tmp, ar: im.ar }; c.ex = false; softRender();
    return getCap('assets').then(function (assets) {
      if (!assets) return null;
      return assets.upload(im.blob).catch(function () { return null; });
    }).then(function (r) {
      if (!c.img || c.img.tmp !== tmp) return;
      if (r && r.id) c.img = { id: r.id, tmp: tmp, ar: im.ar };
      else c.img = { data: smallDataUrl(im.canvas), tmp: tmp, ar: im.ar };
      touch(c.id);
    });
  }).catch(function () {
    if (!c.img && c.text === '') { var i = state.cards.indexOf(c); if (i >= 0) state.cards.splice(i, 1); writes[c.id].dirty = false; }
    else touch(c.id);
    render();
    toast('That file could not be read as a photo. Try a JPEG or PNG.');
  });
}

/* ---------- pointer: drag, resize, select ---------- */
var drag = null;
board.addEventListener('pointerdown', function (e) {
  if (readOnly) return;
  var el = e.target.closest('.card');
  if (!el) { select(null); return; }
  var id = el.dataset.id, was = sel === id, c = byId(id);
  select(id);
  if (stacked || !c || e.button > 0) return;
  if (e.target.classList.contains('handle')) {
    drag = { kind: 'size', c: c, el: el, sx: e.clientX, ow: c.w, moved: true };
    e.preventDefault(); try { e.target.setPointerCapture(e.pointerId); } catch (x) {}
    return;
  }
  if (e.target.closest('button')) return;
  var t = e.target.closest('.txt');
  if (t && document.activeElement === t) return;
  if (e.pointerType === 'touch' && !was) return;
  drag = { kind: 'move', c: c, el: el, sx: e.clientX, sy: e.clientY, ox: c.x, oy: c.y, moved: false, pid: e.pointerId };
});
window.addEventListener('pointermove', function (e) {
  if (!drag) return;
  var c = drag.c;
  if (drag.kind === 'size') {
    c.w = Math.round(clamp(drag.ow + (e.clientX - drag.sx) / scale, 140, 720));
    place(drag.el, c); positionToolbar(); return;
  }
  var dx = e.clientX - drag.sx, dy = e.clientY - drag.sy;
  if (!drag.moved) {
    if (Math.abs(dx) + Math.abs(dy) < 6) return;
    drag.moved = true;
    if (document.activeElement && document.activeElement.blur && board.contains(document.activeElement)) document.activeElement.blur();
    var s = window.getSelection && window.getSelection(); if (s && s.removeAllRanges) s.removeAllRanges();
    c.z = topZ() + 1; drag.el.classList.add('drag');
    try { drag.el.setPointerCapture(drag.pid); } catch (x) {}
  }
  c.x = Math.round(clamp(drag.ox + dx / scale, -c.w * 0.4, W - c.w * 0.6));
  c.y = Math.round(Math.max(0, drag.oy + dy / scale));
  place(drag.el, c); positionToolbar();
  e.preventDefault();
});
function endDrag() {
  if (!drag) return;
  var dgr = drag; drag = null;
  dgr.el.classList.remove('drag');
  if (dgr.moved) { suppressClick = dgr.kind === 'move'; setTimeout(function () { suppressClick = false; }, 0); touch(dgr.c.id); }
  if (pendingRender) render(); else if (dgr.moved) fit();
}
window.addEventListener('pointerup', endDrag);
window.addEventListener('pointercancel', endDrag);

board.addEventListener('click', function (e) {
  if (suppressClick) { e.preventDefault(); return; }
  if (readOnly) return;
  var b = e.target.closest('[data-act]'); if (!b) return;
  var el = b.closest('.card'), c = el && byId(el.dataset.id); if (!c) return;
  var act = b.dataset.act;
  if (act === 'photo') pickPhoto(c.id);
  else if (act === 'when') { c.when = WHENS[(WHENS.indexOf(c.when || '') + 1) % WHENS.length]; c.ex = false; b.textContent = whenLabel(c.when); touch(c.id); }
  else if (act === 'done') { c.done = !c.done; c.ex = false; touch(c.id); render(); var n = node(c.id); if (n) { var k = n.querySelector('.tick'); if (k) k.focus(); } }
  else if (act === 'step') { var s = c.steps && c.steps[+b.dataset.i]; if (s) { s.d = !s.d; c.ex = false; touch(c.id); render(); } }
});

/* ---------- text editing ---------- */
function readText(el) {
  var out = '';
  (function walk(n) {
    Array.prototype.forEach.call(n.childNodes, function (ch) {
      if (ch.nodeType === 3) out += ch.data;
      else if (ch.nodeName === 'BR') out += '\n';
      else { if (out && !/\n$/.test(out) && /^(DIV|P)$/.test(ch.nodeName)) out += '\n'; walk(ch); }
    });
  })(el);
  return out.replace(/\u00a0/g, ' ').replace(/\n+$/, '');
}
app.addEventListener('input', function (e) {
  var t = e.target; if (!t.dataset || !t.dataset.field || readOnly) return;
  var val = readText(t);
  if (t.dataset.root) {
    page()[t.dataset.field] = val;
    if (t.dataset.field === 'year') renderYear();
    touch(META); return;
  }
  var el = t.closest('.card'), c = el && byId(el.dataset.id); if (!c) return;
  if (t.dataset.field === 'step') { var s = c.steps && c.steps[+t.dataset.i]; if (s) s.t = val; }
  else { c.text = val; if (c.type === 'word') t.style.fontSize = wordSize(val) + 'cqw'; }
  c.ex = false; positionToolbar(); touch(c.id);
});
app.addEventListener('keydown', function (e) {
  var t = e.target;
  if (t.dataset && t.dataset.field) {
    if (e.key === 'Enter' && !(t.dataset.multi && !e.metaKey && !e.ctrlKey)) { e.preventDefault(); t.blur(); }
    else if (e.key === 'Escape') t.blur();
    return;
  }
  if (t.classList && t.classList.contains('card') && !readOnly) {
    var c = byId(t.dataset.id); if (!c) return;
    var step = e.shiftKey ? 1 : 10, mv = { ArrowLeft: [-step, 0], ArrowRight: [step, 0], ArrowUp: [0, -step], ArrowDown: [0, step] }[e.key];
    if (mv && !stacked) { e.preventDefault(); select(c.id); c.x = clamp(c.x + mv[0], -c.w * 0.4, W - c.w * 0.6); c.y = Math.max(0, c.y + mv[1]); place(t, c); touch(c.id); fit(); }
    else if (e.key === 'Enter') { e.preventDefault(); select(c.id); var x = t.querySelector('.txt'); if (x) x.focus(); }
    else if (e.key === 'Delete' || e.key === 'Backspace') { e.preventDefault(); removeCard(c.id); }
    else if (e.key === 'Escape') { select(null); t.blur(); }
  }
});
app.addEventListener('focusin', function (e) {
  var el = e.target.closest && e.target.closest('.card'); if (el && !readOnly) select(el.dataset.id);
});
app.addEventListener('focusout', function (e) {
  var t = e.target; if (!t.dataset || !t.dataset.field) return;
  var empty = !readText(t).trim();
  if (empty) t.textContent = '';
  if (t.dataset.root) return;
  if (t.dataset.field === 'step' && empty) {
    var el = t.closest('.card'), c = el && byId(el.dataset.id);
    if (c && c.steps) { c.steps.splice(+t.dataset.i, 1); touch(c.id); pendingRender = true; }
  }
  setTimeout(function () { if (pendingRender && !drag && !editingOnBoard()) render(); else fit(); }, 0);
});
app.addEventListener('paste', function (e) {
  var t = e.target, cd = e.clipboardData; if (!cd) return;
  if (t.dataset && t.dataset.field) {
    if (t.contentEditable === 'plaintext-only') return;
    e.preventDefault(); document.execCommand('insertText', false, cd.getData('text/plain'));
    return;
  }
  if (t.tagName === 'TEXTAREA' || t.tagName === 'INPUT') return;
  var files = Array.prototype.slice.call(cd.files || []);
  if (files.length) { e.preventDefault(); addPhotos(files, null, null); }
});

/* ---------- file drop ---------- */
function hasFiles(e) { var t = e.dataTransfer && e.dataTransfer.types; return t && Array.prototype.indexOf.call(t, 'Files') >= 0; }
stage.addEventListener('dragover', function (e) { if (hasFiles(e) && !readOnly) { e.preventDefault(); stage.classList.add('dropping'); } });
stage.addEventListener('dragleave', function () { stage.classList.remove('dropping'); });
stage.addEventListener('drop', function (e) {
  if (!hasFiles(e) || readOnly) return;
  e.preventDefault(); stage.classList.remove('dropping');
  var el = e.target.closest && e.target.closest('.card.photo'), r = board.getBoundingClientRect();
  var at = stacked ? null : { x: (e.clientX - r.left) / scale, y: (e.clientY - r.top) / scale };
  addPhotos(Array.prototype.slice.call(e.dataTransfer.files || []), el ? el.dataset.id : null, at);
});
