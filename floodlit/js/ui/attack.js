/* One attack, played by hand: the frozen start that waits for you, the
   controls, slow motion while you aim, how it ended, and the goal shown again.

   Every control frame is kept, so the replay is simply the same attack run a
   second time from the same seed. */
(function (root) {
  'use strict';
  var FL = root.FL = root.FL || {};
  var DT = FL.DT, F = FL.Pitch;
  var NONE = { x: 0, y: 0 };

  // what comes up when it is over, and how long to stay for it
  var ENDS = {
    goal: ['Goal!', 3.0], saved: ['Saved!', 1.25], claimed: ['Keeper has it', 1.0], wide: ['Wide!', 1.3], post: ['Off the post!', 1.3], out: ['Out of play', 0.8],
    offside: ['Offside!', 1.4], lost: ['Lost it', 0.7], cleared: ['Cleared', 0.6], back: ['Move over', 0.5], time: ['Move over', 0.5]
  };

  /* o: everything FL.Chance.create takes, plus ground (a painted stadium),
     onOver(result), note(result) for the small print under the banner,
     replay (false to leave it out), names (men to point out at the start),
     learn (practice: say what to press, unless that is turned off) */
  function Attack(app, o) {
    this.app = app; this.o = o; this.r = app.renderer; this.live = o.human !== false;
    if (!this.live && o.type === 'penalty') o.wait = 2.9;
    this.m = FL.Chance.create(o);
    this.frames = []; this.guess = null; this.acc = 0; this.t = 0; this.n = 0; this.endAt = 0; this.result = null; this.state = 'play'; this.after = 0;
    // nothing moves until you do something, so there is all the time you want to look
    this.hold = this.live ? 1e9 : 0.5; this.slip = 0; this.went = -9; this.slipAt = -9; this.with = {};
    this.r.load(this.m, o.ground); this.r.setView('play'); this.r.wipe = 1;
    app.input.release(); app.input.enabled = true; app.aimer.reset(); app.aimer.begin(this.m);
    FL.Hud.mode = 'attack'; FL.Hud.banner = null; FL.Hud.tag = null;
    this.m.events.length = 0;
    this.names = this.pickNames();
    var old = document.querySelector('.thumb'); if (old) old.remove(); FL.Hud.thumb = null; if (FL.Hud.side) FL.Hud.side.classList.remove('again');
    app.input.touch.loft = false;
  }
  FL.Attack = Attack;
  var K = Attack.prototype;

  /* The men worth knowing about when it starts. */
  K.pickNames = function () {
    var m = this.m, me = m.ctrl[0], list = m.teams[0].players.filter(function (p) { return p !== me && !p.gk && !p.out && p.x > me.x - 6; });
    list.sort(function (a, b) { return FL.dist(a.x, a.y, F.HL, 0) - FL.dist(b.x, b.y, F.HL, 0); });
    return [me].concat(list.slice(0, 4));
  };

  /* One drawn frame. True once there is nothing more to show. */
  K.frame = function (dt) {
    if (this.state === 'replay') return this.replay(dt);
    var m = this.m, a = this.app.aimer, inp = this.app.input, over = m.chance.over, pace = 1, n = 0, extra;
    this.t += dt;
    // the ground is not silent while it waits for you
    if (this.hold > 0 && FL.Sound) FL.Sound.watch(m);
    if (over) {
      this.after += dt;
      if (inp.take().some(function (e) { return e.down; }) && this.after > 0.45) this.slip = 99;
      a.on = null; a.g = null; a.pend.length = 0;
    } else if (this.live) a.look(m, dt);
    else this.dive();

    if (this.hold > 0) {
      this.hold -= dt;
      // a press left over from the screen before does not count
      if (this.live && this.t <= 0.35) a.acted = false;
      else if (this.live && a.acted) this.hold = 0;
      if (this.hold <= 0) this.went = this.t;
      this.acc = DT * 0.999;
    } else {
      if (this.live && !over) pace = a.speed(m, dt);
      if (over === 'goal' && this.after < 0.55) pace = 0.4;
      this.acc += dt * pace;
      // a press is acted on at once, however slowly things are moving
      if (a.pend.length && this.acc < DT) this.acc = DT;
      while (this.acc >= DT && n++ < 6) { this.one(this.live && !m.chance.over ? a.frame(m) : NONE); this.acc -= DT; }
      if (n > 6) this.acc = 0;
    }
    if (m.chance.over && !this.result) this.finish();
    extra = { arrows: true, clock: this.t, aim: this.live && !m.chance.over ? a.view(m) : null, run: this.live && !m.chance.over ? a.running(m) : null, slip: this.live && !m.chance.over && !a.on ? FL.Actions.slipMan(m, m.ctrl[0]) : null, names: m.restart || m.chance.over || (this.hold <= 0 && this.t - this.went > 1.6) ? null : this.names, dive: !this.live && !m.chance.over && m.restart && m.restart.type === 'penalty' ? this.guess || 0 : null, flags: this.live };
    if (extra.slip) this.slipAt = this.t;
    // in a match nothing tells you what to press: that is for practice
    FL.Hud.hints = !!this.o.learn && FL.options.tips; FL.Hud.tip = this.tip(); this.thumb();
    this.r.draw(m, Math.min(1, this.acc / DT), dt, true, extra);
    if (!this.result) return false;
    if (this.slip < 50 && m.chance.overT < ENDS[m.chance.over][1]) return false;
    if (m.chance.over === 'goal' && this.o.replay !== false && this.slip < 50) { this.startReplay(); return false; }
    return true;
  };

  /* The one button, under the left thumb. With the ball it turns a ball along
     the ground into one through the air, or the other way about; with a high
     one coming to him in front of goal he goes for it over his own head;
     without it, he slides in. */
  K.thumb = function () {
    var self = this, inp = this.app.input, b = this.lift, on, ball, aim = this.app.aimer.on;
    if (!b && this.live && FL.Hud.side && !this.result) {
      b = this.lift = FL.Hud.thumb = document.createElement('button'); b.type = 'button'; b.className = 'thumb';
      b.onpointerdown = function (e) {
        e.preventDefault();
        if (!FL.Human.onBall(self.m, 0)) inp.queue.push({ n: 'slide', down: true });
        else if (!self.app.aimer.on && FL.Human.canOver(self.m, 0)) inp.queue.push({ n: 'over', down: true });
        else if (inp.finger) inp.queue.push({ n: 'other', down: true });
        else inp.touch.loft = !inp.touch.loft;
      };
      FL.Hud.side.prepend(b);
    }
    if (!b) return;
    if (this.result) { b.remove(); this.lift = FL.Hud.thumb = null; inp.touch.loft = false; return; }
    ball = FL.Human.onBall(this.m, 0); on = ball && (aim ? !!aim.flip : !!inp.touch.loft);
    if (!ball || (this.lofted && this.lofted !== this.m.ctrl[0])) { inp.touch.loft = false; on = ball && !!(aim && aim.flip); }
    this.lofted = this.m.ctrl[0];
    var me = this.m.ctrl[0], over = ball && !aim && FL.Human.canOver(this.m, 0);
    if (over) on = !!(me.buf && me.buf.aim && me.buf.aim.over);
    b.textContent = !ball ? 'Slide' : over ? 'Bicycle kick' : aim && aim.lofted ? 'Keep it low' : 'Lift it'; b.classList.toggle('on', on); b.setAttribute('aria-pressed', on);
  };

  /* One step of the match. */
  K.one = function (c) {
    var m = this.m, ev;
    this.frames.push(c); this.n++;
    m.step([c, null]); this.r.step(m);
    if (FL.Sound) FL.Sound.watch(m);
    if (!m.events.length) return;
    ev = m.events.splice(0);
    this.r.events(m, ev); FL.Hud.events(m, ev);
    ev.forEach(function (e) { if (e.type === 'kick' && e.data.p.team === 0) this.with[e.data.p.index] = e.data.kind; }, this);
    if (FL.Sound) FL.Sound.events(m, ev);
  };

  K.finish = function () {
    var m = this.m, q = this.result = FL.Chance.result(m), e = ENDS[q.why] || ENDS.lost, big = e[0], who, small = '';
    this.endAt = this.n; this.after = 0;
    if (q.why === 'saved') small = m.teams[1].players[0].def.last + ' gets to it';
    else if (q.goal) { who = m.teams[0].players[q.scorer]; small = who ? who.def.last + (m.overBy === who ? ', bicycle kick' : m.bentBy === who ? ', bending it' : '') + (q.assist >= 0 ? ', from ' + m.teams[0].players[q.assist].def.last : '') : 'Own goal'; }
    else if (q.why === 'offside') small = m.caught.def.last + ' was too far forward';
    else if (q.why === 'wide' || q.why === 'lost' || q.why === 'claimed') { who = m.teams[0].players[q.shooter]; if (who && q.shots) small = who.def.last; }
    if (!this.live) { big = q.goal ? 'They score' : q.saves ? 'Saved!' : q.why === 'post' ? ENDS.post[0] : 'Missed!'; if (q.saves && !q.goal) small = m.teams[1].players[0].def.last + ' keeps it out'; }
    FL.Hud.flash(big, this.o.note ? this.o.note(q, small) : small, q.goal ? m.teams[0].def.kit.shirt : '#5b6b8c', e[1] + 0.3, q.goal && !this.live);
    this.app.input.release();
    if (FL.Sound) FL.Sound.over(q.why, this.live);
    if (this.o.onOver) this.o.onOver(q);
  };

  /* Their penalty: pick which way your keeper goes. */
  K.dive = function () {
    var m = this.m, inp = this.app.input, s = 0, i, q = inp.take(), g;
    // a press left over from the kick before does not count
    if (!m.restart || m.restart.type !== 'penalty' || this.t <= 0.35) return;
    for (i = 0; i < q.length; i++) if (q[i].down && q[i].src === 'mouse') { g = this.r.isoAt(inp.mouse.x, inp.mouse.y); s = g[0] / FL.ISO.A - F.HL < 0 ? -1 : 1; }
    if (s) { this.guess = s; m.guess = s; this.guessAt = this.n; }
  };

  /* ---------- What to press, in a few words ---------- */

  K.tip = function () {
    var m = this.m, H = FL.Human, on = this.app.aimer.on, k = TIPS;
    if (m.chance.over) return '';
    if (!this.live) return !m.restart ? '' : this.guess ? 'Diving ' + (this.guess < 0 ? 'left' : 'right') : k.dive;
    if (H.away(m, 0)) return '';
    if (on && on.aim && on.aim.goal && !(m.restart && m.restart.type === 'penalty')) return k.shot;
    if (m.restart) return on ? k.aim : m.restart.type === 'penalty' || m.restart.type === 'freekick' ? k.set : k.dead;
    if (on) return on.aim && on.aim.to >= 0 && m.isOff(m.teams[0].players[on.aim.to]) ? k.flag : k.aim;
    if (this.hold > 0) return k.start;
    if (H.waiting(m, 0)) return m.ctrl[0].buf && m.ctrl[0].buf.aim && m.ctrl[0].buf.aim.goal ? (m.ctrl[0].buf.aim.over ? k.over : k.told) : !H.onBall(m, 0) ? k.off : H.canOver(m, 0) ? k.both : FL.AI.headable(m) ? k.high : k.first;
    return this.t - this.slipAt < 1.2 ? k.slip : k.ball;
  };
  var TIPS = Attack.TIPS = {
    start: 'Flick anywhere and he runs that way by himself|Hold and pull back to aim, let go to kick',
    ball: 'Flick to turn him. Flick the same way again to knock it ahead|Tap to stop him, tap twice to shoot|Hold and pull back to aim, let go to kick',
    slip: 'Flick across him to slip past|The closer he is, the better',
    aim: 'Pull further back for more power, let go to kick',
    shot: 'Pull further back for more power, let go to kick',
    flag: 'The flag means he is offside|Pick another man, or wait for him to come back',
    first: 'Flick and he runs on with it, twice and he sprints|Hold and pull back to hit it first time|Tap twice to shoot',
    high: 'Go for it: flick and he heads it that way|Tap twice to head for goal',
    both: 'Go for it: flick and he heads it that way|Tap twice to head for goal, or press Bicycle kick',
    over: 'He goes for a bicycle kick',
    told: 'He goes for goal as soon as it gets to him',
    off: 'Drag anywhere and he slides in that way|Tap and he goes and tackles',
    dead: 'Hold and pull back to aim, let go to play it',
    set: 'Hold and pull back, away from the goal, to aim|Further is harder. Tap twice for a quick shot',
    dive: 'Touch an arrow to pick which way he dives'
  };

  /* ---------- Shown again ---------- */

  K.startReplay = function () {
    var from = Math.max(0, this.endAt - Math.round(4.4 / DT)), i, m, self = this;
    m = this.m2 = FL.Chance.create(this.o);
    for (i = 0; i < from; i++) this.again(m, i);
    m.events.length = 0;
    this.i = from; this.state = 'replay'; this.acc = 0; this.after = 0;
    FL.Hud.mode = 'replay'; FL.Hud.banner = null; FL.Hud.men = this.makers(); if (FL.Hud.side) FL.Hud.side.classList.add('again');
    this.r.load(m, this.o.ground); this.r.setView('close'); this.r.wipe = 1;
    self.app.input.release();
  };
  /* The men to read about while it is shown: who scored it, and who made it. */
  K.makers = function () {
    var q = this.result, men = this.m.teams[0].players, by = q.scorer >= 0 ? q.scorer : q.shooter, l = [];
    if (men[by]) l.push({ p: men[by], did: q.scorer >= 0 ? 'Scored it' : 'His shot', by: this.with[by] === 'header' ? 'heading' : 'shooting' });
    if (men[q.assist] && q.assist !== by) l.push({ p: men[q.assist], did: 'Made it', by: this.with[q.assist] === 'header' ? 'heading' : 'passing' });
    return l;
  };
  K.again = function (m, i) {
    if (this.guess && i === this.guessAt) m.guess = this.guess;
    m.step([this.frames[i] || NONE, null]);
  };
  /* How long until the next kick you asked for, among the frames still to be
     shown. The picture may know what is coming: his leg goes back for it. */
  K.due = function (i) {
    for (var k = 0, c; k < 9; k++) if ((c = this.frames[i + k]) && c.kick) return k * DT;
    return 9;
  };
  K.replay = function (dt) {
    var m = this.m2, left = (this.endAt - this.i) * DT, pace = left > 1.5 ? 0.75 : left > 0.75 ? 0.5 : left > -0.35 ? 0.28 : 0.6, n = 0, ev;
    this.after += dt;
    this.acc += dt * pace;
    while (this.acc >= DT && n++ < 6) {
      this.again(m, this.i++); this.acc -= DT; if (this.r.motion) this.r.motion.due = this.due(this.i); this.r.step(m);
      if (FL.Sound) FL.Sound.watch(m, true);
      if (m.events.length) { ev = m.events.splice(0); this.r.events(m, ev.filter(function (e) { return e.type !== 'cut'; })); if (FL.Sound) FL.Sound.events(m, ev, true); }
    }
    this.r.draw(m, Math.min(1, this.acc / DT), dt, true, { replay: true });
    return left < -1.1 || (this.after > 0.3 && this.app.input.take().some(function (e) { return e.down; }));
  };

  /* Put things back as they were when a pause ends. */
  K.resume = function () { this.app.input.release(); this.app.input.enabled = true; this.app.aimer.on = null; this.app.aimer.g = null; };
})(typeof window !== 'undefined' ? window : globalThis);
