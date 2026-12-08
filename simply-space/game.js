// Simply Space - a tiny rocket maker built with KAPLAY
// Build a rocket on a grid, launch it, see how high it goes.

kaplay({
  width: 960,
  height: 600,
  letterbox: true,
  stretch: true,
  background: [16, 22, 40],
  global: true,
});

document.addEventListener("contextmenu", (e) => e.preventDefault());

// ------------------------------------------------------------
// Tuning
// ------------------------------------------------------------
const S = 32;                 // part size in flight (px)
const COLS = 7, ROWS = 12;    // hangar grid
const PX_PER_M = 4;           // world pixels per meter
const G0 = 100;               // gravity at ground (px/s^2)
const PLANET_R = 8000;        // meters, gravity fades with altitude...
const G_MIN = 0.25;           // ...but never below this share, so nothing escapes forever
const ENGINE_THRUST = 1800;
const BURN_RATE = 25;         // fuel units per second per engine
const TANK_FUEL = 45;
const FUEL_MASS = 0.02;       // mass per fuel unit
const DRAG_K = 0.0006;
const AIR_SCALE = 4000;       // meters, air thins out with altitude

const PARTS = {
  capsule:   { name: "Capsule",   mass: 1.0, unlock: 0,    desc: "That's you! Only one. Don't break it." },
  tank:      { name: "Fuel Tank", mass: 0.3, unlock: 0,    desc: "Fuel for engines in the same stage." },
  engine:    { name: "Engine",    mass: 1.0, unlock: 0,    desc: "Thrust! Only fires with open space below." },
  fin:       { name: "Fin",       mass: 0.2, unlock: 0,    desc: "Keeps you pointed straight. Put them low." },
  nose:      { name: "Nose Cone", mass: 0.3, unlock: 1000, desc: "Top a column with one to cut air drag." },
  decoupler: { name: "Decoupler", mass: 0.3, unlock: 3000, desc: "SPACE drops everything below it." },
};
const ORDER = ["capsule", "tank", "engine", "fin", "nose", "decoupler"];

const MILESTONES = [
  { m: 1000,   name: "Clouds" },
  { m: 3000,   name: "High Sky" },
  { m: 8000,   name: "Edge of Space" },
  { m: 15000,  name: "Orbit" },
  { m: 25000,  name: "The Moon" },
];

const SKY = [
  [0,     [120, 190, 255]],
  [2000,  [90, 150, 235]],
  [5000,  [40, 70, 150]],
  [9000,  [12, 16, 45]],
  [18000, [3, 4, 14]],
];

const DARK = rgb(25, 28, 40);
const GOLD = rgb(255, 205, 90);
const SOFT = rgb(150, 165, 200);

// ------------------------------------------------------------
// Helpers
// ------------------------------------------------------------
const clampN = (v, a, b) => Math.max(a, Math.min(b, v));
const mix = (a, b, t) => a + (b - a) * t;
const wrapDeg = (a) => ((((a + 180) % 360) + 360) % 360) - 180;
const DEG = Math.PI / 180;
const camSet = (p) => (typeof setCamPos === "function" ? setCamPos(p) : camPos(p));
const camGet = () => (typeof getCamPos === "function" ? getCamPos() : camPos());
const zoomSet = (z) => (typeof setCamScale === "function" ? setCamScale(z) : camScale(z));

function rotVec(v, deg) {
  const c = Math.cos(deg * DEG), s = Math.sin(deg * DEG);
  return vec2(v.x * c - v.y * s, v.x * s + v.y * c);
}

function fmtAlt(m) {
  m = Math.max(0, m);
  if (m < 1000) return Math.round(m) + " m";
  if (m % 1000 === 0) return m / 1000 + " km";
  return (m / 1000).toFixed(m < 10000 ? 2 : 1) + " km";
}

function skyColor(alt) {
  for (let i = 0; i < SKY.length - 1; i++) {
    const [a0, c0] = SKY[i], [a1, c1] = SKY[i + 1];
    if (alt <= a1) {
      const t = clampN((alt - a0) / (a1 - a0), 0, 1);
      return rgb(mix(c0[0], c1[0], t), mix(c0[1], c1[1], t), mix(c0[2], c1[2], t));
    }
  }
  const c = SKY[SKY.length - 1][1];
  return rgb(c[0], c[1], c[2]);
}

// ------------------------------------------------------------
// Saving
// ------------------------------------------------------------
const store = {
  get(k, d) {
    try {
      const v = localStorage.getItem("simplyspace." + k);
      return v == null ? d : JSON.parse(v);
    } catch { return d; }
  },
  set(k, v) {
    try { localStorage.setItem("simplyspace." + k, JSON.stringify(v)); } catch {}
  },
};

function emptyGrid() {
  return Array.from({ length: ROWS }, () => Array(COLS).fill(null));
}

function starterDesign() {
  const g = emptyGrid();
  g[4][3] = "capsule";
  g[5][3] = "tank";
  g[6][3] = "tank";
  g[7][3] = "engine";
  g[7][2] = "fin";
  g[7][4] = "fin";
  return g;
}

function loadDesign() {
  const g = store.get("design", null);
  const valid = Array.isArray(g) && g.length === ROWS &&
    g.every((row) => Array.isArray(row) && row.length === COLS &&
      row.every((t) => t === null || PARTS[t]));
  return valid ? g : starterDesign();
}

let best = store.get("best", 0);
let design = loadDesign();

const isUnlocked = (type) => best >= PARTS[type].unlock;

// ------------------------------------------------------------
// Rocket logic (shared by hangar and flight)
// ------------------------------------------------------------
const key = (c, r) => c + "," + r;
const DIRS = [[1, 0], [-1, 0], [0, 1], [0, -1]];

