/* The players as they are seen: pictures made in PixelLab (js/render/art.js),
   coloured in for any kit, skin and hair.

   The rest of the game still talks about poses, by the names in sprites.js.
   Here each of those is given the picture that shows it. The pictures have
   twice as many dots to the metre as the ground was first painted with, so
   the renderer paints the scene at double size once they are ready. Until
   then, or if they cannot be read, sprites.js draws its own. */
(function (root) {
  'use strict';
  var FL = root.FL = root.FL || {};
  var F = FL.Figures = { ready: false }, sheet = null, ART;

  F.start = function () {
    ART = FL.ART;
    if (!ART || typeof Image === 'undefined') return;
    var im = new Image();
    im.onload = function () {
      try {
        var c = document.createElement('canvas'), g, d, i; c.width = ART.w; c.height = ART.h;
        g = c.getContext('2d', { willReadFrequently: true }); g.drawImage(im, 0, 0);
        d = g.getImageData(0, 0, ART.w, ART.h).data; sheet = new Uint8Array(ART.w * ART.h);
        for (i = 0; i < sheet.length; i++) sheet[i] = Math.round(d[i * 4] / ART.step);
        F.ready = true; ART.src = '';
      } catch (e) { sheet = null; }
    };
    im.src = ART.src;
  };

  /* ---------- Which picture? ---------- */

  // the picture in which the foot meets the ball, for each way he can face
  var HIT = {
    'o.strike': [6, 6, 6, 5, 5, 6, 5, 5], 'o.pass2': [6, 5, 5, 5, 5, 6, 5, 5], 'k.strike': [6, 6, 5, 6, 5, 7, 3, 6], 'o.header': [5, 4, 5, 5, 5, 4, 3, 4]
  };
  var MIRROR = [6, 5, 4, 3, 2, 1, 0, 7];
  var BRAKE = [2, 3, 3, 4, 4, 3];
  var HEAD = { dip: 7, rise: 2, arch: -1, hit: 0, through: 0, down: 0, land: 6, flick: -1, nodBack: -1, nodHit: 0, nodOver: 0 };

  function since(times, t) { var i = 0; while (i < times.length && t >= times[i]) i++; return i; }
  function cut(i) { return i < 0 ? 0 : i > 8 ? 8 : i; }

  function kick(m, a, f, d, left) {
    // left-footed is right-footed seen in a mirror
    var way = left ? MIRROR[d] : d, h = HIT[m + '.' + a][way], back = m === 'k' && way === 6, i;
    if (f === 'back') i = back ? 6 : 3;
    else if (f < 0) i = back ? [5, 6, 7][f + 3] : [1, 2, 3][f + 3];
    else i = back ? [3, 3, 4, 5, 0][f] : f < 3 ? cut(h + f) : f === 3 ? (a === 'pass2' ? 8 : h) : a === 'pass2' ? 8 : 0;
    return [m, a, i, way, left];
  }

  /* Celebrations: which picture, t seconds in. The clips drop to their knees and
     leave the ground at a different picture for each way he can face. */
  var KNEES = [3, 4, 4, 2, 3, 3, 3, 2], STAR = [[3, 4], [3, 4], [3, 4], [3, 5], [3, 5], [3, 4], [4, 5], [4, 5]];
  function party(q, t, d) {
    var J = FL.Player.JUMPS[q.show], u;
    if (q.show === 'plane') return 2 + Math.floor(q.dist / 3.1 * 7) % 7;
    if (q.show === 'kneeslide') return Math.min(8, KNEES[d] + Math.floor(t / 0.1));
    if (!J) return Math.min(8, 1 + Math.floor(t / 0.09));
    if (t < J[0]) return t < J[0] / 2 ? 1 : 2;
    u = (t - J[0]) / J[1];
    if (u >= 1) return t < J[0] + J[1] + 0.14 ? (q.show === 'backflip' ? 7 : 6) : 8;
    if (q.show === 'starjump') return STAR[d][u < 0.3 ? 0 : 1];
    return 3 + Math.floor(u * (d === 2 ? 3 : 4));
  }

  /* An overhead kick, t seconds in: up, back, over, and flat on his back.
     For each way he can face, the picture he springs from, the one with his
     boot highest, the one where he lands and the last. They are spread out so
     that his boot is up as he meets the ball (A.OVER_IN in match/actions.js)
     and his back comes down when the match has him down (P.OVER in player.js).
     Three of the eight fell the wrong way, so those are others in a mirror. */
  var OVER = [[3, 8, 18, 20], [3, 7, 17, 21], [2, 8, 18, 22], [3, 8, 19, 21], null, null, null, [3, 8, 19, 21]];
  function over(t, d) {
    var turn = d > 3 && d < 7, to = turn ? MIRROR[d] : d, k = OVER[to], at = [0, FL.Actions.OVER_IN, FL.Player.OVER[0] + FL.Player.OVER[1], 0.74], i = 0;
    while (i < 2 && t >= at[i + 1]) i++;
    return ['o', 'bicycle2', Math.min(k[3], Math.floor(k[i] + (k[i + 1] - k[i]) * (t - at[i]) / (at[i + 1] - at[i]))), to, turn];
  }

  /* q is a pose from the renderer, p the player. Gives [who, clip, picture,
     way he faces, mirrored]. last is what he was given before. */
  F.pick = function (q, p, last) {
    var a = q.a, f = q.f, d = q.d, gk = p.gk, m = gk ? 'k' : 'o', t = p.stT, G = FL.Gaits.DEFS[a], K = FL.Strikes, k, i, ph;
    if (q.over) return over(t, d);
    if (q.show) return ['o', q.show, party(q, p.show.t, d), d];
    if (G) {
      if (a === 'brake') return gk ? [m, 'ready', 2, d] : [m, 'brake', BRAKE[f >> 1], d];
      ph = f / G.n * 8;
      if (G.way === 'side') return [m, 'shuffle', Math.floor(G.to > 0 ? ph : 7.99 - ph), d];
      k = a === 'walk' || a === 'back' ? 'walk' : (a === 'sprint' || a === 'drive') && !gk ? 'sprint' : 'run';
      return [m, k, ((Math.round((a === 'back' ? -ph : ph) + FL.ART.starts[m][k][d]) % 8) + 8) % 8, d];
    }
    if ((k = /^(drive|pass|loft|volley|heel)X?([RL])$/.exec(a))) {
      f = f % K.KICKS;
      if (k[1] === 'heel') { q = kick(m, 'strike', 0, d, k[2] === 'L'); q[2] = [3, 3, 2, 1, 0][f]; return q; }
      return kick(m, k[1] === 'pass' && !gk ? 'pass2' : 'strike', f, d, k[2] === 'L');
    }
    if ((k = /^(wind|load)([RL])$/.exec(a))) return kick(m, 'strike', k[1] === 'load' ? 'back' : f - 3, d, k[2] === 'L');
    if ((k = /^(tackle|slide|rise)([RL])$/.exec(a))) {
      if (k[1] === 'tackle') return ['o', 'tackle', p.st === 'tackle' ? 1 + since([0.04, 0.08, 0.15, 0.22, 0.30], t) : 7, d];
      if (k[1] === 'slide') return ['o', 'slide', 1 + since([0.05, 0.10, 0.16, 0.26, 0.38, 0.50, 0.62], t), d];
      i = since(K.GETUP, t);
      if (!i) return last && /slide|fall|dive|bicycle2/.test(last[1]) ? last : ['o', 'fall', 8, d];
      return gk ? ['k', 'ready', i === 1 ? 2 : 1, d] : ['o', 'tackle', i === 1 ? 2 : 6, d];
    }
    switch (a) {
      case 'header': i = HEAD[K.HEAD[f]]; return ['o', 'header', i < 1 ? HIT['o.header'][d] + i : i, d];
      case 'diveR': case 'diveL': {
        var th = d * Math.PI / 4, s = a === 'diveR' ? 1 : -1;
        return ['k', s * (1.5 * Math.cos(th) - 0.5 * Math.sin(th)) > 0 ? 'divedown' : 'diveup', 1 + since([0.04, 0.09, 0.18, 0.28, 0.40, 0.50, 0.62], t), d < 2 || d > 5 ? 0 : 4];
      }
      case 'fall': return ['o', 'fall', p.st === 'stumble' ? 1 : 1 + since([0.05, 0.11, 0.18, 0.26, 0.36, 0.50, 0.70], t), d];
      case 'pivot': return gk ? ['k', 'ready', 1, d] : ['o', 'brake', f ? 6 : 4, d];
      case 'settle': return gk ? ['k', 'ready', 1, d] : ['o', 'brake', 7, d];
      case 'ready': return ['k', 'ready', f ? 6 : 3, d];
      case 'hold': return gk ? ['k', 'hold', 4, d] : ['o', 'idle', 0, d];
      case 'throwIn': return ['o', 'throwin', f ? 8 : 4, d];
      case 'celebrate': return ['o', 'celebrate', [2, 3, 4, 6][f], d];
      case 'cheer': return ['o', 'celebrate', f ? 4 : 8, d];
    }
    return gk ? ['k', 'ready', 0, d] : ['o', 'idle', f ? 4 : 0, d];
  };

  /* ---------- Colouring in ---------- */

  // part numbers, dark to light: see tools/pack-art.js
  var SHIRT = 4, SHORTS = 8, SOCKS = 11, HAIR = 14, SKIN = 17, GLOVES = 21;
  var SKINS = ['#f1c7a2', '#dba67c', '#b97f56', '#8a5a3a', '#5e3b28'], HAIRS = ['#2a2019', '#5a3a20', '#a8742f', '#d9b45a', '#8f3b1f'];
  // where the middle of the chest or back shows, and which of the two it is
  var MIDDLE = [[-0.7, -1], [1, 1], [0.7, 1], [0, 1], [-0.7, 1], [-1, 1], [0.7, -1], [0, -1]];

  function mix(hex, times, lift) {
    var c = FL.Sprites.rgb(hex), dark = c[0] * 0.3 + c[1] * 0.59 + c[2] * 0.11 < 60;
    return times.map(function (k, i) { var up = i === times.length - 1 ? (dark ? 16 : 6) : 0; return c.map(function (v, j) { return Math.min(255, Math.round(v * k + up + (!i && j === 2 ? 8 : 0))); }); });
  }
  function four(hex) { return mix(hex, [0.52, 0.76, 1, 1.12]); }
  function three(hex) { return mix(hex, [0.58, 0.92, 1.14]); }

  function inks(look) {
    var kit = look.kit, t = [null, [0, 0, 0], [38, 38, 42], [255, 255, 255]], hair = three(HAIRS[look.hair]), skin = four(SKINS[look.skin]);
    // cropped close, so the skin shows through
    if (look.style === 3) hair = hair.map(function (c, i) { return c.map(function (v, j) { return Math.round(v * 0.45 + skin[i][j] * 0.55); }); });
    t = t.concat(four(kit.shirt), three(kit.shorts), three(kit.socks), hair, skin, [[176, 178, 170], [244, 244, 234]]);
    return { part: t, alt: four(kit.alt) };
  }

  function paint(look, r, d, flip) {
    var w = r[2], h = r[3], out = new Uint8ClampedArray(w * h * 4), part = new Uint8Array(w * h), I = look.figure || (look.figure = inks(look)), style = look.kit.style;
    var top = h, low = 0, hx = 0, hn = 0, sx = 0, sn = 0, x, y, i, n, c;
    for (y = 0; y < h; y++) for (x = 0; x < w; x++) {
      n = part[y * w + x] = sheet[(r[1] + y) * FL.ART.w + r[0] + (flip ? w - 1 - x : x)];
      if (n >= SHIRT && n < SHORTS) { if (y < top) top = y; low = y; } else if (n >= SHORTS && n < SOCKS) { sx += x; sn++; } else if (n >= HAIR && n < SKIN) { hx += x; hn++; }
    }
    hx = hn ? hx / hn : w / 2; sx = sn ? sx / sn : w / 2;
    var mid = MIDDLE[d], half = d === 1 || d === 5 ? 6 : 8, tall = Math.max(1, low - top);
    for (i = 0; i < part.length; i++) {
      n = part[i]; if (!n) continue;
      c = I.part[n];
      if (n >= SHIRT && n < SHORTS && style !== 'plain') {
        x = i % w; y = (i - x) / w;
        // the pattern hangs on a line from his head to his hips
        var v = (y - top) / tall, u = x + 0.5 - (hx + (sx - hx) * (0.25 + v * 0.75)) - mid[0] * half, on = false;
        if (style === 'stripes') on = !!(Math.floor((u + 301.5) / 3) & 1);
        else if (style === 'hoops') on = !!(Math.floor((y - top) / 4) & 1);
        else if (style === 'halves') on = u * mid[1] > 0;
        else if (style === 'sash') on = Math.abs(u / half * mid[1] - (v * 2 - 1)) < 0.42;
        if (on) c = I.alt[n - SHIRT];
      }
      out[i * 4] = c[0]; out[i * 4 + 1] = c[1]; out[i * 4 + 2] = c[2]; out[i * 4 + 3] = 255;
    }
    return out;
  }

  /* A picture for a look, as { img, ox, oy } from his feet, in its own dots. */
  F.draw = function (look, k) {
    var clip = FL.ART.clips[k[0]][k[1]][k[3]], r = clip[Math.min(k[2], clip.length - 1)], cv = document.createElement('canvas');
    cv.width = r[2]; cv.height = r[3];
    cv.getContext('2d', { willReadFrequently: true }).putImageData(new ImageData(paint(look, r, k[4] ? MIRROR[k[3]] : k[3], k[4]), r[2], r[3]), 0, 0);
    return { img: cv, w: r[2], h: r[3], ox: k[4] ? -r[4] - r[2] : r[4], oy: r[5] };
  };

  F.start();
})(typeof window !== 'undefined' ? window : globalThis);
