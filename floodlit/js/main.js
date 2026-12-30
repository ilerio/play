/* Starts everything and runs the loop. Whatever is on screen is a scene with
   a frame(dt) method; menus are ordinary page elements over the top. */
(function () {
  'use strict';
  var FL = window.FL, UI = FL.UI;

  function App() {
    var self = this;
    this.canvas = document.getElementById('screen');
    this.renderer = new FL.Renderer(this.canvas);
    this.input = new FL.Input(this.canvas);
    this.aimer = new FL.Aimer(this.input, this.renderer);
    this.scene = null; this.last = 0;
    this.perf = { frames: 0, ms: 0, worst: 0, late: 0 };
    UI.host = document.getElementById('sheets'); UI.listen();
    window.addEventListener('resize', function () { self.renderer.resize(); });
    document.addEventListener('visibilitychange', function () { if (document.hidden && self.scene && self.scene.pause) self.scene.pause(true); });
    this.input.onPause = function () {
      var t = UI.top(), b = t && t.querySelector('[data-back]');
      if (b) b.click(); else if (!t && self.scene && self.scene.pause) self.scene.pause(true);
    };
    this.input.onDevice = function (d) { document.body.dataset.device = d; FL.Hud.device = d; };
    // a phone is a phone before anybody has touched the pitch
    if (window.matchMedia && window.matchMedia('(hover: none) and (pointer: coarse)').matches) this.input.device('touch');
  }

  App.prototype.frame = function (now) {
    var dt = Math.min(0.1, (now - this.last) / 1000 || 0), t0 = performance.now(), ms, p = this.perf;
    this.last = now;
    if (this.scene) this.scene.frame(dt);
    ms = performance.now() - t0;
    p.frames++; p.ms += ms; if (ms > p.worst) p.worst = ms; if (ms > 16.6) p.late++;
  };

  FL.app = new App();
  FL.keepOptions();
  FL.Host.start();
  FL.Menus.title();
  FL.Host.remember(FL.Menus.where);
  FL.Host.back(FL.Menus.resume);
  // asking for the next frame first means one bad frame cannot stop the game
  requestAnimationFrame(function f(t) { requestAnimationFrame(f); FL.app.frame(t); });
})();
