/* Water chemistry: pumped CTD, chemical sensor manifold (O2, pH, Eh, H2S, CH4), optical backscatter and
   chlorophyll fluorometer, and the nose water intake with its manifold and the sample line to the mass spectrometer.
   Everything above the instrument plate stands on its top face (WL 298); the plate itself belongs to the porch. */
(function (root) {
  'use strict';
  const NS = root.RTK3, K = NS.K, MD = NS.MODEL;
  const { I, T, RY, M, ext, rev, cyl, tube, box, circ, rrect, bulgeOf, turned, PI } = K;

  MD.builders.push(function chem(MD) {
    const { C, P, pcb, fhousing, pigtail, pipe, fx, fz } = MD;
    const PL = 298;                                          // top face of the nose instrument plate (WL)
    const XB = K.frame([0, 0, 0], [1, 0, 0], [0, 1, 0]);      // local (x, y, z) = (BL, WL, FS)

    // machined saddle under a cylinder of radius r lying along FS at (bl, wl); half = half-width (keep about 0.65 r)
    function saddle(c, name, bl, wl, r, half, fs0, fs1, o = {}) {
      const rr = r + 0.3, yt = wl - Math.sqrt(rr * rr - half * half), a0 = Math.atan2(yt - wl, half);
      return P(c, name, ext([[bl - half, PL], [bl + half, PL], [bl + half, yt, -bulgeOf(PI + 2 * a0)], [bl - half, yt]], [], fs0, fs1), o.mat || 'acetal', XB, Object.assign({ note: 'Acetal saddle screwed to the instrument plate' }, o));
    }
    // titanium strap over the same cylinder; its ends sit in the saddle (same weld group)
    function strap(c, name, bl, wl, r, half, fs0, fs1, o = {}) {
      const rr = r + 0.3, ro = rr + 4, yt = wl - Math.sqrt(rr * rr - half * half), a0 = Math.atan2(yt - wl, half);
      const a0s = a0 - 0.12, a1s = PI - a0 + 0.12, sw = a1s - a0s;
      const pr = (rad, a, b) => [bl + rad * Math.cos(a), wl + rad * Math.sin(a)].concat(b === undefined ? [] : [b]);
      return P(c, name, ext([pr(rr, a0s), pr(ro, a0s, bulgeOf(sw)), pr(ro, a1s), pr(rr, a1s, -bulgeOf(sw))], [], fs0, fs1), 'ti5', XB, Object.assign({ note: 'Titanium strap, two M4 screws into the saddle' }, o));
    }
    // block clamp with a bore for a small cylinder along FS (drawn as one piece; it splits on the axis)
    const clampBlock = (c, name, bl, wl, r, w, fs0, fs1, o = {}) => P(c, name, ext(rrect(w, wl + r + 6 - PL, 2, bl, (PL + wl + r + 6) / 2), [circ(r + 0.3, bl, wl)], fs0, fs1), 'acetal', XB, Object.assign({ note: 'Split acetal clamp block, screwed to the instrument plate' }, o));

    // magnetically coupled centrifugal pump standing on the plate: foot, wet head with impeller, titanium motor can
    function pump(c, pre, x, y, rh, mot, note) {
      const rc = rh - 8, zH = PL + 6, zT = zH + 50, F = fz([x, y, 0]);
      P(c, pre + 'foot', ext(circ(rh + 6), [], PL, zH), 'ti5', F, { note: 'Titanium foot plate, four M5 screws into the instrument plate' });
      P(c, pre + 'pump head', rev([[0, zH], [rh, zH], [rh, zT], [0, zT], [0, zT - 8], [rc, zT - 8], [rc, zH + 8], [0, zH + 8]]), 'acetal', F, { note: 'Acetal volute: inlet on one side, outlet on the other; the impeller spins in the cavity' });
      P(c, pre + 'impeller', cyl(rc - 2, 9, zH + 12), 'peek', F, { hide: true, note: 'PEEK centrifugal impeller' });
      P(c, pre + 'driven magnet', cyl(rc - 5, 6, zH + 24), 'ndfeb', F, { hide: true, note: 'Encapsulated NdFeB magnet on the impeller hub. The drive couples through the titanium can, so no shaft seal has to hold sea pressure.' });
      const tc0 = Math.ceil(0.37 * mot.ri + 2), m = fz([x, y, zT + tc0]), sin = mot.ri - 7;
      const h = fhousing(c, { ri: mot.ri, t: mot.t, L: mot.L, m, h1: [[0, 0, 3.8]], cap0: pre + 'motor can base', cap1: pre + 'motor can top', tubeName: pre + 'motor can', tubeNote: 'Titanium motor can, one atmosphere inside' });
      P(c, pre + 'drive magnet', cyl(sin - 1, 5, 2), 'ndfeb', m, { int: true, hide: true, note: 'Drive magnet: turns the impeller magnet through the base of the can' });
      P(c, pre + 'brushless motor', cyl(sin - 1, mot.L - 18, 9), 'sisteel', m, { int: true, note: note || 'Sensorless brushless DC motor, 24 V' });
      pigtail(c, pre + 'power pigtail', M(m, T(0, 0, h.zt)), h.tc1, 3.5, { len: 20 });
      return { zH, zT };
    }

    /* ================= CTD ================= */
    const ctd = C('ctd', 'RTK-810', 'CTD: conductivity, temperature, depth (pumped)', 8, I(), {
      role: 'Measures conductivity, temperature and pressure 24 times a second. These give salinity, density and sound speed, the depth reference for every other sensor, and the warm or salty anomalies that mark a hydrothermal plume.',
      how: 'Temperature: a glass-bead thermistor in a 1.6 mm stainless needle changes resistance by about 4 % per °C; it sets the frequency of a Wien-bridge oscillator, so the cable carries a frequency, not a fragile voltage. Conductivity: the water flows through a borosilicate glass tube with three platinum electrodes; the cell resistance, fixed by the tube geometry and the water, sets the frequency of a second oscillator. Pressure: a Digiquartz transducer, a quartz beam whose resonant frequency rises with the load from a pressure-driven bellows. A pump pulls water through the T-C duct at a constant 30 mL/s, so the thermistor and the cell see the same water a fixed 0.07 s apart.',
      spec: [['Temperature', '-5 to +35 °C, ±0.001 °C, resolution 0.0002 °C, time constant 0.065 s'], ['Conductivity', '0-7 S/m, ±0.0003 S/m, resolution 0.00004 S/m'], ['Pressure', '0-68.9 MPa (10,000 psia) Digiquartz, ±0.015 % of full scale (about 1 m), resolution 0.07 m'], ['Sample rate', '24 Hz'], ['Pump', 'magnetically coupled centrifugal, 30 mL/s, 24 V, 2 W'], ['Derived', 'practical salinity, absolute salinity (TEOS-10), density, sound speed ±0.05 m/s'], ['Electronics housing', 'titanium Ø64 x 144 mm'], ['Depth rating', '6,800 m (pressure sensor full scale)']],
      design: 'The intake is at the nose, ahead of the hull\'s thermal wake and the thruster wash. A free-flushed cell would flush faster or slower with vehicle speed and spike the salinity; pumping at constant flow fixes the T-to-C delay so it can be removed exactly. The two outer cell electrodes are grounded, so the electric field stays inside the glass and nearby objects do not change the reading. The pressure port faces forward through an oil-filled fitting so silt cannot block it. The sound-speed profile feeds the multibeam, the synthetic aperture sonar, the Doppler log and the USBL.',
      eq: 'Comparable: Sea-Bird SBE 9plus and SBE 49 FastCAT (pumped T-C duct, Digiquartz), RBR concerto (names only).',
      test: 'Temperature calibrated in a stirred bath against a standard platinum resistance thermometer; conductivity against IAPSO standard seawater; pressure on a dead-weight tester to 68.9 MPa; housing proof test at 76.5 MPa.'
    });
    {
      const yD = 25, zD = 330, fxD = fs => fx([fs, yD, zD]);
      P(ctd, 'T-C duct tee', ext(rrect(30, 30, 3, yD, zD), [circ(5, yD, zD)], 310, 340), 'acetal', XB, { weld: 'ctdTee', note: 'Acetal duct tee: water enters from the intake manifold; the thermistor needle reaches into the flow from above' });
      P(ctd, 'Thermistor needle', cyl(0.8, 30, zD - 2), 'ss', fz([325, yD, 0]), { weld: 'ctdTee', note: 'Glass-bead thermistor sealed in the tip of a 1.6 mm stainless needle' });
      const tcT = Math.ceil(0.37 * 7 + 2), mT = fz([325, yD, 345 + tcT]);
      const hT = fhousing(ctd, { ri: 7, t: 3, L: 46, m: mT, ring: 3, h0: [[0, 0, 1.1]], h1: [[0, 0, 3.8]], cap0: 'Thermistor base cap', cap1: 'Thermistor top cap', tubeName: 'Thermistor body', tubeNote: 'Titanium body holding the Wien-bridge oscillator' });
      P(ctd, 'Thermistor oscillator', cyl(3.5, 16, 24), 'chip', mT, { int: true, hide: true, note: 'Wien-bridge oscillator: thermistor resistance in, 6-12 kHz out' });
      pigtail(ctd, 'Thermistor pigtail', M(mT, T(0, 0, hT.zt)), hT.tc1, 3.5, { len: 20 });
      // conductivity cell
      P(ctd, 'Duct coupling', tube(5, 9, 5), 'neo', fxD(340), { note: 'Silicone sleeve joining the duct tee to the glass cell' });
      P(ctd, 'Cell jacket', tube(6.3, 16, 105), 'pu', fxD(345), { note: 'Polyurethane jacket moulded around the glass cell: protects it and carries the electrode leads' });
      const seg = [[0, 27, 'glass'], [27, 30, 'pt'], [30, 51, 'glass'], [51, 54, 'pt'], [54, 75, 'glass'], [75, 78, 'pt'], [78, 105, 'glass']];
      for (const [a, b, mat] of seg) P(ctd, mat === 'pt' ? 'Cell electrode (platinum)' : 'Conductivity cell glass', tube(3, 6, b - a, a), mat, fxD(345), { note: mat === 'pt' ? 'Platinum-black ring electrode; the outer two are grounded so the field stays inside the cell' : 'Borosilicate glass cell, 6 mm bore: its length and bore set the cell constant' });
      P(ctd, 'Cell outlet hose', tube(4, 7, 5), 'neo', fxD(450), { note: 'Silicone hose from the cell to the pump inlet' });
      for (const x0 of [360, 425]) clampBlock(ctd, `Cell clamp FS${x0}`, yD, zD, 16, 44, x0, x0 + 15);
      pump(ctd, 'Pump: ', 480, yD, 25, { ri: 20, t: 5, L: 46 }, 'Sensorless brushless DC motor, 24 V, 2 W; constant speed sets the 30 mL/s flow');
      P(ctd, 'Pump exhaust', pipe([[505, yD, 340], [560, yD, 340]], 4), 'peek', I(), { note: 'Exhaust points aft, away from the intake' });
      // electronics housing on the port side of the plate
      const mH = fx([455, -100, 345]);
      fhousing(ctd, { ri: 26, t: 6, L: 120, m: mH, ring: 5, h0: [[0, 15, 3]], c1: [[0, 11.5, 5, 'T, C and pump', 6], [0, -11.5, 5, 'Power and data', 4]], cap0: 'Front cap (pressure port)', cap1: 'Back cap', tubeName: 'Electronics housing' });
      P(ctd, 'Pressure port fitting', turned([[-26, 4.5], [-20, 6.5], [-12]]), 'ti5', M(mH, T(0, 15, 0)), { note: 'Oil-filled pressure port: silicone oil carries sea pressure to the quartz transducer and keeps silt out' });
      P(ctd, 'Digiquartz pressure transducer', cyl(12.5, 70, 25), 'ss', M(mH, T(8, 0, 0)), { int: true, note: 'Quartz-beam pressure transducer, 0-68.9 MPa, with its own quartz temperature sensor for compensation' });
      pcb(ctd, 'Frequency counter and processor board', 70, 30, M(mH, T(-14, 0, 60), RY(-PI / 2)), { note: 'Counts the T, C and pressure frequencies, computes salinity and sound speed, streams 24 Hz data' });
      for (const x0 of [470, 545]) {
        saddle(ctd, `Housing saddle FS${x0}`, -100, 345, 32, 21, x0, x0 + 20, { weld: 'ctdS' + x0 });
        strap(ctd, `Housing strap FS${x0}`, -100, 345, 32, 21, x0 + 3, x0 + 17, { weld: 'ctdS' + x0 });
      }
    }

    /* ================= chemical sensor manifold ================= */
    const ch = C('chem', 'RTK-820', 'Chemical sensors: O2, pH, Eh, H2S, CH4', 8, I(), {
      role: 'Measures the dissolved chemistry that points to life and to venting: oxygen (respiration and photosynthesis), pH (CO2 and acid vent fluid), Eh (redox: reduced vent fluid gives a sharp negative step), hydrogen sulphide and methane (vent and cold-seep gases).',
      how: 'A small pump draws water from the nose intake through a PEEK flow-cell manifold; the water passes under the sensing face of each sensor in turn. O2: a platinum-porphyrin dye in a foil glows red under blue light, and oxygen shortens the glow (Stern-Volmer quenching); the sensor measures the phase lag of the glow, which does not drift as the dye bleaches. pH: an ion-sensitive field-effect transistor whose gate potential follows H+ activity (59 mV per pH unit at 25 °C), against a solid Ag/AgCl chloride electrode, so there is no liquid junction to fail under pressure. Eh: a platinum electrode against an Ag/AgCl reference. H2S: a Clark-type amperometric cell; H2S diffuses through a silicone membrane and is oxidised at a platinum anode, giving a current proportional to its partial pressure. CH4: methane diffuses through a silicone membrane into a gas loop, where a 1.65 µm tunable diode laser measures its absorption in a multipass cell.',
      spec: [['O2 optode', '0-500 µmol/kg, ±2 µmol/kg or 1.5 %, t63 under 8 s'], ['pH (ISFET)', 'pH 2-12, precision 0.001, accuracy 0.01 after calibration'], ['Eh (ORP)', '±1,000 mV, resolution 0.1 mV, response under 1 s'], ['H2S', '0.5-1,000 µmol/L, t90 about 10 s'], ['CH4', '2 nmol/L to 50 µmol/L, t63 about 3 min (limited by the membrane)'], ['Flow', '10 mL/s through a 6 mL swept volume'], ['Bodies', 'titanium Grade 5, solid-state or oil-free; Ø20-40 mm'], ['Depth rating', '6,000 m']],
      design: 'Every sensor here is solid-state or pressure balanced, with no gas volume to crush, so the bodies are small titanium tubes rather than heavy housings. Pumping at a fixed flow keeps membrane response times constant, which matters because the vehicle moves 0.5 m each second: the slow methane reading is deconvolved with its measured response, and the fast Eh step locates a plume to within a metre. pH needs the chloride activity of the water, which comes from the CTD salinity. Eh is the best vent detector of the set: a negative step of a few millivolts marks reduced fluid long after the temperature anomaly has mixed away.',
      eq: 'Comparable: Aanderaa 4831 and Sea-Bird SBE 63 optodes, Sea-Bird Deep SeapHOx (Durafet ISFET), AMT hydrogen sulphide sensors, Franatech and -4H- JENA methane sensors (names only).',
      test: 'O2 two-point calibration in zero (sulphite) and air-saturated water; pH in TRIS buffer made up in synthetic seawater; Eh in ZoBell solution; H2S and CH4 against standards prepared from gas; pressure cycling to 60 MPa with the sensors live.'
    });
    {
      P(ch, 'Flow-cell manifold', box(180, 90, 28, 420, 105, PL + 14), 'peek', I(), { note: 'PEEK block with a drilled 4 mm flow path that passes under each sensing face in turn; swept volume 6 mL' });
      function sensor(pre, x, y, o) {
        const tc0 = Math.ceil(0.37 * o.ri + 2), m = fz([x, y, PL + 28 + tc0]);
        const h = fhousing(ch, { ri: o.ri, t: o.t, L: o.L, m, ring: o.ring, h0: o.h0, h1: [[0, 0, 3.8]], cap0: pre + 'sensing end cap', cap1: pre + 'top cap', tubeName: pre + 'body', tubeNote: o.bodyNote || 'Titanium Grade 5 sensor body' });
        pigtail(ch, pre + 'pigtail', M(m, T(0, 0, h.zt)), h.tc1, 3.5, { len: 20 });
        o.inside(m, h);
      }
      sensor('O2 optode: ', 360, 130, { ri: 14, t: 4, L: 70, ring: 4, h0: [[0, 0, 10.3]], inside(m) {
        P(ch, 'O2 optode: sensing foil', cyl(10, 0.6, -8), 'pu', m, { note: 'Platinum-porphyrin dye in polystyrene on a 0.6 mm foil, black optical isolation coat outside' });
        P(ch, 'O2 optode: sapphire window', cyl(10, 7.4, -7.4), 'sapph', m, { note: 'Sapphire window carrying the foil' });
        P(ch, 'O2 optode: optics block', cyl(9.5, 12, 0.5), 'acetal', m, { int: true, note: 'Blue 505 nm excitation LED, red 630 nm reference LED, photodiode with a red filter' });
        pcb(ch, 'O2 optode: phase detector board', 18, 18, T(0, 0, 30), { note: 'Modulates the LEDs at 5 kHz and measures the phase lag of the luminescence' });
      } });
      sensor('pH ISFET: ', 360, 82, { ri: 9, t: 3.5, L: 98, ring: 3.5, h0: [[-3, 0, 2.3], [3.5, 0, 2.3]], inside(m) {
        P(ch, 'pH ISFET: ISFET die', cyl(2, 6, -6), 'ceramic', M(m, T(-3, 0, 0)), { note: 'Ion-sensitive field-effect transistor on a ceramic stem; its gate oxide responds to H+' });
        P(ch, 'pH ISFET: Ag/AgCl chloride electrode', cyl(2, 6, -6), 'agcl', M(m, T(3.5, 0, 0)), { note: 'Solid-state chloride-sensing reference: no liquid junction, so pressure does not upset it' });
        pcb(ch, 'pH ISFET: amplifier board', 40, 11, M(m, T(0, 0, 50), RY(-PI / 2)), { note: 'Constant-drain-current ISFET amplifier and 24-bit converter' });
      } });
      sensor('Eh (ORP): ', 420, 80, { ri: 7, t: 3, L: 80, ring: 3, h0: [[-3, 0, 1.8], [3, 0, 2.3]], inside(m) {
        P(ch, 'Eh (ORP): platinum electrode', cyl(1.5, 5, -5), 'pt', M(m, T(-3, 0, 0)), { note: 'Platinum disc electrode' });
        P(ch, 'Eh (ORP): Ag/AgCl reference', cyl(2, 5, -5), 'agcl', M(m, T(3, 0, 0)), { note: 'Ag/AgCl reference with a ceramic junction to the sea' });
        pcb(ch, 'Eh (ORP): electrometer board', 34, 9, M(m, T(0, 0, 40), RY(-PI / 2)), { note: 'High-impedance electrometer amplifier' });
      } });
      sensor('H2S sensor: ', 420, 130, { ri: 9, t: 3.5, L: 88, ring: 3.5, h0: [[0, 0, 4.3]], inside(m) {
        P(ch, 'H2S sensor: silicone membrane', cyl(4, 0.5, -6), 'neo', m, { note: 'Silicone membrane: passes dissolved gases, stops ions' });
        P(ch, 'H2S sensor: electrolyte capillary', cyl(4, 5.5, -5.5), 'glass', m, { note: 'Glass capillary with alkaline ferricyanide electrolyte' });
        P(ch, 'H2S sensor: platinum anode', cyl(0.6, 20, 0), 'pt', m, { int: true, note: 'Platinum anode; the current is proportional to the H2S partial pressure' });
        pcb(ch, 'H2S sensor: potentiostat board', 40, 11, M(m, T(-2, 0, 44), RY(-PI / 2)), { note: 'Potentiostat holding the anode at its working potential' });
      } });
      sensor('CH4 sensor: ', 480, 105, { ri: 16, t: 4, L: 114, ring: 4, h0: [[0, 0, 10.3]], inside(m) {
        P(ch, 'CH4 sensor: silicone membrane', cyl(10, 2, -8), 'neo', m, { note: 'Thin silicone membrane: dissolved methane equilibrates with the gas loop behind it' });
        P(ch, 'CH4 sensor: sintered titanium support', cyl(10, 6, -6), 'ti2', m, { note: 'Porous titanium disc: holds the membrane flat against sea pressure' });
        P(ch, 'CH4 sensor: headspace pump', cyl(9, 16, 3), 'al6061', m, { int: true, note: 'Diaphragm micro-pump circulating the headspace gas' });
        P(ch, 'CH4 sensor: Herriott multipass cell', cyl(11, 50, 24), 'al6061', m, { int: true, note: 'Two gold-coated mirrors fold a 2 m optical path into 50 mm' });
        P(ch, 'CH4 sensor: DFB laser and InGaAs detector', cyl(6, 8, 76), 'chip', m, { int: true, note: 'Distributed-feedback laser scanned across the 1.653 µm methane line; wavelength-modulation detection' });
        pcb(ch, 'CH4 sensor: laser driver and lock-in board', 20, 20, T(0, 0, 86), { note: 'Laser current and temperature control, lock-in amplifier' });
      } });
      pump(ch, 'Pump: ', 540, 105, 20, { ri: 15, t: 4, L: 46 }, 'Sensorless brushless DC motor, 24 V, 1.5 W, 10 mL/s');
      P(ch, 'Pump feed', pipe([[510, 105, 315], [520, 105, 315]], 3.2), 'peek', I(), { note: 'Manifold outlet to the pump inlet' });
      P(ch, 'Pump exhaust', pipe([[560, 105, 330], [590, 105, 330]], 3.2), 'peek', I(), { note: 'Exhaust points aft, away from the intake' });
    }

    /* ================= optical backscatter and fluorescence ================= */
    const op = C('optics', 'RTK-830', 'Optical backscatter and chlorophyll fluorometer', 8, I(), {
      role: 'Measures turbidity and chlorophyll fluorescence just ahead of the nose. Hydrothermal plumes carry fine iron and manganese oxide particles that show as a turbidity anomaly for kilometres downstream: the classic far-field sign of a vent.',
      how: 'Two LEDs flash in turn through sapphire windows: 470 nm excites chlorophyll a, which fluoresces at 695 nm; 700 nm light is scattered back by particles. One photodiode behind a 695-700 nm filter sees the volume 1-5 cm ahead of the face where the beams cross, at a scattering angle of about 124°. Because both signals arrive at 700 nm, one detector serves both; the LEDs are modulated, so ambient light is rejected.',
      spec: [['Turbidity', '0-25 NTU, sensitivity 0.01 NTU (700 nm, 124°)'], ['Chlorophyll a', '0-50 µg/L, sensitivity 0.02 µg/L (ex 470 / em 695 nm)'], ['Sample rate', '8 Hz'], ['Windows', '3 x sapphire Ø10 mm'], ['Housing', 'titanium Ø60 x 122 mm'], ['Power', '0.6 W']],
      design: 'Looks forward from under the nose, so it sees water the vehicle has not yet stirred or lit. A turbidity anomaly of 0.01-0.1 NTU above background is typical of a plume several kilometres from its vent; the plume rises a few hundred metres, so the vehicle maps it on survey lines long before it finds the vent.',
      eq: 'Comparable: Sea-Bird (WET Labs) ECO FLNTU, Seapoint turbidity and chlorophyll sensors (names only).',
      test: 'Turbidity calibrated with formazin standards, chlorophyll with a phytoplankton culture of known concentration; dark counts taken with the face covered.'
    });
    {
      const mO = fx([266, 0, 225]);
      const ho = fhousing(op, { ri: 24, t: 6, L: 100, m: mO, h0: [[6, -8, 5.3], [6, 8, 5.3], [-7, 0, 5.3]], h1: [[0, 0, 3.8]], cap0: 'Optical face cap', cap1: 'Back cap', tubeName: 'Housing' });
      for (const [x, y, nm, note] of [[6, -8, '470 nm LED', 'Chlorophyll excitation LED with a 470 nm band-pass filter'], [6, 8, '700 nm LED', 'Backscatter LED, 700 nm'], [-7, 0, 'photodiode', 'Silicon photodiode behind a 695-700 nm interference filter']]) {
        P(op, `Window (${nm})`, cyl(5, 11, -11), 'sapph', M(mO, T(x, y, 0)), { note: 'Sapphire window Ø10 x 11 mm' });
        P(op, `Optical module (${nm})`, cyl(4.5, 14, 0.5), 'al6061', M(mO, T(x, y, 0)), { int: true, note });
      }
      pcb(op, 'LED driver and lock-in board', 52, 28, M(mO, T(-10, 0, 50), RY(-PI / 2)), { note: 'Modulates the LEDs, demodulates the photodiode signal, rejects ambient light' });
      pigtail(op, 'Pigtail', M(mO, T(0, 0, ho.zt)), ho.tc1, 3.5, { len: 20 });
      const rr = ho.ro + 0.3, yb = 225 + Math.sqrt(rr * rr - 22 * 22), sweepB = 2 * Math.asin(22 / rr);
      for (const x0 of [300, 340]) P(op, `Hanger FS${x0}`, ext([[-22, 292], [-22, yb, -bulgeOf(sweepB)], [22, yb], [22, 292]], [], x0, x0 + 20), 'acetal', XB, { note: 'Acetal hanger screwed under the instrument plate; a strap (not drawn) holds the sensor' });
    }

    /* ================= water intake, manifold and sample lines ================= */
    const ik = C('intake', 'RTK-840', 'Water intake, manifold and sample lines', 8, I(), {
      role: 'Brings clean water from ahead of the vehicle to the CTD, the chemical sensors and the mass spectrometer, so all three sample the same water.',
      how: 'A PEEK snout reaches 20 mm out through the nose cap, ahead of the hull boundary layer and the thruster wash. A titanium screen stops particles over 0.5 mm. A titanium manifold block splits the flow three ways: the CTD duct (its own pump, 30 mL/s), the chemistry manifold (its own pump, 10 mL/s) and a 2.4 m PEEK line to the membrane inlet of the mass spectrometer (pumped from inside that housing, 2 mL/s).',
      spec: [['Snout', 'PEEK Ø20 x 130 mm, 12 mm bore'], ['Screen', 'titanium, 0.5 mm holes'], ['Manifold', 'Ti-6Al-4V block 30 x 60 x 58 mm'], ['MS line', 'PEEK tube 6.35 x 1.6 mm, 2.4 m; transit lag about 15 s at 2 mL/s, removed in processing'], ['Branch lags', 'CTD 0.1 s, chemistry 1 s, MS 15 s']],
      design: 'Dissolved-gas samples must never meet air or rubber: methane and hydrogen sulphide soak into elastomers and come out later as false signals, so every wetted part is PEEK or titanium. One intake for all three branches means a plume crossing is seen by every sensor; the known, constant lags line the records up.',
      test: 'Dye-pulse test to measure each branch lag; pressure test of the line and fittings to 76.5 MPa.'
    });
    {
      const S = fx([0, 0, 330]);                                  // local z = FS on the intake axis
      P(ik, 'Intake screen', turned([[138, 12], [150]]), 'ti2', S, { note: 'Perforated titanium cap, 0.5 mm holes' });
      P(ik, 'Intake snout', tube(6, 10, 130, 150), 'peek', S, { note: 'PEEK snout through the nose cap opening' });
      P(ik, 'Intake manifold block', box(30, 60, 58, 295, 10, 327), 'ti5', I(), { note: 'Titanium block: one inlet, three outlets (CTD duct aft, chemistry to starboard, MS line to port)' });
      P(ik, 'Chemistry branch line', pipe([[295, 40, 312], [295, 105, 312], [330, 105, 312]], 3.2, 12), 'peek', I(), { note: 'PEEK tube to the chemical sensor manifold' });
      const path = [[295, -20, 330], [295, -30, 330], [500, -30, 330], [540, -30, 440], [1805, -30, 440], [1835, -245, 618], [2290, -245, 618], [2290, -220, 618], [2327, -220, 618]];
      P(ik, 'Mass spectrometer sample line', pipe(path, 3.2, 25), 'peek', I(), { weld: 'msLine', note: 'PEEK tube 6.35 mm from the intake manifold to the membrane inlet of the mass spectrometer' });
      for (const x of [380, 460]) P(ik, `Line clip FS${x}`, box(16, 12, 32, x, -30, PL + 16), 'acetal', I(), { weld: 'msLine', note: 'Acetal clip screwed to the instrument plate' });
      for (const x of (MD.LAYOUT.sciBands || [1000, 1455])) P(ik, `Line hanger FS${x}`, box(20, 12, 50, x, -30, 465), 'ti5', I(), { weld: 'msLine', note: 'Titanium hanger bolted to the tab under a laser-spectroscopy housing band; the line is bonded into its slot' });
    }
  });
})(typeof self !== 'undefined' ? self : globalThis);
