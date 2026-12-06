/* Mounts: how the pressure housings, the battery modules and the lateral thrusters are fixed to the space frame.
   Split clamps bolt round the frame tubes (nothing is welded to the frame after its proof test), cylindrical housings
   hang in two-piece titanium bands over neoprene liners, the control sphere is held by its clamp band on four struts. */
(function (root) {
  'use strict';
  const NS = root.RTK3, K = NS.K, MD = NS.MODEL;
  const { I, T, M, ext, cyl, tube, box, turned, circ, rrect, bulgeOf, PI } = K;

  // outline of two circles joined by their outer tangents (a CCW bulged loop); ra >= rb
  function hull2(a, ra, b, rb) {
    const ph = Math.atan2(b[1] - a[1], b[0] - a[0]), al = Math.acos((ra - rb) / Math.hypot(b[0] - a[0], b[1] - a[1]));
    const pt = (c, r, n) => [c[0] + r * Math.cos(n), c[1] + r * Math.sin(n)];
    const B1 = pt(b, rb, ph + al), A1 = pt(a, ra, ph + al), A2 = pt(a, ra, ph - al), B2 = pt(b, rb, ph - al);
    return [[B1[0], B1[1]], [A1[0], A1[1], bulgeOf(2 * PI - 2 * al)], [A2[0], A2[1]], [B2[0], B2[1], bulgeOf(2 * al)]];
  }

  MD.builders.push(function mounts(MD) {
    const L = MD.LAYOUT, S = L.stations, R = L.tube[0] + 0.3;   // clamp bore: 0.3 mm over the frame tube
    const { C, P } = MD;
    const XB = K.frame([0, 0, 0], [1, 0, 0], [0, 1, 0]);         // local (x, y, z) = (BL, WL, FS)
    const XZ = K.frame([0, 0, 0], [0, -1, 0], [1, 0, 0]);        // local (x, y, z) = (FS, WL, -BL)
    const mt = C('mounts', 'RTK-180', 'Housing mounts, bands and hold-downs', 1, I(), {
      role: 'Fixes every pressure housing, both battery modules and the lateral thrusters to the space frame, so each can be lifted out without cutting or welding.',
      how: 'Split titanium clamps bolt round the 50 mm frame tubes. Cylindrical housings hang in two-piece titanium bands over a 3 mm neoprene liner. The control sphere is carried by its equatorial clamp band on four short rigid struts. The battery modules are strapped down onto two lower cross members, and the lateral thrusters bolt through their stator cans to a yoke or a saddle.',
      spec: [['Bands', 'Ti-6Al-4V, 6-8 mm thick, 40 mm wide, two M12 ear bolts'], ['Liners', 'neoprene 3 mm, 60 Shore A'], ['Clamps', 'Ti-6Al-4V blocks bored 50.6 mm for the 50 mm tube, split, two M10 bolts each'], ['Sphere struts', 'Ti-6Al-4V tube 30 x 4, flanged to lugs on the clamp band'], ['Load cases', '3 g lift out of the water, 2 g landing, 1 g sideways in tow'], ['Fasteners', 'titanium Grade 5, anti-seize, lock-wired']],
      design: 'Clamps instead of welded brackets keep the frame welds few and inspected, and let the payload move. The liners let a housing breathe: under 61 MPa the laser-spectroscopy housing shrinks about 0.8 mm in diameter (hoop strain (σθ - ν·σx)/E = 0.33%), which would loosen a hard clamp or dent the wall at its edge. Everything that touches the titanium frame is titanium, acetal or rubber, so there is no galvanic couple to corrode.',
      eq: 'The same practice, bands with liners and clamp-on brackets, is standard on work-class ROV and deep AUV frames.',
      test: 'Proof load each mount to 2 x the 3 g lift case before fitting; torque-stripe every bolt; re-torque the bands after the first pressure cycle, when the liners take their set.'
    });

    /* two-piece band round a housing whose axis runs along FS at (BL cy, WL cz): liner, upper and lower halves with
       side ears, two M12 ear bolts. ro: housing outer radius, t: band thickness, x: band centre FS, w: band width */
    function band(pre, cy, cz, ro, t, x, w, o) {
      const rl = ro + 3, rb = rl + t, ear = rb + 28, eh = o.eh || 16, g = 1, z0 = x - w / 2, z1 = x + w / 2, wd = o.weld;
      P(mt, pre + ' liner', tube(ro, rl, w, z0), 'neo', MD.fx([0, cy, cz]), { weld: wd, note: 'Neoprene liner 3 mm: spreads the clamp load, stops fretting and lets the housing shrink under pressure without losing its grip' });
      const xi = Math.sqrt(rl * rl - g * g), xe = Math.sqrt(rb * rb - (g + eh) * (g + eh));
      const bo = bulgeOf(PI - 2 * Math.asin((g + eh) / rb)), bi = bulgeOf(PI - 2 * Math.asin(g / rl));
      const half = sg => [[cy + sg * xi, cz + sg * g], [cy + sg * ear, cz + sg * g], [cy + sg * ear, cz + sg * (g + eh)], [cy + sg * xe, cz + sg * (g + eh), bo],
        [cy - sg * xe, cz + sg * (g + eh)], [cy - sg * ear, cz + sg * (g + eh)], [cy - sg * ear, cz + sg * g], [cy - sg * xi, cz + sg * g, -bi]];
      P(mt, pre + ' upper half', ext(half(1), [], z0, z1), 'ti5', XB, { weld: wd, note: `Titanium band half, ${t} mm thick; 2 mm gap at the split so the bolts, not the band ends, set the preload` });
      P(mt, pre + ' lower half', ext(half(-1), [], z0, z1), 'ti5', XB, { weld: wd, note: 'Lower band half' });
      for (const sg of [-1, 1]) {
        const yb = cy + sg * (rb + ear) / 2, side = sg < 0 ? 'port' : 'starboard';
        P(mt, `${pre} bolt ${side}`, turned([[-(2 * eh + 2 * g + 10), 6], [0, 9.6], [12]]), 'ti5', T(x, yb, cz + g + eh), { weld: wd, hide: true, note: 'M12 titanium Grade 5 bolt through both ears, torqued to give about 12 kN of band tension' });
        P(mt, `${pre} nut ${side}`, turned([[-10, 9.6], [0]]), 'ti5', T(x, yb, cz - g - eh), { weld: wd, hide: true, note: 'M12 titanium nylon-insert lock nut' });
      }
      return { rb, top: cz + rb, bot: cz - rb };
    }
    // split clamp on a frame tube along FS (upper or lower longeron) at (BL y, WL z), centred on FS x
    const lonClamp = (name, y, z, x, wd, note) => P(mt, name, ext(rrect(60, 60, 6, y, z), [circ(R, y, z)], x - 20, x + 20), 'ti5', XB, { weld: wd, note: note || 'Split titanium clamp bored to the longeron, two M10 bolts' });
    const bolt4 = (name, m, p, d, Lb, wd) => [[-p, -p], [-p, p], [p, -p], [p, p]].forEach(([u, v], k) =>
      P(mt, `${name} ${k + 1}`, turned([[-Lb, d / 2], [0, d * 0.8], [d]]), 'ti5', M(m, T(u, v, 0)), { weld: wd, hide: true, note: `M${d} titanium socket-head bolt` }));

    /* ---------- control sphere: lugs on the clamp band, four struts to clamps on the station 3 and 4 uprights ---------- */
    const SC = [2080, 0, 595];                                    // sphere centre (hulls.js)
    for (const [x, s, nm] of [[S[2], -1, 'forward port'], [S[2], 1, 'forward starboard'], [S[3], -1, 'aft port'], [S[3], 1, 'aft starboard']]) {
      const a = [x, s * MD.loBLat(x), L.loWL], u = K.nrm(K.sub([x, s * L.upBL, L.upWL], a));
      const pu = K.add(a, K.scl(u, (SC[2] - a[2]) / u[2]));      // upright axis at the sphere's equator
      const d = K.nrm([pu[0] - SC[0], pu[1] - SC[1], 0]);         // strut runs radially from the sphere through the upright
      const Fl = K.frame(K.add(SC, K.scl(d, 230)), d, [0, 0, 1]); // on the band face, local z outward, local x up
      P(mt, `Sphere lug ${nm}`, box(44, 44, 16, 0, 0, 8), 'ti5', Fl, { weld: 'sph', note: 'Lug pad welded to the outer face of the sphere\'s clamp band; four M8 tapped holes' });
      P(mt, `Sphere strut flange ${nm}`, box(44, 44, 8, 0, 0, 20), 'ti5', Fl, { weld: 'sph', note: 'Square flange welded to the strut and bolted to the lug' });
      bolt4(`Sphere strut bolt ${nm}`, M(Fl, T(0, 0, 24)), 14, 8, 16, 'sph');
      const A = K.add(SC, K.scl(d, 254)), t = MD.clearT(pu, K.scl(d, -1), 15, a, u, R + 1, 0, 1), B = K.sub(pu, K.scl(d, t));
      P(mt, `Sphere strut ${nm}`, tube(11, 15, K.len(K.sub(B, A))), 'ti5', K.between(A, B), { weld: 'sph', note: 'Titanium tube 30 x 4, rigid at both ends: four of them carry the sphere in bending and shear (about 31 MPa at the clamp in the 3 g lift case)' });
      // the strut meets the leaning upright obliquely: centre the (short) clamp where the strut end actually sits, which
      // also keeps it clear of the buoyancy-engine trunnion clamp just below on upright S3
      const zc = -K.dot(d, u) * (t + 4);
      P(mt, `Sphere strut clamp ${nm}`, ext(rrect(64, 64, 6), [circ(R)], -16, 16), 'ti5', K.frame(K.add(pu, K.scl(u, zc)), u, [1, 0, 0]), { weld: 'sph', note: 'Split clamp bored to the upright; the strut is welded into its inboard half' });
    }

    /* ---------- laser-spectroscopy housing: two bands, each hung from a yoke beam across the upper longerons ---------- */
    const sciB = L.sciBands || [1000, 1455];
    sciB.forEach((x, k) => {
      const wd = 'sci' + (k + 1), pre = `Science housing band ${k + 1}`, b = band(pre, 0, 640, 131.7, 8, x, 40, { weld: wd, eh: 18 });
      const yk = L.upWL + 30;                                    // yoke beam bottom: on top of the longeron clamps
      P(mt, `${pre} hanger`, box(40, 40, yk - (b.top - 4.7), x, 0, (yk + b.top - 4.7) / 2), 'ti5', I(), { weld: wd, note: 'Hanger block welded to the top of the band, bolted to the yoke beam' });
      P(mt, `${pre} yoke beam`, ext(rrect(40, 40, 4), [rrect(32, 32, 2)], -L.upBL - 32, L.upBL + 32), 'ti5', K.frame([x, 0, yk + 20], [0, 1, 0], [1, 0, 0]), { weld: wd, note: 'Titanium box beam 40 x 40 x 4 spanning the upper longerons; bending stress about 20 MPa in the 3 g lift case' });
      for (const s of [-1, 1]) lonClamp(`${pre} yoke clamp ${s < 0 ? 'port' : 'starboard'}`, s * L.upBL, L.upWL, x, wd, 'Split clamp on the upper longeron; the yoke beam bolts to its top face');
      P(mt, `${pre} line tab`, box(20, 16, 15, x, -30, b.bot + 7.7 - 7.5), 'ti5', I(), { weld: wd, note: 'Tab under the band: the mass-spectrometer sample line hangs from it' });
    });

    /* ---------- mass-spectrometer housing: two bands hung from arms on clamps round the upper port longeron ---------- */
    const msY = L.msBL || -220;
    (L.msBands || [2535, 3070]).forEach((x, k) => {
      const wd = 'ms' + (k + 1), pre = `Mass-spectrometer band ${k + 1}`, b = band(pre, msY, 630, 97.8, 6, x, 40, { weld: wd, eh: 16 });
      const yA = L.upWL - 30, yl = -L.upBL;                       // arm bottom = clamp bottom
      P(mt, `${pre} hanger`, box(40, 40, yA - (b.top - 4.7), x, msY, (yA + b.top - 4.7) / 2), 'ti5', I(), { weld: wd, note: 'Hanger block welded to the top of the band' });
      P(mt, `${pre} longeron bracket`, ext([[yl - 30, yA], [msY + 24, yA], [msY + 24, yA + 30], [yl + 30, yA + 30], [yl + 30, yA + 60], [yl - 30, yA + 60]], [circ(R, yl, L.upWL)], x - 20, x + 20), 'ti5', XB, { weld: wd, note: 'Split clamp on the upper port longeron with an inboard arm that carries the hanger' });
    });

    /* ---------- junction box: two posts on the lower port longeron, two tie bars from the upper one ---------- */
    for (const x of [1970, 2230]) {
      lonClamp(`Junction box post clamp FS${x}`, -L.loBL, L.loWL, x, 'jbox');
      P(mt, `Junction box post FS${x}`, box(40, 40, 400 - (L.loWL + 30), x, -L.loBL, (400 + L.loWL + 30) / 2), 'ti5', I(), { weld: 'jbox', note: 'Titanium post welded to its clamp; the box bottom bolts to its top through an acetal insulating pad' });
    }
    for (const x of [2000, 2200]) {
      lonClamp(`Junction box top clamp FS${x}`, -L.upBL, L.upWL, x, 'jbox');
      P(mt, `Junction box tie bar FS${x}`, box(40, 10, L.upWL - 30 - 650, x, -L.upBL - 25, (L.upWL - 30 + 650) / 2), 'ti5', I(), { weld: 'jbox', note: 'Flat bar from the clamp down to the lid flange: stops the box rocking about its posts' });
    }

    /* ---------- inertial navigation system: machined base plate on two posts and two hanger rods ---------- */
    const IN = [2080, 420];
    P(mt, 'INS mounting plate', ext(rrect(240, 240, 10, IN[0], IN[1]), [circ(55, IN[0], IN[1])], 404, 410), 'ti5', I(), { weld: 'ins', note: 'Titanium plate, ground flat, with two dowel pins that fix the INS heading to the frame to 0.01°; the hole clears the connectors' });
    for (const x of [2000, 2160]) {
      lonClamp(`INS post clamp FS${x}`, L.loBL, L.loWL, x, 'ins');
      P(mt, `INS post FS${x}`, box(40, 40, 404 - (L.loWL + 30), x, L.loBL, (404 + L.loWL + 30) / 2), 'ti5', I(), { weld: 'ins', note: 'Post from the lower starboard longeron to the plate' });
    }
    for (const x of [1985, 2175]) {
      lonClamp(`INS hanger clamp FS${x}`, L.upBL, L.upWL, x, 'ins');
      P(mt, `INS hanger rod FS${x}`, cyl(8, L.upWL - 30 - 410, 410), 'ti5', T(x, L.upBL + 12, 0), { weld: 'ins', note: 'Titanium rod 16 mm from the upper longeron clamp to the inboard edge of the plate; with the posts it makes a stiff four-point support' });
    }

    /* ---------- Doppler velocity log: band on the electronics housing, arms to the lower longeron and the sensor rail ---------- */
    const DV = [1560, -350];
    P(mt, 'DVL band liner', tube(105, 108, 30, 245), 'neo', T(DV[0], DV[1], 0), { weld: 'dvl', note: 'Neoprene liner 3 mm' });
    P(mt, 'DVL band', tube(108, 116, 30, 245), 'ti5', T(DV[0], DV[1], 0), { weld: 'dvl', note: 'Two-piece titanium band on the electronics housing, above the transducer head so the beams see nothing of it' });
    P(mt, 'DVL outboard arm', box(30, 11, 30, DV[0], -L.loBL + 35.5, 260), 'ti5', I(), { weld: 'dvl', note: 'Arm welded to the band, bolted to the longeron clamp' });
    lonClamp('DVL longeron clamp', -L.loBL, L.loWL, DV[0], 'dvl');
    P(mt, 'DVL inboard bracket', box(30, 76, 45, DV[0], -203, 252.5), 'ti5', I(), { weld: 'dvl', note: 'Bracket from the band down onto the port sensor rail, two M8 bolts into the rail' });

    /* ---------- lateral thrusters ---------- */
    // forward: a saddle on top of the stator can bolts under the magnetometer boom root block (clamped to cross member 1)
    { const xF = L.ltFS || 425, zF = 610, rr = 115.3, yb = zF + Math.sqrt(rr * rr - 625), yTop = 735;
      P(mt, 'Forward lateral thruster saddle', ext([[xF - 25, yb, -bulgeOf(2 * Math.asin(25 / rr))], [xF + 25, yb], [xF + 25, yTop], [xF - 25, yTop]], [], -25, 25), 'ti5', XZ, { weld: 'ltF', note: 'Saddle bonded to the stator can with two M6 studs; bolts up into the boom root block, which is clamped to the first upper cross member. The tunnel tubes, spigoted to the can, locate it sideways' }); }
    // aft: two yoke plates bolted to the stator can end faces and clamped round the station-6 lower cross member
    { const a = [3740, 360], b = [S[5], L.loWL], prof = hull2(a, 120, b, 40);
      for (const s of [-1, 1]) {
        const holes = [circ(92.3, a[0], a[1]), circ(R, b[0], b[1])];
        if (s < 0) holes.push(circ(7, a[0] - 104, a[1]));       // motor-lead feedthrough on the port end ring
        P(mt, `Aft lateral thruster yoke plate ${s < 0 ? 'port' : 'starboard'}`, ext(prof, holes, s < 0 ? 35 : -43, s < 0 ? 43 : -35), 'ti5', XZ, { weld: 'ltA', note: 'Titanium plate 8 mm: bolted to the stator can end ring (8 x M6), split at the cross-member bore and clamped with two M10 bolts; the tunnel tube passes through it' });
      }
    }

    /* ---------- battery modules: straps over both lids, clamped to lower cross members 4 and 5 ---------- */
    for (const x of [S[3], S[4]]) {
      const wd = 'batt' + x;
      P(mt, `Battery hold-down strap FS${x}`, ext([[-304, 290], [-258, 290], [-258, 486], [258, 486], [258, 290], [304, 290], [304, 296], [264, 296], [264, 492], [-264, 492], [-264, 296], [-304, 296]], [], x - 20, x + 20), 'ti5', XB, { weld: wd, note: 'Titanium strap 6 mm over both module lids, feet bolted to the cross-member clamps; neoprene strip under it (not drawn)' });
      P(mt, `Battery spacer FS${x}`, box(40, 24, 30, x, 0, 471), 'acetal', I(), { weld: wd, note: 'Acetal block between the two modules: locates them sideways under the strap' });
      for (const s of [-1, 1]) P(mt, `Battery hold-down clamp FS${x} ${s < 0 ? 'port' : 'starboard'}`, ext(rrect(60, 60, 6, x, L.loWL), [circ(R, x, L.loWL)], s < 0 ? 264 : -304, s < 0 ? 304 : -264), 'ti5', XZ, { weld: wd, note: 'Split clamp on the lower cross member; the strap foot bolts to its top' });
    }
  });
  MD.hull2 = hull2;
})(typeof self !== 'undefined' ? self : globalThis);
