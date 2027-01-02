/* Deadline day. The last day of a transfer window goes by the hour, so that
   there is time to do something about what it brings: from one in the
   afternoon to eleven at night, when the window shuts. That is ten steps of
   the calendar, and you can buy, sell and borrow at every one of them.

     w.late = { d: the day, h: hours left, 10 down to 1, men: [an offer, ...] }
     an offer is a man you could have: { p: his id, c: his club, h: hours left
     when they stop waiting, cut: what he costs against the usual, loan: 1 }

   It is there on that day only, and only while you have a club.

   You are never kept waiting for an answer, as on any other day. What is
   different is what everybody else does:
   - Clubs do more business every hour until the end, most of all loans.
   - A man who is for sale gets cheaper by the hour, because tomorrow nobody
     can take him. One who is not gets dearer: he could not be replaced.
   - A club that has left it late wants one of yours, for more than he is
     worth, and somebody may ask about the men you have put up.
   - Clubs offer you men they want off their books tonight.
   - Your scouts get to see more men every hour (M.found). */
(function (root) {
  'use strict';
  var FL = root.FL = root.FL || {};
  var D = FL.Deadline = {}, W = FL.World, C = FL.Calendar, M = FL.Market, N = FL.News;

  D.HOURS = 10; D.SHUT = 23;
  /* All of these go by the hours left, from the last one to ten. */
  D.BUSY = [0, 0.36, 0.30, 0.24, 0.19, 0.16, 0.14, 0.13, 0.12, 0.12, 0.18];     // a club goes looking for a man
  D.LOANS = 0.8;                                                                 // and how much as often for one to borrow
  var RUSH = [0, 0.34, 0.32, 0.28, 0.22, 0.17, 0.13, 0.10, 0.08, 0.06, 0.04];   // one wants a man of yours
  var TOUT = [0, 0.50, 0.50, 0.50, 0.45, 0.40, 0.40, 0.35, 0.35, 0.35, 0.35];   // one has a man for you
  D.ASKED = 0.12;                                                                // somebody asks about a man you have put up
  D.WAIT = 2;                                                                    // hours an offer stands

  /* The time on the clock with that many hours to go, and the same as a limit. */
  D.time = function (h, min) { return D.SHUT - h + ':' + (min || '00'); };
  D.until = function (h) { return h > 1 ? D.time(h) : 'the window shuts'; };
  D.open = function (w) { w.late = { d: w.day, h: D.HOURS, men: [] }; };
  /* The last hour in which something that comes up now can still be had. */
  D.till = function (w, hours) { return Math.max(1, w.late.h - (hours || D.WAIT)); };
  /* Everybody's moves today, the first one first. Nobody who has moved is sold
     on the same day, or a bargain at two would be money made by three. */
  D.deals = function (w) { return (w.moves || []).filter(function (m) { return m.d === w.day; }); };
  D.moved = function (w, p) { return D.deals(w).some(function (m) { return m.p === p.id; }); };

  /* ---------- What the hour does to a price ---------- */

  D.rate = function (w, p, buyer) {
    var gone = (D.HOURS - w.late.h) / (D.HOURS - 1), o = buyer === w.you.club && D.offer(w, p.id);
    return p.list === 1 ? (1 - 0.18 * gone) * (o && o.cut || 1) : p.list ? 1 : 1.15 + 0.15 * gone;
  };
  /* How much less his club asks of you than it would on any other day, or
     with a minus how much more. */
  D.less = function (w, p) { return p.club < 0 ? 0 : M.price(w, p, true).fee - M.price(w, p).fee; };

  /* ---------- Men you are offered ---------- */

  function stands(w, o) { var p = w.players[o.p]; return o.h <= w.late.h && !!p && p.club === o.c && !p.loan; }
  D.offer = function (w, id) { return w.late && w.late.men.filter(function (o) { return o.p === id && stands(w, o); })[0] || null; };
  D.offers = function (w) { return w.late ? w.late.men.filter(function (o) { return stands(w, o); }) : []; };

  /* No, thank you: and they do not ask again today. */
  D.refuse = function (w, id) { w.late.men.forEach(function (o) { if (o.p === id) o.h = D.HOURS + 1; }); };

  /* A club rings you about a man it can do without: one who would be of use to
     you as far as they can tell, who would come, and whom you could pay for.
     As often to borrow as to buy, and more often a club from your own country. */
  function tout(w, r) {
    var you = w.you.club, rep = w.clubs[you].rep, pot = FL.Money.pot(w), l = [], lend = r.chance(0.5) ? 2 : 1, id, p, men, last, s, i, o;
    if (M.full(w)) return null;
    for (id in w.players) {
      p = w.players[id];
      if (!p.list || p.club < 0 || p.club === you || p.loan || p.kid || p.r < rep - 9 || p.r > rep + 10 || W.age(w, p) > 33 || W.squad(w, p.club).length <= 19 || w.late.men.some(function (q) { return q.p === p.id; })) continue;
      men = M.line(w, you, p.pos); last = men[Math.min(men.length, M.FIRST[p.pos]) - 1];
      s = p.r - (last ? last.r : rep - 14) + Math.max(0, M.KEEP[p.pos] - men.length) * 3 + r.gauss() * 3;
      if (s > -1) l.push({ s: s + (p.list === lend ? 50 : 0) + (FL.CLUBS[p.club].nation === FL.CLUBS[you].nation ? 3 : 0), p: p });
    }
    l.sort(function (a, b) { return b.s - a.s || a.p.id - b.p.id; });
    for (i = 0; i < Math.min(12, l.length); i++) {
      p = l[i].p; o = { p: p.id, c: p.club, h: D.till(w), cut: p.list === 1 ? Math.round(r.range(0.72, 0.9) * 100) / 100 : 1 };
      if (p.list === 2) { if (M.loan(w, p).no || M.loan(w, p).all > pot) continue; o.loan = 1; w.late.men.push(o); }
      else { if (M.wont(w, p)) continue; w.late.men.push(o); if (M.price(w, p).all > pot) { w.late.men.pop(); continue; } }
      M.seen(w, p);
      return o;
    }
    return null;
  }

  /* ---------- Men they want from you ---------- */

  /* A club that has money left and nobody for the place. Your better men more
     often than the others, and only one a club could use and who would go. */
  function rush(w, r) {
    var you = w.you.club, men = W.squad(w, you).filter(function (p) { return !p.loan && !M.live(w, p) && p.asked !== w.day && w.day - p.came > 60; }).sort(function (a, b) { return b.r - a.r || a.id - b.id; }), i, p, v, l, d;
    for (i = 0; i < 3 && men.length; i++) {
      p = men.splice(Math.floor(men.length * Math.pow(r.next(), 1.6)), 1)[0]; v = W.value(w, p);
      l = M.takers(w, p, 0).l.filter(function (c) { return w.clubs[c].fees >= v * 1.1; });
      if (!l.length) continue;
      d = M.approach(w, r, r.pick(l), p).bid;
      if (d.clause) return;
      d.hot = 1; d.fee = W.round(Math.min(w.clubs[d.buy].fees, v * r.range(1.1, 1.5)));
      if (p.rel && d.fee >= p.rel) { d.fee = p.rel; d.clause = 1; }
      return;
    }
  }

  /* Your part of an hour. Bids for your men go the usual way (w.rung); the man
     you are offered, if there is one, is returned. */
  D.yours = function (w, r) {
    if (r.chance(RUSH[w.late.h])) rush(w, r);
    return r.chance(TOUT[w.late.h]) ? tout(w, r) : null;
  };

  /* ---------- The clock ---------- */

  /* An hour later: who will not wait any longer, or cannot be had any more. */
  D.tick = function (w) {
    w.late.h--;
    w.deals.forEach(function (d) { if (d.st === 'in' && d.by > w.late.h) { d.st = 'off'; N.done(w, 'bid', d.i); } });
    w.late.men.forEach(function (o) { if (!stands(w, o)) N.done(w, 'offer', o.p); });
  };

  function and(l) { return l.length > 1 ? l.slice(0, -1).join(', ') + ' and ' + l[l.length - 1] : l[0]; }
  /* Eleven o'clock: what the day came to. */
  D.close = function (w) {
    var l = D.deals(w), you = w.you.club, v = 0, top = null, came = [], went = [];
    w.late.men.forEach(function (o) { N.done(w, 'offer', o.p); }); delete w.late;
    l.forEach(function (m) { v += Math.max(0, m.v); if (m.v > (top ? top.v : 0)) top = m; if (m.t === you) came.push(m.n); if (m.f === you) went.push(m.n); });
    N.put(w, { k: 'move', h: 'The window has shut', t: FL.count(l.length, 'deal') + ' on the last day, for ' + M.cash(v) + ' in all.' + (top ? ' The biggest was ' + top.n + ', from ' + W.name(w, top.f) + ' to ' + W.name(w, top.t) + ' for ' + M.cash(top.v) + '.' : '') + (came.length ? ' In at your club: ' + and(came) + '.' : '') + (went.length ? ' Out: ' + and(went) + '.' : '') + ' It opens again on ' + W.when(w.day + C.opens(w)) + '.', stop: 1 });
  };
})(typeof window !== 'undefined' ? window : globalThis);
