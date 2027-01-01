/* The manager's office: the frame round every career screen, the calendar
   that runs a day at a time, saving, and small helpers all the screens share.

   Screens register themselves with O.page(name, title, draw); draw returns
   an element. Nothing here decides anything about football: it asks
   js/career and shows the answer. */
(function (root) {
  'use strict';
  var FL = root.FL = root.FL || {};
  var UI = FL.UI, el = UI.el, W = FL.World, C = FL.Calendar, P = FL.People, M = FL.Market, Y = FL.Money, N = FL.News, K = FL.Career, S = FL.Saves;
  var O = FL.Office = { w: null, slot: 0, at: 'home', see: {}, pages: {}, busy: false, node: null };

  O.page = function (name, title, draw, needs) { O.pages[name] = { t: title, draw: draw, job: needs !== false }; };

  /* ---------- Small things shared by every screen ---------- */

  O.own = function (p) { return W.owner(p) === O.w.you.club; };
  /* The age a man gives up the game at, which is his own and sure
     (P.retireAge), and in his last season that this is it. Nothing for a boy
     in the academy. */
  O.retires = function (p) {
    var w = O.w;
    if (p.kid) return null;
    return P.retires(w, p) ? el('p.lampy.retires', 'Retires at ' + P.retireAge(w, p) + ', when this season ends.') : el('p.dim.retires', 'Retires at ' + P.retireAge(w, p) + '.');
  };
  O.open = function (fn) { return function (e) { if (e) e.stopPropagation(); fn(); }; };
  O.man = function (p, text) { return el('button.link', { onclick: O.open(function () { O.player(p.id); }), 'data-key': 'p' + p.id }, text || W.full(p)); };
  O.team = function (c, short) { if (c < 0) return el('span.dim', 'No club'); var q = W.club(O.w, c); return el('button.link.club' + (c === O.w.you.club ? '.mine' : ''), { onclick: O.open(function () { O.club(c); }), 'data-key': 'c' + c }, FL.crest(q, 20), el('span', short ? q.short : q.name)); };
  /* r: on the scale of a club's level. */
  O.tone = function (r) { var c = W.mine(O.w), b = c ? c.rep : 62; return r >= b + 4 ? 'good' : r < b - 5 ? 'low' : 'mid'; };
  O.plus = function (n) { return n > 0 ? '+' + n : n < 0 ? '\u2212' + -n : '0'; };
  O.span = function (q) { return q ? (q[0] === q[1] ? String(q[0]) : q[0] + '\u2013' + q[1]) : '?'; };
  O.rating = function (p) { var q = M.rated(O.w, p); return el('b.' + O.tone(FL.level((q[0] + q[1]) / 2, p.pos)), O.span(q)); };
  O.hope = function (p) { var q = M.promise(O.w, p); return q ? el('span' + (W.age(O.w, p) < 28 && FL.level(q[1], p.pos) > (W.mine(O.w) || { rep: 62 }).rep + 6 ? '.good' : ''), O.span(q)) : el('span.dim', '?'); };
  O.mood = function (p) { return el('span.' + UI.tone(p.mor, 64, 38), P.word(p.mor)); };
  O.legs = function (p) { return el('span.legs', UI.bar(p.cond, UI.tone(p.cond, 80, 60)), Math.round(p.cond)); };
  O.last5 = function (p) { var l = p.st.l5, v = l.reduce(function (a, b) { return a + b; }, 0) / (l.length || 1); return l.length ? el('span.' + UI.tone(v, 7, 5.9), v.toFixed(1)) : el('span.dim', '\u2013'); };
  /* What he is known for, as far as you know: the names, or with what each does. */
  O.traits = function (p) { var l = M.traits(O.w, p); return l && l.length ? el('small.trait', FL.Traits.names(l).join(', ')) : null; };
  O.known = function (p) { var l = M.traits(O.w, p); return !l ? el('p.dim.known', 'Known for anything? Watch him to find out.') : l.length ? el('ul.known', l.map(function (k) { var t = FL.Traits.ALL[k]; return el('li', el('b', t.n), el('span', t.t)); })) : null; };
  O.flag = function (p) { var o = P.out(O.w, p); return o ? el('i.flag.bad', p.inj ? P.back(O.w, p) : 'Banned') : p.want ? el('i.flag.bad', 'Wants out') : p.list === 1 ? el('i.flag', 'For sale') : p.list === 2 ? el('i.flag', 'Loan list') : p.loan ? el('i.flag', 'On loan') : p.cond < 62 ? el('i.flag', 'Tired') : null; };
  O.chips = function (run) { return el('span.run', { role: 'img', 'aria-label': 'Last matches: ' + run.join(' ') }, run.slice(-5).map(function (r) { return el('i.' + { W: 'w', D: 'd', L: 'l' }[r], r); })); };
  /* His division and, once a ball has been kicked, his place in it. */
  O.where = function (c, short) {
    var w = O.w, k = C.comp(w, c), n = C.SHORT[k], on = C.begun(w, k);
    if (!on) return short && C.land(k) ? C.land(k) : n;
    return (short ? C.land(k) || n.split(' ')[0] : n) + ', ' + UI.nth(C.place(w, c));
  };
  O.runOf = function (c) { return O.w.clubs[c].run.map(function (v) { return v > 0 ? 'W' : v < 0 ? 'L' : 'D'; }); };
  /* A line that leads to a page of its own, with a word on what is there. */
  O.line = function (t, v, go, key) { return el('button.line', { onclick: go, 'data-key': 'line-' + key }, el('span', t), v ? el('span.value', v) : null, el('b', '\u203a')); };
  O.panel = function (title, body, more, cls) { return el('section.panel' + (cls ? '.' + cls : ''), el('header', el('h2', title), more || null), body); };
  O.fact = function (k, v) { return el('div.fact', el('dt', k), el('dd', v)); };
  O.facts = function (l) { return el('dl.facts', l.map(function (q) { return q ? O.fact(q[0], q[1]) : null; })); };
  O.POS = [{ v: '', t: 'All' }, { v: 'GK', t: 'Keepers' }, { v: 'CB', t: 'Centre-backs' }, { v: 'FB', t: 'Full-backs' }, { v: 'CM', t: 'Midfielders' }, { v: 'WM', t: 'Wingers' }, { v: 'ST', t: 'Strikers' }];
  var RANK = { GK: 0, CB: 1, FB: 2, CM: 3, WM: 4, ST: 5 };
  O.rank = function (p) { return RANK[p.pos] * 100 - p.r; };

  /* A dialog over the top. body can be a function that is asked again each
     time box.paint() is called. */
  O.sheet = function (title, body, actions, cls) {
    var inner = el('div.inner'), foot = el('div.actions'), box = el('section.sheet' + (cls || ''), { role: 'dialog', 'aria-label': title }, title ? el('h2', title) : null, inner, foot);
    box.paint = function () { var top = over.scrollTop; UI.redraw(over, draw); over.scrollTop = top; };
    function draw() {
      UI.clear(inner); UI.clear(foot);
      var b = typeof body === 'function' ? body(box) : body, a = typeof actions === 'function' ? actions(box) : actions;
      [].concat(b).forEach(function (n) { if (n) inner.append(n); }); [].concat(a || []).forEach(function (n) { if (n) foot.append(n); });
      if (box.after) box.after();
    }
    var over = el('div.overlay.over', box);
    over.repaint = box.paint; box.paint();
    // a press beside it, or a pull down on it, is the same as its own way out
    function back() { var b = box.querySelector('[data-back]'); if (b) b.click(); }
    over.addEventListener('pointerdown', function (e) { if (e.target === over) back(); });
    if (box.querySelector('[data-back]')) UI.swipe(over, box, back);
    UI.show(over, true);
    return box;
  };
  O.shut = function () { UI.close(); O.fresh(); };
  O.back = function (t) { return el('button', { onclick: O.shut, 'data-back': true, 'data-key': 'back' }, t || 'Close'); };
  /* Something changed: draw everything on show again, and save. */
  O.fresh = function () { if (!O.node) return; O.paint(); UI.stack.forEach(function (n) { if (n.repaint) n.repaint(); }); O.keep(); };

  /* ---------- Saving ---------- */

  O.keep = function (now) {
    clearTimeout(O.keepT); if (!O.w || !O.slot) return;
    var go = function () { O.keepT = 0; var e = S.save(O.slot, O.w); if (e && e !== O.keepE) UI.toast(e); O.keepE = e; };
    if (now) go(); else O.keepT = setTimeout(go, 900);
  };
  // as the page is put away there may be no later chance
  if (typeof window !== 'undefined' && window.addEventListener) {
    window.addEventListener('pagehide', function () { if (O.keepT) O.keep(true); });
    document.addEventListener('visibilitychange', function () { if (document.hidden && O.keepT) O.keep(true); });
  }

  /* Where a career is kept, in a sentence: in this browser, and in some
     places with a second copy that follows the player about (career/cloud.js). */
  O.WHY = { away: 'The copy kept online cannot be reached just now.', full: 'There is no room left online for a copy.', torn: 'The copy kept online is damaged.', newer: 'The copy kept online was made by a newer version of the game. Load the page again to use it.',
    big: 'This career has grown too big to keep a copy of online.', room: 'There is no room in this browser for another career.' };
  O.kept = function (slot) {
    var c = FL.Cloud, word = c ? c.word(slot) : '', here = S.lasting(), file = FL.Host.canSave();
    if (word === 'same') return here ? 'Saved in this browser as you go, with a copy kept online for your Claude account.' : 'This browser will not keep anything for the game, but a copy is kept online for your Claude account as you go.';
    if (word === 'ahead') return 'Saved' + (here ? ' in this browser' : '') + '. The copy kept online is a little behind and will catch up in a moment.';
    if (word === 'clash') return 'Saved' + (here ? ' in this browser' : '') + '. The copy kept online is a different one: choose between them at the title screen.';
    if (word) return 'Saved' + (here ? ' in this browser' : '') + '. ' + (O.WHY[word] || O.WHY.away) + (word === 'away' ? ' It will catch up when it can.' : '');
    if (!here) return 'This browser will not keep anything for the game, so this career lasts only until the page is closed.' + (file ? ' Save it to a file to keep it.' : '');
    if (c && c.state === 'looking') return 'Saved in this browser as you go.';
    if (FL.Host.framed) return 'Saved in this browser only, as you go.' + (file ? ' A file is the way to keep it safe or take it elsewhere.' : '');
    return 'Saved in slot ' + slot + ' by itself as you go.';
  };
  /* The same about all of them, for under the list. Nothing to add when
     the game is simply open in a browser that keeps things. */
  O.keptAll = function () {
    var c = FL.Cloud, here = S.lasting(), file = FL.Host.canSave();
    if (c && c.state === 'on') return 'Careers are saved in this browser as you go, and a copy of each is kept online for your Claude account, so they follow you to another browser or device.' + (file ? ' A file is yours whatever happens.' : '');
    if (c && c.state === 'looking') return 'Looking for copies kept online for your Claude account\u2026';
    if (!here) return 'This browser will not keep anything for the game, so careers last only until the page is closed.' + (file ? ' Save one to a file to keep it.' : '');
    if (FL.Host.framed) return 'Careers are saved in this browser only.' + (file ? ' Save one to a file to keep it safe or to take it elsewhere.' : ' Clearing the browser\u2019s data would lose them.');
    return '';
  };

  /* ---------- The frame ---------- */

  O.IDLE = { frame: function () { /* the office covers the pitch, so nothing is drawn */ } };

  O.enter = function (w, slot) {
    O.w = w; O.slot = slot || O.slot; O.at = 'home'; O.see = {}; O.busy = false;
    // from here on the copy in this browser is the one being played, whatever turns up elsewhere
    if (FL.Cloud) FL.Cloud.open = O.slot;
    // something about this career that has to be said before anything else
    var m = w.news.filter(function (q) { return q.show && !q.read; }).pop();
    if (m) { O.see.home = { m: m.i }; m.read = 1; }
    O.show(); if (m) O.sight();
  };
  O.show = function () {
    FL.app.scene = O.IDLE; FL.app.input.enabled = false; FL.app.input.release(); FL.Hud.board = null;
    O.node = el('div.office', { 'aria-label': 'Office' }); UI.show(O.node); O.paint(); UI.focus(O.node.querySelector('.go'));
  };

  function shade(h) { var n = parseInt(h.slice(1), 16), l = (0.30 * (n >> 16) + 0.59 * (n >> 8 & 255) + 0.11 * (n & 255)) / 255; return l > 0.52 ? '#10151f' : '#ffffff'; }

  /* The date, set in lamps like the scoreboard at the ground. */
  O.clock = function () {
    var q = W.date(O.w.day), t = q.wd + ' ' + q.d + ' ' + q.m, w = FL.textWidth('WWW 00 WWW'), c = el('canvas.clock', { role: 'img', 'aria-label': t + ' ' + q.y }), x;
    c.width = w + 6; c.height = 13; x = c.getContext('2d'); x.fillStyle = '#05080f'; x.fillRect(0, 0, c.width, c.height);
    x.fillStyle = '#141c2c'; for (var i = 3; i < c.width - 3; i += 2) for (var j = 3; j < 10; j += 2) x.fillRect(i, j, 1, 1);
    FL.text(x, t, 3 + Math.floor((w - FL.textWidth(t)) / 2), 3, '#ffd84a');
    return c;
  };
  O.ahead = function () {
    var w = O.w, c = w.you.club, f = c >= 0 && C.next(w, c), n;
    if (c < 0) return 'Looking for a club';
    if (!f) return C.window(w) ? 'Window shuts in ' + UI.count(C.shuts(w), 'day') : 'No match fixed';
    n = f.d - w.day; return (f.h === c ? 'v ' : 'at ') + W.name(w, f.h === c ? f.a : f.h) + (n ? n === 1 ? ' tomorrow' : ' in ' + n + ' days' : ' today');
  };
  O.nextWord = function () { var w = O.w; return O.busy ? 'Stop' : O.opened() ? O.startWord() : N.must(w).length ? 'Answer first' : K.mine(w) ? 'Match day' : 'Continue'; };

  function top() {
    var w = O.w, c = w.you.club, q = W.mine(w), k = c >= 0 && W.club(w, c);
    return el('header.topbar',
      el('button.badge', { style: c >= 0 ? 'background:' + k.kit.shirt + ';color:' + shade(k.kit.shirt) : '', onclick: function () { O.go('club'); }, 'data-key': 'badge' }, c >= 0 ? FL.crest(k, 44) : null, el('span', el('strong', c >= 0 ? k.name : w.you.f + ' ' + w.you.l), el('small', c >= 0 ? O.where(c) : 'Out of work'))),
      el('div.when', O.clock(), el('small', O.ahead())),
      c >= 0 ? el('dl.purse', el('div', el('dt', 'To spend'), el('dd', UI.money(Y.pot(w))))) : el('div.purse'),
      UI.narrow() ? null : go(''));
  }
  /* On with the calendar. On a phone it has a line of its own and says what is next. */
  function go(what) {
    var w = O.w, c = w.you.club, f = c >= 0 && C.next(w, c);
    return el('button.go' + (f && f.d === w.day && !N.must(w).length ? '.now' : ''), { onclick: O.next, 'data-key': 'go', 'data-first': true }, el('span', O.nextWord()), what ? el('small', what) : null);
  }

  /* The menu: four places, along the bottom on a phone, where a thumb reaches.
     The team has its pages as tabs at the top. The others are hubs: a front page
     with a line for each page behind it, and that is where they always open. */
  var PLACES = [{ t: 'Home', p: ['home', 'matches', 'news'], hub: true }, { t: 'Team', p: ['squad', 'tactics', 'academy'] }, { t: 'Transfers', p: ['market'], hub: true }, { t: 'Club', p: ['club', 'money', 'history', 'identity'], hub: true }];
  function shut(n) { return O.pages[n].job && O.w.you.club < 0; }
  function places() {
    var un = O.w.news.filter(function (m) { return O.waiting(O.w, m); }).length;
    return el('nav.rail', { 'aria-label': 'Office' }, PLACES.map(function (q) {
      var on = q.p.indexOf(O.at) >= 0, open = q.p.filter(function (n) { return !shut(n); });
      if (on) q.last = q.hub ? q.p[0] : O.at;
      return el('button' + (on ? '.on' : ''), { onclick: function () { O.go(on || open.indexOf(q.last) < 0 ? open[0] : q.last); }, 'data-key': 'nav-' + q.t, disabled: !open.length, 'aria-current': on ? 'page' : undefined }, q.t, q.t === 'Home' && un ? el('b', un) : q.t === 'Team' && O.newBoys(O.w) ? el('b', O.newBoys(O.w)) : null);
    }), UI.narrow() ? null : el('button.quiet', { onclick: O.menu, 'data-back': true, 'data-key': 'menu' }, 'Menu'));
  }
  /* Over the page: the tabs of its place, or on a page behind a hub the way
     back and where you are. */
  function within() {
    var q = PLACES.filter(function (x) { return x.p.indexOf(O.at) >= 0; })[0], t;
    if (!q.hub) return el('div.within', UI.tabs(q.p.map(function (n) { return { v: n, t: O.pages[n].t, n: n === 'academy' && O.newBoys(O.w) || undefined }; }), O.at, function (n) { O.go(n); }, q.t));
    t = O.at !== q.p[0] ? O.pages[O.at].t : O.at === 'market' ? O.part() : '';
    return t ? el('div.within', el('div.from', el('button', { onclick: function () { O.go(q.p[0]); }, 'data-key': 'back-' + q.p[0] }, '\u2039 ' + q.t), el('h1', t))) : null;
  }

  O.paint = function () {
    if (!O.node) return;
    var moved = O.shown !== O.at;
    UI.redraw(O.node, draw, function () { return moved ? O.node.querySelector('.rail .on') : null; });
  };
  function draw() {
    var w = O.w, old = O.node.querySelector('.page'), y = old && O.shown === O.at ? old.scrollTop : 0, page, n;
    if (O.pages[O.at].job && w.you.club < 0) O.at = 'home';
    var slim = UI.narrow();
    UI.clear(O.node); O.node.classList.toggle('phone', slim);
    O.node.append(top(), places(), page = el('main.page.' + O.at));
    if (slim) O.node.insertBefore(go(O.ahead()), O.node.querySelector('.rail'));
    page.append(within() || '');
    page.append(O.pages[O.at].draw(w, O.see[O.at] || (O.see[O.at] = {})));
    page.scrollTop = y;
    // a long list of matches opens at the next one
    if (O.shown !== O.at && (n = page.querySelector('tr.next'))) page.scrollTop = Math.max(0, n.getBoundingClientRect().top - page.getBoundingClientRect().top - page.clientHeight * 0.45);
    O.shown = O.at;
  }
  O.go = function (name, see) {
    // Transfers opens at its front page, whatever was open behind it
    if (name === 'market') see = Object.assign({ tab: '' }, see);
    O.busy = false; O.at = name; if (see) { O.see[name] = Object.assign(O.see[name] || {}, see); if (see.tab !== undefined) O.shown = ''; } O.paint();
  };
  /* Settings a screen keeps while the office is open. */
  O.set = function (k, v) { (O.see[O.at] || (O.see[O.at] = {}))[k] = v; if (k === 'tab') O.shown = ''; O.paint(); };

  /* ---------- Moving the calendar on ---------- */

  O.next = function () {
    var w = O.w, m = N.must(w)[0];
    if (O.busy) { O.busy = false; return; }
    if (O.opened()) { O.start(m); return; }
    if (m) { O.read(m.i); return; }
    if (K.mine(w)) { O.matchday(); return; }
    O.busy = true; O.mark = w.nn; if (O.see.home) O.see.home.m = 0; O.paint(); setTimeout(tick, 30);
  };
  function tick() {
    var w = O.w, e, t0 = Date.now(), c;
    if (!O.busy || !O.node) { O.halt(null); return; }
    try { e = K.day(w); } catch (x) { O.busy = false; O.paint(); UI.toast('Something went wrong: ' + x.message); throw x; }
    if (e) { O.halt(e); return; }
    c = O.node.querySelector('.when'); if (c) { UI.clear(c); c.append(O.clock(), el('small', O.ahead())); }
    c = O.node.querySelector('.go small'); if (c) c.textContent = O.ahead();
    setTimeout(tick, Math.max(4, 46 - (Date.now() - t0)));
  }
  /* Something to see: stop, and open the newest thing that asked for it. */
  O.halt = function (e) {
    var w = O.w, m = null, i;
    O.busy = false;
    for (i = w.news.length - 1; i >= 0 && w.news[i].i >= (O.mark || 0); i--) if (w.news[i].stop && !w.news[i].done && !w.news[i].read) m = w.news[i];
    if (e && e.k === 'must') m = e.m;
    if (e) { O.at = 'home'; if (m) { O.see.home = O.see.home || {}; O.see.home.m = m.i; m.read = 1; } }
    O.paint(); O.keep(); UI.focus(O.node.querySelector('.go')); if (e && m) O.sight();
    if (e && e.k === 'match') O.matchday();
  };

  /* ---------- Menu ---------- */

  O.menu = function () {
    var w = O.w;
    // drawn again when it is learnt where things can be kept, so both parts are asked each time
    O.sheet('Menu', function () { return [el('p.dim', S.about(w).text + '. ' + O.kept(O.slot)), UI.choice({ label: 'Match difficulty', list: FL.LEVELS, get: function () { return w.level; }, set: function (v) { w.level = v; O.keep(); } })]; }, function () { return [
      el('button.primary', { onclick: O.shut, 'data-back': true, 'data-first': true }, 'Back to the office'), el('button', { onclick: function () { O.keep(true); if (FL.Cloud) FL.Cloud.flush(); UI.toast(O.keepE || 'Saved.'); } }, 'Save now'), FL.Host.canSave() ? el('button', { onclick: function () { O.download(w); } }, 'Save to a file') : null,
      el('button', { onclick: FL.Menus.controls }, 'Controls'), el('button', { onclick: FL.Menus.options }, 'Options'), el('button', { onclick: O.leave }, 'Quit to title')]; }, '.menu').parentNode.live = true;
  };
  O.leave = function () { O.keep(true); if (FL.Cloud) { FL.Cloud.open = 0; FL.Cloud.flush(); } O.node = null; O.w = null; FL.Menus.title(); };
  /* A file of the career, for the player to keep. How it reaches them
     depends on where the game is running (ui/host.js). */
  O.download = function (w) {
    FL.Host.save('floodlit-' + (w.you.f + '-' + w.you.l).toLowerCase().replace(/[^a-z0-9]+/g, '-') + '-' + W.when(w.day, true).slice(4).replace(/ /g, '-').toLowerCase() + '.json', S.toFile(w)).then(function (say) { if (say) UI.toast(say); });
  };

  O.load = function (slot) {
    var w; try { w = S.load(slot); } catch (e) { UI.ask({ title: 'That career will not open', text: e.message + '\nIf you saved it to a file, you can bring it back from there.' }); return; }
    if (w) O.enter(w, slot);
  };
  O.slots = function () {
    O.sheet('Careers', function (box) {
      var cl = FL.Cloud, odd = {}, note = O.keptAll();
      if (cl) cl.clashes().forEach(function (c) { odd[c.slot] = c; });
      return [el('div.slots', S.list().map(function (q) {
        // c: this one and the copy kept online have each moved on without the other
        var c = odd[q.slot], online = cl && !q.empty && cl.word(q.slot);
        return el('div.slot', q.empty ? null : q.club >= 0 ? FL.crest(FL.CLUBS[q.club], 40) : el('span'), el('div', el('strong', q.empty ? 'Empty' : q.name), q.empty ? null : el('small.dim', q.text.replace(q.name + ', ', '')), c ? el('small.warn', 'Not the same as the copy kept online') : null),
          q.empty ? el('button', { onclick: function () { O.create(q.slot); } }, 'New career') : [c ? el('button.primary', { onclick: function () { O.clash(c); } }, 'Choose') : null, el('button' + (c ? '' : '.primary'), { onclick: function () { O.load(q.slot); } }, 'Load'),
            !c && FL.Host.canSave() ? el('button', { onclick: function () { try { O.download(S.load(q.slot)); } catch (e) { UI.toast(e.message); } } }, 'To a file') : null,
            el('button', { onclick: function () { UI.ask({ title: 'Delete this career?', text: q.text + '\n' + (c ? 'The copy kept online is a different one, and will take its place here.' : (online ? 'The copy kept online goes with it. ' : '') + 'It cannot be brought back unless you have saved it to a file.'), options: [{ t: 'Keep it', v: false, back: true, primary: true }, { t: 'Delete', v: true }] }, function (y) { if (y) { S.remove(q.slot); box.paint(); } }); } }, 'Delete')]);
      })), note ? el('p.dim.kept', note) : null];
    }, [el('button', { onclick: O.upload }, 'Bring one in from a file'), el('button', { onclick: function () { UI.show(null); FL.Menus.title(); }, 'data-back': true }, 'Back')], '.mid').parentNode.live = true;
  };
  /* The copy here and the copy kept online have each been played on, or
     are two careers that happen to share a slot. Only the player can say
     which is wanted; until they do, neither is touched. */
  O.clash = function (c) {
    var room = !!S.vacant(), when = function (at) { var d = new Date(at); return isNaN(d) ? '' : ' (saved ' + d.toLocaleString([], { day: 'numeric', month: 'short', hour: '2-digit', minute: '2-digit' }) + ')'; };
    UI.ask({ title: 'Which one do you want?', text: 'In this browser: ' + c.here.text + when(c.here.at) + '\nKept online: ' + c.there.text + when(c.there.at) + '\nThey are not the same, and neither is just an older copy of the other.' + (room ? '' : ' To keep both, delete a career first.'),
      options: [room ? { t: 'Keep both', v: 'both', primary: true } : null, { t: 'This browser\u2019s', v: 'here' }, { t: 'The online one', v: 'there' }, { t: 'Decide later', v: '', back: true, primary: !room }].filter(Boolean) }, function (v) {
      if (!v) return;
      FL.Cloud.settle(c.slot, v).then(function (e) { UI.toast(e ? O.WHY[e] || O.WHY.away : v === 'both' ? 'Kept both.' : v === 'here' ? 'Kept this browser\u2019s.' : 'Kept the online one.'); FL.Menus.refresh(); });
    });
  };
  O.upload = function () {
    var f = el('input', { type: 'file', accept: '.json,application/json', onchange: function () {
      if (!f.files[0]) return;
      f.files[0].text().then(function (t) {
        var w = S.fromFile(t), slot = S.vacant();
        if (!slot) { UI.ask({ title: 'All three slots are full', text: 'Delete a career first, then bring this one in.' }); return; }
        O.enter(w, slot); O.keep(true); UI.toast('Brought in ' + S.about(w).name + '.');
      }).catch(function (e) { UI.ask({ title: 'That file will not open', text: e.message }); });
    } });
    f.click();
  };

  /* ---------- Faces ---------- */

  O.face = function (p, kit, size) { return FL.face(p, W.age(O.w, p), kit, size); };
  /* Choosing your own: a big one, a row to pick from, and the colours of the skin
     and hair. look is changed as you go; paint(kit) puts another shirt on. */
  O.facepick = function (look, kit) {
    var pick = { big: el('div.pickface'), row: el('div.facepick', { role: 'group', 'aria-label': 'Your face' }) }, all = [], i;
    pick.paint = function (k) {
      kit = k || kit; UI.clear(pick.big).append(FL.bossFace(look, kit, 128));
      all.forEach(function (b, n) { b.classList.toggle('on', n === look.face); b.setAttribute('aria-pressed', String(n === look.face)); UI.clear(b).append(FL.bossFace(Object.assign({}, look, { face: n }), kit, 64)); });
    };
    // the chosen one in sight
    pick.show = function () { var b = all[look.face]; pick.row.scrollLeft = b.offsetLeft - pick.row.offsetLeft - (pick.row.clientWidth - b.offsetWidth) / 2; };
    function one(n) { return el('button', { 'aria-label': 'Face ' + (n + 1), 'data-key': 'face-' + n, onclick: function () { look.face = n; pick.paint(); } }); }
    function part(label, k, names) { return UI.choice({ label: label, list: names.map(function (t, v) { return { v: v, t: t }; }), get: function () { return look[k]; }, set: function (v) { look[k] = v; pick.paint(); } }); }
    for (i = 0; i < FL.BOSSES.n; i++) all.push(one(i));
    pick.row.append.apply(pick.row, all);
    pick.skin = part('Skin', 'skin', ['Fair', 'Light', 'Tan', 'Brown', 'Dark']); pick.hair = part('Hair colour', 'hair', ['Black', 'Brown', 'Sandy', 'Blond', 'Red', 'Grey']);
    pick.paint(); return pick;
  };

  /* ---------- Starting out ---------- */

  /* What you called yourself last time. It is kept with the options, and where
     those do not last the newest career still knows. */
  function called() {
    var p = FL.options, last = S.latest(), n = last && last.name ? last.name.split(' ') : [];
    return p.first && p.last ? [p.first, p.last] : n.length > 1 ? [n[0].slice(0, 14), n.slice(1).join(' ').slice(0, 14)] : ['Alex', 'Marsh'];
  }
  O.create = function (slot) {
    var was = called(), boxes = {}, o = { f: was[0], l: was[1], look: { skin: 1, hair: 0, style: 0, face: 0 }, club: 20, level: FL.options.level, seed: String(Date.now()) }, pick, list, lands, info = el('div.clubinfo');
    slot = slot || S.vacant();
    if (!slot) { UI.ask({ title: 'All three slots are full', text: 'Delete a career to make room for a new one.', options: [{ t: 'Show my careers', v: 1, primary: true }, { t: 'Back', v: 0, back: true }] }, function (v) { if (v) O.slots(); }); return; }
    pick = O.facepick(o.look, FL.CLUBS[o.club].kit);
    function field(label, k) { return el('label.field', label, boxes[k] = el('input', { value: o[k], maxlength: '14', autocomplete: 'off', spellcheck: 'false', oninput: function (e) { o[k] = e.target.value; } })); }
    // out of the same made-up names as the players, from any country
    function anyName() { var r = new FL.Rng(Math.random() + ' ' + Date.now()), n = FL.makeName(r, r.pick(FL.NATIONS)); boxes.f.value = o.f = n.first; boxes.l.value = o.l = n.last; }
    function paintClub() {
      var c = FL.CLUBS[o.club], far = c.division < 0, same = FL.CLUBS.filter(function (q) { return far ? q.nation === c.nation : q.division === c.division; }), n = same.filter(function (q) { return q.level > c.level; }).length + 1, riv = W.rival(c.id);
      UI.clear(info).append(el('div.clubhead', FL.crest(c, 64), el('div', el('h3', c.name), el('p.dim', c.nick + ', ' + c.ground))), O.facts([far ? ['League', FL.LEAGUES[c.nation]] : ['Division', ['First', 'Second', 'Third'][c.division]], ['Size', UI.stars((c.level - 50) / 5.8)], ['Expected to finish', UI.nth(n) + (far ? ' of ' + same.length : '')], riv >= 0 ? ['Rivals', FL.CLUBS[riv].name] : null]),
        el('p', far ? (n === 1 ? 'The biggest club in the country. They expect the title.' : n <= Math.ceil(same.length / 3) ? 'One of the big clubs there. They expect trophies, and soon.' : n > same.length * 2 / 3 ? 'One of the small clubs there, with little money. Nobody expects much.' : 'A club in the middle. Room to grow.') + ' One division of ' + same.length + ': nobody goes down.' + (FL.OVERSEAS[c.nation] ? ' Clubs from here do not play in the European Cup.' : '')
          : c.division > 1 ? 'A small club with little money. Hard work, and nobody expects much.' : c.division ? 'Room to grow. A good season could take them up.' : c.level < 73 ? 'An established First Division side.' : 'One of the big clubs. They expect trophies, and soon.'));
      list.querySelectorAll('button').forEach(function (b) { b.classList.toggle('on', +b.dataset.c === o.club); }); pick.paint(c.kit);
    }
    // one country's clubs at a time: at home the three divisions, abroad the one league, the biggest first
    function paintList(land) {
      var one = function (c) { return el('button', { 'data-c': c.id, onclick: function () { o.club = c.id; paintClub(); } }, FL.crest(c, 26), el('span', c.name)); };
      UI.clear(list).append.apply(list, land === FL.HOME ? [].concat.apply([], [2, 1, 0].map(function (d) { return [el('h3', C.SHORT['L' + d])].concat(FL.CLUBS.filter(function (c) { return c.division === d; }).map(one)); }))
        : [el('h3', FL.LEAGUES[land])].concat(FL.CLUBS.filter(function (c) { return c.nation === land; }).sort(function (a, b) { return b.level - a.level || a.id - b.id; }).map(one)));
    }
    // another country: start with a club from the middle of its league
    function country(land) { var l = FL.CLUBS.filter(function (c) { return c.nation === land; }).sort(function (a, b) { return b.level - a.level || a.id - b.id; }); o.club = land === FL.HOME ? 20 : l[l.length >> 1].id; paintList(land); paintClub(); }
    list = el('div.clubpick');
    lands = el('label.field.country', 'Country', UI.select(C.lands().map(function (n) { return { v: n, t: n }; }), FL.HOME, country, 'Country'));
    paintList(FL.HOME);
    function go() {
      o.f = o.f.trim() || 'Alex'; o.l = o.l.trim() || 'Marsh';
      // a career kept elsewhere may have arrived in the slot while this was being filled in
      if (S.raw(slot)) slot = S.vacant();
      if (!slot) { UI.ask({ title: 'All three slots are full', text: 'Delete a career to make room for a new one.' }); return; }
      var w = K.create({ seed: o.seed, first: o.f, last: o.l, look: o.look, club: o.club, level: o.level });
      FL.options.first = o.f; FL.options.last = o.l; FL.keepOptions();
      O.enter(w, slot); O.keep(true);
      var m = w.news[0]; if (m) O.read(m.i);
    }
    UI.show(el('div.overlay.over', el('section.sheet.wide.newcareer', { 'aria-label': 'New career' }, el('h2', 'New career'), el('div.start', el('div.you', pick.big, pick.row, field('First name', 'f'), field('Last name', 'l'), el('button.small.anyname', { onclick: anyName, 'data-key': 'anyname' }, 'Random name'), el('div.options', pick.skin, pick.hair, UI.choice({ label: 'Match difficulty', list: FL.LEVELS, get: function () { return o.level; }, set: function (v) { o.level = v; } }))), el('div.pickclub', lands, list), info),
      el('div.actions', el('button.primary', { onclick: go, 'data-first': true }, 'Start'), el('button', { onclick: function () { UI.close(); }, 'data-back': true }, 'Back')))), true);
    paintClub(); pick.show();
  };
})(typeof window !== 'undefined' ? window : globalThis);
