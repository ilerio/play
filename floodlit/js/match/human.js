/* Turns a person's controls into player actions.

   Your man runs by himself: you say which way and he keeps going until you
   say otherwise. Kicks are aimed: hold to aim, let go to kick. Without the
   ball your men look after themselves until you have one tackle or slide.
   A control frame for one step is
     { x, y,          the way he is running, length up to 1; nothing = stand
       sprint, knock, flat out, and the moment you ask for a big touch ahead
       aim,           what you are aiming at while you hold, and for a shot how
                      hard (see A.plan)
       kick,          the same, on the step you let go
       quick,         'pass', 'lob', 'shoot' or 'overhead': the game picks the target
       flick,         a new way to go, given while the ball is on its way to him:
                      under a high one he goes up and heads it there
       cut,           a new way to go, given with the ball at his feet: across a man
                      who is close it slips past him
       bend,          a swipe across a shot of yours in the air, -1 to 1: how far to bend
                      it, more than nothing to the right of the man who hit it
       tackle,        win it on his feet, once he has got near enough
       slide,         slide in for it, now
       way }          with slide: which way, as an angle. Left out, he picks it
   The thing you hold says which way he runs on every step; keeping him
   going after a flick is ui/aimer.js's job. Everything in a frame is in
   pitch coordinates, so a recorded list of frames plays the same attack
   again. */
