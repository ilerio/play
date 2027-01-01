/* Goalkeepers: positioning, coming off the line, diving, catching,
   parrying, distribution, and the odd mistake. */
(function (root) {
  'use strict';
  var FL = root.FL = root.FL || {};
  var K = FL.Keeper = {}, P = FL.Player, A = FL.Actions, F = FL.Pitch;
  var clamp = FL.clamp, len = FL.len, dist = FL.dist;

  function inBox(m, p, x, y) {
    var d = m.teams[p.team].dir;
    return -x * d > F.HL - F.BOX_D && Math.abs(y) < F.BOX_HW;
  }
  K.inBox = inBox;

  K.CAT = 0.65;         // of the time anybody else needs to see a shot, for a Cat
  K.COLD = 0.1;         // seconds longer to read somebody Ice Cold who is through, or a Dead Ball man's free kick
  K.HANDS = 0.4;        // added to the chance that Safe Hands holds one he has got to
  K.SET = 0.4;          // of the time a good keeper needs to see any other shot, for a header

  K.update = function (m, p) {
    if (m.holder === p) return hold(m, p);
    if (p.st !== 'move') { P.stop(p); return; }
    var T = m.teams[p.team], b = m.ball, gx = -T.dir * F.HL, lv = FL.AI.LEVEL[T.level];
    var bd = dist(b.x, b.y, p.x, p.y);

    // a ball rolling at his feet inside the box gets picked up
    if (m.carrier === p) { if (inBox(m, p, b.x, b.y)) { take(m, p); return; } return FL.AI.carrier(m, p); }

    /* A penalty: stay on the line, then pick a side and go. */
    if (m.restart && m.restart.type === 'penalty' && m.restart.team !== p.team) { P.goTo(m, p, gx + 0.3 * T.dir, 0, false); return; }
    if (m.pen === m.kickId && m.kickT < 0.6 && m.kind === 'shot') {
      if (m.kickT < 0.05 + 0.05 * (1 - p.n.keeping)) { P.stop(p); return; }
      var way = FL.sign(b.vy), read = 0.38 + 0.24 * p.n.positioning - lv.gk;
      if (!m.rng.chance(read)) way = -way;
      if (m.guess) way = m.guess;        // a person has picked the side for him
      dive(m, p, 0.12 * T.dir, way, 3.0 + 1.7 * p.n.keeping, m.rng.range(0.4, 1.7));
      return;
    }

    /* 1. A shot is on its way. */
    var th = m.threat;
    if (th && th.team === p.team && !m.carrier && m.kicker !== p) {
      if (p.seenKick !== m.kickId) {
        p.seenKick = m.kickId;
        // he has watched the cross all the way, so he is set for a header
        p.react = (0.32 - 0.12 * p.n.keeping) * (m.kicker && m.kicker.st === 'header' ? K.SET : 1) + lv.gk + m.rng.range(-0.03, 0.05);
        // sometimes he leans the wrong way or is unsighted
        if (m.rng.chance(0.07 * (1.3 - p.n.keeping))) p.react += 0.18;
        if (p.is.cat) p.react *= K.CAT;
        if (m.cool) p.react += K.COLD;
      }
      if (m.kickT < p.react) { P.stop(p); return; }
      return meetShot(m, p, th);
    }

    /* 2. A loose ball or cross he can reach first. Not one that has gone out
       of play, or will have by the time he gets there: he stays at home. */
    if (!m.carrier && !m.restart && m.phase === 'play' && m.passFrom !== p) {
      var mineT = p.eta, opp = m.bestEta[1 - p.team], own = m.bestEtaOut[p.team];
      var close = dist(p.ix, p.iy, gx, 0) < 17 && inBox(m, p, p.ix, p.iy) && p.ix * T.dir > -F.HL;
      var backpass = m.passTo === p;
      if (mineT < 3 && (backpass || (close && mineT < opp - (b.z > 1 ? 0.28 : 0.12) && mineT < own + 0.35))) {
        P.goTo(m, p, p.ix, p.iy, true);
        p.ax = T.dir; p.ay = 0;
        return;
      }
    }

    /* 3. An attacker is through: close him down and smother. */
    var c = m.carrier, gd = dist(b.x, b.y, gx, 0);
    if (c && c.team !== p.team && gd < 19) {
      var help = 0, mates = T.players;
      for (var i = 0; i < mates.length; i++) {
        var q = mates[i];
        if (q === p || q.st !== 'move') continue;
        if (dist(q.x, q.y, gx, 0) < gd - 0.5 && dist(q.x, q.y, b.x, b.y) < 7) help++;
      }
      var gap = dist(b.x, b.y, c.x, c.y);
      if (bd < 1.7 && inBox(m, p, b.x, b.y) && p.actT <= 0 && (gap > 0.6 || m.rng.chance(0.06))) { smother(m, p); return; }
      if (!help && (gd < 15 || gap > 1.1)) {
        // meet him part-way, staying on the line between ball and goal
        var step = clamp(gd * 0.55, 1.2, 8.5), ux = (b.x - gx) / gd, uy = b.y / gd;
        P.goTo(m, p, gx + ux * step, uy * step, true);
        return;
      }
    }

    /* 4. Otherwise narrow the angle. */
    var off = clamp(gd * 0.105, 0.7, 5.2);
    if (gd < 22) off = clamp(gd * 0.16, 0.8, 2.6);
    var sx = (b.x - gx) / (gd || 1), sy = b.y / (gd || 1), judge = (1 - p.n.positioning) * 0.5;
    var tx = gx + sx * off, ty = clamp(sy * off * 1.05 + judge * Math.sin(m.time * 0.7 + p.id), -3.2, 3.2);
    if (m.restart && m.restart.type === 'freekick' && m.restart.team !== p.team && gd < 34) { tx = gx + 0.8 * T.dir; ty = -FL.sign(b.y || 1) * 1.1; }
    if ((tx - gx) * T.dir < 0.45) tx = gx + 0.45 * T.dir;
    // set, he stays set until he is properly out of position
    var gap = dist(p.x, p.y, tx, ty);
    if (gap < (p.idle ? 0.25 : 0.15)) { P.stop(p); p.idle = true; return; }
    p.idle = false;
    P.goTo(m, p, tx, ty, gap > 5, 0.85);
  };

  /* Work out where the ball can be met, then step or dive to it. */
  function meetShot(m, p, th) {
    var path = m.path, now = m.pathAge, best = null, bs = 1e9;
    for (var i = 0; i < FL.Ball.PATH_N; i++) {
      var t = i * FL.Ball.PATH_DT - now;
      if (t < 0.02) continue;
      if (t > th.t - now + 0.03) break;
      var q = path[i], need = Math.max(0, dist(q.x, q.y, p.x, p.y) - 0.5) / t + (q.z > 2.3 ? 3 : 0);
      if (need < bs) { bs = need; best = { x: q.x, y: q.y, z: q.z, t: t }; }
    }
    if (!best) best = { x: -m.teams[p.team].dir * F.HL, y: th.y, z: th.z, t: Math.max(0.05, th.t - now) };
    var dx = best.x - p.x, dy = best.y - p.y, d = len(dx, dy);
    if (d < 0.5 && best.z < 1.9) { P.stop(p); return; }
    var stepSpeed = 3.8 + 1.0 * p.n.pace;
    if (d - 0.45 < best.t * stepSpeed * 0.8 && best.t > 0.22) { P.goTo(m, p, best.x, best.y, false); return; }
    var maxV = 3.0 + 2.1 * p.n.keeping;
    // shuffle across first and leave the dive until the ball is nearly there,
    // otherwise he is back on the grass when it goes past
    if (best.t > 0.36) { P.goTo(m, p, best.x, best.y, false, 0.7); P.faceTo(p, m.ball.x, m.ball.y); return; }
    dive(m, p, dx, dy, clamp((d - 0.7) / Math.max(0.1, best.t), 1.2, maxV), best.z);
  }

  function dive(m, p, dx, dy, v, z) {
    var l = len(dx, dy) || 1;
    P.set(p, 'dive');
    p.dive = { dx: dx / l, dy: dy / l, vx: dx / l * v, vy: dy / l * v, T: 0.42, h: clamp((z - 0.6) * 0.55, 0.05, 0.85) };
    p.actT = 1.1;
    P.faceTo(p, m.ball.x, m.ball.y);
    m.emit('dive', { p: p });
  }

  function smother(m, p) {
    var b = m.ball;
    dive(m, p, b.x + b.vx * 0.12 - p.x, b.y + b.vy * 0.12 - p.y, 5.2, 0.2);
    p.dive.low = true;
  }

  /* Take a clean hold of the ball. */
  function take(m, p) {
    var b = m.ball;
    b.vx = b.vy = b.vz = 0; b.side = b.top = 0;
    m.gain(p);
    m.carrier = null; m.holder = p; p.hands = true; p.holdT = 0;
    p.wait = m.rng.range(0.9, 1.7);
    if (p.st === 'move') P.set(p, 'grab');
    m.pathDirty = true;
    m.emit('catch', { p: p });
  }
  K.take = take;

  function credit(m, p) {
    if (m.shot && m.shot.p.team !== p.team && !m.shot.counted) {
      m.shot.counted = true;
      m.stats[m.shot.p.team].onTarget++;
      m.stats[p.team].saves++;
    }
  }

  /* Ball against keeper. Called after every ball step. */
  K.contact = function (m, p) {
    var b = m.ball;
    if (m.holder || p.st === 'fall' || p.st === 'getup' || p.touchCd > 0 || m.noTouch === p) return false;
    if (!inBox(m, p, b.x, b.y)) return false;
    if (m.carrier && m.carrier.team === p.team && m.carrier !== p) return false;
    var hx = 0, hy = 0, reach = 0.62, top = 2.45, stretch = 0;
    if (p.st === 'dive') {
      var g = clamp(p.stT / 0.18, 0.2, 1);
      hx = p.dive.dx * 1.05 * g; hy = p.dive.dy * 1.05 * g; reach = 0.5; top = p.z + 1.6;
      if (p.stT > 0.62) return false;
    }
    // closest approach of this step's ball movement to the body line
    var near = 9;
    for (var i = 0; i <= 3; i++) {
      var qx = FL.lerp(b.px, b.x, i / 3), qy = FL.lerp(b.py, b.y, i / 3), L2 = hx * hx + hy * hy;
      var u = L2 > 0 ? clamp(((qx - p.x) * hx + (qy - p.y) * hy) / L2, 0, 1) : 0;
      var d = dist(qx, qy, p.x + hx * u, p.y + hy * u);
      if (d < near) { near = d; stretch = u; }
    }
    if (near > reach || b.z > top) return false;

    var c = m.carrier, r = m.rng, k = p.n.keeping, sp = Math.sqrt(b.vx * b.vx + b.vy * b.vy + b.vz * b.vz);
    if (c && c.team !== p.team) {
      if (p.st !== 'dive' && dist(c.x, c.y, b.x, b.y) < 0.75) return false;
      p.touchCd = 0.5;
      if (r.chance(0.55 + 0.3 * k)) { credit(m, p); take(m, p); return true; }
      A.loose(m, p, b.vx * 0.3 + r.gauss() * 3, b.vy * 0.3 + r.gauss() * 3, 1);
      return true;
    }
    if (m.kicker === p && m.kickT < 0.6) return false;

    var fast = Math.max(0, sp - 13), save = 0.95 - 0.014 * fast - 0.24 * stretch * stretch + 0.16 * (k - 0.5) - (b.z > 1.9 ? 0.08 : 0);
    // the longer he has seen it coming, the surer his hands
    if (m.kind === 'shot') save += clamp((m.kickT - 0.55) * 0.75, 0, 0.32);
    if (m.kind !== 'shot' && sp < 14) save = 0.985;
    if (!r.chance(clamp(save, 0.3, 0.99))) {
      // beaten: it squirms through him
      p.touchCd = 0.5;
      b.vx *= 0.78; b.vy = b.vy * 0.78 + r.gauss() * 1.2;
      m.pathDirty = true;
      m.emit('fumble', { p: p });
      return true;
    }
    credit(m, p);
    var hold = 1.18 - sp / 27 - 0.38 * stretch + 0.35 * (k - 0.5) + (p.is.hands ? K.HANDS : 0);
    if (sp < 10) hold = 0.985;
    if (r.chance(clamp(hold, 0.04, 0.99))) { take(m, p); return true; }
    // parry: push it wide of the goal rather than back into play when he can
    var out = m.teams[p.team].dir, side = Math.abs(b.y) > 0.3 ? FL.sign(b.y) : (r.chance(0.5) ? 1 : -1);
    var good = r.chance(0.55 + 0.35 * k);
    p.touchCd = 0.35;
    A.loose(m, p, good ? out * r.range(-7.5, 1.5) : out * r.range(3, 7), side * (good ? r.range(6, 10) : r.range(0, 4)), r.range(1, 3.6));
    m.emit('parry', { p: p });
    return true;
  };

  /* Ball in hands: wait for team-mates to spread, then give it out. */
  function hold(m, p) {
    var T = m.teams[p.team], b = m.ball, r = m.rng;
    p.holdT += FL.DT;
    P.stop(p);
    if (p.st === 'move') p.face += clamp(FL.angDiff(T.dir > 0 ? 0 : Math.PI, p.face), -0.12, 0.12);
    if (m.isHuman(p.team) && p.holdT < 6) return;
    if (p.holdT < p.wait || p.st !== 'move') return;
    K.distribute(m, p);
  }

  K.distribute = function (m, p) {
    var T = m.teams[p.team], r = m.rng, best = null, bs = 0.62;
    for (var i = 0; i < T.players.length; i++) {
      var q = T.players[i], d = dist(q.x, q.y, p.x, p.y);
      if (q === p || q.st !== 'move' || d < 8 || d > 34 || m.isOff(q)) continue;
      var open = clamp(A.nearestOpp(m, q) / 8, 0, 1), s = A.lane(m, p, q.x, q.y, 18) * 0.6 + open * 0.5 - d * 0.004 + r.range(0, 0.12);
      if (s > bs) { bs = s; best = q; }
    }
    if (best && r.chance(0.8)) return A.pass(m, p, best, 0, 0);
    // long: find the least crowded forward player
    var far = null, fs = -9;
    for (i = 0; i < T.players.length; i++) {
      q = T.players[i];
      if (q.gk || q.depth < 0.3 || m.isOff(q)) continue;
      s = clamp(A.nearestOpp(m, q) / 6, 0, 1) + q.n.heading * 0.5 + r.range(0, 0.5);
      if (s > fs) { fs = s; far = q; }
    }
    return A.lob(m, p, far, T.dir, 0, { err: 1.1 });
  };
})(typeof window !== 'undefined' ? window : globalThis);