function cellsFromGrid(grid) {
  const out = [];
  for (let r = 0; r < ROWS; r++)
    for (let c = 0; c < COLS; c++)
      if (grid[r][c]) out.push({ c, r, type: grid[r][c] });
  return out;
}

function indexCells(cells) {
  const m = new Map();
  cells.forEach((p) => m.set(key(p.c, p.r), p));
  return m;
}

function floodFrom(start, map, pass = () => true) {
  const seen = new Set([start]);
  const q = [start];
  while (q.length) {
    const p = q.pop();
    for (const [dc, dr] of DIRS) {
      const n = map.get(key(p.c + dc, p.r + dr));
      if (n && !seen.has(n) && pass(n)) { seen.add(n); q.push(n); }
    }
  }
  return seen;
}

// Stages: groups of parts separated by decouplers. Engines only drink from their own stage.
function assignSegments(cells) {
  const map = indexCells(cells);
  cells.forEach((p) => (p.seg = -1));
  let id = 0;
  for (const p of cells) {
    if (p.type === "decoupler" || p.seg !== -1) continue;
    floodFrom(p, map, (n) => n.type !== "decoupler").forEach((n) => (n.seg = id));
    id++;
  }
  return id;
}

const partMass = (p) => PARTS[p.type].mass + (p.fuel || 0) * FUEL_MASS;

function centerOfMass(cells) {
  let m = 0, c = 0, r = 0;
  for (const p of cells) {
    const pm = partMass(p);
    m += pm; c += p.c * pm; r += p.r * pm;
  }
  return { m, c: c / m, r: r / m };
}

const canFire = (p, map) => p.type === "engine" && !map.has(key(p.c, p.r + 1));

function finDir(p, map) {
  if (map.has(key(p.c + 1, p.r))) return "L";
  if (map.has(key(p.c - 1, p.r))) return "R";
  return "C";
}

// Air drag: the top part of each column meets the air head-on.
// Fins stick out sideways, so they only add a little drag of their own.
const FIN_DRAG = 0.05;
function dragCoeff(cells) {
  const top = new Map();
  let cd = 0;
  for (const p of cells) {
    if (p.type === "fin") { cd += FIN_DRAG; continue; }
    if (!top.has(p.c) || p.r < top.get(p.c).r) top.set(p.c, p);
  }
  top.forEach((p) => (cd += p.type === "nose" ? 0.15 : 0.6));
  return cd;
}

function gravityAt(alt) {
  return G0 * Math.max(G_MIN, (PLANET_R / (PLANET_R + alt)) ** 2);
}

// Positive = wants to point where it's flying. Fins low down help most.
function stability(cells, com) {
  let s = -0.2;
  for (const p of cells) {
    if (p.type === "fin") s += (p.r - com.r) * 1.2 + 0.3;
    if (p.type === "nose") s += 0.25;
  }
  return s;
}

function analyze(grid) {
  const all = cellsFromGrid(grid);
  const cap = all.find((p) => p.type === "capsule");
  const res = {
    all, att: [], loose: [], warnings: [], ok: false,
    mass: 0, thrust: 0, twr: 0, fuel: 0, burn: 0, stages: 0, fins: 0,
  };
  if (!cap) {
    res.loose = all;
    res.warnings.push(["bad", "Add a capsule. That's you!"]);
    return res;
  }
  const attSet = floodFrom(cap, indexCells(all));
  res.att = all.filter((p) => attSet.has(p));
  res.loose = all.filter((p) => !attSet.has(p));
  res.att.forEach((p) => (p.fuel = p.type === "tank" ? TANK_FUEL : 0));

  const map = indexCells(res.att);
  const nseg = assignSegments(res.att);
  const com = centerOfMass(res.att);
  const segFuel = Array(nseg).fill(0);
  res.att.forEach((p) => { if (p.type === "tank") segFuel[p.seg] += TANK_FUEL; });

  const engines = res.att.filter((p) => p.type === "engine");
  const firing = engines.filter((p) => canFire(p, map));
  const fueled = firing.filter((p) => segFuel[p.seg] > 0);

  res.mass = com.m;
  res.thrust = fueled.length * ENGINE_THRUST;
  res.twr = res.thrust / (com.m * G0);
  res.fuel = segFuel.reduce((a, b) => a + b, 0);
  res.stages = new Set(res.att.filter((p) => p.type === "decoupler").map((p) => p.r)).size;
  res.fins = res.att.filter((p) => p.type === "fin").length;
  const segEngines = {};
  fueled.forEach((e) => (segEngines[e.seg] = (segEngines[e.seg] || 0) + 1));
  res.burn = Math.max(0, ...Object.keys(segEngines).map((s) => segFuel[s] / (segEngines[s] * BURN_RATE)));
  res.ok = firing.length > 0;

  const W = res.warnings;
  if (!engines.length) W.push(["bad", "Add an engine!"]);
  else if (!firing.length) W.push(["bad", "No engine can fire. Engines need open space below them."]);
  else if (!fueled.length) W.push(["bad", "Your bottom engines have no fuel tank in their stage."]);
  else if (res.twr < 1) W.push(["bad", "Too heavy to lift off. Add engines or drop some weight."]);
  else if (res.twr < 1.3) W.push(["warn", "Barely lifts off. It'll be slow."]);
  if (res.loose.length) W.push(["warn", res.loose.length + " loose part(s) won't fly (shown red). Parts must touch the rocket."]);
  if (fueled.length) {
    const tx = fueled.reduce((s, e) => s + e.c, 0) / fueled.length;
    if (Math.abs(tx - com.c) > 0.3) W.push(["warn", "Lopsided thrust. It'll spin!"]);
  }
  if (!res.fins) W.push(["warn", "No fins. Expect wobbling!"]);
  else if (res.stages) {
    const capSeg = res.att.find((p) => p.type === "capsule").seg;
    if (!res.att.some((p) => p.type === "fin" && p.seg === capSeg))
      W.push(["warn", "Your top stage has no fins. It may tumble after staging."]);
  }
  if (firing.length < engines.length) W.push(["info", "Engines with parts under them wait for staging."]);
  return res;
}

