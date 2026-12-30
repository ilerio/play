/* Where the game is running. Opened from a folder, or from any ordinary web
   server, nothing here does anything out of the way: careers are kept by the
   browser and a save file is downloaded like any other file.

   Published as a Claude artifact, the page sits in a frame inside claude.ai.
   The frame refuses a download the page starts, and the browser's store
   there is not to be relied on, but the page is handed window.claude, which
   can be asked for the things the frame allows. This is the only file that
   knows about any of that; the rest of the game asks FL.Host. */
(function (root) {
  'use strict';
  var FL = root.FL = root.FL || {};
  var UI = FL.UI, el = UI.el;
  var api = null, H = FL.Host = { framed: false, onChange: null, files: null, began: 0 };
  function find() { api = root.claude && typeof root.claude.use === 'function' ? root.claude : null; H.framed = !!api; }
  find();

  var LOOK = 6000;      // how long the title waits to hear about careers kept elsewhere

  function changed() { if (H.onChange) { try { H.onChange(); } catch (e) { if (root.console) root.console.warn(e); } } }
  /* Ask the frame for something. It answers null when it has nothing to
     give, and may take its time about it. */
  function ask(name) { return Promise.resolve().then(function () { return api.use(name); }).then(null, function () { return null; }); }

  /* ---------- Starting up ---------- */

  H.start = function () {
    var C = FL.Cloud;
    document.addEventListener('visibilitychange', function () { if (!C) return; if (document.hidden) C.flush(); else C.look(); });
    find();
    if (!api) return;
    H.began = Date.now();
    ask('downloads').then(function (d) { H.files = d || false; changed(); });
    if (!C) return;
    // somewhere to keep careers that follows the person about: their own corner of this page's store
    C.expect();
    root.setTimeout(changed, LOOK + 50);
    Promise.all([ask('db'), ask('user')]).then(function (got) {
      var db = got[0], user = got[1];
      if (!db || !user) return null;
      return Promise.resolve(user.id()).then(function (id) { return id ? C.start(db, 'data/users/' + id).then(function () { return true; }) : null; });
    }).then(function (found) { if (!found) C.none(); changed(); }, function (e) { if (root.console) root.console.warn('Floodlit saves:', e); C.none(); changed(); });
  };

  /* The title holds the careers back for a moment while it finds out
     whether a newer copy of one is kept elsewhere. */
  H.waiting = function () { return !!api && !!FL.Cloud && FL.Cloud.state === 'looking' && Date.now() - H.began < LOOK; };

  /* ---------- Files ---------- */

  /* Whether a save file can be handed over here. Not known at first in a
     frame: onChange says when it is. */
  H.canSave = function () { return api ? !!H.files : true; };
  /* Hand the player a file. Answers with a promise of something to tell
     them, or of '' when there is nothing to say. */
  H.save = function (name, text) {
    var a, asked;
    if (!api) {
      a = el('a', { href: URL.createObjectURL(new Blob([text], { type: 'application/json' })), download: name });
      document.body.append(a); a.click(); a.remove(); root.setTimeout(function () { URL.revokeObjectURL(a.href); }, 4000);
      return Promise.resolve('');
    }
    if (!H.files) return Promise.resolve('Files cannot be saved from here.');
    // the frame asks the player first, and they may say no. Asked here and
    // now, while this is still the player's own press of the button.
    try { asked = H.files.save({ filename: name, data: text }); } catch (e) { asked = Promise.reject(e); }
    return Promise.resolve(asked).then(function () { return 'Saved to a file.'; }, function (e) {
      var code = e && e.code;
      if (code === 'declined') return '';
      if (code === 'rate_limited') return 'One at a time. Try again in a moment.';
      if (code === 'too_large' || code === 'bad_request' || code === 'rejected_extension' || code === 'transform_error') return 'That file could not be saved.';
      H.files = false; changed();
      return code === 'host_unavailable' ? 'This app cannot save files. Open the game in a browser to save one.' : 'Files cannot be saved from here.';
    });
  };

  /* ---------- Sharing ---------- */

  /* A Share button for the title, or nothing. The frame owns what it opens;
     the tag round the button stays hidden wherever sharing is not on offer. */
  H.share = function () {
    var b, tag;
    if (!api) return null;
    if (H.shareTag) return H.shareTag;
    b = el('button', 'Share'); tag = H.shareTag = document.createElement('claude-share');
    tag.hidden = true; tag.append(b);
    // the frame gives the tag its words, in the player's own language
    if (root.MutationObserver) new root.MutationObserver(function () { b.textContent = tag.getAttribute('label') || 'Share'; }).observe(tag, { attributes: true, attributeFilter: ['label'] });
    return tag;
  };

  /* ---------- A new version of the page ---------- */

  /* When the page is published again it is loaded afresh for everybody who
     has it open. where() says, in a few plain words, what the player was
     doing; it is asked just before the page goes. */
  H.remember = function (where) { var hot = api && api.hot; if (hot && typeof hot.snapshot === 'function') { try { hot.snapshot(where); } catch (e) { /* then it starts at the title */ } } };
  /* And back(fn) hands fn what was remembered, if this is such a reload. */
  H.back = function (fn) {
    var hot = api && api.hot;
    try { if (hot && typeof hot.ready === 'function') hot.ready(function (was) { if (was) fn(was); }); else if (hot && hot.data) fn(hot.data); } catch (e) { /* then it starts at the title */ }
  };
})(typeof window !== 'undefined' ? window : globalThis);
