/* Things done with one big effort: kicks, tackles and headers.

   Each is a handful of poses held for uneven times. Here a pose is written as
   where the hips are, how the trunk is bent and turned, and where each leg and
   arm goes. The standing leg is worked out from its foot, which stays where it
   was put on the grass while the body travels on over it. The reasoning and
   the sources are in docs/ANIMATION.md.

   Everything is written for the right leg. The left is its mirror image.
   Body space is forward, side (right is positive), up, in metres. */
(function (root) {
  'use strict';
  var FL = root.FL = root.FL || {};
  var K = FL.Strikes = {}, G = FL.Gaits;
  var sin = Math.sin, cos = Math.cos, PI = Math.PI;
  var THIGH = 0.44, SHIN = 0.44, HEEL = 0.13, SOLE = 0.02;

  // metres of player for a metre of grass, as in gaits.js
  K.GRASS = 8 / G.SIDE;

  /* ---------- A body from a pose ---------- */

  /* hip   [forward, side, up] of the pelvis, yaw its turn to the right
     lean  forward bend of the trunk, roll its bend to the right,
     turn  how far the shoulders are turned to the right, nod the head's own bend
     R, L  legs. Either { at: [forward, side, up of the ankle], up: heel raise, out: toes turned out }
           or { a: thigh forward of straight down, k: knee bend, s: leg out sideways, yaw, toe: how far the foot points, out }
     aR, aL arms: [forward swing, out sideways, elbow bend] or { at: hand } */
  function build(o) {
    var b = {}, hip = o.hip || [0, 0, 0.86], lean = o.lean || 0, roll = o.roll || 0, yaw = o.yaw || 0, turn = o.turn || 0, nod = o.nod || 0;
    b.pelvis = hip.slice();
    b.chest = [hip[0] + sin(lean) * cos(roll) * 0.5, hip[1] + sin(roll) * 0.5, hip[2] + cos(lean) * cos(roll) * 0.5];
    var l2 = lean + nod, r2 = roll * 0.7 + (o.tilt || 0);
    b.head = [b.chest[0] + sin(l2) * cos(r2) * 0.34, b.chest[1] + sin(r2) * 0.34, b.chest[2] + cos(l2) * cos(r2) * 0.34];
    ['R', 'L'].forEach(function (c) {
      var g = c === 'R' ? 1 : -1, sh = b['sh' + c] = [b.chest[0] - sin(turn) * 0.23 * g, b.chest[1] + cos(turn) * cos(roll) * 0.23 * g, b.chest[2] - sin(roll) * 0.23 * g];
      var h = b['hip' + c] = [hip[0] - sin(yaw) * 0.11 * g, hip[1] + cos(yaw) * 0.11 * g, hip[2] - (o.tip || 0) * g], q = o[c], an, kn, f, out = (q.out || 0) * g;
      if (q.at) {
        an = [q.at[0], q.at[1], q.at[2] === undefined ? SOLE : q.at[2]];
        var up = q.up || 0;
        if (up) { an[0] += HEEL * (1 - cos(up)); an[2] += HEEL * sin(up); }
        kn = bend(h, an, out * 0.6 + yaw * 0.5);
        f = HEEL * cos(up); b['toe' + c] = [an[0] + cos(out) * f, an[1] + sin(out) * f, an[2] - HEEL * sin(up) - (up ? 0 : SOLE * 0.5)];
      } else {
        var y = q.yaw || 0, s = (q.s || 0) * g, a2 = q.a - q.k, p = a2 - (q.toe || 0);
        kn = [h[0] + sin(q.a) * cos(s) * THIGH, h[1] + sin(s) * THIGH, h[2] - cos(q.a) * cos(s) * THIGH];
        an = [kn[0] + sin(a2) * cos(s) * SHIN, kn[1] + sin(s) * SHIN, kn[2] - cos(a2) * cos(s) * SHIN];
        // the foot, turned out for the inside of it
        var t = [an[0] + cos(p) * cos(out) * HEEL, an[1] + sin(out) * HEEL, an[2] + sin(p) * cos(out) * HEEL];
        if (y) { kn = spin(kn, h, y); an = spin(an, h, y); t = spin(t, h, y); }
        b['toe' + c] = t;
      }
      b['knee' + c] = kn; b['foot' + c] = an;
      q = o['a' + c] || [0.1, 0.15, 0.5];
      if (!Array.isArray(q)) { b['ha' + c] = q.at.slice(); b['el' + c] = elbow(sh, q.at, g); return; }
      var u = q[0], w = q[1] * g, e = u + q[2];
      b['el' + c] = spin([sh[0] + sin(u) * cos(w) * 0.28, sh[1] + sin(w) * 0.28, sh[2] - cos(u) * cos(w) * 0.28], sh, turn);
      f = [sh[0] + sin(u) * cos(w) * 0.28 + sin(e) * cos(w * 0.7) * 0.27, sh[1] + sin(w) * 0.28 + sin(w * 0.7) * 0.27, sh[2] - cos(u) * cos(w) * 0.28 - cos(e) * cos(w * 0.7) * 0.27];
      b['ha' + c] = spin(f, sh, turn);
    });
    return b;
  }
  K.build = build;

  function spin(p, o, a) { var x = p[0] - o[0], y = p[1] - o[1], c = cos(a), s = sin(a); return [o[0] + x * c - y * s, o[1] + x * s + y * c, p[2]]; }

  /* Knee between a hip and an ankle, bending forwards (turned by out). Moves
     the ankle in if it is further than the leg is long. */
  function bend(h, a, out) {
    var d = [a[0] - h[0], a[1] - h[1], a[2] - h[2]], L = Math.sqrt(d[0] * d[0] + d[1] * d[1] + d[2] * d[2]), most = THIGH + SHIN - 0.004, i;
    if (L > most) { for (i = 0; i < 3; i++) { d[i] *= most / L; a[i] = h[i] + d[i]; } L = most; }
    var w = [cos(out), sin(out), 0], dot = (w[0] * d[0] + w[1] * d[1]) / L / L, f = [w[0] - d[0] * dot, w[1] - d[1] * dot, -d[2] * dot];
    var fl = Math.sqrt(f[0] * f[0] + f[1] * f[1] + f[2] * f[2]) || 1, r = Math.sqrt(Math.max(0, THIGH * THIGH - L * L / 4));
    return [h[0] + d[0] / 2 + f[0] / fl * r, h[1] + d[1] / 2 + f[1] / fl * r, h[2] + d[2] / 2 + f[2] / fl * r];
  }
  function elbow(s, h, g) { return [(s[0] + h[0]) / 2 - 0.06, (s[1] + h[1]) / 2 + 0.07 * g, (s[2] + h[2]) / 2 - 0.02]; }

  /* The same pose the other way round. */
  function mirror(b) {
    var o = {}, k, n;
    for (k in b) {
      n = k.slice(-1) === 'R' ? k.slice(0, -1) + 'L' : k.slice(-1) === 'L' ? k.slice(0, -1) + 'R' : k;
      o[n] = [b[k][0], -b[k][1], b[k][2]];
    }
    return o;
  }

  /* ---------- Kicks ---------- */

  /* When each pose ends, in seconds after the ball is struck. The follow-
     through is held longest: it is the pose that says what he did. */
  K.KICK = [0.034, 0.084, 0.184, 0.234, 0.290];
  K.KICKS = 5;
  // a shot goes on longer: the leg comes right up across him and down again
  K.SEEN = { drive: 0.40, loft: 0.40, volley: 0.40 };

  /* The body and the kicking leg at each of the five. The standing leg is
     added by plant(). R is always the kicking leg. */
  var KICKS = {
    // with the laces: long swing, trunk back and over the standing leg, the
    // other arm thrown across to balance it
    drive: [
      { hip: [0.00, -0.05, 0.83], lean: 0.02, roll: -0.18, yaw: -0.35, turn: 0.30, nod: 0.34, R: { a: 0.44, k: 0.14, toe: 0.95 }, aR: [-0.85, 0.65, 0.35], aL: [0.75, 0.75, 0.35] },
      { hip: [0.03, -0.04, 0.86], lean: -0.10, roll: -0.16, yaw: -0.48, turn: 0.42, nod: 0.30, R: { a: 1.02, k: 0.05, toe: 0.85 }, aR: [-0.95, 0.65, 0.30], aL: [1.00, 0.50, 0.55] },
      { hip: [0.05, -0.02, 0.89], lean: -0.18, roll: -0.12, yaw: -0.55, turn: 0.50, nod: 0.26, R: { a: 1.48, k: 0.12, toe: 0.70 }, aR: [-0.80, 0.60, 0.35], aL: [1.15, 0.30, 0.75] },
      { hip: [0.04, -0.01, 0.87], lean: 0.02, roll: -0.05, yaw: -0.35, turn: 0.30, nod: 0.12, R: { a: 1.05, k: 0.75, toe: 0.45 }, aR: [-0.45, 0.35, 0.60], aL: [0.70, 0.25, 0.80] },
      { hip: [0.02, 0.00, 0.84], lean: 0.14, roll: 0.00, yaw: -0.12, turn: 0.12, nod: 0.00, R: { a: 0.62, k: 0.52, toe: 0.00 }, aR: [-0.10, 0.20, 0.80], aL: [0.35, 0.20, 0.90] }
    ],
    // with the inside of the foot: the leg turned out from the hip, a short
    // swing kept low, the head over the ball
    pass: [
      { hip: [0.00, -0.05, 0.82], lean: 0.16, roll: -0.10, yaw: 0.12, turn: 0.10, nod: 0.36, R: { a: 0.34, k: 0.16, out: 1.15 }, aR: [-0.40, 0.55, 0.45], aL: [0.40, 0.60, 0.50] },
      { hip: [0.02, -0.04, 0.83], lean: 0.12, roll: -0.10, yaw: 0.02, turn: 0.18, nod: 0.30, R: { a: 0.70, k: 0.08, out: 1.05 }, aR: [-0.50, 0.55, 0.45], aL: [0.55, 0.55, 0.55] },
      { hip: [0.03, -0.03, 0.85], lean: 0.08, roll: -0.09, yaw: -0.06, turn: 0.24, nod: 0.22, R: { a: 1.04, k: 0.10, out: 0.90 }, aR: [-0.45, 0.50, 0.50], aL: [0.65, 0.45, 0.60] },
      { hip: [0.02, -0.01, 0.85], lean: 0.10, roll: -0.04, yaw: 0.00, turn: 0.12, nod: 0.08, R: { a: 0.78, k: 0.48, out: 0.45 }, aR: [-0.25, 0.30, 0.65], aL: [0.45, 0.30, 0.70] },
      { hip: [0.01, 0.00, 0.84], lean: 0.12, roll: 0.00, yaw: 0.00, turn: 0.05, nod: 0.00, R: { a: 0.46, k: 0.42, out: 0.10 }, aR: [0.00, 0.20, 0.80], aL: [0.25, 0.20, 0.85] }
    ],
    // underneath it: leaning well back, both arms out, foot scooping up
    loft: [
      { hip: [0.02, -0.06, 0.82], lean: -0.14, roll: -0.22, yaw: -0.20, turn: 0.20, nod: 0.46, R: { a: 0.52, k: 0.10, toe: 0.45, out: 0.35 }, aR: [-0.50, 1.00, 0.20], aL: [0.45, 1.05, 0.20] },
      { hip: [0.06, -0.05, 0.86], lean: -0.28, roll: -0.20, yaw: -0.34, turn: 0.32, nod: 0.40, R: { a: 1.02, k: 0.04, toe: 0.40, out: 0.30 }, aR: [-0.55, 1.05, 0.20], aL: [0.65, 1.00, 0.20] },
      { hip: [0.08, -0.03, 0.89], lean: -0.34, roll: -0.14, yaw: -0.42, turn: 0.40, nod: 0.34, R: { a: 1.36, k: 0.16, toe: 0.35, out: 0.20 }, aR: [-0.55, 1.00, 0.25], aL: [0.80, 0.90, 0.30] },
      { hip: [0.05, -0.01, 0.87], lean: -0.08, roll: -0.05, yaw: -0.24, turn: 0.22, nod: 0.14, R: { a: 0.98, k: 0.70, toe: 0.20 }, aR: [-0.30, 0.60, 0.50], aL: [0.55, 0.55, 0.60] },
      { hip: [0.02, 0.00, 0.84], lean: 0.10, roll: 0.00, yaw: -0.08, turn: 0.08, nod: 0.00, R: { a: 0.60, k: 0.52, toe: 0.00 }, aR: [-0.05, 0.25, 0.75], aL: [0.30, 0.25, 0.85] }
    ],
    // out of the air: falling away from it, the leg up and round
    volley: [
      { hip: [0.00, -0.13, 0.85], lean: 0.00, roll: -0.66, yaw: -0.40, turn: 0.25, nod: 0.25, R: { a: 1.50, k: 0.18, s: 0.62, toe: 0.90 }, aR: [-0.55, 0.95, 0.30], aL: [0.55, 1.05, 0.25] },
      { hip: [0.03, -0.13, 0.87], lean: -0.06, roll: -0.66, yaw: -0.70, turn: 0.40, nod: 0.20, R: { a: 1.62, k: 0.05, s: 0.32, yaw: -0.30, toe: 0.80 }, aR: [-0.75, 0.90, 0.30], aL: [0.70, 1.00, 0.30] },
      { hip: [0.05, -0.10, 0.88], lean: -0.08, roll: -0.50, yaw: -0.90, turn: 0.45, nod: 0.18, R: { a: 1.50, k: 0.28, s: 0.10, yaw: -0.65, toe: 0.70 }, aR: [-0.80, 0.75, 0.35], aL: [0.85, 0.85, 0.40] },
      { hip: [0.03, -0.04, 0.87], lean: 0.02, roll: -0.18, yaw: -0.45, turn: 0.25, nod: 0.10, R: { a: 0.95, k: 0.75, yaw: -0.30, toe: 0.40 }, aR: [-0.45, 0.50, 0.55], aL: [0.55, 0.50, 0.60] },
      { hip: [0.01, 0.00, 0.84], lean: 0.12, roll: 0.00, yaw: -0.12, turn: 0.08, nod: 0.00, R: { a: 0.58, k: 0.52, toe: 0.00 }, aR: [-0.05, 0.25, 0.75], aL: [0.30, 0.25, 0.85] }
    ],
    // back the way he came, with the heel
    heel: [
      { hip: [0.02, -0.04, 0.83], lean: 0.24, roll: -0.10, yaw: 0.10, turn: -0.10, nod: 0.30, R: { a: -0.18, k: 0.62, toe: -0.25 }, aR: [0.55, 0.50, 0.50], aL: [-0.35, 0.60, 0.40] },
      { hip: [0.04, -0.03, 0.84], lean: 0.34, roll: -0.10, yaw: 0.22, turn: -0.20, nod: 0.10, R: { a: -0.42, k: 0.95, toe: -0.20 }, aR: [0.75, 0.50, 0.50], aL: [-0.55, 0.60, 0.35] },
      { hip: [0.05, -0.02, 0.86], lean: 0.38, roll: -0.08, yaw: 0.28, turn: -0.26, nod: -0.06, R: { a: -0.52, k: 1.25, toe: 0.10 }, aR: [0.85, 0.45, 0.55], aL: [-0.65, 0.55, 0.35] },
      { hip: [0.03, -0.01, 0.86], lean: 0.24, roll: -0.03, yaw: 0.08, turn: -0.10, nod: 0.00, R: { a: 0.05, k: 1.10, toe: 0.20 }, aR: [0.45, 0.30, 0.65], aL: [-0.25, 0.35, 0.60] },
      { hip: [0.01, 0.00, 0.84], lean: 0.14, roll: 0.00, yaw: 0.00, turn: 0.00, nod: 0.00, R: { a: 0.52, k: 0.60, toe: 0.00 }, aR: [0.10, 0.20, 0.80], aL: [0.20, 0.20, 0.80] }
    ]
  };

  /* Drawing the leg back: a little, half way, all the way. */
  var WIND = [
    { hip: [0.00, -0.04, 0.83], lean: 0.12, roll: -0.05, yaw: 0.16, turn: -0.12, nod: 0.26, R: { a: -0.16, k: 0.66, toe: 0.35 }, aR: [0.20, 0.30, 0.60], aL: [-0.10, 0.55, 0.45] },
    { hip: [-0.02, -0.05, 0.82], lean: 0.10, roll: -0.08, yaw: 0.30, turn: -0.26, nod: 0.30, R: { a: -0.36, k: 1.12, toe: 0.60 }, aR: [0.40, 0.35, 0.60], aL: [-0.30, 0.95, 0.30] },
    { hip: [-0.04, -0.05, 0.81], lean: 0.06, roll: -0.10, yaw: 0.42, turn: -0.40, nod: 0.34, R: { a: -0.54, k: 1.52, toe: 0.75 }, aR: [0.55, 0.40, 0.60], aL: [-0.45, 1.25, 0.20] }
  ];

  function add(o, more) { var r = {}, k; for (k in o) r[k] = o[k]; for (k in more) r[k] = more[k]; return r; }

  /* The standing leg. go is how far the body has travelled over it since the
     ball was struck, in body metres [forward, side]. Once it can stretch no
     further it leaves the grass and trails, then comes through. */
  var FOOT = [0.02, -0.17];
  function plant(o, i, go) {
    var x = FOOT[0] - go[0], y = FOOT[1] - go[1], far = Math.sqrt(Math.pow(x - o.hip[0], 2) + Math.pow(y - o.hip[1] + 0.11, 2));
    if (Math.abs(go[0]) < 0.59 && (far < 0.50 || (far < 0.62 && i < 2))) return add(o, { L: { at: [x, y], up: Math.max(0, Math.min(1.05, (far - 0.16) * 2.4)) } });
    // off the ground: a small skip
    var up = i === 2 ? 0.05 : i === 3 ? 0.04 : 0, back = go[0] > -0.05;
    var L = back ? [{ a: -0.55, k: 0.55, toe: 0.9 }, { a: -0.55, k: 0.55, toe: 0.9 }, { a: -0.62, k: 0.85, toe: 0.9 }, { a: -0.42, k: 1.25, toe: 0.7 }, { a: -0.12, k: 1.30, toe: 0.4 }][i] : { a: 0.30, k: 0.70, toe: 0.2 };
    return add(o, { hip: [o.hip[0], o.hip[1], o.hip[2] + up], L: L });
  }

  /* Where the body has got to since the ball was struck, on a grid of spots
     [forward, side]. Past the edge of it the foot has left the ground. */
  var CELL = 0.12, ROW = 11;
  K.SPOTS = ROW * ROW;
  K.spot = function (x, y) {
    if (Math.sqrt(x * x + y * y) > 0.60) { x = x < -0.05 ? -0.60 : 0.60; y = 0; }
    return (Math.round(x / CELL) + 5) * ROW + Math.round(y / CELL) + 5;
  };
  K.at = function (n) { return [(Math.floor(n / ROW) - 5) * CELL, (n % ROW - 5) * CELL]; };

  var OPEN = [1, 1, 0.95, 0.5, 0.1];

  /* across: he kicks to his left while still facing the way he was going. */
  function kick(style, f, across) {
    var i = f % K.KICKS, o = KICKS[style][i];
    // the hips open a little way and the leg swings the rest, an eighth of a turn in all
    if (across) { o = add(o, { yaw: (o.yaw || 0) - 0.35 * OPEN[i], turn: (o.turn || 0) - 0.25 * OPEN[i] }); o.R = add(o.R, { yaw: (o.R.yaw || 0) - 0.80 * OPEN[i] }); }
    return build(plant(o, i, K.at(Math.floor(f / K.KICKS))));
  }

  function wind(f) { return build(add(WIND[f], { L: { at: [0.10, -0.17], up: 0 } })); }

  /* About to hit one first time: the leg back, the other foot going down
     beside where the ball will be. */
  function load(n) { return build(plant(WIND[1], 0, K.at(n))); }

  /* The foot a kicker is standing on, as [foot, forward, side], or null. */
  K.standing = function (name, f) {
    var q = /^([a-z]+)X?([RL])$/.exec(name);
    if (!q || !KICKS[q[1]]) return null;
    var o = plant(KICKS[q[1]][f % K.KICKS], f % K.KICKS, K.at(Math.floor(f / K.KICKS))).L;
    return o.at ? [q[2] === 'R' ? 'L' : 'R', o.at[0] + HEEL, o.at[1] * (q[2] === 'R' ? 1 : -1)] : null;
  };

  /* ---------- Tackles ---------- */

  /* Standing up: a long low step, the inside of the foot put firmly in front
     of the ball, the shoulder over it, then up. The last is for a man who
     has missed and is off balance. */
  K.TACKLE = [0.05, 0.11, 0.17, 0.24, 0.34];
  var TACKLE = [
    { hip: [0.06, 0.00, 0.74], lean: 0.36, roll: 0.04, yaw: 0.10, turn: -0.20, nod: 0.05, R: { a: 0.92, k: 0.85, out: 0.40 }, L: { a: -0.62, k: 0.50, toe: 0.90 }, aR: [-0.10, 0.50, 0.70], aL: [0.50, 0.55, 0.60] },
    { hip: [0.04, 0.02, 0.62], lean: 0.44, roll: 0.10, yaw: -0.10, turn: 0.02, nod: 0.02, R: { at: [0.60, 0.11], out: 0.95 }, L: { at: [-0.42, -0.14], up: 0.80 }, aR: [-0.35, 0.75, 0.50], aL: [0.30, 0.85, 0.45] },
    { hip: [0.08, 0.03, 0.59], lean: 0.52, roll: 0.12, yaw: -0.22, turn: -0.30, nod: 0.00, R: { at: [0.42, 0.11], out: 1.10 }, L: { at: [-0.46, -0.14], up: 1.05 }, aR: [0.30, 0.60, 0.70], aL: [-0.55, 0.85, 0.35] },
    { hip: [0.08, 0.02, 0.66], lean: 0.44, roll: 0.08, yaw: -0.14, turn: -0.20, nod: 0.00, R: { at: [0.27, 0.11], out: 0.80 }, L: { a: -0.46, k: 1.00, toe: 0.80 }, aR: [0.28, 0.45, 0.75], aL: [-0.35, 0.65, 0.50] },
    { hip: [0.05, 0.01, 0.76], lean: 0.28, roll: 0.03, yaw: -0.05, turn: -0.06, nod: 0.00, R: { at: [0.12, 0.10], out: 0.35 }, L: { a: 0.05, k: 1.15, toe: 0.50 }, aR: [0.05, 0.35, 0.80], aL: [0.05, 0.40, 0.75] },
    { hip: [0.12, 0.05, 0.72], lean: 0.52, roll: 0.22, yaw: 0.00, turn: 0.20, nod: -0.20, R: { at: [0.42, 0.14], out: 0.25 }, L: { a: -0.40, k: 0.95, toe: 0.60 }, aR: [-0.60, 0.90, 0.35], aL: [0.90, 0.95, 0.30] }
  ];

  /* On the ground: down on the near hip with that leg folded beneath him and
     a hand on the grass, the far leg out in front and hooked round the ball.
     Written for the right leg going out: it starts wide and sweeps in. */
  K.SLIDE = [0.06, 0.13, 0.28, 0.46, 0.62];
  var SLIDE = [
    { hip: [-0.08, -0.04, 0.58], lean: -0.34, roll: -0.10, yaw: -0.10, turn: 0.10, nod: 0.36, R: { a: 1.18, k: 0.38, toe: 0.10 }, L: { a: 0.55, k: 1.75, toe: 0.50 }, aR: [0.30, 0.75, 0.40], aL: [-0.55, 0.80, 0.30] },
    { hip: [-0.12, -0.05, 0.28], lean: -0.62, roll: -0.20, yaw: -0.10, turn: 0.16, nod: 0.62, R: { a: 1.40, k: 0.22, yaw: 0.24, toe: 0.00, out: 0.15 }, L: { a: 1.22, k: 2.20, s: 0.30, toe: 0.60 }, aR: [0.70, 0.85, 0.30], aL: { at: [-0.62, -0.42, 0.10] } },
    { hip: [-0.14, -0.05, 0.17], lean: -0.74, roll: -0.26, yaw: -0.16, turn: 0.22, nod: 0.80, R: { a: 1.50, k: 0.04, yaw: 0.08, toe: -0.15, out: 0.20 }, L: { a: 1.36, k: 2.35, s: 0.42, toe: 0.70 }, aR: [0.90, 0.85, 0.25], aL: { at: [-0.66, -0.44, 0.03] } },
    { hip: [-0.13, -0.05, 0.17], lean: -0.66, roll: -0.30, yaw: -0.32, turn: 0.34, nod: 0.72, R: { a: 1.48, k: 0.06, yaw: -0.34, toe: -0.10, out: -0.10 }, L: { a: 1.36, k: 2.35, s: 0.42, toe: 0.70 }, aR: [1.10, 0.70, 0.30], aL: { at: [-0.62, -0.46, 0.03] } },
    { hip: [-0.06, -0.05, 0.18], lean: -0.40, roll: -0.20, yaw: -0.16, turn: 0.18, nod: 0.46, R: { a: 1.42, k: 0.36, yaw: -0.12, toe: 0.05 }, L: { a: 1.36, k: 2.30, s: 0.40, toe: 0.70 }, aR: [0.80, 0.55, 0.50], aL: { at: [-0.44, -0.46, 0.03] } }
  ];

  /* Getting up again: off the hip on to the folded shin, the front foot
     planted, the hand pushing; or from flat out, hands first. */
  K.GETUP = [0.14, 0.27, 0.42];
  var RISE = [
    { hip: [0.02, -0.03, 0.30], lean: 0.22, roll: -0.18, yaw: -0.10, turn: 0.05, nod: 0.10, R: { at: [0.46, 0.10] }, L: { a: 0.95, k: 2.30, s: 0.22, toe: 0.80 }, aR: [0.70, 0.30, 0.50], aL: { at: [-0.14, -0.44, 0.03] } },
    { hip: [0.10, -0.01, 0.48], lean: 0.56, roll: -0.04, yaw: 0.00, turn: 0.00, nod: -0.22, R: { at: [0.34, 0.10] }, L: { at: [-0.34, -0.12, 0.10], up: 1.10 }, aR: { at: [0.42, 0.18, 0.52] }, aL: [0.25, 0.30, 0.60] },
    { hip: [0.08, 0.00, 0.70], lean: 0.44, roll: 0.00, yaw: 0.00, turn: 0.00, nod: -0.16, R: { at: [0.22, 0.10] }, L: { at: [-0.26, -0.10], up: 0.80 }, aR: [0.10, 0.25, 0.80], aL: [0.45, 0.25, 0.80] },
    { hip: [-0.10, 0.00, 0.36], lean: 1.05, roll: 0.00, yaw: 0.00, turn: 0.00, nod: -0.60, R: { a: 1.00, k: 2.10, s: 0.10, toe: 0.90 }, L: { a: 0.10, k: 1.10, s: 0.08, toe: 1.00 }, aR: { at: [0.42, 0.20, 0.03] }, aL: { at: [0.42, -0.20, 0.03] } }
  ];

  /* ---------- Headers ---------- */

  /* Off one foot with the arms, back like a bow, then the trunk and the
     forehead come through the ball and the legs swing forward to answer. */
  var HEAD = {
    dip: { hip: [-0.02, 0.00, 0.68], lean: 0.34, nod: -0.44, R: { at: [0.16, 0.12] }, L: { at: [-0.14, -0.12], up: 0.45 }, aR: [-0.75, 0.25, 0.45], aL: [-0.75, 0.25, 0.45] },
    rise: { hip: [0.00, 0.00, 0.90], lean: 0.02, nod: -0.22, R: { a: 0.75, k: 1.20, toe: 0.60 }, L: { a: -0.18, k: 0.12, toe: 1.05 }, aR: [1.10, 0.45, 0.90], aL: [1.10, 0.45, 0.90] },
    arch: { hip: [0.07, 0.00, 0.90], lean: -0.40, nod: -0.16, R: { a: -0.35, k: 1.05, toe: 0.90, s: 0.06 }, L: { a: -0.45, k: 1.25, toe: 0.90, s: 0.06 }, aR: [0.85, 0.95, 0.80], aL: [0.85, 0.95, 0.80] },
    hit: { hip: [-0.03, 0.00, 0.90], lean: 0.20, nod: 0.12, R: { a: 0.02, k: 0.75, toe: 0.80, s: 0.05 }, L: { a: -0.12, k: 0.90, toe: 0.80, s: 0.05 }, aR: [-0.15, 0.85, 0.95], aL: [-0.15, 0.85, 0.95] },
    through: { hip: [-0.10, 0.00, 0.90], lean: 0.62, nod: 0.36, R: { a: 0.52, k: 0.42, toe: 0.60, s: 0.05 }, L: { a: 0.34, k: 0.50, toe: 0.60, s: 0.05 }, aR: [-0.75, 0.55, 0.70], aL: [-0.75, 0.55, 0.70] },
    down: { hip: [-0.02, 0.00, 0.90], lean: 0.22, nod: 0.00, R: { a: 0.28, k: 0.34, toe: 0.40, s: 0.08 }, L: { a: 0.02, k: 0.30, toe: 0.50, s: 0.08 }, aR: [0.10, 0.75, 0.45], aL: [0.10, 0.75, 0.45] },
    land: { hip: [-0.02, 0.00, 0.70], lean: 0.36, nod: -0.16, R: { at: [0.18, 0.13] }, L: { at: [-0.10, -0.13], up: 0.25 }, aR: [0.20, 0.60, 0.70], aL: [0.20, 0.60, 0.70] },
    // helping it on behind him, off the top of the head
    flick: { hip: [0.05, 0.00, 0.90], lean: -0.20, nod: -0.62, R: { a: 0.10, k: 0.70, toe: 0.80, s: 0.06 }, L: { a: -0.20, k: 0.90, toe: 0.80, s: 0.06 }, aR: [0.35, 0.95, 0.60], aL: [0.35, 0.95, 0.60] },
    // with his feet on the ground: the same from the waist up
    nodBack: { hip: [0.05, 0.00, 0.84], lean: -0.24, nod: -0.16, R: { at: [0.24, 0.13] }, L: { at: [-0.24, -0.12], up: 0.35 }, aR: [0.60, 0.70, 0.90], aL: [0.60, 0.70, 0.90] },
    nodHit: { hip: [0.04, 0.00, 0.84], lean: 0.20, nod: 0.14, R: { at: [0.24, 0.13] }, L: { at: [-0.24, -0.12], up: 0.60 }, aR: [-0.20, 0.65, 0.90], aL: [-0.20, 0.65, 0.90] },
    nodOver: { hip: [0.06, 0.00, 0.80], lean: 0.52, nod: 0.24, R: { at: [0.24, 0.13] }, L: { at: [-0.24, -0.12], up: 0.80 }, aR: [-0.60, 0.50, 0.70], aL: [-0.60, 0.50, 0.70] }
  };
  K.HEAD = ['dip', 'rise', 'arch', 'hit', 'through', 'down', 'land', 'flick', 'nodBack', 'nodHit', 'nodOver'];

  /* ---------- What the painter asks for ---------- */

  /* name: { n: frames, f: function (frame) } like every other animation. */
  K.list = function () {
    var out = {};
    function both(name, n, f) { out[name + 'R'] = { n: n, f: f }; out[name + 'L'] = { n: n, f: function (i) { return mirror(f(i)); } }; }
    Object.keys(KICKS).forEach(function (s) {
      both(s, K.KICKS * K.SPOTS, function (i) { return kick(s, i, false); });
      if (s !== 'heel') both(s + 'X', K.KICKS * K.SPOTS, function (i) { return kick(s, i, true); });
    });
    both('wind', WIND.length, wind);
    both('load', K.SPOTS, load);
    both('tackle', TACKLE.length, function (i) { return build(TACKLE[i]); });
    both('slide', SLIDE.length, function (i) { return build(SLIDE[i]); });
    both('rise', RISE.length, function (i) { return build(RISE[i]); });
    out.header = { n: K.HEAD.length, f: function (i) { return build(HEAD[K.HEAD[i]]); } };
    return out;
  };
})(typeof window !== 'undefined' ? window : globalThis);
