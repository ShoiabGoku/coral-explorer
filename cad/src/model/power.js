/* Energy: pressure-tolerant lithium-ion battery modules, power distribution and motor controllers, cable harness */
(function (root) {
  'use strict';
  const NS = root.RTK3, K = NS.K, MD = NS.MODEL;
  const { I, T, RX, RY, RZ, M, ext, rev, cyl, tube, box, rbox, turned, circ, rrect, PI } = K;

  MD.builders.push(function power(MD) {
    const L = MD.LAYOUT;
    const { C, P, bx, pcb, at, lump, oil, hbox } = MD;

    /* ---------- battery modules ---------- */
    const cell = { x: 11.5, y: 220, z: 160, kg: 0.88 };
    const nBlk = 39, plateT = 8, gap = 10, wall = 5, lid = 6;
    const blk = nBlk * cell.x + 2 * plateT;                  // 464.5
    const inX = 2 * blk + gap + 2 * 5, inY = cell.y + 16, inZ = cell.z + 30;
    const exX = inX + 2 * wall, exY = inY + 2 * wall, exZ = inZ + wall + lid;
    for (const [s, sd] of [[-1, 'port'], [1, 'starboard']]) {
      const x0 = L.battFS || 2295, cx = x0 + exX / 2, cy = s * 135, z0 = 285;
      const b = C(`batt${s < 0 ? 'P' : 'S'}`, s < 0 ? 'RTK-310' : 'RTK-311', `Battery module ${sd}, 15 kWh`, 3, at(cx, cy, z0), {
        role: 'Stores the energy for a 25-hour dive: half of the 30 kWh pack.',
        how: 'Lithium-ion pouch cells sit directly in oil inside a thin aluminium box. A compensator keeps the oil at sea pressure, so the box carries no load and the cells feel only uniform hydrostatic pressure, which pouch cells (with no gas space) tolerate.',
        spec: [['Cells', `78 NMC pouch cells, 52 Ah, 3.65 V, 190 Wh, ${cell.x} x ${cell.y} x ${cell.z} mm, ${cell.kg} kg`], ['Configuration', '13 in series x 6 in parallel: 47.5 V nominal, 312 Ah'], ['Energy', '14.8 kWh per module, 29.6 kWh for the pair'], ['Box', `aluminium 6082-T6, hard anodised, ${exX.toFixed(0)} x ${exY} x ${exZ} mm`], ['Oil', 'synthetic ester, about 10 L'], ['BMS', 'cell-level voltage and temperature, balancing, contactor and fuse'], ['Specific energy', 'about 150 Wh/kg in air for the whole module']],
        design: 'Oil filling removes the need for a 6,000 m pressure housing, which would weigh more than the cells. Cells are clamped between plates at about 0.1 MPa so they do not swell over cycles. Each module can be isolated by its own contactor if a cell faults.',
        eq: 'Comparable pressure-tolerant packs: SubCtech, Kongsberg (HUGIN) and Southwest Electronic Energy deep battery modules (names only).',
        test: 'Pressure cycling to 70 MPa with cells charged and monitored; cell UN 38.3 transport testing; vibration and 15 g shock.'
      });
      // box: walls as a hollow extrusion (open top) + bottom + lid; local frame origin at the bottom centre
      P(b, 'Module box walls', ext(rrect(exX, exY, 6), [rrect(inX, inY, 0)], wall, exZ - lid), 'al6082', I(), { note: 'Hard-anodised aluminium, 5 mm; zinc anodes on the outside' });
      P(b, 'Module box bottom', box(exX, exY, wall, 0, 0, wall / 2), 'al6082');
      const cxC = 380, cyC = -s * 60, cxP = -380;   // compensator (inboard side) and power connector on the lid
      P(b, 'Module lid', ext(rrect(exX, exY, 6), [circ(30, cxC, cyC), circ(11, cxP, 0)], exZ - lid, exZ), 'al6082', I(), { note: 'Bolted lid with an O-ring, so the oil stays clean; carries the compensator and the power connector' });
      // two blocks of 39 cells, stacked along x
      for (let bk = 0; bk < 2; bk++) {
        const xb = -inX / 2 + 5 + bk * (blk + gap);
        P(b, `Block ${bk + 1} end plate A`, box(plateT, inY - 6, cell.z + 10, xb + plateT / 2, 0, wall + 5 + cell.z / 2), 'al6061', I(), { note: 'Compression plate: tie rods hold the cells at about 0.1 MPa' });
        P(b, `Block ${bk + 1} end plate B`, box(plateT, inY - 6, cell.z + 10, xb + blk - plateT / 2, 0, wall + 5 + cell.z / 2), 'al6061');
        for (let k = 0; k < nBlk; k++) {
          const xc = xb + plateT + (k + 0.5) * cell.x, n = bk * nBlk + k + 1;
          P(b, `Cell ${n}`, box(cell.x - 0.3, cell.y, cell.z, xc, 0, wall + 5 + cell.z / 2), 'cell', I(), { hide: n > 1, note: 'NMC pouch cell 52 Ah: laminated aluminium pouch, graphite anode, NMC cathode, no gas space' });
        }
        P(b, `Block ${bk + 1} bus bar`, box(blk - 2 * plateT, 20, 4, xb + blk / 2, cell.y / 2 - 20, wall + 5 + cell.z + 6), 'copper', I(), { hide: true, note: 'Nickel-plated copper bus bar welded to the cell tabs' });
      }
      pcb(b, 'Battery management board', 300, 120, T(0, 0, wall + 5 + cell.z + 10), { int: false, chips: [[0, 0, 30, 30, 2], [-110, 0, 40, 60, 12], [110, 0, 40, 60, 12]], note: 'BMS: cell voltages to ±2 mV, temperatures, balancing; potted for oil' });
      // compensator and connector stand on the lid, clear of the cells below
      MD.compCup(b, 'Oil compensator', 60, 100, 30, T(cxC, cyC, exZ), { note: 'Rolling-diaphragm compensator, 0.9 L stroke, spring loaded to 0.02 MPa above sea pressure so seawater can never leak in' });
      MD.bulkhead(b, 'Power connector', T(cxP, 0, exZ), lid, 11, { pins: 4 });
      const vInner = inX * inY * inZ * 1e-6, vCells = 78 * cell.x * cell.y * cell.z * 1e-6;
      oil(b, 'Oil fill', vInner - vCells - 3.5, [0, 0, exZ / 2]);
      lump(b, 'Cell mass beyond solid volume', 78 * cell.kg - vCells * 2.16, 0, [0, 0, wall + 5 + cell.z / 2]);
    }

    /* ---------- power distribution and motor controllers ---------- */
    const jb = C('jbox', 'RTK-320', 'Power distribution and motor-control junction box', 3, at(2100, -420, 525), {
      role: 'Splits the 48 V battery bus to the thrusters, the sphere and the instruments, and drives the eight thruster motors.',
      how: 'Oil-filled, pressure-compensated box: no pressure housing needed. Each thruster has a field-oriented-control motor driver; every output has an electronic fuse and current measurement. A ground-fault monitor watches for seawater leaking into any circuit.',
      spec: [['Bus', '48 V nominal (39-54 V)'], ['Motor drivers', '2 x 1.2 kW (main) + 6 x 400 W (tunnel), sensorless FOC'], ['Outputs', '16 switched, electronic fuses'], ['Ground-fault detection', 'insulation monitor, alarms below 1 MΩ'], ['Box', 'aluminium 6082, 300 x 200 x 250 mm, oil filled']],
      design: 'Putting power electronics in oil rather than in the sphere removes about 120 W of heat from the sphere and shortens the high-current cable runs.',
      test: 'Full-power soak in oil at 4 °C and 70 MPa; insulation test at 500 V DC.'
    });
    const jx = k => -105 + k * 70;
    P(jb, 'Box walls', ext(rrect(300, 200, 6), [rrect(290, 190, 0)], -120, 119), 'al6082', I(), { note: 'Hard-anodised aluminium, 5 mm walls' });
    P(jb, 'Box bottom', ext(rrect(300, 200, 6), [0, 1, 2, 3].map(k => circ(8, jx(k), 0)), -125, -120), 'al6082', I(), { note: 'Bottom plate with spot-faced connector bores' });
    P(jb, 'Box lid', ext(rrect(300, 200, 6), [circ(20, 0, 0)], 119, 125), 'al6082');
    for (let k = 0; k < 4; k++) pcb(jb, `Motor driver board ${k + 1}`, 170, 200, M(T(-110 + k * 34, 0, 0), RY(PI / 2), RZ(PI / 2)), { int: false, chips: [[0, -80, 30, 20, 4], [0, -40, 30, 20, 4], [0, 0, 30, 20, 4], [40, 50, 30, 30, 2], [-30, 80, 18, 30, 16]], note: 'Two FOC motor drivers per board: MOSFET bridges, current sensors, DC-link capacitors; potted' });
    pcb(jb, 'Power distribution board', 170, 200, M(T(28, 0, 0), RY(PI / 2), RZ(PI / 2)), { int: false, chips: [[40, -60, 24, 30, 18], [40, 0, 24, 30, 18], [40, 60, 24, 30, 18], [-40, 0, 40, 40, 4]], note: 'Electronic fuses, contactors and the insulation monitor' });
    MD.compCup(jb, 'Compensator', 40, 76, 20, T(0, 0, 125));
    for (let k = 0; k < 4; k++) MD.bulkhead(jb, `Connector ${k + 1}`, M(T(jx(k), 0, -125), RX(PI)), 5, 8);
    oil(jb, 'Oil fill', 290 * 190 * 244 * 1e-6 - 2.2, [0, 0, 0]);

    /* ---------- harness ---------- */
    const hn = C('harness', 'RTK-330', 'Cable harness and brackets', 3, I(), {
      role: 'Connects every powered item to the junction box and the sphere.',
      how: 'Polyurethane-jacketed cables with moulded wet-mate connectors, run along the frame in HDPE clips; oil-filled hoses for the few high-current runs.',
      spec: [['Main bus', '2 x 16 mm² from each battery to the junction box'], ['Thruster cables', '4 x 2.5 mm² + sensor pairs'], ['Data', 'Ethernet (Cat 5e pairs) and RS-422'], ['Total length', 'about 85 m']],
      design: 'Kept as lumped mass in this model, distributed along the frame.'
    });
    lump(hn, 'Harness, forward bay', 6, 3.3, [900, 0, 500]);
    lump(hn, 'Harness, centre bay', 8, 4.4, [2100, 0, 450]);
    lump(hn, 'Harness, aft bay', 6, 3.3, [3200, 0, 500]);
    lump(hn, 'Brackets, clips and fasteners', 10, 2.3, [2000, 0, 450]);
  });
})(typeof self !== 'undefined' ? self : globalThis);
