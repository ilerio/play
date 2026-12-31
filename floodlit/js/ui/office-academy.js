/* The academy: a card for every boy, the youth scouts and the boys they have
   found, when the next intake comes and how likely a star is, how you look for
   them, and what became of those you kept. */
(function (root) {
  'use strict';
  var FL = root.FL, UI = FL.UI, el = UI.el, W = FL.World, C = FL.Calendar, P = FL.People, M = FL.Market, V = FL.Youth, O = FL.Office;
  var LOW = 30, HIGH = 100;

  /* The middle of what he could reach, on the scale of a club's level. */
  function mid(p) { var q = M.promise(O.w, p, true); return (q[0] + q[1]) / 2; }
  function best(l) { return l.slice().sort(function (a, b) { return (b.gem || 0) - (a.gem || 0) || mid(b) - mid(a); }); }
  /* What the coaches make of him, from what you can see yourself. */
  function verdict(w, p) { return words(w, mid(p), p.gem); }
  function words(w, v, gem) {
    var d = v - W.mine(w).rep;
    return gem || d > 14 ? ['Could be a star', 'star'] : d > 6 ? ['Could be one of your best', 'good'] : d > 1 ? ['A first-team player one day', 'good'] : d > -5 ? ['Has a chance', 'mid'] : ['Unlikely to make it', 'dim'];
  }
  function born(w, p) { return p.came > 0 && !p.met && w.day - p.came < 28; }      // new here
  /* The number on the menu: boys who have just come, and boys waiting for your answer. */
  O.newBoys = function (w) { return w.you.club < 0 ? 0 : W.kids(w, w.you.club).filter(function (p) { return born(w, p); }).length + V.finds(w).length; };
  function soon(w) { var s = W.sday(w); return (s < C.INTAKE ? C.INTAKE : C.INTAKE + W.YEAR) - s; }
  /* The club as it will stand on the day of the next intake, if nothing changes. */
  function ahead(w, q) { var y = P.YOUTH[q.yth || 0], z = Object.assign({}, q); z.yput = Math.min(52 * P.YOUTH[2].find, (q.yput || 0) + y.find * Math.floor(soon(w) / 7)); return z; }
  function odds(w, q) { return '1 in ' + Math.max(2, Math.round(1 / P.findChance(ahead(w, q)))); }

  /* Give a boy his first contract. */
  O.signBoy = function (p) {
    var w = O.w, no = M.full(w); if (no) { UI.toast(no); return; }
    P.turnPro(w, p); UI.toast(p.l + ' turns professional.'); O.fresh();
  };

  /* Send a boy away. It cannot be taken back, so ask. */
  O.letGo = function (p, then) {
    var w = O.w, v = verdict(w, p);
    UI.ask({
      title: 'Let ' + W.full(p) + ' go?', text: 'He leaves the academy today and is free to join any club. You can\u2019t bring him back to the academy.' + (v[1] === 'star' || v[1] === 'good' ? ' Your coaches say: ' + v[0].toLowerCase() + '.' : ''),
      options: [{ t: 'Keep him', v: 0, back: true }, { t: 'Let him go', v: 1, primary: true }]
    }, function (yes) { if (!yes) return; P.drop(w, p); UI.toast(p.l + ' has left the academy.'); if (then) then(); O.fresh(); });
  };

  /* Where he is now, solid, and where he could end up, striped. */
  function reach(now, q) {
    var at = function (v) { return Math.max(0, Math.min(100, (v - LOW) / (HIGH - LOW) * 100)); }, b = el('div.reach', { 'aria-hidden': 'true' }, el('i.now'), el('i.could'));
    b.firstChild.style.width = at(now) + '%'; b.lastChild.style.left = at(q[0]) + '%'; b.lastChild.style.width = Math.max(2, at(q[1]) - at(q[0])) + '%';
    return b;
  }
  function face(w, p, n) { return FL.face(p.look, W.club(w, w.you.club)[p.pos === 'GK' ? 'keeper' : 'kit'], n); }

  function card(w, p) {
    var v = verdict(w, p), up = Math.round((p.r - (p.r0 || p.r)) * 10) / 10, last = P.lastSummer(w, p);
    return el('section.card.boy' + (v[1] === 'star' ? '.gem' : ''),
      el('div.boyhead', face(w, p, 64), el('div', el('strong', O.man(p), O.flag(p), born(w, p) ? el('i.flag', 'New') : null), el('span.dim', FL.POS_NAME[p.pos] + ', ' + W.age(w, p)), el('b.verdict.' + v[1], v[0]))),
      el('div.boynums', el('div', el('span', 'Now'), O.rating(p)), el('div', el('span', 'Could reach'), el('b', O.hope(p))), el('div', el('span', 'This season'), el('b.' + (up > 0.05 ? 'good' : 'dim'), up > 0.05 ? '+' + up.toFixed(1) : '\u2013'))),
      reach(FL.shown(p.r, p.pos), M.promise(w, p)),
      el('p.' + (last ? 'warn' : P.ready(w, p) ? 'good' : 'dim'), last ? 'Leaves on 1 July unless you give him a contract.' : P.ready(w, p) ? 'Good enough for the first-team squad now.' : 'Not ready for the first team yet.'),
      el('div.actions', el('button.small' + (last || P.ready(w, p) ? '.primary' : ''), { onclick: function () { O.signBoy(p); }, 'data-key': 'sign' + p.id }, 'Give him a contract', el('small', UI.money(P.firstWage(w, p)) + ' a week')), el('button.small', { onclick: function () { O.player(p.id); }, 'data-key': 'see' + p.id }, 'His page'),
        el('button.small', { onclick: function () { O.letGo(p); }, 'data-key': 'go' + p.id }, 'Let him go')));
  }

  /* ---------- Youth scouts ---------- */

  /* A boy a scout has found: sign him, turn him down, or wait and see. */
  function found(w, f) {
    var p = f.p, now = V.now(w, f), could = V.could(w, f), v = words(w, V.mid(w, f), p.gem && f.k >= 100), sure = f.k >= 100;
    return el('section.card.boy.found' + (v[1] === 'star' ? '.gem' : ''),
      el('div.boyhead', FL.face(p.look, { shirt: '#5b6780' }, 64), el('div', el('strong', W.full(p), f.weeks < V.EVERY ? el('i.flag', 'New') : null), el('span.dim', FL.POS_NAME[p.pos] + ', ' + W.age(w, p) + ', from ' + V.land(f.from).t), el('b.verdict.' + v[1], v[0]))),
      el('div.boynums', el('div', el('span', 'Now'), el('b.' + O.tone(FL.level((now[0] + now[1]) / 2, p.pos)), O.span(now))), el('div', el('span', 'Could reach'), el('b', O.span(could))), el('div', el('span', 'Watched for'), el('b.dim', f.weeks ? UI.count(f.weeks, 'week') : '\u2013'))),
      reach((now[0] + now[1]) / 2, could),
      el('p.dim', (sure ? 'Your scout knows all he can find out. ' : 'Wait, and the numbers get closer. ') + 'Another club may take him, and he decides by ' + W.when(V.until(w, f)) + '.'),
      el('div.actions', el('button.small' + (v[1] === 'star' || v[1] === 'good' ? '.primary' : ''), { onclick: function () { var no = V.sign(w, f); if (no) UI.toast(no); O.fresh(); }, 'data-key': 'take' + p.id }, 'Sign him', el('small', UI.money(V.fee(w, f)))), el('button.small', { onclick: function () { V.refuse(w, f); O.fresh(); }, 'data-key': 'refuse' + p.id }, 'Turn him down')));
  }

  function out(w) {
    var l = V.away(w), room = l.length < V.AWAY && w.you.scouts.length > l.length;
    return O.panel('Youth scouts', l.length ? l.map(function (s) {
      var t = s.trip, next = V.letter(w, s);
      return el('div.trip', el('div', el('strong', s.n, ' ', UI.stars(s.sk)), el('span.dim', 'In ' + V.land(t.at).t + ' until ' + W.when(V.home(w, s)) + '. ' + (next ? 'Next report ' + W.when(next) + '.' : 'No more reports before then.'))),
        el('button.small', { onclick: function () { UI.ask({ title: 'Call ' + s.n + ' home?', text: 'He comes back today. The money for the trip is spent.', options: [{ t: 'Leave him there', v: 0, back: true }, { t: 'Call him home', v: 1, primary: true }] }, function (y) { if (y) { V.recall(s); O.fresh(); } }); }, 'data-key': 'home' + s.n }, 'Call him home'), UI.bar(t.weeks / t.of * 100, 'mid'));
    }) : el('p.dim', w.you.scouts.length ? 'Send a scout to another country. He tells you every four weeks who he has found.' : 'You have no scouts. Take one on, and he can look for boys in other countries.'),
      w.you.scouts.length ? room ? el('button.small' + (l.length ? '' : '.primary'), { onclick: O.sendOut, 'data-key': 'sendout' }, l.length ? 'Send another' : 'Send a scout') : null : el('button.small.primary', { onclick: agency, 'data-key': 'sendout' }, 'Find a scout'), 'scouting');
  }
  function agency() { while (UI.stack.length > 1) UI.close(); O.go('market', { tab: 'scouts' }); }

  /* Who goes, for how long, and where. Pressing a country sends him. */
  O.sendOut = function () {
    var w = O.w, free = w.you.scouts.filter(function (s) { return !s.trip; }).sort(function (a, b) { return (a.on ? 1 : 0) - (b.on ? 1 : 0) || b.sk - a.sk; }), o = { s: free[0], m: V.TRIPS[1].v }, box;
    if (!free.length) return;
    function job(s) { var on = s.on && w.players[s.on], at = M.REGIONS.filter(function (x) { return x.v === s.at; })[0]; return on ? 'He would stop watching ' + on.l + '.' : at ? 'He stops scouting ' + ({ L0: 'the First Division', L1: 'the Second Division', free: 'the free agents' }[at.v] || at.t) + ' until he is back.' : 'He has nothing else to do.'; }
    box = O.sheet('Send a youth scout', function () {
      return [el('div.options', free.length > 1 ? UI.choice({ label: 'Who', list: free.map(function (s, i) { return { v: i, t: s.n, icon: function () { return UI.stars(s.sk); } }; }), get: function () { return free.indexOf(o.s); }, set: function (i) { o.s = free[i]; box.paint(); } }) : O.fact('Who', [o.s.n, ' ', UI.stars(o.s.sk)]),
        UI.choice({ label: 'For', list: V.TRIPS, get: function () { return o.m; }, set: function (v) { o.m = v; box.paint(); } })),
        el('p.dim', job(o.s) + ' You hear from him ' + UI.count(Math.floor(o.m / V.EVERY), 'time') + '.'),
        el('div.bigopts.lands', V.LANDS.map(function (x) {
          var v = V.cost(w, x, o.m), no = V.poor(w, v);
          return el('button.bigopt', { disabled: no, 'data-key': 'land-' + x.v, onclick: function () { var e = V.send(w, o.s, x, o.m); if (e) { UI.toast(e); return; } UI.close(); O.fresh(); } }, el('strong', x.t), el('em', UI.money(v)), el('span', x.say), el('span.odds', no ? 'Too dear' : 'A star: 1 in ' + Math.round(1 / V.odds(o.s, x, o.m))));
        }))];
    }, [O.back('Not now')], '.sendout');
  };

  /* What became of the boys you gave a contract. */
  function grads(w) {
    var l = (w.you.grads || []).slice().reverse(); if (!l.length) return null;
    return [el('h2.gap', 'Came through your academy'), UI.table({ key: 'grads', cols: [
      { k: 'n', t: 'Name', off: true, v: function (g) { return g.n; }, c: function (g) { var p = w.players[g.id]; return p ? O.man(p, g.n) : el('span', g.n); } }, { k: 'pos', t: 'Pos', off: true, v: function (g) { return g.pos; } },
      { k: 'r', t: 'Rating', num: true, off: true, v: function (g) { return g.s; }, c: function (g) { var p = w.players[g.id]; return p ? O.rating(p) : '\u2013'; } },
      { k: 'at', t: 'Now', off: true, v: function (g) { return g.s; }, c: function (g) { var p = w.players[g.id]; return !p ? 'Finished' : p.club < 0 ? 'No club' : O.team(p.club, true); } },
      { k: 'v', t: 'Sold for', num: true, off: true, v: function (g) { return g.v; }, c: function (g) { return g.v ? UI.money(g.v) : '\u2013'; } }], rows: l })];
  }

  O.page('academy', 'Academy', function (w) {
    var c = w.you.club, q = W.mine(w), kids = best(W.kids(w, c)), finds = V.finds(w).slice().sort(function (a, b) { return V.mid(w, b) - V.mid(w, a); }), g = P.chances(w, c), tile = function (t, v, say) { return el('div.tile', el('span', t), el('b', v), say ? el('small', say) : null); };
    return el('div', el('div.head', el('h1', 'Academy')), UI.narrow() ? null : O.trade(),
      el('div.tiles', tile('Next boys', UI.count(soon(w), 'day')), tile('A star among them', odds(w, q)), tile('Academy level', q.fac.yo + ' of 10')),
      out(w), finds.length ? [el('h2.gap', 'Found by your scouts'), el('div.cards.boys', finds.map(function (f) { return found(w, f); }))] : null,
      el('h2.gap', kids.length ? 'Your boys' : 'No boys at the moment'), kids.length ? el('div.cards.boys', kids.map(function (p) { return card(w, p); })) : el('p.dim', 'They arrive every March and stay until they turn 19.'),
      el('div.split.even.gap', O.panel('Find better boys', [
        el('div.options', UI.choice({ label: 'Search', list: P.YOUTH.map(function (x) { return { v: x.v, t: x.t, say: x.cost ? x.say + ' ' + UI.money(P.youthCost(w, q, x.v)) + ' a week.' : x.say }; }), get: function () { return q.yth || 0; }, set: function (v) { q.yth = v; O.fresh(); } }), UI.choice({ label: 'Mostly', list: P.LOOK, get: function () { return q.ylook || ''; }, set: function (v) { q.ylook = v; O.keep(); } })),
        O.facts([['Its name', el('span.' + UI.tone((q.yname || 0) * 100, 45, 20), P.fame(q))], ['Games your under-22s get', ['Hardly any', 'A few', 'Plenty'][g < 0.25 ? 0 : g < 0.7 ? 1 : 2]]]),
        el('p.dim', 'Play your youngsters and good boys want to come. That costs nothing. The search counts for as long as you have been paying for it.')]), O.works(w, q, 'yo')),
      grads(w));
  });

  /* The best of them on the front page. */
  O.youth = function (w) {
    if (w.you.club < 0) return null;
    var p = best(W.kids(w, w.you.club))[0], v = p && verdict(w, p), n = V.finds(w).length, open = function () { O.go('academy'); };
    return O.panel('Academy', [n ? el('button.waiting', { onclick: open, 'data-key': 'waiting' }, UI.count(n, 'boy') + ' found by your scouts ' + (n > 1 ? 'are' : 'is') + ' waiting for an answer.') : null, el('button.prospect', { onclick: open, 'data-key': 'prospect' }, p ? [face(w, p, 48), el('span', el('strong', W.full(p)), el('small', FL.POS_NAME[p.pos] + ', ' + W.age(w, p) + '. Could reach ' + O.span(M.promise(w, p)) + '.'), el('b.verdict.' + v[1], v[0]))] : el('span', el('small', 'No boys at the moment. The next ones come in ' + UI.count(soon(w), 'day') + '.')))], el('button.small', { onclick: open, 'data-key': 'toacademy' }, 'See all'), 'soon');
  };
})(typeof window !== 'undefined' ? window : globalThis);
