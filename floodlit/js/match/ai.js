/* Match AI: team shape, who presses, covers, marks, supports and runs,
   and what the man on the ball decides to do. */
(function (root) {
  'use strict';
  var FL = root.FL = root.FL || {};
  var AI = FL.AI = {}, P = FL.Player, A = FL.Actions, F = FL.Pitch;
  var clamp = FL.clamp, len = FL.len, dist = FL.dist;

  /* Difficulty changes how quickly and how well the AI thinks. It never
     touches speed, stamina or attributes. */
  AI.LEVEL = [
    { think: 0.85, react: 0.90, noise: 0.52, tackle: 0.05, pressGap: 7.0, gk: 0.23, loose: 1.3, read: -0.14, see: 0.48, fooled: 1 },
    { think: 0.52, react: 0.46, noise: 0.25, tackle: 0.36, pressGap: 3.1, gk: 0.06, loose: 0.5, read: -0.05, see: 0.27, fooled: 1 },
    { think: 0.20, react: 0.10, noise: 0.05, tackle: 0.95, pressGap: 1.1, gk: -0.08, loose: 0, read: 0.10, see: 0.20, fooled: 1 },
    // nobody's opponent: your own team-mates, and two computer sides. A good passer's ball does not
    // take them in (fooled, see A.FEINT): that is for the side you play against, and the wide view,
    // where the computer plays both sides and your tactics are to be seen, goes on as it did
    { think: 0.36, react: 0.26, noise: 0.13, tackle: 0.50, pressGap: 2.3, gk: 0.02, loose: 0.1, read: 0, see: 0.24, fooled: 0 }
  ];

  var THINK = 0.1;      // seconds between a team's thoughts

  /* ---------- Reading the ball ---------- */

  /* Nobody sets off for a pass the instant it is struck: the other side has
     to see where it is going first. Weaker sides take longer over it, and
     men who read the game well are quicker. A good passer's ball along the
     ground takes them longer still (A.disguise). Seconds still to go. */
  AI.unread = function (m, p) {
    if (!m.kicker || m.kicker.team === p.team || (m.kind !== 'pass' && m.kind !== 'lob')) return 0;
    var L = AI.LEVEL[m.teams[p.team].level];
    return Math.max(0, L.see * (1.2 - 0.4 * p.n.positioning) + (m.kind === 'pass' ? A.FEINT.late * L.fooled * A.disguise(m.kicker) : 0) - m.kickT);
  };

  /* In front of either goal a high ball is there to be headed. Anywhere else
     men wait for it to come down. */
  AI.headable = function (m) { return m.path.air && Math.abs(m.ball.x + m.ball.vx) > F.HL - 26; };

  /* A man of yours who has been told nothing about the high ball coming to him.
     He is there to bring it down and keep it, not to head it on to nobody.
     Deep in your own half they still head it clear. */
  AI.untold = function (m, p) {
    if (!m.isHuman(p.team) || p.gk || p.buf || p.x * m.teams[p.team].dir < -22) return false;
    var h = m.teams[p.team].human;
    return m.ctrl[p.team] !== p || !(h.aim || h.flick === m.kickId);
  };

  /* Soonest point each player can meet the ball. */
  AI.intercept = function (m, p) {
    var b = m.ball, sp = P.topSpeed(m, p, p.energy > 0.15) * 0.94, c = m.carrier;
    if (c && c !== p) {
      var lx = b.x + c.vx * 0.3, ly = b.y + c.vy * 0.3;
      p.ix = lx; p.iy = ly; p.eta = 0.1 + dist(lx, ly, p.x, p.y) / sp;
      return;
    }
    var path = m.path, zmax = AI.headable(m) ? 2.2 : 1.15;
    var late = p.st === 'move' ? 0.12 : p.st === 'fall' ? 1.0 : 0.45;
    late += AI.unread(m, p);
    for (var i = 0; i < FL.Ball.PATH_N; i++) {
      var q = path[i], t = i * FL.Ball.PATH_DT - m.pathAge;
      if (t < 0 || q.z > zmax) continue;
      if (dist(q.x, q.y, p.x, p.y) - 0.55 <= sp * Math.max(0, t - late)) { p.ix = q.x; p.iy = q.y; p.eta = t; return; }
    }
    var e = path[FL.Ball.PATH_N - 1];
    p.ix = e.x; p.iy = e.y; p.eta = Math.max(3.2, late + dist(e.x, e.y, p.x, p.y) / sp);
  };

  AI.readBall = function (m) {
    m.bestEta = [9, 9]; m.bestEtaOut = [9, 9];
    for (var i = 0; i < m.players.length; i++) {
      var p = m.players[i];
      AI.intercept(m, p);
      if (m.early && m.passTo !== p && m.isEarly(p)) p.eta += 4;      // not his to go for
      if (p.eta < m.bestEta[p.team]) m.bestEta[p.team] = p.eta;
      if (!p.gk && p.eta < m.bestEtaOut[p.team]) m.bestEtaOut[p.team] = p.eta;
    }
  };

  /* How dangerous it is to have the ball at (x,y), 0..1. */
  function threat(T, x, y) {
    var u = x * T.dir, d = len(F.HL - u, y), ang = clamp((F.HL - u + 2) / (Math.abs(y) + 4), 0.25, 1);
    return 0.72 * Math.exp(-d / 13) * ang + 0.26 * (u + F.HL) / (2 * F.HL);
  }
  AI.threat = threat;

  /* ---------- Lanes ---------- */

  /* Where each man belongs across the pitch, from one touchline to the other.
     On paper a midfielder often stands right in front of a defender. On the
     grass he stands in the gap beside him, so that the two are not forever in
     each other's way. */
  function lanes(T) {
    T.players.forEach(function (p) {
      p.lane = p.flank;
      if (p.gk || p.depth < 0.2 || p.depth > 0.6) return;
      var near = null, d = 0.12;
      T.players.forEach(function (q) { if (!q.gk && q.depth < 0.2 && Math.abs(q.flank - p.flank) < d) { d = Math.abs(q.flank - p.flank); near = q; } });
      if (near) p.lane = near.flank + 0.13 * (d > 0.05 ? FL.sign(p.flank - near.flank) : p.flank > 0.05 ? -1 : 1);
    });
  }

  /* Two partners with the same job who have crossed over trade places instead
     of both running back past each other. */
  var PLACE = ['flank', 'lane', 'depth', 'lx', 'ly', 'tvx', 'tvy'];
  function trade(T) {
    for (var i = 1; i < 11; i++) for (var j = i + 1; j < 11; j++) {
      var p = T.players[i], q = T.players[j], n, v;
      if (p.pos !== q.pos || p.duty !== q.duty || p.out || q.out || p.run || q.run || Math.abs(p.depth - q.depth) > 0.25) continue;
      if ((p.y - q.y) * (p.lane - q.lane) * T.dir >= 0 || Math.abs(p.y - q.y) < 1.5) continue;
      for (n = 0; n < PLACE.length; n++) { v = p[PLACE[n]]; p[PLACE[n]] = q[PLACE[n]]; q[PLACE[n]] = v; }
    }
  }

  /* Whose ball is it? A side believes it once it has lasted a moment, and
     when the ball has only just changed hands it wants longer: in a scramble
     both sides hold their ground and wait to see who comes out with it. */
  function settle(m, T) {
    var w = m.carrier || m.holder || m.passTo, has = w ? (w.team === T.index ? 1 : 0) : T.have;
    T.flux = Math.max(0, T.flux - THINK * 0.3);
    if (has === T.have) { T.turnT = 0; return; }
    T.turnT += THINK;
    if (!m.holder && T.turnT < 0.5 + 0.5 * Math.min(2, T.flux)) return;
    T.have = has; T.turnT = 0; T.flux++;
  }

  /* However each of them leans, men near each other keep their order across
     the pitch. Whoever has the ball, goes to it or is on a run is excused. */
  function keepLanes(m, T) {
    var i, j, n, a, b, c, s, over, wa, wb;
    // the rest make a little room for the man who has gone to the ball
    c = T.chaser;
    if (c && c !== m.carrier) for (i = 1; i < 11; i++) {
      a = T.players[i];
      if (a === c || !give(m, T, a) || Math.abs(a.tx - c.x) > 13) continue;
      s = a.lane > c.lane ? T.dir : -T.dir; over = 3 - (a.ty - c.y) * s;
      if (over > 0) a.ty = clamp(a.ty + s * Math.min(over, 5), -31.5, 31.5);
    }
    for (n = 0; n < 3; n++) for (i = 1; i < 11; i++) {
      a = T.players[i]; wa = give(m, T, a);
      if (wa) for (j = i + 1; j < 11; j++) {
        b = T.players[j]; wb = give(m, T, b);
        if (!wb || Math.abs(a.tx - b.tx) > 13) continue;
        s = b.lane > a.lane || (b.lane === a.lane && b.depth > a.depth) ? T.dir : -T.dir;
        over = clamp(Math.abs(a.lane - b.lane) * 14, 3, 5) - (b.ty - a.ty) * s;
        if (over <= 0) continue;
        a.ty = clamp(a.ty - s * over * wa / (wa + wb), -31.5, 31.5); b.ty = clamp(b.ty + s * over * wb / (wa + wb), -31.5, 31.5);
      }
    }
  }
  function give(m, T, p) { return p.out || p === T.chaser || p === m.carrier || p === m.passTo || p.job === 'run' ? 0 : p.job === 'mark' && p.tight ? 0.5 : 1; }

  /* ---------- Team thinking, ten times a second ---------- */

  /* Both sides play as a block: ten men in their formation, sliding up, down
     and across the pitch with the ball, each in his own lane. Nearly
     everything a man does is a few steps away from his place in it, so the
     side moves together and comes back together. */
  AI.think = function (m, t) {
    var T = m.teams[t], O = m.teams[1 - t], dir = T.dir, b = m.ball, i, p, q, lv = AI.LEVEL[T.level];
    var own = m.possTeam === t, bu = b.x * dir;
    T.own = own;

    // their last outfield defender, measured in our attacking direction
    var last = -99, deep = 99;
    for (i = 0; i < 11; i++) {
      q = O.players[i];
      if (q.gk || q.out) continue;
      if (q.x * dir > last) last = q.x * dir;
      // and the one of theirs who will soonest be nearest our goal
      if (m.carrier ? !m.isOff(q) : !m.isEarly(q)) deep = Math.min(deep, (q.x + q.vx * 0.5) * dir);
    }
    T.line = Math.max(last, bu, 0);
    T.off = m.offside ? m.offLine(t) : 99;

    /* The block follows the ball at a pace men can keep up with: up the
       pitch together at a steady run, back towards their own goal as fast as
       it takes. The ball has to be properly won before the shape changes,
       and then it changes over a few seconds, not at a stroke. */
    if (T.players[1].lane === undefined) lanes(T);
    var fresh = T.refU === undefined || !!m.restart || Math.abs(bu - T.refU) > 45, c = m.carrier;
    if (fresh) { T.refU = bu; T.refY = b.y; T.have = T.mix = own ? 1 : 0; T.flux = T.turnT = T.hot = 0; T.was = own; }
    else {
      settle(m, T);
      // A little slack, so that a touch or a jink does not have ten men
      // shuffling, and a lot of it against the grain: a side with the ball
      // does not back off for one pass played backwards, and a side without
      // it does not come charging out. Better sides squeeze up sooner.
      var du = bu - T.refU, dy = b.y - T.refY, fwd = T.have ? 1.5 : 2.5 + 4 * lv.react, bwd = T.have ? 7 : 1.5;
      du = du > fwd ? du - fwd : du < -bwd ? du + bwd : 0; dy = dy > 2.5 ? dy - 2.5 : dy < -2.5 ? dy + 2.5 : 0;
      // In a scramble, the ball going from one side to the other and back,
      // the block stays put: only running back to defend is not held up.
      T.hot = Math.max(0, T.hot - THINK * 0.25) + (T.was !== own ? 1 : 0); T.was = own;
      var calm = clamp(2 - T.hot, 0.2, 1);
      T.refU += T.have ? clamp(du, -0.2 * calm, 0.5 * calm) : clamp(du, -0.85, 0.25 * calm); T.refY += clamp(dy, -0.4 * calm, 0.4 * calm);
      T.mix += clamp(T.have - T.mix, -0.03 * calm, 0.03 * calm);
    }
    var ru = T.refU, ry = T.refY, k = T.mix, L = T.look;
    // with the ball: stretched. Without it: narrow, and squeezed up as it nears the goal
    // (a side that throws men forward pins the other one back, and one that keeps them at home draws it out)
    var backA = clamp(ru - 22 + L.lineA, -38, 10 + Math.max(0, L.lineA) * 0.6), ahead = Math.max(0, L.lineD) * clamp((ru + 26) / 22, 0, 1), backD = clamp(ru - 15 + ahead + Math.min(0, L.lineD) - 1.5 * O.look.bold, -40, 2 + ahead);
    // (when the back line stays at home the front men do not come back with it)
    // (holding a line high up is for when the ball is a long way off: near its own goal every side drops back)
    var lenA = 33 + 0.8 * Math.max(0, -L.lineA), lenD = 32 + L.lenD - clamp((-14 - ru) * 0.5, 0, 13), halfA = 21.5 + Math.min(0, L.halfA), halfD = 15 + L.halfD;

    /* Without the ball the back line is one line. It drops off, a moment
       late, in front of anybody running at it, so that a man is not left
       level with nothing but grass behind him; but only so far. */
    var want = Math.max(Math.min(backD, deep - 0.3), backD - 12, -F.HL + 5.5);
    if (fresh || T.dline === undefined) T.dline = want;
    else {
      // it drops at once and steps up at a jog, and not for every yard
      var gap = want - T.dline;
      if (gap > 0) gap = Math.max(0, gap - 1.5);
      T.dline += clamp(gap * THINK / (0.12 + 0.5 * lv.react), -0.9, 0.3);
    }

    var back = FL.lerp(T.dline, backA, k), length = FL.lerp(lenD, lenA, k), half = FL.lerp(halfD, halfA, k), shift = FL.lerp(0.5, 0.22, k);
    if (m.restart && m.restart.type === 'kickoff') { back = -34; length = 31; half = 24; shift = 0; k = 0; }
    if (!m.restart) trade(T);
    var up = k * clamp((ru + 20) / 10, 0, 1), screen = Math.max(ru - 3, back + 5);
    for (i = 0; i < 11; i++) {
      p = T.players[i];
      if (p.gk) continue;
      var u = back + p.depth * length, y = p.lane * half * dir + ry * shift;
      // told to play wide, it is the wide men who go wider: the rest are wanted in the middle
      if (L.halfA > 0) y += FL.sign(p.lane) * clamp((Math.abs(p.lane) - 0.35) / 0.3, 0, 1) * L.halfA * k * dir;
      // without the ball the midfield stays between it and the back line while it can
      if (p.depth > 0.2 && p.depth <= 0.8 && u > screen) u = FL.lerp(screen, u, k);
      // the full-back on the ball's side goes up in support
      if (p.pos === 'FB') u += 9 * k * clamp(ru / 8, 0, 1) * clamp(p.flank * dir * ry / 6, 0, 1);
      u += (p.duty.go || 0) * up; if (p.pos === 'FB' || (p.depth > 0.2 && p.depth <= 0.8)) u += L.join * up; if (p.duty.tuck) y = FL.lerp(y, y * p.duty.tuck, up);
      if (own && p.depth > 0.4) u = Math.min(u, T.line - 0.8);
      // a man who has made a run stays up there until the rest catch him up
      if (p.adv) { if (!T.have || (p.adv.t -= THINK) <= 0) p.adv = null; else u = Math.max(u, Math.min(p.adv.u, F.HL - 7)); }
      p.sx = clamp(u, -46, 47) * dir; p.sy = clamp(y, -31.5, 31.5);
      drift(p);
      p.tx = p.sx; p.ty = p.sy; p.job = 'shape'; p.had = p.mark; p.mark = null;
      if (p.rest > 0) p.rest -= THINK;
    }
    if (m.restart) { AI.setPiece(m, t); return; }

    /* Who goes to the ball. */
    var human = m.isHuman(t) ? m.ctrl[t] : null, best = null, be = 9;
    for (i = 0; i < 11; i++) {
      p = T.players[i];
      if (p.gk || p.out || p.st === 'fall') continue;
      // the man whose part of the pitch it is, unless another is clearly nearer
      var e = p.eta - (T.chaser === p ? 0.3 : 0) + (own ? 0 : 0.05 * Math.max(0, Math.abs(p.sy - b.y) - 4));
      if (e < be) { be = e; best = p; }
    }
    // the human's man is the first defender whenever he is close enough
    if (human && !own && !human.gk && human.eta < be + 0.3) best = human;
    T.chaser = m.holder ? null : best;

    if (own) { attack(m, T, O); onside(m, T); keepLanes(m, T); return; }

    /* Cover: one man between the ball and the goal, behind the challenge.
       A midfielder for choice: the back line keeps its shape if it can. */
    var gx = -dir * F.HL, gd = dist(b.x, b.y, gx, 0) || 1, off = clamp(gd * 0.3, 3, 7);
    var cx = b.x + (gx - b.x) / gd * off, cy = b.y + (0 - b.y) / gd * off, cov = null, cd = 14;
    for (i = 0; i < 11; i++) {
      p = T.players[i];
      if (p.gk || p.out || p === best || p.st === 'fall') continue;
      var d = dist(p.x, p.y, cx, cy) * 0.5 + dist(p.sx, p.sy, cx, cy) * 0.5 + (p.depth > 0.8 ? 5 : 0) + (p.depth < 0.2 && gd > 30 ? 5 : 0) - (T.cover === p ? 2.5 : 0);
      if (d < cd) { cd = d; cov = p; }
    }
    // not for a ball that may be won straight back: then everybody holds
    if (T.have) cov = null;
    T.cover = cov;
    // at an angle, from his own side, so that the two do not get mixed up
    if (cov) { cov.tx = cx; cov.ty = cy + (best ? clamp((cov.sy - best.sy) * 0.5, -3, 3) : 0); cov.job = 'cover'; }

    /* A side that presses sends two more, one from either side of the ball, so
       that there is nowhere to go with it. Not near its own goal, where
       they are wanted at home. */
    var hunt = [];
    if (L.press > 0 && gd > 42) {
      hunt = T.players.filter(function (p) { return !p.gk && !p.out && p !== best && p !== cov && p.pos !== 'CB' && p.st !== 'fall' && dist(p.sx, p.sy, b.x, b.y) < 30; }).sort(function (p, q) { return dist(p.x, p.y, b.x, b.y) - dist(q.x, q.y, b.x, b.y); }).slice(0, 2);
      if (hunt.length > 1 && hunt[0].y > hunt[1].y) hunt.reverse();
      hunt.forEach(function (p, n) { p.tx = b.x + 1.2 * dir; p.ty = clamp(b.y + (hunt.length < 2 ? FL.sign(p.y - b.y) : n * 2 - 1) * 4.5, -32, 32); p.job = 'cover'; });
    }

    /* Everybody else keeps his place and looks after his own patch: he leans
       towards whoever has come into it, and only around his own box does he
       get properly tight. Out in the field the back line stays a line. */
    var taken = [];
    for (i = 0; i < 11; i++) {
      p = T.players[i];
      if (p.gk || p.out || p === best || p === cov || hunt.indexOf(p) >= 0 || (p.depth > 0.8 && L.press <= 0)) continue;
      var mk = null, ms = 10;
      for (var j = 0; j < 11; j++) {
        q = O.players[j];
        if (q.gk || q.out || q === m.carrier || taken.indexOf(q) >= 0) continue;
        var s = dist(q.x + q.vx * 0.3, q.y + q.vy * 0.3, p.sx, p.sy) - threat(O, q.x, q.y) * 5 - (p.had === q ? 1.5 : 0);
        if (s < ms) { ms = s; mk = q; }
      }
      if (!mk) continue;
      taken.push(mk);
      var qd = dist(mk.x, mk.y, gx, 0) || 1, box = qd < 22, tight = box ? 1.8 : 2.8, w = box ? 0.62 : qd < 42 ? 0.34 : 0.15, reach = box ? 6 : 3.5;
      // better sides get tighter, and better defenders tighter still
      w *= (0.75 + 0.25 * p.n.positioning) * (1.25 - 0.45 * lv.react);
      // pressing, whoever is anywhere near the ball goes right up to his man; sitting off, he lets him have it
      if (!box && L.press > 0 && dist(p.sx, p.sy, b.x, b.y) < 26) { w = Math.max(w, 0.8); reach = 10; tight = 1.5; } else if (!box && L.press < 0) w *= 0.5;
      var bx = b.x - mk.x, by = b.y - mk.y, bl = len(bx, by) || 1;
      var mx = mk.x + mk.vx * 0.2 + (gx - mk.x) / qd * tight + bx / bl * 0.7;
      var my = mk.y + mk.vy * 0.2 + (0 - mk.y) / qd * tight + by / bl * 0.7;
      var ox = (mx - p.sx) * w, oy = (my - p.sy) * w, ol = len(ox, oy);
      if (ol > reach) { ox *= reach / ol; oy *= reach / ol; }
      if (p.depth < 0.2 && !box) ox = 0;
      p.tx = p.sx + ox; p.ty = p.sy + oy; p.job = 'mark'; p.mark = mk; p.tight = box;
    }
    keepLanes(m, T);
  };

  /* In possession the shape does most of the work: there is a man either
     side, one behind and one beyond wherever the ball goes. On top of that
     the two nearest show for a pass, and now and then somebody goes. */
  function attack(m, T, O) {
    var b = m.ball, dir = T.dir, r = m.rng, c = m.carrier || m.passTo || m.holder, i, p, running = 0, x, y, s;
    if (!c || c.team !== T.index) return;
    var free = [], bu = b.x * dir;
    for (i = 0; i < 11; i++) {
      p = T.players[i];
      if (p.gk || p.out || p === c) { p.run = null; continue; }
      if (p.run) {
        // a run is over when its time is up or he has got there. He does not
        // trot back: he waits where he has got to, and has a breather
        // (one who got to their line and was never given it has not run far, and soon goes again)
        if (p.run.t <= 0 || p.st !== 'move' || dist(p.x, p.y, p.run.x, p.run.y) < 1.5) { p.rest = p.run.held ? r.range(0.7, 1.6) : r.range(2.5, 4.5); p.run = null; p.adv = { u: p.x * dir, t: r.range(4, 6) }; }
        else { running++; p.tx = p.run.x; p.ty = p.run.y; p.job = 'run'; }
      }
      if (!p.run) free.push(p);
    }

    /* The break: half their side caught the wrong side of the ball. Then
       nobody waits his turn: the front men all go at once. */
    var behind = 0;
    for (i = 0; i < 11; i++) { p = O.players[i]; if (!p.gk && !p.out && p.x * dir > bu + 1) behind++; }
    T.brk = T.have && bu > -28 && bu < 32 && behind <= (T.brk ? 6 : 5);
    // and a side that waits for it goes as soon as it wins the ball, whoever is back
    if (T.look.counter && T.have && T.mix < 0.9 && bu < 30) T.brk = true;

    /* Runs beyond their line: one at a time, a second once the first is
       under way, each man straight up his own lane. */
    T.runWait = (T.runWait || 0) - THINK;
    if (m.carrier && m.holdT > 0.25 && T.have && running < (T.brk ? 3 : 2) + (T.look.bold > 0 ? 1 : 0) && (T.runWait <= 0 || T.brk) && bu > -30) {
      var who = null, ws = 0.25, wx = 0, wy = 0;
      for (i = 0; i < free.length; i++) {
        p = free[i];
        var keen = (p.pos === 'ST' ? 1 : p.pos === 'WM' ? 0.85 : p.pos === 'CM' ? 0.36 : p.pos === 'FB' ? 0.16 : 0) * (p.duty.run === undefined ? 1 : Math.min(2.2, p.duty.run));
        if (keen <= 0 || p.rest > 0 || p.energy < 0.3 || p.x * dir < bu - 14) continue;
        var ux = clamp(Math.max(T.line, p.x * dir) + r.range(7, 12), 0, F.HL - 6);
        if (ux - p.x * dir < 6) continue;
        var out = Math.abs(p.sy) > 15 && !p.duty.tuck, ly = out && ux < 36 ? p.sy * 0.97 : p.sy * (bu > 12 ? 0.55 : 0.75), by = ly, bs = -9;
        // the gap near his lane, and not the one a team-mate is already heading for
        for (var g = -1; g <= 1; g++) {
          y = clamp(ly + g * 4.5, -30, 30); s = clamp(A.nearestOpp(m, p, ux * dir, y) / 7, 0, 1) - Math.abs(g) * 0.12;
          for (var h = 0; h < 11; h++) if (T.players[h].run && dist(T.players[h].run.x, T.players[h].run.y, ux * dir, y) < 8) s -= 0.6;
          if (s > bs) { bs = s; by = y; }
        }
        s = keen * (0.6 + 0.8 * p.n.positioning) + bs * 0.5 + r.range(0, 0.35);
        if (s > ws) { ws = s; who = p; wx = ux * dir; wy = by; }
      }
      // in a single attack there is no time to wait for the right moment
      var often = T.brk ? 1 : (m.chance ? 0.55 : 0.2) * (1 + 0.3 * T.look.bold) * (1 + 0.35 * T.look.tempo) * (bu > 12 ? 1.5 : 1);
      if (who && r.chance(often)) {
        who.run = { t: r.range(2.2, 3.0) + (T.brk ? 0.8 : 0), x: wx, y: wy };
        who.tx = wx; who.ty = wy; who.job = 'run';
        free.splice(free.indexOf(who), 1);
        T.runWait = r.range(1.1, 1.9);
      }
    }

    /* Showing for it: a few steps off his place, to where the pass is on. */
    free.sort(function (a, d) { return dist(a.sx, a.sy, c.x, c.y) - dist(d.sx, d.sy, c.x, c.y); });
    var used = [], shown = 0;
    for (i = 0; i < free.length && shown < 2 && T.have; i++) {
      p = free[i];
      if (p.pos === 'CB' && bu > 5) continue;
      var best = -9, px = p.sx, py = p.sy, pick = 0;
      for (var n = 0; n < 7; n++) {
        var a = n * FL.TAU / 6;
        x = p.sx + (n ? Math.cos(a) * 4 : 0); y = p.sy + (n ? Math.sin(a) * 4 : 0);
        var far = dist(x, y, c.x, c.y);
        if (Math.abs(x) > F.HL - 3 || Math.abs(y) > F.HW - 2 || far < 6 || far > 24) continue;
        if (p.depth > 0.4 && x * dir > Math.min(T.line + 0.5, T.off - 0.3)) continue;
        s = A.lane(m, c, x, y, 18) * 0.7 + clamp(A.nearestOpp(m, p, x, y) / 7, 0, 1) * 0.45 + threat(T, x, y) * 0.7 - (n ? 0.06 : 0);
        for (var v = 0; v < used.length; v++) if (dist(x, y, used[v].x, used[v].y) < 7) s -= 0.5;
        // having picked a spot he sticks with it unless another is clearly better
        if (p.spot === n) s += 0.24;
        if (s > best) { best = s; px = x; py = y; pick = n; }
      }
      p.spot = pick; shown++;
      used.push({ x: px, y: py });
      p.tx = px; p.ty = py; p.job = 'support';
    }
    for (; i < free.length; i++) free[i].spot = 0;

    // wide attack: get bodies into the box for the cross
    if (bu > 28 && Math.abs(b.y) > 13) {
      var spots = [[F.HL - 6, -FL.sign(b.y) * 4], [F.HL - 9, FL.sign(b.y) * 2.2], [F.HL - 15, -FL.sign(b.y) * 1], [F.HL - 9, -FL.sign(b.y) * 9]], cnt = 0, most = T.look.width > 0 ? 4 : 3;
      var fw = T.players.filter(function (q) { return q !== c && !q.gk && !q.out && q.depth > 0.4; });
      fw.sort(function (q, w) { return w.x * dir - q.x * dir + (w.depth - q.depth) * 12; });
      for (i = 0; i < fw.length && cnt < most; i++) {
        p = fw[i];
        p.tx = spots[cnt][0] * dir; p.ty = spots[cnt][1]; p.job = 'run'; p.run = null; cnt++;
      }
    }
  }

  /* Nobody waits where the ball cannot be played to him. A man on a run goes
     as far as their line and hangs on it, a step or two back, so that he is
     moving when it comes; the moment you aim he goes right up to it. Once the
     ball is on its way whoever was onside may go where he likes. One who has
     got beyond the line comes back, and does not dawdle. */
  AI.HANG = 1.7;        // metres short of the line
  function onside(m, T) {
    var c = m.carrier || m.holder, dir = T.dir, h = T.human, i, p, lim, n = T.index;
    if (!m.offside) return;
    for (i = 1; i < 11; i++) {
      p = T.players[i];
      if (p.out || p === c || (!c && !m.isEarly(p))) continue;
      lim = T.off - (p.job !== 'run' ? 0.7 : m.isHuman(n) && h.aim ? 0.15 : AI.HANG);
      if (p.tx * dir <= lim) continue;
      p.tx = lim * dir; if (p.run) p.run.held = true;
      if (p.x * dir > T.off + 0.1) p.job = 'onside';
    }
  }

  /* Where everyone stands for a dead ball. */
  AI.setPiece = function (m, t) {
    var T = m.teams[t], R = m.restart, dir = T.dir, i, p, own = R.team === t, b = m.ball;
    if (R.type === 'penalty') { penaltySpots(m, T, R, own); return; }
    if (R.type === 'freekick' && dist(R.x, R.y, m.teams[R.team].dir * F.HL, 0) < 42) { freeKickSpots(m, T, R, own); return; }
    if (R.type === 'corner') {
      var side = FL.sign(R.y), end = R.x, inn = -FL.sign(R.x);
      var att = [[5.2, -3.2], [6.5, 1.2], [9.5, -6], [10.5, 3.5], [15, -1], [19, 5]];
      var list = T.players.filter(function (q) { return !q.gk && !q.out && q !== R.taker; });
      list.sort(function (a, d) { return d.n.heading - a.n.heading; });
      // each of their best headers has a man goal side of him, a step nearer the ball
      var slack = own ? 0 : AI.LEVEL[T.level].loose, dfn = att.map(function (a, k) { return [a[0] - 0.65 - slack * (k % 2 ? 1 : 0.5), a[1] + 0.5 - slack * 0.7]; }).concat([[1.6, 3.4], [12.5, 8]]);
      var count = own ? 6 : 8, spots = own ? att : dfn;
      for (i = 0; i < list.length; i++) {
        p = list[i];
        if (i < count) { p.tx = end + inn * spots[i][0]; p.ty = side * spots[i][1]; p.job = 'mark'; }
        else if (own) { p.tx = end + inn * (28 + (i - count) * 9); p.ty = side * ((i % 2) * 18 - 6); }
        else { p.tx = end + inn * (24 + (i - count) * 16); p.ty = side * 8; }
      }
      return;
    }
    if (R.type === 'throw' && own) {
      if (!R.near) R.near = throwMen(T, R);
      R.near.forEach(function (q) { q.p.tx = q.x; q.p.ty = q.y; q.p.job = 'support'; });
      // and nobody else stands where they are going
      T.players.forEach(function (o) {
        if (o.gk || o.out || o === R.taker || R.near.some(function (q) { return q.p === o; })) return;
        R.near.forEach(function (q) { var x = o.tx - q.x, y = o.ty - q.y, d = len(x, y); if (d < 3) { if (d < 0.1) { x = -dir; y = 0; d = 1; } o.tx = q.x + x / d * 3; o.ty = q.y + y / d * 3; } });
      });
    }
    // keep the other side at a respectful distance
    var min = R.type === 'throw' ? 3.5 : R.type === 'kickoff' ? F.CIRCLE + 0.4 : R.type === 'goalkick' ? 18 : 9.15;
    for (i = 0; i < 11; i++) {
      p = T.players[i];
      if (p === R.taker || p.gk) continue;
      if (R.type === 'kickoff') {
        if (p.tx * dir > -0.8) p.tx = -0.8 * dir;
        if (own && p === R.mate) { p.tx = -0.6 * dir; p.ty = 3.4; }
      }
      if (own) continue;
      var dx = p.tx - R.x, dy = p.ty - R.y, d = len(dx, dy);
      if (d < min) { if (d < 0.1) { dx = -dir; dy = 0; d = 1; } p.tx = R.x + dx / d * min; p.ty = clamp(R.y + dy / d * min, -33, 33); }
    }
  };

  /* Three men come to help at a throw-in. Who goes where is settled once, so
     that they walk the least between them. Settled afresh at every thought,
     two who came level kept trading places and ran into each other. */
  function throwMen(T, R) {
    var men = T.players.filter(function (q) { return !q.gk && !q.out && q !== R.taker; }).sort(function (a, d) { return dist(a.x, a.y, R.x, R.y) - dist(d.x, d.y, R.x, R.y); }).slice(0, 3);
    var sp = [[-6, 7], [7, 6], [1, 13]].map(function (s) { return { x: clamp(R.x + s[0] * T.dir, -49, 49), y: R.y - FL.sign(R.y) * s[1] }; }), best = null, bs = 1e9;
    [[0, 1, 2], [0, 2, 1], [1, 0, 2], [1, 2, 0], [2, 0, 1], [2, 1, 0]].forEach(function (o) {
      var s = 0; men.forEach(function (q, i) { var d = dist(q.x, q.y, sp[o[i]].x, sp[o[i]].y); s += d * d; });
      if (s < bs) { bs = s; best = o; }
    });
    return men.map(function (q, i) { return { p: q, x: sp[best[i]].x, y: sp[best[i]].y }; });
  }

  /* Everybody but the taker and the keeper waits outside the box, or on the
     halfway line when it is a shoot-out. */
  function penaltySpots(m, T, R, own) {
    var s = FL.sign(R.x), n = 0;
    for (var i = 1; i < 11; i++) {
      var p = T.players[i];
      if (p === R.taker || p.out) continue;
      if (m.chance && m.chance.once) { p.tx = s * 0.5; p.ty = (own ? 1 : -1) * (2 + n * 0.95); p.job = 'mark'; n++; continue; }
      var a = (n - 4) * 0.21 + (own ? 0.05 : -0.05), d = F.CIRCLE + 1.4 + (n % 3) * 1.5;
      p.tx = R.x - s * Math.cos(a) * Math.max(d, 7.2 + (n % 2)); p.ty = Math.sin(a) * d * 1.5; p.job = 'mark'; n++;
      if (n > 7) { p.tx = s * 12; p.ty = own ? 8 : -8; }
    }
  }

  /* A wall across the near half of the goal, and bodies in the box. */
  function freeKickSpots(m, T, R, own) {
    var att = m.teams[R.team], gx = att.dir * F.HL, d = dist(R.x, R.y, gx, 0), i, n = 0, p;
    var men = T.players.filter(function (q) { return !q.gk && !q.out && q !== R.taker; });
    var near = FL.sign(R.y || 1), line = Math.max(R.x * att.dir + 9.5, Math.min(F.HL - 10, R.x * att.dir + 13));
    if (!own) {
      var size = d < 22 ? 5 : d < 28 ? 4 : d < 34 ? 3 : 1, a = Math.atan2(near * 2.1 - R.y, gx - R.x), px = -Math.sin(a), py = Math.cos(a);
      men.sort(function (q, w) { return dist(q.x, q.y, R.x, R.y) - dist(w.x, w.y, R.x, R.y); });
      men.forEach(function (q) { q.wall = false; });
      for (i = 0; i < size && i < men.length; i++) {
        p = men[i]; var k = (i - (size - 1) / 2) * 0.62;
        p.tx = R.x + Math.cos(a) * 9.15 + px * k; p.ty = R.y + Math.sin(a) * 9.15 + py * k; p.job = 'mark'; p.wall = true;
      }
      men = men.slice(size);
    }
    men.sort(function (q, w) { return w.n.heading - q.n.heading; });
    var ys = [0, 5, -5, 9.5, -9.5, 14], most = own ? 5 : 6;
    for (i = 0; i < men.length; i++) {
      p = men[i];
      if (n < most) { p.tx = att.dir * (line + (own ? -0.7 : 0.6)); p.ty = clamp(ys[n] - near * 2 + (own ? 1.2 : 0), -20, 20); p.job = 'mark'; n++; }
      else { p.tx = att.dir * (own ? 4 + 6 * (i % 2) : R.x * att.dir - 8); p.ty = (i % 2 ? 1 : -1) * 9; }
    }
  }

  /* ---------- Individual players, every step ---------- */

  AI.player = function (m, p) {
    if (p.out) return;
    if (p.gk) { FL.Keeper.update(m, p); return; }
    if (p.run) p.run.t -= FL.DT;
    if (p.st !== 'move') { return; }
    if (m.carrier === p) { AI.carrier(m, p); return; }
    var T = m.teams[p.team], c = m.carrier;
    if (!m.restart && !m.holder && (c || !AI.unread(m, p))) {
      if (!c && (m.passTo === p || (T.chaser === p && !(m.passTo && m.passTo.team === p.team)))) { chase(m, p); return; }
      if (!c && T.chaser === p && p.eta < 0.6 && m.passTo !== p && m.passTo && m.passTo.eta > p.eta + 0.5) { chase(m, p); return; }
      if (c && c.team !== p.team && T.chaser === p) { press(m, p, c); return; }
      // the wall jumps, or most of it does
      if (p.wall && m.kickT < 0.1) { p.wall = false; if (m.kind === 'shot' && r2(m)) A.jump(p); }
      if (c && c.team !== p.team && T.cover === p && dist(p.x, p.y, m.ball.x, m.ball.y) < 1.9) { challenge(m, p, c); }
      // his man is not the only one who goes up for a high ball: so does anybody it is about to pass over
      if (!c && m.ball.z > 1.3) AI.jumpIfNeeded(m, p, p.job !== 'mark');
    }
    follow(m, p);
  };

  function r2(m) { return m.rng.chance(0.75); }

  /* How fast each man's spot is itself moving, as the block slides with the
     ball. A jump to a different spot does not count as movement. */
  function drift(p) {
    var x = (p.tx - p.lx) / THINK, y = (p.ty - p.ly) / THINK, v = len(x, y);
    if (!(v < 14)) { x = y = 0; } else if (v > 6) { x *= 6 / v; y *= 6 / v; }
    p.tvx += (x - p.tvx) * 0.25; p.tvy += (y - p.tvy) * 0.25;
    p.lx = p.tx; p.ly = p.ty;
  }

  /* A new spot has to hold for a moment before he believes in it, the way a
     real player takes time to react. Without this men dither between two.
     Weaker sides take longer; the covering man never hesitates. */
  function commit(m, p) {
    var now = m.restart || p.job === 'run' || p.job === 'cover' || p.job === 'onside';
    if (!now && dist(p.tx, p.ty, p.cx, p.cy) >= 3 && (p.cT += FL.DT) < 0.08 + 0.4 * AI.LEVEL[m.teams[p.team].level].react) return;
    p.cx = p.tx; p.cy = p.ty; p.cT = 0;
  }

  /* Keep station: move along with his spot, and drift back to it when he is
     off it. A few steps out is nothing to hurry about; what matters is that
     ten men move the same way at the same time. */
  function follow(m, p) {
    commit(m, p);
    var dx = p.cx - p.x, dy = p.cy - p.y, d = len(dx, dy), sprint, top;
    if (p.job === 'run') { p.idle = false; P.goTo(m, p, p.cx, p.cy, p.energy > 0.12); return; }
    if (p.job === 'onside') { p.idle = false; P.goTo(m, p, p.cx, p.cy, d > 3 && p.energy > 0.3); return; }
    if (m.restart) {
      if (d < (p.idle ? 1.6 : 0.6)) { P.stop(p); p.idle = true; return; }
      p.idle = false; P.goTo(m, p, p.cx, p.cy, d > 12, d > 6 ? 1.15 : 0.9);
      return;
    }
    // how hard he works to get back: gently when close, properly when it matters
    var keen = p.job === 'cover' || (p.job === 'mark' && p.tight) ? 1.6 : clamp(0.45 + (d - 3) * 0.12, 0.45, 1.3);
    var vx = p.tvx + dx * keen, vy = p.tvy + dy * keen, v = len(vx, vy);
    // Nothing to do: stand. He neither stops nor sets off again for a
    // moment's change of mind, only once it has lasted: a man who stands
    // and starts and stands again looks lost.
    if (p.idle) {
      p.waitT = v >= 1.5 ? (p.waitT || 0) + FL.DT : 0;
      if (p.waitT < 0.16 && v < 3.2) { P.stop(p); return; }
    } else if (v < 0.6) {
      p.waitT = (p.waitT || 0) + FL.DT;
      if (p.waitT > 0.22) { P.stop(p); p.idle = true; p.waitT = 0; return; }
    } else p.waitT = 0;
    /* He does not double back for the sake of a few steps: he slows up and
       lets the rest come to him. Going back to defend is another matter. */
    var way = p.way || 0, home = vx * m.teams[p.team].dir < 0 && !m.teams[p.team].have;
    if (keen < 1.6 && vx * way < 0 && Math.abs(dx) < (home ? 2 : 3.5) * (1 + clamp(m.teams[p.team].hot - 1, 0, 1.5))) { vx = 0; v = Math.abs(vy); if (v < 0.6) { P.stop(p); return; } }
    if (Math.abs(p.vx) > 1.2) p.way = p.vx > 0 ? 1 : -1;
    p.idle = false;
    top = P.topSpeed(m, p, false);
    // flat out only to get back goal-side or to keep up with a break
    sprint = v > top * 1.08 && p.energy > 0.3 && (d > 7 || p.job === 'mark' || p.job === 'cover');
    if (sprint) top = P.topSpeed(m, p, true);
    P.go(m, p, vx, vy, sprint, Math.min(1, v / top));
  }

  /* Go and meet a loose or passed ball, thinking about the next move. */
  function chase(m, p) {
    var T = m.teams[p.team], b = m.ball, dir = T.dir, r = m.rng, opp = m.bestEta[1 - p.team];
    p.settle = false;
    P.goTo(m, p, p.ix, p.iy, p.eta > 0.25 && (opp < p.eta + 0.9 || p.eta > 1.4) && p.energy > 0.05);
    AI.jumpIfNeeded(m, p);

    // which way to take the first touch: upfield, away from the nearest man
    var o = nearestMan(m, p), ax = dir, ay = -p.y * 0.012;
    if (o && dist(o.x, o.y, p.ix, p.iy) < 5) { var dx = p.ix - o.x, dy = p.iy - o.y, l = len(dx, dy) || 1; ax = ax * 0.5 + dx / l; ay += dy / l; }
    var al = len(ax, ay) || 1; p.ax = ax / al; p.ay = ay / al;

    // first-time decisions once the ball is nearly there
    var u = p.ix * dir, dg = dist(p.ix, p.iy, dir * F.HL, 0);
    if (p.eta < 0.4 && !p.buf && p.firstKick !== m.kickId) {
      p.firstKick = m.kickId;
      if (dg < 18 && Math.abs(p.iy) < 13 && r.chance(0.40 + 0.35 * A.pressure(m, p) - (dg > 14 ? 0.2 : 0))) p.buf = { type: 'shoot', power: r.range(0.35, 0.7), t: 0.7 };
      else if (u < -30 && Math.abs(p.iy) < 20 && opp < p.eta + 0.7 && r.chance(0.7)) p.buf = { type: 'clear', t: 0.7 };
    }
  }

  /* Is a high one he is to put at goal better met with his boot, over his own
     head? Your man does it when you say so, or when he has been told to shoot
     and has his back to goal. The others only now and then, the good ones.
     Gives the shot, or null. */
  AI.BACK = 1.9;        // radians: this far round from the goal is his back to it
  AI.overhead = function (m, p) {
    var T = m.teams[p.team], gx = T.dir * F.HL, dg = dist(p.x, p.y, gx, 0), bf = p.buf, aim = bf && bf.type === 'aim' && bf.aim.goal ? bf.aim : null;
    if (p.gk || !m.path.air || dg > 20 || m.ball.z < 1) return null;
    if (aim && aim.over) return aim;
    if (dg > 15 || Math.abs(FL.angDiff(Math.atan2(-p.y, gx - p.x), p.face)) < AI.BACK) return null;
    if (aim) return aim;
    if ((bf && bf.type !== 'shoot') || AI.untold(m, p) || (m.isHuman(p.team) && m.ctrl[p.team] === p)) return null;
    if (p.tried !== m.kickId) { p.tried = m.kickId; p.dares = m.rng.chance(0.5 * A.acrobat(p) - 0.1); }
    return p.dares ? { goal: FL.Human.corner(m, p) } : null;
  };

  /* Leave the ground early enough to meet a high ball. */
  AI.jumpIfNeeded = function (m, p, aside) {
    var i = Math.round((0.2 + m.pathAge) / FL.Ball.PATH_DT), q = m.path[i];
    if (p.st !== 'move' || !q || m.carrier) return;
    var over = AI.overhead(m, p);
    if (over) {
      q = m.path[Math.round((A.OVER_IN + m.pathAge) / FL.Ball.PATH_DT)];
      if (q && q.z > A.OVER_LOW && q.z < A.OVER_HIGH && dist(q.x, q.y, p.x + p.vx * A.OVER_IN * 0.8, p.y + p.vy * A.OVER_IN * 0.8) < 0.85) A.goOver(m, p, over, { x: q.x, y: q.y, z: q.z });
      return;
    }
    // told nothing he lets it come down to him, unless somebody is there to take it off his head
    if (AI.untold(m, p) && A.nearestOpp(m, p, q.x, q.y) > 2.6) return;
    if (q.z > 1.75 && q.z < (aside ? 2.45 : 2.62) && m.ball.z > 1.3 && dist(q.x, q.y, p.x + p.vx * 0.2, p.y + p.vy * 0.2) < (aside ? 0.75 : 0.95)) A.jump(p);
  };

  function nearestMan(m, p) {
    var opp = m.teams[1 - p.team].players, bd = 99, best = null;
    for (var i = 0; i < 11; i++) { var d = dist(opp[i].x, opp[i].y, p.x, p.y); if (d < bd) { bd = d; best = opp[i]; } }
    return best;
  }

  /* Close down the man on the ball from the goal side, then challenge. */
  function press(m, p, c) {
    var T = m.teams[p.team], b = m.ball, lv = AI.LEVEL[T.level], gx = -T.dir * F.HL;
    var d = dist(p.x, p.y, b.x, b.y), gd = dist(b.x, b.y, gx, 0) || 1, deep = gd > 62;
    var stand = d > 4 ? 0.6 : (deep ? lv.pressGap + 1.5 : gd < 25 ? 0.5 : lv.pressGap * (0.6 + 0.5 * Math.sin(m.time * 1.7 + p.id)));
    var ex = b.x + c.vx * clamp(d * 0.09, 0.1, 0.55), ey = b.y + c.vy * clamp(d * 0.09, 0.1, 0.55);
    // pressing high he goes right to him wherever it is; sitting off he stands between him and the goal until it gets dangerous
    var way = T.look.press, off = way < 0 && gd > 38;
    if (way > 0 && d <= 4) stand *= 0.6; else if (off) stand = 6.5;
    stand = Math.max(0.35, stand);
    P.goTo(m, p, ex + (gx - ex) / gd * stand, ey + (0 - ey) / gd * stand, d > 2.6 && p.energy > 0.12 && (off ? d > 12 : !deep || way > 0 || p.energy > 0.6));
    challenge(m, p, c);
  }

  function challenge(m, p, c) {
    if (p.actT > 0 || m.holdT < 0.4) return;
    var T = m.teams[p.team], b = m.ball, lv = AI.LEVEL[T.level], r = m.rng, d = dist(p.x, p.y, b.x, b.y), gap = dist(c.x, c.y, b.x, b.y);
    if (d < 1.5 && b.z < 0.6) {
      var rate = lv.tackle * (gap > 1.0 ? 5 : 1.1) * (0.6 + 0.6 * p.n.tackling);
      if (r.chance(rate * FL.DT)) A.standTackle(m, p);
    } else if (d < 2.7 && len(c.vx, c.vy) > 5) {
      // last-ditch slide, mostly when the man is getting away towards goal
      var away = (c.x - p.x) * c.vx + (c.y - p.y) * c.vy > 0, gd = dist(b.x, b.y, -T.dir * F.HL, 0);
      if (r.chance((away ? 0.9 : 0.25) * lv.tackle * (gd < 35 ? 1 : 0.4) * FL.DT)) A.slide(m, p);
    }
  }

  /* ---------- The man on the ball ---------- */

  AI.carrier = function (m, p) {
    var T = m.teams[p.team], lv = AI.LEVEL[T.level];
    if (p.ownKick !== m.gainId) { p.ownKick = m.gainId; // near goal there is no time to admire the view
      var hot = dist(p.x, p.y, T.dir * F.HL, 0) < 22;
      p.thinkT = lv.react * m.rng.range(0.4, 1.2) * (hot ? 0.6 : 1) + (hot ? 0 : (1 - A.pressure(m, p)) * m.rng.range(0.1, 0.7)); p.plan = null; pickRun(m, p); }
    p.thinkT -= FL.DT;
    if (p.thinkT <= 0) { p.thinkT = lv.think * m.rng.range(0.7, 1.3); decide(m, p, lv); if (m.carrier !== p) return; }
    if (p.plan) {
      // chosen kick waits until the ball is at his foot
      if (A.canKick(m, p) && (m.holder === p || A.atFoot(m, p))) { var plan = p.plan; p.plan = null; if (plan()) return; }
    }
    A.steerWithBall(m, p, p.dx || T.dir, p.dy || 0, p.dash && p.energy > 0.1);
  };

  /* Best direction to carry the ball. Returns its score. */
  function pickRun(m, p) {
    var T = m.teams[p.team], opp = m.teams[1 - p.team].players, best = -9, base = threat(T, p.x, p.y), r = m.rng, clear = 0;
    for (var k = 0; k < 16; k++) {
      var a = k / 16 * FL.TAU, dx = Math.cos(a), dy = Math.sin(a), x = p.x + dx * 6, y = p.y + dy * 6;
      if (Math.abs(x) > F.HL - 0.6 || Math.abs(y) > F.HW - 1) continue;
      var room = 9;
      for (var i = 0; i < 11; i++) {
        var o = opp[i], rx = o.x + o.vx * 0.25 - p.x, ry = o.y + o.vy * 0.25 - p.y, s = clamp(rx * dx + ry * dy, 0, 8), h = len(rx - dx * s, ry - dy * s) + s * 0.22;
        if (h < room) room = h;
      }
      var turn = Math.abs(FL.angDiff(a, p.face));
      var sc = (threat(T, x, y) - base) * 5.2 + clamp(room / 5, 0, 1.1) * 0.5 - turn * 0.05 + r.range(0, 0.04) - (Math.abs(y) > 30 ? 0.08 : 0);
      if (sc > best) { best = sc; p.dx = dx; p.dy = dy; clear = room; }
    }
    p.dash = clear > 2.8 && p.dx * T.dir > 0.2;
    return best;
  }

  function decide(m, p, lv) {
    var T = m.teams[p.team], O = m.teams[1 - p.team], b = m.ball, r = m.rng, dir = T.dir, gx = dir * F.HL;
    var here = threat(T, p.x, p.y), press = A.pressure(m, p), i, q, d;
    var noise = function () { return r.gauss() * lv.noise * 0.5; };
    var runScore = 0.40 + pickRun(m, p) * 0.44 - press * 0.18 * (1.2 - p.n.dribbling) + noise();
    // with the box in front of him a man should go at it, not turn away
    if (p.x * dir > 14 && dist(p.x, p.y, gx, 0) > 13) runScore += 0.07;
    var best = runScore, act = null;

    /* Shoot? */
    var dg = dist(p.x, p.y, gx, 0), open = Math.abs(FL.angDiff(Math.atan2(F.GOAL_HW - p.y, gx - p.x), Math.atan2(-F.GOAL_HW - p.y, gx - p.x)));
    if (dg < 31) {
      var block = 1;
      for (i = 0; i < 11; i++) {
        q = O.players[i];
        if (q.gk) continue;
        var rx = q.x - p.x, ry = q.y - p.y, ux = (gx - p.x) / dg, uy = -p.y / dg, s = rx * ux + ry * uy;
        if (s > 0.4 && s < dg && Math.abs(rx * uy - ry * ux) < 0.5 + s * 0.07) block *= 0.80;
      }
      var sc = (open * 2.0 + 0.50) * block * (0.78 + 0.36 * p.n.shooting) + (dg < 12 ? 0.15 : 0) + noise();
      if (dg > 20) sc -= (dg - 20) * 0.048;
      if (sc > best) {
        best = sc;
        act = function () {
          var k = O.players[0], side = k.y > (p.y * 0.25) ? -1 : 1;
          if (r.chance(0.28)) side = -side;
          return A.shoot(m, p, side * r.range(1.8, 3.3), r.range(0.2, 1.7), clamp(0.50 + dg * 0.016 + r.range(-0.12, 0.14), 0.4, 0.9), 0);
        };
      }
    }

    /* Pass? */
    for (i = 0; i < 11; i++) {
      q = T.players[i];
      if (q === p || q.st !== 'move' || m.isOff(q)) continue;
      var ld = q.run ? 0.95 : 0.6, qx = q.x + q.vx * ld, qy = q.y + q.vy * ld;
      d = dist(qx, qy, p.x, p.y);
      if (d < 4 || d > 36 || Math.abs(qx) > F.HL - 1 || Math.abs(qy) > F.HW - 0.5) continue;
      var room = clamp(A.nearestOpp(m, q, qx, qy) / 6, 0, 1), gain = threat(T, qx, qy) - here;
      var turn = Math.abs(FL.angDiff(Math.atan2(qy - p.y, qx - p.x), p.face));
      if (q.gk && (press < 0.6 || p.x * dir > -15)) continue;
      var safe = A.lane(m, p, qx, qy, 20);
      var ps = 0.02 + safe * 0.30 + gain * (gain > 0 ? 3.0 : 2.0) * safe + room * 0.15 + press * 0.16 * safe - (1 - safe) * 0.46 - turn * 0.03 - Math.max(0, d - 20) * 0.007 - (q.gk ? 0.12 : 0) + noise();
      if (T.lastFrom === q && gain < 0.02) ps -= 0.07;
      if (ps > best) { best = ps; act = passTo(m, p, q, lv, 0); }
      // slide a runner in behind
      if (q.run) {
        var sp = A.throughSpot(m, p, q);
        if (sp && sp.margin > -0.12) {
          var ts = 0.46 + sp.margin * 0.35 + (threat(T, sp.x, sp.y) - here) * 2.6 + (p.n.passing - 0.5) * 0.12 + noise();
          if (ts > best) { best = ts; act = intoSpace(m, p, q, lv, sp); }
        }
      }
      // over the top, or a switch, when the ground route is shut
      if (d > 15 && safe < 0.6 && !q.gk) {
        var ls = (qx * dir > 34 ? -0.34 : -0.20) + room * 0.26 + gain * 1.8 + press * 0.12 - Math.max(0, d - 28) * 0.012 + (p.n.passing - 0.5) * 0.12 + noise();
        if (ls > best) { best = ls; act = lobTo(m, p, q, lv); }
      }
    }

    /* Cross? */
    var u = p.x * dir;
    if (u > 27 && Math.abs(p.y) > 11) {
      for (i = 0; i < 11; i++) {
        q = T.players[i];
        if (q === p || q.gk || q.x * dir < F.HL - 17 || Math.abs(q.y) > 11 || m.isOff(q)) continue;
        var cs = 0.34 + clamp((u - 30) / 40, 0, 0.35) + clamp(A.nearestOpp(m, q) / 6, 0, 1) * 0.16 + q.n.heading * 0.12 + noise();
        if (cs > best) { best = cs; act = crossTo(m, p, q); }
      }
    }

    /* Under the cosh near his own goal: get rid of it. */
    if (u < -30 && press > 0.65 && best < 0.42) act = function () { return A.clear(m, p, dir * 0.8, FL.sign(p.y) * 0.6); };
    p.plan = act;
  }

  function passTo(m, p, q, lv, through) {
    return function () { m.teams[p.team].lastFrom = p; return A.pass(m, p, q, 0, 0, { through: through }); };
  }
  function intoSpace(m, p, q, lv, sp) {
    return function () { m.teams[p.team].lastFrom = p; return A.pass(m, p, q, 0, 0, { x: sp.x, y: sp.y }); };
  }
  function lobTo(m, p, q, lv) {
    return function () { m.teams[p.team].lastFrom = p; return A.lob(m, p, q, 0, 0, {}); };
  }
  function crossTo(m, p, q) {
    return function () { return A.lob(m, p, q, 0, 0, { z: 1.75, cross: true }); };
  }
  AI.crossTo = crossTo;

  /* Which way to head one clear: up the pitch or out to the side, to where none
     of the other side is waiting for it. Weaker sides do not see so well who is. */
  AI.CLEAR = { wide: 1.25, ways: 11, see: 9, mate: 0.35, up: 2, far: 13 };
  function clearing(m, p) {
    var C = AI.CLEAR, T = m.teams[p.team], us = T.players, them = m.teams[1 - p.team].players, far = A.clearing(p), lv = AI.LEVEL[T.level], best = null, bs = -1e9, k, i, a, x, y, s, near, mate;
    for (k = 0; k < C.ways; k++) {
      a = (k / (C.ways - 1) * 2 - 1) * C.wide; x = m.ball.x + T.dir * Math.cos(a) * far; y = m.ball.y + Math.sin(a) * far; near = mate = C.far;
      for (i = 1; i < 11; i++) {
        if (!them[i].out) near = Math.min(near, dist(them[i].x + them[i].vx * 0.4, them[i].y + them[i].vy * 0.4, x, y));
        if (us[i] !== p && !us[i].out) mate = Math.min(mate, dist(us[i].x + us[i].vx * 0.4, us[i].y + us[i].vy * 0.4, x, y));
      }
      s = near - C.mate * mate + C.up * Math.cos(a) + m.rng.gauss() * lv.noise * C.see;
      if (s > bs) { bs = s; best = a; }
    }
    return { want: 'clear', dx: T.dir * Math.cos(best), dy: Math.sin(best) };
  }

  /* What to do with a header when nobody human is asking. */
  AI.headerChoice = function (m, p) {
    var T = m.teams[p.team], dir = T.dir, u = p.x * dir, dg = dist(p.x, p.y, dir * F.HL, 0);
    if (dg < 13.5 && Math.abs(p.y) < 12) return { want: 'shoot', dx: dir * (F.HL - u), dy: m.rng.range(-3, 3) - p.y };
    if (u < -22) return clearing(m, p);
    return { want: 'pass', dx: dir, dy: m.rng.range(-0.8, 0.8) };
  };

  /* Take a throw-in, corner, goal kick or kick-off. */
  AI.takeRestart = function (m, p) {
    var R = m.restart, T = m.teams[p.team], r = m.rng, i, q, best = null, bs = -9;
    if (R.type === 'goalkick') { FL.Keeper.distribute(m, p); return; }
    if (R.type === 'penalty' || (R.type === 'freekick' && dist(R.x, R.y, T.dir * F.HL, 0) < 29 && Math.abs(R.y) < 17)) {
      var ps = r.chance(0.5) ? 1 : -1, pen = R.type === 'penalty';
      R.kick = function () { A.shoot(m, p, ps * r.range(1.6, 3.1), pen ? r.range(0.2, 1.5) : r.range(1.2, 2.2), pen ? r.range(0.5, 0.75) : 0.45, 0); };
      return;
    }
    // a free kick near enough is swung in, as from a corner
    if (R.type === 'corner' || (R.type === 'freekick' && p.x * T.dir > 18)) {
      for (i = 0; i < 11; i++) {
        q = T.players[i];
        if (q === p || q.gk || q.out || dist(q.x, q.y, T.dir * F.HL, 0) > 17 || m.isOff(q)) continue;
        var s = q.n.heading + clamp(A.nearestOpp(m, q) / 4, 0, 1) * 0.6 + r.range(0, 0.7);
        if (s > bs) { bs = s; best = q; }
      }
      A.lob(m, p, best, -FL.sign(R.x) * 0.2, -FL.sign(R.y), { z: 1.85, range: 30, cross: true });
      return;
    }
    for (i = 0; i < 11; i++) {
      q = T.players[i];
      var d = dist(q.x, q.y, p.x, p.y);
      if (q === p || q.gk || q.out || d < 3 || d > (R.type === 'throw' ? 17 : 26) || m.isOff(q)) continue;
      s = A.lane(m, p, q.x, q.y, 12) + clamp(A.nearestOpp(m, q) / 6, 0, 1) * 0.7 + threat(T, q.x, q.y) - d * 0.01 + r.range(0, 0.3);
      if (R.type === 'kickoff' && q === R.mate) s += 0.6;
      if (s > bs) { bs = s; best = q; }
    }
    A.pass(m, p, best, T.dir, 0);
  };
})(typeof window !== 'undefined' ? window : globalThis);
