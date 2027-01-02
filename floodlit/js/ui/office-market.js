/* Buying, borrowing, selling and scouting. */
(function (root) {
  'use strict';
  var FL = root.FL, UI = FL.UI, el = UI.el, W = FL.World, C = FL.Calendar, P = FL.People, M = FL.Market, Y = FL.Money, N = FL.News, D = FL.Deadline, K = FL.Career, O = FL.Office;
  function you() { return O.w.you.club; }

  /* ---------- One card ---------- */

  /* Him against the best you have there, what he costs all in, and one press to
     do it. The same card buys a man, signs one without a club, borrows one
     (loan) and gives one of your own a new contract. */
  O.buy = function (p, loan) {
    var w = O.w, mine = O.own(p), who = mine ? 'A new contract for ' + p.l : (loan ? 'Borrow ' : 'Sign ') + W.full(p);
    function deal() { var x = loan ? M.loan(w, p) : M.price(w, p); if (!loan) x.no = M.wont(w, p); x.have = Y.pot(w); x.dear = x.all > 0 && x.all > x.have; return x; }
    function half(t, big, small) { return el('div', el('small', t), el('strong', big), small ? el('small', small) : null); }
    function hope(q) { return M.promise(w, q) && W.age(w, q) < 28 ? ['Could reach ', O.span(M.promise(w, q))] : ''; }
    function done(no, say) { if (no) { UI.toast(no); return; } UI.close(); UI.toast(say); O.fresh(); }
    O.sheet(who, function () {
      var x = deal(), best = M.line(w, you(), p.pos).filter(function (q) { return q !== p; })[0], eye = M.watcher(w, p), a = W.name(w, W.owner(p)), end = W.expiry(W.season(w) + x.years - (mine ? 0 : 1));
      var less = w.late && !mine && !loan && !x.no ? D.less(w, p) : 0, late = Math.abs(less) < x.fee * 0.03 ? '' : less > 0 ? 'They want him gone tonight: ' + UI.money(less) + ' less than usual.' : 'It is too late to replace him: ' + UI.money(-less) + ' more than usual.';
      var why = mine ? 'A year of what he gets on top.' : loan ? 'You pay ' + x.share * 100 + '% of his wages until then.' : x.fee ? 'His fee and a year of his wages.' : 'A year of his wages.';
      return el('div.twain', el('div', el('div.playerhead.small', O.face(p, shirt(w, p), 64), el('div', el('p', FL.POS_NAME[p.pos] + ', ' + W.age(w, p)), el('p.dim', mine ? 'With you until ' + W.expiry(p.until) : p.club < 0 ? 'No club' : a), eye ? el('p.dim', 'Your scouts are watching him, until about ' + W.when(M.report(w, p)) + '.') : null, O.retires(p))),
        mine ? el('div.pair', half('He earns', UI.money(p.wage), 'a week'), half('He asks for', UI.money(x.wage), 'a week'))
          : el('div.pair', half('Him', O.rating(p), hope(p)), best ? half('Your best, ' + best.l, O.rating(best), hope(best)) : half('Your best', '\u2013', 'Nobody there')), !M.traits(w, p) ? el('p.dim.known', 'Known for anything? Watch him to find out.') : M.traits(w, p).map(function (k) { var t = FL.Traits.ALL[k]; return el('p.known', el('b', t.n), ' ' + t.t); })),
        el('div', O.facts([!mine && !loan && x.fee ? ['To ' + a, UI.money(x.fee)] : null, loan ? ['To him', UI.money(p.wage * x.share) + ' a week'] : mine ? null : ['To him', UI.money(x.wage) + ' a week'], ['Until', loan ? 'the end of June' : 'the end of ' + end], [mine ? 'Costs you' : 'He costs', x.all > 0 ? el('b.lampy', UI.money(x.all)) : 'Nothing more']]), late ? el('p.warn', late) : null,
        x.no ? el('p.warn', x.no) : el('p.room.' + (x.dear ? 'bad' : 'dim'), x.dear ? 'You have ' + UI.money(x.have) + '. That is ' + UI.money(x.all - x.have) + ' too little.' : (x.all > 0 ? why + ' ' : '') + 'You have ' + UI.money(x.have) + (x.all > 0 ? ', and would have ' + UI.money(x.have - x.all) + ' left.' : '.'))));
    }, function () {
      var x = deal(), eyes = !mine && !loan && !M.watcher(w, p) && M.know(w, p) < M.FULL;
      return [el('button.primary', { 'data-key': 'sign', 'data-first': true, disabled: !!x.no || x.dear, onclick: function () {
          if (loan) done(M.borrow(w, p), p.l + ' joins you until the end of June.'); else done(M.sign(w, p), mine ? p.l + ' has signed until ' + W.expiry(p.until) + '.' : p.l + ' is yours.');
        } }, mine ? 'Give him the contract' : loan ? 'Borrow him' : 'Sign him', x.all > 0 && !x.no ? el('small', UI.money(x.all)) : null),
        !loan && !mine && p.list === 2 && !M.loan(w, p).no ? el('button', { 'data-key': 'loan', onclick: function () { UI.close(); O.buy(p, true); } }, 'Borrow him', el('small', UI.money(M.loan(w, p).all))) : null,
        eyes ? el('button', { 'data-key': 'watch', onclick: function () { UI.close(); O.scout(p); } }, w.late ? 'Watch him' : 'Watch him first') : null,
        UI.stack.some(function (n) { return n.querySelector('.sheet.player'); }) ? null : el('button', { 'data-key': 'page', onclick: function () { UI.close(); O.player(p.id); } }, 'His page'), O.back('Not now')];
    }, '.buy');
  };

  /* ---------- Letting a man go ---------- */

  O.sell = function (p) {
    var w = O.w;
    O.sheet('Sell or lend ' + p.l, function () {
      var open = C.window(w), just = w.late && p.list !== 2 && D.moved(w, p), rest = just || w.day - (p.rang || -99) < (w.late ? 1 : 14), cost = M.payoff(w, p), no = M.free(w, p);
      return [el('p', 'He is worth about ' + UI.money(W.value(w, p)) + ' and earns ' + UI.money(p.wage) + ' a week until ' + W.expiry(p.until) + '.'),
        el('div.options', UI.choice({ label: 'Is he for sale?', list: [{ v: 0, t: 'No', say: 'Clubs can still ask.' }, { v: 1, t: 'Yes', say: 'Offers come more often, and a bit lower.' }, { v: 2, t: 'On loan', say: 'Somewhere he will play, until June.' }], get: function () { return p.list; }, set: function (v) { p.list = v; if (v === 1 && p.role < 2 && !p.want) p.sulk = Math.max(-40, p.sulk - 6); O.fresh(); } })),
        el('div.bigopts', el('button.bigopt', { disabled: !open || rest, onclick: function () { var loan = p.list === 2, why = M.takers(w, p, loan).why, n = M.hawk(w, p, loan); if (n && w.late) { UI.close(); O.read(K.heard(w).i); UI.toast(UI.count(n, 'club') + ' would take him.'); return; } UI.toast(n ? 'There is some interest. You will hear tomorrow.' : why === 'good' ? (loan ? 'Nobody would play him. No club your size or smaller would put him in its side.' : 'Nobody wants him. No club would put him in its side.') : (loan ? 'Clubs who would play him cannot take him at the moment.' : 'Clubs who like him cannot buy him at the moment.')); O.fresh(); } }, el('strong', 'Ring round the clubs'), el('span', !open ? 'The window opens in ' + UI.count(C.opens(w), 'day') + '.' : just ? 'He only came today.' : rest ? (w.late ? 'You did that today.' : 'You did that lately. Give it a while.') : 'Ask who would take him now. ' + (w.late ? 'They answer at once today. ' : '') + 'Most will offer less than he is worth.')),
          el('button.bigopt', { disabled: !!no, onclick: function () { UI.ask({ title: 'End ' + p.l + '\u2019s contract?', text: 'He leaves today, and you pay him ' + UI.money(cost) + '. You would have ' + UI.money(M.after(w, p)) + ' to spend.', options: [{ t: 'Keep him', v: 0, back: true }, { t: 'Let him go', v: 1, primary: true }] }, function (y) { if (y) { M.release(w, p); UI.close(); O.fresh(); } }); } }, el('strong', 'Let him go for nothing'), el('span', no || 'Costs ' + UI.money(cost) + ', half of what is left on his contract.')))];
    }, [O.back()]);
  };

  /* ---------- Transfers ---------- */

  /* The front page is your scouts: tell them a position and an age, and they
     bring a few men. Everything else is a line under them with a page of its
     own. */
  var PARTS = { find: 'Search everybody', short: 'Shortlist', deals: 'Deals' };
  O.part = function () { return PARTS[(O.see.market || {}).tab] || ''; };
  O.page('market', 'Transfers', function (w, see) {
    var part = { find: find, short: short, deals: deals }[see.tab];
    return el('div', part ? null : el('h1', 'Transfers'), purse(w), part ? part(w, see) : front(w));
  });
  function purse(w) {
    var left = C.shuts(w), n = C.window(w) ? left : C.opens(w);
    return el('p.tospend', el('span', el('b', UI.money(Y.pot(w))), ' to spend'), el('span.' + (C.window(w) ? 'lampy' : 'dim'), w.late ? 'Window shuts in ' + UI.count(w.late.h, 'hour') : !C.window(w) ? 'Window opens in ' + UI.count(n, 'day') : left ? 'Window open, ' + UI.count(n, 'day') + ' left' : 'The window shuts tonight'));
  }

  function shirt(w, p) { return p.club < 0 ? { shirt: '#5b6780' } : W.club(w, p.club)[p.pos === 'GK' ? 'keeper' : 'kit']; }
  /* What he would be to you, saying no more than the scouts know. */
  O.against = function (w, p) {
    var q = M.rated(w, p), men = M.line(w, you(), p.pos), best = men[0], top = best && M.rated(w, best)[0], h = W.age(w, p) < 24 && M.promise(w, p), n;
    if (!best) return ['You have nobody there', 'good'];
    if (q[0] > top) return [M.gap(w, p) + '+ better than ' + best.l, 'good'];
    if (h && h[1] > top) return ['Could reach ' + O.span(h), 'mid'];
    if (q[1] > top) return ['Could be better than ' + best.l, 'mid'];
    n = men.filter(function (m) { return M.rated(w, m)[0] > (q[0] + q[1]) / 2; }).length + 1;
    return n <= M.FIRST[p.pos] ? ['Your ' + UI.nth(n) + ' best there', 'mid'] : ['Not better than ' + best.l, 'dim'];
  };
  function man(w, p, say, loan) {
    return el('button.brought', { onclick: function () { O.buy(p, loan); }, 'data-key': 'man' + p.id }, O.face(p, shirt(w, p), 64), el('span', el('strong', W.full(p)), el('small.dim', FL.POS_NAME[p.pos] + ', ' + W.age(w, p) + (p.club < 0 ? ', no club' : '')), O.traits(p), el('small.' + say[1], say[0])), el('span.much', O.rating(p), el('small', UI.money((loan ? M.loan(w, p) : M.price(w, p)).all))));
  }
  function front(w) {
    var q = w.you.seek, men = M.found(w), lv = M.eyes(w), eyes = w.you.eyes.map(function (e) { return w.players[e.p]; }).filter(Boolean), on = w.deals.filter(function (d) { return d.st === 'in' && w.players[d.p]; }).length, ask = function (pos, age) { M.seek(w, pos, age); O.fresh(); }, over = Object.keys(q.not).length, late = D.offers(w), again = !w.late ? 'They look again on Monday.' : w.late.h > 1 ? 'They see more men every hour.' : '';
    return el('div.front', el('div',
      late.length ? [el('h2.gap', 'You are offered'), late.map(function (o) { var p = w.players[o.p]; return man(w, p, [(o.loan ? 'To borrow, until ' : 'For sale, until ') + D.until(o.h), 'lampy'], !!o.loan); })] : null,
      O.panel('Your scouts', el('div.asked', UI.select(O.POS.map(function (x) { return { v: x.v, t: x.v ? x.t : 'Any position' }; }), q.pos, function (v) { ask(v, q.age); }, 'Position'), UI.select(M.AGES, q.age, function (v) { ask(q.pos, v); }, 'Age')),
        el('button.link.level', { onclick: function () { O.go('club'); }, 'data-key': 'level' }, 'Level ' + lv + ' of 10', el('b', '\u203a')), 'crew'),
      men.map(function (p) { return man(w, p, O.against(w, p)); }),
      men.length ? el('div.others', el('button.small', { onclick: function () { M.pass(w, men); O.fresh(); }, 'data-key': 'others' }, 'Show me others'), el('span.dim', again))
        : [el('p.dim.nobody', over ? 'Nobody else ' + (w.late ? 'so far. ' : 'this week. ') + again : Y.pot(w) < 1e5 ? 'You have too little to spend for anybody they know. Sell a man first.' : 'They found nobody you could get. Try another position, or any age.'), over ? el('div.others', el('button.small', { onclick: function () { ask(q.pos, q.age); }, 'data-key': 'again' }, 'Show me the same ones again')) : null],
      eyes.length ? [el('h2.gap', 'Being watched'), eyes.map(function (p) { return man(w, p, ['Full report about ' + W.when(M.report(w, p)), 'dim']); })] : null),
      el('div.lines', O.line('Search everybody', '', function () { O.go('market', { tab: 'find' }); }, 'find'), O.line('Shortlist', String(w.you.stars.filter(function (i) { return w.players[i]; }).length || ''), function () { O.go('market', { tab: 'short' }); }, 'short'),
        O.line('Deals', on ? el('b.lampy', UI.count(on, 'offer') + ' waiting') : '', function () { O.go('market', { tab: 'deals' }); }, 'deals')));
  }

  function list(w, key, rows, none) {
    var cols = ['name', 'pos', 'age', 'r', 'hope', 'club', 'until'].map(function (k) { return O.COL[k]; }), cost = {}, pot = Y.pot(w), open = function (p) { if (O.own(p) || W.owner(p) === you()) O.player(p.id); else O.buy(p); };
    rows.forEach(function (p) { cost[p.id] = O.own(p) || W.owner(p) === you() ? null : M.price(w, p).all; });
    // his name is the row: both open the card with his price. On a phone there is no room for these as columns, so they go under it
    cols[0] = Object.assign({}, O.COL.name, { c: function (p) { return [el('span.whois', el('button.link', { onclick: O.open(function () { open(p); }), 'data-key': 'p' + p.id }, UI.both(W.full(p), (p.f ? p.f[0] + '. ' : '') + p.l)), O.flag(p)), el('small.brief.under', O.COL.pos.c(p) + ', ' + W.age(w, p)), O.traits(p)]; } });
    cols.push({ k: 'cost', t: 'He costs', say: 'His fee and a year of his wages', num: true, v: function (p) { return cost[p.id]; }, c: function (p) { var v = cost[p.id]; return v === null ? el('span.dim', 'Yours') : !M.interest(w, p, you()).ok ? el('span.low', 'Would not come') : el('span' + (v > pot ? '.low' : ''), UI.money(v)); } });
    return UI.table({ key: key, cols: cols, rows: rows, sort: 'r', open: open, limit: 50, none: none });
  }
  function find(w, see) {
    var q = Object.assign({ pos: '', at: '', age: 0, can: true, n: '' }, see.q), pot = Y.pot(w), rows, set = function (k, v) { q[k] = v; O.set('q', q); }, box, home = C.yours(w) || FL.HOME;
    rows = Object.values(w.players).filter(function (p) {
      if (p.kid || W.owner(p) === you() || (q.pos && p.pos !== q.pos && p.alt !== q.pos)) return false;
      if (q.age && W.age(w, p) > q.age) return false;
      if (q.at === 'list' ? !p.list : q.at === 'away' ? p.club < 0 || FL.CLUBS[p.club].nation === home : FL.LEAGUES[q.at] ? p.club < 0 || FL.CLUBS[p.club].nation !== q.at : q.at && !M.playsIn(w, p, q.at)) return false;
      if (q.n && (p.f + ' ' + p.l).toLowerCase().indexOf(q.n.toLowerCase()) < 0) return false;
      return !q.can || (M.interest(w, p, you()).ok && M.price(w, p).all <= pot);
    });
    box = el('input', { type: 'search', placeholder: 'Name', value: q.n, 'aria-label': 'Search by name', 'data-key': 'search', oninput: function () { q.n = box.value; see.q = q; clearTimeout(box.t); box.t = setTimeout(function () { var at = box.selectionStart; O.set('q', q); var n = O.node.querySelector('[data-key="search"]'); if (n) { n.focus(); n.setSelectionRange(at, at); } }, 220); } });
    // where you work comes first: at home its divisions, abroad its league. Then everywhere else, a country at a time
    var where = UI.select([{ v: '', t: 'Anywhere' }, { v: 'list', t: 'For sale or loan' }, { v: 'free', t: 'Without a club' }].concat(home === FL.HOME ? [{ v: 'L0', t: 'First Division' }, { v: 'L1', t: 'Second Division' }, C.divs(w).length > 2 ? { v: 'L2', t: 'Third Division' } : null] : [{ v: home, t: C.SHORT[home] }], [{ v: 'away', t: 'Abroad' }], C.lands().filter(function (n) { return n !== home; }).map(function (n) { return { v: n, t: n }; })).filter(Boolean), q.at, function (v) { set('at', v); }, 'Where'),
      age = UI.select([{ v: 0, t: 'Any age' }, { v: 21, t: '21 or under' }, { v: 25, t: '25 or under' }, { v: 29, t: '29 or under' }], q.age, function (v) { set('age', v); }, 'Age'),
      tick = el('label.tick', el('input', { type: 'checkbox', checked: q.can, 'data-key': 'can', onchange: function (e) { set('can', e.target.checked); } }), 'Only men you could get'), slim = UI.narrow(), more = (q.n ? 1 : 0) + (q.age ? 1 : 0) + (q.can ? 0 : 1);
    return el('div', slim ? el('div.filters', UI.pick(O.POS.map(function (p) { return { v: p.v, t: p.v ? p.t : 'All positions' }; }), q.pos, function (v) { set('pos', v); }, 'Position'), where, el('button.more' + (see.more ? '.on' : ''), { 'aria-expanded': String(!!see.more), 'data-key': 'more', onclick: function () { O.set('more', !see.more); } }, 'More' + (more ? ' (' + more + ')' : '')))
        : el('div.filters', UI.tabs(O.POS, q.pos, function (v) { set('pos', v); }, 'Position')),
      slim ? see.more ? el('div.filters', age, box, tick) : null : el('div.filters', box, where, age, tick),
      list(w, 'find', rows, q.can ? 'Nobody you could pay for. Untick \u201cOnly men you could get\u201d to see the others.' : 'Nobody fits. Try fewer filters.'));
  }
  function short(w) {
    w.you.stars = w.you.stars.filter(function (i) { return w.players[i]; });
    return list(w, 'short', w.you.stars.map(function (i) { return w.players[i]; }), 'Nobody yet. Open a man\u2019s page and press \u201cShortlist him\u201d to keep him here.');
  }

  function deals(w) {
    var open = w.deals.slice().reverse().filter(function (d) { return d.st === 'in' && w.players[d.p]; }), moves = (w.moves || []).slice().reverse(), my = moves.filter(function (m) { return m.f === you() || m.t === you(); }), now = w.late ? D.deals(w).length : 0;
    function row(d) {
      var m = w.news.filter(function (q) { return q.act && q.act.k === 'bid' && q.act.id === d.i; })[0];
      return el('article.deal', el('div', el('strong', O.man(w.players[d.p])), el('span.dim', ' wanted by ', O.team(d.buy)), el('div', d.loan ? 'On loan. They pay ' + d.share * 100 + '% of his wages.' : UI.money(d.fee))), m ? el('div.actions', el('button.primary', { onclick: function () { O.read(m.i); }, 'data-key': 'do-Answer' }, 'Answer')) : null);
    }
    return el('div.cols.lean', el('div', open.length ? [el('h2.gap', 'They want an answer'), open.map(row)] : null, el('h2.gap', 'Your business this year'), my.length ? O.moves(w, my) : el('p.dim', 'Nobody in, nobody out.')), el('div', el('h2.gap', 'Everybody\u2019s business'), moves.length ? O.moves(w, moves.slice(0, 160), Math.max(40, now)) : el('p.dim', 'No moves yet.')));
  }
  /* Who went where, the newest first: n of them, and the others when you ask.
     Deadline day gives the time of day, any other day its date. */
  O.moves = function (w, l, n) {
    var you = w.you.club, mixed = l.some(function (m) { return m.f !== you && m.t !== you; }), box = el('ol.moves'), all = el('div.dealt', box), on = 0;
    function paint(to) {
      l.slice(on, to).forEach(function (m) {
        box.append(el('li' + (mixed && (m.f === you || m.t === you) ? '.mine' : ''), el('span', w.players[m.p] ? O.man(w.players[m.p], m.n) : el('b', m.n), el('small', ' ' + m.pos + ', ' + m.a)), el('b', m.l ? 'Loan' : m.v ? UI.money(m.v) : 'Free'),
          el('span.move', m.f >= 0 ? O.team(m.f, true) : el('span.dim', 'Free'), ' \u2192 ', O.team(m.t, true)), el('time', w.late && m.d === w.day ? D.time(m.h) : W.when(m.d).slice(4))));
      });
      on = Math.min(to, l.length);
      if (on < l.length) all.append(el('button.more', { onclick: function () { this.remove(); paint(on + 60); } }, 'Show more (' + (l.length - on) + ')'));
    }
    paint(n || 40); return all;
  };
})(typeof window !== 'undefined' ? window : globalThis);
