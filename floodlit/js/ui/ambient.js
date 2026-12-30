/* What you see between your attacks: the whole pitch from high up, with both
   sides moving to match the words. It is a puppet show, not a match. The
   words say who has the ball, whereabouts, and how a chance ends; this makes
   twenty-two men act it out. Nothing here changes the score. */
(function (root) {
  'use strict';
  var FL = root.FL = root.FL || {};
  var P = FL.Player, AI = FL.AI, Ball = FL.Ball, F = FL.Pitch, DT = FL.DT;
  var clamp = FL.clamp, dist = FL.dist, len = FL.len;

  /* teams [yours, theirs]; yours attacks the far goal. */
  function Ambient(teams, seed) {
    this.m = new FL.Match({ seed: 'far' + seed, teams: teams, halfSeconds: 2700, chance: { type: 'far', over: 'far', t: 9, lost: 0, overT: 0 } });
    this.kickOff(0);
  }
  FL.Ambient = Ambient;
  var A = Ambient.prototype;

  /* Everybody back to their own half. */
  A.kickOff = function (team) {
    var m = this.m, i, p;
    m.phase = 'play'; m.phaseT = 0; m.restart = { type: 'kickoff', team: team, x: 0, y: 0, taker: m.teams[team].players[10], mate: m.teams[team].players[9] };
    Object.assign(m.ball, Ball.create()); m.possTeam = team; m.holder = null; m.carrier = null; m.passTo = null;
    AI.think(m, 0); AI.think(m, 1);
    for (i = 0; i < 22; i++) {
      p = m.players[i];
      if (p.out) continue;
      P.set(p, 'move'); p.z = 0; p.run = p.plan = p.buf = null; p.hands = false; p.vx = p.vy = 0; p.energy = 1; p.idle = true;
      if (p.gk) { p.tx = -m.teams[p.team].dir * (F.HL - 3); p.ty = 0; }
      p.x = p.px = p.cx = p.tx; p.y = p.py = p.cy = p.ty; p.face = p.team ? Math.PI : 0; P.stop(p);
    }
    p = m.restart.taker; p.x = p.px = -0.6 * m.teams[team].dir; p.y = p.py = 0;
    m.restart = null; this.team = team; this.zone = 0; this.act = null; this.after = 0; this.hurry = this.away = 0;
    m.gain(p); this.keep = 0.6; m.emit('cut');
  };

  /* Take over from another cast, man for man, where they were standing. */
  A.follow = function (old) {
    var m = this.m, o = old.m, i, p, q;
    ['team', 'zone', 'keep', 'hurry', 'after', 'away'].forEach(function (k) { this[k] = old[k]; }, this);
    for (i = 0; i < 22; i++) {
      p = m.players[i]; q = o.players[i];
      if (p.out) { m.sendOff(p); continue; }
      if (!q.out) ['x', 'y', 'px', 'py', 'vx', 'vy', 'face', 'tx', 'ty', 'cx', 'cy'].forEach(function (k) { p[k] = q[k]; });
      P.set(p, 'move'); p.z = 0;
    }
    Object.assign(m.ball, o.ball); m.ball.z = 0; m.carrier = m.holder = null; m.possTeam = this.team; m.kickT = 9;
    q = o.carrier || o.passTo || o.holder;
    m.passTo = q && !m.players[q.id].out ? m.players[q.id] : null;
    m.pathDirty = true; m.readAhead(); AI.readBall(m);
    m.events.length = 0;
  };

  /* The words have moved on: this side has it, in this part of the pitch
     (-1 deep in their own half, 0 the middle, 1 near the other goal). A side
     that waits to break goes straight up the pitch with a ball it has won. */
  A.flow = function (team, zone) {
    if (this.act) return;
    if (team !== this.team && this.m.teams[team].look.counter) this.away = 4.5;
    this.team = team; this.zone = zone;
  };

  /* A chance is coming: get the ball up there, or to where it begins. */
  A.build = function (team, zone) { this.team = team; this.zone = zone === undefined ? 1.35 : zone; this.hurry = 4; };

  /* Act out how it ends. Returns once the shot has been set up; busy() says
     when it is finished. */
  A.end = function (team, why) { this.team = team; this.zone = 1.35; this.act = { team: team, why: why, st: 'find', t: 0 }; };
  A.busy = function () { return !!this.act; };
  A.sendOff = function (p) { this.m.sendOff(p); };

  /* q is a man, or a spot for the man on to run on to. */
  function pass(m, c, q, high, on) {
    var d, T = 0.6, x = q.x, y = q.y, b = m.ball, v, s, X = FL.Actions, pace = function () { return on ? X.weighted(d, X.runTime(m, on, x, y)) : X.firm(d); };
    for (var i = 0; i < 3; i++) { x = q.x + q.vx * T * 0.9; y = q.y + q.vy * T * 0.9; d = Math.max(3, dist(x, y, b.x, b.y)); T = high ? 0.66 + d * 0.028 : Ball.rollTime(d, pace()); }
    x = clamp(x, -50, 50); y = clamp(y, -32, 32);
    if (high) v = Ball.solve(b, x, y, 0.4, T); else { s = pace(); v = { vx: (x - b.x) / d * s, vy: (y - b.y) / d * s, vz: 0.3 }; }
    FL.Actions.strike(m, c, v, 0, 0, high ? 'lob' : 'pass'); m.passTo = q; m.possTeam = q.team;
  }

  /* Who gets it next: near the right part of the pitch, and not too far off.
     How a side has been told to play is mostly how it does this: patient, it
     goes a short way and often sideways; quick, a long way and forward; wide,
     out to the touchlines; and a side that breaks looks for its front men. */
  A.next = function (c) {
    var m = this.m, T = m.teams[this.team], L = T.look, away = this.away > 0 && L.counter, far = away ? 27 : L.far, cu = c.x * T.dir, on = away ? 0.1 : 0.06 * L.tempo, sure = away ? 0.12 : L.tempo ? 0.08 : 0.05;
    var want = away ? 24 : this.zone * 27 + 4 * L.bold, best = null, bs = -1e9, i, q, s, wrong = c.team !== this.team;
    for (i = 1; i < 11; i++) {
      q = T.players[i];
      if (q === c || q.out) continue;
      var d = dist(q.x, q.y, c.x, c.y), u = q.x * T.dir;
      s = -Math.abs(u - want) * (this.hurry > 0 ? 0.11 : 0.06) - Math.abs(d - (wrong ? 5 : far)) * (wrong ? 0.2 : sure) + m.rng.range(0, 1.3);
      if (!wrong) s += on > 0 ? clamp(u - cu, -20, 20) * on : Math.abs(u - cu) * on;
      if (!wrong && !away) s += L.width * (Math.abs(q.y) - 11) * 0.09;
      if (m.isOff(q)) s -= 3;
      if (s > bs) { bs = s; best = q; }
    }
    return best;
  };

  A.step = function () {
    var m = this.m, b = m.ball, i, p, c = m.carrier, a = this.act, self = this;
    m.tick++; m.time += DT; m.phaseT += DT; m.kickT += DT; m.holdT += DT; m.pathAge += DT;
    b.px = b.x; b.py = b.y; b.pz = b.z;
    if (!c && !m.holder) m.readAhead(); else m.threat = null;
    if (m.tick % 3 === 0) AI.readBall(m);
    for (i = 0; i < 2; i++) if ((m.tick + i * 3) % 6 === 0) AI.think(m, i);
    if (a) { a.t += DT; this.play(a); c = m.carrier; }
    this.hurry -= DT; this.away -= DT;
    if (this.away > 0 && b.x * m.teams[this.team].dir > 26) this.away = 0;      // there: now it is an attack like any other

    for (i = 0; i < 22; i++) {
      p = m.players[i];
      if (p.out) continue;
      if (m.phase === 'goal') { m.celebrate(p); continue; }
      if (p.gk) { if (p.st === 'move' && m.holder !== p) keeper(m, p); else if (p.st !== 'dive') P.stop(p); continue; }
      if (p === c) { this.carry(p); continue; }
      if (p.st === 'move' && !c && m.passTo === p) { P.goTo(m, p, p.ix, p.iy, p.eta > 0.7); continue; }
      AI.player(m, p);
      p.energy = 1;
    }
    for (i = 0; i < 22; i++) P.update(m, m.players[i], DT);
    P.separate(m);

    if (m.holder) { p = m.holder; b.x = p.x + Math.cos(p.face) * 0.4; b.y = p.y + Math.sin(p.face) * 0.4; b.z = p.st === 'dive' ? p.z + 0.3 : 1.05; b.vx = b.vy = b.vz = 0; this.after -= DT; if (this.after < 0) { m.holder = null; p.hands = false; P.set(p, 'move'); b.z = 0.3; pass(m, p, this.next(p) || m.teams[p.team].players[3], true); } return; }
    if (c) { FL.Actions.dribble(m, c); if (dist(c.x, c.y, b.x, b.y) > 2) { b.x = c.x + Math.cos(c.face) * 0.6; b.y = c.y + Math.sin(c.face) * 0.6; b.vx = c.vx; b.vy = c.vy; b.z = 0; } }
    var ox = b.x;
    Ball.step(b, DT); b.roll += len(b.vx, b.vy) * DT;
    if (m.phase === 'goal') { if (Math.abs(b.x) > F.HL - 0.2) m.net(b); return; }
    if (Math.abs(b.x) > F.HL - 1.2) m.frame(b, ox);
    b.x = clamp(b.x, -F.HL - 4.8, F.HL + 4.8); b.y = clamp(b.y, -F.HW - 4, F.HW + 4);
    if (!c && !a && m.passTo && b.z < 1.3 && dist(m.passTo.x, m.passTo.y, b.x, b.y) < 1.1) { m.gain(m.passTo); this.keep = m.rng.range(0.35, 1.3) * (self.away > 0 ? 0.3 : self.hurry > 0 ? 0.45 : m.teams[m.carrier.team].look.keep); }
    // nobody is left chasing a ball that has run away
    if (!c && !m.passTo && !a) { var near = this.next({ x: b.x, y: b.y, team: this.team }); if (near) m.passTo = near; }
    if (!c && m.passTo && !a && (m.kickT > 3.5 || Math.abs(b.x) > F.HL || Math.abs(b.y) > F.HW)) { b.x = clamp(b.x, -50, 50); b.y = clamp(b.y, -32, 32); b.vx *= 0.2; b.vy *= 0.2; if (m.kickT > 5) { p = m.passTo; b.x = p.x; b.y = p.y; b.z = 0; } }
  };

  function keeper(m, p) {
    var b = m.ball, gx = -m.teams[p.team].dir * F.HL, d = dist(b.x, b.y, gx, 0) || 1, off = clamp(d * 0.12, 1, 9);
    P.goTo(m, p, gx + (b.x - gx) / d * off, clamp(b.y / d * off, -3, 3), false, 0.8);
  }

  /* The man with the ball drifts forward, then gives it on. */
  A.carry = function (p) {
    var m = this.m, T = m.teams[p.team], dir = T.dir, gx = dir * F.HL, off = this.away > 0 && T.look.counter;
    p.ax = dir; p.ay = clamp(-p.y * 0.02, -0.5, 0.5);
    if (this.act && this.act.st === 'go') { P.go(m, p, p.ax, p.ay, true); return; }
    P.go(m, p, p.ax, p.ay, off && p.x * dir < 34, p.x * dir > 40 ? 0.4 : off ? 1 : T.look.carry);
    if (this.act) return;
    this.keep -= DT;
    if (this.keep > 0 || dist(m.ball.x, m.ball.y, p.x, p.y) > 1.1) return;
    var q = this.next(p);
    if (q) pass(m, p, q, dist(q.x, q.y, p.x, p.y) > 24 || (this.hurry > 0 && Math.abs(gx - p.x) > 45));
  };

  /* Find a man in front of goal, then have him shoot the way the words say. */
  A.play = function (a) {
    var m = this.m, T = m.teams[a.team], O = m.teams[1 - a.team], gx = T.dir * F.HL, c = m.carrier, b = m.ball, r = m.rng, k = O.players[0], i, q, best = null, bs = -1e9;
    if (a.st === 'find') {
      if (c && c.team === a.team && dist(c.x, c.y, gx, 0) < 25 && dist(c.x, c.y, b.x, b.y) < 1.1) { this.shoot(a, c); return; }
      if (a.t > 1.6 || (c && dist(c.x, c.y, b.x, b.y) < 1.2) || m.holder) {
        for (i = 1; i < 11; i++) { q = T.players[i]; if (q.out || q === c) continue; var s = -dist(q.x, q.y, gx, 0) + q.depth * 8 + r.range(0, 5) - (m.isOff(q) ? 9 : 0); if (s > bs) { bs = s; best = q; } }
        if (best) {
          // he is played in: move him up if he is not there yet
          var from = m.holder || c || best;
          m.holder = null; b.z = 0;
          if (a.t > 1.6) { b.x = clamp(b.x, -46, 46); b.y = clamp(b.y, -30, 30); }
          best.tx = gx - T.dir * r.range(11, 19); best.ty = clamp(best.y * 0.6, -13, 13); a.man = best; a.st = 'go'; a.t = 0;
          best.vx = T.dir * 6; pass(m, from, { x: best.tx, y: best.ty, vx: 0, vy: 0, team: a.team, gk: false }, dist(best.x, best.y, b.x, b.y) > 26, best); m.passTo = best;
        } else this.act = null;
      }
    } else if (a.st === 'go') {
      // on a break he may have a long way to go: then he runs on with it first
      var at = dist(a.man.x, a.man.y, b.x, b.y) < 1.3 && b.z < 1.6, far = dist(a.man.x, a.man.y, gx, 0) > 30 && a.t < 2.4;
      if (at) { if (c !== a.man) m.gain(a.man); if (!far) this.shoot(a, a.man); }
      else if (a.t > 2.4) { b.x = a.man.x + T.dir * 0.5; b.y = a.man.y; b.z = 0; m.gain(a.man); this.shoot(a, a.man); }
    } else if (a.st === 'shot') {
      if (a.why === 'saved' && !a.done && dist(b.x, b.y, k.x, k.y) < 1.5) { a.done = true; m.gain(k); m.carrier = null; m.holder = k; k.hands = true; this.after = 1.6; this.team = k.team; this.zone = 0; m.emit('catch', { p: k }); }
      if (a.why === 'goal' && !a.done && Math.abs(b.x) > F.HL) { a.done = true; m.phase = 'goal'; m.phaseT = 0; m.scoredBy = a.team; m.scorer = a.man; m.shot = null; m.emit('goal', { team: a.team, p: a.man }); for (i = 0; i < 11; i++) if (T.players[i].st === 'move') P.set(T.players[i], 'celebrate'); }
      if (a.t > (a.why === 'goal' ? 3.0 : 1.5)) {
        this.act = null;
        if (a.why === 'goal') return;
        this.team = 1 - a.team; this.zone = -1;
        if (!m.holder && (Math.abs(b.x) > F.HL || a.why === 'wide' || a.why === 'post')) { P.set(k, 'move'); k.x = k.px = -O.dir * (F.HL - 4); k.y = k.py = 0; m.passTo = null; m.holder = k; k.hands = true; this.after = 0.9; }
      }
    }
  };

  A.shoot = function (a, p) {
    var m = this.m, b = m.ball, r = m.rng, O = m.teams[1 - a.team], gx = m.teams[a.team].dir * F.HL, k = O.players[0], side = r.chance(0.5) ? 1 : -1, y, z, d, q, i, near = null, bd = 1e9;
    a.st = 'shot'; a.t = 0; a.man = p;
    if (a.why === 'goal') { y = side * r.range(1.6, 3.2); z = r.range(0.3, 1.8); }
    else if (a.why === 'saved') { y = k.y + r.range(-1.2, 1.2); z = r.range(0.4, 1.4); }
    else if (a.why === 'post') { y = side * F.GOAL_HW; z = r.range(0.5, 1.6); }
    else if (a.why === 'wide') { y = side * r.range(4.8, 7.5); z = r.range(0.5, 4); }
    else {
      // cut out by whoever is nearest the line
      for (i = 1; i < 11; i++) { q = O.players[i]; if (q.out) continue; d = dist(q.x, q.y, p.x, p.y) + (Math.abs(gx - q.x) > Math.abs(gx - p.x) ? 6 : 0); if (d < bd) { bd = d; near = q; } }
      a.why = 'lost'; m.passTo = null; if (near) { pass(m, p, near, false); m.possTeam = near.team; } this.act = null; this.team = 1 - a.team; this.zone = -1;
      return;
    }
    d = dist(gx, y, b.x, b.y);
    var T = d / 24, v = Ball.solve(b, gx, y, z, T);
    FL.Actions.strike(m, p, v, 0, 0, 'shot');
    if (a.why !== 'wide' || r.chance(0.6)) {
      // the keeper goes for it, in time or not
      var way = a.why === 'goal' ? (r.chance(0.35) ? -FL.sign(y - k.y) : FL.sign(y - k.y)) : FL.sign(y - k.y), v0 = a.why === 'saved' ? Math.min(5, Math.abs(y - k.y) / Math.max(0.2, T)) : 3.2;
      P.set(k, 'dive'); k.dive = { dx: 0, dy: way, vx: 0, vy: way * v0, T: 0.42, h: 0.3 }; P.faceTo(k, b.x, b.y);
    }
  };
})(typeof window !== 'undefined' ? window : globalThis);
