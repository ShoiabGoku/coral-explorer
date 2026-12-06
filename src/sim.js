/* RATNAKAR mission simulator. A 2-D section from a fringing reef, down a volcanic slope, to a
   hydrothermal vent field. run() is a pure model: the path comes from the vehicle's own
   plume-tracking logic, so changing the vent or the current changes the dive. View draws it. */
(function (root, factory) {
  const R = root.RTK || (typeof require === 'function' ? require('./physics.js') : null);
  const api = factory(R);
  if (typeof module === 'object' && module.exports) module.exports = api;
  else root.RTKSIM = api;
})(typeof self !== 'undefined' ? self : this, function (R) {
  'use strict';
  const XMAX = 14000, ZTOP = -120, ZBOT = 2700;
  const clamp = (v, a, b) => Math.max(a, Math.min(b, v));
  const smooth01 = v => { const t = clamp(v, 0, 1); return t * t * (3 - 2 * t); };

  /* ---------- Terrain: monotone cubic through control points (depth in m, negative = land) ---------- */
  const TERR = [[0, -40], [250, -6], [420, 1.5], [900, 2.5], [1300, 5], [1460, 9], [1560, 24], [1700, 80], [2000, 220], [2600, 480], [3500, 820], [4600, 1180], [5700, 1480], [6700, 1720], [7500, 1860], [8100, 1905], [8330, 1888], [8420, 1872], [8520, 1895], [8700, 1912], [9200, 1890], [9800, 1720], [10400, 1580], [11000, 1660], [12000, 1990], [13000, 2330], [14000, 2540]];
  function pchip(pts) {
    const n = pts.length, xs = pts.map(p => p[0]), ys = pts.map(p => p[1]), h = [], d = [], m = [];
    for (let i = 0; i < n - 1; i++) { h[i] = xs[i + 1] - xs[i]; d[i] = (ys[i + 1] - ys[i]) / h[i]; }
    m[0] = d[0]; m[n - 1] = d[n - 2];
    for (let i = 1; i < n - 1; i++) {
      if (d[i - 1] * d[i] <= 0) m[i] = 0;
      else { const w1 = 2 * h[i] + h[i - 1], w2 = h[i] + 2 * h[i - 1]; m[i] = (w1 + w2) / (w1 / d[i - 1] + w2 / d[i]); }
    }
    return x => {
      if (x <= xs[0]) return ys[0];
      if (x >= xs[n - 1]) return ys[n - 1];
      let lo = 0, hi = n - 1;
      while (hi - lo > 1) { const mid = (lo + hi) >> 1; if (xs[mid] <= x) lo = mid; else hi = mid; }
      const t = (x - xs[lo]) / h[lo], t2 = t * t, t3 = t2 * t;
      return (2 * t3 - 3 * t2 + 1) * ys[lo] + (t3 - 2 * t2 + t) * h[lo] * m[lo] + (-2 * t3 + 3 * t2) * ys[lo + 1] + (t3 - t2) * h[lo] * m[lo + 1];
    };
  }
  const terr = pchip(TERR), DX = 10, NT = XMAX / DX + 1, TD = new Float64Array(NT);
  for (let i = 0; i < NT; i++) TD[i] = terr(i * DX);
  const seabed = x => { const f = clamp(x, 0, XMAX) / DX, i = Math.min(NT - 2, Math.floor(f)), t = f - i; return TD[i] * (1 - t) + TD[i + 1] * t; };
  const VENT = { x: 8530 }, MOUND = { x: 8420 };
  VENT.z = seabed(VENT.x); MOUND.z = seabed(MOUND.x);

  /* ---------- Plume: Morton-Taylor-Turner rise, then a neutrally buoyant layer carried by the current ---------- */
  function plumeSetup(Qmw, u) {
    const N = 1.5e-3, F = 2.5e-10 * Qmw * 1e6, zmax = 5 * F ** 0.25 * N ** -0.75;
    const zc = 0.75 * zmax, sz = 0.17 * zmax, au = Math.abs(u), dir = au < 0.005 ? 0 : Math.sign(u);
    const P = { Qmw, u, N, F, zmax, zc, sz, au, dir, Ld: 1500 + 80000 * au, Lu: 250 + 2500 * Math.max(0, 0.06 - au) / 0.06, layerZ: VENT.z - zc };
    // blocking: shallowest seabed met on the way from the vent to x
    P.block = new Float64Array(NT);
    const iv = Math.round(VENT.x / DX);
    let mn = TD[iv];
    for (let i = iv; i >= 0; i--) { mn = Math.min(mn, TD[i]); P.block[i] = smooth01((mn - (P.layerZ - 2 * sz)) / (3 * sz)); }
    mn = TD[iv];
    for (let i = iv; i < NT; i++) { mn = Math.min(mn, TD[i]); P.block[i] = smooth01((mn - (P.layerZ - 2 * sz)) / (3 * sz)); }
    return P;
  }
  function plume(x, z, P) {
    const sb = seabed(x);
    if (z > sb) return { c: 0, age: 1e9 };
    const h = VENT.z - z, dxv = x - VENT.x;
    let c = 0, age = 1e9;
    if (h > -2 && h < P.zmax) {                         // rising stem
      const hh = Math.max(h, 0), b = 4 + 0.12 * hh, q = (dxv - P.u * hh / 0.12) / b;
      const cs = Math.min(80, (P.zc / Math.max(hh, 6)) ** (5 / 3)) * Math.exp(-0.5 * q * q) * smooth01((P.zmax - hh) / (0.25 * P.zmax));
      if (cs > c) { c = cs; age = hh / 0.12; }
    }
    const lz = (h - P.zc) / P.sz;                       // spreading layer
    if (Math.abs(lz) < 4) {
      const gx = P.dir === 0 ? Math.exp(-Math.abs(dxv) / 1800) : (dxv * P.dir >= 0 ? Math.exp(-dxv * P.dir / P.Ld) : Math.exp(dxv * P.dir / P.Lu));
      const cl = Math.exp(-0.5 * lz * lz) * gx * P.block[Math.round(clamp(x, 0, XMAX) / DX)];
      if (cl > c) { c = cl; age = P.zc / 0.12 + Math.abs(dxv) / Math.max(P.au, 0.01); }
    }
    const alt = sb - z;                                  // diffuse venting hugging the vent field
    const cd = 3 * Math.exp(-((dxv / 90) ** 2)) * Math.exp(-alt / 25);
    if (cd > c) { c = cd; age = 600; }
    return { c, age };
  }

  /* ---------- What the sensors read ---------- */
  function magnetic(x, alt) {
    const k = 2 * Math.PI / 2600, w = 260, W = Math.hypot(w, 1.2 * alt), w2 = 300, W2 = Math.hypot(w2, 1.2 * alt);
    return 350 * (0.35 * Math.exp(-k * alt) * Math.sin(k * x + 1.1) - 1.6 * (w / W) * Math.exp(-(((x - 8480) / W) ** 2)) + 0.8 * (w2 / W2) * Math.exp(-(((x - 10100) / W2) ** 2)));
  }
  const selfPotential = (x, alt) => -28 * Math.exp(-(((x - MOUND.x) / 110) ** 2)) * Math.exp(-alt / 12) - 6 * Math.exp(-(((x - VENT.x) / 60) ** 2)) * Math.exp(-alt / 10);
  function readings(x, z, P, rnd) {
    const { c, age } = plume(x, z, P), alt = seabed(x) - z, cc = Math.min(c, 6);
    return {
      c, alt,
      turb: 0.012 + 0.16 * cc ** 0.85 + rnd() * 0.0015,
      eh: -70 * Math.min(c, 4) ** 0.7 * Math.exp(-age / 10800) + rnd() * 0.4,
      dT: 25 * Math.min(c, 40) + rnd() * 0.8,
      ch4: 1.2 + 30 * Math.min(c, 30) + rnd() * 0.3,
      mag: magnetic(x, alt) + rnd() * 2.5,
      sp: selfPotential(x, alt) + rnd() * 0.3
    };
  }

  /* ---------- Mission: the vehicle's behaviour, stepped every 4 s ---------- */
  const MODES = [
    { key: 'reef', name: 'Reef transect (reef mode)', power: 'reef', v: 0.35 },
    { key: 'tier1', name: 'Tier 1: sniffing for plumes 200 m above the seafloor', power: 'tier1', v: 1.0 },
    { key: 'track', name: 'Plume tracking: surge and cast', power: 'tier1', v: 0.8 },
    { key: 'tier2', name: 'Tier 2: mapping at 50 m altitude', power: 'tier2', v: 1.0 },
    { key: 'tier3', name: 'Tier 3: photos, magnetics and SP at 5 m', power: 'tier3', v: 0.6 },
    { key: 'sample', name: 'Hovering: laser analysis and sampling', power: 'sample', v: 0.4 },
    { key: 'ascent', name: 'Ascent on weight drop', power: 'transit', v: 0 }
  ];
  const MI = Object.fromEntries(MODES.map((m, i) => [m.key, i]));

  function run(opt = {}) {
    const Q = opt.Q ?? 150, u = opt.u ?? -0.04, kWh = opt.kWh ?? 30, P = plumeSetup(Q, u);
    let seed = 20261205;
    const rnd = () => { seed = (seed * 16807) % 2147483647; return (seed / 2147483647) * 2 - 1; };
    const dt = 4, ev = [], log = (t, text, kind = '') => ev.push({ t, text, kind });
    const cols = ['t', 'x', 'z', 'alt', 'sb', 'mode', 'turb', 'eh', 'dT', 'ch4', 'mag', 'sp', 'E', 'snr', 'rate', 'boat'];
    const rec = Object.fromEntries(cols.map(k => [k, []]));
    const vAscent = R.terminalVel(R.steelWet(R.DESIGN.ascentKg) - R.DESIGN.samplesWetKg + 5);
    const s = { t: 0, x: 1500, z: 0, m: 'reef', head: 1, E: 0, boat: 1500, passes: 0, target: 0, dwell: 0, stage: 0, below: 0, castN: 0, best: 0, bestZ: 0, bestX: 0, ehMin: 0, ehX: 0, spMin: 0, spX: MOUND.x, tMax: 0, tX: VENT.x, anomaly: 0, phaseT: 0, flags: {} };
    let r = readings(s.x, s.z, P, rnd);
    const go = (m, text) => { s.m = m; s.phaseT = s.t; s.passes = 0; if (text) log(s.t, text, 'mode'); };
    log(0, 'Launched from the relay boat over the reef crest. Reef mode: trimmed 1.5 kg light, so the thrusters push water up, away from the coral.', 'mode');
    log(60, 'Reef transect: stereo photomosaic, hyperspectral coral-health map, soundscape recording, 3 eDNA filters.');
    let k = 0;
    while (s.t < 20 * 3600) {
      const sb = seabed(s.x);
      let zT = s.z, vz = 0.3, vx = 0;
      switch (s.m) {
        case 'reef':
          vx = 0.35; zT = sb - 4; vz = 0.35;
          if (sb > 150) go('tier1', 'Reached the mesophotic reef edge at 150 m. Tier 1 begins: multibeam mapping and plume sniffing 200 m above the seafloor.');
          break;
        case 'tier1':
          vx = 1.0 * s.head; zT = Math.max(150, sb - 200); vz = 0.5;
          if (s.x > 13500 && s.head > 0) s.head = -1;
          if (r.turb - 0.012 > 0.008) s.anomaly += dt; else s.anomaly = 0;
          if (s.anomaly >= 60) {
            s.best = r.turb; s.bestZ = s.z; s.bestX = s.x;
            go('track', `Turbidity up ${(r.turb - 0.012).toFixed(3)} NTU at ${Math.round(s.z)} m depth: particles from a hydrothermal plume. Switching to plume tracking.`);
          }
          break;
        case 'track': {
          vx = 0.8 * s.head;
          if (r.turb > s.best) { s.best = r.turb; s.bestZ = s.z; s.bestX = s.x; }
          if (r.eh < s.ehMin) { s.ehMin = r.eh; s.ehX = s.x; }
          zT = s.bestZ + 35 * Math.sin(2 * Math.PI * (s.t - s.phaseT) / 400); vz = 0.4;
          if (s.ehMin > -8) {                                // surge while particles rise, cast when they fade
            if (r.turb < 0.7 * s.best) s.below += dt; else s.below = 0;
            if (s.below > 90) { s.head = -s.head; s.below = 0; s.best *= 0.92; if (++s.castN <= 2) log(s.t, 'Plume weakening: casting back across it.'); }
          } else {                                           // follow the redox signal until it fades behind
            if (!s.flags.eh) { s.flags.eh = 1; log(s.t, `Eh dropping (${r.eh.toFixed(0)} mV): fresh, chemically reduced vent fluid. The source is within about a kilometre; following the redox gradient.`); }
            if (r.eh > 0.6 * s.ehMin) s.ehWeak = (s.ehWeak || 0) + dt; else s.ehWeak = 0;
          }
          if (s.ehWeak > 60 || s.t - s.phaseT > 2.5 * 3600) {
            s.cx = s.ehMin < -2 ? s.ehX : s.bestX; s.side = -1; s.target = s.cx - 450;
            go('tier2', `Strongest redox signal (${s.ehMin.toFixed(0)} mV) passed at ${(s.cx / 1000).toFixed(2)} km. Tier 2: diving to map 50 m above the seafloor.`);
            s.ehMin = 0;
          }
          break;
        }
        case 'tier2':
          zT = sb - 50; vz = 0.5;
          vx = Math.sign(s.target - s.x) * 1.0;
          if (r.eh < s.ehMin) { s.ehMin = r.eh; s.ehX = s.x; }
          if (Math.abs(s.target - s.x) < 5) { s.passes++; s.cx = s.ehX; s.side = -s.side; s.target = s.cx + s.side * 450; }
          if (s.passes >= 4) {
            s.cx = s.ehX;
            go('tier3', `Strongest Eh (${s.ehMin.toFixed(0)} mV) and a ${Math.round(-magnetic(s.cx, 50))} nT magnetic low over ${(s.cx / 1000).toFixed(2)} km: vent field located. Tier 3: streamer out, photos and hyperspectral at 5 m.`);
            s.side = -1; s.target = s.cx - 260; s.ehMin = 0;
          }
          break;
        case 'tier3': {
          const near = Math.abs(s.x - VENT.x) < 24;
          zT = sb - (near ? 14 : 5); vz = 0.3;
          vx = Math.sign(s.target - s.x) * 0.6;
          if (near && !s.flags.hop) { s.flags.hop = 1; log(s.t, 'Safety governor: climbing to 14 m to pass over the active chimneys; nothing but the probe goes near 350 °C fluid.'); }
          if (r.sp < s.spMin) { s.spMin = r.sp; s.spX = s.x; }
          if (r.dT > s.tMax && r.alt < 20) { s.tMax = r.dT; s.tX = s.x; }
          if (Math.abs(s.target - s.x) < 5) { s.passes++; s.side = -s.side; s.target = s.cx + s.side * 260; }
          if (s.passes >= 4) {
            log(s.t, `Self-potential ${s.spMin.toFixed(0)} mV over a mound at ${(s.spX / 1000).toFixed(2)} km: a buried sulfide body acting as a natural battery. Inactive chimneys photographed beside two active black smokers.`);
            go('sample', 'Hovering 1.5 m above the inactive mound. Laser analysis begins; the active vents are only imaged and probed.');
            s.target = s.spX; s.stage = 0; s.dwell = 0;
          }
          break;
        }
        case 'sample': {
          const alt = s.stage === 0 ? 1.5 : 3;
          zT = sb - alt; vz = 0.25;
          const dx = s.target - s.x;
          if (Math.abs(dx) > 1.5) vx = Math.sign(dx) * Math.min(0.4, Math.abs(dx) / dt);
          else {
            s.dwell += dt;
            const notes = s.stage === 0
              ? [[600, 'LIBS, 30 shots: Cu 8.7 wt%, Zn 5.9 wt%, Fe 27 wt%, Ba 1.6 wt% (simulated values).'], [1500, 'Raman: chalcopyrite (293 cm⁻¹), pyrite (343, 379 cm⁻¹), barite (988 cm⁻¹).'], [2700, 'XRF contact shoe: Cu, Zn, Fe, Pb and As confirmed. Three rock chips and a micro-core stored.'], [5400, 'Mound done. Moving to the active vent, 4 m up-current of the orifice.']]
              : [[900, '450 °C probe held in the orifice by the arm: 351 °C fluid (simulated).'], [1800, 'Gas-tight samplers 1 and 2 sealed, for helium isotopes and dissolved gases in the lab.'], [2400, 'Vent animals imaged and left untouched. Dropping the ascent weight.']];
            for (const [at, text] of notes) if (s.dwell >= at && s.dwell - dt < at) log(s.t, text);
            if (s.stage === 0 && s.dwell >= 5400) { s.stage = 1; s.dwell = 0; s.target = VENT.x - 4 * (Math.sign(u) || 1); }
            else if (s.stage === 1 && s.dwell >= 2400) go('ascent', `Ascent weight released. Rising at ${vAscent.toFixed(2)} m/s with ${R.DESIGN.samplesWetKg} kg of samples.`);
          }
          break;
        }
        case 'ascent':
          zT = -1; vz = vAscent; vx = 0;
          break;
      }
      s.x = clamp(s.x + vx * dt, 0, XMAX);
      s.z += clamp(zT - s.z, -vz * dt, vz * dt);
      s.z = Math.min(s.z, seabed(s.x) - 1);
      if (s.m === 'ascent' && s.z <= 0) { s.z = 0; log(s.t, 'Surfaced: GNSS fix, satellite message and strobe. The relay boat recovers RATNAKAR; samples go into the cold store.', 'mode'); }
      const mode = MODES[MI[s.m]];
      const W = R.modePower(mode.power, s.m === 'sample' || s.m === 'ascent' ? 0 : Math.abs(vx));
      s.E += W * dt / 3600;
      s.boat += clamp(s.x - s.boat, -1.5 * dt, 1.5 * dt);
      r = readings(s.x, Math.max(s.z, 0), P, rnd);
      if (k++ % 2 === 0 || s.z <= 0) {
        const link = R.acousticLink({ r: Math.hypot(s.x - s.boat, s.z), z: Math.min(Math.max(s.z, 10), 3000) });
        const row = { t: s.t, x: s.x, z: s.z, alt: r.alt, sb: seabed(s.x), mode: MI[s.m], turb: r.turb, eh: r.eh, dT: r.dT, ch4: r.ch4, mag: r.mag, sp: (s.m === 'tier3' || s.m === 'sample') ? r.sp : NaN, E: s.E, snr: link.snr, rate: link.practical, boat: s.boat };
        for (const c of cols) rec[c].push(row[c]);
      }
      if (s.m === 'ascent' && s.z <= 0) break;
      s.t += dt;
    }
    const n = rec.t.length, out = { n, P, events: ev, kWh, vent: VENT, mound: MOUND };
    for (const c of cols) out[c] = Float64Array.from(rec[c]);
    out.modeStart = MODES.map((m, i) => { const j = out.mode.indexOf(i); return j < 0 ? -1 : j; });
    return out;
  }

  /* ---------- Drawing ---------- */
  const WATER = [[0, [72, 196, 212]], [60, [28, 140, 182]], [200, [16, 84, 138]], [800, [8, 46, 88]], [1600, [5, 28, 58]], [2700, [3, 15, 34]]];
  const MODECOL = ['#ff8a70', '#7fc8ff', '#b7a4ff', '#5fd6c8', '#ffd27a', '#ff5d4d', '#c9d3dc'];
  function waterAt(z) {
    if (z <= 0) return WATER[0][1];
    for (let i = 1; i < WATER.length; i++) if (z <= WATER[i][0]) {
      const [z0, a] = WATER[i - 1], [z1, b] = WATER[i], t = (z - z0) / (z1 - z0);
      return a.map((v, j) => Math.round(v + (b[j] - v) * t));
    }
    return WATER[WATER.length - 1][1];
  }
  class View {
    constructor(scene, traces) { this.sc = scene; this.tr = traces; this.bg = document.createElement('canvas'); this.data = null; }
    layout() {
      const dpr = Math.min(window.devicePixelRatio || 1, 2);
      for (const c of [this.sc, this.tr]) {
        const w = c.clientWidth, h = c.clientHeight;
        if (c.width !== Math.round(w * dpr) || c.height !== Math.round(h * dpr)) { c.width = Math.round(w * dpr); c.height = Math.round(h * dpr); }
      }
      this.dpr = dpr; this.W = this.sc.clientWidth; this.H = this.sc.clientHeight;
      this.pad = { l: this.W < 520 ? 34 : 46, r: 8, t: 6, b: 22 };
      this.bg.width = this.sc.width; this.bg.height = this.sc.height;
      this.paintBg();
    }
    X(x) { return this.pad.l + x / XMAX * (this.W - this.pad.l - this.pad.r); }
    Y(z) { return this.pad.t + (z - ZTOP) / (ZBOT - ZTOP) * (this.H - this.pad.t - this.pad.b); }
    setData(d) { this.data = d; if (this.W) this.paintBg(); }
    paintBg() {
      const d = this.data; if (!d || !this.W) return;
      const c = this.bg.getContext('2d'), W = this.W, H = this.H;
      c.setTransform(this.dpr, 0, 0, this.dpr, 0, 0);
      const sky = c.createLinearGradient(0, 0, 0, this.Y(0));
      sky.addColorStop(0, '#9fd3e6'); sky.addColorStop(1, '#e3f4f6');
      c.fillStyle = sky; c.fillRect(0, 0, W, this.Y(0));
      const wg = c.createLinearGradient(0, this.Y(0), 0, this.Y(ZBOT));
      for (const [z, col] of WATER) wg.addColorStop(z / ZBOT, `rgb(${col})`);
      c.fillStyle = wg; c.fillRect(0, this.Y(0), W, H - this.Y(0));
      // plume field, low resolution then smoothed
      const gw = 300, gh = 130, pc = document.createElement('canvas'); pc.width = gw; pc.height = gh;
      const px = pc.getContext('2d'), img = px.createImageData(gw, gh);
      for (let j = 0; j < gh; j++) for (let i = 0; i < gw; i++) {
        const x = (i + 0.5) / gw * XMAX, z = ZTOP + (j + 0.5) / gh * (ZBOT - ZTOP);
        const v = z > 0 ? plume(x, z, d.P).c : 0, a = Math.min(1, v ** 0.55 * 0.62), o = 4 * (j * gw + i);
        img.data[o] = 214; img.data[o + 1] = 226; img.data[o + 2] = 222; img.data[o + 3] = Math.round(a * 255);
      }
      px.putImageData(img, 0, 0);
      c.imageSmoothingEnabled = true;
      c.drawImage(pc, this.X(0), this.Y(ZTOP), this.X(XMAX) - this.X(0), this.Y(ZBOT) - this.Y(ZTOP));
      // seabed and island
      c.beginPath(); c.moveTo(this.X(0), H);
      for (let x = 0; x <= XMAX; x += 20) c.lineTo(this.X(x), this.Y(seabed(x)));
      c.lineTo(this.X(XMAX), H); c.closePath();
      const rg = c.createLinearGradient(0, this.Y(0), 0, H);
      rg.addColorStop(0, '#5a4f4b'); rg.addColorStop(1, '#221d1e');
      c.fillStyle = rg; c.fill();
      c.beginPath();
      for (let x = 0; x <= XMAX; x += 20) { const X = this.X(x), Y = this.Y(seabed(x)); if (x) c.lineTo(X, Y); else c.moveTo(X, Y); }
      c.strokeStyle = 'rgba(255,236,220,.35)'; c.lineWidth = 1.2; c.stroke();
      c.fillStyle = '#4c6b3c';
      c.beginPath(); c.moveTo(this.X(0), this.Y(-40)); c.quadraticCurveTo(this.X(120), this.Y(-36), this.X(230), this.Y(-8)); c.lineTo(this.X(0), this.Y(-8)); c.fill();
      // reef: seeded coral clumps along the shallow seabed
      let sd = 7;
      const rr = () => { sd = (sd * 16807) % 2147483647; return sd / 2147483647; };
      const coral = ['#ff6f59', '#ff9f80', '#f7b9a8', '#ffd0b8'];
      for (let x = 430; x < 1880; x += 9) {
        const sbz = seabed(x), X = this.X(x), Y = this.Y(sbz), s = (1.4 + rr() * 2.4) * (W > 700 ? 1 : 0.7);
        c.fillStyle = coral[Math.floor(rr() * 4)];
        c.beginPath(); c.ellipse(X, Y - s * 0.6, s, s * 0.9, 0, 0, Math.PI * 2); c.fill();
      }
      // vent field: inactive mound (rust) and active chimneys
      c.fillStyle = '#8a4d33';
      c.beginPath(); c.ellipse(this.X(MOUND.x), this.Y(MOUND.z), 5, 3, 0, Math.PI, 0); c.fill();
      for (const dx of [-14, 0, 12]) {
        const X = this.X(VENT.x + dx), Y = this.Y(seabed(VENT.x + dx));
        c.fillStyle = '#1a1617'; c.beginPath(); c.moveTo(X - 2.5, Y); c.lineTo(X, Y - 9); c.lineTo(X + 2.5, Y); c.fill();
        c.fillStyle = '#ff5d4d'; c.fillRect(X - 1, Y - 10, 2, 2);
      }
      // axes and place names
      c.font = `${W < 520 ? 11 : 12}px Barlow, system-ui, sans-serif`; c.textBaseline = 'middle';
      c.fillStyle = 'rgba(235,245,250,.85)'; c.textAlign = 'right';
      // narrow screens label whole kilometres only: "0.5 km" does not fit in the 34 px margin
      for (let z = 0; z <= 2500; z += 500) { const Y = this.Y(z); if (W >= 520 || z % 1000 === 0) c.fillText(z ? `${z / 1000} km` : '0', this.pad.l - 6, Y); c.fillStyle = 'rgba(235,245,250,.12)'; c.fillRect(this.pad.l, Y, W - this.pad.l - this.pad.r, 1); c.fillStyle = 'rgba(235,245,250,.85)'; }
      c.textAlign = 'center'; c.textBaseline = 'alphabetic';
      for (let x = 0; x <= XMAX; x += (W < 520 ? 4000 : 2000)) c.fillText(`${x / 1000} km`, clamp(this.X(x), this.pad.l + 12, W - 18), H - 6);
      const tag = (t, x, z, al = 'center') => { c.textAlign = al; c.lineWidth = 3; c.strokeStyle = 'rgba(3,15,34,.65)'; c.strokeText(t, this.X(x), this.Y(z)); c.fillStyle = '#f2f7fa'; c.fillText(t, this.X(x), this.Y(z)); };
      if (W >= 520) { tag('Fringing coral reef', 1250, 120, 'left'); tag('Volcanic slope', 3300, 1150); tag('Vent field', VENT.x, VENT.z + 120); tag('Ridge', 10400, 1480); }
      else tag('Vent field', VENT.x, VENT.z + 140);
      const vex = ((ZBOT - ZTOP) / (this.H - this.pad.t - this.pad.b)) ? (XMAX / (this.W - this.pad.l - this.pad.r)) / ((ZBOT - ZTOP) / (this.H - this.pad.t - this.pad.b)) : 1;
      c.textAlign = 'right'; c.fillStyle = 'rgba(235,245,250,.75)'; c.fillText(`vertical exaggeration ×${vex.toFixed(1)}`, W - 10, this.Y(2620));
    }
    draw(i) {
      const d = this.data; if (!d || !this.W) return;
      const c = this.sc.getContext('2d'), W = this.W;
      c.setTransform(1, 0, 0, 1, 0, 0); c.drawImage(this.bg, 0, 0);
      c.setTransform(this.dpr, 0, 0, this.dpr, 0, 0);
      // planned path faint, flown path bright
      c.lineWidth = 1; c.setLineDash([3, 4]); c.strokeStyle = 'rgba(255,255,255,.22)';
      c.beginPath(); for (let j = i; j < d.n; j += 3) { const X = this.X(d.x[j]), Y = this.Y(d.z[j]); if (j === i) c.moveTo(X, Y); else c.lineTo(X, Y); } c.stroke();
      c.setLineDash([]); c.lineWidth = 1.6; c.strokeStyle = 'rgba(255,255,255,.9)';
      c.beginPath(); for (let j = 0; j <= i; j += 2) { const X = this.X(d.x[j]), Y = this.Y(d.z[j]); if (j) c.lineTo(X, Y); else c.moveTo(X, Y); } c.stroke();
      const x = d.x[i], z = d.z[i], m = d.mode[i], X = this.X(x), Y = this.Y(z), dir = i > 0 && d.x[i] < d.x[Math.max(0, i - 3)] ? -1 : 1;
      // relay boat and acoustic link
      const BX = this.X(d.boat[i]), BY = this.Y(0);
      const snr = d.snr[i];
      c.strokeStyle = snr > 20 ? 'rgba(255,255,255,.55)' : snr > 10 ? 'rgba(255,208,200,.75)' : 'rgba(255,93,77,.9)';
      c.setLineDash([2, 5]); c.lineWidth = 1; c.beginPath(); c.moveTo(BX, BY + 2); c.lineTo(X, Y); c.stroke(); c.setLineDash([]);
      c.fillStyle = '#f4f1ea'; c.beginPath(); c.moveTo(BX - 9, BY - 3); c.lineTo(BX + 9, BY - 3); c.lineTo(BX + 6, BY + 2); c.lineTo(BX - 6, BY + 2); c.fill();
      c.fillStyle = '#ff5d4d'; c.fillRect(BX - 1, BY - 10, 2, 7);
      // mode effects
      const sbY = this.Y(d.sb[i]);
      if (m === 1 || m === 2 || m === 3) { c.fillStyle = 'rgba(160,220,255,.12)'; c.beginPath(); c.moveTo(X, Y); c.lineTo(X - (sbY - Y) * 0.5, sbY); c.lineTo(X + (sbY - Y) * 0.5, sbY); c.fill(); }
      if (m === 4 || m === 0) { c.fillStyle = 'rgba(255,244,214,.22)'; c.beginPath(); c.moveTo(X, Y); c.lineTo(X - 10, sbY); c.lineTo(X + 10, sbY); c.fill(); }
      if (m === 4 || m === 5) { c.strokeStyle = 'rgba(255,214,120,.8)'; c.lineWidth = 1; c.beginPath(); c.moveTo(X - 14 * dir, Y + 2); c.quadraticCurveTo(X - 26 * dir, Y + 6, X - 40 * dir, Y + 5); c.stroke(); }
      if (m === 5 && Math.floor(d.t[i] / 40) % 2 === 0) { const g = c.createRadialGradient(X, sbY - 1, 0, X, sbY - 1, 9); g.addColorStop(0, 'rgba(255,240,230,1)'); g.addColorStop(0.35, 'rgba(255,93,77,.9)'); g.addColorStop(1, 'rgba(255,93,77,0)'); c.fillStyle = g; c.beginPath(); c.arc(X, sbY - 1, 9, 0, Math.PI * 2); c.fill(); }
      // the vehicle (not to scale)
      const s = W < 520 ? 0.8 : 1;
      c.save(); c.translate(X, Y); c.scale(dir * s, s);
      c.fillStyle = '#f2e3c2'; c.strokeStyle = '#1b2a33'; c.lineWidth = 1.2;
      c.beginPath(); c.moveTo(-15, 4); c.lineTo(-15, -3); c.quadraticCurveTo(-12, -7, 6, -6); c.quadraticCurveTo(16, -5, 17, 0); c.quadraticCurveTo(16, 5, 8, 6); c.lineTo(-12, 6); c.closePath(); c.fill(); c.stroke();
      c.fillStyle = '#ff5d4d'; c.fillRect(-10, 1, 18, 2.4);
      c.fillStyle = '#1b2a33'; c.fillRect(-19, -3, 4, 6);
      c.restore();
    }
    drawTraces(i) {
      const d = this.data, cv = this.tr; if (!d) return;
      const c = cv.getContext('2d'), W = cv.clientWidth, H = cv.clientHeight, dpr = this.dpr || 1;
      c.setTransform(dpr, 0, 0, dpr, 0, 0); c.clearRect(0, 0, W, H);
      const strips = [
        { lab: 'Depth', unit: 'm', key: 'z', lo: 0, hi: 2000, inv: true, fmt: v => Math.round(v), extra: 'sb' },
        { lab: 'Turbidity', unit: 'NTU', key: 'turb', lo: 0, hi: 0.35, fmt: v => v.toFixed(3) },
        { lab: 'Eh (redox)', unit: 'mV', key: 'eh', lo: -120, hi: 5, fmt: v => v.toFixed(0) },
        { lab: 'Temperature anomaly', unit: 'mK', key: 'dT', lo: 0, hi: 200, fmt: v => v.toFixed(0) },
        { lab: 'Magnetic anomaly', unit: 'nT', key: 'mag', lo: -650, hi: 250, fmt: v => v.toFixed(0) },
        { lab: 'Self-potential', unit: 'mV', key: 'sp', lo: -32, hi: 4, fmt: v => (isNaN(v) ? 'stowed' : v.toFixed(1)) }
      ];
      const lw = W < 520 ? 0 : 150, rw = 74, top = 10, sh = (H - top - 18) / strips.length, tmax = d.t[d.n - 1];
      const TX = t => lw + t / tmax * (W - lw - rw);
      const ink = getComputedStyle(cv).color;
      for (let j = 0; j < d.n - 1; j++) { c.fillStyle = MODECOL[d.mode[j]]; c.fillRect(TX(d.t[j]), 0, Math.max(1, TX(d.t[j + 1]) - TX(d.t[j])), 5); }
      c.font = '13px Barlow, system-ui, sans-serif'; c.textBaseline = 'middle';
      strips.forEach((st, k) => {
        const y0 = top + k * sh + 3, y1 = y0 + sh - 8, Yv = v => { const f = (clamp(v, st.lo, st.hi) - st.lo) / (st.hi - st.lo); return st.inv ? y0 + f * (y1 - y0) : y1 - f * (y1 - y0); };
        c.fillStyle = 'rgba(255,255,255,.05)'; c.fillRect(lw, y0, W - lw - rw, y1 - y0);
        if (lw) { c.fillStyle = ink; c.globalAlpha = 0.85; c.textAlign = 'left'; c.fillText(`${st.lab}, ${st.unit}`, 0, (y0 + y1) / 2); c.globalAlpha = 1; }
        if (st.extra) { c.strokeStyle = 'rgba(200,170,150,.55)'; c.lineWidth = 1; c.beginPath(); for (let j = 0; j <= i; j += 2) { const X = TX(d.t[j]), Y = Yv(d[st.extra][j]); if (j) c.lineTo(X, Y); else c.moveTo(X, Y); } c.stroke(); }
        c.strokeStyle = k === 2 ? '#ff7a6b' : '#8fd0ff'; c.lineWidth = 1.4; c.beginPath();
        let pen = false;
        for (let j = 0; j <= i; j += 2) { const v = d[st.key][j]; if (isNaN(v)) { pen = false; continue; } const X = TX(d.t[j]), Y = Yv(v); if (pen) c.lineTo(X, Y); else c.moveTo(X, Y); pen = true; }
        c.stroke();
        c.fillStyle = ink; c.textAlign = 'right'; c.fillText(st.fmt(d[st.key][i]) + (lw ? '' : ` ${st.unit}`), W - 4, (y0 + y1) / 2);
        if (!lw) { c.textAlign = 'left'; c.globalAlpha = 0.8; c.fillText(st.lab, 4, y0 + 8); c.globalAlpha = 1; }
      });
      c.strokeStyle = '#ff5d4d'; c.lineWidth = 1.5; c.beginPath(); c.moveTo(TX(d.t[i]), 0); c.lineTo(TX(d.t[i]), H - 16); c.stroke();
      c.fillStyle = ink; c.textAlign = 'center'; c.globalAlpha = 0.75;
      for (let h = 0; h <= tmax / 3600; h += (W < 520 ? 2 : 1)) c.fillText(`${h} h`, clamp(TX(h * 3600), lw + 10, W - rw - 10), H - 7);
      c.globalAlpha = 1;
    }
  }
  return { run, View, MODES, MODECOL, seabed, plume, plumeSetup, VENT, MOUND, XMAX };
});
