/* Everything a player can do to the ball: touches, passes, lobs, shots,
   headers, tackles and slides. The AI uses pass, lob and shoot; a person aims
   at a spot instead, which goes through plan and kick. */
(function (root) {
  'use strict';
  var FL = root.FL = root.FL || {};
  var A = FL.Actions = {}, P = FL.Player, Ball = FL.Ball, F = FL.Pitch;
  var clamp = FL.clamp, len = FL.len, dist = FL.dist;

  A.KICK_REACH = 1.15;

  A.nearestOpp = function (m, p, x, y) {
    var opp = m.teams[1 - p.team].players, best = 99;
    for (var i = 0; i < opp.length; i++) {
      var d = dist(opp[i].x, opp[i].y, x === undefined ? p.x : x, y === undefined ? p.y : y);
      if (d < best) best = d;
    }
    return best;
  };

  /* 0 when unmarked, up to 1 with an opponent on top of him. */
  A.pressure = function (m, p) { return clamp(1 - (A.nearestOpp(m, p) - 0.7) / 2.3, 0, 1); };

  function canKick(m, p) {
    var b = m.ball;
    return m.holder === p || (m.restart && m.restart.taker === p && m.restart.ready) || (dist(b.x, b.y, p.x, p.y) < A.KICK_REACH && b.z < 1.5);
  }
  A.canKick = canKick;

  /* Strike the ball. Every deliberate kick in the match passes through here. */
  A.strike = function (m, p, v, side, top, kind) {
    var b = m.ball;
    b.vx = v.vx; b.vy = v.vy; b.vz = v.vz;
    b.side = side || 0; b.top = top || 0;
    if (b.vz > 0.4 && b.z < 0.02) b.z = 0.02;
    m.carrier = null; m.holder = null; p.hands = false;
    m.kicker = p; m.lastTouch = p; m.kind = kind; m.kickId++; m.kickT = 0; m.nodded = p.st === 'header';
    m.passTo = null; m.passFrom = null;
    m.possTeam = p.team;
    p.touchCd = 0.38; p.buf = null;
    if (p.st !== 'header' && p.st !== 'overhead') { p.kickT = 0; p.face = Math.atan2(v.vy, v.vx); }
    m.pathDirty = true;
    m.emit('kick', { p: p, power: len(v.vx, v.vy), kind: kind, head: p.st === 'header' });
    m.played(p);
    if (m.restart) m.restartTaken(p);
  };

  /* What the traits in data/traits.js do to the ball. Each is a share of what
     it would be for anybody else, so under 1 is less of it.
       far     how many metres off a Long Shot King's shot is one of his
       long    how much he misses by, and pace, how hard he hits it
       ice     how much an Ice Cold man misses by, through on goal or from the
               spot, and nerve, how much his aim drifts there
       whip    how much a Whip's cross misses by, quick, how long it takes, and
               serve and room, how much better the man it is for gets up to it,
               and how much less those around him put him off
       thread  how much a Threader's ball into space misses by
       steal   added to a Ball Thief's chance in a tackle, and foul, how often
               he gets the man instead
       feet    how long Quick Feet leaves a man standing
       rise    what an Iron Head has over others going up for it, head, how
               much he misses by, nod, how hard he heads it, and climb, how
               much a man on top of him counts
       dead    how much a Dead Ball man misses by (his corners are met like a
               cross from play, and a keeper reads him late, see K.COLD), and
               bend, how much of a good shooter's bend he has */
  A.TRAIT = { far: 20, long: 0.72, pace: 1.03, ice: 0.55, nerve: 0.35, whip: 0.5, quick: 0.88, serve: 2.2, room: 0.5, thread: 0.3, steal: 0.16, foul: 0.45, feet: 1.45, rise: 0.22, head: 0.6, nod: 1.12, climb: 0.4, dead: 0.5, bend: 0.8 };

  /* Through on goal: nobody but the keeper between him and it. */
  A.through = function (m, p) {
    var l = m.teams[1 - p.team].players, gx = m.teams[p.team].dir * F.HL, d = dist(p.x, p.y, gx, 0), i, o;
    if (d > 24) return false;
    for (i = 1; i < l.length; i++) { o = l[i]; if (!o.out && o.st !== 'fall' && dist(o.x, o.y, gx, 0) < d - 0.3 && Math.abs((o.x - p.x) * -p.y - (o.y - p.y) * (gx - p.x)) / d < 2.2) return false; }
    return true;
  };
  /* How much a shot of his from d metres misses by, for what he is known for. */
  A.calm = function (m, p, d, spot) { return (p.is.long && d > A.TRAIT.far ? A.TRAIT.long : 1) * (p.is.ice && (spot || A.through(m, p)) ? A.TRAIT.ice : 1); };
  A.power = function (p, d) { return p.is.long && d > A.TRAIT.far ? A.TRAIT.pace : 1; };

  /* How clumsy this kick is: pressure, body shape and first-time strikes. */
  function awkward(m, p, dx, dy, shot) {
    var turn = Math.abs(FL.angDiff(Math.atan2(dy, dx), p.face));
    return 1 + 0.6 * A.pressure(m, p) + 0.35 * Math.max(0, turn - 0.9) + (m.carrier === p || m.restart || m.holder === p || (shot && p.is.first) ? 0 : 0.5);
  }

  /* ---------- Choosing who to pass to ---------- */

  /* Pick the team-mate the player most likely means when aiming (dx,dy).
     cone is how far off the aim (radians) somebody may be. */
  A.findTarget = function (m, p, dx, dy, ideal, min, max, cone) {
    var mates = m.teams[p.team].players, best = null, bs = 1e9, a = Math.atan2(dy, dx);
    for (var i = 0; i < mates.length; i++) {
      var q = mates[i];
      if (q === p || q.out || q.st === 'fall' || m.isOff(q)) continue;
      var qx = q.x + q.vx * 0.45, qy = q.y + q.vy * 0.45, d = dist(qx, qy, p.x, p.y);
      if (d < min || d > max) continue;
      var off = Math.abs(FL.angDiff(Math.atan2(qy - p.y, qx - p.x), a));
      if (off > (q.gk ? 0.4 : cone || 0.8)) continue;
      var s = off * 2.6 + Math.abs(d - ideal) / ideal * 0.42 + (q.gk ? 0.6 : 0) + (1 - A.lane(m, p, qx, qy, 19)) * 0.35;
      if (s < bs) { bs = s; best = q; }
    }
    // nobody close to the aim: rather a man well off it than no man at all
    if (!best && !cone) return A.findTarget(m, p, dx, dy, ideal, min, max, 1.25);
    return best;
  };

  /* Chance (0..1) that a ground ball from p reaches (x,y) uncut. */
  A.lane = function (m, p, x, y, speed) {
    var opp = m.teams[1 - p.team].players, dx = x - p.x, dy = y - p.y, d = len(dx, dy), safe = 1;
    if (d < 0.1) return 1;
    dx /= d; dy /= d;
    for (var i = 0; i < opp.length; i++) {
      var o = opp[i], rx = o.x + o.vx * 0.15 - p.x, ry = o.y + o.vy * 0.15 - p.y, s = rx * dx + ry * dy;
      if (s < 0.3) continue;
      if (s > d + 2.5) continue;
      var sc = Math.min(s, d), h = len(rx - dx * sc, ry - dy * sc);
      var reach = 0.75 + Math.max(0, sc / speed - 0.18) * 5.6, v = clamp((h - reach) / 1.8 + 0.5, 0.02, 1);
      if (v < safe) safe = v;
    }
    return safe;
  };

  /* A ball in behind: the best spot ahead of a runner that he reaches
     before any opponent. Returns { x, y, margin } or null. */
  A.throughSpot = function (m, p, q) {
    if (!q.run || m.isOff(q)) return null;
    var rx = q.run.x - q.x, ry = q.run.y - q.y, rl = len(rx, ry), opp = m.teams[1 - p.team].players, best = null;
    if (rl < 3) return null;
    rx /= rl; ry /= rl;
    var qs = P.topSpeed(m, q, true) * 0.93;
    for (var L = 5; L <= Math.min(18, rl + 5); L += 3) {
      var x = q.x + rx * L, y = q.y + ry * L, d = dist(x, y, p.x, p.y);
      if (Math.abs(x) > F.HL - 2.5 || Math.abs(y) > F.HW - 2 || d < 7 || d > 38) continue;
      var t = Math.max(Ball.rollTime(d, A.weighted(d, L / qs)), L / qs), soon = 9;
      for (var i = 0; i < 11; i++) {
        var o = opp[i], e = dist(o.x + o.vx * 0.3, o.y + o.vy * 0.3, x, y) / (P.topSpeed(m, o, true) * 0.95) + (o.gk ? 0.45 : 0.42);
        if (e < soon) soon = e;
      }
      var lane = A.lane(m, p, p.x + (x - p.x) * 0.8, p.y + (y - p.y) * 0.8, 19), s = Math.min(soon - t, 0.9) + (lane - 1) * 1.4;
      if (!best || s > best.margin) best = { x: x, y: y, margin: s, lane: lane };
    }
    return best;
  };

  /* ---------- Kicks ---------- */

  /* How hard to hit a ball along the ground to a man d metres away: firmly,
     so that it is still moving well when it gets to him. A man on the run
     (q) is led, and too hard a ball would beat him to the spot. */
  A.firm = function (d, q) {
    var k = q ? clamp(len(q.vx, q.vy) / 5 - 0.4, 0, 1) : 0;
    return Math.min(32, Ball.rollSpeed(d, clamp(14.4 + d * 0.13, 14.4, 17.6) * (1 - 0.17 * k)));
  };

  /* How hard to hit one into space. It should get there as the runner does
     and no sooner: a ball that waits for him is a ball anybody can have. */
  A.weighted = function (d, t) {
    for (var end = 13; end > 5.6; end -= 1.1) if (Ball.rollTime(d, Ball.rollSpeed(d, end)) >= t) break;
    return Math.min(30, Ball.rollSpeed(d, Math.max(end, 5.6)));
  };

  /* How long a man needs to a spot, carrying on the way he is running. */
  A.runTime = function (m, q, x, y) {
    return 0.1 + dist(q.x + q.vx * 0.2, q.y + q.vy * 0.2, x, y) / (P.topSpeed(m, q, true) * 0.94);
  };

  A.pass = function (m, p, target, dx, dy, opts) {
    opts = opts || {};
    if (!canKick(m, p)) return false;
    var b = m.ball, tx, ty, v0, d, T;
    if (opts.x !== undefined) {
      // played into space for a team-mate to run on to
      tx = opts.x; ty = opts.y; d = dist(tx, ty, b.x, b.y);
      v0 = target ? A.weighted(d, A.runTime(m, target, tx, ty)) : Ball.rollSpeed(d, 5.2);
    } else if (target) {
      // lead the runner: iterate because pass time depends on where he will be
      tx = target.x; ty = target.y; T = 0.5;
      for (var i = 0; i < 3; i++) {
        tx = target.x + target.vx * T * 0.85; ty = target.y + target.vy * T * 0.85;
        if (opts.through) { tx += opts.through * m.teams[p.team].dir; }
        d = Math.max(2, dist(tx, ty, b.x, b.y));
        v0 = A.firm(d, target);
        T = Ball.rollTime(d, v0);
      }
      tx = clamp(tx, -F.HL + 0.8, F.HL - 0.8); ty = clamp(ty, -F.HW + 0.8, F.HW - 0.8);
    } else {
      tx = p.x + dx * 14; ty = p.y + dy * 14; v0 = Ball.rollSpeed(12, 5);
    }
    var kx = tx - b.x, ky = ty - b.y, kl = len(kx, ky) || 1;
    kx /= kl; ky /= kl;
    var err = (0.014 + 0.062 * (1 - p.n.passing)) * awkward(m, p, kx, ky) * (opts.err || 1) * (p.is.thread && (opts.x !== undefined || opts.through) ? A.TRAIT.thread : 1);
    var a = Math.atan2(ky, kx) + m.rng.gauss() * err;
    v0 *= 1 + m.rng.gauss() * err * 0.8;
    var lift = m.restart && m.restart.type === 'throw' ? null : (v0 > 15 ? m.rng.range(0, 1.2) : 0);
    if (lift === null) {
      // a short throw to feet
      T = 0.35 + kl * 0.035;
      var th = Ball.solve(b, b.x + Math.cos(a) * kl, b.y + Math.sin(a) * kl, 0.25, T);
      A.strike(m, p, th, 0, 0, 'pass');
    } else {
      if (m.holder === p) b.z = 0.1;
      A.strike(m, p, { vx: Math.cos(a) * v0, vy: Math.sin(a) * v0, vz: lift }, 0, 0, 'pass');
    }
    m.passTo = target; m.passFrom = p;
    m.stats[p.team].passes++;
    return true;
  };

  /* A lofted ball. With no target it goes long in the aimed direction. */
  A.lob = function (m, p, target, dx, dy, opts) {
    opts = opts || {};
    if (!canKick(m, p)) return false;
    var dead = !!m.restart, b = m.ball, tx, ty, tz = opts.z === undefined ? 0.9 : opts.z, T, d;
    if (opts.x !== undefined) { tx = opts.x; ty = opts.y; d = dist(tx, ty, b.x, b.y); T = 0.72 + d * 0.030; }
    else if (target) {
      T = 1;
      for (var i = 0; i < 3; i++) {
        tx = target.x + target.vx * T * 0.8; ty = target.y + target.vy * T * 0.8;
        d = dist(tx, ty, b.x, b.y); T = 0.69 + d * 0.030;
      }
      if (opts.cross && A.cross(m, p, tx, ty, b)) { var fast = p.is.whip ? A.TRAIT.quick : 1, at = A.meet(m, target, tx, ty, b, fast); tx = at.x; ty = at.y; T = (0.69 + dist(tx, ty, b.x, b.y) * 0.030) * fast; } else opts.cross = false;
    } else { d = opts.range || 30; tx = b.x + dx * d; ty = b.y + dy * d; T = 0.8 + d * 0.034; }
    if (!opts.free) { tx = clamp(tx, -F.HL + 1, F.HL - 1); ty = clamp(ty, -F.HW + 1, F.HW - 1); }
    d = Math.max(3, dist(tx, ty, b.x, b.y));
    var err = d * (0.022 + 0.085 * (1 - p.n.passing)) * awkward(m, p, tx - b.x, ty - b.y) * (opts.err || 1) * (opts.cross ? A.MEET.err * (p.is.whip ? A.TRAIT.whip : 1) : 1);
    tx += m.rng.gauss() * err; ty += m.rng.gauss() * err;
    if (m.holder === p) b.z = Math.max(b.z, 0.5);
    A.strike(m, p, Ball.solve(b, tx, ty, tz, T), 0, -0.02, 'lob');
    if (opts.cross && !dead) m.cross = m.kickId;
    m.passTo = target; m.passFrom = p;
    m.stats[p.team].passes++;
    return true;
  };

  /* Shoot at (ty, tz) on the goal line. power is 0..1; over is overcharge. */
  A.shoot = function (m, p, ty, tz, power, over) {
    if (!canKick(m, p)) return false;
    var b = m.ball, gx = m.teams[p.team].dir * F.HL, d = Math.max(1.5, dist(gx, ty, b.x, b.y));
    var speed = (16.5 + 13.5 * power * (0.78 + 0.27 * p.n.shooting)) * A.power(p, d);
    var volley = b.z > 0.45, awk = (awkward(m, p, gx - b.x, ty - b.y, true) + (volley && !p.is.first ? 0.5 : 0)) * A.calm(m, p, d, false);
    var err = d * (0.024 + 0.085 * (1 - p.n.shooting)) * (0.62 + 0.75 * power + 2.2 * Math.max(0, power - 0.75)) * awk;
    ty += m.rng.gauss() * err;
    tz = Math.max(0.12, tz + Math.abs(m.rng.gauss()) * err * 0.42 - 0.1) + (over || 0) * (1.6 + d * 0.11);
    var T = d / (speed * (1 - 0.0052 * d)), dir = m.teams[p.team].dir, side = 0, on;
    if (!volley) { on = A.bendIn(p, dir, ty, d, T, power, A.curl(p, dir, ty, d, T, power, false)); ty = on.y; side = on.side; }
    A.strike(m, p, Ball.solveSpin(b, gx, ty, tz, T, side, 0), side, 0, 'shot');
    A.noteShot(m, p, Math.abs(side) * d * T > 8);
    return true;
  };

  /* bent: did you see it bend? Then the goal says so. */
  A.noteShot = function (m, p, bent) {
    m.stats[p.team].shots++; if (p.team === 0) m.shotBy = p.index;
    m.shot = { p: p, counted: false }; m.overBy = null; m.bentBy = bent ? p : null; m.cool = m.sweet = false;
  };

  /* Kick towards a direction hard, not at goal: a hoof or clearance. */
  A.clear = function (m, p, dx, dy) {
    return A.lob(m, p, null, dx, dy, { range: 34 + 8 * p.n.strength, free: true, err: 1.2 });
  };

  /* Where an aimed shot crosses the line: straight along the aim, drawn
     inside the posts when it is close enough to be meant. */
  A.aimAtGoal = function (m, p, dx, dy) {
    var dir = m.teams[p.team].dir, gx = dir * F.HL, run = Math.max(0.5, (gx - p.x) * dir), fwd = dx * dir;
    var a = Math.atan2(dy, dx), lo = Math.atan2(-F.GOAL_HW - p.y, gx - p.x), wide = FL.angDiff(Math.atan2(F.GOAL_HW - p.y, gx - p.x), lo);
    var out = Math.abs(FL.angDiff(a, lo + wide / 2)) - Math.abs(wide) / 2;
    if (out > 1.0) return null;
    var y = fwd > 0.12 ? p.y + dy / fwd * run : FL.sign(dy) * 9;
    return clamp(y, -3.05, 3.05);
  };

  /* ---------- Kicks aimed by a person ---------- */

  /* Who gets to a spot first, from the kicker's own side. */
  A.soonest = function (m, p, x, y, t) {
    var mates = m.teams[p.team].players, best = null, bs = 1e9;
    for (var i = 0; i < mates.length; i++) {
      var q = mates[i];
      if (q === p || q.gk || q.out || q.st === 'fall' || m.isOff(q)) continue;
      // carrying on the way he is running costs him nothing
      var gone = Math.min(t, 0.5), s = dist(q.x + q.vx * gone, q.y + q.vy * gone, x, y) / P.topSpeed(m, q, true) + (q === m.passTo ? -0.1 : 0);
      if (s < bs) { bs = s; best = q; }
    }
    return best;
  };

  /* Is a high ball to that spot one to be headed in? */
  A.cross = function (m, p, x, y, b) { return dist(x, y, m.teams[p.team].dir * F.HL, 0) < 17 && dist(x, y, b.x, b.y) > 10; };

  /* Where a cross for q should come down. Not where he would be if he ran on
     for ever, which is under the keeper: somewhere in front of goal that he
     can get to in time, sooner than whoever is marking him, and that the
     keeper has to come a long way for. (x, y) is where it was meant to go.
     Every spot on a grid is marked and the good ones are blended, so that the
     line drawn while aiming glides instead of jumping. fast: how long it takes
     to get there against anybody else's. */
  A.MEET = { near: 5.5, far: 14.5, wide: 9, late: 2.2, free: 0.9, keeper: 0.14, goal: 0.09, stray: 0.05, sharp: 9, err: 0.6, room: 0.6, rise: 0.25 };
  A.meet = function (m, q, x, y, b, fast) {
    var K = A.MEET, dir = m.teams[q.team].dir, opp = m.teams[1 - q.team].players, g = opp[0], v = P.topSpeed(m, q, true) * 0.94, w = 0, sx = 0, sy = 0, i, j, k;
    for (i = K.near; i <= K.far; i += 1.5) for (j = -K.wide; j <= K.wide; j += 1.5) {
      var px = dir * (F.HL - i), T = (0.66 + dist(px, j, b.x, b.y) * 0.028) * (fast || 1), his = 0.12 + dist(q.x + q.vx * 0.25, q.y + q.vy * 0.25, px, j) / v, theirs = 9;
      for (k = 1; k < 11; k++) { var o = opp[k]; if (!o.out) theirs = Math.min(theirs, 0.3 + Math.max(0, dist(o.x + o.vx * 0.25, o.y + o.vy * 0.25, px, j) - 0.6) / 7.4); }
      var s = Math.min(0.15, T - his) * K.late + clamp(Math.max(theirs, T * 0.6) - Math.max(his, T * 0.6), -0.6, 0.6) * K.free - Math.max(0, 7.5 - dist(px, j, g.x, g.y)) * K.keeper - dist(px, j, dir * F.HL, 0) * K.goal - dist(px, j, x, y) * K.stray;
      s = Math.exp(s * K.sharp); w += s; sx += px * s; sy += j * s;
    }
    return { x: sx / w, y: sy / w };
  };

  /* On the end of a cross that was put there for him: he attacks it, and gets
     his head to it better than one who has to stretch for whatever comes. Not
     from a corner, where everybody has been standing waiting for it, unless a
     Dead Ball man takes it. */
  A.served = function (m, p) { return m.cross === m.kickId && m.passTo === p; };

  /* Out wide and near enough to put it in the middle? */
  A.wing = function (m, p, x, y) { return Math.abs(y) > 11 && F.HL - x * m.teams[p.team].dir < 34; };

  A.EVEN = 0.4;         // the power of a shot nobody has said the power of

  /* Somebody who can shoot bends the ball, always towards the goal. Nobody
     has to do anything for it: it goes by his shooting, from nothing at from
     to all of it at full (0 to 1, a rating of 55 and of 90).
     It starts out wide of the corner it is meant for and comes back in, bowing
     out so much of the way there at most. The harder it is hit the straighter
     it goes: soft is the bow of the softest, hard of the hardest, high of one
     that is lifted. most is in metres, spin as much as a foot can put on it.
     And one that was going past the post he brings back to just inside it, post
     metres from the middle, by reach of the way there at most: half as much
     when he hits it as hard as he can. */
  A.BOW = { from: 0.385, full: 0.923, soft: 0.13, hard: 0.05, high: 0.09, most: 2.6, spin: 1.4, post: 3.35, reach: 0.05, near: 1 };
  A.bender = function (p, set) { return Math.max(set ? A.TRAIT.bend : 0, clamp((p.n.shooting - A.BOW.from) / (A.BOW.full - A.BOW.from), 0, 1)); };
  /* The side spin for that, at goal y, over d metres in T seconds, for a man
     who shoots towards dir. */
  A.curl = function (p, dir, y, d, T, hard, high, set) {
    var K = A.BOW, bow = Math.min(K.most, d * (high ? K.high : FL.lerp(K.soft, K.hard, hard)) * A.bender(p, set));
    return -dir * clamp(y / 1.6, -1, 1) * Math.min(K.spin, 8 * bow / (d * T));
  };
  /* Where a shot of his that was going to cross the line at y does cross it,
     and the spin that takes it there. */
  A.bendIn = function (p, dir, y, d, T, hard, side) {
    var K = A.BOW, s = FL.sign(y), pull = clamp(Math.abs(y) - K.post, 0, A.bender(p) * Math.min(K.near, d * K.reach) * (1 - 0.5 * hard));
    return { y: y - s * pull, side: clamp(side - dir * s * 2 * pull / (d * T), -K.spin, K.spin) };
  };

  /* A man who can pass gives less away, and his ball is past a defender
     before there is a foot in the way. For a ball along the ground, the side
     you play against is slower to read where it is going than it is with
     anybody else's, by late seconds on top of what their level takes anyway
     (AI.unread), and a man it goes past cuts it out less often, by foot off
     his chance (M.contacts in engine.js). Nothing of either up to a passing
     of 55 (from), all of it from 90 (full). Who is taken in: fooled, in
     AI.LEVEL. */
  A.FEINT = { from: 0.385, full: 0.923, late: 0.12, foot: 0.25 };
  A.disguise = function (p) { return clamp((p.n.passing - A.FEINT.from) / (A.FEINT.full - A.FEINT.from), 0, 1); };

  /* Work out an aimed kick. aim holds where it should go:
       goal { y, z }   a spot in the goalmouth
       power           0 to 1, how hard to shoot; left out, about 0.4
       to              a team-mate, by squad index
       x, y            a spot on the grass
     high asks for a lofted ball instead of a driven one, and steady runs from
     0 (snatched) to 1 (set himself).
     Nothing is changed here, so the same sum draws the dotted line and then
     strikes the ball. from is where he will meet the ball, if not yet at it. */
  A.plan = function (m, p, aim, from) {
    var b = from || m.ball, dir = m.teams[p.team].dir, n = p.n, tr = p.is, k = { side: 0, top: 0, to: null, x: 0, y: 0, z: 0 }, d, q, i;
    var shaky = 1.65 - 0.65 * clamp(aim.steady === undefined ? 1 : aim.steady, 0, 1);
    var still = m.restart && m.restart.taker === p, spot = still && m.restart.type === 'penalty', set = still && tr.dead && (m.restart.type === 'freekick' || m.restart.type === 'corner'); k.set = set;
    // One Touch: hit first time, it is as if he had set himself
    if (aim.goal && tr.first && !still && m.carrier !== p) shaky = 1;
    if (aim.goal) {
      k.kind = 'shot'; k.x = dir * F.HL; k.y = aim.goal.y; k.z = Math.max(0.12, aim.goal.z);
      d = Math.max(1.5, dist(k.x, k.y, b.x, b.y));
      // the harder he hits it the less sure he is of where it goes
      var hard = aim.power === undefined ? A.EVEN : clamp(aim.power, 0, 1), pace = aim.high ? (15.5 + 5 * n.shooting) * (0.92 + 0.2 * hard) : (20 + 9 * n.shooting) * (0.78 + 0.55 * hard);
      pace *= A.power(p, d); k.T = d / (pace * (1 - 0.0052 * d));
      if (aim.high) {
        // over a keeper who has come out to meet him
        var g = m.teams[1 - p.team].players[0], f = (g.x - b.x) * dir / d, off = Math.abs(b.y + (k.y - b.y) * f - g.y);
        if (F.HL - g.x * dir > 3.2 && f > 0.12 && f < 0.92 && off < 2.2) {
          var need = (3.0 - b.z - (k.z - b.z) * f) / (0.5 * FL.Ball.G * f * (1 - f));
          if (need > k.T * k.T) { k.T = Math.min(2.3, Math.sqrt(need)); k.chip = true; k.z = Math.min(k.z, 0.7); }
        }
      }
      // a penalty is over too soon to bend, and so is one dinked over him
      if (!k.chip && !spot) { k.side = A.curl(p, dir, k.y, d, k.T, hard, aim.high, set); k.bends = true; }
      k.hard = hard; k.v = Ball.solveSpin(b, k.x, k.y, k.z, k.T, k.side, 0);
      k.err = d * (0.018 + 0.056 * (1 - n.shooting)) * (b.z > 0.45 && !tr.first ? 1.45 : 1) * (0.84 + 0.4 * hard) * A.calm(m, p, d, spot);
    } else {
      q = aim.to >= 0 ? m.teams[p.team].players[aim.to] : null;
      if (q && (q === p || q.out)) q = null;
      // meant for a man who has gone off, or who turned out to be the kicker: play it ahead
      if (!q && !(aim.x + aim.y < 1e9)) aim = { x: b.x + Math.cos(p.face) * 12, y: b.y + Math.sin(p.face) * 12, high: aim.high };
      if (aim.high) {
        k.kind = 'lob';
        // nobody crosses to an empty space: it is for whoever can get there
        if (!q && A.cross(m, p, aim.x, aim.y, b)) q = A.soonest(m, p, aim.x, aim.y, 1.3);
        if (q) {
          k.T = 1;
          for (i = 0; i < 3; i++) { k.x = q.x + q.vx * k.T * 0.85; k.y = q.y + q.vy * k.T * 0.85; d = dist(k.x, k.y, b.x, b.y); k.T = 0.66 + d * 0.028; }
          // in front of goal it is meant for his head
          k.z = 0.6;
          if (A.cross(m, p, k.x, k.y, b)) { var fast = tr.whip ? A.TRAIT.quick : 1, at = A.meet(m, q, k.x, k.y, b, fast); k.x = at.x; k.y = at.y; k.T = (0.66 + dist(k.x, k.y, b.x, b.y) * 0.028) * fast; k.z = 1.8; k.met = true; }
        } else { k.x = aim.x; k.y = aim.y; k.T = 0.69 + dist(k.x, k.y, b.x, b.y) * 0.028; k.z = 0.05; }
      } else {
        k.kind = 'pass'; k.T = 0.5; k.z = 0;
        k.x = q ? q.x : aim.x; k.y = q ? q.y : aim.y;
        for (i = 0; i < (q ? 3 : 1); i++) {
          // lead the runner: how long it takes depends on where he will be
          if (q) { k.x = q.x + q.vx * k.T * 0.9; k.y = q.y + q.vy * k.T * 0.9; }
          d = Math.max(1.5, dist(k.x, k.y, b.x, b.y));
          if (q) k.v0 = A.firm(d, q);
          else { var on = A.soonest(m, p, k.x, k.y, 0.5); k.v0 = on ? A.weighted(d, A.runTime(m, on, k.x, k.y)) : Ball.rollSpeed(d, 4.4); }
          k.T = Ball.rollTime(d, k.v0);
        }
      }
      var most = m.restart && m.restart.type === 'throw' && still ? 21 : 62;
      d = dist(k.x, k.y, b.x, b.y);
      if (d > most) { k.x = b.x + (k.x - b.x) / d * most; k.y = b.y + (k.y - b.y) / d * most; k.T = 0.69 + most * 0.028; d = most; }
      k.x = clamp(k.x, -F.HL + 0.6, F.HL - 0.6); k.y = clamp(k.y, -F.HW + 0.6, F.HW - 0.6);
      d = Math.max(1, dist(k.x, k.y, b.x, b.y));
      if (m.restart && m.restart.type === 'throw' && still) { k.kind = 'pass'; k.thrown = true; k.T = 0.4 + d * 0.036; k.z = 0.3; k.v = Ball.solve(b, k.x, k.y, k.z, k.T); }
      else if (aim.high) k.v = Ball.solve(b, k.x, k.y, k.z, k.T);
      else {
        var lift = k.v0 > 16 ? 0.8 : 0, ux = (k.x - b.x) / d, uy = (k.y - b.y) / d;
        // a ball met in the air is guided down to him instead of rolled
        if (b.z > 0.5) { k.T = 0.3 + d * 0.036; k.v = Ball.solve(b, k.x, k.y, 0.2, k.T); }
        else k.v = { vx: ux * k.v0, vy: uy * k.v0, vz: lift };
      }
      k.to = q || A.soonest(m, p, k.x, k.y, k.T);
      k.err = d * (aim.high ? 0.016 + 0.062 * (1 - n.passing) : 0.009 + 0.042 * (1 - n.passing)) * (k.met ? A.MEET.err * (tr.whip ? A.TRAIT.whip : 1) : 1) * (tr.thread && !q && !aim.high ? A.TRAIT.thread : 1);
    }
    k.d = d;
    k.err *= shaky * (still ? 0.8 * (set ? A.TRAIT.dead : 1) : awkward(m, p, k.x - b.x, k.y - b.y, !!aim.goal));
    return k;
  };

  A.kick = function (m, p, aim) {
    if (!canKick(m, p)) return false;
    var b = m.ball, r = m.rng, dead = !!m.restart, k, e, v;
    if (m.holder === p) b.z = aim.high ? Math.max(b.z, 0.5) : 0.1;
    k = A.plan(m, p, aim); e = k.err;
    if (k.kind === 'shot') {
      var at = k.y + r.gauss() * e, z = Math.max(0.1, k.z + (r.gauss() * 0.42 + 0.06) * e), back = k.bends ? A.bendIn(p, m.teams[p.team].dir, at, k.d, k.T, k.hard, k.side) : null;
      if (back) { at = back.y; k.side = back.side; }
      v = Ball.solveSpin(b, k.x, at, z, k.T, k.side, 0);
    } else if (aim.high || k.thrown || b.z > 0.5) {
      v = Ball.solveSpin(b, k.x + r.gauss() * e, k.y + r.gauss() * e, k.z, k.T, k.side, 0);
    } else {
      var a = Math.atan2(k.v.vy, k.v.vx) + r.gauss() * e / k.d, s = k.v0 * (1 + r.gauss() * e / k.d * 0.8);
      v = { vx: Math.cos(a) * s, vy: Math.sin(a) * s, vz: k.v.vz };
    }
    A.strike(m, p, v, k.side, 0, k.kind);
    if (k.kind === 'shot') { A.noteShot(m, p, Math.abs(k.side) * k.d * k.T > 8); m.cool = k.set || p.is.ice && A.through(m, p); }
    else { m.passTo = k.to; m.passFrom = p; m.stats[p.team].passes++; if (k.met && (!dead || k.set)) { m.cross = m.kickId; m.sweet = !dead && p.is.whip; } }
    return true;
  };

  /* How hard a header at goal is hit, in metres a second: soft + good for the
     best in the air. A man on top of him takes off no more than crowd of it:
     there nearly always is one. Told how hard, it goes from least to least +
     more of that. pass is how far he can head one to a team-mate. */
  A.NOD = { soft: 15, good: 7, crowd: 0.18, least: 0.87, more: 0.32, pass: 10 };

  /* A header with somebody climbing over him is hard to steer, and a little
     of the power goes. Left alone he can place it. */
  A.crowdedHead = function (m, p, power) {
    var N = A.NOD, q = A.pressure(m, p), hard = N.least + N.more * (power === undefined ? A.EVEN : clamp(power, 0, 1));
    return { miss: (1 + 2.8 * q * (A.served(m, p) ? A.MEET.room * (m.sweet ? A.TRAIT.room : 1) : 1) * (p.is.head ? A.TRAIT.climb : 1)) * (p.is.head ? A.TRAIT.head : 1), power: (N.soft + N.good * p.n.heading) * (1 - N.crowd * q) * hard * (p.is.head ? A.TRAIT.nod : 1) };
  };

  /* Seconds a header down to a team-mate so far away is in the air. */
  A.nodTime = function (d) { return 0.4 + d * 0.031; };

  /* An aimed header, already in contact with the ball. */
  A.headTo = function (m, p, aim) {
    var b = m.ball, r = m.rng, dir = m.teams[p.team].dir, skill = p.n.heading, k, d, e, x, y, far, h;
    if (p.st !== 'header') P.set(p, 'header');
    if (aim.goal) {
      x = dir * F.HL; d = Math.max(1, dist(x, aim.goal.y, b.x, b.y));
      h = A.crowdedHead(m, p, aim.power); e = d * (0.05 + 0.12 * (1 - skill)) * h.miss;
      A.strike(m, p, Ball.solve(b, x, aim.goal.y + r.gauss() * e, Math.max(0.12, aim.goal.z + r.gauss() * e * 0.45), Math.max(0.12, d / h.power)), 0, 0, 'shot');
      A.noteShot(m, p);
    } else {
      k = A.plan(m, p, aim); far = A.NOD.pass + 12 * skill; d = Math.max(1, dist(k.x, k.y, b.x, b.y));
      x = b.x + (k.x - b.x) / d * Math.min(d, far); y = b.y + (k.y - b.y) / d * Math.min(d, far); d = Math.min(d, far);
      e = 0.5 + 2.0 * (1 - skill);
      A.strike(m, p, Ball.solve(b, x + r.gauss() * e, y + r.gauss() * e, 0.3, A.nodTime(d)), 0, 0, 'pass');
      m.passTo = k.to; m.passFrom = p; m.stats[p.team].passes++;
    }
    p.touchCd = 0.3;
  };

  /* ---------- Headers ---------- */

  A.headTop = function (p) { return 1.98 + p.z; };
  /* How far he heads one clear, in metres. */
  A.clearing = function (p) { return 13 + 9 * p.n.heading; };

  /* How well he goes up for a ball: how good he is in the air, how strong,
     whether he comes on to it, and how near he is. A defender has it in front
     of him, which helps. So does going for it: a man who has been told what
     to do with the ball wants it more. Weaker sides misjudge the flight. */
  A.leap = function (m, p) {
    var b = m.ball, dx = b.x - p.x, dy = b.y - p.y, d = len(dx, dy) || 1, h = m.teams[p.team].human, asked = m.isHuman(p.team) && (p.buf || (m.ctrl[p.team] === p && (h.aim || h.flick === m.kickId)));
    return p.n.heading + (p.is.head ? A.TRAIT.rise : 0) + 0.4 * p.n.strength + 0.02 * clamp((p.vx * dx + p.vy * dy) / d, 0, 8) - 0.35 * Math.max(0, d - 0.4) + (asked ? 0.2 : 0) + (A.served(m, p) ? A.MEET.rise * (m.sweet ? A.TRAIT.serve : 1) : 0) + (m.kicker && m.kicker.team !== p.team ? 0.12 : 0) - 0.1 * FL.AI.LEVEL[m.teams[p.team].level].react;
  };

  A.jump = function (p) { if (p.st === 'move') { P.set(p, 'header'); p.touchCd = Math.min(p.touchCd, 0); } };

  /* Play the ball with the head, already in contact. */
  A.head = function (m, p, want, dx, dy) {
    var b = m.ball, dir = m.teams[p.team].dir, r = m.rng, gx = dir * F.HL, dg = dist(p.x, p.y, gx, 0);
    if (p.st !== 'header') P.set(p, 'header');
    var skill = p.n.heading;
    if (want === 'shoot' && dg < 20) {
      var ty = A.aimAtGoal(m, p, dx, dy);
      if (ty === null) ty = r.range(-2.6, 2.6);
      var h = A.crowdedHead(m, p), err = dg * (0.05 + 0.13 * (1 - skill)) * h.miss;
      ty += r.gauss() * err;
      var tz = Math.max(0.15, r.range(0.3, 1.5) + r.gauss() * err * 0.45);
      A.strike(m, p, Ball.solve(b, gx, ty, tz, Math.max(0.12, dist(gx, ty, b.x, b.y) / h.power)), 0, 0, 'shot');
      A.noteShot(m, p);
    } else if (want === 'clear') {
      var l = len(dx, dy) || 1, dd = A.clearing(p);
      A.strike(m, p, Ball.solve(b, b.x + dx / l * dd + r.gauss() * 2.5, b.y + dy / l * dd + r.gauss() * 2.5, 0, 1.15), 0, 0, 'lob');
    } else {
      var q = A.findTarget(m, p, dx, dy, 9, 2.5, 18), hx, hy;
      if (q) { hx = q.x + q.vx * 0.5; hy = q.y + q.vy * 0.5; } else { hx = b.x + dx * 6; hy = b.y + dy * 6; }
      var e = 0.6 + 2.4 * (1 - skill), hd = dist(hx, hy, b.x, b.y);
      A.strike(m, p, Ball.solve(b, hx + r.gauss() * e, hy + r.gauss() * e, 0.3, A.nodTime(hd)), 0, 0, 'pass');
      m.passTo = q; m.passFrom = p; m.stats[p.team].passes++;
    }
    p.touchCd = 0.3;
  };

  /* ---------- Overhead kicks ---------- */

  A.OVER_IN = 0.45;     // seconds from sinking to spring to meeting it
  A.OVER_LOW = 1.2; A.OVER_HIGH = 2.2;      // metres: how high the ball may be then
  A.OVER_HIT = [0.41, 0.56];                // seconds into it that his boot is up there (any later and a defender's head gets there first)
  A.OVER_BOOT = 1.66;   // metres: how high his boot is in the picture he meets it with, before any leap (tests/foot.js holds the pictures to it)
  A.OVER_UP = [0.3, 0.75];                  // metres: the least and the most he leaves the grass by

  /* How good he is at them. */
  A.acrobat = function (p) { return 0.7 * p.n.shooting + 0.3 * p.n.dribbling; };

  /* Up he goes, turning his back on goal. aim is a shot, as in A.plan; at is
     where the ball will be when he gets to it. */
  A.goOver = function (m, p, aim, at) {
    P.set(p, 'overhead'); p.touchCd = Math.min(p.touchCd, 0);
    // he leaps as high as it takes for his boot to be where the ball is
    p.over = { aim: aim, id: m.kickId, at: at, face: Math.atan2(p.y - aim.goal.y * 0.5, p.x - m.teams[p.team].dir * F.HL), up: at && at.z !== undefined ? clamp(at.z + 0.06 - A.OVER_BOOT, A.OVER_UP[0], A.OVER_UP[1]) : 0 };
    m.emit('overhead', { p: p });
  };

  /* His boot goes up over him, so that is where it meets the ball: not a
     metre to one side of him, as soon as it is near. Is it still on its way
     there? */
  A.overWaits = function (m, p) {
    var b = m.ball, x = b.x - p.x, y = b.y - p.y;
    return p.stT < A.OVER_HIT[1] - 0.02 && b.z > 1 && x * x + y * y > 0.04 && x * (b.vx - p.vx) + y * (b.vy - p.vy) < 0;
  };

  /* His boot meets it. Struck with the foot it goes harder than a header, but
     it is hard to do: a good few come off the shin, and those go anywhere. */
  A.overhead = function (m, p) {
    var b = m.ball, r = m.rng, aim = p.buf && p.buf.type === 'aim' && p.buf.aim.goal ? p.buf.aim : p.over.aim, skill = A.acrobat(p), gx = m.teams[p.team].dir * F.HL;
    var d = Math.max(1.5, dist(gx, aim.goal.y, b.x, b.y)), q = A.pressure(m, p), shin = r.chance(0.50 - 0.34 * skill + 0.15 * q);
    var e = d * (0.08 + 0.14 * (1 - skill)) * (1 + 0.8 * q) * (shin ? 2.2 : 1), v = (17 + 8 * skill) * (0.9 + 0.2 * (aim.power === undefined ? A.EVEN : aim.power)) * (shin ? 0.6 : 1);
    A.strike(m, p, Ball.solve(b, gx, aim.goal.y + r.gauss() * e, Math.max(0.12, aim.goal.z + r.gauss() * e * 0.5), Math.max(0.12, d / v)), 0, 0, 'shot');
    A.noteShot(m, p);
    m.overBy = p; p.touchCd = 0.6;
  };

  /* ---------- Control and dribbling ---------- */

  A.PAST = 0.4;         // metres ahead of him he wants it when he runs on with it
  A.EASY = 0.6;         // metres from him: his foot is at it without reaching
  A.STRETCH = 1.05;     // and the furthest your man can reach, who has to turn the moment he is told
  A.SHORT = 0.75;       // the furthest anybody else does: he goes up to it
  A.DRAG = 0.72;        // how much of his own pace the ball keeps while he checks and turns with it

  /* Is it at his foot? One that is coming nearer is let come; one that is not
     he can just reach. */
  A.far = function (m, p) { return m.isHuman(p.team) && m.ctrl[p.team] === p ? A.STRETCH : A.SHORT; };
  A.atFoot = function (m, p) {
    var b = m.ball, rx = b.x - p.x, ry = b.y - p.y, d = len(rx, ry);
    return d <= A.EASY || (d <= A.far(m, p) && len(rx + (b.vx - p.vx) * FL.DT, ry + (b.vy - p.vy) * FL.DT) > d - 0.01);
  };

  /* Bring a loose or passed ball under control. A hard ball or a clumsy
     player leaves it running away from him. */
  A.receive = function (m, p) {
    var b = m.ball, rvx = b.vx - p.vx, rvy = b.vy - p.vy, rel = Math.sqrt(rvx * rvx + rvy * rvy + b.vz * b.vz);
    var c = p.n.dribbling * 0.6 + p.n.passing * 0.4, r = m.rng;
    var bad = Math.max(0, rel - (12.5 + 9 * c)) * 0.13 + 0.35 * (1 - c) * r.next() + (b.z > 0.6 ? 0.5 * (1 - c) : 0);
    var sp = p.settle ? 0 : len(p.wx, p.wy), ox = p.ax, oy = p.ay;
    var keep = clamp(0.05 + bad * 0.10, 0, 0.45), push = sp > 1 ? Math.max(0, p.vx * ox + p.vy * oy) * 0.8 + Math.min(sp, 7) * 0.16 + 0.6 : 0.3;
    // Your man running on with one that comes from behind him lets it come past,
    // where he would kill it at his heels, run off and have to go back for it.
    var fwd = (b.x - p.x) * ox + (b.y - p.y) * oy, side = 0;
    if (!p.settle && fwd < A.PAST && m.isHuman(p.team) && m.ctrl[p.team] === p) { side = ((b.y - p.y) * ox - (b.x - p.x) * oy) * 1.5; push = Math.max(push, Math.max(0, p.vx * ox + p.vy * oy) * 0.8 + 1.7) + (A.PAST - fwd) * 3.4; }
    // and it goes with him for as long as he is still going another way: he does not run off and leave it
    var drag = A.DRAG * (1 - (sp > 1 ? clamp((p.vx * ox + p.vy * oy) / sp, 0, 1) : 0));
    b.vx = (ox * push + oy * side) * (1 - drag) + p.vx * drag + rvx * keep + r.gauss() * bad * 0.9;
    b.vy = (oy * push - ox * side) * (1 - drag) + p.vy * drag + rvy * keep + r.gauss() * bad * 0.9;
    b.vz = b.z > 0.25 ? -1.5 : (bad > 0.9 ? r.range(0.8, 2) : 0);
    b.side = b.top = 0;
    m.gain(p);
    p.touchCd = 0.14;
  };

  /* Bring down one that comes at his chest or his head: he takes the pace off
     it and lets it drop at his feet. */
  A.trap = function (m, p) { A.receive(m, p); m.ball.vz = -2.4; p.trapAt = m.time; };

  /* Is there somebody close enough to nick it: within two metres, and in front
     of him or coming at him? */
  A.CROWD = 2.0;
  A.TIGHT = 0.52;       // metres ahead of him: how close the best of them keeps it then
  A.hustled = function (m, p) {
    var l = m.teams[1 - p.team].players, i, o, x, y, d;
    for (i = 0; i < l.length; i++) {
      o = l[i]; if (o.out || o.st === 'fall' || o.st === 'getup') continue;
      x = o.x - p.x; y = o.y - p.y; d = len(x, y);
      if (d < A.CROWD && (x * p.ax + y * p.ay > 0 || (p.vx - o.vx) * x + (p.vy - o.vy) * y > d)) return true;
    }
    return false;
  };

  /* One step of dribbling. The ball always rolls freely; this only decides
     when the player nudges it again, and how well. */
  A.dribble = function (m, p) {
    var b = m.ball, rx = b.x - p.x, ry = b.y - p.y, d = len(rx, ry), want = len(p.wx, p.wy);
    if (p.touchCd > 0 || b.z > 0.7 || p.st !== 'move' || !A.atFoot(m, p)) return;
    var dr = p.n.dribbling, r = m.rng;
    if (want < 0.6) {
      // stand on it: kill the ball just in front of the feet
      var fx = p.x + Math.cos(p.face) * 0.45, fy = p.y + Math.sin(p.face) * 0.45;
      if (len(b.vx - p.vx, b.vy - p.vy) > 0.5 || dist(fx, fy, b.x, b.y) > 0.3) {
        b.vx = clamp((fx - b.x) / 0.16, -4, 4) + p.vx; b.vy = clamp((fy - b.y) / 0.16, -4, 4) + p.vy;
        p.touchCd = 0.10; m.touch(p);
      }
      return;
    }
    var dx = p.ax, dy = p.ay, fwd = rx * dx + ry * dy, bs = len(b.vx, b.vy);
    var off = bs > 0.8 ? Math.abs(FL.angDiff(Math.atan2(b.vy, b.vx), Math.atan2(dy, dx))) : 1;
    if (p.knock) {
      // knocked well ahead of him, to be run on to
      var kv = Math.max(len(p.vx, p.vy), 5) + 2.6 + r.range(0, 0.5), ka = Math.atan2(dy, dx) + r.gauss() * (0.02 + 0.06 * (1 - dr));
      p.knock = false; b.vx = Math.cos(ka) * kv; b.vy = Math.sin(ka) * kv; b.vz = 0.6;
      p.touchCd = 0.30; m.touch(p); m.emit('knock', { p: p });
      return;
    }
    if (fwd > 0.42 && off < 0.5) return;
    // choose how far ahead this touch should run before he catches it up
    var lead, heavy = false;
    if (p.sprint) {
      lead = 0.85 + 0.55 * (1 - dr) + r.range(-0.1, 0.2);
      heavy = r.chance(0.04 + 0.16 * (1 - dr) + 0.06 * (1 - p.energy));
      if (heavy) lead += r.range(1.0, 1.7);
    } else {
      lead = 0.58 + 0.30 * (1 - dr) + r.range(-0.05, 0.1);
      heavy = r.chance(0.008 + 0.04 * (1 - dr));
      if (heavy) lead += r.range(0.7, 1.2);
    }
    // with a man on him he keeps it close, the better he is the closer
    if (!p.sprint && A.hustled(m, p)) lead = FL.lerp(lead, A.TIGHT, clamp((dr - 0.4) / 0.5, 0, 1));
    if (heavy) m.heavy++;
    // keep it close while turning or setting off, so it does not run away
    var along = Math.max(0, p.vx * dx + p.vy * dy), into = clamp(along / want, 0, 1);
    lead = 0.5 + (lead - 0.5) * (0.25 + 0.75 * into);
    // about to kick it, he does not push it away from himself first
    if (FL.Human.asked(m, p)) { lead = Math.min(lead, 0.8); heavy = false; }
    var pace = along + (want - along) * 0.22, room = lead - fwd;
    var lx = rx - dx * fwd, ly = ry - dy * fwd, u = pace + (room > 0 ? Math.sqrt(2 * (2 + 0.3 * pace) * room) : room * 3);
    if (fwd < 0.2) u += (0.2 - fwd) * 3 * into;
    var a = Math.atan2(dy, dx) + r.gauss() * (0.02 + 0.09 * (1 - dr)) * (p.sprint ? 1.4 : 1);
    // checking back: he drags the ball round with him while he brakes
    var drag = (1 - into) * A.DRAG;
    b.vx = Math.cos(a) * u * (1 - drag) + p.vx * drag - lx * 3.5 * into; b.vy = Math.sin(a) * u * (1 - drag) + p.vy * drag - ly * 3.5 * into;
    if (p.sprint && heavy) b.vz = 0.8;
    p.touchCd = p.sprint ? 0.20 : 0.15;
    m.touch(p);
  };

  /* Turn a wanted direction into a run that also keeps up with the ball. */
  A.steerWithBall = function (m, p, dx, dy, sprint) {
    var b = m.ball, rx = b.x - p.x, ry = b.y - p.y, d = len(rx, ry), l = len(dx, dy);
    // once he has knocked it on he runs until he is back on it: he does not slow up and leave it to somebody else
    if (d > A.far(m, p) && (b.vx - p.vx) * rx + (b.vy - p.vy) * ry > 0) sprint = true;
    if (l < 0.15) {
      if (d > 0.62) P.goTo(m, p, b.x + b.vx * 0.12, b.y + b.vy * 0.12, sprint && d > A.far(m, p)); else P.stop(p);
      return;
    }
    dx /= l; dy /= l; p.ax = dx; p.ay = dy;
    var fwd = rx * dx + ry * dy, lx = rx - dx * fwd, ly = ry - dy * fwd;
    // one behind him he goes back for, right up to it: half going on and half going back he would get nowhere
    var back = fwd < 0, mx = dx + lx * 0.9, my = dy + ly * 0.9, w = clamp((d - (back ? A.EASY : 0.95)) / (back ? 0.2 : 0.7), 0, 1);
    if (w > 0) {
      var cx = b.x + b.vx * 0.18 - p.x, cy = b.y + b.vy * 0.18 - p.y, cl = len(cx, cy) || 1;
      mx = FL.lerp(mx, cx / cl, w); my = FL.lerp(my, cy / cl, w);
    }
    if (p.after === m.tick) P.go(m, p, mx, my, true, FL.Human.AFTER); else P.go(m, p, mx, my, sprint);
  };

  /* ---------- Slipping past a man ---------- */

  A.SLIP = 2.6;         // metres: nearer than this a man in his way can be sent the wrong way
  A.SLIP_AHEAD = 0.6;   // cosine: how far round from the way he is going the man may be
  A.SLIP_WAY = [0.4, 2.1];      // radians off the man that count as going across him
  A.SLIP_WISE = 2.5;    // seconds before the same man falls for it again
  A.SLIP_SLOW = 1;      // how much longer a side that is slow to react takes over it
  A.SLIP_MOST = 0.4;    // seconds the best of them leaves a poor tackler standing, left as late as can be
  A.SLIP_SOON = 0.2;    // and how much of that he gets for going as soon as the man is near enough
  A.SLIP_PAST = 0.2;    // seconds: left standing for less than this he has not been beaten

  /* The one man near enough to be slipped past now, or null. No dice: the
     sign over his head asks this too. */
  A.slipMan = function (m, p) {
    if (m.carrier !== p || m.restart || p.st !== 'move') return null;
    var l = m.teams[1 - p.team].players, v = len(p.vx, p.vy), best = null, bd = A.SLIP, i, o, x, y, d;
    if (v < 1.5) return null;
    for (i = 1; i < l.length; i++) {
      o = l[i]; if (o.out || (o.st !== 'move' && o.st !== 'tackle') || m.time < o.wise) continue;
      x = o.x - p.x; y = o.y - p.y; d = len(x, y);
      if (d < bd && x * p.vx + y * p.vy > A.SLIP_AHEAD * d * v) { bd = d; best = o; }
    }
    return best;
  };

  /* Told to go (dx, dy) with a man in his way. Going across him catches him
     on the wrong foot for a moment: the later it is left and the better the
     dribbler is than the tackler, the longer. Going away from him is only a
     turn. Gives the man, if he fell for it. */
  A.sidestep = function (m, p, dx, dy) {
    var o = A.slipMan(m, p); if (!o) return null;
    var x = o.x - p.x, y = o.y - p.y, d = len(x, y), off = Math.abs(FL.angDiff(Math.atan2(dy, dx), Math.atan2(y, x)));
    if (off < A.SLIP_WAY[0] || off > A.SLIP_WAY[1]) return null;
    var late = clamp((A.SLIP - d) / (A.SLIP - 1.1), 0, 1), t = A.SLIP_MOST * (A.SLIP_SOON + (1 - A.SLIP_SOON) * late) * clamp(0.62 + 0.9 * (p.n.dribbling - o.n.tackling), 0.2, 1) * (1 + A.SLIP_SLOW * FL.AI.LEVEL[m.teams[o.team].level].react) * (p.is.feet ? A.TRAIT.feet : 1);
    o.wise = m.time + A.SLIP_WISE;
    P.set(o, 'wrong'); o.foot = t; o.tackled = false; P.stop(o);      // he digs his heels in, and the ball goes with your man at once
    p.touchCd = 0; m.emit('slip', { p: p, on: o, past: t >= A.SLIP_PAST });
    return o;
  };

  /* ---------- Winning it back ---------- */

  A.standTackle = function (m, p) {
    if (p.st !== 'move' || p.actT > 0) return false;
    var b = m.ball, d = dist(b.x, b.y, p.x, p.y);
    if (d < 2.8) P.faceTo(p, b.x + b.vx * 0.1, b.y + b.vy * 0.1);
    P.set(p, 'tackle'); p.tackled = false; p.tried = false;
    var v = clamp(len(p.vx, p.vy) + 1.5, 4.2, 7.2);
    p.vx = Math.cos(p.face) * v; p.vy = Math.sin(p.face) * v;
    p.actT = 0.55;
    m.emit('tackle', { p: p });
    return true;
  };

  A.slide = function (m, p, way) {
    if (p.st !== 'move' || p.actT > 0) return false;
    var b = m.ball, d = dist(b.x, b.y, p.x, p.y);
    // way: the direction he was told to go in; left to himself he goes for the ball
    if (way !== undefined) p.face = way;
    else if (d < 5) P.faceTo(p, b.x + b.vx * 0.22, b.y + b.vy * 0.22);
    P.set(p, 'slide'); p.tackled = false; p.tried = false; p.hitMan = false;
    var v = clamp(len(p.vx, p.vy) + 2.2, 7.4, 9.6);
    p.vx = Math.cos(p.face) * v; p.vy = Math.sin(p.face) * v;
    p.actT = 1.2; p.energy = Math.max(0, p.energy - 0.06);
    m.emit('slide', { p: p });
    return true;
  };

  /* Is his foot, so far out in front of him, still on its way to the ball? */
  function nearing(p, b, out) {
    var x = p.x + Math.cos(p.face) * out - b.x, y = p.y + Math.sin(p.face) * out - b.y, d = len(x, y);
    return d > 0.3 && len(x + (p.vx - b.vx) * FL.DT, y + (p.vy - b.vy) * FL.DT) < d - 0.01;
  }

  /* Contact tests for players part-way through a tackle or slide. */
  A.resolveTackle = function (m, p) {
    var b = m.ball, c = m.carrier, r = m.rng, fx = Math.cos(p.face), fy = Math.sin(p.face);
    if (m.holder) return;
    if (p.st === 'tackle') {
      if (p.tried || p.stT < 0.03 || p.stT > 0.22 || b.z > 0.8) return;
      if (dist(p.x + fx * 0.65, p.y + fy * 0.65, b.x, b.y) > 0.78 || (p.stT < 0.2 && nearing(p, b, 0.65))) return;
      p.tried = true;
      var win = 1, behind = false;
      if (c && c.team !== p.team) {
        var gap = dist(c.x, c.y, b.x, b.y);
        behind = (c.x - p.x) * (b.x - c.x) + (c.y - p.y) * (b.y - c.y) > 0;
        win = 0.44 + 0.55 * (p.n.tackling - c.n.dribbling) + 0.12 * (p.n.strength - c.n.strength) + (gap - 0.55) * 0.6 - (behind ? 0.24 : 0) + (p.is.thief ? A.TRAIT.steal : 0);
        win = clamp(win, 0.12, 0.95);
      } else if (c === p || (c && c.team === p.team)) return;
      else if (m.kickT < 0.2) win = 0.3;      // the ball has just been played past him
      if (r.chance(win)) {
        var from = c && c.team !== p.team ? c : null;
        if (c) { c.touchCd = 0.6; c.actT = 0.9; if (c.st === 'move') P.set(c, 'stumble'); m.stats[p.team].tackles++; }
        p.tackled = true;
        b.vx = fx * 3.2 + r.gauss() * 0.8; b.vy = fy * 3.2 + r.gauss() * 0.8; b.vz = 0;
        m.gain(p); p.touchCd = 0.12;
        m.emit('win', { p: p, from: from });
      } else if (c && dist(p.x, p.y, c.x, c.y) < 1.25 && r.chance((behind ? 0.26 : 0.10) * (1.25 - 0.6 * p.n.tackling) * (p.is.thief ? A.TRAIT.foul : 1))) {
        // got the man instead
        P.set(c, 'fall'); c.touchCd = 0.8;
        m.emit('trip', { p: p, on: c, ball: false });
        m.foul(p, c, behind ? 0.24 : 0.10);
      }
    } else if (p.st === 'slide' && p.stT < 0.46) {
      if (!p.tackled && b.z < 0.6 && dist(p.x + fx * 0.75, p.y + fy * 0.75, b.x, b.y) < 0.72 && !(p.stT < 0.43 && nearing(p, b, 0.75))) {
        p.tackled = true;
        var a = p.face + r.gauss() * 0.3, sp = 6 + 4 * r.next();
        if (c && c.team !== p.team) { m.stats[p.team].tackles++; c.touchCd = 0.4; }
        A.loose(m, p, Math.cos(a) * sp, Math.sin(a) * sp, r.range(0, 1.6));
        p.touchCd = 0.25;
        m.emit('win', { p: p, from: c && c.team !== p.team ? c : null });
      }
      if (!p.hitMan) {
        var opp = m.teams[1 - p.team].players;
        for (var i = 0; i < opp.length; i++) {
          var o = opp[i];
          if (o.st === 'fall' || o.st === 'dive' || o.z > 0.3 || m.holder === o) continue;
          if (dist(p.x + fx * 0.4, p.y + fy * 0.4, o.x, o.y) > 0.62) continue;
          p.hitMan = true;
          // clean if the ball went first and the man rode it; otherwise he goes down
          if ((!p.tackled || r.chance(0.45)) && !(p.is.thief && !r.chance(A.TRAIT.foul))) {
            P.set(o, 'fall'); o.touchCd = 0.8;
            if (m.carrier === o) { m.carrier = null; m.lastTouch = p.tackled ? p : o; }
            m.emit('trip', { p: p, on: o, ball: p.tackled });
            if (!p.tackled) m.foul(p, o, 0.34);
          } else P.set(o, 'stumble');
          break;
        }
      }
    }
  };

  /* Knock the ball loose: nobody has it. */
  A.loose = function (m, p, vx, vy, vz) {
    var b = m.ball;
    b.vx = vx; b.vy = vy; b.vz = vz || 0; b.side = b.top = 0;
    if (b.vz > 0.3 && b.z < 0.02) b.z = 0.02;
    m.carrier = null; m.lastTouch = p; m.kicker = p; m.kind = 'loose'; m.kickId++; m.kickT = 0;
    m.passTo = null; m.passFrom = null; m.pathDirty = true;
    // off an opponent who only got in its way, or off their keeper, those who were offside still are
    if (!m.early || m.early.team === p.team) m.played(p);
  };
})(typeof window !== 'undefined' ? window : globalThis);
