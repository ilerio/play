// Simply Space 2 - a small hand-drawn renderer for canvas.
// Lines wobble, fills sit a little off their outlines, and everything is drawn from a seeded
// random stream so a shape looks the same every frame unless you ask for a new seed.
const Sketch = (function () {
  "use strict";

  const INK = "#2f2b3a";
  const FONT = '"Patrick Hand", "Ink Free", "Segoe Print", "Comic Sans MS", cursive';
  const TITLE = '"Gochi Hand", "Patrick Hand", "Ink Free", "Segoe Print", "Comic Sans MS", cursive';

  function rng(a) {
    return function () {
      a |= 0; a = (a + 0x6d2b79f5) | 0;
      let t = Math.imul(a ^ (a >>> 15), 1 | a);
      t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
      return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
    };
  }

  function hash(s) {
    let h = 2166136261;
    for (let i = 0; i < s.length; i++) { h ^= s.charCodeAt(i); h = Math.imul(h, 16777619); }
    return h >>> 0;
  }

  // ------------------------------------------------------------
  // Sprites: draw once into a small canvas, then stamp it
  // ------------------------------------------------------------
  let Q = 2;
  const cache = new Map();

  function setQuality(q) {
    if (q !== Q) { Q = q; cache.clear(); }
  }

  // `draw(ctx, rand)` works in plain units with (0,0) at the middle of the sprite.
  function sprite(key, w, h, draw) {
    let s = cache.get(key);
    if (!s) {
      const cv = document.createElement("canvas");
      cv.width = Math.ceil(w * Q);
      cv.height = Math.ceil(h * Q);
      const c = cv.getContext("2d");
      c.scale(Q, Q);
      c.translate(w / 2, h / 2);
      c.lineCap = "round";
      c.lineJoin = "round";
      draw(c, rng(hash(key)));
      s = { cv, w, h };
      cache.set(key, s);
    }
    return s;
  }

  function blit(ctx, s, x, y, rot, sc, alpha) {
    if (alpha !== undefined && alpha < 1) { ctx.save(); ctx.globalAlpha *= Math.max(0, alpha); }
    if (rot || (sc !== undefined && sc !== 1)) {
      ctx.save();
      ctx.translate(x, y);
      if (rot) ctx.rotate(rot);
      if (sc !== undefined && sc !== 1) ctx.scale(sc, sc);
      ctx.drawImage(s.cv, -s.w / 2, -s.h / 2, s.w, s.h);
      ctx.restore();
    } else ctx.drawImage(s.cv, x - s.w / 2, y - s.h / 2, s.w, s.h);
    if (alpha !== undefined && alpha < 1) ctx.restore();
  }

  // ------------------------------------------------------------
  // Strokes
  // ------------------------------------------------------------
  // One line, drawn twice, never quite the same way.
  function line(ctx, r, x1, y1, x2, y2, o) {
    o = o || {};
    const rough = o.rough === undefined ? 1 : o.rough;
    ctx.strokeStyle = o.color || INK;
    ctx.lineWidth = o.lw || 1.5;
    const len = Math.hypot(x2 - x1, y2 - y1) || 1;
    const off = Math.min(1.2 * rough, len * 0.1 + 0.25);
    const nx = -(y2 - y1) / len, ny = (x2 - x1) / len;
    const passes = o.passes || 2;
    for (let i = 0; i < passes; i++) {
      const j = () => (r() - 0.5) * 2 * off;
      const t = 0.35 + r() * 0.3;
      const bow = (r() - 0.5) * len * 0.05 * rough;
      ctx.beginPath();
      ctx.moveTo(x1 + j(), y1 + j());
      ctx.quadraticCurveTo(x1 + (x2 - x1) * t + nx * bow + j(), y1 + (y2 - y1) * t + ny * bow + j(), x2 + j(), y2 + j());
      ctx.stroke();
    }
  }

  function jitter(pts, r, amt) {
    return pts.map((p) => [p[0] + (r() - 0.5) * 2 * amt, p[1] + (r() - 0.5) * 2 * amt]);
  }

  function trace(ctx, pts, smooth, closed) {
    const n = pts.length;
    ctx.beginPath();
    if (!smooth) {
      ctx.moveTo(pts[0][0], pts[0][1]);
      for (let i = 1; i < n; i++) ctx.lineTo(pts[i][0], pts[i][1]);
      if (closed) ctx.closePath();
    } else if (closed) {
      ctx.moveTo((pts[n - 1][0] + pts[0][0]) / 2, (pts[n - 1][1] + pts[0][1]) / 2);
      for (let i = 0; i < n; i++) {
        const a = pts[i], b = pts[(i + 1) % n];
        ctx.quadraticCurveTo(a[0], a[1], (a[0] + b[0]) / 2, (a[1] + b[1]) / 2);
      }
      ctx.closePath();
    } else {
      ctx.moveTo(pts[0][0], pts[0][1]);
      for (let i = 1; i < n - 1; i++) {
        const a = pts[i], b = pts[i + 1];
        ctx.quadraticCurveTo(a[0], a[1], i === n - 2 ? b[0] : (a[0] + b[0]) / 2, i === n - 2 ? b[1] : (a[1] + b[1]) / 2);
      }
      if (n === 2) ctx.lineTo(pts[1][0], pts[1][1]);
    }
  }

  // Pencil shading: a run of slanted lines. Clip first if it should stay inside a shape.
  function hatch(ctx, r, x, y, w, h, o) {
    o = o || {};
    const gap = o.gap || 4, slant = o.slant === undefined ? 1 : o.slant;
    ctx.strokeStyle = o.color || INK;
    ctx.lineWidth = o.lw || 1;
    ctx.beginPath();
    for (let d = -h; d < w + gap; d += gap) {
      const j = () => (r() - 0.5) * 1.6;
      const x0 = x + d + j(), x1 = x + d + h * slant + j();
      ctx.moveTo(x0, y + h + j());
      ctx.lineTo(x1, y + j());
    }
    ctx.stroke();
  }

  // A filled, outlined shape. Options: fill, stroke (false for none), lw, rough, smooth, open,
  // hatch: { color, gap, from } where `from` is how far across (0..1) the shading starts.
  function poly(ctx, r, pts, o) {
    o = o || {};
    const rough = o.rough === undefined ? 1 : o.rough;
    const closed = !o.open;
    if (o.fill) {
      ctx.save();
      ctx.translate(0.7 * rough, 0.5 * rough);
      trace(ctx, jitter(pts, r, 0.5 * rough), o.smooth, true);
      ctx.fillStyle = o.fill;
      ctx.fill();
      if (o.hatch) {
        let x0 = Infinity, y0 = Infinity, x1 = -Infinity, y1 = -Infinity;
        for (const p of pts) { x0 = Math.min(x0, p[0]); y0 = Math.min(y0, p[1]); x1 = Math.max(x1, p[0]); y1 = Math.max(y1, p[1]); }
        const from = o.hatch.from || 0;
        ctx.clip();
        hatch(ctx, r, x0 + (x1 - x0) * from, y0, (x1 - x0) * (1 - from), y1 - y0, o.hatch);
      }
      ctx.restore();
    }
    if (o.stroke === false) return;
    const lw = o.lw || 1.5, color = o.stroke || INK;
    if (o.smooth) {
      ctx.strokeStyle = color;
      ctx.lineWidth = lw;
      for (let i = 0; i < 2; i++) {
        trace(ctx, jitter(pts, r, 0.8 * rough), true, closed);
        ctx.stroke();
      }
    } else {
      const n = pts.length;
      for (let i = 0; i < (closed ? n : n - 1); i++) {
        const a = pts[i], b = pts[(i + 1) % n];
        line(ctx, r, a[0], a[1], b[0], b[1], { color, lw, rough });
      }
    }
  }

  function ellipse(ctx, r, cx, cy, rx, ry, o) {
    const n = Math.max(7, Math.min(18, Math.round((rx + ry) * 0.3 + 5)));
    const a0 = r() * Math.PI * 2;
    const pts = [];
    for (let i = 0; i < n; i++) {
      const a = a0 + (i / n) * Math.PI * 2;
      pts.push([cx + Math.cos(a) * rx, cy + Math.sin(a) * ry]);
    }
    const small = Math.min(1, Math.min(rx, ry) / 9);
    poly(ctx, r, pts, Object.assign({ smooth: true }, o, { rough: (o && o.rough !== undefined ? o.rough : 1) * small }));
  }

  const circle = (ctx, r, cx, cy, rad, o) => ellipse(ctx, r, cx, cy, rad, rad, o);

  // A box with clipped corners, the way people draw "rounded" boxes in a hurry.
  function rrect(ctx, r, x, y, w, h, rad, o) {
    rad = Math.min(rad, w / 2, h / 2);
    poly(ctx, r, [
      [x + rad, y], [x + w - rad, y], [x + w, y + rad], [x + w, y + h - rad],
      [x + w - rad, y + h], [x + rad, y + h], [x, y + h - rad], [x, y + rad],
    ], o);
  }

  const rect = (ctx, r, x, y, w, h, o) => poly(ctx, r, [[x, y], [x + w, y], [x + w, y + h], [x, y + h]], o);

  // ------------------------------------------------------------
  // Lettering
  // ------------------------------------------------------------
  function text(ctx, str, x, y, o) {
    o = o || {};
    ctx.font = (o.size || 18) + "px " + (o.title ? TITLE : FONT);
    ctx.textAlign = o.align || "left";
    ctx.textBaseline = o.base || "alphabetic";
    if (o.rot) {
      ctx.save();
      ctx.translate(x, y);
      ctx.rotate(o.rot);
      x = 0; y = 0;
    }
    if (o.halo) {
      ctx.strokeStyle = o.halo;
      ctx.lineWidth = o.haloW || 4;
      ctx.lineJoin = "round";
      ctx.strokeText(str, x, y);
    }
    ctx.fillStyle = o.color || INK;
    ctx.fillText(str, x, y);
    if (o.rot) ctx.restore();
  }

  function width(ctx, str, size, title) {
    ctx.font = size + "px " + (title ? TITLE : FONT);
    return ctx.measureText(str).width;
  }

  function wrap(ctx, str, maxW, size, title) {
    ctx.font = size + "px " + (title ? TITLE : FONT);
    const lines = [];
    let cur = "";
    for (const word of String(str).split(" ")) {
      const next = cur ? cur + " " + word : word;
      if (cur && ctx.measureText(next).width > maxW) { lines.push(cur); cur = word; }
      else cur = next;
    }
    if (cur) lines.push(cur);
    return lines;
  }

  return { INK, FONT, TITLE, rng, hash, setQuality, sprite, blit, line, hatch, poly, ellipse, circle, rrect, rect, text, width, wrap, cache };
})();
