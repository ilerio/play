/* The title screen and the small sheets that hang off it: quick match,
   practice, controls and options. */
(function (root) {
  'use strict';
  var FL = root.FL = root.FL || {};
  var UI = FL.UI, el = UI.el, Menus = FL.Menus = {};

  /* ---------- What the player has chosen, kept between visits ---------- */

  var DEF = { club: 8, opp: 10, level: 0, replays: true, tips: true, pace: 1, assistant: false, sound: 60, drill: 'any', aim: 'pull', offside: true, zoom: 0, first: '', last: '' };
  FL.options = Object.assign({}, DEF);
  try { var kept = JSON.parse(localStorage.getItem('floodlit.options') || '{}'), k; for (k in DEF) if (typeof kept[k] === typeof DEF[k]) FL.options[k] = kept[k]; } catch (e) { /* storage may be blocked */ }
  FL.keepOptions = function () { try { localStorage.setItem('floodlit.options', JSON.stringify(FL.options)); } catch (e) { /* not essential */ } if (FL.Sound) FL.Sound.volume(FL.options.sound / 100); };

  FL.LEVELS = [{ v: 0, t: 'Sunday', say: 'Defenders give you time.' }, { v: 1, t: 'Semi-pro', say: 'Quicker to close you down.' }, { v: 2, t: 'Top flight', say: 'They read you early.' }];
  FL.DRILLS = [['any', 'Anything'], ['build', 'Build-up'], ['wing', 'Down the wing'], ['counter', 'Counter-attack'], ['edge', 'Edge of the box'], ['through', 'Through on goal'], ['corner', 'Corner'], ['freekick', 'Free kick'], ['penalty', 'Penalty'], ['save', 'Save a penalty']];

  function opt(key, label, list, after, more) {
    return UI.choice(Object.assign({ label: label, list: list, get: function () { return FL.options[key]; }, set: function (v) { FL.options[key] = v; FL.keepOptions(); if (after) after(v); } }, more));
  }
  function sheet(title, body, actions, cls) { return el('div.overlay', el('section.sheet' + (cls || ''), { 'aria-label': title }, el('h2', title), body, el('div.actions', actions))); }
  function back(text, fn) { return el('button', { onclick: fn || function () { UI.close(); }, 'data-back': true }, text || 'Back'); }

  Menus.wordmark = function () {
    var w = FL.textWidth('FLOODLIT'), c = el('canvas.wordmark', { role: 'img', 'aria-label': 'Floodlit' }), x;
    c.width = w + 2; c.height = 9; x = c.getContext('2d');
    FL.text(x, 'FLOODLIT', 1, 2, '#7a5b12'); FL.text(x, 'FLOODLIT', 1, 1, '#ffd84a');
    // the lamps catch the top of the letters
    x.globalCompositeOperation = 'source-atop'; x.fillStyle = '#fff6cf'; x.fillRect(0, 1, w + 2, 2);
    return c;
  };

  /* What the title offers depends on what careers there are, and that can
     change while it is up: one kept elsewhere may arrive (career/cloud.js).
     So it can be drawn again without starting the match behind it afresh. */
  function offer(box) {
    var H = FL.Host, last = FL.Saves && FL.Saves.latest(), wait = !!H && H.waiting(), first = true, b = function (t, fn, small) { var n = el('button' + (first ? '.primary' : ''), { onclick: fn }, t, small ? el('small', small) : null); first = false; return n; };
    box.waited = wait;
    UI.clear(box).append(Menus.wordmark(), el('div.actions.column',
      // not until it is known whether a newer copy of a career is kept elsewhere
      wait ? el('button', { disabled: true }, 'Looking for your careers\u2026') : [
        last ? b('Continue career', function () { FL.Office.load(last.slot); }, last.text) : null,
        FL.Office ? b(last ? 'New career' : 'Start a career', function () { FL.Office.create(); }) : null,
        last ? b('Load a career', function () { FL.Office.slots(); }) : null],
      b('Quick match', Menus.quick), b('Practice', Menus.practice)),
      el('div.actions.quiet', el('button', { onclick: Menus.controls }, 'Controls'), el('button', { onclick: Menus.options }, 'Options'), H ? H.share() : null));
  }
  Menus.title = function () {
    var app = FL.app, box = el('section.sheet.titlesheet', { 'aria-label': 'Floodlit' }), node = el('div.overlay.title', box);
    app.scene = new FL.Front(app);
    node.live = true;
    node.repaint = function () {
      var held = box.waited;
      UI.redraw(node, function () { offer(box); });
      // the careers have just appeared: that is where the cursor belongs
      if (held && !box.waited && UI.top() === node) UI.focus(box.querySelector('.primary'));
    };
    offer(box); UI.show(node);
    if (FL.Cloud) FL.Cloud.look();
    Menus.settle();
  };

  /* Something has been learnt about where things are kept, or a career has
     arrived from elsewhere: draw again whatever says so. */
  var asked = {}, told = {};
  Menus.refresh = function () {
    var O = FL.Office, c = FL.Cloud;
    UI.stack.forEach(function (n) { if (n.live && n.repaint) n.repaint(); });
    if (c && O && O.w && c.word(O.slot) === 'clash' && !told[O.slot]) { told[O.slot] = true; UI.toast('The copy of this career kept online is a different one. Choose between them at the title screen.'); }
    Menus.settle();
  };
  /* Two copies of a career that disagree: ask, once, when nothing else is going on. */
  Menus.settle = function () {
    var c = FL.Cloud, top = UI.top(), q;
    if (!c || !FL.Office || !top || UI.stack.length !== 1 || !top.classList.contains('title')) return;
    q = c.clashes().filter(function (x) { return !asked[x.slot]; })[0];
    if (q) { asked[q.slot] = true; FL.Office.clash(q); }
  };
  if (FL.Host) FL.Host.onChange = function () { Menus.refresh(); };
  if (FL.Cloud) FL.Cloud.onChange = function () { Menus.refresh(); };

  /* A page that is published again is loaded afresh under whoever has it
     open (ui/host.js). where() is what to remember of what they were doing,
     and resume() puts them back, as near as can be. */
  Menus.where = function () {
    var O = FL.Office;
    if (O && O.w && O.slot) return { at: 'office', slot: O.slot, page: O.at };
    return FL.Practice && FL.app.scene instanceof FL.Practice ? { at: 'practice' } : {};
  };
  Menus.resume = function (was) {
    var O = FL.Office, top = UI.top();
    // only from an untouched title: anything else and the player has moved on
    if (!was || !top || UI.stack.length !== 1 || !top.classList.contains('title')) return;
    if (was.at === 'office' && O && FL.Saves.raw(was.slot)) { O.load(was.slot); if (O.w && O.node && O.pages[was.page] && was.page !== O.at) O.go(was.page); }
    else if (was.at === 'practice') { UI.show(null); FL.app.scene = new FL.Practice(FL.app); }
  };

  Menus.quick = function () {
    var o = FL.options, box = el('div'), had = { club: {}, opp: {} };
    function go(watch) {
      var home = FL.makeTeam(FL.CLUBS[o.club], 'squad'), away = FL.makeTeam(FL.CLUBS[o.opp], 'squad'), app = FL.app;
      home.tactics = FL.Tactics.create(home.formation); away.tactics = FL.Tactics.forStyle(FL.CLUBS[o.opp].style, away.formation);
      var start = function () { app.scene = new FL.Matchday(app, { home: home, away: away, you: 0, watch: watch, level: o.level, seed: String(Date.now()), title: 'Friendly', onEnd: Menus.title, onLeave: Menus.title, onAgain: start }); };
      start();
    }
    /* One side: its country on top, an arrow either side of the badge for the
       club before and the next one there, round and round and never the club
       the other side has. Pressing the club itself opens the whole list. */
    function card(key, who) {
      var c = FL.CLUBS[o[key]], s = FL.strength(c), other = key === 'club' ? 'opp' : 'club', line = function (t, v) { return el('span.line', el('span', t), UI.bar((v - 50) * 2.5), el('b', String(v))); };
      function free(land) { return clubsOf(land).filter(function (q) { return q.id !== o[other]; }); }
      function take(q) { o[key] = q.id; FL.keepOptions(); paint(); }
      // back in a country he has looked at before, the club he had there
      function country(land) { var l = free(land), was = had[key][land]; had[key][c.nation] = c.id; take(l.filter(function (q) { return q.id === was; })[0] || l[0]); }
      function arrow(n) { var l = free(c.nation), q = l[(l.indexOf(c) + n + l.length) % l.length]; return el('button.turn', { 'data-key': key + (n < 0 ? '-before' : '-after'), 'aria-label': (n < 0 ? 'The club before: ' : 'The next club: ') + q.name, title: q.name, onclick: function () { take(q); } }, n < 0 ? '\u2039' : '\u203a'); }
      return el('div.card', el('span.dim', who), UI.select(Object.keys(FL.LEAGUES).map(function (n) { return { v: n, t: n }; }), c.nation, country, key === 'club' ? 'Your country' : 'Their country'), arrow(-1),
        el('button.theclub', { 'data-key': key, 'aria-label': who + ': ' + c.name + ', rated ' + s.all + '. See every club', onclick: function () { Menus.pick(who, key, other, function () { had[key][c.nation] = c.id; paint(); }); } }, FL.crest(c, 56), el('strong', c.name), el('span.dim.where', PLACE[c.division] || FL.LEAGUES[c.nation]), stars(c), el('b.rated', String(s.all)), line('Attack', s.att), line('Midfield', s.mid), line('Defence', s.def)), arrow(1));
    }
    function paint() {
      var h = FL.CLUBS[o.club], v = FL.CLUBS[o.opp], f = FL.favour(h, v), kits = FL.pickKits(h, v), who = f > 0.5 ? h : v, sure = Math.max(f, 1 - f);
      UI.redraw(box, function () {
        UI.clear(box).append(el('div.duel', card('club', 'You'), card('opp', 'Opponent')),
          el('p.favour', f > 0.42 && f < 0.6 ? 'Too close to call.' : who.name + (sure > 0.75 ? ' are strong favourites.' : ' are favourites.')),
          el('div.share', { 'aria-hidden': 'true' }, el('i', { style: 'width:' + Math.round(f * 100) + '%;background:' + kits[0].shirt }), el('i', { style: 'flex:1;background:' + kits[1].shirt })),
          el('p.dim.ask', 'Difficulty'), el('div.three', { role: 'group', 'aria-label': 'Difficulty' }, FL.LEVELS.map(function (l) { return el('button' + (l.v === o.level ? '.on' : ''), { 'aria-pressed': String(l.v === o.level), onclick: function () { o.level = l.v; FL.keepOptions(); paint(); } }, l.t); })), el('p.dim.say', FL.LEVELS[o.level].say));
      });
    }
    // two clubs from the countries on show that could go either way, or as near to it as those countries can
    function surprise() {
      var l = [], q;
      clubsOf(FL.CLUBS[o.club].nation).forEach(function (a) { clubsOf(FL.CLUBS[o.opp].nation).forEach(function (b) { if (a !== b && (a.id !== o.club || b.id !== o.opp)) l.push({ a: a.id, b: b.id, d: Math.abs(FL.favour(a, b) - 0.5) }); }); });
      l.sort(function (x, y) { return x.d - y.d; });
      q = l[Math.floor(Math.random() * Math.max(6, l.filter(function (x) { return x.d <= 0.08; }).length))];
      o.club = q.a; o.opp = q.b; FL.keepOptions(); paint();
    }
    paint();
    UI.show(sheet('Quick match', box, [el('button.primary', { onclick: function () { go(false); } }, 'Play'), el('button', { onclick: surprise }, 'Surprise me'), el('button', { onclick: function () { go(true); } }, 'Watch'), back()], '.quickmatch'), true);
  };

  var PLACE = { '0': 'English First Division', '1': 'English Second Division', '2': 'English Third Division' };
  function stars(c) { return UI.stars((FL.strength(c).level - 50) / 5.8); }
  /* A country's clubs, division by division and the strongest first. */
  function clubsOf(land) { return FL.CLUBS.filter(function (c) { return c.nation === land; }).sort(function (a, b) { return a.division - b.division || FL.strength(b).all - FL.strength(a).all || a.id - b.id; }); }
  function row(c, more, note) { return el('button.clubrow', more, FL.crest(c, 30), el('span.name', c.name, note ? el('small.dim', note) : null), stars(c), el('b', String(FL.strength(c).all))); }
  /* Every club with how good it is, the strongest first. Pressing one takes
     it; the one the other side has cannot be taken. */
  Menus.pick = function (title, key, other, done) {
    var o = FL.options, list = el('div.clublist', [0, 1, 2].concat(Object.keys(FL.LEAGUES).filter(function (n) { return n !== FL.HOME; })).map(function (d) {
      return [el('h3', PLACE[d] || FL.LEAGUES[d]), clubsOf(PLACE[d] ? FL.HOME : d).filter(function (c) { return !PLACE[d] || c.division === d; }).map(function (c) {
        var on = c.id === o[key], no = !!other && c.id === o[other];
        return row(c, { disabled: no, 'data-first': on, 'aria-pressed': String(on), onclick: function () { o[key] = c.id; FL.keepOptions(); UI.close(); done(); } }, no ? (other === 'opp' ? 'Your opponent' : 'Your club') : '');
      })];
    })), node = sheet(title === 'You' ? 'Your club' : title, list, [back()]);
    node.classList.add('over'); UI.show(node, true);
    var on = list.querySelector('[aria-pressed=true]'); if (on && on.scrollIntoView) on.scrollIntoView({ block: 'center' });
  };

  Menus.practice = function () {
    var box = el('div');
    function paint() { UI.redraw(box, function () { UI.clear(box).append(row(FL.CLUBS[FL.options.club], { 'data-key': 'club', onclick: function () { Menus.pick('You', 'club', null, paint); } }, 'Your club. Press to change')); }); }
    paint();
    UI.show(sheet('Practice', [el('p.dim', 'Attack after attack, as many as you like. A good place to learn the controls.'), box, el('div.options', opt('drill', 'Kind of attack', FL.DRILLS.map(function (d) { return { v: d[0], t: d[1] }; })), opt('level', 'Difficulty', FL.LEVELS))],
      [el('button.primary', { onclick: function () { UI.show(null); FL.app.scene = new FL.Practice(FL.app); } }, 'Start'), back()]), true);
  };

  /* ---------- Controls ---------- */

  var CONTROLS = [
    ['With the ball', [
      ['Run: he keeps going by himself', 'Flick'], ['Knock it ahead and chase', 'Same flick again'], ['Slip past the man with arrows over him: the closer, the better', 'Flick across him'], ['Stop', 'Tap'], ['Shoot straight away', 'Tap twice'],
      ['Pass or shoot: aim, then let go', 'Hold and pull back'], ['Hit it harder, or further', 'Pull further'], ['Lift a short ball, or keep a long one down', '\u201cLift it\u201d']]],
    ['As the ball comes to him', [
      ['Run on with it', 'Flick'], ['Sprint on with it', 'Same flick twice'], ['Hit it first time', 'Hold and pull back'], ['Shoot first time', 'Tap twice'], ['Go up for a high one and head it that way', 'Flick'], ['Bicycle kick, at a high one near goal', '\u201cBicycle kick\u201d'], ['Do nothing, and he kills it and waits', '']]],
    ['Without it', [['Your men chase by themselves', ''], ['Slide in, that way', 'Drag'], ['Tackle: he goes to the ball first if he has to', 'Tap'], ['Slide in for the ball', '\u201cSlide\u201d'], ['Their penalty: which way your keeper dives', 'Tap an arrow']]],
    ['Between attacks', [['Change the team', 'Team'], ['Jump to your next attack', 'Next attack'], ['See it from nearer, or further off', 'Zoom in'], ['Stop the match', 'Pause']]]
  ];
  Menus.controls = function () {
    var box = el('div.controls', el('p.dim', 'A flick is a press, a short slide and a quick let-go. It can be anywhere on the screen: nothing has to be touched.'), CONTROLS.map(function (g) {
      return [el('h3', g[0]), el('dl', g[1].map(function (r) { return [el('dt', r[0]), el('dd', r[1] ? el('kbd', r[1]) : '')]; }))];
    }), el('p.dim', 'A flag over one of your men means he is offside: play it to him and the attack is over. Anybody without one is fair game.'), el('p.dim', 'With a mouse, the button is your finger. The right button does what \u201cLift it\u201d, \u201cBicycle kick\u201d and \u201cSlide\u201d do.'));
    if (FL.options.aim === 'push') box.append(el('p.dim', 'You have aiming set to push forward, so push where these say pull back.'));
    UI.show(el('div.overlay.over', el('section.sheet', { 'aria-label': 'Controls' }, el('h2', 'Controls'), box, el('div.actions', back()))), true);
  };

  Menus.options = function () {
    var onoff = [{ v: true, t: 'On' }, { v: false, t: 'Off' }];
    UI.show(el('div.overlay.over', el('section.sheet', { 'aria-label': 'Options' }, el('h2', 'Options'), el('div.options',
      FL.Sound ? opt('sound', 'Sound', [0, 20, 40, 60, 80, 100].map(function (n) { return { v: n, t: n ? n + '%' : 'Off' }; })) : null,
      opt('aim', 'Aiming', [{ v: 'pull', t: 'Pull back', say: 'Draw back from where the ball should go, like a catapult.' }, { v: 'push', t: 'Push forward', say: 'Move towards where the ball should go.' }]),
      opt('offside', 'Offside', [{ v: true, t: 'On', say: 'A flag goes up over your men who are too far forward. From the next attack.' }, { v: false, t: 'Off', say: 'Your men can wait behind their defence. From the next attack.' }]),
      opt('replays', 'Show goals again', onoff), opt('tips', 'Tips in practice', onoff), opt('pace', 'Speed between attacks', [{ v: 0.7, t: 'Slow' }, { v: 1, t: 'Normal' }, { v: 1.6, t: 'Fast' }]),
      opt('assistant', 'Changes in a match', [{ v: false, t: 'Mine', say: 'You decide who comes on.' }, { v: true, t: 'Assistant', say: 'He swaps tired men and chases the game. From the next match.' }])), el('div.actions', back()))), true);
  };

  /* ---------- Practice ---------- */

  FL.Practice = function (app) {
    var o = FL.options, self = this, opp = (o.club + 5) % 32, kits = FL.pickKits(FL.CLUBS[o.club], FL.CLUBS[opp]);
    this.app = app; this.n = 0; this.scored = 0; this.paused = false; this.seed = Date.now();
    this.you = FL.makeTeam(FL.CLUBS[o.club], 'squad'); this.opp = FL.makeTeam(FL.CLUBS[opp], 'squad'); this.you.kit = kits[0]; this.opp.kit = kits[1];
    this.ground = new FL.Stadium(kits[0], kits[1]);
    FL.Hud.reset(); FL.Hud.board = null;
    this.bar = el('div.matchbar.low.solo', { role: 'toolbar', 'aria-label': 'Practice' }, el('span.tally'), el('button', { onclick: function () { self.start(true); } }, 'Same again'), el('button', { onclick: function () { self.start(); } }, 'Next'), el('button.pause', { onclick: function () { self.pause(true); } }, 'Pause', el('kbd', 'Esc')));
    document.body.append(this.bar); FL.Hud.side = this.bar;
    this.start();
  };
  var P = FL.Practice.prototype;
  P.start = function (same) {
    var o = FL.options, kinds = ['build', 'build', 'wing', 'wing', 'counter', 'edge', 'through', 'corner', 'freekick'], self = this, save = o.drill === 'save';
    if (!same) { this.seed++; this.kind = save ? 'penalty' : o.drill === 'any' ? kinds[Math.floor(Math.random() * kinds.length)] : o.drill; }
    this.attack = new FL.Attack(this.app, { seed: this.seed, teams: save ? [this.opp, this.you] : [this.you, this.opp], level: o.level, type: this.kind, by: -1, human: !save, learn: true, ground: this.ground, replay: o.replays, offside: o.offside, onOver: function (q) { self.n++; if (q.goal !== save) self.scored++; self.tally(); } });
    this.tally(); this.app.canvas.focus();
  };
  P.tally = function () { this.bar.querySelector('.tally').textContent = this.n ? (FL.options.drill === 'save' ? 'Kept out ' : 'Scored ') + this.scored + ' of ' + this.n : 'Practice'; };
  P.frame = function (dt) {
    if (this.paused) { this.app.renderer.draw(this.attack.state === 'replay' ? this.attack.m2 : this.attack.m, 1, 0, true, { replay: true }); return; }
    if (this.attack.frame(dt)) this.start();
  };
  P.pause = function (on) {
    var self = this, go = function () { UI.show(null); self.paused = false; self.bar.hidden = false; self.attack.resume(); };
    if (!on) { if (this.paused) go(); return; }
    if (this.paused) return;
    this.paused = true; this.app.input.enabled = false; this.app.input.release(); this.bar.hidden = true;
    UI.show(el('div.overlay', el('section.sheet.narrow', { 'aria-label': 'Paused' }, el('h2', 'Paused'), el('div.actions.column', el('button.primary', { onclick: go, 'data-back': true }, 'Carry on'), el('button', { onclick: Menus.controls }, 'Controls'), el('button', { onclick: Menus.options }, 'Options'), el('button', { onclick: function () { self.bar.remove(); FL.Hud.reset(); FL.Hud.side = null; Menus.title(); } }, 'Leave practice')))));
  };
})(typeof window !== 'undefined' ? window : globalThis);