// ------------------------------------------------------------
// Part art (shapes added as children of `parent`, centered on it)
// ------------------------------------------------------------
function partVisual(parent, type, o = {}) {
  const put = (comps) => parent.add(comps);
  let extra = null;
  switch (type) {
    case "capsule":
      put([rect(26, 30, { radius: 7 }), anchor("center"), color(235, 238, 245), outline(2, DARK)]);
      put([circle(6), pos(0, -3), color(90, 180, 255), outline(2, DARK)]);
      put([rect(26, 4), anchor("center"), pos(0, 10), color(225, 70, 70)]);
      break;
    case "tank":
      put([rect(30, 32), anchor("center"), color(205, 210, 222), outline(2, DARK)]);
      put([rect(30, 4), anchor("center"), pos(0, -9), color(240, 140, 50)]);
      put([rect(30, 4), anchor("center"), pos(0, 9), color(240, 140, 50)]);
      if (o.gauge) {
        put([rect(6, 26), anchor("center"), pos(0, 0), color(40, 44, 60)]);
        extra = put([rect(4, 24), anchor("bot"), pos(0, 12), color(110, 240, 140)]);
      }
      break;
    case "engine":
      if (o.flame) {
        extra = put([polygon([vec2(-11, 0), vec2(11, 0), vec2(0, 34)]), pos(0, 15), color(255, 140, 40), scale(1)]);
        extra.add([polygon([vec2(-6, 0), vec2(6, 0), vec2(0, 20)]), color(255, 240, 150)]);
        extra.hidden = true;
      }
      put([rect(18, 8), anchor("center"), pos(0, -12), color(130, 135, 150), outline(2, DARK)]);
      put([polygon([vec2(-7, -8), vec2(7, -8), vec2(14, 16), vec2(-14, 16)]), color(70, 74, 90), outline(2, DARK)]);
      break;
    case "fin": {
      const d = o.fin || "C";
      const pts = d === "R" ? [vec2(-16, -14), vec2(-16, 16), vec2(14, 16)]
        : d === "L" ? [vec2(16, -14), vec2(16, 16), vec2(-14, 16)]
        : [vec2(-4, -14), vec2(4, -14), vec2(4, 16), vec2(-4, 16)];
      put([polygon(pts), color(225, 70, 70), outline(2, DARK)]);
      break;
    }
    case "nose":
      put([polygon([vec2(0, -16), vec2(15, 16), vec2(-15, 16)]), color(225, 70, 70), outline(2, DARK)]);
      break;
    case "decoupler":
      put([rect(30, 12), anchor("center"), color(250, 205, 50), outline(2, DARK)]);
      for (const x of [-8, 0, 8]) put([rect(3, 12), anchor("center"), pos(x, 0), color(40, 40, 50)]);
      break;
  }
  if (o.loose) put([rect(32, 32), anchor("center"), color(255, 40, 40), opacity(0.45)]);
  return extra;
}

function button(label, x, y, w, h, onPress, size = 18) {
  const b = add([rect(w, h, { radius: 8 }), pos(x, y), color(40, 52, 90), outline(2, rgb(70, 86, 140)), area(), z(20)]);
  b.label = b.add([text(label, { size }), anchor("center"), pos(w / 2, h / 2), color(240, 244, 255)]);
  b.enabled = true;
  b.onClick(() => { if (b.enabled) onPress(); });
  b.onUpdate(() => {
    const hov = b.enabled && b.isHovering();
    b.opacity = b.enabled ? 1 : 0.4;
    b.label.opacity = b.enabled ? 1 : 0.4;
    b.color = hov ? rgb(60, 76, 130) : rgb(40, 52, 90);
  });
  return b;
}

