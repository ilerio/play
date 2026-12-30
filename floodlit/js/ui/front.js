/* What stands behind the title: a ground at night with light breaking through
   the clouds (render/front-art.js), cameras going off in the crowd and specks
   drifting down in the light. It keeps still for anybody who has asked their
   device for less movement. */
(function () {
  'use strict';
  var FL = window.FL, still = window.matchMedia && matchMedia('(prefers-reduced-motion: reduce)').matches, pics = {};
  function pic(k) { if (!pics[k]) { pics[k] = new Image(); pics[k].src = FL.FRONT[k]; } return pics[k]; }
  FL.Front = function (app) {
    this.app = app; this.t = 0; this.next = 0; this.flash = []; this.specks = []; app.input.enabled = false; app.input.release(); FL.Hud.board = null;
    for (var i = 0; i < 26; i++) this.specks.push({ a: Math.random(), u: (Math.random() < .5 ? -1 : 1) * (.10 + Math.random() * .14), v: .02 + Math.random() * .03, p: Math.random() * 6 });
  };
  FL.Front.prototype.frame = function (dt) {
    this.t += dt; if (this.t < this.next) return; this.next = this.t + 1 / 12;          // twelve pictures a second is plenty, and kind to a phone
    var c = this.app.canvas, x = c.getContext('2d'), W = c.width, H = c.height, k = H > W * 1.05 ? 'tall' : 'wide', a = FL.FRONT[k + 'At'], im = pic(k), dot, ox, oy, i, s, self = this;
    if (!im.complete || !im.naturalWidth) { x.fillStyle = '#03070f'; x.fillRect(0, 0, W, H); return; }
    dot = k === 'tall' ? Math.max(1, Math.round(H / 410), Math.ceil(W / a.w)) : Math.max(1, Math.ceil(Math.max(W / a.w, H / a.h) - .001));
    ox = Math.round(FL.clamp(W * (k === 'tall' ? .5 : .60) - a.cx * dot, W - a.w * dot, 0)); oy = k === 'tall' ? 0 : Math.round(FL.clamp(H * .88 - a.foot * dot, H - a.h * dot, 0));
    x.save(); x.setTransform(1, 0, 0, 1, 0, 0); x.globalAlpha = 1; x.imageSmoothingEnabled = false; x.fillStyle = '#03070f'; x.fillRect(0, 0, W, H); x.drawImage(im, ox, oy, a.w * dot, a.h * dot);
    function put(X, Y, n, m) { x.fillRect(ox + X * dot, oy + Y * dot, n * dot, (m || n) * dot); }
    if (!still) {
      if (Math.random() < .42) this.flash.push({ s: FL.FRONT[k + 'Spots'][Math.floor(Math.random() * 160)], n: 0 });
      this.flash = this.flash.filter(function (f) { var X = f.s % a.w, Y = Math.floor(f.s / a.w); x.fillStyle = f.n ? '#b4d8e4' : '#ffffff'; put(X, Y, 1); if (!f.n) { x.fillStyle = '#7cb8d8'; put(X - 1, Y, 1); put(X + 1, Y, 1); put(X, Y - 1, 1); put(X, Y + 1, 1); } return ++f.n < 2; });
      for (i = 0; i < this.specks.length; i++) { s = this.specks[i]; s.a += s.v / 12; if (s.a > 1) s.a = 0; if (Math.sin(self.t * 2.2 + s.p) < -.1) continue; x.fillStyle = '#fffbe2'; put(Math.round(a.cx + (s.u + Math.sin(self.t * .5 + s.p) * .012) * s.a * (a.foot - a.gy)), Math.round(a.gy + s.a * (a.foot - a.gy)), 1); }
    }
    x.restore();
  };
})();
