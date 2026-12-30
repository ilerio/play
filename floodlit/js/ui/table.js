/* Tables that sort when you press a heading, and that remember how you left
   them. Every list of players, clubs and matches in the career uses this.

   UI.table({
     key      a name to remember the sort under
     cols     [{ k, t: heading, say: longer name, v(row): what to sort by,
                 c(row): what to show, num: right-aligned, up: sort upwards
                 first, off: not sortable, cls }]
     rows     the data
     sort     column to start with
     open(row)     what pressing a row does
     mark(row)     a class for the row
     limit    rows before "Show more"
     none     what to say when there is nothing }) */
(function (root) {
  'use strict';
  var FL = root.FL = root.FL || {};
  var UI = FL.UI, el = UI.el;
  UI.sorts = {};

  /* The same words long and short: a phone shows the short ones (css/office.css). */
  UI.both = function (long, brief) { return [el('span.long', long), el('span.brief', brief)]; };

  UI.table = function (o) {
    var first = o.cols.filter(function (c) { return c.k === o.sort; })[0], st = UI.sorts[o.key] || (UI.sorts[o.key] = { k: o.sort, d: first && (first.up || !first.num) ? 1 : -1 }), wrap = el('div.scroller'), limit = o.limit || 80;

    function paint(focus) {
      var col = o.cols.filter(function (c) { return c.k === st.k; })[0], rows = o.rows.slice(), body = el('tbody'), n;
      if (col && st.k) rows = rows.map(function (r, i) { return { r: r, i: i, v: col.v(r) }; }).sort(function (a, b) {
        var x = a.v, y = b.v;
        if (x === null || x === undefined) return y === null || y === undefined ? a.i - b.i : 1;
        if (y === null || y === undefined) return -1;
        return (typeof x === 'string' ? x.localeCompare(y) : x - y) * st.d || a.i - b.i;
      }).map(function (q) { return q.r; });
      UI.clear(wrap);
      wrap.append(el('table.grid.t-' + o.key.replace(/\W/g, '') + (o.open ? '.press' : '') + (o.cls ? '.' + o.cls : ''), el('thead', el('tr', o.cols.map(function (c) {
        var on = c.k === st.k && !c.off;
        return el('th.k-' + c.k + (c.num ? '.num' : ''), { scope: 'col', 'aria-sort': on ? (st.d > 0 ? 'ascending' : 'descending') : undefined, title: c.say }, c.off || !c.v ? c.t : el('button' + (on ? '.on' : ''), { 'data-key': 'th-' + c.k, onclick: function () { if (st.k === c.k) st.d = -st.d; else { st.k = c.k; st.d = c.up || !c.num ? 1 : -1; } paint('th-' + c.k); }, 'aria-label': c.say || c.t }, c.t, on ? el('i', st.d > 0 ? '\u25b4' : '\u25be') : null));
      }))), body));
      n = Math.min(limit, rows.length);
      rows.slice(0, n).forEach(function (r) {
        var tr = el('tr' + (o.mark && o.mark(r) ? '.' + o.mark(r) : ''), o.cols.map(function (c) { return el('td.k-' + c.k + (c.num ? '.num' : '') + (c.cls ? '.' + c.cls : ''), c.c ? c.c(r) : c.v(r)); }));
        if (o.open) tr.onclick = function (e) { if (e.target.closest('button, select, input')) return; o.open(r); };
        body.append(tr);
      });
      if (!rows.length) wrap.append(el('p.dim.none', o.none || 'Nothing here.'));
      if (rows.length > n) wrap.append(el('button.more', { onclick: function () { limit += 100; paint(); } }, 'Show more (' + (rows.length - n) + ')'));
      if (focus) UI.focus(wrap.querySelector('[data-key="' + focus + '"]'));
    }
    paint();
    return wrap;
  };

  /* A row of buttons where one is on: UI.tabs([{ v, t }], value, set) */
  UI.tabs = function (list, value, set, label) {
    return el('div.tabs', { role: 'group', 'aria-label': label || 'Show' }, list.map(function (q) { return el('button' + (q.v === value ? '.on' : ''), { 'aria-pressed': q.v === value ? 'true' : 'false', 'data-key': 'tab-' + q.v, onclick: function () { set(q.v); } }, q.t, q.n ? el('b', q.n) : null); }));
  };
  /* A small drop-down. */
  UI.select = function (list, value, set, label) {
    var s = el('select', { 'aria-label': label, 'data-key': 'sel-' + label, onchange: function () { set(list[s.selectedIndex].v); } }, list.map(function (q) { return el('option', { value: String(q.v) }, q.t); }));
    s.selectedIndex = Math.max(0, list.findIndex(function (q) { return q.v === value; }));
    return s;
  };
  /* A phone held upright: no room for a row of tabs, or the menu down the side. */
  var slim = typeof window !== 'undefined' && window.matchMedia ? window.matchMedia('(max-width: 640px)') : { matches: false };
  UI.narrow = function () { return slim.matches; };
  if (slim.addEventListener) slim.addEventListener('change', function () { if (FL.Office && FL.Office.node) FL.Office.paint(); });
  /* One of several: tabs where there is room, a drop-down where there is not. */
  UI.pick = function (list, value, set, label) {
    if (!slim.matches) return UI.tabs(list, value, set, label);
    var s = UI.select(list.map(function (q) { return { v: q.v, t: q.t + (q.n ? ' (' + q.n + ')' : '') }; }), value, set, label || 'Show'); s.classList.add('pick'); return s;
  };
  /* Up and down in steps: { label, get, set, step(v, n), show(v) } */
  UI.dial = function (o) {
    var text = el('span', { 'aria-live': 'polite' }), row;
    function paint() { UI.clear(text).append(o.show(o.get())); }
    function step(n) { o.set(o.step(o.get(), n)); paint(); if (o.after) o.after(); }
    row = el('div.option', { tabindex: '0', role: 'group', 'aria-label': o.label }, el('span.label', o.label, o.say ? el('small', o.say) : null), el('span.value', el('button', { tabindex: '-1', 'aria-label': 'Less', onclick: function (e) { e.stopPropagation(); step(-1); } }, '\u2212'), text, el('button', { tabindex: '-1', 'aria-label': 'More', onclick: function (e) { e.stopPropagation(); step(1); } }, '+')));
    row.step = step; row.paint = paint; paint();
    return row;
  };
  /* Dragged from one end to the other, in whole steps from 0 to max:
     { label, max, value, say(i): the place in words, move(i): while it is
     dragged, done(i): when it is let go }. */
  UI.slider = function (o) {
    var n = el('input.slider', { type: 'range', min: '0', max: String(o.max), value: String(o.value), disabled: !o.max, 'aria-label': o.label, 'data-key': 'slide-' + o.label });
    function moved() { n.setAttribute('aria-valuetext', o.say(+n.value)); if (o.move) o.move(+n.value); }
    n.oninput = moved; n.onchange = function () { moved(); o.done(+n.value); };
    // on a card that a pull puts away, this finger is not pulling
    n.addEventListener('touchstart', function (e) { e.stopPropagation(); }, { passive: true });
    moved();
    return n;
  };
})(typeof window !== 'undefined' ? window : globalThis);