// ------------------------------------------------------------
// HANGAR
// ------------------------------------------------------------
scene("build", () => {
  camSet(vec2(width() / 2, height() / 2));
  zoomSet(1);
  setBackground(rgb(16, 22, 40));

  const CELL = 40, GX = 330, GY = 64;
  let selected = store.get("selected", "tank");
  if (selected !== "erase" && !(PARTS[selected] && isUnlocked(selected))) selected = "tank";
  let info = analyze(design);

  add([text("SIMPLY SPACE", { size: 30 }), pos(20, 14), color(GOLD)]);
  add([text("HANGAR - build a rocket, then launch it", { size: 13 }), pos(22, 48), color(SOFT)]);

  // --- part tray
  const select = (t) => { selected = t; store.set("selected", t); };
  ORDER.forEach((type, i) => {
    const y = 74 + i * 64;
    const unlocked = isUnlocked(type);
    const btn = add([rect(280, 58, { radius: 8 }), pos(20, y), color(28, 36, 64), outline(2, rgb(50, 62, 100)), area(), z(5)]);
    const icon = add([pos(52, y + 29), z(6)]);
    partVisual(icon, type, { fin: "R" });
    add([text((i + 1) + "  " + PARTS[type].name, { size: 16 }), pos(84, y + 8), color(240, 244, 255), z(6)]);
    add([text(unlocked ? PARTS[type].desc : "Locked. Reach " + fmtAlt(PARTS[type].unlock) + " to unlock.",
      { size: 11, width: 205 }), pos(84, y + 29), color(unlocked ? SOFT : rgb(255, 150, 120)), z(6)]);
    if (!unlocked) add([rect(280, 58, { radius: 8 }), pos(20, y), color(10, 12, 24), opacity(0.55), z(7)]);
    btn.onClick(() => { if (unlocked) select(type); });
    btn.onUpdate(() => {
      const on = selected === type;
      btn.outline.color = on ? GOLD : rgb(50, 62, 100);
      btn.outline.width = on ? 3 : 2;
      btn.color = btn.isHovering() && unlocked ? rgb(36, 46, 80) : rgb(28, 36, 64);
    });
  });
  const eraser = add([rect(280, 36, { radius: 8 }), pos(20, 74 + 6 * 64), color(28, 36, 64), outline(2, rgb(50, 62, 100)), area(), z(5)]);
  eraser.add([text("0  Eraser  (or right-click)", { size: 14 }), pos(64, 10), color(240, 244, 255)]);
  eraser.onClick(() => select("erase"));
  eraser.onUpdate(() => {
    eraser.outline.color = selected === "erase" ? GOLD : rgb(50, 62, 100);
    eraser.outline.width = selected === "erase" ? 3 : 2;
  });
  add([text("Pick a part, then click the grid. Hold the mouse to paint. Everything must connect to the capsule.",
    { size: 11, width: 280 }), pos(22, 74 + 6 * 64 + 48), color(SOFT)]);

  ["1", "2", "3", "4", "5", "6"].forEach((k, i) => onKeyPress(k, () => { if (isUnlocked(ORDER[i])) select(ORDER[i]); }));
  onKeyPress("0", () => select("erase"));

  // --- grid
  add([pos(GX, GY), z(0), {
    draw() {
      for (let r = 0; r < ROWS; r++)
        for (let c = 0; c < COLS; c++)
          drawRect({ pos: vec2(c * CELL + 1, r * CELL + 1), width: CELL - 2, height: CELL - 2, color: rgb(28, 38, 66) });
      drawRect({ pos: vec2(-24, ROWS * CELL + 4), width: COLS * CELL + 48, height: 10, color: rgb(95, 100, 118) });
      drawRect({ pos: vec2(-24, ROWS * CELL + 14), width: COLS * CELL + 48, height: 4, color: rgb(60, 64, 80) });
    },
  }]);

  let hover = null;
  add([pos(GX, GY), z(4), {
    draw() {
      if (!hover) return;
      drawRect({
        pos: vec2(hover.c * CELL + 1, hover.r * CELL + 1), width: CELL - 2, height: CELL - 2,
        fill: false, outline: { width: 2, color: selected === "erase" ? rgb(255, 90, 90) : GOLD },
      });
    },
  }]);

  function renderParts() {
    destroyAll("gp");
    const map = indexCells(info.all);
    const looseSet = new Set(info.loose);
    for (const p of info.all) {
      const holder = add([pos(GX + p.c * CELL + CELL / 2, GY + p.r * CELL + CELL / 2), scale(CELL / S), z(2), "gp"]);
      partVisual(holder, p.type, { fin: finDir(p, map), loose: looseSet.has(p) });
    }
  }

  // --- stats panel
  const PX = 650;
  add([rect(290, 380, { radius: 10 }), pos(PX, 64), color(24, 32, 58), z(0)]);
  add([text("BEST  " + fmtAlt(best), { size: 20 }), pos(PX + 14, 76), color(GOLD), z(1)]);
  const next = MILESTONES.find((m) => m.m > best);
  add([text(next ? "Next goal: " + next.name + " at " + fmtAlt(next.m) : "You reached the Moon!", { size: 12 }),
    pos(PX + 14, 102), color(SOFT), z(1)]);

  function renderStats() {
    destroyAll("stat");
    const twrCol = info.twr >= 1.3 ? rgb(120, 230, 140) : info.twr >= 1 ? rgb(255, 210, 90) : rgb(255, 110, 100);
    const lines = [
      ["Mass", info.mass.toFixed(1) + " t", null],
      ["Thrust", (info.thrust / 100).toFixed(0) + " kN", null],
      ["Thrust / weight", info.twr.toFixed(2), twrCol],
      ["Fuel", String(info.fuel), null],
      ["First burn", info.burn.toFixed(1) + " s", null],
      ["Stages", String(info.stages + 1), null],
      ["Fins", String(info.fins), null],
    ];
    lines.forEach(([k, v, col], i) => {
      add([text(k, { size: 14 }), pos(PX + 14, 132 + i * 21), color(SOFT), z(1), "stat"]);
      add([text(v, { size: 14 }), pos(PX + 276, 132 + i * 21), anchor("topright"), color(col || rgb(240, 244, 255)), z(1), "stat"]);
    });
    let y = 290;
    const WCOL = { bad: rgb(255, 110, 100), warn: rgb(255, 210, 90), info: rgb(130, 190, 255) };
    for (const [kind, msg] of info.warnings.slice(0, 5)) {
      const t = add([text("- " + msg, { size: 12, width: 262 }), pos(PX + 14, y), color(WCOL[kind]), z(1), "stat"]);
      y += t.height + 6;
    }
    if (!info.warnings.length) add([text("Looks good. Light it up!", { size: 12 }), pos(PX + 14, y), color(120, 230, 140), z(1), "stat"]);
    launchBtn.enabled = info.ok;
  }

  button("Clear", PX, 456, 140, 34, () => { design = emptyGrid(); changed(); }, 15);
  button("Starter rocket", PX + 150, 456, 140, 34, () => { design = starterDesign(); changed(); }, 15);
  const launchBtn = button("LAUNCH!", PX, 500, 290, 70, () => go("flight"), 28);
  onKeyPress("enter", () => { if (info.ok) go("flight"); });

  function changed() {
    store.set("design", design);
    info = analyze(design);
    renderParts();
    renderStats();
  }

  function setCell(c, r, t) {
    if (design[r][c] === t) return;
    if (t === "capsule")
      for (const row of design) for (let i = 0; i < COLS; i++) if (row[i] === "capsule") row[i] = null;
    design[r][c] = t;
    changed();
  }

  onUpdate(() => {
    const mp = mousePos();
    const c = Math.floor((mp.x - GX) / CELL), r = Math.floor((mp.y - GY) / CELL);
    hover = c >= 0 && c < COLS && r >= 0 && r < ROWS ? { c, r } : null;
    if (!hover) return;
    if (isMouseDown("left")) setCell(c, r, selected === "erase" ? null : selected);
    else if (isMouseDown("right")) setCell(c, r, null);
  });

  changed();
});

