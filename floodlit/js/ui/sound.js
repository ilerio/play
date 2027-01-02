/* Sound. The ball, the net and the gloves are worked out in code when the game
   starts. The crowd and the referee are recordings, packed into a script
   (js/data/crowd.js): there is nothing to fetch, so it works from a
   double-clicked file.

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
  /* Comes up in `up` seconds and dies away at `rate`. */
  function swell(up, rate) { return function (t) { return t < up ? 0.5 - 0.5 * Math.cos(Math.PI * t / up) : Math.exp(-(t - up) * rate); }; }
  /* A hiss around the pitch f, as loud whatever its width. */
  function hiss(s, f, q, a) { var o = band(noise(s), f, q), m = 0, i; for (i = 0; i < o.length; i++) m += o[i] * o[i]; m = 2.5 * Math.sqrt(m / o.length) || 1; for (i = 0; i < o.length; i++) o[i] /= m; return env(o, a); }
  /* Ways a thing rings when it is struck, laid over o. Each has its pitch, how
     fast it dies and how loud it is; by: all of them a hair higher or lower. */
  function rings(o, list, by, g) {
    list.forEach(function (q) {
      var w = TAU * q[0] * by / SR, r = Math.exp(-q[1] / SR), a = 2 * r * Math.cos(w), b = r * r, y = r * Math.sin(w) * q[2] * g, y1 = 0, n = Math.min(o.length, Math.round(9 / q[1] * SR)), i, z;
      for (i = 1; i < n; i++) { o[i] += y; z = a * y - b * y1; y1 = y; y = z; }
    });
    return o;
  }
  /* Metal: each pitch is two that differ by a hair, so that it shimmers. */
  function metal(o, list, by, g) { rings(o, list, by, g * 0.6); return rings(o, list.map(function (q) { return [q[0] * 1.0045 + 1.5, q[1] * 1.15, q[2]]; }), by, g * 0.5); }
  /* The tops squashed, as when leather is pressed hard. A small loudspeaker plays that; the deep part alone it cannot. */
  function press(o, d) { for (var i = 0, k = Math.tanh(d); i < o.length; i++) o[i] = Math.tanh(o[i] * d) / k; return o; }
  function some(a, b) { return a + (b - a) * rnd(); }

  /* ---------- The recordings ---------- */

  var ABC = 'ABCDEFGHIJKLMNOPQRSTUVWXYZabcdefghijklmnopqrstuvwxyz0123456789+/', AT = new Uint8Array(128), i0;
  for (i0 = 0; i0 < 64; i0++) AT[ABC.charCodeAt(i0)] = i0;
  /* Each sample is guessed from the fifteen before it, and the letters say how
     far off the guess was, in steps: two samples a letter, or one where it has
     to be finer. After a big miss the steps grow, after a small one they shrink. */
  function* unpack(p) {
    var a = p.a, P = a.length, w = p.w, n = p.d.length * (w ? 1 : 2), o = new Float32Array(n), s = p.s, low = Math.exp(-TAU * 60 / SR), v = 0, i, j, k, y, x1, y1;
    for (i = 0; i < n; i++) {
      if (w) k = AT[p.d.charCodeAt(i)] - 32; else { if (!(i & 1)) v = AT[p.d.charCodeAt(i >> 1)]; k = (i & 1 ? v & 7 : v >> 3) - 4; }
      for (y = (k + 0.5) * s, j = 0; j < P && j < i; j++) y += a[j] * o[i - 1 - j];
      o[i] = y; s = Math.min(0.5, Math.max(3e-5, s * p.m[(k < 0 ? -1 - k : k) >> (w ? 3 : 0)]));
      if (i % 16384 === 16383) yield;
    }
    // nothing so deep that no phone can play it
    for (j = 0; j < 2; j++) { for (x1 = y1 = i = 0; i < n; i++) { y = low * (y1 + o[i] - x1); x1 = o[i]; y1 = y; o[i] = j ? y * p.g : y; } yield; }
    return o;
  }
  /* One microphone made wide: a smeared copy is added on the left and taken
     away on the right. No pitch comes out louder than it was, and a single
     loudspeaker plays it unchanged. loops: what comes before its beginning is
     its end. */
  var SMEAR = [[61, 0], [107, 0.6], [179, -0.55], [283, 0.5]], WIDE = 0.6;
  function* wide(x, loops) {
    var n = x.length, L = new Float32Array(n), R = new Float32Array(n), even = Math.pow(1 + WIDE * WIDE, -0.25), y = x, z, q, d, g, r, i, j;
    for (q = 0; q < SMEAR.length; q++) {
      d = SMEAR[q][0]; g = SMEAR[q][1]; z = new Float32Array(n);
      for (r = loops ? 0 : 1; r < 2; r++) { for (i = 0; i < n; i++) { j = i < d ? i - d + n : i - d; z[i] = (i >= d || loops ? y[j] + g * z[j] : 0) - g * y[i]; } yield; }
      y = z;
    }
    for (i = 0; i < n; i++) { L[i] = even * (x[i] + WIDE * y[i]); R[i] = even * (x[i] - WIDE * y[i]); }
    return [L, R];
  }
  /* A recording, left and right; the referee is one man and stays in the middle. */
  function real(k, how) {
    var f = function* () { var x = yield* unpack(FL.CROWD[k]); return how ? yield* wide(x, how === 'loops') : x; };
    f.real = true; return f;
  }

  /* In the order they are made: what a first match needs soonest comes first.
     The header, the post, the net and all the recordings are the ones the owner
     picked by ear. */
  var MAKE = S.MAKE = {
    tick: function* () { return level(mix(tone(0.03, function () { return 820; }, fade(190)), env(band(noise(0.02), 2400, 1), fade(260)), 0.6), 0.5); },
    kick: function* () { return level(mix(tone(0.16, function (t) { return 62 + 120 * Math.exp(-t * 45); }, fade(26)), env(band(noise(0.05), 1500, 0.7), fade(120)), 1.3), 0.9); },
    bounce: function* () { return level(tone(0.1, function (t) { return 75 + 70 * Math.exp(-t * 50); }, fade(40)), 0.5); },
    blow: real('blow'),
    long: real('long'),
    head: function* () {     // a dull thud, hardly any edge
      var by = some(0.95, 1.06), o = tone(0.18, function (t) { return by * (118 + 70 * Math.exp(-t * 70)); }, swell(0.005, 62));
      press(rings(o, [[215, 74, 1], [270, 78, 1], [330, 84, 0.9], [410, 96, 0.6]], by, 0.45), 1.7); yield;
      return level(mix(o, hiss(0.03, 650, 0.9, swell(0.002, 260)), 0.28), 0.96);
    },
    glove: function* () { return level(mix(env(band(noise(0.12), 620, 0.8), fade(48)), tone(0.12, function () { return 105; }, fade(40)), 0.35), 0.8); },
    slide: function* () { return level(env(band(noise(0.4), 900, 0.5), function (t) { return Math.min(1, t * 25) * Math.exp(-t * 7); }), 0.5); },
    net: function* () {      // one long swish, and the cords slapping one another in it
      var o = buf(0.8), up = swell(0.02, 15), n, t;
      mix(o, hiss(0.6, 1500, 0.75, function (t) { return up(t) * (0.72 + 0.28 * Math.sin(t * TAU * 27)); }), 1); yield;
      mix(o, hiss(0.5, 2900, 0.7, swell(0.014, 19)), 0.42); mix(o, hiss(0.4, 260, 0.7, swell(0.04, 17)), 0.55, 0.03); yield;
      for (n = 0; n < 70; n++) { t = 0.03 - Math.log(1 - 0.97 * rnd()) * 0.16; mix(o, hiss(0.014, some(1100, 3600), 1.3, swell(0.0008, some(260, 620))), 0.34 * some(0.3, 1) * Math.exp(-t * 4), t); if (n % 24 === 23) yield; }
      return level(o, 0.69);
    },
    post: function* () {     // the ball on it, then the metal: a short clank
      var by = some(0.98, 1.02), o = buf(0.5);
      mix(o, tone(0.5, function (t) { return 84 + 10.7 * Math.exp(-t * 50); }, swell(0.0082, 45)), 0.6); rings(o, [[205, 36, 1], [255, 36, 1], [330, 39.6, 1], [420, 39.6, 0.9]], by, 0.163); yield;
      metal(o, [[554, 27, 1], [832, 30, 0.8], [1031, 30, 1], [1213, 30, 1], [1568, 30, 1], [1890, 30, 0.8]], by, 0.163);
      metal(o, [[2560, 24.5, 0.7], [2900, 24.5, 1], [3006, 24.5, 0.7], [4142, 27, 0.9], [4811, 27, 0.8]], by, 0.067); yield;
      return level(mix(mix(o, hiss(0.03, 1500, 0.6, swell(0.0004, 75)), 0.61), hiss(0.03, 4200, 0.7, swell(0.0004, 75)), 0.2135), 1);
    },
    bed: real('bed', 'loops'),         // the murmur
    roar: real('roar', 'wide'),        // a goal
    buzz: real('buzz', 'loops'),       // the ball near a goal
    ooh: real('ooh', 'wide'),          // a near thing
    clap: real('clap', 'wide')
  };

  // how many different ones of each, played in turn, so that no two headers sound quite the same. The rest have one
  var TAKES = S.TAKES = { head: 4, net: 4, post: 4 };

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
      case 'post': return ['post', 1.28];        // so short that it needs more to be heard as well as the rest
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
  var SHOUT = { roar: 1, ooh: 1, clap: 1 };      // what the crowd answers with. It goes on for seconds, so it may have to stop
  var ac = null, out = null, stands = {}, clips = {}, vol = null, seen = -9, want = null, todo = null, last = {}, shouts = [], on = null;

  function volume() { return vol === null ? (FL.options && typeof FL.options.sound === 'number' ? FL.options.sound / 100 : 0.6) : vol; }

  /* A few milliseconds of making, then let the game get on. */
  function make() {
    var t = performance.now(), names = Object.keys(MAKE), k, r, b;
    // the recordings are the last thing the page loads, so a quick tap can come before them
    if (!FL.CROWD) names = names.filter(function (n) { return !MAKE[n].real; });
    while (performance.now() - t < 5) {
      if (!todo) {
        // one of everything, then the other takes
        k = names.filter(function (n) { return !clips[n]; })[0] || names.filter(function (n) { return clips[n].length < (TAKES[n] || 1); })[0];
        if (!k) { if (!FL.CROWD) setTimeout(make, 400); return; }
        todo = { k: k, g: MAKE[k]() };
      }
      r = todo.g.next();
      if (!r.done) continue;
      r = Array.isArray(r.value) ? r.value : [r.value];      // one side, or left and right
      b = ac.createBuffer(r.length, r[0].length, SR); r.forEach(function (x, i) { b.getChannelData(i).set(x); }); (clips[todo.k] = clips[todo.k] || []).push(b);
      if (todo.k === 'bed' || todo.k === 'buzz') loop(todo.k);
      todo = null;
    }
    setTimeout(make, 12);
  }
  function loop(k) { var s = ac.createBufferSource(), g = ac.createGain(); s.buffer = clips[k][0]; s.loop = true; g.gain.value = 0; s.connect(g); g.connect(out); s.start(); stands[k] = g; }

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
    // never twice quite the same, but the referee has only the one whistle
    clips[k].push(s.buffer = clips[k].shift()); s.playbackRate.value = k === 'tick' || k === 'blow' || k === 'long' ? 1 : SHOUT[k] ? 0.97 + rnd() * 0.06 : 0.95 + rnd() * 0.1; q.gain.value = g; s.connect(q); q.connect(out); s.start();
    if (SHOUT[k]) shouts.push(q);
    if (S.heard) S.heard(k, g);
  }
  function crowd(bed, buzz, slow) {
    if (stands.bed) stands.bed.gain.setTargetAtTime(bed, ac.currentTime, slow);
    if (stands.buzz) stands.buzz.gain.setTargetAtTime(buzz, ac.currentTime, slow);
  }
  /* A roar goes on for eight seconds. It does not belong over a menu, nor over
     the next attack (on is the one being played). */
  function settle(slow) { shouts.forEach(function (q) { q.gain.setTargetAtTime(0, ac.currentTime, slow); }); shouts = []; }
  /* Nobody has said where the ball is for a while: there is no match on. */
  function hush() { if (want && performance.now() - seen > 400) { want = null; crowd(0, 0, 0.25); settle(0.25); } }

  /* Where the ball is, once for each step of a match. soft: between attacks. */
  S.watch = function (m, soft) {
    var n;
    seen = performance.now();
    if (!ac || ac.state !== 'running') return;
    if (!soft && m !== on) { on = m; settle(0.6); }      // an attack of its own, and not one shown again
    if (want && seen - want.t < 90) return;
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
  S.whistle = function (n) { for (var i = 0; i < n; i++) setTimeout(play, i * 560, i === n - 1 ? 'long' : 'blow', 0.5); };
  /* 0 to 1, from the Options page. */
  S.volume = function (v) { vol = v; if (out) out.gain.value = v; if (v) wake(); };

  if (root.document && root.document.addEventListener) {
    ['pointerup', 'touchend', 'keydown', 'click'].forEach(function (n) { root.addEventListener(n, wake, true); });
    root.addEventListener('click', function (e) { var b = e.target && e.target.closest && e.target.closest('button'); if (b && !b.classList.contains('thumb')) play('tick', 0.35); }, true);
    root.document.addEventListener('visibilitychange', function () { if (!ac) return; if (root.document.hidden) ac.suspend(); else wake(); });
  }
})(typeof window !== 'undefined' ? window : globalThis);
