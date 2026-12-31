/* How a side is told to play: the settings, what they are called, and what
   they do. Used by the match told in words, the match engine and the menus. */
(function (root) {
  'use strict';
  var FL = root.FL = root.FL || {};
  var T = FL.Tactics = {};

  T.MENTALITY = [
    { v: -2, name: 'Shut up shop', say: 'Hardly attack. Very hard to break down.' },
    { v: -1, name: 'Defend', say: 'Fewer chances at both ends.' },
    { v: 0, name: 'Balanced', say: 'A bit of everything.' },
    { v: 1, name: 'Attack', say: 'More chances at both ends.' },
    { v: 2, name: 'All-out attack', say: 'Throw men forward and hope.' }
  ];
  T.PRESS = [
    { v: -1, name: 'Sit off', say: 'Saves legs, gives up midfield.' },
    { v: 0, name: 'Normal', say: 'Close down in your own half.' },
    { v: 1, name: 'Press high', say: 'Wins the ball back, tires players faster.' }
  ];
  T.TEMPO = [
    { v: -1, name: 'Patient', say: 'Fewer attacks, better ones.' },
    { v: 0, name: 'Normal', say: 'Mix it up.' },
    { v: 1, name: 'Quick', say: 'More attacks at both ends, more tiring.' }
  ];
  T.WIDTH = [
    { v: -1, name: 'Narrow', say: 'Through the middle.' },
    { v: 0, name: 'Normal', say: 'Both ways.' },
    { v: 1, name: 'Wide', say: 'Down the wings and cross it.' }
  ];
  T.STYLE = [
    { v: 0, name: 'Normal', say: 'Attack as it comes.' },
    { v: 1, name: 'Counter', say: 'Wait, then break. Best against sides that attack.' }
  ];

  /* Roles by position. att, mid and def shift how much a man adds to each
     part of the side. In an attack, run is how keen he is to break forward,
     go how many metres further up he waits with his side on the ball, and
     tuck how close he keeps to his own flank. */
  T.ROLES = {
    GK: [{ k: 'line', name: 'Keeper', say: 'Stays home.' }, { k: 'sweeper', name: 'Sweeper keeper', say: 'Quick off his line. Good against balls in behind.', mid: 0.06 }],
    CB: [{ k: 'stopper', name: 'Stopper', say: 'Defends first.' }, { k: 'playmaker', name: 'Ball player', say: 'Starts moves from the back.', mid: 0.18, def: -0.12 }],
    FB: [{ k: 'normal', name: 'Full-back', say: 'Goes when it is safe.' }, { k: 'attack', name: 'Overlap', say: 'Gets forward often.', att: 0.22, def: -0.20, run: 3.4, go: 8 }, { k: 'hold', name: 'Stay back', say: 'Never leaves his post.', att: -0.10, def: 0.12, run: 0, go: -8 }],
    CM: [{ k: 'normal', name: 'All-rounder', say: 'Box to box.' }, { k: 'hold', name: 'Holder', say: 'Screens the defence.', att: -0.22, def: 0.28, run: 0.15, go: -7 }, { k: 'maker', name: 'Playmaker', say: 'The ball goes through him.', mid: 0.24, def: -0.18, run: 0.7 }, { k: 'runner', name: 'Runner', say: 'Breaks into the box.', att: 0.28, mid: -0.10, def: -0.12, run: 2.6, go: 4 }],
    WM: [{ k: 'normal', name: 'Winger', say: 'Hugs the line and crosses.' }, { k: 'inside', name: 'Cut inside', say: 'Comes in to shoot.', att: 0.14, mid: -0.06, run: 1.3, tuck: 0.45 }, { k: 'track', name: 'Track back', say: 'Helps his full-back.', att: -0.18, def: 0.22, run: 0.5, go: -6 }],
    ST: [{ k: 'normal', name: 'Striker', say: 'Leads the line.' }, { k: 'poacher', name: 'Poacher', say: 'Lives off the last man.', att: 0.10, mid: -0.08, run: 1.5, go: 3 }, { k: 'target', name: 'Target man', say: 'Holds it up and wins headers.', mid: 0.06, run: 0.6 }, { k: 'deep', name: 'Drop deep', say: 'Links with midfield.', att: -0.14, mid: 0.26, run: 0.6, go: -8 }]
  };
  T.role = function (pos, k) { var l = T.ROLES[pos] || T.ROLES.CM; for (var i = 0; i < l.length; i++) if (l[i].k === k) return l[i]; return l[0]; };

  /* What a way of playing looks like on the grass: metres, and how many times
     as long. Everything you see goes by this one: the wide view between
     attacks, the attacks you play and the ones they do. All of it is nothing
     (or once) for a side that is told nothing in particular. */
  T.look = function (t) {
    var m = t.mentality || 0, p = t.press || 0, q = t.tempo || 0, w = t.width || 0, c = t.counter ? 1 : 0;
    return {
      bold: m, press: p, tempo: q, width: w, counter: c,
      // the back line, with the ball and without it
      lineA: 5 * m - 3 * c, lineD: 2.5 * m + 5 * p - 6 * c,
      // how many metres further up than that the midfield and the full-backs go with the ball
      join: Math.max(0, 2 * m),
      // front to back without the ball. Sitting off everybody comes back; waiting to break, the front men do not
      lenD: p < 0 ? -5 : p > 0 ? -2 : 5 * c,
      // half the width of the side, with the ball and without it
      halfA: 6.5 * w, halfD: 2 * w,
      // the wide view: seconds on the ball, how far it is played, how fast it is carried
      keep: q < 0 ? 1.9 : q > 0 ? 0.45 : 1, far: 14 - (q < 0 ? 3 : 0) + (q > 0 ? 6 : 0), carry: q < 0 ? 0.5 : q > 0 ? 0.95 : 0.75
    };
  };

  T.create = function (formation) {
    return { formation: formation || '4-4-2', mentality: 0, press: 0, tempo: 0, width: 0, counter: 0, roles: ['', '', '', '', '', '', '', '', '', '', ''], takers: { corner: -1, freekick: -1, penalty: -1 } };
  };

  /* The plans: one choice in place of the settings above. A club's style is
     the plan its computer manager starts with. */
  T.PLANS = [
    { k: 'balanced', name: 'Balanced', say: 'A bit of everything.' },
    { k: 'possession', name: 'Keep the ball', say: 'Patient and wide. Fewer attacks, better ones.', tempo: -1, width: 1 },
    { k: 'pressing', name: 'Press them', say: 'Win it back high up. Tiring.', press: 1, tempo: 1 },
    { k: 'counter', name: 'Hit on the break', say: 'Wait, then go. Good against sides that attack.', counter: 1, mentality: -1 },
    { k: 'direct', name: 'Get it forward', say: 'Quick and through the middle.', tempo: 1, width: -1 }
  ];
  /* How bold, on top of the plan. */
  T.NOW = [{ v: -1, name: 'Defend' }, { v: 0, name: 'Normal' }, { v: 1, name: 'Attack' }];
  var PARTS = ['press', 'tempo', 'width', 'counter'];

  /* The plan a side plays, or null for settings from before there were plans
     that are none of them. Those are kept until a plan is picked. */
  T.plan = function (t) { return T.PLANS.filter(function (p) { return PARTS.every(function (k) { return (p[k] || 0) === (t[k] || 0); }); })[0] || null; };
  T.now = function (t) { var p = T.plan(t), d = (t.mentality || 0) - (p && p.mentality || 0); return d < 0 ? -1 : d > 0 ? 1 : 0; };
  /* What to change for another plan, or to be bolder or safer with this one. */
  T.toPlan = function (t, k) {
    var p = T.PLANS.filter(function (q) { return q.k === k; })[0] || T.PLANS[0], c = { mentality: (p.mentality || 0) + T.now(t) };
    PARTS.forEach(function (q) { c[q] = p[q] || 0; });
    return c;
  };
  T.toNow = function (t, v) { var p = T.plan(t); return { mentality: (p && p.mentality || 0) + v }; };
  /* Settings that are no plan, in words. */
  T.words = function (t) {
    var l = [[T.PRESS, t.press], [T.TEMPO, t.tempo], [T.WIDTH, t.width], [T.STYLE, t.counter]].filter(function (q) { return q[1]; }).map(function (q) { return q[0].filter(function (o) { return o.v === q[1]; })[0].name.toLowerCase(); }).join(', ');
    return l ? l[0].toUpperCase() + l.slice(1) + '.' : '';
  };

  T.forStyle = function (style, formation) { var t = T.create(formation); return Object.assign(t, T.toPlan(t, style)); };
})(typeof window !== 'undefined' ? window : globalThis);
