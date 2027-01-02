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

  /* A kick. In every picture of it he uses his right foot; for the left it is
     seen in a mirror. 1 to 3 draw the leg back, 4 brings it down, 5 meets the
     ball, 6 to 8 follow it up and across him, 9 to 11 put the foot down again.
     When each comes, in seconds after he has hit it: a pass leaves out the
     top of the swing, both ways. */
  var SHOT = { t: [0.035, 0.080, 0.140, 0.260, 0.330], f: [5, 6, 7, 8, 9, 10] }, PASS = { t: [0.045, 0.170, 0.235], f: [5, 6, 9, 10] };
  // and while the ball is still coming: seconds until he meets it
  var LOAD = { t: [0.05, 0.13], f: [4, 3, 1] };
  var MIRROR = [6, 5, 4, 3, 2, 1, 0, 7];
  var BRAKE = [2, 3, 3, 4, 4, 3];
  /* A header: the picture for each part of it, for each way he can face. Seen
     from behind, and from in front, some of them hide his head altogether.
     Those are left out: the ball must not turn over a pair of shoulders. */
  var HEAD = { dip: [7, 7, 7, 7, 7, 7, 7, 7], rise: [1, 2, 2, 1, 2, 2, 0, 0], arch: [7, 3, 3, 1, 3, 4, 7, 8], hit: [2, 5, 6, 5, 5, 6, 1, 5], through: [3, 4, 5, 6, 6, 7, 2, 6], down: [5, 6, 7, 7, 7, 8, 6, 7], land: [6, 6, 6, 6, 6, 6, 6, 6] };
  HEAD.flick = HEAD.nodBack = HEAD.arch; HEAD.nodHit = HEAD.hit; HEAD.nodOver = HEAD.through;

  function since(times, t) { var i = 0; while (i < times.length && t >= times[i]) i++; return i; }
  function kick(m, i, d, left) { return [m, 'shot4', i, left ? MIRROR[d] : d, left]; }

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

  /* An overhead kick, t seconds in. When each picture ends: 0 to 2 he sinks
     and springs (off the grass at P.OVER[0] in player.js), 3 to 6 he goes over
     backwards and the leg comes up, 7 his boot meets it (A.OVER_IN in
     match/actions.js), 8 to 12 it goes on over his head and he drops, 13 he
     lands on his back, 14 and 15 he lies there. Drawn for five ways he can
     face; the other three are those in a mirror. In picture 7 his boot is
     straight over him, A.OVER_BOOT up: that is where the match has the ball
     when he strikes it, so the packer lines the pictures up on it. */
  var OVER = [0.040, 0.110, 0.150, 0.215, 0.280, 0.345, 0.410, 0.480, 0.525, 0.570, 0.635, 0.685, 0.735, 0.805, 0.885];
  function over(t, d) { var turn = d > 3 && d < 7; return ['o', 'overhead', since(OVER, t), turn ? MIRROR[d] : d, turn]; }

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
      i = k[1] === 'pass' ? PASS : SHOT;
      return kick(m, k[1] === 'heel' ? [4, 3, 2, 1, 11][f % K.KICKS] : i.f[since(i.t, p.kickT)], d, k[2] === 'L');
    }
    if ((k = /^(wind|load)([RL])$/.exec(a))) return kick(m, k[1] === 'wind' ? f + 1 : LOAD.f[since(LOAD.t, q.near)], d, k[2] === 'L');
    if ((k = /^(tackle|slide|rise)([RL])$/.exec(a))) {
      if (k[1] === 'tackle') return ['o', 'tackle', p.st === 'tackle' ? 1 + since([0.04, 0.08, 0.15, 0.22, 0.30], t) : 7, d];
      if (k[1] === 'slide') return ['o', 'slide', 1 + since([0.05, 0.10, 0.16, 0.26, 0.38, 0.50, 0.62], t), d];
      i = since(K.GETUP, t);
      if (!i) return last && /slide|fall|dive|overhead/.test(last[1]) ? last : ['o', 'fall', 8, d];
      return gk ? ['k', 'ready', i === 1 ? 2 : 1, d] : ['o', 'tackle', i === 1 ? 2 : 6, d];
    }
    switch (a) {
      case 'header': return ['o', 'header', HEAD[K.HEAD[f]][d], d];
      case 'diveR': case 'diveL': {
        var th = d * Math.PI / 4, s = a === 'diveR' ? 1 : -1;
        return ['k', s * (1.5 * Math.cos(th) - 0.5 * Math.sin(th)) > 0 ? 'divedown' : 'diveup', 1 + since([0.04, 0.09, 0.18, 0.28, 0.40, 0.50, 0.62], t), d < 2 || d > 5 ? 0 : 4];
      }
      case 'fall': return ['o', 'fall', p.st === 'stumble' ? 1 : 1 + since([0.05, 0.11, 0.18, 0.26, 0.36, 0.50, 0.70], t), d];
      case 'pivot': return gk ? ['k', 'ready', 1, d] : ['o', 'brake', f ? 6 : 4, d];
      case 'settle': return gk ? ['k', 'ready', 1, d] : ['o', 'brake', 7, d];
      case 'ready': return ['k', 'ready', f ? 6 : 3, d];
      // one along the ground he goes down for, and brings up to his chest
      case 'hold': return !gk ? ['o', 'idle', 0, d] : q.low && p.st === 'grab' && t < 0.24 ? t < 0.09 ? ['k', 'ready', 2, d] : ['k', 'hold', t < 0.16 ? 1 : 2, d] : ['k', 'hold', 4, d];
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
        else if (style === 'band') on = Math.abs(u / half) < 0.42;
        if (on) c = I.alt[n - SHIRT];
      }
      out[i * 4] = c[0]; out[i * 4 + 1] = c[1]; out[i * 4 + 2] = c[2]; out[i * 4 + 3] = 255;
    }
    return out;
  }

  /* Where his gloves are in a picture: how far across from his feet and how
     far down, in world pixels. Nothing if they are not to be seen. */
  var gloves = {};
  F.gloves = function (k) {
    var id = k.join(), clip = FL.ART.clips[k[0]][k[1]][k[3]], r = clip[Math.min(k[2], clip.length - 1)], n = 0, u = 0, v = 0, x, y;
    if (gloves[id] !== undefined) return gloves[id];
    for (y = 0; y < r[3]; y++) for (x = 0; x < r[2]; x++) if (sheet[(r[1] + y) * FL.ART.w + r[0] + x] >= GLOVES) { u += x + 0.5; v += y + 0.5; n++; }
    return (gloves[id] = n > 12 ? [(u / n + r[4]) / (k[4] ? -2 : 2), (v / n + r[5]) / 2] : null);
  };

  /* A picture for a look, as { img, ox, oy } from his feet, in its own dots. */
  F.draw = function (look, k) {
    var clip = FL.ART.clips[k[0]][k[1]][k[3]], r = clip[Math.min(k[2], clip.length - 1)], cv = document.createElement('canvas');
    cv.width = r[2]; cv.height = r[3];
    cv.getContext('2d', { willReadFrequently: true }).putImageData(new ImageData(paint(look, r, k[4] ? MIRROR[k[3]] : k[3], k[4]), r[2], r[3]), 0, 0);
    return { img: cv, w: r[2], h: r[3], ox: k[4] ? -r[4] - r[2] : r[4], oy: r[5] };
  };

  F.start();
})(typeof window !== 'undefined' ? window : globalThis);
