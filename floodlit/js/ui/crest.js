/* Club badges and little shirts, painted pixel by pixel from a club's own
   colours and emblem. */
(function (root) {
  'use strict';
  var FL = root.FL = root.FL || {};

  // nine rows of nine; # is ink
  var EMBLEM = {
    lantern: '....#..../...###.../..#####../..#.#.#../..#.#.#../..#.#.#../..#####../...###.../....#....',
    wave: '........./..##...../.#..#..##/#....##../........./..##...../.#..#..##/#....##../.........',
    anvil: '........./########./.########/..#####../...###.../...###.../..#####../.#######./.........',
    tree: '....#..../...###.../..#####../...###.../..#####../.#######./....#..../....#..../...###...',
    bird: '........./##......./.###...#./..####.##/...######/....####./...###.../..#..#.../.........',
    feather: '......##./....####./...###.#./..###.##./..##.##../.##.##.../.#.##..../.##....../#........',
    reed: '.#..#..#./.#..#..#./.#..#..#./..#.#.#../..#.#.#../...###.../....#..../....#..../....#....',
    thorn: '....#..../..#.#..../..###..../....#.#../....###../..#.#..../..###..../....#..../....#....',
    hammer: '.#######./.#######./.#######./....#..../....#..../....#..../....#..../....#..../....#....',
    anchor: '...###.../...#.#.../...###.../.#######./....#..../#...#...#/##..#..##/.#######./...###...',
    wheat: '....#..../..#.#.#../..##.##../..#.#.#../..##.##../..#.#.#../...###.../....#..../....#....',
    sun: '....#..../.#.....#./...###.../..#####../#.#####.#/..#####../...###.../.#.....#./....#....',
    horn: '#.......#/##.....##/.##...##./..#####../..#####../..#.#.#../...###.../...###.../....#....',
    ship: '....#..../...##..../..###.#../.####.##./....#..../#########/.#######./..#####../.........',
    paw: '..#...#../..#...#../#..#.#..#/#.......#/...###.../..#####../.#######./.###.###./.........',
    boat: '....#..../....##.../....###../....####./....#..../.########/..######./........./#.#.#.#.#',
    flame: '....#..../....##.../...###.../..####.#./..######./.###.###./.##...##./..##.##../...###...',
    gear: '...###.../.#.###.#./.#######./###...###/###...###/###...###/.#######./.#.###.#./...###...',
    shoe: '..#####../.##...##./##.....##/#.......#/#.......#/##.....##/.#.....#./.##...##./.##...##.',
    hex: '....#..../..#####../.###.###./.##...##./.##...##./.##...##./.###.###./..#####../....#....',
    drop: '....#..../....#..../...###.../..#####../..#####../.#######./.#######./..#####../...###...',
    flower: '...###.../...###.../.##.#.##./###.#.###/.#######./..#.#.#../.##.#.##./....#..../....#....',
    cross: '...###.../...###.../...###.../#########/#########/#########/...###.../...###.../...###...',
    ring: '..#####../.##...##./##.....##/#.......#/#.......#/#.......#/##.....##/.##...##./..#####..',
    star: '....#..../....#..../...###.../#########/.#######./..#####../.###.###./.##...##./.#.....#.',
    moon: '...####../..###..../.###...../.###...../.###...../.###...../.####...#/..######./...####..',
    arrow: '....#..../...###.../..#####../.#.###.#./...###.../...###.../...###.../..#.#.#../..#...#..',
    leaf: '......##./...#####./..######./.###.###./.##.####./.#.####../.#####.../#..##..../#........'
  };

  // left edge of each row for three outlines, 15 wide and 17 high
  var SHAPE = [
    [0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 1, 1, 2, 3, 5, 6],
    [4, 2, 1, 1, 0, 0, 0, 0, 0, 0, 0, 0, 0, 1, 1, 2, 4],
    [2, 1, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 1, 2]
  ];
  var W = 15, H = 17, made = {};

  function dark(h, k) { var n = parseInt(h.slice(1), 16); return 'rgb(' + [n >> 16, n >> 8 & 255, n & 255].map(function (v) { return Math.round(v * k); }) + ')'; }

  function paint(club) {
    var c = document.createElement('canvas'), x = c.getContext('2d'), k = club.kit, s = SHAPE[club.id % 3], e = (EMBLEM[club.badge] || EMBLEM.star).split('/'), i, j;
    c.width = W + 2; c.height = H + 2;
    var plain = { style: 'plain', shirt: k.shirt, alt: k.shirt }, ink = null, gap = -1;
    [k.alt, k.shorts, '#ffffff', '#10151f'].forEach(function (h, n) { var g = FL.kitGap(plain, { style: 'plain', shirt: h, alt: h }) - n * 14; if (g > gap) { gap = g; ink = h; } });
    for (j = 0; j < H; j++) for (i = s[j]; i < W - s[j]; i++) {
      var edge = i === s[j] || i === W - 1 - s[j] || j === 0 || j === H - 1 || (j > 0 && (i < s[j - 1] || i > W - 1 - s[j - 1])) || (j < H - 1 && (i < s[j + 1] || i > W - 1 - s[j + 1]));
      x.fillStyle = edge ? ink : i > 7 ? dark(k.shirt, 0.88) : k.shirt; x.fillRect(i + 1, j + 1, 1, 1);
    }
    x.fillStyle = ink;
    for (j = 0; j < 9; j++) for (i = 0; i < 9; i++) if (e[j][i] === '#') x.fillRect(i + 4, j + (club.id % 3 ? 5 : 4), 1, 1);
    return c;
  }

  /* A fresh canvas each time, because an element can only be in one place. */
  FL.crest = function (club, size) {
    var key = [club.id, club.badge, club.kit.shirt, club.kit.alt, club.kit.shorts].join(), src = made[key] || (made[key] = paint(club)), c = document.createElement('canvas');
    c.width = src.width; c.height = src.height; c.getContext('2d').drawImage(src, 0, 0);
    c.className = 'crest'; c.style.height = (size || 38) + 'px'; c.setAttribute('aria-hidden', 'true');
    return c;
  };

  FL.shirt = function (kit) {
    var c = document.createElement('canvas'), x = c.getContext('2d');
    c.width = 7; c.height = 8; c.className = 'kit'; c.setAttribute('aria-hidden', 'true');
    for (var py = 0; py < 8; py++) for (var px = 0; px < 7; px++) {
      if (!((px > 0 && px < 6) || py < 3) || (py === 0 && px === 3)) continue;
      var alt = kit.style === 'hoops' ? py & 1 : kit.style === 'stripes' ? px & 1 : kit.style === 'halves' ? px > 3 : kit.style === 'sash' ? Math.abs(px - py * 0.75) < 0.9 : false;
      x.fillStyle = alt ? kit.alt : kit.shirt; x.fillRect(px, py, 1, 1);
    }
    return c;
  };

  /* A player's face: the same hair and skin he has on the pitch. */
  var SKIN = ['#f1c7a2', '#dba67c', '#b97f56', '#8a5a3a', '#5e3b28'], HAIR = ['#2a2019', '#5a3a20', '#a8742f', '#d9b45a', '#8f3b1f'];
  FL.face = function (look, kit, size) {
    var c = document.createElement('canvas'), x = c.getContext('2d'), s = SKIN[look.skin], h = HAIR[look.hair], f = function (col, a, b, w, g) { x.fillStyle = col; x.fillRect(a, b, w, g); };
    c.width = 16; c.height = 16; c.className = 'face'; c.style.height = (size || 40) + 'px'; c.setAttribute('aria-hidden', 'true');
    f(kit.shirt, 1, 13, 14, 3); f(kit.alt || kit.shirt, 6, 13, 4, 1); f(dark(s, 0.8), 6, 11, 4, 3);
    f(s, 4, 4, 8, 8); f(s, 3, 6, 10, 4); f(dark(s, 0.86), 11, 5, 1, 7);
    f('#ffffff', 5, 7, 2, 1); f('#ffffff', 9, 7, 2, 1); f('#1a1a22', 6, 7, 1, 1); f('#1a1a22', 9, 7, 1, 1); f(dark(s, 0.7), 7, 9, 2, 1); f(dark(s, 0.55), 6, 10, 4, 1);
    if (look.style === 3) f(h, 4, 3, 8, 1);
    else { f(h, 4, 2, 8, 2); f(h, 3, 3, 2, 3); f(h, 11, 3, 2, 3); if (look.style === 1) { f(h, 2, 4, 2, 7); f(h, 12, 4, 2, 7); } if (look.style === 2) { f(h, 3, 1, 10, 3); f(h, 2, 3, 2, 3); f(h, 12, 3, 2, 3); } }
    return c;
  };
})(typeof window !== 'undefined' ? window : globalThis);
