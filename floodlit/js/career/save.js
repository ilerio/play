/* Saves: three careers side by side, each with an autosave, plus files to
   keep or carry to another computer. A save is the world as text, squeezed.
   Each one carries a version number so that old ones can be brought up to
   date later. They live in the browser; cloud.js keeps a second copy of each
   somewhere that follows the person about, when there is such a place. */
(function (root) {
  'use strict';
  var FL = root.FL = root.FL || {};
  var S = FL.Saves = {}, KEY = 'floodlit.save.', mem = {};
  S.SLOTS = 3;

  /* Older saves are brought forward one version at a time:
     STEPS[1] turns a version 1 world into a version 2 world, and so on. */
  var STEPS = {
    // two divisions become three on the next 1 July, and a sponsor pays by the match, and more
    1: function (w) {
      var Y = FL.Money, C = FL.Calendar, you = w.you.club, q = w.clubs[you], was = q && q.spon, put = function (h, t) { FL.News.put(w, { k: 'league', h: h, t: t, show: 1 }); };
      w.clubs.forEach(function (c) { c.spon = null; });
      if (!q) return;
      w.news.forEach(function (m) { if (m.act && m.act.k === 'spon' && !m.done) m.act.o = Y.offers(w, m.act.o.map(function (o) { return o.n; })); });
      if (was) {
        q.spon = Y.offers(w, [was.n, was.n, was.n])[was.win ? 1 : was.yrs > 1 ? 2 : 0]; q.spon.yrs = was.yrs; delete q.spon.now;
        put('Your sponsor pays more now', was.n + ' pay after every match from today: ' + FL.Market.cash(q.spon.per) + (q.spon.win ? ', and ' + FL.Market.cash(q.spon.win) + ' for every win. Finish ' + Y.nth(q.spon.at) + ' or better for another ' + FL.Market.cash(q.spon.end) : '') + '. That is more than before' + (q.spon.win ? ', and what wins and the finish bring is yours to spend on players.' : '.'));
      }
      put('Three divisions from next season', 'The league splits when this season is over: twelve clubs in the First Division, ten in the Second and ten in a new Third. You are in the ' + C.SHORT['L' + q.div] + '. ' + (q.div ? 'The top two go up, places three to six stay, and seventh or lower starts next season in the Third Division.' : 'The top ten stay, and the bottom six start next season in the Second Division.') + ' From then on two go up and two come down between neighbours.');
    },
    // no press any more, talks only with a man who wants to leave, and one card for the target and the sponsor
    2: function (w) {
      var you = w.you, goal = 0, o = null, id;
      w.news = w.news.filter(function (m) {
        var a = m.act;
        if (m.k === 'press') return false;
        if (!a) return true;
        if (a.k === 'talk' && !(w.players[a.id] && w.players[a.id].want)) delete m.act;
        if (a.k !== 'goal' && a.k !== 'spon') return true;
        if (!m.done) { if (a.k === 'goal') goal = 1; else o = a.o; return false; }
        if (m.said) m.said = a.k === 'goal' ? 'Your target: ' + m.said.charAt(0).toLowerCase() + m.said.slice(1) + '.' : m.said + ' are on the shirts.';
        delete m.act; return true;
      });
      if (you.club >= 0 && (goal || o)) FL.News.put(w, { k: 'board', h: 'Before the season starts', t: goal && o ? 'The board want your target, and the shirts need a sponsor.' : goal ? 'The board want your target.' : 'The shirts need a sponsor.', c: you.club, act: { k: 'start', goal: goal, o: o }, stop: 1, must: 1 });
      delete you.bet; delete you.said; delete you.asked; delete you.askedOn;
      for (id in w.players) delete w.players[id].spur;
    },
    // one amount to spend, and a man is bought on one card: nothing to answer about your own offers
    3: function (w) {
      var Y = FL.Money, you = w.you.club, q = w.clubs[you], on = [], id, more;
      w.deals = w.deals.filter(function (d) { if (d.buy !== you || d.st === 'done') return true; if (['sent', 'counter', 'yes'].indexOf(d.st) >= 0 && w.players[d.p]) on.push(w.players[d.p].l); return false; });
      w.news.forEach(function (m) { if (m.act && m.act.k === 'deal') { m.act = { k: 'player', id: m.p }; m.done = 1; } });
      for (id in w.players) { delete w.players[id].cold; delete w.players[id].off; }
      if (!q || !w.you.goal) return;
      // buildings used to be paid for with what the board kept back, so that comes with it
      more = q.cash - Y.wages(w, you) * 7 - w.owed.reduce(function (s, o) { return s + (o.f === you ? o.v : 0); }, 0) - Y.pot(w);
      if (more > 0) q.fees = Math.round(q.fees + more * 0.5);
      FL.News.put(w, { k: 'money', h: 'One amount to spend', t: 'You have ' + FL.Market.cash(Y.pot(w)) + ' to spend, on players, contracts, buildings and scouting trips. Fees and wages are not apart any more: a man costs his fee and a year of his wages, and his card says what that comes to before you sign him.' + (on.length ? ' You had offers out, for ' + on.join(', ') + '. They have been taken back, and the pages of those players say what they cost now.' : ''), show: 1, act: { k: 'go', to: 'market' } });
    },
    // scouts are one team with a level, and not hired one by one: what they knew and were doing is brought over by crew()
    4: function (w) {
      var M = FL.Market, lv; if (w.you.club < 0) return;
      lv = M.eyes(w); FL.News.put(w, { k: 'scout', h: 'Your scouts are one team now', t: 'Tell them a position and an age under Transfers, and they bring you ' + M.HANDS(lv) + ' men who would come and whom you can pay for. They know all they knew before. They are at level ' + lv + ' of 10, and you can make them better on the Club page. Nobody has to be hired or paid by the week any more.', act: { k: 'go', to: 'market' }, show: 1 });
    },
    // nobody sets the training, the prices or a man's own work any more: all of it is as usual
    5: function (w) {
      var you = w.you.club, id, p, learnt = [];
      w.clubs.forEach(function (c) { delete c.plan; delete c.hard; delete c.price; });
      for (id in w.players) {
        p = w.players[id];
        // half way to a new position is good enough
        if (p.learn) { p.alt = p.learn.pos; if (FL.World.owner(p) === you) learnt.push(p.l + ' (' + FL.POS_NAME[p.alt].toLowerCase() + ')'); }
        delete p.foc; delete p.learn;
      }
      if (you < 0) return;
      FL.News.put(w, { k: 'board', h: 'Less to look after', t: 'The menu has four places now. Your matches, the table and the news are a line each on Home, and everything about the club is on one page. Your coaches see to the training, so the training ground is what makes players improve faster. Tickets cost what people expect to pay.' + (learnt.length ? ' Finished learning a new position: ' + learnt.join(', ') + '.' : ''), act: { k: 'go', to: 'club' }, show: 1 });
    },
    // everybody is known for something, or not: it goes by who he is, so it is the same whenever this is done
    6: function (w) {
      var you = w.you.club, id, mine;
      for (id in w.players) FL.World.known(w, w.players[id]);
      (w.you.finds || []).forEach(function (f) { FL.World.known(w, f.p); });
      if (you < 0) return;
      mine = FL.World.squad(w, you).filter(function (p) { return p.tr; }).sort(function (a, b) { return b.r - a.r; });
      FL.News.put(w, { k: 'board', h: 'What players are known for', t: 'About one player in three has a trait now: one thing he does better than his ratings say. It is on his page, in the lists and on his card in a match.' + (mine.length ? ' Yours: ' + mine.map(function (p) { return p.l + ' (' + FL.Traits.names(p.tr).join(', ') + ')'; }).join(', ') + '.' : ' Nobody in your squad has one yet.'), show: 1 });
    }
,
    // the real world: England for the invented country, every club a real place in its real colours, and sixty-two more clubs abroad who buy and borrow
    7: function (w) {
      var W = FL.World, Y = FL.Money, M = FL.Market, was = FL.ONCE, r = W.rng(w), you = w.you, from = w.clubs.length, id, i, q, b, c;
      function now(o, k) { if (o && was[o[k]]) o[k] = was[o[k]]; }
      for (id in w.players) now(w.players[id], 'nat');
      (you.trips || []).forEach(function (t) { now(t, 'at'); });
      (you.finds || []).forEach(function (f) { now(f, 'from'); now(f.p, 'nat'); });
      (you.cups || []).forEach(function (t) { t[1] = { 'Copper Cup': 'English Cup', 'Meridian Cup': 'European Cup' }[t[1]] || t[1]; });
      for (i = from; i < FL.CLUBS.length; i++) W.found(w, r, i);
      for (i = from; i < w.clubs.length; i++) {
        W.fillClub(w, r, i); q = w.clubs[i];
        q.cash = W.round(Y.expect(w, i) * r.range(0.10, 0.22)); b = Y.budget(w, i); q.bill = Math.max(b.bill, Y.wages(w, i) * 1.02); q.fees = b.fees; M.sort(w, i);
      }
      if (w.clubs.length > from) W.adrift(w, r, Math.round((w.clubs.length - from) * 0.6), 6);
      W.moved();
      if (you.club < 0) return;
      c = W.club(w, you.club);
      FL.News.put(w, { k: 'board', c: you.club, h: (c.was && c.was !== c.name ? c.was + ' is ' + c.name + ' now' : 'The clubs are real places now'), t: 'Every club at home is an English town, or a part of one, in the colours it wears in real life, and the clubs abroad are real cities too. Your players, your money and your results are as they were. ' + (w.clubs.length - from) + ' more clubs have joined from eleven countries, down to the small ones, and they buy and borrow players like anybody else. To call your club something else, or change its colours: Club, then Name and colours.', show: 1 });
    },
    // a club abroad can be managed: every country's league has fixtures now, and a cup, and what those clubs had won so far this season (w.away) is what they start from
    8: function (w) {
      var W = FL.World, C = FL.Calendar, r = W.rng(w), from = W.sday(w) + (w.noon ? 1 : 0);
      w.fx = w.fx.filter(function (f) { return f.s || !C.land(f.c); });
      C.LANDS.forEach(function (n) { C.league(w, r, n, from); });
      w.cups = {};
      C.LANDS.forEach(function (n) { C.cupBegin(w, r, n, from); });
      C.sort(w);
      w.euro = C.places(w);
      FL.News.put(w, { k: 'job', h: 'Clubs abroad can be managed now', t: 'Eleven countries abroad each have a league with fixtures, a table and a cup of their own. Their clubs may offer you a job, as clubs at home do, and a new career can start at any of them. The best of each league play in the European Cup. Nothing about your own club has changed.', show: 1 });
    }
  };
  /* The steps above use the rules of today, and those cannot do without a level
     for every club's scouts, so this comes before any of them. */
  function crew(w) {
    var W = FL.World, you = w.you, l = you.scouts || [], n = 0, q = w.clubs[you.club];
    w.clubs.forEach(function (c) { c.fac.sc = W.sc(w, c.id); });
    FL.Market.seek(w); you.eyes = []; you.trips = []; delete you.scouts;
    l.forEach(function (s) {
      n += s.sk; if (s.trip) you.trips.push(s.trip);
      if (s.on && w.players[s.on]) you.eyes.push({ p: s.on, n: w.players[s.on].l, next: s.next });
      if (!you.seek.pos && !you.seek.age) { you.seek.pos = s.pos || ''; you.seek.age = s.age || 0; }
    });
    (you.finds || []).forEach(function (f) { delete f.sk; delete f.by; });
    // as many good ones as you had, and never fewer than a club like yours would have
    if (q) q.fac.sc = Math.max(q.fac.sc, Math.min(10, Math.round(1 + n * 0.45)));
  }
  S.fresh = function (w) { if (w.v < 5) crew(w); while (w.v < FL.World.VERSION && STEPS[w.v]) { STEPS[w.v](w); w.v++; } return w; };

  /* ---------- Squeezing ---------- */

  /* LZW with codes that grow from 9 to 16 bits, packed fifteen bits to a
     character so that it survives any storage that takes text. */
  S.pack = function (text) {
    var src = utf8(text), dict = new Map(), next = 256, bits = 9, out = [], acc = 0, n = 0, i, k, cur = src.charCodeAt(0), key;
    function put(code) { for (k = bits - 1; k >= 0; k--) { acc = acc << 1 | code >> k & 1; if (++n === 15) { out.push(String.fromCharCode(acc + 32)); acc = 0; n = 0; } } }
    for (i = 1; i < src.length; i++) {
      var c = src.charCodeAt(i); key = cur * 256 + c;
      if (dict.has(key)) { cur = dict.get(key); continue; }
      put(cur);
      if (next < 65536) { dict.set(key, next++); if (next > (1 << bits) && bits < 16) bits++; }
      cur = c;
    }
    if (src.length) put(cur);
    if (n) out.push(String.fromCharCode((acc << 15 - n) + 32));
    return src.length + ':' + out.join('');
  };
  S.unpack = function (packed) {
    var at = packed.indexOf(':'), size = +packed.slice(0, at), i = at + 1, acc = 0, n = 0, bits = 9, first = [], prev = [], len = [], next = 256, out = new Uint8Array(size), pos = 0, last = -1, code, j, c, l;
    if (!size) return '';
    for (j = 0; j < 256; j++) { first[j] = j; prev[j] = -1; len[j] = 1; }
    function get() { var v = 0; for (var k = 0; k < bits; k++) { if (!n) { if (i >= packed.length) throw new Error('The save is cut short.'); acc = packed.charCodeAt(i++) - 32; n = 15; } v = v << 1 | acc >> --n & 1; } return v; }
    var tail = [];
    while (pos < size) {
      code = get();
      if (code > next || (code === next && last < 0)) throw new Error('The save is damaged.');
      c = code < next ? first[code] : first[last];
      if (last >= 0 && next < 65536) { first[next] = first[last]; prev[next] = last; tail[next] = c; len[next] = len[last] + 1; next++; }
      l = len[code]; j = pos + l - 1; var q = code;
      while (q >= 256) { out[j--] = tail[q]; q = prev[q]; }
      out[j] = q; pos += l; last = code;
      // the writer is one entry ahead of us
      if (next + 1 > (1 << bits) && bits < 16) bits++;
    }
    return text8(out);
  };
  /* The same squeezed text in letters, digits, - and _ only, six bits to a
     character: for keeping it somewhere that counts bytes, or that minds
     which characters it is given. */
  var SIX = 'ABCDEFGHIJKLMNOPQRSTUVWXYZabcdefghijklmnopqrstuvwxyz0123456789-_', BACK = {};
  SIX.split('').forEach(function (c, i) { BACK[c] = i; });
  S.plain = function (packed) {
    var at = packed.indexOf(':') + 1, out = [packed.slice(0, at)], run = '', acc = 0, n = 0, i;
    for (i = at; i < packed.length; i++) {
      acc = acc << 15 | packed.charCodeAt(i) - 32; n += 15;
      while (n >= 6) { n -= 6; run += SIX[acc >> n & 63]; }
      acc &= (1 << n) - 1;
      if (run.length > 4096) { out.push(run); run = ''; }
    }
    if (n) run += SIX[acc << 6 - n & 63];
    out.push(run);
    return out.join('');
  };
  S.unplain = function (text) {
    var at = text.indexOf(':') + 1, out = [text.slice(0, at)], run = '', acc = 0, n = 0, i, v;
    for (i = at; i < text.length; i++) {
      v = BACK[text[i]]; if (v === undefined) throw new Error('The save is damaged.');
      acc = acc << 6 | v; n += 6;
      if (n >= 15) { n -= 15; run += String.fromCharCode((acc >> n & 32767) + 32); acc &= (1 << n) - 1; }
      if (run.length > 4096) { out.push(run); run = ''; }
    }
    out.push(run);
    return out.join('');
  };
  function utf8(t) { return unescape(encodeURIComponent(t)); }
  function text8(a) {
    if (typeof TextDecoder !== 'undefined') return new TextDecoder().decode(a);
    // a browser without one: a few thousand letters at a time, or a long career takes seconds to open
    var l = [], i; for (i = 0; i < a.length; i += 8192) l.push(String.fromCharCode.apply(null, a.subarray(i, i + 8192)));
    return decodeURIComponent(escape(l.join('')));
  }

  /* ---------- Slots ---------- */

  /* The browser's own store, if it will let this page have one. Inside a
     frame it may refuse, and then careers last only as long as the page. */
  var kept;
  function store() {
    if (kept === undefined) { try { kept = root.localStorage || null; if (kept) kept.getItem(KEY + '1.about'); } catch (e) { kept = null; } }
    return kept;
  }
  S.lasting = function () { return !!store(); };
  function read(k) { var s = store(); return s ? s.getItem(KEY + k) : mem[k] || null; }
  function write(k, v) { var s = store(); if (s) s.setItem(KEY + k, v); else mem[k] = v; }
  function wipe(k) { var s = store(); if (s) s.removeItem(KEY + k); else delete mem[k]; }

  /* A line about a save, readable without opening it. */
  S.about = function (w) { var c = w.you.club; return { v: w.v, name: w.you.f + ' ' + w.you.l, club: c, text: w.you.f + ' ' + w.you.l + ', ' + (c < 0 ? 'out of work' : FL.World.name(w, c)) + ', ' + FL.World.when(w.day, true), day: w.day, at: Date.now() }; };

  /* Somebody who wants to hear when a slot is saved or deleted (cloud.js). */
  S.watch = null;
  function tell(slot, gone) { if (S.watch) { try { S.watch(slot, gone); } catch (e) { /* their trouble, not the save's */ } } }

  /* Returns '' or what went wrong. */
  S.save = function (slot, w) {
    try { write(slot, S.pack(JSON.stringify(w))); write(slot + '.about', JSON.stringify(S.about(w))); }
    catch (e) { return /quota/i.test(e.name + e.message) ? 'The browser has no room left. Export this career to a file.' : 'It could not be saved: ' + e.message; }
    tell(slot, false);
    return '';
  };
  S.load = function (slot) { var t = read(slot); return t ? S.fresh(JSON.parse(S.unpack(t))) : null; };
  S.remove = function (slot) { tell(slot, true); wipe(slot); wipe(slot + '.about'); };

  /* A slot exactly as it is stored, for copying somewhere else without
     opening it: the line about it, as an object and as text, and the save. */
  S.raw = function (slot) {
    var data = read(slot), line = read(slot + '.about');
    if (!data || !line) return null;
    try { return { about: JSON.parse(line), line: line, data: data }; } catch (e) { return null; }
  };
  S.putRaw = function (slot, line, data) { write(slot, data); write(slot + '.about', line); };
  /* A small note kept beside a slot. One argument less reads it; null takes
     it away. */
  S.note = function (slot, name, v) {
    var k = slot + '.' + name;
    if (v === undefined) { try { return JSON.parse(read(k) || 'null'); } catch (e) { return null; } }
    try { if (v === null) wipe(k); else write(k, JSON.stringify(v)); } catch (e) { /* no room: it will be worked out again */ }
  };
  S.list = function () { var out = [], i, a; for (i = 1; i <= S.SLOTS; i++) { a = read(i + '.about'); try { a = a ? JSON.parse(a) : null; } catch (e) { a = null; } out.push(a ? Object.assign({ slot: i }, a) : { slot: i, empty: true }); } return out; };
  S.latest = function () { var l = S.list().filter(function (a) { return !a.empty; }).sort(function (a, b) { return b.at - a.at; }); return l[0] || null; };
  S.vacant = function () { var l = S.list().filter(function (a) { return a.empty; }); return l.length ? l[0].slot : 0; };

  /* ---------- Files ---------- */

  S.toFile = function (w) { return JSON.stringify({ game: 'Floodlit', v: w.v, about: S.about(w), world: w }); };
  S.fromFile = function (text) {
    var o; try { o = JSON.parse(text); } catch (e) { throw new Error('That is not a Floodlit career file.'); }
    if (!o || o.game !== 'Floodlit' || !o.world || !o.world.players || !o.world.clubs) throw new Error('That is not a Floodlit career file.');
    if (o.world.v > FL.World.VERSION) throw new Error('That career was saved by a newer version of the game.');
    return S.fresh(o.world);
  };
})(typeof window !== 'undefined' ? window : globalThis);
