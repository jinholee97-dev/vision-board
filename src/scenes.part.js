/* ---------- placeholder scenes ---------- */
function hash(s) { var x = 2166136261; for (var i = 0; i < s.length; i++) { x ^= s.charCodeAt(i); x = Math.imul(x, 16777619); } return x >>> 0; }
function rng(a) { return function () { a |= 0; a = a + 0x6D2B79F5 | 0; var t = Math.imul(a ^ a >>> 15, 1 | a); t = t + Math.imul(t ^ t >>> 7, 61 | t) ^ t; return ((t ^ t >>> 14) >>> 0) / 4294967296; }; }
function sceneCanvas(c) {
  var key = c.id + ':' + c.scene + ':' + c.ar;
  if (sceneCache[key]) return sceneCache[key];
  var cv = document.createElement('canvas'); cv.width = 480; cv.height = Math.round(480 * (c.ar || 1.2));
  cv.setAttribute('role', 'img'); cv.setAttribute('aria-label', 'Placeholder picture');
  try { drawScene(cv, c.scene || 'ridge', hash(c.id)); } catch (e) {}
  sceneCache[key] = cv; return cv;
}
function drawScene(cv, kind, seed) {
  var g = cv.getContext('2d'), w = cv.width, hh = cv.height, R = rng(seed), i, x, u, y, ph;
  function grad(stops, y0, y1) { var gr = g.createLinearGradient(0, y0, 0, y1); stops.forEach(function (s) { gr.addColorStop(s[0], s[1]); }); return gr; }
  function glow(cx, cy, r, col) { var gr = g.createRadialGradient(cx, cy, 0, cx, cy, r); gr.addColorStop(0, col); gr.addColorStop(1, 'rgba(0,0,0,0)'); g.fillStyle = gr; g.fillRect(0, 0, w, hh); }
  if (kind === 'skyline') {
    g.fillStyle = grad([[0, '#07090f'], [.5, '#1a1722'], [.8, '#5d3527'], [1, '#b06a3c']], 0, hh * .92); g.fillRect(0, 0, w, hh);
    glow(w * .3, hh * .88, w * .65, 'rgba(235,150,80,.4)');
    for (var L = 0; L < 2; L++) {
      x = -10;
      while (x < w) {
        var bw = w * (.07 + R() * .1), bh = hh * (L ? .22 + R() * .4 : .38 + R() * .34), top = hh - bh;
        g.fillStyle = L ? '#09080a' : '#221c24'; g.fillRect(x, top, bw, bh);
        if (L) for (var wy = top + 8; wy < hh - 6; wy += 11) for (var wx = x + 5; wx < x + bw - 6; wx += 9) if (R() < .17) { g.fillStyle = 'rgba(236,192,112,' + (.35 + R() * .6) + ')'; g.fillRect(wx, wy, 4, 6); }
        x += bw + (L ? R() * 8 : R() * 16);
      }
    }
  } else if (kind === 'road') {
    var hz = hh * .5, vx = w * .52;
    g.fillStyle = grad([[0, '#0b0e17'], [.55, '#33252a'], [.86, '#b9643a'], [1, '#f0b06a']], 0, hz); g.fillRect(0, 0, w, hz);
    glow(vx, hz, w * .6, 'rgba(255,190,110,.6)');
    g.fillStyle = '#ffdca6'; g.beginPath(); g.arc(vx, hz + 2, w * .07, Math.PI, 0); g.fill();
    g.fillStyle = grad([[0, '#1f1612'], [1, '#060505']], hz, hh); g.fillRect(0, hz, w, hh - hz);
    ph = R() * 6; g.fillStyle = '#0d0a0a'; g.beginPath(); g.moveTo(0, hz + 1);
    for (x = 0; x <= w; x += 4) { u = x / w; g.lineTo(x, hz - hh * .07 * (1 + Math.sin(u * 7 + ph) * .6) * Math.min(1, Math.abs(u - .52) * 2.4)); }
    g.lineTo(w, hz + 1); g.closePath(); g.fill();
    g.fillStyle = '#19120f'; g.beginPath(); g.moveTo(vx - 2, hz); g.lineTo(vx + 2, hz); g.lineTo(w * .95, hh); g.lineTo(w * .12, hh); g.closePath(); g.fill();
    g.fillStyle = 'rgba(242,202,142,.78)';
    for (i = 0; i < 9; i++) {
      var a = Math.pow(i / 9, 2.2), b = Math.pow((i + .45) / 9, 2.2), bx = w * .535;
      var y0 = hz + (hh - hz) * a, y1 = hz + (hh - hz) * b, c0 = vx + (bx - vx) * a, c1 = vx + (bx - vx) * b;
      g.beginPath(); g.moveTo(c0 - .5 - 5 * a, y0); g.lineTo(c0 + .5 + 5 * a, y0); g.lineTo(c1 + .5 + 5 * b, y1); g.lineTo(c1 - .5 - 5 * b, y1); g.closePath(); g.fill();
    }
  } else if (kind === 'sea') {
    var hz2 = hh * .7;
    g.fillStyle = grad([[0, '#04070d'], [1, '#0b1e24']], 0, hz2); g.fillRect(0, 0, w, hz2);
    for (i = 0; i < 110; i++) { g.fillStyle = 'rgba(255,255,255,' + (R() * .7) + ')'; g.fillRect(R() * w, R() * hz2, 1.3, 1.3); }
    g.globalCompositeOperation = 'screen';
    for (i = 0; i < 3; i++) {
      ph = R() * 6; var yb = hz2 * (.34 + .2 * i);
      for (x = 0; x < w; x += 3) {
        u = x / w; y = yb + Math.sin(u * 5 + ph) * hh * .06 + Math.sin(u * 11 + ph * 2) * hh * .02;
        var len = hh * (.24 + .1 * Math.sin(u * 9 + ph)), gr = g.createLinearGradient(0, y - len, 0, y);
        gr.addColorStop(0, 'rgba(60,220,170,0)'); gr.addColorStop(.8, 'rgba(90,230,180,' + (.12 + .06 * Math.sin(u * 23 + ph)) + ')'); gr.addColorStop(1, 'rgba(160,120,220,0)');
        g.fillStyle = gr; g.fillRect(x, y - len, 3, len);
      }
    }
    g.globalCompositeOperation = 'source-over';
    g.fillStyle = grad([[0, '#0c2a2c'], [1, '#030607']], hz2, hh); g.fillRect(0, hz2, w, hh - hz2);
    for (i = 0; i < 46; i++) { g.fillStyle = 'rgba(110,230,190,' + (R() * .14) + ')'; g.fillRect(R() * w, hz2 + R() * (hh - hz2), 20 + R() * 60, 1.5); }
    ph = R() * 6; g.fillStyle = '#04080a'; g.beginPath(); g.moveTo(0, hz2 + 2);
    for (x = 0; x <= w; x += 4) { u = x / w; g.lineTo(x, hz2 - hh * .035 * (1 + Math.sin(u * 6 + ph) * .7 + Math.sin(u * 17 + ph) * .2)); }
    g.lineTo(w, hz2 + 2); g.closePath(); g.fill();
  } else {
    g.fillStyle = grad([[0, '#080c16'], [.42, '#231d2c'], [.6, '#8e4a34'], [.7, '#c98a52'], [1, '#1a1210']], 0, hh); g.fillRect(0, 0, w, hh);
    glow(w * .66, hh * .6, w * .5, 'rgba(255,196,120,.55)');
    for (i = 0; i < 5; i++) {
      var t = i / 4, base = hh * (.58 + .1 * i), amp = hh * (.11 - .015 * i), f1 = 1.2 + R() * 1.2, f2 = 3 + R() * 3; ph = R() * 9;
      g.beginPath(); g.moveTo(0, hh);
      for (x = 0; x <= w; x += 4) { u = x / w; g.lineTo(x, base - amp * (Math.sin(u * Math.PI * f1 + ph) * .6 + Math.sin(u * Math.PI * f2 + ph * 2) * .25 + Math.sin(u * 31 + ph) * .05) - amp * .3); }
      g.lineTo(w, hh); g.closePath();
      var v = Math.round(58 - 52 * t); g.fillStyle = 'rgb(' + (v + 10) + ',' + Math.round(v * .8 + 4) + ',' + Math.round(v * .85 + 8) + ')'; g.fill();
    }
  }
  var vg = g.createRadialGradient(w / 2, hh / 2, Math.min(w, hh) * .35, w / 2, hh / 2, Math.max(w, hh) * .75);
  vg.addColorStop(0, 'rgba(0,0,0,0)'); vg.addColorStop(1, 'rgba(0,0,0,.6)'); g.fillStyle = vg; g.fillRect(0, 0, w, hh);
  var id = g.getImageData(0, 0, w, hh), px = id.data, n;
  for (i = 0; i < px.length; i += 4) { n = (R() - .5) * 24; px[i] += n; px[i + 1] += n; px[i + 2] += n; }
  g.putImageData(id, 0, 0);
}

