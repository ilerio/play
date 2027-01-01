/* Youth scouts: a scout goes to a country for a few months and writes home
   every four weeks about the boys he has seen. You sign a boy, turn him down,
   or wait while the numbers get closer, and then another club may have him
   first. How good he is goes by the level of your scouts (M.skill).

   Trips are in w.you.trips: { at, of: weeks, weeks: gone, n: boys found,
   pos: who he looks for, '' for anybody }.
   Boys nobody has signed yet live in w.you.finds and not among the players:
   { p, k: how well he is known 0 to 100, from, weeks: known for }. */
(function (root) {
  'use strict';
  var FL = root.FL = root.FL || {};
  var V = FL.Youth = {}, W = FL.World, M = FL.Market, Y = FL.Money, clamp = FL.clamp;

  V.AWAY = 2;           // scouts who can be out looking for boys at once
  V.PLACES = 16;        // with this many boys in the academy there is no room for another
  V.EVERY = 4;          // weeks between two letters home
  V.STAY = 16;          // weeks a boy waits for your answer
  V.TRIPS = [{ v: 13, t: '3 months' }, { v: 26, t: '6 months' }, { v: 39, t: '9 months' }];
  /* Where he can go, the nearest first. Boys of every position are found
     everywhere: who he looks for is yours to say (V.LOOK). What a country
     changes is the price and the talent: the further, the dearer and the
     likelier a star. cost: what a year of it would take of all the club
     earns. star: the chance of one in each letter home, for a scout with two
     stars. Until 1 January 2027 six of them were each known for a position
     and were otherwise the same. */
  V.LANDS = [
    { v: 'England', t: 'England', say: 'Close to home.', cost: 0.012, star: 0.005 },
    { v: 'Norway', t: 'Norway', say: '', cost: 0.018, star: 0.007 },
    { v: 'Germany', t: 'Germany', say: '', cost: 0.022, star: 0.0085 },
    { v: 'Spain', t: 'Spain', say: '', cost: 0.026, star: 0.0098 },
    { v: 'Italy', t: 'Italy', say: '', cost: 0.03, star: 0.011 },
    { v: 'Serbia', t: 'Serbia', say: '', cost: 0.034, star: 0.0122 },
    { v: 'France', t: 'France', say: '', cost: 0.039, star: 0.014 },
    { v: 'Nigeria', t: 'Nigeria', say: 'The furthest, and the most talent.', cost: 0.045, star: 0.016 }
  ];
  V.land = function (v) { return V.LANDS.filter(function (x) { return x.v === v; })[0]; };
  /* Who he can be told to look for. Anybody, unless you say. */
  V.LOOK = [{ v: '', t: 'Anybody' }].concat(['GK', 'CB', 'FB', 'CM', 'WM', 'ST'].map(function (k) { return { v: k, t: FL.POS_NAME[k] + 's' }; }));
  /* A scout who left before that looks for what his country was known for. */
  var WAS = { Spain: 'CM', Italy: 'FB', France: 'WM', Germany: 'GK', Serbia: 'ST', Norway: 'CB' };
  /* The position he is after, or '' for anybody. */
  V.want = function (t) { return t.pos === undefined ? WAS[t.at] || '' : t.pos; };

  /* ---------- Sending him ---------- */

  V.finds = function (w) { return w.you.finds || []; };
  V.cost = function (w, land, weeks) { return W.round(Y.expect(w, w.you.club) * land.cost * weeks / 52); };
  function luck(w, land) { return land.star * (0.7 + 0.15 * M.skill(w)); }
  /* The chance that a whole trip turns up a star. */
  V.odds = function (w, land, weeks) { return 1 - Math.pow(1 - luck(w, land), Math.floor(weeks / V.EVERY)); };
  function poor(w, v) { return Y.pot(w) < v; }
  V.poor = poor;

  /* Returns what is in the way, or '' if he has gone. pos: who to look for,
     nothing for anybody. */
  V.send = function (w, land, weeks, pos) {
    var v = V.cost(w, land, weeks);
    if (w.you.trips.length >= V.AWAY) return 'Two scouts can be away looking for boys at once.';
    if (poor(w, v)) return 'The club does not have the money.';
    Y.spend(w, 'youth', v);
    w.you.trips.push({ at: land.v, of: weeks, weeks: 0, n: 0, pos: pos || '' });
    return '';
  };
  V.recall = function (w, t) { w.you.trips = w.you.trips.filter(function (x) { return x !== t; }); };
  // letters are written on Mondays
  function monday(w) { return w.day + 7 - w.day % 7; }
  V.home = function (w, t) { return monday(w) + (t.of - t.weeks - 1) * 7; };
  /* The day of his next letter, or 0 if he will be home before it. */
  V.letter = function (w, t) { var n = V.EVERY - t.weeks % V.EVERY; return t.weeks + n < t.of ? monday(w) + (n - 1) * 7 : 0; };

  /* ---------- What is known about a boy ---------- */

  /* Both are [low, high]. The truth is always inside, they only ever get
     narrower, and they end where your own coaches would begin. level: on the
     scale of a club's level, which is what the game reckons with. */
  V.now = function (w, f, level) { var wide = (100 - f.k) * 0.15, u = W.fixed(w, f.p.id, 'all'), r = level ? f.p.r : FL.shown(f.p.r, f.p.pos); return [Math.max(1, Math.round(r - wide * u)), Math.round(r + wide * (1 - u))]; };
  V.could = function (w, f, level) {
    var wide = 4 + Math.max(0, 22 - W.age(w, f.p)) * 1.4 + (100 - f.k) * 0.2, u = W.fixed(w, f.p.id, 'pot'), pot = level ? f.p.pot : FL.shown(f.p.pot, f.p.pos);
    return [Math.max(V.now(w, f, level)[0], Math.round(pot - wide * u)), Math.min(level ? 98 : 99, Math.round(pot + wide * (1 - u)))];
  };
  V.mid = function (w, f) { var q = V.could(w, f, true); return (q[0] + q[1]) / 2; };
  /* The day he gives his answer to somebody else. */
  V.until = function (w, f) { return monday(w) + (V.STAY - f.weeks - 1) * 7; };

  /* What his family and his first club want for him: more for a boy who looks
     good, and a share of what the club earns, so that a poor one can pay it. */
  V.fee = function (w, f) { return W.round(Y.expect(w, w.you.club) * 0.003 * (1 + Math.max(0, V.mid(w, f) - W.mine(w).rep) / 8)); };
  V.sign = function (w, f) {
    var v = V.fee(w, f), p = f.p;
    if (W.kids(w, w.you.club).length >= V.PLACES) return 'The academy is full. Give somebody a contract or let him go first.';
    if (poor(w, v)) return 'The club does not have the money.';
    Y.spend(w, 'youth', v);
    drop(w, f); p.club = p.home = w.you.club; p.came = w.day; p.met = 1; p.until = W.season(w) + 2;
    w.players[p.id] = p; W.moved();
    return '';
  };
  /* A line about him for a letter. */
  V.say = function (w, f) { var q = V.could(w, f); return W.full(f.p) + ', a ' + W.age(w, f.p) + '-year-old ' + FL.POS_NAME[f.p.pos].toLowerCase() + ', could reach ' + q[0] + ' to ' + q[1] + '.'; };
  function drop(w, f) { w.you.finds = V.finds(w).filter(function (x) { return x !== f; }); }
  V.refuse = drop;

  /* ---------- Every Monday ---------- */

  /* A boy he thinks is worth a letter. The hopeless ones he does not mention,
     nor anybody who is not what he was sent for. */
  function boy(w, r, land, star, pos) {
    var c = w.you.club, p, n = 0, lean = clamp(W.tide(w) * 1.5, -8, 10), o = { find: star, plus: M.skill(w) - 6, nat: land.v, pos: pos ? [pos] : null };
    do { p = W.kid(w, r, c, r.int(15, 16), lean, o); delete w.players[p.id]; } while (!star && p.pot < w.clubs[c].rep - 10 && ++n < 20);
    p.club = -1; W.moved();
    return { p: p, k: Math.round(10 + 8 * M.skill(w)), from: land.v, weeks: 0 };
  }
  /* Who else would want him: clubs about as good as he could be. */
  function rival(w, r, p) {
    var home = FL.Calendar.yours(w) || FL.HOME, l = w.clubs.filter(function (c) { return c.id !== w.you.club && FL.CLUBS[c.id].nation === home; }), near = l.filter(function (c) { return Math.abs(c.rep + 4 - p.pot) < 8; });
    return r.pick(near.length ? near : l).id;
  }

  /* Returns what there is to tell: { k: 'found', land, l }, { k: 'none', land },
     { k: 'home', land, n }, { k: 'taken', f, c } or { k: 'left', f, c }. */
  V.weekly = function (w) {
    var out = [], r = W.rng(w), rep;
    if (w.you.club < 0 || (!V.finds(w).length && !w.you.trips.length)) return out;
    rep = W.mine(w).rep;
    V.finds(w).slice().forEach(function (f) {
      var c, p = f.p;
      if (++f.weeks % V.EVERY) return;
      f.k = Math.min(100, Math.round(f.k + 20 + 6 * M.skill(w)));
      if (f.weeks < V.STAY && !r.chance(clamp(0.05 + (p.pot - rep) * 0.01, 0.04, 0.28))) return;
      // somebody else has him, and he grows up there. You can still follow him
      drop(w, f); c = rival(w, r, p);
      p.club = p.home = c; p.came = w.day; w.players[p.id] = p; w.you.know[p.id] = Math.round(f.k * 0.5); W.moved();
      out.push({ k: f.weeks < V.STAY ? 'taken' : 'left', f: f, c: c });
    });
    w.you.trips.slice().forEach(function (t) {
      var land = V.land(t.at), l = [], n, i, pos = V.want(t);
      t.weeks++;
      if (t.weeks >= t.of) { V.recall(w, t); out.push({ k: 'home', land: land, n: t.n }); return; }
      if (t.weeks % V.EVERY) return;
      if (r.chance(luck(w, land))) l.push(boy(w, r, land, true, pos));
      n = r.next() < 0.3 ? 0 : r.next() < 0.22 ? 2 : 1;
      for (i = 0; i < n && l.length < 2; i++) l.push(boy(w, r, land, false, pos));
      t.n += l.length; w.you.finds = V.finds(w).concat(l);
      out.push(l.length ? { k: 'found', land: land, l: l } : { k: 'none', land: land });
    });
    return out;
  };
})(typeof window !== 'undefined' ? window : globalThis);
