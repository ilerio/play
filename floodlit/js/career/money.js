/* Money, the board and jobs: gates, wages, sponsors, prizes and building
   work, what the board expects, and who gets hired and fired. */
(function (root) {
  'use strict';
  var FL = root.FL = root.FL || {};
  var Y = FL.Money = {}, W = FL.World, C = FL.Calendar, clamp = FL.clamp, exp = Math.exp;

  /* The ledger's columns. Money in, then money out. */
  Y.LINES = [['gate', 'Gate receipts'], ['spon', 'Sponsor'], ['tv', 'Television'], ['prize', 'Prize money'], ['sales', 'Players sold'], ['wages', 'Wages'], ['fees', 'Players bought'], ['staff', 'Staff and running costs'], ['works', 'Building work'], ['youth', 'Finding youngsters'], ['other', 'Other']];
  Y.book = function (w, c, k, v) { var q = w.clubs[c]; q.cash = Math.round(q.cash + v); q.book[k] = Math.round((q.book[k] || 0) + v); };

  /* ---------- Coming in ---------- */

  /* What a ticket costs: what people expect to pay for a club of that size. The fewer home matches a season has, the dearer each one is, so that a
     ground earns the same in a small division as in a big one: at home what
     fifteen matches at the plain price would bring, and abroad seventeen. */
  Y.ticket = function (w, c) { return Math.round((7.5 + Math.max(0, c.rep - 54) * 0.5) * (c.div < 0 ? 16 : 15) / home(w, c) * 2) / 2; };
  /* League matches at home in a season. Abroad it can be half a match more or less. */
  function home(w, c) { return c.div < 0 ? C.games(FL.CLUBS[c.id].nation) / 2 : C.size(w, c.div) - 1; }

  /* How many would turn up, before the walls get in the way. */
  Y.crowd = function (w, f, luck) {
    var h = w.clubs[f.h], a = w.clubs[f.a], k = 7500 * exp((h.rep - 54) * 0.066) * 0.86 * Math.pow(clamp(h.mood, 15, 100) / 60, 0.4);
    k *= f.c === 'FR' ? 0.35 : C.isCup(f.c) ? 0.72 + 0.12 * f.rd : f.c === 'MER' ? 1.05 : h.div < 0 ? 1 : [1.04, 0.98, 0.95][h.div];
    k *= clamp(1 + (a.rep - h.rep) * 0.007, 0.85, 1.22) * (W.derby(f.h, f.a) ? 1.2 : 1) * (1 + (luck || 0) * 0.05);
    return Math.max(300, Math.round(Math.min(h.fac.seats * (f.c === 'FR' ? 0.6 : 0.995), k)));
  };
  /* Take the money at the gate. A neutral ground is shared. */
  Y.gate = function (w, f) {
    var r = W.rng(w), land = C.land(f.c), n = f.n ? Math.round(clamp((w.clubs[f.h].rep + w.clubs[f.a].rep) * 480 - 34000, 12000, 46000) * (land ? 0.4 + 0.6 * Y.cupSize(w, land) : 1)) : Y.crowd(w, f, r.gauss()), v = n * (f.n ? 20 : Y.ticket(w, w.clubs[f.h]));
    f.at = n;
    if (f.n) { Y.book(w, f.h, 'gate', v * 0.35); Y.book(w, f.a, 'gate', v * 0.35); }
    else if (C.isCup(f.c)) { Y.book(w, f.h, 'gate', v * 0.6); Y.book(w, f.a, 'gate', v * 0.35); }
    else Y.book(w, f.h, 'gate', v);
    return n;
  };

  Y.TV = { 0: 1.9e6, 1: 0.9e6, 2: 0.5e6 };
  /* What a club abroad earns in a year from its own league and from Europe:
     as much as ever for the great ones, and less the smaller the club, down
     to what a village side lives on. Until the real world there were twelve
     clubs abroad, all great, and they all got the top figure. */
  Y.away = function (rep) { return clamp(0.5e6 * exp((rep - 50) * 0.12), 0.3e6, 6.2e6); };
  /* Where it comes from: about half every week, whatever happens (Y.AIR), a
     fifth shared out by where the clubs of a league finish (Y.POT, Y.prizes),
     and the rest from the cup and from crowds bigger than an ordinary one. */
  Y.AIR = 3.2 / 6.2; Y.POT = 0.2;
  Y.pot0 = function (w, land) { var s = 0; w.clubs.forEach(function (c) { if (c.div < 0 && FL.CLUBS[c.id].nation === land) s += Y.away(c.rep) * Y.POT; }); return s; };
  /* What a place in a league abroad is worth: twice as much for the champions as for the middle. */
  Y.place = function (w, land, place) { var n = C.size(w, land); return Math.round(Y.pot0(w, land) * 2 * (n + 1 - place) / (n * (n + 1))); };
  /* Cups abroad pay by the size of the country's football: what the cup at
     home pays for the biggest, a tenth of it for the smallest. */
  Y.cupSize = function (w, land) { return clamp(Y.pot0(w, land) / Y.POT / C.size(w, land) / 6.2e6, 0.1, 1); };
  /* What a name on the shirts is worth in a year. The biggest single thing a
     small club earns: between the smallest and the biggest it differs far
     less than gates do. */
  Y.sponsor = function (rep) { return W.round(1.2e6 * exp((rep - 54) * 0.068)); };
  Y.LEAGUE = [3.2e6, 1.2e6, 0.6e6];
  Y.CUPS = { CUP: [40000, 100000, 250000, 450000, 1200000], CUPL: 450000, MER: { G: 1.2e6, W: 180000, D: 60000, QF: 7e5, SF: 1.1e6, F: 1.8e6, C: 3.2e6 } };
  Y.finish = function (w, div, place) { var n = C.size(w, div); return Math.round(Y.LEAGUE[div] * (n + 1 - place) / n); };

  /* What a normal year brings in. */
  Y.expect = function (w, c) {
    var q = w.clubs[c], gate = Math.min(q.fac.seats, 7500 * exp((q.rep - 54) * 0.066) * 0.86) * Y.ticket(w, q) * (q.div < 0 ? home(w, q) * 18.5 / 16 : home(w, q) + 1.5);
    return gate + Y.sponsor(q.rep) + (q.div < 0 ? Y.away(q.rep) : Y.TV[q.div] + Y.LEAGUE[q.div] * 0.53) + (q.rep > 72 ? 1.4e6 : 60000);
  };

  /* ---------- Going out ---------- */

  Y.wages = function (w, c) { return Math.round(paying(w, c)); };
  function paying(w, c) {
    var s = 0;
    W.squad(w, c).forEach(function (p) { s += p.loan ? p.wage * p.loan.share : p.wage; });
    W.away(w, c).forEach(function (p) { s += p.wage * (1 - p.loan.share); });
    W.kids(w, c).forEach(function (p) { s += p.wage; });
    return s;
  }
  Y.upkeep = function (q) { return (q.fac.tr + q.fac.yo) * 55000 + q.fac.md * 35000 + q.fac.seats * 14; };
  /* Only your scouts have to be paid: the other clubs find men without any. */
  Y.staff = function (w, c) { return Y.expect(w, c) * 0.155 + Y.upkeep(w.clubs[c]) + (c === w.you.club ? w.clubs[c].fac.sc * 30000 : 0); };

  /* ---------- Building ---------- */

  Y.WORKS = [
    { k: 'seats', t: 'Stadium', say: 'More money every match.' }, { k: 'tr', t: 'Training ground', say: 'Everybody improves faster.' },
    { k: 'yo', t: 'Academy', say: 'Better boys every March.' }, { k: 'md', t: 'Medical room', say: 'Fewer, shorter injuries.' },
    { k: 'sc', t: 'Scouts', say: 'More and better finds.' }
  ];
  /* The next step up: { to, cost, weeks } or null at the top. */
  Y.upgrade = function (q, k) {
    if (k === 'seats') { var add = q.fac.seats < 12000 ? 2000 : q.fac.seats < 25000 ? 3500 : 5000; return q.fac.seats >= 80000 ? null : { to: q.fac.seats + add, cost: W.round(add * (190 + q.fac.seats * 0.012)), weeks: 14 + Math.round(add / 500) }; }
    var n = q.fac[k]; return n >= 10 ? null : { to: n + 1, cost: W.round((k === 'md' || k === 'sc' ? 130000 : 190000) * Math.pow(1.42, n)), weeks: 8 + n * 2 };
  };
  /* Why nothing can be started there now, or ''. */
  Y.busy = function (q, k) { return !Y.upgrade(q, k) ? 'There is nothing left to build.' : q.works.some(function (x) { return x.k === k; }) ? 'The builders are already on it.' : q.works.length >= 2 ? 'Only two jobs can be under way at once.' : ''; };
  Y.build = function (w, c, k) {
    var q = w.clubs[c], u = Y.upgrade(q, k), mine = c === w.you.club;
    if (Y.busy(q, k)) return Y.busy(q, k);
    if ((mine ? Y.pot(w) : Y.can(w, c)) < u.cost) return 'The club does not have the money.';
    if (mine) Y.spend(w, 'works', u.cost); else Y.book(w, c, 'works', -u.cost);
    q.works.push({ k: k, to: u.to, left: u.weeks, of: u.weeks });
    return '';
  };

  /* How far into the red the bank lets a club go. Gates and
     your sponsor pay from August to May and wages go out all year, so a dip in
     the summer is normal. */
  Y.credit = function (w, c) { return W.round(Y.expect(w, c) * 0.15); };
  /* The most a club can pay today: what it has and what the bank will lend. */
  Y.can = function (w, c) { return w.clubs[c].cash + Y.credit(w, c); };

  /* ---------- What you can spend ---------- */

  /* One amount pays for everything you choose: men, contracts, buildings and
     scouting trips. The board sets it every July, as money (q.fees) and a wage
     bill (q.bill). A pound a week is 52 a year, so here the two are one, and
     whatever you spend comes off q.fees. That may go below nothing, when it is
     the wage bill that had the room. */
  function room(w) { var q = W.mine(w); return q.fees + (q.bill - paying(w, q.id)) * 52; }
  /* Pay days from now until then. */
  Y.weeks = function (w, day) { return Math.max(0, Math.floor(day / 7) - Math.floor(w.day / 7)); };
  Y.june = function (w) { return (W.season(w) + 1) * W.YEAR; };
  /* Wages you have promised this season and not paid yet: p.due = [[a week, until], ...]. */
  Y.owing = function (w, p) { return (p.due || []).reduce(function (n, d) { return n + d[0] * Y.weeks(w, d[1]); }, 0); };
  function owing(w) { return W.squad(w, w.you.club).reduce(function (s, p) { return s + Y.owing(w, p); }, 0); }
  /* It is never more than the club could really pay. Both sides fall by the
     whole price when you buy, so it does too. more: how it would be after
     something, as { cash, room }. */
  Y.pot = function (w, more) { var x = more || { cash: 0, room: 0 }; return Math.max(0, Math.floor(Math.min(Y.can(w, w.you.club) - owing(w) + x.cash, room(w) + x.room))); };
  /* Is it the bank that holds it back? Then this is what the board would allow. */
  Y.held = function (w) { var v = Math.floor(room(w)); return v > Y.pot(w) ? v : 0; };
  Y.spend = function (w, k, v) { var q = W.mine(w); Y.book(w, q.id, k, -v); q.fees -= v; };
  /* A man has signed for this much a week more, until that day. A wage takes a
     year out of the amount by itself; for a shorter time the rest goes back. */
  Y.hired = function (w, p, week, until) { if (week > 0) (p.due = p.due || []).push([week, until]); W.mine(w).fees += week * (52 - Y.weeks(w, until)); };
  /* What the club saves on him if he goes today, a year of it at most, and the
     same the other way round: it is not a year if his contract ends in June. */
  Y.saves = function (w, p) { return p.wage * (p.until > W.season(w) ? 52 : Y.weeks(w, Y.june(w))); };
  Y.gone = function (w, p, week, saves) { delete p.due; W.mine(w).fees -= week * 52 - saves; };

  /* ---------- Every Monday ---------- */

  Y.weekly = function (w) {
    var done = [], r = W.rng(w), me = W.mine(w);
    // your books as they stand this Monday and stood the last, for Y.lastWeek
    if (me) { me.wk0 = me.wk || null; me.wk = { d: w.day, c: me.cash, b: Object.assign({}, me.book) }; }
    w.clubs.forEach(function (q) {
      Y.book(w, q.id, 'wages', -Y.wages(w, q.id)); Y.book(w, q.id, 'staff', -Y.staff(w, q.id) / 52);
      // your own sponsor pays by the match
      if (q.id !== w.you.club) Y.book(w, q.id, 'spon', Y.sponsor(q.rep) / 52);
      Y.book(w, q.id, 'tv', (q.div < 0 ? Y.away(q.rep) * Y.AIR : Y.TV[q.div]) / 52);
      q.works = q.works.filter(function (x) { if (--x.left > 0) return true; q.fac[x.k] = x.to; if (q.id === w.you.club) done.push(x); return false; });
      // fans drift back to an even temper, and prices nudge them
      q.mood = Math.round(clamp(q.mood + (58 - q.mood) * 0.02, 5, 99) * 10) / 10;
      // computer clubs put spare money into bricks
      if (q.id !== w.you.club && w.day % 28 === 0 && !q.works.length && q.cash > Y.expect(w, q.id) * 0.22) {
        var k = r.pick(['tr', 'yo', 'md', 'seats']), u = Y.upgrade(q, k), cap = clamp(2 + (q.rep - 52) / 3.1, 1, 10);
        if (u && u.cost < (q.cash - Y.expect(w, q.id) * 0.12) * 0.6 && (k === 'seats' ? q.fac.seats < 7500 * exp((q.rep - 54) * 0.066) * 1.05 : q.fac[k] < cap)) Y.build(w, q.id, k);
      }
    });
    return done;
  };
  /* Instalments that fall due today. */
  Y.dues = function (w) {
    var left = [];
    w.owed.forEach(function (o) { if (o.d > w.day) { left.push(o); return; } Y.book(w, o.f, 'fees', -o.v); Y.book(w, o.t, 'sales', o.v); });
    if (left.length !== w.owed.length) w.owed = left;
  };

  /* Share out the season's prizes. */
  Y.prizes = function (w) {
    C.divs(w).forEach(function (d) { C.table(w, 'L' + d).forEach(function (t, i) { Y.book(w, t.c, 'prize', Y.finish(w, d, i + 1)); }); });
    C.LANDS.forEach(function (n) { C.table(w, n).forEach(function (t, i) { Y.book(w, t.c, 'prize', Y.place(w, n, i + 1)); }); });
  };
  Y.cupMoney = function (w, f) {
    var k = C.land(f.c) ? Y.cupSize(w, C.land(f.c)) : 1;
    if (C.isCup(f.c)) { Y.book(w, f.w, 'prize', Math.round(Y.CUPS.CUP[f.rd] * k)); if (f.rd === 4) Y.book(w, f.w === f.h ? f.a : f.h, 'prize', Math.round(Y.CUPS.CUPL * k)); }
    else if (f.c === 'MER') {
      var m = Y.CUPS.MER;
      if (f.g !== undefined) { if (f.s[0] === f.s[1]) { Y.book(w, f.h, 'prize', m.D); Y.book(w, f.a, 'prize', m.D); } else Y.book(w, f.s[0] > f.s[1] ? f.h : f.a, 'prize', m.W); if (f.rd === 0) { Y.book(w, f.h, 'prize', m.G); Y.book(w, f.a, 'prize', m.G); } }
      else if (f.leg !== 1) { if (f.rd === 'F') { Y.book(w, f.w, 'prize', m.C); Y.book(w, f.w === f.h ? f.a : f.h, 'prize', m.F); } else { Y.book(w, f.w, 'prize', f.rd === 'QF' ? m.SF : m.F * 0.5); Y.book(w, f.w === f.h ? f.a : f.h, 'prize', f.rd === 'QF' ? m.QF : m.SF); } }
    }
  };

  /* Budgets for the year. For computer clubs, and as the board's offer to you:
     the part of what the club has to spare that it lets you have, by target. */
  Y.SHARE = [0.55, 0.85, 1];
  Y.budget = function (w, c, bold) {
    var q = w.clubs[c], e = Y.expect(w, c), bill = Y.wages(w, c), k = bold === undefined ? 1 : [0.86, 1, 1.18][bold + 1];
    var spare = q.cash - bill * 7 - w.owed.reduce(function (s, o) { return s + (o.f === c ? o.v : o.t === c ? -o.v * 0.8 : 0); }, 0);
    // your board always finds something to spend, more if you promise more; it has to do for buildings too
    if (bold !== undefined) spare = q.cash > -e * 0.1 ? Math.max(spare * Y.SHARE[bold + 1], e * [0.05, 0.11, 0.2][bold + 1]) : 0; else spare *= 0.62;
    return { bill: Math.round(Math.max(e * 0.565 / 52 * (0.94 + 0.06 * k), Math.min(bill * 1.02, e * 0.70 / 52)) * (q.cash < 0 ? 0.82 : 1)), fees: spare > 0 ? W.round(spare) : 0 };
  };
  Y.newYear = function (w) {
    w.clubs.forEach(function (q) {
      q.last = q.book; q.book = {}; if (q.wk) { q.wk = { d: w.day, c: q.cash, b: {} }; q.wk0 = null; }
      if (q.id !== w.you.club) {
        // somebody rich turns up before a club goes under
        var e = Y.expect(w, q.id);
        if (q.cash < -e * 0.35) Y.book(w, q.id, 'other', -q.cash + e * 0.05);
        // and owners take their share out of a club that cannot spend it
        if (q.cash > e * 0.36) Y.book(w, q.id, 'other', -(q.cash - e * 0.36) * 0.7);
        var b = Y.budget(w, q.id); q.bill = b.bill; q.fees = b.fees; q.spon = null;
      }
    });
  };

  /* What came in and went out in the last whole week, Monday to Sunday: a line
     of the books at a time, [[key, what, how much], ...] with nothing left out
     that moved, and what that did to the bank. null until two Mondays running
     have been seen, and for the week in which the books start again. */
  Y.lastWeek = function (w) {
    var q = W.mine(w), a = q && q.wk0, b = q && q.wk, sum = 0, l;
    if (!a || !b || b.d - a.d !== 7) return null;
    l = Y.LINES.map(function (x) { var v = (b.b[x[0]] || 0) - (a.b[x[0]] || 0); sum += v; return [x[0], x[1], v]; }).filter(function (x) { return x[2]; });
    // the bank is what counts: anything the lines do not account for is said too
    if (b.c - a.c !== sum) l.push(['', 'Other', b.c - a.c - sum]);
    return { l: l, sum: b.c - a.c, from: a.d };
  };

  /* ---------- The name on the shirts ---------- */

  /* Three deals to choose from: the same every match, one that pays for
     results, or three years with something to spend today. Each pays by the
     match; what comes on top of that is yours to spend at once. The
     better known you are yourself, the more they all offer, and whoever was on
     the shirts last season pays to stay if it went well.
     { n: name, per: a match, win: a win, at: place, end: for finishing there,
       now: on signing, yrs: years left, v: about what a season brings } */
  var MAKERS = ['Hexley Tools', 'Lumo Lamps', 'Fipwell Bread', 'Tandry Bikes', 'Orbel Radio', 'Quillfish', 'Volt & Vane', 'Fernwax', 'Northglow', 'Pebblebank', 'Otterly Tea', 'Marrowby Paint'];
  Y.fame = function (w) { var q = W.mine(w); return clamp(1 + (w.you.rep / q.rep - 0.75) * 0.9, 0.9, 1.3); };
  Y.offers = function (w, n) { var v = Y.sponsor(W.mine(w).rep) * Y.fame(w); return [deal(w, n[0], v, 1), deal(w, n[1], v, 1, 'win'), deal(w, n[2], v, 3)]; };
  Y.sponsors = function (w, r) {
    var q = W.mine(w), v = Y.sponsor(q.rep) * Y.fame(w), n = r.shuffle(MAKERS.slice()), was = q.spon, l = Y.offers(w, n);
    if (was && was.n) {
      l.forEach(function (x, i) { if (x.n === was.n) x.n = n[3 + i]; });
      if (was.ok) { l[0].n = was.n; l[0].now = Y.stay(w); l[0].same = 1; }
    }
    return l;
  };
  /* How many matches count: the league, and a cup tie or two. */
  function games(w, c) { return home(w, c) * 2 + 2; }
  function deal(w, name, v, yrs, by) {
    var q = W.mine(w), n = games(w, q), out = { n: name, yrs: yrs }, size = C.size(w, C.comp(w, q.id));
    if (by) {
      out.per = W.round(v * 0.62 / n); out.win = W.round(v * 0.72 / n);
      out.at = clamp(Y.rank(w, q.id) - 1, 1, size - 2); out.end = W.round(v * 0.25);
    } else out.per = W.round(v * (yrs > 1 ? 0.95 : 1) / n);
    if (yrs > 1) out.now = W.round(v * 0.14);
    out.v = out.per * n;
    return out;
  }
  Y.sign = function (w, o) { var q = W.mine(w); q.spon = Object.assign({ on: w.day }, o); delete q.spon.same; if (o.now) extra(w, o.now); };
  /* On top of the pay for each match: into the bank, and yours to spend. */
  function extra(w, v) { var q = W.mine(w); Y.book(w, q.id, 'spon', v); q.fees = Math.round(q.fees + v); }
  /* After one of your matches: what they paid, [for playing, for winning]. */
  Y.paid = function (w, won) {
    var s = W.mine(w).spon; if (!s || !s.per) return null;
    Y.book(w, w.you.club, 'spon', s.per); if (won && s.win) extra(w, s.win);
    return [s.per, won && s.win ? s.win : 0];
  };
  /* When the final table is in. Returns what a good finish brought. */
  Y.bonus = function (w, place, ok) {
    var s = W.mine(w).spon; if (!s) return 0;
    s.ok = ok ? 1 : 0;
    if (!s.end || place > s.at) return 0;
    extra(w, s.end); return s.end;
  };

  /* ---------- The board ---------- */

  /* Where a club ought to finish, going by its size. */
  Y.rank = function (w, c) { var q = w.clubs[c], n = 1, k = C.comp(w, c); w.clubs.forEach(function (x) { if (x.id !== c && x.rep > q.rep && C.comp(w, x.id) === k) n++; }); return n; };
  /* What a board can ask for, the hardest first: [the place, in words]. */
  var AIMS = [
    [[1, 'Win the title'], [4, 'Finish in the top four'], [6, 'Finish in the top half'], [8, 'Finish in mid-table'], [10, 'Stay up']],
    [[1, 'Win the division'], [2, 'Win promotion'], [4, 'Challenge for promotion'], [6, 'Finish in mid-table'], [8, 'Stay up']],
    [[1, 'Win the division'], [2, 'Win promotion'], [4, 'Challenge for promotion'], [6, 'Finish in mid-table'], [8, 'Stay clear of the bottom']]
  ], OLD = [
    [[1, 'Win the title'], [4, 'Finish in the top four'], [8, 'Finish in the top half'], [10, 'Stay up']],
    [[1, 'Win the division'], [2, 'Win promotion'], [6, 'Stay in the Second Division'], [10, 'Finish in the top ten'], [14, 'Stay clear of the bottom']]
  ], LAND = {
    // abroad, by the size of the league: nobody goes down, so the least a board asks is not to be last
    8: [[1, 'Win the title'], [2, 'Finish in the top two'], [4, 'Finish in the top half'], [6, 'Finish in the top six'], [7, 'Stay off the bottom']],
    6: [[1, 'Win the title'], [2, 'Finish in the top two'], [3, 'Finish in the top half'], [5, 'Stay off the bottom']],
    4: [[1, 'Win the title'], [2, 'Finish in the top two'], [3, 'Stay off the bottom']]
  };
  /* q: the club. */
  Y.aims = function (w, q) { return q.div < 0 ? LAND[C.size(w, C.comp(w, q.id))] : (C.stakes(w, q.div).old ? OLD : AIMS)[q.div]; };
  Y.goals = function (w) {
    var q = W.mine(w), l = Y.aims(w, q), n = Y.rank(w, q.id) + 1, at = 0, out = [];
    while (at < l.length - 1 && n > l[at][0]) at++;
    // where there is nothing lower to aim for, the lowest is what they expect
    [0, -1, 1].forEach(function (b) { var i = clamp(at - b, 0, l.length - 1), g = { bold: b, place: l[i][0], t: l[i][1], b: Y.budget(w, q.id, b) }; if (!out.some(function (o) { return o.place === g.place; })) out.push(g); });
    return out.sort(function (a, b) { return a.bold - b.bold; });
  };
  /* The wage bill that goes with a target: never less than your men earn already. */
  Y.bill = function (w, g) { return Math.max(g.b.bill, Y.wages(w, w.you.club)); };
  /* cup: the round the board would like in the cup. Abroad, where a cup has three rounds at most, that is the semi-final (2) or the final (3). */
  Y.setGoal = function (w, g) { var q = W.mine(w); w.you.goal = { place: g.place, bold: g.bold, t: g.t, s: W.season(w), cup: q.div < 0 ? (Y.rank(w, q.id) < 3 || C.size(w, C.comp(w, q.id)) < 5 ? 3 : 2) : q.rep > 72 ? 3 : q.rep > 62 ? 2 : 1 }; q.bill = Y.bill(w, g); q.fees = g.b.fees + (q.spon && q.spon.now && q.spon.on >= W.season(w) * W.YEAR ? q.spon.now : 0); w.you.conf = clamp(w.you.conf + [3, 0, -2][g.bold + 1], 30, 90); };

  Y.word = function (v) { return v >= 80 ? 'Delighted' : v >= 62 ? 'Pleased' : v >= 45 ? 'Satisfied' : v >= 30 ? 'Worried' : v >= 16 ? 'Losing patience' : 'About to act'; };
  /* The stands, in a word (a club's mood). */
  Y.fans = function (v) { return v >= 78 ? 'Singing' : v >= 63 ? 'Happy' : v >= 48 ? 'Content' : v >= 34 ? 'Grumbling' : 'Angry'; };
  /* How the name on your shirts sees the season, 0 to 100: by the table and
     your target, which is what decides in July whether they pay to stay
     (Y.bonus, Y.sponsors). Y.STAY and over: they would. null while there is
     nothing to go by: no sponsor, no target, or no league match played. */
  Y.STAY = 58;
  Y.backer = function (w) {
    var q = W.mine(w), g = w.you.goal;
    if (!q || !q.spon || !g || !C.begun(w, C.comp(w, q.id))) return null;
    return clamp(Y.STAY + (g.place - C.place(w, q.id)) * 2.6 * step(w, q), 5, 99);
  };
  Y.backerWord = function (v) { return v === null ? 'Hopeful' : v >= 68 ? 'Delighted' : v >= Y.STAY ? 'Pleased' : v >= 47 ? 'Uneasy' : 'Unhappy'; };
  /* What they would pay on signing to stay another year, if it ends well. */
  Y.stay = function (w) { return W.round(Y.sponsor(W.mine(w).rep) * Y.fame(w) * 0.08); };

  /* How strong a side is, for working out what was expected. */
  function might(w, c) { var men = W.squad(w, c).map(function (p) { return p.r; }).sort(function (a, b) { return b - a; }).slice(0, 14); return men.reduce(function (s, v) { return s + v; }, 0) / (men.length || 1); }
  Y.might = might;
  Y.odds = function (w, f) { return 1 / (1 + exp(-(might(w, f.h) - might(w, f.a) + (f.n ? 0 : 2.6)) / 7.5)); };

  /* A result, seen from the boardroom and the stands. */
  Y.felt = function (w, f) {
    if (f.c === 'FR') return;
    var e = Y.odds(w, f), got = f.s[0] > f.s[1] ? 1 : f.s[0] < f.s[1] ? 0 : 0.5, big = W.derby(f.h, f.a) ? 1.6 : 1, k = C.isCup(f.c) ? 0.8 : f.c === 'MER' ? 0.9 : 1, you = w.you;
    [[f.h, got - e], [f.a, e - got]].forEach(function (q) {
      var c = w.clubs[q[0]]; c.mood = Math.round(clamp(c.mood + q[1] * 5.5 * big, 5, 99) * 10) / 10;
      if (q[0] === you.club) { you.conf = clamp(you.conf + q[1] * 5.2 * k * big + (got === 0.5 ? 0.15 : 0), 0, 100); you.rep = clamp(you.rep + q[1] * 0.16, 10, 99); }
      else c.boss.hot = clamp(c.boss.hot * 0.985 - q[1] * 5, -30, 60);
    });
  };

  /* A place counts for more in a small division than in one of sixteen. */
  function step(w, q) { return 16 / C.size(w, C.comp(w, q.id)); }

  /* Monday morning in the boardroom. Returns '', 'warn' or 'sack'. */
  Y.board = function (w) {
    var you = w.you, q = W.mine(w), g = you.goal, t;
    if (!q) return '';
    if (g && C.begun(w, C.comp(w, q.id))) {
      t = clamp(58 + (g.place - C.place(w, q.id)) * 2.6 * step(w, q) + (q.mood - 58) * 0.2, 6, 92);
      you.conf += (t - you.conf) * 0.035;
    }
    if (q.cash < -Y.credit(w, q.id)) you.conf -= 0.9;
    you.conf = Math.round(clamp(you.conf, 0, 100) * 10) / 10;
    if (you.conf < 9 && w.day - you.since > 70) return 'sack';
    if (you.conf < 24 && !you.warn) { you.warn = 1; return 'warn'; }
    if (you.conf > 40) you.warn = 0;
    return '';
  };

  /* The verdict at the end of the season. Returns { t, d: change }. */
  Y.verdict = function (w) {
    var you = w.you, g = you.goal, q = W.mine(w), n, d, cup, k;
    if (!q || !g) return null;
    k = step(w, q);
    n = C.place(w, q.id); cup = C.cupRun(w, q.id);
    d = n <= g.place ? 12 + Math.min(8, (g.place - n) * 1.5 * k) + (g.bold > 0 ? 5 : 0) : -Math.min(30, 7 + (n - g.place) * 3.2 * k);
    if (cup.n === 5) d += 14; else if (cup.n > g.cup) d += 4;
    if (w.mer.won === q.id) d += 20;
    you.conf = clamp(Math.round(you.conf + d), 0, 100); you.rep = clamp(you.rep + d * 0.22, 10, 99);
    return { place: n, d: d, ok: n <= g.place, t: n <= g.place ? 'You were asked to ' + low(g.t) + ' and came ' + nth(n) + '. The board are ' + (d > 18 ? 'thrilled.' : 'pleased.') : 'You were asked to ' + low(g.t) + ' and came ' + nth(n) + '. The board expected more.' };
  };
  function low(t) { return t.charAt(0).toLowerCase() + t.slice(1); }
  function nth(n) { var t = n % 100; return n + (t > 10 && t < 14 ? 'th' : ['th', 'st', 'nd', 'rd'][n % 10] || 'th'); }
  Y.nth = nth;

  /* Reputation follows results, slowly. Once a year. */
  Y.renown = function (w) {
    var old = C.divs(w).length < 3;
    C.divs(w).forEach(function (d) {
      C.table(w, 'L' + d).forEach(function (t, i) {
        var c = w.clubs[t.c], want = old ? [80 - i * 1.15, 65.5 - i * 0.85][d] : [80 - i * 1.2, 68 - i * 0.95, 61.5 - i * 0.8][d];
        c.rep = Math.round(clamp(c.rep + clamp((want - c.rep) * 0.12, -1.5, 1.5) + (c.base - c.rep) * 0.05 + (w.cup.won === c.id ? 0.7 : 0) + (w.mer.won === c.id ? 1 : 0), 48, 88) * 100) / 100;
      });
    });
    // abroad a place is worth what the club that is that big in its league is: the champions grow towards its biggest
    C.LANDS.forEach(function (n) {
      var t = C.table(w, n), size = t.map(function (r) { return w.clubs[r.c].base; }).sort(function (a, b) { return b - a; }), cup = (w.cups || {})[n];
      t.forEach(function (r, i) { var c = w.clubs[r.c]; c.rep = Math.round(clamp(c.rep + clamp((size[i] - c.rep) * 0.12, -1.5, 1.5) + (c.base - c.rep) * 0.05 + (cup && cup.won === c.id ? 0.5 : 0) + (w.mer.won === c.id ? 1 : 0), 40, 90) * 100) / 100; });
    });
  };

  /* ---------- Jobs ---------- */

  /* Other clubs lose patience too. Returns [{ c, was, now }]. */
  Y.sackings = function (w) {
    var r = W.rng(w), out = [];
    if (W.sday(w) < 100 || W.sday(w) > 325) return out;
    w.clubs.forEach(function (c) {
      if (c.id === w.you.club || w.day - c.boss.on < 120) return;
      if (c.boss.hot > 17 && r.chance(0.10 + (c.boss.hot - 17) * 0.012)) { var was = c.boss, n = W.person0(r, r.chance(0.8) ? FL.CLUBS[c.id].nation : r.pick(FL.NATIONS)); c.boss = { f: n.first, l: n.last, on: w.day, hot: 0 }; c.mood = Math.min(99, c.mood + 6); out.push({ c: c.id, was: was, now: c.boss }); }
    });
    return out;
  };
  /* Clubs that would have you, best first: from any country, but two in three
     from the one you last worked in, where you are known. */
  Y.suitors = function (w, n, low) {
    var you = w.you, r = W.rng(w), sp = you.spells[you.spells.length - 1], land = sp ? FL.CLUBS[sp.c].nation : FL.HOME, out = [], near, far;
    var l = w.clubs.filter(function (c) { return c.id !== you.club && c.rep <= you.rep + 14 && (low || c.rep > you.rep - 4); });
    if (l.length < n) l = w.clubs.filter(function (c) { return c.id !== you.club; }).sort(function (a, b) { return a.rep - b.rep; }).slice(0, 6);
    l = r.shuffle(l); near = l.filter(function (c) { return FL.CLUBS[c.id].nation === land; }); far = l.filter(function (c) { return FL.CLUBS[c.id].nation !== land; });
    while (out.length < n && near.length + far.length) out.push((near.length && (!far.length || r.chance(0.66)) ? near : far).shift());
    return out.sort(function (a, b) { return b.rep - a.rep; }).map(function (c) { return c.id; });
  };
  /* Pack your things: the spell goes in the book. */
  Y.leave = function (w, why) {
    var you = w.you, q = W.mine(w), sp = you.spells[you.spells.length - 1];
    if (!q) return;
    if (sp && sp.to === null) { sp.to = w.day; sp.why = why; }
    q.spon = null; q.boss = W.person0(W.rng(w), FL.CLUBS[q.id].nation); q.boss = { f: q.boss.first, l: q.boss.last, on: w.day, hot: 0 };
    var b = Y.budget(w, q.id); q.bill = b.bill; q.fees = b.fees;
    W.squad(w, q.id).forEach(function (p) { delete p.due; p.vow = null; p.sulk = 0; p.lift = 0; });
    w.deals = []; delete w.late; you.club = -1; you.goal = null; you.know = {}; you.eyes = []; you.trips = []; FL.Market.seek(w); delete you.finds; you.stars = []; you.plans = []; you.warn = 0;
  };
  Y.join = function (w, c) {
    var you = w.you, q = w.clubs[c];
    if (you.club >= 0) Y.leave(w, 'Moved to ' + W.name(w, c));
    you.club = c; you.since = w.day; you.conf = 60; you.warn = 0; you.offers = [];
    you.rep = Math.max(you.rep, Math.round(q.rep * 0.75));
    you.spells.push({ c: c, from: w.day, to: null, p: 0, w: 0, d: 0, l: 0, gf: 0, ga: 0, cups: 0 });
    you.eyes = []; you.trips = []; FL.Market.seek(w);
    q.fac.sc = Math.max(q.fac.sc, W.sc(w, c));      // a club that has come up in the world has better ones by now
    q.xi = []; q.bench = []; q.take = { corner: 0, freekick: 0, penalty: 0 }; q.tac = FL.Tactics.create(q.tac.formation); q.boss = { f: you.f, l: you.l, on: w.day, hot: 0 };
    W.squad(w, c).forEach(function (p) { p.list = 0; p.talk = -99; p.want = ''; });
    var l = W.squad(w, c).filter(function (p) { return !p.loan && W.age(w, p) > 24; }).sort(function (a, b) { return b.per.pro + b.per.loy + b.r * 0.4 - (a.per.pro + a.per.loy + a.r * 0.4); });
    q.cap = l[0] ? l[0].id : 0;
  };
})(typeof window !== 'undefined' ? window : globalThis);