// ------------------------------------------------------------
// FLIGHT
// ------------------------------------------------------------
scene("flight", () => {
  zoomSet(1);
  const plan = analyze(design);
  let parts = plan.att.map((p) => ({ c: p.c, r: p.r, type: p.type, fuel: p.type === "tank" ? TANK_FUEL : 0 }));
  const fullMap = indexCells(parts);
  parts.forEach((p) => { if (p.type === "fin") p.fin = finDir(p, fullMap); });
  const startFuel = parts.reduce((s, p) => s + p.fuel, 0);

  // --- world: ground, pad, clouds, milestone lines, moon
  add([z(-20), {
    draw() {
      const cx = camGet().x;
      drawRect({ pos: vec2(cx - 900, 0), width: 1800, height: 1200, color: rgb(70, 150, 80) });
      drawRect({ pos: vec2(cx - 900, 0), width: 1800, height: 8, color: rgb(90, 180, 95) });
    },
  }]);
  add([rect(260, 12), pos(-130, -2), color(95, 100, 118), z(-15)]);
  add([rect(12, 260), pos(-118, -258), color(150, 70, 60), outline(2, DARK), z(-16)]);
  for (let i = 0; i < 6; i++) add([rect(40, 4), pos(-118, -240 + i * 40), color(150, 70, 60), z(-16)]);

  for (let i = 0; i < 40; i++) {
    const cl = add([pos(rand(-2500, 2500), -rand(650, 1400) * PX_PER_M), z(-12), opacity(0.85)]);
    const n = randi(3, 6);
    for (let j = 0; j < n; j++)
      cl.add([circle(rand(30, 60)), pos(j * 45 - n * 22, rand(-12, 12)), color(255, 255, 255), opacity(0.85)]);
  }

  const moonY = -MILESTONES[4].m * PX_PER_M - 900;
  const moon = add([circle(700), pos(0, moonY), color(205, 205, 215), z(-14)]);
  [[-200, 150, 90], [250, -100, 120], [80, 380, 60], [-350, -280, 70]].forEach(([x, y, r]) =>
    moon.add([circle(r), pos(x, y), color(170, 170, 185)]));

  // --- the rocket
  const rocket = add([pos(0, 0), rotate(0), z(10)]);
  for (const p of parts) {
    p.obj = rocket.add([pos(0, 0)]);
    const extra = partVisual(p.obj, p.type, { fin: p.fin, flame: true, gauge: true });
    if (p.type === "engine") p.flame = extra;
    if (p.type === "tank") p.gaugeBar = extra;
  }

  let com = null, inertia = 1, map, nseg, cd, stab, finCount;
  function refresh() {
    map = indexCells(parts);
    nseg = assignSegments(parts);
    cd = dragCoeff(parts);
    finCount = parts.filter((p) => p.type === "fin").length;
  }
  function relayout() {
    const nc = centerOfMass(parts);
    if (com) rocket.pos = rocket.pos.add(rotVec(vec2((nc.c - com.c) * S, (nc.r - com.r) * S), rocket.angle));
    com = nc;
    parts.forEach((p) => (p.obj.pos = vec2((p.c - com.c) * S, (p.r - com.r) * S)));
    inertia = parts.reduce((s, p) => s + partMass(p) * ((p.c - com.c) ** 2 + (p.r - com.r) ** 2 + 0.2), 0);
    stab = stability(parts, com);
  }
  refresh();
  relayout();
  const maxR = Math.max(...parts.map((p) => p.r));
  rocket.pos = vec2(0, -((maxR - com.r) * S + S / 2));

  const capsule = parts.find((p) => p.type === "capsule");
  const worldOf = (p, off = vec2(0, 0)) => rocket.pos.add(rotVec(p.obj.pos.add(off), rocket.angle));
  const cap0 = worldOf(capsule).y;
  const altitude = () => Math.max(0, (cap0 - worldOf(capsule).y) / PX_PER_M);

  let state = "pad";       // pad -> flying -> dead/done
  let enginesOn = true;
  let vel = vec2(0, 0);
  let angVel = 0;
  let maxAlt = 0;
  let hasLifted = false;
  let fallTimer = 0, padTimer = 0;
  let noise = 0, noiseTarget = 0, noiseT = 0;
  let lastAlt = 0, lastSpeed = 0, lastFuel = 1, warp = 1, won = false;
  const MOON = MILESTONES[MILESTONES.length - 1];
  const reached = new Set();

  // --- effects
  function puff(p, v, col, size, life, zz = 4) {
    const o = add([rect(size, size), pos(p), anchor("center"), color(col), opacity(1), rotate(rand(0, 360)), z(zz),
      lifespan(life, { fade: life * 0.8 }), { v }]);
    o.onUpdate(() => {
      o.pos = o.pos.add(o.v.scale(dt()));
      o.v = o.v.scale(Math.max(0, 1 - 1.5 * dt()));
    });
  }

  function spawnDebris(p, wp, ang, v, av) {
    const d = add([pos(wp), rotate(ang), z(9), { v, av, t: 0 }]);
    partVisual(d, p.type, { fin: p.fin });
    d.onUpdate(() => {
      const t = dt();
      d.v = d.v.add(0, G0 * t);
      d.pos = d.pos.add(d.v.scale(t));
      d.angle += d.av * t;
      d.t += t;
      if (d.pos.y > -12 && d.v.y > 0) {
        d.pos.y = -12;
        d.v = vec2(d.v.x * 0.5, -d.v.y * 0.25);
        d.av *= 0.5;
      }
      if (d.t > 10) destroy(d);
    });
  }

  // --- HUD
  const flashText = add([text("", { size: 30, align: "center", width: 700 }), pos(480, 150), anchor("center"), fixed(), z(100), opacity(0), color(255, 255, 255)]);
  let flashT = 0;
  function flash(msg, col = rgb(255, 255, 255)) {
    flashText.text = msg;
    flashText.color = col;
    flashT = 2;
  }

  const stars = Array.from({ length: 140 }, () => ({ x: rand(0, 960), y: rand(0, 600), s: rand(1, 3) }));
  add([fixed(), z(-100), {
    draw() {
      const a = clampN((lastAlt - 4000) / 6000, 0, 1);
      if (a <= 0) return;
      const cp = camGet();
      for (const s of stars) {
        const x = (((s.x - cp.x * 0.02) % 960) + 960) % 960;
        const y = (((s.y - cp.y * 0.02) % 600) + 600) % 600;
        drawRect({ pos: vec2(x, y), width: s.s, height: s.s, color: rgb(255, 255, 255), opacity: a });
      }
    },
  }]);

  // milestone lines in the world
  add([z(-11), {
    draw() {
      const cp = camGet();
      const lines = MILESTONES.map((m) => [m.m, m.name + "  " + fmtAlt(m.m), rgb(255, 255, 255)]);
      if (best > 0) lines.push([best, "Your best  " + fmtAlt(best), GOLD]);
      for (const [m, label, col] of lines) {
        const y = cap0 - m * PX_PER_M;
        if (Math.abs(y - cp.y) > 500) continue;
        drawLine({ p1: vec2(cp.x - 600, y), p2: vec2(cp.x + 600, y), width: 2, color: col, opacity: 0.35 });
        drawText({ text: label, pos: vec2(cp.x - 460, y - 24), size: 16, color: col, opacity: 0.7 });
      }
    },
  }]);

  const hud = add([text("", { size: 16, lineSpacing: 6 }), pos(24, 22), fixed(), z(100), color(240, 244, 255)]);
  add([fixed(), z(99), {
    draw() {
      drawRect({ pos: vec2(12, 12), width: 230, height: 150, radius: 8, color: rgb(10, 14, 30), opacity: 0.55 });
      drawRect({ pos: vec2(24, 138), width: 206, height: 12, radius: 4, color: rgb(40, 44, 60) });
      const f = clampN(lastFuel, 0, 1);
      drawRect({ pos: vec2(24, 138), width: 206 * f, height: 12, radius: 4, color: f > 0.25 ? rgb(110, 240, 140) : rgb(255, 120, 90) });
      // altitude meter
      const top = 80, bot = 540, x = 930;
      drawLine({ p1: vec2(x, top), p2: vec2(x, bot), width: 4, color: rgb(255, 255, 255), opacity: 0.3 });
      const yOf = (m) => bot - (bot - top) * Math.sqrt(clampN(m / MILESTONES[4].m, 0, 1));
      for (const m of MILESTONES) {
        const y = yOf(m.m);
        drawLine({ p1: vec2(x - 8, y), p2: vec2(x + 8, y), width: 2, color: rgb(255, 255, 255), opacity: 0.6 });
        drawText({ text: m.name, pos: vec2(x - 14, y), size: 11, anchor: "right", color: rgb(255, 255, 255), opacity: 0.7 });
      }
      if (best > 0) drawLine({ p1: vec2(x - 10, yOf(best)), p2: vec2(x + 10, yOf(best)), width: 3, color: GOLD });
      drawCircle({ pos: vec2(x, yOf(lastAlt)), radius: 7, color: rgb(255, 120, 80), outline: { width: 2, color: DARK } });
    },
  }]);
  add([text("A/D or LEFT/RIGHT steer    SPACE ignite / stage    X engines on/off    ESC end flight", { size: 13 }),
    pos(480, 584), anchor("center"), fixed(), z(100), color(255, 255, 255), opacity(0.75)]);
  const padHint = add([text("Press SPACE to ignite", { size: 32 }), pos(480, 220), anchor("center"), fixed(), z(100), color(GOLD)]);

  // --- controls
  function usableFuelLeft() {
    const segFuel = Array(nseg).fill(0);
    parts.forEach((p) => { if (p.type === "tank") segFuel[p.seg] += p.fuel; });
    const total = segFuel.reduce((a, b) => a + b, 0);
    if (total < 0.01) return false;
    if (parts.some((p) => canFire(p, map) && segFuel[p.seg] > 0.01)) return true;
    return parts.some((p) => p.type === "decoupler");
  }

  function stage() {
    const decs = parts.filter((p) => p.type === "decoupler");
    if (!decs.length) { flash("No stages left", rgb(200, 210, 230)); return; }
    const row = Math.max(...decs.map((p) => p.r));
    const removed = decs.filter((p) => p.r === row);
    const rest = parts.filter((p) => !removed.includes(p));
    const keep = floodFrom(capsule, indexCells(rest));
    const th = rocket.angle * DEG;
    const back = vec2(-Math.sin(th), Math.cos(th));
    for (const p of parts) {
      if (keep.has(p)) continue;
      const wp = worldOf(p);
      const push = removed.includes(p) ? 40 : 90;
      spawnDebris(p, wp, rocket.angle, vel.add(back.scale(push)).add(rand(-25, 25), 0), angVel + rand(-60, 60));
      if (removed.includes(p)) for (let i = 0; i < 8; i++) puff(wp, vec2(rand(-120, 120), rand(-120, 120)).add(vel), rgb(240, 240, 240), rand(6, 12), 0.6);
      p.obj.destroy();
    }
    parts = parts.filter((p) => keep.has(p));
    refresh();
    relayout();
    flash("Stage separated!", rgb(255, 230, 140));
  }

  onKeyPress("space", () => {
    if (state === "pad") {
      state = "flying";
      padHint.destroy();
      const m = parts.reduce((s, p) => s + partMass(p), 0);
      const thrust = parts.filter((p) => canFire(p, map)).length * ENGINE_THRUST;
      if (thrust / (m * G0) < 1) flash("Too heavy to lift off!", rgb(255, 120, 100));
      else flash("Liftoff!", GOLD);
    } else if (state === "flying") stage();
  });
  onKeyPress("x", () => {
    if (state !== "flying") return;
    enginesOn = !enginesOn;
    flash(enginesOn ? "Engines on" : "Engines off", rgb(200, 210, 230));
  });
  onKeyPress("escape", () => {
    if (state === "pad") go("build");
    else if (state === "flying" && !won) finish("Flight ended", "You called it early.", true);
  });

  function explode(reason, detail) {
    if (state !== "flying") return;
    state = "dead";
    shake(18);
    for (const p of parts) {
      spawnDebris(p, worldOf(p), rocket.angle,
        vel.scale(0.3).add(rand(-260, 260), rand(-320, 60)), rand(-500, 500));
    }
    const at = rocket.pos.clone();
    for (let i = 0; i < 50; i++) {
      const cols = [rgb(255, 200, 60), rgb(255, 120, 40), rgb(110, 110, 120)];
      puff(at.add(rand(-30, 30), rand(-30, 30)), vec2(rand(-1, 1), rand(-1, 1)).unit().scale(rand(60, 420)),
        choose(cols), rand(6, 16), rand(0.5, 1.2), 12);
    }
    rocket.destroy();
    wait(2.4, () => finish(reason, detail, false));
  }

  function finish(title, detail, good) {
    if (state === "done") return;
    state = "done";
    const oldBest = best;
    const newBest = maxAlt > best;
    if (newBest) { best = maxAlt; store.set("best", best); }
    const unlocked = ORDER.filter((t) => PARTS[t].unlock > oldBest && PARTS[t].unlock <= best).map((t) => PARTS[t].name);
    const ms = [...MILESTONES].reverse().find((m) => maxAlt >= m.m);
    go("results", { title, detail, good, alt: maxAlt, newBest, unlocked, milestone: ms ? ms.name : null });
  }

  // --- the simulation
  onUpdate(() => {
    flashT -= dt();
    flashText.opacity = clampN(flashT, 0, 1);
    if (padHint.exists()) padHint.opacity = 0.6 + 0.4 * Math.sin(time() * 5);

    if (state === "dead" || state === "done") return;
    let d = Math.min(dt(), 1 / 30);
    if (warp > 1) d *= warp;

    // which engines fire, and fuel use
    const segFuel = Array(nseg).fill(0);
    parts.forEach((p) => { if (p.type === "tank") segFuel[p.seg] += p.fuel; });
    const active = state === "flying" && enginesOn
      ? parts.filter((p) => canFire(p, map) && segFuel[p.seg] > 0.01) : [];
    const burnBySeg = {};
    active.forEach((e) => (burnBySeg[e.seg] = (burnBySeg[e.seg] || 0) + BURN_RATE * d));
    for (const seg in burnBySeg) {
      const tot = segFuel[seg];
      const take = Math.min(tot, burnBySeg[seg]);
      parts.forEach((p) => { if (p.type === "tank" && p.seg == seg) p.fuel = Math.max(0, p.fuel - take * p.fuel / tot); });
    }
    for (const p of parts) {
      if (p.flame) {
        const on = active.includes(p);
        p.flame.hidden = !on;
        if (on) p.flame.scale = vec2(rand(0.85, 1.1), rand(0.8, 1.35));
      }
      if (p.gaugeBar) p.gaugeBar.height = 24 * p.fuel / TANK_FUEL;
    }
    lastFuel = startFuel ? parts.reduce((s, p) => s + p.fuel, 0) / startFuel : 0;

    // forces
    const m = parts.reduce((s, p) => s + partMass(p), 0);
    const alt = altitude();
    const rho = Math.exp(-alt / AIR_SCALE);
    const g = gravityAt(alt);
    const th = rocket.angle * DEG;
    const dir = vec2(Math.sin(th), -Math.cos(th));
    const speed = vel.len();
    let acc = dir.scale(active.length * ENGINE_THRUST / m).add(0, g);
    if (speed > 0.1) acc = acc.sub(vel.unit().scale(cd * rho * speed * speed * DRAG_K / m));
    vel = vel.add(acc.scale(d));

    // turning
    let stress = 0;
    if (hasLifted) {
      let aa = 0;
      for (const e of active) aa += -(e.c - com.c) * ENGINE_THRUST;
      aa = (aa / inertia) * 0.6;
      const steer = (isKeyDown("right") || isKeyDown("d") ? 1 : 0) - (isKeyDown("left") || isKeyDown("a") ? 1 : 0);
      aa += (steer * (140 + 30 * finCount)) / Math.max(1, Math.sqrt(m / 6));
      if (speed > 30) {
        const phi = Math.atan2(vel.x, -vel.y) / DEG;
        const aoa = wrapDeg(phi - rocket.angle);
        const q = (speed * speed * rho) / 1e5;
        aa += stab * Math.sin(aoa * DEG) * q * 40;
        noiseT -= d;
        if (noiseT <= 0) { noiseTarget = rand(-1, 1); noiseT = rand(0.2, 0.6); }
        noise = mix(noise, noiseTarget, Math.min(1, d * 3));
        aa += noise * q * (finCount ? 4 : 10);
        stress = Math.abs(Math.sin(aoa * DEG)) * q;
      }
      angVel += aa * d;
      angVel *= Math.exp(-(1.2 + finCount * 0.5) * d);
      rocket.angle += angVel * d;
    }

    rocket.pos = rocket.pos.add(vel.scale(d));

    // ground
    let lowest = -Infinity;
    for (const p of parts) lowest = Math.max(lowest, worldOf(p).y + 15);
    if (lowest > 0) {
      if (!hasLifted) {
        rocket.pos.y -= lowest;
        vel = vec2(0, Math.min(vel.y, 0));
      } else if (speed < 70 && Math.abs(wrapDeg(rocket.angle)) < 25) {
        rocket.pos.y -= lowest;
        return finish("Touchdown!", "A soft landing. The crew is thrilled.", true);
      } else {
        return explode("Boom!", "Met the ground a little too fast.");
      }
    }

    const nowAlt = altitude();
    if (nowAlt > 3) hasLifted = true;
    maxAlt = Math.max(maxAlt, nowAlt);
    lastAlt = nowAlt;
    lastSpeed = speed;
    // speed up the long, quiet coast to the top
    warp = hasLifted && active.length === 0 && nowAlt > 1500 && vel.y < 0 ? Math.min(4, warp + d) : 1;
    for (const ms of MILESTONES) {
      if (ms !== MOON && maxAlt >= ms.m && !reached.has(ms.m)) {
        reached.add(ms.m);
        flash("Reached " + ms.name + "!", GOLD);
      }
    }

    // the Moon ends the flight with a win
    if (!won && maxAlt >= MOON.m) {
      won = true;
      flash("You made it to the Moon!", GOLD);
      wait(2.5, () => finish("To the Moon!", "You flew all the way to the Moon. Can you get there with a smaller rocket?", true));
    }
    if (!won) {
      // ways to break
      if (hasLifted && Math.abs(angVel) > 720) return explode("Spun apart!", "It spun so fast it came to pieces. Try fins, or even out your engines.");
      if (hasLifted && speed > 200 && stress > 5) return explode("Torn apart!", "Flying sideways through thick air rips rockets in half. Add fins, and steer gently.");

      // ways the flight ends quietly
      const fuelLeft = usableFuelLeft();
      if (state === "flying" && !hasLifted && !fuelLeft) {
        padTimer += d;
        if (padTimer > 1.5) return finish("Never left the pad", "Not enough thrust for all that weight. Add engines or remove tanks.", false);
      }
      if (hasLifted && !fuelLeft && vel.y > 0) {
        fallTimer += d;
        if (fallTimer > 2.5) return finish("Out of fuel", "The engines are dry and you're coming back down.", true);
      } else fallTimer = 0;
    }

    // exhaust and smoke
    for (const e of active) {
      const wp = worldOf(e, vec2(0, 22));
      puff(wp, vel.scale(0.5).sub(dir.scale(rand(220, 340))).add(rand(-40, 40), 0),
        choose([rgb(255, 200, 70), rgb(255, 140, 40), rgb(255, 240, 160)]), rand(4, 8), rand(0.25, 0.5));
      if (nowAlt < 40 && chance(0.5))
        puff(vec2(wp.x + rand(-20, 20), -6), vec2(rand(-260, 260), rand(-40, -5)), rgb(200, 200, 205), rand(10, 20), rand(0.8, 1.6), 11);
    }

    // HUD and camera
    const stagesLeft = new Set(parts.filter((p) => p.type === "decoupler").map((p) => p.r)).size;
    hud.text =
      "ALTITUDE  " + fmtAlt(nowAlt) + "\n" +
      "SPEED     " + Math.round(speed / PX_PER_M) + " m/s\n" +
      "ENGINES   " + (enginesOn ? (active.length ? active.length + " firing" : "idle") : "OFF") + "\n" +
      "STAGES    " + stagesLeft + " left\n" +
      "FUEL" + (warp > 1.5 ? "              TIME x" + Math.round(warp) : "");
    setBackground(skyColor(nowAlt));
    camSet(rocket.pos.add(0, -60));
  });

  setBackground(skyColor(0));
  camSet(rocket.pos.add(0, -60));
});

