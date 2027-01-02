/* Your players: the squad table, team and tactics, a page for every man in
   the world, and private talks. */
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
    name: { k: 'name', t: 'Name', v: function (p) { return p.l; }, c: function (p) { return el('span.whois', O.man(p, UI.both(W.full(p), (p.f ? p.f[0] + '. ' : '') + p.l)), O.flag(p), O.traits(p)); }, cls: 'name' },
    // the same without what he is known for
    who: { k: 'name', t: 'Name', v: function (p) { return p.l; }, c: function (p) { return el('span.whois', O.man(p, UI.both(W.full(p), (p.f ? p.f[0] + '. ' : '') + p.l)), O.flag(p)); }, cls: 'name' },
    pos: { k: 'pos', t: 'Pos', say: 'Position', up: true, v: function (p) { return O.rank(p); }, c: function (p) { return p.pos + (p.alt ? '/' + p.alt : ''); } },
    age: { k: 'age', t: 'Age', num: true, up: true, v: function (p) { return W.age(O.w, p); } },
    r: { k: 'r', t: 'Rating', num: true, v: function (p) { return mid(M.rated(O.w, p)); }, c: O.rating },
    hope: { k: 'hope', t: 'Could reach', num: true, v: function (p) { var q = M.promise(O.w, p); return q ? mid(q) : null; }, c: O.hope },
    cond: { k: 'cond', t: 'Legs', say: 'Condition: how fresh he is', num: true, v: function (p) { return p.cond; }, c: O.legs },
    form: { k: 'form', t: 'Form', say: 'Average mark over the last five', num: true, v: function (p) { var l = p.st.l5; return l.length ? l.reduce(function (a, b) { return a + b; }, 0) / l.length : null; }, c: O.last5 },
    mor: { k: 'mor', t: 'Mood', v: function (p) { return p.mor; }, c: O.mood, num: true },
    role: { k: 'role', t: 'Expects to be', up: true, num: true, v: function (p) { return p.role; }, c: function (p) { return P.ROLES[p.role].t; } },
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
    club: { k: 'club', t: 'Club', v: function (p) { return p.club < 0 ? '' : W.name(O.w, p.club); }, c: function (p) { return O.team(p.club); } },
    nat: { k: 'nat', t: 'From', v: function (p) { return p.nat; } }
  };
  /* How much his rating has changed since 1 July. */
  function change(p) { var v = Math.round((p.r - (p.r0 || p.r)) * 10) / 10; return el('span.' + (v > 0.05 ? 'good' : v < -0.05 ? 'bad' : 'dim'), v > 0.05 ? '+' + v.toFixed(1) : v < -0.05 ? '\u2212' + (-v).toFixed(1) : '\u2013'); }
  COL.diff = { k: 'diff', t: 'Change', say: 'How much his rating has changed since 1 July', num: true, v: function (p) { return p.r - (p.r0 || p.r); }, c: change };
  FL.ATTRS.forEach(function (a) { COL[a] = { k: a, t: LABEL[a].slice(0, a === 'positioning' ? 8 : 9), say: LABEL[a], num: true, v: function (p) { return mid(M.range(O.w, p, a)); }, c: function (p) { var q = M.range(O.w, p, a); return el('span.' + (FL.NEEDS[p.pos][a] ? shade(mid(q)) : 'low'), O.span(q)); } }; });
  function shade(v) { return v >= 76 ? 'good' : v < 45 ? 'low' : 'mid'; }

  /* ---------- Squad ---------- */

  var VIEWS = [{ v: 'now', t: 'Right now', c: 'num name pos age r hope cond form mor role' }, { v: 'season', t: 'This season', c: 'name pos age r diff ap go as avg cs mm card share' }, { v: 'deal', t: 'Contracts', c: 'name pos age r wage until value' }, { v: 'attr', t: 'Attributes', c: 'name pos age r pace stamina strength passing shooting dribbling tackling positioning heading keeping' }];
  O.page('squad', 'Squad', function (w, see) {
    var c = you(), men = W.squad(w, c), away = W.away(w, c), v = VIEWS.filter(function (q) { return q.v === (see.v || 'now'); })[0], l = men.filter(function (p) { return !see.pos || p.pos === see.pos; }), cols = v.c.split(' ').map(function (k) { return COL[k]; });
    var pos = O.POS.map(function (x) { return { v: x.v, t: x.t, n: x.v ? men.filter(function (p) { return p.pos === x.v; }).length : men.length }; });
    return el('div', el('div.head', el('h1', 'Squad'), el('p.dim', UI.count(men.length, 'player') + ' of ' + M.MAX + '. Average age ' + (men.reduce(function (s, p) { return s + W.age(w, p); }, 0) / (men.length || 1)).toFixed(1) + '.')),
      el('div.filters', UI.pick(VIEWS, v.v, function (x) { O.set('v', x); }, 'Columns'), UI.pick(pos, see.pos || '', function (x) { O.set('pos', x); }, 'Position')),
      UI.table({ key: 'squad', cls: 'v-' + v.v, cols: cols, rows: l, sort: 'pos', open: function (p) { O.player(p.id); }, mark: function (p) { return P.out(w, p) ? 'out' : ''; } }),
      away.length ? [el('h2.gap', 'Out on loan'), UI.table({ key: 'away', cols: ['name', 'pos', 'age', 'r', 'club', 'ap', 'go', 'avg', 'share'].map(function (k) { return COL[k]; }), rows: away, sort: 'pos', open: function (p) { O.player(p.id); } })] : null);
  });

  /* ---------- Team and tactics ---------- */

  function model(w) {
    var c = you(), q = W.mine(w), auto = q.xi.length !== 11, list = null;
    function pl(id) { var p = w.players[id]; return p && p.club === c && !p.kid ? p : null; }
    function man(p) { return p && { id: p.id, name: p.l, num: p.num, pos: p.pos, alt: p.alt, attrs: p.a, traits: p.tr, cond: p.cond, off: P.out(w, p) ? P.out(w, p) + (p.inj ? ', ' + P.back(w, p) : '') : '', tags: p.mor < 38 ? ['Unhappy'] : p.form > 1.2 ? ['In form'] : p.form < -1.2 ? ['Out of form'] : [] }; }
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
      profile: function (m) { var l = now(); O.player(m.id, l.xi.concat(l.bench, rest().map(function (p) { return p.id; })).filter(Boolean)); },
      hold: function () {
        var l = now(), xi = l.xi.slice(), bench = l.bench.slice(), own = auto, kept = [q.xi.slice(), q.bench.slice()];
        return function () { list = { xi: xi, bench: bench }; auto = own; q.xi = kept[0]; q.bench = kept[1]; O.keep(); };
      },
      captain: function () { return q.cap; }, setCaptain: function (id) { q.cap = id; O.keep(); },
      auto: function () { var l = FL.Lineup.pick(P.fit(w, c).map(function (p) { return { def: W.def(p), cond: p.cond, p: p }; }), q.tac.formation); list = { xi: l.xi.map(function (m) { return m ? m.p.id : 0; }), bench: l.bench.map(function (m) { return m.p.id; }) }; keep(); },
      when: 'From the start',
      saved: function (paint) {
        var plans = w.you.plans, copy = function (x) { return JSON.parse(JSON.stringify(x)); };
        function board(x) { q.tac = copy(x.tac); q.xi = x.xi.slice(); q.bench = x.bench.slice(); q.take = Object.assign({}, x.take); q.cap = pl(x.cap) ? x.cap : q.cap; auto = q.xi.length !== 11; list = null; O.keep(); paint(); UI.toast(x.n + ' is on the board.'); }
        function save() {
          var plan = FL.Tactics.plan(q.tac), n = el('input', { value: (plan ? plan.name + ' ' : '') + q.tac.formation, maxlength: '24', 'data-first': true });
          UI.ask({ title: 'Save this line-up', body: el('label.field', 'Name', n), options: [{ t: 'Save', v: true, primary: true }, { t: 'Back', v: false, back: true }] }, function (y) { if (!y) return; now(); plans.push({ n: n.value.trim() || q.tac.formation, tac: copy(q.tac), xi: list.xi.slice(), bench: list.bench.slice(), take: Object.assign({}, q.take), cap: q.cap }); O.keep(); paint(); });
        }
        return el('div', UI.choice({ label: 'Who picks the side', list: [{ v: false, t: 'You' }, { v: true, t: 'Assistant' }], get: function () { return auto; }, set: function (v) { if (v) { q.xi = []; q.bench = []; auto = true; list = null; O.keep(); } else { now(); keep(); } paint(); } }),
          el('h3', 'Saved line-ups'), plans.length ? el('ul.plans', plans.map(function (x, i) { return el('li', el('button.link', { onclick: function () { board(x); } }, x.n), el('small.dim', x.tac.formation), el('button.link.dim', { onclick: function () { plans.splice(i, 1); O.keep(); paint(); } }, 'Delete')); })) : el('p.dim', 'Keep a few set-ups ready, such as one for away days.'),
          plans.length < 6 ? el('button.small', { onclick: save }, 'Save this line-up') : null);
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

  /* The men a page can be turned through: those whose names can be pressed
     where it was opened from (or whose "His page", in the academy), each once
     and in the order they stand there. So from a list it is that list, as it
     is sorted. Opened from somewhere that names nobody else, it is your squad
     or your boys if he is one of them, and nobody if he is not. */
  function around(w, p) {
    var from = UI.top() || O.node, ids = [], seen = {}, c = you();
    [].forEach.call(from ? from.querySelectorAll('[data-key]') : [], function (n) { var m = /^(?:p|see)(\d+)$/.exec(n.getAttribute('data-key')), q = m && w.players[m[1]]; if (q && !seen[q.id]) { seen[q.id] = 1; ids.push(q.id); } });
    if (ids.indexOf(p.id) < 0 || ids.length < 2) ids = c >= 0 && p.club === c ? (p.kid ? W.kids(w, c).slice().sort(function (a, b) { return b.pot - a.pot; }) : W.squad(w, c).slice().sort(function (a, b) { return O.rank(a) - O.rank(b); })).map(function (q) { return q.id; }) : [];
    return ids;
  }
  /* A man's page. Swipe it sideways, or press an arrow beside his rating, for
     the next man of the list it was opened from (around), round and round. */
  O.player = function (id, list) {
    var w = O.w, p = w.players[id], box, flip = function () {};
    if (!p) { UI.toast('He has left the game.'); return; }
    list = list || around(w, p);
    function others() { return list.filter(function (i) { return w.players[i]; }); }
    function to(n) { var l = others(), at = l.indexOf(id); if (l.length < 2) return; id = l[((at < 0 ? 0 : at) + n + l.length) % l.length]; p = w.players[id]; box.paint(); box.parentNode.scrollTop = 0; }
    function arrow(n) { var l = others(), q = l.length > 1 && w.players[l[(Math.max(0, l.indexOf(id)) + n + l.length) % l.length]]; return q ? el('button.turn', { 'aria-label': (n < 0 ? 'The man before: ' : 'The next man: ') + W.full(q), title: W.full(q), 'data-key': n < 0 ? 'before' : 'after', onclick: function () { flip(n); } }, n < 0 ? '\u2039' : '\u203a') : null; }
    box = O.sheet(null, function () {
      p = w.players[id]; if (!p) return el('p', 'He has left the game.');
      var mine = O.own(p), c = p.club, know = M.know(w, p), why = mine && !p.kid ? P.reasons(w, p).sort(function (a, b) { return Math.abs(b.v) - Math.abs(a.v); }) : [], kit = c >= 0 ? W.club(w, c)[p.pos === 'GK' ? 'keeper' : 'kit'] : { shirt: '#5b6780' }, st = p.st, better = you() >= 0 && !mine ? M.line(w, you(), p.pos).filter(function (q) { return FL.shown(q.r, q.pos) > mid(M.rated(w, p)); }).length + 1 : 0;
      return [el('div.playerhead', O.face(p, kit, 88), el('div', el('h2', W.full(p), O.flag(p)), el('p', FL.POS_NAME[p.pos] + (p.alt ? ', can play ' + FL.POS_NAME[p.alt].toLowerCase() : '') + '. ', c >= 0 ? O.team(c) : 'No club', p.loan ? [' on loan from ', O.team(p.loan.from)] : null), el('p.dim', W.age(w, p) + ' years old, from ' + FL.place(p.nat) + (p.num && c >= 0 && !p.kid ? '. Number ' + p.num : '') + '. ' + (know > 40 ? W.character(p) + '.' : '') + (p.home !== undefined && p.home === you() && !p.kid ? ' Came through your academy.' : '')), O.retires(p)),
        el('div.rates' + (others().length > 1 ? '' : '.lone'), arrow(-1), el('div.bigrate', el('span', 'Rating'), O.rating(p)), el('div.bigrate', el('span', 'Could reach'), el('b', O.hope(p))), arrow(1))),
        el('div.cols.three', el('div', el('h3', mine ? 'What he can do' : know >= 80 ? 'What he can do' : 'What we think he can do'), O.known(p), attrs(w, p), mine ? null : el('p.dim', M.watcher(w, p) ? 'Your scouts are watching him. Full report about ' + W.when(M.report(w, p)) + '.' : know >= M.FULL ? 'You know all there is to know about him.' : know >= 80 ? 'You know this man well.' : know > 50 ? 'Your scouts have seen him. Press \u201cWatch him\u201d for a closer look.' : 'You have not seen much of him. Press \u201cWatch him\u201d to narrow the ranges.')),
          el('div', el('h3', 'This season'), O.facts([['Played', COL.ap.c(p)], p.pos === 'GK' ? ['Clean sheets', st.cs] : ['Goals', st.go], p.pos === 'GK' ? null : ['Assists', st.as], ['Average mark', COL.avg.c(p)], ['Last five', st.l5.length ? el('span.marks5', st.l5.map(function (v) { return el('i.' + UI.tone(v, 7, 5.9), v.toFixed(1)); })) : '\u2013'], ['Legs', O.legs(p)], mine ? ['Rating since July', change(p)] : null]), past(p)),
          el('div', el('h3', c < 0 ? 'Wants' : 'Contract'), O.facts([c < 0 ? null : ['Wage', UI.money(p.wage) + ' a week'], c < 0 ? null : ['Until', W.expiry(p.until)], mine && !p.kid ? ['Expects to be', P.ROLES[p.role].t] : null, p.rel ? ['Release clause', UI.money(p.rel)] : null, ['Worth about', UI.money(W.value(w, p))], better ? ['In your squad', 'Your ' + (better === 1 ? '' : UI.nth(better) + ' ') + 'best ' + FL.POS_NAME[p.pos].toLowerCase()] : null, !mine && you() >= 0 && !p.kid ? ['Joining you', M.interest(w, p, you()).t] : null]),
            mine && !p.kid ? [el('h3', 'Mood: ', O.mood(p)), el('ul.why', why.slice(0, 6).map(function (q) { return el('li.' + (q.v > 0 ? 'good' : 'bad'), q.t); }), !why.length ? el('li.dim', 'Nothing on his mind.') : null), p.vow ? el('p.warn', P.vowText(p)) : null] : null, p.kid ? el('p.dim', 'In the academy until he turns 19.') : null))];
    }, function () { return p && w.players[id] ? buttons(w, p) : [O.back()]; }, '.wide.player');
    flip = UI.turn(box.parentNode, box, to, function () { return others().length > 1; });
  };

  /* Have the scouts watch one man, as long as it takes. If their hands are full
     you say who they should leave. */
  O.scout = function (p) {
    var w = O.w;
    function go() { M.watch(w, p); O.fresh(); UI.toast('Watching ' + p.l + '. Full report in ' + UI.count(M.weeks(w, p), 'week') + '.'); }
    if (w.you.eyes.length < M.HANDS(M.eyes(w))) { go(); return; }
    O.sheet('Watch ' + p.l, function () {
      return [el('p', 'Your scouts can watch ' + M.HANDS(M.eyes(w)) + ' men at once. Who should they leave?'),
        el('div.bigopts', w.you.eyes.map(function (e) { var m = w.players[e.p]; return el('button.bigopt', { onclick: function () { M.unwatch(w, e.p); UI.close(); go(); } }, el('strong', m ? W.full(m) : e.n), el('span', m ? 'Full report about ' + W.when(M.report(w, m)) + '.' : 'He has left the game.')); }))];
    }, [O.back('Not now')]);
  };

  function buttons(w, p) {
    var l = [], b = function (t, fn, off, main, small) { l.push(el('button' + (main ? '.primary' : ''), { onclick: fn, disabled: !!off, title: off || undefined, 'data-key': 'do-' + t }, t, small ? el('small', small) : null)); }, c = you(), mine = O.own(p), no, x, star = w.you.stars.indexOf(p.id) >= 0;
    if (c >= 0 && mine && p.kid) {
      b('Give him a contract', function () { O.signBoy(p); }, '', true);
      b('Let him go', function () { O.letGo(p, UI.close); });
    } else if (c >= 0 && mine) {
      if (!p.loan) {
        if (p.want) b('Talk to him', function () { O.talk(p.id); }, P.canTalk(w, p) ? '' : 'You spoke to him lately. Give it a few days.', true);
        b('New contract', function () { O.buy(p); }, '', !p.want);
        b('Sell or lend', function () { O.sell(p); });
        if (W.mine(w).cap !== p.id) b('Make him captain', function () { W.mine(w).cap = p.id; UI.toast(p.l + ' has the armband.'); O.fresh(); });
      }
    } else if (c >= 0 && !p.kid) {
      no = M.wont(w, p); x = p.club >= 0 && M.loan(w, p);
      b('Sign him', function () { O.buy(p); }, no, true, no ? '' : UI.money(M.price(w, p).all));
      if (x && !x.no) b('Borrow him', function () { O.buy(p, true); }, '', false, UI.money(x.all));
      var eye = M.watcher(w, p);
      if (eye) b('Stop watching him', function () { M.unwatch(w, p.id); O.fresh(); }); else if (M.know(w, p) < M.FULL) b('Watch him', function () { O.scout(p); });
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
      return [el('div.playerhead.small', O.face(p, W.club(w, p.club).kit, 56), el('p', why.length ? 'What is on his mind: ' + why.slice(0, 2).map(function (q) { return q.t.toLowerCase(); }).join(', and ') + '.' : 'He seems fine. He is listening.')), el('div.bigopts', P.topics(w, p).map(function (t) { return el('button.bigopt', { onclick: function () { out = P.say(w, p, t.k); if (m) { m.done = 1; m.said = out.t; } box.paint(); O.paint(); O.keep(); } }, el('strong', t.t)); }))];
    }, function () { return [O.back(out ? 'Close' : 'Say nothing')]; });
  };
})(typeof window !== 'undefined' ? window : globalThis);
