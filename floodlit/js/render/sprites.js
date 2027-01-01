/* Pixel-art players, drawn in code.

   Each animation frame is a pose: a small skeleton in player space (forward,
   side, up, in metres). The skeleton is turned to one of eight directions,
   projected like the pitch, and its limbs are painted as shaded pixel
   capsules with a depth buffer and a dark outline. One set of poses therefore
   gives every direction, every kit and every look. */
(function (root) {
  'use strict';
  var FL = root.FL = root.FL || {};
  var S = FL.Sprites = {};

  var W = 64, H = 58, OX = 32, OY = 44;      // cell size and foot position
  var UP = 14, SIDE = FL.Gaits.SIDE;         // pixels per metre
  var sin = Math.sin, cos = Math.cos, PI = Math.PI;

  /* ---------- Colour ---------- */

  function rgb(hex) { var n = parseInt(hex.slice(1), 16); return [n >> 16, n >> 8 & 255, n & 255]; }
  function shade(c, k) { return [Math.max(0, Math.min(255, c[0] * k)), Math.max(0, Math.min(255, c[1] * k)), Math.max(0, Math.min(255, c[2] * k))]; }
  function ramp(hex) { var c = rgb(hex); return [shade(c, 0.62), c, shade(c, 1.18).map(function (v) { return v + 8; })]; }
  S.rgb = rgb;

  var SKIN = ['#f1c7a2', '#dba67c', '#b97f56', '#8a5a3a', '#5e3b28'];
  var HAIR = ['#2a2019', '#5a3a20', '#a8742f', '#d9b45a', '#8f3b1f'];

  /* ---------- Skeleton ---------- */

  /* Two-bone limb in the forward/up plane. a1 swings forward from straight
     down, bend folds the lower bone back (legs) or forward (arms). */
  function limb(o, a1, l1, bend, l2, out) {
    var m = [o[0] + sin(a1) * l1, o[1] + (out || 0) * 0.5, o[2] - cos(a1) * l1], a2 = a1 - bend;
    return [m, [m[0] + sin(a2) * l2, m[1] + (out || 0) * 0.5, m[2] - cos(a2) * l2]];
  }

  /* Upright body from joint angles. */
  function body(o) {
    var lean = o.lean || 0, up = (o.up || 0), hipZ = 0.90 + up, tw = o.twist || 0, b = {};
    var chest = [sin(lean) * 0.50, 0, hipZ + cos(lean) * 0.50];
    b.pelvis = [0, 0, hipZ]; b.chest = chest;
    b.head = [chest[0] + sin(lean + (o.nod || 0)) * 0.34, 0, chest[2] + cos(lean + (o.nod || 0)) * 0.34];
    b.shL = [chest[0] + tw * 0.12, -0.23, chest[2]]; b.shR = [chest[0] - tw * 0.12, 0.23, chest[2]];
    b.hipL = [0, -0.11, hipZ]; b.hipR = [0, 0.11, hipZ];
    var l = limb(b.hipL, o.lL, 0.44, o.kL, 0.44, o.spread ? -o.spread : 0), r = limb(b.hipR, o.lR, 0.44, o.kR, 0.44, o.spread || 0);
    b.kneeL = l[0]; b.footL = l[1]; b.kneeR = r[0]; b.footR = r[1];
    if (o.armL) { b.elL = o.armL[0]; b.haL = o.armL[1]; } else { l = limb(b.shL, o.aL, 0.28, -o.eL, 0.27, -(o.wide || 0.06)); b.elL = l[0]; b.haL = l[1]; }
    if (o.armR) { b.elR = o.armR[0]; b.haR = o.armR[1]; } else { r = limb(b.shR, o.aR, 0.28, -o.eR, 0.27, o.wide || 0.06); b.elR = r[0]; b.haR = r[1]; }
    b.toe = o.toe === undefined ? 0.13 : o.toe;
    return b;
  }

  function arms(b, up, fwd, out) {
    // both arms raised or stretched to a point relative to the chest
    var c = b.chest;
    b.elL = [c[0] + fwd * 0.5, -0.27 - out * 0.5, c[2] + up * 0.5]; b.haL = [c[0] + fwd, -0.2 - out, c[2] + up];
    b.elR = [c[0] + fwd * 0.5, 0.27 + out * 0.5, c[2] + up * 0.5]; b.haR = [c[0] + fwd, 0.2 + out, c[2] + up];
    return b;
  }

  /* Rotate a finished body about the side axis (fall forward or back) or the
     forward axis (roll sideways), then set its height. */
  function tip(b, pitch, roll, lift) {
    var out = { toe: b.toe }, k;
    for (k in b) {
      if (k === 'toe') continue;
      var f = b[k][0], s = b[k][1], u = b[k][2] - 0.9, f2 = f * cos(pitch) + u * sin(pitch), u2 = u * cos(pitch) - f * sin(pitch);
      var s2 = s * cos(roll) + u2 * sin(roll), u3 = u2 * cos(roll) - s * sin(roll);
      out[k] = [f2, s2, u3 + lift];
    }
    return out;
  }

  var POSES = {
    idle: { n: 2, f: function (i) { return body({ lean: 0.06, up: -0.015 * i, lL: 0.08, kL: 0.1, lR: -0.06, kR: 0.06, aL: 0.1, eL: 0.35, aR: 0.05, eR: 0.35, wide: 0.09 }); } },
    // turning back: sink over the planted leg, then push off the other way
    pivot: { n: 2, f: function (i) {
      if (!i) return body({ lean: 0.10, up: -0.22, lL: 1.00, kL: 0.95, lR: -0.10, kR: 1.15, spread: 0.12, aL: -0.5, eL: 0.9, aR: 0.6, eR: 0.8, wide: 0.30 });
      return body({ lean: 0.55, up: -0.14, lL: -0.62, kL: 0.12, lR: 0.95, kR: 1.45, spread: 0.06, aL: 0.9, eL: 1.2, aR: -0.9, eR: 1.1, wide: 0.12 });
    } },
    // coming to rest: weight still low, feet apart
    settle: { n: 1, f: function () { return body({ lean: 0.10, up: -0.09, lL: 0.52, kL: 0.62, lR: -0.02, kR: 0.72, aL: 0.15, eL: 0.6, aR: 0.25, eR: 0.6, wide: 0.18 }); } },
    fall: { n: 3, f: function (i) {
      if (i === 0) return body({ lean: 0.85, up: -0.15, lL: -0.7, kL: 0.4, lR: 0.3, kR: 0.8, aL: 1.7, eL: 0.2, aR: 1.5, eR: 0.3, wide: 0.15 });
      var b = arms(body({ lean: 0, lL: -0.1, kL: i === 1 ? 0.5 : 0.1, lR: 0.1, kR: i === 1 ? 0.9 : 0.4, aL: 0, eL: 0, aR: 0, eR: 0 }), 0.35, 0.12, 0.12);
      return tip(b, 1.48, 0, 0.16);
    } },
    celebrate: { n: 4, f: function (i) {
      var p = i / 4 * PI * 2;
      var b = body({ lean: -0.08, up: 0.04 * (i % 2), lL: sin(p) * 0.6, kL: 0.3 + 0.8 * Math.max(0, cos(p)), lR: -sin(p) * 0.6, kR: 0.3 + 0.8 * Math.max(0, -cos(p)), aL: 0, eL: 0, aR: 0, eR: 0 });
      return arms(b, 0.48, 0.05, i % 2 ? 0.22 : 0.10);
    } },
    cheer: { n: 2, f: function (i) {
      return arms(body({ lean: -0.1, up: i * 0.10, lL: 0.1, kL: 0.15 + i * 0.5, lR: -0.05, kR: 0.12 + i * 0.6, aL: 0, eL: 0, aR: 0, eR: 0 }), 0.50, 0.02, i ? 0.26 : 0.12);
    } },
    ready: { n: 2, f: function (i) {
      return body({ lean: 0.30, up: -0.13 - i * 0.02, lL: 0.45, kL: 0.85, lR: 0.38, kR: 0.8, spread: 0.14, aL: 0.5, eL: 0.7, aR: 0.5, eR: 0.7, wide: 0.30 });
    } },
    // dives go to the keeper's right; the left dive is the mirror image
    diveR: { n: 3, f: function (i) { return dive(i, 1); } },
    diveL: { n: 3, f: function (i) { return dive(i, -1); } },
    hold: { n: 1, f: function () {
      var b = body({ lean: 0.10, lL: 0.12, kL: 0.15, lR: -0.08, kR: 0.1, aL: 0, eL: 0, aR: 0, eR: 0 }), c = b.chest;
      b.elL = [c[0] + 0.12, -0.28, c[2] - 0.24]; b.haL = [c[0] + 0.32, -0.10, c[2] - 0.22];
      b.elR = [c[0] + 0.12, 0.28, c[2] - 0.24]; b.haR = [c[0] + 0.32, 0.10, c[2] - 0.22];
      return b;
    } },
    throwIn: { n: 2, f: function (i) {
      return arms(body({ lean: i ? 0.30 : -0.18, lL: 0.3, kL: 0.2, lR: -0.35, kR: 0.4, aL: 0, eL: 0, aR: 0, eR: 0 }), i ? 0.30 : 0.55, i ? 0.42 : -0.10, -0.08);
    } }
  };

  function dive(i, side) {
    var b = arms(body({ lean: 0, lL: 0.15, kL: 0.3, lR: -0.1, kR: 0.5, aL: 0, eL: 0, aR: 0, eR: 0 }), 0.62, 0.1, -0.05);
    if (i === 0) return tip(body({ lean: 0.2, up: -0.1, lL: 0.3, kL: 0.6, lR: 0.3, kR: 0.6, aL: 1.2, eL: 0.4, aR: 1.2, eR: 0.4, wide: 0.2 }), 0, side * 0.55, 0.80);
    return tip(b, i === 2 ? 0.15 : 0, side * (i === 1 ? 1.32 : 1.52), i === 1 ? 0.55 : 0.24);
  }

  /* Walking, running and turning come from the gaits. */
  Object.keys(FL.Gaits.DEFS).forEach(function (k) {
    var n = FL.Gaits.DEFS[k].n;
    POSES[k] = { n: n, f: function (i) { return FL.Gaits.pose(k, i / n); } };
  });

  /* Kicks, tackles and headers have a file of their own. */
  var strikes = FL.Strikes.list();
  Object.keys(strikes).forEach(function (k) { POSES[k] = strikes[k]; });

  S.POSES = POSES; S.SIDE = SIDE;
  S.frames = {};
  Object.keys(POSES).forEach(function (k) { S.frames[k] = POSES[k].n; });

  /* ---------- Painting ---------- */

  var zbuf = new Float32Array(W * H), col = new Uint8ClampedArray(W * H * 4), box = [0, 0, 0, 0];

  /* A shaded capsule from a to b. paint(t, n) returns a colour ramp. */
  function capsule(a, b, ra, rb, paint, id) {
    var ax = a[0], ay = a[1], az = a[2], dx = b[0] - ax, dy = b[1] - ay, dz = b[2] - az, L2 = dx * dx + dy * dy;
    var r = Math.max(ra, rb), x0 = Math.max(0, Math.floor(Math.min(ax, b[0]) - r)), x1 = Math.min(W - 1, Math.ceil(Math.max(ax, b[0]) + r));
    var y0 = Math.max(0, Math.floor(Math.min(ay, b[1]) - r)), y1 = Math.min(H - 1, Math.ceil(Math.max(ay, b[1]) + r));
    if (x0 < box[0]) box[0] = x0; if (y0 < box[1]) box[1] = y0; if (x1 > box[2]) box[2] = x1; if (y1 > box[3]) box[3] = y1;
    for (var y = y0; y <= y1; y++) for (var x = x0; x <= x1; x++) {
      var px = x + 0.5 - ax, py = y + 0.5 - ay, t = L2 > 0.01 ? (px * dx + py * dy) / L2 : 0;
      t = t < 0 ? 0 : t > 1 ? 1 : t;
      var ex = px - dx * t, ey = py - dy * t, rr = ra + (rb - ra) * t, d2 = ex * ex + ey * ey;
      if (d2 > rr * rr) continue;
      var nz = Math.sqrt(Math.max(0, 1 - d2 / (rr * rr))), z = az + dz * t + nz * rr, i = y * W + x;
      if (z <= zbuf[i]) continue;
      var light = -0.55 * ex / rr - 0.60 * ey / rr + 0.45 * nz, tone = light > 0.62 ? 2 : light > 0.02 ? 1 : 0;
      var c = paint(t, ex / rr)[tone];
      zbuf[i] = z; col[i * 4] = c[0]; col[i * 4 + 1] = c[1]; col[i * 4 + 2] = c[2]; col[i * 4 + 3] = 255;
    }
  }

  function solid(r) { return function () { return r; }; }
  function dark(paint) { return solid(paint(0, 0).map(function (c) { return shade(c, 0.74); })); }

  /* Every colour a player needs, mixed once. */
  function inks(look) {
    var kit = look.kit, skin = solid(ramp(SKIN[look.skin])), plain = solid(ramp(kit.shirt)), shorts = solid(ramp(kit.shorts)), socks = solid(ramp(kit.socks));
    return {
      skin: skin, plain: plain, shorts: shorts, socks: socks, hair: solid(ramp(HAIR[look.hair])), shirt: shirtPaint(kit), boots: solid(ramp('#22252c')),
      hands: look.gloves ? solid(ramp('#f4f4ea')) : skin,
      dim: { skin: dark(skin), plain: dark(plain), shorts: dark(shorts), socks: dark(socks) }
    };
  }

  function shirtPaint(kit) {
    var a = ramp(kit.shirt), b = ramp(kit.alt);
    switch (kit.style) {
      case 'hoops': return function (t) { return (Math.floor(t * 4.99) & 1) ? b : a; };
      case 'stripes': return function (t, e) { return (Math.floor((e + 1) * 2.49) & 1) ? b : a; };
      case 'halves': return function (t, e) { return e > 0 ? b : a; };
      case 'sash': return function (t, e) { return Math.abs(e - (t * 2 - 1)) < 0.42 ? b : a; };
      case 'band': return function (t, e) { return Math.abs(e) < 0.36 ? b : a; };
      default: return solid(a);
    }
  }

  /* Render one frame. look: { kit, skin, hair, style, gloves } */
  S.render = function (look, anim, frame, dir) {
    var pose = POSES[anim].f(frame), th = dir * PI / 4, ct = cos(th), st = sin(th), P = {}, k;
    zbuf.fill(-1e9); col.fill(0); box[0] = W; box[1] = H; box[2] = box[3] = 0;
    for (k in pose) {
      if (k === 'toe') continue;
      var q = pose[k], wx = q[0] * ct - q[1] * st, wy = q[0] * st + q[1] * ct;
      P[k] = [OX + (wx + wy) * SIDE, OY + (wy - wx) * SIDE * 0.5 - q[2] * UP, ((wy - wx) * 0.61 + q[2] * 0.5) * UP];
    }
    // the arm and leg on the far side are a shade darker, so strides read
    var farL = ct + st > 0.1, farR = ct + st < -0.1;
    function toe(f, knee) {
      // feet point forward, or along the shin when the leg is off the ground
      var up = pose[f][2] > 0.35 ? -0.10 : 0, q = [pose[f][0] + pose.toe, pose[f][1], pose[f][2] + up], wx = q[0] * ct - q[1] * st, wy = q[0] * st + q[1] * ct;
      return [OX + (wx + wy) * SIDE, OY + (wy - wx) * SIDE * 0.5 - q[2] * UP, ((wy - wx) * 0.61 + q[2] * 0.5) * UP];
    }
    function mid(a, b, t) { return [a[0] + (b[0] - a[0]) * t, a[1] + (b[1] - a[1]) * t, a[2] + (b[2] - a[2]) * t]; }

    var I = look.inks || (look.inks = inks(look)), skin = I.skin, hair = I.hair, shirt = I.shirt, plain = I.plain, shorts = I.shorts, boots = I.boots, hands = I.hands;
    ['L', 'R'].forEach(function (c) {
      var t = (c === 'L' ? farL : farR) ? I.dim : I, hip = P['hip' + c], kn = P['knee' + c], ft = P['foot' + c];
      capsule(ft, P['toe' + c] || toe('foot' + c), 1.25, 1.1, boots, 3);
      capsule(kn, ft, 1.55, 1.2, t.socks, 4);
      capsule(hip, kn, 1.9, 1.5, t.skin, 5);
      capsule(hip, mid(hip, kn, 0.62), 2.35, 2.15, t.shorts, 6);
      var sh = P['sh' + c], el = P['el' + c], ha = P['ha' + c];
      capsule(el, ha, 1.15, 1.05, t.skin, 7);
      capsule(sh, el, 1.6, 1.2, look.gloves ? t.plain : t.skin, 8);
      capsule(sh, mid(sh, el, 0.62), 1.75, 1.5, t.plain, 9);
      if (look.gloves) capsule(ha, ha, 1.5, 1.5, hands, 10);
    });
    capsule(P.pelvis, mid(P.pelvis, P.chest, 0.1), 2.5, 2.5, shorts, 6);
    capsule(P.chest, mid(P.pelvis, P.chest, 0.12), 3.15, 2.6, shirt, 11);
    capsule(P.shL, P.shR, 1.9, 1.9, plain, 11);
    // head: skin ball with hair sitting up and back from it
    var h = P.head, f = 0.085, bx = -(ct - st) * 0, hx = (ct + st) * SIDE * f, hy = (st - ct) * SIDE * 0.5 * f, hz = (st - ct) * 0.61 * UP * f;
    capsule(h, h, 2.75, 2.75, skin, 12);
    if (look.style !== 3) {
      var back = look.style === 1 ? 1.5 : 1.1, big = look.style === 2 ? 3.05 : 2.75;
      capsule([h[0] - hx * back, h[1] - hy * back - 0.95, h[2] - hz * back + 0.5], [h[0] - hx * back, h[1] - hy * back - 0.95, h[2] - hz * back + 0.5], big, big, hair, 13);
    } else capsule([h[0] - hx * 0.6, h[1] - hy * 0.6 - 1.2, h[2] + 0.2], [h[0] - hx * 0.6, h[1] - hy * 0.6 - 1.2, h[2] + 0.2], 2.2, 2.2, hair, 13);

    /* Outline: transparent pixels touching the body take a dark tint of the
       colour beside them, so the edge reads on grass without looking heavy. */
    var minX = Math.max(1, box[0] - 1), minY = Math.max(1, box[1] - 1), maxX = Math.min(W - 2, box[2] + 1), maxY = Math.min(H - 2, box[3] + 1);
    var w = maxX - minX + 1, out = new Uint8ClampedArray(w * (maxY - minY + 1) * 4), n = [-1, 1, -W, W], o = 0;
    for (var y = minY; y <= maxY; y++) for (var x = minX; x <= maxX; x++, o += 4) {
      var i = y * W + x, hit = col[i * 4 + 3] ? i : -1;
      if (hit < 0) {
        for (var j = 0; j < 4; j++) if (col[(i + n[j]) * 4 + 3]) { hit = i + n[j]; break; }
        if (hit >= 0) { out[o] = col[hit * 4] * 0.22 + 6; out[o + 1] = col[hit * 4 + 1] * 0.22 + 8; out[o + 2] = col[hit * 4 + 2] * 0.22 + 14; out[o + 3] = 255; }
      } else { out[o] = col[i * 4]; out[o + 1] = col[i * 4 + 1]; out[o + 2] = col[i * 4 + 2]; out[o + 3] = 255; }
    }
    return { w: w, h: maxY - minY + 1, x: minX, y: minY, data: out };
  };

  /* ---------- Cache ---------- */

  var MOST = 16000, cache = {}, count = 0, turn = 0;

  S.Set = function (look) { this.look = look; this.cells = {}; this.n = 0; this.turn = 0; };
  S.Set.prototype.get = function (anim, frame, dir) {
    var key = anim + frame + '.' + dir, c = this.cells[key];
    if (c) return c;
    var r = S.render(this.look, anim, frame, dir), cv = document.createElement('canvas');
    cv.width = r.w; cv.height = r.h;
    cv.getContext('2d', { willReadFrequently: true }).putImageData(new ImageData(r.data, r.w, r.h), 0, 0);
    c = this.cells[key] = { img: cv, ox: r.x - OX, oy: r.y - OY };
    this.n++; count++;
    return c;
  };

  /* The same for a picture chosen by figures.js. */
  S.Set.prototype.figure = function (k) {
    var key = k[0] + k[1] + k[2] + '/' + k[3] + (k[4] ? 'm' : ''), c = this.cells[key];
    if (!c) { c = this.cells[key] = FL.Figures.draw(this.look, k); this.n++; count++; }
    return c;
  };

  /* One set per distinct look, shared by players who match. */
  S.setFor = function (kit, look, gloves) {
    var key = [kit.style, kit.shirt, kit.alt, kit.shorts, kit.socks, look.skin, look.hair, look.style, gloves ? 1 : 0].join();
    return cache[key] || (cache[key] = new S.Set({ kit: kit, skin: look.skin, hair: look.hair, style: look.style, gloves: gloves }));
  };
  /* These are on the pitch now. Pictures of men who are not are forgotten,
     longest unseen first, once there are more than is sensible to keep. */
  S.using = function (sets) {
    turn++; sets.forEach(function (s) { s.turn = turn; });
    if (count > MOST) Object.keys(cache).filter(function (k) { return cache[k].turn !== turn; }).sort(function (a, b) { return cache[a].turn - cache[b].turn; }).forEach(function (k) { if (count > MOST) { count -= cache[k].n; delete cache[k]; } });
  };
  S.count = function () { return count; };
  S.clear = function () { cache = {}; count = 0; };
})(typeof window !== 'undefined' ? window : globalThis);
