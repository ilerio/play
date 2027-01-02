/* Portraits. PixelLab drew the faces in fixed colours, and each dot is kept as a
   part of the face (js/render/faces-art.js), so the game can give everybody their
   own skin, hair, age and shirt.
     FL.face(p, age, kit, size)     a player of the career
     FL.bossFace(look, kit, size)   the manager: look.face says which of FL.BOSSES
   Nothing about a player's face is saved: it comes out of his number. */
(function (root) {
  'use strict';
  var FL = root.FL = root.FL || {}, S = 64, part = {}, zone = {}, waiting = [], left = 0;

  /* Which of the faces go with each kind of hair: short, long, curly, shaved.
     Moving a number, or adding one, changes who everybody looks like. */
  var KIND = [[0, 1, 9, 10, 14, 15, 30, 31, 44, 45, 46, 47, 60, 61, 62, 63], [5, 6, 8, 11, 48, 49, 50, 51, 52, 53, 54, 55, 56, 57, 58, 59], [3, 4, 12, 13, 32, 33, 34, 35, 36, 37, 38, 39, 40, 41, 42, 43], [2, 7, 16, 17, 18, 19, 20, 21, 22, 23, 24, 25, 26, 27, 28, 29]];
  // drawn with a beard already, and too old for a boy
  var BEARD = { 2: 1, 3: 1, 5: 1, 6: 1, 7: 1, 9: 1, 11: 1 }, WORN = { 10: 1, 19: 1, 21: 1, 27: 1, 38: 1, 43: 1, 56: 1, 62: 1 };
  // what each manager's jacket or coat is made of; '' is the club's own colour
  var CLOTH = ['#3f4757', '#2f4270', '#5a5f6b', '#2f4270', '', '#7a6248', '', '', '#3a3f4a', '#2f4270'];
  // a career begun before there were faces to choose: the nearest to the hair you had
  var WAS = [0, 8, 4, 6];
  // and one that had a face from 10 to 15, which are gone since 2 January 2027: one dressed or combed like it
  var GONE = [8, 5, 7, 4, 0, 4];
  // from dark to light: black, brown, sandy, blond, red, grey
  var HAIR = [['#0c0a0c', '#1b171c', '#312b30', '#4b444a', '#6d646a'], ['#23140c', '#3b2513', '#58391f', '#77502f', '#9a6e45'], ['#48300f', '#75501f', '#a2712e', '#c49045', '#dfb36a'], ['#6e4f20', '#a07b36', '#cfa84f', '#e8ca76', '#f8e6ac'], ['#3a160b', '#632611', '#8d3a1d', '#b3552b', '#d57e4a'], ['#3f3f44', '#66666c', '#929298', '#b9b9bd', '#dcdcdc']];
  var SKIN = ['#f1c7a2', '#dba67c', '#b97f56', '#8a5a3a', '#5e3b28'], WHITE = [255, 255, 255], BLACK = [0, 0, 0];

  function rgb(h) { var n = parseInt(h.slice(1), 16); return [n >> 16, n >> 8 & 255, n & 255]; }
  function by(c, k) { return [c[0] * k, c[1] * Math.pow(k, 1.12), c[2] * Math.pow(k, 1.22)].map(function (v) { return Math.min(255, Math.round(v)); }); }
  function mix(a, b, t) { return a.map(function (v, i) { return Math.round(v + (b[i] - v) * t); }); }
  function light(c) { return c[0] * 0.3 + c[1] * 0.59 + c[2] * 0.11; }
  function gap(a, b) { return Math.abs(a[0] - b[0]) + Math.abs(a[1] - b[1]) + Math.abs(a[2] - b[2]); }
  // between 0 and 1, and the same every time for the same man
  function luck(id, n) { var h = Math.imul(id + 1, 2654435761) ^ Math.imul(n + 7, 40503); h ^= h >>> 15; h = Math.imul(h, 2246822519); h ^= h >>> 13; return (h >>> 0) / 4294967296; }

  /* Which face a player has, and what age has done to it: a beard is 0 none,
     1 stubble, 2 full. He keeps one face for life, so it has to suit him as a
     boy too, unless he was grown up when the career began. */
  FL.faceOf = function (p, age) {
    var l = KIND[p.look.style].filter(function (n) { var old = WORN[n] ? 28 : BEARD[n] ? 20 : 0; return !old || p.born <= -FL.World.YEAR * old; }), n = l[Math.floor(luck(p.id, 1) * l.length)], b = luck(p.id, 2);
    return { n: n, skin: p.look.skin, hair: p.look.hair, grey: age > 32 && luck(p.id, 3) < (age - 32) * 0.12, beard: BEARD[n] ? 0 : age >= 24 && b < 0.22 ? 2 : age >= 20 && b < 0.5 ? 1 : 0 };
  };
  FL.bossOf = function (look) { return look.face === undefined ? WAS[look.style || 0] : look.face < CLOTH.length ? look.face : GONE[look.face - 10] || 0; };

  /* The colour of every part, in the order tools/pack-faces.py numbers them:
     1 outline, 2-6 hair, 7-12 skin, 13 lips, 14-16 shirt, 17 collar, 18-19 eyes
     and white cloth, 20-21 glasses and zips, 22-24 a jacket or coat. */
  function cloth(c, n) { return n === 0 ? by(c, 0.6) : n === 1 ? c : mix(c, WHITE, light(c) < 50 ? 0.14 : 0.2); }
  function colours(f, shirt, alt, boss) {
    var skin = rgb(SKIN[f.skin]), hair = HAIR[f.hair].map(rgb), coat = boss && CLOTH[f.n] ? rgb(CLOTH[f.n]) : shirt;
    if (f.grey) hair = hair.map(function (h, n) { return mix(h, rgb(HAIR[5][n]), 0.62); });
    var tone = [0.36, 0.44, 0.6, 0.8, 1, 1.13].map(function (k) { return by(skin, f.skin === 4 && k > 1 ? 1.28 : k); });
    var trim = gap(shirt, alt) > 60 ? alt : mix(shirt, light(shirt) < 50 ? WHITE : BLACK, 0.35);
    return [null, [11, 10, 16]].concat(hair, tone, [mix(tone[3], [170, 60, 60], 0.35), 0, 0, 0, boss ? cloth(shirt, 2) : trim, [244, 244, 234], boss ? [169, 173, 176] : mix(tone[4], WHITE, 0.35), [38, 44, 62], [104, 116, 146], cloth(coat, 0), coat, cloth(coat, 2)]);
  }
  // the second colour of a striped shirt, or the first?
  function second(style, x, y) {
    return style === 'stripes' ? Math.floor((x + 1) / 6) & 1 : style === 'hoops' ? Math.floor((y + 1) / 4) & 1 : style === 'halves' ? x > 31 : style === 'sash' ? Math.abs(x - 46 + (y - 54) * 1.2) < 5 : style === 'band' ? Math.abs(x - 31.5) < 8 : 0;
  }
  function paint(set, f, kit) {
    var d = new Uint8ClampedArray(S * S * 4), boss = set === 'BOSSES', shirt = rgb(kit.shirt), alt = rgb(kit.alt || kit.shirt), C, hair, i, x, y, p, z, c, at = f.n * S * S;
    // a white tie on a white shirt would not show
    if (boss && light(shirt) > 200 && gap(shirt, alt) > 60) { c = shirt; shirt = alt; alt = c; }
    C = colours(f, shirt, alt, boss); hair = C.slice(2, 7);
    for (i = 0; i < S * S; i++) {
      x = i % S; y = (i - x) / S; p = part[set][at + i]; if (!p) continue;
      z = zone[set][at + i]; c = C[p];
      if (p >= 14 && p <= 16) c = cloth(!boss && second(kit.style, x, y) ? alt : shirt, p - 14);
      // where a beard grows: 1 stubble only, 2 a full beard as well, 3 the thick of it
      else if (z > 1 && f.beard === 2) c = z === 3 ? hair[(x * 7 + y * 5) % 11 < 2 ? 2 : 1] : (x + y * 3) % 5 ? hair[1] : mix(c, hair[1], 0.55);
      else if (z && f.beard) c = mix(c, hair[1], z === 1 ? 0.12 : 0.3);
      z = i * 4; d[z] = c[0]; d[z + 1] = c[1]; d[z + 2] = c[2]; d[z + 3] = 255;
    }
    return new ImageData(d, S, S);
  }

  function portrait(set, f, kit, size, look) {
    var c = document.createElement('canvas'), dpr = root.devicePixelRatio || 1;
    c.width = c.height = S; c.className = 'face'; c.setAttribute('aria-hidden', 'true');
    // whole dots only, or some would come out wider than others
    c.style.height = Math.max(1, Math.round(size * dpr / S)) * S / dpr + 'px';
    function go() {
      var g = c.getContext('2d');
      if (part[set]) { g.putImageData(paint(set, f, kit), 0, 0); return; }
      // the pictures could not be read
      g.imageSmoothingEnabled = false; g.drawImage(FL.plainFace(look, kit), 0, 0, S, S);
    }
    if (left) waiting.push(go); else go();
    return c;
  }
  FL.face = function (p, age, kit, size) { return portrait('FACES', FL.faceOf(p, age), kit, size, p.look); };
  FL.bossFace = function (look, kit, size) { return portrait('BOSSES', { n: FL.bossOf(look), skin: look.skin, hair: look.hair, beard: 0 }, kit, size, look); };

  /* Reading the pictures. Faces asked for before that is done are drawn after it. */
  ['FACES', 'BOSSES'].forEach(function (set) {
    var A = FL[set], im; if (!A) return;
    function done() { if (!--left) waiting.splice(0).forEach(function (f) { f(); }); }
    left++; im = new Image(); im.onerror = done;
    im.onload = function () {
      try {
        var c = document.createElement('canvas'), g, d, n, x, y, i, j, a = new Uint8Array(A.n * S * S), b = new Uint8Array(A.n * S * S); c.width = A.w; c.height = A.h;
        g = c.getContext('2d', { willReadFrequently: true }); g.drawImage(im, 0, 0); d = g.getImageData(0, 0, A.w, A.h).data;
        for (n = 0; n < A.n; n++) for (y = 0; y < S; y++) for (x = 0; x < S; x++) {
          i = ((Math.floor(n * S / A.w) * S + y) * A.w + n * S % A.w + x) * 4; j = (n * S + y) * S + x;
          a[j] = Math.round(d[i] / A.step); b[j] = Math.round(d[i + 1] / 80);
        }
        part[set] = a; zone[set] = b;
      } catch (e) { /* the plain faces, then */ }
      done();
    };
    im.src = A.src;
  });
})(typeof window !== 'undefined' ? window : globalThis);
