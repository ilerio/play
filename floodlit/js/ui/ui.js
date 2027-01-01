/* The bits every menu is made of: building elements, getting about with the
   keys or a pad, pop-up questions, and how money and dates are written. */
(function (root) {
  'use strict';
  var FL = root.FL = root.FL || {};
  var UI = FL.UI = {};

  /* el('button.primary', { onclick: fn }, 'Play', icon) */
  var el = UI.el = function (tag, props) {
    var q = tag.split('.'), n = document.createElement(q[0] || 'div'), i, k;
    if (q.length > 1) n.className = q.slice(1).join(' ');
    if (n.tagName === 'BUTTON') n.type = 'button';
    var from = 1;
    if (props && typeof props === 'object' && !props.nodeType && !Array.isArray(props)) {
      from = 2;
      for (k in props) {
        if (props[k] === undefined || props[k] === null || props[k] === false) continue;
        if (k === 'text') n.textContent = props[k]; else if (k.slice(0, 2) === 'on') n[k] = props[k]; else if (k === 'style') n.style.cssText = props[k]; else if (k === 'value' || k === 'checked' || k === 'disabled' || k === 'hidden') n[k] = props[k]; else n.setAttribute(k, props[k] === true ? '' : props[k]);
      }
    }
    for (i = from; i < arguments.length; i++) add(n, arguments[i]);
    return n;
  };
  function add(n, c) { if (c === undefined || c === null || c === false) return; if (Array.isArray(c)) c.forEach(function (d) { add(n, d); }); else n.append(c); }
  UI.clear = function (n) { while (n.firstChild) n.removeChild(n.firstChild); return n; };

  /* ---------- Screens ---------- */

  UI.host = null; UI.stack = [];
  /* Put a screen up, or take everything down with show(null). keep leaves
     the one underneath in place. */
  UI.show = function (node, keep) {
    if (!keep) { UI.stack.forEach(function (n) { n.remove(); }); UI.stack = []; }
    if (!node) { if (document.activeElement && document.activeElement.blur) document.activeElement.blur(); return; }
    var under = UI.top(), on = document.activeElement; if (under && under.contains(on)) under.lastFocus = on;
    UI.stack.push(node); UI.host.append(node);
    UI.focus(node.querySelector('[data-first]') || node.querySelector('.primary:not([disabled])') || UI.targets()[0]);
  };
  UI.close = function () {
    var n = UI.stack.pop(), t = UI.top(), to; if (n) n.remove();
    if (!t) return;
    to = t.lastFocus && t.contains(t.lastFocus) ? t.lastFocus : UI.targets()[0];
    // a phone opens a list, or its keyboard, when the cursor is put there
    if (to && document.body.dataset.device === 'touch' && /^(SELECT|INPUT|TEXTAREA)$/.test(to.tagName)) return;
    UI.focus(to);
  };
  UI.top = function () { return UI.stack[UI.stack.length - 1] || null; };

  /* Pull a card down with a finger to put it away. It follows the finger,
     and goes if it was pulled far enough or flicked; if not, it slides back.
     The pull has to begin with the card at its top, or it is scrolling.
     shut does whatever the card's own way out does. */
  var FAR = 90, FLICK = 0.3, SLIDE = 180;
  UI.swipe = function (over, card, shut) {
    var s = null, going = false, still = window.matchMedia && window.matchMedia('(prefers-reduced-motion: reduce)').matches;
    function put(y, ms) {
      card.style.animation = 'none'; card.style.transition = ms ? 'transform ' + ms + 'ms ease-out' : 'none'; card.style.transform = y ? 'translateY(' + y + 'px)' : '';
      over.style.transition = ms ? 'background-color ' + ms + 'ms' : 'none'; over.style.setProperty('--shade', Math.max(0, 1 - y / window.innerHeight).toFixed(3));
    }
    function atTop(n) { for (; n; n = n.parentNode) { if (n.scrollTop > 1) return false; if (n === over) return true; } return false; }
    function away() {
      going = true; over.style.overflow = 'hidden'; put(s.d + window.innerHeight - card.getBoundingClientRect().top, still ? 0 : SLIDE);
      setTimeout(function () {
        if (UI.top() === over) shut();
        // it had something to say first, so it is still wanted
        if (over.isConnected) { going = false; over.style.overflow = ''; put(0, still ? 0 : SLIDE); }
      }, still ? 0 : SLIDE);
    }
    card.classList.add('pull');
    over.addEventListener('touchstart', function (e) {
      var t = e.touches[0]; if (going) return;
      if (s && s.on) put(0, SLIDE);
      s = e.touches.length === 1 && atTop(e.target) ? { x: t.clientX, y: t.clientY, d: 0, v: 0, t: e.timeStamp, on: false } : null;
    }, { passive: true });
    over.addEventListener('touchmove', function (e) {
      if (!s || going) return;
      var t = e.touches[0], dx = t.clientX - s.x, dy = t.clientY - s.y, d = Math.max(0, dy);
      if (!s.on) { if (!dx && !dy) return; if (dy <= Math.abs(dx)) { s = null; return; } s.on = true; }
      s.v = s.v * 0.4 + (d - s.d) / Math.max(1, e.timeStamp - s.t) * 0.6; s.d = d; s.t = e.timeStamp;
      // if the browser has begun a scroll of its own there is no stopping it: let it, and only look at how far it went
      if (e.cancelable) { e.preventDefault(); put(d); }
    }, { passive: false });
    function end(e) {
      if (!s || going) return;
      var v = e.timeStamp - s.t > 90 ? 0 : s.v, go = s.on && ((s.d > FAR && v > -0.2) || (s.d > 24 && v > FLICK && e.type === 'touchend'));
      if (s.on && e.cancelable) e.preventDefault();
      if (go) away(); else if (s.on) put(0, SLIDE);
      s = null;
    }
    over.addEventListener('touchend', end); over.addEventListener('touchcancel', end);
  };

  /* Drag a card sideways for the one before it or after it. It follows the
     finger. Let go far enough, or with a flick, and it slides off and the
     other slides in from the other side; if not, it slides back. go(n) draws
     the other one in the same card: 1 for the next, -1 for the one before.
     A drag that begins up or down is a scroll or the pull that puts the card
     away (UI.swipe), and one on something that scrolls sideways is left to
     that. can() says whether there is another to turn to: with none, a drag
     does nothing. Returns a way to do the same without a finger, for a button. */
  UI.turn = function (over, card, go, can) {
    var s = null, busy = false, still = window.matchMedia && window.matchMedia('(prefers-reduced-motion: reduce)').matches, ACROSS = 70;
    function put(x, ms) {
      card.style.animation = 'none'; card.style.transition = ms ? 'transform ' + ms + 'ms ease-out, opacity ' + ms + 'ms ease-out' : 'none';
      card.style.transform = x ? 'translateX(' + Math.round(x) + 'px)' : ''; card.style.opacity = x ? Math.max(0.2, 1 - Math.abs(x) / window.innerWidth).toFixed(2) : '';
    }
    function flip(n) {
      if (busy) return;
      if (still) { put(0); go(n); return; }
      busy = true; over.style.overflowX = 'hidden'; put(-n * window.innerWidth, SLIDE);
      setTimeout(function () {
        go(n); put(n * window.innerWidth * 0.6);
        card.getBoundingClientRect();           // or the two would be one change, and nothing would move
        put(0, SLIDE);
        setTimeout(function () { busy = false; over.style.overflowX = ''; card.style.transition = 'none'; }, SLIDE);
      }, SLIDE);
    }
    function sideways(n) { for (; n && n !== card; n = n.parentNode) if (n.scrollWidth > n.clientWidth + 1 && /auto|scroll/.test(getComputedStyle(n).overflowX)) return true; return false; }
    over.addEventListener('touchstart', function (e) {
      var t = e.touches[0];
      if (s && s.on && !busy) put(0, SLIDE);
      s = !busy && e.touches.length === 1 && card.contains(e.target) && !sideways(e.target) && (!can || can()) ? { x: t.clientX, y: t.clientY, d: 0, v: 0, t: e.timeStamp, on: false } : null;
    }, { passive: true });
    over.addEventListener('touchmove', function (e) {
      if (!s || busy) return;
      var t = e.touches[0], dx = t.clientX - s.x, dy = t.clientY - s.y;
      if (!s.on) { if (!dx && !dy) return; if (Math.abs(dx) <= Math.abs(dy) || !e.cancelable) { s = null; return; } s.on = true; over.style.overflowX = 'hidden'; }
      s.v = s.v * 0.4 + (dx - s.d) / Math.max(1, e.timeStamp - s.t) * 0.6; s.d = dx; s.t = e.timeStamp;
      if (e.cancelable) e.preventDefault();
      put(dx);
    }, { passive: false });
    function end(e) {
      if (!s || busy) { s = null; return; }
      var v = e.timeStamp - s.t > 90 ? 0 : s.v, n = !s.on || e.type !== 'touchend' ? 0 : s.d < -ACROSS || (s.d < -24 && v < -FLICK) ? 1 : s.d > ACROSS || (s.d > 24 && v > FLICK) ? -1 : 0;
      if (s.on && e.cancelable) e.preventDefault();
      if (n) flip(n); else if (s.on) { put(0, SLIDE); over.style.overflowX = ''; }
      s = null;
    }
    over.addEventListener('touchend', end); over.addEventListener('touchcancel', end);
    return flip;
  };

  /* Draw part of the screen again without losing the cursor: it goes back to
     the same thing if that is still there, else to what now stands in its
     place. away is where to go when it is a different page altogether. */
  UI.redraw = function (root, draw, away) {
    var up = UI.top(), front = !!up && up.contains(root), act = front ? document.activeElement : root.lastFocus;
    var things = function () { return Array.prototype.filter.call(root.querySelectorAll('button, input, select, textarea, [tabindex="0"]'), function (n) { return !n.disabled; }); };
    var sign = function (n) { return n.tagName + ' ' + (n.getAttribute('data-key') || n.getAttribute('aria-label') || n.textContent.replace(/[\d\u2039\u00a3].*$/, '').trim()); };
    var had = act && act !== root && root.contains(act), s = had && sign(act), at = had ? things().indexOf(act) : 0, best = null, far = 1e9, l;
    draw();
    if (!had) return;
    l = things();
    l.forEach(function (n, i) { if (sign(n) === s && Math.abs(i - at) < far) { far = Math.abs(i - at); best = n; } });
    best = best || (away && away()) || l[Math.max(0, Math.min(at, l.length - 1))];
    if (front) UI.focus(best); else root.lastFocus = best;
  };

  UI.focus = function (n) { if (n && n.focus) n.focus({ preventScroll: true }); };
  UI.targets = function () {
    var t = UI.top(); if (!t) return [];
    return Array.prototype.filter.call(t.querySelectorAll('button, input, select, textarea, [tabindex="0"]'), function (n) { return !n.disabled && n.offsetParent !== null; });
  };

  /* Arrow keys and pads move to the nearest thing in that direction. */
  UI.key = function (k) {
    var t = UI.top(), cur = document.activeElement;
    if (!t) return false;
    if (!cur || !t.contains(cur)) { UI.focus(UI.targets()[0]); return true; }
    if ((k === 'left' || k === 'right') && cur.step) { cur.step(k === 'left' ? -1 : 1); return true; }
    if (cur.tagName === 'INPUT' && cur.type === 'range' && (k === 'left' || k === 'right')) return false;
    if (cur.tagName === 'SELECT' && (k === 'up' || k === 'down')) return false;
    var a = cur.getBoundingClientRect(), ax = a.left + a.width / 2, ay = a.top + a.height / 2, best = null, bs = 1e9;
    UI.targets().forEach(function (n) {
      if (n === cur) return;
      var r = n.getBoundingClientRect(), x = r.left + r.width / 2, y = r.top + r.height / 2, dx = x - ax, dy = y - ay, along, across;
      // measured from edge to edge, so big buttons are not penalised
      if (k === 'up' || k === 'down') { along = k === 'up' ? a.top - r.bottom : r.top - a.bottom; across = Math.max(0, Math.max(r.left - a.right, a.left - r.right)); if (k === 'up' ? dy >= -2 : dy <= 2) return; }
      else { along = k === 'left' ? a.left - r.right : r.left - a.right; across = Math.max(0, Math.max(r.top - a.bottom, a.top - r.bottom)); if (k === 'left' ? dx >= -2 : dx <= 2) return; }
      var s = Math.max(0, along) + across * 2.5 + (k === 'up' || k === 'down' ? Math.abs(dx) : Math.abs(dy)) * 0.15;
      if (s < bs) { bs = s; best = n; }
    });
    // coming down to a row of buttons lands on the main one
    var row = best && best.parentNode, main = row && k === 'down' && row !== cur.parentNode && row.classList.contains('actions') && row.querySelector('.primary');
    if (main && !main.disabled && main.offsetParent) best = main;
    if (best) { UI.focus(best); best.scrollIntoView({ block: 'nearest', inline: 'nearest' }); }
    return true;
  };
  UI.listen = function () {
    window.addEventListener('keydown', function (e) {
      if (!UI.top() || e.ctrlKey || e.metaKey || e.altKey) return;
      var k = { ArrowUp: 'up', ArrowDown: 'down', ArrowLeft: 'left', ArrowRight: 'right' }[e.code], t = e.target;
      if (!k || (t && (t.tagName === 'TEXTAREA' || (t.tagName === 'INPUT' && t.type !== 'checkbox' && t.type !== 'button' && (k === 'left' || k === 'right'))))) return;
      if (UI.key(k)) e.preventDefault();
    });
    document.addEventListener('focusin', function (e) { var t = UI.top(); if (t && t.contains(e.target)) t.lastFocus = e.target; });
  };

  /* ---------- Questions ---------- */

  /* ask({ title, text or body, options: [{ t, v, primary }] }, then) */
  UI.ask = function (o, then) {
    var done = function (v) { UI.close(); if (then) then(v); };
    var box = el('section.sheet.ask', { role: 'dialog', 'aria-modal': 'true', 'aria-label': o.title }, el('h2', o.title), o.text ? String(o.text).split('\n').map(function (p) { return el('p', p); }) : null, o.body || null,
      el('div.actions', (o.options || [{ t: 'OK', v: true, primary: true }]).map(function (q) { return el('button' + (q.primary ? '.primary' : ''), { onclick: function () { done(q.v); }, 'data-back': q.back || undefined, disabled: q.off }, q.t); })));
    UI.show(el('div.overlay.over', box), true);
    return box;
  };
  UI.toast = function (text) {
    var t = document.getElementById('toast'); if (!t) return;
    t.textContent = text; t.hidden = false; clearTimeout(UI.toastT); UI.toastT = setTimeout(function () { t.hidden = true; }, 3200);
  };

  /* A row with arrows either side: { label, list: [{ v, t, icon }], get, set, say } */
  UI.choice = function (o) {
    var text = el('span'), row, say = el('small');
    function at() { var v = o.get(), i = o.list.findIndex(function (q) { return q.v === v; }); return i < 0 ? 0 : i; }
    function paint() { var q = o.list[at()]; UI.clear(text); if (q.icon) text.append(q.icon()); text.append(q.t); say.textContent = q.say || ''; }
    function step(n) { var i = at(), k = 0; do { i = (i + n + o.list.length) % o.list.length; } while (o.skip && o.skip(o.list[i].v) && k++ < o.list.length); o.set(o.list[i].v); paint(); }
    row = el('div.option', { tabindex: '0', role: 'group', 'aria-label': o.label },
      el('span.label', o.label, o.list.some(function (q) { return q.say; }) ? say : null),
      el('span.value', el('button', { tabindex: '-1', 'aria-label': 'Previous', onclick: function (e) { e.stopPropagation(); step(-1); } }, '\u2039'), text, el('button', { tabindex: '-1', 'aria-label': 'Next', onclick: function (e) { e.stopPropagation(); step(1); } }, '\u203a')));
    text.setAttribute('aria-live', 'polite'); row.step = step; row.paint = paint; row.onclick = function (e) { if (e.target === row) step(1); };
    paint();
    return row;
  };

  /* Half stars out of five. */
  UI.stars = function (v) {
    var n = Math.max(1, Math.min(10, Math.round(v * 2))), s = el('span.stars', { role: 'img', 'aria-label': n / 2 + ' stars out of 5' });
    for (var i = 0; i < 5; i++) s.append(el('i' + (n >= i * 2 + 2 ? '.full' : n === i * 2 + 1 ? '.half' : '')));
    return s;
  };
  UI.bar = function (v, tone) { return el('span.bar' + (tone ? '.' + tone : ''), el('i', { style: 'width:' + Math.max(0, Math.min(100, Math.round(v))) + '%' })); };
  UI.tone = function (v, hi, lo) { return v >= hi ? 'good' : v < lo ? 'bad' : 'mid'; };

  /* ---------- Writing things down ---------- */

  UI.money = function (v, short) {
    var n = Math.abs(v), s = v < 0 ? '\u2212' : '';
    if (n >= 1e6) return s + '\u00a3' + (n / 1e6).toFixed(n >= 1e8 ? 0 : n >= 1e7 ? 1 : 2).replace(/\.?0+$/, '') + 'm';
    if (n >= 1e4 || (short && n >= 1e3)) return s + '\u00a3' + Math.round(n / 1e3) + 'k';
    return s + '\u00a3' + Math.round(n).toLocaleString('en-GB');
  };
  UI.nth = function (n) { var t = n % 100; return n + (t > 10 && t < 14 ? 'th' : ['th', 'st', 'nd', 'rd'][n % 10] || 'th'); };
  UI.count = function (n, one, many) { return n + ' ' + (n === 1 ? one : many || one + 's'); };
})(typeof window !== 'undefined' ? window : globalThis);
