/* A little model of your club, seen from the air: the ground with its stands,
   the training pitches, the academy and the medical room. It grows as you
   build. Drawn a pixel at a time so nothing is smudged. */
(function (root) {
  'use strict';
  var FL = root.FL = root.FL || {};
  var W = 190, H = 134, OX = 85, OY = 35, PX = 104, PY = 84;

  function dark(h, k) { var n = parseInt(h.slice(1), 16); return 'rgb(' + [n >> 16, n >> 8 & 255, n & 255].map(function (v) { return Math.min(255, Math.round(v * k)); }) + ')'; }

  function Pen(x) { this.x = x; }
  var P = Pen.prototype;
  P.dot = function (a, b, z, c, w, h) { this.x.fillStyle = c; this.x.fillRect(Math.round(OX + a - b), Math.round(OY + (a + b) / 2 - z), w || 1, h || 1); };
  /* A flat piece of ground, or a roof when z is above it. */
  P.flat = function (a, b, w, d, z, c) {
    var x = this.x, v, u0, u1, s; x.fillStyle = c;
    for (s = Math.ceil((a + b) / 2); s < (a + w + b + d) / 2; s++) { v = s * 2 + 1; u0 = Math.ceil(Math.max(2 * a - v, v - 2 * (b + d))); u1 = Math.floor(Math.min(2 * (a + w) - v, v - 2 * b)); if (u1 > u0) x.fillRect(OX + u0, OY + s - z, u1 - u0, 1); }
  };
  /* A block, with its top and the two sides you can see. */
  P.box = function (a, b, w, d, z0, z1, top, left, right) {
    var x = this.x, i;
    x.fillStyle = left; for (i = 0; i < w; i++) x.fillRect(OX + a + i - b - d, OY + Math.floor((a + i + b + d) / 2) - z1, 1, z1 - z0);
    x.fillStyle = right; for (i = 0; i < d; i++) x.fillRect(OX + a + w - b - i - 1, OY + Math.floor((a + w + b + i) / 2) - z1, 1, z1 - z0);
    this.flat(a, b, w, d, z1, top);
  };
  P.line = function (a, b, a2, b2, c) { var n = Math.max(Math.abs(a2 - a), Math.abs(b2 - b)), i; for (i = 0; i <= n; i++) this.dot(a + (a2 - a) * i / n, b + (b2 - b) * i / n, 0, c); };
  P.pitch = function (a, b, w, d, c1, c2, line) {
    for (var i = 0; i < w; i += 4) this.flat(a + i, b, Math.min(4, w - i), d, 0, (i >> 2) & 1 ? c1 : c2);
    this.line(a + 1, b + 1, a + w - 1, b + 1, line); this.line(a + 1, b + d - 1, a + w - 1, b + d - 1, line); this.line(a + 1, b + 1, a + 1, b + d - 1, line); this.line(a + w - 1, b + 1, a + w - 1, b + d - 1, line); this.line(a + w / 2, b + 1, a + w / 2, b + d - 1, line);
  };
  P.tree = function (a, b, s) { var x = Math.round(OX + a - b), y = Math.round(OY + (a + b) / 2); this.x.fillStyle = '#3a2c22'; this.x.fillRect(x, y - 2, 1, 2); this.x.fillStyle = '#17452f'; this.x.fillRect(x - 2, y - 5 - s, 5, 3 + s); this.x.fillRect(x - 1, y - 6 - s, 3, 5 + s); this.x.fillStyle = '#24633f'; this.x.fillRect(x - 1, y - 6 - s, 2, 2); };
  P.lamp = function (a, b, h) {
    var x = Math.round(OX + a - b), y = Math.round(OY + (a + b) / 2);
    this.x.fillStyle = '#7f8ca3'; this.x.fillRect(x, y - h, 1, h); this.x.fillStyle = 'rgba(255,236,150,.10)'; this.x.fillRect(x - 6, y - h - 5, 13, 10); this.x.fillRect(x - 4, y - h - 7, 9, 14);
    this.x.fillStyle = '#4a566e'; this.x.fillRect(x - 3, y - h - 3, 7, 4); this.x.fillStyle = '#fff3b8'; for (var i = 0; i < 6; i++) this.x.fillRect(x - 2 + (i % 3) * 2, y - h - 2 + (i > 2 ? 2 : 0), 1, 1);
  };
  P.fence = function (a, b, w, d) { var i; for (i = 0; i <= w; i += 2) { this.dot(a + i, b + d, 2, i & 2 ? '#ffd84a' : '#2a2a30', 1, 2); } for (i = 0; i <= d; i += 2) this.dot(a + w, b + i, 2, i & 2 ? '#ffd84a' : '#2a2a30', 1, 2); };
  P.crane = function (a, b, h) { var x = Math.round(OX + a - b), y = Math.round(OY + (a + b) / 2), i; this.x.fillStyle = '#e8a92c'; for (i = 0; i < h; i += 2) { this.x.fillRect(x, y - i, 1, 2); this.x.fillRect(x + 2, y - i, 1, 2); this.x.fillRect(x + 1, y - i - (i & 2 ? 0 : 1), 1, 1); } this.x.fillRect(x - 6, y - h - 1, 24, 2); this.x.fillStyle = '#c9d2e2'; this.x.fillRect(x + 14, y - h + 1, 1, 9); this.x.fillStyle = '#5b6780'; this.x.fillRect(x - 6, y - h + 1, 3, 3); this.x.fillRect(x + 13, y - h + 10, 3, 2); };
  P.house = function (a, b, w, d, h, roof, wall, r) {
    var i, j; this.box(a, b, w, d, 0, h, roof, wall, dark('#8b97ad', 0.72));
    for (j = 3; j < h; j += 4) { for (i = 2; i < w - 1; i += 3) this.dot(a + i, b + d, j + 1, r.chance(0.6) ? '#ffe08a' : '#33425f', 1, 2); for (i = 2; i < d - 1; i += 3) this.dot(a + w - 0.5, b + i, j + 1, r.chance(0.6) ? '#ffd46a' : '#26334f', 1, 2); }
  };

  /* club: its colours; q: the club in the career, for how much is built. */
  FL.grounds = function (club, q, scale) {
    var c = document.createElement('canvas'), x = c.getContext('2d'), p = new Pen(x), k = club.kit, f = q.fac, r = new FL.Rng('ground' + club.id), i, j, on = {}, seat = k.shirt, trim = k.alt === k.shirt ? '#dfe6f2' : k.alt;
    c.width = W; c.height = H; c.className = 'model'; c.style.width = W * (scale || 2) + 'px'; c.setAttribute('role', 'img'); c.setAttribute('aria-label', club.ground + ': ' + f.seats.toLocaleString('en-GB') + ' seats, training ground level ' + f.tr + ', academy level ' + f.yo + ', medical room level ' + f.md + '.');
    q.works.forEach(function (w) { on[w.k] = 1; });

    // the plot, with its edge of earth
    p.box(0, 0, PX, PY, -4, 0, '#1b4a34', '#3a2d25', '#2c221d');
    for (i = 0; i < 260; i++) p.dot(r.range(1, PX - 1), r.range(1, PY - 1), 0, r.chance(0.5) ? '#205539' : '#17412d');
    p.flat(74, 0, 5, PY, 0, '#33405a'); p.flat(0, 62, PX, 5, 0, '#33405a');
    for (i = 2; i < PY; i += 6) p.dot(76.5, i, 0, '#77849c', 1, 1); for (i = 2; i < PX; i += 6) p.dot(i, 64.5, 0, '#77849c', 1, 1);

    // the ground: how high the stands go depends on the seats
    var n = Math.max(2, Math.min(10, Math.round(Math.sqrt(f.seats / 780)))), front = Math.max(1, Math.round(n * 0.5)), a = 20 + Math.max(0, n - 6), b = 18 + Math.max(0, n - 6), w = 40, d = 26, rd = 2, rh = 2, z;
    p.flat(a - n * rd - 3, b - n * rd - 3, w + (n + front) * rd + 8, d + (n + front) * rd + 8, 0, '#2a3650');
    p.pitch(a, b, w, d, '#37a35a', '#2f9450', '#dff2e2');
    p.line(a + 1, b + d / 2 - 4, a + 6, b + d / 2 - 4, '#dff2e2'); p.line(a + 6, b + d / 2 - 4, a + 6, b + d / 2 + 4, '#dff2e2'); p.line(a + 1, b + d / 2 + 4, a + 6, b + d / 2 + 4, '#dff2e2');
    p.line(a + w - 1, b + d / 2 - 4, a + w - 6, b + d / 2 - 4, '#dff2e2'); p.line(a + w - 6, b + d / 2 - 4, a + w - 6, b + d / 2 + 4, '#dff2e2'); p.line(a + w - 1, b + d / 2 + 4, a + w - 6, b + d / 2 + 4, '#dff2e2');
    p.lamp(a - n * rd - 2, b - n * rd - 2, 26 + n);
    // far side and left end, seen from the front
    for (i = n - 1; i >= 0; i--) { z = 2 + i * rh; p.box(a - 1, b - 2 - (i + 1) * rd, w + 2, rd, 0, z, i % 3 === 2 ? trim : seat, dark(seat, 0.62), dark(seat, 0.5)); for (j = 0; j < w; j += 2) if (r.chance(0.35)) p.dot(a + j, b - 1.5 - (i + 1) * rd + 0.5, z, r.pick(['#f1e4cf', '#2b2f3c', '#d9d9e2', trim])); }
    for (i = n - 1; i >= 0; i--) { z = 2 + i * rh; p.box(a - 2 - (i + 1) * rd, b - 1, rd, d + 2, 0, z, i % 3 === 2 ? trim : seat, dark(seat, 0.5), dark(seat, 0.62)); for (j = 0; j < d; j += 2) if (r.chance(0.35)) p.dot(a - 1.5 - (i + 1) * rd + 0.5, b + j, z, r.pick(['#f1e4cf', '#2b2f3c', '#d9d9e2', trim])); }
    if (n > 3) {
      z = 2 + n * rh + 5; var deep = Math.round(n * rd * 0.62);
      for (i = 0; i <= w; i += 10) p.dot(a - 1 + i, b - 2 - n * rd + 1, z, '#8d99b0', 1, 6);
      p.box(a - 2, b - 3 - n * rd, w + 4, deep, z, z + 1, '#d5dcea', trim, '#9aa7bf');
      if (n > 5) { for (i = 0; i <= d; i += 9) p.dot(a - 2 - n * rd + 1, b + i, z, '#8d99b0', 1, 6); p.box(a - 3 - n * rd, b - 2, deep, d + 4, z, z + 1, '#c3ccdd', '#8c99b3', trim); }
    }
    p.lamp(a + w + 4, b - n * rd - 1, 26 + n); 
    // near side and right end, seen from behind
    for (i = 0; i < front; i++) { z = 2 + i * rh; p.box(a + w + 2 + i * rd, b - 1, rd, d + 2, 0, z, seat, '#5b6780', i === front - 1 ? '#7a88a3' : dark(seat, 0.5)); }
    for (i = 0; i < front; i++) { z = 2 + i * rh; p.box(a - 1, b + d + 2 + i * rd, w + 2, rd, 0, z, seat, i === front - 1 ? '#8b98b1' : dark(seat, 0.6), '#5b6780'); }
    for (i = 4; i < w; i += 7) p.dot(a + i, b + d + 2 + front * rd, Math.min(4, 2 + front), '#ffe08a', 2, 2);
    p.lamp(a - n * rd - 1, b + d + 5, 24 + n);
    if (on.seats) { p.fence(a - 1, b + d + 4 + front * rd, w + 2, 2); p.crane(a + w - 4, b - n * rd - 4, 40); }

    // training pitches and the building beside them
    p.pitch(83, 4, 18, 16, '#2d8049', '#28743f', '#b9d9c0'); if (f.tr > 3) p.pitch(83, 23, 18, 16, '#2d8049', '#28743f', '#b9d9c0'); else for (i = 0; i < 3; i++) p.tree(86 + i * 6, 30, i % 2);
    for (i = 0; i < 6; i++) p.dot(86 + (i % 3) * 5, 9 + (i > 2 ? 6 : 0), 0, '#ff9a4a');
    p.house(84, 44, 15, 9 + (f.tr > 6 ? 5 : 0), 4 + Math.ceil(f.tr / 2) * 2, trim === '#ffffff' ? '#cfd8e6' : dark(seat, 0.9), '#aab6cb', r);
    if (on.tr) { p.fence(82, 42, 20, 16); p.crane(98, 42, 30); }

    // academy
    p.pitch(26, 70, 14, 10, '#2d8049', '#28743f', '#b9d9c0');
    p.house(5, 70, 17, 10, 4 + Math.ceil(f.yo / 2) * 3, dark(seat, 0.8), '#b9a98c', r); if (f.yo > 6) p.house(6, 71, 8, 6, 8 + f.yo * 2, seat, '#a89878', r);
    if (on.yo) { p.fence(3, 69, 21, 13); p.crane(20, 69, 34); }

    // medical room, with a green cross on the roof
    j = 4 + Math.ceil(f.md / 3) * 3; p.house(52, 71, 12 + (f.md > 5 ? 5 : 0), 9, j, '#eef2f8', '#c6cfde', r);
    p.flat(56, 74.5, 6, 2, j, '#2fae66'); p.flat(58, 72.5, 2, 6, j, '#2fae66');
    if (on.md) { p.fence(50, 70, 20, 12); p.crane(66, 70, 28); }

    // a few cars, more for a bigger club, and trees round the edge
    for (i = 0; i < Math.min(9, 2 + n); i++) p.box(82 + (i % 3) * 7, 70 + Math.floor(i / 3) * 5, 4, 2, 0, 2, r.pick(['#d64545', '#e8eef8', '#3b6fb5', '#f0c33c', '#5b6780']), '#1d2434', '#151b29');
    [[4, 60], [70, 4], [70, 14], [71, 58], [3, 12], [2, 30], [46, 80], [73, 72], [24, 68], [43, 69]].forEach(function (t, m) { p.tree(t[0], t[1], m % 2); });
    return c;
  };
})(typeof window !== 'undefined' ? window : globalThis);
