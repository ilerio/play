/* A single attack: where everybody stands when it starts, and when it is
   over. A match between two sides is told in words (see sim/story.js) and
   stops for the attacks you play yourself. Those happen here, on the full
   pitch with all twenty-two men, using the ordinary match engine. */
(function (root) {
  'use strict';
  var FL = root.FL = root.FL || {};
  var C = FL.Chance = {}, P = FL.Player, AI = FL.AI, K = FL.Keeper, F = FL.Pitch;
  var clamp = FL.clamp, dist = FL.dist, DT = FL.DT;

  C.TYPES = ['build', 'wing', 'counter', 'edge', 'through', 'corner', 'freekick', 'penalty'];

  /* opts: seed, teams [attacking, defending], level, type, by (squad index of
     the man it should fall to, or -1), human (false lets the AI play it), wait
     (seconds the AI stands over a dead ball), once (a kick in a shoot-out),
     offside (false plays without it).
     Your side is always team 0 and always attacks the far goal, where you can
     see into the goalmouth. */
  C.create = function (opts) {
    var m = new FL.Match({
      seed: opts.seed, teams: opts.teams, human: [opts.human !== false, false], offside: opts.offside, levels: [opts.human === false && opts.level !== undefined ? opts.level : 3, opts.level === undefined ? 1 : opts.level], halfSeconds: 2700,
      chance: { type: opts.type || 'build', by: opts.by === undefined ? -1 : opts.by, once: !!opts.once, taken: false, free: 0, t: 0, lost: 0, over: null, overT: 0 }
    });
    (SETUP[m.chance.type] || SETUP.build)(m, m.rng);
    // taken back past here it has come to nothing
    m.chance.back = Math.min(-11, m.ball.x - 8);
    if (opts.wait && m.restart) m.restart.wait = opts.wait;
    // nobody of yours begins too far up
    if (m.offside && !m.restart) m.teams[0].players.forEach(function (p) { if (p !== m.carrier && m.isOff(p)) p.x = m.offLine(0) - 0.4; });
    m.pathDirty = true; m.readAhead(); AI.readBall(m);
    // tired men have less running left in them
    for (var i = 0; i < m.players.length; i++) { var p = m.players[i]; p.px = p.x; p.py = p.y; p.energy = 0.45 + 0.55 * p.fitness; }
    m.ball.px = m.ball.x; m.ball.py = m.ball.y; m.ball.pz = m.ball.z;
    // a dead ball begins with everybody in place and the taker over it
    for (i = 0; m.restart && !m.restart.ready && i < 120; i++) m.step(null);
    m.chance.t = 0;
    return m;
  };

  /* ---------- Setting the scene ---------- */

  /* Pick the man this falls to: the one asked for if he plays there,
     otherwise whoever suits. */
  function man(m, want, y, side) {
    var T = m.teams[0], by = T.players[m.chance.by], best = null, bs = 1e9;
    if (by && !by.gk && !by.out && want.indexOf(by.pos) >= 0 && (!side || by.flank * side >= 0)) return by;
    for (var i = 1; i < 11; i++) {
      var p = T.players[i], k = want.indexOf(p.pos);
      if (p.out) continue;
      var s = (k < 0 ? 6 : k * 0.35) + Math.abs(p.flank * 29 - y) / 16;
      if (s < bs) { bs = s; best = p; }
    }
    return best;
  }

  /* Everyone else falls into the shape they would have with the ball there. */
  function shape(m, c, x, y) {
    var b = m.ball, r = m.rng, i, p, t;
    b.x = x; b.y = y; b.z = 0;
    m.possTeam = 0; m.carrier = c; m.lastTouch = c; m.holdT = 0; m.kickT = 9;
    c.x = x - 0.55; c.y = y;
    // Where each side stands depends on where the other is, so it takes a
    // few goes to settle: think, stand there, think again.
    for (var n = 0; n < 4; n++) {
      for (t = 0; t < 2; t++) { m.teams[t].refU = undefined; AI.think(m, t); }
      for (i = 0; i < 22; i++) {
        p = m.players[i];
        if (p.out) { if (!n) m.sendOff(p); continue; }
        p.run = null; p.st = 'move';
        if (p !== c) {
          if (p.gk) { p.x = -m.teams[p.team].dir * (F.HL - (p.team ? 1.4 : 9)); p.y = p.team ? clamp(y * 0.09, -2.6, 2.6) : 0; }
          else if (n < 3) { p.x = p.tx; p.y = p.ty; }
          else { p.x = p.tx + r.gauss() * 0.6; p.y = p.ty + r.gauss() * 0.6; }
        }
        p.face = p.team ? Math.PI : 0;
      }
    }
    // and that is where each of them means to be
    for (i = 0; i < 22; i++) { p = m.players[i]; p.cx = p.tx; p.cy = p.ty; p.cT = 9; p.tvx = p.tvy = 0; p.way = 0; p.waitT = 0; }
    m.carrier = null;
  }

  /* Nobody starts on top of the man with the ball. */
  function clearOut(m, c, room) {
    for (var i = 1; i < 11; i++) {
      var q = m.teams[1].players[i], d = dist(q.x, q.y, c.x, c.y);
      if (q.out || d >= room) continue;
      if (d < 0.2) { q.x += room; continue; }
      q.x = clamp(c.x + (q.x - c.x) / d * room, -50, 51); q.y = clamp(c.y + (q.y - c.y) / d * room, -33, 33);
    }
  }

  function giveBall(m, c, vx, vy) {
    var v = FL.len(vx, vy);
    m.gain(c); m.ctrl[0] = c; c.vx = vx; c.vy = vy; c.touchCd = 0; c.ax = v ? vx / v : 1; c.ay = v ? vy / v : 0;
    c.face = Math.atan2(c.ay, c.ax);
    m.ball.x = c.x + c.ax * 0.55; m.ball.y = c.y + c.ay * 0.55; m.ball.vx = vx * 1.1; m.ball.vy = vy * 1.1;
  }

  /* What a side pays for throwing men forward, or for coming to get the ball
     high up the pitch: when it is played past them, some are left the wrong
     side of it and have to run back. */
  function caught(m, c) {
    var L = m.teams[1].look, n = Math.max(0, L.bold) + (L.press > 0 ? 1 : 0), r = m.rng;
    if (!n) return;
    m.teams[1].players.filter(function (p) { return !p.gk && !p.out && p.pos !== 'CB' && p.depth <= 0.8 && p.x > c.x; }).sort(function (a, b) { return a.x - b.x; }).slice(0, n).forEach(function (p) { put(p, c.x - r.range(6, 15), p.y, 3, 0); });
  }

  /* The front n of them are already on their way when it starts. */
  function going(m, c, n, v) {
    m.teams[0].players.filter(function (p) { return p !== c && !p.gk && !p.out && p.depth > 0.4; }).sort(function (a, b) { return b.x - a.x; }).slice(0, n).forEach(function (p) { p.vx = v; });
  }

  /* Where an attack begins, up the pitch: how far, and how much that varies.
     Told to be patient a side has worked its way up there first; told to be
     quick it goes from further back; and where it wins the ball back depends
     on where it goes looking for it. */
  var FROM = { build: [12, 5], wing: [24, 7], counter: [-0.5, 6.5], edge: [28, 3], through: [25, 3] };
  C.from = function (type, L) {
    var f = FROM[type], x = f ? f[0] : 28;
    if (type === 'build') x += (L.tempo < 0 ? 4 : L.tempo > 0 ? -5 : 0) + 1.5 * L.bold - 6 * L.counter;
    else if (type === 'wing') x += -3 * L.tempo + L.bold;
    else if (type === 'counter') x += (L.press > 0 ? 18 : L.press < 0 ? -3 : 0) - 4 * L.counter;
    return x;
  };
  function from(m, r, type) { var x = C.from(type, m.teams[0].look), s = FROM[type][1]; return r.range(x - s, x + s); }

  /* Put a man on a spot, already moving. */
  function put(p, x, y, vx, vy) { p.x = clamp(x, -51, 51.5); p.y = clamp(y, -33, 33); p.vx = vx || 0; p.vy = vy || 0; if (vx || vy) p.face = Math.atan2(vy, vx); }

  var SETUP = {
    // patient play around the middle of their half
    build: function (m, r) {
      var L = m.teams[0].look, y = r.range(-15, 15), x = from(m, r, 'build');
      // told to play wide it starts to one side, told to play narrow in the middle
      y = L.width > 0 ? FL.sign(y) * (10 + Math.abs(y) * 0.75) : L.width < 0 ? y * 0.45 : y;
      var c = man(m, ['CM', 'WM', 'FB'], y);
      shape(m, c, x, y); caught(m, c); clearOut(m, c, 5.5); giveBall(m, c, L.tempo > 0 ? 5.6 : L.tempo < 0 ? 2 : 3.2, -y * 0.05);
      if (L.tempo > 0) going(m, c, 3, 4.5);
    },
    // out wide with the box to aim at
    wing: function (m, r) {
      var side = r.chance(0.5) ? 1 : -1, w = m.teams[0].look.width, y = side * r.range(22 + 2.5 * w, 29 + 2 * w), x = from(m, r, 'wing'), c = man(m, ['WM', 'FB', 'CM'], y, side);
      shape(m, c, x, y); caught(m, c); clearOut(m, c, 4.6); giveBall(m, c, 4.4 + m.teams[0].look.tempo, 0);
    },
    // won deep, or further up by a side that presses, with half of theirs caught upfield
    counter: function (m, r) {
      var L = m.teams[0].look, y = r.range(-16, 16), x = from(m, r, 'counter'), c = man(m, ['CM', 'WM', 'ST'], y), T = m.teams[0].players, O = m.teams[1].players, i, q;
      // how many go with him, and how far in front of him the last men are
      var with3 = 3 + (L.bold > 0 ? 1 : 0), high = L.press > 0, room = high ? 5 : 0;
      shape(m, c, x, y);
      // stay-at-home defenders in front of him, everybody else behind the ball
      var men = O.slice(1).filter(function (p) { return !p.out; }).sort(function (a, b) { return a.depth - b.depth; }), keep = r.chance(high ? 0.3 : 0.7) ? 3 : 4;
      // the longer they have been drawn on, the fewer have stayed at home
      if (!high && (L.counter || L.press < 0 || L.bold < 0)) keep--;
      // the ones at home stand across the pitch in the order they play in
      var home = men.slice(0, keep).sort(function (a, b) { return b.flank - a.flank; });
      men.forEach(function (p) {
        var n = home.indexOf(p);
        if (n >= 0) put(p, x + r.range(15, 21) - room, (n - (keep - 1) / 2) * 11 + y * 0.35 + r.range(-2, 2), 1.5, 0);
        else put(p, x - r.range(5, 17), -p.flank * 22 + r.range(-3, 3), 4, 0);
      });
      var runners = T.slice(1).filter(function (p) { return p !== c && !p.out; }).sort(function (a, b) { return b.depth - a.depth; });
      // those who break stay in the lanes they play in
      var front = runners.slice(0, with3).sort(function (a, b) { return a.flank - b.flank; });
      for (i = 0; i < runners.length; i++) {
        q = runners[i];
        if (i < with3) put(q, x + r.range(2, 11), clamp(y * 0.3 + (front.indexOf(q) - (with3 - 1) / 2) * r.range(13, 19) * 2 / Math.max(2, with3 - 1), -29, 29), 5.5, 0);
        else put(q, Math.min(q.x, x - r.range(4, 14)), q.y, 3.5, 0);
      }
      clearOut(m, c, 5); giveBall(m, c, 6, -y * 0.05);
    },
    // a sight of goal from around twenty-five metres, with bodies about
    edge: function (m, r) {
      var y = r.range(-13, 13) * (1 + 0.3 * m.teams[0].look.width), x = from(m, r, 'edge'), c = man(m, ['CM', 'ST', 'WM'], y);
      shape(m, c, x, y); caught(m, c); clearOut(m, c, 3.8); giveBall(m, c, 2.4, -y * 0.06);
    },
    // slid in behind, one defender at his shoulder
    through: function (m, r) {
      var y = r.range(-13, 13), x = from(m, r, 'through'), c = man(m, ['ST', 'WM', 'CM'], y);
      shape(m, c, x, y);
      var men = m.teams[1].players.slice(1).filter(function (p) { return !p.out; }).sort(function (a, b) { return dist(a.x, a.y, x, y) - dist(b.x, b.y, x, y); });
      men.forEach(function (p, n) {
        if (n === 0) put(p, x - r.range(0.2, 1.8), y + (y > 0 ? -1 : 1) * r.range(2.2, 3.4), 6.4, 0);
        else if (n === 1) put(p, x + r.range(4, 8), y + (y > 0 ? -1 : 1) * r.range(5, 9), 4.5, 0);
        else if (p.x > x - 1) put(p, x - r.range(1, 9), p.y, 4.5, 0);
      });
      giveBall(m, c, 6.6, -y * 0.08); m.ball.vx = 9.5;
    },
    corner: function (m, r) {
      var side = r.chance(0.5) ? 1 : -1;
      dead(m, 'corner', F.HL - 0.3, side * (F.HW - 0.3));
    },
    freekick: function (m, r) {
      dead(m, 'freekick', F.HL - r.range(19, 29), r.range(-15, 15));
    },
    penalty: function (m) { dead(m, 'penalty', F.HL - F.SPOT, 0); }
  };

  function dead(m, type, x, y) {
    shape(m, m.teams[0].players[10], x - 6, y * 0.6);
    m.ball.x = x; m.ball.y = y;
    m.setRestart(type, 0, x, y);
    // the man the words have named is the one who takes it. Late in a shoot-out it can be the keeper
    var by = m.teams[0].players[m.chance.by];
    if (by && !by.out && (!by.gk || m.chance.once)) m.restart.taker = by;
    m.restart.out = DT;
  }

  /* Walk nobody into place for a dead ball: they are simply there. */
  C.place = function (m) {
    var R = m.restart, i, p;
    for (var t = 0; t < 2; t++) AI.think(m, t);
    for (i = 0; i < 22; i++) {
      p = m.players[i];
      if (p === R.taker || p.out) continue;
      if (p.gk) { if (p.team !== R.team) { p.x = -m.teams[p.team].dir * (F.HL - 0.6); p.y = 0; } }
      else if (R.type === 'throw' && dist(p.x, p.y, p.tx, p.ty) < 12) continue;
      else { p.x = p.tx; p.y = p.ty; }
      p.vx = p.vy = 0; p.z = 0; p.cx = p.tx; p.cy = p.ty; P.set(p, 'move'); p.face = Math.atan2(R.y - p.y, R.x - p.x);
      p.px = p.x; p.py = p.y; p.pz = 0;
    }
    p = R.taker;
    p.x = R.x - 1.2; p.y = R.y + (R.type === 'corner' || R.type === 'throw' ? FL.sign(R.y) * 0.8 : 0.4); p.vx = p.vy = 0; p.z = 0; P.set(p, 'move'); p.px = p.x; p.py = p.y;
    m.emit('cut');
  };

  /* ---------- Is it over? ---------- */

  function end(m, why) { m.chance.over = why; m.chance.overT = 0; m.emit('over', { why: why }); }

  /* Penalties nobody plays on from. One in a shoot-out is over as soon as it
     has been dealt with, one against you once the rebound has gone. */
  function spent(m, c) {
    var how = m.stats[1].saves > 0 ? 'saved' : m.woodAt ? 'post' : 'wide';
    if (m.restart) return c.taken ? how : '';
    c.taken = true;
    c.free = m.kind === 'shot' && m.kickT < 1.1 && m.ball.vx > 2 ? 0 : c.free + DT;
    return c.free > (c.once ? 0.04 : 1.8) ? how : '';
  }

  /* Seconds the other side may have the ball before the attack is over. The
     count stops while it is loose, and goes back to nothing once you win it. */
  C.LOST = 4;

  C.watch = function (m) {
    var c = m.chance, b = m.ball, o, R = m.restart;
    if (c.over) { c.overT += DT; return; }
    c.t += DT;
    if (m.phase === 'goal') { end(m, m.scoredBy === 0 ? 'goal' : 'lost'); return; }
    if (c.type === 'penalty' && (c.once || !m.isHuman(0)) && (o = spent(m, c))) { end(m, o); return; }
    if (R) {
      if (R.team === 0) { c.lost = 0; return; }
      end(m, m.caught ? 'offside' : R.type === 'goalkick' ? (m.shotAt && m.time - m.shotAt < 4 ? 'wide' : 'out') : R.type === 'throw' ? 'out' : 'lost');
      return;
    }
    if (m.kind === 'shot' && m.kickT < 0.05 && m.kicker.team === 0) m.shotAt = m.time;
    if (m.holder) { end(m, m.holder.team === 0 ? 'back' : m.shotAt && m.time - m.shotAt < 4 ? 'saved' : 'claimed'); return; }
    o = m.carrier ? m.carrier.team : -1;
    if (o === 1) c.lost += DT; else if (o === 0) c.lost = 0;
    if (c.lost > C.LOST) { end(m, 'lost'); return; }
    if (b.x < c.back && b.z < 6) { end(m, m.possTeam === 0 && o !== 1 ? 'back' : 'cleared'); return; }
    if (c.t > 60) end(m, 'time');
  };

  /* What it came to, for the match report. Players are squad indexes. */
  C.result = function (m) {
    var g = m.goals[0], s = m.stats[0], mine = m.chance.over === 'goal';
    return {
      goal: mine, why: m.chance.over, scorer: mine && g.p && g.p.team === 0 ? g.p.index : -1, assist: mine && g.assist ? g.assist.index : -1, own: !!(mine && g.own),
      shots: s.shots, onTarget: s.onTarget, saves: m.stats[1].saves, corners: s.corners, passes: s.passes, completed: s.completed,
      shooter: m.chance.over === 'offside' ? m.caught.index : m.shotBy === undefined ? -1 : m.shotBy, seconds: m.chance.t,
      booked: m.players.filter(function (p) { return p.booked && !p.def.booked && !p.out; }).map(function (p) { return { team: p.team, index: p.index }; }),
      sentOff: m.players.filter(function (p) { return p.out && !p.def.out; }).map(function (p) { return { team: p.team, index: p.index }; })
    };
  };
})(typeof window !== 'undefined' ? window : globalThis);
