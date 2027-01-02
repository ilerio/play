/* Draws a match. Reads the match state, never changes it.
   The scene is painted small, then scaled up in whole pixels. */
(function (root) {
  'use strict';
  var FL = root.FL = root.FL || {};
  var F = FL.Pitch, ISO = FL.ISO, clamp = FL.clamp, lerp = FL.lerp;
  var LOW = 0.06;       // upright: play sits this much of the height above the middle, clear of the card and the tips

  /* How many pixels of the page a phone is wide when it is held upright.
     Held sideways, whatever shows the page may keep a bar along the top, so
     the page itself does not say: the phone does. */
  function across(h) { var s = root.screen, k = s && s.width ? Math.min(s.width, s.height) : 0; return k > h && k < h + 130 ? k : h; }

  function canvas(w, h) { var c = document.createElement('canvas'); c.width = w; c.height = h; return c; }

  function Renderer(target) {
    this.target = target; this.tctx = target.getContext('2d', { alpha: false });
    // the scene and the display are small and made of many little pieces, which
    // is quicker in memory than on the graphics card; only the finished picture
    // is handed over, once a frame
    this.buf = canvas(16, 16); this.ctx = this.buf.getContext('2d', { alpha: false, willReadFrequently: true });
    this.hud = canvas(16, 16); this.hctx = this.hud.getContext('2d', { willReadFrequently: true });
    this.cam = { x: 0, y: 0, set: false };
    this.shadows = {}; this.marks = {};
    this.wipe = 0; this.cheer = 0; this.bulge = { side: 1, t: 9 }; this.trail = [];
    this.puffs = []; this.view = 'play'; this.extra = null;
    this.resize();
  }
  FL.Renderer = Renderer;
  var R = Renderer.prototype;

  R.resize = function () {
    var dpr = window.devicePixelRatio || 1, w = Math.max(320, Math.round(window.innerWidth * dpr)), h = Math.max(200, Math.round(window.innerHeight * dpr));
    var tall = this.tall = w < h, flat = this.flat = !tall && window.innerHeight < 500, root = document.documentElement;
    // flat: a phone on its side. Everything is as big as when it is upright
    var near = Math.max(1, Math.round((flat ? w : h) / 340)), whole, top;
    this.dpr = dpr;
    // the display over the top keeps its size whatever the camera does. A
    // phone held upright has height to spare, so there the width decides
    this.ui = Math.max(1, Math.min(Math.round(h / (flat ? 230 : 290)), tall ? Math.floor(w / 186) : 99));
    // how far a finger's pull goes on the grass does not change with the zoom
    this.pull = dpr / near * ISO.A / 8;
    near = tall || flat ? Math.max(1, Math.min(near, Math.round((tall ? w : across(window.innerHeight) * dpr) / 300 - 0.05))) : Math.max(Math.min(near, 2), Math.round(h / 440));
    // Between attacks: the whole ground, and nearer in one or two steps. Left
    // alone it takes the first in which a man is tall enough to make out
    whole = Math.max(1, Math.min(near, Math.round(Math.min(h / 1000, w / 1810)))); top = near > 3 ? near - 1 : near;
    this.steps = [whole, Math.round((whole + top) / 2), top].filter(function (v, i, l) { return !i || v > l[i - 1]; });
    var pick = (FL.options && FL.options.zoom || 0) - 1, i = 0;
    if (pick < 0) while (i < this.steps.length - 1 && this.steps[i] < dpr * 0.5) i++;
    this.nth = pick < 0 ? i : Math.min(pick, this.steps.length - 1);
    this.scale = this.view === 'wide' ? this.steps[this.nth] : this.view === 'close' && !flat ? near + Math.max(1, Math.round(near * 0.4)) : near;
    // and the page's own buttons are laid out to match (css/style.css)
    if (root) { root.dataset.fit = tall ? 'tall' : flat ? 'flat' : 'wide'; root.style.setProperty('--dot', this.ui / dpr + 'px'); }
    if (this.target.width !== w) this.target.width = w;
    if (this.target.height !== h) this.target.height = h;
    this.w = Math.ceil(w / this.scale); this.h = Math.ceil(h / this.scale);
    // everything is drawn with two dots to the world pixel, unless that pixel
    // is only one of the screen's
    this.fine = this.scale > 1 ? 2 : 1;
    this.buf.width = (this.w + 2) * this.fine; this.buf.height = (this.h + 2) * this.fine;
    this.hw = Math.ceil(w / this.ui); this.hh = Math.ceil(h / this.ui);
    if (this.hud.width !== this.hw) this.hud.width = this.hw;
    if (this.hud.height !== this.hh) this.hud.height = this.hh;
  };

  /* The view between attacks a step nearer, and from the nearest back out to
     the whole ground. */
  R.zoom = function () { FL.options.zoom = (this.nth + 1) % this.steps.length + 1; this.resize(); this.cam.set = false; };
  R.nearest = function () { return this.nth === this.steps.length - 1; };

  /* play: the normal view. wide: from high up. close: for replays. */
  R.setView = function (v) { if (this.view !== v) { this.view = v; this.resize(); } this.cam.set = false; };

  /* The point of the flat world picture under a place on the page. */
  R.isoAt = function (px, py) { return [this.cam.x - this.w / 2 + px * this.dpr / this.scale, this.cam.y - this.h / 2 + py * this.dpr / this.scale]; };

  /* Load kits, looks and the ground for a new match. ground is kept when the
     next match is played in the same one. Every picture of a player is drawn
     the first time it is needed. */
  R.load = function (m, ground) {
    this.stadium = ground || new FL.Stadium(m.teams[0].def.kit, m.teams[1].def.kit);
    this.sets = m.players.map(function (p) {
      var d = m.teams[p.team].def;
      return FL.Sprites.setFor(p.gk ? d.keeper : d.kit, p.def.look, p.gk);
    });
    FL.Sprites.using(this.sets);
    this.motion = new FL.Motion(m);
    this.told = null; this.shown = []; this.held = this.ballAt = null;
    this.cam.set = false; this.trail = []; this.puffs = []; this.cheer = 0; this.bulge.t = 9;
  };

  /* Follow each simulation step, so strides keep time with the match. */
  R.step = function (m) { this.motion.step(m); };

  /* React to things that happened since the last frame. */
  R.events = function (m, list) {
    for (var i = 0; i < list.length; i++) {
      var e = list[i], p = e.data && e.data.p;
      if (e.type === 'cut') { this.wipe = 1; this.cam.set = false; this.trail = []; this.ballAt = null; }
      else if (e.type === 'goal') { this.cheer = 5; this.bulge = { side: FL.sign(m.ball.x), t: 0 }; }
      else if (e.type === 'post' || e.type === 'parry') this.cheer = Math.max(this.cheer, 0.9);
      else if (e.type === 'slide' || e.type === 'trip') this.puff(p.x, p.y, 5);
      else if (e.type === 'kick' && e.data.power > 19 && !e.data.head) this.puff(p.x, p.y, 3);
      else if (e.type === 'dive') this.puff(p.x, p.y, 3);
      else if (e.type === 'slip' && e.data.past) this.puff(e.data.on.x, e.data.on.y, 5);
      else if (e.type === 'knees') this.puff(p.x, p.y, 9);
    }
  };
  R.puff = function (x, y, n) {
    for (var i = 0; i < n; i++) this.puffs.push({ x: x + Math.random() * 0.8 - 0.4, y: y + Math.random() * 0.8 - 0.4, z: 0.1, vz: 1.2 + Math.random() * 1.6, vx: Math.random() * 2 - 1, vy: Math.random() * 2 - 1, t: 0.35 + Math.random() * 0.2 });
  };

  /* ---------- Camera ---------- */

  R.aim = function (m, bx, by, dt) {
    var b = m.ball, fx = bx, fy = by, lead = m.teams[m.possTeam].dir, k, tx, ty, u, v, me, a = this.extra && this.extra.aim, tall = this.tall, flat = this.flat;
    if (this.view === 'wide') {
      // the whole pitch, or as much as fits, sliding along with the ball.
      // On a phone it goes in between the buttons and the words (render/hud.js)
      var dot = this.ui / this.scale, px = this.dpr / this.scale, top = tall ? 27 * dot + 42 * px : 0, foot = tall ? 114 * dot + 26 * px : flat ? 46 * dot : 0;
      var roomX = Math.max(0, 912 - this.w / 2), roomY = Math.max(0, 481 - (this.h - top - foot) / 2);
      tx = clamp(ISO.x(bx, by), -roomX, roomX); ty = clamp(ISO.y(bx, by, 0), -roomY, roomY) - 26 + (foot - top) / 2;
      if (!this.cam.set) { this.cam.x = tx; this.cam.y = ty; this.cam.set = true; }
      k = 1 - Math.exp(-dt * (this.nth ? 2.4 : 1.6)); this.cam.x += (tx - this.cam.x) * k; this.cam.y += (ty - this.cam.y) * k;
      return;
    }
    if (m.phase === 'goal' && m.phaseT > 0.9 && m.scorer) { fx = m.scorer.x; fy = m.scorer.y; }
    else if (!m.restart) {
      fx += clamp(b.vx * 0.38, -7, 7) + lead * 2.6; fy += clamp(b.vy * 0.38, -6, 6);
    } else if (m.restart.type === 'corner') {
      // show the taker and the penalty area together
      fx = lerp(m.restart.x, FL.sign(m.restart.x) * (F.HL - 9), 0.6); fy = lerp(m.restart.y, 0, 0.64);
    } else fx += lead * 3;
    // in a single attack, look further towards the goal
    if (m.chance && this.view === 'play' && m.phase !== 'goal' && !(m.restart && m.restart.type === 'corner')) { fx = lerp(fx, F.HL - 6, clamp((bx + 18) / 110, 0.05, 0.30)); fy *= 0.9; }
    fx = clamp(fx, -43, 44); fy = clamp(fy, -26, 25);
    tx = ISO.x(fx, fy); ty = ISO.y(fx, fy, 0) - 8 - Math.min(b.z, 9) * 4;
    // while aiming, lean towards the mark so there is always room beyond it
    if (a && this.view === 'play') { tx += clamp((a.u - ISO.x(bx, by)) * (tall ? 0.5 : flat ? 0.42 : 0.32), -this.w * 0.26, this.w * 0.26); ty += clamp((a.v - ISO.y(bx, by, 0)) * 0.32, -this.h * 0.24, this.h * 0.24); }
    // An upright phone sees a strip of pitch less than half as wide. To look
    // ahead as far as this would leave your own man off the side of it, so he
    // comes first there, or the ball when it is not on its way to him.
    if (tall) {
      ty += this.h * LOW;
      // a corner is about who is in the middle, but keep the taker out from under the buttons
      if (m.restart && m.restart.type === 'corner') ty = Math.min(ty, ISO.y(bx, by, 0) + this.h * 0.24);
      else if (m.phase === 'play') {
        k = this.w * (a ? 0.43 : 0.26); u = ISO.x(bx, by); v = ISO.y(bx, by, 0);
        // what he is aiming at belongs in the picture too, as far as both will go in
        if (a) { tx = clamp(tx, a.u - this.w * 0.42, a.u + this.w * 0.42); ty = clamp(ty, a.v - this.h * 0.3, a.v + this.h * 0.36); }
        tx = clamp(tx, u - k, u + k); ty = clamp(ty, v - this.h * 0.12, v + this.h * 0.24);
        // on its way to him, and he has to be in the picture to meet it
        me = m.isHuman(0) && !m.restart && m.ctrl[0];
        if (me && m.carrier !== me && FL.Human.onBall(m, 0)) { k = this.w * 0.36; u = ISO.x(me.x, me.y); v = ISO.y(me.x, me.y, 0); tx = clamp(tx, u - k, u + k); ty = clamp(ty, v - this.h * 0.2, v + this.h * 0.32); }
        // he can be a step or two behind one that has bounced off him: aiming must not lose him
        else if (me && a) { u = ISO.x(me.x, me.y); tx = clamp(tx, u - this.w * 0.44, u + this.w * 0.44); }
      }
    }
    // On its side it is height that a phone is short of, so there up and down
    // is what has to be held: your own man, and what he is aiming at.
    if (flat && (m.phase === 'play' || m.restart)) {
      // (shown again it has two cards along the bottom, so everything goes up)
      var corner = !!m.restart && m.restart.type === 'corner', again = this.view === 'close';
      if (again) ty += this.h * 0.14;
      u = ISO.x(bx, by); v = ISO.y(bx, by, 0);
      if (a) { tx = clamp(tx, a.u - this.w * 0.43, a.u + this.w * 0.43); ty = clamp(ty, a.v - this.h * 0.3, a.v + this.h * 0.38); }
      k = this.w * (a || corner ? 0.42 : 0.28);
      tx = clamp(tx, u - k, u + k); ty = clamp(ty, v - this.h * (corner ? 0.3 : a ? 0.27 : again ? 0 : 0.17), v + this.h * (corner && a ? 0.46 : corner || again ? 0.33 : 0.3));
      me = m.isHuman(0) && !m.restart && m.ctrl[0];
      if (me && m.carrier !== me && FL.Human.onBall(m, 0)) { k = this.w * 0.38; u = ISO.x(me.x, me.y); v = ISO.y(me.x, me.y, 0); tx = clamp(tx, u - k, u + k); ty = clamp(ty, v - this.h * 0.26, v + this.h * 0.32); }
    }
    if (!this.cam.set) { this.cam.x = tx; this.cam.y = ty; this.cam.set = true; }
    k = 1 - Math.exp(-dt * (this.view === 'close' ? 6 : tall || flat ? 4.6 : 3.6));
    this.cam.x += (tx - this.cam.x) * k; this.cam.y += (ty - this.cam.y) * k;
  };

  /* ---------- Small prepared shapes ---------- */

  /* Draw a prepared shape, made with two dots to the pixel, at a place in the
     scene. Seen from far off it is drawn at half size. */
  R.stamp = function (s, x, y) {
    var c = this.ctx;
    c.imageSmoothingEnabled = this.fine < 2;
    c.drawImage(s.img, x + s.x, y + s.y, s.img.width / 2, s.img.height / 2);
    c.imageSmoothingEnabled = false;
  };
  /* The same for a piece of the ground (render/stadium.js), if any of it shows. */
  R.lay = function (s) {
    var x = s.x - this.L, y = s.y - this.T;
    if (x > this.w + 2 || y > this.h + 2 || x + s.w < 0 || y + s.h < 0) return;
    if (this.fine > 1) this.ctx.drawImage(s.img, x, y, s.w, s.h); else this.ctx.drawImage(s.small(), x, y);
  };

  function shape(w, h, x, y, color, inside) {
    var c = canvas(w, h), g = c.getContext('2d'), i, j;
    g.fillStyle = color;
    for (j = 0; j < h; j++) for (i = 0; i < w; i++) if (inside(i + 0.5, j + 0.5)) g.fillRect(i, j, 1, 1);
    return { img: c, x: x, y: y };
  }

  /* A floodlight shadow thrown in one of 24 directions: legs, body, head. */
  R.shadow = function (ang, len) {
    var q = ((Math.round(ang / FL.TAU * 24) % 24) + 24) % 24, l = clamp(Math.round(len * 2), 2, 6), key = q * 10 + l, s = this.shadows[key];
    if (s) return s;
    var a = q / 24 * FL.TAU, L = l / 2, ex = (Math.cos(a) + Math.sin(a)) * L * 8 * 2, ey = (Math.sin(a) - Math.cos(a)) * L * 8, n = ex * ex + ey * ey;
    var w = Math.ceil(Math.abs(ex) / 2) * 2 + 20, h = Math.ceil(Math.abs(ey) / 2) * 2 + 16, ox = ex < 0 ? w - 10 : 10, oy = ey < 0 ? h - 8 : 8;
    return (this.shadows[key] = shape(w, h, -ox / 2, -oy / 2, '#04120c', function (x, y) {
      x -= ox; y -= oy;
      var t = clamp((x * ex + y * ey) / n, 0, 1), u = (x - ex * t) / 1.5, v = y - ey * t, r = t > 0.86 ? 2.4 : t > 0.78 ? 1.7 : t > 0.42 ? 3 : 2.1;
      return u * u + v * v < r * r;
    }));
  };

  /* A flat dark oval, rx dots by ry. */
  R.blob = function (rx, ry) {
    var key = 'blob' + rx + '/' + ry;
    return this.marks[key] || (this.marks[key] = shape(rx * 2, ry * 2, -rx / 2, -ry / 2, '#04120c', function (x, y) { x = (x - rx) / rx; y = (y - ry) / ry; return x * x + y * y < 1; }));
  };

  /* Rings under the feet. */
  R.ring = function (color, rx, dash) {
    var key = color + rx + (dash || 0), w = rx * 4 + 4, h = rx * 2 + 4;
    return this.marks[key] || (this.marks[key] = shape(w, h, -w / 4, -h / 4, color, function (x, y) {
      var ex = (x - w / 2) / (rx * 2), ey = (y - h / 2) / rx, d = Math.sqrt(ex * ex + ey * ey);
      return d <= 1.05 && d >= 0.84 && !(dash && Math.floor((Math.atan2(ey, ex) + Math.PI) / FL.TAU * dash * 2) & 1);
    }));
  };

  /* The ball, turned f sixteenths of the way round, rolling towards one of
     eight sides of the screen. The dark patches are the twelve corners of an
     icosahedron, as on a real one. */
  var PATCH = [];
  [-1, 1].forEach(function (a) { [-1.618, 1.618].forEach(function (b) { PATCH.push([0, a, b], [a, b, 0], [b, 0, a]); }); });
  R.ballImg = function (f, way) {
    var key = 'ball' + f + '/' + (way || 0), s = this.marks[key];
    if (s) return s;
    var c = canvas(18, 18), g = c.getContext('2d'), a = f / 16 * FL.TAU, cs = Math.cos(a), sn = Math.sin(a), w = (way || 0) / 8 * FL.TAU, cw = Math.cos(w), sw = Math.sin(w), RAD = 7.2, x, y;
    var at = PATCH.map(function (p) {
      // tipped a little first, so that no patch sits on the axle
      var l = 1.902, p0 = p[0] / l * 0.94 - p[1] / l * 0.34, p1 = p[0] / l * 0.34 + p[1] / l * 0.94, p2 = p[2] / l, u = p0 * cs + p2 * sn, d = p2 * cs - p0 * sn;
      return [u * cw - p1 * sw, u * sw + p1 * cw, d];
    });
    for (y = 0; y < 18; y++) for (x = 0; x < 18; x++) {
      var dx = (x - 8.5) / RAD, dy = (y - 8.5) / RAD, q = dx * dx + dy * dy, dz = Math.sqrt(Math.max(0, 1 - q)), best = 0, i;
      if (q > 1.36) continue;
      for (i = 0; i < 12; i++) best = Math.max(best, at[i][0] * dx + at[i][1] * dy + at[i][2] * dz);
      var light = 0.55 * dz - 0.45 * dx - 0.62 * dy;
      g.fillStyle = q > 1.02 ? '#141a24' : best > 0.925 ? (light > 0.2 ? '#343d50' : '#222938') : light > 0.12 ? '#ffffff' : light > -0.28 ? '#dbe2ec' : '#aab5c6';
      g.fillRect(x, y, 1, 1);
    }
    return (this.marks[key] = { img: c, x: -4.5, y: -4.5 });
  };

  /* ---------- Which frame is a player on? ---------- */

  R.pose = function (m, p, alpha) {
    var s = this.motion.of(p), speed = FL.len(p.vx, p.vy), dir = ((Math.round(p.face / (Math.PI / 4)) % 8) + 8) % 8, t = p.stT, a = 'idle', f = 0;
    var big = this.motion.effort(m, p);
    if (big) return big;
    switch (p.st) {
      case 'fall': a = 'fall'; f = t < 0.16 ? 0 : t < 0.55 ? 1 : 2; break;
      case 'stumble': a = 'fall'; break;
      case 'dive': {
        var side = p.dive ? -Math.sin(p.face) * p.dive.dx + Math.cos(p.face) * p.dive.dy : 1;
        a = side > 0 ? 'diveR' : 'diveL'; f = t < 0.09 ? 0 : t < 0.46 ? 1 : 2; break;
      }
      case 'celebrate':
        // the coded figure has only the one celebration
        if (p.show) return { a: 'cheer', f: 0, d: dir, ox: 0, oy: 0, show: p.show.a, dist: s.dist };
        if (speed > 1.2) { a = 'celebrate'; f = Math.floor(s.dist * 1.7) % 4; } else { a = 'cheer'; f = Math.floor(m.time * 3.2 + p.id * 0.37) % 2; }
        break;
      default: {
        var walk = this.motion.frame(p, alpha);
        if (m.holder === p) return { a: 'hold', f: 0, d: dir, ox: 0, oy: 0, low: s.low };
        else if (p.hands) a = 'throwIn';
        else if (p.throwT < 0.26) { a = 'throwIn'; f = 1; }
        else if (walk) return walk;
        else if (p.gk && Math.abs(m.ball.x - p.x) < 34) { a = 'ready'; f = Math.floor(m.time * 2.4 + p.id) % 2; }
        else { a = 'idle'; f = Math.floor(m.time * 1.6 + p.id * 0.4) % 2; }
        if (a === 'idle' || a === 'ready') dir = s.dir;
      }
    }
    return { a: a, f: f, d: dir, ox: 0, oy: 0 };
  };

  /* ---------- One frame ---------- */

  /* extra: aim (from the aimer), names (men to label), arrows, clock (real
     seconds, for things that move while play is frozen), dive (their penalty:
     which way your keeper will go, -1 or 1, or 0 while you have not said), replay. */
  R.draw = function (m, alpha, dt, ui, extra) {
    var c = this.ctx, st = this.stadium, b = m.ball, i, p, self = this;
    this.extra = extra = extra || {};
    var bx = lerp(b.px, b.x, alpha), by = lerp(b.py, b.y, alpha), bz = lerp(b.pz, b.z, alpha);
    this.aim(m, bx, by, dt); this.alpha = alpha;

    // whole-pixel scene position, with the remainder applied when scaling up
    var left = this.cam.x - this.w / 2, top = this.cam.y - this.h / 2, L = Math.floor(left), T = Math.floor(top);
    var D = this.fine, X = function (x, y) { return Math.round(ISO.x(x, y) * D) / D - L; }, Y = function (x, y, z) { return Math.round(ISO.y(x, y, z) * D) / D - T; };
    this.X = X; this.Y = Y; this.L = L; this.T = T;

    c.setTransform(this.fine, 0, 0, this.fine, 0, 0); c.imageSmoothingEnabled = false;
    c.fillStyle = '#0c1120'; c.fillRect(0, 0, this.w + 2, this.h + 2);
    this.lay(st.ground);
    this.cheer = Math.max(0, this.cheer - dt);
    var crowd = this.cheer > 0 ? (Math.floor(m.time * 5) & 1 ? 2 : 1) : (Math.floor(m.time * 1.5) & 1);
    for (i = 0; i < st.crowd[crowd].length; i++) this.lay(st.crowd[crowd][i]);

    this.bulge.t += dt;
    var bul = this.bulge.t < 0.10 ? 1 : this.bulge.t < 0.38 ? 2 : this.bulge.t < 0.6 ? 1 : 0;
    var far = st.goals[1][this.bulge.side > 0 ? bul : 0], near = st.goals[-1][this.bulge.side < 0 ? bul : 0];
    this.lay(far.net);

    // shadows first, all on the grass
    var lights = [[66, -48], [-66, -48], [66, 48], [-66, 48]], list = m.players;
    if (extra.arrows) this.drawArrows(m, bx, by);
    if (list.some(function (q) { return q.out; })) list = list.filter(function (q) { return !q.out; });
    c.globalAlpha = 0.15;
    for (i = 0; i < list.length; i++) {
      p = list[i];
      var x = lerp(p.px, p.x, alpha), y = lerp(p.py, p.y, alpha), flat = p.st === 'fall' || p.st === 'slide' || (p.st === 'dive' && p.stT > 0.4) || (p.st === 'overhead' && p.stT > 0.2);
      // going up for a header he leans in at the ball; nodding one he stays down
      var lean = this.motion.of(p); x += lerp(lean.lx0, lean.lx, alpha); y += lerp(lean.ly0, lean.ly, alpha);
      p.rx = x; p.ry = y; p.rz = lean.nod ? 0 : Math.max(0, lerp(p.pz, p.z, alpha) + lerp(lean.lz0, lean.lz, alpha));
      if (flat) continue;
      for (var k = 0; k < 4; k++) {
        var dx = x - lights[k][0], dy = y - lights[k][1], sh = this.shadow(Math.atan2(dy, dx), 1.0 + FL.len(dx, dy) * 0.012);
        this.stamp(sh, X(x, y), Y(x, y, 0));
      }
    }
    if (m.holder) { var hold = this.inHands(m, m.holder); bx = hold[0]; by = hold[1]; bz = hold[2]; } else this.held = null;
    this.ballAt = [bx, by, bz];
    c.globalAlpha = 0.34;
    for (i = 0; i < list.length; i++) {
      p = list[i];
      this.stamp(p.st === 'fall' || p.st === 'slide' || p.st === 'dive' || (p.st === 'overhead' && p.stT > 0.2) ? this.blob(19, 6) : this.blob(11, 5), X(p.rx, p.ry), Y(p.rx, p.ry, 0));
    }
    // the ball's own shadow sits directly beneath it and shrinks with height
    c.globalAlpha = 0.5; this.stamp(bz > 3 ? this.blob(5, 2) : this.blob(7, 3), X(bx, by), Y(bx, by, 0));
    c.globalAlpha = 1;

    // where a high ball will come down
    if (m.path.air && m.path.landT > 0.15 && !m.carrier && !m.holder && !m.restart && (bz > 1.1 || b.vz > 5)) {
      var pulse = Math.floor(m.time * 8) & 1, mark = this.ring('#ffffff', pulse ? 7 : 8, 4);
      c.globalAlpha = 0.75; this.stamp(mark, X(m.path.landX, m.path.landY), Y(m.path.landX, m.path.landY, 0)); c.globalAlpha = 1;
    }

    // markers for the player you control and the man a pass would find
    for (var t = 0; t < 2; t++) if (m.isHuman(t) && !extra.replay) {
      var me = m.ctrl[t], h = m.teams[t].human, col = t === 0 ? '#ffe14a' : '#5ad1ff';
      var ring = this.ring(col, 9);
      this.stamp(ring, X(me.rx, me.ry), Y(me.rx, me.ry, 0));
      if (h.target && h.target !== me && !extra.aim && !extra.replay) { ring = this.ring('#ffffff', 8, 5); c.globalAlpha = 0.65; this.stamp(ring, X(h.target.rx, h.target.ry), Y(h.target.rx, h.target.ry, 0)); c.globalAlpha = 1; }
    }

    // painter's order: farther up the screen first
    this.lay(far.frame);
    var items = list.slice(); items.push('ball');
    var held = m.holder;
    var key = function (o) {
      if (o === 'ball') return held ? held.ry - held.rx + (facingAway(held) ? -0.05 : 0.05) : by - bx + 0.02;
      // one going over backwards is up above the men around him, not behind them
      return o.ry - o.rx + (o.st === 'overhead' && o.stT > FL.Player.OVER[0] && o.stT < FL.Player.OVER[0] + FL.Player.OVER[1] ? 1.6 : 0);
    };
    items.sort(function (a, d) { return key(a) - key(d); });
    var nearDone = false;
    for (i = 0; i < items.length; i++) {
      var o = items[i], ox = o === 'ball' ? bx : o.rx, oy = o === 'ball' ? by : o.ry;
      // the near goal's net hangs in front of anyone on the pitch side of it
      if (!nearDone && oy - ox > F.HL + 3 && (Math.abs(oy) > 4.6 || ox < -F.HL - F.NET_D)) { this.lay(near.net); this.lay(near.frame); nearDone = true; }
      if (o === 'ball') this.drawBall(m, bx, by, bz, dt); else this.drawPlayer(m, o);
    }
    if (!nearDone) { this.lay(near.net); this.lay(near.frame); }

    this.drawPuffs(dt);

    // arrow and power bar over the controlled player
    for (t = 0; t < 2; t++) if (m.isHuman(t) && !extra.replay) this.drawPointer(m, t);
    if (extra.slip) this.drawSlip(extra.slip, extra.clock || 0);
    if (extra.flags) this.drawFlags(m, extra);
    if (extra.aim) this.drawAim(m, extra.aim);
    var told = !extra.replay && m.isHuman(0) && this.drawIntent(m, extra);
    var named = extra.names || [];
    named.forEach(function (q) { if (q && q.rx !== undefined && !q.out && !(told && q === m.ctrl[0]) && !(extra.aim && extra.aim.plan && extra.aim.plan.to === q)) self.label(q, m.ctrl[0] === q ? '#ffe14a' : '#e8eef8'); });
    if (typeof extra.dive === 'number') this.drawDive(m, extra.dive, extra.clock || 0);

    c.globalCompositeOperation = 'lighter';
    for (i = 0; i < st.glow.length; i++) this.lay(st.glow[i]);
    c.globalCompositeOperation = 'source-over';

    this.wipe = Math.max(0, this.wipe - dt * 2.4);
    if (this.wipe > 0) this.drawWipe(c);

    var S = this.scale, tc = this.tctx;
    tc.imageSmoothingEnabled = false;
    tc.drawImage(this.buf, 0, 0, this.buf.width, this.buf.height, -Math.round((left - L) * S), -Math.round((top - T) * S), (this.w + 2) * S, (this.h + 2) * S);
    if (ui !== false) {
      this.hctx.clearRect(0, 0, this.hw, this.hh);
      FL.Hud.px = this.dpr / this.ui; FL.Hud.tall = this.tall; FL.Hud.flat = this.flat;
      FL.Hud.draw(this.hctx, m, this.hw, this.hh, dt);
      if (extra.aim && extra.aim.band) this.drawBand(extra.aim.band, !extra.aim.none);
      tc.drawImage(this.hud, 0, 0, this.hw, this.hh, 0, 0, this.hw * this.ui, this.hh * this.ui);
    }
  };

  /* The pull itself: from where the press began to where the pointer is
     now, like the elastic of a catapult. live: far enough to kick. */
  R.drawBand = function (d, live) {
    var c = this.hctx, k = this.dpr / this.ui, x0 = d.x0 * k, y0 = d.y0 * k, x1 = d.x1 * k, y1 = d.y1 * k, l = Math.sqrt((x1 - x0) * (x1 - x0) + (y1 - y0) * (y1 - y0)), n = Math.floor(l / 4), i, x, y;
    c.fillStyle = 'rgba(11,18,32,.7)'; c.fillRect(Math.round(x0) - 2, Math.round(y0) - 2, 5, 5);
    c.fillStyle = live ? '#ffe14a' : '#8c9ab4'; c.fillRect(Math.round(x0) - 1, Math.round(y0) - 1, 3, 3);
    for (i = 1; i <= n; i++) {
      x = Math.round(x0 + (x1 - x0) * i / (n + 1)); y = Math.round(y0 + (y1 - y0) * i / (n + 1));
      c.fillStyle = 'rgba(11,18,32,.6)'; c.fillRect(x - 1, y - 1, 3, 3);
      c.fillStyle = live ? '#e8eef8' : '#8c9ab4'; c.fillRect(x, y, 1, 1);
    }
  };

  function facingAway(p) { return Math.sin(p.face) - Math.cos(p.face) < 0; }

  R.drawPlayer = function (m, p) {
    var q = this.pose(m, p, this.alpha), x = p.rx + q.ox, y = p.ry + q.oy, s;
    if (FL.Figures && FL.Figures.ready) {
      var k = this.shown[p.id] = FL.Figures.pick(q, p, this.shown[p.id]);
      s = this.sets[p.id].figure(k);
      this.ctx.imageSmoothingEnabled = this.fine < 2;     // seen from far off they are drawn at half size
      this.ctx.drawImage(s.img, Math.round(ISO.x(x, y) * 2 + s.ox) / 2 - this.L, Math.round(ISO.y(x, y, p.rz) * 2 + s.oy) / 2 - this.T, s.w / 2, s.h / 2);
      this.ctx.imageSmoothingEnabled = false;
      return;
    }
    s = this.sets[p.id].get(q.a, q.f, q.d);
    this.ctx.drawImage(s.img, this.X(x, y) + s.ox, this.Y(x, y, p.rz) + s.oy);
  };

  /* A ball the keeper has hold of is in his gloves, wherever they are in the
     picture of him. It gets there in a blink from where he met it, and goes
     with them as he moves: it does not jump. */
  R.inHands = function (m, p) {
    var k = FL.Figures && FL.Figures.ready && FL.Figures.pick(this.pose(m, p, this.alpha), p, this.shown[p.id]), g = k && FL.Figures.gloves(k), b = m.ball, h = this.held, was = this.ballAt, now = m.time + this.alpha * FL.DT, a, e;
    a = g ? [p.rx + g[0] / ISO.x(1, 1), p.ry + g[0] / ISO.x(1, 1), p.rz + g[1] / ISO.y(0, 0, 1) - 0.16] : [lerp(b.px, b.x, this.alpha), lerp(b.py, b.y, this.alpha), lerp(b.pz, b.z, this.alpha)];
    if (!h || h.p !== p) h = this.held = { p: p, t: now - FL.DT, at: was && FL.len(was[0] - a[0], was[1] - a[1]) < 3 ? was : a };
    e = Math.exp(-Math.max(0, now - h.t) * 18); h.t = now;
    return (h.at = [lerp(a[0], h.at[0], e), lerp(a[1], h.at[1], e), Math.max(0, lerp(a[2], h.at[2], e))]);
  };

  R.drawBall = function (m, x, y, z, dt) {
    var c = this.ctx, b = m.ball, sp = FL.len(b.vx, b.vy), px = this.X(x, y), py = this.Y(x, y, z + 0.16), t = this.trail;
    // a shot that bends leaves its whole way behind it
    var curls = m.kind === 'shot' && Math.abs(b.side) > 0.1, most = curls ? 90 : 7;
    if (t.kick !== m.kickId) { t.kick = m.kickId; if (curls) t.length = 0; }
    if (sp > (curls ? 8 : 17) && !m.holder) t.push([x, y, z]); else t.shift();
    if (t.length > most) t.splice(0, Math.min(3, t.length - most));
    for (var i = 0; i < t.length - 1; i++) {
      var age = (i + 1) / t.length;
      c.globalAlpha = curls ? 0.08 + 0.5 * age * age : 0.08 + 0.07 * i; c.fillStyle = '#ffffff';
      var tx = this.X(t[i][0], t[i][1]), ty = this.Y(t[i][0], t[i][1], t[i][2] + 0.16), k = t.length - i < (curls ? 5 : 4) && i > 0 ? 2 : 1;
      c.fillRect(tx - k, ty - k + 0.5, k * 2, k * 2 - 1); c.fillRect(tx - k + 0.5, ty - k, k * 2 - 1, k * 2);
    }
    c.globalAlpha = 1;
    // it turns the way it is going across the screen
    if (sp > 0.3) this.way = ((Math.round(Math.atan2((b.vy - b.vx) / 2, b.vx + b.vy) / FL.TAU * 8) % 8) + 8) % 8;
    this.stamp(this.ballImg(Math.floor(b.roll * 1.7 * 2) & 15, this.way || 0), px, py - 0.5);
  };

  R.drawPuffs = function (dt) {
    var c = this.ctx, a = this.puffs;
    for (var i = a.length - 1; i >= 0; i--) {
      var q = a[i]; q.t -= dt; q.x += q.vx * dt; q.y += q.vy * dt; q.z = Math.max(0, q.z + q.vz * dt); q.vz -= 7 * dt;
      if (q.t <= 0) { a.splice(i, 1); continue; }
      c.fillStyle = i & 1 ? '#7fb56a' : '#8d7a52'; c.fillRect(this.X(q.x, q.y), this.Y(q.x, q.y, q.z), q.t > 0.25 ? 1.5 : 1, q.t > 0.25 ? 1 : 0.5);
    }
  };

  R.drawPointer = function (m, t) {
    var p = m.ctrl[t], c = this.ctx, col = t === 0 ? '#ffe14a' : '#5ad1ff', x = this.X(p.rx, p.ry), y = this.Y(p.rx, p.ry, p.rz) - 36;
    // keep the arrow on screen when your man is not
    var ex = clamp(x, 8, this.w - 8), ey = clamp(y, this.tall ? 70 : 26, this.h - (this.tall ? 70 : 14)), off = ex !== x || ey !== y;
    ey += Math.floor(m.time * 3) & 1;
    c.fillStyle = '#0b1220'; c.fillRect(ex - 4, ey - 1, 9, 3); c.fillRect(ex - 3, ey + 2, 7, 1); c.fillRect(ex - 2, ey + 3, 5, 1); c.fillRect(ex - 1, ey + 4, 3, 2);
    c.fillStyle = off ? '#ff8a5a' : col; c.fillRect(ex - 3, ey, 7, 1); c.fillRect(ex - 2, ey + 1, 5, 1); c.fillRect(ex - 1, ey + 2, 3, 1); c.fillRect(ex, ey + 3, 1, 1);
  };

  /* The man close enough to be slipped past: an arrow out to either side of
     him, over his head, and a ring at his feet. */
  R.drawSlip = function (o, now) {
    var c = this.ctx, x = Math.round(this.X(o.rx, o.ry)), y = Math.round(this.Y(o.rx, o.ry, o.rz)) - 36, n = Math.floor(now * 8) % 3, s, i, k, h;
    this.stamp(this.ring('#ffe14a', 6, 0), this.X(o.rx, o.ry), this.Y(o.rx, o.ry, 0));
    for (k = 0; k < 2; k++) for (s = -1; s <= 1; s += 2) for (i = -1; i < 6; i++) {
      // dark behind, bright in front
      h = 5 - i; if (h < 0) continue;
      if (k) { if (i < 0 || h < 1) continue; c.fillStyle = '#ffe14a'; c.fillRect(x + s * (4 + n + i), y - h + 1, 1, h * 2 - 1); }
      else { c.fillStyle = '#0b1220'; c.fillRect(x + s * (4 + n + i), y - h, 1, h * 2 + 1); }
    }
  };

  /* What your man is about to do, over his head: how hard he is going to hit
     the shot you are aiming, that he has been told to shoot as soon as the
     ball gets to him, or that he is off at a sprint and which way. So nobody
     has to wonder whether the second tap or flick was seen. True if there was
     anything to say. */
  var HEAT = ['#ffe14a', '#ffe14a', '#ffe14a', '#ffd040', '#ffbc38', '#ffa632', '#ff8e30', '#ff742e', '#ff5a2e', '#ff3f2e'];
  R.drawIntent = function (m, extra) {
    var c = this.ctx, p = m.ctrl[0], a = extra.aim, run = extra.run, now = extra.clock || 0, top = this.tall ? 74 : 30, x = Math.round(clamp(this.X(p.rx, p.ry), 24, this.w - 24)), y = Math.max(top, this.Y(p.rx, p.ry, p.rz) - 36), i, n, q, w;
    if (a && a.power !== undefined && a.plan) {
      n = Math.max(1, Math.round(a.power * 10)); x -= 16; y -= 11;
      c.fillStyle = '#0b1220'; c.fillRect(x - 1, y - 1, 33, 8); c.fillStyle = '#2a3650'; c.fillRect(x, y, 31, 6);
      for (i = 0; i < 10; i++) { c.fillStyle = i < n ? HEAT[i] : '#46546f'; c.fillRect(x + 1 + i * 3, y + 1, 2, 4); }
      return true;
    }
    q = p.buf;
    if (q && q.type === 'aim' && q.aim.goal && !a && FL.Human.waiting(m, 0)) y -= 14 + this.hop(p, (q.aim.over ? 'over' : 'shoot') + m.kickId, now);
    else if (run && !a) {
      // it leans the way he is going, over and over
      i = this.arrow(run.x + run.y, (run.y - run.x) / 2); n = Math.floor(now * 9) % 3;
      c.drawImage(i.img, Math.round(clamp(this.X(p.rx, p.ry), 12, this.w - 13)) + i.x + Math.round(i.dx * n), Math.max(top - 14, y - 13) - this.hop(p, 'run' + run.n, now) + i.y + Math.round(i.dy * n));
      return true;
    } else { this.told = null; return false; }
    var say = q.aim.over ? 'Bicycle' : 'Shoot';
    w = FL.textWidth(say, 'small') + 15; x -= w >> 1;
    c.fillStyle = '#0b1220'; c.fillRect(x - 1, y - 1, w + 2, 13); c.fillStyle = '#ffe14a'; c.fillRect(x, y, w, 11);
    this.stamp(this.ballImg(Math.floor(now * 12) & 15), x + 5.5, y + 5.5);
    FL.text(c, say, x + 12, y + 3, '#0b1220', 'small');
    return true;
  };

  /* Whatever he is told jumps up as the finger leaves the glass, with a ring
     going out from his feet. How far up it is now. */
  R.hop = function (p, what, now) {
    var c = this.ctx, k, i;
    if (!this.told || this.told.p !== p || this.told.what !== what) this.told = { p: p, what: what, t: now };
    k = now - this.told.t;
    if (k < 0.45) { i = this.ring('#ffe14a', 6 + Math.floor(k / 0.45 * 7) * 3); c.globalAlpha = 1 - k / 0.5; this.stamp(i, this.X(p.rx, p.ry), this.Y(p.rx, p.ry, 0)); c.globalAlpha = 1; }
    return Math.round(5 * Math.sin(Math.min(1, k / 0.25) * Math.PI));
  };

  /* A fat arrow pointing along (dx, dy) on the screen, one of 24 ways. big:
     how many times the usual size, turned more finely. */
  R.arrow = function (dx, dy, big, color) {
    big = big || 1; color = color || '#ffe14a';
    var of = big > 1 ? 96 : 24, q = ((Math.round(Math.atan2(dy, dx) / FL.TAU * of) % of) + of) % of, key = 'arrow' + q + '/' + big + color, s = this.marks[key];
    if (s) return s;
    var r = Math.ceil(11 * big), n = r * 2 + 1, c = canvas(n, n), x = c.getContext('2d'), a = q / of * FL.TAU, cs = Math.cos(a), sn = Math.sin(a), dots = [], px, py, u, v;
    for (py = 0; py < n; py++) for (px = 0; px < n; px++) {
      u = ((px - r) * cs + (py - r) * sn) / big; v = Math.abs((py - r) * cs - (px - r) * sn) / big;
      if ((u > -8.5 && u <= 1 && v < 2.1) || (u > 0 && u < 9 && v < (9 - u) * 0.8)) dots.push([px, py]);
    }
    x.fillStyle = '#0b1220'; dots.forEach(function (p) { x.fillRect(p[0] - 1, p[1], 3, 1); x.fillRect(p[0], p[1] - 1, 1, 3); });
    x.fillStyle = color; dots.forEach(function (p) { x.fillRect(p[0], p[1], 1, 1); });
    return (this.marks[key] = { img: c, x: -r, y: -r, dx: cs, dy: sn });
  };

  /* A name over somebody's head. */
  R.label = function (p, color) {
    var n = p.def.last, w = FL.textWidth(n, 'small');
    FL.textOut(this.ctx, n, clamp(this.X(p.rx, p.ry) - (w >> 1), 2, this.w - w - 2), this.Y(p.rx, p.ry, p.rz) - 41, color, 'small', 1, '#0b1220');
  };

  /* A V on the grass pointing along (dx,dy), s metres across. */
  R.chevron = function (x, y, dx, dy, s, w) {
    var c = this.ctx, X = this.X, Y = this.Y, tx = x + dx * s * 0.5, ty = y + dy * s * 0.5, bx = x - dx * s * 0.5, by = y - dy * s * 0.5;
    FL.plotLine(c, X(bx - dy * s, by + dx * s), Y(bx - dy * s, by + dx * s, 0), X(tx, ty), Y(tx, ty, 0), w); FL.plotLine(c, X(bx + dy * s, by - dx * s), Y(bx + dy * s, by - dx * s, 0), X(tx, ty), Y(tx, ty, 0), w);
  };

  /* Which way you are going, for the first moments, and where your men are
     running to. */
  R.drawArrows = function (m, bx, by) {
    var c = this.ctx, t = m.chance ? m.chance.t : 9, spin = this.extra.clock || 0, i, p, k;
    if (t < 2.6 && m.chance && !m.restart && !this.extra.aim && m.carrier && m.carrier === m.ctrl[0]) {
      c.fillStyle = '#ffe14a';
      for (i = 0; i < 3; i++) { k = (spin * 1.6 + 1 - i / 3) % 1; c.globalAlpha = clamp((2.6 - t) * 1.2, 0, 1) * (0.25 + 0.65 * k); this.chevron(bx + 5 + i * 2.6, by, 1, 0, 1.7, 2); }
    }
    c.fillStyle = '#ffffff';
    for (i = 0; i < 11; i++) {
      p = m.teams[0].players[i];
      if (!p.run || p.out || m.restart || m.carrier === p || m.possTeam !== 0) continue;
      var dx = p.run.x - p.x, dy = p.run.y - p.y, d = Math.sqrt(dx * dx + dy * dy);
      if (d < 3) continue;
      for (k = 0; k < 2; k++) { c.globalAlpha = 0.5 - k * 0.2; this.chevron(p.x + dx / d * (2.1 + k * 1.3), p.y + dy / d * (2.1 + k * 1.3), dx / d, dy / d, 0.7, 1); }
    }
    c.globalAlpha = 1;
  };

  /* A linesman's flag over each of your men who is offside. It floats above
     where his name would go, on a black pole, and waves. It drops in. */
  R.flag = function (n) {
    var key = 'flag' + n, s = this.marks[key], c, x, i, j, up;
    if (s) return s;
    c = canvas(20, 26); x = c.getContext('2d');
    var put = function (px, py, w, h, col) { x.fillStyle = col; x.fillRect(px, py, w, h); };
    // the outline first, then the pole, then the cloth in two colours
    for (i = 0; i < 14; i++) { up = Math.round(1.2 * Math.sin((i / 14 + n / 3) * FL.TAU)) * (i > 2 ? 1 : 0); put(4 + i, 2 + up, 2, 13, '#0b1220'); }
    put(1, 0, 5, 26, '#0b1220'); put(3, 1, 1, 24, '#5b6b8c');
    for (i = 0; i < 12; i++) {
      up = Math.round(1.2 * Math.sin((i / 14 + n / 3) * FL.TAU)) * (i > 2 ? 1 : 0);
      for (j = 0; j < 9; j++) put(5 + i, 4 + j + up, 1, 1, (i < 6) === (j < 5) ? '#ff8a1f' : '#ffd83c');
    }
    return (this.marks[key] = { img: c, x: -1.5, y: -13 });
  };
  R.drawFlags = function (m, extra) {
    var now = extra.clock || 0, list = m.flagged(0), was = this.flags || {}, is = {}, self = this, top = this.tall ? 74 : 30;
    list.forEach(function (p) {
      var t0 = is[p.index] = was[p.index] === undefined ? now : was[p.index], k = clamp((now - t0) / 0.14, 0, 1), x = self.X(p.rx, p.ry), y = self.Y(p.rx, p.ry, p.rz) - 44;
      if (x < 2 || x > self.w - 2 || y > self.h) return;
      self.stamp(self.flag(Math.floor(now * 7 + p.index) % 3), x, Math.max(top, y) - Math.round((1 - k) * 7));
    });
    this.flags = is;
  };

  /* The dotted line: where the ball will go, its shadow on the grass, and a
     ring as wide as he is likely to miss by. */
  R.drawAim = function (m, a) {
    var c = this.ctx, X = this.X, Y = this.Y, i, q, x, y, n = 28;
    if (a.none) return;
    var k = a.plan, shot = k.kind === 'shot', off = !shot && k.to && m.isOff(k.to), path = a.path, col = shot ? '#ffe14a' : off ? '#ff9d5a' : a.sure ? '#8dff9c' : '#ffffff', step = path.length > 70 ? 5 : 4;
    c.fillStyle = 'rgba(4,18,12,.55)';
    for (i = step; i < path.length; i += step) { q = path[i]; if (q.z > 0.3) c.fillRect(X(q.x, q.y) - 1, Y(q.x, q.y, 0), 3, 1); }
    // the ring stands up in the goalmouth and lies flat on the grass
    var r = clamp(k.err, shot ? 0.2 : 0.55, 3.2), wide = shot && k.err > 1.15;
    for (var pass = 0; pass < 2; pass++) for (i = 0; i < n; i++) {
      var g = i / n * FL.TAU;
      if (shot) { x = X(k.x, k.y + Math.cos(g) * r); y = Y(k.x, k.y + Math.cos(g) * r, Math.max(0, k.z + Math.sin(g) * r)); }
      else { x = X(k.x + Math.cos(g) * r, k.y + Math.sin(g) * r); y = Y(k.x + Math.cos(g) * r, k.y + Math.sin(g) * r, 0); }
      if (pass) { c.fillStyle = wide ? '#ff9d5a' : col; c.fillRect(x, y, 1, 1); } else { c.fillStyle = '#0b1220'; c.fillRect(x - 1, y - 1, 3, 3); }
    }
    for (i = step; i < path.length; i += step) {
      q = path[i]; x = X(q.x, q.y); y = Y(q.x, q.y, q.z + 0.12);
      c.fillStyle = '#0b1220'; c.fillRect(x - 1, y - 1, 4, 4); c.fillStyle = col; c.fillRect(x, y, 2, 2);
    }
    if (k.to && !shot) {
      q = this.ring(off ? '#ff9d5a' : a.sure ? '#8dff9c' : '#ffffff', 9);
      this.stamp(q, X(k.to.rx, k.to.ry), Y(k.to.rx, k.to.ry, 0));
      this.label(k.to, off ? '#ff9d5a' : a.sure ? '#8dff9c' : '#c8d2e4');
    }
  };

  /* Their penalty: an arrow on either side of your keeper, along his line, for
     the two ways he can go. The one you pick jumps up in yellow and the other
     fades, and you can change your mind until the ball is struck. */
  R.drawDive = function (m, way, now) {
    var c = this.ctx, n = Math.floor(now * 8) % 3, up = way ? this.hop(m.teams[1].players[0], 'dive' + way, now) : 0, s, a, on;
    for (s = -1; s <= 1; s += 2) {
      on = s === way; a = this.arrow(s * 2, s, 1.6, on ? '#ffe14a' : '#ffffff');
      c.globalAlpha = way && !on ? 0.3 : 1;
      c.drawImage(a.img, this.X(F.HL, s * 2.7) + a.x + Math.round(a.dx * (way && !on ? 0 : n)), this.Y(F.HL, s * 2.7, 1.1) + a.y + Math.round(a.dy * (way && !on ? 0 : n)) - (on ? up : 0));
    }
    c.globalAlpha = 1;
  };

  /* Stepped diagonal wipe used when play cuts to a kick-off. */
  R.drawWipe = function (c) {
    var n = 12, w = Math.ceil((this.w + 2) / n), k = this.wipe;
    c.fillStyle = '#0b1220';
    for (var i = 0; i < n; i++) {
      var f = clamp(k * 1.9 - i / n * 0.9, 0, 1), h = Math.ceil((this.h + 2) * f / 4) * 4;
      if (i & 1) c.fillRect(i * w, 0, w, h); else c.fillRect(i * w, this.h + 2 - h, w, h);
    }
  };
})(typeof window !== 'undefined' ? window : globalThis);
