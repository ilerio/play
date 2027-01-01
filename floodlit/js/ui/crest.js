/* Club badges (drawn in js/data/badges.js) and little shirts, in a club's
   own colours. */
(function (root) {
  'use strict';
  var FL = root.FL = root.FL || {};

  var made = {};

  // the badge dot for dot, in the colours the club wears today
  function paint(club) {
    var c = document.createElement('canvas'), x = c.getContext('2d'), W = FL.badge.W;
    c.width = W; c.height = FL.badge.H;
    FL.badge(FL.BADGES[FL.CLUBS[club.id].short], club.kit).forEach(function (h, i) { if (h) { x.fillStyle = h; x.fillRect(i % W, Math.floor(i / W), 1, 1); } });
    return c;
  }

  /* A fresh canvas each time, because an element can only be in one place.
     Most are shown smaller than they are drawn, or at no whole number of
     times: so it is enlarged by a whole number to just over what the screen
     needs, and the browser brings that down smoothly. Every dot then comes out
     the same size, and none is lost. */
  FL.crest = function (club, size) {
    var kit = club.kit, key = [club.id, kit.shirt, kit.alt, kit.shorts].join(), src = made[key] || (made[key] = paint(club)), c = document.createElement('canvas'), x = c.getContext('2d'), tall = size || 38;
    var n = Math.max(1, Math.ceil(tall * (root.devicePixelRatio || 1) / src.height));
    c.width = src.width * n; c.height = src.height * n; x.imageSmoothingEnabled = false; x.drawImage(src, 0, 0, c.width, c.height);
    c.className = 'crest'; c.style.height = tall + 'px'; c.setAttribute('aria-hidden', 'true');
    return c;
  };

  FL.shirt = function (kit) {
    var c = document.createElement('canvas'), x = c.getContext('2d');
    c.width = 7; c.height = 8; c.className = 'kit'; c.setAttribute('aria-hidden', 'true');
    for (var py = 0; py < 8; py++) for (var px = 0; px < 7; px++) {
      if (!((px > 0 && px < 6) || py < 3) || (py === 0 && px === 3)) continue;
      var alt = kit.style === 'hoops' ? py & 1 : kit.style === 'stripes' ? px & 1 : kit.style === 'halves' ? px > 3 : kit.style === 'sash' ? Math.abs(px - py * 0.75) < 0.9 : kit.style === 'band' ? px > 1 && px < 5 && py > 0 : false;
      x.fillStyle = alt ? kit.alt : kit.shirt; x.fillRect(px, py, 1, 1);
    }
    return c;
  };

  /* A plain face, for when the portraits of js/ui/faces.js cannot be read. */
  var SKIN = ['#f1c7a2', '#dba67c', '#b97f56', '#8a5a3a', '#5e3b28'], HAIR = ['#2a2019', '#5a3a20', '#a8742f', '#d9b45a', '#8f3b1f', '#929298'];
  FL.plainFace = function (look, kit) {
    var c = document.createElement('canvas'), x = c.getContext('2d'), s = SKIN[look.skin], h = HAIR[look.hair], f = function (col, a, b, w, g) { x.fillStyle = col; x.fillRect(a, b, w, g); };
    c.width = 16; c.height = 16; 
    f(kit.shirt, 1, 13, 14, 3); f(kit.alt || kit.shirt, 6, 13, 4, 1); f(dark(s, 0.8), 6, 11, 4, 3);
    f(s, 4, 4, 8, 8); f(s, 3, 6, 10, 4); f(dark(s, 0.86), 11, 5, 1, 7);
    f('#ffffff', 5, 7, 2, 1); f('#ffffff', 9, 7, 2, 1); f('#1a1a22', 6, 7, 1, 1); f('#1a1a22', 9, 7, 1, 1); f(dark(s, 0.7), 7, 9, 2, 1); f(dark(s, 0.55), 6, 10, 4, 1);
    if (look.style === 3) f(h, 4, 3, 8, 1);
    else { f(h, 4, 2, 8, 2); f(h, 3, 3, 2, 3); f(h, 11, 3, 2, 3); if (look.style === 1) { f(h, 2, 4, 2, 7); f(h, 12, 4, 2, 7); } if (look.style === 2) { f(h, 3, 1, 10, 3); f(h, 2, 3, 2, 3); f(h, 12, 3, 2, 3); } }
    return c;
  };
})(typeof window !== 'undefined' ? window : globalThis);
