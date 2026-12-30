/* The ground: grass, lines, stands, crowd, advertising boards and goals.
   Everything is painted once into canvases when a match loads. */
(function (root) {
  'use strict';
  var FL = root.FL = root.FL || {};
  var F = FL.Pitch;

  /* Isometric projection shared by all drawing. World metres to pixels. A is
     the size of the pitch and nothing else: the players, the goals' height and
     the crowd keep theirs, so a bigger A is more room between the men. */
  var ISO = FL.ISO = { A: 10, UP: 14 };
  ISO.x = function (x, y) { return (x + y) * ISO.A; };
  ISO.y = function (x, y, z) { return (y - x) * ISO.A / 2 - (z || 0) * ISO.UP; };

  /* Everything here is painted with two dots to the world pixel, as fine as
     the players. X0 to CH are still in world pixels; the insides of the
     painting functions count dots. */
  var X0 = -1180, Y0 = -790, CW = 2360, CH = 1370, D = 2, GW = CW * D, GH = CH * D;
  function dx(x, y) { return Math.round((ISO.x(x, y) - X0) * D); }
  function dy(x, y, z) { return Math.round((ISO.y(x, y, z) - Y0) * D); }

  // kept in memory: the scene they are copied into is there too
  function canvas(w, h) { var c = document.createElement('canvas'); c.width = w; c.height = h; c.getContext('2d', { willReadFrequently: true }); return c; }

  /* A painted piece and where it goes, in world pixels. small() is the same at
     half size, for when the whole ground is in view. */
  function Piece(img, x, y) { this.img = img; this.x = x; this.y = y; this.w = img.width / D; this.h = img.height / D; this.half = null; }
  Piece.prototype.small = function () {
    if (!this.half) { this.half = canvas(Math.ceil(this.w), Math.ceil(this.h)); var c = this.half.getContext('2d'); c.imageSmoothingEnabled = true; c.drawImage(this.img, 0, 0, this.w, this.h); }
    return this.half;
  };

  function hash(x, y) {
    var h = Math.imul(x, 374761393) + Math.imul(y, 668265263) | 0;
    h = Math.imul(h ^ (h >>> 13), 1274126177);
    return ((h ^ (h >>> 16)) >>> 0) / 4294967296;
  }

  var SPONSORS = ['NORTHGLOW', 'MOONRAKE TEA', 'HEXLEY TOOLS', 'ORBEL RADIO', 'QUILLFISH', 'TANDRY BIKES', 'FERNWAX', 'VOLT & VANE', 'PIPWELL BREAD', 'LUMO LAMPS'];
  var BOARDS = [['#12305c', '#f2f6ff'], ['#f2c53d', '#1b1b22'], ['#8c2438', '#ffe9d6'], ['#e9eef2', '#1f4f8c'], ['#1c5b46', '#e8ffe8'], ['#2a2438', '#ffb84a']];

  /* ---------- Ground ---------- */

  // distance from a point to the painted lines, small when on one
  function lineDist(x, y) {
    var ax = Math.abs(x), ay = Math.abs(y), HL = F.HL, HW = F.HW, d = 9;
    if (ax > HL + 0.2 || ay > HW + 0.2) return 9;
    if (ax <= HL) d = Math.min(d, Math.abs(ay - HW));
    if (ay <= HW) d = Math.min(d, Math.abs(ax - HL), ax);
    d = Math.min(d, Math.abs(Math.sqrt(x * x + y * y) - F.CIRCLE));
    var bx = HL - F.BOX_D, sx = HL - F.SIX_D;
    if (ax >= bx) d = Math.min(d, Math.abs(ay - F.BOX_HW));
    if (ay <= F.BOX_HW) d = Math.min(d, Math.abs(ax - bx));
    if (ax >= sx) d = Math.min(d, Math.abs(ay - F.SIX_HW));
    if (ay <= F.SIX_HW) d = Math.min(d, Math.abs(ax - sx));
    var spot = Math.sqrt((ax - (HL - F.SPOT)) * (ax - (HL - F.SPOT)) + y * y);
    if (ax < bx) d = Math.min(d, Math.abs(spot - F.CIRCLE));
    d = Math.min(d, Math.max(0, spot - 0.14), Math.max(0, Math.sqrt(x * x + y * y) - 0.14));
    d = Math.min(d, Math.abs(Math.sqrt((HL - ax) * (HL - ax) + (HW - ay) * (HW - ay)) - 1));
    return d;
  }

  /* A square of turf, as how much lighter or darker each dot is: soft
     patches, grain, and blades catching the light at the tip. */
  var TURF = 512;
  function turf() {
    var t = new Float32Array(TURF * TURF), i, j, k, n = 16, step = TURF / n;
    for (j = 0; j < TURF; j++) for (i = 0; i < TURF; i++) {
      var u = i / step, v = j / step, a = Math.floor(u), b = Math.floor(v), fu = u - a, fv = v - b, a1 = (a + 1) % n, b1 = (b + 1) % n;
      fu = fu * fu * (3 - 2 * fu); fv = fv * fv * (3 - 2 * fv);
      var soft = (hash(a, b) * (1 - fu) + hash(a1, b) * fu) * (1 - fv) + (hash(a, b1) * (1 - fu) + hash(a1, b1) * fu) * fv;
      t[j * TURF + i] = (soft - 0.5) * 0.05 + (hash(i + 900, j) - 0.5) * 0.05;
    }
    for (k = 0; k < 15000; k++) {
      i = Math.floor(hash(k, 1) * TURF); j = Math.floor(hash(k, 2) * TURF); var tall = 2 + Math.floor(hash(k, 3) * 3), up = 0.05 + 0.08 * hash(k, 4);
      for (b = 0; b < tall; b++) t[(j + b) % TURF * TURF + i] += up * (1 - b / tall);
      t[(j + tall) % TURF * TURF + i] -= up * 0.9; t[(j + tall - 1) % TURF * TURF + (i + 1) % TURF] -= up * 0.6;
    }
    return t;
  }

  var LINE = 0.075;     // half as wide as a line: three dots across
  function paintGround(ctx) {
    var img = ctx.createImageData(GW, GH), d = img.data, S = 2 * ISO.A * D, T = turf(), N = new Float32Array(TURF * TURF), CELL = 8, near = new Uint8Array(Math.ceil(GW / CELL)), endX = F.HL + 13.6, endY = F.HW + 13;
    for (var k = 0; k < N.length; k++) N[k] = hash(k, 7);
    new Uint32Array(d.buffer).fill(ink('#0c111e'));
    for (var j = 0; j < GH; j++) {
      var sy = j + Y0 * D + 0.5, i, x, y, row = (j & TURF - 1) * TURF, grain = (j * 197 & TURF - 1) * TURF;
      // only as much of the row as the ground covers; the rest is night
      var from = Math.max(0, Math.floor(Math.max(2 * sy - endX * S, -2 * sy - endY * S) - X0 * D)), to = Math.min(GW, Math.ceil(Math.min(2 * sy + endX * S, -2 * sy + endY * S) - X0 * D));
      // most squares of eight dots have no line anywhere near
      if (j % CELL === 0) for (i = 0; i < near.length; i++) {
        var cx = (i + 0.5) * CELL + X0 * D, cy = sy + CELL / 2;
        x = (cx - 2 * cy) / S; y = (cx + 2 * cy) / S;
        near[i] = Math.abs(x) < F.HL + 1 && Math.abs(y) < F.HW + 1 && lineDist(FL.clamp(x, -F.HL, F.HL), FL.clamp(y, -F.HW, F.HW)) < 1.1 ? 1 : 0;
      }
      for (i = from; i < to; i++) {
        var sx = i + X0 * D + 0.5, o = (j * GW + i) * 4, r, g, b;
        x = (sx - 2 * sy) / S; y = (sx + 2 * sy) / S;
        var ax = x < 0 ? -x : x, ay = y < 0 ? -y : y;
        if (ax < F.HL + 4.6 && ay < F.HW + 4.0) {
          // mown stripes, with light falling off from the middle in soft steps
          var n = N[grain + (i + (j >> 3) * 31 & TURF - 1)], t = T[row + (i & TURF - 1)], inside = ax <= F.HL && ay <= F.HW;
          var q = ax / 60 > ay / 44 ? ax / 60 : ay / 44, lit = Math.floor((1.06 - 0.17 * q * q) * 34 + n) / 34 + t;
          if (!inside) { r = 46; g = 112; b = 58; }
          else if (Math.floor((x + F.HL + (n - 0.5) * 0.16) / 5.25) & 1) { r = 62; g = 142; b = 66; } else { r = 52; g = 126; b = 62; }
          // scuffed goalmouths
          if (inside && ax > 47 && ay < 4) {
            var wx = (F.HL - 1.6 - ax) / 3.2, wy = y / 3.6, worn = 1 - Math.sqrt(wx * wx + wy * wy);
            if (worn > 0 && hash(i >> 2, (j >> 1) + 77) * 0.6 + n * 0.4 < worn) { r += 40 * worn + 14; g -= 8 * worn; b += 6; }
          }
          r *= lit; g *= lit; b *= lit;
          if (near[i >> 3] && lineDist(x, y) < LINE) { var w = 0.84 + 0.10 * n + t * 0.5; r = r * (1 - w) + 232 * w; g = g * (1 - w) + 242 * w; b = b * (1 - w) + 230 * w; }
        } else {
          // paved walkway fading to night
          var ex = ax - F.HL - 4.6, ey = ay - F.HW - 4.0, far = ex > ey ? ex : ey, k = 1 - far / 9;
          if (k <= 0) { r = 12; g = 17; b = 30; } else {
            var v = (N[grain + (i & TURF - 1)] - 0.5) * 7, slab = (ex > ey ? y : x) + 200;
            if (slab % 2 < 0.07 || far % 2 < 0.07) v -= 9; else if (far < 0.12) v += 12;
            r = 12 + (34 + v) * k; g = 17 + (38 + v) * k; b = 30 + (44 + v) * k;
          }
        }
        d[o] = r; d[o + 1] = g; d[o + 2] = b; d[o + 3] = 255;
      }
    }
    ctx.putImageData(img, 0, 0);
  }

  /* Painting straight into memory. A crowd is tens of thousands of little
     blocks, and a canvas is far slower at those. */
  var INKS = {};
  function ink(c) {
    if (INKS[c] === undefined) { var h = c.length === 4 ? c[1] + c[1] + c[2] + c[2] + c[3] + c[3] : c.slice(1), n = parseInt(h, 16); INKS[c] = (0xff000000 | (n & 255) << 16 | (n & 0xff00) | n >> 16) >>> 0; }
    return INKS[c];
  }
  function Pixels(w, h) { this.w = w; this.h = h; this.img = new ImageData(w, h); this.d = new Uint32Array(this.img.data.buffer); }
  Pixels.prototype.rect = function (color, x, y, w, h) {
    var c = ink(color), x1 = Math.min(this.w, x + w), y1 = Math.min(this.h, y + h), i, j;
    x = Math.max(0, x);
    for (j = Math.max(0, y); j < y1; j++) for (i = x; i < x1; i++) this.d[j * this.w + i] = c;
  };
  // the same dots in shadow, or with k over 1 in the light
  Pixels.prototype.dim = function (x, y, w, h, k) {
    for (var j = Math.max(0, y), d = this.img.data, i, o; j < Math.min(this.h, y + h); j++) for (i = Math.max(0, x); i < Math.min(this.w, x + w); i++) { o = (j * this.w + i) * 4; d[o] *= k; d[o + 1] *= k; d[o + 2] *= k; }
  };
  /* Cut into upright strips and trimmed, because a stand runs corner to corner
     and most of the sheet round it is empty. */
  Pixels.prototype.pieces = function () {
    var out = [], W = 256, x, y, i, top, low, c;
    for (x = 0; x < this.w; x += W) {
      top = -1;
      for (y = 0; y < this.h; y++) for (i = x; i < Math.min(this.w, x + W); i++) if (this.d[y * this.w + i]) { if (top < 0) top = y; low = y; break; }
      if (top < 0) continue;
      top -= top & 1; c = canvas(Math.min(W, this.w - x), (low - top + 2) & ~1);
      c.getContext('2d').putImageData(this.img, -x, -top, x, top, c.width, c.height);
      out.push(new Piece(c, X0 + x / D, Y0 + top / D));
    }
    return out;
  };

  /* ---------- Boards and stands ---------- */

  /* Lettering at twice the size with the corners smoothed, as rows of dots. */
  function letters(str) {
    var f = FL.FONT.big, w = str.length * 6, a = [], b = [], x, y, on = function (i, j) { return i >= 0 && j >= 0 && i < w && j < 7 && a[j * w + i] ? 1 : 0; };
    for (y = 0; y < 7; y++) for (x = 0; x < w; x++) { var g = f[str[Math.floor(x / 6)]]; a.push(g && x % 6 < 5 && g[y] >> (4 - x % 6) & 1); }
    for (y = 0; y < 14; y++) { b.push([]); for (x = 0; x < w * 2; x++) {
      var i = x >> 1, j = y >> 1, p = on(i, j), h = on(i + (x & 1 ? 1 : -1), j), v = on(i, j + (y & 1 ? 1 : -1)), h2 = on(i + (x & 1 ? -1 : 1), j), v2 = on(i, j + (y & 1 ? -1 : 1));
      b[y].push(h === v && h !== h2 && v !== v2 ? h : p);
    } }
    return b;
  }

  function paintBoards(px) {
    var h = 26, len = 11.4, yb = -(F.HW + 4.2), xb = F.HL + 5.0, n = 0;
    // one side of the ground, from a to z, going up or down the screen
    function side(from, to, slope, at, shade) {
      for (var i = 0; from + i * len < to; i++, n++) {
        var a = from + i * len, z = Math.min(to, a + len), c = BOARDS[n % BOARDS.length], p = at(a), q = at(z), x, top, k;
        for (x = p[0]; x < q[0]; x++) {
          top = p[1] + Math.floor((x - p[0]) * slope) - h; k = x - p[0];
          px.rect(c[0], x, top, 1, h);
          px.rect('#0d1424', x, top + h, 1, 3);
          px.dim(x, top + h - 4, 1, 4, 0.72);
          if (k < 2 || q[0] - x <= 2) px.dim(x, top, 1, h, 0.6);
          if (shade) px.dim(x, top, 1, h, 0.84);
          px.rect('#c6cfdd', x, top, 1, 1); px.rect('#7f8aa0', x, top + 1, 1, 1);
        }
        if (z - a < 10) continue;
        var word = letters(SPONSORS[(n * 3 + 1) % SPONSORS.length]), w = word[0].length, x0 = p[0] + Math.round((q[0] - p[0] - w + 2) / 2);
        for (x = 0; x < w; x++) for (var y = 0; y < 14; y++) if (word[y][x]) px.rect(c[1], x0 + x, p[1] + Math.floor((x0 + x - p[0]) * slope) - h + 6 + y, 1, 1);
      }
    }
    side(-57, xb, -0.5, function (u) { return [dx(u, yb), dy(u, yb, 0)]; });
    side(yb, F.HW + 4.2, 0.5, function (u) { return [dx(xb, u), dy(xb, u, 0)]; }, true);
  }

  var ROWS = 15, TREAD = 0.86, RISE = 0.56;
  var SKINS = ['#e2b48f', '#c58f66', '#8a5a3a', '#f0c8a6'], COATS = ['#5b6478', '#7b8496', '#39415a', '#a9a08e', '#6b4a4a', '#46604f'], HAIRS = ['#241a16', '#4a3222', '#2e2622', '#8a6232', '#77747a', '#1a1a20'];

  /* Somebody in the crowd. x is the middle of him, y where he sits, up how far
     he has risen. a, b and c are chances from 0 to 1 that make him himself. */
  function person(px, x, y, up, coat, pal, a, b, c, arms) {
    var skin = SKINS[Math.floor(a * 4)], hair = HAIRS[Math.floor(b * 71) % 6], t = y - 9 - up, kind = Math.floor(c * 97) % 10;
    // chest and arms, darker on the side away from the lamps
    px.rect(coat, x - 3, t, 7, 1); px.rect(coat, x - 4, t + 1, 9, 10 + up);
    px.dim(x + 2, t, 3, 11 + up, 0.76); px.dim(x - 3, t + 4, 1, 6, 0.78); px.dim(x - 2, t + 9, 5, 1, 0.8);
    if (kind < 3) { px.rect(pal[1], x - 3, t, 6, 2); px.rect(pal[1], x, t + 2, 2, 5); px.dim(x, t + 5, 2, 1, 0.7); }
    // head
    px.rect(skin, x - 1, t - 1, 3, 1); px.dim(x - 1, t - 1, 3, 1, 0.7);
    px.rect(skin, x - 2, t - 7, 5, 6); px.dim(x + 2, t - 7, 1, 6, 0.78);
    if (kind === 9) { px.rect(pal[0], x - 2, t - 8, 5, 3); px.rect(pal[1], x - 2, t - 6, 5, 1); px.rect(pal[1], x, t - 9, 1, 1); }        // woolly hat
    else if (kind === 8) { px.rect(coat, x - 2, t - 8, 5, 2); px.rect(coat, x - 3, t - 6, 4, 1); px.dim(x - 3, t - 6, 4, 1, 0.6); }      // cap
    else if (kind > 5) { px.rect(hair, x - 2, t - 8, 5, 2); px.rect(hair, x - 3, t - 7, 1, 7); px.rect(hair, x + 3, t - 7, 1, 7); }      // long hair
    else if (kind) { px.rect(hair, x - 2, t - 8, 5, 2); px.rect(hair, x + 2, t - 6, 1, 2); }
    if (!arms) return;
    if (c > 0.86) {
      // a scarf held up
      px.rect(coat, x - 5, t - 7, 2, 9); px.rect(coat, x + 4, t - 7, 2, 9);
      for (var i = 0; i < 5; i++) px.rect(pal[i & 1], x - 7 + i * 3, t - 11, 3, 4);
    } else {
      px.rect(coat, x - 6, t - 4, 2, 6); px.rect(coat, x + 5, t - 4, 2, 6); px.dim(x + 5, t - 4, 2, 6, 0.76);
      px.rect(skin, x - 6, t - 7, 2, 3); px.rect(skin, x + 5, t - 7, 2, 3);
    }
  }

  /* Rows of terracing with people on them. pose 0 and 1 are idle shuffles,
     2 is everybody up. */
  function paintStand(px, side, pose, home, away) {
    var along = side === 0 ? [-60, 58.5] : [-40.5, 40], front = side === 0 ? -(F.HW + 6.2) : F.HL + 7.2, step = 1 / (ISO.A * D), u, x, y, i, k;
    for (var r = ROWS - 1; r >= 0; r--) {
      var off = r * TREAD, z = 0.8 + r * RISE, wx = function () { return side === 0 ? u : front + off; }, wy = function () { return side === 0 ? front - off : u; };
      // concrete step: a lit edge, the tread, and the drop to the row in front
      for (i = 0; (u = along[0] + i * step) < along[1]; i++) {
        x = dx(wx(), wy()); y = dy(wx(), wy(), z);
        var aisle = Math.abs((u + 60) % 13) < 0.8;
        px.rect(aisle ? '#4a5268' : (r & 1 ? '#232a3e' : '#1e2536'), x, y, 1, 26);
        px.rect(aisle ? '#707a93' : '#36405a', x, y, 1, 1);
        if (aisle) { px.dim(x, y + 11, 1, 1, 1.35); px.dim(x, y + 12, 1, 10, 0.8); } else px.dim(x, y + 14, 1, 8, 0.82);
      }
      for (u = along[0] + 0.4, i = 0; u < along[1] - 0.4; u += 0.53, i++) {
        if (Math.abs((u + 60) % 13) < 1.1) continue;
        var h = hash(i * 7 + side * 991, r * 13 + 5), h2 = hash(i * 3 + 17, r * 29 + side * 401), h3 = hash(i + 311, r * 7 + side * 77);
        x = dx(wx(), wy()); y = dy(wx(), wy(), z);
        // the seat, seen where nobody is on it
        px.rect('#3a4668', x - 4, y - 5, 8, 8); px.dim(x - 4, y - 5, 8, 1, 1.4); px.dim(x - 4, y + 1, 8, 2, 0.7);
        if (h > 0.94) continue;
        // away fans sit together at one end
        var pal = side === 1 && u > 20 ? away : home, coat = h2 < 0.62 ? pal[h3 < 0.65 ? 0 : 1] : COATS[Math.floor(h3 * COATS.length)], up = pose === 2 && h3 > 0.12;
        k = pose === 2 ? (up ? 4 + (h > 0.5 ? 2 : 0) : 0) : pose === 1 ? (h2 > 0.7 ? 1 : 0) : (h2 < 0.2 ? 1 : 0);
        person(px, x + (hash(i, r) > 0.5 ? 1 : 0), y, k, coat, pal, h / 0.94, h2, h3, up);
      }
    }
    // front wall
    for (i = 0; (u = along[0] + i * step) < along[1]; i++) {
      var ax = side === 0 ? u : front - 0.2, ay = side === 0 ? front + 0.2 : u;
      x = dx(ax, ay); y = dy(ax, ay, 0.9);
      px.rect('#39435e', x, y, 1, 26); px.rect('#6d7a99', x, y, 1, 1); px.rect('#56617e', x, y + 1, 1, 3); px.dim(x, y + 4, 1, 1, 0.7);
      if ((u + 60) % 3 < 0.07) px.dim(x, y + 4, 1, 22, 0.75);
    }
  }

  /* A floodlight pylon with its lamp bank. Gives where its light comes from. */
  function paintPylon(ctx, x, y, tall) {
    var sx = dx(x, y), sy = dy(x, y, 0), h = tall * ISO.UP * D, k, r, c;
    ctx.fillStyle = '#323c56'; for (k = 0; k < h; k += 12) { plot(ctx, sx - 5, sy - k, sx + 5, sy - k - 12); plot(ctx, sx + 5, sy - k, sx - 5, sy - k - 12); }
    ctx.fillStyle = '#46526f'; for (k = 0; k < h; k += 24) ctx.fillRect(sx - 5, sy - k, 11, 1);
    ctx.fillStyle = '#4d5977'; ctx.fillRect(sx - 6, sy - h, 2, h); ctx.fillStyle = '#28314a'; ctx.fillRect(sx - 4, sy - h, 1, h); ctx.fillRect(sx + 5, sy - h, 3, h);
    ctx.fillStyle = '#10172a'; ctx.fillRect(sx - 29, sy - h - 33, 60, 37); ctx.fillStyle = '#28314a'; ctx.fillRect(sx - 28, sy - h - 32, 58, 35);
    for (r = 0; r < 3; r++) for (c = 0; c < 6; c++) {
      var lx = sx - 26 + c * 9 + (c > 2 ? 1 : 0), ly = sy - h - 30 + r * 11;
      ctx.fillStyle = '#8f8a6a'; ctx.fillRect(lx, ly + 1, 8, 6); ctx.fillRect(lx + 1, ly, 6, 8);
      ctx.fillStyle = '#fff3c0'; ctx.fillRect(lx + 1, ly + 1, 6, 6);
      ctx.fillStyle = '#ffffff'; ctx.fillRect(lx + 2, ly + 1, 4, 5); ctx.fillRect(lx + 1, ly + 2, 6, 3);
    }
    return { x: sx / D + X0, y: (sy - h) / D - 7 + Y0 };
  }

  /* ---------- Goals ---------- */

  function plot(ctx, x0, y0, x1, y1, w) {
    x0 = Math.round(x0); y0 = Math.round(y0); x1 = Math.round(x1); y1 = Math.round(y1);
    var dx = Math.abs(x1 - x0), dy = Math.abs(y1 - y0), sx = x0 < x1 ? 1 : -1, sy = y0 < y1 ? 1 : -1, e = dx - dy;
    for (;;) {
      ctx.fillRect(x0, y0, w || 1, w || 1);
      if (x0 === x1 && y0 === y1) break;
      var e2 = 2 * e;
      if (e2 > -dy) { e -= dy; x0 += sx; }
      if (e2 < dx) { e += dx; y0 += sy; }
    }
  }
  FL.plotLine = plot;

  /* side is +1 for the goal at +x (far) and -1 for the near one. The net can
     bulge when a shot hits it. Returns separate back and front layers. */
  function paintGoal(side, bulge) {
    var ox = Math.round(ISO.x(side * F.HL, 0)) - 80, oy = Math.round(ISO.y(side * F.HL, 0, 0)) - 80, W = 160 * D, H = 120 * D;
    var net = canvas(W, H), frame = canvas(W, H), n = net.getContext('2d'), f = frame.getContext('2d'), g = F.GOAL_HW, h = F.GOAL_H, i, j, e, y, z;
    var MESH = 'rgba(230,238,248,.40)', ACROSS = 24, UP = 9;
    function pt(d, y, z) {
      var out = bulge * Math.exp(-y * y / 3.2) * Math.sin(Math.PI * Math.min(1, z / h * 0.8 + 0.15)) * (d > 1 ? 1 : 0.2);
      var x = side * (F.HL + d + out);
      return [(ISO.x(x, y) - ox) * D, (ISO.y(x, y, z) - oy) * D];
    }
    function seg(c, a, b, w) { plot(c, a[0], a[1], b[0], b[1], w); }
    function depth(z) { return F.NET_D * (1 - 0.35 * z / h); }
    n.fillStyle = MESH;
    for (i = 0; i <= ACROSS; i++) {
      y = -g + i / ACROSS * 2 * g;
      for (j = 0; j < UP; j++) seg(n, pt(depth(j / UP * h), y, j / UP * h), pt(depth((j + 1) / UP * h), y, (j + 1) / UP * h));
      seg(n, pt(0, y, h), pt(depth(h), y, h));
    }
    for (j = 0; j <= UP; j++) for (i = 0; i < ACROSS; i++) { z = j / UP * h; seg(n, pt(depth(z), -g + i / ACROSS * 2 * g, z), pt(depth(z), -g + (i + 1) / ACROSS * 2 * g, z)); }
    for (i = 1; i < 4; i++) seg(n, pt(depth(h) * i / 4, -g, h), pt(depth(h) * i / 4, g, h));
    for (e = -1; e <= 1; e += 2) {
      n.fillStyle = MESH;
      for (j = 0; j <= UP; j++) { z = j / UP * h; seg(n, pt(0, e * g, z), pt(depth(z), e * g, z)); }
      for (i = 1; i < 7; i++) { var d = i / 7 * depth(h); seg(n, pt(d, e * g, 0), pt(d, e * g, h)); }
      // the bars that hold the net out
      n.fillStyle = '#6f7b92'; seg(n, pt(depth(0), e * g, 0).map(function (v) { return v + 1; }), pt(depth(h), e * g, h).map(function (v) { return v + 1; }), 2);
      n.fillStyle = '#c3cddd'; seg(n, pt(depth(0), e * g, 0), pt(depth(h), e * g, h), 2); seg(n, pt(depth(h), e * g, h), pt(0, e * g, h), 2);
    }
    n.fillStyle = 'rgba(200,210,226,.75)'; seg(n, pt(depth(0), -g, 0), pt(depth(0), g, 0));
    f.fillStyle = 'rgba(0,0,0,.35)';
    [-g, g].forEach(function (y) { var a = pt(0, y, 0); f.fillRect(Math.round(a[0]) - 3, Math.round(a[1]) + 1, 12, 3); f.fillRect(Math.round(a[0]) - 1, Math.round(a[1]), 8, 5); });
    // round posts: a dark edge, the shaded side, then the lit one
    var L0 = pt(0, -g, 0), L1 = pt(0, -g, h), R0 = pt(0, g, 0), R1 = pt(0, g, h);
    [['#4b566c', -1, 6], ['#98a4b8', 1, 4], ['#dfe6f0', 0, 4], ['#ffffff', 0, 3]].forEach(function (q) {
      f.fillStyle = q[0];
      [[L0, L1, 0], [R0, R1, 0], [L1, R1, 1]].forEach(function (b) { var u = q[1] + (q[1] > 0 && b[2] ? -1 : 0), v = q[1]; plot(f, b[0][0] + u, b[0][1] + v, b[1][0] + u, b[1][1] + v, q[2]); });
    });
    return { net: new Piece(net, ox, oy), frame: new Piece(frame, ox, oy) };
  }

  /* ---------- Assembly ---------- */

  // the pitch, the lamps and the goals are the same for every match, so they
  // are painted once and shared. Only the crowd changes with the clubs
  var shared = null;
  function common() {
    if (shared) return shared;
    var g = canvas(GW, GH), ctx = g.getContext('2d'), gl = canvas(360, 360), q = gl.getContext('2d'), rg = q.createRadialGradient(180, 180, 8, 180, 180, 180), goals = {};
    paintGround(ctx);
    [1, -1].forEach(function (s) { goals[s] = [0, 0.45, 0.95].map(function (b) { return paintGoal(s, b); }); });
    // soft light round the lamps
    rg.addColorStop(0, 'rgba(255,248,214,.75)'); rg.addColorStop(0.18, 'rgba(255,240,190,.28)'); rg.addColorStop(1, 'rgba(160,190,255,0)');
    q.fillStyle = rg; q.fillRect(0, 0, 360, 360);
    shared = { lamps: [paintPylon(ctx, F.HL + 7.5, -(F.HW + 7), 17), paintPylon(ctx, -(F.HL + 6), -(F.HW + 6), 14), paintPylon(ctx, F.HL + 6, F.HW + 6, 14)], goals: goals };
    shared.glow = shared.lamps.map(function (l) { return new Piece(gl, l.x - 90, l.y - 90); });
    shared.ground = new Piece(g, X0, Y0);
    return shared;
  }

  FL.Stadium = function (homeKit, awayKit) {
    var all = common(), home = [homeKit.shirt, homeKit.alt], away = [awayKit.shirt, awayKit.alt], px = new Pixels(GW, 910 * D);
    this.ground = all.ground; this.lamps = all.lamps; this.goals = all.goals; this.glow = all.glow;
    this.crowd = [0, 1, 2].map(function (pose) {
      px.d.fill(0);
      paintStand(px, 0, pose, home, away); paintStand(px, 1, pose, home, away); paintBoards(px);
      return px.pieces();
    });
  };
})(typeof window !== 'undefined' ? window : globalThis);
