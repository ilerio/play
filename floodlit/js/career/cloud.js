/* A second home for careers. The browser's own store (save.js) is quick and
   needs no connection, but it belongs to one browser on one machine and can
   be emptied without asking. Given a store that belongs to the person
   instead, this keeps a copy of every career there too, and when the game is
   opened somewhere else it brings across whichever copy is newer.

   Nothing here draws anything, and nothing here knows whose store it is
   (ui/host.js does). It is handed something with doc(path), whose get(),
   set(body) and delete() each answer with a promise, and a path to keep
   things under.

   What is kept for slot 2, as an example:
     s2          { v, k, at, line, set, n, o }   which copy is the newest
     s2a0, s2a1  { k, t }                        the save, in parts, in one of
     s2b0, ...                                   two sets
   k is a stamp made up for each copy. A new copy is written into the set
   that is not in use and s2 is changed last, so a copy cut off half-way
   leaves the one before it whole; then the old set is cleared away. o is how
   many parts may still lie in the other set. A career that is deleted leaves
   { v, k, at, gone: the stamp it had } behind, so that another machine knows
   to forget it too and does not put it back.

   Beside each slot in the browser are two notes: base, the stamp of the copy
   in the store that this one last matched, and gone, the stamp of a copy
   deleted here. They are how "newer here" is told from "newer there", and
   both from "each has moved on without the other", which is the one case a
   person has to settle. */
