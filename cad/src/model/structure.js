/* Structure and buoyancy: titanium space frame, skids, syntactic foam, HDPE fairings, drop weights, releases, lift bail */
(function (root) {
  'use strict';
  const NS = root.RTK3, K = NS.K, MD = NS.MODEL;
  const { I, T, RX, RY, RZ, M, ext, rev, cyl, tube, box, rbox, turned, circ, rrect, fillet, PI, sweep } = K;

  // plan outline of the foam / fairing top edge: nose ellipse, parallel body, tapered tail, rounded stern
  function planOutline(L, n = 220) {
    const a = L.noseFS - L.noseTipTop, hw = L.hw, pts = [];
    const w = x => (x <= L.tailFS ? 1 : 1 - 0.2 * Math.pow((x - L.tailFS) / (L.sternFS - L.tailFS), 2));
    // stern end: an ellipse long enough (230 mm) that its tightest curvature (a²/b) stays above the foam edge radius
    const xEnd = 3570, aEnd = 230, yEnd = hw * w(xEnd);
    for (let k = 0; k <= 40; k++) { const th = -PI / 2 + PI * k / 40; pts.push([L.noseFS - a * Math.cos(th), hw * Math.sin(th)]); } // port -> nose -> stbd
    for (let x = L.noseFS + 125; x < L.tailFS; x += 125) pts.push([x, hw]);
    for (let x = L.tailFS; x < xEnd; x += 50) pts.push([x, hw * w(x)]);
    for (let k = 0; k <= 36; k++) { const ph = PI / 2 - PI * k / 36; pts.push([xEnd + aEnd * Math.cos(ph), yEnd * Math.sin(ph)]); }
    for (let x = xEnd - 50; x >= L.tailFS; x -= 50) pts.push([x, -hw * w(x)]);
    for (let x = L.tailFS - 125; x > L.noseFS; x -= 125) pts.push([x, -hw]);
    // drop duplicates, make counter-clockwise
    const out = pts.filter((p, i) => i === 0 || Math.hypot(p[0] - pts[i - 1][0], p[1] - pts[i - 1][1]) > 1);
    if (Math.hypot(out[0][0] - out[out.length - 1][0], out[0][1] - out[out.length - 1][1]) < 1) out.pop();
    return K.areaPts(out) < 0 ? out.reverse() : out;
  }
  MD.planOutline = planOutline;

  // outer half-width of the fairing skin at station x and height z (used to end tunnels and booms at the skin)
  MD.fairHalfWidth = function (x, z) {
    const L = MD.LAYOUT, R = L.bilgeR;
    const b = z >= L.bilgeWL ? L.hw : L.hw - R + Math.sqrt(Math.max(0, R * R - (L.bilgeWL - z) ** 2));
    if (x >= L.noseFS && x <= L.tailFS) return b;
    if (x > L.tailFS) return b * (1 - 0.2 * Math.pow((x - L.tailFS) / (L.sternFS - L.tailFS), 2));
    const tip = L.noseTipTop + (L.noseTipBilge - L.noseTipTop) * Math.pow((L.WLfb - Math.max(z, L.bilgeWL)) / (L.WLfb - L.bilgeWL), 2);
    const a = (L.noseFS - tip) - (L.hw - b);
    const u = (L.noseFS - x) / a;
    return u >= 1 ? 0 : b * Math.sqrt(1 - u * u);
  };

  // fairing section path from the bottom edge up the bilge to the foam: returns sampler s in [0,1] -> [halfWidth, WL]
  function sectionPath(L, nb = 7, ns = 6, ph0 = -80) {
    const R = L.bilgeR, pts = [];
    for (let k = 0; k <= nb; k++) { const ph = (ph0 - ph0 * k / nb) * PI / 180; pts.push([L.hw - R + R * Math.cos(ph), L.bilgeWL + R * Math.sin(ph)]); }
    for (let k = 1; k <= ns; k++) pts.push([L.hw, L.bilgeWL + (L.WLfb - L.bilgeWL) * k / ns]);
    return pts;
  }

  MD.builders.push(function structure(MD) {
    const L = MD.LAYOUT, S = L.stations;
    const { C, P, member, lump, at } = MD;

    /* ---------------- space frame ---------------- */
    const fr = C('frame', 'RTK-110', 'Titanium space frame', 1, I(), {
      role: 'Carries every housing, sensor, thruster and the foam; takes lifting, landing and towing loads.',
      how: 'Welded tubular truss: two upper and two lower longerons tied by inclined uprights and cross members at six stations. Loads go in at the stations so tubes see mainly axial force.',
      spec: [['Tube', '50 x 4 mm, titanium Grade 2, ASTM B338'], ['Stations', S.map(s => 'FS ' + s).join(', ')], ['Lift case', '3 g on the bail with the vehicle full of water (snatch load at the surface)'], ['Landing case', '2 g on the skids, one skid only'], ['Joints', 'TIG welded in an argon trailing shield; mitred tube-to-tube nodes']],
      design: 'There are no side diagonals, so the side bays stay free for equipment; side shear goes through the bolted fairing panels and the foam module, which act as shear panels. Titanium Grade 2 is weaker than Grade 5 but welds without cracking and never needs paint or anodes. A 50 x 4 mm tube carries 158 kN at yield and buckles at about 60 kN over a 1 m length, so a 3 g lift (about 50 kN) is shared by four uprights at the lift station with margin.',
      eq: 'Deep hybrid vehicles such as the WHOI Nereid and Sentry class use similar titanium or composite open frames.',
      test: 'Proof lift at 2 x working load before first dive; dye-penetrant inspection of every weld.'
    });
    // lower longerons converge toward the nose so the frame stays inside the nose cap
    const loBL = x => (x >= S[1] ? L.loBL : L.loBL0 + (L.loBL - L.loBL0) * (x - S[0]) / (S[1] - S[0]));
    const tr = { t0: 21, t1: 21, weld: 'frame' };   // weld: members meet at welded nodes (expected overlap)
    for (const s of [-1, 1]) {
      const sd = s < 0 ? 'port' : 'starboard', sc = s < 0 ? 'P' : 'S';
      member(fr, `Upper longeron ${sd}`, [S[0], s * L.upBL, L.upWL], [S[5], s * L.upBL, L.upWL], { weld: 'frame' });
      member(fr, `Lower longeron ${sd}, forward`, [S[0], s * L.loBL0, L.loWL], [S[1], s * L.loBL, L.loWL], { t1: 10, weld: 'frame' });
      member(fr, `Lower longeron ${sd}`, [S[1], s * L.loBL, L.loWL], [S[5], s * L.loBL, L.loWL], { weld: 'frame' });
      S.forEach((x, k) => member(fr, `Upright ${sc}${k + 1}`, [x, s * loBL(x), L.loWL], [x, s * L.upBL, L.upWL], tr));
    }
    S.forEach((x, k) => {
      member(fr, `Upper cross member ${k + 1}`, [x, -L.upBL, L.upWL], [x, L.upBL, L.upWL], tr);
      member(fr, `Lower cross member ${k + 1}`, [x, -loBL(x), L.loWL], [x, loBL(x), L.loWL], tr);
    });
    // skid struts on welded feet
    const skidX = [900, 1300, 2350, 3000, 3300];
    for (const s of [-1, 1]) for (const x of skidX) {
      const xl = Math.min(Math.max(x, S[0]), S[5]);
      // strut ends cut to sit on the foot top and against the longeron (saddle weld)
      const F = [x, s * L.skidBL, 90], Q = [xl, s * loBL(xl), L.loWL], d = K.nrm(K.sub(Q, F));
      const axA = xl < S[1] ? [S[0], s * L.loBL0, L.loWL] : [S[1], s * L.loBL, L.loWL], axB = xl < S[1] ? [S[1], s * L.loBL, L.loWL] : [S[5], s * L.loBL, L.loWL];
      const t0 = (0.3 + 19 * Math.sqrt(1 - d[2] * d[2])) / d[2];
      const t1 = MD.clearT(Q, K.scl(d, -1), 19, axA, K.nrm(K.sub(axB, axA)), L.tube[0], 0.3, 1);
      member(fr, `Skid strut ${s < 0 ? 'P' : 'S'} FS${x}`, K.add(F, K.scl(d, t0)), K.sub(Q, K.scl(d, t1)), { r: 19, ri: 15 });
      P(fr, `Skid strut foot ${s < 0 ? 'P' : 'S'} FS${x}`, box(70, 56, 20, x, s * L.skidBL, 80), 'ti2', I(), { note: 'Foot plate welded to the strut and bolted through the wear bar into the runner' });
    }
    MD.loBLat = loBL;

    /* ---------------- skids ---------------- */
    const sk = C('skids', 'RTK-111', 'Landing skids', 1, I(), {
      role: 'Lands the vehicle on rock or soft sediment and protects the downward-looking sensors.',
      how: 'Two HDPE runners with turned-up tips spread the landing load; the sensors sit at least 120 mm above the runner bottoms.',
      spec: [['Runner', 'HDPE 100 x 60 mm, FS 600 to 3360'], ['Bearing area', '0.52 m² for both runners'], ['Ground pressure', 'about 3.2 kPa in water with the descent weight on, so it sinks under 5 cm into soft ooze'], ['Wear strip', 'titanium Grade 2 flat bar 60 x 10 mm']],
      design: 'HDPE is nearly neutrally buoyant, slides over rock without sparking or galling, and is replaceable. The tips are raised so the vehicle can be dragged up a slope without digging in.',
      test: 'Drop test from 0.5 m in a tank onto a concrete pad at full mass.'
    });
    const runner = [[760, 0], [3300, 0], [3360, 30], [3360, 60], [800, 60], [660, 170], [620, 170], [620, 120], [700, 40]];
    for (const s of [-1, 1]) {
      P(sk, `Runner ${s < 0 ? 'port' : 'starboard'}`, ext(runner, [], -50, 50), 'hdpe', M(T(0, s * L.skidBL, 0), RX(PI / 2)));
      P(sk, `Wear bar ${s < 0 ? 'port' : 'starboard'}`, box(2510, 60, 10, 2065, s * L.skidBL, 65), 'ti2');
    }

    /* ---------------- syntactic foam ---------------- */
    const out = planOutline(L);
    const holes = [
      [700, -L.vtBL, 118], [700, L.vtBL, 118], [3420, -L.vtBL, 118], [3420, L.vtBL, 118], // vertical thruster tunnels
      [2080, -300, 34], [2080, 300, 34],                                       // lift-bail legs
      [3000, 0, 45],                                                            // mast post
      [3450, 0, 68],                                                            // USBL / modem
      [2600, 180, 52]                                                           // optical modem
    ];
    const fm = C('foam', 'RTK-120', 'Syntactic foam buoyancy module', 1, I(), {
      role: 'Supplies the lift that makes a 2.0 t vehicle float, and sits high so the vehicle is stable upright.',
      how: 'Hollow glass microspheres (20-120 µm, walls about 1 µm) bound in epoxy. Each sphere is a tiny pressure hull, so the foam keeps its volume at 61 MPa while weighing about half as much as seawater.',
      spec: [['Grade', '6,000 m service, 9,000 m hydrostatic crush'], ['Density', '530 kg/m³'], ['Uptake', 'under 1% water by mass after 24 h at 1.25 x rated pressure'], ['Bulk modulus', 'about 3.5 GPa, close to seawater, so buoyancy hardly changes with depth'], ['Finish', 'polyurethane skin and orange topcoat; 4 tunnels, bail, mast and modem bores'], ['Aft keel block', 'about 101 mm deep under the main block from FS 2540 to the stern; it trims the vehicle level']],
      design: 'Volume is set by the buoyancy balance: the foam carries everything that is heavier than water, including the ascent weight, plus 5 kg of reserve. It is placed high so the centre of buoyancy sits well above the centre of gravity.',
      eq: 'Comparable foams: Trelleborg, Engineered Syntactic Systems (ESS) and Balmoral deep-rated grades (names only).',
      test: 'A sample cut from the same pour is crushed in a pressure vessel; the module is weighed in water before and after a 24-hour soak at proof pressure.'
    });
    P(fm, 'Foam block', K.slab(out, holes, L.WLfb, L.WLtop, L.foamR, 6), 'foam', I(), { note: 'Machined from cast blocks bonded with microsphere-filled epoxy, then skinned' });
    /* aft keel block: extra foam under the main block aft of keelFS0, down to keelWL. It trims the vehicle: the batteries
       and thrusters sit aft of the centre of buoyancy, so the extra lift is put where it levels the vehicle. Kept 14 mm
       inside the fairing panels. */
    const kx0 = L.keelFS0, kz = L.keelWL;
    if (kx0 && kz < L.WLfb - 1) {
      const n = out.length, inner = out.map((p, i) => {          // outline offset 14 mm inward (CCW: inward is to the left)
        const a = out[(i - 1 + n) % n], b = out[(i + 1) % n], ex = b[0] - a[0], ey = b[1] - a[1], l = Math.hypot(ex, ey) || 1;
        return [p[0] - 14 * ey / l, p[1] + 14 * ex / l];
      });
      const ko = [];                                             // clipped to x >= kx0
      for (let i = 0; i < n; i++) {
        const p = inner[i], q = inner[(i + 1) % n];
        if (p[0] >= kx0) ko.push(p);
        if ((p[0] - kx0) * (q[0] - kx0) < 0) { const t = (kx0 - p[0]) / (q[0] - p[0]); ko.push([kx0, p[1] + t * (q[1] - p[1])]); }
      }
      // drop repeated, then exactly collinear points: the cap triangulation skips collinear vertices, which would leave
      // T-junctions against the side walls (an open edge in the exported B-rep)
      const kd = ko.filter((p, i) => { const q = ko[(i + 1) % ko.length]; return Math.hypot(q[0] - p[0], q[1] - p[1]) > 1e-6; });
      const kc = kd.filter((p, i) => {
        const a = kd[(i - 1 + kd.length) % kd.length], b = kd[(i + 1) % kd.length];
        const cr = (p[0] - a[0]) * (b[1] - p[1]) - (p[1] - a[1]) * (b[0] - p[0]);
        return Math.abs(cr) > 1e-9 * Math.hypot(p[0] - a[0], p[1] - a[1]) * Math.hypot(b[0] - p[0], b[1] - p[1]);
      });
      ko.length = 0; ko.push(...kc);
      // bores wholly aft of the keel start; the mast bore opens out to clear the mast's base clamp on cross member 5
      const kh = holes.filter(h => h[0] - h[2] > kx0).map(h => (h[0] === 3000 && h[1] === 0 ? [h[0], h[1], 56] : h));
      P(fm, 'Aft keel block', K.slab(ko, kh, kz, L.WLfb, 0), 'foam', I(), { note: `Foam keel ${(L.WLfb - kz).toFixed(0)} mm deep under the main block from FS ${kx0.toFixed(0)}: bonded and pinned to it; sets the trim` });
    }
    const keelAt = x => (kx0 && x >= kx0 - 80 ? Math.min(kz, L.WLfb) : L.WLfb);
    for (const s of [-1, 1]) for (const x of [850, 1575, 2650, 3325]) { const fb = keelAt(x); P(fm, `Foam saddle ${s < 0 ? 'P' : 'S'} FS${x}`, box(160, 90, fb - L.upWL - L.tube[0], x, s * L.upBL, (fb + L.upWL + L.tube[0]) / 2), 'hdpe', I(), { note: 'HDPE saddle between the upper longeron and the foam; spreads the load so the foam is not crushed locally' }); }

    /* ---------------- fairings ---------------- */
    const fa = C('fairing', 'RTK-130', 'HDPE fairing panels', 1, I(), {
      role: 'Streamlines the vehicle for transit at 1 m/s and protects equipment from snags; open underneath for the sensors.',
      how: 'Thermoformed 10 mm HDPE panels screwed to the frame on titanium brackets. Water floods behind them, so they carry no pressure.',
      spec: [['Material', 'HDPE 10 mm, UV stabilised, white'], ['Panels', 'nose cap, two side panels, two tail panels'], ['Drag', 'CdA about 0.34 m² in transit (dossier value)'], ['Cut-outs', 'lateral thruster tunnels, magnetometer boom, obstacle sonar window, water intake, two 1.2 m synthetic aperture sonar windows in the bilges']],
      design: 'HDPE is cheap, tough, almost neutrally buoyant and does not corrode. Panels flex rather than crack in a collision and are easy to replace at sea.',
      test: 'Tow-tank drag measurement of a 1:4 model; panel impact test with a 10 kg pendulum.'
    });
    const sec = sectionPath(L);
    const tipFS = h => L.noseTipTop + (L.noseTipBilge - L.noseTipTop) * Math.pow((L.WLfb - h) / (L.WLfb - L.bilgeWL), 2);
    const noseA = (b, h) => { // nose semi-axis at a section point
      if (h >= L.bilgeWL) return L.noseFS - tipFS(h);
      return (L.noseFS - tipFS(L.bilgeWL)) - (L.hw - b);
    };
    const wTail = x => 1 - 0.2 * Math.pow((x - L.tailFS) / (L.sternFS - L.tailFS), 2);
    // refine the section path for the nose cap
    const fine = []; for (let k = 0; k < sec.length - 1; k++) { const a = sec[k], b = sec[k + 1], n = Math.max(1, Math.ceil(Math.hypot(b[0] - a[0], b[1] - a[1]) / 22)); for (let j = 0; j < n; j++) fine.push([a[0] + (b[0] - a[0]) * j / n, a[1] + (b[1] - a[1]) * j / n]); } fine.push(sec[sec.length - 1]);
    const windows = [
      { ax: 'y', x: L.ltFS || 425, z: 610, r: 95 },   // forward lateral tunnel (tube Ø184)
      { ax: 'x', y: 0, z: 770, r: 33 },      // magnetometer boom (Ø60)
      { ax: 'x', y: 0, z: 600, r: 63, xmax: 300 }, // obstacle sonar (Ø120 head)
      { ax: 'x', y: 0, z: 330, r: 30, xmax: 500 }, // water intake
      { ax: 'x', y: -90, z: 352, r: 52, xmax: 300 }, // forward pilot camera
      { ax: 'y', x: 3740, z: 360, r: 95 },  // aft lateral tunnel
      Object.assign({ ax: 'sas' }, MD.SAS)   // synthetic aperture sonar windows in both bilges
    ];
    const inW = (w, q) => {
      if (w.ax === 'y') return Math.hypot(q[0] - w.x, q[2] - w.z) < w.r;
      if (w.ax === 'x') return Math.hypot(q[1] - w.y, q[2] - w.z) < w.r && q[0] < (w.xmax || 1e9);
      // rectangle on the side panels: FS x0..x1, from bilge angle ph0 up to WL wl1, shrunk by 0.5 so cells on its edges stay
      if (Math.abs(q[1]) < 400 || q[0] <= w.x0 + 0.5 || q[0] >= w.x1 - 0.5 || q[2] >= w.wl1 - 0.5) return false;
      if (q[2] >= L.bilgeWL) return true;
      return Math.atan2(q[2] - L.bilgeWL, Math.abs(q[1]) - (L.hw - L.bilgeR)) * 180 / PI > w.ph0 + 0.5;
    };
    const inWin = q => windows.some(w => inW(w, q));
    function panel(name, grid, note) {
      // orient so du x dv points away from the vehicle centreline
      const a = Math.floor(grid.length / 2), b = Math.floor(grid[0].length / 2);
      const du = K.sub(grid[a + 1][b], grid[a][b]), dv = K.sub(grid[a][b + 1], grid[a][b]), n = K.cross(du, dv), q = grid[a][b];
      const away = q[0] < L.noseFS ? [q[0] - L.noseFS, q[1], 0] : [0, q[1], q[2] - 600];
      if (K.dot(n, away) < 0) grid.reverse();
      const mask = (i, j) => { const c4 = [grid[i][j], grid[i + 1][j], grid[i + 1][j + 1], grid[i][j + 1]]; const cc = [0, 1, 2].map(k => (c4[0][k] + c4[1][k] + c4[2][k] + c4[3][k]) / 4); return !(inWin(cc) || c4.some(inWin)); };
      P(fa, name, K.gshell(grid, 10, mask), 'hdpe', I(), { note });
    }
    // nose cap: u around the plan ellipse port -> stbd, v up the section
    const NU = 96, nose = [];
    for (let i = 0; i <= NU; i++) {
      const th = -PI / 2 + PI * i / NU, row = [];
      for (const [b, h] of fine) { const a = noseA(b, h); row.push([L.noseFS - a * Math.cos(th), b * Math.sin(th), h]); }
      nose.push(row);
    }
    panel('Nose cap', nose, 'Thermoformed in one piece; acoustic window for the obstacle sonar and openings for the lateral tunnel, magnetometer boom, water intake and pilot camera');
    // side panels: grid lines fall on the edges of the sonar windows (FS x0, x1; bilge angle ph0; WL wl1)
    const W = MD.SAS, sideSec = [];
    for (const ph of [-80, -64, W.ph0, -34, -20, -8, 0]) sideSec.push([L.hw - L.bilgeR + L.bilgeR * Math.cos(ph * PI / 180), L.bilgeWL + L.bilgeR * Math.sin(ph * PI / 180)]);
    for (const h of [W.wl1, 500, 610, 720, 830, L.WLfb]) sideSec.push([L.hw, h]);
    const sideX = [];
    for (let x = L.noseFS; x < W.x0 - 1; x += 100) sideX.push(x);
    for (let k = 0; k <= 10; k++) sideX.push(W.x0 + (W.x1 - W.x0) * k / 10);
    for (let x = W.x1 + 100; x <= L.tailFS + 1; x += 100) sideX.push(x);
    for (const s of [-1, 1]) {
      const side = sideX.map(x => sideSec.map(([b, h]) => [x, s * b, h]));
      panel(`Side panel ${s < 0 ? 'port' : 'starboard'}`, side, 'Flat side panel with a formed bilge radius; screwed to the frame on titanium standoffs');
      const tail = [];
      for (let x = L.tailFS; x <= L.sternFS + 1; x += 22) {
        const ph0 = -80 + 50 * (x - L.tailFS) / (L.sternFS - L.tailFS); // bottom edge rises clear of the aft frame
        tail.push(sectionPath(L, 14, 26, ph0).map(([b, h]) => [x, s * b * wTail(x), h]));
      }
      panel(`Tail panel ${s < 0 ? 'port' : 'starboard'}`, tail, 'Tapered tail panel with the aft lateral tunnel opening');
    }

    /* ---------------- drop weights and releases ---------------- */
    const wx = L.weightFS || 2100;
    const dw = C('ballast', 'RTK-140', 'Descent and ascent weights', 1, I(), {
      role: 'Lets the vehicle sink fast without spending energy, then rise fast without spending energy.',
      how: 'Two descent weights (120 kg) are dropped at the working depth to make the vehicle neutral; two ascent weights (110 kg) are dropped at the end of the dive to make it float up at about 0.7 m/s.',
      spec: [['Descent weights', '2 x 60 kg, S275 steel, 600 x 120 x 106 mm'], ['Ascent weights', '2 x 55 kg, S275 steel, 550 x 120 x 106 mm'], ['Descent rate', 'about 0.75 m/s'], ['Placement', 'centred under the centre of gravity, so dropping them does not change trim'], ['Fate', 'left on the seabed; plain steel rusts away in decades and leaves only iron oxide']],
      design: 'Steel is the cheapest dense material that is harmless when abandoned. Weights hang outside the frame on hooks so they fall clear even if the vehicle is tilted 30 degrees.',
      test: 'Release test in air and in the tank with each release on its own.'
    });
    const wts = [['Descent weight port', -135, 600, 60], ['Descent weight starboard', 135, 600, 60], ['Ascent weight port', -330, 550, 55], ['Ascent weight starboard', 330, 550, 55]];
    const tops = {};
    for (const [nm, bl, len, kg] of wts) {
      const h = kg / 7.85 / (len * 120) * 1e6, top = 25 + h; tops[nm] = top;
      P(dw, nm, rbox(len, 120, h, 6, wx, bl, 25 + h / 2), 'steel', I(), { note: `${kg} kg mild steel plate, unpainted; lifting lug welded at the centre` });
      P(dw, nm + ': lug', ext(fillet([[-40, 0], [40, 0], [40, 30], [14, 56], [-14, 56], [-40, 30]], [0, 0, 8, 8, 8, 8]), [circ(13, 0, 34)], -10, 10), 'steel', M(T(wx, bl, top), RX(PI / 2)), { note: 'Lifting lug, 20 mm plate; the release pin passes through the 26 mm hole' });
    }
    const rl = C('release', 'RTK-145', 'Weight release system', 1, I(), {
      role: 'Holds each pair of weights until commanded, and guarantees they drop even if the vehicle loses power or its computers fail.',
      how: 'Each weight hangs on a pin through its lug. The pins of a pair are held in by one latch, and the latch is held by a chain of three links in series, so breaking any one link drops the pair: a burn-wire link (Inconel wire dissolved electrolytically by a 1 A current in seawater in about 5 minutes), a galvanic magnesium link (corrodes through after a set time with no power at all) and a depth release (a piston shears a pin if the vehicle sinks below 6,300 m). The descent pair and the ascent pair have separate chains.',
      spec: [['Release logic', 'any one link releases (OR logic from links in series)'], ['Burn wire', 'Inconel 625, 0.8 mm, 1 A at 12 V, about 5 min'], ['Galvanic links', 'Mg AZ31B: descent chain about 3 h, ascent chain about 16 h at 4 °C'], ['Depth release', 'shear pin set to 64 MPa (6,300 m)'], ['Pin load', '600 N working per weight, 2.4 kN proof']],
      design: 'Three independent physical principles per chain, so no single fault can keep the vehicle on the seabed. The galvanic link also caps the length of a dive if everything else fails.',
      eq: 'Comparable: burn-wire releases used on Argo floats and deep landers; Edgetech and Teledyne Benthos acoustic releases (names only).',
      test: 'Each release type is fired on its own in a pressure vessel at 70 MPa before every cruise.'
    });
    const yb = 195; // underside of the release beam
    P(rl, 'Release beam', box(60, 760, 20, wx, 0, yb + 10), 'ti5', I(), { note: 'Transverse beam under the frame carrying all four clevises and both release chains' });
    for (const s of [-1, 1]) P(rl, `Release rail ${s < 0 ? 'port' : 'starboard'}`, box(520, 40, 20, wx, s * 232, yb + 30), 'ti5', I(), { note: 'Rail between lower cross members 3 and 4; the beam hangs from it' });
    for (const [nm, bl] of wts.map(w => [w[0], w[1]])) {
      const top = tops[nm], zc = top + 34;
      const zm = (yb + top + 6) / 2, hp = yb - top - 6;   // plate in x-z, bored for the pin (frame: local z -> +y, local y -> -z)
      for (const d of [-1, 1]) P(rl, `${nm} clevis plate ${d < 0 ? 'A' : 'B'}`, ext(rrect(60, hp, 0), [circ(12, 0, -(zc - zm))], -4, 4), 'ti5', M(T(wx, bl + d * 14.5, zm), RX(-PI / 2)), { note: 'Clevis plate, titanium Grade 5, bored 24 mm for the release pin' });
      P(rl, `${nm} pin`, cyl(12, 44), 'ti5', M(T(wx, bl - 22, zc), RX(-PI / 2)), { note: 'Release pin 24 mm through the lug; drawn out by the falling latch' });
    }
    for (const [ch, y0] of [['Descent chain', -45], ['Ascent chain', 45]]) {
      const z = yb - 14;
      P(rl, `${ch}: burn-wire link`, turned([[0, 9], [30, 9], [30]]), 'peek', M(T(wx - 90, y0, z), RY(PI / 2)), { note: 'PEEK body; the Inconel wire spans the gap and is the anode of a small electrolytic cell' });
      P(rl, `${ch}: burn wire`, cyl(0.4, 30), 'inconel', M(T(wx - 60, y0, z), RY(PI / 2)), { hide: true, note: 'Inconel 625 wire 0.8 mm' });
      P(rl, `${ch}: galvanic link`, box(50, 12, 6, wx - 5, y0, z), 'mg', I(), { note: 'Magnesium AZ31B timed link' });
      P(rl, `${ch}: depth release`, turned([[0, 16], [10, 14], [60, 10], [70]]), 'ti5', M(T(wx + 30, y0, z), RY(PI / 2)), { note: 'Titanium body; sea pressure on a 12 mm piston shears a calibrated pin at 64 MPa' });
    }

    /* ---------------- lift bail ---------------- */
    const lb = C('bail', 'RTK-160', 'Lift bail and recovery point', 1, I(), {
      role: 'Single-point lift for launch and recovery by crane or A-frame, placed above the centre of gravity so the vehicle hangs level.',
      how: 'Two titanium legs pass through the foam to the upper longerons; a bent bar joins them above the foam and carries a shackle eye.',
      spec: [['Working load', '20 kN (1.2 x vehicle mass)'], ['Proof load', '40 kN'], ['Material', 'titanium Grade 5 bar 40 mm, painted safety yellow'], ['Height above foam', '150 mm']],
      design: 'Snatch loads during recovery in waves reach 2-3 g; the bail is proof-tested at twice the working load.',
      test: 'Proof test at 40 kN for 5 minutes with dye-penetrant inspection.'
    });
    const bx0 = 2080;
    for (const s of [-1, 1]) {
      const z0 = L.upWL + 35, z1 = L.WLtop + 26;
      P(lb, `Bail leg ${s < 0 ? 'port' : 'starboard'}`, box(50, 30, z1 - z0, bx0, s * L.upBL, (z0 + z1) / 2), 'yel', I(), { weld: 'bail', note: 'Titanium Grade 5 flat bar 50 x 30, welded to the clamp block and to the bail bar' });
      P(lb, `Leg clamp ${s < 0 ? 'P' : 'S'}`, ext(rrect(70, 90, 6), [circ(L.tube[0] + 0.3)], -45, 45), 'ti5', MD.fx([bx0, s * L.upBL, L.upWL]), { weld: 'bail', note: 'Split clamp block bored to the 50 mm longeron, bolted with four M12 titanium bolts' });
    }
    const arc = []; for (let k = 0; k <= 16; k++) { const a = PI * k / 16; arc.push([bx0, -L.upBL * Math.cos(a), L.WLtop + 20 + 130 * Math.sin(a)]); }
    P(lb, 'Bail bar', sweep(arc, 20, 16), 'yel', I(), { weld: 'bail', note: 'Bent titanium bar 40 mm' });
    P(lb, 'Shackle eye', K.torus(34, 10), 'yel', M(T(bx0, 0, L.WLtop + 20 + 130 + 20 + 34 - 3), RX(PI / 2)), { weld: 'bail', note: 'Forged eye for a 6.5 t bow shackle, welded to the crown of the bar' });
  });
})(typeof self !== 'undefined' ? self : globalThis);
