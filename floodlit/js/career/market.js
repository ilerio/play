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

  /* plain: as on any other day, whatever hour of deadline day it is. */
  M.ask = function (w, p, buyer, plain) {
    var own = W.owner(p), c = w.clubs[own], v = W.value(w, p), men, k, f;
    if (!c) return 0;
    men = M.line(w, own, p.pos); k = men.indexOf(p); if (k < 0) k = 3;
    f = k === 0 ? 1.34 : k < M.FIRST[p.pos] ? 1.2 : k < M.KEEP[p.pos] - 1 ? 1 : 0.88;
    if (men.length < M.KEEP[p.pos]) f *= 1.15;
    if (p.list === 1) f *= 0.8; if (p.want) f *= 0.88;
    if (W.derby(own, buyer)) f *= 1.25;
    if (c.cash < 0) f *= 0.85;
    // so late in a window he could not be replaced, and the last day goes by the hour
    if (w.late) f *= plain ? 1 : FL.Deadline.rate(w, p, buyer);
    else if (C.shuts(w) >= 0 && C.shuts(w) <= 1 && !p.list) f *= 1.15;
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
    return { ok: true, e: e, t: e > 0.5 ? 'He would jump at it.' : e > 0 ? 'He likes the idea.' : 'He would come for the right wage.' };
  };

  /* The least he would sign for, and what he asks for. */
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
    return { wage: W.round(min), open: W.round(min * (1.1 + q.amb * 0.007)), years: age < 24 ? 4 : age < 29 ? 3 : age < 32 ? 2 : 1, role: best };
  };

  /* ---------- Moving a man ---------- */

  M.log = function (w, p, from, to, fee, loan) {
    w.moves = w.moves || []; w.moves.push({ d: w.day, p: p.id, n: W.full(p), pos: p.pos, r: Math.round(p.r), a: W.age(w, p), f: from, t: to, v: fee, l: loan ? 1 : 0, h: w.late ? w.late.h : undefined });
    // the oldest make room, but what you did yourself stays for a year
    for (var i = 0, you = w.you.club; w.moves.length > 320; i = 0) { while (i < 300 && (w.moves[i].f === you || w.moves[i].t === you) && w.day - w.moves[i].d < W.YEAR) i++; w.moves.splice(i, 1); }
    var c = Math.max(0, fee);
    if (!loan && c && c > ((w.rec.fee || {}).v || 0)) w.rec.fee = { v: c, t: W.full(p) + ', ' + W.name(w, from) + ' to ' + W.name(w, to), s: W.season(w) };
  };

  /* fee: { v, now: share paid at once, yrs, on: sell-on % }, terms: { wage, years, role, rel } */
  M.move = function (w, p, to, fee, terms) {
    var from = p.club, own = W.owner(p), you = w.you.club, rest, i, cut = 0, v = fee ? fee.v : 0, r;
    if (own === you && own >= 0) FL.Money.gone(w, p, p.wage, FL.Money.saves(w, p));
    if (own >= 0 && v) {
      var now = fee.now === undefined || !fee.yrs ? 1 : fee.now, first = Math.round(v * now);
      book(w, to, 'fees', -first); book(w, own, 'sales', first);
      rest = v - first;
      for (i = 1; rest > 0 && i <= fee.yrs; i++) w.owed.push({ d: w.day + i * W.YEAR, f: to, t: own, v: Math.round(rest / fee.yrs), n: p.l });
      if (p.sell && w.clubs[p.sell.to] && p.sell.to !== own) { cut = Math.round(v * p.sell.pct / 100); book(w, own, 'fees', -cut); book(w, p.sell.to, 'sales', cut); if (p.sell.to === you && cut > 0) FL.News.put(w, { k: 'money', h: 'Sell-on money for ' + p.l, t: W.name(w, own) + ' have sold ' + W.full(p) + '. Your share is ' + M.cash(cut) + '.', p: p.id }); }
      p.sell = fee.on ? { to: own, pct: fee.on } : null; p.paid = v;
      w.clubs[to].fees = to === you ? w.clubs[to].fees - first : Math.max(0, w.clubs[to].fees - first);
      w.clubs[own].fees += own === you ? M.keep(first - cut) : Math.round(first * 0.7);
    } else { p.sell = null; p.paid = 0; }
    p.club = to; p.loan = null; p.list = 0; p.want = ''; p.vow = null; p.sulk = 0; p.lift = 0; delete p.broke; p.came = w.day; p.play = 0.45; p.mor = clamp(p.mor + 12, 55, 84); p.talk = -99; delete p.kid;
    if (own === you) (w.you.grads || []).forEach(function (g) { if (g.id === p.id && g.c === own) g.v = v; });
    M.contract(w, p, terms);
    W.moved(); r = p.num; p.num = 0; W.number(w, p); if (!p.num) p.num = r;
    clean(w, from, p.id); if (own !== from) clean(w, own, p.id);
    M.log(w, p, own, to, v, false);
  };
  /* What you may spend of money that comes in for a man. The club keeps the rest. */
  M.keep = function (v) { return Math.round(v * 0.8); };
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
    if (from === w.you.club) FL.Money.gone(w, p, p.wage * share, M.lent(w, p, share));
    p.loan = { from: from, share: share, until: (W.season(w) + 1) * W.YEAR - 1 }; p.club = to; p.role = 2; p.list = 0; p.play = 0.5; p.came = w.day;
    if (fee) { book(w, to, 'fees', -fee); book(w, from, 'sales', fee); }
    W.moved(); clean(w, from, p.id); p.num = 0; W.number(w, p);
    M.log(w, p, from, to, fee || 0, true);
  };
  /* What the club saves on a man lent to somebody who pays this share of him. */
  M.lent = function (w, p, share) { return p.wage * share * FL.Money.weeks(w, FL.Money.june(w)); };
  M.homecoming = function (w) {
    var out = [], all = [];
    for (var id in w.players) { var p = w.players[id]; if (p.loan) { all.push(p); if (p.loan.from === w.you.club || p.club === w.you.club) out.push(p); var was = p.club; p.club = p.loan.from; p.loan = null; p.num = 0; p.role = p.role === 2 && W.age(w, p) < 22 ? 4 : 3; clean(w, was, p.id); } }
    W.moved(); all.forEach(function (p) { W.number(w, p); });
    return out;
  };

  M.release = function (w, p) {
    var c = p.club, cost = M.payoff(w, p);
    if (c === w.you.club) { FL.Money.gone(w, p, p.wage, FL.Money.saves(w, p)); FL.Money.spend(w, 'wages', cost); } else if (cost) book(w, c, 'wages', -cost);
    p.club = -1; p.wage = 0; p.list = 0; p.want = ''; p.vow = null; p.rel = 0; p.sell = null; p.sulk = 0; p.lift = 0; p.role = 3; p.came = w.day; clean(w, c, p.id); W.moved();
  };
  M.payoff = function (w, p) { return W.round(p.wage * 52 * Math.max(0.05, W.left(w, p)) * 0.5); };

  /* ---------- Your own business ---------- */

  M.deal = function (w, id) { for (var i = 0; i < w.deals.length; i++) if (w.deals[i].i === id) return w.deals[i]; return null; };
  M.live = function (w, p) { for (var i = 0; i < w.deals.length; i++) if (w.deals[i].p === p.id && w.deals[i].st === 'in') return w.deals[i]; return null; };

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
    if (!C.window(w) && p.club >= 0) return 'The window is shut until ' + W.when(w.day + C.opens(w)) + '.';
    if (M.full(w)) return M.full(w);
    if (p.loan) return 'He is out on loan.';
    if (p.club >= 0 && w.day - p.came < 90 && p.paid) return 'He has only just moved.';
    return '';
  };

  /* What he costs you, all in: his fee and a year of his wages, or a year of
     the rise if he is yours already. { fee, wage, years, role, all }. The fee is
     a little over what his club wants and the wage is what he asks for, so there
     is nothing left to talk about. */
  M.price = function (w, p, plain) {
    var you = w.you.club, mine = W.owner(p) === you, q = M.wants(w, p, you), fee = mine || p.club < 0 ? 0 : W.round(M.ask(w, p, you, plain) * 1.03);
    return { fee: fee, wage: q.open, years: q.years, role: q.role, all: fee + (q.open - (mine ? p.wage : 0)) * 52 };
  };
  /* Why no money would bring him, or ''. */
  M.wont = function (w, p) { var no, q; if (W.owner(p) === w.you.club && !p.loan) return p.inked && w.day - p.inked < 90 ? 'He signed a new one only lately.' : ''; no = M.barred(w, p); if (no) return no; q = M.interest(w, p, w.you.club); return q.ok ? '' : q.t; };
  function short(w, v) { return 'That is ' + M.cash(v - FL.Money.pot(w)) + ' more than you have.'; }
  /* He signs, for you or for longer. Returns '' or why not. */
  M.sign = function (w, p) {
    var you = w.you.club, mine = W.owner(p) === you, x = M.price(w, p), no = M.wont(w, p), was = mine ? p.wage : 0, had = p.role, t = { wage: x.wage, years: x.years, role: x.role };
    if (no) return no;
    if (x.all > FL.Money.pot(w) && x.all > 0) return short(w, x.all);
    if (mine) { M.contract(w, p, t); p.until++; p.inked = w.day; p.lift = Math.min(20, p.lift + 6 + Math.max(0, had - t.role) * 3); if (p.mor > 24) p.want = ''; } else M.move(w, p, you, { v: x.fee }, t);
    FL.Money.hired(w, p, x.wage - was, w.day + W.YEAR);
    return '';
  };

  /* Your men whose contracts end this June, the best first. */
  M.ending = function (w) { var s = W.season(w); return W.squad(w, w.you.club).filter(function (p) { return !p.loan && p.until === s; }).sort(function (a, b) { return b.r - a.r || a.id - b.id; }); };
  /* All of them again: { men: who would sign, no: who would not, all: what it costs }. */
  M.again = function (w) {
    var x = { men: [], no: [], all: 0 };
    M.ending(w).forEach(function (p) { if (M.wont(w, p)) x.no.push(p); else { x.men.push(p); x.all += M.price(w, p).all; } });
    return x;
  };

  /* Borrowing him until the end of June: { share: of his wages that you pay,
     all: what that comes to, no: why his club will not, or '' }. */
  M.loan = function (w, p) {
    var own = W.owner(p), who = W.name(w, own), men, no = p.club < 0 ? 'He has no club.' : M.barred(w, p), share = p.list === 2 ? 0.25 : W.age(w, p) < 22 ? 0.5 : 0.75;
    if (!no && p.list !== 2) { men = M.line(w, own, p.pos); no = men.indexOf(p) < M.FIRST[p.pos] ? who + ' need him themselves.' : men.length <= M.FIRST[p.pos] + 1 ? who + ' cannot spare him.' : ''; }
    return { share: share, all: Math.ceil(M.lent(w, p, share)), no: no };
  };
  M.borrow = function (w, p) {
    var x = M.loan(w, p); if (x.no) return x.no;
    if (x.all > FL.Money.pot(w)) return short(w, x.all);
    M.lend(w, p, w.you.club, x.share, 0); FL.Money.hired(w, p, p.wage * x.share, FL.Money.june(w));
    return '';
  };

  /* What you would have to spend if he went: sold or lent as in the offer d, or
     let go for nothing. */
  M.after = function (w, p, d) {
    var Y = FL.Money, v = d ? Math.round(d.fee * (d.now || 1)) : -M.payoff(w, p), saves = d && d.loan ? M.lent(w, p, d.share) : Y.saves(w, p), cut = d && !d.loan && p.sell ? Math.round(d.fee * p.sell.pct / 100) : 0;
    return Y.pot(w, { cash: v - cut + Y.owing(w, p), room: saves + (v > 0 ? M.keep(v - cut) : v) });
  };
  /* May he be let go? It can cost more than it saves. */
  M.free = function (w, p) { var Y = FL.Money, v = M.payoff(w, p) - Y.saves(w, p); return W.squad(w, w.you.club).length <= M.MIN ? 'You cannot drop below ' + M.MIN + ' players.' : v > 0 && v > Y.pot(w) ? 'You do not have the money to pay him off.' : ''; };

  /* ---------- Bids for your men ---------- */

  /* The most they would go to. d.hot: they have left it late (deadline.js). */
  function ceiling(w, d, p) { var c = w.clubs[d.buy]; return Math.min(c.fees * 1.05, W.value(w, p) * ((d.hot ? 1.25 : 1.02) + W.fixed(w, d.i, 'max') * 0.5)); }
  /* How long an offer stands: so many days and never past the end of the
     window, and on deadline day so many hours (d.by: hours left at the last
     one it can be answered in). */
  function term(w, d, days, hours) { d.due = w.day + Math.max(0, Math.min(days, C.shuts(w))); if (w.late) d.by = FL.Deadline.till(w, hours); }
  M.until = function (w, d) { return w.late && d.due === w.day ? FL.Deadline.until(d.by || 1) : W.when(d.due); };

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
      else if (price <= top * 1.35 && !d.last) { d.last = 1; d.fee = Math.max(d.fee, W.round(top)); term(w, d, 2, 1); return { t: buyer + ' come back with ' + M.cash(d.fee) + '. That is their last word.' }; }
      else { d.st = 'no'; return { t: buyer + ' walk away.' }; }
    }
    if (W.squad(w, you).length <= M.MIN) return { t: 'You cannot let anybody go with only ' + M.MIN + ' men.' };
    if (d.loan) { d.st = 'done'; M.lend(w, p, d.buy, d.share, d.fee); M.trim(w, d.buy); return { gone: 1, t: p.l + ' joins ' + buyer + ' for the rest of the season.' }; }
    if (!M.interest(w, p, d.buy).ok && !p.list) { d.st = 'no'; return { t: p.l + ' turns them down. He wants to stay.' }; }
    var t = M.wants(w, p, d.buy); d.st = 'done';
    M.move(w, p, d.buy, { v: d.fee, now: d.now, yrs: d.yrs, on: 0 }, { wage: t.open, years: t.years, role: t.role }); M.trim(w, d.buy);
    return { gone: 1, t: p.l + ' joins ' + buyer + ' for ' + M.cash(d.fee) + '.' };
  };

  /* ---------- Computer clubs ---------- */

  M.paid = function (w, c) { return FL.Money.wages(w, c); };

  /* A full squad is not a shut door to one of your men. With M.CROWD men a
     club can still take him if there is somebody it can do without: the
     weakest man, not on loan, where it has more than it keeps (a young one
     counts for more than he is yet). Yours comes in and he goes out (M.trim,
     when you say yes). Without this, clubs filled up over a season or two and
     then took nobody ever again, so a man put up for sale or loan drew no
     offer at all. What the computer clubs buy by themselves is as it was:
     with M.CROWD men they do not go shopping, or they would all keep getting
     better at the cost of whoever plays a small club. */
  M.CROWD = 26;
  M.spare = function (w, cid) {
    var count = {}, men = W.squad(w, cid), worth = function (p) { return p.r + (W.age(w, p) < 22 ? 6 : 0); };
    men.forEach(function (p) { count[p.pos] = (count[p.pos] || 0) + 1; });
    return men.filter(function (p) { return !p.loan && count[p.pos] > M.KEEP[p.pos]; }).sort(function (a, b) { return worth(a) - worth(b) || a.id - b.id; })[0] || null;
  };
  M.room = function (w, cid) { return W.squad(w, cid).length < M.CROWD || !!M.spare(w, cid); };
  M.trim = function (w, cid) { var p, guard = 0; while (W.squad(w, cid).length > M.CROWD && guard++ < 6 && (p = M.spare(w, cid))) M.release(w, p); };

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
    if (size >= M.CROWD) return null;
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
      if (p.pos !== bpos || p.r < floor || p.r > c.rep + 9 || p.kid || p.loan || p.club === cid || (p.club >= 0 && (w.day - p.came < 120 && !p.list || p.came === w.day))) continue;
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

  /* The clubs that would take one of your men today, to buy or to borrow:
     { l: their ids, why: what stops the rest if there are none }. A club wants
     a man who is near its own level and about as good as the last of its
     first choices; to borrow, it must also be no bigger than you, since a
     loan is for playing. why is 'good' when he is not good enough for any club
     that could use him, 'means' when some would have him but cannot: no money,
     no wages to spare, no room, or he will not go, and 'new' when he only came
     this deadline day. */
  M.takers = function (w, p, loan) {
    var you = w.you.club, v = W.value(w, p), l = [], liked = 0;
    if (w.late && !loan && FL.Deadline.moved(w, p)) return { l: l, why: 'new' };
    w.clubs.forEach(function (c) {
      if (c.id === you) return;
      var men = M.line(w, c.id, p.pos), last = men[Math.min(men.length, M.FIRST[p.pos]) - 1], t;
      if (loan ? p.r < c.rep - 7 || (last && last.r > p.r + 2) || c.rep > w.clubs[you].rep + 3 : p.r < c.rep - 5 || (last && last.r > p.r + 1.5)) return;
      liked++; t = M.wants(w, p, c.id);
      if (!M.room(w, c.id) || (!loan && c.fees < v * 0.6) || M.paid(w, c.id) + (loan ? p.wage * 0.5 : t.wage) > c.bill * 1.06 || !M.interest(w, p, c.id, loan).ok) return;
      l.push(c.id);
    });
    return { l: l, why: l.length ? '' : liked ? 'means' : 'good' };
  };

  /* Ring round for one of your men. Up to three of the clubs that would take
     him bid, most of them low, and if there is one at all, one does. Returns
     how many. quiet is an enquiry nobody rang for: it does not count as your
     call, so you can still ring round yourself. most: not three, but so many. */
  M.hawk = function (w, p, loan, quiet, most) {
    var r = W.rng(w), v = W.value(w, p), n = 0;
    if (quiet) p.peek = w.day; else p.rang = w.day;
    r.shuffle(M.takers(w, p, loan).l).slice(0, most || 3).forEach(function (c, i) { if (i && !r.chance(0.8)) return; var b = M.approach(w, r, c, p, loan).bid; if (!loan && !b.clause) b.fee = W.round(Math.min(w.clubs[c].fees, v * r.range(0.62, 1))); n++; });
    return n;
  };

  /* They come knocking for one of yours. */
  M.approach = function (w, r, cid, p, loan) {
    var c = w.clubs[cid], v = W.value(w, p), fee = loan ? 0 : W.round(Math.min(c.fees, v * r.range(p.list ? 0.72 : 0.84, p.list ? 0.98 : 1.12))), d;
    if (!loan && p.rel && c.fees >= p.rel && p.rel < v * 1.35) fee = p.rel;
    p.asked = w.day;
    d = { i: w.nn++, p: p.id, buy: cid, sell: w.you.club, st: 'in', fee: fee, now: 1, yrs: 0, on: 0, loan: loan ? 1 : 0, share: loan ? r.pick([0.5, 0.75, 1]) : 1, n: 1, day: w.day, due: w.day };
    term(w, d, 4);
    if (!loan && p.rel && fee >= p.rel) d.clause = 1;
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

  /* A day of business, or on deadline day an hour of it. Returns { moves, man:
     somebody you are offered } worth reporting; offers for your men are in w.rung. */
  M.trade = function (w) {
    var D = FL.Deadline, late = w.late, r = W.rng(w), out = { moves: [], man: null }, left = C.shuts(w), i, q, k = late ? D.BUSY[late.h] : left === 0 ? 0.7 : left < 4 ? 0.22 : 0.15, order;
    // men you have put up for sale draw the odd enquiry by themselves
    if (left >= 0 && w.you.club >= 0) W.squad(w, w.you.club).slice().forEach(function (p) { if (p.list && !p.loan && !M.live(w, p) && (late || w.day - Math.max(p.rang || -99, p.peek || -99) > 6) && r.chance(late ? D.ASKED : 0.05)) M.hawk(w, p, p.list === 2, true, late ? 1 : 3); });
    if (left < 0) {
      // out of the window only free agents move, and only to fill gaps
      if (w.day % 7 === 2) w.clubs.forEach(function (c) { if (c.id !== w.you.club) M.fill(w, r, c.id, false); });
      return out;
    }
    order = r.shuffle(w.clubs.map(function (c) { return c.id; }));
    for (i = 0; i < order.length; i++) {
      if (order[i] === w.you.club) continue;
      if (r.chance(k)) { q = M.shop(w, r, order[i], left < 4); if (q && !q.bid) out.moves.push(q); }
      if ((late || w.clubs[order[i]].div >= 0) && r.chance(k * (late ? D.LOANS : 0.3))) { q = M.loanShop(w, r, order[i]); if (q && !q.bid) out.moves.push(q); }
    }
    if (late && w.you.club >= 0) out.man = D.yours(w, r);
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

  M.AGES = [{ v: 0, t: 'Any age' }, { v: 21, t: '21 or under' }, { v: 25, t: '25 or under' }];

  /* at: 'free' for men without a club, 'L0' for the top division and so on
     down, or a country for its league. */
  M.playsIn = function (w, p, at) { return !p.kid && (at === 'free' ? p.club < 0 : p.club >= 0 && C.comp(w, p.club) === at); };

  /* How well you know a man, 0 to 100. Your own you know, and one who is here on
     loan as well: he trains with you every day. */
  M.know = function (w, p) {
    var you = w.you.club;
    if (you >= 0 && (W.owner(p) === you || p.club === you)) return 100;
    var c = p.club >= 0 ? w.clubs[p.club] : null, k = !c ? 24 : you >= 0 && C.comp(w, c.id) === C.comp(w, you) ? 40 : FL.CLUBS[c.id].nation === (C.yours(w) || FL.HOME) ? 28 : 10;
    return Math.min(100, k + (p.r > 74 ? 14 : 0) + (w.you.know[p.id] || 0));
  };
  /* [low, high] for an attribute as far as you can tell. The truth is always
     inside, and not always in the middle. */
  M.range = function (w, p, k, v) {
    var q = M.know(w, p), wide = (100 - q) * 0.27, u = W.fixed(w, p.id, k); v = v === undefined ? p.a[k] : v;
    return q >= 100 ? [Math.round(v), Math.round(v)] : [Math.max(1, Math.round(v - wide * u)), Math.min(99, Math.round(v + wide * (1 - u)))];
  };
  /* What he is known for: a list of traits, or null if you have seen too little
     of him to say. Word of that gets round before the numbers do. */
  M.KNOWN = 35;
  M.traits = function (w, p) { return M.know(w, p) >= M.KNOWN ? p.tr || [] : null; };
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

  /* ---------- Your scouts ---------- */

  /* One team, as good as its level (fac.sc, 1 to 10). A better one brings and
     watches more men at once, looks at more of them in a week, and comes
     closer with its numbers.
       you.seek  what they look for: { pos, age, men: brought last week, not: { id: the day you passed him over } }
       you.eyes  men they watch because you asked: [{ p: id, n: name, next: the day of the next report }] */
  M.eyes = function (w) { return w.clubs[w.you.club].fac.sc; };
  M.HANDS = function (lv) { return 3 + Math.floor((lv - 1) / 3); };      // men they can bring, or watch, at once
  /* In stars, one to five, which is how trips for boys are reckoned. */
  M.skill = function (w) { return 1 + (M.eyes(w) - 1) * 4 / 9; };
  M.PASS = 84;          // days before they bring you a man again whom you passed over
  function look(w) { return 25 + 10 * M.eyes(w); }         // men they get to see in a week
  function glance(w) { return 9 + 3 * M.eyes(w); }         // how well they know a man they have seen once
  M.seen = function (w, p) { w.you.know[p.id] = Math.max(w.you.know[p.id] || 0, glance(w)); };

  /* What they are to look for. Anybody you passed over may be brought again. */
  M.seek = function (w, pos, age) { w.you.seek = { pos: pos || '', age: age || 0, men: [], not: {} }; };

  /* How much better than your best there a man is, by the lowest figure they
     give for him. That one is safe: he is never worse than it. */
  M.gap = function (w, p) { var b = M.line(w, w.you.club, p.pos)[0]; return M.rated(w, p)[0] - (b ? M.rated(w, b)[0] : 40); };
  /* What makes him worth a mention: that, a young man's room to grow, and what
     he costs. Only what they know counts, never what he really is. */
  function worth(w, p, all, pot) {
    var age = W.age(w, p), h = age < 24 && M.promise(w, p), low = M.rated(w, p)[0];
    return M.gap(w, p) + (M.rated(w, p)[1] - low) * 0.25 + (h ? Math.max(0, h[0] - low) * (w.you.seek.age && w.you.seek.age < 24 ? 0.8 : 0.4) : 0) - all / (pot + 2e5) * 3 - Math.max(0, age - 29) * 1.6;
  }
  /* The men they bring this week, best first: out of those they got to see and
     the ones they brought last week, all of whom would come and whom you could
     pay for. Men they are watching for you already are left out. Asking for
     anybody brings one for each position. The same all week for the same
     question, and nothing is drawn from the career's own luck, so it can be
     looked at as often as you like. ago: 1 for last week's. On deadline day they
     see as many every hour as in a whole week. */
  M.found = function (w, ago) {
    var q = w.you.seek, you = w.you.club, week = Math.floor(w.day / 7) - (ago || 0), pot, l = [], seen = [], cost = {}, had = {}, id, p, i, out = [], n;
    if (you < 0) return out;
    pot = FL.Money.pot(w); n = look(w) * (w.late && !ago ? FL.Deadline.HOURS + 1 - w.late.h : 1);
    for (id in w.players) {
      p = w.players[id];
      if (p.kid || p.loan || p.club === you || M.watcher(w, p) || (q.pos && p.pos !== q.pos) || W.age(w, p) > (q.age || 33)) continue;
      // nor a man who has only just moved: his club would not hear of it (M.barred)
      if (p.club >= 0 && w.day - p.came < 90 && p.paid) continue;
      l.push([W.fixed(w, p.id, 'look' + week), p]);
    }
    function get(p) { if (cost[p.id] === undefined) { cost[p.id] = M.interest(w, p, you).ok ? M.price(w, p).all : 1e12; } return cost[p.id] <= pot; }
    l.forEach(function (x) { if (q.men.indexOf(x[1].id) >= 0 && get(x[1])) { had[x[1].id] = 1; seen.push(x[1]); } });
    l.sort(function (a, b) { return a[0] - b[0] || a[1].id - b[1].id; });
    for (i = 0; i < l.length && n > 0; i++) if (!had[l[i][1].id] && get(l[i][1])) { n--; seen.push(l[i][1]); }
    // those you passed over were among the ones they saw, so a week does run out
    seen = seen.filter(function (p) { return q.not[p.id] === undefined || w.day - q.not[p.id] >= M.PASS; });
    seen.forEach(function (p) { M.seen(w, p); had[p.id] = worth(w, p, cost[p.id], pot); });
    seen.sort(function (a, b) { return had[b.id] - had[a.id] || a.id - b.id; });
    l = {}; n = M.HANDS(M.eyes(w));
    seen.forEach(function (p) { if (out.length < n && (q.pos || !l[p.pos])) { l[p.pos] = 1; out.push(p); } });
    return out;
  };
  /* Not these: bring me others. */
  M.pass = function (w, men) { men.forEach(function (p) { w.you.seek.not[p.id] = w.day; }); };

  /* A week's work. Returns somebody new they would write to you about, or null. */
  M.scout = function (w) {
    var q = w.you.seek, lv, id, had, best;
    if (w.you.club < 0) return null;
    // things you knew go slowly out of date
    if (w.day % 28 === 0) for (id in w.you.know) { if (!w.players[id] || w.you.know[id] <= 3) delete w.you.know[id]; else w.you.know[id] -= 3; }
    for (id in q.not) if (!w.players[id] || w.day - q.not[id] >= M.PASS) delete q.not[id];
    // they keep an eye on the men they brought last week
    lv = M.eyes(w); had = M.found(w, 1);
    had.forEach(function (p) { if (M.know(w, p) < 90) M.note(w, p.id, 3 + lv); });
    q.men = had.map(function (p) { return p.id; });
    w.you.told = w.you.told || {};
    best = M.found(w).filter(function (p) { return q.men.indexOf(p.id) < 0 && M.gap(w, p) > 0 && w.day - (w.you.told[p.id] === undefined ? -999 : w.you.told[p.id]) > 200; })[0] || null;
    if (best) w.you.told[best.id] = w.day;
    return best;
  };

  /* ---------- Watching one man ---------- */

  M.FULL = 97;          // know this much and there is nothing left to find out
  M.LOOK = function (w) { return 12 + M.skill(w) * 5; };      // what a week of watching is worth
  M.watcher = function (w, p) { return w.you.eyes.filter(function (e) { return e.p === p.id; })[0] || null; };
  /* Weeks until they could tell you all there is to know about him. */
  M.weeks = function (w, p) { return Math.max(1, Math.ceil((M.FULL - M.know(w, p)) / M.LOOK(w))); };
  /* The day the last report is due. */
  M.report = function (w, p) { var e = M.watcher(w, p); return e ? e.next + (M.weeks(w, p) - 1) * 7 : 0; };
  /* Returns what is in the way, or ''. */
  M.watch = function (w, p) {
    if (M.watcher(w, p)) return '';
    if (w.you.eyes.length >= M.HANDS(M.eyes(w))) return 'Your scouts are watching ' + w.you.eyes.length + ' men already.';
    w.you.eyes.push({ p: p.id, n: p.l, next: w.day + 7 }); return '';
  };
  M.unwatch = function (w, id) { w.you.eyes = w.you.eyes.filter(function (e) { return e.p !== id; }); };

  /* Every morning: another week of watching somebody is up.
     Returns [{ p, done }], or { gone: name } if there is nobody left to watch. */
  M.looks = function (w) {
    var out = [];
    w.you.eyes.slice().forEach(function (e) {
      var p = w.players[e.p], done;
      if (!p) { M.unwatch(w, e.p); out.push({ gone: e.n }); return; }
      if (W.owner(p) === w.you.club) { M.unwatch(w, e.p); return; }
      if (w.day < e.next) return;
      M.note(w, p.id, M.LOOK(w)); done = M.know(w, p) >= M.FULL;
      if (done) M.unwatch(w, p.id); else e.next = w.day + 7;
      out.push({ p: p, done: done });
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
})(typeof window !== 'undefined' ? window : globalThis);
