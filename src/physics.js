/* RATNAKAR physics engine: ocean state, pressure structure, buoyancy, power,
   waves and sensor reach. Shared by the page (window.RTK) and tools/verify.mjs.
   SI units unless a name says otherwise. Every figure on the page comes from here. */
(function (root, factory) {
  const api = factory();
  if (typeof module === 'object' && module.exports) module.exports = api;
  else root.RTK = api;
})(typeof self !== 'undefined' ? self : this, function () {
  'use strict';
  const g = 9.80665, L10 = Math.log10;
  const lerpTable = (tab, x) => {
    if (x <= tab[0][0]) return tab[0][1];
    for (let i = 1; i < tab.length; i++) {
      if (x <= tab[i][0]) { const [x0, y0] = tab[i - 1], [x1, y1] = tab[i]; return y0 + (y1 - y0) * (x - x0) / (x1 - x0); }
    }
    return tab[tab.length - 1][1];
  };

  /* ---------- Ocean state ---------- */
  // Saunders (1981): z = (1 - c1) p - c2 p^2, p in dbar (gauge), z in m
  function pressureDbar(z, lat = 12) {
    const s = Math.sin(lat * Math.PI / 180);
    const c1 = (5.92 + 5.25 * s * s) * 1e-3, c2 = 2.21e-6, b = 1 - c1;
    return (b - Math.sqrt(b * b - 4 * c2 * Math.max(z, 0))) / (2 * c2);
  }
  const pressureMPa = (z, lat) => pressureDbar(z, lat) / 100;
  // Typical tropical open-ocean profile (illustrative, Indian Ocean-like)
  const tempC = z => (z <= 60 ? 28.5 : 2 + 26.5 * Math.exp(-(z - 60) / 350) - 0.5 * z / 6000);
  const salinity = z => 34.7 + 0.25 * Math.exp(-z / 120) - 0.2 * Math.exp(-(((z - 800) / 350) ** 2));
  // UNESCO EOS-80: one-atmosphere density and secant bulk modulus (p in bar)
  function rho0(S, T) {
    const rw = 999.842594 + 6.793952e-2 * T - 9.095290e-3 * T ** 2 + 1.001685e-4 * T ** 3 - 1.120083e-6 * T ** 4 + 6.536332e-9 * T ** 5;
    return rw + S * (0.824493 - 4.0899e-3 * T + 7.6438e-5 * T ** 2 - 8.2467e-7 * T ** 3 + 5.3875e-9 * T ** 4)
      + S ** 1.5 * (-5.72466e-3 + 1.0227e-4 * T - 1.6546e-6 * T ** 2) + 4.8314e-4 * S * S;
  }
  function secantK(S, T, p) {
    const Kw = 19652.21 + 148.4206 * T - 2.327105 * T ** 2 + 1.360477e-2 * T ** 3 - 5.155288e-5 * T ** 4;
    const K0 = Kw + S * (54.6746 - 0.603459 * T + 1.09987e-2 * T ** 2 - 6.1670e-5 * T ** 3) + S ** 1.5 * (7.944e-2 + 1.6483e-2 * T - 5.3009e-4 * T ** 2);
    const Aw = 3.239908 + 1.43713e-3 * T + 1.16092e-4 * T ** 2 - 5.77905e-7 * T ** 3;
    const A = Aw + S * (2.2838e-3 - 1.0981e-5 * T - 1.6078e-6 * T ** 2) + 1.91075e-4 * S ** 1.5;
    const Bw = 8.50935e-5 - 6.12293e-6 * T + 5.2787e-8 * T ** 2;
    const B = Bw + S * (-9.9348e-7 + 2.0816e-8 * T + 9.1697e-10 * T ** 2);
    return K0 + A * p + B * p * p;
  }
  const rhoTSP = (S, T, pbar) => rho0(S, T) / (1 - pbar / secantK(S, T, pbar));
  const rhoAt = z => rhoTSP(salinity(z), tempC(z), pressureDbar(z) / 10);
  // Mackenzie (1981) nine-term sound speed, T in degC, S in psu, D depth in m
  const soundSpeed = (T, S, D) => 1448.96 + 4.591 * T - 5.304e-2 * T * T + 2.374e-4 * T ** 3 + 1.340 * (S - 35)
    + 1.630e-2 * D + 1.675e-7 * D * D - 1.025e-2 * T * (S - 35) - 7.139e-13 * T * D ** 3;
  const soundAt = z => soundSpeed(tempC(z), salinity(z), z);

  /* ---------- Pressure structure ---------- */
  const MATS = {
    ti: { name: 'Titanium Ti-6Al-4V', E: 113.8e9, nu: 0.342, sy: 828e6, rho: 4430 },
    al: { name: 'Aluminium 7075-T6', E: 71.7e9, nu: 0.33, sy: 503e6, rho: 2810 },
    st: { name: 'HY-100 steel', E: 207e9, nu: 0.30, sy: 689e6, rho: 7850 },
    ce: { name: 'Alumina ceramic', E: 370e9, nu: 0.22, sy: 1400e6, rho: 3890 }
  };
  // Sphere under external pressure: Lame thick-wall yield + Zoelly elastic buckling with knock-down
  function sphere(ri, t, mat, kdf = 0.3) {
    const ro = ri + t, rm = ri + t / 2, r3 = ro ** 3 - ri ** 3;
    const pYield = mat.sy * r3 / (1.5 * ro ** 3);
    const pElastic = 2 * mat.E / Math.sqrt(3 * (1 - mat.nu ** 2)) * (t / rm) ** 2;
    const pCollapse = Math.min(pYield, kdf * pElastic);
    const mass = 4 / 3 * Math.PI * r3 * mat.rho, vol = 4 / 3 * Math.PI * ro ** 3;
    return { type: 'sphere', ri, t, ro, pYield, pElastic, pCollapse, mode: pYield <= kdf * pElastic ? 'yield' : 'buckling', mass, vol };
  }
  // Cylinder with hemispherical ends: Lame hoop yield + Windenburg-Trilling buckling between end caps
  function cylinder(ri, t, L, mat, kdf = 0.75) {
    const ro = ri + t, D = 2 * (ri + t / 2), td = t / D;
    const pYield = mat.sy * (ro ** 2 - ri ** 2) / (2 * ro ** 2);
    const pElastic = 2.42 * mat.E * td ** 2.5 / ((1 - mat.nu ** 2) ** 0.75 * (L / D - 0.45 * Math.sqrt(td)));
    const pCollapse = Math.min(pYield, kdf * pElastic);
    const mass = (Math.PI * (ro ** 2 - ri ** 2) * L + 4 / 3 * Math.PI * (ro ** 3 - ri ** 3)) * mat.rho;
    const vol = Math.PI * ro ** 2 * L + 4 / 3 * Math.PI * ro ** 3;
    return { type: 'cyl', ri, t, ro, L, pYield, pElastic, pCollapse, mode: pYield <= kdf * pElastic ? 'yield' : 'buckling', mass, vol };
  }
  function solveT(fn, pReq) {
    let a = 1e-4, b = 0.6;
    if (fn(b).pCollapse < pReq) return null;
    for (let i = 0; i < 60; i++) { const m = (a + b) / 2; if (fn(m).pCollapse >= pReq) b = m; else a = m; }
    return fn(b);
  }
  const designSphere = (z, ri, mat = MATS.ti, sf = 1.5, kdf = 0.3) => solveT(t => sphere(ri, t, mat, kdf), sf * pressureMPa(z) * 1e6);
  const designCylinder = (z, ri, L, mat = MATS.ti, sf = 1.5, kdf = 0.75) => solveT(t => cylinder(ri, t, L, mat, kdf), sf * pressureMPa(z) * 1e6);
  // Flat circular window, simply supported edge: sigma = 3(3+nu) p a^2 / (8 t^2)
  const windowThickness = (pPa, a, sAllow = 150e6, nu = 0.29) => Math.sqrt(3 * (3 + nu) * pPa * a * a / (8 * sAllow));

  /* ---------- Hydrodynamics and power ---------- */
  const HYD = { CdA: 0.34, CdAside: 3.2, CdAvert: 4.5, eta: 0.45, rho: 1035 };
  const propPower = (v, h = HYD) => 0.5 * h.rho * h.CdA * v ** 3 / h.eta;
  const bestRangeSpeed = (Ph, h = HYD) => Math.cbrt(Ph * h.eta / (h.rho * h.CdA));
  const rangeKm = (v, EWh, Ph, h = HYD) => EWh / (Ph + propPower(v, h)) * v * 3.6;
  const enduranceH = (v, EWh, Ph, h = HYD) => EWh / (Ph + propPower(v, h));
  const terminalVel = (netKg, CdA = HYD.CdAvert, rho = 1030) => (netKg > 0 ? Math.sqrt(2 * netKg * g / (rho * CdA)) : 0);
  const vbsEnergyWh = (z, dVL, eta = 0.5) => pressureMPa(z) * 1e6 * dVL / 1000 / eta / 3600;
  const steelWet = kg => kg * (1 - 1030 / 7850);

  /* ---------- Waves in seawater ---------- */
  // EM attenuation constant (Np/m), general lossy-dielectric form
  function emAlpha(f, sigma = 4.8, er = 72) {
    const w = 2 * Math.PI * f, eps = er * 8.8541878e-12, mu = 4e-7 * Math.PI, r = sigma / (w * eps);
    return w * Math.sqrt(mu * eps / 2) * Math.sqrt(Math.sqrt(1 + r * r) - 1);
  }
  // Francois & Garrison (1982) absorption, dB/km; f in kHz
  function fgAbsorption(fk, T = 4, S = 35, z = 1000, pH = 8) {
    const c = 1412 + 3.21 * T + 1.19 * S + 0.0167 * z, TK = T + 273;
    const A1 = 8.86 / c * 10 ** (0.78 * pH - 5), f1 = 2.8 * Math.sqrt(S / 35) * 10 ** (4 - 1245 / TK);
    const A2 = 21.44 * S / c * (1 + 0.025 * T), P2 = 1 - 1.37e-4 * z + 6.2e-9 * z * z;
    const f2 = 8.17 * 10 ** (8 - 1990 / TK) / (1 + 0.0018 * (S - 35));
    const A3 = T <= 20 ? 4.937e-4 - 2.59e-5 * T + 9.11e-7 * T * T - 1.50e-8 * T ** 3 : 3.964e-4 - 1.146e-5 * T + 1.45e-7 * T * T - 6.5e-10 * T ** 3;
    const P3 = 1 - 3.83e-5 * z + 4.9e-10 * z * z, ff = fk * fk;
    return A1 * f1 * ff / (f1 * f1 + ff) + A2 * P2 * f2 * ff / (f2 * f2 + ff) + A3 * P3 * ff;
  }
  const thorp = fk => { const f2 = fk * fk; return 0.11 * f2 / (1 + f2) + 44 * f2 / (4100 + f2) + 2.75e-4 * f2 + 0.003; };
  // Ambient noise PSD, dB re 1 uPa^2/Hz (turbulence, shipping, wind, thermal), f in kHz
  function noisePSD(fk, ship = 0.5, wind = 5) {
    const Nt = 17 - 30 * L10(fk), Ns = 40 + 20 * (ship - 0.5) + 26 * L10(fk) - 60 * L10(fk + 0.03);
    const Nw = 50 + 7.5 * Math.sqrt(wind) + 20 * L10(fk) - 40 * L10(fk + 0.4), Nth = -15 + 20 * L10(fk);
    return 10 * L10(10 ** (Nt / 10) + 10 ** (Ns / 10) + 10 ** (Nw / 10) + 10 ** (Nth / 10));
  }
  function acousticLink(o = {}) {
    const fk = o.fk ?? 12, bk = o.bk ?? 4, SL = o.SL ?? 185, r = Math.max(o.r ?? 3000, 1), k = o.k ?? 2;
    const a = fgAbsorption(fk, o.T ?? 4, 35, o.z ?? 1000);
    const TL = 10 * k * L10(r) + a * r / 1000, NL = noisePSD(fk, o.ship ?? 0.5, o.wind ?? 5) + 10 * L10(bk * 1000);
    const snr = SL - TL - NL, cap = bk * 1000 * Math.log2(1 + 10 ** (snr / 10));
    return { a, TL, NL, snr, cap, practical: snr > 3 ? cap * 0.1 : 0 };
  }
  // Diffuse attenuation of light (1/m), approximate: clearest ocean and a typical reef lagoon
  const KD = {
    clear: [[400, 0.028], [450, 0.019], [475, 0.018], [500, 0.027], [525, 0.043], [550, 0.064], [575, 0.09], [600, 0.235], [625, 0.30], [650, 0.35], [675, 0.43], [700, 0.56]],
    reef: [[400, 0.30], [450, 0.17], [475, 0.14], [500, 0.13], [525, 0.13], [550, 0.15], [575, 0.19], [600, 0.33], [625, 0.40], [650, 0.46], [675, 0.55], [700, 0.70]]
  };
  const kdAt = (lam, water = 'clear') => lerpTable(KD[water], lam);
  // Mass attenuation of water (cm^2/g), photon energy in keV (after NIST XCOM)
  const MU_WATER = [[2.31, 400], [3, 180], [3.69, 100], [4, 77], [5, 42], [6, 24.4], [8, 10.4], [10, 5.33], [15, 1.67], [20, 0.81], [30, 0.376], [50, 0.227], [100, 0.171], [662, 0.0857], [1000, 0.0707], [1461, 0.0584], [1764, 0.0533], [2000, 0.0494], [2614, 0.0433], [3000, 0.0397]];
  function waterMu(keV) {
    const t = MU_WATER;
    for (let i = 1; i < t.length; i++) if (keV <= t[i][0]) {
      const [e0, m0] = t[i - 1], [e1, m1] = t[i];
      return Math.exp(Math.log(m0) + (Math.log(m1) - Math.log(m0)) * (Math.log(keV) - Math.log(e0)) / (Math.log(e1) - Math.log(e0)));
    }
    return t[t.length - 1][1];
  }
  const xrayReachMm = keV => 10 / (waterMu(keV) * 1.03);
  // Thruster jet: actuator-disc wake speed, then round-jet centreline decay u = 6.2 Dj Uj / x
  function jetWash(T, D, h, up = false, rho = 1030) {
    const A = Math.PI * D * D / 4, vw = Math.sqrt(2 * Math.max(T, 0) / (rho * A)), Dj = D / Math.SQRT2;
    if (up) { const Q = A * vw / 2; return { vw, bed: Q / (2 * Math.PI * h * h) }; }
    return { vw, bed: h <= 6.2 * Dj ? vw : vw * 6.2 * Dj / h };
  }

  /* ---------- The vehicle ---------- */
  const KCLASS = { housing: 7e9, foam: 3.5e9, oil: 1.7e9, polymer: 2.8e9, solid: 1e11 };
  const FOAM = [[300, 350], [1000, 390], [3000, 450], [6000, 530], [11000, 670]];
  const foamDensity = rating => lerpTable(FOAM, rating);
  const FIXED = [
    ['Titanium space-frame and skids', 95, 21.4, 'Structure', 'solid'],
    ['HDPE fairing panels', 70, 73.7, 'Structure', 'polymer'],
    ['Brackets, cables, oil-filled junction boxes, anodes', 45, 13, 'Structure', 'oil'],
    ['Fibre-optic-gyro inertial navigation unit', 25, 12, 'Navigation and comms', 'housing'],
    ['Doppler velocity log, 300 kHz', 18, 8, 'Navigation and comms', 'solid'],
    ['USBL transponder, acoustic and optical modems', 10, 5, 'Navigation and comms', 'solid'],
    ['Forward-looking obstacle sonar', 6, 3, 'Navigation and comms', 'solid'],
    ['Surface mast: GNSS, Iridium, RF beacon, strobe', 6, 3, 'Navigation and comms', 'solid'],
    ['Main thrusters ×2, 1 kW ducted', 18, 7, 'Propulsion', 'oil'],
    ['Vertical rim-drive tunnel thrusters ×4, 300 W', 18, 6.4, 'Propulsion', 'polymer'],
    ['Lateral rim-drive tunnel thrusters ×2, 300 W', 9, 3.2, 'Propulsion', 'polymer'],
    ['Motor controllers, oil-compensated', 8, 4, 'Propulsion', 'oil'],
    ['Multibeam echosounder, 400 kHz', 15, 7, 'Survey sensors', 'solid'],
    ['Synthetic aperture sonar, two arrays', 30, 14, 'Survey sensors', 'solid'],
    ['Chirp sub-bottom profiler, 2–16 kHz', 20, 9, 'Survey sensors', 'solid'],
    ['Magnetometers and carbon-fibre boom', 6, 3, 'Survey sensors', 'solid'],
    ['Self-potential electrode streamer and reel', 7, 4, 'Survey sensors', 'solid'],
    ['Transient-EM loop and electronics', 15, 6, 'Survey sensors', 'solid'],
    ['Gamma-ray spectrometer, CeBr₃', 14, 5, 'Survey sensors', 'housing'],
    ['Chemical nose: CTD, Eh, turbidity, pH, O₂, CH₄, H₂', 15, 6, 'Survey sensors', 'solid'],
    ['Stereo cameras and strobes, sapphire ports', 18, 5, 'Survey sensors', 'housing'],
    ['Hyperspectral imager and LED arrays', 12, 5, 'Survey sensors', 'housing'],
    ['Laser line scanner', 10, 4, 'Survey sensors', 'housing'],
    ['Hydrophone and soundscape recorder', 2, 0.8, 'Survey sensors', 'solid'],
    ['5-function electric arm', 28, 8, 'Sampling', 'oil'],
    ['Analytical head: LIBS/Raman optics, XRF shoe, 450 °C probe', 6, 2, 'Sampling', 'solid'],
    ['Sample carousel and bio-box', 30, 10, 'Sampling', 'solid'],
    ['Gas-tight vent-fluid samplers ×4, titanium', 12, 3, 'Sampling', 'solid'],
    ['Water and eDNA sampler, 12 filters', 10, 5, 'Sampling', 'solid'],
    ['Micro-core drill', 7, 2.5, 'Sampling', 'solid'],
    ['Variable buoyancy engine, 25 L stroke', 45, 40, 'Buoyancy control', 'oil'],
    ['Release system: burn-wire, galvanic and depth releases', 3, 1, 'Buoyancy control', 'solid']
  ];
  const HOUSINGS = [
    { key: 'sphere', name: 'Main control sphere (computers, power, 8 TB storage)', type: 'sphere', ri: 0.203, contents: 12 },
    { key: 'sci', name: 'Science laser housing (LIBS, Raman, XRF electronics)', type: 'cyl', ri: 0.115, L: 0.75, contents: 14 },
    { key: 'ms', name: 'Mass-spectrometer housing', type: 'cyl', ri: 0.085, L: 0.6, contents: 9 }
  ];
  const BATT = { whPerKg: 140, kgPerL: 1.8 };
  function budget(rating = 6000, kWh = 30, rhoW = 1035, reserve = 5) {
    const items = FIXED.map(([name, kg, L, group, k]) => ({ name, kg, L, group, k }));
    const housings = {};
    for (const h of HOUSINGS) {
      const d = h.type === 'sphere' ? designSphere(rating, h.ri) : designCylinder(rating, h.ri, h.L);
      housings[h.key] = d;
      items.push({ name: h.name, kg: d.mass + h.contents, L: d.vol * 1000, group: 'Pressure housings', k: 'housing' });
    }
    const bkg = kWh * 1000 / BATT.whPerKg;
    items.push({ name: `Pressure-tolerant Li-ion battery, ${kWh} kWh`, kg: bkg, L: bkg / BATT.kgPerL, group: 'Energy', k: 'oil' });
    // carried all dive and dropped to surface, so the foam has to carry it too (the descent weight is gone by then)
    items.push({ name: 'Ascent weight, steel, released to surface', kg: DESIGN.ascentKg, L: DESIGN.ascentKg / 7.85, group: 'Buoyancy control', k: 'solid' });
    let kg = 0, L = 0;
    for (const i of items) { kg += i.kg; L += i.L; }
    const rf = foamDensity(rating), sinks = kg - L / 1000 * rhoW, foamM3 = (sinks + reserve) / (rhoW - rf);
    items.push({ name: `Syntactic foam, ${Math.round(rf)} kg/m³`, kg: foamM3 * rf, L: foamM3 * 1000, group: 'Buoyancy', k: 'foam' });
    for (const i of items) i.wet = i.kg - i.L / 1000 * rhoW;
    return { items, housings, massKg: kg + foamM3 * rf, dispL: L + foamM3 * 1000, foamM3, foamKg: foamM3 * rf, foamRho: rf, reserve, rhoW, rating, kWh, batteryKg: bkg };
  }
  // Buoyancy change with depth (kg), relative to the tropical surface: rigid hull vs real compressible parts
  function buoyancyDrift(b, zs) {
    const r0 = rhoAt(0);
    let V0 = 0;
    for (const i of b.items) V0 += i.L / 1000;
    return zs.map(z => {
      const p = pressureMPa(z) * 1e6, r = rhoAt(z);
      let real = 0;
      for (const i of b.items) real += i.L / 1000 * (1 - p / KCLASS[i.k]) * r;
      return { z, rigid: V0 * (r - r0), real: real - V0 * r0 };
    });
  }
  const MODES = {
    transit: { label: 'Descent or ascent', v: 0, hover: 0, hotel: [['Navigation (INS + DVL)', 45], ['Computers', 40], ['Acoustic comms', 10], ['CTD and chemical nose', 25], ['Mass spectrometer, standby', 20], ['Margin', 10]] },
    reef: { label: 'Reef transect, reef mode', v: 0.4, hover: 60, hotel: [['Navigation', 45], ['Computers', 70], ['Stereo cameras', 25], ['Strobes', 120], ['Hyperspectral and LED arrays', 225], ['Soundscape recorder and eDNA pump', 15], ['CTD and chemical nose', 25], ['Obstacle sonar', 20], ['Acoustic comms', 10]] },
    tier1: { label: 'Tier 1: plume and bathymetry survey', v: 1.0, hover: 0, hotel: [['Navigation', 45], ['Computers', 60], ['Multibeam', 60], ['Sub-bottom profiler', 40], ['CTD and chemical nose', 25], ['Mass spectrometer', 60], ['Magnetometers', 3], ['Acoustic comms', 10]] },
    tier2: { label: 'Tier 2: near-field mapping', v: 1.0, hover: 0, hotel: [['Navigation', 45], ['Computers', 60], ['Multibeam', 60], ['Synthetic aperture sonar', 80], ['CTD and chemical nose', 25], ['Mass spectrometer', 60], ['Magnetometers', 3], ['Acoustic comms', 10]] },
    tier3: { label: 'Tier 3: imaging, magnetics and SP', v: 0.6, hover: 0, hotel: [['Navigation', 45], ['Computers, image processing', 90], ['Stereo cameras', 25], ['Strobes', 120], ['Laser scanner', 30], ['Hyperspectral and LED arrays', 225], ['SP streamer and magnetometers', 8], ['CTD and chemical nose', 25], ['Mass spectrometer', 60], ['Obstacle sonar', 20], ['Acoustic comms', 10]] },
    sample: { label: 'Sampling and laser analysis, hovering', v: 0, hover: 250, hotel: [['Navigation', 45], ['Computers', 90], ['Cameras and work lights', 175], ['Manipulator, average', 120], ['LIBS laser', 120], ['Raman and XRF', 90], ['Gamma spectrometer, skids on sediment', 8], ['CTD and chemical nose', 25], ['Mass spectrometer', 60], ['Obstacle sonar', 20], ['Acoustic comms', 10]] }
  };
  const hotelW = m => MODES[m].hotel.reduce((s, x) => s + x[1], 0);
  const modePower = (m, v = MODES[m].v) => hotelW(m) + (v > 0 ? propPower(v) : 0) + MODES[m].hover;
  const MISSION = [
    { name: 'Free-fall descent to 2,000 m', mode: 'transit', h: 0.85 },
    { name: 'Tier 1: plume sniffing at 200 m altitude', mode: 'tier1', h: 10 },
    { name: 'Tier 2: bathymetry and Eh at 50 m', mode: 'tier2', h: 5 },
    { name: 'Tier 3: photo, magnetics, SP at 5 m', mode: 'tier3', h: 6 },
    { name: 'Sampling and laser analysis, hovering', mode: 'sample', h: 3 },
    { name: 'Weight-drop ascent', mode: 'transit', h: 0.95 }
  ];
  function missionEnergy(plan = MISSION) {
    const rows = plan.map(p => { const W = modePower(p.mode); return { ...p, W, kWh: W * p.h / 1000 }; });
    const kWh = rows.reduce((s, r) => s + r.kWh, 0), h = rows.reduce((s, r) => s + r.h, 0);
    return { rows, kWh, h, meanW: kWh * 1000 / h };
  }
  const DESIGN = {
    name: 'RATNAKAR', length: 4.2, beam: 1.3, height: 1.2, rating: 6000, sf: 1.5, proof: 1.25,
    kWh: 30, descentKg: 120, ascentKg: 110, samplesWetKg: 15, vbsL: 25,
    samples: { coral: 12, rock: 8, push: 6, fluid: 4, edna: 12 }
  };

  return {
    g, lerpTable, pressureDbar, pressureMPa, tempC, salinity, rho0, secantK, rhoTSP, rhoAt, soundSpeed, soundAt,
    MATS, sphere, cylinder, designSphere, designCylinder, windowThickness,
    HYD, propPower, bestRangeSpeed, rangeKm, enduranceH, terminalVel, vbsEnergyWh, steelWet,
    emAlpha, fgAbsorption, thorp, noisePSD, acousticLink, KD, kdAt, waterMu, xrayReachMm, jetWash,
    KCLASS, foamDensity, FIXED, HOUSINGS, BATT, budget, buoyancyDrift, MODES, hotelW, modePower, MISSION, missionEnergy, DESIGN
  };
});
