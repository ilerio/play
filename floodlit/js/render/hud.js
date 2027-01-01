/* Drawn over the pitch: scoreboard, words, radar, your man's card, tips and
   banners. What it shows depends on Hud.mode:
     attack  an attack you are playing
     words   the match being told between attacks
     replay  a goal being shown again, and how good those who made it are
       (Hud.men, from ui/attack.js: { p, did, by } with by the thing he did it with)
   On a screen that is taller than it is wide (Hud.tall) things are stacked:
   the page's buttons go under the scoreboard, your man's card and the one
   button for the thumb share the bottom, and long words are broken up. */
(function (root) {
  'use strict';
  var FL = root.FL = root.FL || {};
  var Hud = FL.Hud = { mode: 'attack', side: null, thumb: null, board: null, banner: null, tag: null, lines: [], hints: true, device: 'mouse', tip: '', bar: 0, tall: false, flat: false, px: 1, men: [] };
  var F = FL.Pitch, INK = '#0b1220', PANEL = 'rgba(11,18,32,.86)', LIGHT = '#ffd84a', PALE = '#e8eef8', DIM = '#8c9ab4';

  Hud.reset = function () { Hud.banner = null; Hud.tag = null; Hud.lines = []; Hud.tip = ''; };
  Hud.flash = function (big, small, color, life, cold) { Hud.banner = { big: big, small: small || '', t: 0, life: life || 2.2, color: color, cold: cold }; };
  Hud.say = function (text, clock, color, loud) { Hud.lines.push({ text: text, clock: clock, color: color, loud: loud, t: 0 }); if (Hud.lines.length > 4) Hud.lines.shift(); };

  /* Short notes about what just happened in an attack. */
  Hud.events = function (m, list) {
    var note = function (text, team) { Hud.tag = { text: text, team: team, t: 0 }; };
    for (var i = 0; i < list.length; i++) {
      var e = list[i], d = e.data;
      if (e.type === 'restart' && d.team === 0) note({ 'throw': 'Throw-in', corner: 'Corner', freekick: 'Free kick', penalty: 'Penalty!' }[d.type] || '', 0);
      else if (e.type === 'post') note('Off the woodwork!', -1);
      else if (e.type === 'foul' && d.card) note(d.card === 2 ? 'Red card, ' + d.p.def.last : 'Booked: ' + d.p.def.last, d.p.team);
      else if (e.type === 'block') note('Blocked', d.p.team);
      else if (e.type === 'win' && d.p.team === 0) note('Won it back', 0);
      // so that he knows why he has not got it any more
      else if (e.type === 'win' && d.from) note('Tackled by ' + d.p.def.last, 1);
      else if (e.type === 'steal' && d.p.team === 1 && d.from) note('Nicked by ' + d.p.def.last, 1);
      else if (e.type === 'slip' && d.past) note('Past ' + d.on.def.last, 0);
    }
  };

  /* Break words into lines of at most n letters. even: no line much shorter
     than the others, and a new sentence on a line of its own if it fits. */
  function fill(text, n) {
    var out = [], line = '';
    text.split(' ').forEach(function (w) { if (line && line.length + 1 + w.length > n) { out.push(line); line = w; } else line = line ? line + ' ' + w : w; });
    out.push(line);
    return out;
  }
  Hud.wrap = function (text, n, even) {
    var cut = text.indexOf('. ') + 1, l = fill(text, n), k, q, long;
    if (!even || l.length < 2) return l;
    if (cut && cut <= n && text.length - cut - 1 <= n) return [text.slice(0, cut), text.slice(cut + 1)];
    long = Math.max.apply(null, text.split(' ').map(function (w) { return w.length; }));
    for (k = n - 1; k >= long && (q = fill(text, k)).length === l.length; k--);
    return fill(text, k + 1);
  };

  /* How far up from the bottom things begin. A phone keeps the last bit of
     the screen for its own swipes (the same 26 and 20 as in css/style.css). */
  function base() { return Hud.tall ? Math.round(26 * Hud.px) : Hud.flat ? Math.round(20 * Hud.px) : 8; }
  /* And where there is room again under the buttons at the top: they start 27 dots down. */
  function under() { return 27 + Math.ceil(42 * Hud.px); }

  function box(c, x, y, w, h) { c.fillStyle = PANEL; c.fillRect(x + 1, y, w - 2, h); c.fillRect(x, y + 1, 1, h - 2); c.fillRect(x + w - 1, y + 1, 1, h - 2); }

  function chip(c, kit, x, y, h) {
    c.fillStyle = kit.shirt; c.fillRect(x, y, 4, h);
    c.fillStyle = kit.style === 'plain' ? kit.shorts : kit.alt; c.fillRect(x + 2, y, 2, h);
  }

  Hud.draw = function (c, m, W, H, dt) {
    if (Hud.mode === 'attack') {
      radar(c, m, W, H);
      card(c, m, W, H);
      if (Hud.hints && Hud.tip) tip(c, W, H);
    } else if (Hud.mode === 'words') words(c, W, H, dt);
    else if (Hud.mode === 'replay') {
      // upright, the top one is deep enough to hold the scoreboard and the buttons
      var skip = Hud.device === 'touch' ? 'Tap to skip' : 'Click to skip', top = Hud.tall ? 26 : 14, foot = Hud.tall ? base() + 9 : Hud.flat ? base() + 8 : 14, ry = Hud.tall ? 12 : 4;
      c.fillStyle = INK; c.fillRect(0, 0, W, top); c.fillRect(0, H - foot, W, foot);
      if (Math.floor(performance.now() / 500) & 1) { c.fillStyle = '#ff5a4a'; c.fillRect(W - 60, ry + 1, 4, 4); }
      FL.text(c, 'Replay', W - 53, ry, PALE); FL.text(c, skip, Math.round((W - FL.textWidth(skip, 'small')) / 2), H - foot + (Hud.flat ? 3 : 5), DIM, 'small');
      made(c, W, H - foot - 4);
    }
    if (Hud.board) scoreboard(c, Hud.board);
    if (Hud.tag && Hud.mode === 'attack') {
      Hud.tag.t += dt;
      if (Hud.tag.t > 1.8) Hud.tag = null;
      else if (Hud.tag.text) {
        var w = FL.textWidth(Hud.tag.text, 'small') + 12, slide = Math.round(Math.max(0, 1 - Hud.tag.t * 6) * -40), ty = Hud.tall ? under() + (Hud.board && Hud.board.pens ? 15 : 0) : 26;
        box(c, 8 + slide, ty, w, 11);
        c.fillStyle = Hud.tag.team < 0 ? LIGHT : m.teams[Hud.tag.team].def.kit.shirt; c.fillRect(8 + slide, ty + 1, 2, 9);
        FL.text(c, Hud.tag.text, 15 + slide, ty + 3, PALE, 'small');
      }
    }
    if (Hud.banner) banner(c, W, H, dt);
  };

  /* board: { a, b (sides, home first), score, clock, pens } */
  function scoreboard(c, B) {
    var a = B.a, b = B.b, x = 8, y = Hud.mode === 'replay' && !Hud.tall ? 18 : 8, s0 = String(B.score[0]), s1 = String(B.score[1]);
    var sw = FL.textWidth(s0 + '-' + s1) + 9, ck = String(B.clock) + "'", cw = FL.textWidth(ck) + 10, w = 30 + sw + 30 + cw;
    box(c, x, y, w, 15);
    chip(c, a.kit, x + 3, y + 4, 7); FL.text(c, a.short, x + 10, y + 4, PALE);
    var mid = x + 31; c.fillStyle = LIGHT; c.fillRect(mid, y + 1, sw, 13);
    FL.text(c, s0 + '-' + s1, mid + 5, y + 4, INK);
    FL.text(c, b.short, mid + sw + 4, y + 4, PALE); chip(c, b.kit, mid + sw + 23, y + 4, 7);
    c.fillStyle = 'rgba(255,255,255,.14)'; c.fillRect(x + w - cw, y + 2, 1, 11);
    FL.text(c, ck, x + w - cw + 5, y + 4, LIGHT);
    if (B.pens) { var p = 'Pens ' + B.pens[0] + '-' + B.pens[1], pw = FL.textWidth(p) + 12, py = Hud.tall ? under() : y + 17; box(c, x, py, pw, 13); FL.text(c, p, x + 6, py + 3, LIGHT); }
  }

  /* A small pitch turned the same way as the view, so directions match. */
  var shape = null;
  function ground(k) {
    // the outline and lines never change, so they are drawn once
    var cv = shape = document.createElement('canvas'), c = cv.getContext('2d'), cx = 50, cy = 26, L = F.HL, B = F.HW;
    cv.width = 100; cv.height = 52;
    c.fillStyle = 'rgba(11,18,32,.80)';
    for (var sy = -25; sy <= 25; sy++) {
      var lo = 1e9, hi = -1e9;
      for (var sx = -48; sx <= 48; sx++) { var u = sx / k, v = sy * 2 / k, wx = (u - v) / 2, wy = (u + v) / 2; if (Math.abs(wx) <= L + 1.5 && Math.abs(wy) <= B + 1.5) { if (sx < lo) lo = sx; if (sx > hi) hi = sx; } }
      if (hi >= lo) c.fillRect(cx + lo, cy + sy, hi - lo + 1, 1);
    }
    c.fillStyle = 'rgba(232,238,248,.42)';
    var X = function (x, y) { return Math.round(cx + (x + y) * k); }, Y = function (x, y) { return Math.round(cy + (y - x) * k / 2); }, ln = function (a, b, d, e) { FL.plotLine(c, X(a, b), Y(a, b), X(d, e), Y(d, e), 1); };
    ln(-L, -B, L, -B); ln(L, -B, L, B); ln(L, B, -L, B); ln(-L, B, -L, -B); ln(0, -B, 0, B);
    ln(L - 16, -20, L - 16, 20); ln(L - 16, -20, L, -20); ln(L - 16, 20, L, 20); ln(16 - L, -20, 16 - L, 20); ln(16 - L, -20, -L, -20); ln(16 - L, 20, -L, 20);
  }
  function radar(c, m, W) {
    var k = 0.52, cx = W - 56, cy = 34, X = function (x, y) { return Math.round(cx + (x + y) * k); }, Y = function (x, y) { return Math.round(cy + (y - x) * k / 2); };
    if (!shape) ground(k);
    c.drawImage(shape, cx - 50, cy - 26);
    for (var i = 0; i < m.players.length; i++) {
      var p = m.players[i], kit = p.gk ? m.teams[p.team].def.keeper : m.teams[p.team].def.kit;
      if (p.out) continue;
      c.fillStyle = INK; c.fillRect(X(p.x, p.y) - 1, Y(p.x, p.y) - 1, 4, 4);
      c.fillStyle = kit.shirt; c.fillRect(X(p.x, p.y), Y(p.x, p.y), 2, 2);
      if (m.isHuman(p.team) && m.ctrl[p.team] === p) { c.fillStyle = LIGHT; c.fillRect(X(p.x, p.y) - 1, Y(p.x, p.y) - 2, 4, 1); c.fillRect(X(p.x, p.y) - 1, Y(p.x, p.y) + 3, 4, 1); c.fillRect(X(p.x, p.y) - 2, Y(p.x, p.y) - 1, 1, 4); c.fillRect(X(p.x, p.y) + 3, Y(p.x, p.y) - 1, 1, 4); }
    }
    c.fillStyle = INK; c.fillRect(X(m.ball.x, m.ball.y) - 1, Y(m.ball.x, m.ball.y) - 1, 4, 4);
    c.fillStyle = '#ffffff'; c.fillRect(X(m.ball.x, m.ball.y), Y(m.ball.x, m.ball.y), 2, 2);
  }

  function meter(c, x, y, w, v, cap) {
    c.fillStyle = 'rgba(255,255,255,.14)'; c.fillRect(x, y, w, 3);
    c.fillStyle = v > 0.45 ? '#7ddc6a' : v > 0.2 ? '#ffb43a' : '#ff5a4a'; c.fillRect(x, y, Math.round(w * v), 3);
    if (cap < 0.99) { c.fillStyle = 'rgba(255,90,74,.7)'; c.fillRect(x + Math.round(w * cap), y, 1, 3); }
  }

  /* Under a goal shown again: who scored it and who made it, side by side,
     with everything they can do. What he did it with is lit up. */
  var CAN = [['PAC', 'pace'], ['DRI', 'dribbling'], ['PAS', 'passing'], ['SHO', 'shooting'], ['STR', 'strength'], ['STA', 'stamina'], ['HEA', 'heading'], ['TAC', 'tackling']];
  function made(c, W, bottom) {
    var n = Hud.men.length, w = Math.min(122, Math.floor((W - 12 - (n - 1) * 4) / Math.max(1, n))), cols = w < 112 ? 3 : 4, step = Math.floor((w - 6) / cols), known = Hud.men.some(function (o) { return (o.p.def.traits || []).length; }) ? 9 : 0, h = 26 + known + Math.ceil(CAN.length / cols) * 10;
    Hud.men.forEach(function (o, k) {
      var x = (Hud.tall ? 6 : 8) + k * (w + 4), y = bottom - h, a = o.p.def.attrs, name = o.p.def.last, small = FL.textWidth(name) > w - 24;
      box(c, x, y, w, h); c.fillStyle = LIGHT; c.fillRect(x, y + 1, 2, h - 2);
      FL.text(c, o.did, x + 6, y + 4, LIGHT, 'small');
      FL.text(c, o.p.def.num, x + 6, y + 13, LIGHT); FL.text(c, name, x + 20, y + (small ? 14 : 13), PALE, small ? 'small' : 'big');
      // what he is known for, as many of them as there is room for
      var fame = FL.Traits.names(o.p.def.traits); while (fame.length > 1 && FL.textWidth(fame.join(', '), 'small') > w - 10) fame.pop();
      if (fame.length) FL.text(c, fame.join(', '), x + 6, y + 25, LIGHT, 'small');
      CAN.forEach(function (q, i) {
        var v = Math.round(a[q[1]]), X = x + 6 + (i % cols) * step, Y = y + 26 + known + Math.floor(i / cols) * 10, lit = q[1] === o.by;
        if (lit) { c.fillStyle = LIGHT; c.fillRect(X - 1, Y - 2, 22, 9); }
        FL.text(c, q[0], X, Y, lit ? INK : DIM, 'small'); FL.text(c, v, X + 13, Y, lit ? INK : v >= 75 ? '#8dff9c' : v >= 60 ? PALE : '#ffb07a', 'small');
      });
    });
  }

  /* Your man: what he is good at, and how much running he has left. */
  function card(c, m, W, H) {
    // when they have a penalty the man who matters is your keeper
    var own = m.isHuman(0), p = own ? (m.phase === 'goal' && m.scorer && m.scorer.team === 0 ? m.scorer : m.ctrl[0]) : m.teams[1].players[0], a = p.def.attrs, name = p.def.last, small = Hud.tall && FL.textWidth(name) > 86, x, known = FL.Traits.names(p.def.traits), h = Hud.cardH = known.length ? 44 : 34, y = H - base() - h;
    // upright, the button beside it starts where it ends, so it stays one width
    var w = Hud.cardW = Hud.tall ? 112 : Math.max(112, FL.textWidth(name) + 28);
    // the button has the left corner: on an upright screen he goes to the right one, otherwise beside it
    x = Hud.cardX = Hud.tall ? W - w - 8 : Hud.thumb ? Math.ceil((Hud.thumb.offsetWidth + 24) * Hud.px) : 8;
    var four = own ? [['PAC', a.pace], ['DRI', a.dribbling], ['PAS', a.passing], ['SHO', a.shooting]] : [['GOA', a.keeping], ['POS', a.positioning], ['PAC', a.pace], ['STR', a.strength]];
    // two of them on one line only if they fit
    if (known.length > 1 && FL.textWidth(known.join(', '), 'small') > w - 10) { h = Hud.cardH = 53; y = H - base() - h; } else known = known.length ? [known.join(', ')] : known;
    box(c, x, y, w, h);
    c.fillStyle = LIGHT; c.fillRect(x, y + 1, 2, h - 2);
    FL.text(c, p.def.num, x + 6, y + 4, LIGHT); FL.text(c, name, x + 20, y + (small ? 5 : 4), PALE, small ? 'small' : 'big');
    for (var i = 0; i < 4; i++) {
      var v = Math.round(four[i][1]), q = x + 6 + i * 26;
      FL.text(c, four[i][0], q, y + 15, DIM, 'small'); FL.text(c, v, q + 13, y + 15, v >= 75 ? '#8dff9c' : v >= 60 ? PALE : '#ffb07a', 'small');
    }
    known.forEach(function (t, i) { FL.text(c, t, x + 6, y + 25 + i * 9, LIGHT, 'small'); });
    meter(c, x + 6, y + h - 9, w - 12, p.energy, 0.45 + 0.55 * p.fitness);
  }

  /* What to press, between the player's card and whatever buttons the page
     has put in the corner. Goes up a line when there is no room beside them,
     and always does on an upright screen, where long ones are broken up. */
  var broken = { of: null, n: 0, list: null, first: 1 };
  function tip(c, W, H) {
    var list, wide = 0, i, l = Hud.cardX + Hud.cardW + 6, r, y, mid, n = Hud.tall ? Math.floor((W - 26) / 4) : 999, q;
    if (broken.of !== Hud.tip || broken.n !== n) {
      q = Hud.tip.split('|').map(function (t) { return Hud.wrap(t, n, true); });
      broken = { of: Hud.tip, n: n, list: [].concat.apply([], q), first: q[0].length };
    }
    list = broken.list;
    for (i = 0; i < list.length; i++) wide = Math.max(wide, FL.textWidth(list[i], 'small'));
    if (Hud.tall) { y = H - base() - Hud.cardH - 4 - list.length * 9; l = 8; r = W - 8; }
    else {
      r = W - (Hud.side ? (Hud.side.offsetWidth + 20) * Hud.px : 0) - 8; y = H - base() - 1 - list.length * 9;
      // over the card, and over the thumb's button too, which stands taller
      if (wide > r - l) { y -= Math.max(Hud.cardH + 6, Hud.side ? Math.ceil((Hud.side.offsetHeight + 14) * Hud.px) - 4 : 0); l = 8; r = W - 8; }
    }
    mid = Math.min(Math.max(W / 2, l + wide / 2), r - wide / 2);
    c.fillStyle = Hud.tall ? 'rgba(11,18,32,.66)' : 'rgba(11,18,32,.5)'; c.fillRect(Math.round(mid - wide / 2) - 5, y - 4, wide + 10, list.length * 9 + 5);
    for (i = 0; i < list.length; i++) FL.text(c, list[i], Math.round(mid - FL.textWidth(list[i], 'small') / 2), y + i * 9, i < broken.first ? PALE : '#c8d2e4', 'small');
  }

  /* The match in words, newest at the bottom, and a bar for who is on top. */
  function words(c, W, H, dt) {
    // upright there is room to finish the sentence: up to nine lines of them
    var n = Hud.lines.length, w = Math.min(W - 16, 340), h = Hud.tall ? 105 : 50, x = Math.round((W - w) / 2), y = H - base() - h, ly = y + h - 10, room = Math.floor((w - 42) / 6);
    box(c, x, y, w, h);
    for (var i = n - 1; i >= 0; i--) {
      var l = Hud.lines[i], newest = i === n - 1, rows, shown, k; l.t += dt;
      if (Hud.tall) rows = Hud.wrap(l.text, room); else rows = [l.text.length > room ? l.text.slice(0, room - 1) + '.' : l.text];
      ly -= (rows.length - 1) * 11;
      if (ly < y + 4) continue;
      // the newest line types itself in
      shown = newest ? Math.ceil(l.t * 70) : 1e9;
      if (l.color) { c.fillStyle = l.color; c.fillRect(x + 4, ly, 2, rows.length * 11 - 4); }
      FL.text(c, l.clock + "'", x + 9, ly, newest ? LIGHT : '#6b5f30');
      for (k = 0; k < rows.length; k++) { FL.text(c, rows[k].slice(0, Math.max(0, shown)), x + 40, ly + k * 11, newest ? (l.loud ? LIGHT : PALE) : '#6c7a96'); shown -= rows[k].length; }
      ly -= 11;
    }
    // momentum: which goal the play is near
    var bw = 120, bx = Math.round(W / 2 - bw / 2), by = y - 7, B = Hud.board;
    c.fillStyle = 'rgba(11,18,32,.7)'; c.fillRect(bx - 1, by - 1, bw + 2, 5);
    if (B) { var mid = Math.round(bw * (0.5 + 0.42 * Hud.bar)); c.fillStyle = B.a.kit.shirt; c.fillRect(bx, by, mid, 3); c.fillStyle = B.b.kit.shirt; c.fillRect(bx + mid, by, bw - mid, 3); c.fillStyle = '#ffffff'; c.fillRect(bx + mid - 1, by - 1, 2, 5); }
  }

  function banner(c, W, H, dt) {
    var b = Hud.banner; b.t += dt;
    if (b.t > b.life) { Hud.banner = null; return; }
    // as big as will go across the screen
    var size = 4, w = FL.textWidth(b.big), y = Math.round(H * (Hud.tall && Hud.mode === 'attack' ? 0.6 : 0.24)), inn = FL.smooth(b.t * 4), out = FL.smooth((b.t - b.life + 0.25) * 4);
    while (size > 1 && w * size > W - 12) size--;
    w *= size;
    var bh = 28 + size * 7, face = FL.textWidth(b.small) > W - 12 ? 'small' : 'big', open = Math.round(bh * inn * (1 - out)), x = Math.round((W - w) / 2);
    c.fillStyle = 'rgba(11,18,32,.80)'; c.fillRect(0, y + Math.round((bh - open) / 2), W, open);
    c.fillStyle = b.color || LIGHT; c.fillRect(0, y + Math.round((bh - open) / 2), W, 2); c.fillRect(0, y + Math.round((bh + open) / 2) - 2, W, 2);
    if (inn < 0.9 || out > 0.1) return;
    FL.text(c, b.big, x + 1, y + 9, 'rgba(0,0,0,.5)', 'big', size); FL.text(c, b.big, x, y + 7, b.cold ? DIM : LIGHT, 'big', size);
    FL.text(c, b.small, Math.round((W - FL.textWidth(b.small, face)) / 2), y + 14 + size * 7, PALE, face);
  }
})(typeof window !== 'undefined' ? window : globalThis);
