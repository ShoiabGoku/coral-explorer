/* Variable buoyancy engine: oil pumped from a one-atmosphere titanium sphere into a rubber bladder in the sea */
(function (root) {
  'use strict';
  const NS = root.RTK3, K = NS.K, MD = NS.MODEL;
  const { I, T, RX, RY, M, ext, rev, cyl, tube, box, turned, circ, rrect, bulgeOf, PI } = K;

  MD.builders.push(function vbs(MD) {
    const { C, P, pcb, pipe, slots } = MD;
    const O = [1575, 400, 550];   // sphere centre, starboard middle bay between the station 2 and 3 uprights
    const vb = C('vbs', 'RTK-150', 'Variable buoyancy engine (oil, 25 L)', 1, T(O[0], O[1], O[2]), {
      role: 'Trims the vehicle to exactly neutral at any depth, so it can hover, land softly and lift off again without running its thrusters, and makes up for the weight of the samples it collects.',
      how: 'An oil-hydraulic buoyancy engine. A pump inside a one-atmosphere titanium sphere pushes oil out to a rubber bladder in the sea. The bladder swells and displaces more water, so the vehicle gains buoyancy. Opening the return valve lets the sea squeeze the oil back into the sphere, and the vehicle gets heavier. Every litre moved changes the buoyancy by 1.035 kg.',
      spec: [['Stroke', '25 L of oil = 25.9 kg of lift range'], ['Drawn at', 'mid-stroke: 12.5 L in the sphere, 12.5 L in the bladder'], ['Pump', 'radial-piston pump, 0.35 L/min at 61.2 MPa, 600 W brushless motor'], ['Full stroke out at 6,000 m', 'about 72 min, about 0.7 kWh'], ['Full stroke back', 'about 10 min through the return valve, no power'], ['Sphere', 'the standard 6,000 m titanium sphere, ID 406 mm, 12.7 mm wall'], ['Bladder', 'HNBR, 25 L, in a perforated HDPE cage on the port side'], ['Sensing', 'magnetostrictive oil-level probe in the sphere, draw-wire sensor on the bladder, line pressure transducer'], ['Relief valve', '70 MPa']],
      design: 'Pushing oil out against the sea takes work W = p·V = 61.2 MPa x 25 L = 1.53 MJ (0.43 kWh) at 6,000 m before losses; at about 60% pump and motor efficiency a full stroke costs about 0.7 kWh, 2% of the battery. Letting oil back in costs nothing. Oil is used rather than gas because gas shrinks with depth and would need a 61 MPa compressor; oil compresses only about 2% at 61 MPa, which the level reading corrects for. The sphere hangs on two trunnion lugs between the station 2 and 3 uprights; the bladder sits on the port side, so the moving oil stays near the middle of the vehicle and a full stroke changes the trim by only a few degrees, which the mass-properties tab shows.',
      eq: 'The same principle drives Seaglider and Argo profiling floats; oil buoyancy engines are used on deep landers and long-range AUVs (names only).',
      test: 'Pump flow and efficiency against 70 MPa back pressure on the bench; 50 full strokes in a pressure tank; leak-down test of the closed return valve over 24 h.'
    });
    const Wd = K.inv(vb.m);   // place parts given in world coordinates

    /* ---- shell: the same forged sphere as the control sphere, with one high-pressure oil port ---- */
    MD.sphereShell(vb, [[0, -36, 11, 'J1 pump motor 48 V', 4], [0, 36, 8, 'J2 control and sensors', 8]], [[-38, 0, 5]]);
    const band = vb.parts.find(p => p.name === 'Clamp band');
    band.weld = 'vbsMount';
    P(vb, 'Oil port: high-pressure gland', turned([[-34, 8.5], [-20, 4.7], [0, 9], [16, 5], [22]]), 'ti5', M(T(-38, 0, -224), RX(PI)), { note: 'Titanium cone-and-thread gland for 1/4 in tube through the penetrator plate, rated 138 MPa; the inner nut pulls it onto an O-ring' });

    /* ---- inside the sphere ---- */
    const ii = { int: true };
    P(vb, 'Equipment deck', ext(circ(176), [circ(6.3), circ(6, 30, 75)], -88, -82), 'al6061', I(), { int: true, note: 'Aluminium deck on four standoffs from the penetrator plate: the bag sits on top, the machinery hangs below' });
    [[32, 32], [-32, 32], [-32, -32], [32, -32]].forEach(([x, y], k) => P(vb, `Deck standoff ${k + 1}`, cyl(4, 116, -204), 'ti5', T(x, y, 0), { int: true, hide: true }));
    // reservoir bag drawn fully open (the oil inside is at mid-stroke); it is a thin HNBR bag that collapses as oil leaves
    const Rb = 195, tb = 1.5, rin = 6.6, z0 = -82, z1 = 185;
    const ro0 = Math.sqrt(Rb * Rb - z0 * z0), ro1 = Math.sqrt(Rb * Rb - z1 * z1), Ri = Rb - tb;
    const ri0 = Math.sqrt(Ri * Ri - (z0 + tb) ** 2), ri1 = Math.sqrt(Ri * Ri - (z1 - tb) ** 2);
    const sweepA = (r0, za, r1, zb) => Math.atan2(zb, r1) - Math.atan2(za, r0);
    P(vb, 'Internal reservoir bag', rev([[rin, z0], [ro0, z0, bulgeOf(sweepA(ro0, z0, ro1, z1))], [ro1, z1], [rin, z1], [rin, z1 - tb], [ri1, z1 - tb, -bulgeOf(sweepA(ri0, z0 + tb, ri1, z1 - tb))], [ri0, z0 + tb], [rin, z0 + tb]]), 'nbr', I(), { int: true, note: 'Fabric-reinforced HNBR bag holding up to 25 L. The sphere is pumped down to 0.7 bar, so the bag always fills from the bottom and never draws air into the pump.' });
    const zo = 31, roT = Math.sqrt(Ri * Ri - zo * zo);
    P(vb, 'Oil in the sphere (mid-stroke, 12.5 L)', rev([[rin, z0 + tb], [ri0, z0 + tb, bulgeOf(sweepA(ri0, z0 + tb, roT, zo))], [roT, zo], [rin, zo]]), 'oil', I(), { int: true, note: 'Synthetic ester oil, degassed. 12.5 L here and 12.5 L in the bladder is the trim point; 0 to 25 L is the stroke.' });
    P(vb, 'Oil-level probe', cyl(6, 272, -82), 'ss', I(), { int: true, note: 'Magnetostrictive level probe: a current pulse down the waveguide meets the float magnet and returns a twist pulse; its timing gives the oil level to 0.1 mm (about 10 mL)' });
    P(vb, 'Level probe float', tube(6.6, 24, 12, zo), 'peek', I(), { int: true, hide: true, note: 'PEEK float with a ring magnet' });
    P(vb, 'Level probe electronics', cyl(14, 20, -108), 'ti5', I(), { int: true, hide: true });
    P(vb, 'Pump motor, brushless 600 W', cyl(25, 85), 'sisteel', M(T(-95, 75, -122), RY(PI / 2)), { int: true, note: 'Sensorless brushless DC motor, 48 V, 600 W at 6,000 rpm' });
    P(vb, 'Motor-pump coupling', cyl(14, 5), 'ss', M(T(-10, 75, -122), RY(PI / 2)), { int: true, hide: true });
    P(vb, 'Radial-piston pump', cyl(32, 75), 'ss', M(T(-5, 75, -122), RY(PI / 2)), { int: true, note: 'Five-piston radial pump, 0.06 cm³ per revolution, ceramic pistons in hardened bores; delivers 0.35 L/min against 61.2 MPa' });
    P(vb, 'Suction tube from the bag', cyl(5, 8, -90), 'ti5', T(30, 75, 0), { int: true, hide: true });
    P(vb, 'Valve manifold block', box(80, 50, 50, 20, -75, -130), 'ti5', I(), { int: true, note: 'Titanium block drilled for the pump outlet check valve, the return valve, the relief valve, the filter and the pressure transducer' });
    P(vb, 'Return valve, latching solenoid', cyl(14, 36), 'ss', M(T(60, -75, -130), RY(PI / 2)), { int: true, note: 'Poppet valve on a latching solenoid: opened by a 50 ms pulse, it lets sea pressure drive oil back; no power to hold it' });
    P(vb, 'Relief valve, 70 MPa', cyl(8, 30), 'ss', M(T(-20, -75, -130), RY(-PI / 2)), { int: true, hide: true, note: 'Protects the pump if the bladder is full or the line is blocked' });
    P(vb, 'Outlet check valve', cyl(7, 14, -105), 'ss', T(40, -75, 0), { int: true, hide: true });
    P(vb, 'Line pressure transducer', cyl(9, 30), 'ss', M(T(20, -100, -130), RX(PI / 2)), { int: true, hide: true, note: 'Strain-gauge transducer, 0-100 MPa: confirms the pump is delivering and reads depth as a cross-check' });
    P(vb, 'Suction filter, 10 µm', cyl(14, 40, -150), 'ss', T(-55, -45, 0), { int: true, hide: true });
    pcb(vb, 'Motor controller and buoyancy computer', 60, 90, M(T(105, 0, -125), RY(PI / 2)), { chips: [[0, 0, 20, 20, 2], [0, 30, 16, 12, 6]], note: 'Motor drive, valve driver, level and pressure interfaces; closes the depth or buoyancy loop the main computer asks for' });
    void ii;

    /* ---- trunnion mounts on the station 2 and 3 uprights ---- */
    const up = K.nrm([0, -200, 540]), blAt = z => 500 - 200 * (z - 260) / 540;
    for (const [fs, sgn, nm] of [[1300, 1, 'forward'], [1850, -1, 'aft']]) {
      const Fc = K.frame([fs, blAt(O[2]), O[2]], up, [1, 0, 0]);
      P(vb, `Trunnion clamp ${nm}`, ext(rrect(64, 64, 6), [circ(25.3)], -32, 32), 'ti5', M(Wd, Fc), { weld: 'vbsMount', note: 'Split titanium clamp on the upright; neoprene liner' });
      const xf = fs + sgn * 30, xb = O[0] - sgn * 229;   // from inside the clamp face to just inside the band
      P(vb, `Trunnion lug ${nm}`, box(Math.abs(xb - xf), 36, 32, (xf + xb) / 2, O[1], O[2]), 'ti5', Wd, { weld: 'vbsMount', note: 'Lug welded to the clamp band; carries the sphere in a short, stiff load path to the frame' });
    }

    /* ---- oil line from the sphere to the bladder on the port side ---- */
    const xl = O[0] - 38;
    P(vb, 'Oil line to the bladder', pipe([[xl, O[1], O[2] - 246], [xl, O[1], 290], [xl, 165, 290], [xl, 165, 480], [xl, -176, 480]], 3.2, 18), 'ti2', Wd, { note: 'Seamless titanium Grade 2 tube, 6.35 x 1.24 mm (drawn solid), 1.4 m; it sees almost no pressure difference because the bladder is at sea pressure' });

    /* ---- bladder and cage, port middle bay ---- */
    const cx = 1575, cy = -335, H0 = 455, H1 = 745, t = 8;
    const XB = K.frame([0, 0, 0], [1, 0, 0], [0, 1, 0]), XZ = K.frame([0, 0, 0], [0, -1, 0], [1, 0, 0]);
    const cage = 'Perforated HDPE plate 8 mm; the holes let sea water reach the bladder freely';
    P(vb, 'Bladder cage bottom', ext(rrect(450, 310, 10, cx, cy), slots(cx, cy, 400, 260, 6, 3, 44, 18), H0, H0 + t), 'hdpe', Wd, { note: cage });
    P(vb, 'Bladder cage top', ext(rrect(450, 310, 10, cx, cy), slots(cx, cy, 400, 260, 6, 3, 44, 18), H1 - t, H1), 'hdpe', Wd, { note: cage });
    for (const [b0, nm] of [[-188, 'inboard'], [-490, 'outboard']]) {
      const hole = nm === 'inboard' ? [circ(6.3, xl, 480)] : [];
      P(vb, `Bladder cage wall ${nm}`, ext(rrect(450, H1 - H0 - 2 * t, 0, cx, (H0 + H1) / 2), slots(cx, (H0 + H1) / 2 + 30, 400, 180, 6, 2, 44, 18).concat(hole), -b0 - t, -b0), 'hdpe', M(Wd, XZ), { note: cage });
    }
    for (const [x0, nm] of [[1350, 'forward'], [1800 - t, 'aft']]) P(vb, `Bladder cage end ${nm}`, ext(rrect(310 - 2 * t, H1 - H0 - 2 * t, 0, cy, (H0 + H1) / 2), slots(cy, (H0 + H1) / 2, 240, 200, 3, 3, 44, 18), x0, x0 + t), 'hdpe', M(Wd, XB), { note: cage });
    const bo = rrect(406, 266, 63, cx, cy), bi = rrect(400, 260, 60, cx, cy), hOil = 12.5e6 / K.areaPts(K.sampleLoop(bi, 64 / PI));
    P(vb, 'Bladder bottom', ext(bo, [], H0 + t, H0 + t + 3), 'nbr', Wd, { note: 'HNBR bladder, 3 mm, fabric reinforced; moulded flat so it stacks evenly as it fills' });
    P(vb, 'Bladder wall', ext(bo, [bi], H0 + t + 3, H0 + t + 6 + hOil), 'nbr', Wd, { note: 'Drawn at mid-stroke (12.5 L); it rises to about 250 mm tall when full' });
    P(vb, 'Oil in the bladder (mid-stroke, 12.5 L)', ext(bi, [], H0 + t + 3, H0 + t + 3 + hOil - 0.1), 'oil', Wd, { note: 'This oil displaces sea water: each litre out here adds 1.035 kg of buoyancy' });
    P(vb, 'Bladder top', ext(bi, [], H0 + t + 3 + hOil, H0 + t + 6 + hOil), 'nbr', Wd, { hide: true });
    P(vb, 'Bladder port union', turned([[0, 9], [4, 5.7], [12, 9], [16, 5], [25.9]]), 'ti5', M(Wd, K.frame([xl, -176, 480], [0, -1, 0], [1, 0, 0])), { note: 'Bulkhead union through the cage wall; the bladder\'s moulded spigot is clamped on it' });
    const hTop = H0 + t + 6 + hOil;
    P(vb, 'Bladder position sensor', box(50, 40, 30, 1700, cy, H1 - t - 15), 'ti5', Wd, { note: 'Draw-wire encoder on the bladder top: a second, independent measure of how much oil is outside' });
    P(vb, 'Draw wire', cyl(1, H1 - t - 30 - hTop, hTop), 'ss', T(1700 - O[0], cy - O[1], -O[2]), { hide: true });
    // the cage hangs from the upper port longeron on two clamps (clear of the foam saddle at FS 1575)
    for (const x of [1400, 1750]) {
      P(vb, `Cage longeron clamp FS${x}`, ext(rrect(60, 60, 6, -300, 800), [circ(25.3, -300, 800)], x - 20, x + 20), 'ti5', M(Wd, XB), { note: 'Split clamp on the upper port longeron' });
      P(vb, `Cage hanger FS${x}`, box(40, 12, 25, x, -300, 757.5), 'ti5', Wd, { note: 'Titanium hanger, bolted to the cage top through a wide HDPE pad' });
    }
  });
})(typeof self !== 'undefined' ? self : globalThis);
