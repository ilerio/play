/* The desk: messages and what to do about them, what is coming up, match
   day, match reports and the season in review. */
(function (root) {
  'use strict';
  var FL = root.FL, UI = FL.UI, el = UI.el, W = FL.World, C = FL.Calendar, P = FL.People, M = FL.Market, Y = FL.Money, N = FL.News, K = FL.Career, O = FL.Office;
  var KIND = { board: 'Board', match: 'Match', move: 'Transfers', mood: 'Players', injury: 'Medical', train: 'Training', youth: 'Academy', money: 'Money', scout: 'Scouting', draw: 'Cup', award: 'Honours', job: 'Jobs', league: 'League' };
  var GO = { market: 'Open transfers', squad: 'Open the squad', academy: 'See the academy', club: 'Open the club page' };

  O.read = function (i) { var m = N.find(O.w, i); if (m) m.read = 1; O.go('home', { m: i }); O.sight(); if (m && m.must && !m.done) reach(); };
  /* On a phone the messages are some way down the page: bring the open one up. */
  O.sight = function () { var n = O.node && O.node.querySelector('.mail.open'); if (n) n.scrollIntoView({ block: 'nearest' }); };
  /* With the keys or a pad, the answers are where you want to be next. */
  function reach() { UI.focus(O.node.querySelector(O.opened() ? '.go' : '.mail.open .mailbody button:not([disabled])')); }

  /* ---------- Messages ---------- */

  function live(w, m) {
    if (!m.act || m.done) return false;
    var a = m.act, d;
    if (m.must) return true;
    if (a.k === 'bid') { d = M.deal(w, a.id); return !!d && d.st === 'in'; }
    if (a.k === 'deal') { d = M.deal(w, a.id); return !!d && (d.st === 'yes' || d.st === 'counter'); }
    if (a.k === 'job') return w.day <= a.till;
    if (a.k === 'talk') return !!w.players[a.id] && w.players[a.id].club === w.you.club && !!w.players[a.id].want && P.canTalk(w, w.players[a.id]) && w.day - m.d < 21;
    return false;
  }
  O.waiting = live;
  /* On to the next thing that cannot wait, if there is one. */
  function onward(w) { var m = N.must(w)[0]; if (m) { m.read = 1; O.see.home.m = m.i; } O.fresh(); if (m) reach(); else UI.focus(O.node.querySelector('.go')); }

  function big(t, say, fn, off) { return el('button.bigopt', { onclick: fn, disabled: off, 'data-key': 'opt-' + t }, el('strong', t), say ? el('span', say) : null); }
  function acts(list) { return el('div.actions', list); }
  function ended(m, text) { return [m.said ? el('p.said', m.said) : null, !m.said && text ? el('p.dim', text) : null]; }

  /* The card a season opens with. A target and a sponsor are picked already,
     so one press is enough: the button that moves the calendar on does it. */
  function picks(w, m, goals) { var see = O.see.home; return see.pick && see.pick.m === m.i ? see.pick : (see.pick = { m: m.i, g: Math.max(0, goals.findIndex(function (g) { return !g.bold; })), s: 0 }); }
  /* Is that card in front of you? Then this is it. */
  O.opened = function () { var m = N.must(O.w)[0]; return m && m.act.k === 'start' && O.at === 'home' && O.see.home && O.see.home.m === m.i ? m : null; };
  O.startWord = function () { return W.sday(O.w) < C.LEAGUE[0] ? 'Start the season' : 'Start work'; };
  O.start = function (m) { var w = O.w, goals = Y.goals(w), p = picks(w, m, goals); K.start(w, m, goals[p.g], p.s); onward(w); };
  function opening(w, m) {
    var a = m.act, goals = a.goal ? Y.goals(w) : [], pick = picks(w, m, goals);
    function rows(label, key, list) {
      return !list.length ? null : [el('h3', label), el('div.picks', list.map(function (x, i) {
        var on = pick[key] === i;
        return el('button.pick', { onclick: function () { pick[key] = i; O.paint(); }, 'aria-pressed': on ? 'true' : 'false', 'data-key': 'pick-' + key + i }, el('strong', x.t), el('b', x.n), on ? el('span', x.say) : null);
      }))];
    }
    return [rows('What you aim for', 'g', goals.map(function (g) { return { t: g.t, n: UI.money(K.funds(w, g, a.o && a.o[pick.s])) + ' for fees', say: 'And ' + UI.money(Math.max(g.b.bill, Y.wages(w, w.you.club))) + ' a week for wages. ' + (g.bold > 0 ? 'They will want to see it.' : g.bold < 0 ? 'Less money, less pressure.' : 'About what the board expect.') }; })),
      rows('On the shirts', 's', (a.o || []).map(function (s) { return { t: s.n + (s.same ? ', again' : ''), n: UI.money(s.per) + ' a match', say: O.extras(s) }; })),
      UI.narrow() ? null : acts([el('button.primary', { onclick: function () { O.start(m); }, 'data-key': 'start' }, O.startWord())])];
  }

  function answer(w, m) {
    var a = m.act, p, d, on = live(w, m);
    if (!a) return m.p && w.players[m.p] ? acts([el('button', { onclick: function () { O.player(m.p); } }, 'Open his page')]) : null;
    if (a.k === 'start') return m.done ? ended(m) : opening(w, m);
    if (a.k === 'bid') {
      d = M.deal(w, a.id); p = w.players[m.p];
      if (!on || !p) return ended(m, 'This offer has lapsed.');
      return [who(w, p), acts([el('button.primary', { onclick: function () { reply(w, m, d, 'yes'); } }, 'Accept'), d.loan ? null : el('button', { onclick: function () { haggle(w, m, d, p); } }, 'Ask for more'), el('button', { onclick: function () { reply(w, m, d, 'no'); } }, 'Turn it down'), el('button', { onclick: function () { O.player(p.id); } }, 'Open his page')])];
    }
    if (a.k === 'deal') { d = M.deal(w, a.id); p = w.players[m.p]; return !on || !p ? ended(m, d && d.st === 'done' ? 'Done.' : 'This is closed.') : O.dealActs(d, p); }
    if (a.k === 'talk') { p = w.players[a.id]; return !p || p.club !== w.you.club ? null : acts([on ? el('button.primary', { onclick: function () { O.talk(p.id, m); } }, 'Talk to him') : null, el('button', { onclick: function () { O.player(p.id); } }, 'Open his page')]); }
    if (a.k === 'player') return w.players[a.id] ? acts([el('button', { onclick: function () { O.player(a.id); } }, 'Open his page')]) : el('p.dim', 'He is no longer around.');
    if (a.k === 'go') return acts([el('button', { onclick: function () { O.go(a.to); } }, GO[a.to] || 'Open')]);
    if (a.k === 'job') return on ? acts([el('button.primary', { onclick: function () { leave(w, a.id); } }, 'Take the job'), el('button', { onclick: function () { O.club(a.id); } }, 'Look at the club'), el('button', { onclick: function () { m.done = 1; m.said = 'You are staying where you are.'; O.fresh(); } }, 'Stay')]) : ended(m, a.took === a.id ? 'You took the job.' : 'They have found somebody else.');
    if (a.k === 'jobs') return m.done ? ended(m, a.took !== undefined ? 'You went to ' + W.name(w, a.took) + '.' : 'You waited to see what else came up.') : [el('div.bigopts', a.o.map(function (c) { var q = w.clubs[c]; return big(W.name(w, c), O.where(c) + '. Expected: ' + Y.nth(Y.rank(w, c)) + '. ' + (q.cash < 0 ? 'In debt.' : UI.money(q.cash) + ' in the bank.'), function () { K.take(w, c); O.fresh(); }); })), acts([el('button', { onclick: function () { K.wait(w, m); O.fresh(); } }, 'Wait and see')])];
    if (a.k === 'season') return acts([el('button.primary', { onclick: function () { O.season(a.s); } }, 'See the whole season')]);
    if (a.k === 'result') { d = C.find(w, a.id); return d && d.s ? acts([el('button', { onclick: function () { O.report(d); } }, 'Match report')]) : null; }
    return null;
  }
  /* What a sponsor pays on top, and for how long. */
  O.extras = function (s) {
    var l = [];
    if (s.win) l.push(UI.money(s.win) + ' for every win');
    if (s.end) l.push(UI.money(s.end) + ' if you finish ' + UI.nth(s.at) + (s.at > 1 ? ' or better' : ''));
    if (s.now) l.push(UI.money(s.now) + ' for players today' + (s.same ? ', for staying with them' : ''));
    return (l.length ? 'And ' + l.join(', and ') + '. ' : 'The same whether you win or lose. ') + (s.yrs > 1 ? 'For ' + s.yrs + ' years.' : 'For one year.');
  };
  function who(w, p) { return O.facts([['Rating', O.rating(p)], ['Age', W.age(w, p)], ['Worth about', UI.money(W.value(w, p))], ['Contract', 'to ' + W.expiry(p.until)], ['Yours for his position', M.line(w, w.you.club, p.pos).length], p.want ? ['Mood', el('span.bad', 'Wants to leave')] : ['Mood', O.mood(p)]]); }
  function reply(w, m, d, what, price) { var r = M.reply(w, d, what, price); if (d.st !== 'in') m.done = 1; m.said = r.t; UI.toast(r.t); O.fresh(); }
  function haggle(w, m, d, p) {
    var v = Math.round(d.fee * 1.15), box;
    box = O.sheet('Ask for more', function () { return [el('p', W.name(w, d.buy) + ' offer ' + UI.money(d.fee) + ' for ' + W.full(p) + '. He is worth about ' + UI.money(W.value(w, p)) + '. Ask for too much and they will walk away.'), UI.dial({ label: 'You want', get: function () { return v; }, set: function (n) { v = n; }, step: O.step, show: UI.money })]; }, [el('button.primary', { onclick: function () { UI.close(); reply(w, m, d, 'more', v); }, 'data-first': true }, 'Ask'), el('button', { onclick: O.shut, 'data-back': true }, 'Leave it')]);
    return box;
  }
  /* Prices go up and down in steps that suit their size. */
  O.step = function (v, n) { var s = v < 1000 ? 50 : v < 10000 ? 100 : v < 50000 ? 1000 : v < 200000 ? 5000 : v < 1e6 ? 25000 : v < 5e6 ? 100000 : v < 2e7 ? 500000 : 1e6; return Math.max(0, Math.round((v + (n < 0 ? -0.001 : 0.001)) / s) * s + n * s); };
  function leave(w, c) { UI.ask({ title: 'Leave for ' + W.name(w, c) + '?', text: 'You start there today. Your players, scouts and plans here stay behind.', options: [{ t: 'Stay', v: false, back: true }, { t: 'Take the job', v: true, primary: true }] }, function (y) { if (y) { K.take(w, c); O.at = 'home'; O.fresh(); } }); }

  function mail(w, m, see) {
    var open = see.m === m.i, due = live(w, m);
    return el('article.mail' + (open ? '.open' : '') + (m.read ? '' : '.new') + (due ? '.due' : ''),
      el('button.mailhead', { onclick: function () { m.read = 1; O.set('m', open ? 0 : m.i); }, 'aria-expanded': open ? 'true' : 'false', 'data-key': 'mail' + m.i }, el('span.kind', KIND[m.k] || ''), el('strong', m.h), due ? el('i.flag', m.must ? 'Needs an answer' : 'Waiting') : null, el('time', W.when(m.d))),
      open ? el('div.mailbody', el('p', m.t), answer(w, m)) : null);
  }

  /* What is waiting for an answer comes first, and is what the page opens on.
     A message you have open stays there after you have answered it, until you
     close it or open another, so that you can read the reply. */
  function inbox(w, see) {
    var all = w.news.slice().reverse(), todo = all.filter(function (m) { return live(w, m); }), every = see.only === 'all', n = see.n || (root.innerWidth < 940 ? 12 : 40), un = N.unread(w);
    var l = every ? all : all.filter(function (m) { return m.i === see.m || todo.indexOf(m) >= 0; }), rest = every ? 0 : all.filter(function (m) { return !m.read && l.indexOf(m) < 0; }).length;
    function show(v) { see.m = 0; see.n = 0; O.set('only', v); }
    return O.panel('Messages', [l.length ? el('div.mails', l.slice(0, n).map(function (m) { return mail(w, m, see); })) : el('p.dim.none', every ? 'No messages yet.' : 'Nothing is waiting for you.'),
      l.length > n ? el('button.more', { onclick: function () { O.set('n', n + 60); } }, 'Older messages') : null,
      rest ? el('button.more', { onclick: function () { show('all'); } }, rest === 1 ? '1 new message needs no answer' : rest + ' new messages need no answer') : null],
      UI.tabs([{ v: '', t: 'Waiting', n: todo.length || '' }, { v: 'all', t: 'All', n: un || '' }], every ? 'all' : '', show), 'desk');
  }

  /* ---------- What is coming ---------- */

  O.versus = function (f, size, runs) {
    var w = O.w, one = function (c) { return el('button.side', { onclick: O.open(function () { O.club(c); }), 'data-key': 'side' + c }, FL.crest(W.club(w, c), size || 40), el('strong', W.name(w, c)), el('small.dim', O.where(c, true)), runs && w.clubs[c].run.length ? O.chips(O.runOf(c)) : null); };
    return el('div.versus.big', one(f.h), f.s ? el('b', f.s[0] + '\u2013' + f.s[1]) : el('b.v', 'v'), one(f.a));
  };
  function nextMatch(w) {
    var c = w.you.club, f = c >= 0 && C.next(w, c);
    if (!f) return O.panel('Next match', el('p.dim', c < 0 ? 'You have no club at the moment.' : 'Nothing fixed until the new season\u2019s fixtures are out.'));
    return O.panel('Next match', [el('p.comp', el('span', C.SHORT[f.c] + (C.roundName(f) ? ', ' + low(C.roundName(f)) : '')), el('span.dim', W.when(f.d))), O.versus(f, 40, true), f.n ? el('p.dim.centre', 'On neutral ground.') : null], f.d === w.day ? el('button.small.lamp', { onclick: O.matchday }, 'Match day') : el('button.small', { onclick: function () { O.go('tactics'); } }, 'Pick the team'), 'soon');
  }
  function near(w) {
    var c = w.you.club, d = c >= 0 ? w.clubs[c].div : 0, t = C.table(w, 'L' + d), i = c >= 0 ? t.findIndex(function (r) { return r.c === c; }) : 2, from = Math.max(0, Math.min(t.length - 5, i - 2));
    return O.panel(C.SHORT['L' + d], el('table.grid.mini', el('thead', el('tr', el('th', ''), el('th', ''), el('th.num', 'Played'), el('th.num', { title: 'Goals for, less goals against' }, '+/\u2212'), el('th.num', 'Points'))), el('tbody', t.slice(from, from + 5).map(function (r, n) { return el('tr' + (r.c === c ? '.me' : ''), el('td.num.dim', from + n + 1), el('td', O.team(r.c)), el('td.num', r.p), el('td.num', O.plus(r.f - r.a)), el('td.num', el('b', r.pts))); }))), el('button.small', { onclick: function () { O.go('matches', { tab: 'L' + d }); } }, 'Full table'));
  }
  function notes(w) {
    var c = w.you.club, q = W.mine(w), l = [], men, add = function (t, list, key) { if (list.length) l.push(el('li', el('span', t), el('span.names', list.slice(0, 5).map(function (p, i) { return [i ? ', ' : '', O.man(p, p.l)]; }), list.length > 5 ? ' and ' + (list.length - 5) + ' more' : ''))); };
    if (!q) return null;
    men = W.squad(w, c);
    add('Injured', men.filter(function (p) { return p.inj; })); add('Banned', men.filter(function (p) { return p.ban && !p.inj; }));
    add('Tired', men.filter(function (p) { return p.cond < 66 && !p.inj && p.role < 3; })); add('Want to leave', men.filter(function (p) { return p.want; })); add('Promised games', men.filter(function (p) { return p.vow && p.vow.k === 'play'; }));
    add('Contract nearly up', men.filter(function (p) { return !p.loan && p.until === W.season(w) && W.sday(w) > 150; }));
    if (q.cash < 0) l.push(el('li', el('span', 'Money'), el('span' + (q.cash < -Y.credit(w, c) ? '.bad' : ''), O.funds(w) + '.')));
    w.deals.forEach(function (d) { var p = w.players[d.p]; if (p && d.st === 'sent') l.push(el('li', el('span', 'Waiting to hear'), el('span', W.name(w, d.sell) + ' about ', O.man(p, p.l)))); });
    q.works.forEach(function (x) { l.push(el('li', el('span', 'Building'), el('span', Y.WORKS.filter(function (z) { return z.k === x.k; })[0].t + ', ' + UI.count(x.left, 'week') + ' to go'))); });
    return O.panel('Keep an eye on', l.length ? el('ul.notes', l) : el('p.dim', 'All quiet. Everybody is fit and nobody is moaning.'));
  }

  O.page('home', 'Home', function (w, see) { return el('div.split', inbox(w, see), el('div.sidecol', FL.grounds && w.you.club >= 0 ? el('div.view', FL.grounds(W.club(w, w.you.club), W.mine(w))) : null, nextMatch(w), O.youth(w), near(w), notes(w))); }, false);

  /* ---------- Match day ---------- */

  var STYLE = { possession: 'They like to keep the ball.', pressing: 'They press high and leave space behind.', counter: 'They sit back and break quickly.', direct: 'They get it forward fast.', balanced: 'They do a bit of everything.' };
  O.matchday = function () {
    var w = O.w, f = K.mine(w), c = w.you.club; if (!f) return;
    var them = f.h === c ? f.a : f.h, q = w.clubs[them];
    O.sheet(null, function () {
      var l = K.lineup(w, c), slots = FL.FORMATIONS[W.mine(w).tac.formation], odd = Y.odds(w, f), mine = f.h === c ? odd : 1 - odd, lead = C.lead(w, f);
      var star = P.fit(w, them).filter(function (p) { return p.pos !== 'GK'; }).sort(function (a, b) { return b.r + b.form * 2 - a.r - a.form * 2; })[0], tired = l.xi.filter(function (p) { return p && p.cond < 66; });
      return [el('p.comp', el('span', C.COMPS[f.c]), el('span.dim', (C.roundName(f) ? C.roundName(f) + ', ' : '') + W.when(f.d))), O.versus(f, 64), lead ? el('p.centre', 'After the first leg it is ' + lead[0] + '\u2013' + lead[1] + '.') : null,
        el('div.cols', el('div', el('h3', 'Your side, ' + W.mine(w).tac.formation), el('ol.xi', l.xi.map(function (p, i) { return el('li', el('span.pos', slots[i][4]), p ? O.man(p) : el('span.bad', 'A local lad'), p ? O.rating(p) : null, p ? UI.bar(p.cond, UI.tone(p.cond, 80, 60)) : null); })), l.swaps.length ? el('p.warn', l.swaps.join(' ')) : null, tired.length ? el('p.warn', tired.map(function (p) { return p.l; }).join(', ') + (tired.length > 1 ? ' are' : ' is') + ' tired.') : null),
          el('div', el('h3', W.name(w, them)), el('p', mine > 0.68 ? 'You should win this.' : mine > 0.56 ? 'You are slight favourites.' : mine > 0.44 ? 'This could go either way.' : mine > 0.32 ? 'They are slight favourites.' : 'They should win this.', ' ', STYLE[FL.CLUBS[them].style] || ''), O.facts([['Formation', q.tac.formation], ['Manager', q.boss.f + ' ' + q.boss.l], ['Last five', q.run.length ? O.chips(O.runOf(them)) : 'No matches yet'], star ? ['Watch out for', O.man(star)] : null, W.derby(c, them) ? ['Rivals', 'This one matters more'] : null]), el('h3', 'How to play it'), el('p.dim', 'Play your own attacks, watch both sides play theirs, or skip to the result. All three count the same.')))];
    }, [el('button.primary', { onclick: function () { O.kickOff(f, false); }, 'data-first': true }, 'Play'), el('button', { onclick: function () { O.kickOff(f, true); } }, 'Watch'), el('button', { onclick: function () { simulate(f); } }, 'Simulate'), el('button', { onclick: function () { UI.close(); O.go('tactics'); } }, UI.both('Change the team', 'Team')), el('button', { onclick: O.shut, 'data-back': true }, 'Not yet')], '.wide.matchday');
  };
  function simulate(f) { var w = O.w; UI.close(); K.finish(w, f, K.simulate(w, f)); done(f); O.report(f, true); }
  function done(f) { var m = O.w.news.filter(function (q) { return q.act && q.act.k === 'result' && q.act.id === f.i; })[0]; O.at = 'home'; if (m) (O.see.home = O.see.home || {}).m = m.i; O.fresh(); }

  O.kickOff = function (f, watch) {
    var w = O.w, o = K.prepare(w, f), lead = C.lead(w, f);
    O.node = null; UI.show(null);
    FL.app.scene = new FL.Matchday(FL.app, Object.assign(o, {
      watch: watch, straight: true, title: C.COMPS[f.c], round: C.roundName(f), leadText: lead ? 'It is ' + lead[0] + '\u2013' + lead[1] + ' after the first leg.' : '',
      others: function () { return K.others(w).filter(function (q) { return q.f.c === f.c; }).map(function (q) { var g = q.rep.goals.filter(function (x) { return x.min <= 45; }); return [W.name(w, q.f.h), g.filter(function (x) { return x.team === 0; }).length + '\u2013' + g.filter(function (x) { return x.team === 1; }).length, W.name(w, q.f.a)]; }); },
      onEnd: function (rep) { K.finish(w, f, rep); O.show(); done(f); UI.focus(O.node.querySelector('.go')); }
    }));
  };

  /* ---------- After a match ---------- */

  O.goals = function (f) { return el('div.scorers', [0, 1].map(function (t) { return el('div', (f.g1 || []).filter(function (g) { return g[0] === t; }).map(function (g) { return el('div', g[1] + ' ' + g[2].replace(' pen', '') + '\u2032' + (/pen/.test(g[2]) ? ' (pen)' : '')); })); })); };
  O.report = function (f, fresh) {
    var w = O.w, q = f.mine, rows = q && q.st ? [['Possession', Math.round(q.st[0][0] / (q.st[0][0] + q.st[1][0] || 1) * 100) + '%', Math.round(q.st[1][0] / (q.st[0][0] + q.st[1][0] || 1) * 100) + '%'], ['Attacks', q.st[0][1], q.st[1][1]], ['Shots', q.st[0][2], q.st[1][2]], ['On target', q.st[0][3], q.st[1][3]], ['Corners', q.st[0][4], q.st[1][4]], ['Cards', q.st[0][5], q.st[1][5]]] : [];
    var same = w.fx.filter(function (x) { return x.d === f.d && x.c === f.c && x.s && x !== f; });
    O.sheet(null, [el('p.comp', el('span', C.COMPS[f.c]), el('span.dim', (C.roundName(f) ? C.roundName(f) + ', ' : '') + W.when(f.d))), O.versus(f, 48), f.p ? el('p.centre', W.name(w, f.w) + ' won ' + Math.max(f.p[0], f.p[1]) + '\u2013' + Math.min(f.p[0], f.p[1]) + ' on penalties.') : f.x ? el('p.centre', 'After extra time.') : null, O.goals(f),
      el('div.cols', el('div', rows.length ? el('table.stats', el('tbody', rows.map(function (r) { return el('tr', el('td', r[1]), el('th', { scope: 'row' }, r[0]), el('td', r[2])); }))) : null, el('p.dim', (f.at || 0).toLocaleString('en-GB') + ' watched.'), same.length ? [el('h3', 'Elsewhere'), el('ul.others', same.map(function (x) { return el('li', el('span', W.name(w, x.h)), el('b', x.s[0] + '\u2013' + x.s[1]), el('span', W.name(w, x.a))); }))] : null),
        q && q.men ? el('table.marks', el('thead', el('tr', el('th', ''), el('th', 'Your men'), el('th', 'Mark'))), el('tbody', q.men.map(function (m) { var n = []; if (m[5]) n.push(UI.count(m[5], 'goal')); if (m[6]) n.push(UI.count(m[6], 'assist')); if (m[9]) n.push(m[9] > 1 ? 'sent off' : 'booked'); if (m[7] > 0) n.push('on ' + m[7] + '\u2032'); if (m[8] > 0 && m[9] < 2) n.push('off ' + m[8] + '\u2032'); return el('tr', el('td.pos', m[2]), el('td', w.players[m[0]] ? O.man(w.players[m[0]], m[1]) : m[1], n.length ? el('small', n.join(', ')) : null), el('td', el('b.' + UI.tone(m[4], 7, 5.8), m[4].toFixed(1)))); }))) : null)],
      [el('button.primary', { onclick: O.shut, 'data-back': true, 'data-first': true }, fresh ? 'Continue' : 'Close')], '.wide');
  };

  /* ---------- The season in review ---------- */

  O.season = function (s) {
    var w = O.w, y = w.hist.filter(function (h) { return h.s === s; })[0], who = function (q, more) { return q ? [w.players[q[2]] ? O.man(w.players[q[2]], q[0]) : q[0], ', ' + W.name(w, q[1]), more ? ' (' + more + ')' : ''] : '\u2013'; }, tab = (O.see.season || (O.see.season = {})), box;
    if (!y) return;
    box = O.sheet('The season ' + W.label(s), function () {
      var d = tab.d === undefined ? (y.you && w.clubs[y.you.c] ? Math.max(0, y.t.findIndex(function (t) { return t.some(function (r) { return r[0] === y.you.c; }); })) : 0) : tab.d;
      return [y.you ? el('p', W.name(w, y.you.c) + ' finished ' + UI.nth(y.you.place) + '. Target: ' + low(y.you.goal || 'none') + '. Cup: ' + low(y.you.cup) + (y.you.mer ? '. Meridian Cup: ' + low(y.you.mer) : '') + '.') : null,
        el('div.cols.lean', el('div', O.facts([['Champions', O.team(y.t[0][0][0])], ['Second Division', O.team(y.t[1][0][0])], y.t[2] ? ['Third Division', O.team(y.t[2][0][0])] : null, ['Copper Cup', y.cup[0] >= 0 ? O.team(y.cup[0]) : '\u2013'], ['Meridian Cup', y.mer[0] >= 0 ? O.team(y.mer[0]) : '\u2013']]), el('h3', 'Players of the season'), O.facts([['Best player', who(y.best)], ['Best under 22', who(y.kid)], ['Best goalkeeper', who(y.keep)], ['Top scorer', who(y.gun, y.gun && y.gun[3] + ' goals')], ['Second Division', who(y.gun2, y.gun2 && y.gun2[3] + ' goals')], y.t[2] ? ['Third Division', who(y.gun3, y.gun3 && y.gun3[3] + ' goals')] : null, y.you && y.you.best ? ['Your best man', who(y.you.best)] : null])),
          el('div', UI.tabs(y.t.map(function (t, i) { return { v: i, t: UI.both(C.SHORT['L' + i], C.SHORT['L' + i].split(' ')[0]) }; }), d, function (v) { tab.d = v; box.paint(); }), O.standings(y.t[d].map(function (r) { return { c: r[0], w: r[1], d: r[2], l: r[3], f: r[4], a: r[5], pts: r[6], p: r[1] + r[2] + r[3] }; }), d, y)))];
    }, [O.back()], '.wide');
  };
  function low(t) { return t.charAt(0).toLowerCase() + t.slice(1); }
})(typeof window !== 'undefined' ? window : globalThis);
