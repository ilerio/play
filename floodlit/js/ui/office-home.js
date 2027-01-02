/* Home: the next match, what there is to do, and a line for everything else.
   Also the news, match day, match reports and the season in review. */
(function (root) {
  'use strict';
  var FL = root.FL, UI = FL.UI, el = UI.el, W = FL.World, C = FL.Calendar, P = FL.People, M = FL.Market, Y = FL.Money, N = FL.News, D = FL.Deadline, K = FL.Career, V = FL.Youth, O = FL.Office;
  var KIND = { board: 'Board', match: 'Match', move: 'Transfers', mood: 'Players', injury: 'Medical', train: 'Training', youth: 'Academy', money: 'Money', scout: 'Scouting', draw: 'Cup', award: 'Honours', job: 'Jobs', league: 'League' };
  var GO = { market: 'Open transfers', squad: 'Open the squad', academy: 'See the academy', club: 'Open the club page' };

  /* Put one message in front of you: a card of its own on Home. */
  O.read = function (i) { var m = N.find(O.w, i); if (m) m.read = 1; O.go('home', { m: i }); O.sight(); if (m && m.must && !m.done) reach(); };
  /* On a phone it can be some way down the page: bring it up. */
  O.sight = function () { var n = O.node && O.node.querySelector('.todo.open'); if (n) n.scrollIntoView({ block: 'nearest' }); };
  /* With the keys or a pad, the answers are where you want to be next. */
  function reach() { UI.focus(O.node.querySelector(O.opened() ? '.go' : '.todo.open button:not([disabled])')); }

  /* ---------- What is waiting for an answer ---------- */

  function season(w, d) { return Math.floor(d / W.YEAR) === W.season(w); }
  function boy(w, p) { return !!p && !!p.kid && p.club === w.you.club; }
  function live(w, m) {
    if (!m.act || m.done) return false;
    var a = m.act, d, p = w.players[a.id];
    if (m.must) return true;
    if (a.k === 'bid') { d = M.deal(w, a.id); return !!d && d.st === 'in'; }
    if (a.k === 'offer') return !!D.offer(w, a.id);
    if (a.k === 'job') return w.day <= a.till;
    if (a.k === 'talk') return !!p && p.club === w.you.club && !!p.want && P.canTalk(w, p) && w.day - m.d < 21;
    if (a.k === 'player') return boy(w, p) && P.ready(w, p);
    if (a.k === 'ends') return w.you.club >= 0 && season(w, m.d) && M.ending(w).length > 0;
    if (a.k === 'boys') return w.you.club >= 0 && V.finds(w).length > 0;
    return false;
  }
  /* Waiting, and not put away: what Home lists and counts. Put away, it can
     still be answered from the news, or wherever else it is to be found. */
  O.waiting = function (w, m) { return live(w, m) && !m.away; };
  /* On to the next thing that cannot wait, if there is one. */
  function onward(w) { var m = N.must(w)[0]; if (m) { m.read = 1; O.see.home.m = m.i; } O.fresh(); if (m) reach(); else UI.focus(O.node.querySelector('.go')); }

  function big(t, say, fn, off) { return el('button.bigopt', { onclick: fn, disabled: off, 'data-key': 'opt-' + t }, el('strong', t), say ? el('span', say) : null); }
  function acts(list) { return el('div.actions', list); }
  function btn(t, fn, main, small, off) { return el('button' + (main ? '.primary' : ''), { onclick: fn, disabled: !!off, 'data-key': 'do-' + t }, t, small ? el('small', small) : null); }
  function over(m, text) { m.done = 1; m.said = text; O.fresh(); }
  function ended(m, text) { return !m.said && text ? el('p.dim', text) : null; }
  function low(t) { return t.charAt(0).toLowerCase() + t.slice(1); }

  /* The card a season opens with. A target and a sponsor are picked already,
     so one press is enough: the button that moves the calendar on does it. */
  function picks(w, m, goals) { var see = O.see.home || (O.see.home = {}); return see.pick && see.pick.m === m.i ? see.pick : (see.pick = { m: m.i, g: Math.max(0, goals.findIndex(function (g) { return !g.bold; })), s: 0 }); }
  /* Is that card in front of you? Then this is it. */
  O.opened = function () { var m = N.must(O.w)[0]; return m && m.act.k === 'start' && O.at === 'home' ? m : null; };
  O.startWord = function () { return W.sday(O.w) < C.LEAGUE[0] ? 'Start the season' : 'Start work'; };
  O.start = function (m) { var w = O.w, goals = Y.goals(w), p = picks(w, m, goals); K.start(w, m, goals[p.g], p.s); UI.toast(m.said); onward(w); };
  function opening(w, m) {
    var a = m.act, goals = a.goal ? Y.goals(w) : [], pick = picks(w, m, goals);
    function rows(label, key, list) {
      return !list.length ? null : [el('h3', label), el('div.picks', list.map(function (x, i) {
        var on = pick[key] === i;
        return el('button.pick', { onclick: function () { pick[key] = i; O.paint(); }, 'aria-pressed': on ? 'true' : 'false', 'data-key': 'pick-' + key + i }, el('strong', x.t), el('b', x.n), on ? el('span', x.say) : null);
      }))];
    }
    return [rows('What you aim for', 'g', goals.map(function (g) { var s = a.o && a.o[pick.s], v = K.funds(w, g, s), all = K.funds(w, g, s, true); return { t: g.t, n: UI.money(v) + ' to spend', say: (g.bold > 0 ? 'They will want to see it.' : g.bold < 0 ? 'Less money, less pressure.' : 'About what the board expect.') + ' It pays for players, contracts and buildings.' + (all > v * 1.05 ? ' It can grow to ' + UI.money(all) + ' as money comes in.' : '') }; })),
      rows('On the shirts', 's', (a.o || []).map(function (s) { return { t: s.n + (s.same ? ', again' : ''), n: UI.money(s.per) + ' a match', say: O.extras(s) }; })),
      UI.narrow() ? null : acts([el('button.primary', { onclick: function () { O.start(m); }, 'data-key': 'start' }, O.startWord())])];
  }
  /* What a sponsor pays on top, and for how long. */
  O.extras = function (s) {
    var l = [];
    if (s.win) l.push(UI.money(s.win) + ' for every win');
    if (s.end) l.push(UI.money(s.end) + ' if you finish ' + UI.nth(s.at) + (s.at > 1 ? ' or better' : ''));
    if (s.now) l.push(UI.money(s.now) + ' to spend today' + (s.same ? ', for staying with them' : ''));
    return (l.length ? 'And ' + l.join(', and ') + '. ' : 'The same whether you win or lose. ') + (s.yrs > 1 ? 'For ' + s.yrs + ' years.' : 'For one year.');
  };

  /* A message in two parts, the same on its card and in the news: what it
     says, and the answers. */
  function heading(w, m) {
    var d = m.act && m.act.k === 'bid' && M.deal(w, m.act.id), p = d && w.players[d.p], n = m.act && m.act.k === 'ends' && live(w, m) && M.ending(w).length;
    return p && d.st === 'in' ? W.name(w, d.buy) + (d.loan ? ' want ' + p.l + ' on loan' : ' bid ' + UI.money(d.fee) + ' for ' + p.l) : n ? UI.count(n, 'contract') + (n > 1 ? ' end' : ' ends') + ' in June' : m.h;
  }
  function says(w, m) {
    var a = m.act || {}, d, p, n, l, x;
    if (live(w, m)) {
      if (a.k === 'bid') {
        d = M.deal(w, a.id); p = w.players[d.p]; n = M.line(w, w.you.club, p.pos).length - 1;
        return [el('p', FL.POS_NAME[p.pos] + ', ' + W.age(w, p) + ', rated ', O.rating(p), p.want ? '. He wants to leave.' : '.', d.loan ? ' They would play him, and pay ' + d.share * 100 + '% of his wages until June.' : ' Worth about ' + UI.money(W.value(w, p)) + '.', d.hot ? ' They have left it late.' : '', w.late || !d.loan ? ' The offer stands until ' + M.until(w, d) + '.' : ''),
          el('p', 'If he goes you have ' + UI.money(M.after(w, p, d)) + ' to spend and ' + (n > 0 ? n + ' other ' : 'no other ') + FL.POS_NAME[p.pos].toLowerCase() + (n === 1 ? '' : 's') + '.')];
      }
      if (a.k === 'offer') {
        d = D.offer(w, a.id); p = w.players[a.id]; x = d.loan ? M.loan(w, p) : M.price(w, p); n = d.loan ? 0 : D.less(w, p); l = O.against(w, p);
        return [el('p', FL.POS_NAME[p.pos] + ', ' + W.age(w, p) + ', rated ', O.rating(p), '. ', el('span.' + l[1], l[0]), '.'),
          el('p', el('b', UI.money(x.all)), d.loan ? ' until the end of June.' : n > 0 ? ' all in, ' + UI.money(n) + ' less than usual.' : ' all in.', ' They wait until ' + D.until(d.h) + '.')];
      }
      if (a.k === 'ends') {
        l = M.ending(w); x = M.again(w);
        return [el('p', l.slice(0, 4).map(function (q, i) { return [i ? ', ' : '', O.man(q, q.l)]; }), l.length > 4 ? ' and ' + (l.length - 4) + ' more' : '', '. They leave for nothing on 30 June unless they sign again.'), l.length > 1 && x.all > Y.pot(w) ? el('p', 'All of them would cost ' + UI.money(x.all) + '. You have ' + UI.money(Y.pot(w)) + '.') : null];
      }
      if (a.k === 'player') { p = w.players[a.id]; return el('p', FL.POS_NAME[p.pos] + ', ' + W.age(w, p) + ', rated ', O.rating(p), ', could reach ', O.hope(p), '. With a contract and some games he will improve faster.'); }
    }
    return el('p', m.t);
  }
  function answer(w, m) {
    var a = m.act, p, d, x, on = live(w, m);
    if (!a) return m.p && w.players[m.p] ? acts([btn('His page', function () { O.player(m.p); })]) : null;
    if (a.k === 'start') return m.done ? ended(m) : opening(w, m);
    if (a.k === 'bid') {
      d = M.deal(w, a.id); p = d && w.players[d.p];
      if (!on || !p) return ended(m, 'This offer has lapsed.');
      return acts([btn(d.loan ? 'Lend him' : 'Sell', function () { reply(w, m, d, 'yes'); }, true), d.loan ? null : btn('Ask for more', function () { haggle(w, m, d, p); }), btn('No', function () { reply(w, m, d, 'no'); })]);
    }
    if (a.k === 'offer') {
      p = w.players[a.id];
      return on ? acts([btn('Look at him', function () { O.buy(p, !!D.offer(w, p.id).loan); }, true), btn('No', function () { D.refuse(w, a.id); over(m, 'You said no.'); })]) : ended(m, p && p.club === w.you.club ? 'He joined you.' : 'They did not wait any longer.');
    }
    if (a.k === 'talk') { p = w.players[a.id]; return !on ? (p && p.club === w.you.club ? acts([btn('His page', function () { O.player(p.id); })]) : null) : acts([btn('Talk to him', function () { O.talk(p.id, m); }, true), btn('Not now', function () { over(m, 'You left it.'); })]); }
    if (a.k === 'ends') {
      if (!on) return null;
      x = M.again(w);
      return acts([M.ending(w).length > 1 ? btn('Keep them all', function () { keepAll(w, m); }, true, price(x.all), x.all > Y.pot(w) && x.all > 0) : null, btn(M.ending(w).length > 1 ? 'One by one' : 'See what he wants', O.ends, M.ending(w).length < 2), btn('Not now', function () { over(m, 'You left it.'); })]);
    }
    if (a.k === 'boys') return on ? acts([btn('See them', function () { O.go('academy'); }, true)]) : ended(m, 'Nobody is waiting any more.');
    if (a.k === 'player') {
      p = w.players[a.id]; if (!p) return el('p.dim', 'He is no longer around.');
      if (on) return acts([btn('Give him a contract', function () { O.signBoy(p); }, true, UI.money((P.firstWage(w, p) - p.wage) * 52)), btn('Not yet', function () { over(m, 'He stays in the academy for now.'); })]);
      return acts([m.k === 'scout' && w.you.club >= 0 && !O.own(p) ? el('button.primary', { onclick: function () { O.buy(p); }, 'data-key': 'price' }, 'See what he costs') : null, btn('His page', function () { O.player(a.id); })]);
    }
    if (a.k === 'go') return acts([btn(GO[a.to] || 'Open', function () { O.go(a.to); })]);
    if (a.k === 'job') return on ? acts([btn('Take the job', function () { leave(w, a.id); }, true), btn('See the club', function () { O.club(a.id); }), btn('Stay', function () { over(m, 'You are staying where you are.'); })]) : ended(m, a.took === a.id ? 'You took the job.' : 'They have found somebody else.');
    if (a.k === 'jobs') return m.done ? ended(m, a.took !== undefined ? 'You went to ' + W.name(w, a.took) + '.' : 'You waited to see what else came up.') : [el('div.bigopts', a.o.map(function (c) { var q = w.clubs[c]; return big(W.name(w, c), O.where(c) + '. Expected: ' + Y.nth(Y.rank(w, c)) + '. ' + (q.cash < 0 ? 'In debt.' : UI.money(q.cash) + ' in the bank.'), function () { K.take(w, c); O.fresh(); }); })), acts([btn('Wait and see', function () { K.wait(w, m); O.fresh(); })])];
    if (a.k === 'season') return acts([btn('See the whole season', function () { O.season(a.s); }, true)]);
    if (a.k === 'result') { d = C.find(w, a.id); return d && d.s ? acts([btn('Match report', function () { O.report(d); })]) : null; }
    return null;
  }
  function price(v) { return v > 0 ? UI.money(v) : 'Costs nothing more'; }
  function reply(w, m, d, what, v) { var r = M.reply(w, d, what, v); if (d.st !== 'in') m.done = 1; m.said = r.t; UI.toast(r.t); O.fresh(); }
  function haggle(w, m, d, p) {
    var v = Math.round(d.fee * 1.15), box;
    box = O.sheet('Ask for more', function () { return [el('p', W.name(w, d.buy) + ' offer ' + UI.money(d.fee) + ' for ' + W.full(p) + '. He is worth about ' + UI.money(W.value(w, p)) + '. Ask for too much and they will walk away.'), UI.dial({ label: 'You want', get: function () { return v; }, set: function (n) { v = n; }, step: O.step, show: UI.money })]; }, [el('button.primary', { onclick: function () { UI.close(); reply(w, m, d, 'more', v); }, 'data-first': true }, 'Ask'), el('button', { onclick: O.shut, 'data-back': true }, 'Leave it')]);
    return box;
  }
  /* Prices go up and down in steps that suit their size. */
  O.step = function (v, n) { var s = v < 1000 ? 50 : v < 10000 ? 100 : v < 50000 ? 1000 : v < 200000 ? 5000 : v < 1e6 ? 25000 : v < 5e6 ? 100000 : v < 2e7 ? 500000 : 1e6; return Math.max(0, Math.round((v + (n < 0 ? -0.001 : 0.001)) / s) * s + n * s); };
  function leave(w, c) { UI.ask({ title: 'Leave for ' + W.name(w, c) + '?', text: 'You start there today, in the ' + C.SHORT[C.comp(w, c)] + '. Your players, scouts and plans here stay behind.', options: [{ t: 'Stay', v: false, back: true }, { t: 'Take the job', v: true, primary: true }] }, function (y) { if (y) { K.take(w, c); O.at = 'home'; O.fresh(); } }); }

  /* Contracts that end in June: all of them again in one press, or one by one. */
  function keepAll(w, m) {
    var l = M.again(w).men, n = l.filter(function (p) { return !M.sign(w, p); }).length;
    m.said = UI.count(n, 'man', 'men') + ' signed again.'; if (!M.ending(w).length) m.done = 1;
    UI.toast(n === 1 ? l[0].l + ' has signed again.' : (n === 2 ? 'Both' : 'All ' + n) + ' have signed again.'); O.fresh();
  }
  O.ends = function () {
    O.sheet('Contracts that end in June', function () {
      var w = O.w, l = M.ending(w), have = Y.pot(w);
      return [el('p.tospend', el('b', UI.money(have)), ' to spend'), l.length ? el('div.rows', l.map(function (p) {
        var x = M.price(w, p), no = M.wont(w, p);
        return el('div.row', O.face(p, W.club(w, w.you.club)[p.pos === 'GK' ? 'keeper' : 'kit'], 48), el('div', el('strong', O.man(p)), el('small.dim', no || FL.POS_NAME[p.pos] + ', ' + W.age(w, p))), O.rating(p),
          el('button.small', { disabled: !!no || (x.all > 0 && x.all > have), 'data-key': 'keep' + p.id, onclick: function () { var e = M.sign(w, p); UI.toast(e || p.l + ' has signed until ' + W.expiry(p.until) + '.'); O.fresh(); } }, 'Keep him', el('small', x.all > 0 ? UI.money(x.all) : 'Costs nothing')));
      })) : el('p.dim', 'Everybody has signed again.')];
    }, [O.back('Done')]);
  };

  /* ---------- Home ---------- */

  /* Who or what it is about: press it for his page, or the club's. */
  function pic(w, m) {
    var a = m.act || {}, p = w.players[a.k === 'talk' || a.k === 'player' ? a.id : a.k === 'ends' && M.ending(w).length ? M.ending(w)[0].id : m.p], c;
    if (p) { c = p.club >= 0 && W.club(w, p.club); return el('button.pic', { 'aria-label': W.full(p), 'data-key': 'pic' + m.i, onclick: function () { O.player(p.id); } }, O.face(p, c ? c[p.pos === 'GK' ? 'keeper' : 'kit'] : { shirt: '#5b6780' }, 56)); }
    c = a.k === 'result' && C.find(w, a.id); c = c ? (c.h === w.you.club ? c.a : c.h) : m.c;
    return c >= 0 && a.k !== 'start' ? el('button.pic', { 'aria-label': W.name(w, c), 'data-key': 'pic' + m.i, onclick: function () { O.club(c); } }, FL.crest(W.club(w, c), 44)) : null;
  }
  /* Anything but what the calendar stopped for can be put away with the cross
     in its corner. Nothing is decided by that: it is still in the news, and if
     it wanted an answer it still does there (m.away), until it lapses by itself. */
  function away(w, m) { return el('button.away', { 'aria-label': 'Put this away', title: 'Put this away', 'data-key': 'away' + m.i, onclick: function () { var see = O.see.home || (O.see.home = {}); if (live(w, m)) m.away = 1; if (see.m === m.i) see.m = 0; m.read = 1; O.fresh(); UI.focus(O.node.querySelector('.todo button:not([disabled])') || O.node.querySelector('.go')); } }, '\u00d7'); }
  function card(w, m, open) { return el('article.todo' + (open ? '.open' : '') + (m.must ? '.must' : ''), el('header', pic(w, m), el('div', m.must ? null : away(w, m), el('strong', heading(w, m)), says(w, m))), answer(w, m)); }

  O.versus = function (f, size, runs) {
    var w = O.w, one = function (c) { return el('button.side', { onclick: O.open(function () { O.club(c); }), 'data-key': 'side' + c }, FL.crest(W.club(w, c), size || 40), el('strong', W.name(w, c)), el('small.dim', O.where(c, true)), runs && w.clubs[c].run.length ? O.chips(O.runOf(c)) : null); };
    return el('div.versus.big', one(f.h), f.s ? el('b', f.s[0] + '\u2013' + f.s[1]) : el('b.v', 'v'), one(f.a));
  };
  function nextMatch(w) {
    var c = w.you.club, f = c >= 0 && C.next(w, c), men = c >= 0 ? W.squad(w, c) : [];
    function names(t, l) { return l.length ? el('p.dim.centre', t, l.slice(0, 4).map(function (p, i) { return [i ? ', ' : '', O.man(p, p.l)]; }), l.length > 4 ? ' and ' + (l.length - 4) + ' more' : '') : null; }
    if (!f) return O.panel('Next match', el('p.dim', c < 0 ? 'You have no club at the moment.' : 'Nothing fixed until the new season\u2019s fixtures are out.'));
    return O.panel('Next match', [el('p.comp', el('span', C.SHORT[f.c] + (C.roundName(f) ? ', ' + low(C.roundName(f)) : '')), el('span.dim', W.when(f.d))), O.versus(f, 40, true), f.n ? el('p.dim.centre', 'On neutral ground.') : null,
      names('Out: ', men.filter(function (p) { return p.inj || p.ban; })), names('Promised games: ', men.filter(function (p) { return p.vow && p.vow.k === 'play' && !p.inj && !p.ban; }))],
      el('button.small', { onclick: function () { O.go('tactics'); } }, 'Pick the team'), 'soon');
  }
  /* A line for each thing you may want to look at, and how it stands. */
  function lines(w) {
    var c = w.you.club, q = W.mine(w), f = c >= 0 && C.last(w, c, 1)[0], un = w.news.filter(function (m) { return !m.read && !live(w, m); }).length, my = f && f.h === c ? 0 : 1, r = f && (f.p ? (f.w === c ? 1 : -1) : f.s[my] - f.s[1 - my]);
    return el('div.lines', O.line('Table', q && C.begun(w, C.comp(w, c)) ? UI.nth(C.place(w, c)) + ' of ' + C.size(w, C.comp(w, c)) : '', function () { O.go('matches', { tab: q ? C.comp(w, c) : 'L0' }); }, 'table'),
      O.line('Matches', f ? el('b.' + (r > 0 ? 'good' : r < 0 ? 'bad' : 'dim'), (r > 0 ? 'Won ' : r < 0 ? 'Lost ' : 'Drew ') + (f.p ? 'on penalties' : (f.h === c ? f.s : [f.s[1], f.s[0]]).join('\u2013'))) : '', function () { O.go('matches', { tab: c >= 0 ? 'mine' : 'CUP' }); }, 'matches'),
      O.line('News', un ? el('b.lampy', un + ' new') : '', function () { O.go('news'); }, 'news'), O.youth(w));
  }
  /* Deadline day: the hours that are left, and who has gone where. */
  function clock() { return O.panel('Deadline day', O.left(), el('button.small', { onclick: function () { O.run(true); }, disabled: O.busy, 'data-key': 'skip' }, 'Skip to the close'), 'late'); }
  function today(w) {
    var l = D.deals(w).reverse(), v = l.reduce(function (s, m) { return s + Math.max(0, m.v); }, 0);
    return O.panel('Done today', [l.length ? O.moves(w, l.slice(0, 8)) : el('p.dim', 'Nobody has moved yet.'), l.length > 8 ? el('button.small', { onclick: function () { O.go('market', { tab: 'deals' }); }, 'data-key': 'alldeals' }, 'All ' + l.length + ' deals') : null], l.length ? el('span.dim', UI.count(l.length, 'deal') + ', ' + UI.money(v)) : null);
  }

  /* What the calendar stopped for comes first. Then two things to do at most:
     the others wait their turn. Something that cannot wait stands alone. On
     deadline day the clock stands over it all, the next match can wait, and
     there are four, because nothing waits its turn for long. */
  O.page('home', 'Home', function (w, see) {
    var must = N.must(w)[0], most = w.late ? 4 : 2, now = see.m && N.find(w, see.m), l = w.news.filter(function (m) { return O.waiting(w, m); }).reverse(), rest;
    if (now && now.done) now = null;
    if (must) return el('div', el('h1', 'Home'), el('div.front', el('div', card(w, must, true)), lines(w)));
    if (now && l.indexOf(now) >= 0) { l.splice(l.indexOf(now), 1); l.unshift(now); }
    rest = l.length - most;
    return el('div', el('h1', 'Home'), el('div.front', el('div', w.late ? clock() : null, now && l[0] !== now ? card(w, now, true) : null, w.late ? null : nextMatch(w),
      el('h2.gap', 'To do'), l.length ? l.slice(0, most).map(function (m) { return card(w, m, m === now); }) : el('p.dim.none', 'Nothing is waiting for you.'), rest > 0 ? el('p.dim.centre', 'And ' + rest + ' more when these are done.') : null, w.late ? [today(w), nextMatch(w)] : null), lines(w)));
  }, false);

  /* ---------- News ---------- */

  function mail(w, m, see) {
    var open = see.m === m.i;
    return el('article.mail' + (open ? '.open' : '') + (see.fresh.indexOf(m.i) >= 0 ? '.new' : ''),
      el('button.mailhead', { onclick: function () { O.set('m', open ? 0 : m.i); }, 'aria-expanded': open ? 'true' : 'false', 'data-key': 'mail' + m.i }, el('span.kind', KIND[m.k] || ''), el('strong', heading(w, m)), live(w, m) ? el('i.flag', 'To do') : null, el('time', W.when(m.d))),
      open ? el('div.mailbody', says(w, m), m.said ? el('p.said', m.said) : null, answer(w, m)) : null);
  }
  /* Everything that has been said, the newest first. Once you have been here
     none of it is new any more. */
  O.page('news', 'News', function (w, see) {
    var all = w.news.slice().reverse(), n = see.n || 40;
    if (O.shown !== 'news') { see.m = 0; see.n = 0; n = 40; see.fresh = all.filter(function (m) { return !m.read; }).map(function (m) { return m.i; }); all.forEach(function (m) { m.read = 1; }); O.keep(); }
    return el('div', all.length ? el('div.mails', all.slice(0, n).map(function (m) { return mail(w, m, see); })) : el('p.dim.none', 'No news yet.'), all.length > n ? el('button.more', { onclick: function () { O.set('n', n + 60); } }, 'Older news') : null);
  }, false);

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
      // a season abroad: that country's league and cup come first, and its table is the one shown
      var L = y.land, d = tab.d === undefined ? (L ? 'land' : y.you && w.clubs[y.you.c] ? Math.max(0, y.t.findIndex(function (t) { return t.some(function (r) { return r[0] === y.you.c; }); })) : 0) : tab.d, team = function (c) { return c >= 0 ? O.team(c) : '\u2013'; };
      return [y.you ? el('p', W.name(w, y.you.c) + ' finished ' + UI.nth(y.you.place) + '. Target: ' + low(y.you.goal || 'none') + '. Cup: ' + low(y.you.cup) + (y.you.mer ? '. European Cup: ' + low(y.you.mer) : '') + '.') : null,
        el('div.cols.lean', el('div', O.facts(L ? [[C.SHORT[L.n], team(L.t[0][0])], [C.SHORT[L.n + ' Cup'], team(L.cup[0])], ['European Cup', team(y.mer[0])], ['English champions', O.team(y.t[0][0][0])], ['English Cup', team(y.cup[0])]]
            : [['Champions', O.team(y.t[0][0][0])], ['Second Division', O.team(y.t[1][0][0])], y.t[2] ? ['Third Division', O.team(y.t[2][0][0])] : null, ['English Cup', team(y.cup[0])], ['European Cup', team(y.mer[0])]]), el('h3', 'Players of the season'),
            O.facts(L ? [['Best player', who(L.best)], ['Top scorer', who(L.gun, L.gun && L.gun[3] + ' goals')], y.you && y.you.best ? ['Your best man', who(y.you.best)] : null, ['Best in England', who(y.best)], ['Top scorer there', who(y.gun, y.gun && y.gun[3] + ' goals')]]
              : [['Best player', who(y.best)], ['Best under 22', who(y.kid)], ['Best goalkeeper', who(y.keep)], ['Top scorer', who(y.gun, y.gun && y.gun[3] + ' goals')], ['Second Division', who(y.gun2, y.gun2 && y.gun2[3] + ' goals')], y.t[2] ? ['Third Division', who(y.gun3, y.gun3 && y.gun3[3] + ' goals')] : null, y.you && y.you.best ? ['Your best man', who(y.you.best)] : null])),
          el('div', UI.tabs((L ? [{ v: 'land', t: UI.both(C.SHORT[L.n], L.n) }] : []).concat(y.t.map(function (t, i) { return { v: i, t: UI.both(C.SHORT['L' + i], C.SHORT['L' + i].split(' ')[0]) }; })), d, function (v) { tab.d = v; box.paint(); }), O.standings((d === 'land' ? L.t : y.t[d]).map(function (r) { return { c: r[0], w: r[1], d: r[2], l: r[3], f: r[4], a: r[5], pts: r[6], p: r[1] + r[2] + r[3] }; }), d === 'land' ? L.n : d, y)))];
    }, [O.back()], '.wide');
  };
})(typeof window !== 'undefined' ? window : globalThis);
