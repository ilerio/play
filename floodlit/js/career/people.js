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
  P.PLANS = [
    { v: 'even', t: 'Bit of everything', say: 'Everybody improves at what suits him.', up: {} },
    { v: 'fit', t: 'Running', say: 'Pace, stamina and strength.', up: { pace: 2.4, stamina: 3, strength: 2.4 } },
    { v: 'att', t: 'Attacking', say: 'Shooting, dribbling and passing.', up: { shooting: 2.4, dribbling: 2.4, passing: 1.8 } },
    { v: 'def', t: 'Defending', say: 'Tackling, positioning and heading.', up: { tackling: 2.4, positioning: 2.4, heading: 2, keeping: 1.4 } },
    { v: 'rest', t: 'Rest', say: 'Legs come back quicker. Nobody improves much.', up: {} }
  ];
  P.HARD = [{ v: 0, t: 'Light', say: 'Slower progress, fewer knocks.' }, { v: 1, t: 'Normal', say: 'A sensible week.' }, { v: 2, t: 'Hard', say: 'Faster progress, tired legs and more knocks.' }];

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
    var id, p, c, k, news = [];
    for (id in w.players) {
      p = w.players[id];
      if (p.inj && w.day >= p.inj.until) { if (p.club === w.you.club && !p.kid) news.push({ p: p, n: p.inj.n }); p.inj = null; p.cond = Math.min(p.cond, 74); }
      if (p.cond < 100) {
        c = p.club >= 0 ? w.clubs[p.club] : null;
        k = 0.75 + 0.005 * p.a.stamina - (w.day - p.born > 32 * W.YEAR ? 0.12 : 0);
        if (c) k *= c.plan === 'rest' ? 1.25 : c.hard === 2 ? 0.86 : c.hard === 0 ? 1.08 : 1;
        p.cond = Math.min(100, Math.round((p.cond + ((100 - p.cond) * 0.125 + 1.4) * k) * 10) / 10);
      }
    }
    return news;
  };

  /* ---------- Training and growing ---------- */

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
    var c = p.club >= 0 ? w.clubs[p.club] : null, age = (w.day - p.born) / W.YEAR, yrs = age - (p.pos === 'GK' ? 3 : 0), up = p.pot - p.r, d = 0, plan, parts, k, n;
    if (up > 0 && yrs < 31) {
      d = up * 0.0098 * pace(yrs) * (0.5 + 0.85 * Math.min(1, p.play)) * (c ? 0.80 + 0.042 * c.fac.tr : 0.5) * (0.68 + 0.03 * p.per.pro) * (p.kid && c ? 0.86 + 0.03 * c.fac.yo : 1);
      if (c) d *= c.plan === 'rest' ? 0.25 : [0.78, 1, 1.18][c.hard];
      if (p.inj) d *= 0.25;
      if (p.spur > w.day) d *= 1.3;            // told in public that he can still get better
      plan = null; if (c) for (k = 0; k < P.PLANS.length; k++) if (P.PLANS[k].v === c.plan) plan = P.PLANS[k];
      parts = Object.assign({}, plan ? plan.up : null);
      if (p.foc) { parts[p.foc] = (parts[p.foc] || 1) * 3.2; if (!FL.NEEDS[p.pos][p.foc]) d *= 0.88; }
      if (p.learn) d *= 0.8;
      shift(p, d, parts, true);
    }
    n = Math.floor(yrs) - 30;
    if (n >= 0) shift(p, -SLIDE[Math.min(6, n)] * (1.28 - 0.022 * p.per.pro) * (0.85 + 0.0025 * p.r), AGEING, true);
    if (p.learn && !p.inj && --p.learn.n <= 0) { p.alt = p.learn.pos; p.learn = null; return 'learnt'; }
    return '';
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
    var r = W.rng(w), id, p, c, out = [], g;
    for (id in w.players) {
      p = w.players[id]; c = p.club >= 0 ? w.clubs[p.club] : null;
      g = P.grow(w, p);
      if (g && p.club === w.you.club) out.push({ k: 'learnt', p: p });
      if (!c) { p.play *= 0.96; continue; }
      if (!p.kid) P.settle(w, r, p); else p.mor = 60;
      if (p.l5w === w.day) continue;
      p.form = Math.abs(p.form) < 0.06 ? 0 : Math.round(p.form * 94) / 100;
      // a knock in training
      if (!p.inj && r.chance(0.0016 * [0.6, 1, 1.9][c.hard] * (c.plan === 'rest' ? 0.3 : 1) * (1.6 - p.cond / 100) * (1.15 - c.fac.md * 0.04))) {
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

  /* Clubs abroad play their own league out of sight, so their men stay fit,
     sharp and with some football behind them. */
  P.abroad = function (w) {
    var r = W.rng(w);
    w.clubs.forEach(function (c) {
      if (c.div >= 0) return;
      var men = P.fit(w, c.id).sort(function (a, b) { return b.r - a.r; }), n = { GK: 1, CB: 2, FB: 2, CM: 3, WM: 2, ST: 1 }, res = r.chance(0.55) ? 1 : r.chance(0.45) ? 0 : -1;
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

  /* What you could say to him now: [{ k, t }]. */
  P.topics = function (w, p) {
    var l = [];
    if (p.want) l.push({ k: 'stay', t: 'Ask him to stay' }, { k: 'vowgo', t: 'Promise he can go for a fair price' });
    if (p.form > 0.4 || W.mean({ st: { ap: p.st.l5.length, rt: p.st.l5.reduce(function (a, b) { return a + b; }, 0) } }) > 6.8) l.push({ k: 'praise', t: 'Tell him he has been excellent' }); else l.push({ k: 'praise', t: 'Tell him you believe in him' });
    l.push({ k: 'push', t: p.form < -0.3 ? 'Tell him it is not good enough' : 'Tell him you want more' });
    if (!p.vow && p.role < 4 && p.play < 0.75) l.push({ k: 'games', t: 'Promise him five starts in the next eight' });
    if (p.role < 3) l.push({ k: 'cover', t: 'Tell him he is cover from now on' });
    if (p.role > 1) l.push({ k: 'raise', t: 'Tell him he is in your first team' });
    return l;
  };

  /* Say it. Returns what he makes of it. */
  P.say = function (w, p, k) {
    var r = W.rng(w), q = p.per, hot = q.tmp >= 14, n = p.l;
    p.talk = w.day;
    function up(v, t) { p.lift = Math.min(20, p.lift + v); p.mor = Math.min(99, p.mor + v * 0.6); return { good: 1, t: t }; }
    function down(v, t) { p.sulk = Math.max(-40, p.sulk - v); p.mor = Math.max(2, p.mor - v * 0.6); return { good: 0, t: t }; }
    if (k === 'praise') return p.form > 0.2 ? up(8, n + ' walks out taller than he walked in.') : p.form < -1 && q.pro > 9 ? { good: 0, t: n + ' knows he has been poor. The kind words do not help.' } : up(4, n + ' thanks you and gets back to work.');
    if (k === 'push') {
      if (p.form > 0.5) return down(hot ? 14 : 7, n + ' thinks he has been playing well, and says so.');
      if (hot && r.chance(0.65)) return down(12, n + ' slams the door on his way out.');
      p.form = Math.min(3, Math.round((p.form + (q.pro >= 10 ? 0.9 : 0.4)) * 100) / 100);
      return { good: 1, t: q.pro >= 10 ? n + ' nods. He trains like a man with something to prove.' : n + ' shrugs, but he heard you.' };
    }
    if (k === 'games') { P.vow(p); return up(12, n + ' shakes your hand. He will be counting.'); }
    if (k === 'cover') { var was = p.role; p.role = 3; return q.pro >= 13 || q.amb <= 6 || W.age(w, p) > 31 ? down(3, n + ' does not like it, but he respects that you told him.') : down(8 + (2 - was) * 5, n + ' says he did not sign up to watch.'); }
    if (k === 'raise') { p.role = Math.max(0, p.role > 2 ? 1 : p.role - 1); return up(10, n + ' grins. Now he expects to play.'); }
    if (k === 'stay') {
      if (r.chance(clamp(0.16 + 0.032 * q.loy - 0.018 * q.amb + (p.mor - 25) * 0.008, 0.05, 0.8))) { p.want = ''; return up(12, n + ' agrees to give it another go.'); }
      return down(3, n + ' has made up his mind.');
    }
    if (k === 'vowgo') { p.vow = { k: 'leave' }; p.list = 1; return up(10, n + ' appreciates it. He will play on until somebody comes in for him.'); }
    return { good: 1, t: '' };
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

  P.firstWage = function (w, p) { return W.round(W.pay(w, p.r) * 0.75); };
  P.ready = function (w, p) { return p.r >= w.clubs[p.club].rep - 7; };       // would not look lost in the squad
  /* Will the next 1 July be the end of his time in the academy? */
  P.lastSummer = function (w, p) { return Math.floor((w.day - W.sday(w) + W.YEAR - p.born) / W.YEAR) >= 19 || p.until < W.season(w) + 1; };
  /* Boys who have become good enough since anybody last looked. */
  P.risen = function (w) { return W.kids(w, w.you.club).filter(function (p) { return !p.rdy && P.ready(w, p) && (p.rdy = 1); }); };

  /* Take a youngster on as a professional. */
  P.turnPro = function (w, p) {
    p.kid = undefined; delete p.kid;
    p.wage = P.firstWage(w, p); p.until = W.season(w) + 3; p.role = 4; p.play = Math.max(p.play, 0.25); p.came = w.day;
    W.moved(); W.number(w, p);
    if (p.club === w.you.club) { w.you.grads = w.you.grads || []; w.you.grads.push({ id: p.id, n: W.full(p), pos: p.pos, s: W.season(w), c: p.club, v: 0 }); if (w.you.grads.length > 60) w.you.grads.shift(); }
  };

  /* ---------- The end of the season ---------- */

  /* How far a player's own summer goes: retire, be let go, step up. Runs on
     1 July. Returns { retired, left } for your club, and everybody notable. */
  P.yearly = function (w) {
    var r = W.rng(w), out = { retired: [], left: [], stars: [], kids: [] }, id, p, age, c, s = W.season(w) - 1, list = Object.keys(w.players);
    list.forEach(function (id) {
      p = w.players[id];
      if (p.st.ap || p.club >= 0) { if (p.st.ap && !p.kid) p.hist.push([s, p.club, p.st.ap, p.st.go, p.st.as, Math.round(W.mean(p) * 100)]); p.st = W.blank(); }
      p.yel = 0; p.ban = 0; p.r0 = p.r;
      age = W.age(w, p); c = w.clubs[p.club];
      var limit = p.pos === 'GK' ? 36 : 33;
      if (!p.kid && age > limit && r.chance(age >= limit + 6 ? 1 : (age - limit) * 0.2 + (c && p.r < c.rep - 7 ? 0.2 : 0) + (p.club < 0 ? 0.4 : 0))) {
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
