/* Sampling and analysis: sampling porch with the nose instrument plate, five-function electric arm with its
   umbilical, analytical head (LIBS, Raman, XRF, 450 °C probe), rock carousel, push-core quiver, gas-tight
   fluid samplers on the sampler tray, and the eDNA filter sampler. */
(function (root) {
  'use strict';
  const NS = root.RTK3, K = NS.K, MD = NS.MODEL;
  const { I, T, RX, M, ext, rev, cyl, tube, box, rbox, circ, rrect, bulgeOf, turned, PI } = K;

  MD.builders.push(function sampling(MD) {
    const { C, P, pcb, fhousing, compCup, oil, member, hbox, pipe, slots, fx, fxF, fy, fz } = MD;
    const L = MD.LAYOUT;
    const XB = K.frame([0, 0, 0], [1, 0, 0], [0, 1, 0]);      // local (x, y, z) = (BL, WL, FS)
    const XZ = K.frame([0, 0, 0], [0, -1, 0], [1, 0, 0]);     // local (x, y, z) = (FS, WL, -BL)
    const lonBL = x => L.loBL0 + (L.loBL - L.loBL0) * (x - L.stations[0]) / (L.stations[1] - L.stations[0]);   // forward lower longeron
    const lonDir = s => K.nrm([L.stations[1] - L.stations[0], s * (L.loBL - L.loBL0), 0]);

    // saddle (base at WL zb) under a cylinder of radius r along FS at (bl, wl); keep half near 0.65 r
    function saddle(c, name, zb, bl, wl, r, half, fs0, fs1, o = {}) {
      const rr = r + 0.3, yt = wl - Math.sqrt(rr * rr - half * half), a0 = Math.atan2(yt - wl, half);
      return P(c, name, ext([[bl - half, zb], [bl + half, zb], [bl + half, yt, -bulgeOf(PI + 2 * a0)], [bl - half, yt]], [], fs0, fs1), o.mat || 'acetal', XB, Object.assign({ note: 'Machined saddle screwed to the plate below' }, o));
    }
    function strap(c, name, bl, wl, r, half, fs0, fs1, o = {}) {
      const rr = r + 0.3, ro = rr + 4, yt = wl - Math.sqrt(rr * rr - half * half), a0 = Math.atan2(yt - wl, half);
      const a0s = a0 - 0.12, a1s = PI - a0 + 0.12, sw = a1s - a0s;
      const pr = (rad, a, b) => [bl + rad * Math.cos(a), wl + rad * Math.sin(a)].concat(b === undefined ? [] : [b]);
      return P(c, name, ext([pr(rr, a0s), pr(ro, a0s, bulgeOf(sw)), pr(ro, a1s), pr(rr, a1s, -bulgeOf(sw))], [], fs0, fs1), 'ti5', XB, Object.assign({ note: 'Titanium strap, two M4 screws into the saddle' }, o));
    }
    // split clamp block round a frame tube: frame f has local z along the tube and local x up; block w (across) x h (up) x len
    const tubeClamp = (c, name, f, w, h, len, xc, o = {}) => P(c, name, ext(rrect(h, w, 6, xc, 0), [circ(L.tube[0] + 0.3)], -len / 2, len / 2), 'ti5', f, Object.assign({ note: 'Split titanium clamp with a PEEK liner, two M8 bolts; clamps without welding or drilling the frame' }, o));

    /* ================= sampling porch and nose instrument plate ================= */
    const po = C('porch', 'RTK-910', 'Sampling porch and nose instrument plate', 9, I(), {
      role: 'A titanium deck under the nose that carries the sample containers within reach of the arm, and the plate above it that carries the CTD, the chemical sensors, the intake and the pilot camera.',
      how: 'A frame of 32 mm titanium tubes is clamped to the first frame station and to both lower longerons. A 6 mm perforated deck sits on it. The instrument plate is a 6 mm titanium channel (30 mm down-turned flanges along both sides), resting on the two clamps on the first cross member and propped at the front by two struts from the deck.',
      spec: [['Deck', 'titanium Grade 2, 760 x 270 x 6 mm, perforated'], ['Instrument plate', 'titanium Grade 2, 330 x 300 x 6 mm with 30 mm flanges'], ['Frame tubes', 'Ø32 x 3 mm titanium Grade 2'], ['Clamps', 'Ti-6Al-4V split blocks with PEEK liners'], ['Payload', 'about 45 kg in air on the deck and plate, 30 kg in water'], ['Design load', '3 g vertical on the full payload (wave slam during recovery)']],
      design: 'Everything clamps to the space frame, so the porch is a bolt-on module that can be swapped for another payload without cutting or welding the frame. The deck is perforated so that it does not act as a plate wing in currents and so sediment washes through. The plate is a channel, not a flat sheet: the flanges multiply its bending stiffness about 9 times for the same mass, which keeps the camera and sensors from vibrating with the thrusters.',
      test: 'Static load test at 3 x the in-water load with dial gauges on the plate tip; modal tap test to check the first plate mode stays above 40 Hz.'
    });
    {
      const zt = 64;                                         // tube frame centreline WL
      const tubes = [['Frame tube front', [349, -362, zt], [349, 362, zt]], ['Frame tube rear', [582, -362, zt], [582, 362, zt]], ['Frame tube mid', [550, -362, zt], [550, 362, zt]],
        ['Frame tube port', [349, -362, zt], [582, -362, zt]], ['Frame tube starboard', [349, 362, zt], [582, 362, zt]]];
      for (const [nm, a, b] of tubes) member(po, nm, a, b, { r: 16, ri: 13, weld: 'porch' });
      P(po, 'Deck', ext(rrect(270, 760, 30, 465, 0), slots(455, -20, 110, 160, 3, 4, 24, 12), 80, 86), 'ti2', I(), { weld: 'porch', note: 'Titanium Grade 2 deck 6 mm; slots let water and silt through' });
      // instrument plate with flanges
      P(po, 'Instrument plate', ext([[580, -150], [580, 150], [300, 150, bulgeOf(PI / 2)], [250, 100], [250, -100, bulgeOf(PI / 2)], [300, -150]], [], 292, 298), 'ti2', I(), { weld: 'porch', note: 'Titanium Grade 2 plate 6 mm: carries the CTD, the chemical sensors, the water intake and the pilot camera; lamps and the optical sensor hang under it' });
      for (const s of [-1, 1]) P(po, `Plate flange ${s < 0 ? 'port' : 'starboard'}`, box(200, 8, 30, 420, s * 146, 277), 'ti2', I(), { weld: 'porch', note: 'Down-turned flange: makes the plate a stiff channel' });
      for (const s of [-1, 1]) {
        const sd = s < 0 ? 'port' : 'starboard';
        // inner posts to the clamps on cross member 1; front diagonals; front struts to the plate flanges
        member(po, `Inner post ${sd}`, [550, s * 50, 86], [550, s * 50, 228], { r: 16, ri: 13, weld: 'porch' });
        member(po, `Front diagonal ${sd}`, [349, s * 50, 86], [530, s * 50, 228], { r: 16, ri: 13, weld: 'porch' });
        member(po, `Plate strut ${sd}`, [345, s * 146, 86], [345, s * 146, 262], { r: 12, ri: 9, weld: 'porch' });
        P(po, `Cross-member clamp ${sd}`, ext(rrect(64, 64, 6, 550, 260), [circ(L.tube[0] + 0.3, 550, 260)], s > 0 ? -82 : 18, s > 0 ? -18 : 82), 'ti5', XZ, { weld: 'porch', note: 'Split titanium clamp on the first lower cross member; the plate rests on its top face' });
        // outboard diagonals to clamps on the lower longerons
        const xc = 600, yc = s * lonBL(xc), f = K.frame([xc, yc, L.loWL], lonDir(s), [0, 0, 1]);
        tubeClamp(po, `Longeron clamp ${sd}`, f, 64, 64, 40, 0, { weld: 'porch' });
        member(po, `Outboard diagonal ${sd}`, [582, s * 362, zt], [xc, s * 410, 228], { r: 16, ri: 13, weld: 'porch' });
      }
    }

    /* ================= five-function electric arm ================= */
    const arm = C('arm', 'RTK-920', 'Five-function electric arm', 9, I(), {
      role: 'Places the analytical head on rock, picks up rocks and push cores, puts them in the carousel and the quiver, and holds the snorkel in vent fluid.',
      how: 'Five electric functions: shoulder yaw, shoulder pitch, elbow pitch, wrist roll and a parallel gripper. In each joint a frameless brushless motor drives a 100:1 harmonic drive, with a resolver on the output for position. The joints are oil-filled and pressure compensated by one rolling-diaphragm compensator, so the housings are thin aluminium and the seals only hold a few kilopascals. Stowed, the arm folds flat along the port side with the gripper forward over the porch.',
      spec: [['Functions', '4 joints + gripper'], ['Reach', '1.15 m from the shoulder axis'], ['Lift', '15 kg at full reach in water'], ['Shoulder pitch torque', '400 N·m continuous'], ['Gripper', '450 N, 0-110 mm opening'], ['Speed', '30°/s per joint'], ['Resolution', '0.01° (resolver on each output)'], ['Power', '48 V; 100 W typical, 600 W peak'], ['Mass', 'about 20 kg in air, 15 kg in water (see the mass table)'], ['Housings', 'hard-anodised 6082 aluminium, oil-filled']],
      design: 'Electric, not hydraulic: a hydraulic power unit runs all the time and spends energy even when the arm is still, and every leak spills oil on the site being studied. Harmonic drives have no backlash, so with the stereo cameras for visual servoing the head can be put on a chosen grain of rock to about 1 mm. Oil filling removes the pressure difference across the shaft seals, which is what lets the joints stay light. Shoulder torque: 10 kg of arm in water at 0.5 m plus 15 kg at 1.15 m needs about 220 N·m; the 400 N·m joint keeps a margin for pulling cores out of sticky mud.',
      eq: 'Comparable: Kraft Predator, Blueprint Lab Reach Bravo, ECA electric arms (names only).',
      test: 'Pressure cycling of each joint to 76.5 MPa in a chamber while running; end-point accuracy checked with a laser tracker; 5,000-cycle endurance on each joint.'
    });
    {
      // oil-filled joint along local z from 0 to Lh in frame m: housing cup, output flange, resolver, motor, harmonic drive, oil
      function joint(pre, m, R, Lh, note) {
        const ri = R - 5, Lm = Math.round(0.45 * (Lh - 30)), Lg = Lh - 8 - (15 + Lm) - 2;
        P(arm, pre + 'housing', rev([[0, 0], [R, 0], [R, Lh - 8], [ri, Lh - 8], [ri, 6], [0, 6]]), 'al6082', m, { note: note || 'Hard-anodised 6082 aluminium housing, oil-filled and pressure compensated' });
        P(arm, pre + 'output flange', cyl(R - 0.5, 8, Lh - 8), 'al6082', m, { note: 'Output flange on a crossed-roller bearing; the next link bolts to it' });
        P(arm, pre + 'resolver', cyl(ri - 6, 6, 7), 'copper', m, { hide: true, note: 'Brushless resolver on the output: absolute position, immune to oil and pressure' });
        P(arm, pre + 'motor', cyl(ri - 3, Lm, 14), 'sisteel', m, { hide: true, note: 'Frameless brushless DC motor, 48 V' });
        P(arm, pre + 'harmonic drive', cyl(ri - 2, Lg, 15 + Lm), 'ss', m, { hide: true, note: 'Harmonic drive 100:1: zero backlash, high torque in a short length' });
        const V = PI * ri * ri * (Lh - 14) - PI * ((ri - 6) ** 2 * 6 + (ri - 3) ** 2 * Lm + (ri - 2) ** 2 * Lg);
        oil(arm, pre + 'oil', V / 1e6, K.ap(m, [0, 0, Lh / 2]));
      }
      const xJ = 720, yJ = -lonBL(xJ), zA = 450;
      // pedestal clamp on the port lower longeron, shoulder yaw J1 on top
      tubeClamp(arm, 'Pedestal clamp', K.frame([xJ, yJ, L.loWL], lonDir(-1), [0, 0, 1]), 100, 63, 100, -0.5, { note: 'Titanium pedestal clamp on the port lower longeron; the shoulder bolts to its flat top' });
      joint('J1 shoulder yaw: ', fz([xJ, yJ, 291]), 50, 104);
      // J2 shoulder pitch on a saddle on the J1 output
      const yt = zA - Math.sqrt(48.3 * 48.3 - 40 * 40), a0 = Math.atan2(yt - zA, 40);
      P(arm, 'J2 saddle', ext([[xJ - 40, 395], [xJ + 40, 395], [xJ + 40, yt, -bulgeOf(PI + 2 * a0)], [xJ - 40, yt]], [], 410, 470), 'al6082', XZ, { note: 'Turret saddle: carries the shoulder pitch joint on the yaw output' });
      const mJ2 = fy([xJ, -480, zA]);
      joint('J2 shoulder pitch: ', mJ2, 48, 80);
      compCup(arm, 'Arm oil compensator', 22, 26, 3, M(mJ2, RX(PI)), { note: 'Rolling-diaphragm compensator for the whole arm: oil lines run to every joint, and a spring keeps the oil 10 kPa above sea pressure so any leak is outward' });
      hbox(arm, 'Shoulder knuckle', 80, 80, 80, 6, xJ, -360, zA, 'al6082', I(), { note: 'Cast aluminium knuckle joining the shoulder output to the upper arm' });
      P(arm, 'Upper arm', tube(27, 32, 420), 'al6082', fx([760, -360, zA]), { note: 'Upper arm tube 6082-T6, Ø64 x 5 mm, 500 mm between joint axes' });
      hbox(arm, 'Elbow knuckle', 80, 80, 80, 6, 1220, -360, zA, 'al6082', I());
      joint('J3 elbow pitch: ', fy([1220, -320, zA]), 48, 80);
      hbox(arm, 'Forearm knuckle', 80, 70, 80, 6, 1220, -205, zA, 'al6082', I());
      P(arm, 'Forearm', tube(24, 28, 380), 'al6082', fx([800, -205, zA]), { note: 'Forearm tube 6082-T6, Ø56 x 4 mm' });
      joint('J4 wrist roll: ', fxF([800, -205, zA]), 40, 80);
      P(arm, 'Gripper body', rbox(70, 70, 64, 8, 685, -205, zA), 'al6082', I(), { note: 'Gripper body: oil-filled lead-screw actuator driving both jaws through a rack' });
      for (const s of [-1, 1]) P(arm, `Gripper jaw ${s < 0 ? 'lower' : 'upper'}`, box(80, 40, 14, 610, -205, zA + s * 19), 'ti5', I(), { note: 'Titanium jaw with serrated polyurethane pads; parallel motion, 450 N' });
      // umbilical: optical fibres from the spectroscopy housing, XRF cable and snorkel hose, along the tops of the links
      const U = [[612, 0, 640], [595, 0, 640], [595, -150, 525], [700, -360, 505], [1190, -360, 502], [1285, -360, 502], [1285, -205, 502], [990, -205, 502], [960, -120, 450], [935, -120, 450]];
      P(arm, 'Umbilical', pipe(U, 8, 40), 'cable', I(), { weld: 'umb', note: 'Polyurethane-jacketed bundle: two optical fibres (LIBS 1064 nm, Raman 532 nm), XRF high-voltage and signal cable, snorkel hose; service loops at every joint' });
      for (const [x, y, z0, z1] of [[900, -360, 482, 496.8], [1100, -360, 482, 495.6], [1050, -205, 478, 495]]) P(arm, `Umbilical clip FS${x}`, box(16, 14, z1 - z0, x, y, (z0 + z1) / 2), 'acetal', I(), { weld: 'umb', note: 'Acetal clip strapped to the link' });
      P(arm, 'XRF cable', pipe([[1793, 0, 612], [1815, 0, 612], [1815, -60, 495], [680, -60, 495], [597, -145, 528]], 5, 30), 'cable', I(), { weld: 'umb', note: 'XRF high-voltage (50 kV) and detector cable from the aft cap of the spectroscopy housing; joins the umbilical at the shoulder' });
      for (const x of [700, 780]) P(arm, `Snorkel clip FS${x}`, box(14, 10, 11, x, -120, 495.5), 'acetal', I(), { weld: 'umb', note: 'Acetal clip on the head housing' });
      P(arm, 'Snorkel', tube(2.5, 4, 270), 'ti2', fx([600, -120, 504]), { weld: 'umb', note: 'Titanium snorkel on top of the analytical head: the arm puts its tip in vent fluid; rated to 400 °C' });
      P(arm, 'Snorkel hose', pipe([[870, -120, 504], [930, -130, 504], [975.9, -165, 477.5]], 4, 20), 'pu', I(), { weld: 'umb', note: 'High-pressure hose into the umbilical' });
      P(arm, 'Sampler hose', pipe([[647.5, -255, 515], [645, -262, 400], [622, -200, 320], [615, -165, 305], [615, -165, 290]], 4, 30), 'pu', I(), { weld: 'umb', note: 'Hose from the umbilical down to the gas-tight sampler manifold' });
    }

    /* ================= analytical head ================= */
    const hd = C('head', 'RTK-930', 'Analytical head: LIBS, Raman, XRF, 450 °C probe', 9, I(), {
      role: 'Analyses rock where it lies: laser-induced breakdown spectroscopy (LIBS) for the elements, Raman for the minerals, X-ray fluorescence (XRF) for heavy elements, a 450 °C thermocouple for vent fluid. A small diamond drill under it takes coral micro-cores.',
      how: 'LIBS: the 1064 nm laser in the spectroscopy housing sends pulses down a fibre; the head focuses them just outside its sapphire window, the rock surface flashes into a plasma, and the plasma light goes back up the same fibre to the spectrometer. Each element has its lines: Ca 393/397 nm, Fe 404 nm, Mn 403 nm, Cu 325/327 nm. Under water the plasma is squeezed by the water, so the laser fires long or double pulses. Raman: 532 nm light scattered by the crystal lattice comes back shifted by its vibration frequencies: calcite 1086 cm⁻¹, aragonite 1085 and 205 cm⁻¹, quartz 465 cm⁻¹, pyrite 343 and 379 cm⁻¹. XRF: a 50 kV miniature X-ray tube makes the rock emit the characteristic X-rays of its elements, counted by a silicon drift detector.',
      spec: [['LIBS', '1064 nm, 50 mJ, 10 Hz, 200-900 nm'], ['Raman', '532 nm, 100 mW, 150-4,000 cm⁻¹, 5 cm⁻¹ resolution'], ['XRF', '50 kV / 4 W tube, 30 mm² silicon drift detector, 135 eV at Mn Kα; elements K to U in contact'], ['Thermocouple', 'type K, Inconel sheath Ø4 x 60 mm, 0-450 °C, ±1 °C'], ['Windows', 'sapphire Ø20 mm (LIBS/Raman), beryllium Ø6 mm x 2 (XRF)'], ['Micro-core drill', 'Ø12 x 45 mm cores, 300 rpm, 40 W'], ['Housing', 'titanium Ø80 x 220 mm']],
      design: 'All three methods share one nose, so one placement gives the elements, the minerals and the heavy-element ratios of the same spot. The heavy lasers and spectrometers stay in the dry housing at the centre of the vehicle; only fibre runs to the arm. Water absorbs X-rays within a few millimetres (10 keV X-rays fall to 1/e in about 2 mm), so the XRF windows are flush with the nose and the arm presses the head onto the rock.',
      eq: 'Comparable research instruments: the MBARI DORISS deep-sea Raman, underwater LIBS heads from university groups (names only).',
      test: 'Calibration on certified rock standards (basalt, sulphide ore) in a pressure chamber filled with seawater; window shock test under repeated laser pulses.'
    });
    {
      const tc0 = Math.ceil(0.37 * 33 + 2), mH = fx([640 + tc0, -120, 450]);
      fhousing(hd, { ri: 33, t: 7, L: 190, m: mH, ring: 4, h0: [[0, 3, 10.3], [-17, 12, 3.3], [-17, -12, 3.3], [17, -10, 2.3]], c1: [[0, 14, 6, 'Optical fibres (LIBS, Raman)', 4], [0, -14, 6, 'XRF high voltage and signal', 8]], cap0: 'Nose cap', cap1: 'Back cap', tubeName: 'Housing' });
      P(hd, 'LIBS / Raman window', cyl(10, 15, -15), 'sapph', M(mH, T(0, 3, 0)), { note: 'Sapphire window: transmits 0.2-5 µm and survives the plasma shock' });
      P(hd, 'LIBS / Raman probe optics', cyl(9, 40, 1), 'glass', M(mH, T(0, 3, 0)), { int: true, note: 'Focusing lens and dichroic splitter: the laser goes out, the plasma and Raman light come back to the fibres' });
      P(hd, 'X-ray tube window', cyl(3, 15, -15), 'be', M(mH, T(-17, 12, 0)), { note: 'Beryllium window on a titanium collimator' });
      P(hd, 'X-ray collimator', cyl(3, 22, 1), 'ti5', M(mH, T(-17, 12, 0)), { int: true });
      P(hd, 'Miniature X-ray tube 50 kV', cyl(8, 60, 23), 'ceramic', M(mH, T(-17, 12, 0)), { int: true, note: 'Ceramic-metal transmission X-ray tube, silver anode, 50 kV, 4 W' });
      P(hd, 'Detector window', cyl(3, 15, -15), 'be', M(mH, T(-17, -12, 0)), { note: 'Beryllium window, 25 µm foil on a titanium plug' });
      P(hd, 'Silicon drift detector', cyl(7, 20, 1), 'si', M(mH, T(-17, -12, 0)), { int: true, note: 'Silicon drift detector on a two-stage Peltier cooler at -35 °C' });
      P(hd, 'High-temperature probe', cyl(2, 65, -55), 'inconel', M(mH, T(17, -10, 0)), { note: 'Type K thermocouple in an Inconel sheath, 40 mm out from the nose; sealed in a pressure-rated gland' });
      pcb(hd, 'Probe electronics board', 40, 40, M(mH, T(0, 0, 100)), { note: 'Thermocouple amplifier, X-ray tube control' });
      pcb(hd, 'XRF pulse processor', 40, 40, M(mH, T(0, 0, 120)), { note: 'Digital pulse processor for the drift detector' });
      // coral micro-core drill under the head: the arm presses the bit into the coral, the core goes to the rack on the carousel lid
      const D = fx([0, -120, 386]);
      P(hd, 'Micro-core drill motor', turned([[690, 18], [800]]), 'al6082', D, { note: 'Oil-filled brushless motor with a 20:1 planetary gear, 300 rpm' });
      P(hd, 'Drill chuck', turned([[680, 12], [690]]), 'ss', D);
      P(hd, 'Diamond core bit', tube(6, 8, 50, 630), 'ti5', D, { note: 'Thin-wall titanium bit with a diamond-impregnated crown: cuts Ø12 x 45 mm coral micro-cores' });
      P(hd, 'Drill bracket', box(40, 20, 5.5, 740, -120, 406.75), 'ti5', I(), { note: 'Bracket screwing the drill under the head housing' });
      P(hd, 'Head bracket', ext(rrect(169, 96, 8, -156.5, 450), [circ(28.3, -205, 450), circ(40.3, -120, 450)], 820, 850), 'ti5', XB, { note: 'Titanium bracket clamping the head beside the forearm' });
    }

    /* ================= rock and sediment carousel ================= */
    const cr = C('carousel', 'RTK-940', 'Rock carousel (8 cups) and micro-core rack', 9, fz([495, 275, 0]), {
      role: 'Holds eight rock chips and keeps them sealed on the way up, so fine material and pore water are not washed out. A rack on its fixed lid holds twelve coral micro-cores.',
      how: 'The arm drops a sample through the loading port in the fixed lid. A gearmotor then turns the drum one step (45°), moving the filled cup under the solid part of the lid, where a 2 mm EPDM sheet presses on its rim and seals it. Micro-cores from the drill under the analytical head are pushed into capped tubes in the rack.',
      spec: [['Cups', '8 x titanium, Ø40 x 94 mm, 90 mL each'], ['Indexing', '45° per step, 5 s'], ['Drive', 'oil-filled gearmotor 24 V, 15 N·m'], ['Seal', 'EPDM sheet under the lid'], ['Micro-core rack', '12 x Ø14 mm capped tubes'], ['Height', 'lid at 196 mm above the skid line: the drum runs under the sensor rails and the first cross member']],
      design: 'Eight rock chips weigh about 2 kg in air. Carried at the nose they move the centre of gravity forward; the variable-buoyancy engine and thruster trim take that up. The lid does not turn, so the seal is a flat gasket pressed by springs rather than a rotating seal. The carousel is kept low so that it can reach under the sensor rails, which leaves room in front of it for push cores.',
      test: 'Dye-retention test on a full drum through a pressure cycle; 2,000 indexing cycles.'
    });
    {
      P(cr, 'Base plate', ext(circ(105), [], 86, 92), 'ti2', I(), { note: 'Titanium base, screwed to the deck' });
      P(cr, 'Thrust ring', tube(70, 80, 4, 92), 'peek', I(), { note: 'PEEK thrust washer under the drum' });
      P(cr, 'Spindle', cyl(12, 104, 92), 'ti5', I(), { note: 'Titanium spindle on PEEK bushings' });
      const ports = []; for (let k = 0; k < 8; k++) ports.push([60 * Math.cos(k * PI / 4), 60 * Math.sin(k * PI / 4)]);
      P(cr, 'Drum', ext(circ(92), [circ(12.3)].concat(ports.map(q => circ(20.3, q[0], q[1]))), 96, 190), 'acetal', I(), { note: 'Acetal drum with eight cup bores' });
      ports.forEach((q, k) => P(cr, `Sample cup ${k + 1}`, rev([[0, 96], [20, 96], [20, 190], [18, 190], [18, 99], [0, 99]]), 'ti2', T(q[0], q[1], 0), { note: 'Titanium cup, 90 mL' }));
      const port = circ(21, -60, 0);
      P(cr, 'Seal sheet', ext(circ(92), [circ(12.3), port], 190, 192), 'neo', I(), { note: 'EPDM sheet: seals every cup except the one under the port' });
      P(cr, 'Lid', ext(circ(105), [circ(12.3), port], 192, 196), 'ti2', I(), { note: 'Fixed titanium lid with the loading port at the forward side' });
      P(cr, 'Loading funnel', tube(21, 27, 12, 196), 'ti2', T(-60, 0, 0), { note: 'Funnel ring that guides the sample off the gripper' });
      for (const a of [90, 210, 330]) P(cr, `Lid standoff ${a}`, cyl(5, 100, 92), 'ti5', T(99 * Math.cos(a * PI / 180), 99 * Math.sin(a * PI / 180), 0), { note: 'Titanium standoff with a disc spring: presses the lid onto the seal sheet' });
      P(cr, 'Gearmotor flange', cyl(30, 6, 196), 'al6082', I(), { note: 'Gearmotor mounting flange' });
      P(cr, 'Gearmotor', cyl(22, 64, 202), 'ss', I(), { note: 'Oil-filled, pressure-compensated planetary gearmotor in a 17-4PH stainless case driving the spindle; Hall sensor reads the cup position' });
      // micro-core rack on the lid, aft and outboard of the gearmotor (world FS 452-518, BL 310-365)
      const holes = []; for (const x of [462, 477, 492, 507]) for (const y of [320, 337.5, 355]) holes.push([x - 495, y - 275]);
      P(cr, 'Micro-core rack', ext(rrect(66, 55, 4, 485 - 495, 337.5 - 275), holes.map(q => circ(7.3, q[0], q[1])), 196, 246), 'acetal', I(), { note: 'Acetal rack for twelve coral micro-core tubes' });
      holes.forEach((q, k) => P(cr, `Micro-core tube ${k + 1}`, tube(5.5, 7, 48, 198), 'pc', T(q[0], q[1], 0), { hide: k > 0, note: 'Polycarbonate tube with a snap cap, holds one Ø12 x 45 mm coral micro-core' }));
    }

    /* ================= push-core quiver ================= */
    const co = C('cores', 'RTK-950', 'Push-core quiver (6 cores)', 9, I(), {
      role: 'Six push cores take undisturbed sediment columns 300 mm long, for pore-water chemistry, microbiology and dating.',
      how: 'The arm lifts a core by its T-handle and pushes it into the sediment. Water above the sediment escapes through a one-way valve in the core head; when the core is pulled out the valve closes and suction holds the sediment in. The core goes back into its holster, which seals the bottom.',
      spec: [['Core tube', 'polycarbonate Ø65 x 2.5 x 300 mm'], ['Head', 'acetal with a rubber flap valve and a T-handle'], ['Holsters', 'HDPE: five on the port deck, one on the starboard deck'], ['Sample', 'up to 0.85 L of sediment per core']],
      design: 'Clear tubes let the cameras record the sediment layers before the core is pulled. The holster bottom seals against the tube end so pore water stays in on the ascent. The cores stand where the arm can reach them from above: ahead of the first cross member and the sensor rails, behind the bottom edge of the nose fairing, and outboard of the instrument plate.',
      test: 'Retention test in soft mud in the tank; tow at 1 m/s with full cores.'
    });
    for (const [x, y, tag] of [[368, -195, 'P1'], [443, -195, 'P2'], [405.5, -260, 'P3'], [480.5, -260, 'P4'], [443, -325, 'P5'], [368, 200, 'S1']]) {
      const F = fz([x, y, 0]);
      P(co, `Holster ${tag}`, rev([[0, 86], [37, 86], [37, 230], [33.4, 230], [33.4, 96], [0, 96]]), 'hdpe', F, { note: 'HDPE holster with a sealing bottom' });
      P(co, `Core tube ${tag}`, tube(30, 32.5, 300, 96), 'pc', F, { note: 'Clear polycarbonate core tube' });
      P(co, `Core head ${tag}`, cyl(34, 20, 396), 'acetal', F, { note: 'Acetal core head with a one-way flap valve' });
      P(co, `T-handle stem ${tag}`, cyl(6, 24, 416), 'ti5', F);
      P(co, `T-handle bar ${tag}`, cyl(6, 70, -35), 'ti5', M(F, T(0, 0, 446), K.RY(PI / 2)), { note: 'T-handle the gripper takes hold of' });
    }

    /* ================= gas-tight fluid samplers and the sampler tray ================= */
    const fl = C('fluid', 'RTK-960', 'Gas-tight fluid samplers (4) and sampler tray', 9, I(), {
      role: 'Takes four 150 mL samples of vent fluid or plume water and keeps them at the pressure they were taken at, so dissolved gases (H2, CH4, CO2, H2S) stay in solution until the lab.',
      how: 'Each sampler is a titanium bottle with a floating piston and a nitrogen-charged accumulator behind it. When its inlet valve opens, the piston retracts and draws 150 mL through the snorkel on the arm in about 20 s. The valve shuts, and the nitrogen keeps the sample near its in-situ pressure on the way up.',
      spec: [['Samplers', '4 x 150 mL, Ti-6Al-4V'], ['Working pressure', '61 MPa inside (held on deck)'], ['Proof pressure', '92 MPa'], ['Wall', 'Ø50 x 7 mm: hoop stress p·r/t = 188 MPa, factor 4.4 on yield'], ['Inlet', 'solenoid-pilot valve, filled through the snorkel'], ['Tray', 'titanium Grade 2, 680 x 400 x 6 mm on the forward rails']],
      design: 'If a vent sample is brought up in an open bottle, the gases come out of solution as it is depressurised and most of the H2 and CH4 is lost. Holding the pressure keeps the gas-to-water ratio that the chemistry depends on. Only titanium touches the fluid, which may be 400 °C and acidic at the snorkel tip.',
      eq: 'Comparable: WHOI isobaric gas-tight (IGT) samplers (names only).',
      test: 'Hydrostatic proof test of each bottle at 92 MPa internal; helium leak test of the valves.'
    });
    {
      P(fl, 'Sampler tray', ext(rrect(680, 400, 12, 930, 0), slots(930, 0, 560, 60, 8, 1, 40, 14), 230, 236), 'ti2', I(), { note: 'Titanium tray bolted on top of both forward rails' });
      P(fl, 'Sampler manifold', box(30, 350, 54, 615, 0, 263), 'ti5', I(), { note: 'Titanium manifold: snorkel hose in, one valve-controlled outlet to each sampler' });
      for (const y of [-150, -90, 90, 150]) {
        const F = fx([0, y, 273]), sd = `${y < 0 ? 'P' : 'S'}${Math.abs(y) === 90 ? 1 : 2}`;
        P(fl, `Sampler ${sd}: inlet valve`, turned([[640, 6], [650, 25], [700]]), 'ti5', F, { note: 'Titanium inlet valve with a solenoid pilot' });
        P(fl, `Sampler ${sd}: bottle`, tube(18, 25, 200, 700), 'ti5', F, { note: 'Ti-6Al-4V bottle, 150 mL sample chamber ahead of the piston' });
        P(fl, `Sampler ${sd}: floating piston`, cyl(17.7, 20, 780), 'peek', F, { hide: true, note: 'PEEK floating piston with two O-rings' });
        P(fl, `Sampler ${sd}: accumulator cap`, turned([[900, 25], [940, 6], [950]]), 'ti5', F, { note: 'Accumulator end cap with the nitrogen charging valve' });
        P(fl, `Sampler ${sd}: feed line`, cyl(3.2, 10, 630), 'ti2', F, { note: 'Titanium feed line from the manifold' });
        for (const x0 of [740, 860]) {
          saddle(fl, `Sampler ${sd}: saddle FS${x0}`, 236, y, 273, 25, 16, x0, x0 + 15, { weld: `fl${y}${x0}` });
          strap(fl, `Sampler ${sd}: strap FS${x0}`, y, 273, 25, 16, x0 + 2, x0 + 13, { weld: `fl${y}${x0}` });
        }
      }
    }

    /* ================= eDNA filter sampler ================= */
    const ed = C('edna', 'RTK-970', 'eDNA filter sampler (12 filters)', 9, I(), {
      role: 'Filters seawater through twelve cartridges and preserves what they catch. The DNA that animals, plants and microbes shed into the water gives a census of the species around a reef or a vent without catching any of them.',
      how: 'A gear pump draws water through a rotary selector valve into one filter cartridge at a time. A flow meter counts the volume, usually 1-2 L per filter. The valve then floods the cartridge with preservative and moves to the next, so each filter records one place and time.',
      spec: [['Filters', '12 cartridges, 0.22 µm polyethersulfone membrane'], ['Volume', 'up to 3 L per filter, measured to ±2 %'], ['Flow', '0.1-0.5 L/min'], ['Preservative', 'RNA-stabilising salt solution, injected after each sample'], ['Valve', '13-port rotary selector (12 filters + flush), titanium and PEEK'], ['Mass', 'about 3.4 kg in air']],
      design: 'eDNA in seawater lasts hours to days, so a filter taken at a site samples the community within a few hundred metres. The selector valve flushes with filtered water between samples so one site does not contaminate the next.',
      eq: 'Comparable: MBARI Environmental Sample Processor, McLane Robotic Cartridge Sampling Instrument (names only).',
      test: 'Blank filters through a full run to check for carry-over; flow meter calibration against a gravimetric standard.'
    });
    {
      const F = fx([0, 0, 308]);
      P(ed, 'Valve gearmotor', turned([[970, 22], [1010]]), 'al6082', F, { note: 'Oil-filled stepper gearmotor turning the selector' });
      P(ed, 'Rotary selector valve', turned([[1010, 50], [1040]]), 'ti5', F, { note: '13-port rotary selector, PEEK rotor in a titanium body' });
      const bores = []; for (let k = 0; k < 12; k++) bores.push([48 * Math.cos(k * PI / 6), 48 * Math.sin(k * PI / 6)]);
      P(ed, 'Filter magazine', ext(circ(64), bores.map(q => circ(11.3, q[0], q[1])), 1040, 1160), 'acetal', F, { note: 'Acetal magazine holding twelve filter cartridges' });
      bores.forEach((q, k) => P(ed, `Filter cartridge ${k + 1}`, tube(9, 11, 120, 1040), 'pc', M(F, T(q[0], q[1], 0)), { hide: k > 0, note: '0.22 µm polyethersulfone membrane in a polycarbonate cartridge' }));
      P(ed, 'Sample pump', turned([[1160, 30], [1220]]), 'al6082', F, { note: 'Magnetically coupled gear pump with its motor, oil-filled' });
      P(ed, 'Flow meter', turned([[1220, 15], [1250]]), 'peek', F, { note: 'Oval-gear flow meter' });
      P(ed, 'Intake', pipe([[1025, 50, 300], [1025, 110, 300], [960, 110, 300]], 5, 20), 'peek', I(), { note: 'Intake tube opening forward, with a 1 mm screen' });
      saddle(ed, 'Valve saddle', 236, 0, 308, 50, 32, 1015, 1035);
      for (const x0 of [1065, 1125]) saddle(ed, `Magazine saddle FS${x0}`, 236, 0, 308, 64, 42, x0, x0 + 20);
      saddle(ed, 'Pump saddle', 236, 0, 308, 30, 20, 1180, 1200);
    }
  });
})(typeof self !== 'undefined' ? self : globalThis);