// ------------------------------------------------------------
// RESULTS
// ------------------------------------------------------------
scene("results", (R) => {
  camSet(vec2(width() / 2, height() / 2));
  zoomSet(1);
  setBackground(rgb(12, 16, 34));

  add([text(R.title, { size: 44 }), pos(480, 96), anchor("center"), color(R.good ? GOLD : rgb(255, 120, 100))]);
  add([text(R.detail, { size: 16, width: 700, align: "center" }), pos(480, 146), anchor("center"), color(SOFT)]);
  add([text(fmtAlt(R.alt), { size: 72 }), pos(480, 245), anchor("center"), color(240, 244, 255)]);
  add([text("highest point", { size: 14 }), pos(480, 295), anchor("center"), color(SOFT)]);

  let y = 340;
  if (R.newBest) {
    const nb = add([text("NEW RECORD!", { size: 26 }), pos(480, y), anchor("center"), color(GOLD), scale(1)]);
    nb.onUpdate(() => (nb.scale = vec2(1 + 0.06 * Math.sin(time() * 6))));
  } else {
    add([text("Best: " + fmtAlt(best), { size: 18 }), pos(480, y), anchor("center"), color(SOFT)]);
  }
  y += 40;
  if (R.milestone) {
    add([text("You made it past: " + R.milestone, { size: 18 }), pos(480, y), anchor("center"), color(240, 244, 255)]);
    y += 34;
  }
  for (const name of R.unlocked) {
    add([text("New part unlocked: " + name + "!", { size: 20 }), pos(480, y), anchor("center"), color(120, 230, 140)]);
    y += 32;
  }

  button("Back to hangar  (Enter)", 220, 500, 250, 56, () => go("build"), 17);
  button("Fly again  (R)", 490, 500, 250, 56, () => go("flight"), 17);
  onKeyPress("enter", () => go("build"));
  onKeyPress("r", () => go("flight"));
});

go("build");
