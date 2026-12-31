/* A match told in words, minute by minute, with no pitch and no page.

   The same code runs every match in the world. For a match you play yourself
   it stops at each of your side's chances and waits to hear what happened on
   the pitch; otherwise it rolls the dice.

     var s = new FL.Story({ seed, home, away });
     s.run();                      // straight through to the end
     while ((it = s.next())) ...   // or one thing at a time
     s.settle(result);             // after a chance has been played

   A side is { name, short, players (eleven), bench, tactics, ... } and each
   player { id, last, pos, attrs, num, cond, morale, form }. */
(function (root) {
  'use strict';
  var FL = root.FL = root.FL || {};
  var clamp = FL.clamp, exp = Math.exp;

  var CHANCES = 5.95;           // attacks worth the name, a side a match, between equals
  /* A match on screen has twice as much going on: about twelve for you to play
     and as many for them. Yours are as likely to go in as they ever were, so
     you score about twice as often as you would if it were only worked out.
     Theirs have to keep up, and very nearly do (THEIRS). With nobody playing
     there is nothing to keep up with, and each is half as likely instead. */
  var SHOWN = 11.2, MORE = 2, THEIRS = 0.92;
  /* You play your own attacks, but not everything they do is worth stopping the
     clock for. Their goals always are. This is how often the rest are, by how
     they end; watched is for a match where you play none of it. */
  var TELL = { saved: 0.38, wide: 0.22, block: 0.22, post: 1, lost: 0.05 }, WATCHED = { saved: 0.8, wide: 0.6, block: 0.6, post: 1, lost: 0.3 };
  /* How often each kind comes up and how often it is scored, between equals. */
  var KINDS = {
    build: { share: 0.29, p: 0.17 }, wing: { share: 0.22, p: 0.17 }, counter: { share: 0.12, p: 0.21 }, edge: { share: 0.15, p: 0.17 },
    through: { share: 0.07, p: 0.38 }, corner: { share: 0.08, p: 0.17 }, freekick: { share: 0.05, p: 0.11 }, penalty: { share: 0.02, p: 0.77 }
  };
  /* You asked for a way of playing, so that is what you should get to play: in
     a match you watch, how a side is told to play leans on the kinds of attack
     it has far more than the dice alone would. How many times as many: */
  var LEAN = {
    wide: { wing: 1.7, build: 0.8, edge: 0.6, through: 0.8 }, narrow: { wing: 0.45, edge: 1.5, through: 1.3 },
    patient: { build: 1.7, edge: 1.3, counter: 0.35, through: 0.9 }, quick: { build: 0.55, counter: 1.9, through: 1.6 },
    counter: { counter: 1.5, build: 0.6, edge: 0.8 }, high: { counter: 1.8 }, bold: { corner: 1.3, edge: 1.2, wing: 1.1, counter: 0.7 }, shy: { counter: 1.6, build: 0.8, edge: 0.7 }
  };
  // which of them go for a side
  function ways(t) {
    return [t.width > 0 ? 'wide' : t.width < 0 ? 'narrow' : '', t.tempo > 0 ? 'quick' : t.tempo < 0 ? 'patient' : '', t.counter ? 'counter' : '', t.press > 0 ? 'high' : '', t.mentality > 0 ? 'bold' : t.mentality < 0 ? 'shy' : ''].filter(Boolean);
  }
  /* And what is said about it, on top of the usual lines. */
  var STYLED = {
    build: {
      patient: ['{A} pass it side to side until {p} sees a gap', 'No hurry from {A}. They are all up, and {p} has it'], quick: ['{A} go forward at once, through {p}', 'No waiting about. {p} runs at them'],
      wide: ['{A} stretch them right across, and {p} has room'], narrow: ['{A} go up through the middle with {p}'], bold: ['{A} pour forward. {p} has help all around'], shy: ['{A} keep their men at home. {p} has little help'], counter: ['{A} let them come, and now {p} has grass in front']
    },
    wing: { wide: ['{A} go wide again, to {p}', '{p} is waiting on the touchline, and gets it'], quick: ['Straight out to {p}, and off down the side'], bold: ['Everybody is up for this one. {p} has it out wide'] },
    counter: { high: ['{A} win it high up! {p} is nearly there already', 'The pressing pays off. {p} takes it off them'], counter: ['{A} sat deep for this. {p} breaks', 'Just what {A} were waiting for. {p} is away'], quick: ['One pass, and {p} is running at them'], shy: ['{A} have soaked it up, and {p} breaks'] },
    edge: { patient: ['{A} pass it until it opens up for {p}'], narrow: ['{A} work it through the middle to {p}'], bold: ['{A} have them penned in, and it comes to {p}'] },
    through: { quick: ['One early ball, and {p} is through!'], narrow: ['Right through the middle, and {p} is in!'] }
  };
  var STARTS = { build: ['CM', 'WM', 'FB'], wing: ['WM', 'FB'], counter: ['CM', 'WM', 'ST'], edge: ['CM', 'ST', 'WM'], through: ['ST', 'WM'] };

  // what each position adds to attack, midfield and defence
  function weights(slot, role) {
    var pos = slot[0], d = slot[1], w;
    if (pos === 'ST') w = [1, 0.10, 0];
    else if (pos === 'WM') w = d > 0.8 ? [0.95, 0.30, 0.05] : [0.70, 0.50, 0.14];
    else if (pos === 'CM') w = d > 0.62 ? [0.80, 0.75, 0.10] : d < 0.38 ? [0.18, 0.90, 0.60] : [0.36, 1.0, 0.34];
    else if (pos === 'FB') w = [0.14, 0.22, 0.78];
    else if (pos === 'CB') w = [0.02, 0.05, 1];
    else return [0, 0, 0];
    return role ? [Math.max(0, w[0] + (role.att || 0)), Math.max(0, w[1] + (role.mid || 0)), Math.max(0, w[2] + (role.def || 0))] : w;
  }
  var TOLD = FL.Traits.TOLD;
  var STD = [4.35, 3.75, 4.55];      // the same added up for a plain 4-4-2

  function Man(def, slot) {
    return { def: def, slot: slot, cond: def.cond === undefined ? 100 : def.cond, mins: 0, goals: 0, assists: 0, shots: 0, saves: 0, tackles: 0, yellow: 0, red: false, hurt: null, rating: 6, came: slot >= 0 ? 0 : -1, went: -1 };
  }

  function Side(def, home) {
    var t = def.tactics || FL.Tactics.create(def.formation);
    return {
      def: def, home: home, tac: t, slots: FL.FORMATIONS[t.formation || def.formation], men: def.players.map(function (p, i) { return new Man(p, i); }), bench: (def.bench || []).map(function (p) { return new Man(p, -1); }), gone: [],
      subs: 0, unit: null, due: 0, stats: { chances: 0, shots: 0, onTarget: 0, corners: 0, fouls: 0, yellows: 0, reds: 0, saves: 0, poss: 0 }
    };
  }

  /* opts: seed, home, away, neutral, knockout (extra time and penalties),
     lead ([goals, goals] carried in from a first leg), play (0, 1 or -1:
     whose chances are played by hand; penalties are played at both ends),
     me (0 or 1: whose bookings and changes are news to whoever is reading),
     manual ([bool, bool]: a person makes
     that side's changes), quiet (no words, for speed) */
  function Story(o) {
    this.rng = new FL.Rng(o.seed); this.o = o; this.quiet = !!o.quiet;
    this.sides = [Side(o.home, !o.neutral), Side(o.away, false)];
    this.score = [0, 0]; this.pens = null; this.goals = []; this.cards = []; this.injuries = [];
    this.half = 1; this.min = 0; this.extra = 0; this.added = this.rng.int(1, 3); this.zone = 0; this.ball = this.rng.int(0, 1);
    this.queue = []; this.wait = null; this.done = false; this.said = {}; this.hush = false; this.work = o.quiet ? 1 : 1 / MORE; this.each = o.play >= 0 ? this.work : 1; this.me = o.me !== undefined ? o.me : o.play >= 0 ? o.play : -1;
    // how long each side has been waiting for an attack, in attacks (see minute)
    this.sides[0].due = this.rng.range(0, 1.4); this.sides[1].due = this.rng.range(0, 1.4);
    this.say('kickoff', this.ball, {});
  }
  FL.Story = Story;
  var S = Story.prototype;

  /* ---------- How good is each side right now? ---------- */

  function has(man, k) { return !!man && FL.Traits.has(man.def, k); }
  function worth(man, slot) { return FL.Lineup.worth(man.def, man.cond, slot); }

  S.rate = function (t) {
    var s = this.sides[t], sum = [0, 0, 0], tot = [0, 0, 0], gk = 40, wide = 0, wn = 0, mid = 0, mn = 0, push = 0;
    for (var i = 0; i < 11; i++) {
      var man = s.men[i], slot = s.slots[i], duty = FL.Tactics.role(slot[0], s.tac.roles && s.tac.roles[i]), w = weights(slot, duty), v = man ? worth(man, slot) : 0;
      if (!i) { gk = man ? v : 25; continue; }
      if (!man) continue;
      push += (duty.go || 0) / 10;
      for (var k = 0; k < 3; k++) { sum[k] += v * w[k]; tot[k] += w[k]; }
      if (has(man, 'thief')) sum[1] += TOLD.thief.men * STD[1];
      if (slot[0] === 'WM' || slot[0] === 'FB') { wide += v; wn++; } else if (slot[0] === 'CM') { mid += v; mn++; }
    }
    var out = { gk: gk, push: push, wide: wn ? wide / wn : 50, middle: mn ? mid / mn : 50 };
    ['att', 'mid', 'def'].forEach(function (n, k) { out[n] = (tot[k] ? sum[k] / tot[k] : 30) + (tot[k] - STD[k]) * 3.2; });
    out.mid += 1.3 * s.tac.press;
    s.unit = out;
    return out;
  };

  S.ready = function () { for (var t = 0; t < 2; t++) if (!this.sides[t].unit) this.rate(t); };

  /* Chances a match and how good they are, for side t against the other. */
  S.odds = function (t) {
    var a = this.sides[t], b = this.sides[1 - t], u = a.unit || this.rate(t), v = b.unit || this.rate(1 - t), A = a.tac, B = b.tac;
    var bold = 0.15 * A.mentality + 0.145 * B.mentality + (B.mentality > 0 ? 0.03 * B.mentality : 0);
    var lam = (this.quiet ? CHANCES : SHOWN) * exp(0.0135 * (u.mid - v.mid) + 0.0155 * (u.att - v.def) + bold) * (1 + 0.06 * (A.tempo + B.tempo)) * (a.home ? 1.075 : b.home ? 0.935 : 1);
    lam *= 1 + A.width * clamp((u.wide - u.middle) * 0.006, -0.06, 0.06);
    if (A.counter) lam *= 0.93 + 0.05 * Math.max(0, B.mentality) + 0.03 * Math.max(0, B.press);
    // men sent forward leave room behind them, so it opens up at both ends
    var fin = exp(0.0125 * (u.att - 0.35 * v.def - 0.65 * v.gk) + 0.07 * (u.push + v.push)) * (1 - 0.035 * A.tempo) * (1 + 0.03 * B.press) * (a.home ? 1.03 : 1);
    return { lam: lam, fin: fin };
  };

  /* ---------- Words ---------- */

  /* Lines are picked so that the same one does not come round twice in a row.
     A our side, B the other, p q men, k their keeper. */
  var LINES = {
    kickoff: ['{A} get us under way', 'We are off. {A} have the ball'],
    second: ['{A} start the second half', 'Back under way'],
    own: ['{A} start again from the back', '{p} looks up from deep', '{A} play their way out', '{p} brings it out of defence', '{A} pass it along the back line', '{p} has time, and steps forward'],
    mid: ['{p} wins it in the middle', '{A} knock it about in midfield', 'Loose ball, and {p} gets there first', '{p} slows it down', '{A} are looking for a gap', '{p} switches it across', 'Scrappy spell. {A} come out with the ball', '{p} drives forward'],
    opp: ['{A} push up into their half', '{p} has room out wide', '{A} are camped around the box', '{p} asks for it again', '{A} keep them pinned back', '{p} tries to slip one through', 'Good pressure from {A}', '{p} turns and looks for a runner'],
    turn: ['{p} steps in and takes it off {q}', '{q} gives it away to {p}', '{p} reads it and cuts it out', '{A} win it back', 'Heavy touch from {q}, and {p} is away with it'],
    build: ['{p} has it, with men ahead', '{A} come forward through {p}', '{p} looks up. There are runners', '{p} is free in their half', '{p} turns, and the pitch opens up', 'Patient from {A}. {p} sees a gap'],
    wing: ['{p} gets free down the side', '{p} has space on the flank', '{A} work it wide to {p}', '{p} is one on one out wide', 'Switched to {p}, with grass in front of him', '{p} has the full back on his heels'],
    counter: ['{A} break! {p} leads it', '{p} is away, and {A} have numbers', 'Quick break, and {p} has the ball', '{p} picks it off, with men to run at', 'Now {A} can run at them. {p} has it'],
    edge: ['{p} picks it up outside the box', '{p} has a sight of goal', 'It falls to {p}, in space outside the box', '{p} finds a yard at the edge of the box', 'Laid back to {p}, twenty-five metres out', '{p} is in the hole, facing goal'],
    through: ['{p} is in behind!', '{p} beats the last line!', 'They have let {p} through!', '{p} times the run. Clear of the last man!', 'Nobody has gone with {p}!'],
    corner: ['Corner to {A}', '{A} win a corner', 'Behind for a corner. {p} will take it'], freekick: ['Free kick to {A}, in range', '{p} stands over a free kick, in range', 'Brought down! {p} fancies this one'], penalty: ['Penalty to {A}!'],
    goal: ['GOAL! {p} finds the corner', 'GOAL! {p} makes no mistake', 'GOAL! {p} scores for {A}', 'GOAL! {p} sweeps it in', 'GOAL! Too good for {k}, and {p} wheels away', 'GOAL! {p} slots it past {k}', 'GOAL! {k} gets a hand to it. {p} scores', 'GOAL! {p} drives it low into the net'],
    goalFed: ['GOAL! {p} finishes it off from {m}', 'GOAL! Lovely ball from {m}, and {p} scores', 'GOAL! {m} picks out {p}, who buries it', 'GOAL! {m} lays it on a plate for {p}', 'GOAL! {p} finishes it. {m} made that'],
    goalHead: ['GOAL! {p} rises and heads it in', 'GOAL! {p} gets above everyone from the corner'],
    goalPen: ['GOAL! {p} sends {k} the wrong way', 'GOAL! {p} hammers in the penalty'],
    goalFk: ['GOAL! {p} bends it over the wall and in'],
    saved: ['{k} saves from {p}', '{p} hits it well, but {k} is behind it', 'Good stop by {k}', '{k} tips it away from {p}', '{k} gets down to it. Unlucky, {p}', 'Straight at {k} from {p}'],
    wide: ['{p} drags it wide', '{p} puts it over the bar', 'Just past the post from {p}', '{p} snatches at it. Wide', '{p} leans back and it sails over', 'Always going wide from {p}'],
    block: ['{q} gets everything in front of it', 'Blocked by {q}', '{p} shoots, {q} gets a leg to it', '{q} throws himself in the way of it', 'Charged down by {q}'],
    post: ['Off the post! So close from {p}', '{p} smacks the bar!'],
    lost: ['{q} snuffs it out', 'The cross is cleared by {q}', 'The move breaks down', '{q} gets back to stop {p}', '{k} comes out and claims it', '{p} runs into {q}', 'Too long, and {k} has it'],
    offside: ['The flag is up. {p} is offside', '{p} goes too early, and up goes the flag', 'Offside against {p}'],
    savePen: ['{k} saves the penalty!'], widePen: ['{p} misses the penalty!'],
    yellow: ['{p} is booked', 'Late from {p}. Yellow card', '{p} pulls {q} back and goes in the book'],
    second2: ['Second yellow for {p}, and {A} are down to {n}'], red: ['Red card! {p} is off, and {A} have {n} men'],
    hurt: ['{p} is down and cannot carry on'], gloves: ['{p} has to go in goal'], sub: ['{A} bring on {p} for {q}'], half: ['Half time'], full: ['Full time'],
    extra: ['Level after ninety. Extra time'], pens: ['Still level. It goes to penalties'],
    soGoal: ['{p} scores'], soMiss: ['{p} misses!'], soSave: ['{k} saves from {p}!']
  };
  FL.StoryLines = LINES;

  function last(m) { return m && m.def ? m.def.last : ''; }

  S.say = function (key, t, w, more, how) {
    if (this.quiet || this.hush) return;
    // how they were told to play comes first, and a few of the usual lines
    var own = how && STYLED[key] ? how.reduce(function (a, h) { return a.concat(STYLED[key][h] || []); }, []) : [];
    var l = own.length ? own.concat(LINES[key].slice(0, 2)) : LINES[key], n = this.rng.int(0, l.length - 1), self = this;
    if (l.length > 1 && this.said[key] === n) n = (n + 1) % l.length;
    this.said[key] = n;
    var A = this.sides[t], B = this.sides[1 - t];
    var text = l[n].replace(/\{(\w)\}/g, function (all, c) { return c === 'A' ? A.def.name : c === 'B' ? B.def.name : c === 'k' ? last(B.men[0]) || 'the keeper' : c === 'n' ? w.n : last(w[c]) || (c === 'q' ? 'a defender' : c === 'm' ? 'a team-mate' : A.def.name); });
    this.queue.push(Object.assign({ type: 'text', key: key, team: t, text: text, clock: self.clock(), min: self.min, zone: self.zone, ball: self.ball, man: w.p ? w.p.slot : -1 }, more));
  };

  /* 45+2 and so on. */
  S.clock = function () { var cap = [0, 45, 90, 105, 120][this.half]; return this.min > cap ? cap + '+' + (this.min - cap) : String(this.min); };

  /* ---------- One minute ---------- */

  S.pick = function (t, fn) {
    var men = this.sides[t].men, sum = 0, w = [], i;
    for (i = 0; i < 11; i++) { w[i] = men[i] ? Math.max(0, fn(men[i], this.sides[t].slots[i])) : 0; sum += w[i]; }
    if (sum <= 0) return men[1] || men[0];
    var x = this.rng.next() * sum;
    for (i = 0; i < 11; i++) if ((x -= w[i]) < 0) return men[i];
    return men[10];
  };
  function upfront(man, slot) { return slot[0] === 'GK' ? 0 : 0.3 + slot[1]; }
  function atBack(man, slot) { return slot[0] === 'GK' ? 0 : 1.2 - slot[1]; }

  S.minute = function () {
    var r = this.rng, end = [0, 45, 90, 105, 120][this.half] + this.added, t, s, i, m;
    if (this.min >= end) { this.whistle(); return; }
    this.min++;
    for (t = 0; t < 2; t++) {
      s = this.sides[t]; s.stats.poss += this.ball === t ? 1 : 0;
      var hard = 0.27 * (1 + 0.26 * s.tac.press + 0.09 * s.tac.tempo + 0.03 * Math.abs(s.tac.mentality));
      for (i = 0; i < 11; i++) if ((m = s.men[i])) { m.mins++; m.cond = Math.max(20, m.cond - hard * (i ? 1.42 - 0.0085 * m.def.attrs.stamina : 0.35) * (has(m, 'engine') ? TOLD.engine : 1)); }
      if (this.min % 6 === 0) this.rate(t);
      if (!this.o.manual || !this.o.manual[t]) this.manage(t);
    }
    this.ready();

    // midfield decides who has the ball
    var bias = (this.sides[0].unit.mid - this.sides[1].unit.mid) * 0.011, had = this.ball;
    if (r.chance(0.36)) this.ball = r.chance(clamp(0.5 + bias, 0.15, 0.85)) ? 0 : 1;
    this.zone = had === this.ball ? clamp(this.zone + (r.chance(0.55) ? 1 : -1), -1, 1) : clamp(-this.zone, -1, 1);

    if (r.chance(0.2)) this.sides[r.chance(clamp(0.5 - bias, 0.2, 0.8)) ? 0 : 1].stats.fouls++;
    if (r.chance(0.031)) this.trouble(r.chance(clamp(0.5 - bias, 0.2, 0.8)) ? 0 : 1);
    if (r.chance(0.0021)) this.injure(r.int(0, 1));
    this.ready();

    // is there an attack this minute, and whose? The longer a side has gone
    // without one the likelier it gets, so that they come at a steady rate
    // rather than in bunches. On average it still works out at odds().lam
    var first = r.int(0, 1), left = this.half > 2 ? 0.85 : 1, od = [this.odds(0), this.odds(1)], q;
    for (t = 0; t < 2; t++) this.sides[t].due += od[t].lam * left / 92;
    for (i = 0; i < 2; i++) {
      t = i ? 1 - first : first; q = od[t].lam * left / 92;
      if (r.chance(q * (0.3 + this.sides[t].due))) { this.sides[t].due = 0; this.attack(t, od[t].fin); return; }
    }
  };

  S.whistle = function () {
    var r = this.rng, lead = this.o.lead || [0, 0], level = this.score[0] + lead[0] === this.score[1] + lead[1], i, t;
    var go = function (self, half, start, add, key) { self.half = half; self.min = start; self.added = add; self.ball = r.int(0, 1); self.zone = 0; if (key) self.say(key, self.ball, {}); };
    if (this.half === 1) {
      this.queue.push({ type: 'half', clock: '45', text: 'Half time' });
      for (t = 0; t < 2; t++) { for (i = 0; i < 11; i++) if (this.sides[t].men[i]) this.sides[t].men[i].cond = Math.min(100, this.sides[t].men[i].cond + 5); this.sides[t].unit = null; }
      go(this, 2, 45, r.int(2, 5), 'second');
    } else if (this.half === 2 && this.o.knockout && level) { this.say('extra', 0, {}); go(this, 3, 90, 1); }
    else if (this.half === 3) go(this, 4, 105, 1);
    else if (this.half === 4 && level) { this.say('pens', 0, {}); this.half = 5; this.pens = [0, 0]; this.kicks = [[], []]; this.ball = r.int(0, 1); this.shootout(); }
    else if (this.half < 5) this.finish();
  };

  /* ---------- Attacks ---------- */

  S.attack = function (t, fin) {
    var s = this.sides[t], r = this.rng, mix = {}, sum = 0, k, w = s.tac.width, kind = 'build', far = this.sides[1 - t].tac;
    for (k in KINDS) mix[k] = KINDS[k].share;
    mix.wing *= 1 + 0.5 * w; mix.corner *= 1 + 0.25 * w; mix.build *= 1 - 0.18 * w; mix.edge *= 1 - 0.18 * w; mix.through *= (1 - 0.12 * w) * (1 + 0.4 * far.press + 0.2 * Math.max(0, far.mentality));
    if (s.tac.counter) { mix.counter *= 2.6; mix.build *= 0.7; }
    mix.counter *= 1 + 0.35 * Math.max(0, far.mentality);
    var worth = function () { var n = 0, v = 0, q; for (q in mix) if (q !== 'penalty') { n += mix[q]; v += mix[q] * KINDS[q].p; } return v / n; }, was = worth();
    if (!this.quiet) {
      mix.penalty /= MORE;      // no more of these than there ever were
      ways(s.tac).forEach(function (w) { for (var q in LEAN[w]) mix[q] *= LEAN[w][q]; });
      fin *= was / worth();     // another sort of attack, not a better one
    }
    for (k in mix) sum += mix[k];
    var x = r.next() * sum;
    for (k in mix) if ((x -= mix[k]) < 0) { kind = k; break; }
    this.ball = t; this.zone = 1;
    var p = KINDS[kind].p * (kind === 'penalty' ? 1 : fin);
    if (!this.quiet && kind !== 'penalty') p *= this.o.play >= 0 ? THEIRS : 1 / MORE;
    this.offer(t, kind, clamp(p, 0.03, 0.9));
  };

  /* Put a chance on the table. By hand, it waits; otherwise it is settled. */
  S.offer = function (t, kind, p, shoot) {
    var r = this.rng, want = STARTS[kind], tk = this.sides[t].tac.takers || {}, named = this.sides[t].men[tk[kind]], by, had = shoot ? this.kicks[t].slice(this.kicks[t].length - this.kicks[t].length % 11) : [];
    // in a shoot-out nobody goes twice until everybody has been
    if (named && had.indexOf(named.slot) < 0) by = named;
    else if (kind === 'penalty') by = this.best(t, function (d) { return d.attrs.shooting + (FL.Traits.has(d, 'ice') ? TOLD.dead.pick : 0); }, had);
    else if (kind === 'corner') by = this.best(t, function (d) { return d.attrs.passing + (FL.Traits.has(d, 'dead') ? TOLD.dead.pick : 0); });
    else if (kind === 'freekick') by = this.best(t, function (d) { return d.attrs.shooting + d.attrs.passing + (FL.Traits.has(d, 'dead') ? 2 * TOLD.dead.pick : 0); });
    else by = this.pick(t, function (m, slot) { var i = want.indexOf(slot[0]); return i < 0 ? 0 : 1 / (1 + i); });
    var ch = { team: t, kind: kind, p: p, by: by, seed: r.int(1, 1e9), shootout: !!shoot };
    if (!shoot) { this.sides[t].stats.chances++; if (kind === 'corner') this.sides[t].stats.corners++; }
    var play = this.o.play === t || (kind === 'penalty' && this.o.play >= 0), q = play ? null : this.roll(ch);
    this.wait = ch;
    // most of what comes to nothing at their end goes by without a word
    if (q && !shoot && !this.quiet && !q.goal) this.hush = !r.chance((this.o.play >= 0 ? TELL : WATCHED)[q.why]);
    if (!shoot) { if (q) this.lead(t, kind); this.say(kind, t, { p: by }, { chance: kind }, ways(this.sides[t].tac)); }
    if (play) this.queue.push({ type: 'chance', team: t, chance: ch, clock: this.clock(), min: this.min });
    else { this.settle(q); this.hush = false; }
  };

  /* How it began, for an attack that is only told. */
  S.lead = function (t, kind) {
    if (this.quiet || this.hush) return;
    var r = this.rng, key = kind === 'counter' ? 'turn' : kind === 'build' ? (r.chance(0.5) ? 'own' : 'mid') : kind === 'wing' || kind === 'through' ? (r.chance(0.5) ? 'mid' : 'opp') : 'opp';
    this.zone = key === 'opp' ? 1 : key === 'mid' ? 0 : -1;
    this.say(key, t, { p: this.pick(t, key === 'opp' || key === 'mid' ? upfront : atBack), q: this.pick(1 - t, upfront) });
    this.zone = 1;
  };

  /* Is a booking or a change on side t worth a line? */
  S.news = function (t) { return this.me < 0 || t === this.me; };

  S.best = function (t, score, used) {
    var men = this.sides[t].men, b = null, bs = -1;
    for (var i = 1; i < 11; i++) if (men[i] && !(used && used.indexOf(i) >= 0)) { var v = score(men[i].def); if (v > bs) { bs = v; b = men[i]; } }
    return b || men[0] || men[1];
  };

  /* What would have happened, decided by dice. */
  S.roll = function (ch) {
    this.ready();
    var r = this.rng, t = ch.team, kind = ch.kind, air = kind === 'corner', shooter = ch.by, maker = null;
    if (kind !== 'penalty' && kind !== 'freekick') {
      shooter = this.pick(t, function (m, slot) {
        var a = m.def.attrs, f = slot[0] === 'GK' ? 0 : air ? { CB: 0.9, ST: 0.85, CM: 0.4, WM: 0.25, FB: 0.25 }[slot[0]] * Math.pow(a.heading / 70, 3) * (has(m, 'head') ? TOLD.head.up : 1) : (0.06 + { ST: 0.80, WM: 0.54, CM: slot[1] > 0.6 ? 0.62 : 0.32, FB: 0.06, CB: 0.02 }[slot[0]]) * Math.pow(a.shooting / 70, 1.8);
        return m === ch.by && kind === 'edge' ? f * 2 : f;
      });
      if (r.chance(0.74)) maker = ch.by !== shooter && r.chance(0.65) ? ch.by : this.pick(t, function (m, slot) { return m === shooter || slot[0] === 'GK' ? 0 : (0.2 + slot[1]) * Math.pow(m.def.attrs.passing / 70, 2); });
    }
    // a better finisher than his team-mates is worth having on the end of it
    var edge = kind === 'penalty' ? (shooter.def.attrs.shooting - 65) * 0.004 : air ? 0 : (shooter.def.attrs.shooting - this.sides[t].unit.att) * 0.0016;
    var goal = r.chance(clamp((ch.p + edge) * this.known(ch, shooter, maker), 0.02, 0.93)), x = r.next(), why = goal ? 'goal' : kind === 'penalty' ? (x < 0.75 ? 'saved' : 'wide') : x < 0.34 ? 'saved' : x < 0.62 ? 'wide' : x < 0.74 ? 'block' : x < 0.77 ? 'post' : 'lost';
    return { goal: goal, why: why, scorer: goal ? shooter.slot : -1, assist: goal && maker ? maker.slot : -1, shooter: shooter.slot, shots: why === 'lost' ? 0 : 1, onTarget: goal || why === 'saved' ? 1 : 0, saves: why === 'saved' ? 1 : 0, rolled: true };
  };

  /* What those in it are known for makes of it: how many times as likely. */
  S.known = function (ch, shooter, maker) {
    var kind = ch.kind, v = 1, o = this.sides[1 - ch.team].men, by = ch.by, i;
    if (kind === 'penalty') return has(shooter, 'ice') ? 1 + TOLD.ice.pen : 1;
    if (has(o[0], 'hands')) v *= TOLD.hands;
    if (has(o[0], 'cat')) v *= TOLD.cat;
    for (i = 1; i < 11; i++) { if (has(o[i], 'wall')) v *= TOLD.wall; if (kind === 'corner' && has(o[i], 'head')) v *= TOLD.head.against; }
    if (kind === 'corner' || kind === 'freekick') { if (has(by, 'dead')) v *= TOLD.dead[kind]; if (kind === 'corner' && has(shooter, 'head')) v *= TOLD.head.for; return v; }
    if (kind === 'wing' && (has(by, 'whip') || has(maker, 'whip'))) v *= TOLD.whip;
    if ((kind === 'through' || kind === 'build') && (has(by, 'thread') || has(maker, 'thread'))) v *= TOLD.thread;
    if (kind === 'edge' && has(shooter, 'long')) v *= TOLD.long;
    if ((kind === 'wing' || kind === 'build') && has(by, 'feet')) v *= TOLD.feet;
    if (kind === 'counter' && has(by, 'burn')) v *= TOLD.burn;
    if (kind === 'through' && has(shooter, 'ice')) v *= TOLD.ice.through;
    if (maker && has(shooter, 'first')) v *= TOLD.first;
    return v;
  };

  /* The chance on the table came to this. */
  S.settle = function (q) {
    var ch = this.wait, t = ch.team, s = this.sides[t], o = this.sides[1 - t], r = this.rng, self = this;
    this.wait = null;
    if (ch.shootout) { this.kicked(ch, q); return; }
    var sc = s.men[q.scorer], as = s.men[q.assist], sh = s.men[q.shooter] || ch.by, k = o.men[0], d = this.pick(1 - t, atBack), pen = ch.kind === 'penalty';
    s.stats.shots += q.shots; s.stats.onTarget += q.onTarget; o.stats.saves += q.saves || 0;
    if (!q.rolled) s.stats.corners += Math.max(0, (q.corners || 0) - (ch.kind === 'corner' ? 1 : 0));
    if (sh) sh.shots += q.shots; if (k) k.saves += q.saves || 0;
    this.ball = 1 - t; this.zone = -1;
    (q.booked || []).forEach(function (b) { self.card(b.team === 0 ? t : 1 - t, b.index, 1); });
    (q.sentOff || []).forEach(function (b) { self.card(b.team === 0 ? t : 1 - t, b.index, 2); });
    if (q.goal) {
      this.score[t]++;
      if (sc) sc.goals++; if (as) as.assists++;
      this.goals.push({ team: t, id: sc ? sc.def.id : undefined, last: sc ? sc.def.last : '', own: !!q.own, assist: as ? as.def.id : undefined, assistLast: as ? as.def.last : '', min: this.min, clock: this.clock(), pen: pen });
      this.say(pen ? 'goalPen' : ch.kind === 'corner' && q.rolled ? 'goalHead' : ch.kind === 'freekick' && q.rolled ? 'goalFk' : as ? 'goalFed' : 'goal', t, { p: sc || sh, m: as }, { goal: true, why: 'goal', played: !q.rolled });
    } else {
      if (q.why === 'block' || q.why === 'lost' || q.why === 'cleared') d.tackles++;
      this.say({ saved: pen ? 'savePen' : 'saved', wide: pen ? 'widePen' : 'wide', block: 'block', post: 'post', offside: 'offside' }[q.why] || 'lost', t, { p: sh, q: d }, { why: q.why, played: !q.rolled });
    }
  };

  /* ---------- Penalties to settle it ---------- */

  S.shootout = function () {
    var a = this.kicks[0].length, b = this.kicks[1].length, p = this.pens, n = Math.max(a, b), left0 = Math.max(0, 5 - a), left1 = Math.max(0, 5 - b);
    var over = a <= 5 && b <= 5 && (a < 5 || b < 5 || a === b) ? p[0] > p[1] + left1 || p[1] > p[0] + left0 : false;
    if (!over && n >= 5 && a === b && p[0] !== p[1]) over = true;
    if (over) { this.finish(); return; }
    var t = a === b ? this.ball : 1 - this.ball;
    this.offer(t, 'penalty', 0.75, true);
  };
  S.kicked = function (ch, q) {
    var t = ch.team;
    this.kicks[t].push(ch.by.slot);
    if (q.goal) this.pens[t]++;
    this.say(q.goal ? 'soGoal' : q.why === 'saved' || q.why === 'lost' || q.why === 'claimed' ? 'soSave' : 'soMiss', t, { p: ch.by }, { so: true, goal: q.goal, why: q.goal ? 'goal' : q.why, pens: this.pens.slice(), played: !q.rolled });
  };

  /* ---------- Cards, knocks and changes ---------- */

  S.card = function (t, i, kind) {
    var s = this.sides[t], m = s.men[i], n = 0;
    if (!m) return;
    if (kind === 1) {
      m.yellow++; s.stats.yellows++;
      this.cards.push({ team: t, id: m.def.id, last: m.def.last, kind: 'yellow', min: this.min });
      if (m.yellow < 2) { if (this.news(t)) this.say('yellow', t, { p: m, q: this.pick(1 - t, upfront) }); return; }
    }
    m.red = true; m.went = this.min; s.stats.reds++; s.gone.push(m); s.men[i] = null; s.unit = null;
    for (var j = 0; j < 11; j++) if (s.men[j]) n++;
    this.cards.push({ team: t, id: m.def.id, last: m.def.last, kind: 'red', min: this.min });
    this.say(kind === 1 ? 'second2' : 'red', t, { p: m, n: n });
    this.goalie(t);
  };

  /* Somebody has to go in goal: the reserve keeper if there is a change left,
     with a forward making way for him, or else that forward himself. */
  S.goalie = function (t) {
    var s = this.sides[t], k = null, off = 0, low = 1e9, i, v;
    if (s.men[0]) return;
    s.bench.forEach(function (m) { if (!k && m.def.pos === 'GK') k = m; });
    for (i = 1; i < 11; i++) if (s.men[i]) { v = worth(s.men[i], s.slots[i]) - s.slots[i][1] * 25; if (v < low) { low = v; off = i; } }
    if (!off) return;
    if (k && s.subs < 5) this.swap(t, off, k);
    else this.say('gloves', t, { p: s.men[off] }, { sub: true });
    this.trade(t, 0, off);
  };

  S.trouble = function (t) {
    var r = this.rng, m = this.pick(t, function (q, slot) { return slot[0] === 'GK' ? 0.05 : (1.3 - slot[1] * 0.6) * (1.6 - q.def.attrs.tackling / 100) * (has(q, 'thief') ? TOLD.thief.foul : 1); }), hot = m.def.temper || 10;
    this.sides[t].stats.fouls++;
    if (m.yellow && !r.chance(0.35)) return;       // on a card he is careful
    if (r.chance(0.012 + 0.002 * (hot - 10))) this.card(t, m.slot, 2); else this.card(t, m.slot, 1);
  };

  var KNOCKS = [['Bruised thigh', 4, 9], ['Twisted ankle', 8, 21], ['Tight hamstring', 7, 18], ['Pulled hamstring', 18, 40], ['Groin strain', 14, 32], ['Cracked rib', 21, 40], ['Knee ligaments', 60, 150], ['Broken foot', 50, 95]];
  S.injure = function (t) {
    var r = this.rng, m = this.pick(t, function (q, slot) { return (slot[0] === 'GK' ? 0.3 : 1) * (1.5 - q.cond / 100); }), k = KNOCKS[Math.floor(Math.pow(r.next(), 1.5) * KNOCKS.length)];
    m.hurt = { name: k[0], days: r.int(k[1], k[2]) };
    this.injuries.push({ team: t, id: m.def.id, last: m.def.last, name: k[0], days: m.hurt.days });
    if (this.news(t)) this.say('hurt', t, { p: m }, { hurt: true });
    var on = this.stand(t, m.slot);
    if (on) this.swap(t, m.slot, on);
    else { m.went = this.min; this.sides[t].gone.push(m); this.sides[t].men[m.slot] = null; this.sides[t].unit = null; this.goalie(t); }
  };

  /* The best man on the bench for a place in the side. */
  S.stand = function (t, slot) {
    var s = this.sides[t], b = null, bs = -1;
    if (s.subs >= 5) return null;
    for (var i = 0; i < s.bench.length; i++) { var v = worth(s.bench[i], s.slots[slot]); if (v > bs) { bs = v; b = s.bench[i]; } }
    return b;
  };
  S.swap = function (t, slot, on) {
    var s = this.sides[t], off = s.men[slot];
    if (s.subs >= 5 || s.bench.indexOf(on) < 0) return false;
    s.subs++; s.bench.splice(s.bench.indexOf(on), 1);
    if (off) { off.went = this.min; s.gone.push(off); }
    on.slot = slot; on.came = this.min; s.men[slot] = on; s.unit = null;
    if (this.news(t)) this.say('sub', t, { p: on, q: off }, { sub: true });
    return true;
  };

  /* A computer manager's thoughts, once in a while. */
  S.manage = function (t) {
    var s = this.sides[t], r = this.rng, by = this.score[t] - this.score[1 - t], i, m;
    if (this.half === 1 || this.min < 56) return;
    if (this.min % 10 === 5) {
      var base = s.base === undefined ? (s.base = s.tac.mentality) : s.base, want = base;
      if (this.min >= 65 && by < 0) want = Math.min(2, base + (by < -1 || this.min > 80 ? 2 : 1)); else if (this.min >= 80 && by === 1) want = Math.max(-2, base - 1);
      if (want !== s.tac.mentality) { s.tac = Object.assign({}, s.tac, { mentality: want }); s.unit = null; }
    }
    if (s.subs < 4 && r.chance(0.075)) {
      var worst = -1, ws = 1e9;
      for (i = 1; i < 11; i++) if ((m = s.men[i]) && m.came < 1) { var v = m.cond + (m.goals ? 12 : 0) - (m.yellow ? 6 : 0); if (v < ws) { ws = v; worst = i; } }
      var on = worst > 0 && this.stand(t, worst);
      if (on && worth(on, s.slots[worst]) > worth(s.men[worst], s.slots[worst]) - 5) this.swap(t, worst, on);
    }
  };

  /* ---------- The end ---------- */

  S.finish = function () {
    var r = this.rng, t, self = this;
    this.done = true;
    for (t = 0; t < 2; t++) this.sides[t].men.concat(this.sides[t].gone).forEach(function (m) { if (m) m.rating = self.mark(t, m, r.gauss() * 0.45); });
    this.queue.push({ type: 'full', clock: this.clock(), text: 'Full time' });
  };

  /* Marks out of ten. luck is whatever the numbers do not show. */
  S.mark = function (t, m, luck) {
    var s = this.sides[t], by = this.score[t] - this.score[1 - t], against = this.score[1 - t], pos = s.slots[m.slot][0], back = pos === 'GK' || pos === 'CB' || pos === 'FB';
    // with more going on, each thing done says less about the man who did it
    var v = 6.1 + luck + clamp(by, -3, 3) * 0.14 + this.each * (m.goals * 1.05 + m.assists * 0.65) + this.work * (m.saves * (pos === 'GK' ? 0.18 : 0) + m.tackles * 0.12);
    v += (worth(m, s.slots[m.slot]) - (this.sides[1 - t].unit || this.rate(1 - t)).mid) * 0.018;
    if (back) v += against === 0 ? 0.55 : -0.17 * this.each * against;
    v -= m.yellow * 0.2 + (m.red ? 1.3 : 0);
    return Math.round(clamp(m.mins < 12 ? FL.lerp(6.2, v, 0.4) : v, 3, 10) * 10) / 10;
  };

  /* Change how a side is set up while the match is on. A new formation moves
     the men who are on into the places that suit them. */
  S.setup = function (t, change) {
    var s = this.sides[t], tac = Object.assign({}, s.tac, change), men, xi, self = this;
    if (change.formation && change.formation !== s.tac.formation) {
      men = s.men.filter(Boolean);
      s.slots = FL.FORMATIONS[change.formation];
      xi = FL.Lineup.arrange(men, change.formation);
      // a side short of men leaves the gaps up front
      s.men = xi.map(function (m, i) { if (m) m.slot = i; return m; });
      tac.roles = tac.roles.map(function () { return ''; }); tac.takers = { corner: -1, freekick: -1, penalty: -1 };
    }
    s.tac = tac; s.unit = null; self.rate(t);
  };
  /* Two men who are on the pitch change places. */
  S.trade = function (t, i, j) {
    var s = this.sides[t], a = s.men[i], b = s.men[j];
    s.men[i] = b; s.men[j] = a; if (a) a.slot = j; if (b) b.slot = i;
    s.unit = null;
  };

  /* Who went through, or won: 0, 1, or -1 for a draw. */
  S.winner = function () {
    var lead = this.o.lead || [0, 0], a = this.score[0] + lead[0], b = this.score[1] + lead[1];
    if (a !== b) return a > b ? 0 : 1;
    return this.pens ? (this.pens[0] > this.pens[1] ? 0 : 1) : -1;
  };

  /* The next thing to happen. null once it is all over. A chance played by
     hand has to be settled before the match goes on. */
  S.next = function () {
    for (var guard = 0; guard < 400; guard++) {
      if (this.queue.length) return this.queue.shift();
      if (this.wait) return null;
      if (this.done) return null;
      if (this.half === 5) { this.shootout(); continue; }
      this.minute();
      if (!this.queue.length) return { type: 'tick', clock: this.clock(), min: this.min, ball: this.ball, zone: this.zone };
    }
    return null;
  };

  S.run = function () {
    this.quiet = true; this.o.play = -1;
    if (this.wait) this.settle(this.roll(this.wait));
    for (var n = 0; !this.done && n < 400; n++) { if (this.half === 5) this.shootout(); else this.minute(); }
    this.queue = [];
    return this;
  };

  /* Everything worth keeping afterwards. */
  S.report = function () {
    return {
      score: this.score.slice(), pens: this.pens ? this.pens.slice() : null, extra: this.half > 2, winner: this.winner(), goals: this.goals, cards: this.cards, injuries: this.injuries,
      stats: this.sides.map(function (s) { return s.stats; }),
      men: this.sides.map(function (s) {
        return s.men.concat(s.gone).filter(Boolean).map(function (m) {
          return { id: m.def.id, last: m.def.last, pos: s.slots[m.slot][0], num: m.def.num, mins: m.mins, rating: m.rating, goals: m.goals, assists: m.assists, shots: m.shots, saves: m.saves, tackles: m.tackles, yellow: m.yellow, red: m.red, cond: Math.round(m.cond), came: m.came, went: m.went };
        });
      })
    };
  };
})(typeof window !== 'undefined' ? window : globalThis);
