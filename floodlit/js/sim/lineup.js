/* Picking a side: how good a man is in a place, the best eleven for a
   formation, who sits on the bench, and moving men about when the formation
   changes. Used by computer managers, by "pick for me", and in matches. */
(function (root) {
  'use strict';
  var FL = root.FL = root.FL || {};
  var L = FL.Lineup = {};

  /* His rating in a formation slot. In his own position it is the one on his
     page, and it does not change from day to day. */
  L.rating = function (d, slot) {
    var r = Math.round(FL.rate(d.attrs, slot[0]) * 10) / 10;
    return Math.round(FL.shown(d.pos === slot[0] ? r : r * (d.alt && d.alt === slot[0] ? 0.98 : FL.fits(d.pos, slot[0])), slot[0]));
  };

  /* How good a man is in a formation slot today: his attributes there, less
     whatever tiredness, mood and form take off or add on. */
  L.worth = function (d, cond, slot) {
    var r = FL.rate(d.attrs, slot[0]) * (d.alt && d.alt === slot[0] ? 0.98 : FL.fits(d.pos, slot[0]));
    return r * (0.80 + 0.20 * cond / 100) + ((d.morale === undefined ? 60 : d.morale) - 60) * 0.06 + (d.form || 0) * 1.6;
  };

  /* The same for whoever picks the side to read: how he will play today when
     that is not his rating, and why. { v: a number, why: [words] } or null. */
  L.today = function (d, cond, slot) {
    var r = L.rating(d, slot), v = Math.round(FL.shown(L.worth(d, cond, slot), slot[0])), mor = d.morale === undefined ? 60 : d.morale, form = d.form || 0;
    var why = [[-r * 0.20 * (1 - cond / 100), cond < 55 ? 'worn out' : cond < 75 ? 'tired' : 'not quite fresh'], [(mor - 60) * 0.06, mor > 60 ? 'happy' : mor < 38 ? 'unhappy' : 'uneasy'], [form * 1.6, form > 0 ? 'in form' : 'out of form']]
      .filter(function (q) { return q[0] * (v - r) > 0 && Math.abs(q[0]) > 0.6; }).sort(function (a, b) { return Math.abs(b[0]) - Math.abs(a[0]); });
    return why.length ? { v: v, why: why.map(function (q) { return q[1]; }) } : null;
  };

  /* Put men into the slots of a formation so that the side as a whole is as
     strong as it can be. men: [{ def, cond }]. Returns eleven of them in slot
     order (null where there is nobody). */
  L.arrange = function (men, formation) {
    var slots = FL.FORMATIONS[formation], n = men.length, v = [], xi = [], used = [], i, j, k, go = true, guard = 0;
    for (i = 0; i < 11; i++) { v[i] = []; for (j = 0; j < n; j++) v[i][j] = L.worth(men[j].def, men[j].cond, slots[i]); }
    // a first go, hardest places to fill first, then swaps until none helps
    var order = [0, 1, 2, 3, 4, 5, 6, 7, 8, 9, 10], few = {};
    slots.forEach(function (s) { few[s[0]] = few[s[0]] || men.filter(function (m) { return m.def.pos === s[0]; }).length; });
    order.sort(function (a, b) { return few[slots[a][0]] - few[slots[b][0]] || a - b; });
    order.forEach(function (s) {
      var best = -1;
      for (j = 0; j < n; j++) if (!used[j] && (best < 0 || v[s][j] > v[s][best])) best = j;
      xi[s] = best; if (best >= 0) used[best] = true;
    });
    while (go && guard++ < 8) {
      go = false;
      for (i = 0; i < 11; i++) {
        if (xi[i] < 0) continue;
        for (k = i + 1; k < 11; k++) if (xi[k] >= 0 && v[i][xi[k]] + v[k][xi[i]] > v[i][xi[i]] + v[k][xi[k]] + 0.01) { j = xi[i]; xi[i] = xi[k]; xi[k] = j; go = true; }
        for (j = 0; j < n; j++) if (!used[j] && v[i][j] > v[i][xi[i]] + 0.01) { used[xi[i]] = false; used[j] = true; xi[i] = j; go = true; }
      }
    }
    return xi.map(function (q) { return q < 0 ? null : men[q]; });
  };

  /* Seven for the bench: a keeper, then cover for each part of the side. */
  L.bench = function (men, size) {
    var out = [], left = men.slice(), want = ['GK', 'CB', 'CM', 'ST', 'WM', 'FB', '', '', ''];
    var top = function (pos) {
      var b = null, bs = -1;
      left.forEach(function (m) { if (pos && m.def.pos !== pos) return; if (!pos && m.def.pos === 'GK') return; var s = L.worth(m.def, m.cond, [m.def.pos]); if (s > bs) { bs = s; b = m; } });
      return b;
    };
    for (var i = 0; i < want.length && out.length < (size || 7) && left.length; i++) {
      var m = top(want[i]) || top('');
      if (!m) break;
      out.push(m); left.splice(left.indexOf(m), 1);
    }
    return out;
  };

  /* Best eleven and seven spare from everybody available. */
  L.pick = function (men, formation) {
    var xi = L.arrange(men, formation);
    return { xi: xi, bench: L.bench(men.filter(function (m) { return xi.indexOf(m) < 0; })) };
  };
})(typeof window !== 'undefined' ? window : globalThis);
