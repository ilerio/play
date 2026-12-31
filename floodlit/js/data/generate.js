/* Invented people: names, attributes, looks, and whole squads. */
(function (root) {
  'use strict';
  var FL = root.FL = root.FL || {};

  /* Names are assembled from made-up syllables, so nobody real is intended.
     Each country has its own sound: first halves, first ends, last halves,
     last ends. */
  var SOUNDS = {
    Merrow: ['Bra Cal Den El Fen Gar Hol Iv Jor Kel Lor Mar Nev Os Per Quil Ror Sev Tam Ul Ves Wil Yor Zan', 'an ek in o ric us en ard il ov am eth is or',
      'Ald Bram Cor Dray Esk Farn Gris Hask Inver Jast Kest Lund Mor Nor Ost Pell Quen Rav Stav Thorn Umber Vant Wex Yarr Zell', 'ick ane or by holt ley en mere ova ski row well ard ish oke ano ett une dale ix'],
    Castravia: ['Al Ber Cris Dar Emi Fa Gon Hu Is Jo Lu Man Ni Ra San To', 'aro ino elio ito erto abio ando io enzo uel', 'Mon Cal Var Rom Sal Tor Bel Cor Quin Ver Zar Pal', 'tero vera dasco enza agra illo anza udo erez oza ador'],
    Tavaro: ['An Bru Ce Da En Fe Gia Lo Ma Ni Pa Ro Sa Vi', 'dro no sare rio zo derico co renzo teo colo olo berto', 'Bel Cas Dor Fer Gal Lom Mar Pel Riv Tos Val Zam', 'letti one ini asco uzzi ardi ella essi orno anti'],
    Lirien: ['Al Ba Cor Di Et Fa Gau Hu Ju Lu Ma No Re Thi', 'ain stien entin dier ienne bien tier go lien cien thieu el mi bault', 'Bau Cha Del Fon Gir Lau Mor Per Ros Sor Val Ver', 'mont lier ache tenay ard ent eau elle ignac ois'],
    Ostrel: ['Al Ben Cas Die Em Flo Han Jo Kon Lu Mor No Ot Rud', 'brecht jamin par ter il rian nes hann rad kas itz ah to olf', 'Bren Dor Eich Fal Gro Hein Kess Lan Mul Reu Stein Wald', 'ner mann hof berg ler rath inger feld ke haus'],
    Drennow: ['Al Bo Da Dra Go Iv Kos Mi Ni Pav Ra Ste Vla Zor', 'ek ris mir gan ran an ta lan kola el dek fan do in', 'Bel Dra Gor Jan Kov Lis Mar Nov Pet Rad Sto Zel', 'ovic enko ak insky ov ar ic uk anov ek'],
    Haldmark: ['An Bjo Ei Fre Gun Ha Jon Kje Lar Mag Ni Ol Sig Tor', 'ders rn nar drik nar kon as til s nus ls af urd stein', 'Aas Berg Dahl Ek Fjel Hol Kron Lind Nor Sand Skar Vik', 'sen gaard strom vik lund moen heim dal nes by'],
    Kassandu: ['Ka Odu Te Ma Se Ba Yo Da Ne Ju Ako Zu', 'ndo kari mba la bo sso ye ku ri ma', 'Mban Oso Kwa Dia Tan Ado Balo Chi Ngu Sema Okan Faye', 'da ro sha llo ko wu gun mbe ru ti la ne']
  };
  var READY = {};
  function sounds(n) { return READY[n] || (READY[n] = (SOUNDS[n] || SOUNDS.Merrow).map(function (s) { return s.split(' '); })); }
  FL.NATIONS = Object.keys(SOUNDS);

  var ATTRS = ['pace', 'stamina', 'strength', 'passing', 'shooting', 'dribbling', 'tackling', 'positioning', 'heading', 'keeping'];
  FL.ATTRS = ATTRS;
  FL.POSITIONS = ['GK', 'CB', 'FB', 'CM', 'WM', 'ST'];
  FL.POS_NAME = { GK: 'Goalkeeper', CB: 'Centre-back', FB: 'Full-back', CM: 'Midfielder', WM: 'Winger', ST: 'Striker' };

  /* How each position differs from the player's general level. */
  var SHAPES = FL.SHAPES = {
    GK: { pace: -18, stamina: -8, strength: 0, passing: -8, shooting: -30, dribbling: -26, tackling: -26, positioning: 4, heading: -14, keeping: 6 },
    FB: { pace: 5, stamina: 6, strength: 0, passing: 0, shooting: -16, dribbling: -2, tackling: 5, positioning: 3, heading: -2, keeping: -60 },
    CB: { pace: -5, stamina: 0, strength: 9, passing: -5, shooting: -20, dribbling: -12, tackling: 9, positioning: 7, heading: 9, keeping: -60 },
    CM: { pace: 0, stamina: 8, strength: 0, passing: 8, shooting: 0, dribbling: 3, tackling: 1, positioning: 3, heading: -3, keeping: -60 },
    WM: { pace: 8, stamina: 5, strength: -5, passing: 4, shooting: 1, dribbling: 8, tackling: -8, positioning: -2, heading: -8, keeping: -60 },
    ST: { pace: 5, stamina: -2, strength: 3, passing: -3, shooting: 10, dribbling: 5, tackling: -18, positioning: 4, heading: 5, keeping: -60 }
  };
  /* What matters in each position. Weights add up to 1. */
  var NEEDS = FL.NEEDS = {
    GK: { keeping: 0.72, positioning: 0.14, passing: 0.06, pace: 0.04, strength: 0.04 },
    CB: { tackling: 0.30, positioning: 0.22, heading: 0.18, strength: 0.14, pace: 0.10, passing: 0.06 },
    FB: { tackling: 0.24, pace: 0.20, positioning: 0.16, stamina: 0.14, passing: 0.14, dribbling: 0.12 },
    CM: { passing: 0.30, dribbling: 0.14, positioning: 0.14, stamina: 0.14, tackling: 0.14, shooting: 0.08, strength: 0.06 },
    WM: { pace: 0.24, dribbling: 0.26, passing: 0.20, shooting: 0.12, stamina: 0.10, positioning: 0.08 },
    ST: { shooting: 0.34, pace: 0.16, dribbling: 0.14, positioning: 0.14, heading: 0.12, strength: 0.10 }
  };
  var OFFSET = {};
  Object.keys(NEEDS).forEach(function (p) { var s = 0; for (var k in NEEDS[p]) s += NEEDS[p][k] * SHAPES[p][k]; OFFSET[p] = s; });

  /* How good he is in a position, on the same scale as a club's level. The
     game reckons with this one: prices, wages, who is picked, who wins. */
  FL.rate = function (attrs, pos) { var s = -OFFSET[pos], w = NEEDS[pos]; for (var k in w) s += w[k] * attrs[k]; return s; };
  /* And his rating, the number people see: the average of the skills his
     position needs, each for its share, and of nothing else. That is 3 to 6
     more, because a man of a club's level is better than it at his own job.
     FL.level goes back. Turn it before rounding, never after. */
  FL.shown = function (v, pos) { return v + OFFSET[pos]; };
  FL.level = function (v, pos) { return v - OFFSET[pos]; };

  /* How well a man of one position fills another, 0 to 1. */
  var FITS = { CBFB: 0.93, FBCB: 0.90, FBWM: 0.92, WMFB: 0.88, CMWM: 0.93, WMCM: 0.92, WMST: 0.93, STWM: 0.91, CMCB: 0.88, CBCM: 0.86, CMST: 0.88, STCM: 0.86, CMFB: 0.88, FBCM: 0.87 };
  FL.fits = function (from, to) { return from === to ? 1 : from === 'GK' || to === 'GK' ? 0.35 : FITS[from + to] || 0.80; };

  /* A formation slot: position, depth 0 (back line) to 1 (front line),
     side -1 (left) to 1 (right), shirt number, and its short label. */
  var BACK4 = [['GK', 0, 0, 1, 'GK'], ['FB', 0.05, -0.82, 3, 'LB'], ['CB', 0, -0.27, 5, 'CB'], ['CB', 0, 0.27, 6, 'CB'], ['FB', 0.05, 0.82, 2, 'RB']];
  var BACK3 = [['GK', 0, 0, 1, 'GK'], ['CB', 0.02, -0.5, 5, 'CB'], ['CB', 0, 0, 6, 'CB'], ['CB', 0.02, 0.5, 3, 'CB']];
  FL.FORMATIONS = {
    '4-4-2': BACK4.concat([['WM', 0.52, -0.85, 11, 'LM'], ['CM', 0.42, -0.26, 4, 'CM'], ['CM', 0.5, 0.26, 8, 'CM'], ['WM', 0.52, 0.85, 7, 'RM'], ['ST', 0.95, -0.22, 10, 'ST'], ['ST', 1, 0.24, 9, 'ST']]),
    '4-3-3': [BACK4[0], ['FB', 0.07, -0.82, 3, 'LB'], BACK4[2], BACK4[3], ['FB', 0.07, 0.82, 2, 'RB'], ['CM', 0.34, 0, 4, 'DM'], ['CM', 0.52, -0.42, 8, 'CM'], ['CM', 0.52, 0.42, 10, 'CM'], ['WM', 0.9, -0.8, 11, 'LW'], ['ST', 1, 0, 9, 'ST'], ['WM', 0.9, 0.8, 7, 'RW']],
    '4-2-3-1': BACK4.concat([['CM', 0.33, -0.25, 4, 'DM'], ['CM', 0.36, 0.25, 8, 'CM'], ['WM', 0.72, -0.8, 11, 'LM'], ['CM', 0.70, 0, 10, 'AM'], ['WM', 0.72, 0.8, 7, 'RM'], ['ST', 1, 0, 9, 'ST']]),
    '4-5-1': BACK4.concat([['WM', 0.56, -0.85, 11, 'LM'], ['CM', 0.46, -0.36, 8, 'CM'], ['CM', 0.34, 0, 4, 'DM'], ['CM', 0.46, 0.36, 10, 'CM'], ['WM', 0.56, 0.85, 7, 'RM'], ['ST', 1, 0, 9, 'ST']]),
    '3-5-2': BACK3.concat([['WM', 0.44, -0.9, 11, 'LM'], ['CM', 0.46, -0.36, 8, 'CM'], ['CM', 0.32, 0, 4, 'DM'], ['CM', 0.50, 0.36, 10, 'CM'], ['WM', 0.44, 0.9, 7, 'RM'], ['ST', 0.95, -0.22, 2, 'ST'], ['ST', 1, 0.24, 9, 'ST']]),
    '5-3-2': [BACK3[0], ['FB', 0.14, -0.88, 3, 'LB'], ['CB', 0.02, -0.45, 5, 'CB'], BACK3[2], ['CB', 0.02, 0.45, 4, 'CB'], ['FB', 0.14, 0.88, 2, 'RB'], ['CM', 0.48, -0.42, 8, 'CM'], ['CM', 0.38, 0, 7, 'DM'], ['CM', 0.48, 0.42, 10, 'CM'], ['ST', 0.95, -0.22, 11, 'ST'], ['ST', 1, 0.24, 9, 'ST']],
    '3-4-3': BACK3.concat([['WM', 0.48, -0.88, 2, 'LM'], ['CM', 0.40, -0.25, 4, 'CM'], ['CM', 0.46, 0.25, 8, 'CM'], ['WM', 0.48, 0.88, 7, 'RM'], ['WM', 0.90, -0.66, 11, 'LW'], ['ST', 1, 0, 9, 'ST'], ['WM', 0.90, 0.66, 10, 'RW']])
  };

  /* A club's twenty-two: how many of each position, and a rough pecking order. */
  FL.SQUAD_PLAN = { GK: 2, CB: 4, FB: 4, CM: 5, WM: 4, ST: 3 };

  FL.makeName = function (rng, nation) {
    var s = sounds(nation || 'Merrow');
    return { first: rng.pick(s[0]) + rng.pick(s[1]), last: rng.pick(s[2]) + rng.pick(s[3]) };
  };

  FL.makeLook = function (rng) { return { skin: rng.int(0, 4), hair: rng.int(0, 4), style: rng.int(0, 3) }; };

  /* Attributes for a position around a level. spread is how lumpy he is. */
  FL.makeAttrs = function (rng, pos, level, spread) {
    var shape = SHAPES[pos], a = {}, sum;
    for (var i = 0; i < ATTRS.length; i++) a[ATTRS[i]] = level + shape[ATTRS[i]] + rng.gauss() * (spread === undefined ? 7 : spread);
    // nudge the whole man so that his rating comes out at the level asked for
    sum = level - FL.rate(a, pos);
    for (i = 0; i < ATTRS.length; i++) a[ATTRS[i]] = FL.clamp(a[ATTRS[i]] + sum, 5, 98);
    return a;
  };

  FL.makePlayer = function (rng, pos, level, nation) {
    var a = FL.makeAttrs(rng, pos, level + rng.gauss() * 4), n = FL.makeName(rng, nation);
    for (var k in a) a[k] = Math.round(a[k]);
    // what he is known for goes by his name, and takes nothing from the dice everything else is made with
    var known = FL.Traits.deal(pos, a, FL.rate(a, pos), function (k) { return new FL.Rng('trait:' + n.first + n.last + pos + k).next(); });
    return { first: n.first, last: n.last, pos: pos, attrs: a, look: FL.makeLook(rng), traits: known };
  };

  /* A match-ready side for a one-off game: eleven to start and seven spare. */
  FL.makeTeam = function (club, seed) {
    var rng = new FL.Rng(club.name + ':' + seed), slots = FL.FORMATIONS[club.formation], used = {};
    function man(pos, level, num) {
      var p = FL.makePlayer(rng, pos, level, club.nation);
      while (used[p.last]) { var n = FL.makeName(rng, club.nation); p.first = n.first; p.last = n.last; }
      used[p.last] = true; p.num = num;
      return p;
    }
    var players = slots.map(function (s) { return man(s[0], club.level, s[3]); });
    var bench = ['GK', 'CB', 'FB', 'CM', 'WM', 'ST', 'CM'].map(function (pos, i) { return man(pos, club.level - 4, 12 + i); });
    return { name: club.name, short: club.short, club: club, kit: club.kit, keeper: club.keeper, formation: club.formation, players: players, bench: bench };
  };

  /* How strong a club's eleven is in a friendly: attack, midfield, defence
     (with the keeper) and all together, each the average rating of the men
     there. level: all together, on the scale of a club's level. */
  var known = {};
  FL.strength = function (club) {
    if (known[club.id]) return known[club.id];
    var slots = FL.FORMATIONS[club.formation], sum = [0, 0, 0], n = [0, 0, 0], level = 0;
    FL.makeTeam(club, 'squad').players.forEach(function (p, i) {
      var s = slots[i], k = s[0] === 'ST' || (s[0] === 'WM' && s[1] > 0.8) ? 0 : s[0] === 'CM' || s[0] === 'WM' ? 1 : 2;
      var r = FL.rate(p.attrs, s[0]); level += r; sum[k] += FL.shown(r, s[0]); n[k]++;
    });
    return (known[club.id] = { att: Math.round(sum[0] / n[0]), mid: Math.round(sum[1] / n[1]), def: Math.round(sum[2] / n[2]), all: Math.round((sum[0] + sum[1] + sum[2]) / 11), level: Math.round(level / 11) });
  };
  /* The home side's share of the points, 0 to 1. Fitted to 38,000 matches
     played out by sim/story.js; being at home is worth about 2. */
  FL.favour = function (home, away) { return 1 / (1 + Math.exp(-(FL.strength(home).level - FL.strength(away).level + 2) / 8.8)); };
})(typeof window !== 'undefined' ? window : globalThis);
