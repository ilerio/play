/* The club on one page: what the board, the fans and the sponsor make of you,
   five things to build, and a line for the money, the history book, and the
   name and colours. */
(function (root) {
  'use strict';
  var FL = root.FL, UI = FL.UI, el = UI.el, W = FL.World, C = FL.Calendar, M = FL.Market, Y = FL.Money, O = FL.Office;
  function you() { return O.w.you.club; }
  function low(t) { return t.charAt(0).toLowerCase() + t.slice(1); }
  function thousands(n) { return n.toLocaleString('en-GB'); }

  /* ---------- The club ---------- */

  function eyes(to) { var a = M.HANDS(to - 1), b = M.HANDS(to); return b > a ? 'They would bring you ' + b + ' men at a time, not ' + a + '.' : 'They would see more men in a week, and know them better.'; }
  function doing(x, on) { return (x.k === 'sc' ? 'Taking on people for ' : 'Building ') + (x.k === 'seats' ? thousands(on.to) + ' seats' : 'level ' + on.to) + '. ' + UI.count(on.left, 'week') + ' to go.'; }
  /* One thing to build: how good it is, and what the next step costs. */
  O.upgrade = function (k) {
    var w = O.w, q = W.mine(w), x = Y.WORKS.filter(function (z) { return z.k === k; })[0], u = Y.upgrade(q, k), on = q.works.filter(function (z) { return z.k === k; })[0], pips = [], i;
    for (i = 1; i <= 10; i++) pips.push(el('i' + (i <= q.fac[k] ? '.on' : on && i === on.to ? '.next' : '')));
    return el('button.up.' + k + (u && !on && u.cost <= Y.pot(w) ? '.can' : ''), { onclick: function () { O.build(k); }, 'data-key': 'up-' + k }, el('strong', x.t), k === 'seats' ? el('span.many', thousands(q.fac.seats) + ' seats') : el('span.pips', { role: 'img', 'aria-label': 'Level ' + q.fac[k] + ' of 10' }, pips),
      el('small.dim', x.say), el('b.cost', on ? UI.count(on.left, 'week') + ' to go' : u ? UI.money(u.cost) : 'As good as it gets'));
  };
  O.build = function (k) {
    var w = O.w, x = Y.WORKS.filter(function (z) { return z.k === k; })[0], q, u, on, have, no;
    function look() { q = W.mine(w); u = Y.upgrade(q, k); on = q.works.filter(function (z) { return z.k === k; })[0]; have = Y.pot(w); no = Y.busy(q, k); }
    O.sheet(x.t, function () {
      look();
      return [k === 'seats' ? el('div.view', FL.grounds(W.club(w, q.id), q, 2)) : null,
        on ? el('div', el('p', doing(x, on)), UI.bar((1 - on.left / on.of) * 100, 'mid')) : !u ? el('p', 'As good as it gets.') : el('div',
          el('p', (k === 'seats' ? 'From ' + thousands(q.fac.seats) + ' seats to ' + thousands(u.to) : 'From level ' + q.fac[k] + ' of 10 to level ' + u.to) + '. It takes ' + u.weeks + ' weeks.' + (k === 'sc' ? ' ' + eyes(u.to) : ' ' + x.say)),
          no ? el('p.warn', no) : el('p.' + (have < u.cost ? 'bad' : 'dim'), 'It costs ' + UI.money(u.cost) + '. You have ' + UI.money(have) + ' to spend' + (have < u.cost ? '. That is ' + UI.money(u.cost - have) + ' too little.' : ', and would have ' + UI.money(have - u.cost) + ' left.')))];
    }, function () {
      look();
      return [on || !u ? null : el('button.primary', { 'data-first': true, 'data-key': 'build', disabled: !!no || have < u.cost, onclick: function () { var e = Y.build(w, q.id, k); if (e) { UI.toast(e); return; } UI.close(); UI.toast(k === 'sc' ? 'They start in ' + UI.count(u.weeks, 'week') + '.' : 'The builders start today.'); O.fresh(); } }, k === 'sc' ? 'Take them on' : 'Build it', el('small', UI.money(u.cost))), O.back(on || !u ? 'Close' : 'Not now')];
    }, '.build');
  };

  /* What they think of you, and what they asked for. */
  O.board = function () {
    O.sheet('The board', function () {
      var w = O.w, q = W.mine(w), g = w.you.goal, at = C.place(w, q.id), on = C.begun(w, C.comp(w, q.id)), cup = C.cupRun(w, q.id), v = w.you.conf;
      return [el('div.confidence', el('strong.' + UI.tone(v, 62, 30), Y.word(v)), UI.bar(v, UI.tone(v, 62, 30))), O.facts([['Your target', g ? g.t : 'Not set yet'], on && g ? ['Where you are', el('span.' + (at <= g.place ? 'good' : 'bad'), UI.nth(at))] : null, g ? ['In the cup', 'They would like ' + (q.div < 0 ? (g.cup > 2 ? 'the final' : 'the semi-final') : g.cup > 2 ? 'the last eight' : g.cup > 1 ? 'the last sixteen' : 'a win or two') + (on ? '. ' + cup.t : '')] : null, ['The fans', el('span.' + UI.tone(q.mood, 63, 34), Y.fans(q.mood))], ['Here since', W.when(w.you.since, true)]]),
        el('p.dim', 'Results against expectation move them most. More debt than the bank allows worries them every week.')];
    }, [O.back()]);
  };

  /* The stands: what they make of it, and how many of them came. */
  O.fans = function () {
    O.sheet('The fans', function () {
      var w = O.w, q = W.mine(w), v = q.mood, tone = UI.tone(v, 63, 34), last = w.fx.filter(function (f) { return f.h === q.id && f.s && f.at && !f.n; }).pop();
      return [el('div.confidence', el('strong.' + tone, Y.fans(v)), UI.bar(v, tone)),
        O.facts([['Last home match', last ? thousands(last.at) + ' came' + (last.at >= q.fac.seats * 0.99 ? ': a full house' : '') : 'None yet this season'], ['Seats', thousands(q.fac.seats)]]),
        el('p.dim', 'Results move them, and most of all the ones nobody expected. A derby counts for more. The happier they are, the more of them come, and the board listen to them.')];
    }, [O.back()]);
  };

  /* What a deal pays, a line for each thing. */
  function deal(s) { return [['On the shirts', s.n], ['After every match', UI.money(s.per)], s.win ? ['Every win', '+' + UI.money(s.win) + ' to spend'] : null, s.end ? ['Finish ' + UI.nth(s.at) + (s.at > 1 ? ' or better' : ''), '+' + UI.money(s.end) + ' to spend'] : null, ['Until', s.yrs > 1 ? UI.count(s.yrs, 'season') + ' from now' : 'the end of this season']]; }
  /* The name on the shirts: what they make of the season, and what rides on it. */
  O.sponsor = function () {
    O.sheet('The sponsor', function () {
      var w = O.w, q = W.mine(w), s = q.spon, v = Y.backer(w), tone = backerTone(v), on = v !== null && v >= Y.STAY;
      if (!s) return [el('p', 'Nobody is on the shirts yet. Their offers are on Home.')];
      return [el('div.confidence', el('strong.' + tone, Y.backerWord(v)), v === null ? null : UI.bar(v, tone)),
        O.facts(deal(s).concat([s.yrs > 1 ? null : ['To stay next season', v === null ? 'They will say in the summer' : on ? 'They would pay ' + UI.money(Y.stay(w)) : el('span.bad', 'They would pay nothing')]])),
        el('p.dim', v === null ? 'They go by your target, and wait for the first league match.' : (on ? 'You are meeting your target, and that is what they go by.' : 'You are below your target, and that is what they go by.') + (s.yrs > 1 ? ' Their deal runs on whatever happens.' : ' Meet it in the end and they pay to stay on the shirts.'))];
    }, [O.back()]);
  };
  function backerTone(v) { return v === null ? 'mid' : UI.tone(v, Y.STAY, 47); }
  /* A group and what it thinks, in a word: half a line wide. */
  function feel(t, word, tone, go, key) { return el('button.line', { onclick: go, 'data-key': 'line-' + key }, el('span', el('small.dim', t), el('span.' + tone, word)), el('b', '\u203a')); }

  /* Who is on the shirts and what they pay. */
  function shirts(q) {
    var s = q.spon; if (!s) return O.panel('Shirt sponsor', el('p.dim', 'Nobody yet. Their offers are on Home.'));
    return O.panel('Shirt sponsor', O.facts(deal(s).concat([['Paid so far this season', UI.money(q.book.spon || 0)]])));
  }
  /* Last week's money, a line for each thing that moved, and what it did to
     the bank: where the sponsor's pay and the gate went. */
  function week(w) {
    var x = Y.lastWeek(w); if (!x) return null;
    return O.panel('Last week', [el('table.grid.ledger.week', el('tbody', x.l.map(function (l) { return el('tr', el('td', l[1]), el('td.num' + (l[2] < 0 ? '.out' : ''), UI.money(l[2]))); }),
      el('tr.sum', el('td', x.sum < 0 ? 'The bank went down by' : 'The bank went up by'), el('td.num.' + (x.sum < 0 ? 'bad' : 'good'), UI.money(Math.abs(x.sum)))))),
      el('p.dim', 'Monday to Sunday. Your sponsor pays after every match, the gate after every home match. Wages and running costs go out every Monday.')]);
  }
  function money(w, q) {
    var a = 0, b = 0, sum = function (book, up) { return Y.LINES.reduce(function (s, l) { var v = (book || {})[l[0]] || 0; return s + (up ? Math.max(0, v) : Math.min(0, v)); }, 0); }, owe = w.owed.filter(function (o) { return o.f === q.id; }), due = w.owed.filter(function (o) { return o.t === q.id; }), bill = Y.wages(w, q.id), held = Y.held(w), line = function (o, to) { return el('li', el('span', W.when(o.d, true)), el('span', UI.money(o.v) + (to ? ' to ' + W.name(w, o.t) : ' from ' + W.name(w, o.f)) + ' for ' + o.n)); };
    a = sum(q.book, true); b = sum(q.book, false);
    return el('div.split.even.purse-first', O.panel('The books', el('table.grid.ledger', el('thead', el('tr', el('th', ''), el('th.num', 'This season'), el('th.num', 'Last season'))), el('tbody', Y.LINES.map(function (l) { var v = q.book[l[0]] || 0, z = q.last ? q.last[l[0]] || 0 : null; return v || z ? el('tr', el('td', l[1]), el('td.num' + (v < 0 ? '.out' : ''), v ? UI.money(v) : '\u2013'), el('td.num.dim', z ? UI.money(z) : '\u2013')) : null; }), el('tr.sum', el('td', a + b < 0 ? 'Loss so far' : 'Profit so far'), el('td.num.' + (a + b < 0 ? 'bad' : 'good'), UI.money(a + b)), el('td.num.dim', q.last ? UI.money(sum(q.last, true) + sum(q.last, false)) : '\u2013'))))),
      el('div.sidecol', O.panel('What you can spend', [el('p.tospend', el('b', UI.money(Y.pot(w))), ' to spend'),
        el('p', 'It pays for players, contracts, buildings and scouting trips. A man costs his fee and a year of his wages.'), el('p.dim', 'The board decide it every July. Selling a man adds to it, and so can your sponsor.' + (held ? ' They would allow ' + UI.money(held) + ', but the club cannot pay that much today. It grows as money comes in.' : '')),
        O.facts([['In the bank', el('span' + (q.cash < -Y.credit(w, q.id) ? '.bad' : ''), UI.money(q.cash))], ['Wages', UI.money(bill) + ' a week']])]), week(w),
        owe.length || due.length ? O.panel('Still to pay and be paid', el('ul.notes', owe.map(function (o) { return line(o, true); }), due.map(function (o) { return line(o, false); }))) : null, shirts(q)));
  }

  var STYLES = [{ v: 'plain', t: 'Plain' }, { v: 'stripes', t: 'Stripes' }, { v: 'hoops', t: 'Hoops' }, { v: 'halves', t: 'Halves' }, { v: 'sash', t: 'Sash' }, { v: 'band', t: 'Band' }];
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

  O.page('club', 'Club', function (w) {
    var q = W.mine(w), c = q && W.club(w, q.id), g = w.you.goal, at, v = w.you.conf, sp, past = O.line('History', '', function () { O.go('history'); }, 'history'), saves = O.line('Saves and options', '', O.menu, 'menu');
    if (!q) return el('div', el('h1', 'Club'), el('div.front', el('div.lines', past, saves)));
    at = C.place(w, q.id); sp = Y.backer(w);
    return el('div', el('div.head', el('h1', c.name), el('p.dim', c.nick + ', ' + c.ground)), el('div.front',
      el('div', el('div.lines', el('button.line.boardline', { onclick: O.board, 'data-key': 'line-board' }, el('span', 'The board: ', el('span.' + UI.tone(v, 62, 30), low(Y.word(v))), el('small.dim', (g ? g.t : 'No target yet') + (g && C.begun(w, C.comp(w, q.id)) ? '. You are ' + UI.nth(at) + '.' : '.'))), el('b', '\u203a')),
          el('div.feels', feel('The fans', Y.fans(q.mood), UI.tone(q.mood, 63, 34), O.fans, 'fans'), feel('The sponsor', q.spon ? Y.backerWord(sp) : 'None yet', q.spon ? backerTone(sp) : 'dim', O.sponsor, 'sponsor'))),
        el('p.tospend', el('b', UI.money(Y.pot(w))), ' to spend'), el('div.ups', Y.WORKS.map(function (x) { return O.upgrade(x.k); }))),
      el('div', el('div.view.wideonly', FL.grounds(c, q)), el('div.lines', O.line('Money and sponsor', q.cash < -Y.credit(w, q.id) ? el('b.bad', 'Too much debt') : '', function () { O.go('money'); }, 'money'), past, O.line('Name and colours', '', function () { O.go('identity'); }, 'identity'), saves))));
  }, false);
  O.page('money', 'Money and sponsor', function (w) { return money(w, W.mine(w)); });
  O.page('identity', 'Name and colours', function (w) { return identity(w, W.mine(w)); });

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
    var l = w.hist.slice().reverse(), t = function (c) { return c >= 0 ? O.team(c) : '\u2013'; }, far = l.some(function (y) { return y.land; });
    // the seasons you worked abroad say who won that league: the rest of the row is England and Europe
    return UI.table({ key: 'hist', cols: [{ k: 's', t: 'Season', off: true, v: function (y) { return y.s; }, c: function (y) { return el('button.link', { onclick: function () { O.season(y.s); } }, W.label(y.s)); } }, far ? { k: 'l', t: UI.both('Your league abroad', 'Your league'), off: true, v: Number, c: function (y) { return y.land ? [t(y.land.t[0][0]), el('small.dim.wideonly', ' ' + C.SHORT[y.land.n])] : '\u2013'; } } : null, { k: 'a', t: far ? 'English champions' : 'Champions', off: true, v: Number, c: function (y) { return t(y.t[0][0][0]); } }, { k: 'b', t: 'Second Division', off: true, v: Number, c: function (y) { return t(y.t[1][0][0]); } }, { k: 'b3', t: 'Third Division', off: true, v: Number, c: function (y) { return y.t[2] ? t(y.t[2][0][0]) : '\u2013'; } }, { k: 'c', t: 'English Cup', off: true, v: Number, c: function (y) { return t(y.cup[0]); } }, { k: 'd', t: 'European Cup', off: true, v: Number, c: function (y) { return t(y.mer[0]); } }, { k: 'e', t: 'Top scorer', off: true, v: Number, c: function (y) { return y.gun ? y.gun[0] + ', ' + y.gun[3] : '\u2013'; } }, { k: 'f', t: 'You', off: true, v: Number, c: function (y) { return y.you ? W.club(w, y.you.c).short + ', ' + UI.nth(y.you.place) : '\u2013'; } }].filter(Boolean), rows: l, open: function (y) { O.season(y.s); }, none: 'The first season is still being written.' });
  }
  function records(w) {
    var r = w.rec, row = function (t, q, v) { return q ? [t, [v ? el('b', v(q.v)) : null, v ? '. ' : '', q.t + ' ', el('span.dim', W.label(q.s))]] : null; }, l = [row('Biggest win', r.win), row('Most goals in a match', r.goals), row('Biggest crowd', r.crowd, thousands), row('Most goals in a season', r.gun, function (v) { return v; }), row('Highest fee', r.fee, UI.money)].filter(Boolean);
    var best = Object.values(w.players).filter(function (p) { return p.hist.length; }).map(function (p) { var a = 0, g = 0; p.hist.forEach(function (h) { a += h[2]; g += h[3]; }); return { p: p, n: W.full(p), pos: p.pos, a: a + p.st.ap, g: g + p.st.go, on: true }; }).concat(w.best.map(function (b) { return { n: b[0], pos: b[1], a: b[2], g: b[3], on: false }; }));
    return el('div.split.even', O.panel('Records', l.length ? O.facts(l) : el('p.dim', 'Nothing yet.')), O.panel('Most goals of all', UI.table({ key: 'best', cols: [{ k: 'n', t: 'Name', off: true, v: function (b) { return b.n; }, c: function (b) { return b.p ? O.man(b.p, b.n) : [b.n, el('small.dim', ' retired')]; } }, { k: 'pos', t: 'Pos', off: true, v: function (b) { return b.pos; } }, { k: 'a', t: 'Played', num: true, v: function (b) { return b.a; } }, { k: 'g', t: 'Goals', num: true, v: function (b) { return b.g; } }], rows: best.sort(function (a, b) { return b.g - a.g; }).slice(0, 20), sort: 'g', none: 'Careers take a few seasons to add up.' })));
  }
  O.page('history', 'History', function (w, see) {
    var tab = see.tab || 'you';
    return el('div', UI.pick([{ v: 'you', t: 'You' }, { v: 'seasons', t: 'Seasons' }, { v: 'rec', t: 'Records' }], tab, function (v) { O.set('tab', v); }), tab === 'you' ? profile(w) : tab === 'seasons' ? seasons(w) : records(w));
  }, false);
})(typeof window !== 'undefined' ? window : globalThis);
