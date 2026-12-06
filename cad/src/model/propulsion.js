/* Propulsion: two 1 kW ducted main thrusters and six 300 W rim-drive tunnel thrusters */
(function (root) {
  'use strict';
  const NS = root.RTK3, K = NS.K, MD = NS.MODEL;
  const { I, T, RX, RY, RZ, M, ext, rev, cyl, tube, box, turned, circ, rrect, bulgeOf, PI } = K;

  /* ducted thruster in a local frame: z along the water flow (aft), origin at the duct leading edge */
  function mainThruster(c, hand) {
    const { P, lump, oil } = MD;
    P(c, 'Duct (Kort 19A section)', rev([[139, 2], [133, 22], [131, 42], [131, 98], [134, 140], [137.5, 140], [148, 72], [153, 34], [152, 14], [147, 4, -bulgeOf(PI * 0.6)]]), 'gfpeek', I(), { note: 'Accelerating nozzle, length/diameter 0.53: adds about 30% thrust at bollard pull. Glass-filled PEEK, so it cannot corrode or spark against rock.' });
    const rd = z => (z < 22 ? 139 - 6 * (z - 2) / 20 : 133 - 2 * (z - 22) / 20);   // duct bore radius at axial z
    for (let k = 0; k < 3; k++) { const th = PI / 2 + k * 2 * PI / 3; P(c, `Stator strut ${k + 1}`, ext([[4, 52], [40, 52], [40, rd(40)], [22, rd(22)], [4, rd(4)]], [], -4, 4), 'ti5', K.frame([0, 0, 0], [-Math.sin(th), Math.cos(th), 0], [0, 0, 1]), { note: 'Titanium strut: holds the motor pod in the duct and straightens the inflow' }); }
    // motor pod shell (oil-filled, compensated)
    P(c, 'Motor pod', rev([[0, -160], [20, -158], [38, -146], [48, -126], [52, -100], [52, 40], [48, 46], [44, 46], [44, 40], [48, 34], [48, -100], [44, -122], [34, -140], [18, -152], [0, -154]]), 'al6082', I(), { note: 'Hard-anodised aluminium pod, 4 mm wall, oil filled; zinc anode ring at the nose' });
    P(c, 'Stator laminations', tube(30, 46, 110, -100), 'sisteel', I(), { note: '12-slot stator, 0.35 mm silicon-steel laminations' });
    P(c, 'Winding end turns, front', tube(31, 44, 12, -112), 'copper', I(), { hide: true, note: 'Concentrated windings, class H insulation; run in oil so they cool well' });
    P(c, 'Winding end turns, rear', tube(31, 44, 12, 10), 'copper', I(), { hide: true });
    P(c, 'Rotor magnets', tube(24.5, 28.5, 104, -97), 'ndfeb', I(), { note: '10-pole NdFeB (N42SH) surface magnets in a thin titanium sleeve' });
    P(c, 'Rotor core', tube(10.5, 24.5, 104, -97), 'sisteel', I(), { hide: true });
    P(c, 'Shaft', turned([[-140, 10], [46, 8], [118]]), 'ti5', I(), { note: 'Titanium Grade 5 shaft, 20 mm' });
    P(c, 'Front bearing', tube(10, 20, 10, -138), 'ceramic', I(), { hide: true, note: 'Hybrid ceramic ball bearing running in oil' });
    P(c, 'Rear bearing', tube(10, 20, 8, 23), 'ceramic', I(), { hide: true });
    P(c, 'Shaft seal', tube(10, 22, 8, 32), 'nbr', I(), { hide: true, note: 'Double lip seal: only sees the small compensator overpressure, not the full depth pressure' });
    P(c, 'Compensator bellows', tube(12, 16, 12, -152), 'nbr', I(), { hide: true, note: 'Elastomer bellows in the pod nose keeps the oil 0.02 MPa above sea pressure' });
    // propeller: 4 blades + hub + cone
    P(c, 'Propeller hub', turned([[46, 34], [104, 26], [114, 12], [120]], 8), 'nab', I(), { weld: 'prop', note: 'Nickel-aluminium bronze hub, keyed and nutted to the shaft' });
    const bl = [];
    for (let k = 0; k < 4; k++) bl.push(K.xfMesh(K.blade({ rHub: 31, rTip: 129.5, chord: s => 74 - 34 * s * s, pitch: 222 * hand, thick: 0.11, camber: 0.035, skew: 0.28 * hand, nr: 9, nc: 11, phase: k * PI / 2 }), T(0, 0, 74)));
    bl.forEach((b, k) => P(c, `Propeller blade ${k + 1}`, b, 'nab', I(), { weld: 'prop', hide: k > 0, note: 'Kaplan-type blade, P/D 0.85, skewed to cut pressure pulses; cast nickel-aluminium bronze' }));
    oil(c, 'Oil fill', 0.55, [0, 0, -60]);
    lump(c, 'Cable and gland', 0.4, 0.2, [0, 60, -100]);
  }

  /* rim-drive tunnel thruster, local frame: z along the flow axis, origin at mid-plane */
  function rimThruster(c, o = {}) {
    const { P, lump } = MD;
    P(c, 'Stator can, outer shell', tube(112, 115, 70, -35), 'ti2', I(), { note: 'Thin titanium can sealing the stator; the windings inside are potted in epoxy' });
    P(c, 'Stator can, bore sleeve', tube(84, 85.5, 70, -35), 'ti2', I(), { note: '1.5 mm sleeve between the stator and the flooded air gap' });
    const pr = 104, pa = o.conn === undefined ? null : [pr * Math.cos(o.conn), pr * Math.sin(o.conn)];
    P(c, 'Stator can, end ring A', pa ? ext(circ(112), [circ(85.5), circ(3.5, pa[0], pa[1])], -35, -32) : tube(85.5, 112, 3, -35), 'ti2', I(), { hide: true, note: pa ? 'End ring with the welded motor-lead feedthrough' : undefined });
    P(c, 'Stator can, end ring B', tube(85.5, 112, 3, 32), 'ti2', I(), { hide: true });
    P(c, 'Stator laminations', tube(92, 108, 44, -22), 'sisteel', I(), { note: '24-slot ring stator, silicon steel' });
    P(c, 'Winding end turns A', tube(92, 106, 8, -30), 'copper', I(), { hide: true, note: 'Copper windings, vacuum-potted in thermally conductive epoxy' });
    P(c, 'Winding end turns B', tube(92, 106, 8, 22), 'copper', I(), { hide: true });
    P(c, 'Rotor ring', tube(72, 76, 50, -25), 'ti5', I(), { weld: 'rotor', note: 'Rotating rim: carries the blades on its inside and the magnets on its outside' });
    P(c, 'Rotor back iron', tube(76, 79, 50, -25), 'sisteel', I(), { hide: true });
    P(c, 'Rotor magnets', tube(79, 82, 50, -25), 'ndfeb', I(), { note: '20-pole NdFeB magnets sealed in a 0.5 mm titanium sleeve; runs flooded' });
    const n = 5, bl = [];
    for (let k = 0; k < n; k++) bl.push(K.blade({ rHub: 14, rTip: 73.6, chord: s => 44 - 12 * s, pitch: 150, thick: 0.13, sym: true, skew: 0.15, nr: 7, nc: 9, phase: k * 2 * PI / n }));
    bl.forEach((b, k) => P(c, `Blade ${k + 1}`, b, 'gfpeek', I(), { weld: 'rotor', hide: k > 0, note: 'Symmetric-section blade so thrust is the same in both directions; glass-filled PEEK, bonded into the rim' }));
    P(c, 'Hub', turned([[-24, 12], [-20, 16], [20, 12], [24]], 8), 'gfpeek', I(), { weld: 'rotor', note: 'Hub rotates on water-lubricated PEEK bearings around a fixed titanium spindle' });
    P(c, 'Spindle', cyl(7, 70, -28), 'ti5', I(), { hide: true });
    for (let k = 0; k < 3; k++) P(c, `Spindle strut ${k + 1}`, ext(rrect(8, 77, 2, 0, 45.5), [], 28, 36), 'ti5', RZ(PI / 6 + k * 2 * PI / 3), { note: 'Fixed strut carrying the spindle' });
    if (pa) MD.pigtail(c, 'Motor lead', M(T(pa[0], pa[1], -35), RX(PI)), 3, 3.5, { len: o.cable || 40, note: '3-phase motor lead plus Hall and temperature pairs, 7 mm polyurethane cable to the junction box' });
    lump(c, 'Potting epoxy and windings beyond the modelled solids', 0.9, 0.55, [0, 100, 0]);
  }

  MD.builders.push(function propulsion(MD) {
    const L = MD.LAYOUT;
    const { C, P, member, at } = MD;
    const infoMain = {
      role: 'Drives the vehicle forward at up to 1.5 m/s and yaws it by differential thrust.',
      how: 'A brushless permanent-magnet motor in an oil-filled pod turns a 260 mm, four-blade propeller inside an accelerating duct. The oil is held slightly above sea pressure by a bellows, so the shaft seal only has to hold a tiny pressure difference.',
      spec: [['Power', '1 kW continuous at 48 V'], ['Thrust', 'about 250 N forward, 160 N reverse (bollard)'], ['Propeller', '260 mm, 4 blades, P/D 0.85, nickel-aluminium bronze'], ['Duct', 'Kort 19A section, 262 mm throat, glass-filled PEEK'], ['Motor', '12-slot / 10-pole PMSM, sensorless FOC, 2,000 rpm max'], ['Mass in air', 'about 14 kg each, with the duct and clamp band']],
      design: 'Thrust from actuator-disc momentum theory: T = (2ρA·P²·η²)^(1/3) gives about 260 N from 1 kW for a 0.26 m disc at an overall η = 0.4 (motor about 0.85, propeller and duct about 0.47), in line with the 250 N bollard figure above. The duct is worth it at low speed, which is where this vehicle spends its time.',
      eq: 'Comparable deep thrusters: Tecnadyne Model 1020/2040, Blue Robotics T500 (shallow), Teledyne SeaBotix (names only).',
      test: 'Bollard thrust in a tank; 72 h run at full power in oil at 70 MPa.'
    };
    for (const [s, sd] of [[-1, 'port'], [1, 'starboard']]) {
      const c = C(`mt${s < 0 ? 'P' : 'S'}`, s < 0 ? 'RTK-410' : 'RTK-411', `Main thruster ${sd}`, 4, MD.fx([4010, s * 470, 680]), infoMain);
      mainThruster(c, s);
      // outrigger arms to the aft frame and a clamp band on the duct (frame of the thruster: local x up, y port)
      P(c, 'Duct clamp band', tube(152, 157, 34, 52), 'ti5', I(), { note: 'Split titanium band round the duct' });
      const S6 = L.stations[5], lo6 = MD.loBLat ? MD.loBLat(S6) : L.loBL;
      const toLocal = p => K.ap(K.inv(c.m), p);
      const upA = [S6, s * lo6, L.loWL], upB = [S6, s * L.upBL, L.upWL], upU = K.nrm(K.sub(upB, upA));
      const along = z => K.add(upA, K.scl(upU, (z - L.loWL) / upU[2]));   // point on the station-6 upright at height z
      const arms = [[along(L.upWL - 60), [4079, s * 470, 680 + 157]], [along(600), [4079, s * 470, 680 - 157]]];
      arms.forEach(([a, b], k) => {
        const d = K.nrm(K.sub(b, a)), Lab = K.len(K.sub(b, a));
        const t0 = MD.clearT(a, d, 20, upA, upU, L.tube[0], 0.4, 1);                         // clear of the upright
        const t1 = MD.clearT(b, K.scl(d, -1), 20, [4010, s * 470, 680], [1, 0, 0], 157, 0.4, 1); // clear of the clamp band
        const A = toLocal(K.add(a, K.scl(d, t0))), B = toLocal(K.sub(b, K.scl(d, t1)));
        P(c, `Outrigger tube ${k ? 'lower' : 'upper'}`, tube(16, 20, K.len(K.sub(B, A))), 'ti2', K.between(A, B), { note: 'Titanium Grade 2 tube 40 x 4: saddle-welded to the station-6 upright and to a pad on the duct clamp band' });
      });
    }

    const infoRim = {
      role: 'Hovers, heaves, pitches and rolls the vehicle (vertical units) or sways and yaws it (lateral units) without any forward speed, which reef work and sampling need.',
      how: 'A rim-driven thruster: the motor is a ring around the tunnel. The stator is potted inside a thin titanium can; the rotor ring carries the magnets on its outside and the blades on its inside, so there is no shaft seal at all and the flow path is clear.',
      spec: [['Power', '300 W continuous at 48 V'], ['Thrust', 'about 70 N each way'], ['Rotor', '146 mm inner diameter, 5 symmetric blades'], ['Housing', 'outer diameter 230 mm, length 70 mm'], ['Motor', '24-slot / 20-pole ring PMSM, flooded gap'], ['Mass in air', 'about 8.6 kg each, plus 1.9 kg (vertical) or 3.7 kg (lateral) of HDPE tunnel']],
      design: 'Symmetric blades give equal thrust both ways, which matters for station keeping. With no shaft seal, nothing wears out at depth; the flooded gap is cooled by the sea.',
      eq: 'Comparable rim-drive thrusters: Copenhagen Subsea Vertex, TSL Technology rim drives (names only).',
      test: 'Thrust both ways in a tank; pressure cycling to 70 MPa with the can monitored for leaks by insulation resistance.'
    };
    const zMid = (L.WLfb + L.WLtop) / 2, hFoam = L.WLtop - L.WLfb;
    const vts = [['vtFP', 'RTK-420', 'forward port', 700, -1], ['vtFS', 'RTK-421', 'forward starboard', 700, 1], ['vtAP', 'RTK-422', 'aft port', 3420, -1], ['vtAS', 'RTK-423', 'aft starboard', 3420, 1]];
    for (const [id, pn, nm, x, s] of vts) {
      const c = C(id, pn, `Vertical thruster ${nm}`, 4, at(x, s * L.vtBL, zMid), infoRim);
      rimThruster(c, { conn: s < 0 ? PI / 2 : -PI / 2, cable: (zMid - 35 - L.WLfb) + 30 - 24 });
      P(c, 'Tunnel liner, upper', rev([[85, 35], [114, 35], [117, hFoam / 2 - 1], [94, hFoam / 2 - 1]]), 'hdpe', I(), { note: 'HDPE liner with a bell mouth; fills the foam bore above the thruster' });
      P(c, 'Tunnel liner, lower', rev([[85, -35], [97, -35], [97, -hFoam / 2 + 1], [92, -hFoam / 2 + 1], [85, -hFoam / 2 + 22]]), 'hdpe', I(), { note: 'HDPE liner below the thruster, bonded in on three spacer ribs; the motor lead runs down the gap between it and the foam bore' });
    }
    const lts = [['ltF', 'RTK-424', 'forward', L.ltFS || 425, 610, 0], ['ltA', 'RTK-425', 'aft', 3740, 360, PI]];
    for (const [id, pn, nm, x, z, cn] of lts) {
      const c = C(id, pn, `Lateral thruster ${nm}`, 4, MD.fy([x, 0, z]), infoRim);
      rimThruster(c, { conn: cn, cable: 50 });
      // tunnel tubes out to the fairing skin on both sides
      // tube ends stop just inside the skin at its narrowest point round the tube
      const half = Math.min(...[-1, 0, 1].flatMap(a => [-1, 0, 1].map(b => MD.fairHalfWidth(x + 92 * a, z + 92 * b)))) - 4;
      for (const s of [-1, 1]) {
        const z0 = s > 0 ? 35 : -half, z1 = s > 0 ? half : -35;
        P(c, `Tunnel tube ${s > 0 ? 'starboard' : 'port'}`, tube(84, 92, z1 - z0, z0), 'hdpe', I(), { note: 'HDPE tunnel tube 184 mm outside diameter, spigoted onto the thruster can; the fairing opening is trimmed round it' });
      }
    }
  });
  MD.mainThruster = mainThruster; MD.rimThruster = rimThruster;
})(typeof self !== 'undefined' ? self : globalThis);
