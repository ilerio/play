/* Shared maths helpers and the seeded random number generator.
   Works in the browser and in Node, so the match can be tested without a page. */
(function (root) {
  'use strict';
  var FL = root.FL = root.FL || {};

  FL.TAU = Math.PI * 2;
  FL.DT = 1 / 60;

  FL.clamp = function (v, lo, hi) { return v < lo ? lo : v > hi ? hi : v; };
  FL.lerp = function (a, b, t) { return a + (b - a) * t; };
  FL.len = function (x, y) { return Math.sqrt(x * x + y * y); };
  FL.dist = function (ax, ay, bx, by) { return FL.len(ax - bx, ay - by); };
  FL.sign = function (v) { return v < 0 ? -1 : 1; };

  /* Smallest signed difference a - b between two angles. */
  FL.angDiff = function (a, b) {
    var d = (a - b) % FL.TAU;
    if (d > Math.PI) d -= FL.TAU;
    if (d < -Math.PI) d += FL.TAU;
    return d;
  };

  FL.smooth = function (t) { t = FL.clamp(t, 0, 1); return t * t * (3 - 2 * t); };

  /* sfc32 generator. The whole state is four integers, so it can be saved. */
  function Rng(seed) {
    if (Array.isArray(seed)) { this.s = seed.slice(); return; }
    var h = 1779033703 ^ 0x9e3779b9, str = String(seed);
    for (var i = 0; i < str.length; i++) {
      h = Math.imul(h ^ str.charCodeAt(i), 3432918353);
      h = (h << 13) | (h >>> 19);
    }
    this.s = [];
    for (var k = 0; k < 4; k++) {
      h = Math.imul(h ^ (h >>> 16), 2246822507);
      h = Math.imul(h ^ (h >>> 13), 3266489909);
      h ^= h >>> 16;
      this.s.push(h | 0);
      h = (h + 0x6d2b79f5) | 0;
    }
    for (var n = 0; n < 12; n++) this.next();
  }
  Rng.prototype.next = function () {
    var s = this.s, t = (((s[0] + s[1]) | 0) + s[3]) | 0;
    s[3] = (s[3] + 1) | 0;
    s[0] = s[1] ^ (s[1] >>> 9);
    s[1] = (s[2] + (s[2] << 3)) | 0;
    s[2] = (s[2] << 21) | (s[2] >>> 11);
    s[2] = (s[2] + t) | 0;
    return (t >>> 0) / 4294967296;
  };
  Rng.prototype.range = function (a, b) { return a + (b - a) * this.next(); };
  Rng.prototype.int = function (a, b) { return a + Math.floor(this.next() * (b - a + 1)); };
  Rng.prototype.chance = function (p) { return this.next() < p; };
  Rng.prototype.pick = function (arr) { return arr[Math.floor(this.next() * arr.length)]; };
  Rng.prototype.gauss = function () {
    var u = 1 - this.next(), v = this.next();
    return Math.sqrt(-2 * Math.log(u)) * Math.cos(FL.TAU * v);
  };
  Rng.prototype.shuffle = function (arr) {
    for (var i = arr.length - 1; i > 0; i--) {
      var j = Math.floor(this.next() * (i + 1)), t = arr[i];
      arr[i] = arr[j]; arr[j] = t;
    }
    return arr;
  };
  FL.Rng = Rng;
})(typeof window !== 'undefined' ? window : globalThis);
