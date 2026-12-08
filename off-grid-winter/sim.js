// Off-Grid Survival: hourly energy simulation (no DOM). Loaded by index.html, and by Node for tuning.
(function (g) {
  const T = {
    CAP: 10,          // battery bank, kWh
    PV_PEAK: 0.9,     // kW at noon on a clear winter day (1.8 kW array, low sun)
    GEN_KW: 1.5,      // generator charge rate, kW
    GEN_LPH: 0.8,     // generator fuel burn, litres per hour
    GEN_RUN_H: 2,     // hours per manual run
    AUTO_LO: 0.2,     // auto-start below this share of capacity
    AUTO_HI: 0.7,     // auto-stop at this share
    IDLE: 0.02,       // inverter and charge controller, kW
    FUEL0: 40,        // litres at the start
    DAYS: 30
  };

  const LOADS = [
    { id: 'pump', name: 'Well pump', kw: 0.8, note: 'Refills the water tank. Runs 15 min when the tank is below 90%.' },
    { id: 'tape', name: 'Heat tape', kw: 0.06, note: 'Keeps the water line thawed. Draws only below 0 °C.' },
    { id: 'blower', name: 'Stove blower', kw: 0.09, note: 'Pushes stove heat around the cabin.' },
    { id: 'freezer', name: 'Freezer', kw: 0.05, note: 'Average draw while the compressor cycles.' },
    { id: 'lights', name: 'Lights', kw: 0.06, note: 'Draw only after dark: 07:00 and 17:00–23:00.' },
    { id: 'radio', name: 'Radio', kw: 0.02, note: 'The 19:00 broadcast gives tomorrow’s forecast.' }
  ];

  const MODES = [
    { id: 'off', name: 'Off' },
    { id: 'day', name: 'Day', hint: '07–18' },
    { id: 'night', name: 'Night', hint: '18–07' },
    { id: 'all', name: 'Always' }
  ];

  const WX = [
    { k: 'clear', name: 'Clear', sun: 1, dT: -3 },
    { k: 'part', name: 'Partly cloudy', sun: 0.6, dT: -1 },
    { k: 'over', name: 'Overcast', sun: 0.25, dT: 1 },
    { k: 'snow', name: 'Snow', sun: 0.1, dT: 2 },
    { k: 'storm', name: 'Storm', sun: 0.03, dT: -1 }
  ];

  // Seeded random that lives in plain JSON state, so a saved game replays the same.
  function rand(s) {
    let t = (s.seed = (s.seed + 0x6d2b79f5) | 0);
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  }
  const clamp = (v, a, b) => Math.max(a, Math.min(b, v));

  function newGame(seed) {
    const s = { seed: seed >>> 0 || 1 };
    s.startSeed = s.seed;
    const wx = [], fc = [];
    let type = 1, snap = 0;
    for (let d = 1; d <= T.DAYS + 1; d++) {
      const r = rand(s);
      if (r < 0.45) { /* the system holds */ }
      else if (r < 0.82) type = clamp(type + (rand(s) < 0.5 ? -1 : 1), 0, 4);
      else type = Math.floor(rand(s) * 5);
      if (snap === 0 && d > 3 && rand(s) < 0.12) snap = 3 + Math.floor(rand(s) * 3);
      const cold = snap > 0;
      if (snap > 0) { snap--; if (rand(s) < 0.5) type = 0; }
      const base = -4 - 14 * (d / T.DAYS);
      const mean = base + WX[type].dT + (cold ? -10 : 0) + (rand(s) - 0.5) * 4;
      const lo = Math.round(mean - 5), hi = Math.round(mean + 4);
      let ft = type;
      if (rand(s) < 0.25) ft = clamp(type + (rand(s) < 0.5 ? -1 : 1), 0, 4);
      wx.push({ t: type, lo, hi, cold });
      fc.push({ t: ft, lo: lo + Math.round((rand(s) - 0.5) * 4), hi: hi + Math.round((rand(s) - 0.5) * 4) });
    }
    Object.assign(s, {
      day: 1, batt: 7, fuel: T.FUEL0, tank: 80, ice: 0, fz: -18, tin: 19, morale: 80,
      loads: { pump: 'day', tape: 'all', blower: 'night', freezer: 'all', lights: 'night', radio: 'night' },
      auto: true, heard: true, wx, fc, genLog: 0, last: null, over: null, won: false,
      totals: { solar: 0, gen: 0, fuel: 0, blackout: 0 }
    });
    return s;
  }

  const sunAt = c => (c >= 8 && c < 16 ? Math.sin(Math.PI * (c + 0.5 - 8) / 8) : 0);
  const tempAt = (w, c) => (w.lo + w.hi) / 2 + ((w.hi - w.lo) / 2) * Math.cos((2 * Math.PI * (c - 14)) / 24);
  const inMode = (m, c) => m === 'all' || (m === 'day' && c >= 7 && c < 18) || (m === 'night' && (c >= 18 || c < 7));
  const dark = c => c === 7 || (c >= 17 && c <= 22);

  // Run one turn (07:00 to 07:00) on state s. wx = the weather used; exact = no random clouds or failed starts (projection).
  function simDay(s, w, exact) {
    const W = WX[w.t], hours = [], events = [];
    let genOn = false, fail = null;
    const tot = { solar: 0, gen: 0, used: 0, fuel: 0, blackout: 0 };
    s.heard = false;
    for (let i = 0; i < 24 && !fail; i++) {
      const c = (7 + i) % 24, temp = tempAt(w, c);
      const solar = T.PV_PEAK * sunAt(c) * W.sun * (exact ? 1 : 0.85 + 0.3 * rand(s));
      const want = {};
      for (const L of LOADS) want[L.id] = inMode(s.loads[L.id], c);
      const draw = {
        pump: want.pump && s.tank < 90 && s.ice < 60 ? 0.2 : 0,
        tape: want.tape && temp < 0 ? 0.06 : 0,
        blower: want.blower ? 0.09 : 0,
        freezer: want.freezer ? 0.05 : 0,
        lights: want.lights && dark(c) ? 0.06 : 0,
        radio: want.radio && c === 19 ? 0.02 : 0
      };
      let demand = T.IDLE;
      for (const k in draw) demand += draw[k];

      if (s.auto && !genOn && s.batt < T.AUTO_LO * T.CAP && s.fuel > 0) {
        if (!exact && temp < -25 && rand(s) < 0.3) {
          if (!events.some(e => e.k === 'nostart')) events.push({ k: 'nostart', c, text: `Generator would not start at ${fmtT(temp)}.` });
        } else genOn = true;
      }
      if (genOn && (s.batt >= T.AUTO_HI * T.CAP || s.fuel <= 0)) genOn = false;
      let gen = 0;
      if (genOn) { const f = Math.min(T.GEN_LPH, s.fuel); gen = T.GEN_KW * f / T.GEN_LPH; s.fuel -= f; tot.fuel += f; }

      const avail = s.batt + solar + gen;
      const out = avail >= demand;
      if (out) s.batt = Math.min(T.CAP, avail - demand);
      else { s.batt = Math.min(T.CAP, avail); tot.blackout++; }
      const on = {};
      for (const k in draw) on[k] = out ? draw[k] : 0;
      const blower = out && want.blower;

      // What the power (or its absence) does to the cabin
      if (c >= 7 && c <= 22) s.tank -= 2.5;
      if (on.pump) s.tank = Math.min(100, s.tank + 12);
      s.ice = temp < 0 && !on.tape ? s.ice - temp * 0.4 : Math.max(0, s.ice - 8);
      s.fz = out && want.freezer ? Math.max(-18, s.fz - 1) : s.fz + 0.5;
      const target = blower ? 20 : Math.min(20, temp + 26);
      s.tin += (target - s.tin) * (blower ? 0.3 : 0.12);
      if (c >= 17 && c <= 22) s.morale = clamp(s.morale + (on.lights ? 1 : -3), 0, 100);
      if (on.radio) s.heard = true;

      tot.solar += solar; tot.gen += gen; tot.used += out ? demand : 0;
      hours.push({ c, temp, solar, gen, load: out ? demand : 0, want: demand, batt: s.batt, out, on, m: { ice: s.ice, tank: s.tank, fz: s.fz, tin: s.tin, morale: s.morale } });

      if (s.ice >= 100) fail = 'The water line froze solid. No water until spring.';
      else if (s.tank <= 0) fail = 'The water tank ran dry.';
      else if (s.fz >= 0) fail = 'The freezer thawed and the food spoiled.';
      else if (s.tin <= 4) fail = 'The cabin got too cold to survive the night.';
      else if (s.morale <= 0) fail = 'Too many dark evenings. You packed up and walked out.';
      if (fail) events.push({ k: 'fail', c, text: fail });
    }
    return { hours, tot, events, fail };
  }

  // Manual generator run in the morning
  function runGen(s) {
    const need = T.GEN_LPH * T.GEN_RUN_H;
    if (s.fuel < need - 1e-9) return false;
    s.fuel -= need; s.totals.fuel += need;
    const kwh = T.GEN_KW * T.GEN_RUN_H;
    s.totals.gen += kwh; s.genLog += kwh;
    s.batt = Math.min(T.CAP, s.batt + kwh);
    return true;
  }

  // Play the real day and move to tomorrow
  function playDay(s) {
    const w = s.wx[s.day - 1];
    const r = simDay(s, w, false);
    r.day = s.day; r.w = w; r.gen0 = s.genLog; s.genLog = 0;
    s.totals.solar += r.tot.solar; s.totals.gen += r.tot.gen; s.totals.fuel += r.tot.fuel; s.totals.blackout += r.tot.blackout;
    s.last = r;
    if (r.fail) s.over = r.fail;
    else if (s.day >= T.DAYS) s.won = true;
    else s.day++;
    return r;
  }

  // What today should look like from the forecast (or a seasonal guess) and the current plan
  function project(s) {
    const c = JSON.parse(JSON.stringify(s));
    const w = s.heard ? s.fc[s.day - 1] : { t: 1, lo: Math.round(-9 - 14 * s.day / T.DAYS), hi: Math.round(-14 * s.day / T.DAYS) };
    return simDay(c, w, true);
  }

  function fmtT(t) { return (Math.round(t) < 0 ? '−' : '') + Math.abs(Math.round(t)) + ' °C'; }

  const api = { T, LOADS, MODES, WX, newGame, simDay, playDay, project, runGen, sunAt, tempAt, fmtT };
  g.OG = api;
  if (typeof module !== 'undefined') module.exports = api;
})(typeof window !== 'undefined' ? window : globalThis);
