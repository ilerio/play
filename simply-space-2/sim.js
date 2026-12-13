// Simply Space 2 - the rules and the flight physics.
// Nothing in here draws, so the same file runs in Node for balance tests (see .dev/balance.js).
(function (root) {
  "use strict";

  // ------------------------------------------------------------
  // Tuning
  // ------------------------------------------------------------
  const S = 32;                    // part size in the flight world (px)
  const COLS = 9, ROWS = 14;       // the big workshop
  const SMALL = { c0: 1, c1: 7, r0: 2 };   // the starting workshop is the middle 7 x 12
  const PX_PER_M = 4;
  const G0 = 100;                  // gravity at the ground (px/s^2)
  const PLANET_R = 20000;          // meters; gravity fades with altitude...
  const G_MIN = 0.15;              // ...down to this share
  const TURN_ALT = 25000;          // above this the Moon pulls harder than home
  const MOON_ALT = 30000;          // the Moon's surface
  const MOON_G = 16;
  const FUEL_MASS = 0.02;          // mass per unit of liquid fuel
  const DRAG_K = 0.00045;
  const AIR_SCALE = 4000;          // meters; air thins with altitude
  const CHUTE_CD = 230;            // one open parachute carries about four tons
  const SAFE_SPEED = 70;           // px/s; landing legs double it
  const CHUTE_ALT = 5000;          // meters; above this the air is too thin to fill a parachute
  const BIG_COST = 500;
  const AUTO_HOLD = 0.8;           // how close to its steering limit the flight computer lets a tail-first fall get
  const DEG = Math.PI / 180;
  // Orbit: go sideways fast enough and the ground curves away as quickly as you fall toward it.
  const MU = G0 * (PLANET_R * PX_PER_M) ** 2;   // gravity's strength, in px^3/s^2 (gravity is MU / r^2 below the Moon's pull)
  const ORBIT_LOW = 15000;         // meters; where Deep Space starts. Below it there is still air, and an orbit gets dragged down
  const ORBIT_HIGH = TURN_ALT - 500;   // above this the Moon starts to pull you away
  const AROUND = 2 * Math.PI * PLANET_R * PX_PER_M;   // once round the world, measured along the ground (px)

  const PARTS = {
    capsule:   { name: "Capsule",      mass: 1.0, cost: 0,   desc: "That's you! Only one. Keep it in one piece." },
    tank:      { name: "Fuel Tank",    mass: 0.3, cost: 0,   fuel: 45, desc: "Feeds the engines in its own stage." },
    engine:    { name: "Engine",       mass: 1.0, cost: 0,   thrust: 1800, burn: 25, desc: "Push! Only fires with open space below it." },
    fin:       { name: "Fin",          mass: 0.2, cost: 0,   desc: "Keeps you pointing straight. Put fins low down." },
    nose:      { name: "Nose Cone",    mass: 0.3, cost: 40,  desc: "A pointy top slips through the air." },
    chute:     { name: "Parachute",    mass: 0.2, cost: 60,  addon: true, desc: "Press P on the way down, below 5 km where the air is thick. One carries about 4 tons. Packs onto a capsule, tank or crate." },
    booster:   { name: "Booster",      mass: 0.7, cost: 80,  solid: 1.2, thrust: 2200, time: 3, subs: ["booster", "booster2", "booster4"], short: "Short", desc: "A big firework. Strong, short, can't be switched off!" },
    // Longer boosters: the same push for longer. One part that fills several squares, bottom square first.
    booster2:  { name: "Medium Booster", mass: 0.7, cost: 200, solid: 1.2, thrust: 2200, time: 6.6,  len: 2, base: "booster", needs: "booster",  short: "Medium", desc: "Two squares tall. Burns more than twice as long." },
    booster4:  { name: "Long Booster",   mass: 0.7, cost: 500, solid: 1.2, thrust: 2200, time: 13.5, len: 4, base: "booster", needs: "booster2", short: "Long",   desc: "Four squares tall. Burns four and a half times as long!" },
    bcase:     { name: "Booster",      mass: 0.7, cost: 0,   solid: 1.2, body: true, desc: "The upper squares of a longer booster." },
    decoupler: { name: "Decoupler",    mass: 0,   cost: 200, seam: true, desc: "A band on the line where two parts meet. SPACE splits the rocket there." },
    crate:     { name: "Cargo Crate",  mass: 1.5, cost: 30,  desc: "Heavy cargo. Some missions ask you to carry it." },
    science:   { name: "Science Box",  mass: 0.4, cost: 150, addon: true, desc: "Studies every new place you reach. Pays coins. Sticks onto a capsule, tank or crate." },
    gyro:      { name: "Gyro Wheel",   mass: 0.5, cost: 350, addon: true, desc: "Steers anywhere, even where there's no air. Fits onto a capsule, tank or crate." },
    legs:      { name: "Landing Legs", mass: 0.3, cost: 250, desc: "Springy legs for bumpy landings. Use two, down low." },
    vac:       { name: "Space Engine", mass: 0.8, cost: 500, thrust: 600, burn: 3, desc: "Weak, but sips fuel. Best above the air." },
    scope:     { name: "Coast Meter",  mass: 0.1, cost: 200, addon: true, desc: "Shows how high you'd coast if the engines stopped now. Clips onto a capsule, tank or crate." },
    rover:     { name: "Moon Rover",   mass: 1.0, cost: 800, desc: "Carry it to the Moon and land. Then go for a drive: pick up rocks and look for strange sights." },
    computer:  { name: "Flight Computer", mass: 0, cost: 4000, upgrade: true, desc: "Fits inside the capsule. Press C in flight: it holds you steady, points you for braking, or lands for you." },
  };
  const ORDER = ["capsule", "tank", "engine", "fin", "nose", "chute", "booster", "decoupler", "crate", "science", "gyro", "legs", "vac", "scope", "rover", "computer"];
  // Add-ons (parachute, science box, gyro) can ride on one of these instead of filling a square of their own. One per part.
  const HOSTS = ["capsule", "tank", "crate"];
  const AUTO = ["off", "steady", "orbit", "brake", "land"];
  const FREE = ORDER.filter((t) => PARTS[t].cost === 0);

  // Places you fly through. `sci` is what a Science Box earns there.
  const ZONES = [
    { m: 0,        name: "Low Sky",       sci: 2 },
    { m: 1000,     name: "Clouds",        sci: 4 },
    { m: 3000,     name: "High Sky",      sci: 8 },
    { m: 8000,     name: "Edge of Space", sci: 15 },
    { m: 15000,    name: "Deep Space",    sci: 25 },
    { m: TURN_ALT, name: "Moon's Pull",   sci: 40 },
    { m: MOON_ALT, name: "The Moon",      sci: 80 },
  ];
  const MOON_ZONE = ZONES.length - 1;

  const MISSIONS = [
    { id: "hop",     name: "First Hop",          coins: 20,  desc: "Fly higher than 100 m.",                 test: (f) => f.maxAlt >= 100 },
    { id: "clouds",  name: "Head in the Clouds", coins: 30,  desc: "Reach the Clouds at 1 km.",              test: (f) => f.maxAlt >= 1000 },
    { id: "stars3",  name: "Star Catcher",       coins: 15,  desc: "Grab 3 stars in one flight.",            test: (f) => f.stars >= 3 },
    { id: "soft",    name: "Soft Touch",         coins: 35,  desc: "Land safely. A parachute helps!",        test: (f) => f.landed },
    { id: "high",    name: "High Sky",           coins: 40,  desc: "Reach 3 km.",                            test: (f) => f.maxAlt >= 3000 },
    { id: "bullseye", name: "Bullseye",           coins: 40,  desc: "Reach 3 km, then land within 50 m of the launch pad.", test: (f) => f.landed && f.maxAlt >= 3000 && f.landDist >= 0 && f.landDist <= 50 },
    { id: "stage",   name: "Drop It!",           coins: 30,  desc: "Drop a stage higher than 500 m.",        test: (f) => f.stageAlt >= 500 },
    { id: "crate",   name: "Heavy Lifting",      coins: 35,  desc: "Carry a cargo crate above 2 km.",        test: (f) => f.crateAlt1 >= 2000 },
    { id: "light",   name: "Featherweight",      coins: 35,  desc: "Reach 2 km with 7 parts or fewer.",      test: (f) => f.maxAlt >= 2000 && f.partCount <= 7 },
    { id: "nofin",   name: "Look, No Fins!",     coins: 30,  desc: "Reach 1 km without a single fin.",       test: (f) => f.maxAlt >= 1000 && f.fins === 0 },
    { id: "firework", name: "Firework",           coins: 25,  desc: "Reach 3 km on boosters alone. No engines!", test: (f) => f.engines === 0 && f.maxAlt >= 3000 },
    { id: "nosilk",   name: "No Silk",            coins: 50,  desc: "Reach 1 km, then land safely with no parachute on board.", test: (f) => f.landed && f.chutes === 0 && f.maxAlt >= 1000 },
    { id: "space",   name: "Edge of Space",      coins: 80,  desc: "Reach 8 km.",                            test: (f) => f.maxAlt >= 8000 },
    { id: "sci4",    name: "Science Fair",       coins: 80,  desc: "Study 4 different places in one flight.", test: (f) => f.sci.length >= 4 },
    { id: "round",   name: "Round Trip",         coins: 80,  desc: "Reach space, then land safely.",         test: (f) => f.maxAlt >= 8000 && f.landed },
    { id: "stars10", name: "Star Hoarder",       coins: 50,  desc: "Grab 10 stars in one flight.",           test: (f) => f.stars >= 10 },
    { id: "arrow",    name: "Straight Arrow",     coins: 50,  desc: "Reach space without touching the steering.", test: (f) => f.handsAlt >= 8000 },
    { id: "triple",   name: "Triple Decker",      coins: 30,  desc: "Drop 3 stages in one flight.", test: (f) => f.stagesUsed >= 3 },
    { id: "pocket",   name: "Pocket Rocket",      coins: 60,  desc: "Reach space with 12 parts or fewer.", test: (f) => f.maxAlt >= 8000 && f.partCount <= 12 },
    { id: "deep",    name: "Deep Space",         coins: 100, desc: "Reach 15 km.",                           test: (f) => f.maxAlt >= 15000 },
    { id: "side",    name: "Going Sideways",     coins: 60,  desc: "Fly sideways at 250 m/s, above 8 km.",   test: (f) => f.sideSpeed >= 250 },
    { id: "far",      name: "Far From Home",      coins: 40,  desc: "Land safely more than 2 km from the launch pad.", test: (f) => f.landed && f.landDist >= 2000 },
    { id: "cargo2",  name: "Special Delivery",   coins: 90,  desc: "Carry 2 crates up to space.",            test: (f) => f.crateAlt2 >= 8000 },
    { id: "hang",     name: "Hang Time",          coins: 50,  desc: "Stay above the Edge of Space for a whole minute, without orbiting.", test: (f) => f.spaceTime >= 60 && !f.orbited },
    { id: "pull",    name: "Moonshot",           coins: 150, desc: "Fly into the Moon's pull at 25 km.",     test: (f) => f.maxAlt >= TURN_ALT },
    { id: "stars15",  name: "Star Sweep",         coins: 60,  desc: "Grab 15 stars in one flight.", test: (f) => f.stars >= 15 },
    { id: "hauler",   name: "Heavy Hauler",       coins: 80,  desc: "Carry 4 crates up to space.", test: (f) => f.crateAlt4 >= 8000 },
    { id: "orbit",   name: "First Orbit",        coins: 250, desc: "Coast up to Deep Space, then burn sideways to circle the Earth.", test: (f) => f.orbited },
    { id: "lap",     name: "Once Around",        coins: 120, desc: "Stay in orbit for a whole lap of the Earth.", test: (f) => f.laps >= 1 },
    { id: "circle",   name: "Perfect Circle",     coins: 100, desc: "Orbit with the high and low points less than 1 km apart.", test: (f) => f.spread <= 1000 },
    { id: "moon",    name: "One Small Step",     coins: 300, desc: "Land softly on the Moon.",               test: (f) => f.moonLanded },
    { id: "deorbit", name: "Back from Orbit",    coins: 300, desc: "Reach orbit, then come home and land safely.", test: (f) => f.orbited && f.landed },
    { id: "courier",  name: "Space Courier",      coins: 120, desc: "Take a cargo crate to orbit and land it safely.", test: (f) => f.orbited && f.landCrates >= 1 },
    { id: "port",     name: "Home Port",          coins: 150, desc: "Come back from orbit and land within 2 km of the launch pad.", test: (f) => f.orbited && f.landed && f.landDist >= 0 && f.landDist <= 2000 },
    { id: "laps4",    name: "Four Times Around",  coins: 100, desc: "Go round the Earth 4 times in one flight.", test: (f) => f.laps >= 4 },
    { id: "hands",    name: "Hands Off",          coins: 120, desc: "Land on the Moon without ever switching the computer on.", test: (f) => f.moonByHand },
    { id: "home",    name: "There and Back",     coins: 500, desc: "Land on the Moon, then fly home and land safely.", test: (f) => f.moonLanded && f.landed },
    { id: "base",    name: "Moon Base",          coins: 200, desc: "Land a cargo crate on the Moon.",        test: (f) => f.moonLanded && f.moonCrates >= 1 },
    { id: "flags",    name: "Two Flags",          coins: 150, desc: "Land on the Moon, hop at least 200 m and land again.", test: (f) => f.moonSpots >= 2 },
    { id: "pinpoint", name: "Pinpoint",           coins: 100, desc: "Land the rocket within 100 m of a Moon sight.", test: (f) => f.moonNear <= 100 },
    { id: "wheels",  name: "Moon Wheels",        coins: 80,  desc: "Land a Moon Rover on the Moon and drive 100 m.", test: (f) => f.roverDist >= 100 },
    { id: "rocks",   name: "Rock Hound",         coins: 100, desc: "Pick up 5 Moon rocks in one flight.",    test: (f) => f.rocksFound >= 5 },
    { id: "bigair",   name: "Big Air",            coins: 80,  desc: "Keep the rover off the ground for 2 seconds in one jump.", test: (f) => f.roverAir >= 2 },
    { id: "sights",  name: "Sightseer",          coins: 200, desc: "Find 3 different sights on the Moon.",   test: (f) => f.sightsTotal >= 3 },
    { id: "rockhome", name: "Souvenirs",         coins: 250, desc: "Bring 3 Moon rocks all the way home.",   test: (f) => f.rocksHome >= 3 },
    { id: "sunday",   name: "Sunday Drive",       coins: 100, desc: "Drive 1 km from the rocket and get back on board.", test: (f) => f.roverTrip >= 1000 },
    { id: "fumes",    name: "On Fumes",           coins: 50,  desc: "Drive 300 m out and get back with under 2 seconds of battery.", test: (f) => f.roverFumes },
    { id: "litter",   name: "Litterbug",          coins: 30,  desc: "Come home without your rover. Oops.", test: (f) => f.landed && f.roverLost },
    { id: "rack",     name: "Full Rack",          coins: 200, desc: "Bring 6 Moon rocks all the way home.", test: (f) => f.rocksHome >= 6 },
    { id: "tourist",  name: "Moon Tourist",       coins: 300, desc: "Find all 7 sights on the Moon.", test: (f) => f.sightsTotal >= 7 },
    { id: "sling",    name: "Slingshot",          coins: 250, desc: "Go into orbit, then fly on and land on the Moon.", test: (f) => f.slingshot },
    { id: "knowitall", name: "Know-It-All",        coins: 100, desc: "Study all 7 places and orbit in one flight.", test: (f) => f.sci.length >= 7 && f.orbitSci },
    { id: "tour",     name: "Grand Tour",         coins: 400, desc: "Orbit, a Moon landing and a safe landing at home, all in one flight.", test: (f) => f.orbited && f.moonLanded && f.landed },
  ];

  // ------------------------------------------------------------
  // Helpers
  // ------------------------------------------------------------
  const clamp = (v, a, b) => Math.max(a, Math.min(b, v));
  const mix = (a, b, t) => a + (b - a) * t;
  const wrapDeg = (a) => ((((a + 180) % 360) + 360) % 360) - 180;
  const key = (c, r) => c + "," + r;
  const DIRS = [[1, 0], [-1, 0], [0, 1], [0, -1]];
  const inSmall = (c, r) => c >= SMALL.c0 && c <= SMALL.c1 && r >= SMALL.r0;

  function rot(x, y, deg) {
    const c = Math.cos(deg * DEG), s = Math.sin(deg * DEG);
    return { x: x * c - y * s, y: x * s + y * c };
  }

  function fmtAlt(m) {
    m = Math.max(0, m);
    if (m < 1000) return Math.round(m) + " m";
    if (m % 1000 === 0) return m / 1000 + " km";
    return (m / 1000).toFixed(m < 10000 ? 2 : 1) + " km";
  }

  // thinner and thinner on the way up, and the last wisps are gone where Deep Space begins
  const airAt = (alt) => (alt >= ORBIT_LOW ? 0 : Math.exp(-Math.max(0, alt) / AIR_SCALE) * Math.min(1, (ORBIT_LOW - alt) / 2000));

  // Positive pulls toward home, negative toward the Moon.
  function gravityAt(alt) {
    const home = G0 * Math.max(G_MIN, (PLANET_R / (PLANET_R + Math.max(0, alt))) ** 2);
    if (alt < TURN_ALT - 500) return home;
    if (alt > TURN_ALT + 500) return -MOON_G;
    return mix(home, -MOON_G, (alt - (TURN_ALT - 500)) / 1000);
  }

  // ------------------------------------------------------------
  // The Moon's ground, for the rover
  // ------------------------------------------------------------
  const ROVER = { accel: 620, top: 300, g: 460, hop: 250, battery: 36, rack: 6 };   // px and seconds; its own snappy gravity, or a hop would last half a minute
  // Strange things to find, by how far along the Moon they are from straight above the launch pad (meters).
  const SIGHTS = [
    { id: "beacon",   name: "the Blinking Beacon", m: 260,   coins: 60 },
    { id: "probe",    name: "the Old Probe",       m: -820,  coins: 80 },
    { id: "slab",     name: "the Mystery Slab",    m: 1150,  coins: 100 },
    { id: "arch",     name: "the Stone Arch",      m: -1750, coins: 120 },
    { id: "crystals", name: "the Glowing Crystals", m: 2050, coins: 140 },
    { id: "golf",     name: "the Lost Golf Ball",  m: -2700, coins: 160 },
    { id: "cheese",   name: "a Slice of Cheese",   m: 3000,  coins: 200 },
  ].map((o) => Object.assign(o, { x: o.m * PX_PER_M }));
  const MOON_CELL = 560;
  const level = (dist, a, b) => { const t = clamp((dist - a) / (b - a), 0, 1); return t * t * (3 - 2 * t); };
  // The gentle roll of the ground as it is drawn (art.js draws the same wave).
  function moonWave(x) {
    const xs = x - Math.round(x / 1600) * 1600, u = (x / 1600) * Math.PI * 2;
    return (10 + 9 * Math.sin(u * 4 + 2) + 6 * Math.sin(u * 9)) * level(Math.abs(xs), 0, 320) * 1.5;
  }
  // What stands in each stretch of ground: a mound, a crater's rims or a boulder, and maybe a loose rock to pick up.
  const moonCells = new Map();
  function moonCell(k) {
    let c = moonCells.get(k);
    if (c) return c;
    let a = (k * 2654435761) >>> 0;
    const r = () => { a |= 0; a = (a + 0x6d2b79f5) | 0; let t = Math.imul(a ^ (a >>> 15), 1 | a); t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t; return ((t ^ (t >>> 14)) >>> 0) / 4294967296; };
    r();
    const x0 = k * MOON_CELL, mid = x0 + MOON_CELL * (0.3 + 0.4 * r()), pick = r();
    c = { k, bumps: [], crater: null, rock: null };
    if (pick < 0.42) { const w = 120 + r() * 120; c.bumps.push({ x: mid, w, h: Math.min(0.42 * w, 24 + r() * 44), kind: "mound" }); }
    else if (pick < 0.66) { const R = 70 + r() * 50, h = 14 + r() * 8; c.crater = { x: mid, R }; c.bumps.push({ x: mid - R, w: 46, h, kind: "rim" }, { x: mid + R, w: 46, h, kind: "rim" }); }
    else if (pick < 0.8) c.bumps.push({ x: mid, w: 26 + r() * 10, h: 20 + r() * 10, kind: "boulder" });
    if (r() < 0.62) c.rock = { x: x0 + 30 + r() * (MOON_CELL - 60), look: Math.floor(r() * 3) };
    if (moonCells.size > 600) moonCells.clear();
    moonCells.set(k, c);
    return c;
  }
  // How high the ground stands at x. It is kept level around the places in `flats` (the rocket, the sights).
  function moonGroundAt(x, landX) {
    const c = Math.floor(x / MOON_CELL);
    let h = 0;
    for (let k = c - 1; k <= c + 1; k++) for (const b of moonCell(k).bumps) {
      const u = (x - b.x) / b.w;
      if (u > -1 && u < 1) h += b.h * (0.5 + 0.5 * Math.cos(Math.PI * u));
    }
    let keep = level(Math.abs(x - landX), 140, 380);
    if (h > 0) for (const sg of SIGHTS) keep = Math.min(keep, level(Math.abs(x - sg.x), 70, 220));
    return moonWave(x) + h * keep;
  }

  // The loop a coasting rocket would follow from here: its lowest and highest points (meters above the ground),
  // its shape (e, p) and where on it the rocket is now (f). Only true below the Moon's pull.
  function orbitOf(alt, vx, vy) {
    const r = (PLANET_R + Math.max(0, alt)) * PX_PER_M, vr = -vy;
    const h = r * Math.abs(vx), en = (vx * vx + vr * vr) / 2 - MU / r;
    const e = Math.sqrt(Math.max(0, 1 + (2 * en * h * h) / (MU * MU)));
    const p = (h * h) / MU;
    const toAlt = (x) => x / PX_PER_M - PLANET_R;
    const a = en < 0 ? -MU / (2 * en) : Infinity;
    const peri = toAlt(en < 0 ? a * (1 - e) : p / (1 + e)), apo = en < 0 ? toAlt(a * (1 + e)) : Infinity;
    let f = e > 1e-6 && p > 0 ? Math.acos(clamp((p / r - 1) / e, -1, 1)) : 0;
    if (vr < 0) f = -f;
    return { peri, apo, e, p, f, dir: vx >= 0 ? 1 : -1, vcirc: Math.sqrt(MU / r), stable: peri >= ORBIT_LOW && apo <= ORBIT_HIGH, snug: peri >= ORBIT_LOW + 200 && apo <= ORBIT_HIGH - 300 };
  }

  function zoneAt(alt) {
    let z = 0;
    for (let i = 0; i < MOON_ZONE; i++) if (alt >= ZONES[i].m) z = i;
    return z;
  }

  // ------------------------------------------------------------
  // Designs
  // ------------------------------------------------------------
  function emptyGrid() {
    return Array.from({ length: ROWS }, () => Array(COLS).fill(null));
  }

  function starterDesign() {
    const g = emptyGrid();
    g[11][4] = "capsule";
    g[12][4] = "tank";
    g[13][4] = "engine";
    return g;
  }

  // Decoupler bands live on the lines between squares, not in them.
  // "c,r,h" is the bottom edge of square (c,r); "c,r,v" is its right edge.
  const seamKey = (c, r, dc, dr) =>
    dc === 1 ? c + "," + r + ",v" : dc === -1 ? (c - 1) + "," + r + ",v" : dr === 1 ? c + "," + r + ",h" : c + "," + (r - 1) + ",h";

  // The bands that really hold two parts together, with the parts on each side.
  function liveSeams(seams, map) {
    const out = [];
    for (const k of seams || []) {
      const [cs, rs, dir] = String(k).split(",");
      const c = +cs, r = +rs, dc = dir === "v" ? 1 : 0, dr = dir === "h" ? 1 : 0;
      if (!dc && !dr) continue;
      const a = map.get(key(c, r)), b = map.get(key(c + dc, r + dr));
      if (dr && a && a.type === "bcase") continue;   // that line is inside a long booster
      if (a && b && joins(a, dc, dr) && joins(b, -dc, -dr)) out.push({ k: seamKey(c, r, dc, dr), a, b, dir, pos: r + (dr ? 1 : 0.5) });
    }
    return out;
  }

  // Add-ons are kept as { "c,r": type }. Only the ones sitting on a part that can carry them survive.
  function cleanAddons(grid, addons) {
    const out = {};
    for (const k in addons || {}) {
      const [c, r] = k.split(",").map(Number);
      const t = addons[k];
      if (grid[r] && HOSTS.includes(grid[r][c]) && PARTS[t] && PARTS[t].addon) out[c + "," + r] = t;
    }
    return out;
  }
  const has = (p, t) => p.type === t || p.addon === t;

  function cleanSeams(grid, seams) {
    return [...new Set(liveSeams(seams, indexCells(cellsFromGrid(grid))).map((s) => s.k))];
  }

  // Old saves had decouplers that filled a whole square. A row of nothing but decouplers
  // is squeezed out and becomes bands; any other decoupler square is just removed.
  function migrate(grid) {
    const kept = [];
    let cols = [], lost = 0;
    for (let r = ROWS - 1; r >= 0; r--) {
      const row = grid[r];
      const decs = row.map((t, c) => (t === "decoupler" ? c : -1)).filter((c) => c >= 0);
      if (decs.length && row.every((t) => !t || t === "decoupler")) { cols = cols.concat(decs); continue; }
      lost += decs.length;
      kept.push({ row: row.map((t) => (t === "decoupler" ? null : t)), below: cols });
      cols = [];
    }
    const out = emptyGrid(), seams = [];
    kept.forEach((k, i) => {
      const r = ROWS - 1 - i;
      out[r] = k.row;
      for (const c of k.below) seams.push(c + "," + r + ",h");
    });
    return { grid: out, seams: cleanSeams(out, seams), lost };
  }

  function validGrid(g) {
    return Array.isArray(g) && g.length === ROWS &&
      g.every((row) => Array.isArray(row) && row.length === COLS && row.every((t) => t === null || (!!PARTS[t] && !PARTS[t].upgrade)));
  }

  // Sub-items: some parts come in sizes ("booster", then "booster2", "booster4"), bought one after the other.
  const familyOf = (t) => (PARTS[t] && PARTS[t].base) || t;
  const subsOf = (t) => (PARTS[familyOf(t)] && PARTS[familyOf(t)].subs) || null;
  const lenOf = (t) => (PARTS[t] && PARTS[t].len) || 1;

  // A long part is kept as its bottom square (the type itself) with "bcase" squares stacked on top of it.
  // Every square a part fills, bottom first, given any one of its squares.
  function footprint(grid, c, r) {
    if (!grid[r] || !grid[r][c]) return [];
    let b = r;
    while (grid[b][c] === "bcase" && b + 1 < ROWS && grid[b + 1][c]) b++;
    const out = [];
    for (let k = 0; k < lenOf(grid[b][c]) && b - k >= 0; k++) out.push({ c, r: b - k });
    return out.some((q) => q.r === r) ? out : [{ c, r }];
  }
  function eraseAt(grid, c, r) {
    for (const q of footprint(grid, c, r)) grid[q.r][q.c] = null;
  }
  // Does a part of this type fit with its bottom in square (c, r)? `usable` says which squares are open to build in.
  function fits(c, r, t, usable) {
    for (let k = 0; k < lenOf(t); k++) if (r - k < 0 || r >= ROWS || c < 0 || c >= COLS || (usable && !usable(c, r - k))) return false;
    return true;
  }
  // Put a part down with its bottom in square (c, r), clearing whatever was in the way. False if it doesn't fit.
  function placeAt(grid, c, r, t, usable) {
    if (!fits(c, r, t, usable)) return false;
    for (let k = 0; k < lenOf(t); k++) eraseAt(grid, c, r - k);
    grid[r][c] = t;
    for (let k = 1; k < lenOf(t); k++) grid[r - k][c] = "bcase";
    return true;
  }
  // Takes out long parts that are not whole (a bottom without its upper squares, or upper squares without a bottom).
  function cleanLong(grid) {
    const mine = new Set();
    let lost = 0;
    for (let r = 0; r < ROWS; r++)
      for (let c = 0; c < COLS; c++) {
        const L = lenOf(grid[r][c]);
        if (L < 2) continue;
        let whole = true;
        for (let k = 1; k < L; k++) if (r - k < 0 || grid[r - k][c] !== "bcase") whole = false;
        if (whole) for (let k = 1; k < L; k++) mine.add(key(c, r - k));
        else { grid[r][c] = null; lost++; }
      }
    for (let r = 0; r < ROWS; r++)
      for (let c = 0; c < COLS; c++)
        if (grid[r][c] === "bcase" && !mine.has(key(c, r))) grid[r][c] = null;
    return lost;
  }

  function cellsFromGrid(grid, addons) {
    const out = [], add = cleanAddons(grid, addons);
    for (let r = 0; r < ROWS; r++)
      for (let c = 0; c < COLS; c++)
        if (grid[r][c]) out.push({ c, r, type: grid[r][c], addon: add[c + "," + r] || null });
    return out;
  }

  function indexCells(cells) {
    const m = new Map();
    for (const p of cells) m.set(key(p.c, p.r), p);
    return m;
  }

  // Not every touching edge is a joint: a nose cone only sits on what's below it,
  // and fins and legs only hold on sideways. So a fin resting on the stage below doesn't glue the stages together.
  function joins(p, dc, dr) {
    if (p.type === "nose") return dr === 1;
    if (p.type === "fin" || p.type === "legs") return dr === 0;
    return true;
  }

  function floodFrom(start, map, cut) {
    const seen = new Set([start]);
    const q = [start];
    while (q.length) {
      const p = q.pop();
      for (const [dc, dr] of DIRS) {
        const n = map.get(key(p.c + dc, p.r + dr));
        if (n && !seen.has(n) && joins(p, dc, dr) && joins(n, -dc, -dr) && !(cut && cut.has(seamKey(p.c, p.r, dc, dr)))) { seen.add(n); q.push(n); }
      }
    }
    return seen;
  }

  // Stages: groups of parts separated by decouplers. Engines only drink from their own stage.
  function assignSegments(cells, seams) {
    const map = indexCells(cells);
    const cut = new Set(liveSeams(seams, map).map((s) => s.k));
    for (const p of cells) p.seg = -1;
    let id = 0;
    for (const p of cells) {
      if (p.seg !== -1) continue;
      floodFrom(p, map, cut).forEach((n) => (n.seg = id));
      id++;
    }
    return id;
  }

  // What the next press of SPACE lets go of. The stage furthest from the capsule (counted in bands)
  // goes first; between equals the lowest band wins, and matching side boosters go together.
  function nextDrop(cells, seams, cap) {
    const live = liveSeams(seams, indexCells(cells));
    if (!live.length) return null;
    assignSegments(cells, seams);
    const links = live.filter((s) => s.a.seg !== s.b.seg);
    const ends = (s) => [[s.a.seg, s.b.seg], [s.b.seg, s.a.seg]];
    const depth = new Map([[cap.seg, 0]]);
    let edge = [cap.seg];
    while (edge.length) {
      const next = [];
      for (const s of links)
        for (const [x, y] of ends(s))
          if (edge.includes(x) && !depth.has(y)) { depth.set(y, depth.get(x) + 1); next.push(y); }
      edge = next;
    }
    const deep = Math.max(...depth.values());
    if (!deep) return null;
    const pos = new Map();
    for (const s of links)
      for (const [x, y] of ends(s))
        if (depth.get(y) === deep && depth.get(x) === deep - 1) pos.set(y, Math.max(pos.has(y) ? pos.get(y) : -1, s.pos));
    const low = Math.max(...pos.values());
    const segs = new Set([...pos].filter((e) => e[1] >= low - 0.01).map((e) => e[0]));
    return {
      parts: new Set(cells.filter((p) => segs.has(p.seg))),
      bands: live.filter((s) => segs.has(s.a.seg) || segs.has(s.b.seg)),
    };
  }

  function countStages(cells, seams, cap) {
    let n = 0, left = cells;
    for (;;) {
      const d = nextDrop(left, seams, cap);
      if (!d) break;
      left = left.filter((p) => !d.parts.has(p));
      n++;
    }
    return n;
  }

  function partMass(p) {
    const d = PARTS[p.type];
    return d.mass + (p.addon ? PARTS[p.addon].mass : 0) + (p.fuel || 0) * FUEL_MASS + (d.solid ? d.solid * (p.solid || 0) : 0);
  }

  function centerOfMass(cells) {
    let m = 0, c = 0, r = 0;
    for (const p of cells) {
      const pm = partMass(p);
      m += pm; c += p.c * pm; r += p.r * pm;
    }
    return { m, c: c / m, r: r / m };
  }

  const isSolid = (t) => !!PARTS[t].time;        // a booster of any length (its bottom square)
  const isMotor = (t) => !!PARTS[t].thrust;
  const canFire = (p, map) => isMotor(p.type) && !map.has(key(p.c, p.r + 1));

  // Which way a part faces, from its neighbours. Fins and legs stick out away from the rocket.
  function sideOf(p, map) {
    const solid = (c) => { const n = map.get(key(c, p.r)); return !!n && joins(n, 1, 0); };
    const L = solid(p.c - 1), R = solid(p.c + 1);
    if (p.type === "fin" || p.type === "legs") return R && !L ? "L" : L && !R ? "R" : "C";
    if (p.type === "bcase") { const up = map.get(key(p.c, p.r - 1)); return up && up.type === "bcase" ? "" : "T"; }   // the top square has the cap
    return "";
  }

  // Air drag: the top part of each column meets the air head-on.
  // Fins and legs stick out sideways, so they only add a little of their own.
  function dragCoeff(cells) {
    const top = new Map();
    let cd = 0;
    for (const p of cells) {
      if (p.type === "fin" || p.type === "legs") { cd += 0.05; continue; }
      if (!top.has(p.c) || p.r < top.get(p.c).r) top.set(p.c, p);
    }
    top.forEach((p) => (cd += p.type === "nose" ? 0.15 : p.type === "chute" ? 0.4 : 0.6));
    return cd;
  }

  // Positive = wants to point where it's flying. Fins low down help most.
  function stability(cells, com) {
    let s = -0.2;
    for (const p of cells) {
      if (p.type === "fin") s += (p.r - com.r) * 1.2 + 0.3;
      if (p.type === "legs") s += (p.r - com.r) * 0.3;
      if (p.type === "nose") s += 0.25;
    }
    return s;
  }

  function fresh(p) {
    const d = PARTS[p.type];
    return { c: p.c, r: p.r, type: p.type, addon: p.addon || null, fuel: d.fuel || 0, solid: d.solid ? 1 : 0 };
  }

  function analyze(grid, seams, addons) {
    const all = cellsFromGrid(grid, addons);
    const cap = all.find((p) => p.type === "capsule");
    const res = {
      all, att: [], loose: [], bands: [], warnings: [], ok: false,
      mass: 0, thrust: 0, twr: 0, fuel: 0, burn: 0, stages: 0, stab: 0, count: {},
    };
    if (!cap) {
      res.loose = all;
      res.warnings.push(["bad", "Add a capsule. That's you!"]);
      return res;
    }
    const attSet = floodFrom(cap, indexCells(all));
    res.att = all.filter((p) => attSet.has(p));
    res.loose = all.filter((p) => !attSet.has(p));
    res.att.forEach((p) => Object.assign(p, fresh(p)));
    for (const p of res.att) for (const t of [p.type, p.addon]) if (t) res.count[t] = (res.count[t] || 0) + 1;

    const map = indexCells(res.att);
    res.stages = countStages(res.att, seams, cap);
    const nseg = assignSegments(res.att, seams);
    res.bands = liveSeams(seams, map);
    const com = centerOfMass(res.att);
    const segFuel = Array(nseg).fill(0);
    res.att.forEach((p) => { if (p.fuel) segFuel[p.seg] += p.fuel; });

    const motors = res.att.filter((p) => isMotor(p.type));
    const open = motors.filter((p) => canFire(p, map));
    const fueled = open.filter((p) => isSolid(p.type) || segFuel[p.seg] > 0);
    const push = (p) => PARTS[p.type].thrust * (p.type === "vac" ? 0.35 : 1);

    res.mass = com.m;
    res.thrust = fueled.reduce((s, p) => s + push(p), 0);
    res.twr = res.thrust / (com.m * G0);
    res.fuel = segFuel.reduce((a, b) => a + b, 0);
    res.stab = stability(res.att, com);
    const segBurn = {};
    fueled.forEach((e) => { if (!isSolid(e.type)) segBurn[e.seg] = (segBurn[e.seg] || 0) + PARTS[e.type].burn; });
    res.burn = Math.max(0, ...Object.keys(segBurn).map((s) => segFuel[s] / segBurn[s]),
      ...fueled.filter((e) => isSolid(e.type)).map((e) => PARTS[e.type].time));
    res.ok = open.length > 0;

    const W = res.warnings;
    if (!motors.length) W.push(["bad", "Add an engine!"]);
    else if (!open.length) W.push(["bad", "No engine can fire. Engines need open space below them."]);
    else if (!fueled.length) W.push(["bad", "Your bottom engines have no fuel tank in their stage."]);
    else if (res.twr < 1) W.push(["bad", "Too heavy to lift off. Add engines or drop some weight."]);
    else if (res.twr < 1.3) W.push(["warn", "Barely lifts off. It'll be slow."]);
    if (res.loose.length) W.push(["warn", res.loose.length + " loose part" + (res.loose.length > 1 ? "s" : "") + " won't fly (crossed out). Parts must touch the rocket."]);
    if (fueled.length) {
      const tx = fueled.reduce((s, e) => s + e.c * push(e), 0) / res.thrust;
      if (Math.abs(tx - com.c) > 0.3) W.push(["warn", "Lopsided push. It'll spin!"]);
    }
    if (!res.count.fin) W.push(["warn", "No fins. Expect wobbling!"]);
    else if (res.stages) {
      const capSeg = res.att.find((p) => p.type === "capsule").seg;
      if (!res.att.some((p) => (p.type === "fin" || has(p, "gyro")) && p.seg === capSeg))
        W.push(["info", "Your top stage has no fins or gyro. It may tumble."]);
    }
    if (res.bands.some((s) => s.a.seg === s.b.seg)) W.push(["warn", "A decoupler band doesn't cut all the way across, so it can't let go. Band every line the two halves share."]);
    if (open.length < motors.length) W.push(["info", "Covered engines wait until the stage below is dropped."]);
    return res;
  }

  // ------------------------------------------------------------
  // A flight
  // ------------------------------------------------------------
  class Flight {
    constructor(grid, rand, seams, opts) {
      this.rand = rand || Math.random;
      this.computer = !!(opts && opts.computer);
      this.auto = "off";           // what the flight computer is doing: off, steady, brake or land
      this.heldAngle = 0;
      this.guide = null;
      this.parts = analyze(grid, seams, opts && opts.addons).att.map(fresh);
      this.seams = (seams || []).slice();
      this.capsule = this.parts.find((p) => p.type === "capsule");
      const full = indexCells(this.parts);
      for (const p of this.parts) { p.side = sideOf(p, full); p.firing = false; p.power = 0; }
      const count = (t) => this.parts.filter((p) => p.type === t).length;
      this.startCount = this.parts.length;
      this.startFins = count("fin");
      this.startFuel = this.parts.reduce((s, p) => s + p.fuel + p.solid * 30, 0);

      this.pos = { x: 0, y: 0 };
      this.vel = { x: 0, y: 0 };
      this.angle = 0;
      this.angVel = 0;
      this.com = null;
      this.refresh();
      this.relayout();
      const maxR = Math.max(...this.parts.map((p) => p.r));
      this.pos.y = -((maxR - this.com.r) * S + S / 2);
      this.cap0 = this.worldOf(this.capsule).y;
      this.moonY = this.cap0 - MOON_ALT * PX_PER_M;

      this.state = "pad";          // pad -> flying -> landed / dead -> done
      this.enginesOn = true;
      this.hasLifted = false;
      this.chuteOut = false;
      this.chuteOpen = 0;
      this.time = 0;
      this.warp = 1;
      this.speed = 0;
      this.alt = 0;
      this.maxAlt = 0;
      this.moonSide = false;
      this.moonLanded = false;
      this.landed = false;
      this.fuelFrac = 1;
      this.active = 0;
      this.fallT = 0;
      this.padT = 0;
      this.endT = 0;
      this.pending = null;
      this.result = null;
      this.noise = 0; this.noiseTarget = 0; this.noiseT = 0;
      this.zone = 0;
      this.sciZones = [];
      this.stars = [];
      this.starCount = 0;
      this.starCoins = 0;
      this.nextStar = 180 + this.rand() * 120;
      this.stagesUsed = 0;
      this.stageAlt = 0;
      this.crateAlt1 = 0;
      this.crateAlt2 = 0;
      this.crateAlt4 = 0;
      this.moonCrates = 0;
      // for the missions: what was on board at the start, and what the pilot did and didn't do
      this.startChutes = this.chutes; this.startEngines = count("engine") + count("vac");
      this.steered = false; this.autoUsed = false; this.handsAlt = 0;   // how high it got with nobody steering
      this.spaceTime = 0;          // seconds spent above the Edge of Space, on the Earth side
      this.landDist = -1;          // how far from the launch pad it came down (m)
      this.landCrates = 0;
      this.minSpread = Infinity;   // the roundest orbit so far: high point minus low point (m)
      this.moonSpots = [];         // where it has landed on the Moon
      this.moonNear = Infinity;    // the closest it has landed to one of the sights (m)
      this.moonByHand = false; this.slingshot = false;
      this.roverTrip = 0; this.roverAir = 0; this.roverFumes = false;
      // the Moon rover: what it found, and how much battery it has left for this trip
      this.rover = null; this.roverBattery = ROVER.battery; this.roverDead = false; this.roverDist = 0; this.landX = 0;
      this.rocksFound = 0; this.rocksLoaded = 0; this.rocksGot = {}; this.sights = [];
      this.known = (opts && opts.finds) || {};      // sights found on earlier flights
      this.padX = 0;               // where the launch pad is: flying sideways up high, the ground slides by more slowly
      this.theta = 0;              // how far round the world, in radians
      this.orbit = null;           // the loop a coast would follow (see orbitOf), once high enough for it to matter
      this.inOrbit = false; this.orbited = false; this.orbitCut = false; this.orbitSci = false;
      this.lap0 = 0; this.laps = 0; this.sideMax = 0; this.deorbiting = false; this.cutArmed = true; this.goingHome = false; this.wasStable = false; this.wasSnug = false;
      this.events = [];
    }

    emit(t, data) { this.events.push(Object.assign({ t }, data)); }
    flash(msg, kind) { this.emit("flash", { msg, kind: kind || "plain" }); }

    refresh() {
      this.map = indexCells(this.parts);
      this.decouplers = countStages(this.parts, this.seams, this.capsule);   // presses of SPACE left
      this.nseg = assignSegments(this.parts, this.seams);
      this.bands = liveSeams(this.seams, this.map);
      this.seams = this.bands.map((s) => s.k);
      this.cd = dragCoeff(this.parts);
      const n = (t) => this.parts.filter((p) => has(p, t)).length;
      this.fins = n("fin"); this.gyros = n("gyro"); this.legs = n("legs");
      this.scopes = n("scope"); this.chutes = n("chute"); this.crates = n("crate"); this.rovers = n("rover"); this.sciBoxes = n("science");
    }

    relayout() {
      const nc = centerOfMass(this.parts);
      if (this.com) {
        const o = rot((nc.c - this.com.c) * S, (nc.r - this.com.r) * S, this.angle);
        this.pos.x += o.x; this.pos.y += o.y;
      }
      this.com = nc;
      let inertia = 0;
      for (const p of this.parts) {
        p.lx = (p.c - nc.c) * S;
        p.ly = (p.r - nc.r) * S;
        inertia += partMass(p) * ((p.c - nc.c) ** 2 + (p.r - nc.r) ** 2 + 0.2);
      }
      this.inertia = inertia;
      this.stab = stability(this.parts, nc);
    }

    worldOf(p, ox, oy) {
      const o = rot(p.lx + (ox || 0), p.ly + (oy || 0), this.angle);
      return { x: this.pos.x + o.x, y: this.pos.y + o.y };
    }

    altitude() { return Math.max(0, (this.cap0 - this.worldOf(this.capsule).y) / PX_PER_M); }
    mass() { let m = 0; for (const p of this.parts) m += partMass(p); return m; }
    safeSpeed() { return SAFE_SPEED * (this.legs >= 2 ? 2 : 1); }
    stagesLeft() { return this.decouplers; }

    fuelLeft() {
      const segFuel = Array(this.nseg).fill(0);
      let liquid = 0, solid = 0;
      for (const p of this.parts) {
        if (p.fuel > 0) { segFuel[p.seg] += p.fuel; liquid += p.fuel; }
        if (PARTS[p.type].solid) solid += p.solid;
      }
      for (const p of this.parts) {
        if (!canFire(p, this.map)) continue;
        if (isSolid(p.type) ? p.solid > 0 : segFuel[p.seg] > 0.01) return true;
      }
      return this.decouplers > 0 && liquid + solid > 0.01;
    }

    takeStar(s) {
      s.got = true;
      this.starCount++;
      this.starCoins += s.coins;
      this.emit("star", { x: s.x, y: s.y, coins: s.coins });
    }

    // --- things the pilot can do
    // A star can be grabbed by pointing at it as well as by flying through it, but only once the rocket is in the air.
    grabStar(s) {
      if (this.state !== "flying" || !s || s.got || !this.stars.includes(s)) return false;
      this.takeStar(s);
      return true;
    }

    ignite() {
      if (this.state !== "pad") return;
      this.state = "flying";
      const thrust = this.parts.filter((p) => canFire(p, this.map)).reduce((s, p) => s + PARTS[p.type].thrust * (p.type === "vac" ? 0.35 : 1), 0);
      this.emit("liftoff");
      if (thrust / (this.mass() * G0) < 1) this.flash("Too heavy to lift off!", "bad");
      else this.flash("Liftoff!", "gold");
    }

    stage() {
      if (this.state !== "flying") return;
      const drop = nextDrop(this.parts, this.seams, this.capsule);
      if (!drop) { this.flash("No stages left", "soft"); return; }
      const th = this.angle * DEG;
      const back = { x: -Math.sin(th), y: Math.cos(th) };
      const debris = [];
      const toss = (type, side, w, push, ring, addon) => debris.push({
        type, side, addon, x: w.x, y: w.y, angle: this.angle, ring,
        vx: this.vel.x + back.x * push + (this.rand() - 0.5) * 50, vy: this.vel.y + back.y * push,
        av: this.angVel + (this.rand() - 0.5) * 120,
      });
      for (const p of drop.parts) toss(p.type, p.side, this.worldOf(p), 90, false, p.addon);
      for (const s of drop.bands)
        toss("decoupler", s.dir === "v" ? "V" : "H", this.worldOf(s.a, s.dir === "v" ? S / 2 : 0, s.dir === "h" ? S / 2 : 0), 40, true);
      this.parts = this.parts.filter((p) => !drop.parts.has(p));
      this.refresh();
      this.relayout();
      this.stagesUsed++;
      this.stageAlt = Math.max(this.stageAlt, this.altitude());
      this.emit("stage", { debris });
      this.flash("Stage dropped!", "gold");
    }

    setAuto(mode) {
      if (this.state !== "flying" && this.state !== "pad") return;
      if (!this.computer) { this.flash("No flight computer on board", "soft"); return; }
      let next = mode || AUTO[(AUTO.indexOf(this.auto) + 1) % AUTO.length];
      // flying to orbit is only on offer on the way up from Earth (or once you're round it)
      if (!mode && next === "orbit" && (this.moonSide || this.inOrbit || (this.vel.y > 0 && !this.orbit))) next = "brake";
      this.auto = next;
      this.heldAngle = this.angle;
      this.peakT = 0;
      this.flash({ off: "Computer off. You have control.", steady: "Computer: holding steady", orbit: "Computer: flying to orbit", brake: "Computer: pointing to brake", land: "Computer: landing for you" }[this.auto], this.auto === "off" ? "soft" : "gold");
    }

    // Where the ground is, how fast it's coming, and how much room a full burn needs to stop.
    guidance(alt, rho) {
      const moon = this.moonSide;
      let dist = Infinity;
      for (const p of this.parts) {
        const y = this.worldOf(p).y;
        dist = Math.min(dist, moon ? y - 15 - this.moonY : -(y + 15));
      }
      const segFuel = new Array(this.nseg).fill(0);
      for (const p of this.parts) if (p.fuel > 0) segFuel[p.seg] += p.fuel;
      let thrust = 0, drink = 0;
      const tanks = new Set();
      for (const p of this.parts)
        if ((p.type === "engine" || p.type === "vac") && canFire(p, this.map) && segFuel[p.seg] > 0.01) {
          thrust += PARTS[p.type].thrust * (p.type === "vac" ? 0.35 + 0.65 * (1 - rho) : 1);
          drink += PARTS[p.type].burn;
          tanks.add(p.seg);
        }
      let burnLeft = 0;
      tanks.forEach((seg) => (burnLeft += segFuel[seg]));
      burnLeft = drink ? burnLeft / drink : 0;                   // seconds of burn left in this stage
      const v = moon ? -this.vel.y : this.vel.y;                 // speed toward the ground
      const a = thrust / this.mass() - Math.abs(gravityAt(alt));   // how hard a full burn slows you
      const need = v <= 0 ? 0 : a > 0 ? (v * v) / (2 * a) : Infinity;
      const upright = moon ? 180 : 0;
      const sp = Math.hypot(this.vel.x, this.vel.y);
      return {
        dist, v, a, need, thrust, upright, orbitAim: this.orbitAim(alt, thrust),
        short: v > 30 && a > 0 && burnLeft < (v / a) * 0.9 && this.decouplers === 0,   // not enough fuel left to stop
        retro: sp > 8 ? Math.atan2(-this.vel.x, this.vel.y) / DEG : upright,   // nose here and the engines fight your motion
        lead: v > 1 ? (dist - need - 60 - v * 0.15) / v : Infinity,           // seconds until the braking burn must start
      };
    }

    // Where to point the nose for the burn that turns a high climb into an orbit: mostly sideways, tipped up or
    // down just enough to hold a height inside the orbit band while the speed builds. Null when it's no use.
    orbitAim(alt, thrust) {
      const o = this.orbit;
      if (!o || this.moonSide || alt < ORBIT_LOW - 2500 || alt > ORBIT_HIGH || o.snug || this.inOrbit) return null;
      if (this.goingHome || this.auto === "land" || this.auto === "brake") return null;   // on the way home: no use pointing back up
      const vt = Math.abs(this.vel.x), vr = -this.vel.y;
      if (vr < -600) return null;                                                   // dropping too fast to catch
      const r = (PLANET_R + alt) * PX_PER_M;
      const dir = vt > 40 ? o.dir : Math.sin(this.angle * DEG) < 0 ? -1 : 1;     // the way you're already going, or leaning
      const acc = Math.max(100, (thrust || 0) / this.mass());
      // Clear of the air but swinging too high: push toward a plain round loop at this height (that mostly means braking)
      if (o.peri >= ORBIT_LOW) return { angle: Math.atan2(dir * (o.vcirc - vt), -vr) / DEG, speed: o.vcirc, T: 0, even: true };
      const T = Math.max(1.5, (o.vcirc - vt) / acc);                               // roughly how long the burn has left
      // settle at a height inside the band with no climb left by the time the speed is there
      const end = alt + (vr * T) / 2 / PX_PER_M;
      // too soon? A burn can only soak up so much climb, so coast until the climb has eased (unless the top of the band is near)
      if (vt < 400 && end < ORBIT_HIGH - 2500 && (vr > 0.25 * (o.vcirc - vt) || end < ORBIT_LOW + 1500)) return null;
      const level = clamp(end, ORBIT_LOW + 2500, ORBIT_HIGH - 2000);
      const fix = (6 * (level - alt) * PX_PER_M) / (T * T) - (4 * vr) / T;
      const up = clamp(fix + MU / (r * r) - (vt * vt) / r, -0.85 * acc, 0.85 * acc);  // ...and carry what gravity still takes
      const along = clamp((o.vcirc - vt) / 0.5, 0.02 * acc, acc);
      return { angle: dir * Math.atan2(along, up) / DEG, speed: o.vcirc, T };
    }

    // How high you'd get if the engines stopped right now. Reaching TURN_ALT means the Moon catches you.
    coastPeak() {
      let alt = this.alt, v = -this.vel.y, vt = Math.abs(this.vel.x);
      if (this.moonSide) return TURN_ALT;
      if (v <= 0) return alt;
      const k = (this.cd * DRAG_K) / this.mass(), dt = 0.25;
      for (let i = 0; i < 800 && v > 0; i++) {
        const g = gravityAt(alt), r = (PLANET_R + alt) * PX_PER_M;
        if (g <= 0) return TURN_ALT;
        v += ((vt * vt) / r - g) * dt;
        vt -= ((v * vt) / r) * dt;
        const slow = 1 + k * airAt(alt) * Math.hypot(v, vt) * dt;
        v /= slow; vt /= slow;
        alt += (v * dt) / PX_PER_M;
      }
      return Math.min(alt, TURN_ALT);
    }

    toggleEngines() {
      if (this.state !== "flying") return;
      this.enginesOn = !this.enginesOn;
      this.flash(this.enginesOn ? "Engines on" : "Engines off", "soft");
    }

    deployChute() {
      if (this.state !== "flying" || !this.hasLifted || this.chuteOut) return;
      if (!this.chutes) { this.flash("No parachute on board!", "soft"); return; }
      if (this.moonSide) { this.flash("No air here. Parachutes need air!", "soft"); return; }
      if (this.altitude() > CHUTE_ALT) { this.flash("The air is too thin for a parachute up here. Wait until 5 km.", "soft"); return; }
      this.chuteOut = true;
      this.emit("chute");
      this.flash("Parachute out!", "gold");
    }

    // --- the Moon rover
    canDrive() { return this.state === "parked" && this.moonLanded && this.rovers > 0 && !this.roverDead && this.roverBattery > 0.5; }

    groundAt(x) { return moonGroundAt(x, this.landX); }

    // The loose rock in stretch k of the ground, if it's still there to pick up.
    rockIn(k) {
      const rock = moonCell(k).rock;
      if (!rock || this.rocksGot[k] || Math.abs(rock.x - this.landX) < 170) return null;
      return rock;
    }

    drive() {
      if (!this.canDrive()) return;
      // it rolls out beside the rocket, on the side away from the flag
      const home = this.landX - 84;
      const old = this.rover;
      this.rover = { x: home, y: this.groundAt(home), vx: 0, vy: 0, onGround: true, face: 1, tilt: 0, spin: old ? old.spin : 0, carried: 0, home, out: true, away: false, deadT: 0, warned: 0, air: 0 };
      this.state = "roving";
      this.warp = 1;
      this.emit("rover");
      this.flash("Off we go! Mind the battery.", "gold");
    }

    hop() {
      const R = this.rover;
      if (this.state !== "roving" || !R.onGround || this.roverBattery <= 0) return;
      R.vy = ROVER.hop + Math.max(0, R.vy * 0.5);
      R.y += 1.5;
      R.onGround = false;
      this.emit("hop");
    }

    // Close to the rocket, the drive can be called off at any time.
    parkRover() { if (this.state === "roving" && this.rover.onGround && Math.abs(this.rover.x - this.rover.home) < 200) this.roverBack(true); }

    // The drive is over: back on board with the rocks, or left out there with a flat battery.
    roverBack(loaded) {
      const R = this.rover;
      if (loaded) {
        this.rocksLoaded += R.carried;
        this.roverTrip = Math.max(this.roverTrip, R.farMax || 0);
        if ((R.farMax || 0) >= 300 && this.roverBattery < 2) this.roverFumes = true;
        this.flash(R.carried ? "Rover back on board with " + R.carried + " rock" + (R.carried > 1 ? "s" : "") + "!" : "Rover back on board.", "gold");
        R.out = false;
      } else {
        this.roverDead = true;
        R.out = true; R.vx = 0;
        this.flash(R.carried ? "Battery flat! The crew walks back. The rocks stay behind." : "Battery flat! The crew walks back to the rocket.", "bad");
      }
      R.carried = 0;
      this.state = "parked";
      this.endT = 3.5;
      this.emit(loaded ? "roverHome" : "roverLost");
    }

    // Driving on the Moon. The view is turned over up here, so right on the screen is toward smaller x.
    rove(d, steer) {
      const R = this.rover, G = ROVER.g;
      this.time += d;
      this.warp = 1;
      const live = this.roverBattery > 0;
      if (steer && live) {
        this.roverBattery = Math.max(0, this.roverBattery - d);
        R.vx -= steer * (R.onGround ? ROVER.accel : ROVER.accel * 0.3) * d;
        R.face = steer > 0 ? 1 : -1;
      } else if (R.onGround) R.vx *= Math.exp(-3 * d);
      R.vx = clamp(R.vx, -ROVER.top, ROVER.top);
      if (R.onGround) {
        // wheels follow the ground; uphill is slower, and a crest taken fast enough sends it sailing
        const sl = (this.groundAt(R.x + 4) - this.groundAt(R.x - 4)) / 8;
        R.vx -= ((G * 0.5 * sl) / Math.sqrt(1 + sl * sl)) * d;
        R.vy = clamp(sl * R.vx, -400, 300);
        R.tilt = sl;
        R.air = 0;
      } else { R.air += d; R.tilt *= Math.exp(-2 * d); this.roverAir = Math.max(this.roverAir, R.air); }
      R.x += R.vx * d;
      R.y += R.vy * d - 0.5 * G * d * d;
      R.vy -= G * d;
      const g = this.groundAt(R.x);
      if (R.y <= g + 0.6) {
        if (!R.onGround && R.air > 0.25) this.emit("thump", { x: R.x, h: g });
        R.y = g; R.onGround = true;
      } else R.onGround = false;
      R.spin += (R.vx * d) / 9;

      const far = Math.abs(R.x - R.home);
      this.roverDist = Math.max(this.roverDist, far / PX_PER_M);
      R.farMax = Math.max(R.farMax || 0, far / PX_PER_M);
      if (far > 260) R.away = true;
      // rocks: drive over them, up to a rack full
      const cell = Math.floor(R.x / MOON_CELL);
      for (let k = cell - 1; k <= cell + 1; k++) {
        const rock = this.rockIn(k);
        if (!rock || Math.abs(rock.x - R.x) > 26 || R.y - this.groundAt(rock.x) > 34) continue;
        if (R.carried >= ROVER.rack) { if (!R.full) { R.full = true; this.flash("The rack is full! Take them back to the rocket.", "soft"); } continue; }
        this.rocksGot[k] = 1; R.carried++; this.rocksFound++;
        this.emit("rock", { x: rock.x, h: this.groundAt(rock.x), n: R.carried });
      }
      // sights
      for (const sg of SIGHTS) {
        if (Math.abs(sg.x - R.x) > 64 || this.sights.includes(sg.id)) continue;
        this.sights.push(sg.id);
        const first = !this.known[sg.id];
        this.emit("sight", { id: sg.id, first });
        this.flash(first ? "You found " + sg.name + "!" : "Here's " + sg.name + " again.", first ? "gold" : "soft");
      }
      // battery: a nudge at half, a shout when it's now or never, and the walk home when it's flat
      const need = (far / ROVER.top) * 1.25;
      if (R.warned < 1 && this.roverBattery < ROVER.battery / 2) { R.warned = 1; if (far > 200 && this.roverBattery > need + 4) this.flash("Half the battery is gone.", "soft"); }
      if (R.warned < 2 && far > 300 && this.roverBattery < need + 2.5) { R.warned = 2; this.flash("Turn back now to make it to the rocket!", "bad"); }
      if (R.away && far < 46 && R.onGround) return this.roverBack(true);
      if (!live && R.onGround && Math.abs(R.vx) < 10) {
        R.deadT += d;
        if (R.deadT > 1.1) return this.roverBack(far < 90);
      }
    }

    // Leave the Moon again. The rocket sits on its tail until the engines lift it.
    relaunch() {
      if (this.state !== "parked") return;
      if (!this.fuelLeft()) { this.flash("No fuel left to leave the Moon", "bad"); return; }
      this.state = "flying";
      this.enginesOn = true;
      this.leaving = true;
      this.leaveT = 0;
      this.emit("liftoff", { moon: true });
      this.flash("Heading home!", "gold");
    }

    endEarly() {
      if (this.state === "roving") { this.roverBack(Math.abs(this.rover.x - this.rover.home) < 90); return this.finish(); }
      if (this.state === "parked") return this.finish();
      if (this.state === "flying" && this.inOrbit) return this.finish("In orbit!", "You left the rocket circling the Earth. A pickup ship is on its way for the crew.", true);
      if (this.state === "flying") this.finish("Flight ended", "You called it a day.", true);
    }

    // --- endings
    explode(title, detail) {
      if (this.state !== "flying") return;
      const debris = this.parts.map((p) => {
        const w = this.worldOf(p);
        return {
          type: p.type, side: p.side, addon: p.addon, x: w.x, y: w.y, angle: this.angle,
          vx: this.vel.x * 0.3 + (this.rand() - 0.5) * 520, vy: this.vel.y * 0.3 + (this.rand() - 0.85) * 380 * (this.moonSide ? -1 : 1),
          av: (this.rand() - 0.5) * 1000,
        };
      });
      this.state = "dead";
      this.endT = 2.4;
      this.pending = { title, detail, good: false };
      this.parts.forEach((p) => (p.firing = false));
      this.active = 0;
      this.emit("explode", { x: this.pos.x, y: this.pos.y, debris });
    }

    touchdown(moon) {
      this.state = "landed";
      this.vel = { x: 0, y: 0 };
      this.speed = 0;
      this.angVel = 0;
      this.parts.forEach((p) => (p.firing = false));
      this.active = 0;
      this.warp = 1;
      if (moon) {
        // not the end: the rocket waits on the Moon, and can lift off again for home
        this.state = "parked";
        this.enginesOn = false;
        this.moonVisits = (this.moonVisits || 0) + 1;
        this.moonLanded = true;
        this.moonCrates = this.crates;
        this.landX = this.pos.x;
        if (this.moonSpots.every((x) => Math.abs(x - this.landX) >= 200 * PX_PER_M)) this.moonSpots.push(this.landX);
        for (const sg of SIGHTS) this.moonNear = Math.min(this.moonNear, Math.abs(sg.x - this.landX) / PX_PER_M);
        if (!this.autoUsed) this.moonByHand = true;
        if (this.orbited) this.slingshot = true;
        this.maxAlt = MOON_ALT;
        if (this.sciBoxes && !this.sciZones.includes(MOON_ZONE)) { this.sciZones.push(MOON_ZONE); this.emit("sci", { zone: MOON_ZONE }); }
        this.endT = 4.5;
        this.pending = { title: "The Moon!", detail: "You landed on the Moon. Flag planted, footprints made.", good: true };
      } else {
        this.landed = true;
        this.landDist = Math.abs(this.pos.x - this.padX) / PX_PER_M;
        this.landCrates = this.crates;
        this.endT = 1.8;
        this.pending = this.moonLanded
          ? { title: "Home from the Moon!", detail: "All the way there and all the way back. Nobody has ever done better.", good: true }
          : { title: "Touchdown!", detail: "A soft landing, " + fmtAlt(this.landDist) + " from the launch pad. Everyone on board is thrilled.", good: true };
      }
      this.emit("land", { moon });
    }

    finish(title, detail, good) {
      if (this.state === "done") return;
      this.state = "done";
      this.warp = 1;
      this.result = title ? { title, detail, good } : this.pending;
      this.emit("done");
    }

    summary() {
      return {
        maxAlt: this.maxAlt, landed: this.landed, moonLanded: this.moonLanded, moonCrates: this.moonCrates,
        stars: this.starCount, starCoins: this.starCoins, sci: this.sciZones.slice(),
        stagesUsed: this.stagesUsed, stageAlt: this.stageAlt, partCount: this.startCount, fins: this.startFins,
        crateAlt1: this.crateAlt1, crateAlt2: this.crateAlt2, time: this.time,
        orbited: this.orbited, laps: this.laps, sideSpeed: this.sideMax, orbitSci: this.orbitSci,
        engines: this.startEngines, chutes: this.startChutes, handsAlt: this.handsAlt, byHand: !this.autoUsed, crateAlt4: this.crateAlt4,
        spaceTime: this.spaceTime, landDist: this.landed ? this.landDist : -1, landCrates: this.landed ? this.landCrates : 0,
        spread: this.minSpread, moonSpots: this.moonSpots.length, moonNear: this.moonNear, moonByHand: this.moonByHand, slingshot: this.slingshot,
        roverTrip: this.roverTrip, roverAir: this.roverAir, roverFumes: this.roverFumes, roverLost: this.roverDead,
        roverDist: this.roverDist, rocksFound: this.rocksFound, rocksHome: this.landed ? this.rocksLoaded : 0, sights: this.sights.slice(),
      };
    }

    // Real time in, game time out: quiet coasting is sped up.
    advance(dt, steer) {
      dt = Math.min(dt, 0.1);
      const n = Math.max(1, Math.ceil(dt * this.warp * 40));   // steps of 1/40 s or finer, so slow screens still fly in real time
      const d = (dt * this.warp) / n;
      for (let i = 0; i < n; i++) this.step(d, steer);
    }

    step(d, steer) {
      if (this.state === "done") return;
      if (this.state === "roving") return this.rove(d, steer);
      if (this.state === "parked") {
        // with no way to leave and nothing to drive, the flight wraps up by itself; otherwise it waits for the pilot
        if (!this.fuelLeft() && !this.canDrive()) { this.endT -= d; if (this.endT <= 0) this.finish(); }
        return;
      }
      if (this.state === "dead" || this.state === "landed") {
        this.endT -= d;
        if (this.endT <= 0) this.finish();
        return;
      }
      const parts = this.parts, com = this.com, vel = this.vel;
      const flying = this.state === "flying";
      if (flying) this.time += d;
      const alt = this.altitude();
      const rho = airAt(alt);

      // Below the Moon's pull and above the thick air: is this path a loop that stays up?
      const curve = clamp((TURN_ALT + 500 - alt) / 1000, 0, 1);   // the ground curves away... until the Moon takes over
      this.orbit = flying && this.hasLifted && curve >= 1 && alt > 8000 ? orbitOf(alt, vel.x, vel.y) : null;
      // (a loop already being ridden gets a little slack, so it doesn't flicker in and out on the edge of the band)
      if (this.orbit && this.inOrbit && this.orbit.peri >= ORBIT_LOW - 150 && this.orbit.apo <= ORBIT_HIGH + 100) this.orbit.stable = true;
      const stable = !!this.orbit && this.orbit.stable, snug = !!this.orbit && this.orbit.snug;
      // The moment the loop clears the air, the engines stop by themselves: a moment longer would fling you out of it.
      // If the loop is lopsided and reaches up into the Moon's pull, they stop once more when it has been evened out.
      // Once you've been in orbit the engines are yours again (to go to the Moon, or home), unless the loop goes lopsided.
      const clear = !!this.orbit && this.orbit.peri >= ORBIT_LOW + 200;
      if (this.orbit && this.orbit.peri >= ORBIT_LOW && this.orbit.apo > ORBIT_HIGH) this.cutArmed = true;
      if (clear && !this.orbitCut) {
        if (this.cutArmed && this.enginesOn && this.active > 0) {
          this.enginesOn = false;
          this.flash(stable ? "Orbit speed! Engines off." : "Orbit speed, but the loop swings too high. Even it out!", "gold");
        }
        this.orbitCut = true;
      } else if (!this.orbit || this.orbit.peri < ORBIT_LOW - 1000) this.orbitCut = false;
      // braking out of an orbit on purpose? Then the pilot is going home, and the orbit mark keeps quiet
      if (stable) this.goingHome = false;
      else if (this.wasStable && this.active > 0 && Math.sin(this.angle * DEG) * vel.x - Math.cos(this.angle * DEG) * vel.y < 0) this.goingHome = true;
      if (snug && !this.wasSnug && this.cutArmed && this.enginesOn && this.active > 0) { this.enginesOn = false; this.flash("That's a clean loop. Engines off.", "gold"); }
      this.wasStable = stable; this.wasSnug = snug;
      if (this.orbit) this.sideMax = Math.max(this.sideMax, Math.abs(vel.x) / PX_PER_M);

      // the flight computer, if there is one and it's switched on
      const G = (this.guide = this.guidance(alt, rho));
      if (this.computer && this.auto !== "off" && flying && this.hasLifted) {
        if (steer) this.heldAngle = this.angle;     // the pilot's hands always win
        else {
          let target = this.heldAngle;
          if (this.auto === "brake") target = G.retro;
          if (this.auto === "land") {
            // fight the motion while high up, stand up straight close to the ground
            const lean = G.dist < 400 || this.speed < 60 ? 12 : G.dist < 1500 ? 45 : 180;
            target = G.upright + clamp(wrapDeg((G.v > 0 ? G.retro : G.upright) - G.upright), -lean, lean);
          }
          let toOrbit = false;
          if (this.auto === "orbit") {
            // straight up until the coast will top out in the orbit band; lean over on the way; then burn sideways
            toOrbit = true;
            if (!G.thrust && this.decouplers > 0 && this.hasLifted && alt > 200) return this.stage();   // let go of a dry stage
            if (this.inOrbit || (this.orbit && this.orbit.snug)) { target = this.heldAngle = G.retro + 180; toOrbit = false; }   // nose first, round and round
            else if (G.orbitAim) { target = G.orbitAim.angle; this.enginesOn = Math.abs(wrapDeg(target - this.angle)) < 25; }
            else if (vel.y > 0 && alt < ORBIT_LOW - 2500 && this.maxAlt > 3000) {
              this.auto = "land"; toOrbit = false;
              this.flash("Computer: can't make orbit. Landing instead.", "soft");
            } else {
              this.peakT -= d;
              if (this.peakT <= 0) { this.peakT = 0.1; this.peakNow = this.coastPeak(); }
              this.enginesOn = alt < 2500 || this.peakNow < ORBIT_LOW + 5000;
              target = alt > 13000 && !this.enginesOn ? (Math.sin(this.heldAngle * DEG) < 0 ? -90 : 90) : G.upright;
            }
          }
          // coming home from orbit starts with a burn against the motion, until the loop dips well into the air
          const deorbit = this.auto === "land" && !!this.orbit && this.orbit.peri > 11000 && Math.abs(vel.x) > 800 && rho < 0.02;
          if (deorbit) target = G.retro;
// in air it grips harder: falling tail-first, the fins are trying to turn the rocket round
          const grip = rho > 0.02 && !this.chuteOut ? 6 : 20;
          // with a parachute still packed, fall nose-first: that's the way the air wants the rocket to point
          if (this.auto === "land" && G.v > 0 && this.chutes && !this.moonSide && !this.chuteOut && this.speed > 100) target = G.retro + 180;
          steer = clamp(wrapDeg(target - this.angle) / grip - this.angVel / (grip * 3 + 20), -1, 1);
          if (deorbit) {
            if (!G.thrust && this.decouplers > 0) return this.stage();
            this.enginesOn = Math.abs(wrapDeg(target - this.angle)) < 15;
            this.deorbiting = true;
          } else if (this.deorbiting) { this.deorbiting = false; this.enginesOn = false; }
          else if (toOrbit) { /* engines already set above */ }
          else if (this.auto === "land" && G.v > 0) {
            if (this.chutes && !this.moonSide) {
              // coming in hot it opens the parachute as soon as the air is thick enough; otherwise it waits until lower down
              if (!this.chuteOut && alt < CHUTE_ALT && (alt < 2500 || this.speed > 600)) this.deployChute();
            } else {
              if (!G.thrust && this.decouplers > 0 && (this.moonSide || alt < 4000)) return this.stage();   // let go of a dry stage
// Falling tail-first through thick air, fins try to flip the rocket over. Past a certain speed they win,
              // so the computer brakes early to stay under it, long before the landing burn is due.
              // How fast is too fast depends on the rocket: strong steering (gyros) raises it, big fins lower it.
              const q = (this.speed * this.speed * rho) / 1e5;
              const turn = (120 + 25 * this.fins * (0.3 + 0.7 * rho) + 90 * this.gyros) / Math.max(1, Math.sqrt(this.mass() / 6));
              const cap = this.stab > 0.05 ? clamp((AUTO_HOLD * turn) / (5.6 * this.stab), 1.2, 4) : 4;
              const tooFast = q > (this.enginesOn ? cap * 0.7 : cap);
              const due = G.need > G.dist - 60 - G.v * 0.15;
              this.enginesOn = Math.abs(wrapDeg(target - this.angle)) < (due ? 30 : 15) && G.v > 30 && (tooFast || due);
            }
          }
        }
      }

      // which motors fire, and what they drink
      const segFuel = new Array(this.nseg).fill(0);
      for (const p of parts) if (p.fuel > 0) segFuel[p.seg] += p.fuel;
      const burn = {};
      let thrust = 0, torque = 0, active = 0;
      for (const p of parts) {
        p.firing = false;
        if (!flying || !canFire(p, this.map)) continue;
        const def = PARTS[p.type];
        let f;
        if (isSolid(p.type)) {
          if (p.solid <= 0) continue;
          p.solid = Math.max(0, p.solid - d / def.time);
          for (let k = 1; k < lenOf(p.type); k++) { const q = this.map.get(key(p.c, p.r - k)); if (q) q.solid = p.solid; }   // a long booster burns down as one
          f = def.thrust;
        } else {
          if (!this.enginesOn || segFuel[p.seg] <= 0.01) continue;
          burn[p.seg] = (burn[p.seg] || 0) + def.burn * d;
          f = def.thrust * (p.type === "vac" ? 0.35 + 0.65 * (1 - rho) : 1);
        }
        p.firing = true;
        p.power = f / 1800;
        thrust += f;
        torque -= (p.c - com.c) * f;
        active++;
      }
      for (const seg in burn) {
        const tot = segFuel[seg];
        const take = Math.min(tot, burn[seg]);
        for (const p of parts) if (p.fuel > 0 && p.seg == seg) p.fuel = Math.max(0, p.fuel - (take * p.fuel) / tot);
      }
      this.active = active;
      let left = 0;
      for (const p of parts) left += p.fuel + p.solid * 30;
      this.fuelFrac = this.startFuel ? left / this.startFuel : 0;

      // forces
      const m = this.mass();
      const g = gravityAt(alt);
      const th = this.angle * DEG;
      const dir = { x: Math.sin(th), y: -Math.cos(th) };
      vel.x += (dir.x * thrust / m) * d;
      vel.y += (dir.y * thrust / m + g) * d;
      if (curve > 0 && this.hasLifted) {
        // the two things that make an orbit: sideways speed lifts you, and climbing trades sideways speed away
        const rr = (PLANET_R + alt) * PX_PER_M, vx = vel.x;
        vel.y -= ((curve * vx * vx) / rr) * d;
        vel.x *= 1 + curve * (rr / (rr - vel.y * d) - 1);     // written this way, a coasting loop keeps its shape lap after lap
        this.theta += (vx * d) / rr;
        this.padX += vx * d * (1 - (PLANET_R * PX_PER_M) / rr);
        if (this.pos.x - this.padX > AROUND / 2) this.padX += AROUND;
        else if (this.pos.x - this.padX < -AROUND / 2) this.padX -= AROUND;
      }
      // in orbit: the loop stays up and nothing is pushing
      const inOrbit = stable && active === 0;
      if (inOrbit && !this.inOrbit) {
        if (!this.orbited) {
          this.orbited = true;
          this.lap0 = this.theta;
          this.emit("orbit");
          this.flash("You're in orbit!", "gold");
          if (this.sciBoxes && !this.orbitSci) { this.orbitSci = true; this.emit("sci", { zone: "orbit" }); }
        }
      }
      this.inOrbit = inOrbit;
      if (inOrbit) this.minSpread = Math.min(this.minSpread, this.orbit.apo - this.orbit.peri);
      if (inOrbit) this.cutArmed = false;
      if (this.orbited && inOrbit) {
        const laps = Math.floor(Math.abs(this.theta - this.lap0) / (2 * Math.PI));
        if (laps > this.laps) { this.laps = laps; this.emit("lap", { laps }); this.flash(laps === 1 ? "Once around the world!" : laps + " times around the world!", "gold"); }
      }
      if (this.chuteOut) this.chuteOpen = Math.min(1, this.chuteOpen + d * 1.4);
      let speed = Math.hypot(vel.x, vel.y);
      const cd = this.cd + CHUTE_CD * this.chutes * this.chuteOpen;
      if (speed > 0.1) {
        const slow = 1 / (1 + (cd * rho * DRAG_K / m) * speed * d);
        vel.x *= slow; vel.y *= slow; speed *= slow;
      }

      // turning
      let stress = 0;
      if (this.hasLifted) {
        const finGrip = this.fins * (0.3 + 0.7 * rho);
        let aa = (torque / this.inertia) * 0.6;
        aa += (steer * (120 + 25 * finGrip + 90 * this.gyros)) / Math.max(1, Math.sqrt(m / 6));
        let damp = 1.2 + finGrip * 0.5 + this.gyros * 0.8;
        if (speed > 30) {
          const phi = Math.atan2(vel.x, -vel.y) / DEG;
          const aoa = wrapDeg(phi - this.angle);
          const q = (speed * speed * rho) / 1e5;
          aa += this.stab * Math.sin(aoa * DEG) * q * 40 * (1 - this.chuteOpen);
          this.noiseT -= d;
          if (this.noiseT <= 0) { this.noiseTarget = this.rand() * 2 - 1; this.noiseT = 0.2 + this.rand() * 0.4; }
          this.noise = mix(this.noise, this.noiseTarget, Math.min(1, d * 3));
          aa += this.noise * q * (this.fins ? 4 : 10);
          stress = Math.abs(Math.sin(aoa * DEG)) * q;
          if (this.chuteOpen > 0.1) {
            // hang under the canopy, tail first
            aa += clamp(wrapDeg(phi + 180 - this.angle) / 40, -1, 1) * 520 * this.chuteOpen;
            damp += 4 * this.chuteOpen;
            stress = 0;
          }
        }
        this.angVel += aa * d;
        this.angVel *= Math.exp(-damp * d);
        this.angle += this.angVel * d;
      }

      this.pos.x += vel.x * d;
      this.pos.y += vel.y * d;
      this.speed = speed;

      // the ground, and the Moon's ground
      let lowest = -Infinity, highest = Infinity;
      for (const p of parts) {
        const y = this.worldOf(p).y;
        if (y + 15 > lowest) lowest = y + 15;
        if (y - 15 < highest) highest = y - 15;
      }
      if (lowest > 0) {
        if (!this.hasLifted) {
          this.pos.y -= lowest;
          vel.x = 0; vel.y = Math.min(vel.y, 0);
          this.speed = Math.abs(vel.y);
        } else if (speed < this.safeSpeed() && Math.abs(wrapDeg(this.angle)) < (this.legs >= 2 ? 35 : 25)) {
          this.pos.y -= lowest;
          this.alt = this.altitude();
          return this.touchdown(false);
        } else {
          return this.explode("Boom!", this.chutes && !this.chuteOut ? "You forgot the parachute! Press P on the way down." : "Met the ground a little too fast.");
        }
      }
      if (this.moonSide && !this.leaving) this.landX = this.pos.x;   // the ground levels out under wherever you're coming down
      if (this.leaving) {
        if (highest < this.moonY) {
          // still standing on the Moon
          this.pos.y += this.moonY - highest;
          vel.x = 0; vel.y = Math.max(vel.y, 0);
          this.speed = Math.abs(vel.y);
          this.angVel = 0;
          this.leaveT = active ? 0 : this.leaveT + d;
          if (this.leaveT > 1.2) { this.state = "parked"; this.leaving = false; this.enginesOn = false; this.flash(this.fuelLeft() ? "Engines off. Still on the Moon." : "Out of fuel. You're staying on the Moon!", "soft"); return; }
        } else if (highest > this.moonY + 24) this.leaving = false;
      } else if (this.moonSide && highest < this.moonY) {
        if (speed < this.safeSpeed() && Math.abs(wrapDeg(this.angle - 180)) < (this.legs >= 2 ? 35 : 25)) {
          this.pos.y += this.moonY - highest;
          this.alt = this.altitude();
          return this.touchdown(true);
        }
        return this.explode("New crater!", this.fuelLeft() ? "You hit the Moon too fast. Turn your engines toward it and slow right down." : "Out of fuel above the Moon, with nothing left to slow down. Bring more for the landing.");
      }

      const now = this.altitude();
      this.alt = now;
      if (now > 3) this.hasLifted = true;
      if (now > this.maxAlt) this.maxAlt = Math.min(now, MOON_ALT);
      if (this.crates >= 1) this.crateAlt1 = Math.max(this.crateAlt1, now);
      if (this.crates >= 2) this.crateAlt2 = Math.max(this.crateAlt2, now);
      if (this.crates >= 4) this.crateAlt4 = Math.max(this.crateAlt4, now);
      if (flying && this.hasLifted) {
        if (steer) this.steered = true;
        if (this.auto !== "off") this.autoUsed = true;
        if (!this.steered && !this.autoUsed) this.handsAlt = Math.max(this.handsAlt, Math.min(now, MOON_ALT));
        if (!this.moonSide && now >= 8000) this.spaceTime += d;
      }

      const z = zoneAt(now);
      if (z > this.zone) {
        this.zone = z;
        this.emit("zone", { zone: z });
        this.flash("Reached " + ZONES[z].name + "!", "gold");
      }
      if (this.hasLifted && this.sciBoxes && !this.sciZones.includes(z)) {
        this.sciZones.push(z);
        this.emit("sci", { zone: z });
      }
      if (!this.moonSide && now >= TURN_ALT) {
        this.moonSide = true;
        this.emit("pull");
      } else if (this.moonSide && now < TURN_ALT - 200) {
        this.moonSide = false;
        this.emit("homeward");
      }

      // stars to grab on the way up
      const ahead = Math.max(1100, speed * 1.4);
      while (vel.y < 0 && this.nextStar * PX_PER_M < now * PX_PER_M + ahead && this.nextStar < TURN_ALT - 1500) {
        const a = this.nextStar;
        const spread = 110 + Math.min(240, a * 0.05);
        const t = speed > 1 ? Math.min(2, (a - now) * PX_PER_M / speed) : 0;
        this.stars.push({
          x: this.pos.x + vel.x * t * 0.5 + (this.rand() * 2 - 1) * spread, y: this.cap0 - a * PX_PER_M,
          coins: a >= 8000 ? 6 : 3, got: false, seed: Math.floor(this.rand() * 1e6),
        });
        this.nextStar += 200 + a * 0.07 + this.rand() * (160 + a * 0.05);
      }
      for (const s of this.stars) {
        if (s.got || Math.abs(s.y - this.pos.y) > 400) continue;
        for (const p of parts) {
          const w = this.worldOf(p);
          if ((w.x - s.x) ** 2 + (w.y - s.y) ** 2 < 44 * 44) { this.takeStar(s); break; }
        }
      }

      // ways to break
      if (this.hasLifted && Math.abs(this.angVel) > 720)
        return this.explode("Spun apart!", "It spun so fast it came to pieces. Try fins, or even out your engines.");
      if (this.hasLifted && speed > 200 && stress > 5)
        return this.explode("Torn apart!", "Flying sideways through thick air rips rockets in half. Add fins, and steer gently.");

      // ways the flight ends quietly
      const fuel = this.fuelLeft();
      if (!this.hasLifted && !fuel) {
        this.padT += d;
        if (this.padT > 1.5) return this.finish("Never left the pad", "Not enough push for all that weight. Add engines or take some weight off.", false);
      }
      // (over the Moon the fall always plays out: a slow one can still be a landing)
      if (this.inOrbit && !fuel) {
        // nothing left to come down with: ride one lap, then the flight is over
        if (this.laps >= 1) return this.finish("In orbit!", "Round and round with empty tanks. A pickup ship is on its way for the crew.", true);
        this.fallT = 0;
      } else if (this.hasLifted && !fuel && !this.moonSide && vel.y > 0 && !this.chutes) {
        this.fallT += d;
        if (this.fallT > 2.5) return this.finish("Out of fuel", "The engines are dry and you're coming back down.", true);
      } else this.fallT = 0;

      // speed up the long quiet stretches
      let want = 1;
      if (this.hasLifted && active === 0) {
        if (this.chuteOpen > 0.5) want = now > 400 ? 8 : now > 40 ? 3 : 1;
        else if (this.moonSide) want = now < MOON_ALT - (fuel ? 2500 : 500) ? 4 : 1;
        else if (vel.y < 0) want = now > 8000 ? 6 : now > 1500 ? 4 : 1;
        else want = now > 3000 ? 5 : 1;
        if (this.inOrbit) want = fuel ? 12 : 30;
        // nearly an orbit, skimming the air: it takes many laps to come down, so hurry them along
        else if (this.orbit && this.orbit.peri > 9000 && active === 0 && Math.abs(vel.x) > 1200 && alt > 13000) want = fuel ? 8 : 30;
        // near the top of a climb that could become an orbit, slow down: this is where the sideways burn goes
        else if (G.orbitAim && (this.auto === "orbit" || Math.abs(wrapDeg(this.angle)) > 30)) want = Math.min(want, 2);
      }
      this.warp = want > this.warp ? Math.min(want, this.warp + d) : want;
    }
  }

  // ------------------------------------------------------------
  // What a flight pays
  // ------------------------------------------------------------
  function rewards(sum, save) {
    const lines = [];
    const newBest = sum.maxAlt > save.best;
    if (newBest) lines.push(["New height record", Math.max(1, Math.floor((sum.maxAlt - save.best) / 40))]);
    if (sum.stars) lines.push([sum.stars + " star" + (sum.stars > 1 ? "s" : "") + " grabbed", sum.starCoins]);
    for (const z of sum.sci) {
      const first = !save.sci[z];
      lines.push(["Science: " + ZONES[z].name + (first ? " (first time!)" : ""), ZONES[z].sci * (first ? 3 : 1)]);
    }
    if (sum.landed) lines.push(["Safe landing", 10]);
    if (sum.moonLanded) lines.push(["Moon landing", 50]);
    if (sum.moonLanded && sum.landed) lines.push(["Home from the Moon", 100]);
    if (sum.orbitSci) lines.push(["Science: Orbit" + (save.sci.orbit ? "" : " (first time!)"), 60 * (save.sci.orbit ? 1 : 3)]);
    if (sum.orbited) lines.push(["Reached orbit", 40]);
    if (sum.laps) lines.push([sum.laps + " lap" + (sum.laps > 1 ? "s" : "") + " of the Earth", 15 * Math.min(sum.laps, 4)]);
    if (sum.orbited && sum.landed) lines.push(["Home from orbit", 60]);
    const finds = save.finds || {};
    if (sum.rocksHome) lines.push([sum.rocksHome + " Moon rock" + (sum.rocksHome > 1 ? "s" : "") + " brought home", 15 * sum.rocksHome]);
    const onSpot = (sum.rocksFound || 0) - (sum.rocksHome || 0);
    if (onSpot > 0) lines.push([onSpot + " Moon rock" + (onSpot > 1 ? "s" : "") + " studied on the spot", 5 * onSpot]);
    for (const id of sum.sights || []) {
      const sg = SIGHTS.find((o) => o.id === id);
      if (sg && !finds[id]) lines.push(["Found " + sg.name, sg.coins]);
    }
    sum = Object.assign({}, sum, { sightsTotal: new Set(Object.keys(finds).concat(sum.sights || [])).size });
    const missions = MISSIONS.filter((ms) => !save.done[ms.id] && ms.test(sum));
    for (const ms of missions) lines.push(["Mission: " + ms.name, ms.coins]);
    return { lines, missions, newBest, total: lines.reduce((s, l) => s + l[1], 0) };
  }

  const Sim = {
    S, COLS, ROWS, SMALL, PX_PER_M, G0, TURN_ALT, MOON_ALT, MOON_G, SAFE_SPEED, BIG_COST, DEG,
    PARTS, ORDER, FREE, ZONES, MOON_ZONE, MISSIONS,
    clamp, mix, wrapDeg, rot, fmtAlt, airAt, gravityAt, zoneAt, inSmall,
    CHUTE_ALT, AUTO, HOSTS, ROVER, SIGHTS, MOON_CELL, moonCell, moonGroundAt, PLANET_R, ORBIT_LOW, ORBIT_HIGH, orbitOf, cleanAddons, emptyGrid, starterDesign, validGrid, familyOf, subsOf, lenOf, footprint, eraseAt, fits, placeAt, cleanLong, indexCells, seamKey, cleanSeams, migrate, sideOf, analyze, partMass, rewards, Flight,
  };
  if (typeof module !== "undefined" && module.exports) module.exports = Sim;
  else root.Sim = Sim;
})(typeof window !== "undefined" ? window : globalThis);
