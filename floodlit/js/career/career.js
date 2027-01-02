/* The career itself, a day at a time, and on deadline day an hour at a time.

     w = FL.Career.create({ seed, first, last, club })
     FL.Career.day(w)      moves on until tomorrow, or says why it cannot:
         null                nothing to report, carry on
         { k: 'match', f }   your side play today: prepare(), then finish()
         { k: 'must', m }    a message needs an answer first
         { k: 'news' }       something has come in that you should see
         { k: 'hour', news } an hour of deadline day has gone by; news: it brought something that wants an answer

   Everything a day does is decided by the data and the random numbers inside
   it, so the same save always leads to the same tomorrow. */
(function (root) {
  'use strict';
  var FL = root.FL = root.FL || {};
  var K = FL.Career = {}, W = FL.World, C = FL.Calendar, P = FL.People, M = FL.Market, Y = FL.Money, N = FL.News, clamp = FL.clamp;

  K.create = function (o) {
    var w = W.create(o);
    w.clubs.forEach(function (q) { q.cash = W.round(Y.expect(w, q.id) * W.rng(w).range(0.10, 0.22)); });
    w.clubs.forEach(function (q) { var b = Y.budget(w, q.id); q.bill = Math.max(b.bill, Y.wages(w, q.id) * 1.02); q.fees = b.fees; if (q.id !== w.you.club) M.sort(w, q.id); });
    if (o.club >= 0) { w.you.club = -1; w.you.rep = Math.round(w.clubs[o.club].rep * 0.75); Y.join(w, o.club); }
    C.begin(w);
    if (o.club >= 0) K.boardroom(w, 'Welcome to ' + W.name(w, o.club), 'The office is yours, ' + w.you.f + '. The season starts on ' + W.when(C.LEAGUE[0]) + '. Until then you have two friendlies and an open transfer window.');
    return w;
  };

  /* The one card a season opens with: what has changed, your target, and a
     sponsor if you need one. The calendar waits for it. */
  K.boardroom = function (w, h, t) {
    var q = W.mine(w), need = !q.spon || q.spon.yrs < 1;
    return N.put(w, { k: 'board', h: h, t: t, c: q.id, act: { k: 'start', goal: 1, o: need ? Y.sponsors(w, W.rng(w)) : null }, stop: 1, must: 1 });
  };
  /* What there will be to spend with that target and that sponsor: what a
     sponsor pays on signing comes on top. board: what the board would allow, if
     the club had it. */
  K.funds = function (w, g, s, board) { var q = W.mine(w), now = s && s.now || 0; return Y.pot(w, { cash: board ? Infinity : now, room: g.b.fees + now - q.fees + (Y.bill(w, g) - q.bill) * 52 }); };
  /* Your answer: a target out of Y.goals, and which of the sponsors. */
  K.start = function (w, m, g, i) {
    var s = m.act.o && m.act.o[i];
    if (s) Y.sign(w, s);
    if (m.act.goal) Y.setGoal(w, g);
    m.done = 1; m.said = (m.act.goal ? 'Your target: ' + g.t.charAt(0).toLowerCase() + g.t.slice(1) + '. ' : '') + (s ? s.n + ' are on the shirts.' : '');
  };

  /* ---------- Teams ---------- */

  function man(p) { return { def: W.def(p), cond: p.cond, p: p }; }

  /* The eleven and seven your settings give today, with gaps filled by the
     next best man. { xi: [player or null], bench: [player], swaps: [text] } */
  K.lineup = function (w, c) {
    var q = w.clubs[c], fit = P.fit(w, c), slots = FL.FORMATIONS[q.tac.formation], used = {}, xi = [], swaps = [], i, p, n = 0;
    if (c !== w.you.club || q.xi.length !== 11) { var all = FL.Lineup.pick(fit.map(man), q.tac.formation); xi = all.xi.map(function (m) { return m && m.p; }); return { xi: patch(w, c, xi), bench: all.bench.map(function (m) { return m.p; }), swaps: [] }; }
    q.xi.forEach(function (id, k) { p = w.players[id]; xi[k] = p && p.club === c && !P.out(w, p) && !used[id] ? (used[id] = 1, p) : null; if (!xi[k] && p && p.club === c) n++; });
    q.bench.forEach(function (id) { p = w.players[id]; if (p && !used[id]) used[id] = p.club === c && !P.out(w, p) ? 2 : 0; });
    for (i = 0; i < 11; i++) if (!xi[i]) {
      var best = null, bs = -1;
      fit.forEach(function (f) { if (used[f.id] === 1) return; var v = FL.Lineup.worth(W.def(f), f.cond, slots[i]) + (used[f.id] === 2 ? 2 : 0); if (v > bs) { bs = v; best = f; } });
      if (best) { used[best.id] = 1; xi[i] = best; p = w.players[q.xi[i]]; swaps.push((p && p.club === c ? p.l + ' is out. ' : '') + best.l + ' comes in.'); }
    }
    var bench = q.bench.map(function (id) { return w.players[id]; }).filter(function (b) { return b && used[b.id] === 2; }), seen = {}; bench = bench.filter(function (b) { return seen[b.id] ? false : (seen[b.id] = 1); });
    if (bench.length < 7) FL.Lineup.bench(fit.filter(function (f) { return used[f.id] !== 1 && !seen[f.id]; }).map(man), 7 - bench.length).forEach(function (m) { if (bench.length < 7) bench.push(m.p); });
    return { xi: patch(w, c, xi), bench: bench.slice(0, 7), swaps: swaps };
  };
  /* Too few men? Boys from the academy make up the numbers. */
  function patch(w, c, xi) {
    if (xi.every(Boolean)) return xi;
    var kids = W.kids(w, c).slice().sort(function (a, b) { return b.r - a.r; });
    return xi.map(function (p) { return p || kids.shift() || null; });
  }

  /* A side as a match wants it. */
  K.side = function (w, c) {
    var q = w.clubs[c], l = K.lineup(w, c), id = W.club(w, c), t = Object.assign({}, q.tac, { roles: q.tac.roles.slice(), takers: {} }), k, r;
    for (k in q.take) t.takers[k] = q.take[k] ? l.xi.findIndex(function (p) { return p && p.id === q.take[k]; }) : -1;
    if (l.xi.some(function (p) { return !p; })) { r = new FL.Rng('spare' + w.day + '/' + c); }
    return {
      name: id.name, short: id.short, club: id, kit: id.kit, keeper: id.keeper, formation: q.tac.formation, tactics: t, cid: c,
      // a side that cannot raise eleven borrows a local lad for the day
      players: l.xi.map(function (p, i) { if (p) return W.def(p); var n = FL.makeName(r, FL.CLUBS[c].nation), pos = FL.FORMATIONS[q.tac.formation][i][0]; return { id: -1 - i, first: n.first, last: n.last, pos: pos, attrs: FL.makeAttrs(r, pos, 38), num: 40 + i, look: FL.makeLook(r), cond: 90, morale: 60, form: 0, temper: 8 }; }),
      bench: l.bench.map(W.def)
    };
  };

  /* ---------- Matches ---------- */

  K.mine = function (w) { var c = w.you.club; if (c < 0) return null; return C.today(w).filter(function (f) { return !f.s && (f.h === c || f.a === c); })[0] || null; };

  function setup(w, f, r) { return { seed: 'm' + r.int(1, 2e9), home: K.side(w, f.h), away: K.side(w, f.a), neutral: !!f.n, knockout: C.knock(f), lead: C.lead(w, f) }; }

  /* Is this one played out, man by man? Everything at home and in the
     European Cup is, and the league and cup of the country you work in. The
     rest of what goes on abroad gets a quick result (P.quick). */
  K.full = function (w, f) { var n = C.land(f.c); return !n || n === C.yours(w); };

  /* Everybody else's matches today. Returns the reports of those played out,
     for the scores that come through at half time. */
  K.others = function (w) {
    var r = W.rng(w), me = K.mine(w), out = [];
    C.today(w).forEach(function (f) {
      if (f.s || f === me) return;
      if (!K.full(w, f)) { P.quick(w, f, r); Y.gate(w, f); Y.felt(w, f); Y.cupMoney(w, f); return; }
      var o = setup(w, f, r), rep; o.quiet = true; rep = new FL.Story(o).run().report(); K.apply(w, f, rep); out.push({ f: f, rep: rep });
    });
    return out;
  };

  /* Your match: everything FL.Story or a match day needs to play it. */
  K.prepare = function (w, f) { var o = setup(w, f, W.rng(w)); o.level = w.level; o.you = f.h === w.you.club ? 0 : 1; return o; };
  /* Leave it to the assistant. */
  K.simulate = function (w, f) { var o = K.prepare(w, f); o.quiet = true; return new FL.Story(o).run().report(); };

  /* What a result changes. */
  K.apply = function (w, f, rep) {
    var you = w.you.club, mine = f.h === you || f.a === you, news, q, sp, res, k = 0, st = w.you.st;
    f.s = rep.score.slice(); if (rep.extra) f.x = 1; if (rep.pens) f.p = rep.pens.slice();
    if (C.knock(f)) f.w = rep.winner === 1 ? f.a : f.h;
    if (mine || C.isCup(f.c) || f.c === 'MER') f.g1 = rep.goals.map(function (g) { return [g.team, g.last || 'Own goal', g.clock + (g.pen ? ' pen' : '')]; });
    Y.gate(w, f);
    news = P.afterMatch(w, f, rep);
    Y.felt(w, f); Y.cupMoney(w, f);
    record(w, f);
    if (!mine) return;
    res = f.w !== undefined && rep.score[0] === rep.score[1] ? (f.w === you ? 1 : -1) : Math.sign(rep.score[0] - rep.score[1]) * (f.h === you ? 1 : -1);
    k = f.h === you ? 0 : 1; sp = w.you.spells[w.you.spells.length - 1];
    if (f.c !== 'FR') {
      [st, sp].forEach(function (z) { if (!z) return; z.p++; if (rep.score[k] > rep.score[1 - k]) z.w++; else if (rep.score[k] === rep.score[1 - k]) z.d++; else z.l++; });
      if (sp) { sp.gf += rep.score[k]; sp.ga += rep.score[1 - k]; }
      q = Y.paid(w, rep.score[k] > rep.score[1 - k]);
    }
    f.mine = { at: f.at, top: best(rep, k), you: k, st: rep.stats.map(function (s) { return [s.poss, s.chances, s.shots, s.onTarget, s.corners, s.yellows + s.reds]; }), men: rep.men[k].map(function (m) { return [m.id, m.last, m.pos, m.mins, m.rating, m.goals, m.assists, m.came, m.went, m.red ? 2 : m.yellow ? 1 : 0]; }) };
    var opp = W.name(w, k ? f.h : f.a), line = function (s) { return Math.max(s[0], s[1]) + '\u2013' + Math.min(s[0], s[1]); };
    // the winner's goals come first, wherever it was played
    N.put(w, { k: 'match', h: (res > 0 ? 'Won ' : res < 0 ? 'Lost ' : 'Drew ') + (f.p ? 'on penalties' : line(rep.score)) + (k ? ' at ' : ' against ') + opp, t: C.SHORT[f.c] + (C.roundName(f) ? ', ' + C.roundName(f).toLowerCase() : '') + '. ' + (f.p ? 'It finished ' + line(rep.score) + ', then ' + line(f.p) + ' on penalties. ' : '') + f.at.toLocaleString('en-GB') + ' watched. ' + (f.mine.top ? f.mine.top[1] + ' was your best man with ' + f.mine.top[2].toFixed(1) + '. ' : '') + (q ? W.mine(w).spon.n + ' paid ' + M.cash(q[0]) + (q[1] ? ', and ' + M.cash(q[1]) + ' for the win' : '') + '. ' : ''), act: { k: 'result', id: f.i }, read: 1 });
    tell(w, news);
  };
  function best(rep, k) { var b = null; rep.men[k].forEach(function (m) { if (!b || m.rating > b.rating) b = m; }); return b ? [b.id, b.last, b.rating] : null; }

  function record(w, f) {
    if (f.c === 'FR') return;
    var d = Math.abs(f.s[0] - f.s[1]), t = W.name(w, f.h) + ' ' + f.s[0] + '\u2013' + f.s[1] + ' ' + W.name(w, f.a), s = W.season(w), up = function (k, v) { if (v > ((w.rec[k] || {}).v || 0)) w.rec[k] = { v: v, t: t, s: s }; };
    up('win', d * 100 + f.s[0] + f.s[1]); up('goals', f.s[0] + f.s[1]); up('crowd', f.at);
  }

  /* Things about your men that are worth a message. */
  function tell(w, list) {
    list.forEach(function (q) {
      var p = q.p, n = W.full(p), m = { p: p.id };
      if (q.k === 'hurt') Object.assign(m, { k: 'injury', h: p.l + ' is out for ' + P.back(w, p), t: n + ' has a ' + p.inj.n.toLowerCase() + '. The physio says ' + P.back(w, p) + '.' });
      else if (q.k === 'ban') Object.assign(m, { k: 'injury', h: p.l + ' is banned', t: n + ' misses ' + (q.n === 1 ? 'the next match' : 'the next ' + q.n + ' matches') + ' for ' + (q.why === 'sent off' ? 'being sent off' : q.why) + '.' });
      else if (q.k === 'kept') Object.assign(m, { k: 'mood', h: 'Promise kept', t: n + ' got the starts you promised him, and he has not forgotten who gave them to him.' });
      else if (q.k === 'broke') Object.assign(m, { k: 'mood', h: p.l + ' says you lied to him', t: 'You promised ' + n + ' five starts in eight. There are not enough matches left to do it. He is furious, and the others have heard.' });
      else if (q.k === 'want') Object.assign(m, { k: 'mood', h: p.l + ' wants to leave', t: n + ' has asked for a move. ' + (p.want ? p.want + '.' : ''), act: { k: 'talk', id: p.id }, stop: 1 });
      else if (q.k === 'moan') Object.assign(m, { k: 'mood', h: p.l + ' is unhappy', t: moan(w, p) });
      else if (q.k === 'calm') Object.assign(m, { k: 'mood', h: p.l + ' wants to stay after all', t: 'Things look better to ' + n + ' now. He has dropped his request to leave.' });
      else return;
      N.put(w, m);
    });
  }
  function moan(w, p) { var r = P.reasons(w, p).filter(function (q) { return q.v < 0; }).sort(function (a, b) { return a.v - b.v; })[0]; return W.full(p) + ' is not himself. ' + (r ? r.t + '. ' : '') + 'If nothing changes he may ask to leave.'; }

  /* ---------- One day ---------- */

  K.day = function (w) {
    var must = N.must(w)[0], f = K.mine(w);
    if (must) return { k: 'must', m: must };
    if (w.late && w.late.h > 1) return K.hour(w);
    if (!w.noon) {
      if (f) return { k: 'match', f: f };
      K.others(w); K.evening(w);
    }
    return K.morning(w);
  };

  function told(w, from) { return w.news.some(function (m) { return m.i >= from && m.stop; }); }

  /* An hour of the last day of a window (deadline.js). */
  K.hour = function (w) { var before = w.nn; FL.Deadline.tick(w); market(w); return { k: 'hour', news: told(w, before) }; };

  /* Your match is over: hand in the report. */
  K.finish = function (w, f, rep) { if (C.today(w).some(function (x) { return !x.s && x !== f; })) K.others(w); K.apply(w, f, rep); K.evening(w); };

  /* When the day's matches are all in. */
  K.evening = function (w) {
    var you = w.you.club, s = W.sday(w);
    C.progress(w).forEach(function (e) {
      if (e.k === 'draw') {
        var f = you >= 0 && w.fx.filter(function (x) { return !x.s && x.c === e.c && (x.h === you || x.a === you) && x.g === undefined; })[0];
        if (f) N.put(w, { k: 'draw', h: C.SHORT[e.c] + ' draw: ' + W.name(w, f.h === you ? f.a : f.h), t: C.roundName(f) + ', ' + W.when(f.d) + (f.n ? ', on neutral ground' : f.h === you ? ', at home' : ', away') + '.', c: f.h === you ? f.a : f.h });
      } else {
        var what = C.SHORT[e.comp], land = C.land(e.comp);
        w.you.cups = w.you.cups || [];
        if (e.c === you) { w.you.cups.push([W.season(w), what, you]); var sp = w.you.spells[w.you.spells.length - 1]; if (sp) sp.cups++; }
        // a cup in a country you do not work in is theirs to cheer
        if (!land || land === C.yours(w)) N.put(w, { k: 'award', h: W.name(w, e.c) + ' win the ' + what, t: e.c === you ? 'Your name goes on the trophy. The town will be up all night.' : 'They beat ' + W.name(w, e.k === 'mer' ? w.mer.lost : land ? w.cups[land].lost : w.cup.lost) + ' in the final.', c: e.c });
      }
    });
    if (s === C.LAST) { N.put(w, champions(w)); if (you >= 0 && w.clubs[you].div < 0) N.put(w, crowned(w, C.yours(w))); }
    w.noon = 1;
  };
  /* The league of the country you work in, when that is not home. */
  function crowned(w, land) {
    var t = C.table(w, land), n = function (r) { return W.name(w, r.c); }, gap = t[0].pts - t[1].pts, q = C.euro(w, land), sp = w.you.spells[w.you.spells.length - 1];
    if (t[0].c === w.you.club) { w.you.cups.push([W.season(w), C.SHORT[land], t[0].c]); if (sp) sp.cups++; }
    return { k: 'award', h: n(t[0]) + ' win the ' + C.SHORT[land], t: n(t[0]) + ' finish top, ' + (gap ? FL.count(gap, 'point') + ' ahead of ' + n(t[1]) : 'level on points with ' + n(t[1]) + ' and ahead on goals') + '.' + (q > 1 ? ' ' + t.slice(1, q).map(n).join(' and ') + (q > 2 ? ' go' : ' goes') + ' into next season\u2019s European Cup with them.' : q ? ' They play in next season\u2019s European Cup.' : ''), c: t[0].c };
  }
  function champions(w) {
    var t = C.table(w, 'L0'), n = function (r) { return W.name(w, r.c); }, you = w.you.club, moves = C.moves(w), says = [], all = function (from, to) { return moves.filter(function (m) { return m.from === from && m.to === to; }).map(n).join(', '); };
    C.divs(w).forEach(function (d) {
      if (!d) { says.push(all(0, 1) + ' go down. ' + all(1, 0) + ' come up.'); return; }
      if (d === 2) says.push('From the Second Division, ' + all(1, 2) + ' go down and ' + all(2, 1) + ' come up.');
      else if (C.stakes(w, d).old) says.push('The Third Division starts next season with ' + all(1, 2) + '.');
    });
    C.divs(w).map(function (d) { return [C.table(w, 'L' + d)[0], C.SHORT['L' + d]]; }).forEach(function (q) { if (q[0].c === you) { w.you.cups.push([W.season(w), q[1], you]); var sp = w.you.spells[w.you.spells.length - 1]; if (sp) sp.cups++; } });
    return { k: 'award', h: n(t[0]) + ' are champions', t: n(t[0]) + ' finish top of the First Division, ' + (t[0].pts - t[1].pts) + ' points ahead of ' + n(t[1]) + '. ' + says.join(' '), c: t[0].c };
  }

  /* Too few men to see a season through: the assistant signs whoever he can. */
  K.short = function (w) {
    var c = w.you.club, men = W.squad(w, c), pos, l = [], r = W.rng(w), n = {}, best, need;
    for (pos in M.KEEP) n[pos] = M.line(w, c, pos).length;
    while (men.length + l.length < M.MIN || !n.GK || (n.GK < 2 && men.length + l.length < M.MAX && W.sday(w) >= C.LEAGUE[0])) {
      need = n.GK < 2 ? 'GK' : null; best = -9;
      if (!need) for (pos in M.KEEP) if (M.KEEP[pos] - n[pos] > best) { best = M.KEEP[pos] - n[pos]; need = pos; }
      l.push(M.stopgap(w, r, c, need)); n[need]++; men = W.squad(w, c).filter(function (p) { return l.indexOf(p) < 0; });
      if (l.length > 16) break;
    }
    if (l.length) N.put(w, { k: 'move', h: 'Your assistant has signed ' + FL.count(l.length, 'player'), t: 'You were short of men, so he found ' + l.map(function (p) { return W.full(p) + ' (' + FL.POS_NAME[p.pos].toLowerCase() + ')'; }).join(', ') + ' on short deals. They will do for now.', stop: 1, act: { k: 'go', to: 'squad' } });
    return l;
  };

  /* Overnight, and into the next morning. */
  K.morning = function (w) {
    var before = w.nn, s, you;
    if (w.late) FL.Deadline.close(w);
    w.day++; w.noon = 0; s = W.sday(w); you = w.you.club;
    if (s === 0) K.rollover(w);
    P.daily(w).forEach(function (q) { N.put(w, { k: 'injury', h: q.p.l + ' is fit again', t: W.full(q.p) + ' is back in training after his ' + q.n.toLowerCase() + '. He will need a few days to get his legs back.', p: q.p.id }); });
    Y.dues(w);
    if (w.day % 7 === 0) K.monday(w);
    you = w.you.club;

    // bids for your men that have run out of time
    w.deals.forEach(function (d) {
      if (!w.players[d.p]) d.st = 'off'; else if (d.st === 'in' && w.day > d.due) { d.st = 'off'; N.done(w, 'bid', d.i); }
    });
    w.deals = w.deals.filter(function (d) { return ['no', 'off', 'done'].indexOf(d.st) < 0 || w.day - d.day < 14; });

    // the market, and on the last day of a window its first hour
    if (you >= 0 && C.shuts(w) === 0) FL.Deadline.open(w);
    market(w);
    if (you >= 0 && s === C.WINTER[0]) { ends(w); N.put(w, { k: 'move', h: 'The January window is open', t: 'It shuts on ' + W.when(w.day + C.shuts(w)) + '.', stop: 1, act: { k: 'go', to: 'market' } }); }

    if (s === C.INTAKE) { var kids = P.intake(w); if (you >= 0) { kids = kids.map(function (id) { return w.players[id]; }).sort(function (a, b) { return b.pot - a.pot; }); N.put(w, { k: 'youth', h: kids[0].gem ? 'The academy has found a star' : 'This year\u2019s academy intake is here', t: FL.count(kids.length, 'youngster') + ' joined today. ' + (kids[0].gem ? W.full(kids[0]) + ', a ' + W.age(w, kids[0]) + '-year-old ' + FL.POS_NAME[kids[0].pos].toLowerCase() + ', is one of the best boys the coaches have ever seen. Give him a contract when he is ready, and give him games: that is how he gets there.' : view(w, kids[0])), stop: 1, act: { k: 'go', to: 'academy' } }); } }
    if (s === C.REVIEW) K.review(w);

    if (you >= 0 && s === 305) ends(w, 1);
    if (you >= 0 && s >= C.LEAGUE[0] - 1 && (W.squad(w, you).length < M.MIN || !M.line(w, you, 'GK').length) || you >= 0 && s === C.LEAGUE[0] - 1) K.short(w);

    // word about the men your scouts are watching
    if (you >= 0) M.looks(w).forEach(function (q) {
      if (q.gone) { N.put(w, { k: 'scout', h: q.gone + ' has left the game', t: 'Your scouts were watching him. They can take on somebody else now.', act: { k: 'go', to: 'market' } }); return; }
      N.put(w, { k: 'scout', h: (q.done ? 'Full report on ' : 'Scouting so far: ') + W.full(q.p), t: M.verdict(w, q.p) + M.interest(w, q.p, you).t + (q.done ? '' : ' The scouts are still watching him.'), p: q.p.id, stop: q.done ? 1 : 0, act: { k: 'player', id: q.p.id } });
    });

    return w.late || told(w, before) ? { k: 'news' } : null;
  };

  /* What is bought and sold, and what you hear of it. */
  function market(w) {
    var t = M.trade(w), o = t.man, p;
    // deadline day has a list of its own for everybody's moves
    if (!w.late) t.moves.forEach(function (m) { if (!m.loan && m.fee > 2.5e6) N.put(w, { k: 'move', h: m.p.l + ' joins ' + W.name(w, m.to) + ' for ' + M.cash(m.fee), t: W.full(m.p) + ', ' + W.age(w, m.p) + ', moves from ' + W.name(w, m.from) + '.', p: m.p.id, read: 1 }); });
    K.heard(w);
    if (o) { p = w.players[o.p]; N.put(w, { k: 'move', h: W.name(w, o.c) + (o.loan ? ' would lend you ' : ' offer you ') + W.full(p), t: 'He is a ' + FL.POS_NAME[p.pos].toLowerCase() + ', ' + W.age(w, p) + '. ' + (o.loan ? 'They want him to play somewhere until June.' : 'They wanted him off their books before the window shut.'), p: p.id, act: { k: 'offer', id: p.id } }); }
  }
  /* The offers for your men that you have not been told about (w.rung).
     Returns the first of the messages, if there are any. */
  K.heard = function (w) {
    var first = null;
    (w.rung || []).forEach(function (i) {
      var d = M.deal(w, i), p = d && w.players[d.p], who, m; if (!p || d.st !== 'in') return;
      who = W.name(w, d.buy);
      m = N.put(w, { k: 'move', h: who + (d.loan ? ' want ' + p.l + ' on loan' : ' bid ' + M.cash(d.fee) + ' for ' + p.l), t: d.clause ? 'That meets the release clause in his contract, so it is up to him.' : d.loan ? 'They would play him, and pay ' + d.share * 100 + '% of his wages until the summer.' : 'He is worth about ' + M.cash(W.value(w, p)) + '. ' + 'The offer stands until ' + M.until(w, d) + '.', p: p.id, act: { k: 'bid', id: d.i }, stop: 1, must: 0 });
      first = first || m;
      if (!d.clause) return;
      if (M.interest(w, p, d.buy).ok) { m = M.reply(w, d, 'yes'); N.done(w, 'bid', d.i); N.put(w, { k: 'move', h: p.l + ' has gone', t: m.t + ' There was nothing you could do.', p: p.id }); }
      else { d.st = 'no'; N.done(w, 'bid', d.i); N.put(w, { k: 'mood', h: p.l + ' stays', t: 'He turned ' + who + ' down.', p: p.id }); }
    });
    w.rung = []; return first;
  };

  /* Contracts that end in June: once in January, and again a month before. */
  function ends(w, stop) {
    var l = M.ending(w); if (!l.length) return;
    N.done(w, 'ends'); N.put(w, { k: 'move', h: FL.count(l.length, 'contract') + (l.length === 1 ? ' ends' : ' end') + ' in June', t: 'They leave for nothing on 30 June unless they sign again: ' + l.map(function (p) { return p.l; }).join(', ') + '.', p: l[0].id, stop: stop, act: { k: 'ends' } });
  }
  /* What a youth scout writes home, and what becomes of the boys he found. */
  function letter(w, q) {
    var V = FL.Youth, p = q.f && q.f.p, go = { k: 'go', to: 'academy' };
    if (q.k === 'found') { N.done(w, 'boys'); N.put(w, { k: 'youth', h: 'Your scout in ' + q.land.t + ' has found ' + (q.l.length > 1 ? FL.count(q.l.length, 'boy') : 'a boy'), t: q.l.map(function (f) { return V.say(w, f); }).join(' ') + ' Sign him now, or wait for closer numbers and risk losing him.'.replace(/him/g, q.l.length > 1 ? 'them' : 'him'), stop: 1, act: { k: 'boys' } }); }
    else if (q.k === 'none') N.put(w, { k: 'youth', h: 'No boys from ' + q.land.t + ' this time', t: 'Your scout has seen a lot of football and nobody worth your while. He keeps looking.', act: go });
    else if (q.k === 'home') N.put(w, { k: 'youth', h: 'Your scout is back from ' + q.land.t, t: (q.n ? 'He found ' + FL.count(q.n, 'boy') + ' for you.' : 'He found nobody this time.') + ' You can send him out again, there or somewhere else.', stop: 1, act: go });
    // nobody minds losing a boy who would not have made it
    else if (V.mid(w, q.f) > W.mine(w).rep - 5) N.put(w, { k: 'youth', h: q.k === 'taken' ? W.name(w, q.c) + ' have signed ' + W.full(p) : W.full(p) + ' did not wait for you', t: 'He is the ' + FL.POS_NAME[p.pos].toLowerCase() + ' that your scout found in ' + FL.place(q.f.from) + '. ' + (q.k === 'taken' ? 'You were still watching him.' : 'He has joined the academy at ' + W.name(w, q.c) + '.'), p: p.id, act: { k: 'player', id: p.id } });
  }
  /* Every twelve weeks: how the boys are getting on. */
  function points(p) { return Math.round(FL.shown(p.r, p.pos)); }
  function youth(w) {
    var l = W.kids(w, w.you.club).slice().sort(function (a, b) { return b.pot - a.pot; }), up; if (!l.length) return;
    up = l.slice().sort(function (a, b) { return (b.r - b.r0) - (a.r - a.r0); })[0];
    N.put(w, { k: 'youth', h: 'Youth report: ' + W.full(l[0]) + (l[0].r - l[0].r0 > 0.5 ? ' is up to ' + points(l[0]) : ' leads the way'), t: view(w, l[0]) + ' He is ' + W.age(w, l[0]) + ' and rated ' + points(l[0]) + ' today.' + (up !== l[0] && up.r - up.r0 > 0.5 ? ' ' + W.full(up) + ' has improved most this season, by ' + (up.r - up.r0).toFixed(1) + ' to ' + points(up) + '.' : ''), p: l[0].id, act: { k: 'go', to: 'academy' } });
  }
  function view(w, p) { var c = W.mine(w), d = p.pot - c.rep; return 'The coaches like ' + W.full(p) + ', a ' + FL.POS_NAME[p.pos].toLowerCase() + '. ' + (p.gem || d > 14 ? 'They think he could be a star.' : d > 6 ? 'They think he could be one of your best players.' : d > 1 ? 'They think he will play for the first team.' : d > -5 ? 'He has a chance.' : 'It does not look like a great year.'); }
  FL.count = function (n, one) { return n + ' ' + one + (n === 1 ? '' : 's'); };

  function better(w, p) { var b = M.line(w, w.you.club, p.pos)[0]; return b ? 'Better than ' + b.l + ' by ' + M.gap(w, p) + ' or more.' : 'You have nobody there.'; }

  K.monday = function (w) {
    var you = w.you.club, done, b, n = W.sday(w);
    tell(w, P.weekly(w));
    done = Y.weekly(w);
    done.forEach(function (x) {
      if (x.k === 'sc') { var had = M.HANDS(x.to - 1), n = M.HANDS(x.to); N.put(w, { k: 'money', h: 'Your scouts are better now', t: 'They are at level ' + x.to + ' of 10. ' + (n > had ? 'They bring you ' + n + ' men at a time, not ' + had + ', and their numbers are closer.' : 'They see more men in a week, and their numbers are closer.'), act: { k: 'go', to: 'market' } }); return; }
      var t = Y.WORKS.filter(function (q) { return q.k === x.k; })[0].t; N.put(w, { k: 'money', h: t + ' work finished', t: x.k === 'seats' ? 'The ground now holds ' + x.to.toLocaleString('en-GB') + '.' : 'It is now level ' + x.to + ' of 10.', act: { k: 'go', to: 'club' } }); });
    P.academy(w);
    M.renew(w);
    if (w.day % 28 === 7) w.clubs.forEach(function (c) { if (c.id !== you) M.sort(w, c.id); });
    var p = M.scout(w); if (p) N.put(w, { k: 'scout', h: 'Your scouts like ' + W.full(p), t: 'A ' + W.age(w, p) + '-year-old ' + FL.POS_NAME[p.pos].toLowerCase() + (p.club >= 0 ? ' at ' + W.name(w, p.club) : ' without a club') + '. ' + better(w, p) + ' ' + M.interest(w, p, you).t, p: p.id, act: { k: 'player', id: p.id } });
    FL.Youth.weekly(w).forEach(function (q) { letter(w, q); });
    Y.sackings(w).forEach(function (q) {
      var c = w.clubs[q.c], land = FL.CLUBS[q.c].nation, near = land === FL.HOME || land === C.yours(w), fits = c.rep <= w.you.rep + 6 && c.rep > (you >= 0 ? w.clubs[you].rep + 1.5 : 0) && w.day - w.you.since > 90;
      // a club in another country has heard of you less often, and what happens there is only news if it wants you
      if (!near && !(fits && W.fixed(w, q.c, 'job' + w.day) < 0.3)) return;
      N.put(w, { k: 'job', h: W.name(w, q.c) + ' sack ' + q.was.f + ' ' + q.was.l, t: 'Results had not been good enough. ' + (fits ? 'They play in the ' + C.SHORT[C.comp(w, q.c)] + ', and would like to talk to you about the job.' : q.now.f + ' ' + q.now.l + ' takes over.'), c: q.c, act: fits ? { k: 'job', id: q.c, till: w.day + 7 } : undefined, stop: fits ? 1 : 0 });
    });
    if (you < 0) { if (!w.news.some(function (m) { return m.act && m.act.k === 'jobs' && !m.done; })) K.offers(w); return; }
    P.risen(w).forEach(function (p) { N.put(w, { k: 'youth', h: W.full(p) + ' is ready for the first team', t: 'The coaches say the ' + W.age(w, p) + '-year-old ' + FL.POS_NAME[p.pos].toLowerCase() + ' is good enough for your squad now. Give him a contract and some games, and he will improve faster.', p: p.id, stop: 1, act: { k: 'player', id: p.id } }); });
    if (w.day % 84 === 21) youth(w);
    b = Y.board(w);
    if (b === 'warn') N.put(w, { k: 'board', h: 'The board are losing patience', t: 'The chairman wants results, and soon. ' + (W.mine(w).cash < -Y.credit(w, you) ? 'The debt worries him too.' : 'The next few matches will decide it.'), stop: 1 });
    if (b === 'sack') K.sack(w);
    n = 0;
  };

  K.sack = function (w) {
    var c = w.you.club, n = W.name(w, c);
    Y.leave(w, 'Sacked'); w.you.rep = clamp(w.you.rep - 5, 10, 99); w.you.conf = 50;
    w.news.forEach(function (m) { if (m.act && !m.done && m.act.k !== 'result') m.done = 1; });
    N.put(w, { k: 'job', h: n + ' have sacked you', t: 'The chairman was polite about it. Your things are in a box by the door.', c: c, stop: 1 });
    K.offers(w);
  };
  /* Somebody always needs a manager. */
  K.offers = function (w) { var l = Y.suitors(w, 3, true); N.put(w, { k: 'job', h: 'Who will you work for?', t: 'These clubs would have you. You can also wait and see what comes up.', act: { k: 'jobs', o: l }, stop: 1, must: 1 }); };
  K.take = function (w, c) { var was = w.you.club; w.news.forEach(function (m) { if (m.act && !m.done && m.act.k !== 'result') { m.done = 1; if (m.act.k === 'jobs' || m.act.k === 'job') m.act.took = c; } }); Y.join(w, c); K.boardroom(w, 'Welcome to ' + W.name(w, c), (was >= 0 ? 'You leave ' + W.name(w, was) + ' behind. ' : '') + 'The players are waiting to meet you.'); };
  K.wait = function (w, m) { m.done = 1; };

  /* ---------- The end of a season ---------- */

  K.top = function (w, comp, n, key) {
    var l = [], id, p;
    for (id in w.players) { p = w.players[id]; if (p.club >= 0 && p.st.ap && C.comp(w, p.club) === comp) l.push(p); }
    var f = { go: function (q) { return q.st.go + q.st.as * 0.01; }, as: function (q) { return q.st.as + q.st.go * 0.01; }, rt: function (q) { return q.st.ap < 8 ? 0 : W.mean(q); }, cs: function (q) { return q.pos === 'GK' ? q.st.cs : 0; } }[key || 'go'];
    return l.sort(function (a, b) { return f(b) - f(a) || a.id - b.id; }).slice(0, n || 10);
  };

  K.review = function (w) {
    var you = w.you, v = Y.verdict(w), t = C.divs(w).map(function (d) { return C.table(w, 'L' + d); }), pick = function (l, g) { return l.filter(g)[0]; }, name = function (p) { return p ? [W.full(p), p.club, p.id] : null; };
    Y.prizes(w);
    var best = K.top(w, 'L0', 40, 'rt'), gun = K.top(w, 'L0', 1)[0], gun2 = K.top(w, 'L1', 1)[0], gun3 = K.top(w, 'L2', 1)[0], y = {
      s: W.season(w), t: t.map(function (q) { return q.map(function (r) { return [r.c, r.w, r.d, r.l, r.f, r.a, r.pts]; }); }), cup: [w.cup.won, w.cup.lost], mer: [w.mer.won, w.mer.lost],
      best: name(best[0]), kid: name(pick(best, function (p) { return W.age(w, p) <= 21; })), keep: name(pick(K.top(w, 'L0', 30, 'cs'), Boolean)), gun: gun && name(gun).concat(gun.st.go), gun2: gun2 && name(gun2).concat(gun2.st.go), gun3: gun3 && name(gun3).concat(gun3.st.go),
      you: you.club < 0 ? null : { c: you.club, place: C.place(w, you.club), cup: C.cupRun(w, you.club).t, mer: (C.merRun(w, you.club) || {}).t || '', goal: you.goal ? you.goal.t : '', ok: v ? v.ok : false, conf: Math.round(you.conf), best: name(K.star(w, you.club)) }
    };
    if (t.length < 3) y.split = 1;
    // the champions abroad
    y.away = {}; C.LANDS.forEach(function (n) { var l = C.table(w, n); if (l.length && l[0].p) y.away[n] = l[0].c; });
    // and the whole of it for the country you work in, when that is not home
    if (you.club >= 0 && w.clubs[you.club].div < 0) {
      var land = C.yours(w), lc = (w.cups || {})[land], lg = K.top(w, land, 1)[0];
      y.land = { n: land, t: C.table(w, land).map(function (r) { return [r.c, r.w, r.d, r.l, r.f, r.a, r.pts]; }), cup: lc && lc.won >= 0 ? [lc.won, lc.lost] : [-1, -1], best: name(K.top(w, land, 40, 'rt')[0]), gun: lg && name(lg).concat(lg.st.go) };
    }
    w.hist.push(y);
    if (gun && gun.st.go > ((w.rec.gun || {}).v || 0)) w.rec.gun = { v: gun.st.go, t: W.full(gun) + ', ' + W.name(w, gun.club), s: y.s };
    if (v) N.put(w, { k: 'board', h: v.ok ? 'The board are happy with the season' : 'The board had hoped for more', t: v.t, act: { k: 'season', s: y.s }, stop: 1 });
    else N.put(w, { k: 'award', h: 'The season is over', t: 'Awards and final tables are in.', act: { k: 'season', s: y.s }, stop: you.club >= 0 ? 1 : 0 });
    if (you.club >= 0) {
      var paid = Y.bonus(w, C.place(w, you.club), v && v.ok);
      if (paid) N.put(w, { k: 'money', h: W.mine(w).spon.n + ' pay ' + M.cash(paid) + ' for the season', t: 'You finished ' + Y.nth(C.place(w, you.club)) + ', and they had promised that for ' + Y.nth(W.mine(w).spon.at) + ' or better. It is yours to spend.' });
      if (you.conf < 14) { K.sack(w); return; }
      // a good season gets you noticed
      var c = W.mine(w), l = Y.suitors(w, 1, false).filter(function (q) { return w.clubs[q].rep > c.rep + 2 && w.clubs[q].rep < you.rep + 9; });
      if (v && v.ok && l.length && W.rng(w).chance(0.5)) N.put(w, { k: 'job', h: W.name(w, l[0]) + ' want you as their manager', t: 'They play in the ' + C.SHORT[C.comp(w, l[0])] + ', and have watched your season. The offer stands for ten days.', c: l[0], act: { k: 'job', id: l[0], till: w.day + 10 }, stop: 1 });
    }
  };
  K.star = function (w, c) { return W.squad(w, c).filter(function (p) { return p.st.ap >= 6; }).sort(function (a, b) { return W.mean(b) - W.mean(a); })[0] || null; };

  /* 1 July: everything turns over. */
  K.rollover = function (w) {
    var you = w.you.club, moves = C.moves(w), old = C.divs(w).length < 3, back, gone, y, r = W.rng(w), lines = [];
    w.lift = Math.round(clamp(W.tide(w), -4, 8) * 50) / 100;
    w.top = C.table(w, 'L0').slice(0, 4).map(function (q) { return q.c; });
    // how the leagues abroad finished: who of theirs plays in the European Cup (C.entrants)
    w.tops = {}; C.LANDS.forEach(function (n) { w.tops[n] = C.table(w, n).slice(0, 4).map(function (q) { return q.c; }); });
    Y.renown(w);
    delete w.away; delete w.awayn;
    moves.forEach(function (m) { w.clubs[m.c].div = m.to; });
    // contracts say what happens to pay when a club goes up or down
    moves.forEach(function (m) { var k = m.to < m.from ? 1.15 : m.to === 2 && old ? 1 : 0.8; W.squad(w, m.c).concat(W.away(w, m.c)).forEach(function (p) { if (W.owner(p) === m.c) p.wage = W.round(p.wage * k); }); });
    back = M.homecoming(w);
    y = P.yearly(w); gone = M.expire(w);
    w.clubs.forEach(function (q) { q.run = []; q.mood = clamp(q.mood * 0.7 + 60 * 0.3, 5, 99); q.boss.hot *= 0.4; if (q.spon) q.spon.yrs--; });
    Y.newYear(w);
    w.clubs.forEach(function (q) { if (q.id !== you) { M.sort(w, q.id); M.fill(w, r, q.id, true); } });
    C.begin(w);
    if (you < 0) return;
    // what was promised last season is an ordinary wage now, and the new amount counts it
    W.squad(w, you).forEach(function (p) { delete p.due; });
    if (old) lines.push('There are three divisions now: twelve clubs in the First and ten in each of the others.');
    if (gone.length) lines.push('Left at the end of their contracts: ' + gone.map(function (p) { return p.l; }).join(', ') + '.');
    if (y.retired.length) lines.push('Retired: ' + y.retired.map(function (p) { return p.l; }).join(', ') + '.');
    if (y.kids.length) lines.push('Too old for the academy: ' + y.kids.map(function (p) { return p.l; }).join(', ') + '.');
    back = back.filter(function (p) { return p.club === you; }); if (back.length) lines.push('Back from loan: ' + back.map(function (p) { return p.l; }).join(', ') + '.');
    if (W.squad(w, you).length < M.MIN) lines.push('You only have ' + FL.count(W.squad(w, you).length, 'player') + ', and need ' + M.MIN + ' by the first league match on ' + W.when(w.day + C.LEAGUE[0]) + '. After that your assistant signs whoever he can find.');
    K.boardroom(w, 'A new season: ' + W.label(W.season(w)), 'You are in the ' + C.SHORT[C.comp(w, you)] + '. ' + lines.join(' '));
  };
})(typeof window !== 'undefined' ? window : globalThis);