(function (root) {
  'use strict';
  var FL = root.FL = root.FL || {};
  var H = FL.Human = {}, P = FL.Player, A = FL.Actions, AI = FL.AI, F = FL.Pitch;
  var len = FL.len, dist = FL.dist, clamp = FL.clamp;

  H.SETTLE = 0.07;      // seconds of match time for a fully composed kick
  H.CLOSE = 0.95;       // metres: with a kick to come he keeps the ball this near
  H.REACH = 1.7;        // metres: near enough to tackle standing up
  H.CHASE = 2.5;        // seconds he keeps after the ball when told to tackle from further off
  H.NEARLY = 0.42;      // radians: a slide this near to the way of the ball is meant for the ball
  H.HOLD_UP = 110;      // how sharply a ball further off than that is held up, m/s each second

  /* How hard a shot is hit, 0 to 1, for a pull that reaches so many metres up
     the pitch, and how high it is aimed. Up and over, it goes under the bar. */
  H.SOFT = 8; H.FULL = 31;
  H.power = function (d) { return clamp((d - H.SOFT) / (H.FULL - H.SOFT), 0, 1); };
  H.height = function (power, over, dead) { return over ? 1.75 : dead === 'freekick' ? 1.8 : 0.4 + 0.8 * power; };

  H.create = function () { return { aim: null, aimT: 0, lock: 0, against: 0, target: null, dx: 1, dy: 0, moving: false, hunt: null, huntT: 0 }; };

  /* Is the ball his to play, or about to be? Then a press aims a kick;
     otherwise it goes in for a tackle. */
  H.onBall = function (m, t) {
    var p = m.ctrl[t];
    if (m.restart) return m.restart.team === t;
    if (m.carrier === p || m.holder === p) return true;
    return !m.carrier && !m.holder && (m.passTo === p || (p.eta < 0.85 && p.eta < m.bestEta[1 - t] + 0.25));
  };
  /* Is he still waiting for the ball to arrive? */
  H.waiting = function (m, t) { var p = m.ctrl[t]; return !m.restart && m.carrier !== p && m.holder !== p; };

  /* Could he try it over his own head? A high one is coming to him in front
     of goal. */
  H.canOver = function (m, t) {
    var p = m.ctrl[t];
    return !m.restart && p.st === 'move' && !p.gk && H.waiting(m, t) && H.onBall(m, t) && AI.headable(m) && dist(p.ix, p.iy, m.teams[t].dir * F.HL, 0) < 18;
  };

  H.update = function (m, t, c) {
    var T = m.teams[t], h = T.human, p, dt = FL.DT;
    if (h.lock > 0) h.lock -= dt;
    if (m.phase !== 'play') { h.aim = null; h.aimT = 0; return; }
    autoSwitch(m, t, h);
    p = m.ctrl[t];

    var mag = len(c.x, c.y), moving = mag > 0.25, dx = moving ? c.x / mag : Math.cos(p.face), dy = moving ? c.y / mag : Math.sin(p.face);
    if (c.flick) h.flick = m.kickId;      // good for this ball and no other
    bend(m, t, c);
    h.dx = dx; h.dy = dy; h.moving = moving;
    var mine = H.onBall(m, t), kick = null;
    if (c.aim && mine) { h.aim = c.aim; h.aimT += dt; } else h.aim = null;
    if (mine && c.kick) kick = Object.assign({}, c.kick, { steady: clamp(h.aimT / H.SETTLE, 0, 1) });
    if (!c.aim) h.aimT = 0;
    h.target = mine ? H.suggest(m, p, dx, dy, moving) : null;
    if (mine && c.quick) kick = c.quick === 'overhead' ? (H.canOver(m, t) ? { goal: H.corner(m, p), power: 0.6, over: true, steady: 0.5 } : null) : c.quick === 'shoot' ? { goal: H.corner(m, p), steady: 0.5 } : h.target ? { to: h.target.index, high: c.quick === 'lob', steady: 0.7 } : { x: p.x + dx * 14, y: p.y + dy * 14, high: c.quick === 'lob', steady: 0.7 };

    if (m.restart) { restart(m, t, h, p, c, kick, dx, dy, moving); return; }
    if (m.holder === p) {
      if (moving && p.st === 'move') p.face += clamp(FL.angDiff(Math.atan2(dy, dx), p.face), -0.15, 0.15);
      if (kick && p.holdT > 0.35) H.fire(m, p, kick);
      return;
    }
    if (kick) order(m, p, kick);
    if (H.asked(m, p)) {
      // a kick once asked for is not forgotten while the ball is still his
      if (p.buf && mine) p.buf.t = Math.max(p.buf.t, 0.5);
      p.knock = false;
      if (m.carrier === p) gather(m, p);
    }
    if (!mine) {
      if (c.slide) { h.hunt = null; slide(m, p, c.way); }
      if (c.tackle) { h.hunt = p; h.huntT = H.CHASE; }
      if (h.hunt && (h.hunt !== p || (h.huntT -= dt) < 0)) h.hunt = null;
      if (h.hunt && p.st === 'move' && dist(p.x, p.y, m.ball.x, m.ball.y) < H.REACH && A.standTackle(m, p)) h.hunt = null;
    } else h.hunt = null;

    /* Movement */
    if (p.st !== 'move') return;
    if (m.carrier === p) {
      p.ax = dx; p.ay = dy; p.settle = !moving;
      if (c.cut && moving) A.sidestep(m, p, dx, dy);
      if (c.knock && moving && len(p.vx, p.vy) > 2.5) p.knock = true;
      // told to turn while it runs on ahead of him, he does not leave it: it holds up and goes round with him
      if (moving && !p.knock && len(m.ball.vx, m.ball.vy) > 2.5 && Math.abs(FL.angDiff(Math.atan2(m.ball.vy, m.ball.vx), Math.atan2(dy, dx))) > H.SHARP) gather(m, p);
      A.steerWithBall(m, p, moving ? dx : 0, moving ? dy : 0, c.sprint);
      return;
    }
    p.knock = false;
    // A ball that is his to win he goes and meets by himself. Which way you
    // have him running says what he does with it: nowhere, and he kills it
    // and stands; somewhere, and his first touch takes it that way.
    if (!m.carrier && !m.holder && (mine || m.passTo === p || T.chaser === p)) {
      p.ax = dx; p.ay = dy; p.settle = !moving;
      if (mine || p.buf) AI.jumpIfNeeded(m, p);
      // but told what to do with a high one in front of goal, he attacks it
      var at = moving && !p.buf && !(h.flick === m.kickId && AI.headable(m)) ? stride(m, p, t, dx, dy) : null;
      P.goTo(m, p, at ? at.x : p.ix, at ? at.y : p.iy, c.sprint || p.eta > 0.9 || m.bestEta[1 - t] < p.eta + 0.6);
      return;
    }
    // told to tackle, he goes straight for the ball
    if (h.hunt) { P.goTo(m, p, m.ball.x + m.ball.vx * 0.25, m.ball.y + m.ball.vy * 0.25, true); return; }
    // otherwise he does what any of your men would: close down, cover, hold his place
    AI.player(m, p);
  };

  H.SHARP = 0.9;        // radians: more than this is a turn, not a change of line

  /* Is he lining up a kick, or waiting to strike one he has been told to? */
  H.asked = function (m, p) { return m.isHuman(p.team) && m.ctrl[p.team] === p && !!(m.teams[p.team].human.aim || (p.buf && p.buf.type === 'aim')); };

  /* Running flat out he can have the ball two metres and more ahead of him,
     where no foot reaches it. The moment you aim, the ball holds up for him,
     as one with backspin does, so that he is on it when you let go. */
  function gather(m, p) {
    var b = m.ball, rx = b.x - p.x, ry = b.y - p.y, d = len(rx, ry), on, close, vx, vy, l, most = H.HOLD_UP * FL.DT;
    if (d < H.CLOSE || b.z > 0.7) return;
    rx /= d; ry /= d;
    // how fast he is running on to it, and how fast the gap should shut
    on = p.vx * rx + p.vy * ry; close = Math.min(8, (d - H.CLOSE) * 9 + 1.5);
    // it stops and waits for him, near enough: it does not come rolling back
    close = Math.min(close, Math.max(0, on) + 1.5);
    vx = p.vx - rx * close - b.vx; vy = p.vy - ry * close - b.vy; l = len(vx, vy);
    if (l > most) { vx *= most / l; vy *= most / l; }
    b.vx += vx; b.vy += vy; m.pathDirty = true;
  }

  /* Told which way to go with it, he does not come back to the ball: he
     lets it run and takes it as far along that way as is still safely his. */
  function stride(m, p, t, dx, dy) {
    var path = m.path, opp = m.bestEta[1 - t], sp = P.topSpeed(m, p, true) * 0.94, best = p.ix * dx + p.iy * dy + 0.5, at = null;
    for (var i = 0; i < FL.Ball.PATH_N; i++) {
      var q = path[i], when = i * FL.Ball.PATH_DT - m.pathAge;
      if (when < p.eta) continue;
      if (when > opp - 0.3 || Math.abs(q.x) > F.HL - 1.5 || Math.abs(q.y) > F.HW - 1.5) break;
      if (q.z > 1.15 || dist(q.x, q.y, p.x, p.y) - 0.55 > sp * Math.max(0, when - 0.12)) continue;
      var s = q.x * dx + q.y * dy;
      if (s > best) { best = s; at = q; }
    }
    return at;
  }

  /* Slide in the way he is told. Nobody points to the degree, so when the
     ball is near and more or less that way he goes for the ball. Not told
     which way: for the ball, or the way he is facing if it is nowhere near. */
  function slide(m, p, way) {
    var b = m.ball, at = dist(p.x, p.y, b.x, b.y) < 7 ? Math.atan2(b.y + b.vy * 0.22 - p.y, b.x + b.vx * 0.22 - p.x) : undefined;
    A.slide(m, p, way === undefined || (at !== undefined && Math.abs(FL.angDiff(at, way)) < H.NEARLY) ? at : way);
  }

  /* Kick now if the ball is in reach, otherwise remember it for the next
     touch: that is how first-time passes, volleys and headers work. */
  function order(m, p, aim) {
    if (m.carrier === p && A.canKick(m, p) && p.st === 'move') H.fire(m, p, aim);
    else p.buf = { type: 'aim', aim: aim, t: m.carrier === p ? 0.5 : 1.5 };
  }

  H.fire = function (m, p, aim) {
    var ok = A.kick(m, p, aim), h = m.teams[p.team].human;
    if (ok && m.passTo && !m.passTo.gk && m.passTo.team === p.team) { m.ctrl[p.team] = m.passTo; h.lock = 0.5; h.against = 0; }
    return ok;
  };

  /* The man a tap would find: near the way you are pointing and free. */
  H.suggest = function (m, p, dx, dy, pointing) {
    var T = m.teams[p.team], best = null, bs = -9, a = Math.atan2(dy, dx), fwd = T.dir;
    for (var i = 0; i < 11; i++) {
      var q = T.players[i];
      if (q === p || q.out || q.gk || q.st === 'fall' || m.isOff(q)) continue;
      var x = q.x + q.vx * 0.5, y = q.y + q.vy * 0.5, d = dist(x, y, p.x, p.y);
      if (d < 3 || d > (m.restart && m.restart.type === 'throw' ? 20 : 34)) continue;
      var off = Math.abs(FL.angDiff(Math.atan2(y - p.y, x - p.x), a));
      if (pointing && off > 1.3) continue;
      var s = A.lane(m, p, x, y, 20) * 0.7 + clamp(A.nearestOpp(m, q, x, y) / 7, 0, 1) * 0.3 + (x - p.x) * fwd * 0.008 - off * (pointing ? 0.75 : 0.16) - Math.abs(d - 14) * 0.012;
      if (s > bs) { bs = s; best = q; }
    }
    return best;
  };

  /* The corner a quick shot goes for: away from the keeper. */
  H.corner = function (m, p) {
    var k = m.teams[1 - p.team].players[0], side = k.y > p.y * 0.2 ? -1 : 1;
    return { y: side * 2.7, z: 0.6 };
  };

  /* Nerves: with a dead ball in front of goal the mark drifts about, and you
     have to pick your moment. Better strikers hold it steadier. */
  H.sway = function (m) {
    var R = m.restart;
    if (!R || !R.ready || R.kick || (R.type !== 'penalty' && R.type !== 'freekick')) return { y: 0, z: 0 };
    var a = (R.type === 'penalty' ? 1.0 : 0.65) * (1.3 - R.taker.n.shooting), t = R.readyT, q = R.taker.index;
    return { y: a * (0.75 * Math.sin(t * 2.3 + q) + 0.35 * Math.sin(t * 4.1 + q * 2)), z: a * 0.55 * Math.sin(t * 3.1 + q * 1.7) };
  };

  /* ---------- Bending a shot ---------- */

  /* Swipe across a shot while it is in the air and it bends that way. It is
     not aimed for you: the ball leaves the line it was on, so one hit at the
     corner and bent further goes wide. The earlier, the further it goes, and
     better strikers of a ball get more out of it.
     least + more of his touch: the most side spin on top of what it has;
     quick: how fast it takes; until: seconds after the kick that it can still
     be done. */
  H.CURL = { least: 0.3, more: 0.3, quick: 14, until: 1.5 };
  H.touch = function (p) { return 0.6 * p.n.shooting + 0.4 * p.n.dribbling; };

  /* Is there a shot of theirs to bend? One struck with the foot, that nobody
     and nothing has touched since. A penalty is settled when it is hit. */
  H.canBend = function (m, t) {
    var k = m.kicker, b = m.ball;
    return m.kind === 'shot' && !!k && k.team === t && m.lastTouch === k && !m.nodded && m.phase === 'play' && !m.carrier && !m.holder && !m.restart && m.pen !== m.kickId && m.kickT < H.CURL.until
      && b.x * m.teams[t].dir < F.HL && len(b.vx, b.vy) > 8 && !(m.woodAt && m.time - m.woodAt < m.kickT);
  };

  /* How far a shot in the air has been told to bend, 0 if it has not been. */
  H.bent = function (m) { return m.swerve && m.swerve.id === m.kickId ? m.swerve.to : 0; };

  /* It keeps bending as it was told to after the finger has gone. */
  function bend(m, t, c) {
    var b = m.ball, w = m.swerve, K = H.CURL;
    if (!H.canBend(m, t)) return;
    if (c.bend !== undefined) {
      if (!w || w.id !== m.kickId) w = m.swerve = { id: m.kickId, p: m.kicker, base: b.side, to: 0 };
      w.to = clamp(c.bend, -1, 1);
    }
    if (!w || w.id !== m.kickId) return;
    b.side += (w.base + w.to * (K.least + K.more * H.touch(w.p)) - b.side) * Math.min(1, K.quick * FL.DT);
    m.pathDirty = true;
  }

  /* ---------- Dead balls ---------- */

  function restart(m, t, h, p, c, kick, dx, dy, moving) {
    var R = m.restart;
    if (R.team !== t || R.taker !== p) {
      AI.player(m, p);
      return;
    }
    if (!R.ready || R.kick) return;
    var look = h.aim && (h.aim.goal ? { x: m.teams[t].dir * F.HL, y: h.aim.goal.y } : h.aim.to >= 0 ? m.teams[t].players[h.aim.to] : h.aim);
    var quick = R.type === 'throw' ? 0.2 : 0.12;
    if (look && R.type !== 'penalty') p.face += clamp(FL.angDiff(Math.atan2(look.y - R.y, look.x - R.x), p.face), -quick, quick);
    if (kick) {
      if (kick.goal) { var s = H.sway(m); kick.goal = { y: kick.goal.y + s.y, z: Math.max(0.1, kick.goal.z + s.z) }; }
      kick.steady = 1;
      if (R.type === 'freekick' || R.type === 'penalty') R.kick = function () { H.fire(m, p, kick); };
      else H.fire(m, p, kick);
    } else if (R.readyT > 20) AI.takeRestart(m, p);
  }

  /* ---------- Choosing which player you are ---------- */

  function rankFor(m, t, p) {
    var b = m.ball, gx = -m.teams[t].dir * F.HL, s = p.eta;
    if (p.st !== 'move') s += 0.8;
    // being goal-side matters more than being a step nearer
    if (m.possTeam !== t && dist(p.x, p.y, gx, 0) > dist(b.x, b.y, gx, 0) + 1) s += 0.55;
    return s;
  }

  function switchPlayer(m, t, h, forced) {
    var T = m.teams[t], cur = m.ctrl[t], best = null, bs = 1e9;
    for (var i = 0; i < 11; i++) {
      var p = T.players[i];
      if (p.gk || p.out || (forced && p === cur)) continue;
      var s = rankFor(m, t, p);
      if (s < bs) { bs = s; best = p; }
    }
    if (best && best !== cur) { m.ctrl[t] = best; h.lock = forced ? 1.1 : 0.45; h.against = 0; }
  }

  function autoSwitch(m, t, h) {
    var cur = m.ctrl[t], T = m.teams[t];
    if (m.restart && m.restart.team === t) { m.ctrl[t] = m.restart.taker; return; }
    if (m.holder && m.holder.team === t) { m.ctrl[t] = m.holder; return; }
    if (m.carrier && m.carrier.team === t) { if (m.carrier !== cur) { m.ctrl[t] = m.carrier; h.lock = 0.2; } return; }
    if (cur.gk || cur.out) { switchPlayer(m, t, h, true); h.lock = 0; return; }
    if (h.lock > 0 || h.aim) return;
    if (m.passTo && m.passTo.team === t && m.passTo === cur) return;
    // drop a player who is clearly out of it, but not for a small gain
    var best = 1e9;
    for (var i = 0; i < 11; i++) if (!T.players[i].gk && !T.players[i].out) best = Math.min(best, rankFor(m, t, T.players[i]));
    var margin = m.carrier || m.holder ? 0.95 : 0.4;
    if (rankFor(m, t, cur) > best + margin) switchPlayer(m, t, h, false);
  }
})(typeof window !== 'undefined' ? window : globalThis);
