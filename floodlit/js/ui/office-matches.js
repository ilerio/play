/* Fixtures, tables, cups and scorers, and a page for every club. */
(function (root) {
  'use strict';
  var FL = root.FL, UI = FL.UI, el = UI.el, W = FL.World, C = FL.Calendar, P = FL.People, M = FL.Market, Y = FL.Money, K = FL.Career, O = FL.Office;

  /* rows as the calendar makes them; div for the lines at either end: a
     division at home, or a country for its league; plain for a season gone
     by. The oldest had two divisions, with three up and three down. */
  O.standings = function (rows, div, plain) {
    // a phone has no room for goals for and against, nor, in the narrower sheet of a past season, for won, drawn and lost
    var c = O.w.you.club, n = rows.length, slim = function (i) { return i === 4 || i === 5 || (plain && i > 0 && i < 4) ? '.wideonly' : ''; }, s = typeof div === 'string' ? { cup: plain ? (plain.land && plain.land.q) || 0 : C.euro(O.w, div), up: 0, down: 0 } : plain && n > 12 && !plain.split ? { cup: div ? 0 : 4, up: div ? 3 : 0, down: div ? 0 : 3 } : C.stakes(O.w, div, plain ? !!plain.split : undefined);
    return el('div.scroller', el('table.grid.standings', el('thead', el('tr', el('th.num', ''), el('th', 'Club'), [['Played', 'P'], ['Won', 'W'], ['Drawn', 'D'], ['Lost', 'L'], ['For'], ['Against'], ['+/\u2212'], ['Points', 'Pts']].map(function (t, i) { return el('th.num' + slim(i), { title: t[0] }, UI.both(t[0], t[1] || t[0])); }), plain ? null : el('th.wideonly', 'Last five'))), el('tbody', rows.map(function (r, i) {
      var z = i < Math.max(s.cup, s.up) ? 'top4' : i >= n - s.down ? 'drop' : '';
      return el('tr' + (r.c === c ? '.me' : '') + (z ? '.' + z : ''), el('td.num.dim', i + 1), el('td', O.team(r.c)), [r.p, r.w, r.d, r.l, r.f, r.a, O.plus(r.f - r.a)].map(function (v, i) { return el('td.num' + slim(i), v); }), el('td.num', el('b', r.pts)), plain ? null : el('td.wideonly', O.chips(r.run)));
    }))), plain ? null : el('p.dim.key', C.fate(O.w, div)));
  };

  function result(f, who) { return !f.s || who === undefined ? '' : (f.w !== undefined && f.s[0] === f.s[1] ? f.w === who : f.h === who ? f.s[0] > f.s[1] : f.s[1] > f.s[0]) ? 'w' : f.s[0] === f.s[1] && f.w === undefined ? 'd' : 'l'; }
  /* One match from one club's side: date, opponent, score. */
  function brief(w, f, c) { return el('tr', el('td.dim.date', UI.both(W.when(f.d), W.when(f.d).slice(4))), el('td', f.h === c ? 'v ' : 'at ', O.team(f.h === c ? f.a : f.h)), el('td.score', el('button.link.' + result(f, c), { onclick: function () { O.report(f); } }, f.s[0] + '\u2013' + f.s[1] + (f.p ? ' p' : '')))); }
  function line(w, f, who, next) {
    var res = result(f, who), what = C.SHORT[f.c] + (C.roundName(f) ? ', ' + C.roundName(f).toLowerCase() : '');
    return el('tr' + (f.d === w.day && !f.s ? '.today' : '') + (f === next ? '.next' : ''), el('td.dim.date', UI.both(W.when(f.d), W.when(f.d).slice(4))), el('td.dim.wideonly', what), el('td.right.wideonly', O.team(f.h)),
      // on a phone: who you play and where, instead of both names
      el('td.phoneonly.foe', el('span.dim.at', f.h === who ? 'v' : 'at'), O.team(f.h === who ? f.a : f.h), el('small.dim', what)), el('td.score', f.s ? el('button.link' + (res ? '.' + res : ''), { onclick: function () { O.report(f); } }, f.s[0] + '\u2013' + f.s[1] + (f.p ? ' p' : '')) : UI.both('v', '')), el('td.wideonly', O.team(f.a)));
  }
  function fixtures(w, c) { var l = C.of(w, c), n = C.next(w, c); return l.length ? el('div.scroller', el('table.grid.fix', el('tbody', l.map(function (f) { return line(w, f, c, n); })))) : el('p.dim', 'The fixtures come out on 1 July.'); }

  /* A cup tie on one line, over one leg or two, with whoever went through in bold. */
  function tie(w, legs) {
    var last = legs[legs.length - 1], h = legs[0].h, a = legs[0].a, done = last.w !== undefined, side = function (c) { var n = O.team(c); if (done) n.className += last.w === c ? ' won' : ' lost'; return n; };
    return el('div.tie', side(h), el('span.legs2', !legs[0].s ? el('span.dim', 'v') : legs.map(function (f) { return f.s ? el('button.link', { onclick: function () { O.report(f); } }, (f.h === h ? f.s : [f.s[1], f.s[0]]).join('\u2013') + (f.p ? ' p' : '')) : null; })), side(a));
  }
  /* The cup at home ('CUP') or a country's ('Spain Cup'). */
  function cup(w, key) {
    var land = C.land(key), q = land ? (w.cups || {})[land] : w.cup, l = w.fx.filter(function (f) { return f.c === key; }), out = [], rd;
    if (!q) return el('p.dim', 'The ' + C.SHORT[key] + ' starts on 1 July.');
    for (rd = 4; rd >= 0; rd--) { var r = l.filter(function (f) { return f.rd === rd; }); if (r.length) out.push(el('h3', C.CUP[rd].n, el('span.dim', W.when(r[0].d))), el('div.ties', r.map(function (f) { return tie(w, [f]); }))); }
    return el('div', q.won >= 0 ? el('p.lampy', W.name(w, q.won) + ' won the cup.') : el('p.dim', land ? 'The ' + C.size(w, land) + ' clubs of the ' + C.SHORT[land] + ', one match each round. ' + (q.bye ? q.bye.map(function (c) { return W.name(w, c); }).join(' and ') + ', the biggest, come in at the semi-finals. ' : '') + 'The semi-finals and the final are on neutral ground.' : 'All 32 clubs, one match each round. The last two rounds are on neutral ground.'), out);
  }
  function mer(w) {
    var ko = ['F', 'SF', 'QF'].map(function (rd) {
      var l = w.fx.filter(function (f) { return f.c === 'MER' && f.rd === rd; }), first = l.filter(function (f) { return f.leg !== 2; });
      return first.length ? [el('h3', C.ROUND[rd], el('span.dim', C.MER[rd].map(function (d) { return W.when(W.season(w) * W.YEAR + d); }).join(' and '))), el('div.ties', first.map(function (f) { return tie(w, f.leg ? [f].concat(l.filter(function (q) { return q.leg === 2 && q.t === f.t; })) : [f]); }))] : null;
    }), g = [0, 1, 2, 3].map(function (n) { return el('div', el('h3', 'Group ' + 'ABCD'[n]), el('table.grid.mini', el('tbody', C.table(w, 'MER', n).map(function (r, i) { return el('tr' + (r.c === w.you.club ? '.me' : '') + (i < 2 ? '.top4' : ''), el('td', O.team(r.c)), el('td.num', r.p), el('td.num', O.plus(r.f - r.a)), el('td.num', el('b', r.pts))); })))); });
    return el('div', w.mer.won >= 0 ? el('p.lampy', W.name(w, w.mer.won) + ' won the European Cup.') : el('p.dim', 'Four clubs from England and twelve from the rest of Europe. The top two in each group go through.'), ko, el('div.cols.groups', g));
  }
  /* The country you work in when that is not home, or ''. */
  function far(w) { var c = w.you.club; return c >= 0 && w.clubs[c].div < 0 ? C.yours(w) : ''; }
  /* The leagues of other countries: pick one and see its table. From abroad,
     the divisions at home are among them. */
  function abroad(w, see) {
    var mine = far(w), l = (mine ? leagues(w).map(function (q) { return { v: q.v, t: C.COMPS[q.v] }; }) : []).concat(C.LANDS.filter(function (n) { return n !== mine; }).map(function (n) { return { v: n, t: n }; })), at = l.some(function (q) { return q.v === see.land; }) ? see.land : l[0].v, land = C.land(at), rows = C.table(w, at);
    var last = land && w.hist.length ? (w.hist[w.hist.length - 1].away || {})[land] : undefined, q = land && (w.cups || {})[land];
    return el('div', UI.pick(l, at, function (v) { O.set('land', v); }, 'League'),
      land ? el('p.dim', FL.LEAGUES[land] + ': ' + rows.length + ' clubs, who meet ' + ['', '', 'twice', 'three times', 'four times', '', 'six times'][C.meets(rows.length)] + '. ' + (last !== undefined ? 'Champions last season: ' + W.name(w, last) + '. ' : '') + (q && q.won >= 0 ? W.name(w, q.won) + ' won the cup.' : '')) : null,
      O.standings(rows, land || +at.charAt(1)));
  }
  function leagues(w) { return C.divs(w).map(function (d) { return { v: 'L' + d, t: C.SHORT['L' + d] }; }); }
  function scorers(w, see) {
    var mine = far(w), all = (mine ? [{ v: mine, t: C.SHORT[mine] }] : []).concat(leagues(w)), d = all.some(function (q) { return q.v === see.d; }) ? see.d : all[0].v, key = see.key || 'go', N = { go: 'Goals', as: 'Assists', rt: 'Average mark', cs: 'Clean sheets' }, l = K.top(w, d, 25, key);
    return el('div', el('div.filters', UI.pick(all, d, function (v) { O.set('d', v); }, 'Division'), UI.pick(Object.keys(N).map(function (k) { return { v: k, t: N[k] }; }), key, function (v) { O.set('key', v); }, 'Best at')),
      UI.table({ key: 'top' + key, cols: [O.COL.who, O.COL.pos, O.COL.club, O.COL.ap, key === 'rt' ? O.COL.avg : O.COL[key]].map(function (c) { return Object.assign({}, c, { off: true }); }), rows: l.filter(function (p) { return key === 'rt' ? W.mean(p) && p.st.ap > 2 : p.st[key]; }), open: function (p) { O.player(p.id); }, none: 'The season has not started yet.' }));
  }

  O.page('matches', 'Matches', function (w, see) {
    // abroad: your league and your cup, and the divisions at home are under Abroad
    var c = w.you.club, mine = far(w), tab = see.tab || (c >= 0 ? 'mine' : 'L0'), T = [{ v: 'mine', t: 'Your matches' }].concat(mine ? [{ v: mine, t: C.SHORT[mine] }, { v: mine + ' Cup', t: C.SHORT[mine + ' Cup'] }] : leagues(w).concat([{ v: 'CUP', t: 'English Cup' }]), [{ v: 'MER', t: 'European Cup' }, { v: 'away', t: 'Abroad' }, { v: 'top', t: 'Scorers' }]);
    if (c < 0) T.shift();
    if (!T.some(function (q) { return q.v === tab; })) tab = T[0].v;
    return el('div', UI.pick(T, tab, function (v) { O.set('tab', v); }, 'Competition'), tab === 'mine' ? fixtures(w, c) : C.isCup(tab) ? cup(w, tab) : tab === 'MER' ? mer(w) : tab === 'away' ? abroad(w, see) : tab === 'top' ? scorers(w, see) : O.standings(C.table(w, tab), C.land(tab) || +tab.charAt(1)));
  }, false);

  /* ---------- Any club ---------- */

  O.club = function (c) {
    var w = O.w; if (c === w.you.club) { while (UI.stack.length > 1) UI.close(); O.go('club'); return; }
    O.sheet(null, function () {
      var q = w.clubs[c], f = W.club(w, c), men = W.squad(w, c), next = C.next(w, c), last = C.last(w, c, 5).reverse(), riv = W.rival(c);
      return [el('div.playerhead', FL.crest(f, 72), el('div', el('h2', f.name), el('p', f.nick + ', ' + O.where(c)), el('p.dim', f.ground + ', ' + q.fac.seats.toLocaleString('en-GB') + ' seats')), FL.shirt(f.kit)),
        el('div.cols.lean.flip', el('div', el('h3', 'Players'), UI.table({ key: 'club', cols: ['name', 'pos', 'age', 'r', 'value', 'until'].map(function (k) { return O.COL[k]; }), rows: men, sort: 'pos', open: function (p) { O.player(p.id); }, limit: 40 })),
          el('div', O.facts([['Manager', q.boss.f + ' ' + q.boss.l], ['Formation', q.tac.formation], ['Size', UI.stars((q.rep - 50) / 5.8)], ['Last five', q.run.length ? O.chips(O.runOf(c)) : '\u2013'], riv >= 0 ? ['Rivals', O.team(riv)] : null, next ? ['Next', [W.when(next.d) + ', ', O.team(next.h === c ? next.a : next.h)]] : null]), last.length ? [el('h3', 'Results'), el('div.scroller', el('table.grid.fix', el('tbody', last.map(function (x) { return brief(w, x, c); }))))] : null))];
    }, [O.back()], '.wide');
  };
})(typeof window !== 'undefined' ? window : globalThis);
