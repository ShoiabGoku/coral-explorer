/* RATNAKAR vehicle model: registry, layout and shared part builders.
   Vehicle frame: x = FS (mm aft of the nose tip), y = BL (mm to starboard), z = WL (mm above the skid bottom). */
(function (root) {
  'use strict';
  const NS = root.RTK3 = root.RTK3 || {};
  const K = NS.K;
  const { I, T, RX, RY, RZ, M, frame, rev, ext, cyl, tube, turned, circ, rrect, bulgeOf, PI } = K;

  const SYS = [
    { id: 1, key: 'struct', name: 'Structure and buoyancy', col: '#e8590c' },
    { id: 2, key: 'hull', name: 'Pressure housings and electronics', col: '#868e96' },
    { id: 3, key: 'power', name: 'Energy and power', col: '#2f9e44' },
    { id: 4, key: 'prop', name: 'Propulsion', col: '#1971c2' },
    { id: 5, key: 'nav', name: 'Navigation and communications', col: '#6741d9' },
    { id: 6, key: 'geo', name: 'Acoustic and geophysical sensors', col: '#0c8599' },
    { id: 7, key: 'img', name: 'Imaging', col: '#c2255c' },
    { id: 8, key: 'chem', name: 'Water chemistry', col: '#e67700' },
    { id: 9, key: 'samp', name: 'Sampling and analysis', col: '#5c940d' }
  ];

  // one place for every station, so the layout can be tuned and re-checked for clashes
  const LAYOUT = {
    WLtop: 1180, WLfb: 935, foamR: 80,            // foam top, foam bottom, top-edge radius
    keelFS0: 2540, keelWL: 834,                   // aft foam keel: start and bottom, solved by tools/trim.cjs for +4 kg and zero pitch
    hw: 660, bilgeR: 120, bilgeWL: 380,          // fairing half-width, bilge radius and where it starts
    noseFS: 800, tailFS: 3300, sternFS: 3850,    // parallel body and stern
    noseTipTop: 80, noseTipBilge: 160,          // nose tip FS at the foam joint and at the start of the bilge
    weightFS: 2090,                              // centre of the drop weights (set under the centre of gravity)
    tube: [25, 21],                              // frame tube outer / inner radius
    upBL: 300, upWL: 800, loBL: 500, loWL: 260,  // longerons
    stations: [550, 1300, 1850, 2350, 3000, 3600],
    loBL0: 420,                                  // lower longerons converge to this half-width at station 1 (nose)
    skidBL: 560, vtBL: 420,                      // skid runners; vertical thruster tunnels
    sciFS: 830, msFS: 2510, msBL: -220,
    sciBands: [1000, 1455], msBands: [2535, 3070],  // housing band stations (mounts.js)
    ltFS: 425                                    // forward lateral thruster, clear of station 1
  };

  const M_ = { comps: [], builders: [] };
  NS.MODEL = M_;
  M_.SYS = SYS; M_.LAYOUT = LAYOUT;
  // synthetic-aperture-sonar windows in the bilges: FS range, array tilt, window bottom angle and top WL
  M_.SAS = { x0: 1000, x1: 2200, ph: -20, ph0: -48, wl1: 392 };

  /* ---------- registry ---------- */
  function C(id, pn, name, sys, m, info) {
    const c = { id, pn, name, sys, m: m || I(), parts: [], lumps: [], envs: [], info: info || {} };
    M_.comps.push(c);
    return c;
  }
  // part: shape in the component frame via m. o: { int (inside a dry housing), shell (housing wall), note, why, col, hide, qty }
  function P(c, name, shape, mat, m, o) {
    const p = Object.assign({ name, shape, mat, m: m || I() }, o || {});
    c.parts.push(p);
    return p;
  }
  const lump = (c, name, kg, L, at, note) => c.lumps.push({ name, kg, L, at, note });
  const oil = (c, name, L, at) => lump(c, name, L * 0.97, L, at, 'Synthetic ester oil fill, pressure compensated');
  // dry housing: the envelope displaces water; walls are flagged shell, contents int
  const env = (c, shape, m) => c.envs.push({ shape, m: m || I() });

  /* ---------- frames ---------- */
  const at = (x, y, z, ...R) => M(T(x, y, z), ...R);
  const fx = o => frame(o, [1, 0, 0], [0, 0, 1]);      // local z aft, local x up
  const fxF = o => frame(o, [-1, 0, 0], [0, 0, 1]);    // local z forward
  const fy = o => frame(o, [0, 1, 0], [1, 0, 0]);      // local z to starboard
  const fz = o => T(o[0], o[1], o[2]);                 // local z up
  const fd = o => frame(o, [0, 0, -1], [1, 0, 0]);     // local z down

  /* ---------- pressure-housing profiles (r, z) ---------- */
  // straight cylinder wall
  const wall = (ri, t, z0, z1) => tube(ri, ri + t, z1 - z0, z0);
  /* hemispherical end cap that plugs into a bore of radius ri. dir = +1 caps the z1 end, -1 the z0 end.
     zf: face of the tube end. Outer radius ro = ri + t matches the tube; flange fl thick; spigot sp long
     with two radial O-ring grooves; dome of thickness td; pole boss for a penetrator plate. */
  function domeCap(ri, t, zf, dir, o = {}) {
    // local w: 0 at the tube end face, positive away from the tube
    const ro = ri + t, td = o.td || t, fl = o.fl || 10, sp = o.sp || 32, gw = 4.8, gd = 2.9;
    const rpb = o.boss || 0, rcb = o.cbore || 0, rth = o.thru || 0, bh = o.bossH || 12, cbd = o.cbDepth || 16;
    const rid = ro - td, sin = o.spIn || ri - Math.max(8, t * 0.6);
    const pts = [[sin, -sp], [ri, -sp], [ri, -sp + 5], [ri - gd, -sp + 5], [ri - gd, -sp + 5 + gw], [ri, -sp + 5 + gw],
      [ri, -sp + 12 + gw], [ri - gd, -sp + 12 + gw], [ri - gd, -sp + 12 + 2 * gw], [ri, -sp + 12 + 2 * gw], [ri, 0], [ro, 0]];
    let wFace = null, wSeat = null;
    if (rpb > 0) {
      const wb = fl + Math.sqrt(ro * ro - rpb * rpb);
      wFace = wb + bh; wSeat = wFace - cbd;
      const wi = fl + Math.sqrt(rid * rid - rth * rth);
      pts.push([ro, fl, bulgeOf(Math.atan2(wb - fl, rpb))], [rpb, wb], [rpb, wFace]);
      if (rcb > 0) pts.push([rcb, wFace], [rcb, wSeat], [rth, wSeat]); else { pts.push([rth, wFace]); wSeat = wFace; }
      pts.push([rth, wi, -bulgeOf(Math.atan2(wi - fl, rth))], [rid, fl]);
    } else {
      pts.push([ro, fl, bulgeOf(PI / 2)], [0, fl + ro], [0, fl + rid, -bulgeOf(PI / 2)], [rid, fl]);
    }
    if (Math.abs(rid - sin) > 1e-6) pts.push([sin, fl]);
    const map = w => zf + dir * w;
    return {
      shape: rev(pts.map(p => [p[0], map(p[1]), (p[2] || 0) * dir])), ro, rid,
      zc: map(fl), zFace: wFace === null ? null : map(wFace), zSeat: wSeat === null ? null : map(wSeat),
      zEnd: map(wFace === null ? fl + ro : wFace), zSpig: map(-sp)
    };
  }
  // outer envelope of a cylinder housing with dome caps (for displacement)
  function envCyl(ro, z0, z1, capL0, capL1) {
    return rev([[0, z0 - capL0], [ro * 0.35, z0 - capL0], [ro, z0 - capL0 * 0.25], [ro, z1 + capL1 * 0.25], [ro * 0.35, z1 + capL1], [0, z1 + capL1]]);
  }
  // flat round penetrator plate with connector holes, in a frame whose z runs outward
  function plate(r, th, holes) {
    return ext(circ(r), holes.map(h => circ(h[2], h[0], h[1])), 0, th);
  }
  /* wet-mate bulkhead connector. m: frame at the outer face of the plate, local z outward.
     plateT: plate thickness; s = shank radius */
  function bulkhead(c, name, m, plateT, s = 8, o = {}) {
    const pin = o.pins || 8, len = o.len || 46;
    // jam nut seated on the inner face, thread end and solder cups below it (14 mm needed behind the plate)
    P(c, name + ': shank and nut', turned([[-plateT - 14, s - 1.5], [-plateT - 8, s + 4], [-plateT, s], [0]]), 'ti5', m, { int: o.int, note: 'Threaded titanium shank through the plate; jam nut on the inside face. O-ring under the hex flange seals to the spot face.' });
    P(c, name + ': receptacle body', turned([[0, s + 6], [7, s + 3.5], [26, s + 2], [30]]), 'ti5', m, { note: `${pin}-contact wet-mate receptacle, titanium body, glass-sealed pins rated to 6,000 m` });
    P(c, name + ': plug', turned([[30, s + 3.2], [34, s + 4.2], [len - 6, s + 3], [len, 6.5], [len + 26, 4.6], [len + 27]]), 'neo', m, { note: 'Moulded neoprene plug and boot: wipes and seals each pin as it mates under water' });
  }
  /* moulded pigtail: glass-to-metal feedthrough welded into a thin wall, polyurethane boot, cable stub.
     m: frame at the outer face of the wall, local z outward. Needs no space behind the wall. */
  function pigtail(c, name, m, wallT, s = 3.5, o = {}) {
    P(c, name + ': feedthrough', turned([[-wallT, s], [0, s + 2], [4]]), 'ti5', m, { note: 'Glass-to-metal sealed titanium feedthrough, laser welded into the wall; the leads run on inside the potting' });
    P(c, name + ': moulded boot', turned([[4, s + 2.5], [12, s + 1.2], [22, 4.4], [24]]), 'pu', m, { note: 'Polyurethane boot moulded over the feedthrough and the cable jacket: no O-ring to fail' });
    P(c, name + ': cable', cyl(3.5, o.len || 40, 24), 'cable', m, { note: o.note || 'Polyurethane-jacketed power and sensor cable, 7 mm' });
  }
  /* rolling-diaphragm oil compensator: a thin can on a flange over a port of radius port in the wall below.
     m: frame on the outer face of that wall, local z outward. */
  function compCup(c, name, R, H, port, m, o = {}) {
    P(c, name, rev([[port, 0], [R, 0], [R, 8], [R - 4, 8], [R - 4, H], [0, H], [0, H - 3], [R - 7, H - 3], [R - 7, 8], [port, 8]]), o.mat || 'al6082', m, { note: o.note || 'Oil compensator: a spring-loaded rolling diaphragm takes up oil volume change and keeps the oil a little above sea pressure' });
    P(c, name + ': diaphragm', cyl(R - 10, 3, H * 0.45), 'nbr', m, { hide: true, note: 'Fabric-reinforced HNBR rolling diaphragm' });
  }
  /* distance t along a tube axis (from A in direction d) at which the tube's end disc of radius r first clears
     a cylinder (point a, unit axis u, radius R) by gap. side = +1 searches forward from A, -1 backward from A. */
  function clearT(A, d, r, a, u, R, gap = 0.4, side = 1, tMax = 400) {
    const e1 = K.nrm(Math.abs(d[2]) < 0.9 ? K.cross(d, [0, 0, 1]) : K.cross(d, [1, 0, 0])), e2 = K.cross(d, e1);
    const ok = t => {
      for (let k = 0; k < 48; k++) for (const f of [0, 0.5, 1]) {
        const an = 2 * PI * k / 48, q = K.add(K.add(A, K.scl(d, side * t)), K.add(K.scl(e1, f * r * Math.cos(an)), K.scl(e2, f * r * Math.sin(an))));
        const w = K.sub(q, a), along = K.dot(w, u), dist = K.len(K.sub(w, K.scl(u, along)));
        if (dist < R + gap) return false;
      }
      return true;
    };
    let lo = 0, hi = tMax;
    if (!ok(hi)) return tMax;
    for (let i = 0; i < 40; i++) { const mid = (lo + hi) / 2; if (ok(mid)) hi = mid; else lo = mid; }
    return hi;
  }
  /* flat end cap that plugs into a bore: a plate (with connector bores) and a spigot ring with two radial
     O-ring grooves. zf: face of the tube end; dir +1 caps the z1 end (plate beyond zf), -1 the z0 end.
     holes: [[x, y, r]] through the plate. Returns the z of the plate's outer face. */
  function flatCap(c, name, ri, ro, tc, zf, dir, holes, m, o = {}) {
    const sp = Math.max(o.sp || 22, 22), gw = 4.8, gd = 2.9, sin = ri - (o.ring || 7);  // two grooves need 19.6 mm plus a land
    const z0 = dir > 0 ? zf : zf - tc, z1 = dir > 0 ? zf + tc : zf;
    P(c, name, ext(circ(ro), holes.map(h => circ(h[2], h[0], h[1])), z0, z1), o.mat || 'ti5', m, { shell: true, note: o.capNote || 'Flat end cap: thickness from plate bending, t = a·√(1.24·p/σ) at 1.5 x the 6,000 m pressure' });
    const prof = [[sin, -sp], [ri, -sp], [ri, -sp + 4], [ri - gd, -sp + 4], [ri - gd, -sp + 4 + gw], [ri, -sp + 4 + gw], [ri, -sp + 10 + gw], [ri - gd, -sp + 10 + gw], [ri - gd, -sp + 10 + 2 * gw], [ri, -sp + 10 + 2 * gw], [ri, 0], [sin, 0]];
    P(c, name + ': spigot', rev(prof.map(q => [q[0], zf + dir * q[1]])), o.mat || 'ti5', m, { shell: true, hide: true, note: 'Spigot with two radial O-ring grooves: one seals, the second backs it up' });
    return dir > 0 ? z1 : z0;
  }
  /* small cylindrical pressure housing with flat caps, axis along local z from 0 to L in frame m.
     c0 / c1: connectors [[x, y, shank r, name, pins]] on the z0 / z1 cap; h0 / h1: extra plate holes [[x, y, r]]. */
  function fhousing(c, o) {
    const { ri, t, L } = o, ro = ri + t, m = o.m || I();
    const tc0 = o.tc0 || o.tc || Math.ceil(0.37 * ri + 2), tc1 = o.tc1 || o.tc || Math.ceil(0.37 * ri + 2);
    P(c, o.tubeName || 'Housing tube', tube(ri, ro, L, 0), o.mat || 'ti5', m, { shell: true, note: o.tubeNote || `Titanium tube ${2 * ro} x ${t} mm; hoop stress p·r/t = ${(61.2 * (ri + t / 2) / t).toFixed(0)} MPa at 6,000 m` });
    const c0 = o.c0 || [], c1 = o.c1 || [];
    const zb = flatCap(c, o.cap0 || 'Bottom cap', ri, ro, tc0, 0, -1, c0.map(h => [h[0], h[1], h[2]]).concat(o.h0 || []), m, o);
    const zt = flatCap(c, o.cap1 || 'Top cap', ri, ro, tc1, L, 1, c1.map(h => [h[0], h[1], h[2]]).concat(o.h1 || []), m, o);
    for (const h of c0) bulkhead(c, h[3], M(m, T(h[0], h[1], zb), RX(PI)), tc0, h[2], { pins: h[4], int: true });
    for (const h of c1) bulkhead(c, h[3], M(m, T(h[0], h[1], zt)), tc1, h[2], { pins: h[4], int: true });
    if (o.env !== false) env(c, cyl(ro, zt - zb, zb), m);
    return { zb, zt, ri, ro, tc0, tc1, sp: o.sp || 22 };
  }
  /* circuit board with components. Board in its local x-y plane, components on +z. m places it. */
  function pcb(c, name, w, h, m, o = {}) {
    P(c, name, ext(rrect(w, h, 3), (o.holes || []).map(q => circ(q[2], q[0], q[1])), 0, 1.6), 'fr4', m, { int: o.int !== false, note: o.note || 'Conformal-coated FR-4 circuit board' });
    const chips = o.chips || [[0, 0, Math.min(w, h) * 0.35, Math.min(w, h) * 0.35, 3]];
    chips.forEach((q, k) => P(c, name + (k ? ` component ${k + 1}` : ' main IC'), K.box(q[2], q[3], q[4], q[0], q[1], 1.6 + q[4] / 2), 'chip', m, { int: o.int !== false, hide: true }));
    if (o.sink) P(c, name + ': heat sink', K.box(o.sink[0], o.sink[1], o.sink[2], o.sink[3] || 0, o.sink[4] || 0, 1.6 + 3 + o.sink[2] / 2), 'al6061', m, { int: o.int !== false, note: 'Aluminium heat sink; conducts heat to the housing wall through a thermal pad' });
  }
  // generic rectangular box part, centred at (x,y,z) in frame m
  const bx = (c, name, sx, sy, sz, x, y, z, mat, m, o) => P(c, name, K.box(sx, sy, sz, x, y, z), mat, m, o);
  // frame tube between two points
  function member(c, name, a, b, o = {}) {
    const L = LAYOUT, r = o.r || L.tube[0], ri = o.ri === undefined ? L.tube[1] : o.ri;
    const d = K.nrm(K.sub(b, a)), a2 = K.add(a, K.scl(d, o.t0 || 0)), b2 = K.sub(b, K.scl(d, o.t1 || 0)), len = K.len(K.sub(b2, a2));
    return P(c, name, ri > 0 ? tube(ri, r, len) : cyl(r, len), o.mat || 'ti2', K.between(a2, b2), o);
  }
  // hollow box (four walls as one extrusion plus two end plates) so parts can sit inside it without overlapping
  function hbox(c, name, sx, sy, sz, w, x, y, z, mat, m, o = {}) {
    P(c, name, ext(rrect(sx, sy, Math.min(4, w)), [rrect(sx - 2 * w, sy - 2 * w, 0)], -sz / 2 + w, sz / 2 - w), mat, M(m || I(), T(x, y, z)), o);
    P(c, name + ': end plate A', K.box(sx, sy, w, 0, 0, -sz / 2 + w / 2), mat, M(m || I(), T(x, y, z)), Object.assign({}, o, { hide: true }));
    P(c, name + ': end plate B', K.box(sx, sy, w, 0, 0, sz / 2 - w / 2), mat, M(m || I(), T(x, y, z)), Object.assign({}, o, { hide: true }));
  }
  // ring of socket-head cap screws
  function screws(c, name, n, R, d, L, m, o = {}) {
    for (let k = 0; k < n; k++) {
      const a = (o.a0 || 0) + 2 * PI * k / n;
      P(c, `${name} ${k + 1}`, turned([[0, d * 0.8], [d, d / 2], [d + L]]), o.mat || 'ti5', M(m, T(R * Math.cos(a), R * Math.sin(a), 0), o.flip ? RX(PI) : I()), { hide: true, note: o.note || `M${Math.round(d)} socket-head cap screw, titanium Grade 5` });
    }
  }

  /* polyline with every corner replaced by a circular bend of radius R (for tubes and cables swept along it) */
  function filletPath(pts, R = 20, n = 6) {
    const out = [pts[0]];
    for (let k = 1; k < pts.length - 1; k++) {
      const a = pts[k - 1], b = pts[k], c = pts[k + 1];
      const u = K.nrm(K.sub(a, b)), v = K.nrm(K.sub(c, b));
      const th = Math.acos(Math.max(-1, Math.min(1, K.dot(u, v))));
      if (th > PI - 1e-3) { out.push(b); continue; }   // straight through
      const lim = Math.min(K.len(K.sub(a, b)), K.len(K.sub(c, b))) * 0.49;
      const tt = Math.min(R / Math.tan(th / 2), lim), Rr = tt * Math.tan(th / 2);
      const p1 = K.add(b, K.scl(u, tt)), p2 = K.add(b, K.scl(v, tt));
      const cen = K.add(b, K.scl(K.nrm(K.add(u, v)), Rr / Math.sin(th / 2)));
      const e1 = K.sub(p1, cen), e2 = K.sub(p2, cen), ph = PI - th;
      for (let j = 0; j <= n; j++) {
        const s = j / n, w1 = Math.sin((1 - s) * ph) / Math.sin(ph), w2 = Math.sin(s * ph) / Math.sin(ph);
        out.push(K.add(cen, K.add(K.scl(e1, w1), K.scl(e2, w2))));
      }
    }
    out.push(pts[pts.length - 1]);
    return out;
  }
  // tube or cable along a polyline with bends: r radius, R bend radius. Points in the frame the part is placed in.
  const pipe = (pts, r, R = 4 * r, sides = 12) => K.sweep(filletPath(pts, R), r, sides, false);
  // grid of rounded slots (perforation) centred on (cx, cy), as hole loops for ext()
  function slots(cx, cy, w, h, nx, ny, sw, sh) {
    const H = [];
    for (let i = 0; i < nx; i++) for (let j = 0; j < ny; j++) {
      const x = cx - w / 2 + w * (i + 0.5) / nx, y = cy - h / 2 + h * (j + 0.5) / ny;
      H.push(rrect(sw, sh, Math.min(sw, sh) / 2 - 0.01, x, y));
    }
    return H;
  }

  /* titanium housing with a sapphire flat port. Local frame: axis along z, the window face at z = 0 looks along -z.
     o: ri, t, L (tube), rw (window radius), tw (window thickness), ra (clear aperture radius), sh (shoulder),
     conn: [[x, y, s, name, pins]] wet-mate connectors on the back cap, or pig: [x, y, s, name] for a moulded pigtail */
  function portHousing(c, pre, m, o) {
    const ri = o.ri, ro = ri + o.t, d1 = o.tw + 2, zc = d1 + (o.sh || 9), sp = 20, gw = 4.8, gd = 2.9, sin = ri - 7, rcb = o.rw + 0.4;
    const prof = [[o.ra, d1], [rcb, d1], [rcb, 0], [ro, 0], [ro, zc], [ri, zc], [ri, zc + 4], [ri - gd, zc + 4], [ri - gd, zc + 4 + gw], [ri, zc + 4 + gw],
      [ri, zc + 10 + gw], [ri - gd, zc + 10 + gw], [ri - gd, zc + 10 + 2 * gw], [ri, zc + 10 + 2 * gw], [ri, zc + sp], [sin, zc + sp], [sin, zc], [o.ra, zc]];
    const sig = (61.2 * 1.24 * Math.pow((o.ra + o.rw) / 2, 2) / (o.tw * o.tw)).toFixed(0);
    P(c, pre + 'window cap', rev(prof), 'ti5', m, { shell: true, note: `Titanium window cap: the sapphire sits in a counterbore on a ${o.sh || 9} mm shoulder, so sea pressure pushes it onto its seat; spigot with two radial O-rings` });
    P(c, pre + 'sapphire window', cyl(o.rw, o.tw, 2), 'sapph', m, { shell: true, note: `Sapphire flat port Ø${2 * o.rw} x ${o.tw} mm, clear aperture Ø${2 * o.ra}; bending stress about ${sig} MPa at 6,000 m, a factor of about ${(700 / sig).toFixed(1)} on its 700 MPa strength` });
    P(c, pre + 'window retaining ring', tube(o.rw - 3, o.rw, 1.6, 0.2), 'ti5', m, { hide: true, note: 'Spiral retaining ring: holds the window at the surface; at depth the sea holds it' });
    P(c, pre + 'housing tube', tube(ri, ro, o.L, zc), o.mat || 'ti5', m, { shell: true, note: o.tubeNote || `Titanium Grade 5 tube Ø${2 * ro} x ${o.t} mm; hoop stress p·r/t = ${(61.2 * (ri + o.t / 2) / o.t).toFixed(0)} MPa at 6,000 m` });
    const tc = o.tc || Math.ceil(0.37 * ri + 2), conn = o.conn || [], pig = o.pig;
    const holes = conn.map(h => [h[0], h[1], h[2]]).concat(pig ? [[pig[0], pig[1], pig[2] + 0.3]] : []);
    const zt = flatCap(c, pre + 'back cap', ri, ro, tc, zc + o.L, 1, holes, m);
    for (const h of conn) bulkhead(c, pre + h[3], M(m, T(h[0], h[1], zt)), tc, h[2], { pins: h[4] || 8, int: true });
    if (pig) pigtail(c, pre + pig[3], M(m, T(pig[0], pig[1], zt)), tc, pig[2], { len: 40 });
    env(c, cyl(ro, zt, 0), m);
    return { zc, zt, ro, ri, tc, sin };
  }

  // build everything (builders are registered by the other model files in load order)
  function build(over = {}) {
    Object.assign(LAYOUT, over);
    M_.comps.length = 0;
    for (const b of M_.builders) b(M_);
    // number parts within each component
    for (const c of M_.comps) c.parts.forEach((p, i) => { p.idx = i; p.id = `${c.pn}-${String(i + 1).padStart(3, '0')}`; });
    return M_.comps;
  }

  Object.assign(M_, { C, P, lump, oil, env, at, fx, fxF, fy, fz, fd, wall, domeCap, envCyl, plate, bulkhead, pigtail, compCup, clearT, flatCap, fhousing, pcb, bx, hbox, member, screws, filletPath, pipe, slots, portHousing, build });
})(typeof self !== 'undefined' ? self : globalThis);
