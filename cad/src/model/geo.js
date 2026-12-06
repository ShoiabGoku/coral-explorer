/* Acoustic and geophysical sensors: sensor mounting rails, multibeam echosounder, synthetic aperture sonar,
   chirp sub-bottom profiler, sonar processing housing, magnetometers, gamma-ray spectrometer,
   transient electromagnetics and the self-potential streamer */
(function (root) {
  'use strict';
  const NS = root.RTK3, K = NS.K, MD = NS.MODEL;
  const { I, T, RX, RY, M, ext, rev, cyl, tube, box, circ, rrect, PI } = K;
  const deg = d => d * PI / 180;
  // XB: local x = BL, y = WL, z = FS  (section profiles, extruded along the vehicle)
  // XZ: local x = FS, y = WL, z = -BL (side profiles, extruded across the vehicle)
  const XB = (o = [0, 0, 0]) => K.frame(o, [1, 0, 0], [0, 1, 0]);
  const XZ = (o = [0, 0, 0]) => K.frame(o, [0, -1, 0], [1, 0, 0]);

  // closed round tube around a closed path lying in a horizontal plane (solid, or hollow when ri > 0)
  function loopTube(path, ro, ri = 0, sides = 16) {
    const n = path.length, p = [], idx = [], up = [0, 0, 1];
    const surf = (r, flip) => {
      const b0 = p.length / 3;
      for (let k = 0; k < n; k++) {
        const t = K.nrm(K.sub(path[(k + 1) % n], path[(k - 1 + n) % n])), h = K.nrm(K.cross(t, up));
        for (let j = 0; j < sides; j++) {
          const a = 2 * PI * j / sides, q = K.add(path[k], K.add(K.scl(h, r * Math.cos(a)), K.scl(up, r * Math.sin(a))));
          p.push(q[0], q[1], q[2]);
        }
      }
      for (let k = 0; k < n; k++) for (let j = 0; j < sides; j++) {
        const a = b0 + k * sides + j, b = b0 + ((k + 1) % n) * sides + j, c = b0 + ((k + 1) % n) * sides + (j + 1) % sides, d = b0 + k * sides + (j + 1) % sides;
        if (flip) idx.push(a, c, b, a, d, c); else idx.push(a, b, c, a, c, d);
      }
    };
    surf(ro, false);
    if (ri > 0) surf(ri, true);
    return K.orient(K.mesh(p, idx, 1));
  }
  // rounded rectangle in plan at height z, counter-clockwise seen from above
  function rrPath(x0, x1, hy, R, z, nArc = 12) {
    const pts = [];
    for (const [cx, cy, a0] of [[x1 - R, hy - R, 0], [x0 + R, hy - R, PI / 2], [x0 + R, -hy + R, PI], [x1 - R, -hy + R, 1.5 * PI]])
      for (let k = 0; k <= nArc; k++) { const a = a0 + (PI / 2) * k / nArc; pts.push([cx + R * Math.cos(a), cy + R * Math.sin(a), z]); }
    return pts;
  }
  MD.loopTube = loopTube; MD.rrPath = rrPath; MD.XB = XB; MD.XZ = XZ;

  MD.builders.push(function geo(MD) {
    const L = MD.LAYOUT, S = L.stations;
    const { C, P, pcb, lump, fhousing, bulkhead, pigtail, compCup } = MD;
    const int = { int: true };
    const sideName = s => (s < 0 ? 'port' : 'starboard');

    /* ================= sensor mounting rails ================= */
    const railB = 180, railW = 40, railH = 30, railTop = L.loWL - L.tube[0] - 5;   // BL 160-200, WL 200-230
    const rl = C('rails', 'RTK-170', 'Sensor mounting rails', 1, I(), {
      role: 'Give the downward-looking sensors a stiff, flat mounting plane under the frame, so they can be fitted, aligned and swapped without touching the welded frame.',
      how: 'Two pairs of rectangular titanium tubes hang under the lower cross members on welded saddles: a forward pair from station 1 to 3 and an aft pair from station 4 to 6. The gap between them leaves room for the drop weights and their releases.',
      spec: [['Section', `rectangular tube ${railW} x ${railH} x 3 mm, titanium Grade 2`], ['Positions', `BL ±${railB}, underside at WL ${railTop - railH}`], ['Forward pair', `FS ${S[0] - 30} to ${S[2] + 30}`], ['Aft pair', `FS ${S[3] - 30} to ${S[5] + 30}`], ['Hole pattern', 'M8 tapped inserts every 50 mm on the underside and the inner face']],
      design: 'A Mills-cross multibeam needs its two bars square to each other within 0.1°; bolting them to one stiff rail pair, not to separate frame tubes, keeps that alignment when the frame flexes in a lift.',
      test: 'Rails surveyed for straightness (0.5 mm over their length) after the saddles are welded; sensor offsets measured with a total station for the navigation lever arms.'
    });
    const segs = [[S[0] - 30, S[2] + 30, 'forward'], [S[3] - 30, S[5] + 30, 'aft']];
    for (const s of [-1, 1]) for (const [x0, x1, nm] of segs)
      P(rl, `Rail ${nm} ${sideName(s)}`, ext(rrect(railW, railH, 3, s * railB, railTop - railH / 2), [rrect(railW - 6, railH - 6, 1.5, s * railB, railTop - railH / 2)], x0, x1), 'ti2', XB(), { note: 'Rectangular titanium tube with tapped inserts for the sensor brackets' });
    for (const s of [-1, 1]) S.forEach((x, k) => {
      const r = L.tube[0] + 0.3, hw = 20, za = L.loWL - Math.sqrt(r * r - hw * hw), bg = -Math.tan(Math.asin(hw / r) / 2);
      P(rl, `Rail saddle ${s < 0 ? 'P' : 'S'}${k + 1}`, ext([[x - hw, railTop], [x + hw, railTop], [x + hw, za, bg], [x - hw, za]], [], -s * (railB - railW / 2), -s * (railB + railW / 2)), 'ti2', XZ(), { note: 'Saddle welded under the lower cross member; the rail bolts to it' });
    });

    /* ================= multibeam echosounder ================= */
    const mb = C('mbes', 'RTK-610', 'Multibeam echosounder, 200-400 kHz', 6, I(), {
      role: 'Maps the shape of the seabed in a 140° swath under the vehicle: reef walls, lava flows, chimneys and fault scarps, to a few centimetres.',
      how: 'The transmit bar, long in the direction of travel, sends a fan of sound that is narrow along track and wide across. The receive bar, long across the vehicle, listens through 256 staves; delaying and summing them forms 512 narrow beams. Each ping lights up a line of 512 small spots on the seabed; travel time and beam angle give the depth and position of each, and the echo strength maps the seabed texture.',
      spec: [['Frequency', '200-400 kHz chirp, 300 kHz nominal'], ['Beam width', '0.5° across x 0.65° along at 400 kHz'], ['Beams', '512, equidistant or equiangular'], ['Swath', '140°, about 5.5 x altitude'], ['Range resolution', '19 mm with a 40 kHz chirp'], ['Ping rate', 'up to 50 Hz'], ['Heads', 'receive 380 x 90 x 72 mm, transmit 290 x 90 x 72 mm, titanium, pressure-tolerant'], ['Depth rating', '6,000 m']],
      design: 'Beam width θ ≈ 0.88·λ/L: λ = 3.75 mm at 400 kHz, so a 380 mm receive bar gives 0.5° and a 290 mm transmit bar 0.65°. The heads are solid-potted with no air inside, so they need no pressure housing; the electronics sit in the sonar processing housing. Both bars bolt to the aft sensor rails, 128 mm above the skid bottoms. Sound speed at the face comes from the CTD and ray bending is corrected with the full profile.',
      eq: 'Comparable 6,000 m multibeams: Kongsberg EM 2040 (deep version), Teledyne Reson SeaBat T50 and 7125, Norbit WBMS (names only).',
      test: 'Beam patterns and source level in a calibration tank; a patch test at sea (roll, pitch, heading and time offsets) over a known slope.'
    });
    function sonarHead(c, pre, m, Lx, Wy, H, o) {
      const zb = 8 + o.arrT + o.backT;
      P(c, `${pre}: acoustic window`, box(Lx, Wy, 6, 0, 0, 3), 'pu', m, { note: 'Polyurethane window with the same acoustic impedance as sea water, so sound passes with little reflection' });
      P(c, `${pre}: housing walls`, ext(rrect(Lx, Wy, 4), [rrect(Lx - 8, Wy - 8, 0)], 6, H - 4), 'ti5', m, { note: 'Titanium channel, 4 mm, open at the face' });
      P(c, `${pre}: housing top`, ext(rrect(Lx, Wy, 4), [circ(4.5, o.pig[0], o.pig[1])], H - 4, H), 'ti5', m, { note: 'Top plate; bolts to the sensor rails' });
      P(c, `${pre}: matching layer`, box(Lx - 8, Wy - 8, 2, 0, 0, 7), 'epoxy', m, { hide: true, note: 'Quarter-wave matching layer between the ceramic and the window' });
      P(c, o.arrName, box(Lx - 12, Wy - 12, o.arrT, 0, 0, 8 + o.arrT / 2), 'pzc', m, { note: o.arrNote });
      P(c, `${pre}: backing`, box(Lx - 8, Wy - 8, o.backT, 0, 0, 8 + o.arrT + o.backT / 2), 'wepoxy', m, { hide: true, note: 'Tungsten-loaded epoxy absorbs the backward wave so the pings stay short' });
      o.boards.forEach(([nm, x, w, chips]) => pcb(c, `${pre}: ${nm}`, w, Wy - 20, M(m, T(x, 0, zb + 2)), { int: false, chips, note: 'Potted in polyurethane: no air anywhere in the head' }));
      const vol = (Lx - 8) * (Wy - 8) * (H - 4 - zb) * 1e-6 - o.boards.reduce((s, b) => s + b[2] * (Wy - 20) * 2e-6, 0);
      lump(c, `${pre}: polyurethane potting`, vol * 1.1, vol, K.ap(m, [0, 0, (zb + H) / 2]), 'Solid polyurethane fill between the boards');
      pigtail(c, `${pre}: cable`, M(m, T(o.pig[0], o.pig[1], H)), 4, 4.5, { len: 40 });
    }
    const rxM = M(T(2500, 0, railTop - railH - 72), K.RZ(PI / 2));
    sonarHead(mb, 'Receive head', rxM, 380, 90, 72, {
      arrT: 10, backT: 14, pig: [-150, 0], arrName: 'Receive array',
      arrNote: '256 staves of 1-3 piezocomposite at 1.44 mm pitch along the bar; each stave has its own preamplifier',
      boards: [['preamplifier board A', -90, 170, [[0, 0, 30, 20, 3], [-50, 0, 20, 20, 2], [50, 0, 20, 20, 2]]], ['preamplifier board B', 90, 170, [[0, 0, 30, 20, 3], [-50, 0, 20, 20, 2], [50, 0, 20, 20, 2]]]]
    });
    const txZ0 = railTop - railH - 8 - 72;
    sonarHead(mb, 'Transmit head', T(2705, 0, txZ0), 290, 90, 72, {
      arrT: 12, backT: 16, pig: [-60, 0], arrName: 'Transmit array',
      arrNote: '96 piezocomposite staves; driven in three sectors so the fan can be steered fore and aft to cancel pitch and yaw',
      boards: [['tuning and matching board', 30, 200, [[-60, 0, 30, 30, 16], [0, 0, 30, 30, 16], [60, 0, 30, 30, 16]]]]
    });
    for (const x of [2600, 2810]) P(mb, `Transmit head cross-bar FS${x}`, box(40, 2 * railB + railW, 8, x, 0, railTop - railH - 4), 'ti5', I(), { note: 'Flat bar across the two rails; the transmit head hangs from it' });

    /* ================= synthetic aperture sonar ================= */
    const W = MD.SAS;
    for (const s of [-1, 1]) {
      const sd = sideName(s);
      const c = C(s < 0 ? 'sasP' : 'sasS', s < 0 ? 'RTK-620' : 'RTK-621', `Synthetic aperture sonar array, ${sd}`, 6, I(), {
        role: 'Images the seabed out to 200 m on this side at 3 cm resolution, the same near and far: lava textures, cracks, chimneys, coral heads and debris over about 1.4 km² an hour.',
        how: 'A 1.2 m array on its own gives a picture that blurs with range. Synthetic aperture sonar records the echoes of many pings as the vehicle moves and adds them coherently, as if the array were as long as the track over which a point stays in the beam (tens of metres). Resolution along track becomes about half the element length and stops growing with range. The echo phase must be known to a fraction of the 16 mm wavelength, so the motion comes from the inertial system and from matching overlapping echoes between pings (displaced phase-centre navigation).',
        spec: [['Frequency', '60-120 kHz, 90 kHz centre'], ['Resolution', '3 x 3 cm, constant with range'], ['Range', '200 m per side at 1 m/s'], ['Receive array', '32 elements, 37 mm pitch, 1.18 m long'], ['Transmitter', 'one 200 mm element in the same module'], ['Look angle', 'face tilted 20° down, flush in the bilge'], ['Module', `titanium channel, ${W.x1 - W.x0 - 6} x 86 x 58 mm, potted`]],
        design: 'The vehicle may move at most half the array length per ping: at 200 m range a ping takes 0.27 s, so the speed limit is 0.59 m / 0.27 s = 2.2 m/s, well above the 1 m/s survey speed. The face is recessed 10 mm into the bilge behind a polyurethane window so nothing can snag it. Each module digitises its 32 channels inside, so only power and Ethernet leave it.',
        eq: 'Comparable: Kongsberg HISAS 1032 and Kraken AquaPix synthetic aperture sonars (names only).',
        test: 'Element sensitivity and beam pattern in a tank; along-track focusing checked over a target field of known reflectors at sea.'
      });
      const ph = deg(W.ph), n = [s * Math.cos(ph), Math.sin(ph)], t = [-s * Math.sin(ph), Math.cos(ph)];
      const Pc = [s * (L.hw - L.bilgeR) + (L.bilgeR - 10) * n[0], L.bilgeWL + (L.bilgeR - 10) * n[1]];
      const pt = (a, b) => [Pc[0] + a * t[0] - b * n[0], Pc[1] + a * t[1] - b * n[1]];
      const rect = (a0, a1, b0, b1) => [pt(a0, b0), pt(a1, b0), pt(a1, b1), pt(a0, b1)];
      const xa = W.x0 + 3, xb = W.x1 - 3, xi0 = xa + 5, xi1 = xb - 5;
      P(c, 'Acoustic window', ext(rect(-43, 43, 0, 5), [], xa, xb), 'pu', XB(), { note: 'Polyurethane window 5 mm, impedance-matched to sea water, flush with the fairing' });
      P(c, 'Array frame', ext([pt(-43, 5), pt(-40, 5), pt(-40, 50), pt(40, 50), pt(40, 5), pt(43, 5), pt(43, 53), pt(-43, 53)], [], xi0, xi1), 'ti5', XB(), { note: 'Titanium channel 86 x 48 x 3 mm: keeps the array straight to 1 mm, a sixteenth of a wavelength' });
      P(c, 'End plate forward', ext(rect(-43, 43, 5, 53), [], xa, xi0), 'ti5', XB());
      P(c, 'End plate aft', ext(rect(-43, 43, 5, 53), [circ(3.5, ...pt(0, 30))], xi1, xb), 'ti5', XB(), { note: 'Carries the cable feedthrough' });
      P(c, 'Matching layer', ext(rect(-40, 40, 5, 7), [], xi0, xi1), 'epoxy', XB(), { hide: true, note: 'Quarter-wave matching layer' });
      const nEl = 32, pitch = (xi1 - xi0) / nEl;
      for (let k = 0; k < nEl; k++) P(c, `Receive element ${k + 1}`, ext(rect(-39.5, 12, 7, 23), [], xi0 + k * pitch + 0.25, xi0 + (k + 1) * pitch - 0.25), 'pzc', XB(), { hide: k > 0, note: '1-3 piezocomposite element 36.5 x 51.5 x 16 mm: thickness resonance near 100 kHz; 0.5 mm kerfs between elements' });
      const xm = (xi0 + xi1) / 2;
      P(c, 'Transmitter element', ext(rect(12.5, 39.5, 7, 23), [], xm - 98, xm + 98), 'pzt', XB(), { note: 'PZT-4 bar 196 mm long: a wide vertical beam and a narrow horizontal one, covering the whole swath of the receive array' });
      P(c, 'Spacer forward', ext(rect(12.5, 39.5, 7, 23), [], xi0, xm - 102), 'acetal', XB(), { hide: true, note: 'Acetal spacer above the receive row; 4 mm gaps decouple the transmitter' });
      P(c, 'Spacer aft', ext(rect(12.5, 39.5, 7, 23), [], xm + 102, xi1), 'acetal', XB(), { hide: true });
      P(c, 'Backing', ext(rect(-40, 40, 23, 38), [], xi0, xi1), 'epoxy', XB(), { hide: true, note: 'Filled-epoxy backing block' });
      const n3 = [0, n[0], n[1]], p39 = pt(0, 39);
      [[1010, 1300], [1305, 1595], [1600, 1890], [1895, 2185]].forEach(([f0, f1], k) =>
        pcb(c, `Receiver board ${k + 1}`, f1 - f0, 76, K.frame([(f0 + f1) / 2, p39[0], p39[1]], K.scl(n3, -1), [1, 0, 0]), { int: false, chips: [[-90, 0, 40, 30, 3], [0, 0, 30, 30, 2], [90, 0, 40, 30, 3]], note: 'Eight channels of low-noise preamplifier, band-pass filter and 24-bit digitiser; potted' }));
      const vp = 80 * 12 * (xi1 - xi0) * 1e-6 - 4 * 290 * 76 * 1.6e-6;
      lump(c, 'Polyurethane potting', vp * 1.1, vp, [xm, ...pt(0, 44)], 'Polyurethane fill behind the backing');
      const p30 = pt(0, 30);
      pigtail(c, 'Array cable', K.frame([xb, p30[0], p30[1]], [1, 0, 0], [0, 0, 1]), 5, 3.5, { len: 40, note: 'Power and Ethernet to the sonar processing housing' });
      // brackets from the lower longeron to the back of the module
      for (const fs of [1100, 1400, 1700, 2100]) {
        const fwd = fs < S[1], lb = fwd ? MD.loBLat(fs) : L.loBL;
        const A = [s * (lb + 12), 290], B = [s * (lb + 30), 268];
        P(c, `Bracket FS${fs}`, ext([A, B, pt(-40, 53), pt(40, 53)], [], fs - 5, fs + 5), 'ti5', XB(), { weld: 'sasBkt', note: 'Titanium plate 10 mm welded to the clamp, bolted to the back of the module' });
        const dir = fwd ? K.nrm([S[1] - S[0], s * (L.loBL - L.loBL0), 0]) : [1, 0, 0];
        P(c, `Bracket clamp FS${fs}`, ext(rrect(60, 60, 6), [circ(L.tube[0] + 0.3)], -20, 20), 'ti5', K.frame([fs, s * lb, L.loWL], dir, [0, 0, 1]), { weld: 'sasBkt', note: 'Split clamp bored to the lower longeron, two M10 titanium bolts' });
      }
    }

    /* ================= chirp sub-bottom profiler ================= */
    const sb = C('sbp', 'RTK-630', 'Chirp sub-bottom profiler', 6, I(), {
      role: 'Sees inside the seabed: sediment layers, buried ash beds and lava, the top of the bedrock, gas pockets, tens of metres down.',
      how: 'A chirp sweeping from 3 to 12 kHz goes down into the seabed; every change in acoustic impedance reflects a little of it. Correlating each echo with the transmitted chirp compresses it into a short pulse, so layers 8 cm apart are separated even 50 m down. Low frequencies go deep; high ones resolve thin beds.',
      spec: [['Signal', 'linear FM chirp 3-12 kHz, 20 ms'], ['Vertical resolution', 'c/(2B) = 1,500 / 18,000 = 8 cm'], ['Penetration', '20-80 m in soft sediment, a few metres in fresh basalt'], ['Beam width', 'about 25° at 9 kHz'], ['Projector', '2 x 2 tonpilz array, 2 kW peak'], ['Receivers', '2 line arrays of 4 hydrophones'], ['Tray', 'GRP, 300 x 300 x 130 mm, solid-potted']],
      design: 'Each projector is a tonpilz ("sound mushroom"): a stack of PZT rings squeezed between a light aluminium head that radiates and a heavy steel tail, held in compression by a titanium stress bolt so the ceramic never goes into tension. The stack stiffness k = E·A/L = 81 GPa x 1,080 mm² / 48 mm = 1.8 x 10⁹ N/m and an effective mass of 0.48 kg resonate at f = (1/2π)·√(k/m) ≈ 9.8 kHz, the middle of the chirp.',
      eq: 'Comparable: EdgeTech DW-216 and 2205 AUV sub-bottom profilers (names only).',
      test: 'Transmit voltage response and beam pattern in a tank; field check over a cored sediment site.'
    });
    const sx0 = 3060, sx1 = 3360, sxc = (sx0 + sx1) / 2, sw = 150, sz0 = 120, szT = 250;
    P(sb, 'Acoustic window', box(sx1 - sx0, 2 * sw, 6, sxc, 0, sz0 + 3), 'pu', I(), { note: 'Polyurethane face 6 mm' });
    P(sb, 'Tray walls', ext(rrect(sx1 - sx0, 2 * sw, 6, sxc, 0), [rrect(sx1 - sx0 - 12, 2 * sw - 12, 0, sxc, 0)], sz0 + 6, szT - 8), 'grp', I(), { note: 'Glass-fibre tray, 6 mm walls' });
    P(sb, 'Tray lid', ext(rrect(sx1 - sx0, 2 * sw, 6, sxc, 0), [circ(3.5, sxc + 120, 0)], szT - 8, szT), 'grp', I(), { note: 'GRP lid, bonded and bolted' });
    let pj = 0;
    for (const [i, j] of [[-1, -1], [1, -1], [-1, 1], [1, 1]]) {
      const m = T(sxc + i * 72.5, j * 72.5, sz0 + 6), nm = `Projector ${++pj}`;
      P(sb, `${nm}: head`, rev([[0, 0], [65, 0], [65, 22], [4, 22], [4, 10], [0, 10]]), 'al6061', m, { note: 'Aluminium radiating head Ø130 mm: light and stiff, so it moves as a piston' });
      P(sb, `${nm}: ceramic stack`, tube(8, 20, 48, 22), 'pzt', m, { note: 'Eight PZT-4 rings Ø40/16 x 6 mm, wired in parallel with copper electrodes between them' });
      P(sb, `${nm}: tail mass`, tube(4.3, 30, 36, 70), 'steel', m, { hide: true, note: 'Steel tail mass: the heavier the tail, the more of the motion goes into the head' });
      P(sb, `${nm}: stress bolt`, cyl(4, 104, 10), 'ti5', m, { hide: true, note: 'Titanium bolt pre-loads the stack to 30 MPa so it never sees tension' });
      P(sb, `${nm}: nut`, tube(4.3, 7.5, 6, 106), 'ti5', m, { hide: true });
    }
    const vElem = 4 * (PI * 65 * 65 * 22 + PI * (400 - 64) * 48 + PI * (900 - 18.5) * 36 + PI * 16 * 104 + PI * (56.25 - 18.5) * 6) * 1e-6;
    const vTray = (sx1 - sx0 - 12) * (2 * sw - 12) * (szT - 8 - sz0 - 6) * 1e-6 - vElem;
    lump(sb, 'Polyurethane potting', vTray * 1.1, vTray, [sxc, 0, (sz0 + szT) / 2], 'Solid polyurethane around the projectors, with syntactic decoupling pads');
    pigtail(sb, 'Projector cable', T(sxc + 120, 0, szT), 8, 3.5, { len: 30 });
    for (const s of [-1, 1]) for (const x of [sx0 + 50, sx1 - 50]) P(sb, `Tray hanger ${s < 0 ? 'P' : 'S'} FS${x}`, box(40, railB - railW / 2 - sw, 50, x, s * (sw + (railB - railW / 2 - sw) / 2), railTop - 40 + 25), 'ti5', I(), { note: 'Bolted to the inner face of the rail and through the tray wall' });
    for (const s of [-1, 1]) {
      const m = M(XB(), T(s * railB, railTop - railH - 20, 0)), nm = `Receive line array ${sideName(s)}`;
      P(sb, `${nm}: boot`, rev([[0, sx0], [17.5, sx0], [17.5, sx1], [0, sx1], [0, sx1 - 4], [14, sx1 - 4], [14, sx0 + 4], [0, sx0 + 4]]), 'pu', m, { note: 'Moulded polyurethane tube, filled solid' });
      [3090, 3170, 3250, 3330].forEach((x, k) => P(sb, `${nm}: hydrophone ${k + 1}`, tube(6, 9, 20, x - 10), 'pzt', m, { hide: k > 0, note: 'Radially poled PZT tube hydrophone; four summed for directivity, spaced 80 mm (about half a wavelength at 9 kHz)' }));
      const v = PI * 14 * 14 * (sx1 - sx0 - 8) * 1e-6 - 4 * PI * (81 - 36) * 20e-6;
      lump(sb, `${nm}: potting`, v * 1.1, v, [sxc, s * railB, railTop - railH - 20]);
      for (const x of [3170, 3250]) P(sb, `${nm}: clamp FS${x}`, ext(rrect(44, 40, 3, s * railB, railTop - railH - 20), [circ(17.8, s * railB, railTop - railH - 20)], x - 10, x + 10), 'peek', XB(), { note: 'PEEK clamp bolted to the underside of the rail' });
    }

    /* ================= sonar processing housing ================= */
    const sh = C('sonarHsg', 'RTK-240', 'Sonar processing housing', 2, MD.fy([3420, -250, 450]), {
      role: 'Drives the multibeam, sub-bottom profiler and synthetic aperture sonar and turns their raw echoes into depths, profiles and images.',
      how: 'Transmitter power amplifiers, receivers and digitisers for the multibeam and the profiler, a beamformer FPGA, and a GPU module that focuses the synthetic aperture images as the vehicle moves. A precision clock synchronised over Ethernet (PTP) stamps every ping to a microsecond for the navigation.',
      spec: [['Bore', '160 mm'], ['Wall', '11 mm Ti-6Al-4V'], ['Length', '564 mm over the caps'], ['Connectors', '8 wet-mate bulkheads, 4 per cap'], ['Processing', 'FPGA beamformer + 8-core ARM + GPU module, 4 TB storage'], ['Power', 'about 120 W with all three sonars running']],
      design: 'Hoop stress at 61.2 MPa: p·r/t = 61.2 x 85.5 / 11 = 476 MPa (57% of yield). Flat caps 32 mm from plate bending. It lies across the vehicle so the connectors face the bilges, where the array cables run, and rests on cradles on the aft sensor rails.',
      test: 'Proof 76.5 MPa, 3 cycles; full-power soak at 4 °C to check that the GPU stays below 85 °C with heat conducted through the wall.'
    });
    const rh = 80;
    fhousing(sh, { ri: rh, t: 11, L: 500, tc: 32, cap0: 'Port cap', cap1: 'Starboard cap',
      c0: [[-36, 0, 8, 'SAS port array', 12], [36, 0, 8, 'Gamma and TEM link', 8], [0, -36, 8, 'Multibeam receive', 12], [0, 36, 8, 'Multibeam transmit', 8]],
      c1: [[-36, 0, 8, 'SAS starboard array', 12], [36, 0, 8, 'Sub-bottom profiler', 8], [0, -36, 11, 'Power 48 V', 4], [0, 36, 8, 'Ethernet to the sphere', 8]] });
    const shr = [[40, 40], [-40, 40], [-40, -40], [40, -40]];
    shr.forEach(([x, y], k) => P(sh, `Board standoff ${k + 1}`, cyl(3.5, 448, 26), 'ti5', T(x, y, 0), { int: true, hide: true }));
    const shh = shr.map(([x, y]) => [x, y, 3.5]);
    [['Power supply 48 V to 12/5/3.3 V', 40, [[0, 0, 40, 30, 14], [25, 25, 16, 16, 10]]], ['SAS transmitter power amplifier', 85, [[0, -20, 60, 30, 18], [0, 30, 40, 20, 8]]],
      ['Multibeam transmitter', 130, [[0, -15, 50, 30, 16], [0, 30, 30, 20, 4]]], ['Multibeam receiver and beamformer FPGA', 175, [[0, 0, 35, 35, 3], [25, 25, 16, 12, 2]]],
      ['Sub-bottom chirp transceiver', 220, [[0, -15, 40, 30, 14], [0, 30, 30, 20, 3]]], ['Timing (PTP clock) and network switch', 265, [[0, 0, 30, 30, 2], [-25, 25, 16, 16, 6]]],
      ['SAS image processor, GPU module', 310, [[0, 0, 45, 45, 3]]], ['SAS data storage, 4 TB', 370, [[0, 20, 80, 22, 3], [0, -20, 80, 22, 3]]], ['Housekeeping: leak, humidity, temperature', 415, [[0, 0, 20, 20, 2]]]]
      .forEach(([nm, z, chips]) => pcb(sh, nm, 100, 100, T(0, 0, z), { holes: shh, chips, sink: nm.includes('GPU') ? [70, 70, 30] : null }));
    const shM = M(K.inv(sh.m), XZ()), xc = 3420, zc = 450, Rc = rh + 11 + 0.3;
    for (const s of [-1, 1]) {
      P(sh, `Cradle ${sideName(s)}`, ext([[xc - 100, railTop], [xc + 100, railTop], [xc + 100, zc], [xc + Rc, zc, -1], [xc - Rc, zc], [xc - 100, zc]], [], -s * 165, -s * 195), 'ti5', shM, { note: 'Titanium cradle bolted to the top of the aft rail; neoprene liner' });
      P(sh, `Strap ${sideName(s)}`, ext([[xc + Rc, zc, 1], [xc - Rc, zc], [xc - Rc - 4, zc, -1], [xc + Rc + 4, zc]], [], -s * 165, -s * 195), 'ti5', shM, { note: 'Titanium strap over the top, bolted to the cradle shoulders' });
    }

    /* ================= magnetometers ================= */
    const mg = C('mag', 'RTK-640', 'Magnetometer boom: caesium and fluxgate sensors', 6, I(), {
      role: 'Maps the magnetic field of the seabed: the magnetic stripes of young lava, and the magnetic holes that hot vent fluid burns into it by destroying magnetite.',
      how: 'Caesium magnetometer: light from a caesium lamp, circularly polarised, pumps the atoms in a glass cell into one magnetic sub-level and the cell turns transparent. A radio-frequency field at the Larmor frequency (3.498 Hz per nT, about 140 kHz in a 40,000 nT field) scrambles them and the cell darkens; locking the RF to that dip measures the total field to a few picotesla. Fluxgate: three permalloy ring cores are driven into saturation 10,000 times a second; an outside field makes the saturation lopsided, and the second harmonic in each pick-up coil gives one field component with its sign.',
      spec: [['Scalar sensor', 'caesium optically pumped, 0.002 nT/√Hz, 10 Hz, 20,000-100,000 nT'], ['Vector sensor', 'three-axis fluxgate, ±100,000 nT, under 10 pT/√Hz at 1 Hz'], ['Boom', 'carbon-fibre tube Ø60 x 4 mm, 1.0 m'], ['Sensor position', '1.2 m ahead of the nearest thruster, 2.9 m from the steel weights'], ['Housing', 'titanium Ø88 x 332 mm, non-magnetic'], ['Compensation', 'vehicle field removed with a fitted model of its permanent, induced and eddy-current fields (Tolles-Lawson)']],
      design: 'A magnetic source falls off as 1/r³, so doubling the distance to the motors cuts their noise eightfold; hence the boom. Everything near the tip is non-magnetic: titanium, PEEK, glass, copper. The caesium optics are tilted 45° to the boom so no heading puts the field inside the sensor\'s dead zones (within about 10° of the optical axis, or of the plane normal to it).',
      eq: 'Comparable: Geometrics caesium magnetometers and Bartington three-axis fluxgates (names only).',
      test: 'Calibration in a magnetically quiet coil facility; at sea, a calibration pattern at depth (headings, pitches and rolls) to fit the vehicle field.'
    });
    const zbm = 770, bm = M(XB(), T(0, zbm, 0));
    P(mg, 'Boom tube', tube(26, 30, 515 + 474, -474), 'cfrp', bm, { note: 'Filament-wound carbon-fibre tube Ø60 x 4 mm; non-magnetic and stiff (first bending mode above 20 Hz)' });
    P(mg, 'Boom root clamp', ext(rrect(70, 70, 8, 0, zbm), [circ(30.3, 0, zbm)], 400, 522), 'ti5', XB(), { weld: 'boomMount', note: 'Titanium clamp, bonded and pinned to the boom' });
    P(mg, 'Cross-member clamp', ext(rrect(60, 60, 6, S[0], L.upWL), [circ(L.tube[0] + 0.3, S[0], L.upWL)], -60, 60), 'ti5', XZ(), { weld: 'boomMount', note: 'Split clamp on the upper cross member at station 1, welded to the root clamp' });
    P(mg, 'Boom end fitting', tube(30.3, 36, 80, -484), 'ti5', bm, { note: 'Titanium socket bonded over the boom and bolted to the sensor housing' });
    const mh = MD.fxF([-500, 0, zbm]);
    fhousing(mg, { ri: 38, t: 6, L: 300, tc: 16, m: mh, c0: [[0, 0, 6, 'Boom cable', 8]], cap0: 'Sensor housing aft cap', cap1: 'Sensor housing forward cap', tubeName: 'Sensor housing tube' });
    P(mg, 'Fluxgate sensor block', box(28, 28, 84, 0, 0, 80), 'peek', mh, { int: true, weld: 'flux', note: 'PEEK block holding three ring cores exactly at right angles' });
    [['Z', 50, I()], ['X', 75, RY(PI / 2)], ['Y', 105, RX(PI / 2)]].forEach(([ax, z, R]) => P(mg, `Fluxgate core ${ax}`, K.torus(9, 2), 'permalloy', M(mh, T(0, 0, z), R), { int: true, weld: 'flux', hide: true, note: 'Permalloy tape ring core with a toroidal drive winding and a pick-up coil around it' }));
    pcb(mg, 'Fluxgate electronics board', 50, 50, M(mh, T(0, 0, 133)), { chips: [[0, 0, 20, 20, 3], [15, 15, 10, 10, 6]] });
    pcb(mg, 'Larmor counter and lamp oscillator board', 50, 50, M(mh, T(0, 0, 156)), { chips: [[0, 0, 20, 20, 3], [-15, 15, 10, 10, 8]] });
    const mc = M(mh, T(0, 0, 215), RY(PI / 4));
    P(mg, 'Caesium optics tube', tube(13, 15, 54, -32), 'peek', mc, { int: true, note: 'Optical axis at 45° to the boom' });
    P(mg, 'Caesium lamp', cyl(6, 12, -30), 'glass', mc, { int: true, note: 'Electrodeless caesium discharge lamp, excited at about 100 MHz' });
    P(mg, 'Lamp exciter coil', tube(7, 8.5, 12, -30), 'copper', mc, { int: true, hide: true });
    P(mg, 'Collimating lens', cyl(9, 3, -16), 'glass', mc, { int: true, hide: true });
    P(mg, 'Circular polariser and 894 nm filter', cyl(9, 2, -12), 'quartz', mc, { int: true, hide: true, note: 'Passes only the caesium D1 line, circularly polarised' });
    P(mg, 'Caesium vapour cell', cyl(9, 16, -8), 'glasscell', mc, { int: true, note: 'Sealed glass cell with a drop of caesium and a buffer gas, heated to about 50 °C' });
    P(mg, 'RF coil', tube(10, 11.5, 14, -7), 'copper', mc, { int: true, hide: true, note: 'Applies the Larmor-frequency field to the cell' });
    P(mg, 'Silicon photodiode', cyl(6, 2, 12), 'si', mc, { int: true });
    P(mg, 'Photodiode preamplifier', cyl(9, 3, 16), 'fr4', mc, { int: true, hide: true });
    lump(mg, 'Boom cable', 0.3, 0.15, [0, 0, zbm]);

    /* ================= gamma-ray spectrometer ================= */
    const gm = C('gamma', 'RTK-650', 'Gamma-ray spectrometer (CeBr3)', 6, MD.fx([2420, -400, 115]), {
      role: 'Measures the natural radioactivity of the seabed: potassium, uranium and thorium, which mark altered rock, hydrothermal deposits (uranium taken up from sea water) and barite (radium).',
      how: 'A gamma ray absorbed in the cerium bromide crystal makes a flash of light whose brightness is proportional to its energy. The photomultiplier turns each flash into a pulse and a digital pulse processor sorts the pulses into a 4,096-channel spectrum. Peaks at known energies give each element.',
      spec: [['Detector', 'CeBr₃ crystal 76 x 76 mm on a 76 mm photomultiplier'], ['Energy resolution', '4% at 662 keV'], ['Range', '30 keV to 3 MeV'], ['Lines used', 'K-40 1,461 keV; U series via Bi-214 1,764 keV; Th series via Tl-208 2,614 keV'], ['Footprint', 'about 0.5 m around the detector when landed'], ['Housing', 'titanium Ø106 x 428 mm']],
      design: 'CeBr₃ resolves peaks about twice as sharply as sodium iodide and, unlike lanthanum bromide, has almost no radioactivity of its own, which matters for weak seabed signals. Water absorbs gamma rays strongly: half of the 1.46 MeV rays are lost in 12 cm (μ = 0.057 /cm). So the detector hangs low beside the port skid and counts mainly while the vehicle is landed. The crystal sits in a foam sleeve because it cracks under mechanical or thermal shock.',
      eq: 'Comparable seabed gamma sensors: the MEDUSA system and deep-sea probes built on NaI(Tl) or CeBr₃ detectors (names only).',
      test: 'Energy calibration on potassium, uranium and thorium pad standards; housing proof test to 76.5 MPa.'
    });
    fhousing(gm, { ri: 46, t: 7, L: 390, tc: 19, c1: [[0, 0, 6, 'Power and data', 8]], cap0: 'Forward cap', cap1: 'Aft cap' });
    P(gm, 'Shock sleeve', tube(41.8, 45.7, 84, 26), 'pu', I(), { int: true, note: 'Soft polyurethane foam sleeve' });
    P(gm, 'Detector can', rev([[0, 26], [41.5, 26], [41.5, 110], [39.5, 110], [39.5, 29], [0, 29]]), 'al6061', I(), { int: true, note: 'Hermetic aluminium can lined with PTFE reflector' });
    P(gm, 'CeBr3 crystal', cyl(38, 76, 30), 'cebr3', I(), { int: true, note: 'Cerium bromide scintillator 76 x 76 mm, 1.8 kg; about 68 photons per keV, 20 ns decay' });
    P(gm, 'Optical window', cyl(39, 4, 106), 'quartz', I(), { int: true, hide: true });
    P(gm, 'Optical coupling pad', cyl(37, 2, 110), 'pu', I(), { int: true, hide: true, note: 'Silicone optical pad between the window and the photomultiplier' });
    P(gm, 'Photomultiplier tube', rev([[0, 112], [37, 112], [37, 150], [26, 175], [26, 222], [0, 222], [0, 220], [24, 220], [24, 176], [35, 151], [35, 114], [0, 114]]), 'glass', I(), { int: true, note: '76 mm photomultiplier: bialkali photocathode, 10 dynodes, gain about 10⁵' });
    P(gm, 'Magnetic shield', tube(38.5, 39.2, 112, 112), 'mumetal', I(), { int: true, hide: true, note: 'Mu-metal shield: the earth\'s field would bend the electrons between dynodes' });
    P(gm, 'Voltage divider', cyl(28, 20, 226), 'epoxy', I(), { int: true, hide: true });
    P(gm, 'High-voltage supply', box(40, 30, 24, 0, 0, 260), 'epoxy', I(), { int: true, hide: true, note: 'Regulated 1,000 V supply with temperature gain correction' });
    pcb(gm, 'Digital pulse processor', 70, 100, M(T(0, -6, 330), RX(-PI / 2)), { chips: [[0, 20, 30, 30, 3], [0, -25, 24, 14, 2]] });
    const gW = M(K.inv(gm.m), XB());
    for (const [z, fs] of [[100, 2535], [310, 2745]]) {
      P(gm, `Band clamp FS${fs}`, tube(53.3, 61, 30, z), 'ti5', I(), { weld: 'gBkt', note: 'Two-piece titanium band clamp with a neoprene liner' });
      P(gm, `Hanger plate FS${fs}`, ext([[-478, 233], [-522, 233], [-425, 172], [-375, 172]], [], fs - 5, fs + 5), 'ti5', gW, { weld: 'gBkt', note: 'Titanium hanger plate 10 mm, welded to the band and the longeron clamp' });
      P(gm, `Longeron clamp FS${fs}`, ext(rrect(60, 60, 6, -L.loBL, L.loWL), [circ(L.tube[0] + 0.3, -L.loBL, L.loWL)], fs - 20, fs + 20), 'ti5', gW, { weld: 'gBkt', note: 'Split clamp on the port lower longeron' });
    }

    /* ================= transient electromagnetics ================= */
    const tm = C('tem', 'RTK-660', 'Transient electromagnetic system', 6, I(), {
      role: 'Finds buried conductors, above all massive sulphide ore, through sediment and rock that no camera or sonar can see.',
      how: 'Current in the loop builds a steady magnetic field in the seabed. When it is switched off in a few microseconds, the collapsing field induces eddy currents in anything conductive below. In sea water and basalt they die away within a millisecond; in massive sulphide, which conducts almost like a metal, they ring on for many milliseconds. The receiver coil records the decaying field, and the late part of the decay maps buried conductors.',
      spec: [['Transmitter loop', '2.0 x 1.2 m, 16 turns, 20 A, moment about 760 A·m²'], ['Waveform', 'bipolar square wave, 10 Hz, 50% duty'], ['Turn-off', 'about 25 µs through a 400 V clamp'], ['Receiver', 'ferrite-cored induction coil, vertical axis (dBz/dt)'], ['Time gates', '30 gates from 20 µs to 30 ms after turn-off'], ['Depth of investigation', 'about 10-30 m below the seabed for massive sulphide'], ['Power', 'about 150 W while transmitting']],
      design: 'The loop is a GRP tube carrying the winding, held on the skid struts 150 mm above the skid bottoms so it comes as close to the seabed as the skids allow. The steel ascent weights sit inside the loop and give their own slow decay, so the receiver sits 1 m ahead of them and a reference measurement in mid-water, far above the seabed, is subtracted. Clamps and the coil support are glass-fibre or glass-filled PEEK: no metal near the receiver.',
      eq: 'Comparable: AUV-mounted TEM systems used for seafloor massive sulphide exploration in Japan, and marine TEM sleds (names only).',
      test: 'Loop current waveform and turn-off time on the bench; response test over a buried aluminium plate in a harbour.'
    });
    const loop = rrPath(960, 2960, 600, 120, 150);
    P(tm, 'Transmitter loop former', loopTube(loop, 12, 8), 'grp', I(), { note: 'GRP tube Ø24 x 4 mm bent to a 2.0 x 1.2 m loop with 120 mm corners' });
    P(tm, 'Loop potting', loopTube(loop, 8, 4), 'pu', I(), { hide: true });
    P(tm, 'Transmitter winding', loopTube(loop, 4), 'copper', I(), { hide: true, note: '16 turns of 2.5 mm² copper, 99 m in all: 0.68 Ω' });
    for (const s of [-1, 1]) for (const x of [S[1], S[3]]) {
      const F = [x, s * L.skidBL, 90], Qs = [x, s * L.loBL, L.loWL], u = (150 - 90) / (L.loWL - 90), o = K.add(F, K.scl(K.sub(Qs, F), u));
      const nm = `Loop clamp ${s < 0 ? 'P' : 'S'} FS${x}`;
      P(tm, `${nm}: strut clamp`, ext(rrect(44, 44, 4), [circ(19.3)], -15, 15), 'gfpeek', K.frame(o, K.sub(Qs, F), [1, 0, 0]), { weld: 'temClamp', note: 'Glass-filled PEEK split clamp on the skid strut' });
      P(tm, `${nm}: arm`, ext(rrect(24, 16, 0, s * 575, 150), [], x - 10, x + 10), 'gfpeek', XB(), { weld: 'temClamp' });
      P(tm, `${nm}: loop saddle`, ext(rrect(28, 28, 4, s * 600, 150), [circ(12.3, s * 600, 150)], x - 12, x + 12), 'gfpeek', XB(), { weld: 'temClamp' });
    }
    for (const s of [-1, 1]) for (const x of [960, 2960]) P(tm, `Loop hanger ${s < 0 ? 'P' : 'S'} FS${x}`, ext(rrect(30, railTop - railH - 135, 3, x, (135 + railTop - railH) / 2), [circ(12.3, x, 150)], -s * 165, -s * 195), 'gfpeek', XZ(), { note: 'Glass-filled PEEK hanger bolted under the sensor rail' });
    const rc = T(1100, 0, 0);
    P(tm, 'Receiver coil housing', rev([[0, 135], [25, 135], [25, 205], [0, 205], [0, 201], [21, 201], [21, 139], [0, 139]]), 'pu', rc, { note: 'Moulded polyurethane can, filled solid: pressure-tolerant, with no metal' });
    P(tm, 'Receiver coil ferrite core', cyl(7, 56, 142), 'ferrite', rc, { note: 'MnZn ferrite rod: concentrates the field through the winding (apparent permeability about 30)' });
    P(tm, 'Receiver coil winding', tube(8, 17, 50, 145), 'copper', rc, { hide: true, note: '4,000 turns of 0.1 mm wire: effective area about 100 m²' });
    P(tm, 'Receiver coil shield', tube(18, 18.6, 54, 143), 'copper', rc, { hide: true, note: 'Slotted electrostatic shield: blocks electric pick-up without shorting the magnetic field' });
    const vc = PI * (21 * 21 * 62 - 49 * 56 - (289 - 64) * 50 - (18.6 * 18.6 - 324) * 54) * 1e-6;
    lump(tm, 'Receiver coil potting', vc * 1.1, vc, [1100, 0, 170]);
    P(tm, 'Receiver coil support bar', box(40, 2 * (railB - railW / 2), 20, 1100, 0, 215), 'grp', I(), { note: 'GRP bar between the forward rails' });
    P(tm, 'Receiver coil cable', cyl(3.5, 40), 'cable', MD.fy([1100, 25, 170]), { note: 'Twisted pair to the TEM electronics' });
    // oil-filled electronics box under the starboard forward rail
    const ex0 = 1000, ex1 = 1240, ey0 = railB - railW / 2 - 50, ey1 = ey0 + 160, ez0 = 120, ez1 = railTop - railH, ew = 5, eyc = (ey0 + ey1) / 2, ezc = (ez0 + ez1) / 2;
    P(tm, 'Electronics box bottom', box(ex1 - ex0, ey1 - ey0, ew, (ex0 + ex1) / 2, eyc, ez0 + ew / 2), 'al6082', I(), { note: 'Hard-anodised aluminium, oil filled' });
    P(tm, 'Electronics box lid', ext(rrect(ex1 - ex0, ey1 - ey0, 0, (ex0 + ex1) / 2, eyc), [circ(20, 1060, ey1 - 30)], ez1 - ew, ez1), 'al6082', I(), { note: 'Lid bolted to the rail' });
    P(tm, 'Electronics box forward wall', box(ew, ey1 - ey0, ez1 - ez0 - 2 * ew, ex0 + ew / 2, eyc, ezc), 'al6082', I());
    const tcn = [eyc - 40, eyc, eyc + 40];
    P(tm, 'Electronics box aft wall', ext(rrect(ey1 - ey0, ez1 - ez0 - 2 * ew, 0, eyc, ezc), tcn.map(y => circ(8, y, ezc - 4)), ex1 - ew, ex1), 'al6082', XB(), { note: 'Carries the three connectors' });
    for (const y of [ey0 + ew / 2, ey1 - ew / 2]) P(tm, `Electronics box side wall BL${Math.round(y)}`, box(ex1 - ex0 - 2 * ew, ew, ez1 - ez0 - 2 * ew, (ex0 + ex1) / 2, y, ezc), 'al6082', I());
    compCup(tm, 'Box compensator', 30, 50, 20, T(1060, ey1 - 30, ez1), { note: 'Rolling-diaphragm compensator for the oil fill' });
    [['Loop drive', 4], ['Receiver coil and SP streamer', 8], ['Power and data', 8]].forEach(([nm, pins], k) => bulkhead(tm, nm, M(T(ex1, tcn[k], ezc - 4), RY(PI / 2)), ew, 8, { pins }));
    P(tm, 'Capacitor bank', box(60, 60, 50, 1040, ey0 + 40, ez0 + ew + 30), 'chip', I(), { note: 'Film capacitors, 2 mF: supply the 20 A pulses without loading the battery bus' });
    const vb = (y, nm, chips) => pcb(tm, nm, 140, 56, K.frame([1150, y, ezc], [0, 1, 0], [1, 0, 0]), { int: false, chips });
    vb(ey0 + 15, 'Self-potential voltmeter board', [[0, 0, 20, 20, 3], [40, 0, 14, 14, 2]]);
    vb(eyc + 10, 'Transmitter H-bridge and turn-off clamp', [[-40, 0, 30, 30, 16], [0, 0, 30, 30, 16], [40, 0, 24, 30, 10]]);
    vb(ey1 - 25, 'Receiver preamplifier and 24-bit digitiser', [[0, 0, 24, 24, 3], [-40, 0, 16, 16, 2]]);
    const vo = (ex1 - ex0 - 2 * ew) * (ey1 - ey0 - 2 * ew) * (ez1 - ez0 - 2 * ew) * 1e-6 - 0.18 - 3 * 140 * 56 * 1.6e-6;
    lump(tm, 'Oil fill', vo * 0.97, vo, [(ex0 + ex1) / 2, eyc, ezc], 'Synthetic ester oil fill, pressure compensated');
    lump(tm, 'Loop and coil cables', 0.6, 0.3, [1500, 400, 200]);

    /* ================= self-potential streamer ================= */
    const sp = C('sp', 'RTK-680', 'Self-potential streamer and reel', 6, I(), {
      role: 'Detects sulphide bodies by the natural voltage they generate, even when they are buried under sediment.',
      how: 'A sulphide body that spans the boundary between oxygenated sea water above and reducing fluid below works as a natural battery (a geobattery): electrons flow up through the conductive ore and ions return through the water. Electrodes trailed just above the seabed measure the voltage this current makes in the water, which peaks over the deposit.',
      spec: [['Streamer', '20 m, Ø10 mm, polyurethane over a Kevlar strength member'], ['Electrodes', '5 Ag/AgCl, 5 m apart, porous-ceramic tips'], ['Measurement', 'potential differences to 1 µV, 24-bit, 10 Hz'], ['Anomalies sought', 'tens to hundreds of millivolts over sulphide'], ['Reel', '20 m capacity, oil-filled drum motor, 0.3 m/s']],
      design: 'Silver/silver-chloride electrodes are used because their own potential is stable to a fraction of a millivolt in sea water. The streamer is paid out only on low, slow survey lines (1-5 m altitude) and wound in before turning or climbing; a weak link parts at 500 N if it snags.',
      eq: 'Comparable: the AUV-towed self-potential arrays used on hydrothermal sulphide fields in the Okinawa Trough (names only).',
      test: 'Electrode pair noise and drift measured in a sea-water tank for 48 hours; 500 reel cycles on the bench.'
    });
    const rx = 3470, rz = railTop - railH;
    for (const s of [-1, 1]) {
      P(sp, `Reel side plate ${sideName(s)}`, ext(rrect(140, railTop - 95, 8, rx, (95 + railTop) / 2), [circ(20.3, rx, rz)], -s * (railB - railW / 2 - 8), -s * (railB - railW / 2)), 'ti5', XZ(), { note: 'Bolted to the inner face of the aft rail' });
      P(sp, `Axle stub ${sideName(s)}`, cyl(20, railB - railW / 2 - 2 - 40), 'ti5', MD.fy([rx, s < 0 ? -(railB - railW / 2 - 2) : 40, rz]));
    }
    const ra = MD.fy([rx, 0, rz]);
    P(sp, 'Drum motor', cyl(28, 80, -40), 'al6082', ra, { note: 'Oil-filled brushless gear motor inside the hub; the drum turns around it' });
    P(sp, 'Reel hub', tube(30, 55, 140, -70), 'acetal', ra);
    P(sp, 'Reel flange starboard', tube(30, 95, 8, 70), 'acetal', ra);
    P(sp, 'Reel flange port', tube(30, 95, 8, -78), 'acetal', ra);
    P(sp, 'Wound streamer', tube(55, 90, 140, -70), 'cable', ra, { note: '20 m of streamer with the five electrodes wound in' });
    const lm = M(XB(), T(0, rz - 95, 0));
    P(sp, 'Streamer lead', cyl(5, 95, rx), 'cable', lm);
    P(sp, 'Fairlead bar', box(20, 2 * (railB - railW / 2 - 8), 7, rx + 60, 0, rz - 100 - 3.5), 'peek', I(), { note: 'PEEK bar the streamer runs over' });
    P(sp, 'End electrode pod', rev([[0, rx + 95], [8, rx + 95], [8, rx + 130], [0, rx + 130]]), 'pu', lm, { weld: 'pod', note: 'Moulded polyurethane pod at the end of the streamer' });
    P(sp, 'Ag/AgCl electrode', cyl(3, 20, rx + 105), 'agcl', lm, { weld: 'pod', hide: true, note: 'Silver wire coated with silver chloride in a KCl gel' });
    P(sp, 'Porous ceramic tip', cyl(6, 10, rx + 130), 'ceramic', lm, { note: 'The gel meets sea water through the ceramic, so the electrode reads the water potential without being poisoned' });
  });
})(typeof self !== 'undefined' ? self : globalThis);
