/* Axisymmetric finite elements for the pressure housings: 8-node serendipity quadrilaterals (Q8) in (r, z),
   3 x 3 Gauss integration, sea pressure as consistent edge loads, banded Cholesky solver, nodal stress
   recovery. Checked against the exact Lamé solutions for a thick cylinder and a thick sphere (validate()).
   Units: mm, MPa (N/mm2). Loads and stiffness are per radian of circumference (the 2π cancels). */
(function (root, factory) {
  const node = typeof module === 'object' && module.exports;
  const api = factory();
  if (node) module.exports = api; else (root.RTK3 = root.RTK3 || {}).FEA = api;
})(typeof self !== 'undefined' ? self : this, function () {
  'use strict';
  const P6000 = 61.2;                                  // MPa design pressure at 6,000 m (dossier value)
  const NC = [[-1, -1], [1, -1], [1, 1], [-1, 1], [0, -1], [1, 0], [0, 1], [-1, 0]];
  function shape(x, e) {
    const N = new Float64Array(8), dx = new Float64Array(8), de = new Float64Array(8);
    for (let i = 0; i < 4; i++) {
      const [a, b] = NC[i];
      N[i] = 0.25 * (1 + a * x) * (1 + b * e) * (a * x + b * e - 1);
      dx[i] = 0.25 * a * (1 + b * e) * (2 * a * x + b * e);
      de[i] = 0.25 * b * (1 + a * x) * (a * x + 2 * b * e);
    }
    for (let i = 4; i < 8; i++) {
      const [a, b] = NC[i];
      if (a === 0) { N[i] = 0.5 * (1 - x * x) * (1 + b * e); dx[i] = -x * (1 + b * e); de[i] = 0.5 * b * (1 - x * x); }
      else { N[i] = 0.5 * (1 + a * x) * (1 - e * e); dx[i] = 0.5 * a * (1 - e * e); de[i] = -e * (1 + a * x); }
    }
    return { N, dx, de };
  }
  const g = Math.sqrt(0.6), G3 = [[-g, 5 / 9], [0, 8 / 9], [g, 5 / 9]];
  function Dmat(E, nu) {
    const c = E / ((1 + nu) * (1 - 2 * nu));
    return [[c * (1 - nu), c * nu, c * nu, 0], [c * nu, c * (1 - nu), c * nu, 0], [c * nu, c * nu, c * (1 - nu), 0], [0, 0, 0, c * (1 - 2 * nu) / 2]];
  }
  // shape-function derivatives in (r, z) at natural point (x, e) of an element with node coordinates xy
  function geo(xy, x, e) {
    const s = shape(x, e);
    let J00 = 0, J01 = 0, J10 = 0, J11 = 0, r = 0, z = 0;
    for (let i = 0; i < 8; i++) { J00 += s.dx[i] * xy[i][0]; J01 += s.dx[i] * xy[i][1]; J10 += s.de[i] * xy[i][0]; J11 += s.de[i] * xy[i][1]; r += s.N[i] * xy[i][0]; z += s.N[i] * xy[i][1]; }
    const det = J00 * J11 - J01 * J10, dr = new Float64Array(8), dz = new Float64Array(8);
    for (let i = 0; i < 8; i++) { dr[i] = (J11 * s.dx[i] - J01 * s.de[i]) / det; dz[i] = (-J10 * s.dx[i] + J00 * s.de[i]) / det; }
    return { N: s.N, dr, dz, det, r, z };
  }
  // strains [er, ez, et, grz] from element displacements ue (16) at a point; et = du/dr on the axis
  function strain(G, ue) {
    let er = 0, ez = 0, et = 0, grz = 0;
    for (let i = 0; i < 8; i++) { const u = ue[2 * i], w = ue[2 * i + 1]; er += G.dr[i] * u; ez += G.dz[i] * w; et += G.N[i] * u; grz += G.dz[i] * u + G.dr[i] * w; }
    et = G.r > 1e-9 ? et / G.r : er;
    return [er, ez, et, grz];
  }

  /* structured mesh ruled between an inner and an outer boundary curve, both parameterised by s in [0, 1].
     ns elements along s, nt through the wall; nodes numbered s-major so the band stays narrow.
     Boundary edges are kept by side: inner (j = 0), outer, start (s = 0) and end (s = 1). */
  function ruled(inner, outer, ns, nt) {
    const id = new Int32Array((2 * ns + 1) * (2 * nt + 1)).fill(-1), nodes = [], ij = [];
    for (let i = 0; i <= 2 * ns; i++) for (let j = 0; j <= 2 * nt; j++) {
      if (i % 2 === 1 && j % 2 === 1) continue;
      const s = i / (2 * ns), a = inner(s), b = outer(s), f = j / (2 * nt);
      id[i * (2 * nt + 1) + j] = nodes.length; nodes.push([a[0] + f * (b[0] - a[0]), a[1] + f * (b[1] - a[1])]); ij.push([i, j]);
    }
    const n = (i, j) => id[i * (2 * nt + 1) + j], elems = [], edges = { inner: [], outer: [], start: [], end: [] };
    for (let e = 0; e < ns; e++) for (let k = 0; k < nt; k++) {
      const i0 = 2 * e, j0 = 2 * k;
      elems.push([n(i0, j0), n(i0 + 2, j0), n(i0 + 2, j0 + 2), n(i0, j0 + 2), n(i0 + 1, j0), n(i0 + 2, j0 + 1), n(i0 + 1, j0 + 2), n(i0, j0 + 1)]);
      const el = elems.length - 1;
      if (k === 0) edges.inner.push({ el, nodes: [n(i0, j0), n(i0 + 1, j0), n(i0 + 2, j0)] });
      if (k === nt - 1) edges.outer.push({ el, nodes: [n(i0, j0 + 2), n(i0 + 1, j0 + 2), n(i0 + 2, j0 + 2)] });
      if (e === 0) edges.start.push({ el, nodes: [n(i0, j0), n(i0, j0 + 1), n(i0, j0 + 2)] });
      if (e === ns - 1) edges.end.push({ el, nodes: [n(i0 + 2, j0), n(i0 + 2, j0 + 1), n(i0 + 2, j0 + 2)] });
    }
    const line = j => { const out = []; for (let i = 0; i <= 2 * ns; i++) { const q = n(i, j); if (q >= 0) out.push(q); } return out; };
    return { nodes, elems, ij, ns, nt, edges, load: ['outer'], fix: () => 0, line, at: n };
  }

  /* ---------- geometries ---------- */
  // cylinder (half length Lh from the symmetry plane to the dome centre) closed by a hemispherical head of the same wall
  function capsule(o) {
    const { ri, t, Lh } = o, ro = ri + t, rm = ri + t / 2, arc = Math.PI / 2 * rm;
    const curve = R => u => { if (u <= 0) return [R, Lh * (1 + u)]; const ph = Math.PI / 2 * u; return [R * Math.cos(ph), Lh + R * Math.sin(ph)]; };
    const h = o.h || t / 3, nt = o.nt || 6, nc = Math.ceil(Lh / h), nd = Math.ceil(arc / h), sJ = nc / (nc + nd);
    // u runs -1..0 along the cylinder and 0..1 round the dome, so a node column falls exactly on the junction
    const map = s => (s <= sJ ? s / sJ - 1 : (s - sJ) / (1 - sJ));
    const m = ruled(s => curve(ri)(map(s)), s => curve(ro)(map(s)), nc + nd, nt);
    m.kind = 'capsule'; m.o = o; m.iJ = 2 * nc;                       // node column on the junction
    m.fix = q => (m.ij[q][0] === 0 ? 2 : 0);                          // symmetry plane at mid-length: u_z = 0
    m.where = q => {
      const [i, j] = m.ij[q], wall = j === 0 ? 'inner wall' : j === 2 * nt ? 'outer wall' : 'mid-wall';
      if (i <= m.iJ) { const d = (m.iJ - i) / (2 * nc) * Lh; return d < 0.5 ? `${wall}, at the cylinder-to-dome junction` : `${wall} of the cylinder, ${d.toFixed(0)} mm from the junction`; }
      const ph = (i - m.iJ) / (2 * nd) * 90; return `${wall} of the dome, ${ph.toFixed(0)}° from the junction`;
    };
    return m;
  }
  /* flat end plate resting on the end face of its tube (the real fhousing caps are separate plates with an O-ring spigot):
     plate radius R, thickness tc, supported (u_z = 0, free to slide radially) on the land a..R, sea pressure on top and rim */
  function endPlate(o) {
    const { R, tc, a } = o, nt = o.nt || 8, ns = o.ns || Math.ceil(R / (tc / nt) / 1.5);
    const m = ruled(s => [R * (1 - s), 0], s => [R * (1 - s), tc], ns, nt);
    m.kind = 'plate'; m.o = o; m.load = ['outer', 'start'];
    m.fix = q => (m.ij[q][1] === 0 && m.nodes[q][0] >= a - 1e-6 ? 2 : 0);
    m.where = q => { const [r, z] = m.nodes[q]; return `${z < 1e-6 ? 'inside (bottom) face' : z > tc - 1e-6 ? 'sea (top) face' : 'mid-thickness'}, r = ${r.toFixed(0)} mm${Math.abs(r - a) < 1.5 * tc / nt ? ' (edge of the bearing land)' : r < 1e-6 ? ' (centre)' : ''}`; };
    return m;
  }
  // validation pieces: a slice of a long thick cylinder (plane strain) and a quarter of a thick sphere
  function ring(o) {
    const h = o.h || 10, m = ruled(s => [o.ri, h * s], s => [o.ro, h * s], o.ns || 2, o.nt || 8);
    m.kind = 'ring'; m.fix = q => (m.ij[q][0] === 0 || m.ij[q][0] === 2 * m.ns ? 2 : 0);
    return m;
  }
  function shell(o) {
    const c = R => s => [R * Math.cos(Math.PI / 2 * s), R * Math.sin(Math.PI / 2 * s)];
    const m = ruled(c(o.ri), c(o.ro), o.ns || 60, o.nt || 8);
    m.kind = 'sphere'; m.o = o; m.fix = q => (m.ij[q][0] === 0 ? 2 : 0);
    m.where = q => { const j = m.ij[q][1]; return j === 0 ? 'inner wall (uniform all round)' : j === 2 * m.nt ? 'outer wall' : 'mid-wall'; };
    return m;
  }

  /* ---------- solve ---------- */
  function solve(m, o) {
    const { E, nu, p } = o, D = Dmat(E, nu), nn = m.nodes.length, N = 2 * nn;
    let bw = 0;
    for (const el of m.elems) { let lo = Infinity, hi = -Infinity; for (const q of el) { lo = Math.min(lo, q); hi = Math.max(hi, q); } bw = Math.max(bw, 2 * (hi - lo) + 1); }
    const W = bw + 1, A = new Float64Array(N * W), F = new Float64Array(N);
    const xyOf = el => el.map(q => m.nodes[q]);
    for (const el of m.elems) {
      const xy = xyOf(el), Ke = new Float64Array(256);
      for (const [x, wx] of G3) for (const [e, we] of G3) {
        const G = geo(xy, x, e), w = Math.abs(G.det) * G.r * wx * we;
        const B = [new Float64Array(16), new Float64Array(16), new Float64Array(16), new Float64Array(16)];
        for (let i = 0; i < 8; i++) { B[0][2 * i] = G.dr[i]; B[1][2 * i + 1] = G.dz[i]; B[2][2 * i] = G.N[i] / G.r; B[3][2 * i] = G.dz[i]; B[3][2 * i + 1] = G.dr[i]; }
        const DB = [0, 1, 2, 3].map(a => { const row = new Float64Array(16); for (let k = 0; k < 16; k++) row[k] = D[a][0] * B[0][k] + D[a][1] * B[1][k] + D[a][2] * B[2][k] + D[a][3] * B[3][k]; return row; });
        for (let a = 0; a < 16; a++) for (let b = a; b < 16; b++) Ke[a * 16 + b] += w * (B[0][a] * DB[0][b] + B[1][a] * DB[1][b] + B[2][a] * DB[2][b] + B[3][a] * DB[3][b]);
      }
      for (let a = 0; a < 16; a++) for (let b = a; b < 16; b++) {
        let I = 2 * el[a >> 1] + (a & 1), J = 2 * el[b >> 1] + (b & 1);
        if (J < I) { const tt = I; I = J; J = tt; }
        A[I * W + (J - I)] += Ke[a * 16 + b];
      }
    }
    // sea pressure on the loaded sides: traction -p n (n outward), consistent loads with quadratic edge functions
    for (const side of m.load) for (const ed of m.edges[side]) {
      const xy = ed.nodes.map(q => m.nodes[q]), el = m.elems[ed.el], cen = [0, 0];
      for (const q of el.slice(0, 4)) { cen[0] += m.nodes[q][0] / 4; cen[1] += m.nodes[q][1] / 4; }
      for (const [t, w] of G3) {
        const L = [t * (t - 1) / 2, 1 - t * t, t * (t + 1) / 2], dL = [t - 0.5, -2 * t, t + 0.5];
        let r = 0, z = 0, dr = 0, dz = 0;
        for (let k = 0; k < 3; k++) { r += L[k] * xy[k][0]; z += L[k] * xy[k][1]; dr += dL[k] * xy[k][0]; dz += dL[k] * xy[k][1]; }
        let nr = dz, nz = -dr;                                   // |n| = |dx/dt|, so the edge Jacobian is built in
        if (nr * (r - cen[0]) + nz * (z - cen[1]) < 0) { nr = -nr; nz = -nz; }
        for (let k = 0; k < 3; k++) { F[2 * ed.nodes[k]] += -p * nr * r * L[k] * w; F[2 * ed.nodes[k] + 1] += -p * nz * r * L[k] * w; }
      }
    }
    // supports: geometry-specific (symmetry planes, bearing land) plus the axis (u_r = 0)
    const fixed = [];
    for (let q = 0; q < nn; q++) { const f = m.fix(q); if (f & 1 || m.nodes[q][0] < 1e-9) fixed.push(2 * q); if (f & 2) fixed.push(2 * q + 1); }
    for (const d of fixed) {
      for (let k = 0; k <= bw; k++) A[d * W + k] = 0;
      for (let i = Math.max(0, d - bw); i < d; i++) A[i * W + (d - i)] = 0;
      A[d * W] = 1; F[d] = 0;
    }
    // banded Cholesky, in place: A = U^T U
    for (let i = 0; i < N; i++) {
      let s = A[i * W];
      for (let k = Math.max(0, i - bw); k < i; k++) { const u = A[k * W + (i - k)]; s -= u * u; }
      if (!(s > 0)) throw new Error('stiffness matrix not positive definite at dof ' + i);
      const d = Math.sqrt(s); A[i * W] = d;
      const jMax = Math.min(N - 1, i + bw);
      for (let j = i + 1; j <= jMax; j++) {
        let v = A[i * W + (j - i)];
        for (let k = Math.max(0, j - bw); k < i; k++) v -= A[k * W + (i - k)] * A[k * W + (j - k)];
        A[i * W + (j - i)] = v / d;
      }
    }
    const y = new Float64Array(N), u = new Float64Array(N);
    for (let i = 0; i < N; i++) { let v = F[i]; for (let k = Math.max(0, i - bw); k < i; k++) v -= A[k * W + (i - k)] * y[k]; y[i] = v / A[i * W]; }
    for (let i = N - 1; i >= 0; i--) { let v = y[i]; const jMax = Math.min(N - 1, i + bw); for (let j = i + 1; j <= jMax; j++) v -= A[i * W + (j - i)] * u[j]; u[i] = v / A[i * W]; }
    // nodal stresses: evaluated at each element's nodes and averaged
    const S = Array.from({ length: nn }, () => [0, 0, 0, 0]), cnt = new Float64Array(nn);
    for (const el of m.elems) {
      const xy = xyOf(el), ue = new Float64Array(16);
      for (let i = 0; i < 8; i++) { ue[2 * i] = u[2 * el[i]]; ue[2 * i + 1] = u[2 * el[i] + 1]; }
      for (let i = 0; i < 8; i++) {
        const G = geo(xy, NC[i][0], NC[i][1]), eps = strain(G, ue), q = el[i];
        for (let a = 0; a < 4; a++) S[q][a] += D[a][0] * eps[0] + D[a][1] * eps[1] + D[a][2] * eps[2] + D[a][3] * eps[3];
        cnt[q]++;
      }
    }
    const st = S.map((s, q) => {
      const [sr, sz, sth, trz] = s.map(v => v / cnt[q]);
      return { sr, sz, st: sth, trz, vm: Math.sqrt(0.5 * ((sr - sz) ** 2 + (sz - sth) ** 2 + (sth - sr) ** 2) + 3 * trz * trz) };
    });
    let iMax = 0; st.forEach((s, q) => { if (s.vm > st[iMax].vm) iMax = q; });
    return { u, st, bw, dof: N, elems: m.elems.length, nodes: nn, vmMax: st[iMax].vm, at: m.nodes[iMax], iMax };
  }

  /* ---------- closed forms ---------- */
  const lameCyl = (ri, ro, p, r) => { const A = -p * ro * ro / (ro * ro - ri * ri); return { sr: A * (1 - ri * ri / (r * r)), st: A * (1 + ri * ri / (r * r)), sz: A }; };
  const lameSph = (ri, ro, p, r) => { const A = -p * ro ** 3 / (ro ** 3 - ri ** 3); return { sr: A * (1 - ri ** 3 / r ** 3), st: A * (1 + ri ** 3 / (2 * r ** 3)) }; };
  // elastic buckling of a cylinder between stiff ends (Windenburg-Trilling form of the von Mises solution), MPa
  const buckleCyl = (E, nu, t, Dm, L) => 2.42 * E * Math.pow(t / Dm, 2.5) / (Math.pow(1 - nu * nu, 0.75) * (L / Dm - 0.45 * Math.sqrt(t / Dm)));
  const buckleSph = (E, nu, t, r) => 2 * E * (t / r) ** 2 / Math.sqrt(3 * (1 - nu * nu));   // classical; multiply by a knock-down
  const vmOf = s => Math.sqrt(0.5 * ((s.sr - s.sz) ** 2 + (s.sz - s.st) ** 2 + (s.st - s.sr) ** 2) + 3 * (s.trz || 0) ** 2);

  // FEA against Lamé: hoop and radial stress at the inner and outer wall, % error
  function validate(o = { E: 113800, nu: 0.342, p: P6000 }) {
    const out = [];
    const cyl = { ri: 115, ro: 131.7 }, mc = ring(cyl), rc = solve(mc, o);
    const cn = 'Thick cylinder slice (plane strain), ri 115, ro 131.7';
    for (const [lbl, j] of [['inner wall', 0], ['outer wall', 2 * mc.nt]]) {
      const q = mc.line(j)[0], r = mc.nodes[q][0], ex = lameCyl(cyl.ri, cyl.ro, o.p, r);
      out.push({ case: cn, where: lbl, what: 'hoop', fea: rc.st[q].st, exact: ex.st });
      out.push({ case: cn, where: lbl, what: 'radial', fea: rc.st[q].sr, exact: ex.sr, abs: true });
    }
    const sph = { ri: 203, ro: 215.7 }, ms = shell(sph), rs = solve(ms, o), sn = 'Thick sphere, ri 203, ro 215.7';
    for (const [lbl, j] of [['inner wall', 0], ['outer wall', 2 * ms.nt]]) {
      const line = ms.line(j), q = line[Math.floor(line.length / 3)], r = Math.hypot(ms.nodes[q][0], ms.nodes[q][1]), ex = lameSph(sph.ri, sph.ro, o.p, r);
      const s = rs.st[q], ph = Math.atan2(ms.nodes[q][1], ms.nodes[q][0]);   // meridional and radial stress from the r-z tensor
      const smer = s.sr * Math.sin(ph) ** 2 + s.sz * Math.cos(ph) ** 2 - 2 * s.trz * Math.sin(ph) * Math.cos(ph);
      const srad = s.sr * Math.cos(ph) ** 2 + s.sz * Math.sin(ph) ** 2 + 2 * s.trz * Math.sin(ph) * Math.cos(ph);
      out.push({ case: sn, where: lbl, what: 'hoop', fea: s.st, exact: ex.st });
      out.push({ case: sn, where: lbl, what: 'meridional', fea: smer, exact: ex.st });
      out.push({ case: sn, where: lbl, what: 'radial', fea: srad, exact: ex.sr, abs: true });
    }
    for (const r of out) r.err = r.abs ? Math.abs(r.fea - r.exact) / o.p * 100 : (r.fea - r.exact) / Math.abs(r.exact) * 100;
    return out;
  }

  /* ---------- the vehicle's housings ---------- */
  const CASES = [
    { key: 'sphere', name: 'Main control sphere', pn: 'RTK-210', mat: 'ti23', geo: { kind: 'sphere', ri: 203, ro: 215.7 },
      note: 'Two Ti-6Al-4V ELI hemispheres, 406 mm bore, 12.7 mm wall. Modelled as a complete sphere: the equatorial joint is lapped flat and the sea presses it shut, and the pole plate sits on a shoulder.' },
    { key: 'sci', name: 'Laser-spectroscopy housing', pn: 'RTK-220', mat: 'ti23', geo: { kind: 'capsule', ri: 115, t: 16.7, Lh: 385, Lb: 750 },
      note: 'Ti-6Al-4V ELI tube, 230 mm bore, 16.7 mm wall, 750 mm long, with hemispherical caps of the same wall. Modelled as one piece (cap bonded to tube). That is the stiffer and more severe case at the junction: the real spigot joint can slide a little and sheds some of the bending.' },
    { key: 'ms', name: 'Mass-spectrometer housing', pn: 'RTK-230', mat: 'ti23', geo: { kind: 'capsule', ri: 85, t: 12.8, Lh: 310, Lb: 600 },
      note: 'Ti-6Al-4V ELI tube, 170 mm bore, 12.8 mm wall, 600 mm long, hemispherical caps. Modelled the same way as the laser-spectroscopy housing.' },
    { key: 'insCap', name: 'Inertial navigation housing end plate', pn: 'RTK-510', mat: 'ti5', geo: { kind: 'plate', R: 113, tc: 38, a: 100 },
      note: 'Ti-6Al-4V flat cap, 226 mm across and 38 mm thick, resting on the 13 mm end face of its tube and free to slide on it. Modelled without the O-ring spigot under it and without the connector holes.' }
  ];
  function meshFor(gd) {
    if (gd.kind === 'sphere') return shell({ ri: gd.ri, ro: gd.ro, ns: 48, nt: 8 });
    if (gd.kind === 'capsule') return capsule({ ri: gd.ri, t: gd.t, Lh: gd.Lh, nt: 8, h: gd.t / 4 });
    if (gd.kind === 'plate') return endPlate({ R: gd.R, tc: gd.tc, a: gd.a, nt: 8 });
    throw new Error('unknown geometry ' + gd.kind);
  }
  /* run one housing at pressure p (default 6,000 m). MAT: the material table (E in GPa, sy in MPa) */
  function runCase(key, MAT, p = P6000) {
    const cs = CASES.find(c => c.key === key), mt = MAT[cs.mat], E = mt.E * 1000, nu = mt.nu, gd = cs.geo;
    const t0 = Date.now(), m = meshFor(gd), res = solve(m, { E, nu, p }), ms = Date.now() - t0;
    const out = { key, case: cs, mesh: m, res, ms, p, mat: mt, E, nu, checks: [], where: m.where(res.iMax) };
    out.sfYield = mt.sy / res.vmMax;
    const chk = (what, fea, ref, src) => out.checks.push({ what, fea, ref, src, err: (fea - ref) / Math.abs(ref) * 100 });
    if (gd.kind === 'sphere') {
      const q = m.line(0)[Math.floor(m.line(0).length / 2)], ex = lameSph(gd.ri, gd.ro, p, gd.ri);
      chk('Hoop stress, inner wall', res.st[q].st, ex.st, 'Lamé, thick sphere');
      chk('Von Mises stress, inner wall', res.st[q].vm, Math.abs(ex.st - ex.sr), 'Lamé, thick sphere');
      const t = gd.ro - gd.ri, rm = (gd.ri + gd.ro) / 2, pc = buckleSph(E, nu, t, rm);
      out.buckle = { classical: pc, knock: 0.3, design: 0.3 * pc, method: 'Classical elastic buckling of a sphere, 2E(t/r)²/√(3(1−ν²)), times a 0.3 knock-down for shape error' };
      out.membrane = { formula: 'Membrane stress at the mean radius, σ = −p·r/(2t)', value: -p * rm / (2 * t) };
      out.dDia = 2 * Math.hypot(res.u[2 * m.at(0, m.nt)], res.u[2 * m.at(0, m.nt) + 1]) * -1;
    } else if (gd.kind === 'capsule') {
      const q0 = m.at(0, 0), ex = lameCyl(gd.ri, gd.ri + gd.t, p, gd.ri);
      chk('Hoop stress at mid-length, inner wall', res.st[q0].st, ex.st, 'Lamé, thick cylinder');
      chk('Axial stress at mid-length, inner wall', res.st[q0].sz, ex.sz, 'End thrust, −p·ro²/(ro²−ri²)');
      chk('Von Mises stress at mid-length, inner wall', res.st[q0].vm, vmOf({ sr: ex.sr, st: ex.st, sz: ex.sz }), 'Lamé, thick cylinder');
      const qp = m.at(2 * m.ns, 0), es = lameSph(gd.ri, gd.ri + gd.t, p, gd.ri);
      chk('Hoop stress at the dome pole, inner wall', res.st[qp].st, es.st, 'Lamé, complete thick sphere (reference: the dome joins a cylinder, so about 1% apart)');
      const t = gd.t, Dm = 2 * gd.ri + t, pc = buckleCyl(E, nu, t, Dm, gd.Lb);
      out.buckle = { classical: pc, knock: 0.75, design: 0.75 * pc, method: `Elastic buckling of the cylinder between its stiff caps (Windenburg-Trilling, L = ${gd.Lb} mm), times a 0.75 knock-down` };
      out.membrane = { formula: 'Hoop stress at the mean radius, σθ = −p·r/t', value: -p * (gd.ri + t / 2) / t };
      // junction: the largest stress within one wall thickness (4 elements, 8 node columns) of the junction
      let jq = -1;
      for (let q = 0; q < m.nodes.length; q++) if (Math.abs(m.ij[q][0] - m.iJ) <= 8 && (jq < 0 || res.st[q].vm > res.st[jq].vm)) jq = q;
      out.junction = { vm: res.st[jq].vm, where: m.where(jq), ratio: res.st[jq].vm / res.st[q0].vm };
      out.dDia = 2 * res.u[2 * m.at(0, m.nt)];
    } else if (gd.kind === 'plate') {
      const qc = m.at(2 * m.ns, 0);
      const roark = a => 3 * (3 + nu) * p * a * a / (8 * gd.tc * gd.tc);
      chk('Radial stress at the centre, inside face', res.st[qc].sr, roark(gd.a), `Roark thin plate, simply supported at r = ${gd.a} (bore)`);
      chk('Radial stress at the centre, inside face', res.st[qc].sr, roark((gd.a + gd.R) / 2), `Roark thin plate, supported at r = ${((gd.a + gd.R) / 2).toFixed(1)} (mid-land)`);
      out.membrane = { formula: 'σ = 3(3+ν)·p·a²/(8t²), a = bore radius', value: roark(gd.a) };
      out.centreDefl = res.u[2 * qc + 1];
      out.centre = res.st[qc];
    }
    return out;
  }

  return { P6000, shape, geo, ruled, capsule, endPlate, ring, shell, solve, lameCyl, lameSph, buckleCyl, buckleSph, vmOf, validate, CASES, meshFor, runCase, Dmat };
});
