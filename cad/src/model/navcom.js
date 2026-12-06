/* Navigation and communications: inertial navigation, Doppler log, USBL/acoustic modem, optical modem,
   surface mast, obstacle-avoidance sonar, hydrophone */
(function (root) {
  'use strict';
  const NS = root.RTK3, K = NS.K, MD = NS.MODEL;
  const { I, T, RX, RY, RZ, M, ext, rev, cyl, tube, box, turned, circ, rrect, bulgeOf, PI } = K;
  const Q = bulgeOf(PI / 2);   // quarter-circle bulge

  MD.builders.push(function navcom(MD) {
    const L = MD.LAYOUT;
    const { C, P, pcb, lump, oil, env, fhousing, flatCap, bulkhead, pigtail, member, clearT } = MD;
    const int = { int: true };

    /* ================= fibre-optic-gyro inertial navigation system ================= */
    const ins = C('ins', 'RTK-510', 'Inertial navigation system (fibre-optic gyros)', 5, MD.fz([2080, 420, 448]), {
      role: 'Knows where the vehicle is, which way it points and how it is moving, with no outside signal: GPS does not reach through water.',
      how: 'Three fibre-optic gyros measure rotation by the Sagnac effect: light sent both ways round a 1 km coil of fibre arrives with a phase difference proportional to the rotation rate. Three quartz pendulous accelerometers measure acceleration. A Kalman filter integrates both and is corrected by the Doppler log (speed over ground), the depth sensor and acoustic fixes from the ship.',
      spec: [['Gyros', '3 closed-loop FOG, bias stability < 0.01 °/h'], ['Accelerometers', '3 quartz pendulous, bias < 50 µg'], ['Heading', '0.01° x secant(latitude), north-seeking gyrocompass'], ['Roll and pitch', '0.01°'], ['Position drift', '0.1% of distance travelled with the Doppler log; about 0.6 nmi/h free-inertial'], ['Rate', '200 Hz output'], ['Housing', 'titanium Ø226 x 336 mm, 6,000 m, flat caps'], ['Power', '20 W at 24 V']],
      design: 'Mounted on the vehicle centreline frame near the centre of gravity so it feels the least lever-arm acceleration in pitch and roll. Flat end caps 38 mm thick: a simply supported plate at 1.5 x 61.2 MPa needs t = a·√(1.24·p/σy) = 100 x √(1.24 x 91.8 / 828) = 37 mm.',
      eq: 'Comparable units: Exail (iXblue) PHINS 6000, Sonardyne SPRINT-Nav, Kongsberg HAIN (names only).',
      test: 'Calibrated on a three-axis rate table; pressure-tested to 76.5 MPa; drift checked in a long harbour trial against RTK GNSS.'
    });
    fhousing(ins, { ri: 100, t: 13, L: 260, tc: 38, c0: [[-35, 0, 8, 'Power and Ethernet', 8], [35, 0, 6, 'Aiding sensors (DVL, depth, USBL)', 8]] });
    P(ins, 'Base plate', cyl(92, 8, 26), 'al6061', I(), { int: true, note: 'Aluminium base plate on the bottom cap' });
    for (let k = 0; k < 4; k++) P(ins, `Vibration isolator ${k + 1}`, cyl(8, 6, 34), 'neo', T(42.4 * Math.cos(PI / 4 + k * PI / 2), 42.4 * Math.sin(PI / 4 + k * PI / 2), 0), { int: true, hide: true, note: 'Elastomer isolator: filters thruster vibration above 80 Hz' });
    P(ins, 'IMU block', box(110, 110, 100, 0, 0, 90), 'al6061', I(), { int: true, note: 'Machined aluminium cube that holds the three gyros and accelerometers exactly square to each other' });
    P(ins, 'FOG coil Z', tube(30, 45, 14, 140), 'quartz', I(), { int: true, note: 'Gyro coil: about 1 km of polarisation-maintaining fibre wound quadrupole on a 90 mm former' });
    P(ins, 'FOG coil X', tube(30, 45, 14, 0), 'quartz', M(T(55, 0, 90), RY(PI / 2)), { int: true });
    P(ins, 'FOG coil Y', tube(30, 45, 14, 0), 'quartz', M(T(0, 55, 90), RX(-PI / 2)), { int: true });
    P(ins, 'Accelerometer X', cyl(14, 18), 'ti5', M(T(-55, 0, 90), RY(-PI / 2)), { int: true, note: 'Quartz pendulous servo accelerometer' });
    P(ins, 'Accelerometer Y', cyl(14, 18), 'ti5', M(T(0, -55, 90), RX(PI / 2)), { int: true });
    P(ins, 'Accelerometer Z', cyl(14, 18, 140), 'ti5', I(), { int: true });
    P(ins, 'Light source (SLD)', box(30, 20, 10, 0, -75, 39), 'al6061', I(), { int: true, hide: true, note: 'Superluminescent diode at 1550 nm shared by the three gyros' });
    P(ins, 'Integrated-optic chips and couplers', box(30, 20, 10, 0, 75, 39), 'al6061', I(), { int: true, hide: true, note: 'Lithium-niobate phase modulators and fibre couplers' });
    const rods = [[62, 62], [-62, 62], [-62, -62], [62, -62]];
    rods.forEach(([x, y], k) => P(ins, `Board standoff ${k + 1}`, cyl(4, 184, 34), 'ti5', T(x, y, 0), { int: true, hide: true }));
    const hl = rods.map(([x, y]) => [x, y, 4]);
    pcb(ins, 'FOG signal processing board', 140, 140, T(0, 0, 172), { holes: hl, chips: [[0, 0, 30, 30, 3], [-35, 30, 20, 14, 2], [35, -30, 24, 24, 10]] });
    pcb(ins, 'Navigation computer', 140, 140, T(0, 0, 194), { holes: hl, chips: [[0, 0, 35, 35, 4], [30, 35, 20, 14, 2]] });
    pcb(ins, 'Power supply board', 140, 140, T(0, 0, 216), { holes: hl, chips: [[-25, 0, 40, 30, 14], [30, 20, 25, 25, 10]] });

    /* ================= Doppler velocity log ================= */
    const dvl = C('dvl', 'RTK-520', 'Doppler velocity log, 300 kHz phased array', 5, MD.fz([1560, -350, 120]), {
      role: 'Measures the vehicle speed over the seabed (and through the water) in three axes, which keeps the inertial navigation from drifting.',
      how: 'Four narrow beams at 30° from vertical (forward, aft, port, starboard) ping the seabed; the Doppler shift of each echo, Δf = 2·f·v·sinθ / c, gives the velocity along that beam, and the four combine into three velocity components plus an error check. A phased array forms all four beams from one flat 1-3 piezocomposite disc by delaying rows and columns, so the head is flat and short.',
      spec: [['Frequency', '300 kHz'], ['Beams', '4 Janus beams at 30°, 2° wide'], ['Bottom-track range', '0.5 to 200 m altitude'], ['Velocity accuracy', '±0.3% ±2 mm/s'], ['Current profiling', 'up to 90 m in 4 m cells'], ['Housing', 'titanium, Ø210 x 252 mm, 6,000 m'], ['Power', '15 W average']],
      design: 'The flat head sits 120 mm above the skid bottoms, so it is protected on landing and its beams clear the skids (the starboard beam is still inboard of the runner 60 mm below the face).',
      eq: 'Comparable logs: Teledyne RDI Pathfinder and Workhorse Navigator, Nortek DVL500, Sonardyne Syrinx (names only).',
      test: 'Tank test of beam patterns; pressure test to 76.5 MPa; calibration run over a known seabed track.'
    });
    P(dvl, 'Acoustic window', cyl(85, 6, 0), 'pu', I(), { shell: true, note: 'Polyurethane window, matched to water so sound passes with little loss' });
    P(dvl, 'Matching layer', cyl(80, 3, 6), 'epoxy', I(), { shell: true, hide: true, note: 'Quarter-wave matching layer between the array and the window' });
    P(dvl, 'Phased-array transducer', cyl(80, 8, 9), 'pzc', I(), { shell: true, note: '1-3 piezocomposite disc diced into a grid of elements; rows and columns are phased to steer four beams' });
    P(dvl, 'Backing', cyl(80, 30, 17), 'wepoxy', I(), { shell: true, hide: true, note: 'Tungsten-loaded epoxy absorbs the backward wave so the pings stay short' });
    P(dvl, 'Transducer head', rev([[85, 0], [105, 0], [105, 80], [85, 80], [85, 102], [77, 102], [77, 80], [8, 80], [8, 47], [80, 47], [80, 6], [85, 6]]), 'ti5', I(), { shell: true, note: 'Titanium head: holds the array and is the bottom wall of the electronics chamber' });
    P(dvl, 'Array feedthrough', cyl(8, 39, 47), 'ti5', I(), { shell: true, hide: true, note: 'Glass-sealed multi-pin feedthrough from the potted array into the dry chamber' });
    P(dvl, 'Electronics housing', tube(85, 105, 140, 80), 'ti5', I(), { shell: true, note: 'Titanium tube Ø210 x 20 mm' });
    flatCap(dvl, 'Top cap', 85, 105, 32, 220, 1, [[0, 0, 8]], I());
    bulkhead(dvl, 'Power and data', T(0, 0, 252), 32, 8, { pins: 8, int: true });
    env(dvl, cyl(105, 252, 0));
    const drods = [[48, 48], [-48, 48], [-48, -48], [48, -48]];
    drods.forEach(([x, y], k) => P(dvl, `Board standoff ${k + 1}`, cyl(3, 87, 80), 'ti5', T(x, y, 0), { int: true, hide: true }));
    const dh = drods.map(([x, y]) => [x, y, 3]);
    pcb(dvl, 'Transmitter and receiver board', 110, 110, T(0, 0, 108), { holes: dh, chips: [[0, 0, 40, 30, 6], [-30, 30, 18, 18, 12], [30, 30, 18, 18, 12]] });
    pcb(dvl, 'Beamformer and Doppler DSP', 110, 110, T(0, 0, 136), { holes: dh, chips: [[0, 0, 30, 30, 3], [30, -30, 20, 14, 2]] });
    pcb(dvl, 'DVL power supply', 110, 110, T(0, 0, 164), { holes: dh, chips: [[-20, 0, 40, 30, 16], [30, 25, 20, 20, 10]] });

    /* ================= USBL transponder and acoustic modem ================= */
    const us = C('usbl', 'RTK-530', 'USBL transponder and acoustic modem', 5, MD.fz([3450, 0, 840]), {
      role: 'Lets the ship track the vehicle and talk to it through kilometres of water.',
      how: 'The ship\'s USBL head measures range (two-way travel time) and bearing (phase differences across its array) to this transponder\'s reply. The same transducer carries an acoustic modem: data are coded as phase-shifted or frequency-hopped tones in the 9-14 kHz band, with error correction to survive multipath echoes.',
      spec: [['Band', '9-14 kHz (12 kHz centre)'], ['Data rate', 'about 1 kb/s usable at 3 km; up to 9 kb/s short range'], ['Range', '6 km slant'], ['Tracking', 'USBL reply, 0.1% of slant range with a good ship head'], ['Source level', '185 dB re 1 µPa at 1 m'], ['Backup', 'own lithium battery: keeps replying as a locator for 10 days if main power fails']],
      design: 'Sits on top of the foam so its beam pattern sees the ship overhead with nothing in the way. Sound speed varies with depth, so ranges are corrected with the CTD sound-speed profile.',
      eq: 'Comparable: Sonardyne AvTrak 6, EvoLogics S2C, Teledyne Benthos ATM-900 series (names only).',
      test: 'Transducer impedance and transmit voltage response measured in a tank; range test at sea against the ship\'s USBL.'
    });
    fhousing(us, { ri: 45, t: 7, L: 360, tc: 19, c0: [[0, 0, 8, 'Power and data', 8]] });
    P(us, 'Transducer boot', rev([[46, 379], [52, 379], [52, 425, Q], [0, 477], [0, 471, -Q], [46, 425]]), 'pu', I(), { note: 'Moulded polyurethane boot, filled with castor oil, which passes sound like water' });
    P(us, 'Transducer mount', cyl(38, 21, 379), 'peek', I(), { hide: true, note: 'PEEK mount on a corprene isolator' });
    P(us, 'Ceramic ring stack', tube(26, 36, 50, 400), 'pzt', I(), { note: 'Stack of radially poled PZT-4 rings: near-omnidirectional in the horizontal, a broad beam up and down' });
    lump(us, 'Castor oil in the boot', 0.22, 0.23, [0, 0, 440], 'Castor oil fill under the boot');
    P(us, 'Mounting flange', tube(52, 92, 10, 340), 'hdpe', I(), { note: 'HDPE flange bolted to inserts in the foam top' });
    pcb(us, 'Modem transceiver board', 70, 280, M(T(0, -16, 175), RX(-PI / 2)), { chips: [[0, 60, 30, 30, 8], [0, -60, 30, 40, 12], [0, 0, 20, 20, 3]], note: 'Power amplifier, matching transformer and receive preamplifier' });
    pcb(us, 'Modem DSP and USBL board', 70, 280, M(T(0, 4, 175), RX(-PI / 2)), { chips: [[0, 40, 30, 30, 4], [0, -40, 24, 24, 3]] });
    lump(us, 'Backup lithium battery', 0.35, 0, [0, 0, 60]);

    /* ================= optical modem ================= */
    const om = C('omodem', 'RTK-540', 'Blue-light optical modem', 5, MD.fz([2600, 180, 840]), {
      role: 'Moves bulk data (images, sonar files) to a ship-lowered or seabed node in seconds instead of hours, once within a few tens of metres.',
      how: 'Blue light (470 nm) travels farthest in seawater. Eight LEDs are switched at megahertz rates to send; a photomultiplier tube behind a daylight filter receives. A wide glass dome gives a near-hemispherical field of view, so alignment is easy.',
      spec: [['Wavelength', '470 nm transmit and receive'], ['Data rate', '10 Mb/s at 50 m in clear water, about 1 Mb/s at 100 m'], ['Range', '10-20 m in turbid water'], ['Field of view', '±60° (dome)'], ['Receiver', 'photomultiplier tube with 470 nm band-pass filter'], ['Window', 'borosilicate glass dome, 9 mm']],
      design: 'Light is absorbed and scattered far more than sound, so the optical link only works up close; it complements the acoustic modem rather than replacing it.',
      eq: 'Comparable: Sonardyne BlueComm, Hydromea LUMA (names only).',
      test: 'Bit-error rate measured in a tank against range and turbidity; dome pressure-tested to 76.5 MPa.'
    });
    const oh = fhousing(om, { ri: 37, t: 6, L: 360, tc: 16, c0: [[0, 0, 6, 'Power and Ethernet', 8]], h1: [[0, 0, 22]], cap1: 'Window seat' });
    P(om, 'Glass dome window', rev([[34, 376], [43, 376, Q], [0, 419], [0, 410, -Q]]), 'glass', I(), { shell: true, note: 'Borosilicate hemisphere, 9 mm: glass is very strong in compression and transparent to blue light' });
    env(om, rev([[0, 376], [43, 376, Q], [0, 419]]));
    P(om, 'Photomultiplier tube', cyl(12.5, 60, 316), 'glass', I(), { int: true, note: '25 mm photomultiplier: single-photon sensitivity' });
    P(om, 'Band-pass filter and lens', cyl(15, 6, 377), 'quartz', I(), { int: true, hide: true });
    P(om, 'LED ring board', tube(18, 30, 1.6, 377), 'fr4', I(), { int: true });
    for (let k = 0; k < 8; k++) P(om, `Blue LED ${k + 1}`, box(5, 5, 3, 24 * Math.cos(k * PI / 4), 24 * Math.sin(k * PI / 4), 380.1), 'chip', I(), { int: true, hide: true });
    pcb(om, 'Optical modem board', 60, 230, M(T(0, -12, 180), RX(-PI / 2)), { chips: [[0, 50, 24, 24, 4], [0, -50, 30, 20, 9], [0, 0, 16, 16, 3]] });
    P(om, 'PMT high-voltage supply', box(30, 30, 40, 0, 14, 280), 'epoxy', I(), { int: true, hide: true });
    P(om, 'Mounting flange', tube(43, 80, 10, 340), 'hdpe', I(), { note: 'HDPE flange bolted to the foam top' });

    /* ================= surface mast ================= */
    const ms = C('mast', 'RTK-550', 'Surface mast: GNSS, Iridium, radio beacon, strobe', 5, I(), {
      role: 'Finds and reports the vehicle once it has surfaced, by day or night, in any sea state the ship can work in.',
      how: 'A combined GNSS and Iridium antenna sends the vehicle position by satellite every two minutes; a VHF radio beacon lets the ship home on it with a direction finder; an LED strobe flashes once a second. All are potted solid (no air inside), so they survive 6,000 m without a housing.',
      spec: [['GNSS', 'GPS, Galileo, BeiDou L1/L5'], ['Satellite link', 'Iridium SBD / Certus, position every 2 min'], ['Radio beacon', 'VHF 156-162 MHz, helical whip'], ['Strobe', 'LED, 1 Hz, visible about 5 nmi at night'], ['Height', 'antenna 300 mm above the foam top']],
      design: 'The foam top only floats about 25 mm clear of the water, so the antennas are raised on a 70 mm titanium post clamped to frame station 5.',
      eq: 'Comparable: MetOcean Novatech beacons and Xeos Iridium beacons (names only).',
      test: 'Potted antennas pressure-cycled to 76.5 MPa, then tested for GNSS fix time and Iridium link margin.'
    });
    P(ms, 'Base clamp', ext(rrect(70, 70, 6), [circ(L.tube[0] + 0.3)], -40, 40), 'ti5', MD.fy([3000, 0, L.upWL]), { weld: 'mast', note: 'Clamp block bored to the upper cross member at station 5' });
    P(ms, 'Mast post', tube(29, 35, 634, L.upWL + 35), 'ti2', T(3000, 0, 0), { weld: 'mast', note: 'Titanium tube 70 x 6 mm through the foam' });
    const top = L.upWL + 35 + 634;
    P(ms, 'Head plate', cyl(40, 6, top), 'ti5', T(3000, 0, 0), { weld: 'mast' });
    P(ms, 'GNSS and Iridium radome', rev([[0, top + 6], [55, top + 6], [55, top + 41], [45, top + 56], [0, top + 59]]), 'pu', T(3000, 0, 0), { note: 'Two ceramic patch antennas (GNSS and Iridium) potted solid in polyurethane' });
    P(ms, 'LED strobe', rev([[0, top + 59], [14, top + 59], [14, top + 79, Q], [0, top + 93]]), 'glass', T(3000, 0, 0), { note: 'Potted LED strobe under a glass dome' });
    P(ms, 'Beacon whip bracket', box(20, 35, 10, 0, 52.5, top - 35), 'ti5', T(3000, 0, 0), { weld: 'mast' });
    P(ms, 'VHF beacon whip', cyl(5, 350, top - 30), 'pu', T(3000, 65, 0), { note: 'Helical VHF whip, moulded polyurethane' });
    P(ms, 'Foam collar', tube(35, 70, 10, L.WLtop), 'hdpe', T(3000, 0, 0));
    lump(ms, 'Antenna cables in the post', 0.4, 0.2, [3000, 0, 1200]);

    /* ================= obstacle-avoidance sonar ================= */
    const fl = C('fls', 'RTK-560', 'Forward-looking obstacle sonar', 5, MD.fxF([110, 0, 600]), {
      role: 'Sees chimneys, cliffs and lava pillars ahead in total darkness, so the safety governor can climb or turn in time.',
      how: 'A multibeam imaging sonar: one wide transmit pulse insonifies a 120° x 20° sector; a line array of receive elements and a beamformer split the echoes into 256 beams, giving a fan image with range on one axis and bearing on the other several times a second.',
      spec: [['Frequency', '450 kHz'], ['Field of view', '120° horizontal x 20° vertical'], ['Beams', '256, 0.5° spacing'], ['Range', '100 m for obstacles'], ['Update rate', 'up to 15 Hz'], ['Housing', 'titanium, Ø120 x 148 mm, 6,000 m']],
      design: 'Mounted behind a cut-out in the nose cap, in front of the forward lateral tunnel. Kept short so that its cable clears the tunnel thruster; beamforming runs in the main computer.',
      eq: 'Comparable: Teledyne BlueView, Tritech Gemini, Kongsberg M3 (names only).',
      test: 'Beam pattern and range calibration in a tank; pressure test to 76.5 MPa.'
    });
    P(fl, 'Acoustic window', cyl(55, 8, -8), 'pu', I(), { shell: true });
    P(fl, 'Sonar head', rev([[55, 0], [55, -8], [50, -8], [50, -40], [6, -40], [6, -60], [40, -60], [40, -80], [48, -80], [48, -60], [60, -60], [60, 0]]), 'ti5', I(), { shell: true, note: 'Titanium head: arrays potted in front, electronics chamber behind' });
    P(fl, 'Receive line array', box(24, 90, 6, -8, 0, -11), 'pzc', I(), { shell: true, note: '128-element 1-3 piezocomposite line array' });
    P(fl, 'Transmit array', box(8, 90, 6, 14, 0, -11), 'pzt', I(), { shell: true, note: 'Line projector: fan-shaped transmit beam 120° x 20°' });
    P(fl, 'Array backing', box(42, 84, 26, -1, 0, -27), 'wepoxy', I(), { shell: true, hide: true });
    P(fl, 'Array feedthrough', cyl(6, 26, -66), 'ti5', I(), { shell: true, hide: true });
    P(fl, 'Housing tube', tube(48, 60, 70, -130), 'ti5', I(), { shell: true });
    const zb = flatCap(fl, 'Back cap', 48, 60, 18, -130, -1, [[-22, 0, 3.5]], I());
    pigtail(fl, 'Sonar cable', M(T(-22, 0, zb), RX(PI)), 18, 3.5, { len: 15 });
    env(fl, cyl(60, 148, -148));
    const frods = [[22, 22], [-22, 22], [22, -22], [-22, -22]];
    frods.forEach(([x, y], k) => P(fl, `Board standoff ${k + 1}`, cyl(2.5, 26, -130), 'ti5', T(x, y, 0), { int: true, hide: true }));
    pcb(fl, 'Receiver and digitiser board', 56, 56, T(0, 0, -104), { holes: frods.map(([x, y]) => [x, y, 2.5]), chips: [[0, 0, 24, 24, 4], [0, -18, 30, 8, 10]] });
    pcb(fl, 'Transmitter and interface board', 56, 56, T(0, 0, -124), { holes: frods.map(([x, y]) => [x, y, 2.5]), chips: [[0, 0, 20, 20, 3], [0, 16, 30, 10, 10]] });
    // two GRP stays from the head to the upper cross member at station 1, either side of the magnetometer boom
    for (const s of [-1, 1]) {
      const a = [190, s * 40, 640], b = [L.stations[0], s * 80, L.upWL], d = K.nrm(K.sub(b, a));
      const t0 = clearT(a, d, 10, [0, 0, 600], [1, 0, 0], 60, 0.4, 1, 200);
      const t1 = clearT(b, K.scl(d, -1), 10, [L.stations[0], 0, L.upWL], [0, 1, 0], L.tube[0], 0.4, 1, 200);
      const A = K.add(a, K.scl(d, t0)), B = K.sub(b, K.scl(d, t1)), inv = K.inv(fl.m);
      P(fl, `Mounting stay ${s < 0 ? 'port' : 'starboard'}`, tube(7, 10, K.len(K.sub(B, A))), 'grp', K.between(K.ap(inv, A), K.ap(inv, B)), { note: 'GRP tube 20 mm with bonded titanium end fittings; clamped to the head and to the upper cross member' });
    }

    /* ================= hydrophone and soundscape recorder ================= */
    const hy = C('hydro', 'RTK-570', 'Hydrophone and soundscape recorder', 6, MD.fx([250, 0, 150]), {
      role: 'Records the reef soundscape (snapping shrimp, fish choruses), the rumble of vents and eruptions, and the vehicle\'s own noise.',
      how: 'A hollow piezoceramic sphere changes its charge in proportion to sound pressure; a low-noise preamplifier and a 24-bit recorder sample it at up to 384 kHz.',
      spec: [['Element', 'PZT sphere Ø24 mm in a polyurethane boot'], ['Sensitivity', '-185 dB re 1 V/µPa'], ['Band', '2 Hz to 150 kHz'], ['Recorder', '24-bit, 384 kHz, 2 TB'], ['Self-noise', 'below sea-state-zero'], ['Housing', 'titanium Ø50 x 140 mm']],
      design: 'Reef health can be heard: a healthy reef is loud. The hydrophone sits under the nose, ahead of the porch and as far as possible from the thrusters, on a rubber-lined clamp. Recording is gated to the moments when the thrusters are quiet.',
      eq: 'Comparable: Ocean Instruments SoundTrap, HTI-96 hydrophones (names only).',
      test: 'Calibrated against a reference hydrophone in a tank.'
    });
    const c = -65;
    P(hy, 'Hydrophone boot', rev([[0, c - 17, 1], [0, c + 17], [0, c + 12, -1], [0, c - 12]]), 'pu', I(), { note: 'Polyurethane boot moulded over the sphere' });
    P(hy, 'Ceramic sphere', rev([[0, c - 12, 1], [0, c + 12], [0, c + 10.5, -1], [0, c - 10.5]]), 'pzt', I(), { note: 'Radially poled PZT sphere, 1.5 mm wall, air inside' });
    P(hy, 'Stalk', cyl(6, 38, -48), 'peek', I());
    fhousing(hy, { ri: 20, t: 5, L: 120, tc: 10, sp: 20, m: T(0, 0, 0), c1: [[0, 0, 5, 'Power and data', 4]], cap0: 'Front cap', cap1: 'Back cap' });
    pcb(hy, 'Preamplifier and recorder board', 30, 70, M(T(0, -6, 60), RX(-PI / 2)), { chips: [[0, 15, 14, 14, 3], [0, -20, 20, 14, 6]] });
    // under the nose, ahead of the porch: far from the thrusters. Clamp ring on the housing, post down to the porch deck
    P(hy, 'Clamp ring', tube(25.3, 31, 20, 95), 'ti5', I(), { weld: 'hydroMount', note: 'Split titanium clamp ring with a rubber liner, so vehicle vibration does not reach the hydrophone' });
    P(hy, 'Mounting post', cyl(8, 34, 86), 'ti5', M(K.inv(hy.m), T(355, 0, 0)), { weld: 'hydroMount', note: 'Titanium post screwed to the porch deck' });
  });
})(typeof self !== 'undefined' ? self : globalThis);
