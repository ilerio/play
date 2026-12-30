/* A finger, or a mouse used as one. This only knows where it went down and
   came up; what that means in a match is worked out in ui/aimer.js. Presses
   are queued until somebody reads them, so a quick tap between two simulation
   steps is never lost. The keyboard is for the menus (ui/ui.js), and Esc. */
(function (root) {
  'use strict';
  var FL = root.FL = root.FL || {};

  function Input(target) {
    this.queue = []; this.enabled = false;
    this.mouse = { x: 0, y: 0, seen: false, touch: false }; this.finger = null; this.touch = {};
    this.onPause = null; this.onDevice = null;
    var self = this;
    window.addEventListener('keydown', function (e) {
      if (e.ctrlKey || e.metaKey || e.altKey) return;
      if (e.code === 'Escape' || e.code === 'KeyP') { if (typing(e)) return; if (!e.repeat && self.onPause) self.onPause(); e.preventDefault(); return; }
    });
    window.addEventListener('blur', function () { self.release(); });

    var at = function (e) { self.mouse.x = e.clientX; self.mouse.y = e.clientY; self.mouse.seen = true; self.mouse.touch = e.pointerType === 'touch'; };
    var MASK = { 0: 1, 1: 4, 2: 2 };
    // One finger, or one mouse button, makes every gesture. It may land
    // anywhere: nothing has to be touched.
    var lift = function (e, gone) {
      self.finger = null;
      if (!gone) at(e);
      self.queue.push({ n: 'ptr', down: false, src: 'mouse', x: self.mouse.x, y: self.mouse.y, gone: !!gone });
    };
    target.addEventListener('pointermove', function (e) {
      var f = self.finger;
      if (f && f.id !== e.pointerId) return;
      at(e);
      if (!f || e.pointerType !== 'mouse') return;
      // the button that began it has come up while another is still down
      if (!(e.buttons & f.mask)) { lift(e); return; }
      // the other button pressed part-way through changes how it is struck
      var more = !!(e.buttons & ~f.mask & 3);
      if (more && !f.more) self.queue.push({ n: 'other', down: true, src: 'mouse' });
      f.more = more;
    });
    target.addEventListener('pointerdown', function (e) {
      if (!self.enabled) return;
      e.preventDefault();
      if (target.setPointerCapture) try { target.setPointerCapture(e.pointerId); } catch (x) { /* already gone */ }
      self.device(e.pointerType === 'touch' ? 'touch' : 'mouse');
      if (self.finger) { if (e.pointerType === 'touch') self.queue.push({ n: 'other', down: true, src: 'mouse' }); return; }
      at(e);
      self.finger = { id: e.pointerId, mask: MASK[e.button] || 1, more: false };
      self.queue.push({ n: 'ptr', down: true, src: 'mouse', x: e.clientX, y: e.clientY, other: e.button === 2 || (e.pointerType === 'touch' && !!self.touch.loft) });
    });
    var up = function (e) { if (self.finger && self.finger.id === e.pointerId) lift(e, e.type === 'pointercancel'); };
    target.addEventListener('pointerup', up); target.addEventListener('pointercancel', up);
    // A finger held on the pitch is an aim. Unless it is told not to, a phone
    // takes it for somebody choosing words, and puts up Copy and Translate.
    target.addEventListener('touchstart', function (e) { if (e.cancelable) e.preventDefault(); }, { passive: false });
    window.addEventListener('selectstart', function (e) { if (!typing(e) && !(e.target.parentElement && typing({ target: e.target.parentElement }))) e.preventDefault(); });
    target.addEventListener('contextmenu', function (e) { e.preventDefault(); });
  }
  FL.Input = Input;
  var I = Input.prototype;
  function typing(e) { return e.target && /^(INPUT|TEXTAREA|SELECT)$/.test(e.target.tagName); }

  I.device = function (d) {
    if (this.last === d) return;
    this.last = d;
    if (this.onDevice) this.onDevice(d);
  };
  I.release = function () { this.queue = []; this.finger = null; };
  I.take = function () { var q = this.queue; this.queue = []; return q; };

  /* A direction on the screen as one on the grass, which is seen corner-on. He
     goes the way the finger went. */
  I.run = function (q) {
    var x = q.x - q.y * 2, y = q.x + q.y * 2, l = Math.sqrt(x * x + y * y) || 1;
    return { x: x / l, y: y / l };
  };
})(typeof window !== 'undefined' ? window : globalThis);
