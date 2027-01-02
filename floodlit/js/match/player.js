/* Player bodies: attributes, movement, stamina and the timed states
   (tackle, slide, fall, header, overhead, dive) that take over from normal running. */
(function (root) {
  'use strict';
  var FL = root.FL = root.FL || {};
  var P = FL.Player = {};
  var clamp = FL.clamp;

  /* How long each state lasts, in seconds. */
  P.DUR = {
    tackle: 0.34, recover: 0.30, slide: 0.62, getup: 0.42, fall: 0.95, stumble: 0.35,
    header: 0.56, overhead: 1.08, dive: 0.80, grab: 0.45
  };

  // an overhead kick: when he leaves the ground, for how long, and how high where nothing else is
  // said (the ball's own height says, p.over.up). He is at the top of it as his boot meets the ball
  P.OVER = [0.15, 0.60, 0.52];

  // leaps of joy: when he leaves the ground, for how long, and how high
  P.JUMPS = { starjump: [0.20, 0.54, 0.6], backflip: [0.22, 0.66, 1.15] };

  P.create = function (def, team, index, slot) {
    var n = {}, is = {};
    (def.traits || []).forEach(function (k) { is[k] = true; });      // what he is known for, see data/traits.js
    FL.ATTRS.forEach(function (k) { n[k] = clamp((def.attrs[k] - 30) / 65, 0, 1); });
    return {
      def: def, team: team, index: index, id: team * 11 + index, n: n, is: is,
      gk: slot[0] === 'GK', pos: slot[0], depth: slot[1], flank: slot[2],
      x: 0, y: 0, z: 0, vx: 0, vy: 0, vz: 0, px: 0, py: 0, pz: 0,
      face: 0, wx: 0, wy: 0, sprint: false,
      st: 'move', stT: 0, kickT: 9, throwT: 9,
      energy: 1, fitness: def.fitness === undefined ? 1 : def.fitness,
      touchCd: 0, buf: null,
      // aim direction used for the first touch and for dribbling
      ax: 1, ay: 0,
      // AI working values
      tx: 0, ty: 0, lx: 0, ly: 0, tvx: 0, tvy: 0, cx: 0, cy: 0, cT: 0, spot: -1, job: 'shape', mark: null, had: null, run: null, thinkT: 0, plan: null, dodge: 0, actT: 0,
      dive: null, hands: false, tackled: false, knock: false, wise: 0, foot: 0, booked: !!def.booked, out: !!def.out
    };
  };

  P.name = function (p) { return p.def.last; };

  /* The man a person is controlling is this much quicker with the ball at
     his feet than anybody else would be. It is the same on every level, and
     nobody the computer plays ever gets it. His grip goes up with it, so
     that turning and stopping take no longer than they did. */
  P.YOURS = 1.10;
  function boost(m, p) { return m.carrier === p && m.ctrl[p.team] === p && m.isHuman(p.team) ? P.YOURS : 1; }

  P.BURN = 0.08;        // an Afterburner loses this much less of his speed when he chases his own ball
  P.ENGINE = 0.5;       // and an Engine tires this many times as fast as anybody else

  P.topSpeed = function (m, p, sprint) {
    var fresh = 0.88 + 0.12 * p.fitness, v;
    if (sprint && p.energy > 0.02) v = 8.0 + 2.1 * p.n.pace;
    else v = 6.1 + 1.1 * p.n.pace;
    if (m.carrier === p) v *= sprint ? 0.89 + 0.08 * p.n.dribbling + (p.is.burn ? P.BURN : 0) : 0.95;
    return v * fresh * boost(m, p);
  };

  P.set = function (p, st) { if (p.st === 'celebrate') p.z = 0; if (st === 'celebrate') p.show = null; p.st = st; p.stT = 0; };

  P.free = function (p) { return p.st === 'move'; };

  /* Ask to run in a direction. (dx,dy) need not be unit length. */
  P.go = function (m, p, dx, dy, sprint, scale) {
    var l = FL.len(dx, dy);
    if (l < 0.001) { p.wx = 0; p.wy = 0; p.sprint = false; return; }
    p.sprint = !!sprint;
    var v = P.topSpeed(m, p, p.sprint) * (scale === undefined ? 1 : scale);
    p.wx = dx / l * v; p.wy = dy / l * v;
  };

  /* Run to a point, easing off on arrival. */
  P.goTo = function (m, p, x, y, sprint, scale) {
    var dx = x - p.x, dy = y - p.y, l = FL.len(dx, dy);
    if (l < 0.15) { p.wx = 0; p.wy = 0; p.sprint = false; return l; }
    p.sprint = !!sprint && l > 1.5;
    // never faster than he can still pull up from
    var v = Math.min(P.topSpeed(m, p, p.sprint) * (scale || 1), l * 4.5, Math.sqrt(34 * l));
    p.wx = dx / l * v; p.wy = dy / l * v;
    return l;
  };

  P.stop = function (p) { p.wx = 0; p.wy = 0; p.sprint = false; };

  P.faceTo = function (p, x, y) {
    if (FL.dist(p.x, p.y, x, y) > 0.05) p.face = Math.atan2(y - p.y, x - p.x);
  };

  function turnTowards(p, ang, rate) {
    var d = FL.angDiff(ang, p.face);
    p.face += clamp(d, -rate, rate);
    if (p.face > Math.PI) p.face -= FL.TAU; else if (p.face < -Math.PI) p.face += FL.TAU;
  }

  function slowDown(p, rate, dt) {
    var v = FL.len(p.vx, p.vy);
    if (v < 0.001) { p.vx = p.vy = 0; return; }
    var k = Math.max(0, v - rate * dt) / v;
    p.vx *= k; p.vy *= k;
  }

  /* Legs, in metres a second squared. The first steps are quick and the last
     of the speed comes slowly; braking and turning have limits of their own.
     Velocity bends round towards the wish instead of jumping to it, which is
     what lets the body and the feet follow it honestly. */
  var RUN = { push: 25, ease: 7.5, turn: 27 }, SPRINT = { push: 22, ease: 4.6, turn: 23 }, BRAKE = 25;

  function steer(p, wx, wy, dt, quick) {
    var v = FL.len(p.vx, p.vy), w = FL.len(wx, wy), k = p.sprint ? SPRINT : RUN, legs = (0.85 + 0.3 * p.n.pace) * quick;
    var tx, ty;
    if (v > 0.25) { tx = p.vx / v; ty = p.vy / v; } else if (w > 0.001) { tx = wx / w; ty = wy / w; } else { p.vx = p.vy = 0; return; }
    var on = wx * tx + wy * ty - v, side = wy * tx - wx * ty;
    var push = on > 0 ? clamp(k.ease * (w * 1.06 - v), 3, k.push) : BRAKE, cut = k.turn * legs * dt;
    // braking and turning share the same grip, so nobody does both flat out
    var use = Math.sqrt(Math.pow(on / (push * legs * dt), 2) + Math.pow(side / cut, 2));
    if (use > 1) { on /= use; side /= use; }
    p.vx += tx * on - ty * side; p.vy += ty * on + tx * side;
  }

  /* How high he is, so long after he went up for a header. */
  P.rise = function (p, t) { var u = t / P.DUR.header; return u < 1 ? (0.36 + 0.28 * p.n.heading) * 4 * u * (1 - u) : 0; };

  P.update = function (m, p, dt) {
    p.px = p.x; p.py = p.y; p.pz = p.z;
    if (p.out) return;
    p.stT += dt; p.kickT += dt; p.throwT += dt;
    if (p.touchCd > 0) p.touchCd -= dt;
    if (p.actT > 0) p.actT -= dt;
    if (p.buf) { p.buf.t -= dt; if (p.buf.t <= 0) p.buf = null; }

    var speed = FL.len(p.vx, p.vy);
    switch (p.st) {
      case 'move': case 'recover': case 'stumble': case 'grab': case 'wrong': {
        var slow = p.st === 'move' ? 1 : p.st === 'recover' ? 0.35 : p.st === 'stumble' ? 0.4 : p.st === 'wrong' ? 0 : 0.1;
        steer(p, p.wx * slow, p.wy * slow, dt, boost(m, p));
        speed = FL.len(p.vx, p.vy);
        if (p.st === 'move') {
          var want = FL.len(p.wx, p.wy);
          if (p.kickT < 0.16) { /* keep facing the way the ball was kicked */ }
          // the ball is over his head: he looks where he is going to throw it, and where he has thrown it
          else if ((p.hands && !p.gk) || p.throwT < 0.35) { /* match/human.js turns him */ }
          else if (want > 0.8) turnTowards(p, Math.atan2(p.wy, p.wx), 14 * dt);
          else if (m.carrier !== p) turnTowards(p, Math.atan2(m.ball.y - p.y, m.ball.x - p.x), 9 * dt);
          // keepers and jockeying defenders keep their eyes on the ball
          if (p.gk && speed < 5 && m.carrier !== p) turnTowards(p, Math.atan2(m.ball.y - p.y, m.ball.x - p.x), 20 * dt);
        } else if (p.stT >= (p.st === 'wrong' ? p.foot : P.DUR[p.st])) P.set(p, 'move');
        break;
      }
      case 'tackle':
        slowDown(p, 12, dt);
        if (p.stT >= P.DUR.tackle) P.set(p, p.tackled ? 'move' : 'recover');
        break;
      case 'slide':
        slowDown(p, 9.5, dt);
        if (p.stT >= P.DUR.slide) P.set(p, 'getup');
        break;
      case 'getup':
        slowDown(p, 20, dt);
        if (p.stT >= P.DUR.getup) P.set(p, 'move');
        break;
      case 'fall':
        slowDown(p, 9, dt);
        if (p.stT >= P.DUR.fall) P.set(p, 'getup');
        break;
      case 'header':
        // a small jump; running momentum carries through it
        p.z = P.rise(p, p.stT);
        slowDown(p, 2, dt);
        if (p.stT >= P.DUR.header) P.set(p, 'move');
        break;
      case 'overhead': {
        // he turns his back on goal as he goes up, and comes down on it
        var o = P.OVER, w0 = (p.stT - o[0]) / o[1];
        if (p.over && p.stT < 0.3) turnTowards(p, p.over.face, 14 * dt);
        // and throws himself under where the ball is going to be, to be there when it is: his boot
        // goes up over him, and that is where it has to meet it
        if (p.over && p.over.at && p.stT < FL.Actions.OVER_IN) {
          var left = Math.max(0.04, FL.Actions.OVER_IN - p.stT), ex = (p.over.at.x - p.x) / left - p.vx, ey = (p.over.at.y - p.y) / left - p.vy, el = Math.sqrt(ex * ex + ey * ey), most = 40 * dt;
          if (el > most) { ex *= most / el; ey *= most / el; }
          p.vx += ex; p.vy += ey;
        } else slowDown(p, w0 < 1 ? 2.5 : 14, dt);
        p.z = w0 > 0 && w0 < 1 ? ((p.over && p.over.up) || o[2]) * 4 * w0 * (1 - w0) : 0;
        if (p.stT >= P.DUR.overhead) { p.z = 0; p.over = null; P.set(p, 'getup'); }
        break;
      }
      case 'dive': {
        var d = p.dive, w = p.stT / P.DUR.dive;
        if (p.stT < d.T) { p.vx = d.vx; p.vy = d.vy; } else slowDown(p, 14, dt);
        p.z = p.stT < 0.5 ? d.h * 4 * (p.stT / 0.5) * (1 - p.stT / 0.5) : 0;
        if (w >= 1) { p.z = 0; p.dive = null; P.set(p, m.holder === p ? 'move' : 'getup'); }
        break;
      }
      case 'celebrate': {
        var show = p.show, up;
        if (show) {
          show.t += dt;
          if (show.a === 'kneeslide') { slowDown(p, 3.1, dt); break; }
          up = P.JUMPS[show.a];
          if (up) { var ju = (show.t - up[0]) / up[1]; p.z = ju > 0 && ju < 1 ? up[2] * 4 * ju * (1 - ju) : 0; }
        }
        var dvx = p.wx - p.vx, dvy = p.wy - p.vy, dv = FL.len(dvx, dvy), acc = 14 * dt;
        if (dv > acc) { dvx *= acc / dv; dvy *= acc / dv; }
        p.vx += dvx; p.vy += dvy;
        if (FL.len(p.vx, p.vy) > 0.6) turnTowards(p, Math.atan2(p.vy, p.vx), 10 * dt);
        break;
      }
    }

    p.x += p.vx * dt; p.y += p.vy * dt;
    p.x = clamp(p.x, -FL.Pitch.HL - 4, FL.Pitch.HL + 4);
    p.y = clamp(p.y, -FL.Pitch.HW - 3, FL.Pitch.HW + 3);
    speed = FL.len(p.vx, p.vy);

    // Short-term energy pays for sprinting; fitness falls slowly all match.
    var sprinting = p.sprint && p.st === 'move' && speed > 6.8, cap = 0.45 + 0.55 * p.fitness;
    if (sprinting) p.energy = Math.max(0, p.energy - dt * (p.is.engine ? P.ENGINE : 1) / (5.0 + 5.5 * p.n.stamina));
    else p.energy = Math.min(cap, p.energy + dt * (speed < 3 ? 0.13 : 0.085) * (0.8 + 0.5 * p.n.stamina));
    if (p.energy > cap) p.energy = cap;
    if (m.phase === 'play') {
      p.fitness = Math.max(0.2, p.fitness - dt * (p.is.engine ? P.ENGINE : 1) / m.fullSeconds * (0.10 + (sprinting ? 0.9 : 0.12) * (1.25 - 0.85 * p.n.stamina)));
    }
  };

  /* Push overlapping players apart; the stronger one gives less ground. */
  function down(p) { return p.st === 'fall' || p.st === 'slide' || p.st === 'dive' || (p.st === 'overhead' && p.stT > P.OVER[0]) || p.out; }
  P.separate = function (m) {
    var a = m.players, R = 0.78;
    for (var i = 0; i < a.length; i++) {
      var p = a[i];
      if (down(p)) continue;
      for (var j = i + 1; j < a.length; j++) {
        var q = a[j];
        if (down(q)) continue;
        var dx = q.x - p.x, dy = q.y - p.y, d2 = dx * dx + dy * dy;
        if (d2 >= R * R || d2 < 1e-6) continue;
        var d = Math.sqrt(d2), over = (R - d) * 0.5, nx = dx / d, ny = dy / d;
        var sp = 0.5 + 0.35 * (q.n.strength - p.n.strength);
        p.x -= nx * over * sp; p.y -= ny * over * sp;
        q.x += nx * over * (1 - sp); q.y += ny * over * (1 - sp);
        // one caught on the wrong foot is no hindrance
        if (p.team !== q.team && (m.carrier === p || m.carrier === q) && p.st !== 'wrong' && q.st !== 'wrong') {
          var c = m.carrier, o = c === p ? q : p, k = 1 - 0.05 * clamp(0.6 + o.n.strength - c.n.strength, 0.1, 1.4);
          c.vx *= k; c.vy *= k;
        }
      }
    }
  };
})(typeof window !== 'undefined' ? window : globalThis);