(function (root) {
  'use strict';
  var FL = root.FL = root.FL || {};
  var S = FL.Saves, C = FL.Cloud = { state: 'off', open: 0, slots: {}, onChange: null, db: null, root: '', dead: false, seen: 0 };

  C.PART = 200000;        // characters to a part: a document may be 256 KiB
  var MOST = 8;           // parts to a save; the biggest seen needs two
  var WAIT = 6000;        // after a save, this long for another before copying it
  var GAP = 25000;        // and no more often than this while the saving goes on
  var SHORT = 12000, LONG = 30000;    // how long to wait for the store

  var line = Promise.resolve(), quiet = false;
  var later = function (fn, ms) { return root.setTimeout(fn, ms); }, never = function (t) { root.clearTimeout(t); };

  function slot(n) { return C.slots[n] || (C.slots[n] = { st: '', why: '', there: null, timer: 0, queued: false, last: 0, tries: 0 }); }
  function say() { if (C.onChange) { try { C.onChange(); } catch (e) { /* the screen's trouble, not the save's */ } } }
  function stamp() { return Date.now().toString(36) + Math.floor(Math.random() * 1e9).toString(36); }

  /* One thing at a time: two writers in one page would only get in each
     other's way. */
  function queue(job) {
    line = line.then(job).then(null, function (e) { if (root.console) root.console.warn('Floodlit saves:', e); });
    return line;
  }
  function go(n) {
    var s = slot(n);
    if (s.queued) return line;
    s.queued = true;
    return queue(function () { s.queued = false; return sync(n); });
  }
  function again(n, ms) { var s = slot(n); if (!s.timer) s.timer = later(function () { s.timer = 0; go(n); }, ms); }

  /* A promise that gives up. */
  function limit(make, ms) {
    return new Promise(function (ok, no) {
      var t = later(function () { no({ code: 'slow' }); }, ms);
      Promise.resolve().then(make).then(function (v) { never(t); ok(v); }, function (e) { never(t); no(e || { code: 'unavailable' }); });
    });
  }
  function pause(ms) { return new Promise(function (ok) { later(ok, ms); }); }
  function each(list, fn) { return list.reduce(function (p, x, i) { return p.then(function () { return fn(x, i); }); }, Promise.resolve()); }
  function doc(name) { return C.db.doc(C.root + '/' + name); }

  /* Read one document for certain. An answer out of the browser's memory of
     an earlier visit is not an answer: what is there now may be newer. Where
     that is all a plain read gives, listen until the store itself speaks. */
  function read(name, tries) {
    return limit(function () { return doc(name).get(); }, SHORT).then(function (snap) {
      if (!snap.metadata || !snap.metadata.fromCache) return snap.exists ? snap.data() : null;
      if (typeof doc(name).onSnapshot === 'function') return heard(name);
      if (tries > 1) return pause(1500).then(function () { return read(name, tries - 1); });
      throw { code: 'stale' };
    });
  }
  function heard(name) {
    return new Promise(function (ok, no) {
      var stop = null, done = false, t;
      function end(fn, v) { if (done) return; done = true; never(t); if (stop) { try { stop(); } catch (e) { /* stopped already */ } } fn(v); }
      t = later(function () { end(no, { code: 'stale' }); }, SHORT);
      try {
        stop = doc(name).onSnapshot(function (snap) { if (!snap.metadata || !snap.metadata.fromCache) end(ok, snap.exists ? snap.data() : null); }, function (e) { end(no, e || { code: 'unavailable' }); });
        // it may have answered before there was anything to stop
        if (done && stop) { try { stop(); } catch (e) { /* stopped already */ } }
      } catch (e) { end(no, { code: 'unavailable' }); }
    });
  }
  function put(name, body, ms) { return limit(function () { return doc(name).set(body); }, ms || SHORT); }
  function drop(name) { return limit(function () { return doc(name).delete(); }, SHORT).then(null, function () { /* tidying up: no harm if it stays */ }); }

  /* ---------- Deciding ---------- */

  /* What to do about one slot. here is the line about the copy in the
     browser and head the first document in the store, either of which may
     be missing; base and gone are the notes beside the slot; open says the
     career is being played this minute, so the copy here must not change
     under it. */
  C.decide = function (here, head, base, gone, open) {
    var moved = !!here && (!base || here.at !== base.at);
    if (!here) return !head || head.gone ? 'same' : gone && gone.k === head.k ? 'bury' : 'pull';
    if (!head) return 'push';
    // deleted somewhere else: forget it here too, unless it has been played since
    if (head.gone) return !moved && !open && base.k === head.gone ? 'drop' : 'push';
    // the store still holds what was deleted here, and this is what took its place
    if (gone && gone.k === head.k) return 'push';
    if (head.at === here.at) return base && base.k === head.k ? 'same' : 'adopt';
    if (base && base.k === head.k) return moved ? 'push' : open ? 'clash' : 'pull';
    return moved || open ? 'clash' : 'pull';
  };

  function settled(s, st) { var was = s.st + s.why; s.st = st; s.why = ''; s.tries = 0; if (was !== st) say(); }

  function sync(n) {
    var s = slot(n);
    if (!C.db || C.dead) return Promise.resolve();
    return read('s' + n, 3).then(function (head) {
      var here = S.raw(n), base = S.note(n, 'base'), gone = S.note(n, 'gone');
      var what = C.decide(here && here.about, head, base, gone, C.open === n);
      s.there = head && !head.gone ? head : null;
      if (what === 'push') return push(n, here, head);
      if (what === 'pull') return pull(n, head, n, here).then(function () { settled(s, 'same'); say(); });
      if (what === 'bury') return bury(n, head).then(function () { S.note(n, 'gone', null); settled(s, 'same'); });
      if (what === 'drop') { quiet = true; try { S.remove(n); } finally { quiet = false; } S.note(n, 'base', null); settled(s, 'same'); say(); return null; }
      if (what === 'adopt') { S.note(n, 'base', { k: head.k, at: here.about.at }); S.note(n, 'gone', null); }
      if (what === 'same' && !here) { S.note(n, 'base', null); S.note(n, 'gone', null); }
      settled(s, what === 'clash' ? 'clash' : 'same');
      return null;
    }).then(null, function (e) { failed(n, e); });
  }

  function failed(n, e) {
    var s = slot(n), code = e && typeof e.code === 'string' ? e.code : '';
    if (!code && root.console) root.console.warn('Floodlit saves:', e);
    // the slot changed while its copy was on the way: look again
    if (code === 'moved') { again(n, 1500); return; }
    if (code === 'invalid_argument' || code === 'revoked' || code === 'not_granted' || code === 'capability_disabled' || code === 'capability_removed' || code === 'transform_error') {
      // nothing may be kept there, or not any longer: carry on in the browser alone
      C.dead = true; C.state = 'off'; say(); return;
    }
    s.st = 'stuck'; s.why = code === 'quota_exceeded' ? 'full' : code === 'torn' || code === 'newer' || code === 'big' || code === 'room' ? code : 'away';
    if (s.why === 'away' && s.tries < 5) again(n, 15000 * Math.pow(2, s.tries++));
    else if (s.why === 'torn' && s.tries < 2) { s.tries++; again(n, 3000); }
    say();
  }

  /* ---------- Carrying ---------- */

  /* Put the copy here into the store. */
  function push(n, here, head) {
    var s = slot(n), k = stamp(), live = head && !head.gone ? head : null, set = live && live.set === 'a' ? 'b' : 'a';
    var text = S.plain(here.data), parts = [], spare = [], i;
    for (i = 0; i * C.PART < text.length; i++) parts.push(text.slice(i * C.PART, (i + 1) * C.PART));
    if (!parts.length || parts.length > MOST) return Promise.reject({ code: 'big' });
    // what an older copy left in this set beyond what this one will cover
    for (i = parts.length; i < (live ? live.o || 0 : 0); i++) spare.push('s' + n + set + i);
    if (s.st !== 'ahead') { s.st = 'ahead'; s.why = ''; say(); }
    return each(parts, function (t, i) { return put('s' + n + set + i, { k: k, t: t }, LONG); }).then(function () {
      return each(spare, drop);
    }).then(function () {
      var top = { v: 1, k: k, at: here.about.at, line: here.line, set: set, n: parts.length, o: live ? live.n : 0 };
      return put('s' + n, top).then(function () { return top; });
    }).then(function (top) {
      // the copy before this one has had its day, and there is not room for ever
      var old = [], j;
      for (j = 0; live && j < live.n; j++) old.push('s' + n + live.set + j);
      return each(old, drop).then(function () { return top; });
    }).then(function (top) {
      var now = S.raw(n);
      s.last = Date.now(); s.there = top;
      // deleted here while its copy was on the way: the copy has to go as well
      if (!now) { S.note(n, 'base', null); S.note(n, 'gone', { k: k }); s.tries = 0; again(n, 0); return; }
      S.note(n, 'base', { k: k, at: here.about.at }); S.note(n, 'gone', null);
      // saved again since: that one follows in its turn
      if (now.about.at !== here.about.at) { s.tries = 0; C.touch(n); return; }
      settled(s, 'same');
    });
  }

  /* Bring the copy in the store into a slot here, having made sure first
     that all of it came and that it opens. was is what the slot held when
     this was decided on. */
  function pull(n, head, into, was) {
    var list = [], i;
    if (!(head.n > 0 && head.n <= MOST)) return Promise.reject({ code: 'torn' });
    for (i = 0; i < head.n; i++) list.push('');
    return each(list, function (x, i) {
      return read('s' + n + head.set + i, 2).then(function (p) { if (!p || p.k !== head.k || typeof p.t !== 'string') throw { code: 'torn' }; list[i] = p.t; });
    }).then(function () {
      var data, w, text, now = S.raw(into);
      try { data = S.unplain(list.join('')); w = JSON.parse(S.unpack(data)); } catch (e) { throw { code: 'torn' }; }
      if (!w || !w.you || !w.players || !w.clubs) throw { code: 'torn' };
      if (w.v > FL.World.VERSION) throw { code: 'newer' };
      // somebody has been busy in that slot meanwhile
      if ((now && now.about.at) !== (was && was.about.at)) throw { code: 'moved' };
      try { text = JSON.stringify(Object.assign(S.about(w), { at: head.at })); } catch (e) { text = head.line; }
      try { S.putRaw(into, text, data); } catch (e) { throw { code: 'room' }; }
      S.note(into, 'gone', null);
      S.note(into, 'base', into === n ? { k: head.k, at: head.at } : null);
    });
  }

  /* Leave word that the career is gone, and clear away what it took up. */
  function bury(n, head) {
    return put('s' + n, { v: 1, k: stamp(), at: Date.now(), gone: head.k }).then(function () {
      var junk = [], other = head.set === 'a' ? 'b' : 'a', i;
      for (i = 0; i < (head.n || 0); i++) junk.push('s' + n + head.set + i);
      for (i = 0; i < (head.o || 0); i++) junk.push('s' + n + other + i);
      return each(junk, drop);
    });
  }

  function pass() {
    var list = [], n;
    for (n = 1; n <= S.SLOTS; n++) list.push(n);
    C.seen = Date.now();
    return each(list, sync);
  }

  /* ---------- What the rest of the game calls ---------- */

  /* A store may be on its way. Until it is known, nobody should open a
     career: the copy there may be the newer one. */
  C.expect = function () {
    C.state = 'looking';
    S.watch = function (n, gone) {
      var base;
      if (quiet) return;
      if (gone) {
        base = S.note(n, 'base'); S.note(n, 'base', null); if (base) S.note(n, 'gone', { k: base.k });
        // one of the two that disagreed is no more, so there is nothing left to choose
        if (slot(n).st === 'clash') slot(n).st = '';
      }
      C.touch(n, gone);
    };
  };
  /* It is not coming, or not yet. */
  C.none = function () { if (C.state === 'looking') { C.state = 'off'; say(); } };
  /* Here it is: compare every slot, then keep copies from now on. */
  C.start = function (db, path) {
    C.db = db; C.root = path; C.dead = false;
    return queue(pass).then(function () { if (!C.dead) C.state = 'on'; say(); });
  };
  /* Have another look at what is there: on the way back to the title, and on
     coming back to the page after doing something else. */
  C.look = function () {
    if (!C.db || C.dead || C.state !== 'on' || Date.now() - C.seen < 15000) return Promise.resolve();
    return queue(pass);
  };

  /* A slot has been saved or deleted here. Its copy follows once the saving
     pauses, and no more often than every so often while it goes on. soon is
     for something done once and on purpose, like deleting: no waiting. */
  C.touch = function (n, soon) {
    var s = slot(n);
    if (!C.db || C.dead || s.st === 'clash') return;
    if (s.st !== 'ahead') { s.st = 'ahead'; s.why = ''; say(); }
    if (soon && s.timer) { never(s.timer); s.timer = 0; }
    again(n, soon ? 1000 : Math.max(WAIT, s.last + GAP - Date.now()));
  };
  /* Send whatever is waiting now: on leaving a career, on "Save now", and as
     the page is put away. */
  C.flush = function () {
    var n, s;
    if (!C.db || C.dead) return Promise.resolve();
    for (n = 1; n <= S.SLOTS; n++) {
      s = slot(n);
      if (s.st !== 'ahead' && !s.timer) continue;
      if (s.timer) { never(s.timer); s.timer = 0; }
      go(n);
    }
    return line;
  };

  /* How one slot stands, for whoever writes the sentence about it: '' when
     no copies are being kept, else same, ahead (the copy there is behind),
     clash, or why it is stuck: away, full, torn, newer, big, room. */
  C.word = function (n) { var s = slot(n); return C.state !== 'on' ? '' : s.st === 'stuck' ? s.why : s.st || 'same'; };

  function about(head) {
    var a = null;
    try { a = JSON.parse(head.line); } catch (e) { /* written by something else */ }
    return { text: a && typeof a.text === 'string' ? a.text : 'A career', at: head.at };
  }
  /* The slots where each copy has moved on without the other, with the line
     about each. */
  C.clashes = function () {
    var out = [], n, s, here;
    for (n = 1; n <= S.SLOTS; n++) { s = slot(n); here = S.raw(n); if (s.st === 'clash' && here && s.there) out.push({ slot: n, here: here.about, there: about(s.there) }); }
    return out;
  };
  /* The person has chosen: 'here' keeps the copy in this browser, 'there'
     the one in the store, and 'both' keeps this one where it is and brings
     the other into an empty slot. Answers '' or the word for what went
     wrong. */
  C.settle = function (n, how) {
    var out = '';
    return queue(function () {
      var s = slot(n);
      if (!C.db || C.dead) { out = 'away'; return null; }
      return read('s' + n, 3).then(function (head) {
        var here = S.raw(n), to = how === 'both' ? S.vacant() : n;
        s.there = head && !head.gone ? head : null;
        // it has sorted itself out meanwhile
        if (!s.there || !here) { s.st = ''; return sync(n); }
        if (how === 'here') return push(n, here, head);
        if (!to) throw { code: 'room' };
        return pull(n, head, to, to === n ? here : null).then(function () {
          if (to === n) { settled(s, 'same'); say(); return null; }
          s.st = ''; C.touch(to);
          return push(n, here, head);
        });
      }).then(null, function (e) { failed(n, e); out = s.st === 'stuck' ? s.why : 'away'; });
    }).then(function () { return out; });
  };
})(typeof window !== 'undefined' ? window : globalThis);
