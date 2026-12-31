/* The club itself (ground, board, money, name and colours), training, and
   the history book. */
(function (root) {
  'use strict';
  var FL = root.FL, UI = FL.UI, el = UI.el, W = FL.World, C = FL.Calendar, P = FL.People, M = FL.Market, Y = FL.Money, O = FL.Office;
  function you() { return O.w.you.club; }
  function low(t) { return t.charAt(0).toLowerCase() + t.slice(1); }
  function thousands(n) { return n.toLocaleString('en-GB'); }

  /* ---------- Training ---------- */

  function change(p) { var v = Math.round((p.r - (p.r0 || p.r)) * 10) / 10; return el('span.' + (v > 0.05 ? 'good' : v < -0.05 ? 'bad' : 'dim'), v > 0.05 ? '+' + v.toFixed(1) : v < -0.05 ? '\u2212' + (-v).toFixed(1) : '\u2013'); }
  var DIFF = { k: 'diff', t: 'This season', say: 'How much his rating has changed since 1 July', num: true, v: function (p) { return p.r - (p.r0 || p.r); }, c: change };
  O.COL.diff = DIFF;

  O.page('training', 'Training', function (w, see) {
    var c = you(), q = W.mine(w), men = W.squad(w, c), extra = [{ v: '', t: 'None' }].concat(FL.ATTRS.map(function (k) { return { v: k, t: O.LABEL[k] }; }));
    var head = el('div.head', el('h1', 'Training'));
    return el('div', head, el('div.cols.wide', el('div.options', UI.choice({ label: 'What you work on', list: P.PLANS, get: function () { return q.plan; }, set: function (v) { q.plan = v; O.keep(); } }), UI.choice({ label: 'How hard', list: P.HARD, get: function () { return q.hard; }, set: function (v) { q.hard = v; O.keep(); } })),
      el('p.dim', 'Players improve fastest when they are young, play often and have room to grow. From about 30 the legs go first. The training ground is level ' + q.fac.tr + ' of 10.')),
      UI.table({ key: 'train', cols: [O.COL.name, O.COL.pos, O.COL.age, O.COL.r, DIFF, O.COL.hope, O.COL.cond,
        { k: 'foc', t: 'Extra work', v: function (p) { return p.foc; }, c: function (p) { return UI.select(p.pos === 'GK' ? extra : extra.filter(function (x) { return x.v !== 'keeping'; }), p.foc, function (v) { p.foc = v; O.keep(); }, 'Extra work for ' + p.l); } },
        { k: 'lea', t: 'New position', v: function (p) { return p.learn ? p.learn.pos : ''; }, c: function (p) { return p.pos === 'GK' ? '' : UI.select(O.learn(p), p.learn ? p.learn.pos : '', function (v) { O.teach(p, v); O.paint(); }, 'New position for ' + p.l); } }], rows: men, sort: 'pos', open: function (p) { O.player(p.id); } }));
  });

  /* ---------- The club ---------- */

  O.works = works;
  function eyes(to) { var a = M.HANDS(to - 1), b = M.HANDS(to); return b > a ? 'They would bring you ' + b + ' men at a time, not ' + a + '.' : 'They would see more men in a week, and know them better.'; }
  function works(w, q, only) {
    var have = Y.pot(w);
    return el('div.cards.two', Y.WORKS.filter(function (x) { return !only || x.k === only; }).map(function (x) {
      var u = Y.upgrade(q, x.k), on = q.works.filter(function (z) { return z.k === x.k; })[0], now = x.k === 'seats' ? thousands(q.fac.seats) + ' seats' : 'Level ' + q.fac[x.k] + ' of 10';
      return el('section.card', el('header', el('strong', x.t), el('span', now)), el('p.dim', x.say), on ? [el('p', (x.k === 'sc' ? 'Taking on people for ' : 'Building ') + (x.k === 'seats' ? thousands(on.to) + ' seats' : 'level ' + on.to) + '. ' + UI.count(on.left, 'week') + ' to go.'), UI.bar((1 - on.left / on.of) * 100, 'mid')] : u ? el('div.actions', el('button.small', { onclick: function () {
        UI.ask({ title: x.t, text: (x.k === 'seats' ? 'From ' + thousands(q.fac.seats) + ' seats to ' + thousands(u.to) : 'From level ' + q.fac[x.k] + ' to level ' + u.to) + ' for ' + UI.money(u.cost) + '. It takes ' + u.weeks + ' weeks.' + (x.k === 'sc' ? ' ' + eyes(u.to) : '') + '\nYou have ' + UI.money(have) + ' to spend' + (have < u.cost ? '. That is ' + UI.money(u.cost - have) + ' too little.' : ', and would have ' + UI.money(have - u.cost) + ' left.'), options: [{ t: 'Not now', v: 0, back: true }, { t: x.k === 'sc' ? 'Take them on' : 'Build it', v: 1, primary: true, off: have < u.cost }] }, function (y) { if (!y) return; var no = Y.build(w, q.id, x.k); if (no) UI.toast(no); O.fresh(); });
      } }, only ? 'Build level ' + u.to : UI.money(u.cost) + ', ' + u.weeks + ' weeks', only ? el('small', UI.money(u.cost) + ', ' + u.weeks + ' weeks') : null)) : el('p.dim', 'As good as it gets.'));
    }));
  }
  function fans(v) { return v >= 78 ? 'Singing' : v >= 63 ? 'Happy' : v >= 48 ? 'Content' : v >= 34 ? 'Grumbling' : 'Angry'; }

  function board(w, q) {
    var g = w.you.goal, at = C.place(w, q.id), on = w.fx.some(function (f) { return f.c === 'L' + q.div && f.s; }), cup = C.cupRun(w, q.id), v = w.you.conf;
    return O.panel('The board', [el('div.confidence', el('strong.' + UI.tone(v, 62, 30), Y.word(v)), UI.bar(v, UI.tone(v, 62, 30))), O.facts([['Your target', g ? g.t : 'Not set yet'], on && g ? ['Where you are', el('span.' + (at <= g.place ? 'good' : 'bad'), UI.nth(at))] : null, g ? ['In the cup', 'They would like ' + (g.cup > 2 ? 'the last eight' : g.cup > 1 ? 'the last sixteen' : 'a win or two') + (on ? '. ' + cup.t : '')] : null, ['The fans', el('span.' + UI.tone(q.mood, 63, 34), fans(q.mood))], ['Here since', W.when(w.you.since, true)]]),
      el('p.dim', 'Results against expectation move them most. More debt than the bank allows worries them every week.')]);
  }
  function gate(w, q) {
    var f = w.fx.filter(function (x) { return !x.s && x.h === q.id && !x.n && x.c !== 'FR'; })[0];
    return O.panel('Tickets', [UI.choice({ label: 'Price', list: Y.PRICES.map(function (p) { var o = q.price, t; q.price = p.v; t = Y.ticket(w, q); q.price = o; return { v: p.v, t: p.t + ', \u00a3' + t.toFixed(2), say: p.say }; }), get: function () { return q.price; }, set: function (v) { q.price = v; O.fresh(); } }), f ? el('p.dim', 'About ' + thousands(Math.round(Y.crowd(w, f, 0) / 100) * 100) + ' expected for ' + W.name(w, f.a) + ' on ' + W.when(f.d) + ', in a ground that holds ' + thousands(q.fac.seats) + '.') : null]);
  }

  /* Who is on the shirts and what they pay. */
  function shirts(q) {
    var s = q.spon; if (!s) return O.panel('Shirt sponsor', el('p.dim', 'Nobody yet. Their offers are among your messages.'));
    return O.panel('Shirt sponsor', O.facts([['On the shirts', s.n], ['Every match', UI.money(s.per)], s.win ? ['Every win', '+' + UI.money(s.win) + ' to spend'] : null, s.end ? ['Finish ' + UI.nth(s.at) + (s.at > 1 ? ' or better' : ''), '+' + UI.money(s.end) + ' to spend'] : null, ['Until', s.yrs > 1 ? UI.count(s.yrs, 'season') + ' from now' : 'the end of this season']]));
  }
  function money(w, q) {
    var a = 0, b = 0, sum = function (book, up) { return Y.LINES.reduce(function (s, l) { var v = (book || {})[l[0]] || 0; return s + (up ? Math.max(0, v) : Math.min(0, v)); }, 0); }, owe = w.owed.filter(function (o) { return o.f === q.id; }), due = w.owed.filter(function (o) { return o.t === q.id; }), bill = Y.wages(w, q.id), held = Y.held(w), line = function (o, to) { return el('li', el('span', W.when(o.d, true)), el('span', UI.money(o.v) + (to ? ' to ' + W.name(w, o.t) : ' from ' + W.name(w, o.f)) + ' for ' + o.n)); };
    a = sum(q.book, true); b = sum(q.book, false);
    return el('div.split.even.purse-first', O.panel('The books', el('table.grid.ledger', el('thead', el('tr', el('th', ''), el('th.num', 'This season'), el('th.num', 'Last season'))), el('tbody', Y.LINES.map(function (l) { var v = q.book[l[0]] || 0, z = q.last ? q.last[l[0]] || 0 : null; return v || z ? el('tr', el('td', l[1]), el('td.num' + (v < 0 ? '.out' : ''), v ? UI.money(v) : '\u2013'), el('td.num.dim', z ? UI.money(z) : '\u2013')) : null; }), el('tr.sum', el('td', a + b < 0 ? 'Loss so far' : 'Profit so far'), el('td.num.' + (a + b < 0 ? 'bad' : 'good'), UI.money(a + b)), el('td.num.dim', q.last ? UI.money(sum(q.last, true) + sum(q.last, false)) : '\u2013'))))),
      el('div.sidecol', O.panel('What you can spend', [el('p.tospend', el('b', UI.money(Y.pot(w))), ' to spend'),
        el('p', 'It pays for players, contracts, buildings and scouting trips. A man costs his fee and a year of his wages.'), el('p.dim', 'The board decide it every July. Selling a man adds to it, and so can your sponsor.' + (held ? ' They would allow ' + UI.money(held) + ', but the club cannot pay that much today. It grows as money comes in.' : '')),
        O.facts([['In the bank', el('span' + (q.cash < -Y.credit(w, q.id) ? '.bad' : ''), UI.money(q.cash))], ['Wages', UI.money(bill) + ' a week']])]),
        owe.length || due.length ? O.panel('Still to pay and be paid', el('ul.notes', owe.map(function (o) { return line(o, true); }), due.map(function (o) { return line(o, false); }))) : null, shirts(q), gate(w, q)));
  }

  var STYLES = [{ v: 'plain', t: 'Plain' }, { v: 'stripes', t: 'Stripes' }, { v: 'hoops', t: 'Hoops' }, { v: 'halves', t: 'Halves' }, { v: 'sash', t: 'Sash' }];
  function identity(w, q) {
    var c = W.club(w, q.id), e = { name: c.name, short: c.short, nick: c.nick, ground: c.ground, kit: Object.assign({}, c.kit) }, show = el('div.kitshow');
    function paint() { var z = Object.assign({}, c, e, { kit: e.kit }); UI.clear(show).append(FL.crest(z, 110), FL.shirt(e.kit), FL.bossFace(w.you.look, e.kit, 107)); }
    function text(label, k, n) { return el('label.field', label, el('input', { value: e[k], maxlength: String(n), spellcheck: 'false', autocomplete: 'off', oninput: function (ev) { e[k] = ev.target.value; } })); }
    function colour(label, k) { return el('label.field.colour', label, el('input', { type: 'color', value: e.kit[k], oninput: function (ev) { e.kit[k] = ev.target.value; if (k === 'shorts') e.kit.trim = ev.target.value; paint(); } })); }
    paint();
    return el('div.split.even', O.panel('Name', [text('Club name', 'name', 20), text('Three letters for the scoreboard', 'short', 3), text('Nickname', 'nick', 20), text('Ground', 'ground', 22)]), O.panel('Colours', [show, UI.choice({ label: 'Shirt', list: STYLES, get: function () { return e.kit.style; }, set: function (v) { e.kit.style = v; paint(); } }), el('div.colours', colour('Shirt', 'shirt'), colour('Second colour', 'alt'), colour('Shorts', 'shorts'), colour('Socks', 'socks')),
      el('div.actions', el('button.primary', { onclick: function () {
        var bad = !e.name.trim() ? 'The club needs a name.' : !/^[A-Za-z0-9]{3}$/.test(e.short.trim()) ? 'Use three letters or numbers for the scoreboard.' : w.clubs.some(function (x) { return x.id !== q.id && W.name(w, x.id).toLowerCase() === e.name.trim().toLowerCase(); }) ? 'Another club has that name.' : '';
        if (bad) { UI.toast(bad); return; }
        var more = FL.spares(e.kit, q.id);
        q.edit = { name: e.name.trim(), short: e.short.trim().toUpperCase(), nick: e.nick.trim() || c.nick, ground: e.ground.trim() || c.ground, kit: e.kit, change: more.change, keeper: more.keeper };
        O.fresh(); UI.toast('Saved. The kit man has been told.');
      } }, 'Save'), q.edit ? el('button', { onclick: function () { delete q.edit; O.fresh(); UI.toast('Back to how it was.'); } }, 'Put it back as it was') : null)]));
  }

  O.page('club', 'Club', function (w, see) {
    var q = W.mine(w), c = W.club(w, q.id), tab = see.tab || 'ground';
    return el('div', el('div.head', el('h1', c.name), el('p.dim', c.nick + ', ' + c.ground)), UI.pick([{ v: 'ground', t: 'Ground and board' }, { v: 'money', t: 'Money' }, { v: 'name', t: 'Name and colours' }], tab, function (v) { O.set('tab', v); }),
      tab === 'money' ? money(w, q) : tab === 'name' ? identity(w, q) : el('div.split.even', el('div', el('div.view.big', FL.grounds(c, q, 3)), el('h2.gap', 'Build'), works(w, q)), el('div.sidecol', board(w, q), gate(w, q), shirts(q))));
  });

  /* ---------- History ---------- */

  function mykit(w) { return you() >= 0 ? W.club(w, you()).kit : { shirt: '#5b6780' }; }
  /* Another face in a career already going. Nothing changes until you say so. */
  O.myFace = function () {
    var w = O.w, look = Object.assign({}, w.you.look, { face: FL.bossOf(w.you.look) }), pick = O.facepick(look, mykit(w));
    O.sheet('Your face', function () { return [pick.big, pick.row, el('div.options', pick.skin, pick.hair)]; },
      function () { return [el('button.primary', { onclick: function () { w.you.look = look; UI.close(); O.fresh(); } }, 'Use this face'), O.back('Back')]; }, '.looks');
    pick.show();
  };
  function profile(w) {
    var u = w.you, s = u.st, sp = u.spells.slice().reverse();
    return el('div.split.even', el('div', O.panel(u.f + ' ' + u.l, [el('div.playerhead.small', FL.bossFace(u.look, mykit(w), 85), O.facts([['Reputation', UI.stars((u.rep - 28) / 11)], ['Matches', s.p], ['Won', s.w + (s.p ? ' (' + Math.round(s.w / s.p * 100) + '%)' : '')], ['Drawn', s.d], ['Lost', s.l]])), el('div.actions', el('button', { onclick: O.myFace, 'data-key': 'myface' }, 'Change your face'))]),
      O.panel('Clubs', el('div.scroller', el('table.grid.mini', el('thead', el('tr', ['Club', 'From', 'To', 'Played', 'Won', 'Goals', 'Trophies'].map(function (t, i) { return el('th' + (i > 2 ? '.num' : '') + (t === 'From' || t === 'Trophies' ? '.wideonly' : ''), t); }))), el('tbody', sp.map(function (x) { return el('tr', el('td', O.team(x.c)), el('td.wideonly', W.when(x.from, true).slice(4)), el('td', x.to === null ? 'Now' : [W.when(x.to, true).slice(4), el('small.dim', ' ' + x.why)]), el('td.num', x.p), el('td.num', x.w), el('td.num', x.gf + '\u2013' + x.ga), el('td.num.wideonly', x.cups)); })))))),
      O.panel('Trophies', u.cups.length ? el('ul.notes', u.cups.slice().reverse().map(function (t) { return el('li', el('span', W.label(t[0])), el('span', el('strong', t[1]), ' with ' + W.name(w, t[2]))); })) : el('p.dim', 'The cabinet is empty. For now.')));
  }
  function seasons(w) {
    var l = w.hist.slice().reverse(), t = function (c) { return c >= 0 ? O.team(c) : '\u2013'; };
    return UI.table({ key: 'hist', cols: [{ k: 's', t: 'Season', off: true, v: function (y) { return y.s; }, c: function (y) { return el('button.link', { onclick: function () { O.season(y.s); } }, W.label(y.s)); } }, { k: 'a', t: 'Champions', off: true, v: Number, c: function (y) { return t(y.t[0][0][0]); } }, { k: 'b', t: 'Second Division', off: true, v: Number, c: function (y) { return t(y.t[1][0][0]); } }, { k: 'b3', t: 'Third Division', off: true, v: Number, c: function (y) { return y.t[2] ? t(y.t[2][0][0]) : '\u2013'; } }, { k: 'c', t: 'Copper Cup', off: true, v: Number, c: function (y) { return t(y.cup[0]); } }, { k: 'd', t: 'Meridian Cup', off: true, v: Number, c: function (y) { return t(y.mer[0]); } }, { k: 'e', t: 'Top scorer', off: true, v: Number, c: function (y) { return y.gun ? y.gun[0] + ', ' + y.gun[3] : '\u2013'; } }, { k: 'f', t: 'You', off: true, v: Number, c: function (y) { return y.you ? W.club(w, y.you.c).short + ', ' + UI.nth(y.you.place) : '\u2013'; } }], rows: l, open: function (y) { O.season(y.s); }, none: 'The first season is still being written.' });
  }
  function records(w) {
    var r = w.rec, row = function (t, q, v) { return q ? [t, [v ? el('b', v(q.v)) : null, v ? '. ' : '', q.t + ' ', el('span.dim', W.label(q.s))]] : null; }, l = [row('Biggest win', r.win), row('Most goals in a match', r.goals), row('Biggest crowd', r.crowd, thousands), row('Most goals in a season', r.gun, function (v) { return v; }), row('Highest fee', r.fee, UI.money)].filter(Boolean);
    var best = Object.values(w.players).filter(function (p) { return p.hist.length; }).map(function (p) { var a = 0, g = 0; p.hist.forEach(function (h) { a += h[2]; g += h[3]; }); return { p: p, n: W.full(p), pos: p.pos, a: a + p.st.ap, g: g + p.st.go, on: true }; }).concat(w.best.map(function (b) { return { n: b[0], pos: b[1], a: b[2], g: b[3], on: false }; }));
    return el('div.split.even', O.panel('Records', l.length ? O.facts(l) : el('p.dim', 'Nothing yet.')), O.panel('Most goals of all', UI.table({ key: 'best', cols: [{ k: 'n', t: 'Name', off: true, v: function (b) { return b.n; }, c: function (b) { return b.p ? O.man(b.p, b.n) : [b.n, el('small.dim', ' retired')]; } }, { k: 'pos', t: 'Pos', off: true, v: function (b) { return b.pos; } }, { k: 'a', t: 'Played', num: true, v: function (b) { return b.a; } }, { k: 'g', t: 'Goals', num: true, v: function (b) { return b.g; } }], rows: best.sort(function (a, b) { return b.g - a.g; }).slice(0, 20), sort: 'g', none: 'Careers take a few seasons to add up.' })));
  }
  O.page('history', 'History', function (w, see) {
    var tab = see.tab || 'you';
    return el('div', el('div.head', el('h1', 'History')), UI.pick([{ v: 'you', t: 'You' }, { v: 'seasons', t: 'Seasons' }, { v: 'rec', t: 'Records' }], tab, function (v) { O.set('tab', v); }), tab === 'you' ? profile(w) : tab === 'seasons' ? seasons(w) : records(w));
  }, false);
})(typeof window !== 'undefined' ? window : globalThis);
