/* Fixtures, tables, cups and scorers, and a page for every club. */
(function (root) {
  'use strict';
  var FL = root.FL, UI = FL.UI, el = UI.el, W = FL.World, C = FL.Calendar, P = FL.People, M = FL.Market, Y = FL.Money, K = FL.Career, O = FL.Office;

  /* rows as the calendar makes them; div for the lines at either end; plain
     for a season gone by. The oldest had two divisions, with three up and
     three down. */
  O.standings = function (rows, div, plain) {
    var c = O.w.you.club, n = rows.length, s = plain && n > 12 && !plain.split ? { cup: div ? 0 : 4, up: div ? 3 : 0, down: div ? 0 : 3 } : C.stakes(O.w, div, plain ? !!plain.split : undefined);
    return el('div.scroller', el('table.grid.standings', el('thead', el('tr', el('th.num', ''), el('th', 'Club'), [['Played', 'P'], ['Won', 'W'], ['Drawn', 'D'], ['Lost', 'L'], ['For'], ['Against'], ['+/\u2212'], ['Points', 'Pts']].map(function (t, i) { return el('th.num' + (i === 4 || i === 5 ? '.wideonly' : ''), { title: t[0] }, UI.both(t[0], t[1] || t[0])); }), plain ? null : el('th.wideonly', 'Last five'))), el('tbody', rows.map(function (r, i) {
      var z = i < Math.max(s.cup, s.up) ? 'top4' : i >= n - s.down ? 'drop' : '';
      return el('tr' + (r.c === c ? '.me' : '') + (z ? '.' + z : ''), el('td.num.dim', i + 1), el('td', O.team(r.c)), [r.p, r.w, r.d, r.l, r.f, r.a, O.plus(r.f - r.a)].map(function (v, i) { return el('td.num' + (i === 4 || i === 5 ? '.wideonly' : ''), v); }), el('td.num', el('b', r.pts)), plain ? null : el('td.wideonly', O.chips(r.run)));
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
  function cup(w) {
    var l = w.fx.filter(function (f) { return f.c === 'CUP'; }), out = [], rd;
    for (rd = 4; rd >= 0; rd--) { var r = l.filter(function (f) { return f.rd === rd; }); if (r.length) out.push(el('h3', C.CUP[rd].n, el('span.dim', W.when(r[0].d))), el('div.ties', r.map(function (f) { return tie(w, [f]); }))); }
    return el('div', w.cup.won >= 0 ? el('p.lampy', W.name(w, w.cup.won) + ' won the cup.') : el('p.dim', 'All 32 clubs, one match each round. The last two rounds are on neutral ground.'), out);
  }
  function mer(w) {
    var ko = ['F', 'SF', 'QF'].map(function (rd) {
      var l = w.fx.filter(function (f) { return f.c === 'MER' && f.rd === rd; }), first = l.filter(function (f) { return f.leg !== 2; });
      return first.length ? [el('h3', C.ROUND[rd], el('span.dim', C.MER[rd].map(function (d) { return W.when(W.season(w) * W.YEAR + d); }).join(' and '))), el('div.ties', first.map(function (f) { return tie(w, f.leg ? [f].concat(l.filter(function (q) { return q.leg === 2 && q.t === f.t; })) : [f]); }))] : null;
    }), g = [0, 1, 2, 3].map(function (n) { return el('div', el('h3', 'Group ' + 'ABCD'[n]), el('table.grid.mini', el('tbody', C.table(w, 'MER', n).map(function (r, i) { return el('tr' + (r.c === w.you.club ? '.me' : '') + (i < 2 ? '.top4' : ''), el('td', O.team(r.c)), el('td.num', r.p), el('td.num', O.plus(r.f - r.a)), el('td.num', el('b', r.pts))); })))); });
    return el('div', w.mer.won >= 0 ? el('p.lampy', W.name(w, w.mer.won) + ' won the European Cup.') : el('p.dim', 'Four clubs from home and twelve from abroad. The top two in each group go through.'), ko, el('div.cols.groups', g));
  }
  /* The leagues abroad: pick a country and see its table. They play out of
     sight on the days the league at home plays. */
  function abroad(w, see) {
    var lands = C.lands().filter(function (n) { return n !== FL.HOME; }), land = lands.indexOf(see.land) >= 0 ? see.land : lands[0], rows = C.away(w, land), last = w.hist.length ? (w.hist[w.hist.length - 1].away || {})[land] : undefined;
    return el('div', UI.pick(lands.map(function (n) { return { v: n, t: n }; }), land, function (v) { O.set('land', v); }, 'Country'),
      el('p.dim', FL.LEAGUES[land] + ': ' + rows.length + ' clubs. ' + (last !== undefined ? 'Champions last season: ' + W.name(w, last) + '. ' : '') + 'They buy, sell and lend players like the clubs at home.'),
      el('div.scroller', el('table.grid.standings', el('thead', el('tr', el('th.num', ''), el('th', 'Club'), [['Played', 'P'], ['Won', 'W'], ['Drawn', 'D'], ['Lost', 'L'], ['+/\u2212'], ['Points', 'Pts']].map(function (t) { return el('th.num', { title: t[0] }, UI.both(t[0], t[1] || t[0])); }))),
        el('tbody', rows.map(function (r, i) { return el('tr', el('td.num.dim', i + 1), el('td', O.team(r.c)), [r.p, r.w, r.d, r.l, O.plus(r.f - r.a)].map(function (v) { return el('td.num', v); }), el('td.num', el('b', r.pts))); })))));
  }
  function leagues(w) { return C.divs(w).map(function (d) { return { v: 'L' + d, t: C.SHORT['L' + d] }; }); }
  function scorers(w, see) {
    var d = see.d || 'L0', key = see.key || 'go', N = { go: 'Goals', as: 'Assists', rt: 'Average mark', cs: 'Clean sheets' }, l = K.top(w, d, 25, key);
    return el('div', el('div.filters', UI.pick(leagues(w), d, function (v) { O.set('d', v); }, 'Division'), UI.pick(Object.keys(N).map(function (k) { return { v: k, t: N[k] }; }), key, function (v) { O.set('key', v); }, 'Best at')),
      UI.table({ key: 'top' + key, cols: [O.COL.who, O.COL.pos, O.COL.club, O.COL.ap, key === 'rt' ? O.COL.avg : O.COL[key]].map(function (c) { return Object.assign({}, c, { off: true }); }), rows: l.filter(function (p) { return key === 'rt' ? W.mean(p) && p.st.ap > 2 : p.st[key]; }), open: function (p) { O.player(p.id); }, none: 'The season has not started yet.' }));
  }

  O.page('matches', 'Matches', function (w, see) {
    var c = w.you.club, tab = see.tab || (c >= 0 ? 'mine' : 'L0'), T = [{ v: 'mine', t: 'Your matches' }].concat(leagues(w), [{ v: 'CUP', t: 'English Cup' }, { v: 'MER', t: 'European Cup' }, { v: 'away', t: 'Abroad' }, { v: 'top', t: 'Scorers' }]);
    if (c < 0) T.shift();
    return el('div', UI.pick(T, tab, function (v) { O.set('tab', v); }, 'Competition'), tab === 'mine' ? fixtures(w, c) : tab === 'CUP' ? cup(w) : tab === 'MER' ? mer(w) : tab === 'away' ? abroad(w, see) : tab === 'top' ? scorers(w, see) : O.standings(C.table(w, tab), +tab.charAt(1)));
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
