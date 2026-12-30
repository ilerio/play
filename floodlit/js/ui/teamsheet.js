/* The team sheet: eleven shirts on a pitch, the bench, and how the side is
   told to play. The same sheet is used in a match and in the club office, so
   it talks to a small model rather than to either of them.

   model:
     kit, keeper          shirts to draw
     slots()              the formation's slots
     men(), bench(), rest()   lists of { id, name, num, pos, cond, tags:[text], off:reason } or null
     fit(man, slotIndex)  his rating there, or with -1 in his own position: the one on his page
     today(man, slotIndex)  how he will play today when that differs, and why
     swap(a, b)           a, b: { z: 'xi' | 'bench' | 'rest', i }. Returns a reason when it is not allowed
     tac(), set(change)   the tactics and a way to change them
     note()               a line under the bench
     profile(man)         optional: open his page
     hold()               optional, goes with profile: remember the side as it is, and return a way back to it
     captain(), setCaptain(id)   optional
     auto()               optional: pick the side for me */
(function (root) {
  'use strict';
  var FL = root.FL = root.FL || {};
  var UI = FL.UI, el = UI.el;

  FL.TeamSheet = function (model) {
    var pick = null, pitch = el('div.pitch'), side = el('div.spare'), info = el('div.maninfo', { 'aria-live': 'polite' }), plan = el('div.plan'), node = el('div.team', el('div.teamleft', pitch, info), side, plan);

    function list(z) { return z === 'xi' ? model.men() : z === 'bench' ? model.bench() : model.rest(); }
    function same(a, b) { return a && b && a.z === b.z && a.i === b.i; }

    function press(at) {
      var why;
      if (!pick) { if (list(at.z)[at.i] || at.z === 'xi') pick = at; paint(at); return; }
      if (same(pick, at)) { pick = null; paint(at); return; }
      why = pick.z !== 'xi' && at.z !== 'xi' && !(pick.z !== at.z) ? 'move' : model.swap(pick, at);
      if (why === 'move') { pick = at; paint(at); return; }
      if (why) UI.toast(why); else pick = null;
      paint(at);
    }

    /* Two quick presses on a man open his page. The first has picked him by
       then, or swapped him with the one picked before, so that is taken back.
       It goes by where the finger was, not by what it hit: picking a man can
       move the lists under it. The keys have no place, so they do not count. */
    var TWICE = 400, NEAR = 24, last = null;
    function tap(at, e) {
      var man = model.profile && e.detail ? list(at.z)[at.i] : null;
      last = man ? { man: man, t: e.timeStamp, x: e.clientX, y: e.clientY, back: model.hold() } : null;
      press(at);
    }
    node.addEventListener('click', function (e) {
      var q = last; last = null;
      if (!q || !e.detail || e.timeStamp - q.t > TWICE || Math.abs(e.clientX - q.x) > NEAR || Math.abs(e.clientY - q.y) > NEAR) return;
      e.stopPropagation(); e.preventDefault();
      q.back(); pick = null; paint(); model.profile(q.man);
    }, true);

    function tone(v, man) { var own = model.fit(man, -1); return v >= own - 3 ? 'good' : v >= own - 9 ? 'mid' : 'bad'; }

    function shirt(man, i, slot) {
      var at = { z: 'xi', i: i }, chosen = pick && list(pick.z)[pick.i], trial = chosen && !same(pick, at) ? model.fit(chosen, i) : 0, v = man ? model.fit(man, i) : 0;
      var b = el('button.man' + (same(pick, at) ? '.on' : '') + (man ? '' : '.gap') + (man && man.off ? '.off' : ''), { style: 'left:' + (50 + slot[2] * 43) + '%;top:' + (i ? 79 - slot[1] * 67 : 93) + '%', onclick: function (e) { tap(at, e); }, 'data-at': 'xi' + i, 'aria-label': man ? slot[4] + ', ' + man.name + ', ' + v : slot[4] + ', empty' },
        el('span.shirt', FL.shirt(i ? model.kit : model.keeper), el('b', man ? man.num : '')),
        el('span.who', man ? man.name : 'Empty'),
        el('span.val', el('i', slot[4]), man ? el('b.' + tone(v, man), v) : null, trial ? el('em.' + tone(trial, chosen), '\u2192' + trial) : null));
      if (man) b.append(UI.bar(man.cond, UI.tone(man.cond, 75, 55)));
      if (man && man.tags && man.tags.length) b.append(el('span.tag', man.tags[0]));
      return b;
    }

    function row(man, z, i) {
      var at = { z: z, i: i }, slot = pick && pick.z === 'xi' ? pick.i : -1, v = model.fit(man, slot);
      return el('button.sparerow' + (same(pick, at) ? '.on' : '') + (man.off ? '.off' : ''), { onclick: function (e) { tap(at, e); }, 'data-at': z + i },
        el('span.pos', man.pos), el('span.name', man.name, man.off || (man.tags && man.tags.length) ? el('small', man.off || man.tags[0]) : null), UI.bar(man.cond, UI.tone(man.cond, 75, 55)), el('b.' + (slot >= 0 ? tone(v, man) : 'mid'), v));
    }

    function paint(at) { UI.redraw(node, draw); if (at) UI.focus(node.querySelector('[data-at="' + at.z + at.i + '"]')); }
    function draw() {
      var men = model.men(), slots = model.slots(), bench = model.bench(), rest = model.rest ? model.rest() : [];
      UI.clear(pitch); UI.clear(side);
      pitch.append(el('div.lines'));
      slots.forEach(function (s, i) { pitch.append(shirt(men[i], i, s)); });
      side.append(el('h3', 'Bench'));
      bench.forEach(function (m, i) { side.append(row(m, 'bench', i)); });
      if (!bench.length) side.append(el('p.dim', 'Nobody left.'));
      if (rest.length) { side.append(el('h3', 'Not in the squad')); rest.forEach(function (m, i) { side.append(row(m, 'rest', i)); }); }
      if (model.note && model.note()) side.append(el('p.dim', model.note()));
      paintInfo(); paintPlan();
    }

    function paintInfo() {
      var man = pick && list(pick.z)[pick.i], slot = pick && pick.z === 'xi' ? model.slots()[pick.i] : null, r, now, away;
      UI.clear(info);
      if (!man) { info.append(el('p.dim', 'Pick a man, then pick who or where to swap him with.' + (model.profile ? ' Tap a man twice for his page.' : ''))); if (model.auto) info.append(el('div.actions', el('button', { onclick: function () { model.auto(); pick = null; paint(); } }, 'Pick the best side'))); return; }
      info.append(el('div.infoline', el('strong', man.name), el('span.dim', FL.POS_NAME[man.pos] + (man.alt ? ', also ' + FL.POS_NAME[man.alt].toLowerCase() : '')), el('span.dim', 'Condition ' + Math.round(man.cond) + '%')));
      away = slot && slot[0] !== man.pos; now = model.today(man, slot ? pick.i : -1);
      if (away || now) info.append(el('p.dim', 'Rated ' + model.fit(man, -1) + (away ? ', ' + model.fit(man, pick.i) + ' in this position' : '') + (now ? ', but plays like a ' + now.v + ' today: ' + now.why.join(', ') : '') + '.'));
      if (slot) {
        r = FL.Tactics.ROLES[slot[0]];
        info.append(UI.choice({ label: 'Role', list: r.map(function (q, n) { return { v: n ? q.k : '', t: q.name, say: q.say }; }), get: function () { var k = model.tac().roles[pick.i]; return r.some(function (q, n) { return n && q.k === k; }) ? k : ''; }, set: function (v) { var l = model.tac().roles.slice(); l[pick.i] = v; model.set({ roles: l }); } }));
      }
      if (model.profile) info.append(el('div.actions', el('button', { onclick: function () { model.profile(man); } }, 'Open his page')));
    }

    function named(list) { return list.map(function (o) { return { v: o.v, t: o.name, say: o.say }; }); }
    function paintPlan() {
      var t = model.tac();
      UI.clear(plan);
      function pickOne(label, key, list) { return UI.choice({ label: label, list: named(list), get: function () { return model.tac()[key]; }, set: function (v) { var c = {}; c[key] = v; model.set(c); if (key === 'formation') { pick = null; paint(); } } }); }
      plan.append(el('h3', 'How we play'),
        UI.choice({ label: 'Formation', list: Object.keys(FL.FORMATIONS).map(function (f) { return { v: f, t: f }; }), get: function () { return t.formation; }, set: function (v) { model.set({ formation: v }); pick = null; paint(); } }),
        pickOne('Approach', 'mentality', FL.Tactics.MENTALITY), pickOne('Pressing', 'press', FL.Tactics.PRESS), pickOne('Tempo', 'tempo', FL.Tactics.TEMPO), pickOne('Width', 'width', FL.Tactics.WIDTH), pickOne('Style', 'counter', FL.Tactics.STYLE));
      plan.append(el('h3', 'Set pieces'));
      [['corner', 'Corners', function (a) { return a.passing; }], ['freekick', 'Free kicks', function (a) { return (a.shooting + a.passing) / 2; }], ['penalty', 'Penalties', function (a) { return a.shooting; }]].forEach(function (q) {
        var men = model.men(), l = [{ v: -1, t: 'Best available' }];
        men.forEach(function (m, i) { if (m && i) l.push({ v: i, t: m.name + ' ' + Math.round(q[2](m.attrs)) }); });
        plan.append(UI.choice({ label: q[1], list: l, get: function () { return model.tac().takers[q[0]]; }, set: function (v) { var k = Object.assign({}, model.tac().takers); k[q[0]] = v; model.set({ takers: k }); } }));
      });
      if (model.captain) plan.append(UI.choice({ label: 'Captain', list: model.men().filter(Boolean).map(function (m) { return { v: m.id, t: m.name }; }), get: model.captain, set: model.setCaptain }));
      if (model.extra) plan.append(model.extra());
    }

    paint();
    return { node: node, paint: paint };
  };

  /* Changes made while one of your attacks is being played. The men in it have
     to stay who they are until it is over, or a goal would go to somebody who
     was not there. So this is a copy of the side to make the changes to, which
     remembers them and makes them in the real story afterwards. */
  FL.TeamSheet.Later = function (story, t) {
    var was = story.sides[t], copy = function (m) { return m && Object.assign({}, m, { was: m }); };
    this.real = story; this.t = t; this.list = [];
    this.sides = []; this.sides[t] = Object.assign({}, was, { men: was.men.map(copy), bench: was.bench.map(copy), gone: was.gone.slice() });
    this.min = story.min;
  };
  var L = FL.TeamSheet.Later.prototype, S = FL.Story.prototype;
  L.news = function () { return false; }; L.rate = function () {};
  L.swap = function (t, i, on) { var off = this.sides[t].men[i]; if (S.swap.call(this, t, i, on)) this.list.push({ off: off.was, on: on.was }); };
  L.trade = function (t, i, j) { var m = this.sides[t].men; this.list.push({ a: m[i] && m[i].was, b: m[j] && m[j].was, i: i, j: j }); S.trade.call(this, t, i, j); };
  L.setup = function (t, c) { this.list.push({ tac: c }); S.setup.call(this, t, c); };
  L.apply = function () {
    var s = this.real, t = this.t, side = s.sides[t];
    this.list.forEach(function (q) {
      if (q.tac) { s.setup(t, q.tac); return; }
      // somebody may have been sent off in the meantime
      if (q.on) { var n = side.men.indexOf(q.off); if (n >= 0) s.swap(t, n, q.on); return; }
      var i = q.a ? side.men.indexOf(q.a) : q.i, j = q.b ? side.men.indexOf(q.b) : q.j;
      if (i >= 0 && j >= 0) s.trade(t, i, j);
    });
  };

  /* A model for a side in the middle of a match. */
  FL.TeamSheet.live = function (story, t, kit, keeper) {
    var s = story.sides[t];
    function man(m) { return m && { id: m.def.id, name: m.def.last, num: m.def.num, pos: m.def.pos, alt: m.def.alt, attrs: m.def.attrs, cond: m.cond, src: m, tags: m.yellow ? ['Booked'] : m.goals ? [UI.count(m.goals, 'goal')] : [] }; }
    function there(m, i) { return i < 0 ? [m.pos] : s.slots[i]; }
    return {
      kit: kit, keeper: keeper,
      slots: function () { return s.slots; }, men: function () { return s.men.map(man); }, bench: function () { return s.bench.map(man); },
      fit: function (m, i) { return FL.Lineup.rating(m.src.def, there(m, i)); },
      today: function (m, i) { return FL.Lineup.today(m.src.def, m.src.cond, there(m, i)); },
      swap: function (a, b) {
        if (a.z === 'bench') { var q = a; a = b; b = q; }
        if (a.z === 'xi' && b.z === 'xi') { story.trade(t, a.i, b.i); return ''; }
        if (!s.men[a.i]) return 'You cannot replace a man who has been sent off.';
        if (s.subs >= 5) return 'All five changes are used.';
        story.swap(t, a.i, s.bench[b.i]);
        return '';
      },
      tac: function () { return s.tac; }, set: function (c) { story.setup(t, c); },
      note: function () { return s.subs >= 5 ? 'All five changes used.' : UI.count(5 - s.subs, 'change') + ' left.'; }
    };
  };
})(typeof window !== 'undefined' ? window : globalThis);
