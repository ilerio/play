/* The inbox. A message is { i, d: day, k: kind, h: heading,
   t: text, p: player, c: club, act: what you can do about it, stop, must }.
   stop halts the calendar when it arrives; must keeps it halted until it has
   been dealt with. */
(function (root) {
  'use strict';
  var FL = root.FL = root.FL || {};
  var N = FL.News = {};

  N.put = function (w, m) {
    m.i = w.nn++; m.d = w.day; w.news.push(m);
    // keep what still matters and the latest hundred and fifty
    if (w.news.length > 190) { var n = w.news.length - 150; w.news = w.news.filter(function (q, i) { return i >= n || (q.act && !q.done && q.d > w.day - 20); }); }
    return m;
  };
  N.find = function (w, i) { for (var k = w.news.length - 1; k >= 0; k--) if (w.news[k].i === i) return w.news[k]; return null; };
  /* Things that cannot wait any longer. */
  N.must = function (w) { return w.news.filter(function (m) { return m.must && !m.done; }); };
  N.unread = function (w) { return w.news.filter(function (m) { return !m.read; }).length; };
  N.done = function (w, kind, id) { w.news.forEach(function (m) { if (m.act && m.act.k === kind && (id === undefined || m.act.id === id)) m.done = 1; }); };
})(typeof window !== 'undefined' ? window : globalThis);
