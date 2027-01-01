/* Fixtures, tables and cups.

   A fixture is { i, d: day, c: competition, rd: round, h, a, and once played
   s: [home, away], w: who went through }. Leagues are L0, L1 and L2, the national
   cup CUP, the continental cup MER, and friendlies FR. */
(function (root) {
  'use strict';
  var FL = root.FL = root.FL || {};
  var C = FL.Calendar = {}, W = FL.World;

  C.COMPS = { L0: 'English First Division', L1: 'English Second Division', L2: 'English Third Division', CUP: 'English Cup', MER: 'European Cup', FR: 'Friendly' };
  C.SHORT = { L0: 'First Division', L1: 'Second Division', L2: 'Third Division', CUP: 'English Cup', MER: 'European Cup', FR: 'Friendly' };

  /* ---------- The shape of a season, in days from 1 July ---------- */

  var SAT = 47, OFF = { 4: 1, 10: 1, 18: 1, 19: 1, 24: 1, 32: 1 };        // first Saturday, and the weekends without a match
  C.CUP = [{ d: SAT + 49, n: 'First round' }, { d: SAT + 91, n: 'Second round' }, { d: SAT + 147, n: 'Quarter-final' }, { d: SAT + 196, n: 'Semi-final' }, { d: 327, n: 'Final' }];
  C.GROUP = [79, 93, 107, 121, 135, 149];
  C.MER = { QF: [226, 233], SF: [268, 275], F: [331] };
  C.ROUND = { QF: 'Quarter-final', SF: 'Semi-final', F: 'Final' };
  C.SUMMER = [0, 63]; C.WINTER = [184, 214];
  C.INTAKE = 259; C.REVIEW = 333; C.LAST = 320;
  C.LEAGUE = [];
  for (var k = 0; k < 40; k++) if (!OFF[k] && !C.CUP.some(function (c) { return c.d === SAT + 7 * k; })) C.LEAGUE.push(SAT + 7 * k);

  /* Which transfer window is open, if any. */
  C.window = function (w) { var s = W.sday(w); return s <= C.SUMMER[1] ? 'summer' : s >= C.WINTER[0] && s <= C.WINTER[1] ? 'winter' : ''; };
  C.shuts = function (w) { var s = W.sday(w); return s <= C.SUMMER[1] ? C.SUMMER[1] - s : s >= C.WINTER[0] && s <= C.WINTER[1] ? C.WINTER[1] - s : -1; };
  C.opens = function (w) { var s = W.sday(w); return s < C.WINTER[0] ? C.WINTER[0] - s : W.YEAR - s; };

  /* ---------- Making fixtures ---------- */

  /* Everybody plays everybody, home and away. */
  function robin(ids, r) {
    var t = r.shuffle(ids.slice()), n = t.length, out = [], rd, i, k;
    for (k = 0; k < n - 1; k++) {
      rd = [];
      for (i = 0; i < n / 2; i++) rd.push((i === 0 ? k % 2 : i % 2) ? [t[n - 1 - i], t[i]] : [t[i], t[n - 1 - i]]);
      out.push(rd); t.splice(1, 0, t.pop());
    }
    return out.concat(out.map(function (q) { return q.map(function (p) { return [p[1], p[0]]; }); }));
  }

  function add(w, day, comp, rd, h, a, more) {
    var f = Object.assign({ i: w.nn++, d: day, c: comp, rd: rd, h: h, a: a }, more);
    w.fx.push(f);
    return f;
  }

  /* ---------- The divisions ---------- */

  /* Clubs in a division, and the divisions there are. A career begun when
     there were two of sixteen plays its season out like that, and has three
     from the next 1 July. */
  C.size = function (w, div) { var n = 0; w.clubs.forEach(function (c) { if (c.div === div) n++; }); return n; };
  C.divs = function (w) { return C.size(w, 2) ? [0, 1, 2] : [0, 1]; };
  /* What the places are worth: the European Cup, a way up, a way down. old:
     the season in which two divisions become three. */
  C.stakes = function (w, div, old) {
    if (old === undefined) old = C.divs(w).length < 3;
    return { cup: div ? 0 : 4, up: div ? 2 : 0, down: old ? [6, 10][div] : div < 2 ? 2 : 0, old: old };
  };
  /* The same in words, for under a table. */
  C.fate = function (w, div) {
    var z = C.stakes(w, div), n = z.old ? ['six', 'ten'][div] : 'two';
    return (z.cup ? 'The top four play in next season\u2019s European Cup. ' : '') + (z.up ? 'The top two go up. ' : '') + (z.down ? 'The bottom ' + n + ' go down' + (z.old && div ? ' into the new Third Division' : '') + '.' : '');
  };
  /* Who goes where on 1 July: [{ c, from, to }]. */
  C.moves = function (w) {
    var out = [];
    C.divs(w).forEach(function (d) {
      var t = C.table(w, 'L' + d), z = C.stakes(w, d);
      t.slice(0, z.up).forEach(function (r) { out.push({ c: r.c, from: d, to: d - 1 }); });
      t.slice(t.length - z.down).forEach(function (r) { out.push({ c: r.c, from: d, to: d + 1 }); });
    });
    return out;
  };

  /* Everything that is known on 1 July. */
  C.begin = function (w) {
    var r = W.rng(w), y = W.season(w) * W.YEAR, you = w.you.club;
    w.fx = [];
    C.divs(w).forEach(function (div) {
      var ids = w.clubs.filter(function (c) { return c.div === div; }).map(function (c) { return c.id; }), all = robin(ids, r);
      // spread over the whole season, from the first weekend to the last
      all.forEach(function (rd, n) { var d = C.LEAGUE[Math.round(n * (C.LEAGUE.length - 1) / (all.length - 1))]; rd.forEach(function (p) { add(w, y + d, 'L' + div, n + 1, p[0], p[1]); }); });
    });
    w.cup = { rd: 0, left: w.clubs.filter(function (c) { return c.div >= 0; }).map(function (c) { return c.id; }), won: -1 };
    C.drawCup(w, r);
    C.drawGroups(w, r);
    if (you >= 0) friendlies(w, r, you);
    sort(w);
  };
  function sort(w) { w.fx.sort(function (a, b) { return a.d - b.d || a.i - b.i; }); }

  /* Two warm-up games for your side only. */
  function friendlies(w, r, you) {
    var y = W.season(w) * W.YEAR, me = w.clubs[you], near = w.clubs.filter(function (c) { return c.id !== you && c.div !== me.div && Math.abs(c.rep - me.rep) < 16; });
    [33, 40].forEach(function (d, n) { if (y + d >= w.day && near.length) { var o = near.splice(r.int(0, near.length - 1), 1)[0]; add(w, y + d, 'FR', 0, n ? o.id : you, n ? you : o.id); } });
  }
  C.friendlies = function (w) { w.fx = w.fx.filter(function (f) { return f.c !== 'FR' || f.s; }); friendlies(w, W.rng(w), w.you.club); sort(w); };

  C.drawCup = function (w, r) {
    var q = w.cup, t = r.shuffle(q.left.slice()), day = W.season(w) * W.YEAR + C.CUP[q.rd].d;
    for (var i = 0; i < t.length; i += 2) add(w, day, 'CUP', q.rd, t[i], t[i + 1], q.rd >= 3 ? { n: 1 } : null);
    sort(w);
  };

  /* Four groups of four: a home club in each, the strongest visitors apart. */
  C.drawGroups = function (w, r) {
    var y = W.season(w) * W.YEAR, home = (w.top && w.top.length === 4 ? w.top : w.clubs.filter(function (c) { return c.div === 0; }).sort(function (a, b) { return b.rep - a.rep; }).slice(0, 4).map(function (c) { return c.id; })).slice();
    var abroad = w.clubs.filter(function (c) { return c.div < 0; }).sort(function (a, b) { return b.rep - a.rep; }).map(function (c) { return c.id; }), g = [[], [], [], []], i, p;
    r.shuffle(home).forEach(function (c, n) { g[n].push(c); });
    for (p = 0; p < 3; p++) r.shuffle(abroad.slice(p * 4, p * 4 + 4)).forEach(function (c, n) { g[n].push(c); });
    w.mer = { g: g, at: 'G', left: [], won: -1 };
    for (i = 0; i < 4; i++) robin(g[i], r).forEach(function (rd, n) { rd.forEach(function (q) { add(w, y + C.GROUP[n], 'MER', n, q[0], q[1], { g: i }); }); });
  };

  /* Two-legged ties, or a one-off final. */
  function ties(w, at, pairs) {
    var y = W.season(w) * W.YEAR, days = C.MER[at];
    w.mer.at = at;
    pairs.forEach(function (p, n) {
      if (days.length === 1) { add(w, y + days[0], 'MER', at, p[0], p[1], { n: 1 }); return; }
      add(w, y + days[0], 'MER', at, p[1], p[0], { leg: 1, t: at + n }); add(w, y + days[1], 'MER', at, p[0], p[1], { leg: 2, t: at + n });
    });
    sort(w);
  }

  /* ---------- Tables ---------- */

  /* A league abroad as it stands: its clubs, the best placed first. Before a
     ball is kicked they stand in order of their names in the game. */
  C.away = function (w, nation) {
    var t = w.away || {};
    return w.clubs.filter(function (c) { return c.div < 0 && FL.CLUBS[c.id].nation === nation; }).map(function (c) { var q = t[c.id] || [0, 0, 0, 0, 0]; return { c: c.id, p: q[0] + q[1] + q[2], w: q[0], d: q[1], l: q[2], f: q[3], a: q[4], pts: q[0] * 3 + q[1], rep: c.rep }; })
      .sort(function (a, b) { return b.pts - a.pts || (b.f - b.a) - (a.f - a.a) || b.f - a.f || b.rep - a.rep || a.c - b.c; });
  };
  /* Where a club abroad stands in its league, from 1, or 0 before it has played. */
  C.awayPlace = function (w, c) { var l = C.away(w, FL.CLUBS[c].nation), i; for (i = 0; i < l.length; i++) if (l[i].c === c) return l[i].p ? i + 1 : 0; return 0; };
  /* The countries with a league, England first. */
  C.lands = function () { return Object.keys(FL.LEAGUES); };

  C.table = function (w, comp, group) {
    var by = {}, rows = [], ids = comp === 'MER' ? w.mer.g[group] : w.clubs.filter(function (c) { return 'L' + c.div === comp; }).map(function (c) { return c.id; });
    ids.forEach(function (c) { rows.push(by[c] = { c: c, p: 0, w: 0, d: 0, l: 0, f: 0, a: 0, pts: 0, run: [] }); });
    w.fx.forEach(function (x) {
      if (!x.s || x.c !== comp || (comp === 'MER' && x.g !== group)) return;
      [[x.h, x.s[0], x.s[1]], [x.a, x.s[1], x.s[0]]].forEach(function (q) {
        var t = by[q[0]]; if (!t) return;
        t.p++; t.f += q[1]; t.a += q[2];
        if (q[1] > q[2]) { t.w++; t.pts += 3; t.run.push('W'); } else if (q[1] === q[2]) { t.d++; t.pts++; t.run.push('D'); } else { t.l++; t.run.push('L'); }
      });
    });
    rows.sort(function (a, b) { return b.pts - a.pts || (b.f - b.a) - (a.f - a.a) || b.f - a.f || a.c - b.c; });
    return rows;
  };
  C.place = function (w, club) { var d = w.clubs[club].div, t, i; if (d < 0) return 0; t = C.table(w, 'L' + d); for (i = 0; i < t.length; i++) if (t[i].c === club) return i + 1; return 0; };

  /* ---------- Finding fixtures ---------- */

  C.today = function (w) { return w.fx.filter(function (f) { return f.d === w.day; }); };
  C.next = function (w, club) { for (var i = 0; i < w.fx.length; i++) if (!w.fx[i].s && w.fx[i].d >= w.day && (w.fx[i].h === club || w.fx[i].a === club)) return w.fx[i]; return null; };
  C.last = function (w, club, n) { return w.fx.filter(function (f) { return f.s && (f.h === club || f.a === club); }).slice(-(n || 5)); };
  C.of = function (w, club) { return w.fx.filter(function (f) { return f.h === club || f.a === club; }); };
  C.find = function (w, id) { for (var i = 0; i < w.fx.length; i++) if (w.fx[i].i === id) return w.fx[i]; return null; };
  C.knock = function (f) { return f.c === 'CUP' || (f.c === 'MER' && f.leg !== 1 && f.g === undefined); };
  C.roundName = function (f) {
    if (f.c === 'L0' || f.c === 'L1' || f.c === 'L2') return 'Round ' + f.rd;
    if (f.c === 'CUP') return C.CUP[f.rd].n;
    if (f.c === 'MER') return f.g !== undefined ? 'Group ' + 'ABCD'[f.g] + ', match ' + (f.rd + 1) : C.ROUND[f.rd] + (f.leg ? (f.leg === 1 ? ', first leg' : ', second leg') : '');
    return '';
  };
  /* The first leg's score, from the second leg's home side's point of view. */
  C.lead = function (w, f) {
    if (f.leg !== 2) return null;
    for (var i = 0; i < w.fx.length; i++) { var q = w.fx[i]; if (q.t === f.t && q.leg === 1 && q.c === 'MER' && q.s) return [q.s[1], q.s[0]]; }
    return null;
  };

  /* ---------- Moving the cups on ---------- */

  /* Called once a day's matches are all in. Returns what happened, for the
     news: [{ k: 'draw' | 'cup' | 'mer', ... }] */
  C.progress = function (w) {
    var out = [], day = w.day, r = W.rng(w), q = w.cup, m = w.mer, f, on;
    f = w.fx.filter(function (x) { return x.d === day && x.c === 'CUP'; });
    if (f.length && f.every(function (x) { return x.s; })) {
      q.left = f.map(function (x) { return x.w; });
      if (q.left.length === 1) { q.won = q.left[0]; q.lost = f[0].h === q.won ? f[0].a : f[0].h; out.push({ k: 'cup', c: q.won }); }
      else { q.rd++; C.drawCup(w, r); out.push({ k: 'draw', c: 'CUP' }); }
    }
    f = w.fx.filter(function (x) { return x.d === day && x.c === 'MER'; });
    if (f.length && f.every(function (x) { return x.s; })) {
      if (m.at === 'G') {
        if (f[0].rd === 5) {
          var t = [0, 1, 2, 3].map(function (g) { return C.table(w, 'MER', g); });
          m.left = []; t.forEach(function (g) { m.left.push(g[0].c, g[1].c); });
          // winners meet runners-up and play the second leg at home
          ties(w, 'QF', [[t[0][0].c, t[1][1].c], [t[1][0].c, t[0][1].c], [t[2][0].c, t[3][1].c], [t[3][0].c, t[2][1].c]]);
          out.push({ k: 'draw', c: 'MER' });
        }
      } else if (f[0].leg !== 1) {
        on = r.shuffle(f.map(function (x) { return x.w; })); m.left = on.slice();
        if (m.at === 'F') { m.won = on[0]; m.lost = f[0].h === m.won ? f[0].a : f[0].h; out.push({ k: 'mer', c: m.won }); }
        else { ties(w, m.at === 'QF' ? 'SF' : 'F', m.at === 'QF' ? [[on[0], on[1]], [on[2], on[3]]] : [[on[0], on[1]]]); out.push({ k: 'draw', c: 'MER' }); }
      }
    }
    return out;
  };

  /* How far a club got, in words and as a number (higher is further). */
  C.cupRun = function (w, club) {
    var n = -1, out = false;
    w.fx.forEach(function (x) { if (x.c === 'CUP' && (x.h === club || x.a === club)) { n = x.rd; if (x.s && x.w !== club) out = true; } });
    return { n: w.cup.won === club ? 5 : n, out: out, t: w.cup.won === club ? 'Winners' : n < 0 ? 'Not entered' : (out ? 'Out in the ' : 'Into the ') + C.CUP[n].n.toLowerCase() };
  };
  C.merRun = function (w, club) {
    if (!w.mer.g.some(function (g) { return g.indexOf(club) >= 0; })) return null;
    var best = 'G', i = { G: 0, QF: 1, SF: 2, F: 3 }, out = false;
    w.fx.forEach(function (x) { if (x.c === 'MER' && x.g === undefined && (x.h === club || x.a === club)) { if (i[x.rd] > i[best]) best = x.rd; if (x.s && x.w !== undefined && x.w !== club) out = true; } });
    if (best === 'G' && w.mer.at !== 'G') out = true;
    return { n: w.mer.won === club ? 4 : i[best], out: out, t: w.mer.won === club ? 'Winners' : (out ? 'Out in the ' : 'In the ') + (best === 'G' ? 'group stage' : C.ROUND[best].toLowerCase()) };
  };
})(typeof window !== 'undefined' ? window : globalThis);
