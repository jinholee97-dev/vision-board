/* ---------- start ---------- */
stacked = stage.clientWidth > 0 && stage.clientWidth < STACK_BELOW;
stage.classList.toggle('stacked', stacked);
render();
if (window.ResizeObserver) new ResizeObserver(function () { fit(); }).observe(stage); else window.addEventListener('resize', fit);
window.addEventListener('scroll', positionToolbar, { passive: true });
if (document.fonts && document.fonts.ready) document.fonts.ready.then(function () { fit(); });

getCap('db').then(function (d) {
  if (!d) { mode = 'local'; readLocal(); loadedCards = true; syncHeader(); render(); return; }
  db = d; mode = 'db';
  slowTimer = setTimeout(function () { if (!loadedCards) { slow = true; render(); } }, 10000);
  try {
    db.doc('board/meta').onSnapshot(onMeta, noop);
    db.collection('cards').onSnapshot(onCards, onDbError);
  } catch (e) { onDbError(e); }
  Object.keys(writes).forEach(flush);
  updateStatus();
});
getCap('user').then(function (u) {
  if (!u || !u.canEdit) return;
  Promise.resolve(u.canEdit()).then(function (v) {
    if (v !== false) return;
    readOnly = true; document.body.classList.add('ro');
    yrEl.contentEditable = 'false'; h1.contentEditable = 'false';
    render();
  }, noop);
});
getCap('sample').then(function (s) { sample = typeof s === 'function' ? s : null; applyClaude(); });
getCap('desktop').then(setupDesktop);
})();
