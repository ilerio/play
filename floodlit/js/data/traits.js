/* Traits: the one thing a man is known for, on top of his ratings. About one
   player in three has one and the best can have two. All of them are good.

   Each entry: n its name, t what it does in a few words, pos who can have it,
   by the skill it goes with. A man is never known for something he is bad at.
   What they do on the pitch is in match/ and what they do in a match told in
   words is in sim/story.js; the numbers for both are here, side by side, so
   that a trait is worth about the same either way. */
(function (root) {
  'use strict';
  var FL = root.FL = root.FL || {};
  var T = FL.Traits = {};

  T.ALL = {
    hands: { n: 'Safe Hands', t: 'Holds shots that others push out.', pos: ['GK'], by: 'keeping' },
    cat: { n: 'Cat', t: 'Reacts sooner to a shot.', pos: ['GK'], by: 'keeping' },
    head: { n: 'Iron Head', t: 'Heads it harder and surer, even with a man on him.', pos: ['CB', 'ST'], by: 'heading' },
    wall: { n: 'Brick Wall', t: 'Blocks more shots.', pos: ['CB'], by: 'positioning' },
    engine: { n: 'Engine', t: 'Tires much more slowly.', pos: ['FB'], by: 'stamina' },
    whip: { n: 'Whip', t: 'His crosses are faster and find their man.', pos: ['FB', 'WM'], by: 'passing' },
    long: { n: 'Long Shot King', t: 'Hits it harder and straighter from over 20 metres.', pos: ['CM', 'ST'], by: 'shooting' },
    thread: { n: 'Threader', t: 'Weights a ball into space just right.', pos: ['CM'], by: 'passing' },
    thief: { n: 'Ball Thief', t: 'Wins more tackles and gives away fewer fouls.', pos: ['CM'], by: 'tackling' },
    feet: { n: 'Quick Feet', t: 'Leaves a man standing for longer when he slips past him.', pos: ['WM'], by: 'dribbling' },
    burn: { n: 'Afterburner', t: 'Faster when he knocks it ahead and chases it.', pos: ['WM'], by: 'pace' },
    ice: { n: 'Ice Cold', t: 'Calm when he is through on goal, and from the spot.', pos: ['ST'], by: 'shooting' },
    first: { n: 'One Touch', t: 'Shoots as well first time as he does when he is set.', pos: ['ST'], by: 'shooting' },
    dead: { n: 'Dead Ball', t: 'Better free kicks and corners.', pos: ['FB', 'CM', 'WM', 'ST'], by: 'passing' }
  };
  T.KEYS = Object.keys(T.ALL);

  /* How likely a man is to have one, and a second, by how good he is or will
     be (on the scale of a club's level). */
  T.ODDS = { one: [[45, 0.1], [60, 0.22], [75, 0.45], [90, 0.8]], two: [[70, 0], [80, 0.25], [92, 0.55]] };
  function odds(l, v) { for (var i = 0; i < l.length; i++) if (v <= l[i][0]) return i ? FL.lerp(l[i - 1][1], l[i][1], (v - l[i - 1][0]) / (l[i][0] - l[i - 1][0])) : l[0][1]; return l[l.length - 1][1]; }

  /* What he is known for: a list of keys, most of the time an empty one. roll
     gives a number from 0 to 1 for a name, always the same one for the same
     man, so that nothing else in the world changes because of this and an old
     career gets the same ones whenever it is opened. */
  T.deal = function (pos, attrs, level, roll) {
    var out = [], left, w, sum, i, x, n = roll('one') < odds(T.ODDS.one, level) ? roll('two') < odds(T.ODDS.two, level) ? 2 : 1 : 0;
    left = T.KEYS.filter(function (k) { return T.ALL[k].pos.indexOf(pos) >= 0; });
    while (out.length < n && left.length) {
      // the better he is at what it goes with, against what is usual in his place, the likelier; the one for anybody is rarer
      w = left.map(function (k) { var q = T.ALL[k]; return Math.exp((attrs[q.by] - level - FL.SHAPES[pos][q.by]) * 0.09) * (k === 'dead' ? 0.35 : 1); });
      sum = w.reduce(function (a, b) { return a + b; }, 0); x = roll('which' + out.length) * sum;
      for (i = 0; i < left.length - 1 && (x -= w[i]) >= 0; i++);
      out.push(left[i]); left.splice(i, 1);
    }
    return out;
  };

  /* What each is worth in a match told in words, where nobody sees it done: how
     many times as likely a goal is, of the kinds it has to do with. */
  T.TOLD = {
    hands: 0.93, cat: 0.92,                       // any shot at him, but a penalty
    wall: 0.95,                                   // any shot at his side, each
    head: { for: 1.3, against: 0.93, up: 1.7 },   // from a corner: his own, theirs, and how much oftener it is for him
    engine: 0.6,                                  // of the tiredness
    whip: 1.2, thread: 1.2,                       // attacks down his side, and balls through, that he begins or makes
    long: 1.25,                                   // from the edge of the box
    thief: { men: 1.5, foul: 0.45 },              // rating points for the midfield, and of the bookings
    feet: 1.12, burn: 1.15,                       // down the side and in the build-up, and on the break
    ice: { through: 1.15, pen: 0.09 }, first: 1.12,       // through on goal and penalties, and anything laid on for him
    dead: { corner: 1.2, freekick: 1.6, pick: 14 }        // what he takes, and how much sooner he is asked to, in rating points
  };

  T.has = function (def, k) { return !!def && !!def.traits && def.traits.indexOf(k) >= 0; };
  T.names = function (list) { return (list || []).map(function (k) { return T.ALL[k].n; }); };
})(typeof window !== 'undefined' ? window : globalThis);
