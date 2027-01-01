/* What happens to players between matches: tiredness, training and growth,
   getting older, knocks, moods, promises and talks, the academy, retiring. */
(function (root) {
  'use strict';
  var FL = root.FL = root.FL || {};
  var P = FL.People = {}, W = FL.World, clamp = FL.clamp;

  /* What a man has been told to expect, and the share of the football that
     goes with it. */
  P.ROLES = [
    { t: 'Key man', say: 'Plays whenever he is fit.', need: 0.80 }, { t: 'First team', say: 'Starts most weeks.', need: 0.60 }, { t: 'In and out', say: 'Shares a place.', need: 0.34 },
    { t: 'Cover', say: 'Steps in when needed.', need: 0.10 }, { t: 'For the future', say: 'Learning. No promises yet.', need: 0 }
  ];

  /* ---------- Fit to play? ---------- */

  P.out = function (w, p) { return p.inj ? 'Injured' : p.ban ? 'Banned' : ''; };
  P.back = function (w, p) { var n = p.inj ? p.inj.until - w.day : 0; return n <= 0 ? '' : n < 7 ? n + (n === 1 ? ' day' : ' days') : Math.round(n / 7) + (Math.round(n / 7) === 1 ? ' week' : ' weeks'); };
  P.fit = function (w, c) { return W.squad(w, c).filter(function (p) { return !P.out(w, p); }); };

  P.hurt = function (w, p, name, days) {
    var c = w.clubs[p.club], k = c ? 1.18 - c.fac.md * 0.04 : 1;
    p.inj = { n: name, until: w.day + Math.max(2, Math.round(days * k)) };
  };

  /* ---------- Every day ---------- */

  P.daily = function (w) {
    var id, p, k, news = [];
    for (id in w.players) {
      p = w.players[id];
      if (p.inj && w.day >= p.inj.until) { if (p.club === w.you.club && !p.kid) news.push({ p: p, n: p.inj.n }); p.inj = null; p.cond = Math.min(p.cond, 74); }
      if (p.cond < 100) {
        k = 0.75 + 0.005 * p.a.stamina - (w.day - p.born > 32 * W.YEAR ? 0.12 : 0);
        p.cond = Math.min(100, Math.round((p.cond + ((100 - p.cond) * 0.125 + 1.4) * k) * 10) / 10);
      }
    }
    return news;
  };

  /* ---------- Training and growing ---------- */

  /* The coaches see to the training. How good the training ground is, how much
     a man plays and how old he is decide how fast he comes on. */

  // how fast a man fills out towards what he could be
  function pace(age) { return age < 19 ? 1.15 : age < 22 ? 1 : age < 24 ? 0.78 : age < 26 ? 0.5 : age < 28 ? 0.25 : 0.08; }
  var SLIDE = [0.008, 0.017, 0.027, 0.038, 0.050, 0.062, 0.074];
  var AGEING = { pace: 2.4, stamina: 2, strength: 1.3, dribbling: 0.9, heading: 0.8, tackling: 0.7, shooting: 0.6, passing: 0.2, positioning: -0.3, keeping: 1 };

  /* Move his rating by d, sharing it out by how much each attribute is worked on. */
  function shift(p, d, parts, skip) {
    var need = FL.NEEDS[p.pos], sum = 0, k, a = p.a, s;
    for (k in need) sum += need[k] * (parts[k] === undefined ? 1 : parts[k]);
    if (Math.abs(sum) < 0.2) sum = 0.2;
    for (k in a) { if (skip && k === 'keeping' && p.pos !== 'GK') continue; s = (parts[k] === undefined ? 1 : parts[k]) * d / sum; a[k] = Math.round(clamp(a[k] + s, 5, 98) * 1000) / 1000; }
    W.rate(p);
  }

  P.grow = function (w, p) {
    var c = p.club >= 0 ? w.clubs[p.club] : null, age = (w.day - p.born) / W.YEAR, yrs = age - (p.pos === 'GK' ? 3 : 0), up = p.pot - p.r, d = 0, n;
    if (up > 0 && yrs < 31) {
      d = up * 0.0098 * pace(yrs) * (0.5 + 0.85 * Math.min(1, p.play)) * (c ? 0.80 + 0.042 * c.fac.tr : 0.5) * (0.68 + 0.03 * p.per.pro) * (p.kid && c ? 0.86 + 0.03 * c.fac.yo : 1);
      if (p.inj) d *= 0.25;
      shift(p, d, {}, true);
    }
    n = Math.floor(yrs) - 30;
    if (n >= 0) shift(p, -SLIDE[Math.min(6, n)] * (1.28 - 0.022 * p.per.pro) * (0.85 + 0.0025 * p.r), AGEING, true);
  };

  /* ---------- Moods ---------- */

  /* Why a man feels as he does: [{ t, v }]. The same sums move his morale. */
  P.reasons = function (w, p) {
    var c = w.clubs[p.club], out = [], v, mine = p.club === w.you.club, add = function (t, q) { if (Math.abs(q) >= 1) out.push({ t: t, v: Math.round(q) }); };
    if (!c) return out;
    if (c.run.length) { v = c.run.reduce(function (s, q) { return s + q; }, 0) / c.run.length; add(v > 0 ? 'The team is winning' : 'The team keeps losing', v * 11); }
    if (!p.inj && !p.kid) {
      v = mine ? p.play - P.ROLES[p.role].need : (p.play - 0.3) * 0.4;
      if (mine) { v = v < -0.08 ? Math.max(-32, v * 55) : v > 0.12 ? Math.min(10, v * 22) : 2; add(v < 0 ? 'Not playing as much as he was told' : v > 4 ? 'Playing more than he expected' : 'Getting the games he was told', v); }
      else add('Playing time', v * 40);
      v = Math.log(p.wage / (W.pay(w, p.r) * (W.age(w, p) < 22 ? 0.75 : 1)));
      if (v < -0.2) add('Thinks he is underpaid', Math.max(-14, v * 24)); else if (v > 0.22) add('Well paid', 4);
      if (c.rep < p.r - 6 && p.per.amb >= 12) add('Thinks he belongs at a bigger club', -(p.per.amb - 9) * 1.4);
    }
    if (mine && c.cap) { var cap = w.players[c.cap]; if (cap && cap.club === c.id && cap !== p) add(cap.mor < 42 ? 'The captain is unhappy' : 'A captain people listen to', cap.mor < 42 ? -4 : clamp((cap.per.pro + cap.per.loy - cap.per.tmp * 0.5 - 10) * 0.4, 0, 6)); if (cap === p) add('Proud to be captain', 6); }
    if (p.sulk < -1) add(p.vow === null && p.broke ? 'You broke a promise to him' : 'Still sore about what was said', p.sulk);
    if (p.lift > 1) add('Encouraged by what you said', p.lift);
    if (p.want) add('Wants to leave', -8);
    return out;
  };

  P.word = function (m) { return m >= 78 ? 'Delighted' : m >= 64 ? 'Happy' : m >= 50 ? 'Content' : m >= 38 ? 'Uneasy' : m >= 24 ? 'Unhappy' : 'Furious'; };

  P.settle = function (w, r, p) {
    var t = 60 + P.reasons(w, p).reduce(function (s, q) { return s + q.v; }, 0);
    p.mor = Math.round(clamp(p.mor + (clamp(t, 4, 96) - p.mor) * 0.16 + r.gauss() * 1.1, 2, 99) * 10) / 10;
    p.sulk = Math.abs(p.sulk) < 1 ? 0 : Math.round(p.sulk * 90) / 100; p.lift = p.lift < 1 ? 0 : Math.round(p.lift * 82) / 100;
    if (!p.sulk) delete p.broke;
  };

  /* ---------- Every Monday ---------- */

  /* Returns things worth telling you about your own men. */
  P.weekly = function (w) {
    var r = W.rng(w), id, p, c, out = [];
    for (id in w.players) {
      p = w.players[id]; c = p.club >= 0 ? w.clubs[p.club] : null;
      P.grow(w, p);
      if (!c) { p.play *= 0.96; continue; }
      if (!p.kid) P.settle(w, r, p); else p.mor = 60;
      if (p.l5w === w.day) continue;
      p.form = Math.abs(p.form) < 0.06 ? 0 : Math.round(p.form * 94) / 100;
      // a knock in training
      if (!p.inj && r.chance(0.0016 * (1.6 - p.cond / 100) * (1.15 - c.fac.md * 0.04))) {
        var k = r.pick([['Tight calf', 5, 12], ['Sore groin', 6, 16], ['Rolled ankle', 6, 18], ['Hamstring twinge', 9, 24], ['Bad back', 5, 14]]);
        P.hurt(w, p, k[0], r.int(k[1], k[2]));
        if (p.club === w.you.club && !p.kid) out.push({ k: 'hurt', p: p });
      }
      if (p.club === w.you.club && !p.kid && !p.loan && w.day - (p.said || -99) > 34) {
        if (!p.want && p.mor < 27 && r.chance(0.10 + 0.008 * p.per.amb)) { p.want = P.reasons(w, p).sort(function (a, b) { return a.v - b.v; })[0].t; out.push({ k: 'want', p: p }); p.said = w.day; }
        else if (!p.vow && !p.want && p.mor < 40 && w.day - p.talk > 28 && r.chance(0.2)) { out.push({ k: 'moan', p: p }); p.said = w.day; }
        else if (p.want && p.mor > 58) { p.want = ''; out.push({ k: 'calm', p: p }); }
      }
    }
    return out;
  };

  /* ---------- After a match ---------- */

  /* rep is the match report; f the fixture. Returns news about your men. */
  P.afterMatch = function (w, f, rep) {
    var r = W.rng(w), real = f.c !== 'FR', out = [];
    [f.h, f.a].forEach(function (cid, t) {
      var c = w.clubs[cid], on = {}, conceded = rep.score[1 - t], men = W.squad(w, cid), top = null, mine = cid === w.you.club;
      rep.men[t].forEach(function (m) { on[m.id] = m; });
      men.forEach(function (p) {
        var m = on[p.id], v;
        if (!p.inj && !(p.ban && !m)) p.play = Math.round((p.play * 0.88 + 0.12 * Math.min(1, (m ? m.mins : 0) / 85)) * 1000) / 1000;
        if (real && p.ban && !m) p.ban--;
        v = p.vow;
        if (v && v.k === 'play' && real && !p.inj && !(p.ban && !m)) {
          v.left--; if (m && m.came === 0) v.got++;
          if (v.got >= v.need) { p.vow = null; p.lift = Math.min(20, p.lift + 9); out.push({ k: 'kept', p: p }); }
          else if (v.need - v.got > v.left) { P.breakVow(w, p); out.push({ k: 'broke', p: p }); }
        }
        if (!m) return;
        p.cond = Math.max(20, m.cond); p.l5w = w.day;
        p.form = Math.round(clamp(p.form * 0.74 + (m.rating - 6.35) * 0.52, -3, 3) * 100) / 100;
        if (!real) return;
        var s = p.st;
        s.ap++; if (m.came > 0) s.on++; s.go += m.goals; s.as += m.assists; s.rt = Math.round((s.rt + m.rating) * 10) / 10; s.mi += m.mins; s.yc += m.yellow ? 1 : 0; s.rc += m.red ? 1 : 0;
        if (!conceded && m.mins > 60 && (p.pos === 'GK' || p.pos === 'CB' || p.pos === 'FB')) s.cs++;
        s.l5.push(m.rating); if (s.l5.length > 5) s.l5.shift();
        if (m.red) { p.ban = m.yellow > 1 ? 1 : r.int(1, 3); if (mine) out.push({ k: 'ban', p: p, n: p.ban, why: 'sent off' }); }
        else if (m.yellow && ++p.yel % 5 === 0) { p.ban = 1; if (mine) out.push({ k: 'ban', p: p, n: 1, why: 'a fifth yellow card' }); }
        if (!top || m.rating > top.m.rating) top = { p: p, m: m };
      });
      if (top) top.p.st.mm++;
      if (real) { v3(c, rep.winner === -1 ? 0 : (rep.score[0] !== rep.score[1] ? (rep.score[t] > rep.score[1 - t]) : rep.winner === t) ? 1 : -1); }
    });
    rep.injuries.forEach(function (q) { var p = w.players[q.id]; if (p) { P.hurt(w, p, q.name, q.days); if (p.club === w.you.club) out.push({ k: 'hurt', p: p }); } });
    return out;
  };
  function v3(c, v) { c.run.push(v); if (c.run.length > 5) c.run.shift(); }

  /* Clubs abroad play their own leagues out of sight, so their men stay fit,
     sharp and with some football behind them. On every league day each club
     meets another of its country, turn and turn about, and the score goes
     into that league's table: w.away[club] = [won, drawn, lost, for,
     against] (C.away reads it). The better fit eleven is the likelier to
     win, with the luck of any match. */
  function goals(r, mean) { var low = Math.exp(-mean), k = 0, p = 1; do { k++; p *= r.next(); } while (p > low && k < 9); return k - 1; }
  P.abroad = function (w) {
    var r = W.rng(w), by = {}, fit = {}, good = {}, won = {}, t = w.away || (w.away = {}), round = w.awayn || 0;
    w.awayn = round + 1;
    w.clubs.forEach(function (c) {
      if (c.div >= 0) return;
      var k = FL.CLUBS[c.id].nation, men = fit[c.id] = P.fit(w, c.id).sort(function (a, b) { return b.r - a.r; }), top = men.slice(0, 11);
      (by[k] = by[k] || []).push(c.id); good[c.id] = top.length ? top.reduce(function (s, p) { return s + p.r; }, 0) / top.length - (11 - top.length) * 2 : c.rep - 12;
    });
    Object.keys(by).forEach(function (k) {
      // everybody but the first moves one place round each day, and the ends of the line meet
      var l = by[k], n = l.length - (l.length & 1), turn = round % (n - 1 || 1), back = Math.floor(round / (n - 1 || 1)) & 1, line = [l[0]], i;
      for (i = 0; i < n - 1; i++) line.push(l[1 + (i + turn) % (n - 1)]);
      for (i = 0; i < n / 2; i++) {
        var h = line[i], v = line[n - 1 - i], swap = (i + turn + back) & 1, gap, a, b;
        if (swap) { a = h; h = v; v = a; }
        gap = clamp((good[h] - good[v]) * 0.035, -0.8, 0.8); a = goals(r, 1.5 * Math.exp(gap)); b = goals(r, 1.15 * Math.exp(-gap));
        [[h, a, b], [v, b, a]].forEach(function (x) { var q = t[x[0]] || (t[x[0]] = [0, 0, 0, 0, 0]); q[x[1] > x[2] ? 0 : x[1] === x[2] ? 1 : 2]++; q[3] += x[1]; q[4] += x[2]; won[x[0]] = x[1] > x[2] ? 1 : x[1] === x[2] ? 0 : -1; });
      }
    });
    w.clubs.forEach(function (c) {
      if (c.div >= 0) return;
      var men = fit[c.id], n = { GK: 1, CB: 2, FB: 2, CM: 3, WM: 2, ST: 1 }, res = won[c.id] || 0;
      W.squad(w, c.id).forEach(function (p) { p.play *= 0.88; });
      men.forEach(function (p) {
        if (!n[p.pos]) return;
        n[p.pos]--; p.play = Math.min(1, p.play + 0.12);
        var g = r.chance({ GK: 0, CB: 0.03, FB: 0.02, CM: 0.09, WM: 0.2, ST: 0.42 }[p.pos]) ? 1 : 0, s = p.st, v = clamp(6.45 + res * 0.3 + g * 0.8 + (p.r - c.rep) * 0.02 + r.gauss() * 0.45, 4, 9.6);
        s.ap++; s.go += g; s.as += r.chance(0.09) ? 1 : 0; s.rt = Math.round((s.rt + v) * 10) / 10; s.mi += 90; p.cond = Math.min(p.cond, 78);
        p.form = Math.round(clamp(p.form * 0.74 + (v - 6.35) * 0.4, -3, 3) * 100) / 100;
      });
      v3(c, res);
    });
  };

  /* ---------- Promises and talks ---------- */

  P.breakVow = function (w, p) {
    p.vow = null; p.broke = 1; p.sulk = Math.max(-40, p.sulk - 30); p.mor = Math.max(3, p.mor - 16);
    // word gets round
    W.squad(w, p.club).forEach(function (q) { if (q !== p) q.mor = Math.max(3, q.mor - 1.5 - (q.per.loy > 13 ? 1.5 : 0)); });
  };
  P.vow = function (p) { p.vow = { k: 'play', left: 8, need: 5, got: 0 }; };
  P.vowText = function (p) { var v = p.vow; return !v ? '' : v.k === 'play' ? 'You promised him ' + v.need + ' starts in 8 matches. ' + v.got + ' so far, ' + v.left + ' to go.' : 'You promised to let him go for a fair offer.'; };

  var WAIT = 12;       // days before he will sit down with you again
  P.canTalk = function (w, p) { return w.day - p.talk >= WAIT; };

  /* What you could say to a man who has asked to leave: [{ k, t }]. */
  P.topics = function (w, p) {
    var l = [];
    if (!p.want) return l;
    l.push({ k: 'stay', t: 'Ask him to stay' });
    if (!p.vow && p.role < 4 && p.play < 0.75) l.push({ k: 'games', t: 'Promise him five starts in the next eight' });
    if (!p.vow || p.vow.k !== 'leave') l.push({ k: 'vowgo', t: 'Promise he can go for a fair price' });
    return l;
  };

  /* Say it. Returns what he makes of it. */
  P.say = function (w, p, k) {
    var r = W.rng(w), q = p.per, n = p.l;
    p.talk = w.day;
    function up(v, t) { p.lift = Math.min(20, p.lift + v); p.mor = Math.min(99, p.mor + v * 0.6); return { good: 1, t: t }; }
    if (k === 'games') { P.vow(p); return up(12, n + ' shakes your hand. He will be counting.'); }
    if (k === 'vowgo') { p.vow = { k: 'leave' }; p.list = 1; return up(10, n + ' appreciates it. He will play on until somebody comes in for him.'); }
    if (r.chance(clamp(0.16 + 0.032 * q.loy - 0.018 * q.amb + (p.mor - 25) * 0.008, 0.05, 0.8))) { p.want = ''; return up(12, n + ' agrees to give it another go.'); }
    p.sulk = Math.max(-40, p.sulk - 3); p.mor = Math.max(2, p.mor - 1.8);
    return { good: 0, t: n + ' has made up his mind.' };
  };

  /* ---------- The academy ---------- */

  /* What you put into finding boys, as a share of what the club earns, so that
     a poor club pays little for the same chance. plus: points better they are
     on average. find: how much likelier a real star is. */
  P.YOUTH = [
    { v: 0, t: 'Whoever turns up', cost: 0, plus: 0, find: 0, say: 'No extra cost.' },
    { v: 1, t: 'Search the county', cost: 0.02, plus: 1.5, find: 0.06, say: 'Better boys, and a better chance of a star.' },
    { v: 2, t: 'Everything on youth', cost: 0.05, plus: 3, find: 0.14, say: 'The most and the best boys you can get, and the best chance of a star.' }
  ];
  P.LOOK = [{ v: '', t: 'Anybody good' }, { v: 'GK', t: 'Keepers' }, { v: 'DEF', t: 'Defenders' }, { v: 'MID', t: 'Midfielders' }, { v: 'ATT', t: 'Forwards' }];
  var WHO = { GK: ['GK'], DEF: ['CB', 'CB', 'FB', 'FB'], MID: ['CM', 'CM', 'WM'], ATT: ['ST', 'ST', 'WM'] };
  P.youthCost = function (w, q, v) { return W.round(FL.Money.expect(w, q.id) * P.YOUTH[v].cost / 52); };
  P.young = function (w, p) { return !p.kid && W.age(w, p) <= 21; };

  /* How much football your young men get, 0 to 1: three regulars is plenty. */
  P.chances = function (w, c) { var s = 0; W.squad(w, c).forEach(function (p) { if (P.young(w, p) && !p.loan) s += p.play; }); return Math.min(1, s / 2.4); };
  P.FAME = ['Nobody has heard of it', 'Word is getting round', 'Boys ask to come', 'The place to be'];
  P.fame = function (q) { var v = q.yname || 0; return P.FAME[v < 0.2 ? 0 : v < 0.45 ? 1 : v < 0.75 ? 2 : 3]; };

  /* Chance of a star in the next intake. Longer without one, likelier the next. */
  P.findChance = function (q) { return clamp(0.012 + 0.004 * q.fac.yo + (q.yput || 0) / 52 + 0.07 * (q.yname || 0) + 0.01 * (q.ywait || 0), 0, 0.4); };

  /* A week of the academy: pay for the search, and boys hear who gives youth a game. */
  P.academy = function (w) {
    var q = w.clubs[w.you.club], y; if (!q) return;
    y = P.YOUTH[q.yth || 0];
    if (y.cost) FL.Money.book(w, q.id, 'youth', -P.youthCost(w, q, y.v));
    // what counts is what was paid through the year, not on the day
    q.yput = Math.min(52 * P.YOUTH[2].find, (q.yput || 0) + y.find); q.yplus = Math.min(52 * 3, (q.yplus || 0) + y.plus);
    q.yname = Math.round(((q.yname || 0) + (P.chances(w, q.id) - (q.yname || 0)) * 0.03) * 10000) / 10000;
  };

  P.intake = function (w) {
    var r = W.rng(w), mine = [], lean = clamp(W.tide(w) * 1.5, -8, 10);
    w.clubs.forEach(function (c) {
      var n = c.id === w.you.club ? r.int(2, 3) + (c.fac.yo >= 6 ? 1 : 0) + (c.fac.yo >= 9 ? 1 : 0) + ((c.yplus || 0) > 104 ? 1 : 0) : r.int(1, 2) + (c.fac.yo >= 7 && r.chance(0.5) ? 1 : 0), i, p;
      var you = c.id === w.you.club, find = you && r.chance(P.findChance(c));
      for (i = 0; i < n; i++) {
        p = W.kid(w, r, c.id, r.int(15, 16), lean, you ? { plus: (c.yplus || 0) / 52, find: find && !i, pos: c.ylook && r.chance(0.65) ? WHO[c.ylook] : null } : null);
        if (you) mine.push(p.id);
      }
      if (you) { c.ywait = find ? 0 : (c.ywait || 0) + 1; c.yput = c.yplus = 0; }
    });
    return mine;
  };

  /* His first wage as a professional: never less than he had as a boy. Until
     1 January 2027 the weakest were offered 50 a week, half of it, and the
     button said a contract cost less than nothing. */
  P.firstWage = function (w, p) { return Math.max(W.BOY, W.round(W.pay(w, p.r) * 0.75)); };
  P.ready = function (w, p) { return p.r >= w.clubs[p.club].rep - 7; };       // would not look lost in the squad
  /* Will the next 1 July be the end of his time in the academy? */
  P.lastSummer = function (w, p) { return Math.floor((w.day - W.sday(w) + W.YEAR - p.born) / W.YEAR) >= 19 || p.until < W.season(w) + 1; };
  /* Boys who have become good enough since anybody last looked. */
  P.risen = function (w) { return W.kids(w, w.you.club).filter(function (p) { return !p.rdy && P.ready(w, p) && (p.rdy = 1); }); };

  /* Take a youngster on as a professional. */
  P.turnPro = function (w, p) {
    var was = p.wage;
    p.kid = undefined; delete p.kid;
    p.wage = P.firstWage(w, p); p.until = W.season(w) + 3; p.role = 4; p.play = Math.max(p.play, 0.25); p.came = w.day;
    W.moved(); W.number(w, p);
    if (p.club === w.you.club) { FL.Money.hired(w, p, p.wage - was, w.day + W.YEAR); w.you.grads = w.you.grads || []; w.you.grads.push({ id: p.id, n: W.full(p), pos: p.pos, s: W.season(w), c: p.club, v: 0 }); if (w.you.grads.length > 60) w.you.grads.shift(); }
  };

  /* ---------- The end of the season ---------- */

  /* The age at which a man gives up the game. It is his own and fixed for
     life, so that his page can simply say it: 34 to 38, three years later
     for a keeper. Nothing moves it, not his club, his form or his luck. The
     shares are about those who went at each age when it was a chance a year:
     three in ten at 34, and three in a hundred last to 38. */
  P.QUIT = [0.30, 0.66, 0.88, 0.97];
  function quits(w, p) { var x = W.fixed(w, p.id, 'quit'), i = 0; while (i < P.QUIT.length && x >= P.QUIT[i]) i++; return (p.pos === 'GK' ? 37 : 34) + i; }
  function julyAge(w, p, day) { return Math.floor(((day === undefined ? (W.season(w) + 1) * W.YEAR : day) - p.born) / W.YEAR); }
  /* Does he give it up on a 1 July: is he the age by then? day is the 1 July
     meant, the next one if left out. A boy in the academy never does. */
  P.retires = function (w, p, day) { return !p.kid && julyAge(w, p, day) >= quits(w, p); };
  /* The age he will be on the day he goes. His own age to retire at, unless
     he is past it already (a man made old, or a career from before every man
     had one): then he goes on the coming 1 July, at the age he is by then. */
  P.retireAge = function (w, p) { return Math.max(quits(w, p), julyAge(w, p)); };

  /* How far a player's own summer goes: retire, be let go, step up. Runs on
     1 July. Returns { retired, left } for your club, and everybody notable. */
  P.yearly = function (w) {
    var r = W.rng(w), out = { retired: [], left: [], stars: [], kids: [] }, id, p, age, c, s = W.season(w) - 1, list = Object.keys(w.players);
    list.forEach(function (id) {
      p = w.players[id];
      if (p.st.ap || p.club >= 0) { if (p.st.ap && !p.kid) p.hist.push([s, p.club, p.st.ap, p.st.go, p.st.as, Math.round(W.mean(p) * 100)]); p.st = W.blank(); }
      p.yel = 0; p.ban = 0; p.r0 = p.r;
      age = W.age(w, p); c = w.clubs[p.club];
      if (P.retires(w, p, w.day)) {
        if (p.club === w.you.club) out.retired.push(p); else if (p.r > 74 || p.hist.length > 12) out.stars.push(p);
        remember(w, p); delete w.players[p.id]; return;
      }
      if (p.club < 0 && ((age > 31 && r.chance(0.5)) || p.r < 44)) { delete w.players[p.id]; return; }
      if (p.kid && (age >= 19 || p.until < W.season(w))) {
        // his time in the academy is up
        if (p.club === w.you.club) { out.kids.push(p); drop(w, p); } else if (p.r >= c.rep - 13 || (p.pot > c.rep - 3 && p.r > c.rep - 20)) P.turnPro(w, p); else drop(w, p);
      } else if (p.kid && p.club !== w.you.club && p.r >= c.rep - 9) P.turnPro(w, p);
    });
    W.moved();
    return out;
  };
  function drop(w, p) { delete p.kid; p.club = -1; p.came = w.day; p.wage = 0; p.role = 3; p.rel = 0; p.loan = null; if (p.r < 46) delete w.players[p.id]; W.moved(); }
  P.drop = drop;

  /* The best careers are kept when a man retires. */
  function remember(w, p) {
    var a = 0, g = 0; p.hist.forEach(function (h) { a += h[2]; g += h[3]; });
    if (a < 150 && g < 60) return;
    w.best.push([W.full(p), p.pos, a, g, W.season(w) - 1, p.club]);
    w.best.sort(function (x, y) { return y[3] * 2.2 + y[2] - x[3] * 2.2 - x[2]; });
    if (w.best.length > 40) w.best.length = 40;
  }
})(typeof window !== 'undefined' ? window : globalThis);
