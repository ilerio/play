/* The match itself: one fixed 60 Hz step at a time, no drawing, no page.
   Everything random comes from the match's own seeded generator, so the same
   seed and the same controls always give the same match. */
(function (root) {
  'use strict';
  var FL = root.FL = root.FL || {};
  var P = FL.Player, A = FL.Actions, AI = FL.AI, K = FL.Keeper, H = FL.Human, Ball = FL.Ball, F = FL.Pitch;
  var clamp = FL.clamp, len = FL.len, dist = FL.dist, DT = FL.DT;

  /* opts: seed, teams [home, away], human [bool, bool], halfSeconds,
     levels [0..3, 0..3] (see AI.LEVEL), offside (false plays without it). With
     chance set it is a single attack instead of a whole match: no kick-off, no
     clock (see chance.js). */
  function Match(opts) {
    this.rng = new FL.Rng(opts.seed === undefined ? 1 : opts.seed);
    this.halfSeconds = opts.halfSeconds || 180;
    this.fullSeconds = this.halfSeconds * 2;
    this.humans = opts.human || [false, false];
    this.time = 0; this.tick = 0; this.half = 1; this.halfT = 0;
    this.phase = 'play'; this.phaseT = 0;
    this.ball = Ball.create();
    this.players = []; this.teams = []; this.score = [0, 0]; this.goals = [];
    this.stats = [newStats(), newStats()];
    this.events = [];
    var levels = opts.levels || [3, 3];
    for (var t = 0; t < 2; t++) {
      var def = opts.teams[t], slots = FL.FORMATIONS[def.formation];
      var team = { index: t, def: def, dir: t === 0 ? 1 : -1, level: levels[t], tac: def.tactics || {}, look: FL.Tactics.look(def.tactics || {}), players: [], human: H.create(), chaser: null, cover: null, own: false, line: 0, lastFrom: null };
      for (var i = 0; i < 11; i++) { var p = P.create(def.players[i], t, i, slots[i]); p.duty = FL.Tactics.role(p.pos, team.tac.roles && team.tac.roles[i]); team.players.push(p); this.players.push(p); }
      this.teams.push(team);
    }
    this.ctrl = [this.teams[0].players[10], this.teams[1].players[9]];
    this.carrier = null; this.holder = null; this.kicker = null; this.lastTouch = null;
    this.kind = 'loose'; this.kickId = 0; this.kickT = 9; this.gainId = 0; this.holdT = 0;
    this.passTo = null; this.passFrom = null; this.noTouch = null; this.shot = null;
    this.possTeam = 0; this.restart = null; this.threat = null; this.heavy = 0;
    this.feed = null; this.chance = opts.chance || null;
    this.offside = opts.offside !== false; this.early = null; this.caught = null;
    this.path = []; this.pathAge = 0; this.pathDirty = true;
    this.bestEta = [9, 9]; this.bestEtaOut = [9, 9];
    this.first = this.rng.int(0, 1);
    Ball.predict(this.ball, this.path);
    if (!this.chance) this.kickOff(this.first);
  }
  FL.Match = Match;

  function newStats() { return { shots: 0, onTarget: 0, passes: 0, completed: 0, tackles: 0, saves: 0, corners: 0, fouls: 0, offsides: 0, yellows: 0, reds: 0, poss: 0 }; }

  /* A ball that has run off the grass comes back off the boards. */
  function boards(b) {
    var x = F.HL + 4.8, y = F.HW + 4.0;
    if (Math.abs(b.x) > x && b.x * b.vx > 0) { b.x = FL.sign(b.x) * x; b.vx *= -0.35; b.vy *= 0.6; }
    if (Math.abs(b.y) > y && b.y * b.vy > 0) { b.y = FL.sign(b.y) * y; b.vy *= -0.35; b.vx *= 0.6; }
  }

  function r2(rng) { return rng.range(0.25, 0.6); }

  var M = Match.prototype;

  M.isHuman = function (t) { return !!this.humans[t]; };
  M.emit = function (type, data) { this.events.push({ type: type, data: data || null, t: this.time }); if (this.events.length > 200) this.events.shift(); };

  /* Match clock in minutes, 0 to 90. */
  M.minute = function () { return (this.half - 1) * 45 + Math.min(45, this.halfT / this.halfSeconds * 45); };

  /* ---------- Possession bookkeeping ---------- */

  /* A pass has found somebody. Remembered for the assist. */
  M.found = function (p) {
    var f = this.passFrom;
    if (f && f !== p && f.team === p.team) { this.stats[p.team].completed++; this.feed = { from: f, to: p }; }
    this.passFrom = null;
  };

  M.gain = function (p) {
    this.found(p);
    if (this.feed && this.feed.to.team !== p.team) this.feed = null;
    if (this.carrier !== p) { this.gainId++; this.holdT = 0; }
    if (this.possTeam !== p.team) { this.teams[0].lastFrom = this.teams[1].lastFrom = null; }
    this.carrier = p; this.holder = null; this.lastTouch = p; this.possTeam = p.team;
    this.passTo = null; this.passFrom = null; this.kind = 'dribble';
    this.shot = null; this.noTouch = null; this.pathDirty = true; this.early = null; this.nodded = false;
    this.kickId++;
  };
  M.touch = function (p) { this.lastTouch = p; this.pathDirty = true; };

  /* ---------- Offside ---------- */

  M.LEVEL = 0.3;        // metres past the line that still count as level with it

  /* How far up the pitch a man of side t may stand, in the direction he
     attacks: as far as the last man but one of theirs (their keeper is one of
     them), the ball or the halfway line, whichever is furthest. */
  M.offLine = function (t) {
    var T = this.teams[t], O = this.teams[1 - t].players, a = -99, b = -99, i, u;
    if (this.tick && T.offTick === this.tick) return T.offU;
    for (i = 0; i < 11; i++) { if (O[i].out) continue; u = O[i].x * T.dir; if (u > a) { b = a; a = u; } else if (u > b) b = u; }
    T.offTick = this.tick;
    return (T.offU = Math.max(b, this.ball.x * T.dir, 0));
  };
  /* Would he be offside if the ball were played now? From a throw-in, a
     corner or a goal kick nobody is. */
  M.isOff = function (p) { return this.offside && !p.gk && !(this.restart && this.restart.type !== 'freekick') && !p.out && p.x * this.teams[p.team].dir > this.offLine(p.team) + M.LEVEL; };

  /* p has just played it. What counts is where his team-mates stand at that moment. */
  M.played = function (p) {
    var men = null, l = this.teams[p.team].players, i;
    this.early = null;
    if (!this.offside) return;
    for (i = 1; i < 11; i++) if (l[i] !== p && this.isOff(l[i])) (men = men || []).push(l[i]);
    if (men) this.early = { team: p.team, men: men, by: p };
  };
  /* Was he too far up when it was played, with nobody of theirs having played it since? */
  M.isEarly = function (p) { return !!this.early && this.early.team === p.team && this.early.men.indexOf(p) >= 0; };

  /* Who has a flag over his head just now: with the ball at somebody's feet,
     everybody it cannot be played to; once it is on its way, those who may
     not touch it. */
  M.flagged = function (t) {
    var self = this, w = this.carrier || this.holder, R = this.restart;
    if (!this.offside || this.phase !== 'play') return [];
    if (this.caught && R && this.caught.team === t) return [this.caught];
    if (R) { if (R.team !== t) return []; } else if (!w) return this.early && this.early.team === t ? this.early.men : []; else if (w.team !== t) return [];
    return this.teams[t].players.filter(function (p) { return p !== w && !(R && R.taker === p) && self.isOff(p); });
  };

  /* He was offside and has played it: up goes the flag. */
  M.offsideBy = function (p) {
    var e = this.early, b = this.ball;
    this.stats[p.team].offsides++; this.early = null; this.caught = p;
    this.emit('offside', { p: p, from: e && e.by });
    this.setRestart('freekick', 1 - p.team, clamp(p.x, -F.HL + 1, F.HL - 1), clamp(p.y, -F.HW + 1, F.HW - 1));
    b.vx *= 0.3; b.vy *= 0.3;
  };

  /* ---------- One step ---------- */

  M.step = function (controls) {
    var i, p, b = this.ball;
    this.tick++; this.time += DT; this.phaseT += DT; this.kickT += DT; this.holdT += DT;
    b.px = b.x; b.py = b.y; b.pz = b.z;

    this.pathAge += DT;
    // the forecast is only needed while nobody has the ball
    var dead = this.carrier || this.holder || (this.restart && !(this.restart.out > 0));
    if (dead) { this.threat = null; if (this.pathDirty) { this.path.air = false; } }
    else if (this.pathDirty || this.tick % 2 === 0) this.readAhead();
    if (this.tick % 2 === 0 || this.kickT < 0.05 || this.holdT < 0.05) AI.readBall(this);
    if (this.phase === 'full') { this.idle(); return; }
    this.clock();

    for (var t = 0; t < 2; t++) if ((this.tick + t * 3) % 6 === 0) AI.think(this, t);
    if (this.restart) this.stepRestart();

    for (t = 0; t < 2; t++) if (this.isHuman(t)) H.update(this, t, (controls && controls[t]) || Match.NO_INPUT);
    for (i = 0; i < this.players.length; i++) {
      p = this.players[i];
      if (this.phase === 'goal') { this.celebrate(p); continue; }
      if (this.phase === 'half') { P.stop(p); continue; }
      if (this.restart && this.restart.taker === p) continue;
      if (this.isHuman(p.team) && this.ctrl[p.team] === p && !(p.gk && this.holder === p)) continue;
      AI.player(this, p);
    }
    for (i = 0; i < this.players.length; i++) P.update(this, this.players[i], DT);
    P.separate(this);

    this.stepBall();
    if (this.phase === 'play' && !this.restart) {
      for (i = 0; i < this.players.length; i++) { p = this.players[i]; if (p.st === 'tackle' || p.st === 'slide') A.resolveTackle(this, p); }
      this.stats[this.possTeam].poss++;
    }
    if (this.chance) FL.Chance.watch(this);
  };

  Match.NO_INPUT = { x: 0, y: 0 };

  M.idle = function () {
    for (var i = 0; i < this.players.length; i++) { P.stop(this.players[i]); P.update(this, this.players[i], DT); }
    Ball.step(this.ball, DT);
  };

  /* Predict the ball's path and whether it is heading into a goal. */
  M.readAhead = function () {
    Ball.predict(this.ball, this.path);
    this.pathAge = 0; this.pathDirty = false; this.threat = null;
    if (this.carrier || this.holder || this.phase !== 'play') return;
    for (var i = 1; i < Ball.PATH_N; i++) {
      var a = this.path[i - 1], q = this.path[i];
      if (Math.abs(q.x) < F.HL) continue;
      var k = clamp((F.HL - Math.abs(a.x)) / (Math.abs(q.x) - Math.abs(a.x) || 1), 0, 1), y = FL.lerp(a.y, q.y, k), z = FL.lerp(a.z, q.z, k);
      if (Math.abs(y) < F.GOAL_HW + 0.7 && z < F.GOAL_H + 0.45 && q.v > 4) {
        this.threat = { team: q.x * this.teams[0].dir < 0 ? 0 : 1, t: (i - 1 + k) * Ball.PATH_DT, y: y, z: z };
      }
      break;
    }
  };

  M.clock = function () {
    if (this.chance) return;
    if (this.phase === 'play') {
      this.halfT += DT;
      var over = this.halfT - this.halfSeconds;
      if (over >= 0) {
        // let an attack finish, but not for long
        var live = !this.restart && Math.abs(this.ball.x) > 26 && over < 6;
        if (!live) this.endHalf();
      }
    } else if (this.phase === 'goal' && this.phaseT > 4.2) {
      if (this.halfT >= this.halfSeconds) this.endHalf(); else this.kickOff(1 - this.scoredBy);
    } else if (this.phase === 'half' && this.phaseT > 3.2) {
      this.half = 2; this.halfT = 0;
      this.teams[0].dir *= -1; this.teams[1].dir *= -1;
      for (var i = 0; i < this.players.length; i++) { this.players[i].energy = 1; this.players[i].fitness = Math.min(1, this.players[i].fitness + 0.08); }
      this.kickOff(1 - this.first);
    }
  };

  M.endHalf = function () {
    this.restart = null; this.carrier = null; this.holder = null; this.passTo = null;
    for (var i = 0; i < this.players.length; i++) this.players[i].hands = false;
    this.phase = this.half === 1 ? 'half' : 'full'; this.phaseT = 0;
    this.emit(this.phase === 'half' ? 'halftime' : 'fulltime');
  };

  /* ---------- Restarts ---------- */

  M.kickOff = function (team) {
    var T = this.teams[team], i, p;
    this.phase = 'play'; this.phaseT = 0;
    this.carrier = this.holder = this.passTo = this.passFrom = this.shot = this.threat = null;
    this.possTeam = team;
    Object.assign(this.ball, Ball.create());
    var fw = T.players.slice().sort(function (a, b) { return b.depth - a.depth; });
    this.restart = { type: 'kickoff', team: team, x: 0, y: 0, taker: fw[0], mate: fw[1], age: 0, ready: false, wait: this.rng.range(1.0, 1.5) };
    for (var t = 0; t < 2; t++) {
      AI.think(this, t);
      for (i = 0; i < 11; i++) {
        p = this.teams[t].players[i];
        if (p.out) continue;
        P.set(p, 'move'); p.z = 0; p.buf = null; p.run = null; p.plan = null; p.hands = false; p.dive = null; p.touchCd = 0; p.actT = 0; p.kickT = 9; p.idle = true;
        if (p.gk) { p.tx = -this.teams[t].dir * (F.HL - 3); p.ty = 0; }
        if (p === fw[0]) { p.tx = -0.5 * T.dir; p.ty = 0; }
        p.x = p.px = p.tx; p.y = p.py = p.ty; p.vx = p.vy = 0; P.stop(p);
        p.face = this.teams[t].dir > 0 ? 0 : Math.PI;
        p.energy = Math.max(p.energy, 0.8 * (0.45 + 0.55 * p.fitness));
      }
      if (this.isHuman(t) && t !== team) this.ctrl[t] = this.teams[t].players.slice().sort(function (a, b) { return b.depth - a.depth; })[0];
    }
    if (this.isHuman(team)) this.ctrl[team] = fw[0];
    this.pathDirty = true;
    this.emit('cut'); this.emit('kickoff', { team: team });
  };

  M.setRestart = function (type, team, x, y) {
    var T = this.teams[team], taker = null, i, p, bs = 1e9;
    var named = T.tac.takers && { corner: T.tac.takers.corner, penalty: T.tac.takers.penalty, freekick: dist(x, y, T.dir * F.HL, 0) < 34 ? T.tac.takers.freekick : -1 }[type];
    if (type === 'goalkick') taker = T.players[0];
    else if (named > 0 && !T.players[named].out) taker = T.players[named];
    else for (i = 0; i < 11; i++) {
      p = T.players[i];
      if (p.gk || p.out) continue;
      var s = dist(p.x, p.y, x, y) - (type === 'corner' ? p.n.passing * 14 : type === 'penalty' ? p.n.shooting * 60 : type === 'freekick' ? (p.n.shooting + p.n.passing) * 10 : 0) + (p.pos === 'CB' ? 12 : 0) + (p.pos === 'ST' ? 5 : 0);
      if (s < bs) { bs = s; taker = p; }
    }
    if (type === 'corner') this.stats[team].corners++;
    this.carrier = this.holder = this.passTo = this.passFrom = this.shot = this.threat = null;
    this.possTeam = team;
    this.restart = { type: type, team: team, x: x, y: y, taker: taker, age: 0, ready: false, out: 0.75, wait: this.rng.range(0.5, 1.1) };
    for (i = 0; i < this.players.length; i++) { this.players[i].buf = null; this.players[i].plan = null; this.players[i].run = null; this.players[i].hands = false; }
    this.feed = null;
    this.emit('restart', { type: type, team: team });
    this.phaseT = 0;
  };

  /* The referee has seen it. bad is how likely a booking is. */
  M.foul = function (p, on, bad) {
    if (this.phase !== 'play' || this.restart) return;
    var T = this.teams[p.team], gx = -T.dir * F.HL, pen = K.inBox(this, T.players[0], on.x, on.y), d = dist(on.x, on.y, gx, 0), cover = 0, card = 0;
    for (var i = 1; i < 11; i++) { var q = T.players[i]; if (q !== p && !q.out && dist(q.x, q.y, gx, 0) < d - 1 && Math.abs(q.y - on.y) < 16) cover++; }
    if (!cover && d < 32 && !pen && this.rng.chance(bad * 1.6)) card = 2;
    else if (this.rng.chance(bad + (d < 32 ? 0.12 : 0))) card = p.booked ? 2 : 1;
    this.stats[p.team].fouls++;
    if (card === 1) { p.booked = true; this.stats[p.team].yellows++; }
    if (card === 2) this.stats[p.team].reds++;
    this.emit('foul', { p: p, on: on, card: card, pen: pen });
    if (pen) this.setRestart('penalty', on.team, -T.dir * (F.HL - F.SPOT), 0);
    else this.setRestart('freekick', on.team, clamp(on.x, -F.HL + 1, F.HL - 1), clamp(on.y, -F.HW + 1, F.HW - 1));
    if (card === 2) this.sendOff(p);
  };

  /* Off he goes. His place in the side stays empty. */
  M.sendOff = function (p) {
    p.out = true; P.set(p, 'out'); p.x = p.px = -this.teams[p.team].dir * (F.HL + 3); p.y = p.py = -(F.HW + 2.6); p.vx = p.vy = 0; p.run = p.plan = p.buf = null;
  };

  M.stepRestart = function () {
    var R = this.restart, p = R.taker, b = this.ball, T = this.teams[R.team];
    R.age += DT;
    if (R.out > 0) {
      // the ball runs on for a moment before play stops for it
      R.out -= DT;
      if (R.out > 0) { P.stop(p); return; }
      this.emit('placed');
    }
    b.vx = b.vy = b.vz = 0; b.side = b.top = 0;
    // where the taker stands
    var sx = R.x, sy = R.y;
    if (R.type === 'throw') sy = R.y + FL.sign(R.y) * 0.35;
    else if (R.type === 'corner') { sx = R.x + FL.sign(R.x) * 0.35; sy = R.y + FL.sign(R.y) * 0.35; }
    else sx = R.x - T.dir * 0.55;
    if (R.type === 'freekick' || R.type === 'penalty') {
      // set back from it, a little to one side
      var back = R.type === 'penalty' ? 2.6 : 1.9, ga = Math.atan2(-R.y, T.dir * F.HL - R.x);
      sx = R.x - Math.cos(ga + 0.32) * back; sy = R.y - Math.sin(ga + 0.32) * back;
    }
    // a single attack does not wait for people to walk into place
    if (this.chance && !R.placed) { R.placed = true; FL.Chance.place(this); }
    if (!R.ready) {
      b.x = R.x; b.y = R.y; b.z = 0;
      if (p.st === 'move' || p.st === 'celebrate') P.goTo(this, p, sx, sy, true, 1.35);
      // give both sides time to get into the box before a corner
      var set = this.chance ? 0.2 : R.type === 'corner' || R.type === 'penalty' ? 2.6 : R.type === 'goalkick' || R.type === 'freekick' ? 1.8 : 0;
      if ((dist(p.x, p.y, sx, sy) < 0.4 && R.age > set) || R.age > 4.5) {
        p.x = sx; p.y = sy; p.vx = p.vy = 0; P.set(p, 'move'); P.stop(p);
        R.ready = true; R.readyT = 0;
        p.face = R.type === 'throw' ? (R.y > 0 ? -Math.PI / 2 : Math.PI / 2) : R.type === 'corner' ? Math.atan2(-R.y, -R.x * 0.3) : R.type === 'freekick' || R.type === 'penalty' ? Math.atan2(R.y - sy, R.x - sx) : T.dir > 0 ? 0 : Math.PI;
        if (R.type === 'throw') p.hands = true;
      }
      return;
    }
    R.readyT += DT;
    if (R.kick) {
      // the run-up, then the strike
      P.goTo(this, p, b.x, b.y, false, 0.9);
      if (dist(p.x, p.y, b.x, b.y) < 0.75) { var kick = R.kick; R.kick = null; P.stop(p); kick(); }
      return;
    }
    P.stop(p); p.vx = p.vy = 0; p.x = sx; p.y = sy;
    if (R.type === 'throw') { b.x = p.x; b.y = p.y; b.z = 2.05; }
    if (!this.isHuman(R.team) && R.readyT > R.wait) AI.takeRestart(this, p);
  };

  M.restartTaken = function (p) {
    var type = this.restart.type;
    if (type === 'penalty') this.pen = this.kickId;
    this.restart = null; this.caught = null; this.noTouch = p; p.hands = false;
    p.touchCd = 0.5; p.throwT = type === 'throw' ? 0 : 9;
    if (type === 'throw') p.kickT = 9;
    this.emit('taken', { type: type });
  };

  /* ---------- Ball movement, posts, lines ---------- */

  M.stepBall = function () {
    var b = this.ball, p = this.carrier, i;
    if (this.holder) {
      p = this.holder;
      var r = p.st === 'dive' ? 0.7 : 0.38, hx = p.st === 'dive' ? p.dive.dx : Math.cos(p.face), hy = p.st === 'dive' ? p.dive.dy : Math.sin(p.face);
      b.x = p.x + hx * r; b.y = p.y + hy * r; b.z = p.st === 'dive' ? p.z + 0.3 : p.st === 'getup' ? 0.5 : 1.05;
      return;
    }
    if (this.restart && !(this.restart.out > 0)) return;
    if (p) A.dribble(this, p);

    var fast = len(b.vx, b.vy) > 7 && Math.abs(b.x) > F.HL - 2, n = fast ? 4 : 1;
    for (i = 0; i < n; i++) {
      var ox = b.x, hit = Ball.step(b, DT / n);
      if (hit > 2) this.emit('bounce', { v: hit });
      if (Math.abs(b.x) > F.HL - 1.2) this.frame(b, ox);
      boards(b);
      if (this.phase === 'goal') this.net(b);
      else if (this.phase === 'play' && !this.restart && this.crossed(b, ox)) return;
    }
    b.roll += len(b.vx, b.vy) * DT;
    if (this.phase !== 'play' || this.restart) return;

    // has the man on the ball lost it?
    if (p) {
      var d = dist(b.x, b.y, p.x, p.y);
      if (d > 2.9 || (b.z > 1.4 && !(this.time - p.trapAt < 0.4)) || p.st === 'fall' || p.st === 'slide') { this.carrier = null; this.kind = 'loose'; this.kickId++; this.kicker = p; this.kickT = 0; this.pathDirty = true; this.played(p); }
      else if (p.buf && A.canKick(this, p) && p.st === 'move') { var bf = p.buf; p.buf = null; this.useBuffer(p, bf); }
    }
    if (!K.contact(this, this.teams[0].players[0]) && !K.contact(this, this.teams[1].players[0])) this.contacts();
  };

  /* Posts and bar. */
  M.frame = function (b, ox) {
    var s = FL.sign(b.x), R = 0.18, gx = s * F.HL, hit = false, dx, dy, dz, d, vn;
    if (b.z < F.GOAL_H + R) for (var k = -1; k <= 1; k += 2) {
      dx = b.x - gx; dy = b.y - k * F.GOAL_HW; d = len(dx, dy);
      if (d < R && d > 0) {
        vn = (b.vx * dx + b.vy * dy) / d;
        if (vn < 0) { b.vx -= 1.65 * vn * dx / d; b.vy -= 1.65 * vn * dy / d; b.x = gx + dx / d * R; b.y = k * F.GOAL_HW + dy / d * R; hit = -vn; }
      }
    }
    if (Math.abs(b.y) < F.GOAL_HW) {
      dx = b.x - gx; dz = b.z - F.GOAL_H; d = len(dx, dz);
      if (d < R && d > 0) {
        vn = (b.vx * dx + b.vz * dz) / d;
        if (vn < 0) { b.vx -= 1.65 * vn * dx / d; b.vz -= 1.65 * vn * dz / d; b.x = gx + dx / d * R; b.z = F.GOAL_H + dz / d * R; hit = -vn; }
      }
    }
    if (hit) { b.side = b.top = 0; this.pathDirty = true; if (hit > 3) { this.woodAt = this.time; this.emit('post', { v: hit }); } }
  };

  /* Keep a scored ball inside the netting. */
  M.net = function (b) {
    var s = FL.sign(b.x), depth = F.HL + F.NET_D * (1 - 0.35 * clamp(b.z / F.GOAL_H, 0, 1)) - 0.12;
    if (Math.abs(b.x) < F.HL) return;
    if (Math.abs(b.x) > depth) { b.x = s * depth; b.vx *= -0.12; b.vy *= 0.5; b.vz *= 0.6; }
    if (Math.abs(b.y) > F.GOAL_HW - 0.12) { b.y = FL.sign(b.y) * (F.GOAL_HW - 0.12); b.vy *= -0.15; b.vx *= 0.6; }
    if (b.z > F.GOAL_H - 0.15) { b.z = F.GOAL_H - 0.15; if (b.vz > 0) b.vz *= -0.2; }
    b.vx *= 0.985; b.vy *= 0.985;
  };

  /* Ball over a line? Returns true when play stops. */
  M.crossed = function (b) {
    var last = this.lastTouch ? this.lastTouch.team : 0;
    // only outward movement counts: a throw-in starts from beyond the line
    if (Math.abs(b.y) > F.HW + 0.11 && b.vy * b.y >= 0) {
      this.setRestart('throw', 1 - last, clamp(b.x, -F.HL + 1, F.HL - 1), FL.sign(b.y) * F.HW);
      return true;
    }
    if (Math.abs(b.x) <= F.HL + 0.11) return false;
    var s = FL.sign(b.x), def = this.teams[0].dir === -s ? 0 : 1;
    if (Math.abs(b.y) < F.GOAL_HW && b.z < F.GOAL_H) { this.goal(1 - def); return true; }
    if (last === def) this.setRestart('corner', 1 - def, s * (F.HL - 0.3), FL.sign(b.y) * (F.HW - 0.3));
    else this.setRestart('goalkick', def, s * (F.HL - F.SIX_D), FL.sign(b.y) * 4);
    return true;
  };

  M.goal = function (team) {
    var sh = this.shot, who = sh && sh.p.team === team ? sh.p : this.lastTouch, own = who && who.team !== team;
    if (sh && sh.p.team === team && !sh.counted) { sh.counted = true; this.stats[team].onTarget++; }
    else if (!sh && !own) { this.stats[team].shots++; this.stats[team].onTarget++; }
    this.score[team]++; this.scoredBy = team; this.scorer = who;
    var fed = this.feed && this.feed.to === who && !own ? this.feed.from : null;
    this.goals.push({ team: team, p: who, own: !!own, assist: fed, minute: Math.min(this.half * 45, Math.floor(this.minute()) + 1) });
    this.phase = 'goal'; this.phaseT = 0;
    this.carrier = this.holder = this.passTo = this.passFrom = this.shot = this.threat = null;
    for (var i = 0; i < this.players.length; i++) { var p = this.players[i]; p.buf = p.plan = p.run = p.show = null; if (p.team === team && p.st === 'move') P.set(p, 'celebrate'); }
    this.emit('goal', { team: team, p: who, own: !!own });
  };

  /* How a goal is celebrated. Every man has a favourite, which he does about
     half the time. Worked out from where and when it happened, not from the
     match's own dice, so nothing that follows is changed by it. */
  var SHOWS = ['kneeslide', 'plane', 'starjump', 'backflip', 'skypoint', 'pump'];
  M.choose = function (p) {
    var name = String(p.def.last || p.index), h = p.index * 7, i, k = Math.floor(Math.abs(p.x * 97 + p.y * 57) + this.tick);
    for (i = 0; i < name.length; i++) h = h * 31 + name.charCodeAt(i) & 0xffff;
    return SHOWS[(k % 2 ? h : k >> 1) % SHOWS.length];
  };

  M.celebrate = function (p) {
    if (p.team !== this.scoredBy) { P.stop(p); return; }
    if (p.st === 'move') P.set(p, 'celebrate');
    if (p.st !== 'celebrate') { P.stop(p); return; }
    var w = this.scorer && this.scorer.team === p.team ? this.scorer : this.teams[p.team].players[10], dir = this.teams[p.team].dir;
    if (p === w) {
      // the scorer heads for the corner flag, then does his piece
      if (p.show && p.show.a !== 'plane') { P.stop(p); return; }
      if (p.stT < DT * 1.5 || !p.cheer) p.cheer = this.choose(p);
      var cx = dir * (F.HL - 4) - p.x, cy = FL.sign(p.y || 1) * (F.HW - 5) - p.y, room = Math.sqrt(cx * cx + cy * cy), a = p.cheer;
      if (a === 'plane') {
        // banking from side to side on the way
        if (p.stT > 2.7 || room < 2) { p.show = null; P.stop(p); return; }
        if (p.stT > 0.25 && !p.show) p.show = { a: 'plane', t: 0 };
        var bank = Math.sin(p.stT * 3.6) * 0.75, cs = Math.cos(bank), sn = Math.sin(bank);
        P.go(this, p, cx * cs - cy * sn, cx * sn + cy * cs, false);
      } else if (p.stT < (a === 'pump' ? 2.1 : 0.85) && room > 1.5) P.go(this, p, cx, cy, a === 'kneeslide');
      else if (a === 'pump' || p.stT > 4) P.stop(p);
      else {
        // no run-up, no slide
        if (a === 'kneeslide' && FL.len(p.vx, p.vy) < 4) a = 'skypoint';
        p.show = { a: a, t: 0 }; P.stop(p);
        if (a === 'kneeslide') this.emit('knees', { p: p });
      }
    } else if (!p.gk && !(p.show && p.show.a !== 'plane') && dist(p.x, p.y, w.x, w.y) > 2.2 + (p.index % 3) * 0.7 && dist(p.x, p.y, w.x, w.y) < 36) {
      P.go(this, p, w.x - p.x, w.y - p.y, false);
      if (p.index % 5 === 3 && p.stT > 0.3 && !p.show) p.show = { a: 'plane', t: 0 };
    } else {
      // the others join in when they get there, not all the same way
      P.stop(p);
      if (p.show && p.show.a === 'plane') p.show = null;
      if (!p.show && p.stT > 1 && FL.len(p.vx, p.vy) < 1 && p.index % 4 < 2) p.show = { a: p.index % 4 ? 'skypoint' : 'starjump', t: 0 };
    }
  };

  /* ---------- Players meeting the ball ---------- */

  /* Is his boot up there, in an overhead kick? He went up for one ball. If
     somebody has got to it before him, it has to come to his boot by itself. */
  function boot(m, p) {
    return p.st === 'overhead' && p.stT > A.OVER_HIT[0] && p.stT < A.OVER_HIT[1] && (!p.over || p.over.id === m.kickId || Math.abs(m.ball.z + 0.16 - A.OVER_BOOT - p.z) < 0.35);
  }

  /* A high ball with a man from each side under it: they go up together and
     one of them wins it, whoever was standing a few inches nearer. The other
     is beaten, and it goes over him. Settled once for each ball. */
  M.contest = function (first) {
    var b = this.ball, up = [null, null], best = [-9, -9], i, p, s;
    this.duel = this.kickId; this.above = null;
    for (i = 0; i < this.players.length; i++) {
      p = this.players[i];
      if (p.out || p.touchCd > 0 || p === this.noTouch || this.isEarly(p) || (p.st !== 'move' && !(p.st === 'header' && p.stT < 0.38) && !boot(this, p))) continue;
      if ((p.gk && K.inBox(this, p, b.x, b.y)) || dist(p.x, p.y, b.x, b.y) > 1.7) continue;
      // one who has not gone up for it does not win what is over his head
      if (p.st === 'move' && b.z > A.headTop(p) + 0.1) continue;
      s = A.leap(this, p);
      if (s > best[p.team]) { best[p.team] = s; up[p.team] = p; }
    }
    if (!up[0] || !up[1]) return first;
    // the better man in the air wins more of them, never all of them
    var t = best[0] + 1.4 * this.rng.next() > best[1] + 1.4 * this.rng.next() ? 0 : 1, w = up[t];
    for (i = 0; i < 11; i++) { p = this.teams[1 - t].players[i]; if (!p.gk && dist(p.x, p.y, b.x, b.y) < 1.7) p.touchCd = Math.max(p.touchCd, 0.4); }
    A.jump(up[0]); A.jump(up[1]);
    this.above = w; w.touchCd = 0;
    this.emit('duel', { won: w, lost: up[1 - t] });
    return dist(w.x, w.y, b.x, b.y) < 1.05 ? w : null;
  };

  M.WALL = 0.3;         // metres further to either side that a Brick Wall gets in the way of a shot
  M.FOOT = 0.5;         // metres from him: nearer than this the ball is at his foot
  M.BROW = 0.35;        // and nearer than this to his forehead, at his head

  /* The ball is his, but it has not got to his foot yet, or to his head: it
     comes the rest of the way first. Played from as far off as he can reach it
     turned in the grass a yard from him, as if nobody had touched it. */
  M.coming = function (p, high) {
    var b = this.ball, up = high && !AI.untold(this, p), x = b.x - p.x, y = b.y - p.y, z = up ? b.z - p.z - 1.72 : 0, d = Math.sqrt(x * x + y * y + z * z), nx = b.x + b.vx * DT, ny = b.y + b.vy * DT;
    // not one that would be out by then, or in
    if (d <= (up ? M.BROW : M.FOOT) || Math.abs(nx) > F.HL - 0.2 || Math.abs(ny) > F.HW - 0.2) return false;
    nx -= p.x + p.vx * DT; ny -= p.y + p.vy * DT; if (up) z += b.vz * DT - (p.st === 'header' ? P.rise(p, p.stT + DT) - p.z : 0);
    return Math.sqrt(nx * nx + ny * ny + z * z) < d - 0.01;
  };

  M.contacts = function () {
    var b = this.ball, c = this.carrier, best = null, bs = 9, i, p, d, q = this.claim;
    this.claim = null;
    if (this.holder) return;
    // an overhead kick that has won it waits until it is over him, where his boot is
    if ((p = this.overDue)) {
      if (p.st === 'overhead' && p.over && p.over.mine === this.kickId && !c) { if (A.overWaits(this, p)) return; this.overDue = null; this.found(p); this.noTouch = null; A.overhead(this, p); return; }
      this.overDue = null;
    }
    var dc = c ? dist(c.x, c.y, b.x, b.y) : 0, high = b.z >= 1.5;
    // one on its way to a man's foot is his, whoever else is near
    if (q && (q.id !== this.kickId || q.of !== c || q.p.out || (q.p.st !== 'move' && q.p.st !== 'header'))) q = null;
    if (q) { best = q.p; high = q.high; if (this.time - q.t < 0.2 && this.coming(best, high)) { this.claim = q; return; } }
    else for (i = 0; i < this.players.length; i++) {
      p = this.players[i];
      if (p === c || p.touchCd > 0 || p === this.noTouch) continue;
      if (p.st !== 'move' && !(p.st === 'header' && p.stT < 0.38) && !boot(this, p)) continue;
      if (p.gk && K.inBox(this, p, b.x, b.y)) continue;     // hands, handled elsewhere
      // one who was offside leaves it alone, unless it was you who played it to him
      if (this.early && this.passTo !== p && !(this.isHuman(p.team) && this.ctrl[p.team] === p) && this.isEarly(p)) continue;
      if (c && (c.team === p.team || high)) continue;
      d = dist(p.x, p.y, b.x, b.y);
      var reach;
      if (p.st === 'overhead') { if (b.z < 1 || b.z > A.OVER_HIGH + 0.15) continue; reach = 0.95; }
      else if (high) { var won = this.above === p && this.duel === this.kickId; if (b.z > A.headTop(p) + (won ? 0.3 : 0)) continue; reach = won ? 1.05 : p.st === 'header' ? 0.80 : 0.55; }
      else if (b.z > 0.95) reach = 0.60;
      else reach = 0.82 + (this.passTo === p ? 0.15 : 0);
      var wall = this.kind === 'shot' && p.is.wall ? M.WALL : 0;
      if (this.kind === 'shot' && p.team !== this.kicker.team) reach = wall && !high ? 0.52 + wall : Math.min(reach, 0.52);
      // standing beside the kicker is not enough to block him, only in front
      if (this.kickT < 0.16 && !c && this.kicker && this.kicker.team !== p.team && this.kind !== 'loose') {
        if ((p.x - b.x) * b.vx + (p.y - b.y) * b.vy < 0) continue;
        reach = Math.min(reach, 0.40 + wall);
      }
      if (d > reach) continue;
      // a team-mate lets a shot run
      if (this.kind === 'shot' && p.team === this.kicker.team && this.kickT < 1.2 && !p.buf) continue;
      // closely controlled balls have to be tackled for; loose touches do not
      if (c && (dc < 1.1 || d > dc * 0.8 || this.holdT < 0.35)) continue;
      var s = d - (high ? 0.45 * p.n.heading + 0.15 * p.n.strength + (p.st === 'header' ? 0.25 : p.st === 'overhead' ? 0.4 : 0) + 0.35 * this.rng.next() : 0);
      if (s < bs) { bs = s; best = p; }
    }
    if (best && this.isEarly(best)) { this.offsideBy(best); return; }
    if (best && !q && high && !c && this.kind !== 'shot' && this.duel !== this.kickId) best = this.contest(best);
    if (!best) return;
    p = best;
    if (!q && p.st !== 'overhead' && this.coming(p, high)) { this.claim = { p: p, id: this.kickId, of: c, high: high, t: this.time }; if (c) c.touchCd = Math.max(c.touchCd, 0.2); return; }
    if (p.st === 'overhead') { if (A.overWaits(this, p)) { p.over.mine = this.kickId; this.overDue = p; return; } this.found(p); this.noTouch = null; A.overhead(this, p); return; }

    var foe = this.kicker && this.kicker.team !== p.team, rel = Math.sqrt(Math.pow(b.vx - p.vx, 2) + Math.pow(b.vy - p.vy, 2) + b.vz * b.vz);
    // a fast ball struck by the other side is cut out, deflected or missed
    if (foe && !c && this.kickT < 2.5 && !high) {
      if (this.kind === 'shot' && rel > 14) { this.deflect(p, r2(this.rng)); return; }
      if (rel > 11) {
        var L = AI.LEVEL[this.teams[p.team].level], roll = this.rng.next(), cut = 0.30 + 0.42 * p.n.positioning - (rel - 11) * 0.018 + L.read - (this.kind === 'pass' ? A.FEINT.foot * L.fooled * A.disguise(this.kicker) : 0);
        if (roll > cut + 0.25) { p.touchCd = 0.35; return; }
        if (roll > cut) { this.deflect(p, 0.45); return; }
      }
    }
    if (c) this.emit('steal', { p: p, from: c });
    if (high && AI.untold(this, p)) { A.trap(this, p); return; }
    if (high) {
      var bf = p.buf, h; p.buf = null;
      h = AI.headerChoice(this, p);
      // a flick while it was in the air says which way he heads it
      var hm = this.teams[p.team].human;
      if (this.isHuman(p.team) && this.ctrl[p.team] === p && hm.flick === this.kickId) h = { want: hm.dx * this.teams[p.team].dir > 0.4 && A.aimAtGoal(this, p, hm.dx, hm.dy) !== null ? 'shoot' : 'pass', dx: hm.dx, dy: hm.dy };
      this.found(p);
      if (bf && bf.type === 'aim') A.headTo(this, p, bf.aim); else A.head(this, p, h.want, h.dx, h.dy);
      this.noTouch = null;
      if (this.isHuman(p.team) && this.passTo) { this.ctrl[p.team] = this.passTo; this.teams[p.team].human.lock = 0.4; }
      return;
    }
    if (p.buf) {
      // first-time strike
      var use = p.buf; p.buf = null;
      this.found(p); this.noTouch = null;
      if (this.useBuffer(p, use)) return;
    }
    A.receive(this, p);
  };

  M.useBuffer = function (p, bf) {
    var T = this.teams[p.team];
    if (bf.type === 'aim') return H.fire(this, p, bf.aim);
    if (bf.type === 'shoot') return A.shoot(this, p, this.rng.range(1.2, 3.1) * (this.rng.chance(0.5) ? 1 : -1), this.rng.range(0.2, 1.4), bf.power, 0);
    if (bf.type === 'clear') return A.clear(this, p, T.dir * 0.8, FL.sign(p.y) * 0.6);
    return false;
  };

  /* It comes off him: off the side of him that it is on, and the more squarely
     it hits him the more it comes back. It never goes on through him. */
  M.deflect = function (p, keep) {
    var b = this.ball, r = this.rng, sp = len(b.vx, b.vy), side = (b.vx * (b.y - p.y) - b.vy * (b.x - p.x)) / (sp || 1), least = FL.lerp(1.3, 0.3, clamp(Math.abs(side) / 0.35, 0, 1));
    var a = Math.atan2(b.vy, b.vx) + (side > 0 ? 1 : -1) * r.range(least, r.chance(0.6) ? least + 0.8 : 2.7), shot = this.shot;
    p.touchCd = 0.4;
    A.loose(this, p, Math.cos(a) * sp * keep, Math.sin(a) * sp * keep, r.range(0, 2.8));
    this.shot = shot;
    this.emit('block', { p: p });
  };
})(typeof window !== 'undefined' ? window : globalThis);
