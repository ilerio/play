/* The career world as plain data: dates, clubs and players, and the sums
   everything else leans on (what a man is worth, what he earns).

   The whole career is one object, w, made only of numbers, strings, lists and
   plain objects, with the random numbers' own state inside it. Save it, load
   it, and it carries on exactly as it would have. Anything worked out from it
   is worked out again when needed, never stored on the side.

   No page is needed for anything in js/career, so it can be tested alone. */
(function (root) {
  'use strict';
  var FL = root.FL = root.FL || {};
  var W = FL.World = {}, clamp = FL.clamp;

  W.VERSION = 9;
  W.YEAR = 364;          // fifty-two whole weeks, so Saturdays stay Saturdays
  W.FIRST = 2027;        // the summer the first season starts

  /* ---------- Dates: day 0 is Monday 1 July ---------- */

  var MONTHS = [['Jul', 31], ['Aug', 31], ['Sep', 30], ['Oct', 31], ['Nov', 30], ['Dec', 31], ['Jan', 31], ['Feb', 28], ['Mar', 31], ['Apr', 30], ['May', 31], ['Jun', 29]];
  var DAYS = ['Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat', 'Sun'];
  W.date = function (day) {
    var s = day % W.YEAR, m = 0;
    while (s >= MONTHS[m][1]) s -= MONTHS[m++][1];
    return { wd: DAYS[day % 7], d: s + 1, m: MONTHS[m][0], y: W.FIRST + Math.floor(day / W.YEAR) + (m > 5 ? 1 : 0) };
  };
  W.when = function (day, year) { var q = W.date(day); return q.wd + ' ' + q.d + ' ' + q.m + (year ? ' ' + q.y : ''); };
  W.season = function (w) { return Math.floor(w.day / W.YEAR); };
  W.sday = function (w) { return w.day % W.YEAR; };
  W.label = function (season) { var y = W.FIRST + season; return y + '/' + String((y + 1) % 100).padStart(2, '0'); };
  /* Year in which a contract running to the end of that season is up. */
  W.expiry = function (season) { return 'June ' + (W.FIRST + season + 1); };

  /* ---------- Random numbers that live in the save ---------- */

  W.rng = function (w) { var r = new FL.Rng([0, 0, 0, 0]); r.s = w.rng; return r; };
  /* A fixed number between 0 and 1 for a pair of things, for guesses that
     must come out the same every time you look. */
  W.fixed = function (w, a, b) {
    var h = 2166136261, s = w.seed + '/' + a + '/' + b;
    for (var i = 0; i < s.length; i++) h = Math.imul(h ^ s.charCodeAt(i), 16777619);
    h = Math.imul(h ^ (h >>> 15), 2246822507); h ^= h >>> 13;
    return (h >>> 0) / 4294967296;
  };

  /* ---------- Clubs ---------- */

  /* A club's fixed details, with anything you have changed about your own. */
  W.club = function (w, i) { var e = w.clubs[i] && w.clubs[i].edit; return e ? Object.assign({}, FL.CLUBS[i], e, { kit: Object.assign({}, FL.CLUBS[i].kit, e.kit) }) : FL.CLUBS[i]; };
  W.name = function (w, i) { return i < 0 ? 'No club' : W.club(w, i).name; };
  W.rival = function (i) { var s = FL.CLUBS[i].rival; for (var j = 0; s && j < FL.CLUBS.length; j++) if (FL.CLUBS[j].short === s) return j; return -1; };
  W.derby = function (a, b) { return W.rival(a) === b || W.rival(b) === a; };
  W.mine = function (w) { return w.you.club >= 0 ? w.clubs[w.you.club] : null; };

  /* Who plays where. Rebuilt when somebody has moved. */
  var idx = { w: null, by: null };
  W.moved = function () { idx.w = null; };
  function index(w) {
    if (idx.w === w) return idx.by;
    var by = { free: [] }, id, p;
    for (var i = 0; i < w.clubs.length; i++) by[i] = { men: [], kids: [], away: [] };
    for (id in w.players) {
      p = w.players[id];
      if (p.club < 0) { by.free.push(p); continue; }
      (p.kid ? by[p.club].kids : by[p.club].men).push(p);
      if (p.loan) by[p.loan.from].away.push(p);
    }
    idx.w = w; idx.by = by;
    return by;
  }
  W.squad = function (w, c) { return index(w)[c].men; };         // everybody who can play for them, loans included
  W.kids = function (w, c) { return index(w)[c].kids; };         // the academy
  W.away = function (w, c) { return index(w)[c].away; };         // theirs, but out on loan
  W.free = function (w) { return index(w).free; };
  W.owner = function (p) { return p.loan ? p.loan.from : p.club; };

  /* ---------- Players ---------- */

  W.age = function (w, p) { return Math.floor((w.day - p.born) / W.YEAR); };
  W.full = function (p) { return p.f + ' ' + p.l; };
  /* The man as line-ups and matches want him. */
  W.def = function (p) { return { id: p.id, first: p.f, last: p.l, pos: p.pos, alt: p.alt, attrs: p.a, num: p.num, look: p.look, cond: p.cond, morale: p.mor, form: p.form, temper: p.per.tmp, traits: p.tr }; };
  /* Work his rating out again after his attributes have changed. */
  W.rate = function (p) { p.r = Math.round(FL.rate(p.a, p.pos) * 10) / 10; return p.r; };

  W.PRIME = function (pos) { return pos === 'GK' ? 33 : 29; };       // last year before he starts to slip
  var ALT = { GK: [''], CB: ['FB', 'CM'], FB: ['WM', 'CB'], CM: ['WM', 'CB', 'ST'], WM: ['ST', 'FB', 'CM'], ST: ['WM', 'CM'] };

  /* How a man is described in a word or two. */
  W.character = function (p) {
    var q = p.per;
    if (q.tmp >= 17) return 'Hot-headed';
    if (q.pro >= 17) return 'Model professional';
    if (q.amb >= 17) return 'Very ambitious';
    if (q.loy >= 17) return 'One-club man';
    if (q.pro <= 4) return 'Trains when he feels like it';
    if (q.loy <= 4) return 'Always looking elsewhere';
    if (q.amb <= 4) return 'Happy where he is';
    if (q.pro >= 13 && q.amb >= 13) return 'Driven';
    if (q.loy >= 13) return 'Loyal';
    if (q.pro >= 13) return 'Professional';
    if (q.amb >= 13) return 'Ambitious';
    if (q.tmp >= 14) return 'Short fuse';
    return 'Even-tempered';
  };

  /* A new person. o: pos, level, age, nation, club, kid, pot */
  W.person = function (w, r, o) {
    var a = FL.makeAttrs(r, o.pos, o.level, 6.5), n = FL.makeName(r, o.nation), k, up, p;
    for (k in a) a[k] = Math.round(a[k] * 10) / 10;
    up = o.age <= 23 ? (24 - o.age) * r.range(0.7, 2.1) + Math.abs(r.gauss()) * 3.2 : o.age <= 27 ? Math.abs(r.gauss()) * (28 - o.age) * 0.7 : 0;
    p = {
      id: w.nid++, f: n.first, l: n.last, nat: o.nation, born: w.day - o.age * W.YEAR - r.int(0, W.YEAR - 1), pos: o.pos, alt: r.chance(0.34) ? r.pick(ALT[o.pos]) : '', a: a, r: 0, pot: 0,
      look: FL.makeLook(r), per: { amb: r.int(1, 20), loy: r.int(1, 20), pro: clamp(Math.round(11 + r.gauss() * 4), 1, 20), tmp: r.int(1, 20) },
      club: o.club === undefined ? -1 : o.club, loan: null, wage: 0, until: 0, rel: 0, role: 2, mor: 60, form: 0, cond: 100, inj: null, ban: 0, yel: 0,
      num: 0, play: 0.4, list: 0, want: '', vow: null, sulk: 0, lift: 0, talk: -99, sell: null, came: w.day, paid: 0, st: W.blank(), hist: []
    };
    p.r0 = W.rate(p);          // where he stood on 1 July
    p.pot = Math.round(clamp(o.pot !== undefined ? Math.max(o.pot, p.r) : p.r + up, p.r, 97) * 10) / 10;
    if (o.kid) p.kid = 1;
    W.known(w, p);
    w.players[p.id] = p; W.moved();
    return p;
  };
  /* What he is known for, by what he is now or could be. Always the same for the
     same man, and left out of the save if it is nothing. */
  W.known = function (w, p) { var l = FL.Traits.deal(p.pos, p.a, Math.max(p.r, p.pot), function (k) { return W.fixed(w, p.id, 'trait ' + k); }); if (l.length) p.tr = l; else delete p.tr; };
  /* One season's figures. */
  W.blank = function () { return { ap: 0, on: 0, go: 0, as: 0, rt: 0, mi: 0, cs: 0, mm: 0, yc: 0, rc: 0, l5: [] }; };
  W.mean = function (p) { return p.st.ap ? p.st.rt / p.st.ap : 0; };

  /* A free shirt number, the usual one for his position if nobody has it. */
  W.number = function (w, p) {
    var used = {}, want = { GK: [1, 12, 22], CB: [5, 6, 15, 26], FB: [2, 3, 16, 23], CM: [8, 4, 10, 14, 18], WM: [7, 11, 17, 19], ST: [9, 10, 20, 21] }[p.pos], i;
    W.squad(w, p.club).forEach(function (q) { if (q !== p) used[q.num] = 1; });
    if (p.num && !used[p.num]) return;
    for (i = 0; i < want.length; i++) if (!used[want[i]]) { p.num = want[i]; return; }
    for (i = 12; used[i]; i++);
    p.num = i;
  };

  /* ---------- What things cost ---------- */

  /* Weekly pay a man of that standard expects at a club of his own level. If
     the whole game gets better, the same money simply buys a better man. */
  W.pay = function (w, r) { return 620 * Math.exp((r - (w.lift || 0) - 50) * 0.108); };
  W.round = function (v) { var s = v < 2000 ? 50 : v < 10000 ? 100 : v < 100000 ? 1000 : v < 1e6 ? 10000 : v < 1e7 ? 50000 : 250000; return Math.max(s, Math.round(v / s) * s); };

  /* Years left on his contract, counting this season as a part. */
  W.left = function (w, p) { return p.until - W.season(w) + 1 - W.sday(w) / W.YEAR; };

  var OLD = [1, 0.88, 0.74, 0.60, 0.46, 0.33, 0.23, 0.15];
  /* What the market thinks a man is worth. Promise is priced in, half and half,
     and FAMED is what is added for each thing he is known for. */
  W.FAMED = 0.08;
  W.value = function (w, p) {
    var age = W.age(w, p) - (p.pos === 'GK' ? 3 : 0), up = Math.max(0, p.pot - p.r) * clamp((26 - age) / 8, 0, 1) * 0.55, y = W.left(w, p);
    var v = W.pay(w, p.r + up) * 52 * 4.4 * (age <= 27 ? 1.08 : OLD[Math.min(7, age - 28)]) * (p.pos === 'GK' ? 0.8 : p.pos === 'ST' ? 1.12 : 1);
    v *= p.club < 0 ? 0.5 : y >= 3 ? 1.12 : y >= 2 ? 1 : y >= 1 ? 0.72 + 0.28 * (y - 1) : 0.34 + 0.38 * y;
    return W.round(v * (1 + p.form * 0.03) * (1 + W.FAMED * (p.tr || []).length));
  };

  /* ---------- Making the world ---------- */

  /* Where a club's men come from: mostly its own country, the rest from
     anywhere that football is played. */
  var NEAR = FL.NATIONS.slice(0, FL.COMMON).filter(function (n) { return n !== FL.HOME; });
  W.nation = function (r, c) { var home = FL.CLUBS[c].nation; return r.chance(FL.CLUBS[c].division < 0 ? 0.76 : FL.CLUBS[c].division ? 0.90 : 0.80) ? home : r.pick(home === FL.HOME ? NEAR : NEAR.concat([FL.HOME])); };
  var FIRSTS = { GK: 1, CB: 2, FB: 2, CM: 3, WM: 2, ST: 2 };

  /* Pay for a man on the books before the story starts. */
  function terms(w, r, p) {
    var age = W.age(w, p);
    p.wage = W.round(W.pay(w, p.r) * (age < 21 ? 0.62 : age < 23 ? 0.82 : age > 31 ? 0.92 : 1) * r.range(0.86, 1.12));
    p.until = W.season(w) + (r.chance(0.24) ? 0 : r.int(1, age > 31 ? 1 : 3));
    if (r.chance(0.18)) p.rel = W.round(W.value(w, p) * r.range(1.5, 2.6));
  }
  W.terms = terms;

  W.fillClub = function (w, r, c) {
    var L = w.clubs[c].rep, pos, i, p, age, plan = FL.SQUAD_PLAN, names = {};
    for (pos in plan) for (i = 0; i < plan[pos] + (pos === 'CM' ? 1 : 0); i++) {
      var first = i < FIRSTS[pos];
      age = clamp(Math.round(first ? 26.5 + r.gauss() * 3.3 : r.chance(0.55) ? r.range(18, 23) : r.range(24, 35)), 17, pos === 'GK' ? 37 : 35);
      p = W.person(w, r, { pos: pos, level: clamp(L + (first ? 0.6 + r.gauss() * 2.8 : -3.6 - (i - FIRSTS[pos]) * 1.6 + r.gauss() * 2.8) - (age < 20 ? 3 : 0), 32, 93), age: age, nation: W.nation(r, c), club: c });
      while (names[p.l]) { var n = FL.makeName(r, p.nat); p.f = n.first; p.l = n.last; }
      names[p.l] = 1;
      terms(w, r, p); W.number(w, p);
      p.play = first ? 0.8 : 0.25; p.role = first ? 1 : 3;
    }
    for (i = 0; i < 4; i++) W.kid(w, r, c, r.int(15, 17));
  };

  /* How strong the game as a whole is against where it started, in rating
     points. Academies lean against it, so that the best players of the
     twentieth season are about as good as the best of the first. */
  W.tide = function (w) {
    var s = 0;
    w.clubs.forEach(function (c) { var l = W.squad(w, c.id).map(function (p) { return p.r; }).sort(function (a, b) { return b - a; }).slice(0, 14); s += l.reduce(function (a, b) { return a + b; }, 0) / (l.length || 1) - c.rep; });
    return s / w.clubs.length - W.START;
  };
  W.START = 1.6;

  W.BOY = 100;          // what a boy in the academy gets a week
  /* A youngster for a club's academy. */
  W.kid = function (w, r, c, age, lean, o) {
    // o: what your academy adds. { plus: rating points, find: true for a boy in a thousand, pos: who it looks for, nat: where he is from }
    o = o || {};
    // yours come in all sorts, more and better as the academy grows; for other
    // clubs only the few with a real chance are ever born
    var q = w.clubs[c], good = c === w.you.club ? q.rep * 0.62 + q.fac.yo * 1.35 + 15.5 + r.gauss() * 6.6 : q.rep * 0.92 + q.fac.yo * 0.35 + 1.6 + r.gauss() * 5.2;
    var pot = clamp(good + (o.plus || 0) - (lean || 0) + (r.chance(0.045) ? r.range(6, 14) : 0), 38, 95), back = r.range(13, 21);
    // talent is born anywhere: what he could be hardly depends on how grand the club is, and he starts a long way off it
    if (o.find) { pot = clamp(q.rep * 0.5 + 49 + r.range(-4, 8), q.rep + 10, 95); back = r.range(20, 27); }
    var p = W.person(w, r, { pos: r.pick(o.pos || ['GK', 'CB', 'CB', 'FB', 'FB', 'CM', 'CM', 'CM', 'WM', 'WM', 'ST', 'ST']), level: clamp(pot - back - (17 - age) * 2.2, 26, 72), age: age, nation: o.nat || (r.chance(0.9) ? FL.CLUBS[c].nation : W.nation(r, c)), club: c, kid: true, pot: pot });
    p.wage = W.BOY; p.until = W.season(w) + 2; p.role = 4; p.play = 0.2; p.home = c;
    if (o.find) p.gem = 1;
    return p;
  };

  /* How good a club's scouts are when nobody has spent money on them. */
  W.sc = function (w, c) { return clamp(Math.round(1.6 + (w.clubs[c].rep - 52) / 3.9 + (W.fixed(w, c, 'scouts') - 0.5) * 2), 1, 9); };

  /* A name for a new manager: most are from where the club is. */
  W.person0 = function (r, nation) { return FL.makeName(r, nation || FL.HOME); };

  /* o: seed, first, last, club, level (match difficulty), style */
  W.create = function (o) {
    var r = new FL.Rng('world:' + o.seed), c, i, w, n;
    w = {
      v: W.VERSION, seed: String(o.seed), rng: r.s, day: 0, noon: 0, nid: 1, nn: 1, level: o.level === undefined ? 1 : o.level,
      you: { f: o.first || 'Alex', l: o.last || 'Marsh', look: o.look || { skin: 1, hair: 1, style: 0 }, club: o.club === undefined ? -1 : o.club, since: 0, rep: 40, conf: 60, goal: null, warn: 0, st: { p: 0, w: 0, d: 0, l: 0 }, spells: [], cups: [], know: {}, seek: { pos: '', age: 0, men: [], not: {} }, eyes: [], trips: [], stars: [], plans: [], offers: [] },
      clubs: [], players: {}, fx: [], cup: null, mer: null, news: [], deals: [], owed: [], hist: [], rec: {}, best: []
    };
    for (i = 0; i < FL.CLUBS.length; i++) W.found(w, r, i);
    for (i = 0; i < w.clubs.length; i++) W.fillClub(w, r, i);
    W.adrift(w, r, Math.round(w.clubs.length * 1.05), 6);
    return w;
  };
  /* The next club of the list takes its place in the world, with a ground
     and a manager and nobody to play for it yet. */
  W.found = function (w, r, i) {
    var c = FL.CLUBS[i], n = FL.makeName(r, c.nation);
    w.clubs.push({
      id: i, div: c.division, rep: c.level, base: c.level, cash: 0, mood: 60, tac: FL.Tactics.forStyle(c.style, c.formation), xi: [], bench: [], take: { corner: 0, freekick: 0, penalty: 0 }, cap: 0,
      fac: { seats: Math.round(7500 * Math.exp((c.level - 54) * 0.066) / 500) * 500, tr: clamp(Math.round(1 + (c.level - 52) / 3.6 + r.gauss() * 0.7), 1, 9), yo: clamp(Math.round(1 + (c.level - 52) / 3.8 + r.gauss() * 1.2), 1, 9), md: clamp(Math.round(1 + (c.level - 52) / 4 + r.gauss() * 0.8), 1, 9) },
      works: [], book: {}, last: null, spon: null, fees: 0, bill: 0, run: [], boss: { f: n.first, l: n.last, on: w.day, hot: 0 }, plan: 'even', hard: 1
    });
    w.clubs[i].fac.sc = W.sc(w, i);
  };
  /* Men without a club, for whoever has a gap. low: how far below the usual
     they may be, for the small clubs abroad. */
  W.adrift = function (w, r, n, low) {
    for (var i = 0; i < n; i++) { var p = W.person(w, r, { pos: r.pick(FL.POSITIONS), level: r.range(48 - (i % 3 ? 0 : low || 0), 64), age: r.int(19, 34), nation: r.chance(0.7) ? FL.HOME : r.pick(NEAR) }); p.mor = 50; }
  };
})(typeof window !== 'undefined' ? window : globalThis);
