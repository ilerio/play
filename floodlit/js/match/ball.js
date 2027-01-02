/* Pitch dimensions (metres) and ball physics.
   World axes: x runs along the pitch, y across it, z is height. */
(function (root) {
  'use strict';
  var FL = root.FL = root.FL || {};

  FL.Pitch = {
    HL: 52.5, HW: 34,
    GOAL_HW: 3.66, GOAL_H: 2.44, NET_D: 2.1,
    BOX_D: 16.5, BOX_HW: 20.16, SIX_D: 5.5, SIX_HW: 9.16,
    SPOT: 11, CIRCLE: 9.15
  };

  var G = 9.81;
  var DRAG = 0.011;          // air drag per metre
  var BOUNCE = 0.56;         // vertical speed kept in a bounce
  var BOUNCE_GRIP = 0.86;    // horizontal speed kept in a bounce
  var ROLL_A = 2.0;          // constant rolling deceleration
  var ROLL_B = 0.30;         // speed-dependent rolling deceleration

  var Ball = FL.Ball = {};
  Ball.G = G;

  Ball.create = function () {
    return {
      x: 0, y: 0, z: 0, vx: 0, vy: 0, vz: 0,
      side: 0,               // side spin: curls the ball left or right
      top: 0,                // top spin: positive dips, negative floats
      px: 0, py: 0, pz: 0,   // previous step, for smooth drawing
      roll: 0
    };
  };

  Ball.copy = function (a, b) {
    b.x = a.x; b.y = a.y; b.z = a.z;
    b.vx = a.vx; b.vy = a.vy; b.vz = a.vz;
    b.side = a.side; b.top = a.top;
    return b;
  };

  /* A moment of free flight: gravity, drag, and the pull of the spin. */
  function fly(b, dt) {
    var vh = Math.sqrt(b.vx * b.vx + b.vy * b.vy), sp = Math.sqrt(vh * vh + b.vz * b.vz);
    var ax = -DRAG * sp * b.vx - b.side * b.vy;
    var ay = -DRAG * sp * b.vy + b.side * b.vx;
    var az = -G - DRAG * sp * b.vz - b.top * vh;
    b.vx += ax * dt; b.vy += ay * dt; b.vz += az * dt;
    b.x += b.vx * dt; b.y += b.vy * dt; b.z += b.vz * dt;
    var air = 1 - 0.55 * dt;
    b.side *= air; b.top *= air;
  }

  /* Advance the ball by dt. Returns the impact speed if it bounced, else 0. */
  Ball.step = function (b, dt) {
    var hit = 0, vh = Math.sqrt(b.vx * b.vx + b.vy * b.vy);
    // in the air, or coming down on to the grass: one that had got to within a hair of it used to lie down dead
    if (b.z > 0 || b.vz) {
      fly(b, dt);
      if (b.z <= 0 && b.vz < 0) {
        b.z = 0;
        hit = -b.vz;
        if (hit > 1.1) {
          b.vz = hit * BOUNCE;
          var grip = BOUNCE_GRIP + FL.clamp(b.top, -0.3, 0.3) * 0.35;
          b.vx *= grip; b.vy *= grip;
          b.side *= 0.55; b.top *= 0.3;
        } else {
          b.vz = 0;
        }
      }
    } else {
      b.z = 0; b.vz = 0;
      if (vh > 0) {
        var nv = Math.max(0, vh - (ROLL_A + ROLL_B * vh) * dt), k = nv / vh;
        var curl = b.side * 0.35 * dt, ox = b.vx;
        b.vx = (b.vx - b.vy * curl) * k;
        b.vy = (b.vy + ox * curl) * k;
        b.side *= 1 - 2.5 * dt; b.top = 0;
      }
      b.x += b.vx * dt; b.y += b.vy * dt;
    }
    return hit;
  };

  /* Speed needed along the ground to cover dist and still be moving at arrive. */
  Ball.rollSpeed = function (dist, arrive) {
    var v = arrive, step = 0.5;
    for (var d = 0; d < dist; d += step) v += (ROLL_A + ROLL_B * v) / v * step;
    return v;
  };

  /* Time for a ground pass struck at v0 to cover dist. */
  Ball.rollTime = function (dist, v0) {
    var v = v0, t = 0, d = 0, dt = 1 / 30;
    while (d < dist && v > 0.6 && t < 5) { d += v * dt; v -= (ROLL_A + ROLL_B * v) * dt; t += dt; }
    return t;
  };

  /* Velocity that takes the ball from its position to (tx,ty,tz) in time T,
     allowing for drag. */
  var tmp = Ball.create();
  Ball.solve = function (b, tx, ty, tz, T) {
    var v = {
      vx: (tx - b.x) / T, vy: (ty - b.y) / T,
      vz: (tz - b.z + 0.5 * G * T * T) / T
    };
    var steps = Math.max(1, Math.round(T * 60)), dt = T / steps;
    for (var it = 0; it < 4; it++) {
      tmp.x = b.x; tmp.y = b.y; tmp.z = Math.max(b.z, 0.01);
      tmp.vx = v.vx; tmp.vy = v.vy; tmp.vz = v.vz;
      for (var i = 0; i < steps; i++) {
        var sp = Math.sqrt(tmp.vx * tmp.vx + tmp.vy * tmp.vy + tmp.vz * tmp.vz);
        tmp.vx -= DRAG * sp * tmp.vx * dt; tmp.vy -= DRAG * sp * tmp.vy * dt;
        tmp.vz -= (G + DRAG * sp * tmp.vz) * dt;
        tmp.x += tmp.vx * dt; tmp.y += tmp.vy * dt; tmp.z += tmp.vz * dt;
      }
      v.vx += (tx - tmp.x) / T; v.vy += (ty - tmp.y) / T; v.vz += (tz - tmp.z) / T;
    }
    return v;
  };

  /* The same for a spinning ball: the launch that still arrives at the spot. */
  Ball.solveSpin = function (b, tx, ty, tz, T, side, top) {
    var v = Ball.solve(b, tx, ty, tz, T), steps = Math.max(1, Math.round(T * 60)), dt = T / steps;
    if (!side && !top) return v;
    for (var it = 0; it < 5; it++) {
      tmp.x = b.x; tmp.y = b.y; tmp.z = Math.max(b.z, 0.01);
      tmp.vx = v.vx; tmp.vy = v.vy; tmp.vz = v.vz; tmp.side = side; tmp.top = top || 0;
      for (var i = 0; i < steps; i++) fly(tmp, dt);
      v.vx += (tx - tmp.x) / T; v.vy += (ty - tmp.y) / T; v.vz += (tz - tmp.z) / T;
    }
    return v;
  };

  /* Where a kick would go, as points dt apart, for drawing it beforehand. */
  Ball.trace = function (b, v, side, top, T) {
    var out = [];
    Ball.copy(b, sim);
    sim.vx = v.vx; sim.vy = v.vy; sim.vz = v.vz; sim.side = side || 0; sim.top = top || 0;
    if (sim.vz > 0.4 && sim.z < 0.02) sim.z = 0.02;
    for (var t = 0; t < T; t += 1 / 60) { Ball.step(sim, 1 / 60); out.push({ x: sim.x, y: sim.y, z: sim.z }); }
    return out;
  };

  /* Predicted path: PATH_N samples, PATH_DT apart. */
  Ball.PATH_DT = 1 / 20;
  Ball.PATH_N = 64;
  var sim = Ball.create();
  Ball.predict = function (b, path) {
    Ball.copy(b, sim);
    path.landT = -1;
    path.air = b.z > 0.3 || b.vz > 1.5;
    for (var i = 0; i < Ball.PATH_N; i++) {
      var q = path[i] || (path[i] = { x: 0, y: 0, z: 0, v: 0 });
      q.x = sim.x; q.y = sim.y; q.z = sim.z;
      q.v = Math.sqrt(sim.vx * sim.vx + sim.vy * sim.vy);
      for (var k = 0; k < 2; k++) {
        var h = Ball.step(sim, Ball.PATH_DT / 2);
        if (h > 0 && path.landT < 0 && path.air) {
          path.landT = i * Ball.PATH_DT; path.landX = sim.x; path.landY = sim.y;
        }
      }
    }
    return path;
  };
})(typeof window !== 'undefined' ? window : globalThis);
