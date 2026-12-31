/* Match day, from the walk out of the tunnel to the final whistle.

   Between your attacks the match is told in words over a view of the whole
   ground. When one of your attacks comes along you play it (ui/attack.js).
   Only a shoot-out has nothing in between.
   What happens on the pitch goes back into the story, so the score is the
   sum of both. */
(function (root) {
  'use strict';
  var FL = root.FL = root.FL || {};
  var UI = FL.UI, el = UI.el, DT = FL.DT, Hud = FL.Hud;

  /* o: home, away (sides as sim/story.js wants them), you (0 or 1), watch
     (true to leave every attack to the dice), level, seed, knockout, neutral,
     lead, title (the competition), round, ground, onEnd(report), onLeave,
     others() (rows of [text, text] for the other scores at half time),
     straight (true to kick off at once, without the sheet that says who plays) */
  function Matchday(app, o) {
    var kits = FL.pickKits(o.home.kit ? { kit: o.home.kit } : o.home.club, o.away.club), i;
    this.app = app; this.o = o; this.r = app.renderer; this.you = o.you || 0; this.watch = !!o.watch;
    this.kits = kits; this.sheets = 0; this.shown = [0, 0]; this.pens = null;
    this.story = new FL.Story({ seed: o.seed, home: o.home, away: o.away, neutral: o.neutral, knockout: o.knockout, lead: o.lead, play: this.watch ? -1 : this.you, me: this.you, manual: [0, 1].map(function (t) { return t === (o.you || 0) && !FL.options.assistant; }) });
    this.ground = new FL.Stadium(kits[0], kits[1]);
    this.board = { a: { short: o.home.short, kit: kits[0] }, b: { short: o.away.short, kit: kits[1] }, score: this.shown, clock: '0', pens: null };
    Hud.reset(); Hud.board = this.board; Hud.bar = 0;
    this.phase = 'intro'; this.paused = true; this.timer = 0.6; this.acc = 0; this.due = null; this.rush = false; this.attack = null; this.casts = 0;
    this.bar = el('div.matchbar', { role: 'toolbar', 'aria-label': 'Match' });
    document.body.append(this.bar); Hud.side = this.bar;
    this.cast(); this.wide(); this.paintBar();
    for (i = 0; i < 90; i++) this.amb.step();
    this.amb.m.events.length = 0;
    if (o.straight) this.kickOff(); else this.intro();
  }
  FL.Matchday = Matchday;
  var M = Matchday.prototype;

  var BLANK = {}; FL.ATTRS.forEach(function (k) { BLANK[k] = 30; });

  /* How long things stay up between attacks, in seconds. Only the moments that
     matter stop the clock, about seventeen a match, so there is time to read each
     one. It runs on through the quiet minutes in between, and small news (a
     booking, a change made) goes up without stopping it. */
  var T = { line: 3.2, chance: 3.2, theirs: 1.6, news: 2.4, end: 3.0, quiet: 0.08 }, SMALL = { yellow: 1, sub: 1, kickoff: 1, second: 1 };
  /* A side from the story as the match engine wants it. */
  M.squad = function (t) {
    var s = this.story.sides[t], d = s.def;
    return {
      name: d.name, short: d.short, club: d.club, kit: this.kits[t], keeper: d.keeper, formation: s.tac.formation || d.formation, tactics: s.tac,
      players: s.men.map(function (m, i) { return m ? Object.assign({}, m.def, { fitness: m.cond / 100, booked: m.yellow > 0 }) : { id: 'gap' + i, first: '', last: '', num: 0, attrs: BLANK, look: { skin: 0, hair: 0, style: 0 }, out: true }; })
    };
  };

  /* Fresh men for the wide view, after a change or a sending-off. They take
     over exactly where the old ones were standing. */
  M.cast = function () {
    var old = this.amb, y = this.you, a = this.amb = new FL.Ambient([this.squad(y), this.squad(1 - y)], this.o.seed + '/' + this.casts++);
    if (!old) return;
    a.follow(old);
    if (this.phase === 'words') this.r.load(a.m, this.ground);
  };
  M.wide = function () { this.r.load(this.amb.m, this.ground); this.r.setView('wide'); Hud.mode = 'words'; Hud.tag = null; this.app.input.release(); };

  /* ---------- Every frame ---------- */

  M.frame = function (dt) {
    if (this.paused) dt = 0;
    if (this.phase === 'attack') {
      if (this.paused) { this.r.draw(this.attack.m2 && this.attack.state === 'replay' ? this.attack.m2 : this.attack.m, 1, 0, true, { arrows: false, replay: this.attack.state === 'replay' }); return; }
      if (this.attack.frame(dt)) this.backToWords();
      return;
    }
    if (!this.paused) this.words(dt);
    if (this.phase !== 'attack') this.r.draw(this.amb.m, Math.min(1, this.acc / DT), dt, this.phase !== 'intro', { replay: true });
  };

  M.words = function (dt) {
    var n = 0, a = this.amb, inp = this.app.input, k = inp.take(), i, s = this.story, want, ev;
    for (i = 0; i < k.length; i++) if (k[i].down) this.rush = true;
    this.acc += dt * (FL.options.pace || 1);
    while (this.acc >= DT && n++ < 8) {
      a.step(); this.r.step(a.m); this.acc -= DT;
      if (FL.Sound) FL.Sound.watch(a.m, true);
      if (a.m.events.length) { ev = a.m.events.splice(0); this.r.events(a.m, ev); if (FL.Sound) FL.Sound.events(a.m, ev, true); }
    }
    if (n > 8) this.acc = 0;
    want = (s.ball === 0 ? 1 : -1) * (0.25 + 0.75 * (s.zone + 1) / 2) * (s.zone < 0 ? -0.2 : 1);
    Hud.bar += (want - Hud.bar) * Math.min(1, dt * 2);
    // a line that would give the end away waits until it has happened
    if (this.due && (!a.busy() || a.m.phase === 'goal' || this.rush)) { this.tell(this.due); this.due = null; }
    if (a.busy() && !this.rush) return;
    this.timer -= dt * (FL.options.pace || 1);
    for (i = 0; i < 400 && (this.timer <= 0 || this.rush) && this.phase === 'words' && !this.paused && !this.due; i++) this.next();
  };

  /* The next thing in the story. */
  M.next = function () {
    var it = this.story.next(), a = this.amb, y = this.you, mine;
    if (this.kick !== undefined) { a.kickOff(this.kick); this.kick = undefined; }
    if (!it) { this.full(); return; }
    if (it.clock) this.board.clock = it.clock;
    mine = it.team === y;
    if (it.type === 'tick') { this.timer = T.quiet; a.flow(it.ball === y ? 0 : 1, it.zone); return; }
    if (it.type === 'half') { this.half(); return; }
    if (it.type === 'full') { this.full(); return; }
    if (it.type === 'chance') { this.play(it); return; }
    if (it.why && !it.played) {
      // acted out in the distance, and told when it is over
      this.due = it; this.timer = 0;
      if (this.rush) { this.tell(it); this.due = null; if (it.goal && !it.so) { this.kick = mine ? 1 : 0; this.rush = false; this.timer = 1.6; } return; }
      if (it.so) { this.due = null; this.tell(it); this.timer = 1.5; return; }
      a.end(mine ? 0 : 1, it.why);
      return;
    }
    this.tell(it);
    if (it.chance) { if (mine && !this.watch) { a.build(0, FL.Chance.from(it.chance, a.m.teams[0].look) / 27); this.timer = T.chance; } else { a.build(mine ? 0 : 1); this.timer = T.theirs; } }
    else if (it.sub || it.key === 'red' || it.key === 'second2' || it.hurt) { this.cast(); this.timer = SMALL[it.key] ? T.quiet : T.news; if (it.key !== 'sub' && mine) this.rush = false; }
    else { this.timer = it.why ? T.end : SMALL[it.key] ? T.quiet : T.line; if (it.zone !== undefined) a.flow(it.ball === y ? 0 : 1, it.zone); }
  };

  /* Put a line up, and whatever goes with it. */
  M.tell = function (it) {
    var t = it.team, kit = this.kits[t], loud = !!(it.goal || it.chance || it.key === 'red' || it.key === 'second2' || it.key === 'half' || it.key === 'full'), side = t === 0 ? this.o.home : this.o.away;
    Hud.say(it.text, it.clock, kit ? kit.shirt : null, loud);
    if (it.why && !it.played && !it.so) this.timer = T.end;
    if (it.so) { this.pens = it.pens; this.board.pens = it.pens; }
    else if (it.goal && !it.played) {
      this.shown[t]++; this.kick = t === this.you ? 1 : 0; this.timer = 0.4;
      Hud.flash(t === this.you ? 'Goal!' : 'They score', side.name, kit.shirt, 2.4, t !== this.you);
    }
    // yours that the assistant played, or theirs: the stands take it more quietly
    if (it.why && !it.played && FL.Sound) FL.Sound.over(it.why, false);
  };

  /* ---------- Your attacks ---------- */

  M.play = function (it) {
    var self = this, ch = it.chance, y = this.you, mine = ch.team === y, s = this.story;
    this.rush = false; this.phase = 'attack'; this.now = it; Hud.lines.length = 0;
    this.attack = new FL.Attack(this.app, {
      seed: ch.seed, teams: mine ? [this.squad(y), this.squad(1 - y)] : [this.squad(1 - y), this.squad(y)], level: this.o.level, type: ch.kind, by: ch.by.slot, human: mine, ground: this.ground,
      replay: FL.options.replays && !ch.shootout, once: ch.shootout, offside: FL.options.offside,
      note: function (q, small) { return q.goal ? small + ' ' + it.clock + "'" : small; },
      onOver: function (q) {
        s.settle(q);
        if (q.goal && !ch.shootout) self.shown[ch.team]++;
        if (ch.shootout) { self.board.pens = s.pens.slice(); }
        self.last = { goal: q.goal, team: ch.team, so: ch.shootout };
      }
    });
    this.app.input.enabled = true; this.paintBar();
  };
  /* A shoot-out goes straight from one penalty to the next, and from the last
     one to the full-time sheet. Nobody else is playing, so there is nothing to
     go back to in between. */
  M.nextKick = function () {
    var it;
    this.changes();
    while ((it = this.story.next()) && it.type === 'text') this.tell(it);
    if (it && it.type === 'chance') { this.play(it); return; }
    this.phase = 'words'; this.attack = null; this.cast(); this.wide(); this.r.wipe = 0; Hud.banner = null; this.full();
  };
  M.backToWords = function () {
    var l = this.last, a = this.amb;
    if (l.so) { this.nextKick(); return; }
    this.phase = 'words'; this.attack = null;
    this.changes(); this.cast();
    if (l.goal) a = this.amb.kickOff(l.team === this.you ? 1 : 0); else this.amb.flow(l.team === this.you ? 1 : 0, -1);
    this.amb.m.events.length = 0;
    this.wide(); this.r.wipe = 1; this.timer = 0; this.acc = 0; Hud.banner = null; this.paintBar();
  };

  /* ---------- Buttons in the corner ---------- */

  M.paintBar = function () {
    var self = this, b = UI.clear(this.bar), live = this.phase === 'attack';
    b.classList.toggle('low', live);
    // the one under the thumb belongs to the attack (ui/attack.js), which may only have been paused
    if (live && Hud.thumb) b.append(Hud.thumb);
    if (!live && this.r.steps.length > 1) b.append(el('button.zoom', { onclick: function () { self.r.zoom(); FL.keepOptions(); self.paintBar(); } }, this.r.nearest() ? 'Zoom out' : 'Zoom in'));
    if (!live) b.append(el('button', { onclick: function () { self.openTeam(); } }, 'Team'), el('button', { onclick: function () { self.rush = true; self.app.canvas.focus(); } }, this.watch ? 'Skip ahead' : 'Next attack'));
    b.append(el('button.pause', { onclick: function () { self.pause(true); }, 'aria-label': 'Pause' }, 'Pause', el('kbd', 'Esc')));
    b.hidden = this.phase === 'intro' || this.phase === 'done';
  };

  /* ---------- Sheets ---------- */

  M.stop = function () { this.paused = true; this.app.input.enabled = false; this.app.input.release(); this.bar.hidden = true; };
  M.go = function () { UI.show(null); this.paused = false; this.app.input.enabled = true; this.app.input.release(); this.acc = 0; if (this.attack) this.attack.resume(); this.paintBar(); };

  M.pause = function (on) {
    var self = this, live = this.phase === 'attack';
    if (this.phase === 'intro' || this.phase === 'done') return;
    if (on === undefined) on = !this.paused;
    if (!on) { if (this.paused && this.pausing) { this.pausing = false; this.go(); } return; }
    if (this.paused) return;
    this.stop(); this.pausing = true;
    UI.show(el('div.overlay', el('section.sheet.narrow', { 'aria-label': 'Paused' }, el('h2', 'Paused'), el('div.actions.column',
      el('button.primary', { onclick: function () { self.pause(false); }, 'data-back': true }, 'Carry on'),
      el('button', { onclick: function () { self.openTeam(); } }, 'Team and tactics'),
      el('button', { onclick: function () { FL.Menus.controls(); } }, 'Controls'), el('button', { onclick: function () { FL.Menus.options(); } }, 'Options'),
      el('button', { onclick: function () { self.leave(); } }, this.o.onLeave ? 'Leave the match' : 'Let the assistant finish it')))));
  };

  M.leave = function () {
    var self = this;
    if (this.o.onLeave) { UI.ask({ title: 'Leave the match?', text: 'The score will not be kept.', options: [{ t: 'Stay', v: false, back: true }, { t: 'Leave', v: true, primary: true }] }, function (yes) { if (yes) { self.end(); self.o.onLeave(); } }); return; }
    UI.ask({ title: 'Hand over to the assistant?', text: 'The rest of the match is played out at once and the result stands.', options: [{ t: 'Keep playing', v: false, back: true }, { t: 'Hand over', v: true, primary: true }] }, function (yes) {
      if (!yes) return;
      self.attack = null; self.changes(); self.story.run(); self.shown[0] = self.story.score[0]; self.shown[1] = self.story.score[1]; self.board.pens = self.story.pens; self.board.clock = self.story.clock(); self.wide(); self.full();
    });
  };

  /* What was changed while an attack was going on. */
  M.changes = function () { var l = this.later; this.later = null; if (l) l.apply(); };

  M.openTeam = function () {
    var self = this, y = this.you, back = UI.top(), sheet;
    var live = this.phase === 'attack', keeper = this.story.sides[y].def.keeper;
    if (!back) this.stop();
    if (live && !this.later) this.later = new FL.TeamSheet.Later(this.story, y);
    sheet = FL.TeamSheet(FL.TeamSheet.live(live ? this.later : this.story, y, this.kits[y], keeper));
    UI.show(el('div.overlay.over', el('section.sheet.wide', { 'aria-label': 'Team and tactics' }, el('div.head', el('h2', 'Team and tactics'), el('button.primary', { onclick: function () { if (back && UI.stack.length > 1) UI.close(); else self.go(); if (live) return; self.cast(); if (self.phase === 'intro') self.wide(); }, 'data-back': true, 'data-first': true }, 'Done')), live ? el('p.warn', 'Changes come in as soon as this attack is over.') : null, sheet.node)), !!back);
  };

  M.versus = function (big) {
    var o = this.o, s = this.shown, mid = big ? el('b.v', 'v') : el('b', s[0] + '\u2013' + s[1]);
    var one = function (d) { return el('div.side', FL.crest(d.club, big ? 76 : 48), el('strong', d.name), big && d.club.nick ? el('span.dim', d.club.nick) : null); };
    return el('div.versus' + (big ? '.big' : ''), one(o.home), mid, one(o.away));
  };

  M.kickOff = function () { if (FL.Sound) FL.Sound.whistle(1); this.phase = 'words'; this.go(); this.amb.kickOff(this.story.ball === this.you ? 0 : 1); this.r.wipe = 1; };

  M.intro = function () {
    var self = this, o = this.o, you = this.story.sides[this.you].def, opp = this.story.sides[1 - this.you];
    UI.show(el('div.overlay.clear', el('section.sheet.intro', { 'aria-label': 'Match' }, el('p.comp', o.title || 'Friendly', o.round ? el('span.dim', o.round) : null), this.versus(true),
      el('p.dim.centre', (o.neutral ? 'Neutral ground' : o.home.club.ground) + '. ' + opp.def.name + ' line up ' + (opp.tac.formation || opp.def.formation) + '.', o.lead ? ' ' + o.leadText : ''),
      el('div.actions', el('button.primary', { onclick: function () { self.kickOff(); } }, 'Kick off'), el('button', { onclick: function () { self.openTeam(); } }, 'Team and tactics'), o.onLeave || o.onBack ? el('button', { onclick: function () { self.end(); (o.onBack || o.onLeave)(); }, 'data-back': true }, 'Back') : null))));
    you = null;
  };

  /* Who scored, both sides. */
  M.scorers = function () {
    var g = this.story.goals;
    return el('div.scorers', [0, 1].map(function (t) { return el('div', g.filter(function (q) { return q.team === t; }).map(function (q) { return el('div', (q.last || 'Own goal') + ' ' + q.clock + '\u2032' + (q.pen ? ' (pen)' : '')); })); }));
  };
  M.table = function () {
    var a = this.story.sides[0].stats, b = this.story.sides[1].stats, tot = a.poss + b.poss || 1, pc = Math.round(a.poss / tot * 100);
    var rows = [['Possession', pc + '%', 100 - pc + '%'], ['Attacks', a.chances, b.chances], ['Shots', a.shots, b.shots], ['On target', a.onTarget, b.onTarget], ['Corners', a.corners, b.corners], ['Fouls', a.fouls, b.fouls], ['Cards', a.yellows + a.reds, b.yellows + b.reds]];
    return el('table.stats', el('tbody', rows.map(function (r) { return el('tr', el('td', r[1]), el('th', { scope: 'row' }, r[0]), el('td', r[2])); })));
  };
  /* Your men and how they have done. */
  M.marks = function (final) {
    var s = this.story, t = this.you, side = s.sides[t], men = side.men.concat(side.gone).filter(Boolean);
    men.sort(function (a, b) { return a.slot - b.slot || a.came - b.came; });
    return el('table.marks', el('thead', el('tr', el('th', ''), el('th', side.def.name), el('th', 'Mark'), el('th', final ? '' : 'Legs'))), el('tbody', men.map(function (m) {
      var v = final ? m.rating : s.mark(t, m, 0), note = [];
      if (m.goals) note.push(UI.count(m.goals, 'goal')); if (m.assists) note.push(UI.count(m.assists, 'assist')); if (m.red) note.push('sent off'); else if (m.yellow) note.push('booked'); if (m.hurt) note.push('hurt'); if (m.came > 0) note.push('on ' + m.came + '\u2032'); if (m.went > 0 && !m.red) note.push('off ' + m.went + '\u2032');
      return el('tr' + (m.went > 0 ? '.gone' : ''), el('td.pos', side.slots[m.slot][4]), el('td', m.def.last, note.length ? el('small', note.join(', ')) : null), el('td', el('b.' + UI.tone(v, 7, 5.8), v.toFixed(1))), el('td', final ? '' : UI.bar(m.cond, UI.tone(m.cond, 75, 55))));
    })));
  };

  M.half = function () {
    var self = this, rows = this.o.others ? this.o.others() : [];
    this.stop(); this.rush = false; this.timer = 0.4;
    if (FL.Sound) FL.Sound.whistle(2);
    UI.show(el('div.overlay', el('section.sheet.wide', { 'aria-label': 'Half time' }, el('h2', 'Half time'), this.versus(), this.scorers(), el('div.cols', el('div', this.table(), rows.length ? [el('h3', 'Elsewhere'), el('ul.others', rows.map(function (r) { return el('li', el('span', r[0]), el('b', r[1]), el('span', r[2])); }))] : null), this.marks()),
      el('div.actions', el('button.primary', { onclick: function () { self.amb.kickOff(self.story.ball === self.you ? 0 : 1); self.go(); self.r.wipe = 1; } }, 'Second half'), el('button', { onclick: function () { self.openTeam(); } }, 'Team and tactics')))));
  };

  M.full = function () {
    var self = this, s = this.story, rep, best = null, y = this.you, w;
    if (this.phase === 'done') return;
    this.phase = 'done'; this.stop();
    rep = s.report(); w = rep.winner;
    this.shown[0] = rep.score[0]; this.shown[1] = rep.score[1];
    s.sides.forEach(function (d, t) { d.men.concat(d.gone).forEach(function (m) { if (m && (!best || m.rating > best.m.rating)) best = { m: m, t: t }; }); });
    var how = rep.pens ? s.sides[w].def.name + ' win ' + Math.max(rep.pens[0], rep.pens[1]) + '\u2013' + Math.min(rep.pens[0], rep.pens[1]) + ' on penalties' : rep.extra ? 'After extra time' : '';
    if (FL.Sound) FL.Sound.whistle(3);
    UI.show(el('div.overlay', el('section.sheet.wide', { 'aria-label': 'Full time' }, el('h2', 'Full time'), this.versus(), how ? el('p.centre', how) : null, this.scorers(), el('div.cols', el('div', this.table(), el('p.best', 'Man of the match: ', el('strong', best.m.def.last), ' (' + s.sides[best.t].def.short + ', ' + best.m.rating.toFixed(1) + ')')), this.marks(true)),
      el('div.actions', el('button.primary', { onclick: function () { self.end(); self.o.onEnd(rep); } }, 'Continue'), this.o.onAgain ? el('button', { onclick: function () { self.end(); self.o.onAgain(); } }, 'Play again') : null))));
    y = null;
  };

  /* Clear up. */
  M.end = function () { this.phase = 'done'; this.paused = true; this.bar.remove(); UI.show(null); this.app.input.enabled = false; Hud.reset(); Hud.board = null; Hud.side = null; };
})(typeof window !== 'undefined' ? window : globalThis);
