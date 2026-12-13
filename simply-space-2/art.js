// Simply Space 2 - everything that gets drawn: rocket parts, doodles in the sky, and the paper UI.
const Art = (function () {
  "use strict";
  const sk = Sketch;
  const PI = Math.PI;

  const C = {
    ink: sk.INK, paper: "#fbf5e6", white: "#fffdf6", shade: "rgba(47,43,58,0.26)",
    red: "#e8604c", orange: "#f39c4a", yellow: "#f8d255", green: "#84c66f", teal: "#5fb9b0",
    blue: "#6fa8dc", sky: "#a9d8f2", navy: "#445a96", purple: "#a98ddb", grey: "#c2c0c9",
    dark: "#757081", brown: "#c9905a", pink: "#f4a6b4", gold: "#f6c443", note: "#fbe88a",
    good: "#3d9a50", warn: "#d9822b", bad: "#d6453d", info: "#3f78b5", soft: "#8a8594",
  };

  // ------------------------------------------------------------
  // Rocket parts. Each is drawn in a 32 x 32 box centred on (0,0).
  // ------------------------------------------------------------
  function partPaint(c, r, type, side) {
    const P = (pts, o) => sk.poly(c, r, pts, o);
    const L = (x1, y1, x2, y2, o) => sk.line(c, r, x1, y1, x2, y2, o);
    const SH = { color: C.shade, gap: 3.5, from: 0.58 };
    const dot = (x, y, rad, col) => { c.fillStyle = col || C.ink; c.beginPath(); c.arc(x, y, rad, 0, PI * 2); c.fill(); };
    if ((type === "fin" || type === "legs") && side === "L") c.scale(-1, 1);   // drawn sticking out to the right
    if (type === "decoupler" && side === "V") c.rotate(PI / 2);   // a band: drawn lying along a horizontal joint
    switch (type) {
      case "capsule":
        P([[-14, 16], [-14, 5], [-11, -5], [-6, -13], [0, -16], [6, -13], [11, -5], [14, 5], [14, 16]], { fill: C.white, hatch: SH });
        P([[-14, 9], [14, 9], [14, 14], [-14, 14]], { fill: C.red, lw: 1.2 });
        sk.circle(c, r, 0, -3, 6.5, { fill: C.sky, lw: 1.4 });
        dot(-2.3, -4.2, 0.9); dot(2.3, -4.2, 0.9);
        c.strokeStyle = C.ink; c.lineWidth = 1; c.beginPath(); c.arc(0, -3, 3, 0.15 * PI, 0.85 * PI); c.stroke();
        break;
      case "tank":
        P([[-15, -16], [15, -16], [15, 16], [-15, 16]], { fill: "#efece3", hatch: SH });
        P([[-15, -12], [15, -12], [15, -7], [-15, -7]], { fill: C.orange, lw: 1.1 });
        P([[-15, 7], [15, 7], [15, 12], [-15, 12]], { fill: C.orange, lw: 1.1 });
        P([[-4, -13], [4, -13], [4, 13], [-4, 13]], { fill: "#4b475a", lw: 1.2 });
        c.fillStyle = C.green; c.fillRect(-2.6, -11.6, 5.2, 23.2);
        break;
      case "engine":
        P([[-9, -16], [9, -16], [9, -9], [-9, -9]], { fill: C.grey, lw: 1.3 });
        P([[-6, -9], [6, -9], [13, 15], [-13, 15]], { fill: C.dark, hatch: { color: "rgba(20,18,28,0.4)", gap: 3.5, from: 0.5 } });
        L(-12, 11, 12, 11, { lw: 1.1 });
        break;
      case "vac":
        P([[-6, -16], [6, -16], [6, -11], [-6, -11]], { fill: C.grey, lw: 1.2 });
        P([[-4, -11], [4, -11], [9, -1], [15, 15], [-15, 15], [-9, -1]], { fill: C.blue, hatch: SH });
        L(-9, -1, 9, -1, { lw: 1.1 }); L(-12, 7, 12, 7, { lw: 1.1 });
        break;
      case "booster":
        P([[-11, -16], [11, -16], [11, 9], [-11, 9]], { fill: C.white, hatch: SH });
        P([[-11, -16], [11, -16], [11, -10], [-11, -10]], { fill: C.red, lw: 1.1 });
        P([[-11, 1], [-5.5, -5], [0, 1], [5.5, -5], [11, 1]], { open: true, stroke: C.red, lw: 2.2 });
        P([[-6, 9], [6, 9], [10, 16], [-10, 16]], { fill: C.dark });
        break;
      case "booster2": case "booster4":   // the bottom square of a longer booster
        P([[-11, -16], [11, -16], [11, 9], [-11, 9]], { fill: C.white, hatch: SH });
        P([[-11, 1], [-5.5, -5], [0, 1], [5.5, -5], [11, 1]], { open: true, stroke: C.red, lw: 2.2 });
        P([[-6, 9], [6, 9], [10, 16], [-10, 16]], { fill: C.dark });
        break;
      case "bcase":   // its upper squares: the top one ("T") has the red cap, the others a ring
        P([[-11, -16], [11, -16], [11, 16], [-11, 16]], { fill: C.white, hatch: SH });
        if (side === "T") P([[-11, -16], [11, -16], [11, -10], [-11, -10]], { fill: C.red, lw: 1.1 });
        else P([[-11, -3], [11, -3], [11, 2], [-11, 2]], { fill: C.grey, lw: 1 });
        break;
      case "fin":
        if (side === "C") P([[-4, -14], [4, -14], [5, 16], [-5, 16]], { fill: C.red, hatch: { color: C.shade, gap: 4 } });
        else P([[-16, -14], [-10, -12], [13, 9], [13, 16], [-16, 16]], { fill: C.red, hatch: { color: C.shade, gap: 4, from: 0.3 } });
        break;
      case "legs":
        if (side === "C") {
          P([[-3, -16], [3, -16], [3, 12], [-3, 12]], { fill: C.yellow, lw: 1.3 });
          P([[-9, 12], [9, 12], [9, 16], [-9, 16]], { fill: C.dark, lw: 1.3 });
        } else {
          P([[-16, -12], [-16, -5], [8, 13], [13, 10]], { fill: C.yellow, lw: 1.3 });
          P([[-16, 3], [-16, 7], [1, 9], [3, 5]], { fill: C.grey, lw: 1.1 });
          P([[4, 12], [16, 12], [16, 16], [4, 16]], { fill: C.dark, lw: 1.3 });
        }
        break;
      case "nose":
        P([[0, -16], [5, -9], [10, 1], [14, 10], [15, 16], [-15, 16], [-14, 10], [-10, 1], [-5, -9]], { fill: C.red, hatch: SH });
        L(-13, 10, 13, 10, { lw: 1.1 });
        break;
      case "decoupler":
        if (side === "I") {   // the picture in the parts drawer: a band between two parts
          P([[-12, -15], [12, -15], [12, -5], [-12, -5]], { fill: "#efece3", lw: 1.1 });
          P([[-12, 5], [12, 5], [12, 15], [-12, 15]], { fill: "#efece3", lw: 1.1 });
        }
        P([[-16, -4.5], [16, -4.5], [16, 4.5], [-16, 4.5]], { fill: C.yellow, lw: 1.3 });
        for (const x of [-12, -5, 2, 9]) P([[x - 1.5, 4.5], [x + 1.5, -4.5], [x + 4.5, -4.5], [x + 1.5, 4.5]], { fill: C.ink, stroke: false, rough: 0.4 });
        break;
      case "chute":
        P([[-12, 16], [-12, 7], [-8, 1], [0, -2], [8, 1], [12, 7], [12, 16]], { fill: C.orange, hatch: SH });
        L(-12, 10, 12, 10, { lw: 1.2 });
        L(-4, 0, -5, 16, { lw: 1, color: C.white }); L(4, 0, 5, 16, { lw: 1, color: C.white });
        sk.circle(c, r, 0, -6, 3.2, { lw: 1.3 });
        break;
      case "science":
        P([[-12, -9], [12, -9], [12, 15], [-12, 15]], { fill: C.teal, hatch: SH });
        P([[-8, -5], [8, -5], [8, 6], [-8, 6]], { fill: C.white, lw: 1.1 });
        P([[-6, 3], [-3, -1], [0, 2], [3, -3], [6, 0]], { open: true, stroke: C.red, lw: 1.3 });
        L(7, -9, 11, -15, { lw: 1.3 });
        sk.circle(c, r, 11.5, -15, 2.2, { fill: C.yellow, lw: 1 });
        dot(-6, 11, 1.2); dot(0, 11, 1.2); dot(6, 11, 1.2);
        break;
      case "gyro":
        P([[-13, -16], [13, -16], [13, 16], [-13, 16]], { fill: "#e9e4f5", hatch: SH });
        sk.circle(c, r, 0, 0, 11, { fill: C.purple });
        sk.circle(c, r, 0, 0, 4, { fill: C.white, lw: 1.2 });
        L(-10, 0, -4, 0, { lw: 1.2 }); L(4, 0, 10, 0, { lw: 1.2 }); L(0, -10, 0, -4, { lw: 1.2 }); L(0, 4, 0, 10, { lw: 1.2 });
        break;
      case "scope":
        P([[-13, -12], [13, -12], [13, 13], [-13, 13]], { fill: C.navy, hatch: { color: "rgba(20,18,28,0.3)", gap: 3.5, from: 0.6 } });
        sk.circle(c, r, 0, 1, 9, { fill: C.white, lw: 1.2 });
        P([[-6, 5], [-3, -2], [0, -5], [3, -2], [6, 5]], { open: true, stroke: C.red, lw: 1.5 });
        L(0, -5, 0, -9, { lw: 1.2, color: C.good }); dot(0, -5, 1.6, C.good);
        break;
      case "computer":
        P([[-13, -11], [13, -11], [13, 12], [-13, 12]], { fill: "#4b475a", hatch: { color: "rgba(20,18,28,0.35)", gap: 3.5, from: 0.6 } });
        P([[-9, -7], [9, -7], [9, 4], [-9, 4]], { fill: "#bfe9c4", lw: 1.1 });
        P([[-7, 1], [-3, -3], [0, 0], [3, -4], [7, -1]], { open: true, stroke: C.good, lw: 1.3 });
        dot(-7, 8, 1.4, C.red); dot(-2, 8, 1.4, C.yellow); dot(3, 8, 1.4, C.green);
        L(-6, -11, -9, -16, { lw: 1.2 }); L(6, -11, 9, -16, { lw: 1.2 });
        break;
      case "rover":
        P([[-14, -13], [14, -13], [14, 15], [-14, 15]], { fill: "#e9e6f2", hatch: SH });
        P([[-9, -3], [9, -3], [9, 4], [-9, 4]], { fill: C.white, lw: 1.2 });
        P([[-6, -3], [-3, -8], [3, -8], [5, -3]], { fill: C.orange, lw: 1.1 });
        sk.circle(c, r, -6, 8, 4, { fill: C.dark, lw: 1.2 }); sk.circle(c, r, 6, 8, 4, { fill: C.dark, lw: 1.2 });
        L(7, -3, 9, -10, { lw: 1.1 }); dot(9.5, -11, 1.8, C.yellow);
        break;
      case "crate":
        P([[-14, -13], [14, -13], [14, 15], [-14, 15]], { fill: C.brown, hatch: SH });
        P([[-10, -9], [10, -9], [10, 11], [-10, 11]], { lw: 1.1 });
        L(-10, -9, 10, 11, { lw: 1.2 }); L(10, -9, -10, 11, { lw: 1.2 });
        break;
    }
  }

  const PS = 48;   // part sprites carry a little margin around the 32 px box
  function part(type, side, frame) {
    return sk.sprite("part|" + type + "|" + (side || "") + "|" + (frame || 0), PS, PS, (c, r) => partPaint(c, r, type, side));
  }

  // A white paper edge behind a part, so the rocket reads against any sky.
  function halo(type, side) {
    return sk.sprite("halo|" + type + "|" + (side || ""), PS, PS, (c) => {
      const b = part(type, side, 0);
      for (let i = 0; i < 12; i++) {
        const a = (i / 12) * PI * 2;
        c.drawImage(b.cv, -PS / 2 + Math.cos(a) * 2.4, -PS / 2 + Math.sin(a) * 2.4, PS, PS);
      }
      c.globalCompositeOperation = "source-in";
      c.fillStyle = C.white;
      c.fillRect(-PS / 2, -PS / 2, PS, PS);
    });
  }

  // An add-on riding on a part: the same drawing, half size, stuck to the part's lower right corner.
  function addon(ctx, type, x, y, rot, scale, alpha) {
    const c = Math.cos(rot || 0), s = Math.sin(rot || 0), ox = 7 * scale, oy = 6 * scale;
    const ax = x + ox * c - oy * s, ay = y + ox * s + oy * c;
    sk.blit(ctx, halo(type, ""), ax, ay, rot, scale * 0.56, alpha);
    sk.blit(ctx, part(type, "", 0), ax, ay, rot, scale * 0.56, alpha);
  }

  // Redrawn every few frames so it flickers. Points down from the nozzle at (0,0).
  function flame(ctx, r, kind, power) {
    const w = kind === "engine" ? 11 : 9;
    const len = (kind === "vac" ? 28 : kind === "booster" ? 50 : 38) * (0.75 + r() * 0.5) * Math.max(0.6, Math.min(1.2, power || 1));
    const outer = kind === "vac" ? "#8fd0ff" : C.orange, inner = kind === "vac" ? "#f4fbff" : C.yellow;
    sk.poly(ctx, r, [[-w, 0], [-w * 0.9, len * 0.3], [-w * 0.35, len * 0.7], [0, len], [w * 0.35, len * 0.7], [w * 0.9, len * 0.3], [w, 0]],
      { fill: outer, lw: 1.2, rough: 1.7 });
    sk.poly(ctx, r, [[-w * 0.5, 0], [-w * 0.42, len * 0.25], [0, len * 0.55], [w * 0.42, len * 0.25], [w * 0.5, 0]],
      { fill: inner, stroke: false, rough: 1.5 });
  }

  // ------------------------------------------------------------
  // Doodles
  // ------------------------------------------------------------
  function starPts(n, r1, r2, rot) {
    const pts = [];
    for (let i = 0; i < n * 2; i++) {
      const a = (rot || -PI / 2) + (i / (n * 2)) * PI * 2;
      const rad = i % 2 ? r2 : r1;
      pts.push([Math.cos(a) * rad, Math.sin(a) * rad]);
    }
    return pts;
  }

  const DOODLES = {
    star: [52, 52, (c, r) => {
      sk.poly(c, r, starPts(5, 17, 7.5), { fill: C.yellow, lw: 1.7 });
      sk.line(c, r, -3, -1, -3, 2, { lw: 1.3, passes: 1 }); sk.line(c, r, 3, -1, 3, 2, { lw: 1.3, passes: 1 });
      c.strokeStyle = C.ink; c.lineWidth = 1.1; c.beginPath(); c.arc(0, 3, 3.4, 0.15 * PI, 0.85 * PI); c.stroke();
    }],
    spark: [40, 40, (c, r) => {
      for (let i = 0; i < 8; i++) {
        const a = (i / 8) * PI * 2 + 0.2;
        sk.line(c, r, Math.cos(a) * 7, Math.sin(a) * 7, Math.cos(a) * 16, Math.sin(a) * 16, { color: C.gold, lw: 2 });
      }
    }],
    cloud: [220, 110, (c, r) => {
      const blobs = [[-58, 12, 28], [-24, -10, 36], [22, -6, 33], [60, 14, 26], [0, 18, 32], [-34, 22, 24], [34, 24, 24]];
      for (const [x, y, rad] of blobs) sk.circle(c, r, x, y, rad, { fill: C.white, lw: 1.6 });
      c.fillStyle = C.white;
      for (const [x, y, rad] of blobs) { c.beginPath(); c.arc(x, y, rad - 2.2, 0, PI * 2); c.fill(); }
      c.save();
      c.beginPath(); c.rect(-90, 26, 180, 24); c.clip();
      sk.hatch(c, r, -70, 24, 140, 22, { color: "rgba(90,120,170,0.35)", gap: 7 });
      c.restore();
    }],
    wisp: [200, 50, (c, r) => {
      for (let i = 0; i < 3; i++) {
        const y = -12 + i * 12, x0 = -80 + r() * 30, x1 = 50 + r() * 40;
        sk.poly(c, r, [[x0, y], [(x0 + x1) / 2 - 20, y - 5], [(x0 + x1) / 2 + 20, y + 4], [x1, y]], { open: true, smooth: true, stroke: C.white, lw: 3 });
      }
    }],
    bird: [44, 26, (c, r) => {
      sk.poly(c, r, [[-15, 2], [-8, -7], [0, 2], [8, -7], [15, 2]], { open: true, smooth: true, lw: 1.8 });
    }],
    balloon: [70, 100, (c, r) => {
      sk.line(c, r, -14, 2, -6, 28, { lw: 1.1 }); sk.line(c, r, 14, 2, 6, 28, { lw: 1.1 });
      sk.ellipse(c, r, 0, -16, 24, 27, { fill: C.red, lw: 1.6 });
      sk.poly(c, r, [[-9, -40], [-13, -16], [-8, 8]], { open: true, smooth: true, stroke: C.yellow, lw: 3 });
      sk.poly(c, r, [[9, -40], [13, -16], [8, 8]], { open: true, smooth: true, stroke: C.yellow, lw: 3 });
      sk.rect(c, r, -7, 28, 14, 11, { fill: C.brown, lw: 1.3 });
    }],
    plane: [70, 44, (c, r) => {
      sk.poly(c, r, [[-26, 4], [26, -12], [-4, 14]], { fill: C.white, lw: 1.6 });
      sk.poly(c, r, [[-26, 4], [26, -12], [-8, 2]], { fill: "#e9eef6", lw: 1.3 });
      sk.line(c, r, -8, 2, -4, 14, { lw: 1.2 });
    }],
    kite: [60, 90, (c, r) => {
      sk.poly(c, r, [[0, -36], [16, -14], [0, 8], [-16, -14]], { fill: C.pink, lw: 1.6 });
      sk.line(c, r, 0, -36, 0, 8, { lw: 1.1 }); sk.line(c, r, -16, -14, 16, -14, { lw: 1.1 });
      sk.poly(c, r, [[0, 8], [6, 18], [-4, 26], [5, 34], [-2, 42]], { open: true, smooth: true, lw: 1.3 });
    }],
    satellite: [90, 46, (c, r) => {
      sk.rect(c, r, -38, -7, 24, 14, { fill: C.blue, lw: 1.3 }); sk.rect(c, r, 14, -7, 24, 14, { fill: C.blue, lw: 1.3 });
      sk.line(c, r, -26, -7, -26, 7, { lw: 1 }); sk.line(c, r, 26, -7, 26, 7, { lw: 1 });
      sk.rect(c, r, -10, -10, 20, 20, { fill: C.grey, lw: 1.5 });
      sk.line(c, r, 0, -10, 6, -19, { lw: 1.2 });
      sk.circle(c, r, 7, -19, 3, { fill: C.yellow, lw: 1 });
    }],
    ufo: [90, 56, (c, r) => {
      sk.ellipse(c, r, 0, -6, 16, 14, { fill: C.sky, lw: 1.5 });
      sk.ellipse(c, r, 0, 6, 36, 11, { fill: C.green, lw: 1.6 });
      for (const x of [-20, 0, 20]) sk.circle(c, r, x, 7, 3, { fill: C.yellow, lw: 1 });
    }],
    planet: [120, 80, (c, r) => {
      sk.circle(c, r, 0, 0, 26, { fill: C.orange, lw: 1.6, hatch: { color: "rgba(140,70,30,0.35)", gap: 6, from: 0.5 } });
      c.save(); c.rotate(-0.3);
      sk.ellipse(c, r, 0, 0, 46, 10, { lw: 1.6, stroke: C.white });
      c.restore();
    }],
    comet: [110, 50, (c, r) => {
      for (const y of [-7, 0, 7]) sk.line(c, r, 30, y * 0.6, -40 + r() * 14, y * 2.2, { color: C.white, lw: 1.6 });
      sk.circle(c, r, 34, 0, 9, { fill: C.sky, lw: 1.5, stroke: C.white });
    }],
    sun: [130, 130, (c, r) => {
      for (let i = 0; i < 12; i++) {
        const a = (i / 12) * PI * 2;
        sk.line(c, r, Math.cos(a) * 42, Math.sin(a) * 42, Math.cos(a) * (54 + (i % 2) * 6), Math.sin(a) * (54 + (i % 2) * 6), { color: C.warn, lw: 2 });
      }
      sk.circle(c, r, 0, 0, 34, { fill: C.yellow, lw: 1.8 });
      c.fillStyle = C.ink; c.beginPath(); c.arc(-11, -6, 2.2, 0, PI * 2); c.arc(11, -6, 2.2, 0, PI * 2); c.fill();
      c.strokeStyle = C.ink; c.lineWidth = 1.6; c.beginPath(); c.arc(0, 2, 14, 0.15 * PI, 0.85 * PI); c.stroke();
    }],
    earth: [90, 90, (c, r) => {
      sk.circle(c, r, 0, 0, 34, { fill: C.blue, lw: 1.8, stroke: C.white });
      sk.poly(c, r, [[-18, -16], [-4, -22], [4, -10], [-6, 0], [-20, -4]], { fill: C.green, smooth: true, stroke: false });
      sk.poly(c, r, [[6, 6], [20, 2], [22, 16], [10, 22]], { fill: C.green, smooth: true, stroke: false });
      sk.poly(c, r, [[-22, 12], [-10, 10], [-8, 20]], { fill: C.white, smooth: true, stroke: false });
    }],
    moonface: [120, 120, (c, r) => {
      sk.circle(c, r, 0, 0, 50, { fill: "#ecebe6", lw: 2, hatch: { color: "rgba(47,43,58,0.2)", gap: 6, from: 0.62 } });
      for (const [x, y, rad] of [[-18, -14, 10], [14, 8, 13], [-10, 22, 7], [22, -24, 6]]) sk.circle(c, r, x, y, rad, { fill: "#d2d0cc", lw: 1.2 });
    }],
    tower: [80, 300, (c, r) => {
      const o = { color: C.red, lw: 2 };
      sk.line(c, r, -18, 140, -18, -130, o); sk.line(c, r, 6, 140, 6, -130, o);
      for (let y = -130, i = 0; y < 140; y += 30, i++) {
        sk.line(c, r, -18, y, 6, y, o);
        if (i % 2) sk.line(c, r, -18, y, 6, y + 30, o); else sk.line(c, r, 6, y, -18, y + 30, o);
      }
      sk.line(c, r, 6, -100, 34, -100, o); sk.line(c, r, 6, -70, 34, -100, o);
      sk.line(c, r, -6, -130, -6, -146, { lw: 1.5 });
      sk.poly(c, r, [[-6, -146], [10, -141], [-6, -136]], { fill: C.yellow, lw: 1.3 });
    }],
    flag: [50, 70, (c, r) => {
      sk.line(c, r, -12, 30, -12, -28, { lw: 2 });
      sk.poly(c, r, [[-12, -28], [18, -24], [14, -14], [18, -6], [-12, -6]], { fill: C.red, lw: 1.5 });
      sk.poly(c, r, starPts(5, 5, 2.2).map((p) => [p[0] + 1, p[1] - 16]), { fill: C.yellow, stroke: false, rough: 0.4 });
    }],
    // --- the Moon rover (drawn facing right, wheels separate so they can turn) and what it finds
    rover: [76, 52, (c, r) => {
      sk.line(c, r, -19, 9, -20, 17, { lw: 2.2 }); sk.line(c, r, 19, 9, 20, 17, { lw: 2.2 });
      sk.rrect(c, r, -26, -3, 52, 13, 4, { fill: C.white, lw: 1.6 });
      sk.poly(c, r, [[-22, -3], [-22, -10], [-2, -10], [-2, -3]], { fill: C.grey, lw: 1.3 });
      sk.poly(c, r, [[2, -3], [5, -11], [15, -11], [19, -3]], { fill: C.orange, lw: 1.3 });
      sk.line(c, r, 22, -3, 26, -19, { lw: 1.4 });
      sk.ellipse(c, r, 28, -20, 5, 3.5, { fill: C.yellow, lw: 1.1 });
      sk.rrect(c, r, 19, 1, 8, 5, 2, { fill: C.sky, lw: 1 });
    }],
    wheel: [26, 26, (c, r) => {
      sk.circle(c, r, 0, 0, 9, { fill: C.dark, lw: 1.7 });
      sk.circle(c, r, 0, 0, 3.2, { fill: C.grey, lw: 1 });
      for (let i = 0; i < 4; i++) { const a = (i / 4) * PI * 2 + 0.4; sk.line(c, r, Math.cos(a) * 4, Math.sin(a) * 4, Math.cos(a) * 8, Math.sin(a) * 8, { lw: 1, color: C.grey, passes: 1 }); }
    }],
    moonrock: [34, 28, (c, r) => {
      sk.poly(c, r, [[-11, 8], [-9, -2], [-2, -8], [7, -6], [11, 2], [9, 8]], { fill: "#b9b4c4", lw: 1.5, hatch: { color: "rgba(47,43,58,0.22)", gap: 3.5, from: 0.55 } });
      sk.poly(c, r, starPts(5, 4, 1.8).map((p) => [p[0] + 5, p[1] - 9]), { fill: C.yellow, stroke: false, rough: 0.3 });
    }],
    beacon: [50, 100, (c, r) => {
      sk.line(c, r, 0, 44, 0, -26, { lw: 3, color: "#c8c6c1" });
      sk.line(c, r, 0, 20, -14, 44, { lw: 2.2, color: "#c8c6c1" }); sk.line(c, r, 0, 20, 14, 44, { lw: 2.2, color: "#c8c6c1" });
      sk.rrect(c, r, -7, -6, 14, 12, 2, { fill: C.grey, lw: 1.3 });
      sk.circle(c, r, 0, -32, 7, { fill: C.red, lw: 1.5 });
    }],
    probe: [96, 84, (c, r) => {
      const leg = { lw: 2.6, color: "#c8c6c1" };
      sk.line(c, r, -14, 12, -30, 36, leg); sk.line(c, r, 14, 12, 30, 36, leg); sk.line(c, r, 0, 14, 0, 34, leg);
      sk.line(c, r, -36, 36, -24, 36, leg); sk.line(c, r, 24, 36, 36, 36, leg);
      sk.poly(c, r, [[-18, -10], [18, -10], [22, 14], [-22, 14]], { fill: C.gold, lw: 1.6, hatch: { color: "rgba(47,43,58,0.25)", gap: 4, from: 0.5 } });
      sk.line(c, r, -8, -10, -22, -26, { lw: 2, color: "#c8c6c1" });
      sk.ellipse(c, r, -25, -29, 11, 6, { fill: C.white, lw: 1.3 });
      sk.line(c, r, 10, -10, 16, -30, { lw: 1.8, color: "#c8c6c1" }); sk.line(c, r, 16, -30, 26, -24, { lw: 1.8, color: "#c8c6c1" });
      sk.rrect(c, r, 22, -4, 20, 9, 2, { fill: C.navy, lw: 1.2 });
    }],
    slab: [50, 120, (c, r) => {
      sk.poly(c, r, [[-13, 54], [-13, -52], [13, -52], [13, 54]], { fill: "#5d5676", lw: 1.8, hatch: { color: "rgba(255,253,246,0.2)", gap: 5, from: 0 } });
      sk.line(c, r, -8, -44, -8, 40, { lw: 1.4, color: "rgba(255,253,246,0.55)", passes: 1 });
      sk.line(c, r, -13, -52, 13, -52, { lw: 1.6, color: "rgba(255,253,246,0.6)", passes: 1 });
    }],
    arch: [130, 100, (c, r) => {
      sk.poly(c, r, [[-52, 44], [-48, 0], [-30, -30], [0, -40], [30, -32], [50, -2], [54, 44], [30, 44], [28, 12], [14, -10], [-4, -14], [-20, -4], [-26, 16], [-28, 44]],
        { fill: "#c8c6c1", lw: 1.8, smooth: true, hatch: { color: "rgba(47,43,58,0.2)", gap: 5, from: 0.5 } });
    }],
    crystals: [90, 90, (c, r) => {
      sk.poly(c, r, [[-26, 38], [-34, 4], [-24, -14], [-14, 6], [-12, 38]], { fill: C.teal, lw: 1.5 });
      sk.poly(c, r, [[-8, 38], [-10, -18], [2, -40], [12, -16], [10, 38]], { fill: "#9ce3dc", lw: 1.6 });
      sk.poly(c, r, [[12, 38], [18, 2], [30, -10], [34, 12], [30, 38]], { fill: C.purple, lw: 1.5 });
      sk.line(c, r, 2, -40, 1, 30, { lw: 1, color: "rgba(255,253,246,0.8)", passes: 1 });
      sk.line(c, r, -24, -14, -22, 30, { lw: 1, color: "rgba(255,253,246,0.7)", passes: 1 });
    }],
    golf: [60, 96, (c, r) => {
      sk.line(c, r, 6, 42, 6, -38, { lw: 2.6, color: "#dedcd6" });
      sk.poly(c, r, [[6, -38], [26, -31], [6, -24]], { fill: C.red, lw: 1.3 });
      sk.ellipse(c, r, 6, 43, 12, 3, { fill: "#c8c6c1", lw: 1.1 });
      sk.circle(c, r, -14, 36, 7, { fill: C.white, lw: 1.5 });
      for (const [x, y] of [[-16, 34], [-12, 35], [-14, 39], [-17, 38]]) { c.fillStyle = "rgba(47,43,58,0.4)"; c.beginPath(); c.arc(x, y, 0.9, 0, PI * 2); c.fill(); }
    }],
    cheese: [96, 70, (c, r) => {
      sk.poly(c, r, [[-38, 28], [-38, 4], [30, -26], [38, 28]], { fill: C.yellow, lw: 1.8 });
      sk.line(c, r, -38, 4, 38, 4, { lw: 1.2 });
      for (const [x, y, q] of [[-22, 16, 4.5], [0, 18, 3.5], [18, 14, 5], [12, -6, 3.5], [26, 22, 2.5]]) sk.circle(c, r, x, y, q, { fill: "#e9b83a", lw: 1.1 });
    }],
    astro: [44, 60, (c, r) => {
      sk.line(c, r, -5, 14, -7, 26, { lw: 2.4 }); sk.line(c, r, 5, 14, 7, 26, { lw: 2.4 });
      sk.line(c, r, -8, 0, -16, -10, { lw: 2.4 }); sk.line(c, r, 8, 0, 15, 8, { lw: 2.4 });
      sk.rrect(c, r, -8, -4, 16, 19, 4, { fill: C.white, lw: 1.5 });
      sk.circle(c, r, 0, -13, 9, { fill: C.white, lw: 1.5 });
      sk.ellipse(c, r, 0, -13, 5.5, 4.5, { fill: C.navy, lw: 1 });
    }],
    boom: [260, 240, (c, r) => {
      sk.poly(c, r, starPts(13, 112, 66, 0.3).map((p) => [p[0] * (0.9 + r() * 0.2), p[1] * 0.86 * (0.9 + r() * 0.2)]), { fill: C.orange, lw: 2.2, rough: 1.5 });
      sk.poly(c, r, starPts(11, 78, 46, 0.1).map((p) => [p[0] * (0.9 + r() * 0.2), p[1] * 0.84 * (0.9 + r() * 0.2)]), { fill: C.yellow, lw: 1.6, rough: 1.5 });
      sk.text(c, "BOOM!", 0, 4, { size: 46, title: true, align: "center", base: "middle", rot: -0.12, color: C.bad, halo: C.white, haloW: 7 });
    }],
    canopy: [150, 80, (c, r) => {
      const arc = [];
      for (let i = 0; i <= 10; i++) { const a = PI + (i / 10) * PI; arc.push([Math.cos(a) * 64, 26 + Math.sin(a) * 56]); }
      sk.poly(c, r, arc, { fill: C.red, lw: 1.8, smooth: false });
      c.save();
      c.beginPath(); for (const p of arc) c.lineTo(p[0], p[1]); c.closePath(); c.clip();
      c.fillStyle = C.white;
      for (const x of [-40, 6]) { c.beginPath(); c.moveTo(0, -34); c.lineTo(x, 28); c.lineTo(x + 22, 28); c.closePath(); c.fill(); }
      c.restore();
      sk.poly(c, r, arc, { lw: 1.8, open: true });
      for (const x of [-64, -32, 0, 32, 64]) if (x) sk.line(c, r, 0, -30, x * 0.62, 26, { lw: 1, passes: 1 });
    }],
    tree: [50, 76, (c, r) => {
      sk.line(c, r, 0, 36, 0, 6, { lw: 2.6, color: "#8a5a3a" });
      sk.circle(c, r, 0, -8, 19, { fill: C.green, lw: 1.6, hatch: { color: "rgba(40,90,40,0.3)", gap: 5, from: 0.5 } });
    }],
    pine: [44, 80, (c, r) => {
      sk.line(c, r, 0, 38, 0, 18, { lw: 2.6, color: "#8a5a3a" });
      sk.poly(c, r, [[0, -36], [16, 22], [-16, 22]], { fill: "#6fb07a", lw: 1.6, hatch: { color: "rgba(40,90,40,0.3)", gap: 5, from: 0.5 } });
    }],
    house: [70, 64, (c, r) => {
      sk.rect(c, r, -22, -4, 44, 32, { fill: C.white, lw: 1.5 });
      sk.poly(c, r, [[-28, -4], [0, -28], [28, -4]], { fill: C.red, lw: 1.5 });
      sk.rect(c, r, -5, 10, 10, 18, { fill: C.brown, lw: 1.2 });
      sk.rect(c, r, 9, 3, 8, 8, { fill: C.sky, lw: 1.1 });
    }],
    coin: [26, 26, (c, r) => {
      sk.circle(c, r, 0, 0, 10, { fill: C.gold, lw: 1.5 });
      sk.poly(c, r, starPts(5, 5.2, 2.3), { fill: C.white, stroke: false, rough: 0.3 });
    }],
    lock: [22, 24, (c, r) => {
      c.strokeStyle = C.ink; c.lineWidth = 1.8; c.beginPath(); c.arc(0, -3, 5, PI, 0); c.stroke();
      sk.rect(c, r, -7, -3, 14, 12, { fill: C.grey, lw: 1.4, rough: 0.6 });
    }],
    check: [30, 30, (c, r) => {
      sk.poly(c, r, [[-9, 1], [-3, 8], [10, -9]], { open: true, stroke: C.good, lw: 3.2 });
    }],
    box: [26, 26, (c, r) => { sk.rect(c, r, -9, -9, 18, 18, { fill: C.white, lw: 1.5 }); }],
    scribble: [120, 20, (c, r) => {
      const pts = [];
      for (let i = 0; i <= 12; i++) pts.push([-54 + i * 9, (i % 2 ? 3 : -3) + (r() - 0.5) * 3]);
      sk.poly(c, r, pts, { open: true, smooth: true, stroke: C.red, lw: 2 });
    }],
    eraser: [44, 34, (c, r) => {
      c.rotate(-0.35);
      sk.rrect(c, r, -15, -8, 30, 16, 3, { fill: C.pink, lw: 1.5 });
      sk.rect(c, r, -15, -8, 11, 16, { fill: C.blue, lw: 1.2 });
    }],
    cross: [40, 40, (c, r) => {
      sk.line(c, r, -12, -12, 12, 12, { color: C.bad, lw: 2.6 }); sk.line(c, r, 12, -12, -12, 12, { color: C.bad, lw: 2.6 });
    }],
    arrow: [60, 40, (c, r) => {
      sk.poly(c, r, [[22, -12], [6, -10], [-14, 2]], { open: true, smooth: true, lw: 2 });
      sk.poly(c, r, [[-8, -8], [-16, 4], [-3, 4]], { open: true, lw: 2 });
    }],
  };

  function doodle(name, frame) {
    const d = DOODLES[name];
    return sk.sprite("doodle|" + name + "|" + (frame || 0), d[0], d[1], d[2]);
  }

  // ------------------------------------------------------------
  // Long strips of ground that repeat sideways
  // ------------------------------------------------------------
  const STRIP_W = 1600;
  const flat = (x) => { const d = Math.min(1, Math.abs(x) / 320); return d * d * (3 - 2 * d); };   // level near the pad

  // The ground line is at y = 0 in the strip; hills rise above it, soil fills below.
  function ground() {
    return sk.sprite("ground", STRIP_W, 360, (c, r) => {
      c.translate(0, -40);
      const hill = (x, amp, k, ph) => -amp * (0.55 + 0.45 * Math.sin((x / STRIP_W) * PI * 2 * k + ph)) * flat(x);
      const back = [], front = [];
      for (let x = -800; x <= 800; x += 40) {
        back.push([x, hill(x, 120, 2, 1) - 6]);
        front.push([x, hill(x, 34, 3, 4)]);
      }
      const fillTo = (pts, col) => { c.fillStyle = col; c.beginPath(); c.moveTo(-800, 220); for (const p of pts) c.lineTo(p[0], p[1]); c.lineTo(800, 220); c.closePath(); c.fill(); };
      fillTo(back, "#cfe6b8");
      sk.poly(c, r, back, { open: true, smooth: true, lw: 1.4, stroke: "rgba(47,43,58,0.55)" });
      for (const [x, kind] of [[-640, "pine"], [-560, "pine"], [-470, "tree"], [520, "tree"], [610, "pine"], [700, "tree"]]) {
        const d = doodle(kind, 0);
        c.drawImage(d.cv, x - d.w / 2, hill(x, 34, 3, 4) - d.h + 8, d.w, d.h);
      }
      const hs = doodle("house", 0);
      c.drawImage(hs.cv, 400 - hs.w / 2, hill(400, 34, 3, 4) - hs.h + 4, hs.w, hs.h);
      fillTo(front, "#a9d68f");
      sk.poly(c, r, front, { open: true, smooth: true, lw: 1.8 });
      c.save();
      c.beginPath(); c.moveTo(-800, 220); for (const p of front) c.lineTo(p[0], p[1]); c.lineTo(800, 220); c.closePath(); c.clip();
      for (let i = 0; i < 90; i++) {
        const x = -790 + r() * 1580, y = 14 + r() * 190;
        sk.line(c, r, x, y, x + 3, y - 7, { color: "rgba(60,120,60,0.55)", lw: 1.2, passes: 1 });
        sk.line(c, r, x + 5, y, x + 7, y - 6, { color: "rgba(60,120,60,0.55)", lw: 1.2, passes: 1 });
      }
      c.restore();
    });
  }

  // The Moon's ground hangs from y = 0 the same way, so it can be drawn upside down from above.
  function moonGround() {
    return sk.sprite("moonground", STRIP_W, 300, (c, r) => {
      c.translate(0, -100);
      const top = [];
      for (let x = -800; x <= 800; x += 40) top.push([x, -(10 + 9 * Math.sin((x / STRIP_W) * PI * 2 * 4 + 2) + 6 * Math.sin((x / STRIP_W) * PI * 2 * 9)) * flat(x) * 1.5]);
      c.fillStyle = "#dedcd6"; c.beginPath(); c.moveTo(-800, 250); for (const p of top) c.lineTo(p[0], p[1]); c.lineTo(800, 250); c.closePath(); c.fill();
      sk.poly(c, r, top, { open: true, smooth: true, lw: 1.8 });
      for (let i = 0; i < 16; i++) {
        const x = -760 + r() * 1520, y = 30 + r() * 190, rx = 14 + r() * 34;
        if (Math.abs(x) < 120 && y < 60) continue;
        sk.ellipse(c, r, x, y, rx, rx * 0.36, { fill: "#c8c6c1", lw: 1.3 });
      }
      for (let i = 0; i < 40; i++) {
        const x = -790 + r() * 1580, y = 12 + r() * 220;
        sk.line(c, r, x, y, x + 6, y - 1, { color: "rgba(47,43,58,0.35)", lw: 1.1, passes: 1 });
      }
    });
  }

  // ------------------------------------------------------------
  // Paper
  // ------------------------------------------------------------
  let grainTile = null, washTile = null, starTile = null;

  // Speckles and fibres, multiplied over the finished picture.
  function grain() {
    if (grainTile) return grainTile;
    const cv = document.createElement("canvas");
    cv.width = cv.height = 256;
    const c = cv.getContext("2d"), r = sk.rng(99);
    c.fillStyle = "#fff"; c.fillRect(0, 0, 256, 256);
    for (let i = 0; i < 2600; i++) {
      c.fillStyle = "rgba(90,70,40," + (0.02 + r() * 0.06) + ")";
      c.fillRect(r() * 256, r() * 256, 1 + r() * 1.5, 1 + r() * 1.5);
    }
    c.strokeStyle = "rgba(90,70,40,0.07)"; c.lineWidth = 1;
    for (let i = 0; i < 70; i++) {
      const x = r() * 256, y = r() * 256, a = r() * PI;
      c.beginPath(); c.moveTo(x, y); c.lineTo(x + Math.cos(a) * 9, y + Math.sin(a) * 9); c.stroke();
    }
    return (grainTile = cv);
  }

  // Uneven watercolour: soft light and dark blotches.
  function wash() {
    if (washTile) return washTile;
    const cv = document.createElement("canvas");
    cv.width = cv.height = 512;
    const c = cv.getContext("2d"), r = sk.rng(7);
    for (let i = 0; i < 46; i++) {
      const x = r() * 512, y = r() * 512, rad = 50 + r() * 110, light = r() < 0.6;
      for (const [ox, oy] of [[0, 0], [512, 0], [-512, 0], [0, 512], [0, -512], [512, 512], [-512, 512], [512, -512], [-512, -512]]) {
        const g = c.createRadialGradient(x + ox, y + oy, 0, x + ox, y + oy, rad);
        g.addColorStop(0, light ? "rgba(255,255,255,0.10)" : "rgba(30,40,90,0.06)");
        g.addColorStop(1, "rgba(255,255,255,0)");
        c.fillStyle = g; c.fillRect(x + ox - rad, y + oy - rad, rad * 2, rad * 2);
      }
    }
    return (washTile = cv);
  }

  // Night sky, drawn in white gel pen.
  function starfield() {
    if (starTile) return starTile;
    const cv = document.createElement("canvas");
    cv.width = 960 * 2; cv.height = 600 * 2;
    const c = cv.getContext("2d"), r = sk.rng(31);
    c.scale(2, 2); c.lineCap = "round";
    for (let i = 0; i < 150; i++) {
      const x = r() * 960, y = r() * 600, k = r();
      c.strokeStyle = c.fillStyle = k > 0.85 ? "#ffe9a8" : "#fffdf6";
      if (k < 0.55) { c.beginPath(); c.arc(x, y, 0.8 + r(), 0, PI * 2); c.fill(); }
      else {
        const s = 2.5 + r() * 3.5;
        c.lineWidth = 1.2;
        c.beginPath(); c.moveTo(x - s, y); c.lineTo(x + s, y); c.moveTo(x, y - s); c.lineTo(x, y + s);
        if (k > 0.9) { c.moveTo(x - s * 0.6, y - s * 0.6); c.lineTo(x + s * 0.6, y + s * 0.6); c.moveTo(x + s * 0.6, y - s * 0.6); c.lineTo(x - s * 0.6, y + s * 0.6); }
        c.stroke();
      }
    }
    return (starTile = cv);
  }

  // ------------------------------------------------------------
  // Paper UI
  // ------------------------------------------------------------
  const FILLS = { paper: C.white, note: C.note, blue: "#dcecf7", kraft: "#ead9b8", pink: "#fbd9de", green: "#d9efcf" };

  // A scrap of paper with a soft shadow. Draw it with its centre at the middle of the box.
  function panel(w, h, kind, seed) {
    return sk.sprite("panel|" + kind + "|" + w + "|" + h + "|" + (seed || 0), w + 14, h + 14, (c, r) => {
      c.fillStyle = "rgba(47,43,58,0.15)";
      c.fillRect(-w / 2 + 3, -h / 2 + 4, w, h);
      sk.rect(c, r, -w / 2, -h / 2, w, h, { fill: FILLS[kind] || kind, lw: 1.4 });
    });
  }

  function tape(w, seed) {
    return sk.sprite("tape|" + w + "|" + (seed || 0), w + 8, 26, (c, r) => {
      c.fillStyle = "rgba(240,224,170,0.78)";
      c.beginPath();
      c.moveTo(-w / 2, -8);
      c.lineTo(w / 2, -8 + (r() - 0.5) * 2);
      for (let y = -8; y <= 8; y += 4) c.lineTo(w / 2 + (y % 8 ? 2.5 : 0), y);
      c.lineTo(-w / 2, 8 + (r() - 0.5) * 2);
      for (let y = 8; y >= -8; y -= 4) c.lineTo(-w / 2 - (y % 8 ? 2.5 : 0), y);
      c.closePath(); c.fill();
      c.strokeStyle = "rgba(47,43,58,0.18)"; c.lineWidth = 1; c.stroke();
    });
  }

  const BTN = {
    plain: [C.white, "#fff6cf"], go: ["#ffd65e", "#ffe489"], red: ["#f6b3a6", "#fbc9bf"],
    green: ["#c7e9b6", "#daf3cd"], blue: ["#cfe4f5", "#e0effb"], on: [C.note, "#fff3a8"],
  };

  // state: 0 resting, 1 hover, 2 pressed/selected
  function button(label, w, h, state, style, size, sub) {
    const key = "btn|" + label + "|" + w + "|" + h + "|" + state + "|" + style + "|" + size + "|" + (sub || "");
    return sk.sprite(key, w + 14, h + 14, (c, r) => {
      const f = BTN[style] || BTN.plain;
      const dy = state === 2 ? 2 : 0;
      c.fillStyle = "rgba(47,43,58,0.2)";
      c.fillRect(-w / 2 + 3, -h / 2 + 4, w, h);
      sk.rrect(c, r, -w / 2, -h / 2 + dy, w, h, 7, { fill: f[state ? 1 : 0], lw: state ? 2.1 : 1.5 });
      const big = sub ? -h * 0.1 : 0;
      sk.text(c, label, 0, dy + big + 1, { size, align: "center", base: "middle", title: size >= 24 });
      if (sub) sk.text(c, sub, 0, dy + h * 0.28, { size: 13, align: "center", base: "middle", color: C.soft });
    });
  }

  return { C, PS, part, halo, addon, flame, doodle, ground, moonGround, STRIP_W, grain, wash, starfield, panel, tape, button, starPts };
})();
