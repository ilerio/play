/* Buying, borrowing, selling and scouting. */
(function (root) {
  'use strict';
  var FL = root.FL, UI = FL.UI, el = UI.el, W = FL.World, C = FL.Calendar, P = FL.People, M = FL.Market, Y = FL.Money, N = FL.News, O = FL.Office;
  function you() { return O.w.you.club; }
  function b(t, fn, main, off) { return el('button' + (main ? '.primary' : ''), { onclick: fn, disabled: !!off, title: off || undefined, 'data-key': 'do-' + t }, t); }

  /* ---------- An offer ---------- */

  var PAY = [{ v: 0, t: 'All at once', now: 1, yrs: 0 }, { v: 1, t: 'Half now', say: 'The rest in a year.', now: 0.5, yrs: 1 }, { v: 2, t: 'A third now', say: 'The rest over two years.', now: 0.34, yrs: 2 }];
  O.bid = function (p, loan) {
    var w = O.w, d = M.live(w, p), v = W.value(w, p), o = { fee: d && d.want ? d.want : W.round(v), pay: 0, on: 0, share: d && d.loan ? d.share : 1 }, own = W.owner(p), room = W.mine(w).bill - Y.wages(w, you()), box;
    function offer() { return loan ? { loan: 1, share: o.share } : { fee: o.fee, now: PAY[o.pay].now, yrs: PAY[o.pay].yrs, on: o.on }; }
    function note() { var n = box.querySelector('.room'), cost = o.fee * PAY[o.pay].now, left = Y.purse(w) - cost, debt = cost - W.mine(w).cash; if (n) { n.className = 'room ' + (left < 0 ? 'bad' : 'dim'); n.textContent = left < 0 ? 'That is ' + UI.money(-left) + ' more than you have to spend.' : UI.money(cost) + ' now. You would have ' + UI.money(left) + ' left for fees.' + (debt > 0 ? ' The club would be ' + UI.money(debt) + ' in the red.' : ''); } }
    box = O.sheet(loan ? 'Borrow ' + p.l : 'Make an offer for ' + p.l, function () {
      return [el('p', loan ? W.name(w, own) + ' keep his contract, and he plays for you until the end of June. He earns ' + UI.money(p.wage) + ' a week.' : W.name(w, own) + ' have him under contract until ' + W.expiry(p.until) + '. He is worth about ' + UI.money(v) + '.' + (d && d.st === 'counter' ? ' They want ' + UI.money(d.want) + '.' : '')), loan || p.wage <= room ? null : el('p.warn', 'He earns ' + UI.money(p.wage) + ' a week, and you have ' + (room > 0 ? 'only ' + UI.money(room) : 'nothing') + ' left for wages. You may need to move money from fees, or let somebody go.'),
        el('div.options', loan ? UI.choice({ label: 'You pay', list: [0.25, 0.5, 0.75, 1].map(function (s) { return { v: s, t: s * 100 + '% of his wages' }; }), get: function () { return o.share; }, set: function (x) { o.share = x; } }) : [
          UI.dial({ label: 'Fee', get: function () { return o.fee; }, set: function (x) { o.fee = x; }, step: O.step, show: UI.money, after: note }),
          UI.choice({ label: 'Paid', list: PAY, get: function () { return o.pay; }, set: function (x) { o.pay = x; note(); } }),
          UI.choice({ label: 'If you sell him later', list: [0, 10, 20, 30].map(function (x) { return { v: x, t: x ? 'They get ' + x + '%' : 'All yours', say: 'A share for them can bring the fee down.' }; }), get: function () { return o.on; }, set: function (x) { o.on = x; } })]), loan ? null : el('p.room')];
    }, [b('Send the offer', function () {
      var no = M.tooDear(w, offer()); if (no) { UI.toast(no); return; }
      if (loan && Y.wages(w, you()) + p.wage * o.share > W.mine(w).bill) { UI.toast('His wages would put you over your budget.'); return; }
      var r = M.bid(w, p, offer()); N.done(w, 'deal', r.i); UI.close(); UI.toast(r.st === 'sent' ? 'Offer sent. ' + W.name(w, own) + ' will answer in a day or two.' : r.say); O.fresh();
    }, true), O.back('Not now')]);
    if (!loan) { box.after = note; note(); }
  };

  /* What you can do about a deal in progress. */
  O.dealButtons = function (d, p) {
    var w = O.w, who = W.name(w, d.sell), drop = function () { d.st = 'off'; N.done(w, 'deal', d.i); O.fresh(); };
    if (d.st === 'sent') return [el('span.note', 'Waiting to hear from ' + who + '.'), b('Withdraw the offer', drop)];
    if (d.st === 'counter' && d.loan) return [b('Pay ' + d.share * 100 + '% of his wages', function () { var r = M.bid(w, p, { loan: 1, share: d.share }); N.done(w, 'deal', d.i); UI.toast(r.st === 'sent' ? 'They will answer in a day or two.' : r.say); O.fresh(); }, true), b('Walk away', drop)];
    if (d.st === 'counter') return [b('Offer ' + UI.money(d.want), function () { var r = M.tooDear(w, { fee: d.want }); if (r) { O.bid(p, false); UI.toast(r + ' Paying in parts may help.'); return; } r = M.bid(w, p, { fee: d.want, on: 0 }); N.done(w, 'deal', d.i); UI.toast(r.st === 'sent' ? 'They will answer in a day or two.' : r.say); O.fresh(); }, true), b('Change the offer', function () { O.bid(p, false); }), b('Walk away', drop)];
    if (d.st === 'yes' && d.loan) return [b('Bring him in', function () { if (W.squad(w, you()).length >= M.MAX) { UI.toast('Your squad is full.'); return; } if (Y.wages(w, you()) + p.wage * d.share > W.mine(w).bill) { UI.toast('His wages would put you over your budget.'); return; } M.lend(w, p, you(), d.share, 0); d.st = 'done'; N.done(w, 'deal', d.i); UI.toast(p.l + ' joins you until the end of June.'); O.fresh(); }, true), b('Walk away', drop)];
    if (d.st === 'yes') return [b('Talk terms with him', function () { if (M.full(w)) { UI.toast(M.full(w)); return; } O.terms(p, d); }, true), b('Walk away', drop)];
    return [];
  };
  O.dealActs = function (d, p) { return el('div.actions', O.dealButtons(d, p), b('Open his page', function () { O.player(p.id); })); };

  /* ---------- Letting a man go ---------- */

  O.sell = function (p) {
    var w = O.w;
    O.sheet('Sell or lend ' + p.l, function () {
      var open = C.window(w), rest = w.day - (p.rang || -99) < 14, cost = M.payoff(w, p);
      return [el('p', 'He is worth about ' + UI.money(W.value(w, p)) + ' and earns ' + UI.money(p.wage) + ' a week until ' + W.expiry(p.until) + '.'),
        el('div.options', UI.choice({ label: 'Is he for sale?', list: [{ v: 0, t: 'No', say: 'Clubs can still ask.' }, { v: 1, t: 'Yes', say: 'Offers come more often, and a bit lower.' }, { v: 2, t: 'On loan', say: 'Somewhere he will play, until June.' }], get: function () { return p.list; }, set: function (v) { p.list = v; if (v === 1 && p.role < 2 && !p.want) p.sulk = Math.max(-40, p.sulk - 6); O.fresh(); } })),
        el('div.bigopts', el('button.bigopt', { disabled: !open || rest, onclick: function () { var n = M.hawk(w, p, p.list === 2); UI.toast(n ? 'There is some interest. You will hear tomorrow.' : 'Nobody is interested at the moment.'); O.fresh(); } }, el('strong', 'Ring round the clubs'), el('span', !open ? 'The window opens in ' + UI.count(C.opens(w), 'day') + '.' : rest ? 'You did that lately. Give it a while.' : 'Ask who would take him now. Most will offer less than he is worth.')),
          el('button.bigopt', { onclick: function () { if (W.squad(w, you()).length <= M.MIN) { UI.toast('You cannot drop below ' + M.MIN + ' players.'); return; } UI.ask({ title: 'End ' + p.l + '\u2019s contract?', text: 'He leaves today, and you pay him ' + UI.money(cost) + '.', options: [{ t: 'Keep him', v: 0, back: true }, { t: 'Let him go', v: 1, primary: true }] }, function (y) { if (y) { M.release(w, p); UI.close(); O.fresh(); } }); } }, el('strong', 'Let him go for nothing'), el('span', 'Costs ' + UI.money(cost) + ', half of what is left on his contract.')))];
    }, [O.back()]);
  };

  /* ---------- Transfers ---------- */

  /* What there is in Transfers. The academy is a page of its own that is found
     here. On a phone these stand at the top (office.js), else under the heading. */
  O.trade = function () {
    var TABS = [{ v: 'find', t: UI.both('Find players', 'Find') }, { v: 'short', t: 'Shortlist' }, { v: 'deals', t: 'Deals' }, { v: 'scouts', t: 'Scouts' }, { v: 'academy', t: 'Academy' }];
    var w = O.w, on = w.deals.filter(function (d) { return LIVE[d.st]; }).length, count = { deals: on, short: w.you.stars.length, academy: O.newBoys(w) };
    var bar = UI.tabs(TABS.map(function (t) { return { v: t.v, t: t.t, n: count[t.v] || '' }; }), O.at === 'academy' ? 'academy' : (O.see.market || {}).tab || 'find', function (v) { if (v === 'academy') O.go('academy'); else O.go('market', { tab: v }); }, 'Transfers');
    bar.classList.add('trade'); return bar;
  };
  O.page('market', 'Transfers', function (w, see) {
    var tab = see.tab || 'find', open = C.window(w), left = C.shuts(w), spare = you() >= 0 ? W.mine(w).bill - Y.wages(w, you()) : 0, lent = you() >= 0 && O.lent(w, W.mine(w).fees);
    return el('div', el('div.head', el('h1', 'Transfers'), el('p' + (open ? '.lampy' : '.dim'), open ? left ? 'The window is open for ' + UI.count(left, 'more day') + '.' : 'Deadline day. The window shuts tonight.' : UI.both('The window opens in ' + UI.count(C.opens(w), 'day') + '. You can still sign men without a club.', 'Window opens in ' + UI.count(C.opens(w), 'day')))),
      you() >= 0 ? el('div.tospend', el('p', el('b', UI.money(Y.purse(w))), UI.both(' for fees, ', ' fees, '), el('b' + (spare < 0 ? '.bad' : ''), UI.money(spare)), UI.both(' a week for wages', ' a week wages')), el('button.small', { onclick: O.moveMoney, 'data-key': 'movemoney' }, UI.both('Move money', 'Move'))) : null,
      lent ? el('p.dim.lent', UI.both(lent.full, lent.held ? lent.full : lent.brief)) : null,
      UI.narrow() ? null : O.trade(), { find: find, short: short, deals: deals, scouts: scouts }[tab](w, see));
  });

  function list(w, key, rows, none) {
    var cols = ['name', 'pos', 'age', 'r', 'hope', 'club', 'value', 'wage', 'until'].map(function (k) { return O.COL[k]; });
    // on a phone there is no room for these as columns, so they go under his name
    cols[0] = Object.assign({}, O.COL.name, { c: function (p) { return [O.COL.name.c(p), el('small.brief.under', O.COL.pos.c(p) + ', ' + W.age(w, p) + (p.wage ? '. ' + UI.money(p.wage) + ' a week' : ''))]; } });
    cols.push({ k: 'come', t: UI.both('Would come?', 'Come?'), say: 'Would he come?', num: true, v: function (p) { return M.interest(w, p, you()).e; }, c: function (p) { var q = M.interest(w, p, you()); return el('span.' + (!q.ok ? 'low' : q.e > 0.5 ? 'good' : 'mid'), !q.ok ? 'No' : q.e > 0.5 ? 'Gladly' : q.e > 0 ? 'Yes' : 'Perhaps'); } });
    return UI.table({ key: key, cols: cols, rows: rows, sort: 'r', open: function (p) { O.player(p.id); }, limit: 50, none: none });
  }
  function find(w, see) {
    var me = W.mine(w), q = Object.assign({ pos: '', at: '', age: 0, can: true, n: '' }, see.q), rows, set = function (k, v) { q[k] = v; O.set('q', q); }, box;
    rows = Object.values(w.players).filter(function (p) {
      if (p.kid || W.owner(p) === you() || (q.pos && p.pos !== q.pos && p.alt !== q.pos)) return false;
      if (q.age && W.age(w, p) > q.age) return false;
      if (q.at === 'list' ? !p.list : q.at === 'away' ? p.club < 32 : q.at && !M.inRegion(w, p, q.at)) return false;
      if (q.n && (p.f + ' ' + p.l).toLowerCase().indexOf(q.n.toLowerCase()) < 0) return false;
      return !q.can || (M.interest(w, p, you()).ok && (p.club < 0 || W.value(w, p) * (p.list ? 0.7 : 0.9) <= Math.max(Y.purse(w), 60000)));
    });
    box = el('input', { type: 'search', placeholder: 'Name', value: q.n, 'aria-label': 'Search by name', 'data-key': 'search', oninput: function () { q.n = box.value; see.q = q; clearTimeout(box.t); box.t = setTimeout(function () { var at = box.selectionStart; O.set('q', q); var n = O.node.querySelector('[data-key="search"]'); if (n) { n.focus(); n.setSelectionRange(at, at); } }, 220); } });
    var where = UI.select([{ v: '', t: 'Anywhere' }, { v: 'list', t: 'For sale or loan' }, { v: 'free', t: 'Without a club' }, { v: 'L0', t: 'First Division' }, { v: 'L1', t: 'Second Division' }, C.divs(w).length > 2 ? { v: 'L2', t: 'Third Division' } : null, { v: 'away', t: 'Abroad' }].filter(Boolean), q.at, function (v) { set('at', v); }, 'Where'),
      age = UI.select([{ v: 0, t: 'Any age' }, { v: 21, t: '21 or under' }, { v: 25, t: '25 or under' }, { v: 29, t: '29 or under' }], q.age, function (v) { set('age', v); }, 'Age'),
      tick = el('label.tick', el('input', { type: 'checkbox', checked: q.can, 'data-key': 'can', onchange: function (e) { set('can', e.target.checked); } }), 'Only men you could get'), slim = UI.narrow(), more = (q.n ? 1 : 0) + (q.age ? 1 : 0) + (q.can ? 0 : 1);
    return el('div', slim ? el('div.filters', UI.pick(O.POS.map(function (p) { return { v: p.v, t: p.v ? p.t : 'All positions' }; }), q.pos, function (v) { set('pos', v); }, 'Position'), where, el('button.more' + (see.more ? '.on' : ''), { 'aria-expanded': String(!!see.more), 'data-key': 'more', onclick: function () { O.set('more', !see.more); } }, 'More' + (more ? ' (' + more + ')' : '')))
        : el('div.filters', UI.tabs(O.POS, q.pos, function (v) { set('pos', v); }, 'Position')),
      slim ? see.more ? el('div.filters', age, box, tick) : null : el('div.filters', box, where, age, tick),
      list(w, 'find', rows, 'Nobody fits. Try fewer filters, or send a scout somewhere new.'));
  }
  function short(w) {
    w.you.stars = w.you.stars.filter(function (i) { return w.players[i]; });
    return list(w, 'short', w.you.stars.map(function (i) { return w.players[i]; }), 'Nobody yet. Open a player\u2019s page and press \u201cShortlist him\u201d to keep him here.');
  }

  var STATE = { sent: 'Waiting for an answer', counter: 'They want more', yes: 'Agreed. Talk to him next', 'in': 'They want an answer', no: 'Off', off: 'Lapsed', done: 'Done' };
  var LIVE = { sent: 1, counter: 1, yes: 1, 'in': 1 };
  function deals(w) {
    var l = w.deals.slice().reverse().filter(function (d) { return w.players[d.p]; }), open = l.filter(function (d) { return LIVE[d.st]; }), old = l.filter(function (d) { return !LIVE[d.st]; }).slice(0, 8), moves = (w.moves || []).slice().reverse(), my = moves.filter(function (m) { return m.f === you() || m.t === you(); });
    function row(d) {
      var p = w.players[d.p], mine = d.sell === you(), m = w.news.filter(function (q) { return q.act && q.act.k === 'bid' && q.act.id === d.i; })[0];
      return el('article.deal' + (LIVE[d.st] ? '' : '.old'), el('div', el('strong', O.man(p)), el('span.dim', mine ? [' wanted by ', O.team(d.buy)] : [' from ', O.team(d.sell)]), el('div', d.loan ? 'Loan. ' + (mine ? 'They pay ' : d.st === 'counter' ? 'They ask you to pay ' : 'You pay ') + d.share * 100 + '% of his wages' : UI.money(d.fee) + (d.now < 1 ? ', in parts' : ''), el('i.flag' + (d.st === 'yes' || d.st === 'in' ? '.lampy' : ''), STATE[d.st]))), el('div.actions', d.st === 'in' && m ? b('Answer', function () { O.read(m.i); }, true) : mine ? null : O.dealButtons(d, p)));
    }
    return el('div.cols.lean', el('div', el('h2.gap', 'In progress'), open.length ? open.map(row) : el('p.dim', 'Nothing at the moment.'), old.length ? [el('h2.gap', 'Lately'), old.map(row)] : null, el('h2.gap', 'Your business this year'), my.length ? movesTable(w, my) : el('p.dim', 'Nobody in, nobody out.')), el('div', el('h2.gap', 'Everybody\u2019s business'), movesTable(w, moves.slice(0, 40))));
  }
  function movesTable(w, l) {
    return UI.table({ key: 'moves' + l.length, cols: [{ k: 'd', t: 'When', off: true, v: function (m) { return m.d; }, c: function (m) { return W.when(m.d).slice(4); }, cls: 'dim' }, { k: 'n', t: 'Who', off: true, v: function (m) { return m.n; }, c: function (m) { return [w.players[m.p] ? O.man(w.players[m.p], m.n) : m.n, el('small.dim', ' ' + m.pos + ', ' + m.a)]; } }, { k: 'm', t: 'Move', off: true, v: function (m) { return m.t; }, c: function (m) { return el('span.move', m.f >= 0 ? O.team(m.f, true) : el('span.dim', 'Free'), ' \u2192 ', O.team(m.t, true)); } }, { k: 'v', t: 'Fee', off: true, num: true, v: function (m) { return m.v; }, c: function (m) { return m.l ? 'Loan' : m.v ? UI.money(m.v) : 'Free'; } }], rows: l, limit: 40, none: 'No moves yet.' });
  }

  function scouts(w) {
    var s = w.you.scouts, pool = M.agency(w);
    return el('div', el('p.dim', 'Each scout watches one part of the world and tells you about anybody who would suit you. The longer he watches, the more exact the numbers get. To have one man watched closely, open his page and press \u201cScout him\u201d.'),
      el('div.cards', s.map(function (q, i) {
        var on = q.on && w.players[q.on], away = q.trip;
        return el('section.card', el('header', el('strong', q.n), UI.stars(q.sk)), away ? el('p.watching', 'Looking for boys in ' + FL.Youth.land(away.at).t + ' until ' + W.when(FL.Youth.home(w, q)) + '. ', el('button.link', { onclick: function () { O.go('academy'); } }, 'See the academy')) : on ? el('p.watching', 'Watching ', O.man(on), '. Full report about ' + W.when(M.report(w, q)) + '. ', el('button.link', { onclick: function () { M.unwatch(q); O.fresh(); } }, 'Call him back')) : null, el('p.dim', UI.money(q.wage) + ' a week' + (!on && !away && q.weeks ? '. Watching for ' + UI.count(q.weeks, 'week') + '.' : '.')),
          el('div.options', UI.choice({ label: 'Where', list: [{ v: '', t: 'Resting' }].concat(M.regions(w)), get: function () { return q.at; }, set: function (v) { q.at = v; q.weeks = 0; O.keep(); } }), UI.choice({ label: 'Looking for', list: O.POS.map(function (x) { return { v: x.v, t: x.v ? x.t : 'Anybody' }; }), get: function () { return q.pos; }, set: function (v) { q.pos = v; O.keep(); } }), UI.choice({ label: 'Age', list: M.AGES, get: function () { return q.age; }, set: function (v) { q.age = v; O.keep(); } })),
          el('div.actions', el('button.small', { onclick: function () { UI.ask({ title: 'Let ' + q.n + ' go?', text: away ? 'His search for boys ends today.' : '', options: [{ t: 'Keep him', v: 0, back: true }, { t: 'Let him go', v: 1, primary: true }] }, function (y) { if (y) { s.splice(i, 1); O.fresh(); } }); } }, 'Let him go')));
      })), !s.length ? el('p.dim', 'You have no scouts.') : null,
      el('h2.gap', 'Scouts looking for work'), el('p.dim', 'You can keep ' + M.SCOUTS + '. New names every four weeks.'),
      el('div.cards', pool.map(function (q) { return el('section.card', el('header', el('strong', q.n), UI.stars(q.sk)), el('p.dim', UI.money(q.wage) + ' a week.'), el('div.actions', el('button.small', { disabled: s.length >= M.SCOUTS, onclick: function () { var e = M.hire(w, q); if (e) UI.toast(e); O.fresh(); } }, 'Take him on'))); })));
  }
})(typeof window !== 'undefined' ? window : globalThis);
