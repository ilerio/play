/* Ways of moving on foot: walk, jog, run, sprint, driving off, braking,
   leaning into a turn, side-stepping and backpedalling.

   Every pose is built from the feet up. While a foot is down it moves back
   under the body at exactly the speed the ground passes, so it stays put on
   the grass; the hips ride above it and the knee is worked out from the two.
   The reasoning and the sources are in docs/ANIMATION.md.

   phase runs 0 to 1 over two steps. The left foot lands at 0, the right at
   one half. Body space is forward, side (right is positive), up, in metres. */
(function (root) {
  'use strict';
  var FL = root.FL = root.FL || {};
  var G = FL.Gaits = {};
  var sin = Math.sin, cos = Math.cos, PI = Math.PI, TAU = PI * 2;
  var THIGH = 0.44, SHIN = 0.44, HEEL = 0.13, SOLE = 0.02;

  // players are drawn broader than the pitch, so a metre of grass is less
  // than a metre of player: pixels per metre along the ground, and of body
  G.SIDE = 11.4;
  function ground() { return FL.ISO.A / G.SIDE; }

  /* stride  ground covered by two steps, in pitch metres
     n       frames in the cycle
     duty    share of the cycle each foot spends down
     front   where a foot lands, ahead of the hips
     hip     hip height, bob its rise and fall
     lift    how the foot leaves the ground: heel angle at toe-off
     swing   where the free ankle passes: [part of swing, forward, height]
     arm     arm swing in radians, armC its centre, elbow its bend */
  var FAST = [[0.22, -0.50, 0.46], [0.48, -0.08, 0.52], [0.72, 0.32, 0.46]];
  G.DEFS = {
    walk:   { way: 'fwd', stride: 1.50, n: 12, duty: 0.60, front: 0.33, hip: 0.875, bob: -0.022, lift: 0.75, swing: [[0.30, -0.24, 0.17], [0.62, 0.12, 0.10]], lean: 0.04, twist: 0.5, arm: 0.42, armC: 0.02, elbow: 0.30, wide: 0.08 },
    jog:    { way: 'fwd', stride: 2.40, n: 12, duty: 0.40, front: 0.30, hip: 0.850, bob: 0.040, lift: 0.95, swing: [[0.26, -0.42, 0.34], [0.55, -0.02, 0.32], [0.78, 0.26, 0.20]], lean: 0.12, twist: 0.8, arm: 0.62, armC: 0.02, elbow: 1.35, wide: 0.07 },
    run:    { way: 'fwd', stride: 3.10, n: 16, duty: 0.35, front: 0.35, hip: 0.850, bob: 0.045, lift: 1.05, swing: [[0.24, -0.48, 0.42], [0.52, -0.06, 0.42], [0.76, 0.30, 0.28]], lean: 0.20, twist: 1, arm: 0.86, armC: 0.02, elbow: 1.45, wide: 0.06 },
    sprint: { way: 'fwd', stride: 3.90, n: 16, duty: 0.30, front: 0.38, hip: 0.855, bob: 0.050, lift: 1.10, swing: FAST, lean: 0.27, twist: 1.2, arm: 1.10, armC: 0.05, elbow: 1.50, wide: 0.05 },
    // the first steps from a standstill: short, low, pushing hard
    drive:  { way: 'fwd', stride: 2.40, n: 12, duty: 0.44, front: 0.16, hip: 0.800, bob: 0.030, lift: 1.10, swing: [[0.25, -0.42, 0.34], [0.55, 0.06, 0.42], [0.80, 0.30, 0.28]], lean: 0.56, nod: -0.30, twist: 1.2, arm: 1.15, armC: 0.10, elbow: 1.30, wide: 0.07 },
    // braking: heels out in front, sitting back, arms out for balance
    brake:  { way: 'fwd', stride: 1.60, n: 12, duty: 0.58, front: 0.58, hip: 0.770, bob: 0.020, lift: 0.30, swing: [[0.35, 0.10, 0.18], [0.70, 0.42, 0.16]], lean: -0.24, nod: 0.24, twist: 0.4, arm: 0.35, armC: 0.10, elbow: 0.70, wide: 0.26, heel: 0.45 },
    turnR:  { way: 'fwd', stride: 2.60, n: 16, duty: 0.42, front: 0.32, hip: 0.850, bob: 0.035, lift: 0.95, swing: [[0.25, -0.44, 0.38], [0.54, -0.02, 0.40], [0.78, 0.28, 0.26]], lean: 0.16, twist: 0.9, arm: 0.70, armC: 0.05, elbow: 1.10, wide: 0.20, roll: 0.18 },
    turnL:  { way: 'fwd', stride: 2.60, n: 16, duty: 0.42, front: 0.32, hip: 0.850, bob: 0.035, lift: 0.95, swing: [[0.25, -0.44, 0.38], [0.54, -0.02, 0.40], [0.78, 0.28, 0.26]], lean: 0.16, twist: 0.9, arm: 0.70, armC: 0.05, elbow: 1.10, wide: 0.20, roll: -0.18 },
    back:   { way: 'back', stride: 1.70, n: 12, duty: 0.52, front: -0.36, hip: 0.820, bob: 0.020, lift: 0.35, swing: [[0.35, 0.10, 0.20], [0.70, -0.24, 0.20]], lean: 0.20, nod: -0.12, twist: 0.5, arm: 0.40, armC: 0.12, elbow: 1.00, wide: 0.16 },
    sideR:  { way: 'side', to: 1, stride: 1.50, n: 12, duty: 0.58, hip: 0.780, bob: 0.018, lean: 0.24, nod: -0.14, arm: 0.10, armC: 0.30, elbow: 0.85, wide: 0.26 },
    sideL:  { way: 'side', to: -1, stride: 1.50, n: 12, duty: 0.58, hip: 0.780, bob: 0.018, lean: 0.24, nod: -0.14, arm: 0.10, armC: 0.30, elbow: 0.85, wide: 0.26 }
  };

  function frac(v) { return v - Math.floor(v); }
  G.frac = frac;

  /* Smooth path through keyed points [u, a, b], with the slope given at each
     end so the foot lifts and lands without a jerk. */
  function along(keys, u, k, s0, s1) {
    var i = 0, n = keys.length;
    while (i < n - 2 && u > keys[i + 1][0]) i++;
    var a = keys[i], b = keys[i + 1], h = b[0] - a[0], t = (u - a[0]) / h;
    var ma = i === 0 ? s0 : (b[k] - keys[i - 1][k]) / (b[0] - keys[i - 1][0]);
    var mb = i === n - 2 ? s1 : (keys[i + 2][k] - a[k]) / (keys[i + 2][0] - a[0]);
    var t2 = t * t, t3 = t2 * t;
    return (2 * t3 - 3 * t2 + 1) * a[k] + (t3 - 2 * t2 + t) * h * ma + (3 * t2 - 2 * t3) * b[k] + (t3 - t2) * h * mb;
  }

  /* Ankle position for a foot whose ball is at x with the heel raised by a. */
  function ankle(x, a) { return [x - HEEL * cos(a) + SOLE * sin(a), HEEL * sin(a) + SOLE * cos(a)]; }

  /* One leg of a forward or backward cycle at its own phase f.
     Returns the ankle, the ball of the foot, and whether it is down. */
  function step(g, f) {
    var S = g.stride * ground() * (g.way === 'back' ? -1 : 1), heel = g.heel || 0, last = g.front - g.duty * S, a, p;
    if (f < g.duty) {
      var u = f / g.duty, x = g.front - f * S;
      if (u < 0.22 && heel) {
        // heel first, toes still up
        a = heel * (1 - u / 0.22); p = ankle(x, 0);
        return { an: p, toe: [p[0] + HEEL * cos(a), p[1] + HEEL * sin(a)], down: true };
      }
      a = u > 0.5 ? g.lift * Math.pow((u - 0.5) / 0.5, 1.6) : 0;
      return { an: ankle(x, a), toe: [x, 0], down: true };
    }
    var w = (f - g.duty) / (1 - g.duty), off = ankle(last, g.lift), on = ankle(g.front, 0), slope = -S * (1 - g.duty);
    var keys = [[0, off[0], off[1]]].concat(g.swing, [[1, on[0], on[1]]]);
    p = [along(keys, w, 1, slope, slope), along(keys, w, 2, 0.5, -0.4)];
    // toes trail behind the shin, then come up to land
    a = w < 0.45 ? g.lift + (0.9 - g.lift * 0.4) * sin(w / 0.45 * PI) * 0.5 : g.lift * (1 - (w - 0.45) / 0.55) - heel * (w - 0.45) / 0.55;
    return { an: p, toe: [p[0] + HEEL * cos(a), p[1] - HEEL * sin(a)], down: false };
  }

  /* Side-steps: the leading foot reaches out, the other closes up to it.
     The feet never cross. */
  function sideStep(g, f, foot) {
    var S = g.stride * ground(), lead = foot === g.to, land = (lead ? 0.50 : -0.02), y, z = 0, down = f < g.duty;
    if (down) y = land - f * S;
    else { var w = (f - g.duty) / (1 - g.duty), e = w * w * (3 - 2 * w); y = land - g.duty * S + g.duty * S * e; z = 0.10 * sin(w * PI); }
    return { y: y * g.to, z: z, down: down };
  }

  /* Knee for a hip and ankle: bends forwards, never over-stretches. */
  function knee(h, a) {
    var d = [a[0] - h[0], a[1] - h[1], a[2] - h[2]], L = Math.sqrt(d[0] * d[0] + d[1] * d[1] + d[2] * d[2]), most = THIGH + SHIN - 0.004;
    if (L > most) { var k = most / L; a[0] = h[0] + d[0] * k; a[1] = h[1] + d[1] * k; a[2] = h[2] + d[2] * k; d = [d[0] * k, d[1] * k, d[2] * k]; L = most; }
    var out = Math.sqrt(Math.max(0, THIGH * THIGH - L * L / 4)), dot = d[0] / L;
    var f = [1 - dot * d[0] / L, -dot * d[1] / L, -dot * d[2] / L], fl = Math.sqrt(f[0] * f[0] + f[1] * f[1] + f[2] * f[2]) || 1;
    return [h[0] + d[0] / 2 + f[0] / fl * out, h[1] + d[1] / 2 + f[1] / fl * out, h[2] + d[2] / 2 + f[2] / fl * out];
  }

  function arm(s, a, e, wide) {
    var el = [s[0] + sin(a) * 0.28, s[1] + wide * 0.5, s[2] - cos(a) * 0.28], b = a + e;
    return [el, [el[0] + sin(b) * 0.27, el[1] + wide * 0.5, el[2] - cos(b) * 0.27]];
  }

  /* The whole body for one gait at one phase. */
  G.pose = function (name, phase) {
    var g = G.DEFS[name], b = {}, s = cos(TAU * (phase - 0.03)), side = g.way === 'side', tw = (g.twist || 0) * s, lean = g.lean;
    // lowest just after landing, highest in the air; a walk is the reverse
    var hip = g.hip - g.bob * cos(2 * TAU * (phase - g.duty * 0.42)), back = g.way === 'back' ? -1 : 1;
    b.pelvis = [0, 0, hip];
    b.chest = [sin(lean) * 0.5, 0, hip + cos(lean) * 0.5];
    b.head = [b.chest[0] + sin(lean + (g.nod || 0)) * 0.34, 0, b.chest[2] + cos(lean + (g.nod || 0)) * 0.34];
    b.shL = [b.chest[0] - tw * 0.10, -0.23, b.chest[2]]; b.shR = [b.chest[0] + tw * 0.10, 0.23, b.chest[2]];
    b.hipL = [tw * 0.05 * back, -0.11, hip]; b.hipR = [-tw * 0.05 * back, 0.11, hip];
    ['L', 'R'].forEach(function (c) {
      var f = frac(phase + (c === 'R' ? 0.5 : 0)), sgn = c === 'R' ? 1 : -1, a, q;
      if (side) {
        q = sideStep(g, f, sgn);
        a = [-0.06, q.y, q.z + SOLE]; b['toe' + c] = [a[0] + HEEL, q.y + sgn * 0.02, q.z];
      } else {
        q = step(g, f);
        a = [q.an[0], sgn * 0.09, q.an[1]]; b['toe' + c] = [q.toe[0], sgn * 0.10, q.toe[1]];
      }
      var h = b['hip' + c], was = a.slice();
      b['knee' + c] = knee(h, a); b['foot' + c] = a;
      if (!q.down) for (var i = 0; i < 3; i++) b['toe' + c][i] += a[i] - was[i];
      // arms swing against the leg on their own side
      var sw = -s * sgn * -1 * back, r = arm(b['sh' + c], g.armC + g.arm * sw, g.elbow + 0.25 * sw * g.arm, sgn * g.wide);
      b['el' + c] = r[0]; b['ha' + c] = r[1];
    });
    // lean into a turn about the feet, so they stay where they are
    if (g.roll) { var t = Math.tan(g.roll); for (var k in b) b[k][1] += b[k][2] * t; }
    return b;
  };

  /* Feet on the ground at this phase, as [foot, forward, side]. */
  G.grounded = function (name, phase) {
    var g = G.DEFS[name], out = [];
    ['L', 'R'].forEach(function (c) {
      var f = frac(phase + (c === 'R' ? 0.5 : 0) + 1e-9), sgn = c === 'R' ? 1 : -1;
      if (f >= g.duty) return;
      if (g.way === 'side') out.push([c, 0, sideStep(g, f, sgn).y]);
      else out.push([c, g.front - f * g.stride * ground() * (g.way === 'back' ? -1 : 1), sgn * 0.1]);
    });
    return out;
  };

  /* Change gait without the feet jumping: find the phase in the new cycle
     that puts the planted foot in the same place, or the same part of the
     flight if both are off the ground. */
  G.match = function (from, to, phase) {
    var a = G.DEFS[from], b = G.DEFS[to];
    if (!a || !b || from === to) return phase;
    if (a.way !== b.way || a.way === 'side') return phase;
    var L = frac(phase), R = frac(phase + 0.5), lf = L < a.duty, rf = R < a.duty, k = ground() * (a.way === 'back' ? -1 : 1), left, f;
    if (lf || rf) {
      left = lf && (!rf || L < R); f = left ? L : R;
      var x = a.front - f * a.stride * k, g = (b.front - x) / (b.stride * k);
      f = Math.max(0, Math.min(b.duty * 0.98, g));
    } else {
      left = L > R; f = left ? L : R;
      var part = (1 - f) / Math.max(0.01, 0.5 - a.duty);
      f = 1 - part * Math.max(0, 0.5 - b.duty);
    }
    return frac(f + (left ? 0 : 0.5));
  };
})(typeof window !== 'undefined' ? window : globalThis);
