/* Your players: the squad table, team and tactics, a page for every man in
   the world, private talks, and contracts. */
(function (root) {
  'use strict';
  var FL = root.FL, UI = FL.UI, el = UI.el, W = FL.World, C = FL.Calendar, P = FL.People, M = FL.Market, Y = FL.Money, K = FL.Career, O = FL.Office;
  var LABEL = { pace: 'Pace', stamina: 'Stamina', strength: 'Strength', passing: 'Passing', shooting: 'Shooting', dribbling: 'Dribbling', tackling: 'Tackling', positioning: 'Positioning', heading: 'Heading', keeping: 'Goalkeeping' };
  O.LABEL = LABEL;
  function you() { return O.w.you.club; }
  function mid(q) { return (q[0] + q[1]) / 2; }

  /* ---------- Columns, shared with the transfer lists ---------- */

  var COL = O.COL = {
    num: { k: 'num', t: 'No.', num: true, up: true, v: function (p) { return p.num; }, cls: 'dim' },
    name: { k: 'name', t: 'Name', v: function (p) { return p.l; }, c: function (p) { return el('span.whois', O.man(p, UI.both(W.full(p), (p.f ? p.f[0] + '. ' : '') + p.l)), O.flag(p)); }, cls: 'name' },
    pos: { k: 'pos', t: 'Pos', say: 'Position', up: true, v: function (p) { return O.rank(p); }, c: function (p) { return p.pos + (p.alt ? '/' + p.alt : ''); } },
    age: { k: 'age', t: 'Age', num: true, up: true, v: function (p) { return W.age(O.w, p); } },
    r: { k: 'r', t: 'Rating', num: true, v: function (p) { return mid(M.rated(O.w, p)); }, c: O.rating },
    hope: { k: 'hope', t: 'Could reach', num: true, v: function (p) { var q = M.promise(O.w, p); return q ? mid(q) : null; }, c: O.hope },
    cond: { k: 'cond', t: 'Legs', say: 'Condition: how fresh he is', num: true, v: function (p) { return p.cond; }, c: O.legs },
    form: { k: 'form', t: 'Form', say: 'Average mark over the last five', num: true, v: function (p) { var l = p.st.l5; return l.length ? l.reduce(function (a, b) { return a + b; }, 0) / l.length : null; }, c: O.last5 },
    mor: { k: 'mor', t: 'Mood', v: function (p) { return p.mor; }, c: O.mood, num: true },
    role: { k: 'role', t: 'Told he is', up: true, num: true, v: function (p) { return p.role; }, c: function (p) { return P.ROLES[p.role].t; } },
    ap: { k: 'ap', t: 'Played', num: true, v: function (p) { return p.st.ap; }, c: function (p) { return p.st.ap ? p.st.ap - p.st.on + (p.st.on ? ' (' + p.st.on + ')' : '') : '\u2013'; }, say: 'Matches started, and as a substitute in brackets' },
    go: { k: 'go', t: 'Goals', num: true, v: function (p) { return p.st.go; } },
    as: { k: 'as', t: 'Assists', num: true, v: function (p) { return p.st.as; } },
    avg: { k: 'avg', t: 'Average', say: 'Average mark this season', num: true, v: function (p) { return W.mean(p) || null; }, c: function (p) { var v = W.mean(p); return v ? el('span.' + UI.tone(v, 7, 5.9), v.toFixed(2)) : el('span.dim', '\u2013'); } },
    cs: { k: 'cs', t: 'Clean sheets', num: true, v: function (p) { return p.st.cs; } },
    mm: { k: 'mm', t: 'Man of match', num: true, v: function (p) { return p.st.mm; } },
    card: { k: 'card', t: 'Cards', num: true, v: function (p) { return p.st.yc + p.st.rc * 3; }, c: function (p) { return p.st.yc + (p.st.rc ? ' + ' + p.st.rc + ' red' : ''); } },
    share: { k: 'share', t: 'Playing', say: 'Share of the football he has been getting lately', num: true, v: function (p) { return p.play; }, c: function (p) { return Math.round(p.play * 100) + '%'; } },
    wage: { k: 'wage', t: 'Wage', num: true, v: function (p) { return p.wage; }, c: function (p) { return p.wage ? UI.money(p.wage) : '\u2013'; } },
    until: { k: 'until', t: 'Until', num: true, up: true, v: function (p) { return p.club < 0 ? null : p.until; }, c: function (p) { return p.club < 0 ? '\u2013' : el('span' + (p.until === W.season(O.w) ? '.bad' : ''), UI.both(W.expiry(p.until), String(W.expiry(p.until)).replace(/^\D+/, ''))); } },
    value: { k: 'value', t: 'Worth', num: true, v: function (p) { return W.value(O.w, p); }, c: function (p) { return UI.money(W.value(O.w, p)); } },
    rel: { k: 'rel', t: 'Release clause', num: true, v: function (p) { return p.rel || null; }, c: function (p) { return p.rel ? UI.money(p.rel) : '\u2013'; } },
    club: { k: 'club', t: 'Club', v: function (p) { return p.club < 0 ? '' : W.name(O.w, p.club); }, c: function (p) { return O.team(p.club); } },
    nat: { k: 'nat', t: 'From', v: function (p) { return p.nat; } }
  };
  FL.ATTRS.forEach(function (a) { COL[a] = { k: a, t: LABEL[a].slice(0, a === 'positioning' ? 8 : 9), say: LABEL[a], num: true, v: function (p) { return mid(M.range(O.w, p, a)); }, c: function (p) { var q = M.range(O.w, p, a); return el('span.' + (FL.NEEDS[p.pos][a] ? shade(mid(q)) : 'low'), O.span(q)); } }; });
  function shade(v) { return v >= 76 ? 'good' : v < 45 ? 'low' : 'mid'; }

  /* ---------- Squad ---------- */

  var VIEWS = [{ v: 'now', t: 'Right now', c: 'num name pos age r hope cond form mor role' }, { v: 'season', t: 'This season', c: 'name pos age ap go as avg cs mm card share' }, { v: 'deal', t: 'Contracts', c: 'name pos age r wage until value rel role' }, { v: 'attr', t: 'Attributes', c: 'name pos age r pace stamina strength passing shooting dribbling tackling positioning heading keeping' }];
  O.page('squad', 'Squad', function (w, see) {
    var c = you(), men = W.squad(w, c), away = W.away(w, c), v = VIEWS.filter(function (q) { return q.v === (see.v || 'now'); })[0], l = men.filter(function (p) { return !see.pos || p.pos === see.pos; }), q = W.mine(w), cols = v.c.split(' ').map(function (k) { return COL[k]; });
    var pos = O.POS.map(function (x) { return { v: x.v, t: x.t, n: x.v ? men.filter(function (p) { return p.pos === x.v; }).length : men.length }; });
    return el('div', el('div.head', el('h1', 'Squad'), el('p.dim', UI.count(men.length, 'player') + ' of ' + M.MAX + '. Average age ' + (men.reduce(function (s, p) { return s + W.age(w, p); }, 0) / (men.length || 1)).toFixed(1) + '. ' + UI.money(Math.max(0, q.bill - Y.wages(w, c))) + ' a week left for wages.')),
      el('div.filters', UI.pick(VIEWS, v.v, function (x) { O.set('v', x); }, 'Columns'), UI.pick(pos, see.pos || '', function (x) { O.set('pos', x); }, 'Position')),
      UI.table({ key: 'squad', cls: 'v-' + v.v, cols: cols, rows: l, sort: 'pos', open: function (p) { O.player(p.id); }, mark: function (p) { return P.out(w, p) ? 'out' : ''; } }),
      away.length ? [el('h2.gap', 'Out on loan'), UI.table({ key: 'away', cols: ['name', 'pos', 'age', 'r', 'club', 'ap', 'go', 'avg', 'share'].map(function (k) { return COL[k]; }), rows: away, sort: 'pos', open: function (p) { O.player(p.id); } })] : null);
  });

  /* ---------- Team and tactics ---------- */

  function model(w) {
    var c = you(), q = W.mine(w), auto = q.xi.length !== 11, list = null;
    function pl(id) { var p = w.players[id]; return p && p.club === c && !p.kid ? p : null; }
    function man(p) { return p && { id: p.id, name: p.l, num: p.num, pos: p.pos, alt: p.alt, attrs: p.a, cond: p.cond, off: P.out(w, p) ? P.out(w, p) + (p.inj ? ', ' + P.back(w, p) : '') : '', tags: p.mor < 38 ? ['Unhappy'] : p.form > 1.2 ? ['In form'] : p.form < -1.2 ? ['Out of form'] : [] }; }
    function there(m, i) { return i < 0 ? [m.pos] : FL.FORMATIONS[q.tac.formation][i]; }
    function now() {
      if (list) return list;
      if (auto) { var l = K.lineup(w, c); list = { xi: l.xi.map(function (p) { return p ? p.id : 0; }), bench: l.bench.map(function (p) { return p.id; }) }; }
      else list = { xi: q.xi.map(function (i) { return pl(i) ? i : 0; }), bench: q.bench.filter(function (i) { return pl(i) && q.xi.indexOf(i) < 0; }) };
      top(); return list;
    }
    /* Seven on the bench whenever there are men for it. */
    function top() { var used = {}; list.xi.concat(list.bench).forEach(function (i) { used[i] = 1; }); if (list.bench.length < 7) FL.Lineup.bench(P.fit(w, c).filter(function (p) { return !used[p.id]; }).map(function (p) { return { def: W.def(p), cond: p.cond, p: p }; }), 7 - list.bench.length).forEach(function (m) { if (list.bench.length < 7) list.bench.push(m.p.id); }); list.bench = list.bench.slice(0, 7); }
    function rest() { var l = now(), used = {}; l.xi.concat(l.bench).forEach(function (i) { used[i] = 1; }); return W.squad(w, c).filter(function (p) { return !used[p.id]; }).sort(function (a, b) { return O.rank(a) - O.rank(b); }); }
    function keep() { q.xi = list.xi.slice(); q.bench = list.bench.slice(); auto = false; O.keep(); }
    return {
      kit: W.club(w, c).kit, keeper: W.club(w, c).keeper,
      slots: function () { return FL.FORMATIONS[q.tac.formation]; }, men: function () { return now().xi.map(function (i) { return man(pl(i)); }); }, bench: function () { return now().bench.map(function (i) { return man(pl(i)); }); }, rest: function () { return rest().map(man); },
      fit: function (m, i) { return FL.Lineup.rating(W.def(w.players[m.id]), there(m, i)); },
      today: function (m, i) { return FL.Lineup.today(W.def(w.players[m.id]), m.cond, there(m, i)); },
      swap: function (a, b) {
        var l = now(), r = rest().map(function (p) { return p.id; }), z = { xi: l.xi, bench: l.bench, rest: r }, x = z[a.z][a.i], y = z[b.z][b.i], p;
        p = b.z === 'xi' ? w.players[x] : a.z === 'xi' ? w.players[y] : null;
        if (p && a.z !== b.z && P.out(w, p)) return p.l + ' cannot play: ' + P.out(w, p).toLowerCase() + '.';
        z[a.z][a.i] = y || 0; z[b.z][b.i] = x || 0; list.bench = list.bench.filter(Boolean); top(); keep();
        return '';
      },
      tac: function () { var l = now(), t = {}, k; for (k in q.take) t[k] = q.take[k] ? l.xi.indexOf(q.take[k]) : -1; return Object.assign({}, q.tac, { takers: t }); },
      set: function (ch) {
        var k, l = now();
        if (ch.takers) { for (k in ch.takers) q.take[k] = ch.takers[k] >= 0 ? l.xi[ch.takers[k]] : 0; O.keep(); return; }
        if (ch.formation && ch.formation !== q.tac.formation) {
          var men = l.xi.map(pl).filter(Boolean).map(function (p) { return { def: W.def(p), cond: p.cond, p: p }; });
          q.tac.roles = q.tac.roles.map(function () { return ''; }); q.tac.formation = ch.formation;
          if (auto) list = null; else { list.xi = FL.Lineup.arrange(men, ch.formation).map(function (m) { return m ? m.p.id : 0; }); keep(); }
          O.keep(); return;
        }
        Object.assign(q.tac, ch); O.keep();
      },
      note: function () { return auto ? 'Your assistant picks the side before every match. Swap anybody and it is yours.' : ''; },
      profile: function (m) { O.player(m.id); },
      hold: function () {
        var l = now(), xi = l.xi.slice(), bench = l.bench.slice(), own = auto, kept = [q.xi.slice(), q.bench.slice()];
        return function () { list = { xi: xi, bench: bench }; auto = own; q.xi = kept[0]; q.bench = kept[1]; O.keep(); };
      },
      captain: function () { return q.cap; }, setCaptain: function (id) { q.cap = id; O.keep(); },
      auto: function () { var l = FL.Lineup.pick(P.fit(w, c).map(function (p) { return { def: W.def(p), cond: p.cond, p: p }; }), q.tac.formation); list = { xi: l.xi.map(function (m) { return m ? m.p.id : 0; }), bench: l.bench.map(function (m) { return m.p.id; }) }; keep(); },
      extra: function () {
        var plans = w.you.plans;
        return el('div', el('h3', 'Who picks the side'), UI.choice({ label: 'Before each match', list: [{ v: false, t: 'You' }, { v: true, t: 'Assistant' }], get: function () { return auto; }, set: function (v) { if (v) { q.xi = []; q.bench = []; } else { now(); keep(); } O.fresh(); } }),
          el('h3', 'Saved line-ups'), plans.length ? el('ul.plans', plans.map(function (x, i) { return el('li', el('button.link', { onclick: function () { q.tac = JSON.parse(JSON.stringify(x.tac)); q.xi = x.xi.slice(); q.bench = x.bench.slice(); q.take = Object.assign({}, x.take); q.cap = pl(x.cap) ? x.cap : q.cap; O.fresh(); UI.toast(x.n + ' is on the board.'); } }, x.n), el('small.dim', x.tac.formation), el('button.link.dim', { onclick: function () { plans.splice(i, 1); O.fresh(); } }, 'Delete')); })) : el('p.dim', 'Keep a few set-ups ready, such as one for away days.'),
          plans.length < 6 ? el('button.small', { onclick: function () {
            var n = el('input', { value: q.tac.formation + ' ' + ['', 'defend', 'attack'][q.tac.mentality < 0 ? 1 : q.tac.mentality > 0 ? 2 : 0], maxlength: '24', 'data-first': true });
            UI.ask({ title: 'Save this line-up', body: el('label.field', 'Name', n), options: [{ t: 'Save', v: true, primary: true }, { t: 'Back', v: false, back: true }] }, function (y) { if (!y) return; now(); plans.push({ n: n.value.trim() || q.tac.formation, tac: JSON.parse(JSON.stringify(q.tac)), xi: list.xi.slice(), bench: list.bench.slice(), take: Object.assign({}, q.take), cap: q.cap }); O.fresh(); });
          } }, 'Save this line-up') : null);
      }
    };
  }
  O.page('tactics', 'Tactics', function (w) { return el('div', el('div.head', el('h1', 'Team and tactics')), FL.TeamSheet(model(w)).node); });

  /* ---------- One man ---------- */

  function attrs(w, p) {
    var need = FL.NEEDS[p.pos], keys = FL.ATTRS.filter(function (k) { return k !== 'keeping' || p.pos === 'GK'; }).sort(function (a, b) { return (need[b] || 0) - (need[a] || 0); });
    var row = function (k) { var q = M.range(w, p, k), v = mid(q); return el('li', el('span', LABEL[k]), el('span.meter', el('i.' + shade(v), { style: 'left:' + q[0] + '%;width:' + Math.max(1.5, q[1] - q[0]) + '%' }), el('u.' + shade(v), { style: 'width:' + q[0] + '%' })), el('b.' + shade(v), O.span(q))); };
    // first the ones his rating is made of, the most important at the top
    return [el('ul.attrs', keys.filter(function (k) { return need[k]; }).map(row)), el('p.dim.rest', (need[keys[0]] > 0.5 ? LABEL[keys[0]] + ' is most of a ' : 'The higher up, the more it counts in a ') + FL.POS_NAME[p.pos].toLowerCase() + '\u2019s rating. These do not count:'),
      el('ul.attrs.others', keys.filter(function (k) { return !need[k]; }).map(function (k) { return el('li', el('span', LABEL[k]), el('b', O.span(M.range(w, p, k)))); }))];
  }
  function past(p) {
    var h = p.hist.slice().reverse(), w = O.w;
    if (!h.length) return null;
    var a = 0, g = 0; p.hist.forEach(function (x) { a += x[2]; g += x[3]; });
    return [el('h3', 'Career: ' + UI.count(a, 'match', 'matches') + ', ' + UI.count(g, 'goal')), el('div.scroller', el('table.grid.mini', el('thead', el('tr', ['Season', 'Club', 'Played', 'Goals', 'Assists', 'Average'].map(function (t, i) { return el('th' + (i > 1 ? '.num' : ''), t); }))), el('tbody', h.slice(0, 8).map(function (x) { return el('tr', el('td', W.label(x[0])), el('td', x[1] < 0 ? '\u2013' : W.name(w, x[1])), el('td.num', x[2]), el('td.num', x[3]), el('td.num', x[4]), el('td.num', (x[5] / 100).toFixed(2))); }))))];
  }

  O.player = function (id) {
    var w = O.w, p = w.players[id];
    if (!p) { UI.toast('He has left the game.'); return; }
    O.sheet(null, function () {
      p = w.players[id]; if (!p) return el('p', 'He has left the game.');
      var mine = O.own(p), c = p.club, know = M.know(w, p), why = mine && !p.kid ? P.reasons(w, p).sort(function (a, b) { return Math.abs(b.v) - Math.abs(a.v); }) : [], kit = c >= 0 ? W.club(w, c)[p.pos === 'GK' ? 'keeper' : 'kit'] : { shirt: '#5b6780' }, st = p.st, better = you() >= 0 && !mine ? M.line(w, you(), p.pos).filter(function (q) { return FL.shown(q.r, q.pos) > mid(M.rated(w, p)); }).length + 1 : 0;
      return [el('div.playerhead', FL.face(p.look, kit, 88), el('div', el('h2', W.full(p), O.flag(p)), el('p', FL.POS_NAME[p.pos] + (p.alt ? ', can play ' + FL.POS_NAME[p.alt].toLowerCase() : '') + '. ', c >= 0 ? O.team(c) : 'No club', p.loan ? [' on loan from ', O.team(p.loan.from)] : null), el('p.dim', W.age(w, p) + ' years old, from ' + p.nat + (p.num && c >= 0 && !p.kid ? '. Number ' + p.num : '') + '. ' + (know > 40 ? W.character(p) + '.' : '') + (p.home !== undefined && p.home === you() && !p.kid ? ' Came through your academy.' : ''))),
        el('div.bigrate', el('span', 'Rating'), O.rating(p)), el('div.bigrate', el('span', 'Could reach'), el('b', O.hope(p)))),
        el('div.cols.three', el('div', el('h3', mine ? 'What he can do' : know >= 80 ? 'What he can do' : 'What we think he can do'), attrs(w, p), mine ? null : el('p.dim', M.watcher(w, p) ? M.watcher(w, p).n + ' is watching him. Full report about ' + W.when(M.report(w, M.watcher(w, p))) + '.' : know >= M.FULL ? 'You know all there is to know about him.' : know >= 80 ? 'You know this man well.' : know > 50 ? 'Your scouts have watched him. Press \u201cScout him\u201d for a closer look.' : 'You have not seen much of him. Press \u201cScout him\u201d to narrow the ranges.')),
          el('div', el('h3', 'This season'), O.facts([['Played', COL.ap.c(p)], p.pos === 'GK' ? ['Clean sheets', st.cs] : ['Goals', st.go], p.pos === 'GK' ? null : ['Assists', st.as], ['Average mark', COL.avg.c(p)], ['Last five', st.l5.length ? el('span.marks5', st.l5.map(function (v) { return el('i.' + UI.tone(v, 7, 5.9), v.toFixed(1)); })) : '\u2013'], ['Legs', O.legs(p)]]), past(p)),
          el('div', el('h3', c < 0 ? 'Wants' : 'Contract'), O.facts([c < 0 ? null : ['Wage', UI.money(p.wage) + ' a week'], c < 0 ? null : ['Until', W.expiry(p.until)], mine && !p.kid ? ['Told he is', P.ROLES[p.role].t] : null, p.rel ? ['Release clause', UI.money(p.rel)] : null, ['Worth about', UI.money(W.value(w, p))], better ? ['In your squad', 'Your ' + (better === 1 ? '' : UI.nth(better) + ' ') + 'best ' + FL.POS_NAME[p.pos].toLowerCase()] : null, !mine && you() >= 0 && !p.kid ? ['Joining you', M.interest(w, p, you()).t] : null]),
            mine && !p.kid ? [el('h3', 'Mood: ', O.mood(p)), el('ul.why', why.slice(0, 6).map(function (q) { return el('li.' + (q.v > 0 ? 'good' : 'bad'), q.t); }), !why.length ? el('li.dim', 'Nothing on his mind.') : null), p.vow ? el('p.warn', P.vowText(p)) : null, train(w, p)] : null, p.kid ? el('p.dim', 'In the academy until he turns 19.') : null, mine && p.kid ? train(w, p) : null))];
    }, function () { return p && w.players[id] ? buttons(w, p) : [O.back()]; }, '.wide.player');
  };

  function train(w, p) {
    return el('div.options', UI.choice({ label: 'Extra training', list: [{ v: '', t: 'None' }].concat(FL.ATTRS.filter(function (k) { return k !== 'keeping' || p.pos === 'GK'; }).map(function (k) { return { v: k, t: LABEL[k] }; })), get: function () { return p.foc; }, set: function (v) { p.foc = v; O.keep(); } }), p.pos === 'GK' ? null : UI.choice({ label: 'Learn a position', list: O.learn(p), get: function () { return p.learn ? p.learn.pos : ''; }, set: function (v) { O.teach(p, v); } }));
  }
  O.learn = function (p) { return [{ v: '', t: 'None' }].concat(FL.POSITIONS.filter(function (q) { return q !== 'GK' && q !== p.pos && q !== p.alt; }).map(function (q) { return { v: q, t: FL.POS_NAME[q] + (p.learn && p.learn.pos === q ? ', ' + p.learn.n + ' weeks' : '') }; })); };
  O.teach = function (p, v) { p.learn = v ? { pos: v, n: Math.round(14 + (1 - FL.fits(p.pos, v)) * 90) } : null; O.keep(); };

  /* Send a scout to watch one man, as long as it takes. */
  O.scout = function (p) {
    var w = O.w;
    O.sheet('Scout ' + p.l, function () {
      var s = w.you.scouts;
      return [el('p', s.length ? 'He watches ' + p.l + ' and nobody else. The ranges get narrower every week, and he tells you when there is nothing left to find out.' : 'You have no scouts. Take one on under Transfers, Scouts.'),
        el('div.bigopts', s.map(function (q) {
          var on = q.on && w.players[q.on], at = M.REGIONS.filter(function (x) { return x.v === q.at; })[0];
          return el('button.bigopt', { disabled: !!q.trip, onclick: function () { M.watch(w, q, p); UI.close(); O.fresh(); } }, el('strong', q.n, ' ', UI.stars(q.sk)), el('span', q.trip ? 'Looking for boys in ' + FL.Youth.land(q.trip.at).t + ' until ' + W.when(FL.Youth.home(w, q)) + '.' : 'Full report in about ' + UI.count(M.weeks(w, q, p), 'week') + '. ' + (on ? 'He would stop watching ' + on.l + '.' : at ? 'Leaves ' + at.t + ' until then.' : 'He is free.')));
        }))];
    }, [w.you.scouts.length ? null : el('button.primary', { onclick: function () { while (UI.stack.length > 1) UI.close(); O.see = Object.assign({}, O.see, { tab: 'scouts' }); O.go('market', { tab: 'scouts' }); } }, 'Find a scout'), O.back('Not now')]);
  };

  function buttons(w, p) {
    var l = [], b = function (t, fn, off, main) { l.push(el('button' + (main ? '.primary' : ''), { onclick: fn, disabled: !!off, title: off || undefined, 'data-key': 'do-' + t }, t)); }, c = you(), mine = O.own(p), no = '', star = w.you.stars.indexOf(p.id) >= 0;
    if (c >= 0 && mine && p.kid) {
      b('Give him a contract', function () { O.signBoy(p); }, '', true);
      b('Let him go', function () { O.letGo(p, UI.close); });
    } else if (c >= 0 && mine) {
      if (!p.loan) {
        if (p.want) b('Talk to him', function () { O.talk(p.id); }, P.canTalk(w, p) ? '' : 'You spoke to him lately. Give it a few days.', true);
        b('New contract', function () { O.terms(p, null); }, p.off > w.day ? 'He will not discuss it until ' + W.when(p.off) + '.' : '', !p.want);
        b('Sell or lend', function () { O.sell(p); });
        if (W.mine(w).cap !== p.id) b('Make him captain', function () { W.mine(w).cap = p.id; UI.toast(p.l + ' has the armband.'); O.fresh(); });
      }
    } else if (c >= 0 && !p.kid) {
      no = M.barred(w, p);
      if (p.club < 0) b('Offer a contract', function () { O.terms(p, null); }, no || (p.off > w.day ? 'He will not talk to you until ' + W.when(p.off) + '.' : ''), true);
      else { var d = M.live(w, p); if (d) l.push.apply(l, O.dealButtons(d, p)); else { b('Make an offer', function () { O.bid(p, false); }, no, true); b('Ask to borrow him', function () { O.bid(p, true); }, no); } }
      var eye = M.watcher(w, p);
      if (eye) b('Stop watching him', function () { M.unwatch(eye); O.fresh(); }); else if (M.know(w, p) < M.FULL) b('Scout him', function () { O.scout(p); });
      b(star ? 'Off the shortlist' : 'Shortlist him', function () { if (star) w.you.stars.splice(w.you.stars.indexOf(p.id), 1); else w.you.stars.push(p.id); O.fresh(); });
      if (no) l.push(el('span.dim.note', no));
    }
    l.push(O.back());
    return l;
  }

  /* ---------- A quiet word ---------- */

  O.talk = function (id, m) {
    var w = O.w, p = w.players[id], out = null;
    O.sheet('A word with ' + p.l, function (box) {
      if (out) return [el('p.said.' + (out.good ? 'good' : 'bad'), out.t), el('p', 'Mood: ', O.mood(p))];
      var why = P.reasons(w, p).filter(function (q) { return q.v < 0; }).sort(function (a, b) { return a.v - b.v; });
      return [el('div.playerhead.small', FL.face(p.look, W.club(w, p.club).kit, 56), el('p', why.length ? 'What is on his mind: ' + why.slice(0, 2).map(function (q) { return q.t.toLowerCase(); }).join(', and ') + '.' : 'He seems fine. He is listening.')), el('div.bigopts', P.topics(w, p).map(function (t) { return el('button.bigopt', { onclick: function () { out = P.say(w, p, t.k); if (m) { m.done = 1; m.said = out.t; } box.paint(); O.paint(); O.keep(); } }, el('strong', t.t)); }))];
    }, function () { return [O.back(out ? 'Close' : 'Say nothing')]; });
  };

  /* ---------- Contracts ---------- */

  O.terms = function (p, d) {
    var w = O.w, c = you(), mine = O.own(p), q = M.wants(w, p, c), t = { wage: q.open, years: q.years, role: mine ? Math.min(p.role, q.role) : q.role, bonus: q.bonus, rel: 0 }, last = null, pips, box;
    function room() { return W.mine(w).bill - Y.wages(w, c) + (mine ? p.wage : 0) - t.wage; }
    box = O.sheet(mine ? 'New terms for ' + p.l : 'Terms for ' + p.l, function () {
      pips = 5 - (p.cold || 0); q = M.wants(w, p, c, t.role);
      return [el('div.playerhead.small', FL.face(p.look, W.club(w, c).kit, 56), el('div', el('p', last ? last.say : 'He is asking for ' + UI.money(q.open) + ' a week for ' + UI.count(q.years, 'season') + '.' + (mine ? ' He is on ' + UI.money(p.wage) + ' now.' : '')), el('p.pips', el('span.dim', 'Patience '), [1, 2, 3, 4, 5].map(function (n) { return el('i' + (n <= pips ? '.on' : '')); })))),
        el('div.options', UI.dial({ label: 'Wage a week', get: function () { return t.wage; }, set: function (v) { t.wage = Math.max(50, v); }, step: O.step, show: UI.money, after: note }), UI.dial({ label: 'Length', get: function () { return t.years; }, set: function (v) { t.years = v; }, step: function (v, n) { return Math.max(1, Math.min(5, v + n)); }, show: function (v) { return UI.count(v, 'season') + ', to ' + W.expiry(W.season(w) + v - (mine ? 0 : 1)); } }),
          UI.choice({ label: 'What you tell him', list: P.ROLES.map(function (r, i) { return { v: i, t: r.t, say: r.say }; }), get: function () { return t.role; }, set: function (v) { t.role = v; } }), UI.dial({ label: 'Signing bonus', get: function () { return t.bonus; }, set: function (v) { t.bonus = v; }, step: O.step, show: function (v) { return v ? UI.money(v) : 'None'; }, after: note }),
          UI.choice({ label: 'Release clause', list: [0, 1.25, 1.5, 2, 3].map(function (k) { var v = k ? W.round(W.value(w, p) * k) : 0; return { v: v, t: v ? UI.money(v) : 'None', say: 'Lets him leave if anybody pays it.' }; }), get: function () { return t.rel; }, set: function (v) { t.rel = v; } })), el('p.room')];
    }, function () {
      return [el('button.primary', { 'data-first': true, 'data-key': 'offer', onclick: function () {
        var no = M.tooMuch(w, p, t); if (no) { UI.toast(no); return; }
        var a = M.talk(w, p, t, d);
        if (a.ok) { if (d) { d.st = 'done'; FL.News.done(w, 'deal', d.i); } UI.close(); UI.toast(mine ? p.l + ' signs until ' + W.expiry(p.until) + '.' : p.l + ' is yours, until ' + W.expiry(p.until) + '.'); O.fresh(); return; }
        if (a.gone || a.full) { UI.close(); UI.toast(a.say); O.fresh(); return; }
        last = a; box.paint(); note(); O.keep();
      } }, 'Make this offer'), el('button', { onclick: O.shut, 'data-back': true, 'data-key': 'back' }, 'Leave it for now')];
    });
    function note() {
      var n = box.querySelector('.room'), v = room(), move = v < 0 ? Math.ceil(-v * 52 / 1000) * 1000 : 0, spare = W.mine(w).fees - (d && !d.loan ? d.fee * d.now : 0);
      if (!n) return;
      n.className = 'room' + (v < 0 ? ' bad' : ' dim');
      UI.clear(n).append(el('span', v < 0 ? 'That is ' + UI.money(-v) + ' a week over your wage budget.' : UI.money(v) + ' a week left for wages after this.' + (t.bonus ? ' The bonus comes out of the bank.' : '')));
      if (v < 0 && spare >= move) n.append(el('button.small', { 'data-key': 'cover', onclick: function () { Y.shift(w, move); O.fresh(); note(); } }, 'Move ' + UI.money(move) + ' from fees to cover it'));
    }
    box.after = note; note();
  };
})(typeof window !== 'undefined' ? window : globalThis);
