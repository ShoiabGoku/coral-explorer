/* Pressure housings and their contents: control sphere, laser-spectroscopy housing, mass-spectrometer housing */
(function (root) {
  'use strict';
  const NS = root.RTK3, K = NS.K, MD = NS.MODEL;
  const { I, T, RX, RY, RZ, M, ext, rev, cyl, tube, box, rbox, turned, circ, rrect, fillet, bulgeOf, PI, sweep } = K;
  const deg = d => d * PI / 180;

  /* Titanium hemisphere of the 6,000 m sphere (ri 203, t 12.7). upper: groove + vent boss; lower: pole opening */
  function hemi(upper) {
    const ri = 203, ro = 215.7, lip = 225.7, a0 = Math.asin(24 / ro);
    if (upper) {
      const pole = Math.atan2(Math.sqrt(ro * ro - 30 * 30), 30), zi = Math.sqrt(ri * ri - 64);
      return rev([[ri, 0], [ri + 4, 0], [ri + 4, 2.6], [ri + 8.8, 2.6], [ri + 8.8, 0], [lip, 0], [lip, 10],
        [ro * Math.cos(a0), 24, bulgeOf(pole - a0)], [30, Math.sqrt(ro * ro - 900)], [30, 222], [8, 222], [8, zi, -bulgeOf(Math.atan2(zi, 8))]]);
    }
    const zb = -Math.sqrt(ro * ro - 85 * 85), zi = -Math.sqrt(ri * ri - 55 * 55);
    return rev([[ri, 0], [lip, 0], [lip, -10], [ro * Math.cos(a0), -24, -bulgeOf(Math.atan2(-zb, 85) - a0)], [85, zb], [85, -224], [72, -224], [72, -204], [55, -204], [55, zi, bulgeOf(Math.atan2(-zi, 55))]]);
  }
  MD.hemi = hemi;

  /* the standard 6,000 m sphere shell set (shared by the control sphere and the buoyancy engine) */
  function sphereShell(c, connectors, extra = []) {
    const { P } = MD;
    P(c, 'Upper hemisphere', hemi(true), 'ti23', I(), { shell: true, note: 'Ti-6Al-4V ELI forging, machined all over; 3.53 mm face-seal O-ring groove in the equatorial land; vent and vacuum port at the pole' });
    P(c, 'Lower hemisphere', hemi(false), 'ti23', I(), { shell: true, note: 'Identical forging; pole counterbore seats the penetrator plate, which sea pressure pushes onto its shoulder' });
    P(c, 'Clamp band', rev([[214.6, -24.3], [226, -10.1], [226, 10.1], [214.6, 24.3], [217.7, 26.8], [230, 26.8], [230, -26.8], [217.7, -26.8]]), 'ti5', I(), { note: 'Two-piece V-band clamp; holds the halves together for handling. At depth the sea pressure clamps them.' });
    P(c, 'Vent and vacuum valve', turned([[222, 7.5], [236, 11], [250, 6], [262]]), 'ti5', I(), { note: 'Check valve used to pull the sphere to 0.7 bar before a dive: if the vacuum holds, the seals are good' });
    const holes = connectors.map(q => [q[0], q[1], q[2]]).concat(extra);
    P(c, 'Penetrator plate', MD.plate(71.6, 20, holes), 'ti5', T(0, 0, -224), { shell: true, note: 'Titanium Grade 5 plate, 20 mm; radial O-ring and backup ring on its rim' });
    connectors.forEach((q, k) => MD.bulkhead(c, q[3] || `Connector J${k + 1}`, M(T(q[0], q[1], -224), RX(PI)), 20, q[2], { pins: q[4] || 8 }));
    MD.env(c, K.sphere(215.7), I());
  }
  MD.sphereShell = sphereShell;

  /* cylinder housing: tube + two dome caps with pole plates. Local z along the axis, z 0..L is the bore. */
  function cylHousing(c, o) {
    const { P } = MD, ri = o.ri, t = o.t, L = o.L;
    P(c, 'Housing tube', MD.wall(ri, t, 0, L), 'ti23', I(), { shell: true, note: `Ti-6Al-4V ELI tube, bore ${2 * ri} mm H7, wall ${t} mm, honed for the O-rings` });
    const capO = { boss: o.boss, cbore: o.cbore, thru: o.thru, cbDepth: o.cbDepth || 18, bossH: o.bossH || 12, td: o.td };
    const fwd = MD.domeCap(ri, t, 0, -1, capO), aft = MD.domeCap(ri, t, L, 1, capO);
    P(c, o.cap0 || 'Forward end cap', fwd.shape, 'ti23', I(), { shell: true, note: 'Hemispherical titanium cap; spigot with two radial O-rings (piston seals) enters the bore' });
    P(c, o.cap1 || 'Aft end cap', aft.shape, 'ti23', I(), { shell: true, note: 'Hemispherical titanium cap with the main connector plate' });
    for (const [cap, sgn, list, nm] of [[fwd, -1, o.c0 || [], 'Forward'], [aft, 1, o.c1 || [], 'Aft']]) {
      if (cap.zSeat === null) continue;
      const th = Math.abs(cap.zFace - cap.zSeat), Mp = M(T(0, 0, cap.zFace), sgn < 0 ? I() : RX(PI));
      P(c, `${nm} penetrator plate`, MD.plate(o.cbore - 0.4, th, list.map(q => [q[0], q[1], q[2]])), 'ti5', Mp, { shell: true, note: 'Penetrator plate seated on the cap shoulder; O-ring on its rim' });
      list.forEach((q, k) => { const hp = K.ap(Mp, [q[0], q[1], 0]); MD.bulkhead(c, q[3] || `${nm} connector ${k + 1}`, M(T(hp[0], hp[1], hp[2]), sgn < 0 ? RX(PI) : I()), th, q[2], { pins: q[4] || 8 }); });
    }
    const ro = ri + t, hb = Math.sqrt(ro * ro - o.boss * o.boss), ab = bulgeOf(Math.atan2(hb, o.boss));
    MD.env(c, rev([[0, fwd.zFace], [o.boss, fwd.zFace], [o.boss, fwd.zc - hb, ab], [ro, fwd.zc], [ro, aft.zc, ab], [o.boss, aft.zc + hb], [o.boss, aft.zFace], [0, aft.zFace]]), I());
    return { fwd, aft };
  }
  MD.cylHousing = cylHousing;

  MD.builders.push(function hulls(MD) {
    const L = MD.LAYOUT;
    const { C, P, bx, pcb, at, fx, lump } = MD;

    /* ================= control sphere ================= */
    const sph = C('sphere', 'RTK-210', 'Main control sphere', 2, at(2080, 0, 595), {
      role: 'Keeps the computers, power converters, data storage and network switch dry and at one atmosphere.',
      how: 'A sphere is the most efficient shape against external pressure: the wall is in pure, uniform compression, σ = p·r/(2t). Two forged titanium hemispheres meet at a lapped equatorial joint sealed by one face O-ring; the sea pushes them together harder the deeper it goes.',
      spec: [['Inner diameter', '406 mm'], ['Wall', '12.7 mm Ti-6Al-4V ELI (Grade 23)'], ['Rated depth', '6,000 m, 61.2 MPa'], ['Design (collapse) pressure', '91.8 MPa (x1.5), knock-down 0.3 for shape error'], ['Proof test', '76.5 MPa (x1.25), 3 cycles'], ['Shell mass', '33.2 kg for the two hemispheres as modelled, with their joint lands and bosses (a plain 12.7 mm shell is 31.0 kg)'], ['Displacement', '42.0 L'], ['Connectors', '7 wet-mate bulkheads on a 20 mm titanium plate'], ['Contents', 'CPU stack, Ethernet switch, 8 TB storage, 48 V to 24/12/5 V converters, leak and humidity sensing']],
      design: 'Membrane stress at 61.2 MPa: σ = p·r/(2t) = 61.2 x 209.4 / (2 x 12.7) = 505 MPa, 61% of the 828 MPa yield. The design is set by buckling: classical elastic buckling 0.3 x 1.21·E·(t/r)² = 151 MPa, so the margin over the 91.8 MPa design pressure is 1.65. Sphericity must stay within 0.5% of radius for the knock-down to hold.',
      eq: 'Comparable titanium instrument spheres: Deep Sea Power & Light, DeepSea Engineering & Management, and the Vitrovex glass spheres used on landers (names only).',
      test: 'Hydrostatic proof to 76.5 MPa, 3 cycles, with strain gauges at the pole and equator; helium leak check of the closed sphere; vacuum hold 0.7 bar for 12 h before every dive.'
    });
    sphereShell(sph, [[0, 0, 11, 'J1 main power 48 V', 4], [42, 0, 8, 'J2 Ethernet backbone'], [21, 36.4, 8, 'J3 thrusters A'], [-21, 36.4, 8, 'J4 thrusters B'], [-42, 0, 8, 'J5 navigation'], [-21, -36.4, 8, 'J6 science bus'], [21, -36.4, 8, 'J7 acoustic modem and mast']]);
    // electronics chassis
    P(sph, 'Chassis base plate', ext(circ(140), [circ(28)], -146, -138), 'al6061', I(), { int: true, note: 'Aluminium base plate; slips in from the open hemisphere' });
    P(sph, 'Chassis top plate', ext(circ(150), [circ(24)], 114, 120), 'al6061', I(), { int: true });
    for (let k = 0; k < 4; k++) { const a = PI / 4 + k * PI / 2; P(sph, `Standoff ${k + 1}`, cyl(6, 252), 'al6061', T(122 * Math.cos(a), 122 * Math.sin(a), -138), { int: true, hide: true }); }
    const boards = [['CPU board, quad-core ARM with ECC RAM', -60, [[0, 20, 50, 50, 3], [-45, -60, 30, 16, 2], [45, -60, 30, 16, 2]], [90, 80, 18]], ['Vision and AI accelerator board', -30, [[0, 10, 45, 45, 3]], [80, 70, 16]], ['Ethernet switch, 16 port', 0, [[0, 0, 40, 40, 2], [-50, 60, 20, 30, 6], [50, 60, 20, 30, 6]]], ['Storage board, 2 x 4 TB SSD', 30, [[0, 40, 80, 22, 3], [0, -40, 80, 22, 3]]], ['Housekeeping board: leak, humidity, pressure, temperature', 60, [[0, 0, 20, 20, 2], [40, 70, 12, 12, 4]]]];
    boards.forEach(([nm, y, chips, sink]) => pcb(sph, nm, 160, 180, M(T(0, y, 20), RX(PI / 2)), { chips, sink }));
    bx(sph, 'DC-DC converter block 48 V to 24/12/5 V, 300 W', 150, 90, 52, 0, 0, -108, 'al6061', I(), { int: true, note: 'Converters bolted to an aluminium block that is the heat path to the base plate' });
    P(sph, 'Thermal saddle', rev([[202.5 * Math.cos(Math.asin(-100 / 202.5)), -100, bulgeOf((Math.asin(-30 / 202.5) - Math.asin(-100 / 202.5)))], [202.5 * Math.cos(Math.asin(-30 / 202.5)), -30], [192, -30], [168, -100]]), 'al6061', I(), { int: true, note: 'Aluminium ring pressed against the lower hemisphere with a soft thermal pad; titanium is a poor conductor (6.7 W/m·K) so heat is spread over a large area' });
    bx(sph, 'Desiccant pack', 60, 40, 25, 0, 100, 135, 'sieve', I(), { int: true, note: 'Molecular-sieve desiccant keeps the inside dry so nothing condenses on the cold wall' });
    lump(sph, 'Wiring harness inside the sphere', 1.2, 0, [0, 0, -60]);

    /* ================= laser-spectroscopy housing ================= */
    const sciC = [[0, 0, 9, 'Optical feedthrough LIBS 1064 nm'], [28, 0, 6, 'Optical feedthrough Raman 532 nm'], [-28, 0, 6, 'Optical feedthrough spare']];
    const sciA = [[0, 0, 9, 'Power 48 V', 4], [28, 0, 6, 'Ethernet'], [-28, 0, 6, 'XRF high voltage and signal']];
    const sci = C('sci', 'RTK-220', 'Laser-spectroscopy housing (LIBS, Raman, XRF electronics)', 2, fx([L.sciFS || 935, 0, 640]), {
      role: 'Holds the lasers, spectrometers and X-ray electronics that analyse rocks and vent minerals in place, so the vehicle knows what it is looking at before it takes a sample.',
      how: 'LIBS: a 50 mJ, 6 ns pulse at 1064 nm, carried by fibre to the arm head, vaporises a few micrograms of rock into a plasma whose emission lines identify the elements. Under water a long (about 150 ns) or double pulse keeps the plasma bright. Raman: a 532 nm laser excites molecular vibrations; the frequency shift identifies minerals (pyrite, sphalerite, barite, anhydrite, carbonates). XRF electronics drive the X-ray tube in the arm shoe and read its detector.',
      spec: [['Bore', '230 mm'], ['Wall', '16.7 mm Ti-6Al-4V ELI'], ['Length', '1,040 mm over the caps'], ['Mass of shell', 'about 60 kg'], ['LIBS laser', 'diode-pumped Nd:YAG, 1064 nm, 50 mJ, 20 Hz, long-pulse mode'], ['LIBS spectrometer', '3-channel Czerny-Turner 200-980 nm, 0.1 nm resolution, gated CCD'], ['Raman', '532 nm, 100 mW; volume-phase-holographic grating; TE-cooled CCD at -20 °C, 100-3,500 cm⁻¹'], ['XRF', '50 kV / 200 µA supply; digital pulse processor 4,096 channels'], ['Power', 'about 210 W while firing']],
      design: 'Cylinder wall from the dossier sizing: elastic buckling of the shell between the stiff end caps sets t = 16.7 mm at a 0.75 knock-down. Hoop stress at 61.2 MPa = p·r/t = 61.2 x 123.4 / 16.7 = 452 MPa (55% of yield). The FEA tab checks the cap-to-tube junction, where bending adds to the membrane stress.',
      eq: 'Comparable deep LIBS/Raman work: the MBARI deep-sea Raman system (DORISS) and research underwater LIBS heads (names only).',
      test: 'Proof 76.5 MPa, 3 cycles; laser alignment checked after a 15 g shock test; optical feedthroughs helium leak tested.'
    });
    const sh = cylHousing(sci, { ri: 115, t: 16.7, L: 750, boss: 58, cbore: 50, thru: 38, c0: sciC, c1: sciA, cap0: 'Forward end cap (optical)', cap1: 'Aft end cap (electrical)' });
    // optical bench in the housing: local x up, y port, z aft
    const ib = { int: true };
    bx(sci, 'Optical bench', 10, 200, 670, -45, 0, 375, 'al6061', I(), { int: true, note: 'Stiff aluminium bench on three kinematic mounts so the housing can flex under pressure without moving the optics' });
    MD.hbox(sci, 'LIBS laser head', 70, 90, 220, 4, -5, -40, 170, 'al6061', I(), { int: true, note: 'Sealed laser head: diode-pumped Nd:YAG rod, Pockels-cell Q-switch, pulse-stretching cavity' });
    P(sci, 'Nd:YAG rod', cyl(3, 70), 'yag', M(T(-5, -40, 120)), { int: true, hide: true, note: 'Nd:YAG laser rod 6 mm x 70 mm, side-pumped by 808 nm diode bars' });
    bx(sci, 'Pump diode stack', 20, 40, 70, 15, -40, 155, 'copper', I(), { int: true, hide: true, note: '808 nm diode bars on a copper heat spreader' });
    P(sci, 'LIBS fibre coupler', turned([[0, 15], [60, 15], [70, 8], [80]]), 'al6061', M(T(-5, -40, 280)), { int: true, note: 'Couples the beam into a 600 µm fused-silica fibre to the arm head' });
    bx(sci, 'Raman laser 532 nm', 45, 50, 120, -17, 55, 130, 'al6061', I(), { int: true, note: 'Frequency-doubled DPSS laser, 100 mW, narrow line for a sharp Raman spectrum' });
    bx(sci, 'Raman spectrometer', 70, 80, 160, -5, 45, 460, 'al6061', I(), { int: true, note: 'Transmission spectrometer with a volume-phase-holographic grating; very efficient, so short exposures' });
    bx(sci, 'Raman CCD cooler fins', 50, 80, 30, 0, 45, 555, 'al6061', I(), { int: true, hide: true, note: 'Thermoelectric cooler holds the CCD at -20 °C to cut dark noise' });
    bx(sci, 'LIBS spectrometer', 60, 95, 150, -10, -48, 455, 'al6061', I(), { int: true, note: 'Three Czerny-Turner channels covering 200-980 nm with a gated, intensified CCD that opens 1 µs after the pulse, when the plasma continuum has faded' });
    bx(sci, 'XRF high-voltage supply 50 kV', 55, 80, 110, -10, 40, 640, 'epoxy', I(), { int: true, note: 'Potted Cockcroft-Walton multiplier; the 50 kV leaves through a shielded cable to the X-ray tube in the arm shoe' });
    // boards hang under the bench, components facing down (local z of the board -> -x)
    pcb(sci, 'Laser driver and capacitor bank', 300, 170, M(T(-58, 0, 200), RY(-PI / 2)), { chips: [[-80, 40, 30, 30, 2], [0, -40, 60, 30, 22], [80, -40, 60, 30, 22], [80, 40, 40, 30, 22]], note: 'Laser diode driver and 400 J capacitor bank' });
    pcb(sci, 'Instrument controller', 170, 170, M(T(-58, 0, 470), RY(-PI / 2)), { chips: [[0, 0, 30, 30, 2], [50, 50, 20, 14, 2]] });
    pcb(sci, 'XRF digital pulse processor', 140, 170, M(T(-58, 0, 650), RY(-PI / 2)), { chips: [[0, 0, 30, 30, 2]] });
    lump(sci, 'Fibre coils and wiring', 0.6, 0, [0, 0, 375]);

    /* ================= mass spectrometer housing ================= */
    const msC = [[-12, 0, 8, 'Membrane inlet water in/out', 2], [14, 0, 4.5, 'Calibration gas port', 2]];
    const msA = [[0, 0, 8, 'Power and Ethernet']];
    const ms = C('ms', 'RTK-230', 'Underwater mass spectrometer housing', 2, fx([L.msFS || 2510, L.msBL || -220, 630]), {
      role: 'Measures dissolved gases continuously (CH₄, H₂, H₂S, CO₂, ³He-bearing He, Ar, O₂, N₂) to smell a vent plume from kilometres away and follow it to its source.',
      how: 'Seawater is pumped past a thin PDMS membrane; dissolved gases diffuse through it into a vacuum, are ionised by an electron beam and separated by mass-to-charge ratio in a quadrupole filter. A cold trap removes water vapour first.',
      spec: [['Bore', '170 mm'], ['Wall', '12.8 mm Ti-6Al-4V ELI'], ['Mass range', '1-200 amu, unit resolution'], ['Detection', 'about 1 nmol/kg for CH₄ and H₂'], ['Inlet', 'PDMS membrane on sintered titanium frit, 0.25 mm'], ['Vacuum', 'turbomolecular + diaphragm pumps, exhaust stored in the housing (pumped to 0.1 bar before the dive)'], ['Power', '60 W running']],
      design: 'Wall from the dossier sizing (ri 85 mm, L 600 mm): 12.8 mm. Hoop stress at 61.2 MPa = 61.2 x 91.4 / 12.8 = 437 MPa.',
      eq: 'Comparable: TETHYS (MIT/WHOI) and the SRI/USF underwater mass spectrometers (names only).',
      test: 'Proof 76.5 MPa; gas calibration against standards at 4 °C and 600 bar in a pressure-flow loop.'
    });
    cylHousing(ms, { ri: 85, t: 12.8, L: 600, boss: 42, cbore: 36, thru: 26, c0: msC, c1: msA, cap0: 'Forward end cap (membrane inlet)', cap1: 'Aft end cap (electrical)' });
    P(ms, 'Membrane inlet block', turned([[0, 22], [40, 22], [40]]), 'ti5', T(0, 0, 4), { int: true, note: 'Heated inlet block: water flows over the membrane; gases enter the vacuum line behind it' });
    P(ms, 'Cold trap', turned([[44, 26], [120, 26], [120]]), 'copper', I(), { int: true, note: 'Peltier-cooled copper trap at -30 °C freezes out water vapour before the ion source' });
    P(ms, 'Vacuum manifold', tube(18, 20, 330, 124), 'ti5', I(), { int: true, note: 'Thin titanium vacuum tube housing the ion source, quadrupole and detector' });
    P(ms, 'Ion source', turned([[130, 16], [160, 16], [160]]), 'ceramic', I(), { int: true, hide: true, note: 'Electron-impact source: a thoria-coated iridium filament at 70 eV' });
    for (let k = 0; k < 4; k++) { const a = PI / 4 + k * PI / 2; P(ms, `Quadrupole rod ${k + 1}`, cyl(3.2, 150), 'ti5', T(6.5 * Math.cos(a), 6.5 * Math.sin(a), 170), { int: true, hide: true, note: 'Precision rod; RF + DC on opposite pairs lets only one mass-to-charge ratio through' }); }
    P(ms, 'Electron multiplier detector', turned([[330, 14], [360, 14], [360]]), 'ceramic', I(), { int: true, hide: true, note: 'Counts single ions; gain about 10⁶' });
    P(ms, 'Turbomolecular pump', turned([[460, 32], [540, 32], [540]]), 'al6061', M(T(0, 0, 0)), { int: true, note: '90,000 rpm turbo pump keeps the analyser below 10⁻⁶ mbar' });
    bx(ms, 'Diaphragm backing pump', 50, 70, 70, -50, 0, 410, 'al6061', I(), { int: true, note: 'Backing pump; its exhaust fills the housing slowly during the dive' });
    pcb(ms, 'Quadrupole RF/DC supply', 200, 120, M(T(-30, 0, 270), RY(-PI / 2)), { chips: [[40, 0, 30, 30, 2], [-40, 0, 30, 24, 14]] });
    pcb(ms, 'MS controller and data board', 140, 120, M(T(30, 0, 300), RY(PI / 2)), { chips: [[0, 0, 30, 30, 2]] });
  });
})(typeof self !== 'undefined' ? self : globalThis);
