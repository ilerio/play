/* Sound. Every one is worked out in code when the game starts: there are no
   recordings and nothing to fetch, so it works from a double-clicked file.

   The match knows nothing about it. It only leaves word of what happened
   (events), how an attack ended (over) and where the ball is (watch), and the
   stands follow the ball: a murmur that rises as it gets near a goal, a roar
   for one, a groan for a near thing. Nobody calling watch, as in the menus or
   a pause, and the ground falls silent.

   Browsers allow sound only after a tap, so nothing is made before the first
   one. Then it is made a few milliseconds at a time, short sounds first, so
   that no tap sticks. */
(function (root) {
  'use strict';
  var FL = root.FL = root.FL || {}, S = FL.Sound = {}, SR = 22050, TAU = 2 * Math.PI, seed = 7;

  // its own dice, never the match's
  function rnd() { seed = (seed * 1103515245 + 12345) & 0x7fffffff; return seed / 0x7fffffff; }

  /* ---------- Making them ---------- */

  function buf(s) { return new Float32Array(Math.round(s * SR)); }
  function noise(s) { var o = buf(s), i; for (i = 0; i < o.length; i++) o[i] = rnd() * 2 - 1; return o; }
  function env(o, f) { for (var i = 0; i < o.length; i++) o[i] *= f(i / SR); return o; }
  function fade(rate) { return function (t) { return Math.exp(-t * rate); }; }
  function mix(o, x, g, at) { var k = Math.round((at || 0) * SR), i; for (i = 0; i < x.length && i + k < o.length; i++) o[i + k] += x[i] * g; return o; }
  function level(o, peak) { var m = 0, i; for (i = 0; i < o.length; i++) m = Math.max(m, Math.abs(o[i])); for (i = 0; i < o.length; i++) o[i] *= peak / (m || 1); return o; }
  function tone(s, f, a) { var o = buf(s), p = 0, i, t; for (i = 0; i < o.length; i++) { t = i / SR; p += TAU * f(t) / SR; o[i] = Math.sin(p) * a(t); } return o; }
  /* What is left of x around the pitch f. */
  function band(x, f, q) {
    var w = TAU * f / SR, a = Math.sin(w) / (2 * q), b0 = a / (1 + a), a1 = -2 * Math.cos(w) / (1 + a), a2 = (1 - a) / (1 + a), o = new Float32Array(x.length), x1 = 0, x2 = 0, y1 = 0, y2 = 0, i, y;
    for (i = 0; i < x.length; i++) { y = b0 * (x[i] - x2) - a1 * y1 - a2 * y2; x2 = x1; x1 = x[i]; y2 = y1; y1 = y; o[i] = y; }
    return o;
  }
  /* The end laid over the beginning, so that it can go round for ever. */
  function round(o, s) { var k = Math.round(s * SR), n = o.length - k, r = o.slice(0, n), i, a; for (i = 0; i < k; i++) { a = i / k; r[i] = o[i] * Math.sqrt(a) + o[n + i] * Math.sqrt(1 - a); } return r; }

  // the mouth shapes of "ah" and "oh": pitch, sharpness, strength
  var AH = [[720, 1.4, 1], [1180, 1.75, 0.6], [2600, 2.1, 0.18]], OH = [[440, 1.4, 1], [820, 1.75, 0.55], [2500, 2.1, 0.1]];

  /* Many voices at once, each with its own pitch, waver and moment to come in.
     A generator: it stops after every few voices to let the game draw. */
  function* voices(o) {
    var s = o.s, x = buf(s), out = buf(s), nz, dt = 1 / SR, v, i, j, e, t, p, f, w, wp, late, g, ph, rate, st, a;
    for (v = 0; v < o.n; v++) {
      f = rnd() < 0.75 ? 120 + rnd() * 120 : 230 + rnd() * 150; w = 4 + rnd() * 3; wp = rnd() * 6; late = rnd() * 0.22; p = rnd(); g = 0.5 + rnd() * 0.5; ph = rnd() * 6; rate = 0.3 + rnd() * 1.1;
      for (i = 0; i < x.length; i += 64) {
        t = i * dt; st = f * o.bend(Math.max(0, t - late)) * (1 + 0.018 * Math.sin(w * t * TAU + wp)) * dt;
        a = g * (o.wander ? Math.max(0, Math.sin(rate * t * TAU + ph)) : t < late ? 0 : 1); e = Math.min(x.length, i + 64);
        for (j = i; j < e; j++) { p += st; if (p >= 1) p -= 1; x[j] += (p * 2 - 1) * a; }
      }
      yield;
    }
    nz = noise(s); yield;
    for (i = 0; i < x.length; i++) x[i] = x[i] / Math.sqrt(o.n) + nz[i] * o.breath;
    for (i = 0; i < o.vowel.length; i++) { yield; mix(out, band(x, o.vowel[i][0], o.vowel[i][1]), o.vowel[i][2]); }
    yield;
    return o.amp ? env(out, o.amp) : out;
  }
  function whistle(s) {
    var pea = function (t) { return Math.sin(t * TAU * 31); }, o = tone(s, function (t) { return 3750 + 90 * pea(t); }, function (t) { return 0.7 + 0.3 * pea(t); });
    mix(o, tone(s, function (t) { return 3420 + 80 * Math.sin(t * TAU * 31 + 1); }, function () { return 0.6; }), 1); mix(o, band(noise(s), 3700, 3), 0.5);
    return level(env(o, function (t) { return Math.min(1, t * 90) * Math.min(1, (s - t) * 45); }), 0.6);
  }
  function still() { return 1; }

  // in the order they are made: what a first match needs soonest comes first
  var MAKE = S.MAKE = {
    tick: function* () { return level(mix(tone(0.03, function () { return 820; }, fade(190)), env(band(noise(0.02), 2400, 1), fade(260)), 0.6), 0.5); },
    kick: function* () { return level(mix(tone(0.16, function (t) { return 62 + 120 * Math.exp(-t * 45); }, fade(26)), env(band(noise(0.05), 1500, 0.7), fade(120)), 1.3), 0.9); },
    bounce: function* () { return level(tone(0.1, function (t) { return 75 + 70 * Math.exp(-t * 50); }, fade(40)), 0.5); },
    blow: function* () { return whistle(0.32); },
    long: function* () { return whistle(0.95); },
    head: function* () { return level(mix(tone(0.1, function (t) { return 190 + 170 * Math.exp(-t * 60); }, fade(42)), env(band(noise(0.03), 1100, 0.8), fade(150)), 0.8), 0.7); },
    glove: function* () { return level(mix(env(band(noise(0.12), 620, 0.8), fade(48)), tone(0.12, function () { return 105; }, fade(40)), 0.35), 0.8); },
    slide: function* () { return level(env(band(noise(0.4), 900, 0.5), function (t) { return Math.min(1, t * 25) * Math.exp(-t * 7); }), 0.5); },
    net: function* () { var o = band(noise(0.55), 3600, 0.6); env(o, function (t) { return 0.55 + 0.45 * Math.sin(t * TAU * 34); }); return level(env(o, function (t) { return Math.min(1, t * 40) * Math.exp(-t * 7.5); }), 0.7); },
    post: function* () { var o = buf(1); [[412, 1, 5], [987, 0.7, 7], [1730, 0.5, 10], [2790, 0.35, 15]].forEach(function (q) { mix(o, tone(1, function () { return q[0]; }, fade(q[2])), q[1]); }); return level(o, 0.8); },
    bed: function* () { return level(round(yield* voices({ s: 6.8, n: 60, bend: still, vowel: OH, breath: 0.9, wander: true }), 0.8), 0.5); },
    roar: function* () { return level(yield* voices({ s: 5.2, n: 90, bend: function (t) { return 1.05 + 0.32 * Math.min(1, t * 4) - 0.06 * t; }, vowel: AH, breath: 0.75, amp: function (t) { return Math.min(1, t * 6) * (t < 1.8 ? 1 : Math.exp(-(t - 1.8) * 0.95)) * Math.min(1, (5.2 - t) * 4); } }), 0.95); },
    buzz: function* () { return level(round(yield* voices({ s: 4.8, n: 70, bend: function () { return 1.22; }, vowel: AH, breath: 0.8, wander: true }), 0.8), 0.6); },
    ooh: function* () { return level(yield* voices({ s: 1.9, n: 70, bend: function (t) { return 1.35 - 0.3 * Math.min(1, t / 1.1); }, vowel: OH, breath: 0.45, amp: function (t) { return Math.min(1, t * 9) * (t < 0.5 ? 1 : Math.exp(-(t - 0.5) * 2.6)) * Math.min(1, (1.9 - t) * 8); } }), 0.8); },
    clap: function* () { var o = buf(2.6), n, t; for (n = 0; n < 420; n++) { t = 2.5 * rnd(); mix(o, env(band(noise(0.018), 900 + rnd() * 1500, 1.6), fade(260)), (0.3 + rnd() * 0.7) * Math.min(1, t * 6) * Math.exp(-t * 1.1), t); if (n % 40 === 0) yield; } return level(o, 0.6); }
  };

  /* ---------- What to play ---------- */

  /* For something that happened on the pitch: [sound, loudness], or nothing. */
  S.pick = function (e) {
    var d = e.data || {};
    switch (e.type) {
      case 'kick': return d.head ? ['head', FL.clamp((d.power || 0) / 20, 0.4, 1)] : ['kick', FL.clamp((d.power || 0) / 27, 0.22, 1)];
      case 'duel': return ['head', 0.7];
      case 'overhead': return ['ooh', 0.3];      // they see it coming
      case 'knock': return ['bounce', 0.6];
      case 'bounce': return ['bounce', FL.clamp((d.v || 0) / 9, 0.12, 0.7)];
      case 'post': return ['post', 0.9];
      case 'goal': return ['net', 0.9];
      case 'catch': return ['glove', 0.8];
      case 'parry': case 'block': return ['glove', 1];
      case 'fumble': return ['glove', 0.5];
      case 'slide': case 'dive': return ['slide', 0.45];
      case 'tackle': case 'steal': return ['slide', 0.25];
      case 'foul': return ['blow', 0.55];
      case 'restart': return d.type === 'penalty' || d.type === 'freekick' ? ['blow', 0.4] : null;
    }
    return null;
  };
  /* For the end of an attack: how the stands take it. Theirs are quieter. */
  S.stands = function (why, yours) {
    if (why === 'goal') return ['roar', yours ? 1 : 0.35];
    if (why === 'post' || why === 'saved' || why === 'wide') return ['ooh', yours ? 0.75 : 0.4];
    return why === 'claimed' ? ['clap', 0.3] : why === 'offside' ? ['ooh', yours ? 0.4 : 0.2] : null;
  };
  /* How near a goal the ball is, 0 at 40 metres to 1 at 10. */
  S.near = function (m) {
    var dx = m.teams[m.possTeam === 1 ? 1 : 0].dir * FL.Pitch.HL - m.ball.x, dy = m.ball.y;
    return FL.clamp((40 - Math.sqrt(dx * dx + dy * dy)) / 30, 0, 1);
  };

  /* ---------- Playing them ---------- */

  var REST = 0.1, QUIET = 0.35;     // the murmur of a full ground; a replay and play between attacks, against an attack
  var ac = null, out = null, stands = {}, clips = {}, vol = null, seen = -9, want = null, todo = null, last = {};

  function volume() { return vol === null ? (FL.options && typeof FL.options.sound === 'number' ? FL.options.sound / 100 : 0.6) : vol; }

  /* A few milliseconds of making, then let the game get on. */
  function make() {
    var t = performance.now(), names = Object.keys(MAKE), k, r, b;
    while (performance.now() - t < 5) {
      if (!todo) { k = names.filter(function (n) { return !clips[n]; })[0]; if (!k) return; todo = { k: k, g: MAKE[k]() }; }
      r = todo.g.next();
      if (!r.done) continue;
      b = ac.createBuffer(1, r.value.length, SR); b.getChannelData(0).set(r.value); clips[todo.k] = b;
      if (todo.k === 'bed' || todo.k === 'buzz') loop(todo.k);
      todo = null;
    }
    setTimeout(make, 12);
  }
  function loop(k) { var s = ac.createBufferSource(), g = ac.createGain(); s.buffer = clips[k]; s.loop = true; g.gain.value = 0; s.connect(g); g.connect(out); s.start(); stands[k] = g; }

  function wake() {
    var A = root.AudioContext || root.webkitAudioContext, c;
    if (!A || !volume()) return;
    if (!ac) {
      try { ac = S.ac = new A(); } catch (e) { return; }
      out = S.out = ac.createGain(); out.gain.value = volume(); c = ac.createDynamicsCompressor(); out.connect(c); c.connect(ac.destination);
      setTimeout(make, 0); setInterval(hush, 250);
    }
    // a phone may stop it for a call, or when the page has been away
    if (ac.state !== 'running') { c = ac.resume(); if (c && c.catch) c.catch(function () { /* the next tap tries again */ }); }
  }

  function play(k, g) {
    if (!ac || ac.state !== 'running' || !clips[k] || !(g > 0)) return;
    // skipping ahead tells of several things at once: one of each is enough
    if (ac.currentTime - (last[k] === undefined ? -9 : last[k]) < 0.07) return;
    last[k] = ac.currentTime;
    var s = ac.createBufferSource(), q = ac.createGain();
    // never twice quite the same
    s.buffer = clips[k]; s.playbackRate.value = k === 'tick' ? 1 : 0.95 + rnd() * 0.1; q.gain.value = g; s.connect(q); q.connect(out); s.start();
    if (S.heard) S.heard(k, g);
  }
  function crowd(bed, buzz, slow) {
    if (stands.bed) stands.bed.gain.setTargetAtTime(bed, ac.currentTime, slow);
    if (stands.buzz) stands.buzz.gain.setTargetAtTime(buzz, ac.currentTime, slow);
  }
  /* Nobody has said where the ball is for a while: there is no match on. */
  function hush() { if (want && performance.now() - seen > 400) { want = null; crowd(0, 0, 0.25); } }

  /* Where the ball is, once for each step of a match. soft: between attacks. */
  S.watch = function (m, soft) {
    var n;
    seen = performance.now();
    if (!ac || ac.state !== 'running' || (want && seen - want.t < 90)) return;
    n = m.chance && m.chance.over ? 0 : S.near(m) * (soft ? 0.45 : 1);
    want = { t: seen };
    crowd(REST + 0.08 * n, 0.34 * n * n, n > 0.5 ? 0.35 : 0.8);
  };
  S.events = function (m, list, soft) {
    // two men going up for it and the header that comes of it are the same touch: as loud as it was hit
    var hit = list.some(function (e) { return e.type === 'kick'; });
    list.forEach(function (e) { var p = hit && e.type === 'duel' ? null : S.pick(e); if (p) play(p[0], p[1] * (soft ? QUIET : 1)); });
  };
  S.over = function (why, yours) { var p = S.stands(why, yours !== false); if (p) play(p[0], p[1]); };
  /* n blasts, the last one long. */
  S.whistle = function (n) { for (var i = 0; i < n; i++) setTimeout(play, i * 420, i === n - 1 ? 'long' : 'blow', 0.5); };
  /* 0 to 1, from the Options page. */
  S.volume = function (v) { vol = v; if (out) out.gain.value = v; if (v) wake(); };

  if (root.document && root.document.addEventListener) {
    ['pointerup', 'touchend', 'keydown', 'click'].forEach(function (n) { root.addEventListener(n, wake, true); });
    root.addEventListener('click', function (e) { var b = e.target && e.target.closest && e.target.closest('button'); if (b && !b.classList.contains('thumb')) play('tick', 0.35); }, true);
    root.document.addEventListener('visibilitychange', function () { if (!ac) return; if (root.document.hidden) ac.suspend(); else wake(); });
  }
})(typeof window !== 'undefined' ? window : globalThis);
