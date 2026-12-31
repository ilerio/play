/* Transfers, loans, contracts and scouting: what clubs ask, what players
   want, how computer clubs trade, and how much your scouts can tell you. */
(function (root) {
  'use strict';
  var FL = root.FL = root.FL || {};
  var M = FL.Market = {}, W = FL.World, C = FL.Calendar, clamp = FL.clamp;

  M.KEEP = { GK: 2, CB: 4, FB: 4, CM: 5, WM: 4, ST: 3 };
  M.FIRST = { GK: 1, CB: 2, FB: 2, CM: 3, WM: 2, ST: 2 };
  M.MIN = 16; M.MAX = 28;

  function book(w, c, k, v) { FL.Money.book(w, c, k, v); }
  /* The men of one position at a club, best first. */
  M.line = function (w, c, pos) { return W.squad(w, c).filter(function (p) { return p.pos === pos; }).sort(function (a, b) { return b.r - a.r || a.id - b.id; }); };

  /* ---------- What a club wants for a man ---------- */

  M.ask = function (w, p, buyer) {
    var own = W.owner(p), c = w.clubs[own], v = W.value(w, p), men, k, f;
    if (!c) return 0;
    men = M.line(w, own, p.pos); k = men.indexOf(p); if (k < 0) k = 3;
    f = k === 0 ? 1.34 : k < M.FIRST[p.pos] ? 1.2 : k < M.KEEP[p.pos] - 1 ? 1 : 0.88;
    if (men.length < M.KEEP[p.pos]) f *= 1.15;
    if (p.list === 1) f *= 0.8; if (p.want) f *= 0.88;
    if (W.derby(own, buyer)) f *= 1.25;
    if (c.cash < 0) f *= 0.85;
    if (C.shuts(w) >= 0 && C.shuts(w) <= 1 && !p.list) f *= 1.15;
    return W.round(v * f);
  };

  /* ---------- What a player thinks of a move ---------- */

  /* The place in the side his ability would get him: an index into ROLES. */
  M.roleFor = function (w, p, club) {
    var men = M.line(w, club, p.pos).filter(function (q) { return q !== p; }), k = 0;
    men.forEach(function (q) { if (q.r > p.r) k++; });
    if (W.age(w, p) <= 20 && p.r < w.clubs[club].rep - 6) return 4;
    return k === 0 && p.r > w.clubs[club].rep - 1 ? 0 : k < M.FIRST[p.pos] ? 1 : k < M.FIRST[p.pos] + 1 ? 2 : 3;
  };

  /* Would he come? { ok, e: how keen, t: why } */
  M.interest = function (w, p, club, loan) {
    var own = W.owner(p), from = own >= 0 ? w.clubs[own] : null, to = w.clubs[club], big = to.rep - p.r, q = p.per, e;
    if (loan) return p.play < 0.5 || p.role === 4 ? { ok: true, e: 0.5, t: 'He would welcome the games.' } : { ok: false, e: -1, t: 'He is playing where he is.' };
    if (big < -8.5 - (20 - q.amb) * 0.28 - (from ? 0 : 3 + clamp((w.day - p.came) / 40, 0, 4))) return { ok: false, e: -2, t: 'He is aiming higher than ' + W.name(w, club) + '.' };
    e = (from ? (to.rep - from.rep) * 0.055 : 0.7) + big * 0.03 + (p.want ? 0.6 : 0) + (p.list ? 0.35 : 0) - (from ? (q.loy - 10) * 0.035 : 0);
    if (from) e += from.id === w.you.club ? (56 - p.mor) * 0.012 : (0.42 - p.play) * 0.7;
    if (from && p.home === from.id && from.id === w.you.club) e -= 0.2;      // it is where he grew up
    if (from && W.derby(from.id, club)) e -= 0.35;
    if (e < -0.42) return { ok: false, e: e, t: from && from.rep > to.rep + 3 ? 'He sees it as a step down.' : 'He is settled where he is.' };
    return { ok: true, e: e, t: e > 0.5 ? 'He would jump at it.' : e > 0 ? 'He likes the idea.' : 'He would need persuading.' };
  };

  /* The least he would sign for, and what he opens with. */
  M.wants = function (w, p, club, role) {
    var to = w.clubs[club], age = W.age(w, p), stay = W.owner(p) === club, q = p.per, best = M.roleFor(w, p, club), base, k, min, e = stay ? 0 : M.interest(w, p, club).e;
    if (role === undefined) role = best;
    base = W.pay(w, p.r + Math.max(0, p.pot - p.r) * clamp((25 - age) / 8, 0, 1) * 0.3) * (age < 21 ? 0.82 : age > 32 ? 0.9 : 1);
    k = 1 + clamp((p.r - to.rep) * 0.018, -0.07, 0.3) + (q.amb - 10) * 0.009 - (stay ? (q.loy - 10) * 0.009 + (p.mor - 60) * 0.003 : clamp(e, -0.4, 0.8) * 0.1);
    if (p.club < 0) k *= 1 - 0.3 * clamp((w.day - p.came - 20) / 90, 0, 1);      // months without a club bring a man down to earth
    if (stay && p.home === club) k *= 0.88;      // one of their own asks for less
    k *= 1 + Math.max(0, role - best) * 0.07 - Math.max(0, best - role) * 0.035;
    min = base * k;
    if (p.club >= 0 && !p.kid && p.wage > min && !p.want && p.list !== 1) min = Math.min(p.wage, min * 1.35);
    return { wage: W.round(min), open: W.round(min * (1.1 + q.amb * 0.007)), years: age < 24 ? 4 : age < 29 ? 3 : age < 32 ? 2 : 1, bonus: W.round(min * 52 * (p.club < 0 ? 0.16 : 0.07)), role: best };
  };

  /* Put terms to him. t: { wage, years, role, bonus, rel }. Returns
     { ok, gap, say }: gap is how far off you are, in plain steps. */
  M.judge = function (w, p, club, t) {
    var q = M.wants(w, p, club, t.role), s = Math.log(t.wage / q.wage), age = W.age(w, p);
    s += clamp((t.bonus || 0) / (q.wage * 52) - 0.07, -0.07, 0.3) * 0.4;
    s -= Math.abs(t.years - q.years) * (t.years < q.years && age > 28 ? 0.05 : 0.018);
    if (t.rel) s += clamp(1.6 - t.rel / Math.max(1, W.value(w, p)), -0.02, 0.6) * 0.07;
    if (s >= -0.006) return { ok: true, gap: 0, say: s > 0.12 ? 'He cannot sign fast enough.' : 'He is happy with that.' };
    return { ok: false, gap: s > -0.06 ? 1 : s > -0.18 ? 2 : 3, say: s > -0.06 ? 'Close. A little more would do it.' : s > -0.18 ? 'He expected better.' : 'He is insulted by the offer.' };
  };

  /* ---------- Moving a man ---------- */

  M.log = function (w, p, from, to, fee, loan) {
    w.moves = w.moves || []; w.moves.push({ d: w.day, p: p.id, n: W.full(p), pos: p.pos, r: Math.round(p.r), a: W.age(w, p), f: from, t: to, v: fee, l: loan ? 1 : 0 });
    if (w.moves.length > 140) w.moves.splice(0, w.moves.length - 140);
    var c = Math.max(0, fee);
    if (!loan && c && c > ((w.rec.fee || {}).v || 0)) w.rec.fee = { v: c, t: W.full(p) + ', ' + W.name(w, from) + ' to ' + W.name(w, to), s: W.season(w) };
  };

  /* fee: { v, now: share paid at once, yrs, on: sell-on % }, terms as in judge */
  M.move = function (w, p, to, fee, terms) {
    var from = p.club, own = W.owner(p), rest, i, cut, v = fee ? fee.v : 0, r;
    if (own >= 0 && v) {
      var now = fee.now === undefined || !fee.yrs ? 1 : fee.now, first = Math.round(v * now);
      book(w, to, 'fees', -first); book(w, own, 'sales', first);
      rest = v - first;
      for (i = 1; rest > 0 && i <= fee.yrs; i++) w.owed.push({ d: w.day + i * W.YEAR, f: to, t: own, v: Math.round(rest / fee.yrs), n: p.l });
      if (p.sell && w.clubs[p.sell.to] && p.sell.to !== own) { cut = Math.round(v * p.sell.pct / 100); book(w, own, 'fees', -cut); book(w, p.sell.to, 'sales', cut); if (p.sell.to === w.you.club && cut > 0) FL.News.put(w, { k: 'money', h: 'Sell-on money for ' + p.l, t: W.name(w, own) + ' have sold ' + W.full(p) + '. Your share is ' + M.cash(cut) + '.', p: p.id }); }
      p.sell = fee.on ? { to: own, pct: fee.on } : null; p.paid = v;
      w.clubs[to].fees = Math.max(0, w.clubs[to].fees - first); w.clubs[own].fees += Math.round(first * (own === w.you.club ? 0.8 : 0.7));
    } else { p.sell = null; p.paid = 0; }
    p.club = to; p.loan = null; p.list = 0; p.want = ''; p.vow = null; p.sulk = 0; p.lift = 0; delete p.broke; p.came = w.day; p.play = 0.45; p.mor = clamp(p.mor + 12, 55, 84); p.talk = -99; delete p.kid;
    if (own === w.you.club) (w.you.grads || []).forEach(function (g) { if (g.id === p.id && g.c === own) g.v = v; });
    M.contract(w, p, terms); if (terms.bonus) book(w, to, 'wages', -terms.bonus);
    W.moved(); r = p.num; p.num = 0; W.number(w, p); if (!p.num) p.num = r;
    clean(w, from, p.id); if (own !== from) clean(w, own, p.id);
    M.log(w, p, own, to, v, false);
  };
  M.contract = function (w, p, t) { p.wage = t.wage; p.until = W.season(w) + t.years - 1; p.role = t.role === undefined ? 2 : t.role; p.rel = t.rel || 0; };
  M.cash = function (v) { return FL.UI ? FL.UI.money(v) : '\u00a3' + Math.round(v); };

  /* Nobody keeps a place in the side, the armband or a set piece after leaving. */
  function clean(w, c, id) {
    var q = w.clubs[c], k; if (!q) return;
    q.xi = q.xi.map(function (x) { return x === id ? 0 : x; }); q.bench = q.bench.filter(function (x) { return x !== id; }); if (q.cap === id) q.cap = 0;
    for (k in q.take) if (q.take[k] === id) q.take[k] = 0;
    w.deals = w.deals.filter(function (d) { return d.p !== id || d.st === 'done'; });
  }
  M.clean = clean;

  M.lend = function (w, p, to, share, fee) {
    var from = p.club;
    p.loan = { from: from, share: share, until: (W.season(w) + 1) * W.YEAR - 1 }; p.club = to; p.role = 2; p.list = 0; p.play = 0.5; p.came = w.day;
    if (fee) { book(w, to, 'fees', -fee); book(w, from, 'sales', fee); }
    W.moved(); clean(w, from, p.id); p.num = 0; W.number(w, p);
    M.log(w, p, from, to, fee || 0, true);
  };
  M.homecoming = function (w) {
    var out = [], all = [];
    for (var id in w.players) { var p = w.players[id]; if (p.loan) { all.push(p); if (p.loan.from === w.you.club || p.club === w.you.club) out.push(p); var was = p.club; p.club = p.loan.from; p.loan = null; p.num = 0; p.role = p.role === 2 && W.age(w, p) < 22 ? 4 : 3; clean(w, was, p.id); } }
    W.moved(); all.forEach(function (p) { W.number(w, p); });
    return out;
  };

  M.release = function (w, p) {
    var c = p.club, cost = M.payoff(w, p);
    if (cost) book(w, c, 'wages', -cost);
    p.club = -1; p.wage = 0; p.list = 0; p.want = ''; p.vow = null; p.rel = 0; p.sell = null; p.sulk = 0; p.lift = 0; p.role = 3; p.came = w.day; clean(w, c, p.id); W.moved();
  };
  M.payoff = function (w, p) { return W.round(p.wage * 52 * Math.max(0.05, W.left(w, p)) * 0.5); };

  /* ---------- Your bids ---------- */

  M.deal = function (w, id) { for (var i = 0; i < w.deals.length; i++) if (w.deals[i].i === id) return w.deals[i]; return null; };
  M.live = function (w, p) { for (var i = 0; i < w.deals.length; i++) if (w.deals[i].p === p.id && ['sent', 'counter', 'yes', 'in'].indexOf(w.deals[i].st) >= 0) return w.deals[i]; return null; };

  /* Is there room for another man? Those you have out on loan count, because
     they are coming back. Returns why not, or ''. */
  M.full = function (w) {
    var you = w.you.club, men = W.squad(w, you);
    if (men.length >= M.MAX) return 'Your squad is full: ' + M.MAX + ' at most.';
    return men.filter(function (p) { return !p.loan; }).length + W.away(w, you).length >= M.MAX ? 'Your squad is full: ' + M.MAX + ' at most, counting men out on loan.' : '';
  };

  /* Can you bid at all? Returns why not, or ''. */
  M.barred = function (w, p) {
    var you = w.you.club;
    if (you < 0) return 'You need a club first.';
    if (p.club === you) return p.loan ? 'He is here on loan.' : 'He is already yours.';
    if (W.owner(p) === you) return 'He is yours, out on loan.';
    if (!C.window(w) && p.club >= 0) return 'The window is shut.';
    if (M.full(w)) return M.full(w);
    if (p.loan) return 'He is out on loan.';
    if (p.club >= 0 && w.day - p.came < 90 && p.paid) return 'He has only just moved.';
    return '';
  };

  /* Would the board let you? '' or why not. */
  M.tooDear = function (w, o) { var v = o.loan ? 0 : o.fee * (o.now === undefined ? 1 : o.now), have = FL.Money.purse(w); return v <= have ? '' : 'You ' + (have ? 'only have ' + M.cash(have) : 'have nothing') + ' to spend on fees.' + (have < W.mine(w).fees ? ' The bank will not lend the club more.' : ''); };
  /* The same for a contract: t as in judge. */
  M.tooMuch = function (w, p, t) {
    var q = W.mine(w), mine = W.owner(p) === q.id, paid = M.paid(w, q.id) - (mine ? p.wage : 0);
    if (paid + t.wage > q.bill && !(mine && t.wage <= p.wage)) return 'That is over your wage budget. You have ' + M.cash(Math.max(0, q.bill - paid)) + ' a week for him.';
    if (t.bonus && t.bonus > FL.Money.can(w, q.id)) return 'The club cannot find that much for a signing bonus.';
    return '';
  };

  /* o: { fee, now, yrs, on, loan, share } */
  M.bid = function (w, p, o) {
    var r = W.rng(w), d = M.live(w, p);
    if (!d) { d = { i: w.nn++, p: p.id, buy: w.you.club, sell: W.owner(p), n: 0, day: w.day }; w.deals.push(d); }
    Object.assign(d, { fee: o.fee || 0, now: o.now === undefined ? 1 : o.now, yrs: o.yrs || 0, on: o.on || 0, loan: o.loan ? 1 : 0, share: o.share === undefined ? 1 : o.share, st: 'sent', due: C.shuts(w) <= 1 ? w.day : w.day + r.int(1, 2) });
    d.n++;
    if (d.due === w.day) M.answer(w, d);
    return d;
  };

  /* What the selling club says. */
  M.answer = function (w, d) {
    var p = w.players[d.p], r = W.rng(w), who = W.name(w, d.sell), ask, got, men, k, c = w.clubs[d.sell];
    if (!p || W.owner(p) !== d.sell) { d.st = 'no'; d.say = 'He has gone elsewhere.'; return d; }
    d.due = w.day + 6;
    if (d.loan) {
      men = M.line(w, d.sell, p.pos); k = men.indexOf(p);
      if (k < M.FIRST[p.pos] && p.list !== 2) { d.st = 'no'; d.say = who + ' need him themselves.'; return d; }
      if (men.length <= M.FIRST[p.pos] + 1 && p.list !== 2) { d.st = 'no'; d.say = who + ' cannot spare him.'; return d; }
      var least = p.list === 2 ? 0.25 : W.age(w, p) < 22 ? 0.5 : 0.75;
      if (d.share >= least) { d.st = 'yes'; d.say = who + ' agree to the loan.'; } else { d.st = 'counter'; d.share = least; d.say = who + ' want you to pay ' + least * 100 + '% of his wages.'; }
      return d;
    }
    ask = M.ask(w, p, d.buy); got = d.fee * (d.now + (1 - d.now) * (1 - 0.06 * d.yrs)) + W.value(w, p) * d.on / 100 * (W.age(w, p) < 24 ? 0.7 : 0.3);
    if (p.rel && d.fee >= p.rel && d.now === 1) { d.st = 'yes'; d.say = 'You have met his release clause. ' + who + ' have no choice.'; return d; }
    if (got >= ask * 0.985) { d.st = 'yes'; d.say = who + ' accept. You can talk to him.'; return d; }
    if (d.n >= 4 || got < ask * 0.55) { d.st = 'no'; d.say = got < ask * 0.55 ? who + ' will not discuss a figure like that.' : who + ' are tired of haggling.'; return d; }
    d.st = 'counter'; d.want = W.round(Math.min(p.rel || 1e12, Math.max(ask, ask * (1.12 - 0.035 * d.n) + r.range(-0.01, 0.03) * ask) - (got - d.fee * (d.now + (1 - d.now) * (1 - 0.06 * d.yrs)))));
    d.say = who + ' want ' + M.cash(d.want) + (c.cash < 0 ? '. They need the money.' : '.');
    return d;
  };

  /* Personal terms once the clubs agree, or with a free agent. Returns
     judge()'s answer; on a yes he signs there and then. */
  M.talk = function (w, p, t, d) {
    var you = w.you.club, full = W.owner(p) !== you && M.full(w), q = full ? { ok: false, full: true, say: full } : M.judge(w, p, you, t);
    if (full) return q;
    if (q.ok) {
      if (W.owner(p) === you) { var had = p.role; M.contract(w, p, t); p.until = W.season(w) + t.years; if (t.bonus) book(w, you, 'wages', -t.bonus); p.lift = Math.min(20, p.lift + 6 + Math.max(0, had - t.role) * 3); if (p.want && p.mor > 24) p.want = ''; }
      else { M.move(w, p, you, d ? { v: d.fee, now: d.now, yrs: d.yrs, on: d.on } : null, t); }
      return q;
    }
    p.cold = (p.cold || 0) + (q.gap === 3 ? 2 : 1);
    if (p.cold >= 5) { q.gone = 1; q.say = 'He walks out. That is the end of it for now.'; p.cold = 0; p.off = w.day + 45; if (d) d.st = 'no', d.say = 'He would not agree terms.'; }
    return q;
  };

  /* ---------- Bids for your men ---------- */

  /* The most they would go to. */
  function ceiling(w, d, p) { var c = w.clubs[d.buy]; return Math.min(c.fees * 1.05, W.value(w, p) * (1.02 + W.fixed(w, d.i, 'max') * 0.5)); }

  M.reply = function (w, d, what, price) {
    var p = w.players[d.p], you = w.you.club, buyer = W.name(w, d.buy), r = W.rng(w), top;
    if (!p || d.st !== 'in') return { t: 'The offer has lapsed.' };
    if (what === 'no') {
      d.st = 'no';
      if (p.vow && p.vow.k === 'leave' && d.fee >= W.value(w, p) * 0.85) { FL.People.breakVow(w, p); return { bad: 1, t: 'You turned down a fair offer after promising he could go. ' + p.l + ' is furious.' }; }
      if (!d.loan && w.clubs[d.buy].rep > w.clubs[you].rep + 2 && p.per.amb >= 11 && r.chance(0.25 + p.per.amb * 0.025)) { p.sulk = Math.max(-40, p.sulk - 10); return { bad: 1, t: p.l + ' had his heart set on ' + buyer + '. He is not happy.' }; }
      return { t: buyer + ' accept your answer.' };
    }
    if (what === 'more') {
      top = ceiling(w, d, p);
      if (price <= top) d.fee = W.round(price);
      else if (price <= top * 1.35 && !d.last) { d.last = 1; d.fee = Math.max(d.fee, W.round(top)); d.due = w.day + 2; return { t: buyer + ' come back with ' + M.cash(d.fee) + '. That is their last word.' }; }
      else { d.st = 'no'; return { t: buyer + ' walk away.' }; }
    }
    if (W.squad(w, you).length <= M.MIN) return { t: 'You cannot let anybody go with only ' + M.MIN + ' men.' };
    if (d.loan) { d.st = 'done'; M.lend(w, p, d.buy, d.share, d.fee); return { gone: 1, t: p.l + ' joins ' + buyer + ' for the rest of the season.' }; }
    if (!M.interest(w, p, d.buy).ok && !p.list) { d.st = 'no'; return { t: p.l + ' turns them down. He wants to stay.' }; }
    var t = M.wants(w, p, d.buy); d.st = 'done';
    M.move(w, p, d.buy, { v: d.fee, now: d.now, yrs: d.yrs, on: 0 }, { wage: t.open, years: t.years, role: t.role });
    return { gone: 1, t: p.l + ' joins ' + buyer + ' for ' + M.cash(d.fee) + '.' };
  };

  /* ---------- Computer clubs ---------- */

  M.paid = function (w, c) { return FL.Money.wages(w, c); };

  /* Who is for sale, and who could do with a season elsewhere. */
  M.sort = function (w, c) {
    var k = w.clubs[c], broke = k.cash < 0;
    for (var pos in M.KEEP) M.line(w, c, pos).forEach(function (p, i) {
      if (p.loan) return;
      var age = W.age(w, p);
      p.list = i >= M.KEEP[pos] || (p.r < k.rep - 9 && age > 23) || (broke && i >= M.FIRST[pos] && p.wage > W.pay(w, k.rep - 2)) ? 1 : age <= 21 && i >= M.FIRST[pos] && p.play < 0.35 ? 2 : 0;
      p.role = i === 0 && p.r > k.rep ? 0 : i < M.FIRST[pos] ? 1 : i < M.FIRST[pos] + 1 ? 2 : age <= 20 ? 4 : 3;
    });
    // paying more than they can afford: whoever costs most for what he gives
    var over = M.paid(w, c) - k.bill * 1.04;
    if (over > 0) W.squad(w, c).filter(function (p) { return !p.loan && p.list !== 1; }).sort(function (a, b) { return b.wage / W.pay(w, b.r) * Math.sqrt(b.wage) - a.wage / W.pay(w, a.r) * Math.sqrt(a.wage) || a.id - b.id; }).slice(0, 5).forEach(function (p) { if (over > 0) { p.list = 1; over -= p.wage * 0.7; } });
  };

  /* One club looks for one man. */
  M.shop = function (w, r, cid, hurry) {
    var c = w.clubs[cid], pos, best = null, gap = 1.2 + (hurry ? -1 : 0), bpos = '', short = false, room, floor, list = [], id, p, i, own, you = w.you.club, n, size = W.squad(w, cid).length;
    if (size >= 26) return null;
    for (pos in M.KEEP) {
      var men = M.line(w, cid, pos), f = M.FIRST[pos], sum = 0; n = men.length;
      for (i = 0; i < f; i++) sum += men[i] ? men[i].r - (W.age(w, men[i]) > 32 ? 1.5 : 0) : c.rep - 14;
      var g = c.rep + 1.2 - sum / f + Math.max(0, M.KEEP[pos] - n) * 5 + r.range(-1.5, 3);
      if (g > gap) { gap = g; bpos = pos; short = n < M.KEEP[pos]; floor = short ? c.rep - 11 : men[f - 1].r + 0.8; }
    }
    if (!bpos) return null;
    room = c.bill * (short ? 1.12 : 1.02) - M.paid(w, cid);
    for (id in w.players) {
      p = w.players[id];
      if (p.pos !== bpos || p.r < floor || p.r > c.rep + 9 || p.kid || p.loan || p.club === cid || (p.club >= 0 && w.day - p.came < 120 && !p.list)) continue;
      if (p.club >= 0 && size > 22 && p.r < c.rep - 5) continue;
      var v = p.club < 0 ? 0 : W.value(w, p) * (p.list === 1 ? 0.8 : 1.1);
      if (v > c.fees) continue;
      var age = W.age(w, p); if (age > 32 && !short) continue;
      list.push({ p: p, s: p.r + Math.max(0, p.pot - p.r) * clamp((25 - age) / 8, 0, 1) * 0.35 - Math.max(0, age - 28) * 0.7 - v / (c.fees + 1) * 2.4 + (p.list ? 1.2 : 0) + (p.club < 0 ? 1 : 0) + (p.want ? 2 : 0) + r.range(0, 3) });
    }
    list.sort(function (a, b) { return b.s - a.s; });
    for (i = 0; i < Math.min(7, list.length); i++) {
      p = list[i].p; own = p.club;
      var t = M.wants(w, p, cid); if (t.wage * 1.05 > room || !M.interest(w, p, cid).ok) continue;
      if (own === you && own >= 0) { if (M.live(w, p) || w.day - (p.asked || -99) < 24) continue; return M.approach(w, r, cid, p); }
      var fee = own < 0 ? 0 : M.ask(w, p, cid);
      if (fee > c.fees) continue;
      if (own >= 0 && (W.squad(w, own).length <= 19 || M.line(w, own, p.pos).length <= M.FIRST[p.pos])) continue;
      var parts = fee > c.cash * 0.6;
      M.move(w, p, cid, { v: fee, now: parts ? 0.4 : 1, yrs: parts ? 2 : 0, on: r.chance(0.12) && W.age(w, p) < 23 ? 15 : 0 }, { wage: W.round(t.wage * r.range(1, 1.08)), years: t.years, role: t.role, rel: r.chance(0.18) ? W.round(W.value(w, p) * r.range(1.6, 2.8)) : 0 });
      return { p: p, from: own, to: cid, fee: fee };
    }
    return null;
  };

  /* Ring round for one of your men. Clubs that could use him may bid, most of
     them low. Returns how many are interested. */
  M.hawk = function (w, p, loan) {
    var r = W.rng(w), you = w.you.club, v = W.value(w, p), l = [], n = 0;
    p.rang = w.day;
    w.clubs.forEach(function (c) {
      if (c.id === you || W.squad(w, c.id).length >= 26) return;
      var men = M.line(w, c.id, p.pos), last = men[Math.min(men.length, M.FIRST[p.pos]) - 1], t = M.wants(w, p, c.id);
      if (loan ? p.r < c.rep - 7 || (last && last.r > p.r + 2) || c.rep > w.clubs[you].rep + 3 : p.r < c.rep - 5 || (last && last.r > p.r + 1.5) || c.fees < v * 0.6) return;
      if (M.paid(w, c.id) + (loan ? p.wage * 0.5 : t.wage) > c.bill * 1.06 || !M.interest(w, p, c.id, loan).ok) return;
      l.push(c.id);
    });
    r.shuffle(l).slice(0, 3).forEach(function (c) { if (!r.chance(0.8)) return; var b = M.approach(w, r, c, p, loan).bid; if (!loan && !b.clause) b.fee = W.round(Math.min(w.clubs[c].fees, v * r.range(0.62, 1))); n++; });
    return n;
  };

  /* They come knocking for one of yours. */
  M.approach = function (w, r, cid, p, loan) {
    var c = w.clubs[cid], v = W.value(w, p), fee = loan ? 0 : W.round(Math.min(c.fees, v * r.range(p.list ? 0.72 : 0.84, p.list ? 0.98 : 1.12))), d;
    if (!loan && p.rel && c.fees >= p.rel && p.rel < v * 1.35) fee = p.rel;
    p.asked = w.day;
    d = { i: w.nn++, p: p.id, buy: cid, sell: w.you.club, st: 'in', fee: fee, now: r.chance(0.3) ? 0.5 : 1, yrs: 0, on: 0, loan: loan ? 1 : 0, share: loan ? r.pick([0.5, 0.75, 1]) : 1, n: 1, day: w.day, due: w.day + (C.shuts(w) < 4 ? Math.max(0, C.shuts(w)) : 4) };
    if (d.now < 1) d.yrs = 1;
    if (!loan && p.rel && fee >= p.rel) { d.clause = 1; d.now = 1; d.yrs = 0; }
    w.deals.push(d); w.rung = w.rung || []; w.rung.push(d.i);
    return { bid: d, p: p };
  };

  /* A young man goes somewhere he will play. */
  M.loanShop = function (w, r, cid) {
    var c = w.clubs[cid], you = w.you.club, room = c.bill * 1.06 - M.paid(w, cid), list = [], id, p;
    if (W.squad(w, cid).length >= 25) return null;
    for (id in w.players) {
      p = w.players[id];
      if (p.list !== 2 || p.loan || p.kid || p.club === cid || p.club < 0) continue;
      if (p.r < c.rep - 6 || w.clubs[p.club].rep < c.rep || p.wage * 0.5 > room) continue;
      var men = M.line(w, cid, p.pos); if (men.length > M.KEEP[p.pos] || (men[M.FIRST[p.pos] - 1] && men[M.FIRST[p.pos] - 1].r > p.r + 2)) continue;
      list.push(p);
    }
    if (!list.length) return null;
    p = r.pick(list);
    if (p.club === you) { if (M.live(w, p) || w.day - (p.asked || -99) < 20) return null; return M.approach(w, r, cid, p, true); }
    if (W.squad(w, p.club).length <= 19) return null;
    var from = p.club; M.lend(w, p, cid, r.pick([0.5, 0.75, 1]), 0);
    return { p: p, from: from, to: cid, loan: 1 };
  };

  /* A day of business. Returns { moves, bids } worth reporting. */
  M.trade = function (w) {
    var r = W.rng(w), out = { moves: [], bids: [] }, left = C.shuts(w), i, q, k = left === 0 ? 0.7 : left < 4 ? 0.34 : 0.15, order;
    // men you have put up for sale draw the odd enquiry by themselves
    if (left >= 0 && w.you.club >= 0) W.squad(w, w.you.club).slice().forEach(function (p) { if (p.list && !p.loan && !M.live(w, p) && w.day - (p.rang || -99) > 6 && r.chance(0.05)) M.hawk(w, p, p.list === 2); });
    if (left < 0) {
      // out of the window only free agents move, and only to fill gaps
      if (w.day % 7 === 2) w.clubs.forEach(function (c) { if (c.id !== w.you.club) M.fill(w, r, c.id, false); });
      return out;
    }
    order = r.shuffle(w.clubs.map(function (c) { return c.id; }));
    for (i = 0; i < order.length; i++) {
      if (order[i] === w.you.club) continue;
      if (r.chance(k)) { q = M.shop(w, r, order[i], left < 4); if (q) (q.bid ? out.bids : out.moves).push(q); }
      if (w.clubs[order[i]].div >= 0 && r.chance(k * 0.3)) { q = M.loanShop(w, r, order[i]); if (q) (q.bid ? out.bids : out.moves).push(q); }
    }
    return out;
  };

  /* Somebody to fill a gap: the best free agent who suits, or a man from
     lower down that nobody had heard of. */
  M.stopgap = function (w, r, cid, pos) {
    var c = w.clubs[cid], top = M.paid(w, cid) < c.bill * 0.97 ? 6 : -2, free = W.free(w).filter(function (q) { return q.pos === pos && q.r > c.rep - 15 && q.r < c.rep + top; }).sort(function (a, b) { return b.r - a.r || a.id - b.id; }), p = free[0];
    if (p) M.move(w, p, cid, null, { wage: W.round(W.pay(w, p.r) * 0.95), years: W.age(w, p) > 30 ? 1 : 2, role: 3 });
    else { p = W.person(w, r, { pos: pos, level: c.rep - 7 + r.gauss() * 2, age: r.int(20, 29), nation: W.nation(r, cid), club: cid }); W.terms(w, r, p); p.until = W.season(w) + 1; p.role = 3; W.number(w, p); }
    return p;
  };

  /* No club starts a month without a proper squad. */
  M.fill = function (w, r, cid, full) {
    var c = w.clubs[cid], pos, n, p, guard = 0;
    for (pos in M.KEEP) {
      n = M.line(w, cid, pos).length;
      while (n < (full ? M.KEEP[pos] - (pos === 'GK' || pos === 'ST' ? 0 : 1) : M.FIRST[pos]) && guard++ < 14) {
        var kids = W.kids(w, cid).filter(function (q) { return q.pos === pos && q.r > c.rep - 16; }).sort(function (a, b) { return b.r - a.r; });
        if (kids[0]) { FL.People.turnPro(w, kids[0]); n++; continue; }
        M.stopgap(w, r, cid, pos); n++;
      }
    }
    var men = W.squad(w, cid).slice(); guard = 0;
    while (men.length > 27 && guard++ < 12) {
      men.sort(function (a, b) { return (a.r + (W.age(w, a) < 22 ? 6 : 0)) - (b.r + (W.age(w, b) < 22 ? 6 : 0)); });
      p = null; for (n = 0; n < men.length; n++) if (!men[n].loan && M.line(w, cid, men[n].pos).length > M.KEEP[men[n].pos]) { p = men[n]; break; }
      if (!p) break;
      M.release(w, p); men = W.squad(w, cid).slice();
    }
  };

  /* Computer clubs look after their contracts, a few a week. */
  M.renew = function (w) {
    var r = W.rng(w), s = W.season(w), d = W.sday(w), id, p, c, i, t;
    for (id in w.players) {
      p = w.players[id];
      if (p.club < 0 || p.kid || p.loan || p.club === w.you.club || p.until > s + 1) continue;
      if (!r.chance(p.until > s ? (p.play > 0.55 ? 0.018 : 0.004) : d > 130 ? 0.12 : 0.05)) continue;
      c = w.clubs[p.club]; i = M.line(w, p.club, p.pos).indexOf(p);
      if (i >= M.KEEP[p.pos] || p.r < c.rep - 9 || W.age(w, p) > (p.pos === 'GK' ? 37 : 34)) continue;
      t = M.wants(w, p, p.club);
      if (M.paid(w, p.club) - p.wage + t.wage > c.bill * (i < M.FIRST[p.pos] ? 1.1 : 1)) continue;
      if (p.want && r.chance(0.7)) continue;
      p.wage = W.round(t.wage * r.range(1, 1.09)); p.until = s + t.years; p.want = '';
    }
  };

  /* 1 July: contracts that ran out. Returns the men you lost. */
  M.expire = function (w) {
    var s = W.season(w), id, p, out = [];
    for (id in w.players) { p = w.players[id]; if (p.club >= 0 && !p.kid && p.until < s) { if (p.club === w.you.club) out.push(p); var c = p.club; p.club = -1; p.wage = 0; p.list = 0; p.want = ''; p.vow = null; p.rel = 0; p.sell = null; p.role = 3; p.came = w.day; clean(w, c, p.id); } }
    W.moved();
    // the pool of free agents does not grow for ever
    var pool = W.free(w).slice().sort(function (a, b) { return b.r - W.age(w, b) * 0.4 - (a.r - W.age(w, a) * 0.4) || a.id - b.id; });
    pool.slice(110).forEach(function (q) { delete w.players[q.id]; }); W.moved();
    return out;
  };

  /* ---------- Scouting ---------- */

  M.REGIONS = [{ v: 'L0', t: 'First Division' }, { v: 'L1', t: 'Second Division' }, { v: 'L2', t: 'Third Division' }, { v: 'free', t: 'Free agents' }].concat(['Castravia', 'Tavaro', 'Lirien', 'Ostrel', 'Drennow', 'Haldmark'].map(function (n) { return { v: n, t: n }; }));
  /* The same without a division this world does not have yet. */
  M.regions = function (w) { return M.REGIONS.filter(function (x) { return x.v !== 'L2' || C.divs(w).length > 2; }); };
  M.AGES = [{ v: 0, t: 'Any age' }, { v: 21, t: '21 or under' }, { v: 25, t: '25 or under' }];

  M.inRegion = function (w, p, at) { if (p.kid) return false; if (at === 'free') return p.club < 0; if (p.club < 0) return false; var d = w.clubs[p.club].div; return /^L\d$/.test(at) ? 'L' + d === at : d < 0 && FL.CLUBS[p.club].nation === at; };

  /* How well you know a man, 0 to 100. Your own you know. */
  M.know = function (w, p) {
    var you = w.you.club;
    if (you >= 0 && W.owner(p) === you) return 100;
    var c = p.club >= 0 ? w.clubs[p.club] : null, k = !c ? 24 : c.div < 0 ? 10 : you >= 0 && c.div === w.clubs[you].div ? 40 : 28;
    return Math.min(100, k + (p.r > 74 ? 14 : 0) + (w.you.know[p.id] || 0));
  };
  /* [low, high] for an attribute as far as you can tell. The truth is always
     inside, and not always in the middle. */
  M.range = function (w, p, k, v) {
    var q = M.know(w, p), wide = (100 - q) * 0.27, u = W.fixed(w, p.id, k); v = v === undefined ? p.a[k] : v;
    return q >= 100 ? [Math.round(v), Math.round(v)] : [Math.max(1, Math.round(v - wide * u)), Math.min(99, Math.round(v + wide * (1 - u)))];
  };
  /* His rating as far as you know it. level: on the scale of a club's level. */
  M.rated = function (w, p, level) { return M.range(w, p, 'all', level ? p.r : FL.shown(p.r, p.pos)); };
  /* What he could become: rougher still, and only once you have watched him. */
  M.promise = function (w, p, level) {
    var k = M.know(w, p), own = k >= 100, age = W.age(w, p), wide, u = W.fixed(w, p.id, 'pot'), pot = level ? p.pot : FL.shown(p.pot, p.pos);
    if (age > 27) return M.rated(w, p, level);
    if (!own && k < 55) return null;
    wide = own ? 4 + Math.max(0, 22 - age) * 1.4 : 7 + (100 - k) * 0.14 + Math.max(0, 22 - age) * 1.2;
    // never lower than what you already believe he is
    return [Math.max(M.rated(w, p, level)[0], Math.round(pot - wide * u)), Math.min(level ? 98 : 99, Math.round(pot + wide * (1 - u)))];
  };
  M.note = function (w, id, n) { w.you.know[id] = Math.min(100, Math.round((w.you.know[id] || 0) + n)); };

  /* Three scouts looking for work this month. The same three all month. */
  M.agency = function (w) {
    var m = Math.floor(w.day / 28), r = new FL.Rng(w.seed + '/scouts/' + m), out = [], i, n, sk;
    for (i = 0; i < 3; i++) { n = FL.makeName(r, 'Merrow'); sk = clamp(Math.round(r.range(0.6, 5.4)), 1, 5); out.push({ n: n.first + ' ' + n.last, sk: sk, wage: 300 + sk * 250 + Math.round(r.range(-2, 2)) * 50 }); }
    return out.filter(function (s) { return !w.you.scouts.some(function (q) { return q.n === s.n; }); });
  };
  M.SCOUTS = 4;
  M.hire = function (w, s) { if (w.you.scouts.length >= M.SCOUTS) return 'You can keep ' + M.SCOUTS + ' scouts at most.'; w.you.scouts.push({ n: s.n, sk: s.sk, wage: s.wage, at: 'L1', pos: '', age: 0, weeks: 0 }); return ''; };

  /* ---------- Watching one man ---------- */

  M.FULL = 97;          // know this much and there is nothing left to find out
  M.LOOK = function (s) { return 12 + s.sk * 5; };      // what a week of watching is worth
  M.watcher = function (w, p) { return w.you.scouts.filter(function (s) { return s.on === p.id; })[0] || null; };
  /* Weeks until this scout could tell you all there is to know about him. */
  M.weeks = function (w, s, p) { return Math.max(1, Math.ceil((M.FULL - M.know(w, p)) / M.LOOK(s))); };
  /* The day the last report is due. */
  M.report = function (w, s) { var p = w.players[s.on]; return p ? s.next + (M.weeks(w, s, p) - 1) * 7 : 0; };
  M.watch = function (w, s, p) { s.on = p.id; s.next = w.day + 7; };
  M.unwatch = function (s) { delete s.on; delete s.next; };

  /* Every morning: whoever has had another week of it says what he saw.
     Returns [{ s: scout, p, done }], or { s, gone } if there is nobody to watch. */
  M.looks = function (w) {
    var out = [];
    w.you.scouts.forEach(function (s) {
      if (!s.on) return;
      var p = w.players[s.on], done;
      if (!p) { M.unwatch(s); out.push({ s: s, gone: true }); return; }
      if (W.owner(p) === w.you.club) { M.unwatch(s); return; }
      if (w.day < s.next) return;
      M.note(w, p.id, M.LOOK(s)); done = M.know(w, p) >= M.FULL;
      if (done) M.unwatch(s); else s.next = w.day + 7;
      out.push({ s: s, p: p, done: done });
    });
    return out;
  };

  /* What he saw, in a few words. */
  M.verdict = function (w, p) {
    var need = FL.NEEDS[p.pos], keys = FL.ATTRS.filter(function (k) { return k !== 'keeping' || p.pos === 'GK'; }), you = w.you.club, r = M.rated(w, p), h = M.promise(w, p), t, n;
    var span = function (q) { return q[0] === q[1] ? String(q[0]) : q[0] + ' to ' + q[1]; }, say = function (k) { return k === 'keeping' ? 'goalkeeping' : k; };
    var seen = function (k) { var q = M.range(w, p, k); return (q[0] + q[1]) / 2; };
    keys.sort(function (a, b) { return seen(b) - seen(a); });
    t = 'Rating ' + span(r) + (h && W.age(w, p) <= 27 ? ', and he could reach ' + span(h) : '') + '. Best at ' + say(keys[0]) + ' and ' + say(keys[1]) + '. ';
    n = keys.filter(function (k) { return need[k]; }).pop(); if (n && n !== keys[0] && n !== keys[1]) t += 'Weakest at ' + say(n) + ' for a ' + FL.POS_NAME[p.pos].toLowerCase() + '. ';
    if (you >= 0) { n = M.line(w, you, p.pos).filter(function (q) { return FL.shown(q.r, q.pos) > (r[0] + r[1]) / 2; }).length; t += n === 0 ? 'He would be the best you have there. ' : n < 3 ? 'He would be your ' + ['second', 'third'][n - 1] + ' best there. ' : 'You have better already. '; }
    return t;
  };

  /* A week's scouting. Returns finds: [{ s: scout, p }] */
  M.scout = function (w) {
    var r = W.rng(w), out = [], id, you = w.you.club;
    if (you < 0) return out;
    // things you knew go slowly out of date
    if (w.day % 28 === 0) for (id in w.you.know) { if (!w.players[id]) delete w.you.know[id]; else w.you.know[id] = Math.max(0, w.you.know[id] - 3); }
    var me = w.clubs[you];
    w.you.scouts.forEach(function (s) {
      if (!s.at || s.on || s.trip) return;      // resting, or away watching one man or looking for boys
      var list = [], best = null, bs = -1e9, i, p, v;
      for (id in w.players) { p = w.players[id]; if (p.club !== you && M.inRegion(w, p, s.at) && (!s.pos || p.pos === s.pos) && (!s.age || W.age(w, p) <= s.age) && p.r > me.rep - 16) list.push(p); }
      if (!list.length) return;
      for (i = 0; i < 5 + s.sk * 2; i++) {
        p = r.pick(list); M.note(w, p.id, r.range(9, 15) + s.sk * 2);
        // tells you about somebody who would improve you and might come
        v = p.r + Math.max(0, p.pot - p.r) * (W.age(w, p) < 23 ? 0.6 : 0.1) - me.rep - W.value(w, p) / (me.fees + 2e5) * 3 - Math.max(0, W.age(w, p) - 29) * 1.6 + (M.interest(w, p, you).ok ? 0 : -14);
        if (M.know(w, p) > 58 && v > bs && w.day - ((w.you.told || {})[p.id] || -999) > 200) { bs = v; best = p; }
      }
      s.weeks = (s.weeks || 0) + 1;
      if (best && bs > -5 && r.chance(0.5)) { w.you.told = w.you.told || {}; w.you.told[best.id] = w.day; out.push({ s: s, p: best }); }
    });
    return out;
  };
})(typeof window !== 'undefined' ? window : globalThis);
