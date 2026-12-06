/* Imaging: stereo mapping cameras on a shared tray, hyperspectral imager, laser line scanner, LED strobes,
   LED video lights, forward pilot camera with lamps */
(function (root) {
  'use strict';
  const NS = root.RTK3, K = NS.K, MD = NS.MODEL;
  const { I, T, RX, M, ext, rev, cyl, tube, box, circ, rrect, bulgeOf, PI } = K;

  MD.builders.push(function imaging(MD) {
    const { C, P, pcb, portHousing, slots, fz } = MD;
    const WIN = 140;                          // window face of the down-looking units, mm above the skid bottom
    const TRAY = [194, 200];                  // imaging tray under the forward rails
    const U = {                               // [FS, BL] of each unit in the middle bay
      camA: [1440, -80], camB: [1740, -80], hsi: [1590, -80], lp: [1380, 90], lc: [1735, 90], ledA: [1500, 90], ledB: [1620, 90]
    };
    const CAM = { ri: 40, t: 6, L: 140, rw: 26, tw: 14, ra: 19 };
    const LED = { ri: 28, t: 5, L: 80, rw: 22, tw: 12, ra: 17, sh: 7 };

    // lens, image sensor, processor and power boards of a camera; h = portHousing result
    function cameraCore(c, pre, m, h, o = {}) {
      const z0 = h.zc + 2, hole = [[21, 21, 2.3], [-21, 21, 2.3], [-21, -21, 2.3], [21, -21, 2.3]];
      P(c, pre + 'lens', rev([[0, z0], [15, z0], [15, z0 + 4], [20, z0 + 7], [20, z0 + 50], [0, z0 + 50]]), 'glass', m, { int: true, note: o.lens || 'Fixed-focus lens in an aluminium barrel, focus locked for water' });
      pcb(c, pre + 'image sensor board', 52, 52, M(m, T(0, 0, z0 + 53.6), RX(PI)), { holes: hole, chips: [[0, 0, 22, 18, 2]], note: o.sensor || 'Image sensor board' });
      pcb(c, pre + 'processor board', 52, 52, M(m, T(0, 0, z0 + 80)), { holes: hole, chips: [[0, 0, 20, 20, 2], [0, -19, 24, 8, 2]], sink: [30, 30, 8], note: 'Image processor: debayer, JPEG/H.265 encode, 1 TB flash store, precision time protocol clock' });
      pcb(c, pre + 'power and Ethernet board', 52, 52, M(m, T(0, 0, z0 + 105)), { holes: hole, chips: [[10, 10, 16, 16, 5], [-14, -12, 14, 10, 3]], note: '48 V input, gigabit Ethernet PHY, strobe trigger isolation' });
      for (const [x, y] of hole) P(c, pre + 'board standoff', cyl(2, 54.6, z0 + 52), 'al6061', M(m, T(x, y, 0)), { int: true, hide: true });
    }
    const collar = (c, pre, m, ro) => P(c, pre + 'clamp collar', tube(ro + 0.3, ro + 8, 14, TRAY[1] - WIN), 'ti5', m, { note: 'Split clamp collar bolted to the tray; sets the height and the pointing of the unit' });

    /* ================= stereo cameras and the imaging tray ================= */
    const st = C('stereo', 'RTK-710', 'Stereo mapping cameras', 7, I(), {
      role: 'Takes overlapping colour stills of the seabed from 2-5 m altitude for photomosaics and millimetre-scale 3-D models of reefs, vents and outcrops.',
      how: 'Two identical global-shutter cameras 300 mm apart look straight down. A strobe flash freezes motion; every point on the seabed is seen by both cameras and its distance follows from the shift between the two images, Z = f·B/d. Software stitches thousands of pairs into a georeferenced 3-D model using the navigation data.',
      spec: [['Sensor', '12.4 MP global shutter, 1.1 in (4,112 x 3,008 pixels of 3.45 µm)'], ['Lens', '12 mm f/2.8; about 45 x 34° in water through the flat port'], ['Baseline', '300 mm fore and aft'], ['Footprint at 3 m', 'about 2.5 x 1.8 m'], ['Depth resolution at 3 m', 'about 2 mm (Z²·Δd / (f·B) with quarter-pixel matching)'], ['Frame rate', 'up to 4 Hz with the strobes'], ['Synchronisation', 'hardware trigger plus precision time protocol, under 10 µs'], ['Housing', 'titanium Ø92 x 255 mm, sapphire port Ø52 x 14 mm']],
      design: 'A flat port narrows the field of view by the ratio of refractive indices (about 1.33) and adds distortion that grows toward the image corners; the cameras are calibrated in water with the ports in place, so the camera model absorbs it. The baseline is about a tenth of the working altitude, the usual balance between depth precision and image overlap. All the down-looking optics share one 6 mm titanium tray bolted under the forward rails, so their relative pointing is fixed by one machined part.',
      eq: 'Comparable: deep stereo camera systems from Voyis and SubC Imaging, and research stereo rigs on WHOI and NOC vehicles (names only).',
      test: 'In-water calibration on a checkerboard in a tank; each housing proof tested to 76.5 MPa; timing check that both shutters and the strobes fire within 10 µs.'
    });
    const tHoles = [];
    for (const [k, r] of [['camA', 46], ['camB', 46], ['hsi', 62.5], ['lp', 33], ['lc', 46], ['ledA', 33], ['ledB', 33]]) tHoles.push(circ(r + 0.5, U[k][0], U[k][1]));
    P(st, 'Imaging tray', ext(rrect(470, 400, 12, 1575, 0), tHoles.concat(slots(1575, 160, 300, 40, 5, 1, 40, 16), slots(1575, -170, 300, 30, 5, 1, 40, 12)), TRAY[0], TRAY[1]), 'ti2', I(), { note: 'Titanium Grade 2 plate 6 mm, bolted under both forward rails; carries every down-looking camera and light in the middle bay' });
    for (const [k, nm] of [['camA', 'Camera A (forward)'], ['camB', 'Camera B (aft)']]) {
      const m = fz([U[k][0], U[k][1], WIN]);
      const h = portHousing(st, nm + ': ', m, Object.assign({ conn: [[0, 0, 6, 'Ethernet, power and trigger', 8]] }, CAM));
      cameraCore(st, nm + ': ', m, h, { lens: '12 mm f/2.8 machine-vision lens, focus locked at 3 m in water', sensor: '12.4 MP global-shutter CMOS, 1.1 in, 3.45 µm pixels, 12-bit' });
      collar(st, nm + ': ', m, h.ro);
    }

    /* ================= hyperspectral imager ================= */
    const hs = C('hsi', 'RTK-720', 'Hyperspectral imager (push-broom)', 7, fz([U.hsi[0], U.hsi[1], WIN]), {
      role: 'Records the whole visible spectrum for every pixel, so corals, bacterial mats and minerals can be mapped by their colour signature, not only by their shape.',
      how: 'A push-broom imaging spectrometer. The fore lens images a thin strip of seabed onto a 25 µm slit; the light from the slit is collimated, spread into a spectrum by a prism-grating-prism disperser and focused on a 2-D sensor, one axis across the strip and the other along wavelength. The vehicle\'s forward motion sweeps the strip over the seabed to build an image cube.',
      spec: [['Range', '380-750 nm'], ['Spectral resolution', 'about 2.5 nm (binned to 5 nm in use)'], ['Spatial pixels', '1,000 across track'], ['Field of view', 'about 50° across track'], ['Line rate', 'up to 100 lines/s'], ['Sensor', 'cooled sCMOS 2,048 x 2,048, 6.5 µm'], ['Disperser', 'prism-grating-prism, straight through'], ['Housing', 'titanium Ø125 x 290 mm, sapphire port Ø64 x 16 mm']],
      design: 'Water absorbs red light strongly (about 0.3-0.6 per metre above 600 nm), so the imager works at 1-3 m altitude under the vehicle\'s own lights and each spectrum is corrected for the water path using the altitude from the Doppler log. Pigments and minerals give the signatures: chlorophyll a absorbs at 440 and 675 nm, iron oxides show broad bands at 500-600 nm. The prism-grating-prism keeps the optical axis straight, so the instrument fits a tube.',
      eq: 'Comparable: underwater hyperspectral imagers from Ecotone (UHI) (names only).',
      test: 'Wavelength calibration with mercury-argon lamp lines; radiometric calibration on a white reference panel in water.'
    });
    {
      const h = portHousing(hs, '', I(), { ri: 55, t: 7.5, L: 220, rw: 32, tw: 16, ra: 24, conn: [[0, 0, 6, 'Ethernet and power', 8]] });
      const z = h.zc + 2, lens = (nm, z0, z1, r, note) => P(hs, nm, rev([[0, z0], [r - 2, z0], [r, z0 + 3], [r, z1], [0, z1]]), 'glass', I(), { int: true, note });
      lens('Fore objective', z, z + 46, 26, 'Telecentric fore objective: images a strip of seabed onto the slit');
      P(hs, 'Entrance slit, 25 µm x 14 mm', cyl(22, 3, z + 49), 'ss', I(), { int: true, note: 'Laser-cut slit in a blackened steel foil: sets the spectral resolution and the along-track pixel' });
      lens('Collimator lens', z + 55, z + 89, 30, 'Makes the light from the slit parallel before it is dispersed');
      P(hs, 'Prism-grating-prism disperser', cyl(30, 24, z + 92), 'glass', I(), { int: true, note: 'Volume-phase holographic grating between two prisms: disperses 380-750 nm across the sensor and keeps the axis straight' });
      lens('Camera lens', z + 119, z + 153, 30, 'Focuses the spectrum onto the sensor');
      pcb(hs, 'sCMOS sensor board', 76, 76, M(T(0, 0, z + 157.6), RX(PI)), { chips: [[0, 0, 32, 32, 2]], note: 'Back-illuminated sCMOS, 2,048 x 2,048, cooled to 5 °C by a thermoelectric cooler' });
      pcb(hs, 'FPGA acquisition board', 76, 76, T(0, 0, z + 171), { chips: [[0, 0, 27, 27, 2], [0, -28, 30, 10, 2]], sink: [44, 44, 8] });
      pcb(hs, 'Power and Ethernet board', 76, 76, T(0, 0, z + 187), { chips: [[15, 15, 18, 18, 5], [-20, -15, 16, 12, 3]] });
      collar(hs, '', I(), h.ro);
    }

    /* ================= laser line scanner ================= */
    const ls = C('laser', 'RTK-730', 'Laser line scanner (green, triangulating)', 7, I(), {
      role: 'Measures the shape of the seabed to about a millimetre, even in turbid water where stereo images lose texture.',
      how: 'A green laser draws a thin line across the seabed under the projector. A camera 355 mm further aft sees that line shifted in its image by the height of the ground: triangulation. Each frame gives one cross-profile; at 200 frames per second and 0.3 m/s the profiles are 1.5 mm apart.',
      spec: [['Laser', '525 nm diode, 1 W, on a thermoelectric cooler'], ['Line', 'Powell lens, 75° fan'], ['Baseline', '355 mm'], ['Working range', '1-4 m'], ['Resolution at 2 m', 'about 1 mm across track, 1.5 mm along track at 0.3 m/s'], ['Camera', '2 MP global shutter, 200 frames/s, 525 nm band-pass filter'], ['Safety', 'class 4; interlocked off above 20 m depth']],
      design: 'Green is used because sea water is clearest between about 480 and 540 nm. A Powell lens spreads the beam into a line of nearly even brightness, which a cylindrical lens does not. Triangulation error grows with the square of range, so the scanner is flown at 1.5-3 m. The camera looks straight down and sees the line off-centre; its wide field keeps the line in view from 1 to 4 m.',
      eq: 'Comparable: 2G Robotics ULS series, Voyis Insight (names only).',
      test: 'Scanning a machined step target in a tank at known altitudes.'
    });
    {
      const m = fz([U.lp[0], U.lp[1], WIN]);
      const h = portHousing(ls, 'Projector: ', m, { ri: 28, t: 5, L: 125, rw: 16, tw: 10, ra: 11, sh: 7, conn: [[0, 0, 5, 'Power and sync', 4]] });
      P(ls, 'Projector: Powell lens', cyl(10, 8, h.zc + 2), 'glass', m, { int: true, note: 'Powell lens: a rounded roof prism that fans the beam into a 75° line of even brightness' });
      P(ls, 'Projector: collimator', cyl(10, 6, h.zc + 13), 'glass', m, { int: true, hide: true });
      P(ls, 'Projector: laser diode mount', rev([[0, h.zc + 22], [16, h.zc + 22], [16, h.zc + 52], [0, h.zc + 52]]), 'copper', m, { int: true, note: '1 W, 525 nm laser diode in a copper mount' });
      P(ls, 'Projector: thermoelectric cooler', cyl(16, 4, h.zc + 52), 'ceramic', m, { int: true, hide: true, note: 'Holds the diode at 25 °C so its wavelength and power stay steady' });
      P(ls, 'Projector: heat spreader', cyl(26, 12, h.zc + 56), 'al6061', m, { int: true, hide: true, note: 'Conducts heat to the titanium wall through a gap pad' });
      pcb(ls, 'Projector: laser driver', 36, 36, M(m, T(0, 0, h.zc + 73)), { chips: [[0, 0, 14, 14, 3]] });
      pcb(ls, 'Projector: sync and interlock board', 36, 36, M(m, T(0, 0, h.zc + 90)), { chips: [[0, 0, 12, 12, 2]] });
      collar(ls, 'Projector: ', m, h.ro);
      const mc = fz([U.lc[0], U.lc[1], WIN]);
      const hc = portHousing(ls, 'Camera: ', mc, Object.assign({ conn: [[0, 0, 6, 'Ethernet, power and sync', 8]] }, CAM));
      cameraCore(ls, 'Camera: ', mc, hc, { lens: '8 mm lens with a 525 nm interference filter', sensor: '2 MP global-shutter CMOS, 200 frames/s' });
      collar(ls, 'Camera: ', mc, hc.ro);
    }

    /* ================= LED strobes ================= */
    const sb = C('strobes', 'RTK-740', 'LED strobes', 7, I(), {
      role: 'Light the seabed for the stereo and hyperspectral cameras: short, very bright flashes that freeze motion.',
      how: 'Nineteen high-power white LEDs behind a lens array are driven at several times their continuous current for 0.5-4 ms, fed from a supercapacitor bank that recharges between flashes.',
      spec: [['Flash', 'about 150 J electrical, about 60,000 lm peak'], ['Duration', '0.5-4 ms'], ['Rate', 'up to 4 Hz'], ['Colour', '5,700 K, CRI 80'], ['Beam', '±50°'], ['Position', 'starboard, 410 mm off the camera axis, one ahead of and one behind the cameras'], ['Housing', 'titanium Ø136 x 115 mm, sapphire Ø68 x 18 mm']],
      design: 'Light scattered back by particles is the main enemy of deep images. Putting the lights well to the side of the camera axis keeps the brightly lit water out of the camera\'s line of sight. LEDs replace xenon flash tubes: no high voltage, no warm-up, and the same colour from flash to flash, which matters for colour-corrected mosaics.',
      eq: 'Comparable: LED strobes from DeepSea Power & Light and Sexton (names only).',
      test: 'Light output and timing on a photodiode bench; thermal soak at 4 °C; pressure test to 76.5 MPa.'
    });
    for (const [x, nm] of [[1450, 'Strobe forward'], [1700, 'Strobe aft']]) {
      const m = fz([x, 330, 120]);
      const h = portHousing(sb, nm + ': ', m, { ri: 60, t: 8, L: 60, rw: 34, tw: 18, ra: 28, sh: 10, pig: [0, 0, 4.5, 'power and trigger pigtail'] });
      P(sb, nm + ': TIR lens array', cyl(36, 10, h.zc + 1), 'pc', m, { int: true, note: 'Moulded total-internal-reflection lens array, one lens per LED' });
      P(sb, nm + ': LED board', cyl(44, 3, h.zc + 11), 'al6061', m, { int: true, note: 'Metal-core board with 19 white LEDs, 5,700 K' });
      P(sb, nm + ': heat spreader', cyl(50, 10, h.zc + 14), 'al6061', m, { int: true, hide: true });
      pcb(sb, nm + ': flash driver', 74, 74, M(m, T(0, 0, h.zc + 26)), { chips: [[0, 0, 24, 24, 3], [25, -25, 16, 16, 5]], note: 'Constant-current flash driver, 60 A pulses' });
      for (let k = 0; k < 6; k++) { const a = k * PI / 3; P(sb, `${nm}: supercapacitor ${k + 1}`, cyl(8, 20, h.zc + 34), 'supercap', M(m, T(30 * Math.cos(a), 30 * Math.sin(a), 0)), { int: true, hide: true, note: '50 F, 2.7 V supercapacitor' }); }
      P(sb, nm + ': clamp collar', tube(h.ro + 0.3, h.ro + 8, 16, 80), 'ti5', m, { weld: 'strobe' + x, note: 'Titanium collar welded to the arm' });
      P(sb, nm + ': arm', box(40, 58, 8, x, 229, 209), 'ti5', I(), { weld: 'strobe' + x, note: 'Titanium arm bolted to the outboard face of the starboard forward rail' });
    }

    /* ================= LED video lights ================= */
    const lt = C('leds', 'RTK-750', 'LED video lights', 7, I(), {
      role: 'Continuous light for live video and for the hyperspectral imager, which cannot use flashes.',
      how: 'Each light has seven high-power LEDs on a metal-core board, a total-internal-reflection lens that shapes a ±40° beam, and a driver that dims from 1 to 100%.',
      spec: [['Output', '6,000 lm each'], ['Power', '60 W each'], ['Colour', '5,000 K'], ['Beam', '±40°'], ['Housing', 'titanium Ø66 x 114 mm, sapphire Ø44 x 12 mm']],
      design: 'Dimmed lights hold the image brightness constant as altitude changes, which keeps the hyperspectral exposure in range.',
      eq: 'Comparable: DeepSea Power & Light SeaLite, Bowtech LED lights (names only).',
      test: 'Output and thermal test at 4 °C; pressure test to 76.5 MPa.'
    });
    function ledCore(c, pre, m, h) {
      P(c, pre + 'TIR optic', rev([[0, h.zc + 1], [10, h.zc + 1], [19, h.zc + 13], [0, h.zc + 13]]), 'pc', m, { int: true, note: 'Total-internal-reflection optic, ±40° beam' });
      P(c, pre + 'LED board', cyl(20, 2, h.zc + 13), 'al6061', m, { int: true, note: 'Metal-core board, 7 high-power white LEDs' });
      P(c, pre + 'heat spreader', cyl(26, 14, h.zc + 20), 'al6061', m, { int: true, hide: true });
      pcb(c, pre + 'driver', 36, 36, M(m, T(0, 0, h.zc + 41)), { chips: [[0, 0, 14, 14, 5]] });
    }
    for (const [k, nm] of [['ledA', 'Light forward'], ['ledB', 'Light aft']]) {
      const m = fz([U[k][0], U[k][1], WIN]);
      const h = portHousing(lt, nm + ': ', m, Object.assign({ pig: [0, 0, 3.5, 'power and dimming pigtail'] }, LED));
      ledCore(lt, nm + ': ', m, h);
      collar(lt, nm + ': ', m, h.ro);
    }

    /* ================= forward pilot camera and lamps (on the nose instrument plate) ================= */
    const fc = C('fcam', 'RTK-760', 'Forward pilot camera and lamps', 7, I(), {
      role: 'Gives the pilot and the onboard autonomy a forward view for approaching targets, sampling and avoiding obstacles; its two lamps light the work area of the arm.',
      how: 'A wide-angle, low-light colour camera looks through an opening in the nose cap. It streams reduced-rate video over the optical modem when close to a station and records full-rate HD.',
      spec: [['Sensor', '4 MP low-light CMOS, 1/1.8 in'], ['Lens', '3.5 mm, about 75° diagonal in water'], ['Lamps', '2 x 6,000 lm LED, under the instrument plate'], ['Housings', 'camera titanium Ø92 x 255 mm; lamps Ø66 x 114 mm']],
      design: 'The camera sits on the nose instrument plate on two saddles with straps; the lamps hang under the plate, below the edge of the nose cap, so their light does not hit the fairing and glare into the camera.',
      eq: 'Comparable: SubC Rayfin, DeepSea Power & Light HD cameras (names only).',
      test: 'Pressure test to 76.5 MPa; low-light sensitivity test in a dark tank.'
    });
    {
      const m = K.frame([180, -90, 352], [1, 0, 0], [0, 0, 1]);
      const h = portHousing(fc, 'Camera: ', m, Object.assign({ conn: [[0, 0, 6, 'Ethernet and power', 8]] }, CAM));
      cameraCore(fc, 'Camera: ', m, h, { lens: '3.5 mm wide-angle lens', sensor: '4 MP low-light CMOS' });
      const XB = K.frame([0, 0, 0], [1, 0, 0], [0, 1, 0]), r = h.ro + 0.3, ro = r + 4, yt = 352 - Math.sqrt(r * r - 900);
      const a0 = Math.atan2(yt - 352, 30), a0s = a0 - 0.12, a1s = PI - a0 + 0.12, sweepTop = a1s - a0s;  // strap ends dip into the saddles
      const pr = (rad, a, b) => [-90 + rad * Math.cos(a), 352 + rad * Math.sin(a)].concat(b === undefined ? [] : [b]);
      for (const x0 of [260, 320]) {
        P(fc, `Camera saddle FS${x0}`, ext([[-120, 298], [-60, 298], [-60, yt, -bulgeOf(PI + 2 * a0)], [-120, yt]], [], x0, x0 + 20), 'acetal', XB, { weld: 'fcamS' + x0, note: 'Acetal saddle bolted to the instrument plate' });
        P(fc, `Camera strap FS${x0}`, ext([pr(r, a0s), pr(ro, a0s, bulgeOf(sweepTop)), pr(ro, a1s), pr(r, a1s, -bulgeOf(sweepTop))], [], x0 + 3, x0 + 17), 'ti5', XB, { weld: 'fcamS' + x0, note: 'Titanium strap over the housing, screwed into the saddle' });
      }
      for (const s of [-1, 1]) {
        const nm = `Lamp ${s < 0 ? 'port' : 'starboard'}`, b = s * 72, ml = K.frame([255, b, 225], [1, 0, 0], [0, 0, 1]);
        const hl = portHousing(fc, nm + ': ', ml, Object.assign({ pig: [0, 0, 3.5, 'power pigtail'] }, LED));
        ledCore(fc, nm + ': ', ml, hl);
        const rr = hl.ro + 0.3, yb = 225 + Math.sqrt(rr * rr - 22 * 22), sweepB = 2 * Math.asin(22 / rr);
        for (const x0 of [290, 330]) P(fc, `${nm}: hanger FS${x0}`, ext([[b - 22, 292], [b - 22, yb, -bulgeOf(sweepB)], [b + 22, yb], [b + 22, 292]], [], x0, x0 + 20), 'acetal', XB, { note: 'Acetal hanger screwed under the instrument plate; a strap (not drawn) holds the lamp' });
      }
    }
  });
})(typeof self !== 'undefined' ? self : globalThis);
