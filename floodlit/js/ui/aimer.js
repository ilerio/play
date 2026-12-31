/* From a finger, or a mouse used as one, to what your man does.

   He runs by himself. A quick flick sets him going and he keeps going; flick
   the same way again and he knocks the ball ahead and tears after it; a tap
   stops him, and a second tap straight after shoots. To kick, press and pull back, away from where the ball should
   go, as if drawing a catapult: the match slows right down, a dotted line
   shows the flight, and letting go plays it. Where the pull reaches decides
   what it is: a team-mate gets a pass, open grass a ball into space, and
   anything that reaches the goal is a shot. For a shot the direction picks the
   spot and the length of the pull is the power, so pulling further only ever
   makes it harder. Short balls go along the ground and long ones through the
   air.

   A shot is not finished with when it leaves his foot: swipe across it while
   it is in the air and it bends that way, further for a longer swipe. The
   match slows a little to give time for it.

   Nothing has to be touched: a gesture can start anywhere on the screen.
   Without the ball your men chase by themselves. Dragged anywhere, the finger
   has the nearest one slide in that way, as soon as it has gone far enough to
   say which. A tap has him tackle, going to the ball first if it is out of
   reach, and the button under the thumb (ui/attack.js) has him slide for it. */
(function (root) {
  'use strict';
  var FL = root.FL = root.FL || {};
  var F = FL.Pitch, ISO = FL.ISO, clamp = FL.clamp;

  var SLOW = 0.12;      // speed of the match while you aim
  var HOLD = 0.18;      // seconds a press lasts before it is an aim and not a flick
  var GRACE = 0.12;     // an aim let go sooner than this after it began may have been a slow flick
  var STILL = 0.5;      // it was one if the finger left at this much of its best speed, and at
  var GOING = 150;      // so many pixels a second or more. A pull comes to rest first
  var FLICK = 14;       // how far the pointer has to travel to be a flick and not a tap
  var DRAG = 26;        // without the ball: dragged this far, with the finger still down, he slides that way
  var JUST = 0.2;       // seconds: a press this soon after losing the ball was meant for when he had it
  var MIN = 12;         // a pull shorter than this kicks nothing
  var AFTER = 10;       // how far the pointer has to travel to bend a shot in the air, and
  var ROUND = 55;       // how far across the shot bends it as much as he can
  var FLIGHT = 0.5;     // speed of the match while there is a shot to bend, for so many
  var LOOK = 0.5;       // seconds of it, or for as long as it is being bent
  var PULL = 3.4;       // the mark goes this many times as far as the pointer is pulled
  var LOFT = 23;        // metres: further than this and a pass is lifted
  var BURST = 1.3;      // seconds of flat-out running after the ball is knocked ahead
  var SAME = 0.88;      // cosine: closer than this is the same direction again
  var RUN = 4.8;        // metres a second: faster than this a man is on a run, not jogging about
  var DOUBLE = 0.4;     // seconds between two taps that make a double tap
  var NEAR = 5;         // metres: a cross aimed this near a man is meant for him
  var BOX = 12;         // metres: from the wing, a mark in front of goal means the nearest man there, as far off as this
  var NIP = 13;         // metres: from the wing, further than this and with somebody in the way, it goes over him
  var SHORT = 1.5;      // metres: a pull that stops this near the goal has reached it
  var ASTRAY = 0.1;     // radians: past the goal, a pull may be this far wide of a post and still be a shot
  var FINE = ISO.A / 8; // the marks and pulls below were set when a metre was 8 across
  var STEP = ISO.A * Math.sqrt(1.25);   // how far a metre straight up the pitch is on the screen

  function Aimer(input, renderer) { this.input = input; this.renderer = renderer; this.reset(); }
  FL.Aimer = Aimer;
  var A = Aimer.prototype;
  Aimer.LOFT = LOFT; Aimer.BURST = BURST; Aimer.RUN = RUN;

  A.reset = function () {
    this.on = null; this.g = null; this.pace = 1; this.dir = null; this.burst = 0; this.keen = null; this.nudged = false; this.sent = 0; this.pend = [];
    this.man = null; this.clock = 0; this.hadAt = -9; this.tapAt = -9; this.tapFor = null; this.acted = false; this.theirs = false; this.given = false;
  };

  /* An attack begins with the man already on his way. */
  A.begin = function (m) {
    var p = m.ctrl[0], v = Math.sqrt(p.vx * p.vx + p.vy * p.vy);
    this.man = p; this.given = true;
    this.dir = m.carrier === p && v > 1.5 ? { x: p.vx / v, y: p.vy / v } : null;
  };

  /* Pulling back is how it comes; the Options page can turn it round. */
  function pull() { return !FL.options || FL.options.aim !== 'push'; }

  /* A new man, or the ball gone: nobody is running anywhere any more. The
     one exception is a man the ball is played to while he is tearing
     forward: he was running already, so he takes it in his stride. */
  A.sync = function (m) {
    var me = m.ctrl[0], v, theirs = !!m.carrier && m.carrier.team !== 0;
    if (me !== this.man) {
      this.man = me; this.dir = null; this.burst = 0; this.keen = null; this.given = false;
      if (m.passTo === me && !m.restart && (v = Math.sqrt(me.vx * me.vx + me.vy * me.vy)) > RUN && me.vx > 0.6 * v) { this.dir = { x: me.vx / v, y: me.vy / v }; this.given = true; }
    } // the moment they win it; a way to run given after that stands
    else if (m.restart || m.holder || (theirs && !this.theirs)) { this.dir = null; this.burst = 0; this.keen = null; }
    this.theirs = theirs;
  };

  /* How fast the match should run just now. */
  A.speed = function (m, dt) {
    var want = 1, p = m.ctrl[0], H = FL.Human;
    if (!m.restart) {
      if (this.on) want = H.waiting(m, 0) ? (p.eta < 0.42 ? 0.22 : p.eta < 0.8 ? 0.42 : 0.8) : SLOW;
      // a press that may yet turn into an aim already takes the pace off
      else if (this.g && H.onBall(m, 0)) want = 0.5;
      else if (H.canBend(m, 0) && (m.kickT < LOOK || (this.g && this.g.bent))) want = FLIGHT;
    }
    this.pace += (want - this.pace) * Math.min(1, dt * (want < this.pace ? 22 : 12));
    return this.pace;
  };

  /* Once per drawn frame: read what was pressed, and move the mark. */
  A.look = function (m, dt) {
    var inp = this.input, H = FL.Human, list = inp.take(), i, e, on, g;
    this.clock += dt;
    this.sync(m);
    if (H.onBall(m, 0)) this.hadAt = this.clock;
    for (i = 0; i < list.length; i++) {
      e = list[i];
      if (e.n === 'ptr') {
        if (!e.down) this.lift(m, e);
        else if (!this.g && !this.on) { this.g = { x0: e.x, y0: e.y, t0: this.clock, other: !!e.other, way: [[this.clock, e.x, e.y]], aimed: 0, his: this.clock - this.hadAt < JUST, slid: false }; this.acted = true; }
      } else if (e.n === 'other') { if (this.on) this.on.flip = !this.on.flip; else if (this.g) this.g.other = !this.g.other; }
      else if (e.n === 'slide') { this.acted = true; if (!H.onBall(m, 0)) this.pend.push({ slide: true }); }
      else if (e.n === 'over') { this.acted = true; if (H.canOver(m, 0)) { this.halt(); this.pend.push({ quick: 'overhead' }); } }
    }

    g = this.g;
    if (g && !g.slid && !this.on) this.curl(m, g, inp.mouse.x, inp.mouse.y);
    // no waiting for the finger to come up: by then the ball has gone
    if (g && !g.his && !g.slid && !g.bent && !this.on && !H.onBall(m, 0)) { var gx = inp.mouse.x - g.x0, gy = inp.mouse.y - g.y0; if (gx * gx + gy * gy >= DRAG * DRAG) { g.slid = true; this.slide(m, gx, gy); } }
    // a press held long enough becomes an aim
    if (g && this.clock - g.t0 < HOLD + GRACE + 0.06) g.way.push([this.clock, inp.mouse.x, inp.mouse.y]);
    if (g && !this.on && !g.slid && this.clock - g.t0 >= HOLD && H.onBall(m, 0)) this.start(m);

    on = this.on;
    if (!on) return;
    on.t += dt;
    if (!H.onBall(m, 0)) { this.on = null; return; }
    this.mark(m, on);
    var b = m.ball, gu = ISO.x(b.x, b.y), gv = ISO.y(b.x, b.y, 0);
    on.u = clamp(on.u, gu - 440 * FINE, gu + 540 * FINE); on.v = clamp(on.v, gv - 340 * FINE, gv + 270 * FINE);
    on.aim = this.read(m, on);
  };

  /* ---------- Running ---------- */

  /* Set him going along the ground direction (x, y). The same way a second
     time knocks the ball on ahead of him and he goes flat out after it, at
     once or as soon as the ball gets to him. */
  A.steer = function (m, x, y) {
    var l = Math.sqrt(x * x + y * y), d = this.dir, on, same;
    if (l < 0.01 || m.restart) return;
    x /= l; y /= l;
    // the way he was already going when the attack began is not a first flick
    on = d && d.x * x + d.y * y > SAME; same = !this.given && on;
    // turning sharply ends a sprint: he has to brake for it
    if (!on) { this.keen = null; if (d && d.x * x + d.y * y < 0.62) this.burst = 0; }
    this.dir = { x: x, y: y }; this.given = false;
    if (!FL.Human.onBall(m, 0)) return;       // it has just got away from him: that is where he goes if he gets it back
    if (FL.Human.waiting(m, 0)) this.pend.push({ flick: true });
    if (!on && m.carrier === m.ctrl[0]) this.pend.push({ cut: true });
    if (!same) return;
    if (m.carrier === m.ctrl[0]) { this.pend.push({ knock: true }); this.burst = BURST; this.sent++; }
    // a high one in front of goal he is going to head: there is no running on with that
    else if (FL.Human.waiting(m, 0) && !FL.AI.headable(m)) { this.keen = m.ctrl[0]; this.sent++; }
  };
  /* Without the ball: in he goes, the way the finger went. */
  A.slide = function (m, dx, dy) {
    var r = this.input.run({ x: dx, y: dy });
    if (m.restart) return;
    this.halt(); this.pend.push({ slide: true, way: Math.atan2(r.y, r.x) });
  };
  /* Across a shot of yours in the air: how far the finger is to one side of
     the way the ball goes over the screen. True if it bends it. */
  A.curl = function (m, g, x, y) {
    var b = m.ball, dx = x - g.x0, dy = y - g.y0, u = b.vx + b.vy, v = (b.vy - b.vx) / 2;
    if (!FL.Human.canBend(m, 0) || (!g.bent && dx * dx + dy * dy < AFTER * AFTER)) return false;
    g.bent = true; this.bend = clamp((u * dy - v * dx) / Math.sqrt(u * u + v * v) / ROUND, -1, 1);
    return true;
  };
  A.halt = function () { this.dir = null; this.burst = 0; this.keen = null; this.given = false; };

  /* Is he flat out because you said so, or going to be as soon as the ball
     gets to him? Then which way, for the arrow over his head. n goes up each
     time he is told. */
  A.running = function (m) {
    var p = m.ctrl[0], d = this.dir;
    if (!d || this.on || p !== this.man || m.restart || p.buf || !(this.burst > 0 || this.keen === p)) return null;
    return { x: d.x, y: d.y, n: this.sent };
  };

  /* Was the finger still on its way when it left the glass? A flick leaves
     at speed. A pull has come to rest, or very nearly. */
  function flying(g, t, x, y) {
    var w = g.way.concat([[t, x, y]]), best = 0, now = 0, i, j, v, n = w.length - 1;
    for (j = n; j > 0; j--) {
      for (i = j - 1; i > 0 && w[j][0] - w[i][0] < 0.045; i--);
      v = Math.sqrt((w[j][1] - w[i][1]) * (w[j][1] - w[i][1]) + (w[j][2] - w[i][2]) * (w[j][2] - w[i][2])) / Math.max(0.016, w[j][0] - w[i][0]);
      if (j === n) now = v;
      if (v > best) best = v;
    }
    return now > GOING && now > STILL * best;
  }

  /* The finger has come up. A phone may also take a touch away, when it
     wanders near the edge of the screen: that counts as letting go of it. */
  A.lift = function (m, e) {
    var g = this.g, on = this.on, H = FL.Human, dx, dy, d, r;
    if (!g) return;
    if (g.slid) { this.g = null; return; }
    // a quick swipe can be over before it has been looked at
    if (!on && this.curl(m, g, e.x, e.y)) this.pend.push({ bend: this.bend });
    if (g.bent) { this.g = null; return; }
    dx = e.x - g.x0; dy = e.y - g.y0; d = Math.sqrt(dx * dx + dy * dy);
    // it had been an aim, but the ball ran loose for a moment: it still is one
    if (!on && g.aimed) {
      if (H.onBall(m, 0)) { this.start(m); on = this.on; } else { this.g = null; return; }
    }
    this.g = null;
    if (on) {
      if (on.t >= GRACE || d < FLICK || g.aimed > 1 || !flying(g, this.clock, e.x, e.y)) { this.finish(m); return; }
      this.on = null;
    } else if (e.gone && d < FLICK) return;
    if (d >= FLICK) {
      if (!g.his && !H.onBall(m, 0)) { this.slide(m, dx, dy); return; }
      r = this.input.run({ x: dx, y: dy });
      this.steer(m, r.x, r.y);
      return;
    }
    var me = m.ctrl[0], twice = this.clock - this.tapAt < DOUBLE && this.tapFor === me, R = m.restart;
    this.tapAt = -9;
    // without the ball: a tackle, or with the other mouse button a slide
    if (!H.onBall(m, 0)) { this.halt(); this.pend.push(g.other ? { slide: true } : { tackle: true }); return; }
    if (g.other && H.canOver(m, 0)) { this.halt(); this.pend.push({ quick: 'overhead' }); return; }
    // the first tap stops him, and a second one shoots, wherever the ball is
    // his: at his feet, on its way to him, or waiting to be struck
    if (twice && !(R && R.type !== 'freekick' && R.type !== 'penalty')) { this.pend.push({ quick: 'shoot' }); return; }
    this.tapAt = this.clock; this.tapFor = me;
    if (!R) this.halt();
  };

  /* ---------- Aiming ---------- */

  A.start = function (m) {
    var g = this.g;
    this.acted = true; this.keen = null; g.aimed++;
    this.on = { flip: !!g.other, t: 0, u: 0, v: 0, aim: null, far: 0, lofted: false, x0: g.x0, y0: g.y0 };
    this.mark(m, this.on);
    this.on.aim = this.read(m, this.on);
  };

  /* Where the pull puts the mark: as far the other side of him as the
     pointer has been drawn back, and then some. */
  A.mark = function (m, on) {
    var inp = this.input, r = this.renderer, p = m.ctrl[0], b = m.ball, dx = inp.mouse.x - on.x0, dy = inp.mouse.y - on.y0;
    var k = r.pull * PULL * (pull() ? -1 : 1), wait = FL.Human.waiting(m, 0), ax = wait ? p.x : b.x, ay = wait ? p.y : b.y;
    on.far = Math.sqrt(dx * dx + dy * dy);
    on.u = ISO.x(ax, ay) + dx * k; on.v = ISO.y(ax, ay, 0) + dy * k;
  };

  A.finish = function (m) {
    var on = this.on, aim;
    this.on = null;
    if (!on) return;
    this.mark(m, on);
    aim = this.read(m, on);
    if (aim) this.pend.push({ kick: aim });
  };

  /* What is under the mark? */
  A.read = function (m, on) {
    var u = on.u, v = on.v, p = m.ctrl[0], b = m.ball, best = null, bs = 20 * FINE, i;
    var thrown = m.restart && m.restart.type === 'throw', wait = FL.Human.waiting(m, 0), fx = wait ? p.x : b.x, fy = wait ? p.y : b.y;
    if (on.far < MIN) return null;      // hardly pulled at all: never mind
    var ex = (u - 2 * v) / (2 * ISO.A), ey = (u + 2 * v) / (2 * ISO.A), shot = thrown ? null : this.atGoal(m, on, fx, fy, ex, ey);
    if (shot && shot.sure) return shot.aim;
    for (i = 1; i < 11; i++) {
      var q = m.teams[0].players[i];
      if (q === p || q.out) continue;
      var fu = ISO.x(q.x, q.y), fv = ISO.y(q.x, q.y, 0), dv = v > fv ? v - fv : v < fv - 25 ? fv - 25 - v : 0, d = Math.sqrt((u - fu) * (u - fu) + dv * dv);
      if (d < bs) { bs = d; best = q; }
    }
    if (shot && !best) return shot.aim;
    var box = !thrown && FL.Actions.wing(m, p, fx, fy) ? this.inBox(m, p, fx, fy, ex, ey, best) : null;
    if (box) best = box;
    var x = clamp(ex, -F.HL + 1, F.HL - 1), gy = clamp(ey, -F.HW + 1, F.HW - 1);
    // short ones roll and long ones fly; the other button turns that round
    var far = best ? FL.dist(fx, fy, best.x, best.y) : FL.dist(fx, fy, x, gy);
    // and from the wing, over anybody in the way
    on.lofted = far > LOFT + (on.lofted ? -1 : 1) || !!box && far > NIP && FL.Actions.lane(m, p, box.x, box.y, 16) < (on.lofted ? 0.8 : 0.6);
    var high = on.lofted !== !!on.flip;
    // a cross finds the nearest man: with a finger on a small screen, a few
    // metres off is as close as anybody gets
    if (!best && high && !thrown && FL.Actions.cross(m, p, x, gy, { x: fx, y: fy })) {
      for (i = 1, bs = NEAR; i < 11; i++) {
        q = m.teams[0].players[i];
        if (q === p || q.out) continue;
        d = FL.dist(x, gy, q.x, q.y);
        if (d < bs) { bs = d; best = q; }
      }
    }
    if (best) return { to: best.index, high: high };
    return { x: x, y: gy, high: high };
  };

  /* From out wide, with the mark in front of goal: who is it for? A small
     screen makes a few metres of a finger's width, and a pull from the wing
     runs across everybody, so too long a one stops at the far post, and
     whoever is nearest the mark is meant, unless it is plainly a pass to
     somebody (there) outside the box. */
  A.inBox = function (m, p, fx, fy, ex, ey, there) {
    var s = FL.sign(fy), far = -s * 8, x = ex, y = ey, best = null, bs = BOX, i, q, d, inside = function (q) { return q.x > F.HL - 21 && Math.abs(q.y) < 14; };
    if (there && !inside(there)) return null;
    if (y * s < far * s) { x = fx + (ex - fx) * (fy - far) / (fy - ey); y = far; }
    x = Math.min(x, F.HL - 5);
    if (x < F.HL - 21 || Math.abs(y) > 14) return null;
    for (i = 1; i < 11; i++) {
      q = m.teams[0].players[i];
      if (q === p || q.out || !inside(q)) continue;
      d = FL.dist(x, y, q.x + q.vx * 0.3, q.y + q.vy * 0.3) + (m.isOff(q) ? 4 : 0);
      if (d < bs) { bs = d; best = q; }
    }
    return best;
  };

  /* Is it pulled at the goal, and far enough to get there? The direction says
     where in the goal, and it stays there however far it is pulled: the length
     is how hard he hits it. Harder ones fly a little higher. sure: pulled
     between the posts, or near enough; otherwise only just wide of one, which
     is a shot too unless there is somebody there to pass to. */
  A.atGoal = function (m, on, fx, fy, ex, ey) {
    var dx = ex - fx, dy = ey - fy, far = F.HL - fx, y, l, r, off, power, R = m.restart;
    if (dx <= 0.01 || far <= 0) return null;
    y = fy + dy * far / dx;                       // where that way crosses the goal line
    l = FL.dist(fx, fy, F.HL, clamp(y, -F.GOAL_HW, F.GOAL_HW));
    r = Math.sqrt(dx * dx + dy * dy);
    if (r < l - SHORT) return null;
    off = Math.abs(y) <= F.GOAL_HW ? 0 : Math.abs(FL.angDiff(Math.atan2(dy, dx), Math.atan2(FL.sign(y) * F.GOAL_HW - fy, far)));
    if (off > ASTRAY && Math.abs(y) > F.GOAL_HW + 0.8) return null;
    power = FL.Human.power(Math.sqrt((on.u - ISO.x(fx, fy)) * (on.u - ISO.x(fx, fy)) + (on.v - ISO.y(fx, fy, 0)) * (on.v - ISO.y(fx, fy, 0))) / STEP);
    return { sure: Math.abs(y) < F.GOAL_HW + 0.8, aim: { goal: { y: clamp(y, -3.3, 3.3), z: FL.Human.height(power, !!on.flip, R && R.type) }, power: power, high: !!on.flip } };
  };

  /* The controls for one step of the match. */
  A.frame = function (m) {
    this.sync(m);
    // Told twice before it got to him: now he has it, he knocks it ahead, and
    // that touch sets him off. Any sooner and he would leave it behind.
    var k = this.keen;
    if (k && m.carrier === k) {
      if (this.nudged && !k.knock) { this.keen = null; this.burst = BURST; }
      else if (!this.nudged && FL.len(k.vx, k.vy) > 2.5) { this.nudged = true; this.pend.push({ knock: true }); }
    } else this.nudged = false;
    var d = this.dir, c = { x: d ? d.x : 0, y: d ? d.y : 0, sprint: this.burst > 0 }, q = this.pend.shift();
    if (this.burst > 0) this.burst -= FL.DT;
    if (q) for (var n in q) c[n] = q[n];
    if (this.on && this.on.aim) c.aim = this.on.aim;
    if (this.g && this.g.bent && c.bend === undefined) c.bend = this.bend;
    if (c.kick && !c.aim) c.aim = c.kick;
    return c;
  };

  /* Everything the renderer needs to draw the line. */
  A.view = function (m) {
    var on = this.on, p = m.ctrl[0], aim = on && on.aim, from = null, i, q, pl, h = m.teams[0].human, inp = this.input, band;
    if (!on) return null;
    band = { x0: on.x0, y0: on.y0, x1: inp.mouse.x, y1: inp.mouse.y, back: pull() };
    if (!aim) return { u: on.u, v: on.v, none: true, band: band };
    if (FL.Human.waiting(m, 0)) {
      i = clamp(Math.round((p.eta + m.pathAge) / FL.Ball.PATH_DT), 0, FL.Ball.PATH_N - 1); q = m.path[i];
      from = { x: p.ix, y: p.iy, z: Math.min(q ? q.z : 0, 2.2), vx: 0, vy: 0, vz: 0, side: 0, top: 0 };
    }
    aim = Object.assign({}, aim, { steady: m.restart ? 1 : clamp(h.aimT / FL.Human.SETTLE, 0, 1) });
    if (aim.goal) { var s = FL.Human.sway(m); aim.goal = { y: aim.goal.y + s.y, z: Math.max(0.1, aim.goal.z + s.z) }; }
    pl = FL.Actions.plan(m, p, aim, from);
    // the camera looks at the goal, not at wherever behind it the pull has got to
    if (aim.goal) return { u: ISO.x(F.HL, aim.goal.y), v: ISO.y(F.HL, aim.goal.y, 0), aim: aim, plan: pl, power: aim.power, path: FL.Ball.trace(from || m.ball, pl.v, pl.side, 0, pl.T), to: null, sure: false, first: !!from, band: band };
    return { u: on.u, v: on.v, aim: aim, plan: pl, path: FL.Ball.trace(from || m.ball, pl.v, pl.side, 0, pl.T), to: pl.to, sure: aim.to >= 0, first: !!from, band: band };
  };
})(typeof window !== 'undefined' ? window : globalThis);
