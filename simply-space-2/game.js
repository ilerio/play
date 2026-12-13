// Simply Space 2 - the sketchbook space program.
// Build a rocket in the workshop, fly it, earn coins, buy better parts, land on the Moon.
(function () {
  "use strict";
  const sk = Sketch, C = Art.C;
  const { PARTS, ORDER, ZONES, MISSIONS, COLS, ROWS, S, PX_PER_M, TURN_ALT, MOON_ALT, BIG_COST, DEG, clamp, mix, fmtAlt } = Sim;
  let W = 960, H = 600;   // the drawing space: wide normally, tall when the screen is held upright
  const PI = Math.PI;

  // ------------------------------------------------------------
  // Canvas
  // ------------------------------------------------------------
  const cv = document.getElementById("game");
  const ctx = cv.getContext("2d");
  let SC = 1, layers = {}, grainPattern = null, cursor = "default";

  // The view. Normally the whole 960 x 600 scene fits the window. On an upright screen the workshop
  // keeps its wide layout and is seen through a camera you can slide and pinch (view.pan), with tabs
  // along the bottom; the flight and results screens lay themselves out tall instead.
  const BAR = 54;
  const PAGES = [["Parts", 153], ["Build", 480], ["Launch", 797]];
  const view = { pan: false, x: 0, y: 0, z: 1, base: 1, cw: 960, ch: 600, goal: null, home: 480, key: "" };
  const winW = () => view.cw / (view.base * view.z);
  const winH = () => (view.ch - (view.pan ? BAR : 0)) / (view.base * view.z);
  function clampView() {
    if (!view.pan) return;
    view.z = clamp(view.z, Math.min(1, view.cw / W / view.base), Math.max(1.2, 2.6 / view.base));
    const ww = winW(), wh = winH();
    view.x = ww >= W ? (W - ww) / 2 : clamp(view.x, 0, W - ww);
    view.y = wh >= H ? (H - wh) / 2 : clamp(view.y, 0, H - wh);
  }
  function gotoPage(i) { view.goal = PAGES[i][1]; view.home = PAGES[i][1]; }
  function applyView() { const k = SC * view.z; ctx.setTransform(k, 0, 0, k, -view.x * k, -view.y * k); }

  function resize() {
    const dpr = Math.min(window.devicePixelRatio || 1, 2);
    const vw = Math.max(50, window.innerWidth), vh = Math.max(50, window.innerHeight);
    const tall = vh > vw * 1.25, pan = tall && !!(scene && scene.pan);
    const key = [tall, pan, vw, vh, dpr].join();
    if (key === view.key) return;
    if (view.pan) view.home = view.x + winW() / 2;
    view.key = key;
    view.pan = pan; view.x = 0; view.y = 0; view.z = 1; view.goal = null;
    let cw = vw, ch = vh;
    if (!tall) {
      W = 960; H = 600;
      const s = Math.min(vw / W, vh / H);
      cw = Math.floor(W * s); ch = Math.floor(H * s);
      view.base = cw / W;
    } else if (pan) {
      W = 960; H = 600;
      view.base = Math.min((vh - BAR) / H, vw / 332);
    } else {
      W = 440; H = Math.round((W * vh) / vw);
      view.base = vw / W;
    }
    view.cw = cw; view.ch = ch;
    cv.style.width = cw + "px";
    cv.style.height = ch + "px";
    const pw = Math.max(320, Math.round(cw * dpr)), ph = Math.round((pw * ch) / cw);
    if (cv.width !== pw || cv.height !== ph) { cv.width = pw; cv.height = ph; }
    SC = (pw / cw) * view.base;
    sk.setQuality(clamp(Math.ceil(SC), 2, 3));
    layers = {};
    if (pan) { view.x = view.home - winW() / 2; clampView(); }
  }
  window.addEventListener("resize", resize);
  window.addEventListener("orientationchange", () => setTimeout(resize, 250));
  if (window.visualViewport) window.visualViewport.addEventListener("resize", resize);

  // Full screen, where the browser allows it.
  const rootEl = document.documentElement;
  const fullReq = rootEl.requestFullscreen || rootEl.webkitRequestFullscreen;
  const isFull = () => !!(document.fullscreenElement || document.webkitFullscreenElement);
  function fullscreen() {
    if (!fullReq || isFull()) return;
    try { Promise.resolve(fullReq.call(rootEl)).catch(() => {}); } catch {}
  }

  // ------------------------------------------------------------
  // Input
  // ------------------------------------------------------------
  const mouse = { x: -1, y: -1, down: false, right: false, clicked: false, rclicked: false };
  const clicks = [];   // presses wait here so that none is lost when frames are slow
  const fingers = new Map();
  const keys = new Set(), pressed = new Set();
  // Touch screens: no hovering and no keys, so buttons grow, key hints go, and presses on the
  // workshop grid wait for the finger to lift, with a magnifying glass showing what is under it.
  let touch = !!(window.matchMedia && window.matchMedia("(pointer: coarse)").matches);
  let tapZone = null, aim = null;
  const inZone = (p) => !!tapZone && p.x >= tapZone.x && p.x < tapZone.x + tapZone.w && p.y >= tapZone.y && p.y < tapZone.y + tapZone.h;

  function scr(e) {
    const b = cv.getBoundingClientRect();
    return { sx: e.clientX - b.left, sy: e.clientY - b.top };
  }
  function local(e) {
    const q = scr(e), k = view.base * view.z;
    return { x: view.x + q.sx / k, y: view.y + q.sy / k };
  }

  // With the camera (view.pan): a press that doesn't move is a tap, one that moves slides the view,
  // two fingers slide and pinch. Each finger down is kept here.
  const touches = new Map();
  let pinch = null;
  function pinchNow() {
    const [a, b] = [...touches.values()];
    return { d: Math.max(20, Math.hypot(a.sx - b.sx, a.sy - b.sy)), mx: (a.sx + b.sx) / 2, my: (a.sy + b.sy) / 2 };
  }
  function barRects() {
    const g = 6, w = (view.cw - 84 - g * 4) / 3;
    return PAGES.map((p, i) => ({ x: g + i * (w + g), y: view.ch - BAR + 6, w, h: BAR - 12 }));
  }

  cv.addEventListener("pointerdown", (e) => {
    const p = local(e), q = scr(e), finger = e.pointerType === "touch";
    if (finger) touch = true; else if (e.pointerType === "mouse") touch = false;
    mouse.x = p.x; mouse.y = p.y;
    Snd.wake();
    e.preventDefault();
    if (view.pan && e.button !== 2) {
      if (q.sy >= view.ch - BAR) {
        const i = barRects().findIndex((r) => q.sx >= r.x - 3 && q.sx < r.x + r.w + 3);
        if (i >= 0) { gotoPage(i); Snd.click(); }
        if (finger) { mouse.x = -1; mouse.y = -1; }
        return;
      }
      if (finger || !inZone(p)) {
        try { cv.setPointerCapture(e.pointerId); } catch {}
        view.goal = null;
        touches.set(e.pointerId, { sx: q.sx, sy: q.sy, x0: q.sx, y0: q.sy, mode: "tap" });
        if (touches.size >= 2) {
          aim = null;
          for (const t of touches.values()) t.mode = "pan";
          const g = pinchNow(), k = view.base * view.z;
          pinch = { d: g.d, z: view.z, lx: view.x + g.mx / k, ly: view.y + g.my / k };
        } else if (finger && inZone(p)) { touches.get(e.pointerId).mode = "aim"; aim = e.pointerId; }
        return;
      }
    }
    if (finger && inZone(p)) {
      if (aim === null) aim = e.pointerId;
      try { cv.setPointerCapture(e.pointerId); } catch {}
      return;
    }
    if (e.button === 2) { mouse.right = true; clicks.push({ x: p.x, y: p.y, right: true }); }
    else { mouse.down = true; clicks.push(p); }
    fingers.set(e.pointerId, p);
    try { cv.setPointerCapture(e.pointerId); } catch {}
  });
  cv.addEventListener("pointermove", (e) => {
    const t = touches.get(e.pointerId);
    if (t) {
      const q = scr(e);
      if (pinch && touches.size >= 2) {
        t.sx = q.sx; t.sy = q.sy;
        const g = pinchNow();
        view.z = (pinch.z * g.d) / pinch.d;
        clampView();
        const k = view.base * view.z;
        view.x = pinch.lx - g.mx / k; view.y = pinch.ly - g.my / k;
        clampView();
        return;
      }
      if (t.mode === "tap" && Math.hypot(q.sx - t.x0, q.sy - t.y0) > 9) t.mode = "pan";
      if (t.mode === "pan") {
        const k = view.base * view.z;
        view.x -= (q.sx - t.sx) / k; view.y -= (q.sy - t.sy) / k;
        clampView();
      }
      t.sx = q.sx; t.sy = q.sy;
      if (t.mode !== "aim") return;
    }
    const p = local(e);
    mouse.x = p.x; mouse.y = p.y;
    if (fingers.has(e.pointerId)) fingers.set(e.pointerId, p);
  });
  const lift = (e) => {
    const t = touches.get(e.pointerId);
    if (t) {
      touches.delete(e.pointerId);
      const p = local(e);
      if (e.type === "pointerup" && (t.mode === "tap" || (t.mode === "aim" && aim === e.pointerId && inZone(p)))) clicks.push(p);
      if (aim === e.pointerId) aim = null;
      pinch = null;
      for (const o of touches.values()) o.mode = "pan";
      if (!touches.size && e.pointerType === "touch") { mouse.x = -1; mouse.y = -1; }
      return;
    }
    if (e.pointerId === aim) {
      aim = null;
      const p = local(e);
      if (e.type === "pointerup" && inZone(p)) clicks.push(p);
      if (!fingers.size) { mouse.x = -1; mouse.y = -1; }
      return;
    }
    fingers.delete(e.pointerId);
    if (e.button === 2) mouse.right = false;
    else mouse.down = false;
    if (!fingers.size) { mouse.down = false; mouse.right = false; if (e.pointerType === "touch" && aim === null) { mouse.x = -1; mouse.y = -1; } }
  };
  cv.addEventListener("pointerup", lift);
  cv.addEventListener("pointercancel", lift);
  cv.addEventListener("wheel", (e) => {
    if (!view.pan) return;
    e.preventDefault();
    view.goal = null;
    view.x += (e.deltaX + e.deltaY) / (view.base * view.z);
    clampView();
  }, { passive: false });
  cv.addEventListener("contextmenu", (e) => e.preventDefault());

  const keyName = (e) => (e.key === " " ? "space" : e.key.toLowerCase());
  window.addEventListener("keydown", (e) => {
    const k = keyName(e);
    if (["space", "arrowleft", "arrowright", "arrowup", "arrowdown"].includes(k)) e.preventDefault();
    keys.add(k);
    if (!e.repeat) pressed.add(k);
    Snd.wake();
  });
  window.addEventListener("keyup", (e) => keys.delete(keyName(e)));
  window.addEventListener("blur", () => { keys.clear(); fingers.clear(); touches.clear(); pinch = null; aim = null; mouse.down = false; mouse.right = false; });

  const over = (x, y, w, h) => mouse.x >= x && mouse.x < x + w && mouse.y >= y && mouse.y < y + h;
  function held(x, y, w, h) {
    for (const p of fingers.values()) if (p.x >= x && p.x < x + w && p.y >= y && p.y < y + h) return true;
    return false;
  }

  // ------------------------------------------------------------
  // Saving
  // ------------------------------------------------------------
  const KEY = "simplyspace2.save";
  function freshSave() {
    return { coins: 0, best: 0, owned: Sim.FREE.slice(), big: false, design: Sim.starterDesign(), seams: [], addons: {}, done: {}, sci: {}, moon: 0, finds: {}, flights: 0, mute: false, sel: "tank", placed: false, blueprints: [null, null, null, null] };
  }
  function loadSave() {
    try {
      const s = JSON.parse(localStorage.getItem(KEY));
      if (s && Sim.validGrid(s.design) && Array.isArray(s.owned)) {
        const out = Object.assign(freshSave(), s);
        if (!Array.isArray(out.seams)) out.seams = [];
        if (!out.addons || typeof out.addons !== "object" || Array.isArray(out.addons)) out.addons = {};
        // four saved designs; anything that isn't a proper one becomes an empty slot
        const kept = Array.isArray(out.blueprints) ? out.blueprints : [];
        out.blueprints = [0, 1, 2, 3].map((i) => {
          const b = kept[i];
          if (!b || !Sim.validGrid(b.design)) return null;
          return { design: b.design, seams: Array.isArray(b.seams) ? b.seams : [], addons: b.addons && typeof b.addons === "object" && !Array.isArray(b.addons) ? b.addons : {} };
        });
        // decouplers used to fill a square; now they are bands between squares
        if (out.design.some((row) => row.includes("decoupler"))) {
          const m = Sim.migrate(out.design);
          out.design = m.grid; out.seams = m.seams; out.moved = m.lost ? "lost" : "ok";
        }
        return out;
      }
    } catch {}
    return freshSave();
  }
  function persist() {
    try { localStorage.setItem(KEY, JSON.stringify(save)); } catch {}
  }
  let save = loadSave();

  // ------------------------------------------------------------
  // Sound: a few synth blips and a rumble, no files
  // ------------------------------------------------------------
  const Snd = (() => {
    let ac = null, master, engGain, engFilter, buf;
    function wake() {
      if (ac) { if (ac.state === "suspended") ac.resume(); return; }
      try {
        ac = new (window.AudioContext || window.webkitAudioContext)();
        master = ac.createGain();
        master.gain.value = save.mute ? 0 : 0.5;
        master.connect(ac.destination);
        buf = ac.createBuffer(1, ac.sampleRate * 2, ac.sampleRate);
        const d = buf.getChannelData(0);
        for (let i = 0; i < d.length; i++) d[i] = Math.random() * 2 - 1;
        const src = ac.createBufferSource();
        src.buffer = buf; src.loop = true;
        engFilter = ac.createBiquadFilter(); engFilter.type = "lowpass"; engFilter.frequency.value = 400;
        engGain = ac.createGain(); engGain.gain.value = 0;
        src.connect(engFilter); engFilter.connect(engGain); engGain.connect(master);
        src.start();
      } catch { ac = null; }
    }
    function tone(freq, dur, type, vol, to, delay) {
      if (!ac) return;
      const t = ac.currentTime + (delay || 0);
      const o = ac.createOscillator(), g = ac.createGain();
      o.type = type || "sine";
      o.frequency.setValueAtTime(freq, t);
      if (to) o.frequency.exponentialRampToValueAtTime(to, t + dur);
      g.gain.setValueAtTime(vol || 0.2, t);
      g.gain.exponentialRampToValueAtTime(0.001, t + dur);
      o.connect(g); g.connect(master);
      o.start(t); o.stop(t + dur + 0.02);
    }
    function noise(dur, vol, freq, type, to) {
      if (!ac) return;
      const t = ac.currentTime;
      const src = ac.createBufferSource(), f = ac.createBiquadFilter(), g = ac.createGain();
      src.buffer = buf;
      f.type = type || "lowpass";
      f.frequency.setValueAtTime(freq || 800, t);
      if (to) f.frequency.exponentialRampToValueAtTime(to, t + dur);
      g.gain.setValueAtTime(vol || 0.3, t);
      g.gain.exponentialRampToValueAtTime(0.001, t + dur);
      src.connect(f); f.connect(g); g.connect(master);
      src.start(t, Math.random()); src.stop(t + dur + 0.02);
    }
    return {
      wake,
      setMute(m) { if (master) master.gain.value = m ? 0 : 0.5; },
      engine(level) {
        if (!ac) return;
        engGain.gain.setTargetAtTime(Math.min(1, level) * 0.5, ac.currentTime, 0.08);
        engFilter.frequency.setTargetAtTime(300 + Math.min(1, level) * 500, ac.currentTime, 0.1);
      },
      click() { tone(520, 0.05, "triangle", 0.1); },
      place() { noise(0.05, 0.16, 2600, "highpass"); tone(640, 0.04, "triangle", 0.06); },
      erase() { noise(0.09, 0.14, 1400, "bandpass"); },
      buy() { tone(660, 0.1, "triangle", 0.16); tone(990, 0.2, "triangle", 0.16, 0, 0.09); },
      nope() { tone(180, 0.14, "square", 0.07, 120); },
      star() { tone(880, 0.09, "sine", 0.2); tone(1320, 0.2, "sine", 0.2, 0, 0.07); },
      stage() { noise(0.25, 0.4, 1200, "lowpass", 200); tone(150, 0.2, "square", 0.1, 70); },
      chute() { noise(0.4, 0.3, 500, "bandpass", 1800); },
      boom() { noise(1.3, 0.8, 900, "lowpass", 60); tone(90, 0.6, "sawtooth", 0.25, 30); },
      land() { [523, 659, 784, 1047].forEach((f, i) => tone(f, 0.22, "triangle", 0.16, 0, i * 0.11)); },
      zone() { tone(587, 0.12, "triangle", 0.14); tone(880, 0.25, "triangle", 0.14, 0, 0.1); },
      coin() { tone(1200, 0.05, "square", 0.05); },
    };
  })();

  // ------------------------------------------------------------
  // Drawing helpers
  // ------------------------------------------------------------
  // the same words, for fingers instead of keys
  const TW = [
    ["Press SPACE to lift off!", "Tap LIFT OFF!"],
    ["Press SPACE to fly home", "Tap FLY HOME to go back"],
    ["Parachute! Press P", "Parachute! Tap the button"],
    ["Press P on the way down", "Tap Parachute on the way down"],
    ["SPACE splits the rocket there", "DROP STAGE splits the rocket there"],
    ["Press C in flight", "Tap Computer in flight"],
    [/\s*\((A|D|P|X|C)\)/g, ""],
    [/\bclick/g, "tap"], [/\bClick/g, "Tap"],
  ];
  const twCache = new Map();
  function tw(str) {
    if (!touch || typeof str !== "string") return str;
    let out = twCache.get(str);
    if (out === undefined) {
      out = str;
      for (const [a, b] of TW) out = typeof a === "string" ? out.split(a).join(b) : out.replace(a, b);
      if (twCache.size > 400) twCache.clear();
      twCache.set(str, out);
    }
    return out;
  }
  const T = (str, x, y, o) => sk.text(ctx, tw(str), x, y, o);
  const KEYSUBS = new Set(["A", "D", "X", "P", "C", "space", "Enter", "R", "or press Enter"]);
  const boil = (t, fps) => Math.floor(t * (fps || 5)) % 3;

  function button(label, x, y, w, h, o) {
    o = o || {};
    const slop = touch ? 6 : 0;
    const hov = !o.off && over(x - slop, y - slop, w + slop * 2, h + slop * 2);
    const st = o.on ? 2 : hov ? (mouse.down ? 2 : 1) : 0;
    label = tw(label);
    sk.blit(ctx, Art.button(label, w, h, st, o.style || "plain", o.size || 18, touch && KEYSUBS.has(o.sub) ? "" : o.sub), x + w / 2, y + h / 2, 0, 1, o.off ? 0.45 : 1);
    if (hov) cursor = "pointer";
    if (hov && mouse.clicked) { mouse.clicked = false; if (!o.quiet) Snd.click(); return true; }
    return false;
  }

  function paperBG() {
    if (!layers.paper) {
      const c2 = document.createElement("canvas");
      c2.width = Math.round(W * SC); c2.height = Math.round(H * SC);
      const c = c2.getContext("2d");
      c.scale(SC, SC);
      c.fillStyle = C.paper;
      c.fillRect(0, 0, W, H);
      c.strokeStyle = "rgba(110,160,210,0.2)";
      c.lineWidth = 1;
      c.beginPath();
      for (let x = 0; x <= W; x += 20) { c.moveTo(x, 0); c.lineTo(x, H); }
      for (let y = 0; y <= H; y += 20) { c.moveTo(0, y); c.lineTo(W, y); }
      c.stroke();
      layers.paper = c2;
    }
    ctx.drawImage(layers.paper, 0, 0, W, H);
  }

  function grainOver() {
    if (!grainPattern) grainPattern = ctx.createPattern(Art.grain(), "repeat");
    ctx.save();
    ctx.setTransform(1, 0, 0, 1, 0, 0);
    ctx.globalCompositeOperation = "multiply";
    ctx.fillStyle = grainPattern;
    ctx.fillRect(0, 0, cv.width, cv.height);
    ctx.restore();
  }

  function coinTag(x, y, n, size, color) {
    sk.blit(ctx, Art.doodle("coin"), x, y - size * 0.32, 0, size / 20);
    T(String(n), x + size * 0.7, y, { size, color: color || C.ink });
  }

  const sideFor = (t) => (t === "fin" || t === "legs" ? "R" : t === "decoupler" ? "I" : "");

  // ------------------------------------------------------------
  // WORKSHOP
  // ------------------------------------------------------------
  function Workshop() {
    const CELL = 34, GX = 327, GY = 60, GW = COLS * CELL, GH = ROWS * CELL;
    const usable = (c, r) => save.big || Sim.inSmall(c, r);
    const ZONE = { x: GX - 8, y: GY - 8, w: GW + 16, h: GH + 16 };
    let tab = "rocket", mPage = 0, time = 0, toast = "", toastT = 0, resetArm = 0, painting = false, bandMode = null;
    let bpArm = null, bpArmT = 0;   // a blueprint button waiting for a second press
    const lastSub = {};             // the size last picked in each family of parts (short, medium or long booster)

    // Tidy a design that no longer fits (a smaller workshop after "start over", parts not owned).
    // Says how many things had to be left out: ones not bought yet, and ones with no room here.
    function tidy() {
      let unowned = 0, noRoom = 0;
      for (let r = 0; r < ROWS; r++)
        for (let c = 0; c < COLS; c++) {
          const t = save.design[r][c];
          if (!t) continue;
          if (!usable(c, r)) { save.design[r][c] = null; noRoom++; }
          else if (!PARTS[t].body && !save.owned.includes(t)) { save.design[r][c] = null; unowned++; }
        }
      Sim.cleanLong(save.design);
      for (const k of Object.keys(save.addons || {})) if (!save.owned.includes(save.addons[k])) { delete save.addons[k]; unowned++; }
      if (!save.owned.includes("decoupler") && save.seams && save.seams.length) { unowned += save.seams.length; save.seams = []; }
      return { unowned, noRoom };
    }
    tidy();
    if (save.sel !== "erase" && !PARTS[save.sel]) save.sel = "tank";
    save.seams = Sim.cleanSeams(save.design, save.seams);
    save.addons = Sim.cleanAddons(save.design, save.addons);
    let info = Sim.analyze(save.design, save.seams, save.addons);
    let addMode = null;

    function changed() {
      save.seams = Sim.cleanSeams(save.design, save.seams);
      save.addons = Sim.cleanAddons(save.design, save.addons);
      persist();
      info = Sim.analyze(save.design, save.seams, save.addons);
    }
    function say(msg, secs) { toast = msg; toastT = secs || 2.4; }
    if (save.moved) {
      say(save.moved === "ok" ? "Decouplers are now bands between parts. Yours were moved over." : "Decouplers are now bands between parts. Put yours back on the joints.", 6);
      delete save.moved;
      persist();
    }

    // The joint nearest the pointer: the line between two squares, and where its middle is on screen.
    function edgeAt(mx, my) {
      const fx = (mx - GX) / CELL, fy = (my - GY) / CELL;
      const dx = Math.abs(fx - Math.round(fx)), dy = Math.abs(fy - Math.round(fy));
      const e = dy <= dx
        ? { c: Math.floor(fx), r: Math.round(fy) - 1, dir: "h", dist: dy }
        : { c: Math.round(fx) - 1, r: Math.floor(fy), dir: "v", dist: dx };
      e.k = e.c + "," + e.r + "," + e.dir;
      return e;
    }
    const edgeXY = (k) => {
      const [c, r, dir] = k.split(",");
      return dir === "h" ? { x: GX + (+c + 0.5) * CELL, y: GY + (+r + 1) * CELL, side: "H" } : { x: GX + (+c + 1) * CELL, y: GY + (+r + 0.5) * CELL, side: "V" };
    };
    const edgeOK = (k) => Sim.cleanSeams(save.design, [k]).length === 1;
    function setBand(k, on) {
      const has = save.seams.includes(k);
      if (on === has) return;
      if (on) { save.seams.push(k); Snd.place(); } else { save.seams = save.seams.filter((s) => s !== k); Snd.erase(); }
      save.placed = true;
      changed();
    }

    function setAddon(c, r, t) {
      const k = c + "," + r;
      if ((save.addons[k] || null) === t) return;
      if (t) { save.addons[k] = t; Snd.place(); } else { delete save.addons[k]; Snd.erase(); }
      save.placed = true;
      changed();
    }

    function setCell(c, r, t) {
      const g = save.design;
      if (g[r][c] === t) return;
      if (t && !Sim.fits(c, r, t, usable)) {
        painting = false; Snd.nope();
        say("The " + PARTS[t].name + " is " + Sim.lenOf(t) + " squares tall. Pick the square for its bottom, with room above.", 3.5);
        return;
      }
      if (t === "capsule") for (const row of g) for (let i = 0; i < COLS; i++) if (row[i] === "capsule") row[i] = null;
      if (t) Sim.placeAt(g, c, r, t, usable); else Sim.eraseAt(g, c, r);   // a long part goes down, or comes off, whole
      save.placed = true;
      if (t) Snd.place(); else Snd.erase();
      changed();
    }

    function buy(type) {
      const cost = PARTS[type].cost, needs = PARTS[type].needs;
      if (needs && !save.owned.includes(needs)) { Snd.nope(); say("Unlock the " + PARTS[needs].name + " first."); return; }
      if (save.coins < cost) { Snd.nope(); say("Not enough coins yet. Fly some missions!"); return; }
      save.coins -= cost;
      save.owned.push(type);
      Snd.buy();
      say(PARTS[type].name + " added to your parts!");
      persist();
    }

    function buyBig() {
      if (save.coins < BIG_COST) { Snd.nope(); say("The bigger workshop costs " + BIG_COST + " coins."); return; }
      save.coins -= BIG_COST;
      save.big = true;
      Snd.buy();
      say("Bigger workshop! Build wider and taller.");
      persist();
    }

    function gridSprite() {
      return sk.sprite("grid|" + save.big, GW + 20, GH + 20, (c, r) => {
        c.translate(-GW / 2, -GH / 2);
        for (let row = 0; row < ROWS; row++)
          for (let col = 0; col < COLS; col++) {
            const ok = usable(col, row);
            c.fillStyle = ok ? "rgba(255,255,255,0.6)" : "rgba(47,43,58,0.07)";
            c.fillRect(col * CELL, row * CELL, CELL, CELL);
            if (!ok) {
              c.save();
              c.beginPath(); c.rect(col * CELL, row * CELL, CELL, CELL); c.clip();
              sk.hatch(c, r, col * CELL, row * CELL, CELL, CELL, { color: "rgba(47,43,58,0.2)", gap: 7 });
              c.restore();
            }
          }
        const pencil = { color: "rgba(70,105,165,0.55)", lw: 1, passes: 1, rough: 0.7 };
        for (let col = 0; col <= COLS; col++) sk.line(c, r, col * CELL, 0, col * CELL, GH, pencil);
        for (let row = 0; row <= ROWS; row++) sk.line(c, r, 0, row * CELL, GW, row * CELL, pencil);
        sk.rect(c, r, 0, 0, GW, GH, { lw: 1.8 });
        if (!save.big) sk.rect(c, r, Sim.SMALL.c0 * CELL, Sim.SMALL.r0 * CELL, 7 * CELL, 12 * CELL, { lw: 1.5, stroke: "rgba(47,43,58,0.6)" });
      });
    }

    // --- blueprints: four slots to keep designs in
    const partsIn = (d) => d.design.reduce((n, row) => n + row.filter(Boolean).length, 0);
    const bpKey = (d) => JSON.stringify([d.design, d.seams.slice().sort(), Object.keys(d.addons).sort().map((k) => k + ":" + d.addons[k])]);
    const copyOf = (d) => ({ design: d.design.map((row) => row.slice()), seams: d.seams.slice(), addons: Object.assign({}, d.addons) });
    // a small drawing of a design, fitted into a box around (cx, cy)
    function drawMini(d, cx, cy, maxW, maxH) {
      const parts = [];
      for (let r = 0; r < ROWS; r++) for (let c = 0; c < COLS; c++) if (d.design[r][c]) parts.push({ c, r, type: d.design[r][c] });
      if (!parts.length) return;
      const c0 = Math.min(...parts.map((p) => p.c)), c1 = Math.max(...parts.map((p) => p.c)), r0 = Math.min(...parts.map((p) => p.r)), r1 = Math.max(...parts.map((p) => p.r));
      const cell = Math.min(maxW / (c1 - c0 + 1), maxH / (r1 - r0 + 1), 17), sc = cell / S;
      const X = (c) => cx + (c - (c0 + c1 + 1) / 2) * cell, Y = (r) => cy + (r - (r0 + r1 + 1) / 2) * cell;
      const map = Sim.indexCells(parts);
      for (const p of parts) sk.blit(ctx, Art.part(p.type, Sim.sideOf(p, map), 0), X(p.c + 0.5), Y(p.r + 0.5), 0, sc);
      for (const k in d.addons) { const [c, r] = k.split(",").map(Number); Art.addon(ctx, d.addons[k], X(c + 0.5), Y(r + 0.5), 0, sc, 1); }
      for (const k of d.seams) {
        const [c, r, dir] = k.split(",");
        if (dir === "h") sk.blit(ctx, Art.part("decoupler", "H", 0), X(+c + 0.5), Y(+r + 1), 0, sc);
        else sk.blit(ctx, Art.part("decoupler", "V", 0), X(+c + 1), Y(+r + 0.5), 0, sc);
      }
    }
    function blueprintTab(PX) {
      const now = bpKey(save), onPad = partsIn(save);
      const safe = !onPad || save.blueprints.some((b) => b && bpKey(b) === now);   // nothing on the pad would be lost
      for (let i = 0; i < 4; i++) {
        const x = PX + 8 + (i % 2) * 144, y = 106 + Math.floor(i / 2) * 170, w = 138, h = 164;
        const b = save.blueprints[i], same = !!b && bpKey(b) === now;
        sk.rect(ctx, sk.rng(70 + i), x, y, w, h, { fill: same ? "#fdf3c4" : C.white, lw: same ? 2 : 1.4 });
        T(String(i + 1), x + 9, y + 21, { size: 18, title: true, color: C.soft });
        if (b) drawMini(b, x + w / 2, y + 58, w - 30, 96);
        else T("empty", x + w / 2, y + 64, { size: 17, align: "center", color: C.soft });
        T(!b ? "" : same ? "on the pad now" : partsIn(b) + " parts", x + w / 2, y + 124, { size: 13.5, align: "center", color: same ? C.good : C.soft });
        const armed = (kind) => bpArm && bpArm.i === i && bpArm.kind === kind;
        if (button(armed("save") ? "replace?" : "Save", x + 6, y + h - 34, 60, 28, { size: 15, style: armed("save") ? "red" : "plain", off: same, quiet: true })) {
          if (!onPad) { Snd.nope(); say("Build a rocket first, then save it."); }
          else if (b && !armed("save")) { bpArm = { i, kind: "save" }; bpArmT = 3; Snd.click(); say("Blueprint " + (i + 1) + " has a rocket in it. Press again to replace it."); }
          else { save.blueprints[i] = copyOf(save); bpArm = null; persist(); Snd.place(); say("Saved as blueprint " + (i + 1) + "."); }
        }
        if (button(armed("load") ? "sure?" : "Load", x + 72, y + h - 34, 60, 28, { size: 15, style: armed("load") ? "red" : b && !same ? "green" : "plain", off: !b || same, quiet: true })) {
          if (!safe && !armed("load")) { bpArm = { i, kind: "load" }; bpArmT = 3; Snd.click(); say("The rocket on the pad isn't saved. Press again to swap it anyway."); }
          else {
            const d = copyOf(b);
            save.design = d.design; save.seams = d.seams; save.addons = d.addons;
            const out = tidy(), lost = out.unowned + out.noRoom, were = lost > 1 ? " things were" : " thing was";
            changed(); bpArm = null; Snd.place();
            say(!lost ? "Blueprint " + (i + 1) + " is on the pad."
              : "Loaded, but " + lost + were + " left out: " + (!out.noRoom ? "not bought yet." : !out.unowned ? "no room in this workshop." : "not bought yet, or no room in this workshop."), lost ? 4.5 : 2.4);
            if (view.pan) gotoPage(1);
          }
        }
      }
    }

    function launch() {
      if (!info.ok) { Snd.nope(); return; }
      go(FlightScene());
    }

    function frame(dt) {
      time += dt;
      toastT -= dt;
      resetArm -= dt;
      bpArmT -= dt; if (bpArmT <= 0) bpArm = null;
      paperBG();

      // --- header
      T("Simply Space 2", 18, 41, { size: 38, title: true });
      sk.blit(ctx, Art.doodle("scribble"), 122, 50, 0, 1.7);
      if (touch && fullReq && !isFull()) { if (button("full screen", 276, 12, 104, 28, { size: 14 })) fullscreen(); }
      else T("the sketchbook space program", 266, 38, { size: 16, color: C.soft });
      if (button(save.mute ? "sound: off" : "sound: on", 466, 12, 84, 28, { size: 14 })) {
        save.mute = !save.mute; Snd.setMute(save.mute); persist();
      }
      if (button(resetArm > 0 ? "really? click again" : "start over", resetArm > 0 ? 520 : 556, 12, resetArm > 0 ? 118 : 82, 28, { size: 14, style: resetArm > 0 ? "red" : "plain" })) {
        if (resetArm > 0) { const mute = save.mute, kept = save.blueprints; save = freshSave(); save.mute = mute; save.blueprints = kept; persist(); go(Workshop()); return; }   // blueprints are the player's drawings, not progress: they stay
        resetArm = 3;
      }
      coinTag(666, 37, save.coins, 28);
      T("best " + fmtAlt(save.best), 944, 36, { size: 17, align: "right", color: C.soft });

      // --- parts drawer
      const pick = (t, stay) => {
        save.sel = t; lastSub[Sim.familyOf(t)] = t; persist(); Snd.click();
        // upright: once you have something to build with, slide over to the grid
        if (view.pan && !stay && (t === "erase" || (save.owned.includes(t) && !PARTS[t].upgrade))) gotoPage(1);
      };
      // a part that comes in sizes: the drawer entry gives back the size used last, and stays put so a size can be picked
      const pickFamily = (type) => {
        const last = lastSub[type];
        pick(Sim.familyOf(save.sel) === type ? save.sel : last && save.owned.includes(last) ? last : type, true);
      };
      const items = ORDER.concat(["erase"]);
      items.forEach((type, i) => {
        const x = 14 + (i % 2) * 142, y = 58 + Math.floor(i / 2) * 43.5, w = 136, h = 39;
        const owned = type === "erase" || save.owned.includes(type);
        const sel = Sim.familyOf(save.sel) === type, hov = over(x, y, w, h);
        sk.blit(ctx, Art.panel(w, h, sel ? "note" : owned ? "paper" : "kraft", i), x + w / 2 + (sel ? 2 : 0), y + h / 2 - (hov && !sel ? 1.5 : 0));
        if (type === "erase") {
          sk.blit(ctx, Art.doodle("eraser"), x + 26, y + h / 2);
          T("Eraser", x + 50, y + 17, { size: 17 });
          T(touch ? "tap parts to remove" : "key E, or right-click", x + 50, y + 31, { size: 11.5, color: C.soft });
        } else {
          sk.blit(ctx, Art.part(type, sideFor(type), 0), x + 26, y + h / 2, 0, 0.78, owned ? 1 : 0.5);
          T(PARTS[type].name, x + 50, y + 17, { size: type === "computer" ? 14.5 : 16.5, color: owned ? C.ink : C.soft });
          if (owned) { if (PARTS[type].upgrade) T("fitted", x + 50, y + 31, { size: 12, color: C.good }); else if (i < 9 && !touch) T("key " + (i + 1), x + 50, y + 31, { size: 12, color: C.soft }); }
          else coinTag(x + 58, y + 33, PARTS[type].cost, 14, save.coins >= PARTS[type].cost ? C.good : C.soft);
        }
        if (hov) { cursor = "pointer"; if (mouse.clicked) { mouse.clicked = false; if (type !== "erase" && Sim.subsOf(type)) pickFamily(type); else pick(type); } }
      });
      for (let i = 0; i < 9; i++) if (pressed.has(String(i + 1)) && save.owned.includes(ORDER[i])) {
        // pressing the key again steps through the sizes you own
        const have = (Sim.subsOf(ORDER[i]) || []).filter((v) => save.owned.includes(v));
        if (have.length > 1 && Sim.familyOf(save.sel) === ORDER[i]) pick(have[(have.indexOf(save.sel) + 1) % have.length]);
        else if (have.length > 1) pickFamily(ORDER[i]);
        else pick(ORDER[i]);
      }
      if (pressed.has("e") || pressed.has("0")) pick("erase");

      // --- the note about the chosen part
      const sel = save.sel;
      sk.blit(ctx, Art.panel(278, 136, "note", 77), 153, 520);
      sk.blit(ctx, Art.tape(74, 1), 150, 453, -0.05);
      if (sel === "erase") {
        T("Eraser", 28, 482, { size: 23, title: true });
        sk.wrap(ctx, touch ? "Tap a part to rub it out. Tap a decoupler band to take just the band off." : "Click a part to rub it out. Right-clicking does the same with any part picked.", 250, 15.5).forEach((l, i) => T(l, 28, 504 + i * 19, { size: 15.5 }));
      } else {
        const d = PARTS[sel], owned = save.owned.includes(sel);
        const subs = Sim.subsOf(sel), len = Sim.lenOf(sel), small = d.upgrade || !!subs;
        T(d.name, 28, 482, { size: subs ? 21 : 23, title: true });
        T(d.upgrade ? "needs no square" : d.seam ? "goes between parts" : d.addon ? "add-on, " + d.mass.toFixed(1) + " t" : len > 1 ? len + " squares, " + (d.mass * len).toFixed(1) + " t" : "weighs " + d.mass.toFixed(1) + " t", 278, 482, { size: 14, align: "right", color: C.soft });
        sk.wrap(ctx, tw(d.desc), 250, small ? 14 : 15.5).forEach((l, i) => T(l, 28, (subs ? 500 : 503) + i * (small ? 16 : 19), { size: small ? 14 : 15.5 }));
        if (d.upgrade && owned) T("Fitted in your capsule, ready to fly.", 28, 574, { size: 15, color: C.good });
        // sizes of this part: bought one after the other, smallest first
        if (subs) subs.forEach((v, i) => {
          const x = 28 + i * 84, has = save.owned.includes(v);
          if (button(PARTS[v].short, x, 525, 82, 25, { size: 15, on: sel === v, style: sel === v ? "on" : "plain", quiet: true })) pick(v, !has);
          if (!has) sk.blit(ctx, Art.doodle("lock"), x + 70, 537, 0, 0.5, 0.8);
        });
        if (!owned) {
          const can = save.coins >= d.cost, wait = d.needs && !save.owned.includes(d.needs);
          const by = subs ? 555 : 548, bh = subs ? 28 : 32;
          const label = wait ? "Unlock the " + PARTS[d.needs].short + " one first" : can ? "Buy for " + d.cost + " coins" : "Costs " + d.cost + " coins";
          if (button(label, 28, by, 250, bh, { style: can && !wait ? "go" : "plain", size: subs ? 15.5 : 17, off: !can || wait, quiet: true })) buy(sel);
          else if ((!can || wait) && over(28, by, 250, bh) && mouse.clicked) { mouse.clicked = false; buy(sel); }
        }
      }

      // --- the grid
      sk.blit(ctx, gridSprite(), GX + GW / 2, GY + GH / 2);
      sk.rect(ctx, sk.rng(41), GX - 22, GY + GH + 2, GW + 44, 9, { fill: C.grey, lw: 1.5 });
      T("launch pad", GX + GW / 2, GY + GH + 28, { size: 13, align: "center", color: C.soft });
      if (!save.big) {
        sk.blit(ctx, Art.doodle("lock"), GX + 60, GY + 33, 0, 0.9);
        T("Bigger workshop:", GX + 76, GY + 38, { size: 15 });
        coinTag(GX + 186, GY + 39, BIG_COST, 15, save.coins >= BIG_COST ? C.good : C.ink);
        T("click to buy", GX + 76, GY + 56, { size: 12.5, color: C.soft });
      }
      const map = Sim.indexCells(info.all);
      const loose = new Set(info.loose);
      const sc = CELL / S;
      for (const p of info.all) {
        const x = GX + p.c * CELL + CELL / 2, y = GY + p.r * CELL + CELL / 2;
        sk.blit(ctx, Art.part(p.type, Sim.sideOf(p, map), 0), x, y, 0, sc, loose.has(p) ? 0.45 : 1);
        if (loose.has(p)) sk.blit(ctx, Art.doodle("cross"), x, y, 0, 0.8);
      }
      for (const p of info.all)
        if (p.addon) Art.addon(ctx, p.addon, GX + p.c * CELL + CELL / 2, GY + p.r * CELL + CELL / 2, 0, sc, loose.has(p) ? 0.45 : 1);
      for (const k of save.seams) {
        const e = edgeXY(k);
        sk.blit(ctx, Art.halo("decoupler", e.side), e.x, e.y, 0, sc);
        sk.blit(ctx, Art.part("decoupler", e.side, 0), e.x, e.y, 0, sc);
      }
      const c = Math.floor((mouse.x - GX) / CELL), r = Math.floor((mouse.y - GY) / CELL);
      const inGrid = c >= 0 && c < COLS && r >= 0 && r < ROWS;
      if (!mouse.down && !mouse.right) { painting = false; bandMode = null; addMode = null; }
      const edge = edgeAt(mouse.x, mouse.y);
      const rubbing = sel === "erase" || mouse.right || mouse.rclicked;
      const onGrid = mouse.x > GX - 8 && mouse.x < GX + GW + 8 && mouse.y > GY - 8 && mouse.y < GY + GH + 8;
      // rubbing right on a band takes off the band, not the part under it
      const bandHit = onGrid && rubbing && !painting && edge.dist < 0.2 && save.seams.includes(edge.k);
      if (bandHit || bandMode) {
        const e = edgeXY(edge.k);
        if (bandHit) {
          cursor = "pointer";
          sk.rect(ctx, sk.rng(60 + boil(time, 6)), e.x - (e.side === "H" ? CELL / 2 : 6), e.y - (e.side === "H" ? 6 : CELL / 2), e.side === "H" ? CELL : 12, e.side === "H" ? 12 : CELL, { stroke: C.bad, lw: 2.2 });
          if (mouse.clicked || mouse.right || mouse.rclicked) { mouse.clicked = false; bandMode = "off"; }
        }
        if (bandMode === "off" && onGrid && edge.dist < 0.3) setBand(edge.k, false);
      } else if (onGrid && sel === "decoupler" && !rubbing && save.owned.includes(sel) && (!inGrid || usable(c, r))) {
        const ok = edgeOK(edge.k), has = save.seams.includes(edge.k), e = edgeXY(edge.k);
        if (ok) {
          cursor = "pointer";
          if (!has) sk.blit(ctx, Art.part("decoupler", e.side, 0), e.x, e.y, 0, sc, 0.5);
          sk.rect(ctx, sk.rng(60 + boil(time, 6)), e.x - (e.side === "H" ? CELL / 2 : 6), e.y - (e.side === "H" ? 6 : CELL / 2), e.side === "H" ? CELL : 12, e.side === "H" ? 12 : CELL, { stroke: has ? C.bad : C.warn, lw: 2.2 });
        }
        if (mouse.clicked) {
          mouse.clicked = false;
          if (ok) { painting = true; bandMode = has ? "off" : "on"; }
          else { Snd.nope(); say("Bands go on the line where two parts meet."); }
        }
        if (painting && ok && bandMode) setBand(edge.k, bandMode === "on");
      } else if (inGrid) {
        if (!usable(c, r)) {
          cursor = "pointer";
          if (mouse.clicked) { mouse.clicked = false; buyBig(); }
        } else {
          const erasing = rubbing;
          const x = GX + c * CELL, y = GY + r * CELL;
          // an add-on goes onto a capsule, tank or crate; anywhere else it takes a square like any part
          const rides = !erasing && PARTS[sel].addon && save.owned.includes(sel) && Sim.HOSTS.includes(save.design[r][c]);
          if (rides && save.addons[c + "," + r] !== sel && !addMode) Art.addon(ctx, sel, x + CELL / 2, y + CELL / 2, 0, sc, 0.5);
          if (rides && mouse.clicked) addMode = save.addons[c + "," + r] === sel ? "off" : "on";
          const placing = !erasing && sel !== "decoupler" && !PARTS[sel].upgrade && save.owned.includes(sel) && !rides;
          const tall = placing ? Sim.lenOf(sel) : 1, room = !placing || Sim.fits(c, r, sel, usable);
          if (placing && !save.design[r][c] && room) {
            const m2 = new Map(map), ghosts = [];
            for (let k = 0; k < tall; k++) { const g = { c, r: r - k, type: k ? "bcase" : sel }; m2.set(c + "," + (r - k), g); ghosts.push(g); }
            for (const g of ghosts) sk.blit(ctx, Art.part(g.type, Sim.sideOf(g, m2), 0), x + CELL / 2, GY + g.r * CELL + CELL / 2, 0, sc, 0.4);
          }
          // the outline covers every square the part fills (or, when rubbing out, every square that will go)
          let top = r, rows = 1;
          if (erasing) { const fp = Sim.footprint(save.design, c, r); if (fp.length > 1) { top = Math.min(...fp.map((q) => q.r)); rows = fp.length; } }
          else if (tall > 1 && room) { top = r - tall + 1; rows = tall; }
          sk.rect(ctx, sk.rng(60 + boil(time, 6)), x + 1, GY + top * CELL + 1, CELL - 2, rows * CELL - 2, { stroke: erasing || !room ? C.bad : C.warn, lw: 2.2 });
          if (mouse.clicked || mouse.right || mouse.rclicked) { painting = true; mouse.clicked = false; }
          if (painting) {
            if (erasing) setCell(c, r, null);
            else if (addMode) { if (rides) setAddon(c, r, addMode === "on" ? sel : null); }
            else if (PARTS[sel].upgrade) { painting = false; say(save.owned.includes(sel) ? "It's already in the capsule. Nothing to place!" : "Buy it and it goes straight into the capsule."); }
            else if (save.owned.includes(sel)) setCell(c, r, sel);
            else { painting = false; Snd.nope(); say("Buy the " + PARTS[sel].name + " first."); }
          }
        }
      }
      if (sel === "decoupler" && save.owned.includes(sel) && !save.seams.length && info.att.length > 1) {
        T("click the line between", GX + GW - 12, GY + 96, { size: 16, align: "right", color: C.info, rot: -0.04 });
        T("two parts to band it!", GX + GW - 12, GY + 114, { size: 16, align: "right", color: C.info, rot: -0.04 });
      }
      if (!save.placed && !save.flights) {
        sk.blit(ctx, Art.doodle("arrow"), GX + GW - 60, GY + 132, 0.5, 1.1);
        T("pick a part, then", GX + GW - 12, GY + 96, { size: 16, align: "right", color: C.info, rot: -0.04 });
        T("click the squares!", GX + GW - 12, GY + 114, { size: 16, align: "right", color: C.info, rot: -0.04 });
      }

      // --- right side: rocket facts or missions
      const PX = 648, PW = 298;
      const left = MISSIONS.filter((m) => !save.done[m.id]);
      if (button("Rocket", PX, 60, 78, 30, { on: tab === "rocket", style: tab === "rocket" ? "on" : "plain", size: 16 })) tab = "rocket";
      if (button("Missions" + (left.length ? " (" + left.length + ")" : ""), PX + 84, 60, 112, 30, { on: tab === "missions", style: tab === "missions" ? "on" : "plain", size: 16 })) tab = "missions";
      if (button("Blueprints", PX + 202, 60, 96, 30, { on: tab === "blueprints", style: tab === "blueprints" ? "on" : "plain", size: 16 })) tab = "blueprints";
      if (pressed.has("tab")) tab = { rocket: "missions", missions: "blueprints", blueprints: "rocket" }[tab];
      sk.blit(ctx, Art.panel(PW, 350, "paper", 5), PX + PW / 2, 98 + 175);

      if (tab === "rocket") {
        let y = 124;
        const row = (k, v, col) => { T(k, PX + 14, y, { size: 16, color: C.soft }); T(v, PX + PW - 14, y, { size: 16, align: "right", color: col || C.ink }); y += 22; };
        row("Weight", info.mass.toFixed(1) + " t");
        row("Parts", String(info.att.length));
        row("Stages", String(info.stages + 1));
        row("First burn", info.burn.toFixed(1) + " s");
        const steady = !info.att.length ? "" : info.stab < 0.2 ? "wobbly" : info.stab < 2 ? "okay" : "steady";
        row("Steadiness", steady, steady === "wobbly" ? C.bad : steady === "okay" ? C.warn : C.good);
        // lift-off power meter
        y += 6;
        const lift = info.twr >= 1.3 ? C.good : info.twr >= 1 ? C.warn : C.bad;
        T("Lift-off power", PX + 14, y, { size: 16, color: C.soft });
        T(info.twr >= 1.3 ? "plenty" : info.twr >= 1 ? "barely" : "too heavy", PX + PW - 14, y, { size: 16, align: "right", color: lift });
        y += 8;
        const bw = PW - 28, fill = clamp(info.twr / 4, 0, 1) * bw;
        if (fill > 2) { ctx.fillStyle = lift; ctx.globalAlpha = 0.75; ctx.fillRect(PX + 15, y + 1, fill, 11); ctx.globalAlpha = 1; }
        sk.rect(ctx, sk.rng(12), PX + 14, y, bw, 13, { lw: 1.4 });
        sk.line(ctx, sk.rng(13), PX + 14 + bw / 4, y - 3, PX + 14 + bw / 4, y + 17, { lw: 1.6 });
        T("needs this much", PX + 14 + bw / 4 + 5, y + 28, { size: 12, color: C.soft });
        y += 50;
        // checklist
        const WCOL = { bad: C.bad, warn: C.warn, info: C.info };
        const notes = info.warnings.slice();
        if (info.ok && save.owned.includes("chute") && !info.count.chute) notes.push(["info", "No parachute. Coming home will be bumpy."]);
        if (!notes.length) {
          sk.blit(ctx, Art.doodle("check"), PX + 24, y - 6, 0, 0.8);
          T("Looks good. Light it up!", PX + 42, y, { size: 17, color: C.good });
        }
        for (const [kind, msg] of notes) {
          const lines = sk.wrap(ctx, msg, PW - 44, 15);
          if (y + lines.length * 18 > 444) break;
          T(kind === "info" ? "i" : "!", PX + 18, y, { size: 18, title: true, color: WCOL[kind] });
          lines.forEach((l, i) => T(l, PX + 32, y + i * 18, { size: 15, color: WCOL[kind] }));
          y += lines.length * 18 + 5;
        }
      } else if (tab === "blueprints") {
        blueprintTab(PX);
      } else {
        let y = 122;
        if (!left.length) {
          T("Every mission done!", PX + PW / 2, 200, { size: 26, title: true, align: "center", color: C.good });
          T("You are a space legend.", PX + PW / 2, 230, { size: 17, align: "center" });
          sk.blit(ctx, Art.doodle("star", boil(time)), PX + PW / 2, 290, 0, 2);
        }
        // five at a time; "more" turns the page, so one tricky mission never hides the rest
        const pages = Math.ceil(left.length / 5);
        if (mPage >= pages) mPage = 0;
        for (const m of left.slice(mPage * 5, mPage * 5 + 5)) {
          sk.blit(ctx, Art.doodle("box"), PX + 24, y - 5);
          T(m.name, PX + 42, y, { size: 18 });
          coinTag(PX + PW - 48, y, m.coins, 15);
          sk.wrap(ctx, m.desc, PW - 60, 14).slice(0, 2).forEach((l, i) => T(l, PX + 42, y + 18 + i * 16, { size: 14, color: C.soft }));
          y += 62;
        }
        T("done " + (MISSIONS.length - left.length) + " of " + MISSIONS.length, PX + PW - 14, 440, { size: 14, align: "right", color: C.soft });
        if (pages > 1 && button("more  (" + (mPage + 1) + " of " + pages + ")", PX + 10, 423, 128, 24, { size: 14 })) mPage = (mPage + 1) % pages;
      }

      if (button("Clear", PX, 458, 144, 34, { size: 16 })) { save.design = Sim.emptyGrid(); save.seams = []; save.addons = {}; changed(); }
      if (button("Starter rocket", PX + 154, 458, 144, 34, { size: 16 })) { save.design = Sim.starterDesign(); save.seams = []; save.addons = {}; changed(); }
      if (button("LAUNCH!", PX, 502, PW, 84, { style: "go", size: 38, sub: info.ok ? "or press Enter" : "fix the red notes first", off: !info.ok })) launch();
      if (pressed.has("enter")) launch();
      if (pressed.has("m")) { save.mute = !save.mute; Snd.setMute(save.mute); persist(); }

      if (toastT > 0) {
        const w = sk.width(ctx, toast, 17) + 36;
        ctx.save();
        ctx.globalAlpha = clamp(toastT * 2, 0, 1);
        const tx = view.pan ? clamp(view.x + winW() / 2, w / 2 + 6, W - w / 2 - 6) : GX + GW / 2;
        sk.blit(ctx, Art.panel(Math.ceil(w / 10) * 10, 36, "green", 3), tx, GY + GH - 40);
        T(toast, tx, GY + GH - 34, { size: 17, align: "center" });
        ctx.restore();
      }
      Snd.engine(0);
    }

    return { frame, zone: ZONE, pan: true };
  }

  // ------------------------------------------------------------
  // FLIGHT
  // ------------------------------------------------------------
  const SKY = [
    [0, [198, 232, 246]], [2000, [162, 209, 240]], [5000, [106, 148, 212]],
    [9000, [54, 64, 126]], [16000, [31, 29, 64]], [30000, [25, 23, 50]],
  ];
  function skyAt(alt) {
    for (let i = 0; i < SKY.length - 1; i++) {
      const [a0, c0] = SKY[i], [a1, c1] = SKY[i + 1];
      if (alt <= a1) {
        const t = clamp((alt - a0) / (a1 - a0), 0, 1);
        return [mix(c0[0], c1[0], t), mix(c0[1], c1[1], t), mix(c0[2], c1[2], t)];
      }
    }
    return SKY[SKY.length - 1][1];
  }

  function FlightScene() {
    const fl = new Sim.Flight(save.design, undefined, save.seams, { computer: save.owned.includes("computer"), addons: save.addons, finds: save.finds || {} });
    const fx = [], debris = [], pops = [];
    const streaks = Array.from({ length: 16 }, () => ({ x: Math.random() * W, y: Math.random() * H, l: 0.5 + Math.random() }));
    // big rockets are seen from further back; the view closes in as stages drop away
    function zoomWant() {
      let lo = Infinity, hi = -Infinity;
      for (const p of fl.parts) { lo = Math.min(lo, p.r); hi = Math.max(hi, p.r); }
      return clamp(330 / ((hi - lo + 1) * S), 0.62, 1);
    }
    let zoom = zoomWant(), flip = 0, time = 0, shake = 0, boom = null, moonParty = 0, flagX = null;
    let roveCam = 0, flashMsg = "", flashKind = "plain", flashT = 0, chuteNag = false, flameSeed = 1, flameT = 0, smokeAcc = 0;
    const cam = { x: fl.pos.x, y: fl.pos.y - 60 };
    const hadChute = fl.chutes > 0;
    save.flights++;

    function flash(msg, kind) { flashMsg = msg; flashKind = kind || "plain"; flashT = 2.2; }

    function puff(x, y, vx, vy, size, life, kind) {
      if (fx.length > 420) fx.shift();
      fx.push({ x, y, vx, vy, size, life, max: life, kind: kind || "smoke" });
    }

    function handle(e) {
      switch (e.t) {
        case "flash": flash(e.msg, e.kind); break;
        case "liftoff":
          Snd.stage();
          if (e.moon) { flagX = fl.pos.x + 114; moonParty = 0; }   // everyone back on board; the flag stays
          break;
        case "homeward":
          flash(fl.chutes && !fl.chuteOut ? "Home is pulling you back. Open the parachute (P) once you're below 5 km!" : "Home is pulling you back. Get ready to land!", "gold");
          Snd.zone();
          break;
        case "stage":
          Snd.stage();
          for (const d of e.debris) {
            debris.push(Object.assign({ t: 0 }, d));
            if (d.ring) for (let i = 0; i < 7; i++) puff(d.x, d.y, d.vx + (Math.random() - 0.5) * 240, d.vy + (Math.random() - 0.5) * 240, 7 + Math.random() * 6, 0.6);
          }
          break;
        case "explode":
          Snd.boom();
          shake = 18;
          boom = { x: e.x, y: e.y, t: 0 };
          cam.x = e.x; cam.y = e.y - 60 * Math.cos(flip * PI);
          for (const d of e.debris) debris.push(Object.assign({ t: 0 }, d));
          for (let i = 0; i < 46; i++) {
            const a = Math.random() * PI * 2, v = 60 + Math.random() * 380;
            puff(e.x + (Math.random() - 0.5) * 50, e.y + (Math.random() - 0.5) * 50, Math.cos(a) * v, Math.sin(a) * v, 8 + Math.random() * 14, 0.6 + Math.random() * 0.9, Math.random() < 0.5 ? "dark" : "fire");
          }
          break;
        case "star":
          Snd.star();
          pops.push({ x: e.x, y: e.y, t: 0, txt: "+" + e.coins });
          for (let i = 0; i < 6; i++) { const a = Math.random() * PI * 2; puff(e.x, e.y, Math.cos(a) * 140, Math.sin(a) * 140, 5, 0.5, "gold"); }
          break;
        case "sci":
          pops.push({ x: fl.pos.x + 60, y: fl.pos.y, t: 0, txt: "science!" });
          break;
        case "zone": Snd.zone(); break;
        case "orbit":
          Snd.zone(); Snd.star();
          for (let i = 0; i < 18; i++) { const a = Math.random() * PI * 2; puff(fl.pos.x, fl.pos.y, fl.vel.x + Math.cos(a) * 220, fl.vel.y + Math.sin(a) * 220, 6, 0.9, "gold"); }
          break;
        case "lap": Snd.star(); break;
        case "rover": Snd.stage(); break;
        case "hop": Snd.click(); break;
        case "thump":
          for (let i = 0; i < 7; i++) puff(e.x + (Math.random() - 0.5) * 44, fl.moonY + e.h + 4, (Math.random() - 0.5) * 220, Math.random() * 50, 6 + Math.random() * 6, 0.7, "dust");
          break;
        case "rock":
          Snd.star();
          pops.push({ x: e.x, y: fl.moonY + e.h + 30, t: 0, txt: "rock " + e.n + " of " + Sim.ROVER.rack });
          break;
        case "sight":
          Snd.zone(); if (e.first) Snd.star();
          for (let i = 0; i < 16; i++) { const a = Math.random() * PI * 2; puff(fl.rover.x, fl.moonY + fl.rover.y + 40, Math.cos(a) * 200, Math.sin(a) * 200, 6, 0.9, "gold"); }
          break;
        case "roverHome": Snd.land(); break;
        case "roverLost": Snd.nope(); break;
        case "pull":
          flash("The Moon is pulling you in! Flip over and slow down.", "gold");
          Snd.zone();
          break;
        case "chute": Snd.chute(); break;
        case "land":
          Snd.land();
          if (e.moon) moonParty = 0.001;
          for (let i = 0; i < 14; i++) puff(fl.pos.x + (Math.random() - 0.5) * 80, e.moon ? fl.moonY + 6 : -6, (Math.random() - 0.5) * 300, (e.moon ? 1 : -1) * Math.random() * 40, 10 + Math.random() * 10, 1, e.moon ? "dust" : "smoke");
          break;
      }
    }

    function finish() {
      const sum = fl.summary();
      const rw = Sim.rewards(sum, save);
      const oldCoins = save.coins;
      save.coins += rw.total;
      if (sum.maxAlt > save.best) save.best = sum.maxAlt;
      for (const z of sum.sci) save.sci[z] = 1;
      if (sum.orbitSci) save.sci.orbit = 1;
      save.finds = save.finds || {};
      for (const id of sum.sights) save.finds[id] = 1;
      for (const m of rw.missions) save.done[m.id] = 1;
      if (sum.moonLanded) save.moon++;
      persist();
      Snd.engine(0);
      go(Results({ result: fl.result, sum, rw, oldCoins }));
    }

    // world -> screen helpers for things drawn in screen space
    const camRot = () => flip * PI;

    function drawDecor(view) {
      const CH = 520, TW = 1900;
      const dark = fl.alt > 6500;
      for (let iy = Math.floor((cam.y - view) / CH); iy <= Math.floor((cam.y + view) / CH); iy++) {
        const alt = (fl.cap0 - (iy + 0.5) * CH) / PX_PER_M;
        if (alt < 160 || alt > TURN_ALT - 800) continue;
        const r = sk.rng(iy * 7919 + 17);
        const put = (name, speed, scale, bob) => {
          let x = (r() * 2 - 1) * (TW / 2) + time * (speed || 0);
          const y = (iy + r()) * CH;
          x += Math.round((cam.x - x) / TW) * TW;
          sk.blit(ctx, Art.doodle(name, boil(time + r() * 3, 4)), x, y + (bob ? Math.sin(time * 1.5 + x) * bob : 0), 0, scale || 1);
        };
        if (alt < 900) { put("bird", 34, 1, 5); put("bird", 26, 0.8, 5); if (r() < 0.5) put("balloon", 6, 1, 6); if (r() < 0.35) put("kite", 0, 1, 4); }
        if (alt > 650 && alt < 3300) { put("cloud", 4, 1.1); put("cloud", 7, 0.8); put("cloud", 3, 1.4); if (r() < 0.3) put("plane", 70, 1, 3); }
        if (alt > 3300 && alt < 7500) { put("wisp", 5, 1.2); if (r() < 0.6) put("wisp", 8, 0.9); }
        if (alt > 8000 && alt < 15000) { if (r() < 0.4) put("satellite", 22, 1, 2); }
        if (alt > 15000) { if (r() < 0.25) put("comet", 40, 1); if (r() < 0.2) put("planet", 0, 1); if (r() < 0.12) put("ufo", 30, 1, 10); }
      }
      // lines for the places you can reach, and your record
      const lines = ZONES.slice(1, -1).map((z) => [z.m, z.name + "  " + fmtAlt(z.m), dark ? C.white : C.ink]);
      if (save.best > 50 && save.best < MOON_ALT) lines.push([save.best, "your best  " + fmtAlt(save.best), dark ? C.gold : C.warn]);
      for (const [m, label, col] of lines) {
        const y = fl.cap0 - m * PX_PER_M;
        if (Math.abs(y - cam.y) > view || flip > 0.05) continue;
        ctx.save();
        ctx.globalAlpha = 0.55;
        ctx.strokeStyle = col; ctx.lineWidth = 2; ctx.setLineDash([14, 10]);
        ctx.beginPath(); ctx.moveTo(cam.x - 900, y); ctx.lineTo(cam.x + 900, y); ctx.stroke();
        ctx.setLineDash([]);
        ctx.globalAlpha = 0.85;
        T(label, cam.x - 215 / zoom, y - 8, { size: 18 / zoom, color: col });
        ctx.restore();
      }
    }

    function drawGround(view) {
      if (cam.y > -view - 400) {
        const g = Art.ground();
        sk.blit(ctx, Art.doodle("sun", boil(time, 3)), cam.x * 0.6 + 230, -600);
        for (let k = Math.floor((cam.x - 1000 / zoom) / Art.STRIP_W + 0.5); k * Art.STRIP_W - 800 < cam.x + 1000 / zoom; k++) {
          sk.blit(ctx, g, k * Art.STRIP_W, 40);
          ctx.fillStyle = "#a9d68f";
          ctx.fillRect(k * Art.STRIP_W - 801, 219, 1602, 1200);
        }
        sk.blit(ctx, Art.doodle("tower", 0), fl.padX - 96, -138);
        sk.rect(ctx, sk.rng(3), fl.padX - 120, -1, 240, 11, { fill: C.grey, lw: 1.6 });
      }
      if (cam.y < fl.moonY + view + 400) {
        const g = Art.moonGround();
        ctx.save();
        ctx.translate(0, fl.moonY);
        ctx.scale(1, -1);
        for (let k = Math.floor((cam.x - 1000 / zoom) / Art.STRIP_W + 0.5); k * Art.STRIP_W - 800 < cam.x + 1000 / zoom; k++) {
          sk.blit(ctx, g, k * Art.STRIP_W, 100);
          ctx.fillStyle = "#dedcd6";
          ctx.fillRect(k * Art.STRIP_W - 801, 249, 1602, 1200);
        }
        drawMoonThings();
        if (flagX !== null) sk.blit(ctx, Art.doodle("flag", boil(time, 4)), flagX, -30, 0, 1);
        if (moonParty > 0) {
          const fx0 = fl.pos.x + 74;
          const up = clamp(moonParty * 1.4 - 0.6, 0, 1);
          if (up > 0) sk.blit(ctx, Art.doodle("flag", boil(time, 4)), fx0 + 40, -34 * up + 4, 0, 1);
          const hop = Math.abs(Math.sin(moonParty * 5)) * 16;
          const walk = clamp(moonParty * 0.9, 0, 1);
          if (fl.state !== "roving") sk.blit(ctx, Art.doodle("astro", boil(time, 4)), fl.pos.x + 20 + walk * 50, -28 - hop, 0, 1);
        }
        ctx.restore();
      }
    }

    function drawRocket() {
      const f = boil(time);
      if (fl.state !== "dead" && fl.state !== "done" || fl.result && fl.result.good) {
        ctx.save();
        ctx.translate(fl.pos.x, fl.pos.y);
        ctx.rotate(fl.angle * DEG);
        for (const p of fl.parts) sk.blit(ctx, Art.halo(p.type, p.side), p.lx, p.ly);
        // parachutes trail behind
        if (fl.chuteOpen > 0.02) {
          // the canopy streams out behind, against the way you're moving
          const o = fl.chuteOpen, s = 0.35 + 0.65 * o;
          const back = fl.speed > 25 ? Math.atan2(-fl.vel.x, fl.vel.y) - fl.angle * DEG : 0;
          for (const p of fl.parts) {
            if (p.type !== "chute" && p.addon !== "chute") continue;
            ctx.save();
            ctx.translate(p.lx, p.ly);
            ctx.rotate(back + Math.sin(time * 3) * 0.04);
            const cy = -26 - 96 * o;
            for (const sx of [-1, -0.33, 0.33, 1]) sk.line(ctx, sk.rng(8 + f), sx * 5, -2, sx * 62 * s, cy + 26 * s, { lw: 1, passes: 1, color: C.ink });
            sk.blit(ctx, Art.doodle("canopy", f), 0, cy, 0, s);
            ctx.restore();
          }
        }
        for (const p of fl.parts) {
          if (p.firing) {
            ctx.save();
            ctx.translate(p.lx, p.ly + 14);
            Art.flame(ctx, sk.rng(flameSeed * 31 + p.c * 7 + p.r), PARTS[p.type].time ? "booster" : p.type, 1);
            ctx.restore();
          }
        }
        for (const p of fl.parts) {
          sk.blit(ctx, Art.part(p.type, p.side, f), p.lx, p.ly);
          if (p.addon) Art.addon(ctx, p.addon, p.lx, p.ly, 0, 1, 1);
          if (p.type === "tank" && p.fuel < 44.5) {
            ctx.fillStyle = "#4b475a";
            ctx.fillRect(p.lx - 2.9, p.ly - 11.9, 5.8, 23.6 * (1 - p.fuel / PARTS.tank.fuel));
          }
          if (PARTS[p.type].solid && p.solid <= 0) { ctx.fillStyle = "rgba(47,43,58,0.25)"; ctx.fillRect(p.lx - 11, p.ly - 16, 22, p.type === "bcase" ? 32 : 25); }
        }
        for (const b of fl.bands) sk.blit(ctx, Art.part("decoupler", b.dir === "v" ? "V" : "H", f), (b.a.lx + b.b.lx) / 2, (b.a.ly + b.b.ly) / 2);
        ctx.restore();
      }
    }

    // Everything standing on the Moon, drawn in the Moon's own frame: x as in the world, and up is negative y.
    // (The view is turned over up here, which mirrors this frame left to right on the screen.)
    function drawMoonThings() {
      const CELL = Sim.MOON_CELL, span = 1050 / zoom, near = Math.abs(fl.pos.y - fl.moonY) < 2600;
      if (!near) return;
      const top = (x) => -fl.groundAt(x);
      for (let k = Math.floor((cam.x - span) / CELL) - 1; k <= Math.floor((cam.x + span) / CELL) + 1; k++) {
        const cell = Sim.moonCell(k);
        if (cell.crater && fl.groundAt(cell.crater.x - cell.crater.R) - fl.groundAt(cell.crater.x) > 4)
          sk.ellipse(ctx, sk.rng(k * 13 + 5), cell.crater.x, top(cell.crater.x) + 7, cell.crater.R * 0.72, 6, { fill: "#c8c6c1", lw: 1.2 });
        for (const b of cell.bumps) {
          const pts = [];
          for (let i = 0; i <= 14; i++) { const x = b.x - b.w + (i / 14) * 2 * b.w; pts.push([x, top(x)]); }
          if (fl.groundAt(b.x) - (fl.groundAt(b.x - b.w) + fl.groundAt(b.x + b.w)) / 2 < 3) continue;     // flattened away
          ctx.fillStyle = b.kind === "boulder" ? "#c8c6c1" : "#dedcd6";
          ctx.beginPath(); ctx.moveTo(pts[0][0], pts[0][1] + 14);
          for (const p of pts) ctx.lineTo(p[0], p[1]);
          ctx.lineTo(pts[14][0], pts[14][1] + 14); ctx.closePath(); ctx.fill();
          sk.poly(ctx, sk.rng(k * 31 + Math.round(b.x)), pts, { open: true, smooth: true, lw: 1.8 });
        }
        const rock = fl.rockIn(k);
        if (rock) sk.blit(ctx, Art.doodle("moonrock", 0), rock.x, top(rock.x) - 8 + Math.sin(time * 2 + k) * 1.5, (rock.look - 1) * 0.35, 0.85 + rock.look * 0.12);
      }
      for (const sg of Sim.SIGHTS) {
        if (Math.abs(sg.x - cam.x) > span + 200) continue;
        const d = Art.doodle(sg.id, 0), y = top(sg.x), half = { beacon: 44, probe: 36, slab: 54, arch: 44, crystals: 38, golf: 44, cheese: 28 }[sg.id];
        sk.blit(ctx, d, sg.x, y - half);
        if (sg.id === "beacon") { ctx.fillStyle = "rgba(255,120,90," + (0.25 + 0.45 * Math.max(0, Math.sin(time * 4))) + ")"; ctx.beginPath(); ctx.arc(sg.x, y - 76, 15, 0, PI * 2); ctx.fill(); }
        if (sg.id === "crystals") { ctx.fillStyle = "rgba(160,240,230," + (0.12 + 0.1 * Math.sin(time * 2)) + ")"; ctx.beginPath(); ctx.arc(sg.x, y - 40, 52, 0, PI * 2); ctx.fill(); }
        if ((save.finds && save.finds[sg.id]) || fl.sights.includes(sg.id)) sk.blit(ctx, Art.doodle("flag", boil(time, 4)), sg.x + 58, y - 15, 0, 0.5);
      }
      const R = fl.rover;
      if (R && R.out) {
        ctx.save();
        ctx.translate(R.x, -R.y - 27);
        ctx.rotate(-Math.atan(R.tilt));
        ctx.scale(R.face > 0 ? -1 : 1, 1);           // the sprite faces right; this frame is mirrored on the screen
        const f = boil(time, 4), driving = fl.state === "roving";
        sk.blit(ctx, Art.doodle("wheel", 0), -20, 18, R.spin);
        sk.blit(ctx, Art.doodle("wheel", 0), 20, 18, R.spin);
        if (driving) sk.blit(ctx, Art.doodle("astro", f), 9, -24 + (R.onGround ? Math.sin(time * 22) * Math.min(1.2, Math.abs(R.vx) / 200) : -2), 0.12, 0.6);
        sk.blit(ctx, Art.doodle("rover", driving ? f : 0), 0, 0);
        for (let i = 0; i < R.carried; i++) sk.blit(ctx, Art.doodle("moonrock", 0), -19 + (i % 3) * 7, -14 - Math.floor(i / 3) * 6, i, 0.42);
        if (driving && fl.roverBattery > 0) { ctx.fillStyle = "rgba(255,244,170,0.5)"; ctx.beginPath(); ctx.moveTo(27, 3); ctx.lineTo(70, -6); ctx.lineTo(70, 16); ctx.closePath(); ctx.fill(); }
        ctx.restore();
      }
    }

    // While you're falling with no parachute: a ring beside the rocket to aim the nose at, and a dot showing where the nose is.
    function drawAim() {
      const g = fl.guide;
      if (!g || fl.state !== "flying" || g.v <= 20 || fl.chuteOpen > 0.1 || fl.speed < 12) return;
      if (!fl.moonSide && (fl.chutes || fl.alt > 3000)) return;
      const rad = 120 / zoom, lined = Math.abs(Sim.wrapDeg(g.retro - fl.angle)) < 12;
      const at = (deg, k) => ({ x: fl.pos.x + Math.sin(deg * DEG) * rad * k, y: fl.pos.y - Math.cos(deg * DEG) * rad * k });
      const ring = at(g.retro, 1), nose = at(fl.angle, 1), from = at(fl.angle, 0.55);
      ctx.save();
      ctx.lineWidth = 3 / zoom;
      ctx.strokeStyle = C.white; ctx.globalAlpha = 0.8; ctx.setLineDash([6 / zoom, 6 / zoom]);
      ctx.beginPath(); ctx.moveTo(from.x, from.y); ctx.lineTo(nose.x, nose.y); ctx.stroke();
      ctx.setLineDash([]); ctx.globalAlpha = 1;
      ctx.fillStyle = C.white; ctx.beginPath(); ctx.arc(nose.x, nose.y, 5 / zoom, 0, PI * 2); ctx.fill();
      ctx.strokeStyle = C.white; ctx.lineWidth = 7 / zoom;
      ctx.beginPath(); ctx.arc(ring.x, ring.y, 13 / zoom, 0, PI * 2); ctx.stroke();
      ctx.strokeStyle = lined ? C.good : C.warn; ctx.lineWidth = 4 / zoom;
      ctx.beginPath(); ctx.arc(ring.x, ring.y, 13 / zoom, 0, PI * 2); ctx.stroke();
      ctx.restore();
    }

    function drawFx() {
      for (const d of debris) {
        sk.blit(ctx, Art.halo(d.type, d.side), d.x, d.y, d.angle * DEG);
        sk.blit(ctx, Art.part(d.type, d.side, 0), d.x, d.y, d.angle * DEG);
        if (d.addon) Art.addon(ctx, d.addon, d.x, d.y, d.angle * DEG, 1, 1);
      }
      for (const p of fx) {
        const k = p.life / p.max;
        const rad = p.size * (p.kind === "gold" ? k : 1.6 - k * 0.8);
        ctx.globalAlpha = Math.min(1, k * 1.6) * 0.9;
        ctx.fillStyle = p.kind === "fire" ? C.orange : p.kind === "dark" ? "#8d8996" : p.kind === "gold" ? C.gold : p.kind === "dust" ? "#cfcdc8" : p.kind === "spark" ? "#bfe6ff" : "#f6f3ea";
        ctx.beginPath(); ctx.arc(p.x, p.y, rad, 0, PI * 2); ctx.fill();
        if (p.kind !== "spark" && p.kind !== "gold") {
          ctx.strokeStyle = C.ink; ctx.lineWidth = 1.1; ctx.globalAlpha *= 0.55;
          ctx.beginPath(); ctx.arc(p.x, p.y, rad, 0.3, PI * 1.7); ctx.stroke();
        }
      }
      ctx.globalAlpha = 1;
      for (const s of fl.stars) {
        if (s.got || Math.abs(s.y - cam.y) > 700) continue;
        sk.blit(ctx, Art.doodle("star", boil(time + s.seed, 4)), s.x, s.y + Math.sin(time * 2.4 + s.seed) * 5, Math.sin(time * 1.7 + s.seed) * 0.2, 1 + 0.06 * Math.sin(time * 5 + s.seed));
      }
      for (const p of pops) {
        ctx.save();
        ctx.translate(p.x, p.y); ctx.rotate(-camRot());
        T(p.txt, 0, -30 - p.t * 60, { size: 24, title: true, align: "center", color: C.warn, halo: C.white, haloW: 5 });
        ctx.restore();
      }
      if (boom) {
        const s = Math.min(1, boom.t * 7) * (1 + 0.04 * Math.sin(time * 30)) / zoom;
        sk.blit(ctx, Art.doodle("boom", boil(time, 8)), boom.x, boom.y, -flip * PI + Math.sin(time * 20) * 0.03, s * 0.9, clamp(2.2 - boom.t, 0, 1));
      }
    }

    // While driving: battery, rocks on the rack, the way back to the rocket, and the nearest thing not yet found.
    function drawRoverHud() {
      const R = fl.rover, bat = clamp(fl.roverBattery / Sim.ROVER.battery, 0, 1);
      sk.blit(ctx, Art.panel(214, 150, "paper", 21), 12 + 107, 12 + 75);
      sk.blit(ctx, Art.tape(60, 4), 119, 13, 0.03);
      T("Moon rover", 26, 50, { size: 27, title: true });
      T("Battery", 26, 78, { size: 16, color: C.soft });
      if (bat > 0.005) { ctx.fillStyle = bat > 0.3 ? C.green : C.red; ctx.fillRect(93, 67, 120 * bat, 11); }
      sk.rect(ctx, sk.rng(9), 92, 66, 122, 13, { lw: 1.4 });
      T("Rocks", 26, 103, { size: 16, color: C.soft });
      T(R.carried + " of " + Sim.ROVER.rack, 92, 103, { size: 16, color: R.carried >= Sim.ROVER.rack ? C.good : C.ink });
      // on the turned-over Moon, smaller x is to the right
      const way = (dx) => (Math.abs(dx) < 40 ? "here" : Math.round(Math.abs(dx) / PX_PER_M) + " m " + (dx < 0 ? ">" : "<"));
      const home = R.home - R.x, tight = fl.roverBattery < (Math.abs(home) / Sim.ROVER.top) * 1.25 + 2.5 && Math.abs(home) > 300;
      T("Rocket", 26, 127, { size: 16, color: C.soft });
      T(way(home), 92, 127, { size: 16, color: tight ? C.bad : C.ink });
      let best = null;
      for (const sg of Sim.SIGHTS) if (!(save.finds && save.finds[sg.id]) && !fl.sights.includes(sg.id) && (!best || Math.abs(sg.x - R.x) < Math.abs(best.x - R.x))) best = sg;
      T("Signal", 26, 150, { size: 16, color: C.soft });
      T(best ? way(best.x - R.x) : "all found!", 92, 150, { size: 16, color: C.info });
      if (fl.starCount) { sk.blit(ctx, Art.doodle("star", 0), 252, 30, 0, 0.6); T("x " + fl.starCount, 268, 37, { size: 20, color: C.white }); }
    }

    function drawHud() {
      if (fl.state === "roving") return drawRoverHud();
      const moonSide = fl.moonSide;
      sk.blit(ctx, Art.panel(214, 150, "paper", 21), 12 + 107, 12 + 75);
      sk.blit(ctx, Art.tape(60, 4), 119, 13, 0.03);
      if (moonSide) {
        T(fl.moonLanded ? "on the Moon!" : fmtAlt(MOON_ALT - fl.alt), 26, 54, { size: 32, title: true });
        T(fl.moonLanded ? "" : "to the Moon", 222, 34, { size: 13, align: "right", color: C.soft });
        const v = Math.round(fl.speed / PX_PER_M), safe = fl.speed < fl.safeSpeed();
        T("Speed", 26, 78, { size: 16, color: C.soft });
        T(v + " m/s", 82, 78, { size: 16, color: safe ? C.good : C.bad });
        T(safe ? "safe to land" : "too fast to land", 214, 78, { size: 13, align: "right", color: safe ? C.good : C.bad });
      } else {
        T(fmtAlt(fl.alt), 26, 54, { size: 32, title: true });
        T(ZONES[Sim.zoneAt(fl.alt)].name, 214, 50, { size: 13, align: "right", color: C.soft });
        T("Speed", 26, 78, { size: 16, color: C.soft });
        T(Math.round(fl.speed / PX_PER_M) + " m/s", 82, 78, { size: 16 });
        if (fl.chuteOpen > 0.5) T("parachute open", 214, 78, { size: 13, align: "right", color: C.good });
      }
      T("Fuel", 26, 103, { size: 16, color: C.soft });
      const f = clamp(fl.fuelFrac, 0, 1);
      if (f > 0.01) { ctx.fillStyle = f > 0.25 ? C.green : C.red; ctx.fillRect(83, 92, 130 * f, 11); }
      sk.rect(ctx, sk.rng(9), 82, 91, 132, 13, { lw: 1.4 });
      T("Engines", 26, 127, { size: 16, color: C.soft });
      T(!fl.enginesOn ? "off" : fl.active ? fl.active + " firing" : "resting", 82, 127, { size: 16, color: fl.enginesOn ? C.ink : C.bad });
      T("Stages left", 26, 150, { size: 16, color: C.soft });
      T(String(fl.stagesLeft()), 106, 150, { size: 16 });
      if (fl.warp > 1.5) T("time x" + Math.round(fl.warp), 214, 150, { size: 15, align: "right", color: C.info });
      drawDial();
      drawOrbitMap();
      if (fl.starCount) { sk.blit(ctx, Art.doodle("star", 0), 252, 30, 0, 0.6); T("x " + fl.starCount, 268, 37, { size: 20, color: fl.alt > 6500 ? C.white : C.ink }); }

      // altitude ruler
      const dark = fl.alt > 6500, col = dark ? C.white : C.ink;
      const x = W - 26, top = 86, bot = H > W ? H - 215 : 440;
      const yOf = (m) => bot - (bot - top) * Math.sqrt(clamp(m / MOON_ALT, 0, 1));
      sk.line(ctx, sk.rng(2), x, top, x, bot, { color: col, lw: 2 });
      for (const z of ZONES.slice(1)) {
        const y = yOf(z.m);
        sk.line(ctx, sk.rng(z.m), x - 7, y, x + 7, y, { color: col, lw: 1.6 });
        T(z.name, x - 12, y + 4, { size: 12.5, align: "right", color: col });
      }
      if (save.best > 0) sk.blit(ctx, Art.doodle("star", 0), x, yOf(save.best), 0, 0.42);
      if (fl.scopes && fl.state === "flying" && !fl.moonSide && fl.vel.y < 0 && fl.alt > 300) {   // where coasting would take you
        ctx.strokeStyle = C.red; ctx.lineWidth = 2;
        ctx.beginPath(); ctx.arc(x, yOf(fl.coastPeak()), 7, 0, PI * 2); ctx.stroke();
      }
      ctx.fillStyle = C.red; ctx.strokeStyle = C.ink; ctx.lineWidth = 1.5;
      ctx.beginPath(); ctx.arc(x, yOf(fl.alt), 6, 0, PI * 2); ctx.fill(); ctx.stroke();
    }

    const mapOn = () => !!fl.orbit && fl.state === "flying";

    // Round the world: a little Earth, the loop you'd follow if the engines stayed off, and how fast you're going sideways.
    // The green band is Deep Space, where a loop stays up. Below it is air; above it the Moon takes over.
    function drawOrbitMap() {
      const o = fl.orbit;
      if (!mapOn()) return;
      // upright, it sits low on the left, just above the buttons, with its words beside it; otherwise next to the dial
      const tall = H > W, cx = tall ? 68 : 206, cy = tall ? Math.max(350, H - (touch ? 192 : 140) - 62) : 236, R = tall ? 48 : 52;
      const k = (R - 3) / (Sim.PLANET_R + Sim.ORBIT_HIGH);              // screen px for each meter from the middle of the Earth
      const re = Sim.PLANET_R * k, rl = (Sim.PLANET_R + Sim.ORBIT_LOW) * k, rh = (Sim.PLANET_R + Sim.ORBIT_HIGH) * k;
      const spot = (phi, m) => ({ x: cx + Math.sin(phi) * m * k, y: cy - Math.cos(phi) * m * k });
      ctx.fillStyle = "rgba(255,253,246,0.93)";
      ctx.beginPath(); ctx.arc(cx, cy, R, 0, PI * 2); ctx.fill();
      ctx.fillStyle = "rgba(132,198,111,0.5)";
      ctx.beginPath(); ctx.arc(cx, cy, rh, 0, PI * 2); ctx.arc(cx, cy, rl, 0, PI * 2, true); ctx.fill();
      sk.circle(ctx, sk.rng(72), cx, cy, R, { lw: 2 });
      ctx.fillStyle = C.blue; ctx.strokeStyle = C.ink; ctx.lineWidth = 1.4;
      ctx.beginPath(); ctx.arc(cx, cy, re, 0, PI * 2); ctx.fill(); ctx.stroke();
      ctx.fillStyle = C.green;
      ctx.beginPath(); ctx.ellipse(cx - re * 0.3, cy - re * 0.25, re * 0.42, re * 0.28, -0.5, 0, PI * 2); ctx.fill();
      ctx.beginPath(); ctx.ellipse(cx + re * 0.35, cy + re * 0.4, re * 0.3, re * 0.2, 0.6, 0, PI * 2); ctx.fill();
      // the launch pad, always at the top
      ctx.fillStyle = C.red;
      ctx.beginPath(); ctx.moveTo(cx - 3.5, cy - re + 1); ctx.lineTo(cx, cy - re - 7); ctx.lineTo(cx + 3.5, cy - re + 1); ctx.closePath(); ctx.fill();
      // the loop
      const col = o.stable ? C.good : o.peri > 0 ? C.warn : C.bad;
      if (o.p > 1) {
        const first = fl.theta - o.dir * o.f, top = Sim.PLANET_R + TURN_ALT;
        ctx.strokeStyle = col; ctx.lineWidth = 2.6; ctx.lineCap = "round";
        ctx.beginPath();
        let pen = false;
        for (let i = 0; i <= 90; i++) {
          const nu = (i / 90) * PI * 2, den = 1 + o.e * Math.cos(nu), m = den > 0.02 ? o.p / den / PX_PER_M : Infinity;
          if (m < Sim.PLANET_R || m > top) { pen = false; continue; }
          const q = spot(first + o.dir * nu, m);
          if (pen) ctx.lineTo(q.x, q.y); else ctx.moveTo(q.x, q.y);
          pen = true;
        }
        ctx.stroke();
      }
      const me = spot(fl.theta, Sim.PLANET_R + Math.max(0, fl.alt));
      ctx.fillStyle = C.red; ctx.strokeStyle = C.ink; ctx.lineWidth = 1.4;
      ctx.beginPath(); ctx.arc(me.x, me.y, 4, 0, PI * 2); ctx.fill(); ctx.stroke();
      // plain words, and the sideways speed against the speed an orbit needs
      const words = fl.inOrbit ? "in orbit" : o.stable ? "that's an orbit!" : o.peri >= Sim.ORBIT_LOW ? "swings up to the Moon's pull" : o.peri > 500 ? "dips to " + fmtAlt(o.peri) + ": too low" : "";
      const lx = tall ? cx + R + 12 : cx - R, bw = R * 2, by = tall ? cy - 12 : cy + R + 26;
      if (words) T(words, tall ? lx : cx, tall ? by - 10 : cy + R + 17, { size: 13, align: tall ? "left" : "center", color: col, halo: C.white, haloW: 4 });
      const side = Math.abs(fl.vel.x), mark = bw * 0.8, fill = clamp((side / o.vcirc) * mark, 0, bw - 2);
      ctx.fillStyle = "rgba(255,253,246,0.93)"; ctx.fillRect(lx, by, bw, 10);
      ctx.fillStyle = side >= o.vcirc * 0.985 ? C.good : C.info; ctx.fillRect(lx + 1, by + 1, fill, 8);
      sk.rect(ctx, sk.rng(73), lx, by, bw, 10, { lw: 1.3 });
      ctx.strokeStyle = C.ink; ctx.lineWidth = 2;
      ctx.beginPath(); ctx.moveTo(lx + mark, by - 4); ctx.lineTo(lx + mark, by + 14); ctx.stroke();
      const dark = fl.alt > 6500;
      T("sideways " + Math.round(side / PX_PER_M) + " m/s", lx, by + 26, { size: 13, color: dark ? C.white : C.ink });
      T("orbit needs " + Math.round(o.vcirc / PX_PER_M), lx, by + 41, { size: 12, color: dark ? C.white : C.soft });
    }

    // High up, the edge of the world shows along the bottom of the screen, and the land slides by as you go round.
    function drawLimb() {
      const show = clamp((fl.alt - 6500) / 7000, 0, 1) * (1 - flip);
      if (show < 0.01) return;
      const R = Math.max(W, 760) * 1.5, peek = show * (H > W ? 190 : 120), cx = W / 2, cy = H + R - peek;
      ctx.save();
      ctx.fillStyle = "rgba(190,226,247,0.35)";
      ctx.beginPath(); ctx.arc(cx, cy, R + 9, 0, PI * 2); ctx.fill();
      ctx.fillStyle = C.blue;
      ctx.beginPath(); ctx.arc(cx, cy, R, 0, PI * 2); ctx.fill();
      ctx.clip();
      const r = sk.rng(4242), N = 16;
      for (let i = 0; i < N; i++) {
        const home = ((i + r() * 0.7) / N) * PI * 2, deep = 16 + r() * 60, wide = 50 + r() * 110, high = 12 + r() * 16, cloud = r() < 0.3;
        const a = Sim.wrapDeg((home - fl.theta) / DEG) * DEG;
        if (Math.abs(a) > 0.7) continue;
        ctx.fillStyle = cloud ? "rgba(255,253,246,0.85)" : C.green;
        ctx.beginPath(); ctx.ellipse(cx + Math.sin(a) * (R - deep), cy - Math.cos(a) * (R - deep), wide, high, a, 0, PI * 2); ctx.fill();
      }
      ctx.restore();
      // home: the launch tower, a speck on the edge
      const a = Sim.wrapDeg(-fl.theta / DEG) * DEG;
      if (Math.abs(a) < 0.7) {
        ctx.save();
        ctx.translate(cx + Math.sin(a) * R, cy - Math.cos(a) * R); ctx.rotate(a);
        ctx.strokeStyle = C.red; ctx.lineWidth = 2.5;
        ctx.beginPath(); ctx.moveTo(0, 2); ctx.lineTo(0, -15); ctx.moveTo(-4, -15); ctx.lineTo(4, -15); ctx.stroke();
        ctx.restore();
      }
      ctx.strokeStyle = C.ink; ctx.lineWidth = 2;
      ctx.beginPath(); ctx.arc(cx, cy, R, 0, PI * 2); ctx.stroke();
    }

    // Which way up am I? A dial that always matches the screen: the little rocket is your rocket,
    // the green slice is "upright enough to land", and the ring is where to point the nose to slow down.
    function drawDial() {
      const g = fl.guide;
      if (!g || fl.state === "pad") return;
      const cx = 74, cy = 236, R = 56, turn = flip * 180;
      const at = (deg, rad) => ({ x: cx + Math.sin(deg * DEG) * rad, y: cy - Math.cos(deg * DEG) * rad });
      ctx.fillStyle = "rgba(255,253,246,0.93)";
      ctx.beginPath(); ctx.arc(cx, cy, R, 0, PI * 2); ctx.fill();
      const up = g.upright + turn, tilt = fl.legs >= 2 ? 35 : 25;
      ctx.fillStyle = "rgba(132,198,111,0.55)";
      ctx.beginPath(); ctx.moveTo(cx, cy); ctx.arc(cx, cy, R - 2, (up - tilt) * DEG - PI / 2, (up + tilt) * DEG - PI / 2); ctx.closePath(); ctx.fill();
      sk.circle(ctx, sk.rng(71), cx, cy, R, { lw: 2 });
      const moving = fl.speed > 12 && fl.state === "flying";
      const off = Sim.wrapDeg(g.retro - fl.angle), lined = Math.abs(off) < 12;
      const aimO = fl.state === "flying" ? g.orbitAim : null;
      const linedO = !!aimO && Math.abs(Sim.wrapDeg(aimO.angle - fl.angle)) < 12;
      if (aimO) {
        // where to point for the burn that makes an orbit
        const q = at(aimO.angle + turn, R - 11);
        ctx.save();
        ctx.translate(q.x, q.y); ctx.rotate(PI / 4);
        ctx.fillStyle = linedO ? C.good : C.info; ctx.strokeStyle = C.white; ctx.lineWidth = 2;
        ctx.fillRect(-6.5, -6.5, 13, 13); ctx.strokeRect(-6.5, -6.5, 13, 13);
        ctx.restore();
      }
      if (moving) {
        const m = at(g.retro + 180 + turn, R - 9), q = at(g.retro + turn, R - 11);
        ctx.fillStyle = C.soft; ctx.beginPath(); ctx.arc(m.x, m.y, 3.2, 0, PI * 2); ctx.fill();
        ctx.strokeStyle = lined ? C.good : C.warn; ctx.lineWidth = 3;
        ctx.beginPath(); ctx.arc(q.x, q.y, 8.5, 0, PI * 2); ctx.stroke();
      }
      ctx.save();
      ctx.translate(cx, cy);
      ctx.rotate((fl.angle + turn) * DEG);
      ctx.scale(1.3, 1.3);
      ctx.lineWidth = 1.4; ctx.strokeStyle = C.ink; ctx.lineJoin = "round";
      ctx.fillStyle = C.red;
      ctx.beginPath(); ctx.moveTo(-6, 8); ctx.lineTo(-13, 19); ctx.lineTo(-6, 17); ctx.closePath(); ctx.fill(); ctx.stroke();
      ctx.beginPath(); ctx.moveTo(6, 8); ctx.lineTo(13, 19); ctx.lineTo(6, 17); ctx.closePath(); ctx.fill(); ctx.stroke();
      ctx.fillStyle = C.white; ctx.fillRect(-6, -10, 12, 27); ctx.strokeRect(-6, -10, 12, 27);
      ctx.fillStyle = C.red;
      ctx.beginPath(); ctx.moveTo(-6, -10); ctx.lineTo(0, -25); ctx.lineTo(6, -10); ctx.closePath(); ctx.fill(); ctx.stroke();
      if (fl.active) { ctx.fillStyle = C.orange; ctx.beginPath(); ctx.moveTo(-4, 18); ctx.lineTo(0, 30); ctx.lineTo(4, 18); ctx.closePath(); ctx.fill(); }
      ctx.restore();

      // plain words under the dial
      const say = (str, y, col, size) => T(str, 16, y, { size: size || 16, color: col, halo: C.white, haloW: 4 });
      const round = !!fl.orbit && Math.abs(fl.vel.x) > 600;      // going round the world, not just falling
      const falling = !round && g.v > 20 && fl.chuteOpen < 0.1 && fl.state === "flying" && (fl.moonSide || !fl.chutes || fl.chuteOut === false && fl.alt < 3000);
      let y = mapOn() && W > H ? 376 : cy + R + 20;
      if (fl.computer && fl.auto !== "off") { say("computer: " + fl.auto, y, C.info); y += 19; }
      // on the way up: how far would you coast if you stopped the engines now?
      if (fl.scopes && fl.state === "flying" && !fl.moonSide && fl.vel.y < 0 && fl.alt > 300) {
        const peak = fl.coastPeak();
        if (peak >= TURN_ALT) {
          say("coasting will reach the Moon!", y, C.good); y += 19;
          if (fl.active) { say("engines off (X) saves fuel for landing", y, C.good, 13.5); y += 17; }
        } else { say("coasting reaches " + fmtAlt(peak), y, fl.alt > 6500 ? C.info : C.ink); y += 19; }
      }
      if (fl.inOrbit) {
        say("in orbit!" + (fl.laps ? "  laps: " + fl.laps : ""), y, C.good); y += 19;
        if (fl.fuelLeft()) { say("to come home: nose on the ring, engines on", y, C.soft, 13); y += 17; }
        else { say("no fuel left: one lap, then pickup", y, C.soft, 13); y += 17; }
      } else if (aimO && fl.auto !== "orbit") {
        const keen = Math.abs(Sim.wrapDeg(fl.angle - g.upright)) > 30 || Math.abs(fl.vel.x) > 200;
        if (!keen) { say("blue mark: burn there for orbit", y, C.soft, 13); y += 17; }
        else if (!linedO) { say("aim the nose at the blue mark", y, C.info); y += 19; }
        else { say(fl.active ? "stay on the blue mark..." : "on the mark. Engines on!", y, C.good); y += 19; }
      }
      if (falling && (fl.moonSide || !fl.chutes)) {
        if (!(fl.computer && fl.auto !== "off")) {
          if (lined) say("nose is on the ring. Burn to slow!", y, C.good);
          else say(off > 0 ? "turn right  >  (D)" : "turn left  <  (A)", y, C.bad, 18);
          y += 19;
          say("aim the nose at the ring to brake", y, C.soft, 13);
          y += 17;
        }
        if (fl.computer && g.short) { say("not enough fuel to stop!", y, C.bad); y += 19; }
        if (fl.computer && fl.auto !== "land") {
          if (g.a <= 0) say(fl.decouplers ? "this stage can't stop you. Drop it!" : "engines too weak to stop!", y, C.bad);
          else if (g.lead <= 0.3) say("BRAKE NOW!", y + 4, C.bad, 22);
          else if (g.lead < 30) say("brake in " + Math.ceil(g.lead) + " s", y, C.info);
        }
      }
    }

    function frame(dt) {
      time += dt;
      // --- controls
      const flying = fl.state === "flying", pad = fl.state === "pad", parked = fl.state === "parked", roving = fl.state === "roving";
      let steer = (keys.has("arrowright") || keys.has("d") ? 1 : 0) - (keys.has("arrowleft") || keys.has("a") ? 1 : 0);
      // bigger buttons under thumbs
      const tallF = H > W;
      const SB = touch ? { y: H - 106, w: 96, h: 92, x2: 116 } : { y: H - 74, w: 66, h: 60, x2: 86 };
      const BH = touch ? 74 : 54, MY = H - (touch ? 100 : 80), MH = touch ? 86 : 66, MX = W - 190;
      // upright, the smaller buttons sit in a row above the steering
      const BY = tallF ? SB.y - BH - 12 : H - (touch ? 88 : 68);
      const BX = tallF ? [14, 148, 282] : [W - 592, W - 458, W - 324];   // computer, parachute, engines
      if (held(14, SB.y, SB.w, SB.h)) steer -= 1;
      if (held(SB.x2, SB.y, SB.w, SB.h)) steer += 1;
      steer = clamp(steer, -1, 1);
      let doMain = pressed.has("space"), doEng = pressed.has("x"), doChute = pressed.has("p"), doEnd = pressed.has("escape"), doComp = pressed.has("c"), doDrive = pressed.has("r");

      fl.advance(dt, steer);
      for (const e of fl.events) handle(e);
      fl.events.length = 0;
      if (fl.state === "done") { finish(); return; }

      // --- effects
      const simDt = dt * fl.warp;
      const th = fl.angle * DEG, dir = { x: Math.sin(th), y: -Math.cos(th) };
      flameT -= dt;
      if (flameT <= 0) { flameT = 0.06; flameSeed++; }
      smokeAcc += dt * 34;
      const nPuff = Math.floor(smokeAcc);
      smokeAcc -= nPuff;
      let roar = 0;
      for (const p of fl.parts) {
        if (!p.firing) continue;
        roar += p.power;
        for (let i = 0; i < nPuff; i++) {
          const w = fl.worldOf(p, 0, 26);
          const sp = 200 + Math.random() * 140;
          puff(w.x, w.y, fl.vel.x * 0.5 - dir.x * sp + (Math.random() - 0.5) * 70, fl.vel.y * 0.5 - dir.y * sp, 4 + Math.random() * 5, 0.3 + Math.random() * 0.35, p.type === "vac" ? "spark" : Math.random() < 0.3 ? "fire" : "smoke");
          if (fl.alt < 45 && !fl.moonSide && Math.random() < 0.5)
            puff(w.x + (Math.random() - 0.5) * 40, -6, (Math.random() - 0.5) * 520, -5 - Math.random() * 40, 10 + Math.random() * 10, 0.8 + Math.random() * 0.8, "smoke");
        }
      }
      Snd.engine(roar / 2.5);
      for (let i = fx.length - 1; i >= 0; i--) {
        const p = fx[i];
        p.life -= dt;
        if (p.life <= 0) { fx.splice(i, 1); continue; }
        p.x += p.vx * dt; p.y += p.vy * dt;
        const k = Math.max(0, 1 - 1.6 * dt);
        p.vx *= k; p.vy *= k;
      }
      for (let i = debris.length - 1; i >= 0; i--) {
        const d = debris[i];
        const alt = (fl.cap0 - d.y) / PX_PER_M;
        d.vy += Sim.gravityAt(alt) * simDt;
        d.x += d.vx * simDt; d.y += d.vy * simDt;
        d.angle += d.av * simDt;
        d.t += simDt;
        if (d.y > -12 && d.vy > 0) { d.y = -12; d.vx *= 0.5; d.vy *= -0.25; d.av *= 0.5; }
        if (d.y < fl.moonY + 12 && d.vy < 0) { d.y = fl.moonY + 12; d.vx *= 0.5; d.vy *= -0.25; d.av *= 0.5; }
        if (d.t > 14 || Math.abs(d.y - fl.pos.y) > 3000) debris.splice(i, 1);
      }
      for (let i = pops.length - 1; i >= 0; i--) { pops[i].t += dt; if (pops[i].t > 1) pops.splice(i, 1); }
      if (boom) boom.t += dt;
      if (moonParty > 0) moonParty += dt;
      flashT -= dt;
      shake = Math.max(0, shake - dt * 30);
      if (hadChute && !chuteNag && flying && !fl.chuteOut && fl.chutes && fl.vel.y > 0 && fl.alt < (fl.speed > 600 ? Sim.CHUTE_ALT - 100 : 2200) && fl.alt > 80) {
        chuteNag = true;
        flash("Parachute! Press P", "gold");
      }

      // --- camera
      const wantFlip = clamp((fl.alt - (TURN_ALT - 1200)) / 2400, 0, 1);
      flip = wantFlip * wantFlip * (3 - 2 * wantFlip);
      if (fl.state === "roving") {
        // follow the rover, looking a little ahead, with the ground low on the screen
        const R = fl.rover, k = Math.min(1, dt * 4.5);
        cam.x = mix(cam.x, R.x + R.vx * 0.35, k);
        cam.y = mix(cam.y, fl.moonY + 135 + R.y * 0.6, k);
        roveCam = 1.6;
        if (R.onGround && Math.abs(R.vx) > 110 && Math.random() < dt * 22) puff(R.x + Math.sign(R.vx) * -22, fl.moonY + R.y + 3, -R.vx * 0.25, 15 + Math.random() * 35, 4 + Math.random() * 4, 0.55, "dust");
      } else if (fl.state !== "dead") {
        // ...and glide back to the rocket afterwards
        const k = roveCam > 0 ? Math.min(1, dt * 4) : 1;
        roveCam = Math.max(0, roveCam - dt);
        cam.x = mix(cam.x, fl.pos.x, k);
        cam.y = mix(cam.y, fl.pos.y - 60 * Math.cos(camRot()), k);
      }
      zoom = mix(zoom, fl.state === "roving" ? 0.88 : zoomWant(), Math.min(1, dt * 1.2));
      const view = Math.max(520, H * 0.8) / zoom;

      // --- sky
      const sky = skyAt(fl.alt);
      ctx.fillStyle = "rgb(" + sky.map(Math.round).join(",") + ")";
      ctx.fillRect(0, 0, W, H);
      const wash = Art.wash();
      const wx = (((-cam.x * 0.08) % 512) + 512) % 512, wy = (((-cam.y * 0.08) % 512) + 512) % 512;
      for (let x = -wx; x < W; x += 512) for (let y = -wy; y < H; y += 512) ctx.drawImage(wash, x, y);
      const night = clamp((fl.alt - 4000) / 6000, 0, 1);
      if (night > 0) {
        const st = Art.starfield();
        const sx = (((-cam.x * 0.02) % W) + W) % W, sy = (((-cam.y * 0.02) % H) + H) % H;
        ctx.globalAlpha = night;
        for (const ox of [sx - W, sx]) for (const oy of [sy - H, sy]) ctx.drawImage(st, ox, oy, W, H);
        ctx.globalAlpha = 1;
        const mt = clamp((fl.alt - 6000) / (TURN_ALT - 6000), 0, 1);
        if (flip < 1) sk.blit(ctx, Art.doodle("moonface", 0), W / 2 + 150, 92, 0.2, 0.45 + mt * mt * 1.6, Math.min(1, mt * 5) * (1 - flip));
        if (flip > 0) sk.blit(ctx, Art.doodle("earth", boil(time, 3)), W / 2 - 170, 96, 0, 1, flip);
      }

      drawLimb();

      // --- the world
      ctx.save();
      ctx.translate(W / 2 + (Math.random() - 0.5) * shake, H / 2 - (H > W ? 50 : 0) + (Math.random() - 0.5) * shake);
      ctx.rotate(camRot());
      ctx.scale(zoom, zoom);
      ctx.translate(-cam.x, -cam.y);
      drawDecor(view);
      drawGround(view);
      drawRocket();
      drawAim();
      drawFx();
      ctx.restore();

      // --- pencil streaks when you're really moving
      const rho = Sim.airAt(fl.alt);
      const fast = clamp((fl.speed - 350) / 900, 0, 1) * clamp(rho * 3, 0, 1);
      if (fast > 0.02 && fl.speed > 1) {
        const ux = fl.vel.x / fl.speed, uy = fl.vel.y / fl.speed;
        ctx.strokeStyle = fl.alt > 6500 ? "rgba(255,253,246," + 0.5 * fast + ")" : "rgba(47,43,58," + 0.32 * fast + ")";
        ctx.lineWidth = 1.6;
        ctx.beginPath();
        for (const s of streaks) {
          s.x = (((s.x - ux * fl.speed * dt * 0.9) % W) + W) % W;
          s.y = (((s.y - uy * fl.speed * dt * 0.9) % H) + H) % H;
          const len = 30 + 90 * fast * s.l;
          ctx.moveTo(s.x, s.y);
          ctx.lineTo(s.x + ux * len, s.y + uy * len);
        }
        ctx.stroke();
      }

      // --- HUD and buttons
      drawHud();
      const dark = fl.alt > 6500;
      if (flashT > 0) {
        const pop = 1 + Math.max(0, flashT - 2) * 1.5;
        const col = flashKind === "gold" ? C.warn : flashKind === "bad" ? C.bad : flashKind === "soft" ? C.soft : C.ink;
        ctx.save();
        ctx.globalAlpha = clamp(flashT * 1.5, 0, 1);
        if (tallF) {
          sk.wrap(ctx, tw(flashMsg), W - 200, 22, true).forEach((l, i) => T(l, W / 2 + 56, 200 + i * 26, { size: 22, title: true, align: "center", color: col, halo: C.white, haloW: 6 }));
        } else {
          const size = sk.width(ctx, flashMsg, 34, true) > 640 ? 24 : 34;
          T(flashMsg, W / 2 + 30, 132, { size: size * pop, title: true, align: "center", color: col, halo: C.white, haloW: 7 });
        }
        ctx.restore();
      }
      if (parked && moonParty > 2.5) {
        const can = fl.fuelLeft();
        T(can ? "Press SPACE to fly home" : "No fuel to fly home. This is the end of the trip!", tallF ? W / 2 : W / 2 + 30, tallF ? 344 : 200, { size: tallF ? (can ? 25 : 17) : can ? 32 : 24, title: true, align: "center", color: can ? C.bad : C.ink, halo: C.white, haloW: 7 });
        if (can || fl.canDrive()) T(can ? "or end the flight here and keep your Moon landing" : "Go for a drive first, then end the flight here", tallF ? W / 2 : W / 2 + 30, tallF ? 370 : 228, { size: tallF ? 15.5 : 17, align: "center", color: C.ink, halo: C.white, haloW: 5 });
        if (fl.canDrive()) T(fl.rover ? (touch ? "Battery left. Tap Drive rover to go again!" : "Battery left. Press R to drive again!") : touch ? "The rover is ready. Tap Drive rover!" : "The rover is ready. Press R to drive!", tallF ? W / 2 : W / 2 + 30, tallF ? 396 : 256, { size: tallF ? 17 : 20, title: true, align: "center", color: C.info, halo: C.white, haloW: 6 });
      }
      if (pad) {
        ctx.globalAlpha = 0.65 + 0.35 * Math.sin(time * 5);
        T("Press SPACE to lift off!", tallF ? W / 2 : W / 2 + 30, 210, { size: tallF ? 30 : 34, title: true, align: "center", color: C.bad, halo: C.white, haloW: 7 });
        ctx.globalAlpha = 1;
      }
      // steering
      button("<", 14, SB.y, SB.w, SB.h, { size: touch ? 40 : 30, sub: "A", on: steer < 0, quiet: true });
      button(">", SB.x2, SB.y, SB.w, SB.h, { size: touch ? 40 : 30, sub: "D", on: steer > 0, quiet: true });
      mouse.clicked = mouse.clicked && !over(8, SB.y - 6, SB.x2 + SB.w, SB.h + 12);
      if (pad) {
        if (button("LIFT OFF!", MX, MY, 176, MH, { style: "go", size: 28, sub: "space", quiet: true })) doMain = true;
      } else if (parked) {
        if (fl.fuelLeft() && button("FLY HOME", MX, MY, 176, MH, { style: "go", size: 28, sub: "space", quiet: true })) doMain = true;
        if (fl.canDrive() && button("Drive rover", BX[2], BY, 124, BH, { size: 17, sub: "R", style: "green", quiet: true })) doDrive = true;
      } else if (roving) {
        if (button("HOP", MX, MY, 176, MH, { style: "go", size: 28, sub: "space", quiet: true })) doMain = true;
        if (Math.abs(fl.rover.x - fl.rover.home) < 200 && button("Park rover", BX[2], BY, 124, BH, { size: 17, sub: "R", style: "green", quiet: true })) doDrive = true;
      } else if (flying) {
        if (fl.decouplers > 0 && button("DROP STAGE", MX, MY, 176, MH, { style: "go", size: 25, sub: "space", quiet: true })) doMain = true;
        if (button(fl.enginesOn ? "Engines off" : "Engines on", BX[2], BY, 124, BH, { size: 17, sub: "X", style: fl.enginesOn ? "plain" : "red", quiet: true })) doEng = true;
        if (fl.chutes > 0 && !fl.chuteOut && !fl.moonSide && button("Parachute", BX[1], BY, 124, BH, { size: 17, sub: "P", style: "green", quiet: true })) doChute = true;
        if (fl.computer && button("Computer: " + fl.auto, BX[0], BY, 124, BH, { size: 15.5, sub: "C", style: fl.auto === "off" ? "plain" : "on", quiet: true })) doComp = true;
      }
      if (pad || flying || parked || roving) {
        if (button(pad ? "back to workshop" : parked || roving ? "end flight here" : fl.inOrbit ? "end flight in orbit" : "end flight", W - 136, 12, 122, 28, { size: 14, sub: "", quiet: true })) doEnd = true;
        if (!touch) T("esc", W - 142, 31, { size: 12, align: "right", color: dark ? C.white : C.soft });
      }

      // stars can be grabbed with a click or a tap, as well as by flying through them (the buttons above get the press first)
      if (flying) {
        const a = -camRot(), sx = mouse.x - W / 2, sy = mouse.y - (H / 2 - (H > W ? 50 : 0));
        const wx = cam.x + (sx * Math.cos(a) - sy * Math.sin(a)) / zoom, wy = cam.y + (sx * Math.sin(a) + sy * Math.cos(a)) / zoom;
        let hit = null, best = Math.max(24, (touch ? 46 : 32) / zoom) ** 2;   // a finger gets more room than a mouse
        for (const s of fl.stars) {
          if (s.got) continue;
          const d = (s.x - wx) ** 2 + (s.y - wy) ** 2;
          if (d < best) { best = d; hit = s; }
        }
        if (hit) { cursor = "pointer"; if (mouse.clicked) { mouse.clicked = false; fl.grabStar(hit); } }
      }

      if (doMain) { if (pad) fl.ignite(); else if (roving) fl.hop(); else if (parked) fl.relaunch(); else fl.stage(); }
      if (doDrive) { if (roving) fl.parkRover(); else if (parked) fl.drive(); }
      if (doEng) fl.toggleEngines();
      if (doChute) fl.deployChute();
      if (doComp && flying) fl.setAuto();
      if (doEnd) {
        if (pad) { Snd.engine(0); go(Workshop()); return; }
        fl.endEarly();
      }
      if (pressed.has("m")) { save.mute = !save.mute; Snd.setMute(save.mute); persist(); }
    }

    return { frame, fl };
  }

  // ------------------------------------------------------------
  // RESULTS
  // ------------------------------------------------------------
  function Results(R) {
    let time = 0, lastTick = 0;
    const { result, sum, rw } = R;
    const shop = ORDER.concat(ORDER.flatMap((t) => (PARTS[t].subs || []).filter((v) => v !== t)));   // every part, and every size of it
    const afford = shop.filter((t) => !save.owned.includes(t) && (!PARTS[t].needs || save.owned.includes(PARTS[t].needs)) && PARTS[t].cost <= save.coins && PARTS[t].cost > R.oldCoins).map((t) => PARTS[t].name);
    if (!save.big && save.coins >= BIG_COST && R.oldCoins < BIG_COST) afford.push("the bigger workshop");

    function frame(dt) {
      time += dt;
      paperBG();
      const narrow = W < 700, PWd = Math.min(620, W - 16), L = W / 2 - PWd / 2 + (narrow ? 34 : 80), RR = W / 2 + PWd / 2 - (narrow ? 26 : 48);
      sk.blit(ctx, Art.panel(PWd, 540, "paper", 8), W / 2, 300);
      sk.blit(ctx, Art.tape(90, 2), W / 2 - PWd * 0.32, 32, -0.08);
      sk.blit(ctx, Art.tape(90, 3), W / 2 + PWd * 0.32, 32, 0.06);

      T(result.title, W / 2, 92, { size: Math.min(50, (50 * (PWd - 50)) / sk.width(ctx, result.title, 50, true)), title: true, align: "center", color: result.good ? C.ink : C.bad });
      sk.blit(ctx, Art.doodle("scribble"), W / 2, 104, 0, 1.5);
      sk.wrap(ctx, tw(result.detail), Math.min(520, PWd - 50), 16.5).forEach((l, i) => T(l, W / 2, 130 + i * 19, { size: 16.5, align: "center", color: C.soft }));

      T(sum.moonLanded ? "The Moon" : fmtAlt(sum.maxAlt), W / 2, 216, { size: narrow ? 48 : 62, title: true, align: "center" });
      T(sum.moonLanded ? "30 km from home" : "highest point", W / 2, 238, { size: 15, align: "center", color: C.soft });
      if (rw.newBest) {
        ctx.save();
        ctx.translate(narrow ? W / 2 + 152 : W / 2 + 214, narrow ? 200 : 196);
        if (narrow) ctx.scale(0.7, 0.7);
        ctx.rotate(0.22 + Math.sin(time * 4) * 0.03);
        sk.rrect(ctx, sk.rng(5 + boil(time, 4)), -66, -20, 132, 40, 6, { stroke: C.bad, lw: 2.4 });
        T("NEW RECORD", 0, 2, { size: 22, title: true, align: "center", base: "middle", color: C.bad });
        ctx.restore();
      }

      const lines = rw.lines;
      const step = Math.min(24, 180 / Math.max(1, lines.length));
      let y = 272;
      if (!lines.length) T("No coins this time. Try a different design!", W / 2, y + 30, { size: 18, align: "center", color: C.soft });
      lines.forEach(([label, coins], i) => {
        if (time < 0.25 + i * 0.12) return;
        const mission = label.startsWith("Mission:");
        if (mission) sk.blit(ctx, Art.doodle("check"), L - 16, y - 5, 0, 0.62);
        T(label, L, y, { size: Math.min(17, step * 0.74), color: mission ? C.good : C.ink });
        T("+" + coins, RR, y, { size: Math.min(17, step * 0.74), align: "right", color: mission ? C.good : C.ink });
        y += step;
      });
      const shown = Math.round(rw.total * clamp((time - 0.4) / 0.9, 0, 1));
      if (shown !== lastTick && shown > 0) { lastTick = shown; if (shown % Math.max(1, Math.ceil(rw.total / 12)) === 0) Snd.coin(); }
      sk.line(ctx, sk.rng(77), L - 10, 458, RR, 458, { lw: 1.6 });
      T("Coins earned", L, 484, { size: 22, title: true });
      coinTag(RR - sk.width(ctx, String(shown), 24) - 20, 484, "+" + shown, 24);
      const have = "You now have " + save.coins + (afford.length ? ".  You can afford " + afford.slice(0, 2).join(" and ") + "!" : ".");
      T(have, W / 2, 508, { size: Math.min(15, (15 * (PWd - 30)) / sk.width(ctx, have, 15)), align: "center", color: afford.length ? C.good : C.soft });

      const BW = narrow ? (PWd - 34) / 2 : 264, BX0 = narrow ? W / 2 - PWd / 2 + 12 : 208;
      if (button("Back to the workshop", BX0, 522, BW, 44, { size: narrow ? 16 : 19, sub: "Enter", style: "go" }) || pressed.has("enter")) { go(Workshop()); return; }
      if (button("Fly it again", BX0 + BW + (narrow ? 10 : 16), 522, BW, 44, { size: narrow ? 16 : 19, sub: "R" }) || pressed.has("r")) { go(FlightScene()); return; }
    }
    return { frame };
  }

  // ------------------------------------------------------------
  // Main loop
  // ------------------------------------------------------------
  let scene = null, last = 0;
  function go(s) { scene = s; tapZone = s.zone || null; aim = null; touches.clear(); pinch = null; resize(); }

  // Upright workshop: tabs to jump between the three parts of the bench, and your coins.
  function drawBar() {
    if (!view.pan) return;
    const d = cv.width / view.cw, mid = view.x + winW() / 2;
    let cur = 0;
    PAGES.forEach((p, i) => { if (Math.abs(p[1] - mid) < Math.abs(PAGES[cur][1] - mid)) cur = i; });
    ctx.save();
    ctx.setTransform(d, 0, 0, d, 0, 0);
    ctx.globalAlpha = 1;
    ctx.fillStyle = "#2d2a33";
    ctx.fillRect(0, view.ch - BAR, view.cw, BAR);
    ctx.font = '21px "Patrick Hand", sans-serif';
    ctx.textAlign = "center"; ctx.textBaseline = "middle";
    ctx.lineWidth = 2;
    barRects().forEach((r, i) => {
      ctx.beginPath();
      if (ctx.roundRect) ctx.roundRect(r.x, r.y, r.w, r.h, 9); else ctx.rect(r.x, r.y, r.w, r.h);
      ctx.fillStyle = i === cur ? "#ffe27a" : C.paper;
      ctx.fill();
      ctx.strokeStyle = C.ink; ctx.stroke();
      ctx.fillStyle = C.ink;
      ctx.fillText(PAGES[i][0], r.x + r.w / 2, r.y + r.h / 2 + 1);
    });
    const cx = view.cw - 68, cy = view.ch - BAR / 2;
    ctx.beginPath(); ctx.arc(cx, cy, 9, 0, PI * 2);
    ctx.fillStyle = C.gold; ctx.fill();
    ctx.strokeStyle = C.ink; ctx.lineWidth = 1.5; ctx.stroke();
    ctx.fillStyle = C.paper; ctx.textAlign = "left";
    ctx.fillText(String(save.coins), cx + 15, cy + 1);
    ctx.restore();
  }

  // A magnifying glass over the finger, so you can see the square you are about to tap.
  const loupeCv = document.createElement("canvas");
  function drawLoupe() {
    if (aim === null || !tapZone) return;
    const K = SC * view.z, R = 64, src = (2 * R) / 2.1, px = Math.max(8, Math.round(src * K));
    let lx = mouse.x, ly = mouse.y - 108;
    if (ly < view.y + R + 6) { lx = mouse.x - 128; ly = Math.max(view.y + R + 6, mouse.y - 24); }
    if (lx < view.x + R + 6) lx = mouse.x + 128;
    if (loupeCv.width !== px) { loupeCv.width = px; loupeCv.height = px; }
    const lc = loupeCv.getContext("2d");
    lc.fillStyle = C.paper;
    lc.fillRect(0, 0, px, px);
    lc.drawImage(cv, Math.round((mouse.x - view.x - src / 2) * K), Math.round((mouse.y - view.y - src / 2) * K), px, px, 0, 0, px, px);
    ctx.save();
    applyView();
    ctx.globalAlpha = 1;
    ctx.beginPath(); ctx.arc(lx, ly, R, 0, PI * 2); ctx.clip();
    ctx.drawImage(loupeCv, lx - R, ly - R, R * 2, R * 2);
    ctx.restore();
    ctx.save();
    applyView();
    ctx.strokeStyle = C.ink; ctx.lineWidth = 3.5;
    ctx.beginPath(); ctx.arc(lx, ly, R, 0, PI * 2); ctx.stroke();
    ctx.restore();
  }

  function tick(ts) {
    const dt = Math.min(0.1, (ts - last) / 1000 || 0);
    last = ts;
    step(dt);
    requestAnimationFrame(tick);
  }
  // One whole frame: presses, the scene, and the layers on top. (Tests call this to move the game along by hand.)
  function step(dt) {
    if (view.pan) {
      if (view.goal !== null) {   // gliding to a tab
        const a = 1 - Math.exp(-dt * 12);
        view.z = mix(view.z, 1, a);
        const ww = winW(), tx = ww >= W ? (W - ww) / 2 : clamp(view.goal - ww / 2, 0, W - ww);
        view.x = mix(view.x, tx, a);
        if (Math.abs(view.x - tx) < 0.6 && Math.abs(view.z - 1) < 0.004) { view.x = tx; view.z = 1; view.goal = null; }
        clampView();
      }
      ctx.setTransform(1, 0, 0, 1, 0, 0);
      ctx.fillStyle = "#2d2a33";
      ctx.fillRect(0, 0, cv.width, cv.height);
    }
    applyView();
    ctx.lineCap = "round";
    ctx.lineJoin = "round";
    ctx.globalAlpha = 1;
    cursor = "default";
    const at = clicks.shift(), real = { x: mouse.x, y: mouse.y };
    if (at) { mouse.x = at.x; mouse.y = at.y; if (at.right) mouse.rclicked = true; else mouse.clicked = true; }
    scene.frame(dt);
    grainOver();
    drawLoupe();
    drawBar();
    if (at) { mouse.x = real.x; mouse.y = real.y; }
    mouse.clicked = false;
    mouse.rclicked = false;
    pressed.clear();
    cv.style.cursor = cursor;
  }

  function start() {
    resize();
    go(Workshop());
    requestAnimationFrame(tick);
  }

  // Wait a moment for the handwriting fonts, but never get stuck on them.
  const fonts = document.fonts && document.fonts.load
    ? Promise.all([document.fonts.load('20px "Patrick Hand"'), document.fonts.load('20px "Gochi Hand"')]).catch(() => {})
    : Promise.resolve();
  Promise.race([fonts, new Promise((res) => setTimeout(res, 1800))]).then(start);

  window.SS2 = { get save() { return save; }, get scene() { return scene; }, go, Workshop, FlightScene, persist, step };
})();
