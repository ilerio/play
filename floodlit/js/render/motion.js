/* Decides how each player is moving, one simulation step at a time: which
   gait, which part of the stride, and which way the body is turned; and for
   kicks, tackles and headers, which kind it is, off which foot, and when.

   It watches the match and never changes it. All it keeps is its own notes
   on each player, so the same match always animates the same way. */
(function (root) {
  'use strict';
  var FL = root.FL = root.FL || {};
  var G = FL.Gaits, K = FL.Strikes, DT = FL.DT, clamp = FL.clamp, len = FL.len, turn = FL.angDiff;
  var EIGHTH = Math.PI / 4;

  // speeds at which each gait gives way to the next, in metres a second
  var UP = { walk: 2.2, jog: 4.4, run: 7.0, sprint: 99 }, NEXT = { walk: 'jog', jog: 'run', run: 'sprint' }, PREV = { sprint: 'run', run: 'jog', jog: 'walk' };
  var SLACK = 0.35;
  var STAND = 1.0;      // metres a second: slower than this he is standing over the ball, not running with it
  var BACK = 0.12;      // seconds before a kick that is known to be coming that the leg goes back

  function Motion(m) {
    this.notes = m.players.map(function (p) {
      return {
        x: p.x, y: p.y, body: p.face, dir: dirOf(p.face), dirT: 9, last: -1, kick: 9,
        gait: null, gaitT: 0, phase: G.frac(p.id * 0.381), was: 0, dist: 0, steps: 0,
        hx: 1, hy: 0, moving: false, stillT: 9, watch: false, watchT: 9, lead: 0, hot: 0, pivot: 0,
        st: 'move', from: 'move', foot: 'R', set: 9, thrown: 9, tx: 0, ty: 0, act: null, load: false, met: -1, spin: 0, flick: false, nod: false, land: 0, low: false, lx: 0, ly: 0, lz: 0, lx0: 0, ly0: 0, lz0: 0
      };
    });
    this.notes.forEach(function (s) { s.was = s.phase; });
  }
  FL.Motion = Motion;

  function dirOf(a) { return ((Math.round(a / EIGHTH) % 8) + 8) % 8; }

  /* The same, but he keeps the way he is already drawn if it is nearly right. */
  function keepDir(s, a) { return Math.abs(turn(a, s.dir * EIGHTH)) < EIGHTH / 2 + 0.17 ? s.dir : dirOf(a); }

  Motion.prototype.of = function (p) { return this.notes[p.id]; };

  /* due: seconds until the kick you asked for, where that is known, which is
     when an attack is shown again (ui/attack.js). Otherwise nobody can tell. */
  Motion.prototype.step = function (m) {
    var due = this.due === undefined ? 9 : this.due;
    for (var i = 0; i < m.players.length; i++) one(m, m.players[i], this.notes[i], due);
  };

  function sideOf(p, x, y, a) { return (y - p.y) * Math.cos(a) - (x - p.x) * Math.sin(a); }

  /* The foot he would use: the one on that side of him if it is clearly to
     one side, else the one that is off the ground, else his better one. */
  function pick(p, s, side) {
    if (Math.abs(side) > 0.09) return side > 0 ? 'R' : 'L';
    if (G.DEFS[s.gait]) return s.phase < 0.5 ? 'R' : 'L';
    return p.id % 4 === 1 ? 'L' : 'R';
  }

  /* How he stands to send a ball at x, y off in direction out: which way he
     is drawn, and with which foot. It is the foot on the side of him the ball
     is on, as he is drawn. When he has to send it well to one side of the way
     he is going, the body opens only part of the way (across), and a ball in
     the middle is played across him with the far foot. */
  function stance(p, s, x, y, out, hard) {
    var run = len(p.vx, p.vy) > 1.3 ? Math.atan2(p.vy, p.vx) : s.body, off = turn(out, run), wide = Math.abs(off), d = keepDir(s, out);
    // to hit one hard back the way he came he has to turn round for it
    var across = wide > 1.17 && (!hard || wide < 2.1), side;
    if (across) d = (d + (off > 0 ? 7 : 1)) % 8;
    side = sideOf(p, x, y, d * EIGHTH);
    return { d: d, wide: wide, x: across ? 'X' : '', side: side, foot: across && Math.abs(side) < 0.22 ? (off > 0 ? 'L' : 'R') : pick(p, s, side) };
  }

  /* He has just struck the ball. What sort of kick was it? */
  function strike(m, p, s) {
    var b = m.ball, v = len(p.vx, p.vy), pace = len(b.vx, b.vy), h = b.pz, kind = m.kind, a, q;
    if (h > 0.55 && kind !== 'pass' && pace > 9) a = 'volley';
    else if (kind === 'lob' || (kind === 'shot' && b.vz > 6.5 && pace < 16)) a = 'loft';
    else a = pace > (kind === 'shot' ? 18.5 : 21) ? 'drive' : 'pass';
    q = stance(p, s, b.px, b.py, p.face, a !== 'pass');
    if (q.wide > 2.6 && v > 1.3 && a === 'pass' && kind === 'pass' && pace < 17 && h < 0.4) {
      a = 'heel'; q.x = ''; q.d = (dirOf(p.face) + 4) % 8; q.foot = pick(p, s, sideOf(p, b.px, b.py, q.d * EIGHTH));
    }
    // the leg he has drawn back is the one he hits it with, unless the ball is well across to the other side
    if (s.set > 0.12 || Math.abs(q.side) > 0.22) s.foot = q.foot;
    s.dir = q.d; s.body = turn(s.dir * EIGHTH, 0); s.dirT = 0; s.last = -1; s.pivot = s.lead = 0;
    s.act = { a: a + q.x + s.foot, x: p.x, y: p.y, T: K.SEEN[a] || K.KICK[K.KICKS - 1] };
  }

  /* Is he standing over the ball while you choose where it goes? */
  function aiming(m, p) {
    var R = m.restart, near = FL.dist(p.x, p.y, m.ball.x, m.ball.y);
    if (!m.isHuman(p.team) || m.ctrl[p.team] !== p || !m.teams[p.team].human.aim) return false;
    return near < 1.2 && (m.carrier === p || !!(R && R.taker === p && R.ready && !R.kick));
  }
  /* And which way is that? */
  function aimed(m, p, s) {
    var T = m.teams[p.team], a = T.human.aim, q = a.goal ? { x: T.dir * FL.Pitch.HL, y: a.goal.y } : a.to >= 0 ? T.players[a.to] : a;
    return q.x + q.y < 1e9 ? Math.atan2(q.y - p.y, q.x - p.x) : s.body;
  }

  /* Seconds until he meets a ball that he already means to hit, or 9. */
  function soon(m, p) {
    var b = m.ball, R = m.restart, rx = b.x - p.x, ry = b.y - p.y, d = len(rx, ry) || 1, v;
    if (R) return R.kick && R.taker === p ? (d - 0.75) / Math.max(1, len(p.vx, p.vy)) : 9;
    if (!p.buf || m.holder || (m.carrier && m.carrier !== p) || b.z > 1.3) return 9;
    v = -(rx * (b.vx - p.vx) + ry * (b.vy - p.vy)) / d;
    return v > 1 ? Math.max(0, d - (m.carrier ? 1.1 : 0.82)) / v : 9;
  }

  /* Going up for a header he throws himself at where the ball is going to be when it is nearest to
     his head: up to half a metre to any side, and a foot higher. He has come back to himself by the
     time he lands. (Not for an overhead kick: there the match puts him under the ball, and his boot
     is drawn straight over him.) A keeper does the same with his gloves, and goes up for a high one. */
  var BROW = 1.72, AHEAD = 0.25;      // how high his forehead is, and how far in front of him when he nods, in metres
  // how far to the side of him his gloves are drawn in a dive, and how high: diving up the screen, and down it
  var GLOVES = Motion.GLOVES = { out: 1.35, up: [1.15, 0.75], sink: [1.2, 0] };
  function reach(m, p, s) {
    var x = 0, y = 0, z = 0, most = 1.7 * DT, b = m.ball, head = p.st === 'header' && s.met < 0 && p.stT < 0.28 && b.z > 1.4;
    var dive = p.st === 'dive' && p.dive && p.stT < 0.62, up = p.gk && p.st === 'move' && b.z > 1.3 && !m.carrier, d, k, t, vx, vy, vz;
    s.lx0 = s.lx; s.ly0 = s.ly; s.lz0 = s.lz;
    // was it low when he got hold of it?
    if (m.holder !== p) s.low = b.z < 0.8;
    if ((head || ((dive || up) && !(p.touchCd > 0) && m.kicker !== p)) && !m.holder && !m.restart && len(b.x - p.x, b.y - p.y) < (head ? 3.5 : 9)) {
      x = b.x - p.x; y = b.y - p.y; z = b.z - p.z; vx = b.vx - p.vx; vy = b.vy - p.vy; vz = b.vz;
      if (head) { x -= Math.cos(s.body) * AHEAD; y -= Math.sin(s.body) * AHEAD; z -= BROW; vz -= (FL.Player.rise(p, p.stT + DT) - p.z) / DT; }
      // he is drawn diving one way or the other along his line (see figures.js)
      else if (dive) { k = p.dive.dx * 0.5 + p.dive.dy * 1.5 > 0 ? 1 : 0; y -= (k ? 1 : -1) * GLOVES.out; z -= GLOVES.up[k] - GLOVES.sink[k] * p.stT; }
      else z -= 1.5;
      t = clamp(-(x * vx + y * vy + z * vz) / (vx * vx + vy * vy + vz * vz + 0.01), 0, head ? 0.2 : 0.25); x += vx * t; y += vy * t; z += vz * t;
      d = len(x, y);
      if (d > (dive ? 1.7 : head ? 1.4 : 1)) x = y = z = 0;
      else { k = clamp(d - 0.1, 0, dive ? 0.8 : up ? 0.3 : 0.5) / (d || 1); x *= k; y *= k; z = dive ? clamp(z, -0.5, 0.8) : clamp(z, head ? -0.1 : 0, head ? 0.3 : 0.5); most = (dive ? 6 : 4.5) * DT; }
    }
    if (!s.lx && !s.ly && !s.lz && !x && !y && !z) return;
    var dx = x - s.lx, dy = y - s.ly; d = len(dx, dy);
    if (d > most) { dx *= most / d; dy *= most / d; }
    s.lx += dx; s.ly += dy; s.lz += clamp(z - s.lz, -most, most);
  }

  /* Notes for the timed states: which foot, and when the ball was met. */
  function effort(m, p, s) {
    var b = m.ball, c = m.carrier;
    if (p.st !== s.st) {
      s.from = s.st;
      if (p.st === 'tackle') s.foot = pick(p, s, sideOf(p, b.x, b.y, p.face));
      // going to ground the near leg folds and the far one goes for the ball
      else if (p.st === 'slide') s.foot = pick(p, s, c && c !== p ? -sideOf(p, c.x, c.y, p.face) : sideOf(p, b.x, b.y, p.face));
      else if (p.st === 'header') { s.met = -1; s.spin = 0; s.flick = s.nod = false; s.body = turn(keepDir(s, p.face) * EIGHTH, 0); }
      if (s.st === 'header') { s.body = turn(dirOf(s.body + s.spin) * EIGHTH, 0); s.land = s.nod ? 0 : 0.07; s.nod = false; }
      // up and away off the leading foot
      if (s.st === 'tackle' || s.st === 'getup') s.phase = s.was = s.foot === 'R' ? 0.5 : 0;
      s.st = p.st;
    }
    if (p.st === 'header' && s.met < 0 && m.kicker === p && m.kickT < DT / 2) {
      // he turns in the air to send it where it went, unless it is behind him
      var off = turn(Math.atan2(b.vy, b.vx), s.body);
      s.met = p.stT; s.flick = Math.abs(off) > 2.3; s.spin = s.flick || Math.abs(off) < 0.6 ? 0 : clamp(off, -1.6, 1.6);
      s.nod = p.stT < DT * 1.5 && len(p.vx, p.vy) < 2.5;
    }
  }

  function one(m, p, s, due) {
    var dx = p.x - s.x, dy = p.y - s.y, gone = len(dx, dy), speed = len(p.vx, p.vy);
    s.x = p.x; s.y = p.y; s.was = s.phase; s.dirT += DT; s.gaitT += DT;
    s.hot = Math.max(speed, s.hot - 14 * DT);
    if (gone > 1.5) { s.body = p.face; s.dir = dirOf(p.face); s.gait = null; s.moving = false; s.pivot = 0; s.hot = 0; s.st = s.from = p.st; s.act = null; s.kick = p.kickT; s.lx = s.ly = s.lz = s.lx0 = s.ly0 = s.lz0 = s.land = 0; s.nod = false; return; }
    s.dist += gone; s.set += DT; s.land = Math.max(0, s.land - DT);
    effort(m, p, s); reach(m, p, s);

    // kicks, tackles, falls and dives point where the match says
    var onFoot = p.st === 'move' || p.st === 'recover' || p.st === 'grab';
    if (!onFoot || p.hands) { if (p.st !== 'header') s.body = p.face; s.dir = dirOf(s.body); s.dirT = 9; s.pivot = 0; s.act = null; s.load = false; s.kick = p.kickT; if (!onFoot) { s.gait = null; s.moving = false; } return; }
    // a kick is seen through in the direction it was struck
    if (p.kickT < 0.05 && p.kickT < s.kick) strike(m, p, s);
    else if (s.act && p.kickT >= s.act.T) { s.act = null; s.phase = s.was = s.foot === 'R' ? 0.5 : 0; }   // on to the foot he kicked with
    s.kick = p.kickT;
    var struck = !!s.act || p.throwT < 0.26;
    if (p.throwT < 0.05 && p.throwT < s.thrown) { s.body = p.face; s.dir = dirOf(p.face); s.dirT = 0; s.last = -1; s.pivot = s.lead = 0; }
    s.thrown = p.throwT;
    // drawing the leg back, either while you aim or for a ball on its way
    var near = struck || p.st !== 'move' ? 9 : soon(m, p), ready = near < 0.20;
    // Standing, he holds it back for as long as you aim. On the run he keeps running: the match
    // hardly moves while you aim, and a man who slid along for seconds with one leg in the air
    // looked wrong. Shown again, the kick is known to be coming, and the leg goes back just before it
    var still = speed < STAND + (s.wound && !s.late ? 0.6 : 0);
    s.wound = !struck && !p.hands && aiming(m, p) && (still || due < BACK);
    s.late = s.wound && !still;       // on the run, and only because the kick is about to come
    if (ready || s.wound) {
      // he turns to where you aim as the leg goes back
      var q = stance(p, s, m.ball.x, m.ball.y, s.wound ? aimed(m, p, s) : s.body, s.wound && !!m.teams[p.team].human.aim.goal);
      s.to = q.d;
      if (s.set > DT * 1.5 || Math.abs(q.side) > 0.22) s.foot = q.foot;
    }
    if (ready || s.wound) s.set = 0;
    s.load = ready && !s.wound; s.near = near;
    if (s.load) { s.tx = p.x + p.vx * near; s.ty = p.y + p.vy * near; }   // where he will be when he meets it

    var want = p.st === 'move' ? len(p.wx, p.wy) : 0, wish = want > 0.5 ? Math.atan2(p.wy, p.wx) : s.body, head = speed > 0.4 ? Math.atan2(p.vy, p.vx) : wish;
    var off = turn(wish, head), reverse = want > 1 && speed > 0.4 && Math.abs(off) > 1.9;
    if (speed > 0.4) { s.hx = p.vx / speed; s.hy = p.vy / speed; }
    // he settles for a moment before standing easy, and sets off at once
    s.stillT = speed < 0.3 && want < 0.9 ? s.stillT + DT : 0;
    s.moving = s.moving ? s.stillT < 0.14 : speed > 0.75 || (want > 1.5 && speed > 0.25);

    /* Which way is the body turned? */
    var mine = m.isHuman(p.team) && m.ctrl[p.team] === p, eyes = Math.atan2(m.ball.y - p.y, m.ball.x - p.x);
    var limit = p.gk ? 4.8 : 2.5;
    var watch = m.carrier !== p && m.phase !== 'goal' && !(mine && want > 0.5) && !(p.sprint && want > limit) && Math.max(speed, want) < limit + (s.watch ? 0.8 : 0);
    s.watchT += DT;
    if (watch !== s.watch && (s.watchT > 0.4 || (mine && want > 0.5) || m.carrier === p || want > limit + 2.5)) { s.watch = watch; s.watchT = 0; }
    s.lead += (clamp(off, -0.45, 0.45) - s.lead) * 0.16;
    if (s.pivot > 0) { s.pivot -= DT; if (want < 0.5 || (speed > 1.8 && Math.abs(off) < 0.8 && Math.abs(turn(wish, s.body)) < 0.5)) s.pivot = 0; }
    else if (reverse && speed < 2.8 && s.hot > 4) s.pivot = 0.36;
    else if (!s.watch && want > 3 && speed < 1.5 && Math.abs(turn(wish, s.body)) > 1.3) s.pivot = 0.20;   // from a standstill, turn and push off
    var aim, rate = 13;
    if (s.pivot > 0) { aim = wish; rate = 17; }
    else if (s.watch) { aim = eyes; rate = s.moving ? 9 : 7; if (!s.moving && Math.abs(turn(aim, s.body)) < 0.6) aim = s.body; }
    else if (!s.moving) aim = m.carrier === p ? p.face : s.body;
    else if (reverse) aim = head;                       // still travelling the old way, so brake first
    else aim = head + s.lead;                           // shoulders lead the feet into a bend
    if (!struck) s.body += clamp(turn(aim, s.body), -rate * DT, rate * DT);
    s.body = turn(s.body, 0);
    var far = Math.abs(turn(s.body, s.dir * EIGHTH));
    if (far > EIGHTH / 2 + 0.20 && (s.dirT > 0.12 || far > 1)) {
      // having just turned he does not turn straight back, unless you ask him to
      var to = dirOf(s.body);
      if (to !== s.last || s.dirT > 0.26 || mine || far > 1.2) { s.last = s.dir; s.dir = to; s.dirT = 0; }
    }

    /* Which gait? */
    var g = null, across = turn(head, s.dir * EIGHTH), wide = Math.abs(across), now = s.gait, d = now && G.DEFS[now];
    if (s.pivot > 0) g = 'pivot';
    else if (s.moving && s.stillT > 0 && (now === 'brake' || now === 'settle')) g = 'settle';
    else if (s.moving) {
      var way = d ? d.way : 'fwd', keep = 0.14;
      var free = s.watch || p.gk;
      if (free && wide > (way === 'back' ? 2.2 - keep : 2.2 + keep)) g = 'back';
      else if (free && wide > (way === 'fwd' ? 0.96 : 0.74)) g = across > 0 ? 'sideR' : 'sideL';
      else {
        var easing = want < speed * 0.62 && speed - want > 2;
        if (now === 'brake' ? want < 0.9 || (speed > 1 && (reverse || want < speed * 0.8)) : speed > 2.8 && (reverse || easing)) g = 'brake';
        else if ((now === 'turnR' || now === 'turnL') && s.gaitT < 0.16 && speed > 2) g = now;
        else if (speed > 3.6 && want > 2.5 && Math.abs(off) > (now === 'turnR' || now === 'turnL' ? 0.22 : 0.55)) g = off > 0 ? 'turnR' : 'turnL';
        else if (want > 4.6 && (now === 'drive' ? speed < 5.4 && want - speed > 0.8 : speed < 3.6 && want - speed > 2.2)) g = 'drive';
        else {
          g = UP[now] ? now : speed < UP.walk ? 'walk' : speed < UP.jog ? 'jog' : speed < UP.run ? 'run' : 'sprint';
          while (NEXT[g] && speed > UP[g] + (UP[now] ? SLACK : 0)) g = NEXT[g];
          while (PREV[g] && speed < UP[PREV[g]] - (UP[now] ? SLACK : 0)) g = PREV[g];
        }
      }
    }
    // a gait lasts at least a moment, unless something sharper cuts in
    if (g && d && g !== now && s.gaitT < 0.13 && g !== 'pivot' && g !== 'brake') g = now;
    if (g !== now) {
      if (g && now) s.phase = s.was = G.match(now, g, s.phase);
      s.gait = g; s.gaitT = 0;
    }
    d = g && G.DEFS[g];
    if (d) {
      var next = s.phase + gone / d.stride;
      s.steps += Math.floor(next * 2) - Math.floor(s.phase * 2);
      s.phase = G.frac(next);
    }
  }

  function at(times, t) { var i = 0; while (i < times.length - 1 && t >= times[i]) i++; return i; }
  function pic(a, f, d) { return { a: a, f: f, d: ((d % 8) + 8) % 8, ox: 0, oy: 0 }; }
  /* A kick, for a man who has moved this far over the foot he stands on. As
     when running, he is nudged by up to a pixel to keep it on its spot. */
  function stood(a, f, n, s, dx, dy) {
    var th = s.dir * EIGHTH, c = Math.cos(th), k = Math.sin(th), grass = K.GRASS, left = a.slice(-1) === 'L' ? -1 : 1;
    // left-footed pictures are mirror images, so sideways is the other way
    var spot = K.spot((dx * c + dy * k) * grass, (dy * c - dx * k) * grass * left), q = pic(a, f + spot * n, s.dir), g = K.at(spot); g[1] *= left;
    var ox = (g[0] * c - g[1] * k) / grass - dx, oy = (g[0] * k + g[1] * c) / grass - dy, l = len(ox, oy);
    if (l < 0.2) { q.ox = ox; q.oy = oy; }
    return q;
  }
  function head(name, d) { return pic('header', K.HEAD.indexOf(name), d); }

  /* The picture for a kick, a tackle, a slide, getting up or a header. Null
     if he is doing none of them. */
  Motion.prototype.effort = function (m, p) {
    var s = this.notes[p.id], t = p.stT, d = dirOf(p.face), u;
    switch (p.st) {
      case 'tackle': return pic('tackle' + s.foot, at(K.TACKLE, t), d);
      case 'recover': return t < 0.16 && !p.tackled ? pic('tackle' + s.foot, K.TACKLE.length, d) : null;
      case 'wrong': return pic(t < 0.1 ? 'pivot' : 'settle', 0, d);
      case 'slide': return pic('slide' + s.foot, at(K.SLIDE, t), d);
      case 'getup': u = at(K.GETUP, t); return pic('rise' + s.foot, u === 0 && s.from !== 'slide' ? 3 : u, d);
      case 'header': {
        u = t - s.met;
        var turned = dirOf(s.body + s.spin * (u < 0.05 ? 0.5 : 1));
        if (s.nod) return head(u < 0.05 ? 'nodHit' : u < 0.30 ? 'nodOver' : 'nodHit', turned);
        if (s.met >= 0 && u < 0.17) return head(s.flick ? 'flick' : u < 0.05 ? 'hit' : 'through', turned);
        if (t > FL.Player.DUR.header - 0.05) return head('land', turned);
        // nobody has met it yet: up, back, and if it never comes, a try at it
        if (s.met < 0 && t < 0.32) return head(t < 0.034 ? 'dip' : t < 0.09 ? 'rise' : t < 0.25 ? 'arch' : 'hit', turned);
        return head('down', turned);
      }
      case 'overhead': { var q = pic('fall', t < 0.2 ? 0 : t < 0.75 ? 1 : 2, d); q.over = true; return q; }      // the coded figure just goes over
      case 'move':
        if (m.holder === p || p.hands || p.throwT < 0.26) return null;
        if (s.act) return stood(s.act.a, at(K.KICK, p.kickT), K.KICKS, s, p.x - s.act.x, p.y - s.act.y);
        // back it goes as you begin to aim, or, where the kick is known to be coming, in time for that
        if (s.wound) return pic('wind' + s.foot, s.late ? 2 - Math.min(2, Math.floor(this.due / (BACK / 3))) : clamp(Math.floor(m.teams[p.team].human.aimT / 0.035), 0, 2), s.to);
        if (s.load) { u = stood('load' + s.foot, 0, 1, s, p.x - s.tx, p.y - s.ty); u.near = s.near; return u; }
        if (s.land > 0 && len(p.vx, p.vy) < 3) return head('land', s.dir);
    }
    return null;
  };

  /* The frame to draw, part-way between two steps. The body is nudged by up
     to a pixel so that the planted foot lines up with the one on the grass. */
  Motion.prototype.frame = function (p, alpha) {
    var s = this.notes[p.id], d = G.DEFS[s.gait];
    if (s.gait === 'pivot') return { a: 'pivot', f: s.pivot > 0.20 ? 0 : 1, d: s.dir, ox: 0, oy: 0 };
    if (s.gait === 'settle') return { a: 'settle', f: 0, d: s.dir, ox: 0, oy: 0 };
    if (!d) return null;
    var gone = G.frac(s.phase - s.was + 1), ph = G.frac(s.was + (gone < 0.5 ? gone * alpha : 0)), f = Math.round(ph * d.n);
    var slip = (f / d.n - ph) * d.stride, most = 1 / (FL.ISO.A * Math.max(1.2 * Math.abs(s.hx + s.hy), 0.6 * Math.abs(s.hy - s.hx), 0.5));
    slip = clamp(slip, -most, most);
    return { a: s.gait, f: f % d.n, d: s.dir, ox: s.hx * slip, oy: s.hy * slip };
  };
})(typeof window !== 'undefined' ? window : globalThis);
