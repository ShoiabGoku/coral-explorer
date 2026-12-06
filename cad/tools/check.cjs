// Build the model in Node, check every solid's topology, report mass properties and interferences.
// usage: node check.cjs [--no-topo] [--no-clash] [--comp id] [--all] [--h mm]
// Interference: for every pair of parts whose boxes overlap, both surfaces are sampled densely inside the
// overlap box (default every 3 mm), each sample is pushed 0.6 mm into its own solid and tested inside the
// other solid; a hit only counts if the six neighbours 0.3 mm away are inside too (so touching faces pass).
const { RTK3 } = require('./load.cjs');
const S = require('../src/step.js');
const K = RTK3.K, MD = RTK3.MODEL, MS = RTK3.MASS, MAT = RTK3.MAT;
const args = process.argv.slice(2);
const opt = n => args.includes(n);
const val = (n, d) => (args.includes(n) ? args[args.indexOf(n) + 1] : d);
const t0 = Date.now();
const comps = MD.build();
console.log(`built ${comps.length} components, ${comps.reduce((s, c) => s + c.parts.length, 0)} parts in ${Date.now() - t0} ms`);

// ---------- topology ----------
let bad = 0;
if (!opt('--no-topo')) {
  for (const c of comps) for (const p of c.parts) {
    if (!MAT[p.mat]) { console.log('UNKNOWN MATERIAL', c.id, p.name, p.mat); bad++; continue; }
    let e;
    try { e = S.checkSolid(S.brep(p.shape, K.I()), p.name); } catch (err) { e = ['exception ' + err.message]; }
    const pr = K.props(p.shape);
    if (!(pr.V > 0) || !isFinite(pr.V)) e = (e || []).concat(['volume ' + pr.V]);
    if (e.length) { bad++; if (bad < 40) console.log('TOPO', c.id, '/', p.name, e.slice(0, 2).join(' | ')); }
  }
  console.log(bad ? `${bad} parts with topology problems` : 'all solids closed and consistently oriented');
}

// ---------- mass ----------
const A = MS.analyse(comps);
const f1 = v => v.toFixed(1);
console.log('\ncomponent                                   kg       L     wet kg   CG (FS, BL, WL)');
for (const r of A.rows) console.log(`${r.comp.pn} ${r.comp.name.slice(0, 34).padEnd(34)} ${f1(r.kg).padStart(7)} ${f1(r.L).padStart(7)} ${f1(r.wet).padStart(8)}   ${r.cg.map(v => v.toFixed(0)).join(', ')}`);
console.log(`\nTOTAL mass ${A.mass.toFixed(1)} kg, displacement ${A.disp.toFixed(1)} L, net buoyancy ${A.net.toFixed(1)} kg (all weights on)`);
console.log(`CG ${A.CG.map(f1).join(', ')}   CB ${A.CB.map(f1).join(', ')}   BG ${(A.CB[2] - A.CG[2]).toFixed(1)} mm`);
const st = MS.states(A);
for (const s of st.list) console.log(`  ${s.name.padEnd(44)} ${s.net >= 0 ? '+' : ''}${s.net.toFixed(1)} kg`);

// ---------- interference ----------
function inPoly(L, x, y) { let c = false; for (let i = 0, j = L.length - 1; i < L.length; j = i++) { const a = L[i], b = L[j]; if ((a[1] > y) !== (b[1] > y) && x < (b[0] - a[0]) * (y - a[1]) / (b[1] - a[1]) + a[0]) c = !c; } return c; }
function polyBox(L) { const b = [1e9, 1e9, -1e9, -1e9]; for (const p of L) { b[0] = Math.min(b[0], p[0]); b[1] = Math.min(b[1], p[1]); b[2] = Math.max(b[2], p[0]); b[3] = Math.max(b[3], p[1]); } return b; }
// point-in-solid in the part's own frame
function inside(shape) {
  if (shape.k === 'rev') {
    const loop = K.sampleLoop(shape.P, 64 / Math.PI), bb = polyBox(loop);
    return q => { const r = Math.hypot(q[0], q[1]); return r <= bb[2] && q[2] >= bb[1] && q[2] <= bb[3] && inPoly(loop, r, q[2]); };
  }
  if (shape.k === 'ext') {
    const O = K.sampleLoop(shape.O, 64 / Math.PI), H = shape.H.map(h => K.sampleLoop(h, 64 / Math.PI)), ob = polyBox(O), hb = H.map(polyBox);
    return q => {
      if (!(q[2] > shape.z0 && q[2] < shape.z1) || q[0] < ob[0] || q[0] > ob[2] || q[1] < ob[1] || q[1] > ob[3] || !inPoly(O, q[0], q[1])) return false;
      for (let k = 0; k < H.length; k++) { const b = hb[k]; if (q[0] >= b[0] && q[0] <= b[2] && q[1] >= b[1] && q[1] <= b[3] && inPoly(H[k], q[0], q[1])) return false; }
      return true;
    };
  }
  // closed mesh: parity of crossings of a +z ray, triangles bucketed on an xy grid
  const P = shape.p, I = shape.i, nt = I.length / 3;
  let x0 = 1e9, y0 = 1e9, x1 = -1e9, y1 = -1e9;
  for (let k = 0; k < P.length; k += 3) { x0 = Math.min(x0, P[k]); x1 = Math.max(x1, P[k]); y0 = Math.min(y0, P[k + 1]); y1 = Math.max(y1, P[k + 1]); }
  const g = Math.max(4, Math.sqrt((x1 - x0) * (y1 - y0) / Math.max(1, nt)) * 1.5), nx = Math.max(1, Math.ceil((x1 - x0) / g)), ny = Math.max(1, Math.ceil((y1 - y0) / g));
  const cells = new Array(nx * ny);
  const tri = new Float64Array(nt * 9);
  for (let t = 0; t < nt; t++) {
    for (let v = 0; v < 3; v++) for (let a = 0; a < 3; a++) tri[t * 9 + v * 3 + a] = P[I[3 * t + v] * 3 + a];
    const xs = [tri[t * 9], tri[t * 9 + 3], tri[t * 9 + 6]], ys = [tri[t * 9 + 1], tri[t * 9 + 4], tri[t * 9 + 7]];
    const i0 = Math.max(0, Math.floor((Math.min(...xs) - x0) / g)), i1 = Math.min(nx - 1, Math.floor((Math.max(...xs) - x0) / g));
    const j0 = Math.max(0, Math.floor((Math.min(...ys) - y0) / g)), j1 = Math.min(ny - 1, Math.floor((Math.max(...ys) - y0) / g));
    for (let i = i0; i <= i1; i++) for (let j = j0; j <= j1; j++) (cells[j * nx + i] || (cells[j * nx + i] = [])).push(t);
  }
  return q => {
    const px = q[0] + 1.2345e-5, py = q[1] + 2.3456e-5, pz = q[2];
    if (px < x0 || px > x1 || py < y0 || py > y1) return false;
    const list = cells[Math.min(ny - 1, Math.floor((py - y0) / g)) * nx + Math.min(nx - 1, Math.floor((px - x0) / g))];
    if (!list) return false;
    let n = 0;
    for (const t of list) {
      const o = t * 9, ax = tri[o], ay = tri[o + 1], bx = tri[o + 3], by = tri[o + 4], cx = tri[o + 6], cy = tri[o + 7];
      const d = (bx - ax) * (cy - ay) - (by - ay) * (cx - ax);
      if (Math.abs(d) < 1e-12) continue;
      const w1 = ((bx - px) * (cy - py) - (by - py) * (cx - px)) / d, w2 = ((cx - px) * (ay - py) - (cy - py) * (ax - px)) / d, w3 = 1 - w1 - w2;
      if (w1 < 0 || w2 < 0 || w3 < 0) continue;
      if (w1 * tri[o + 2] + w2 * tri[o + 5] + w3 * tri[o + 8] > pz) n++;
    }
    return (n & 1) === 1;
  };
}

if (!opt('--no-clash')) {
  const H0 = +val('--h', 3), CAP = 40000;
  const parts = [];
  for (const c of comps) for (const p of c.parts) {
    const mw = K.mul(c.m, p.m), t = K.tess(p.shape, 0.7), nt = t.i.length / 3;
    const W = new Float64Array(nt * 9), Nn = new Float64Array(nt * 3), Ar = new Float64Array(nt);
    const lo = [1e9, 1e9, 1e9], hi = [-1e9, -1e9, -1e9];
    for (let k = 0; k < nt; k++) {
      const v = [0, 1, 2].map(j => K.ap(mw, [t.p[3 * t.i[3 * k + j]], t.p[3 * t.i[3 * k + j] + 1], t.p[3 * t.i[3 * k + j] + 2]]));
      const vn = [0, 1, 2].map(j => K.ad(mw, [t.n[3 * t.i[3 * k + j]], t.n[3 * t.i[3 * k + j] + 1], t.n[3 * t.i[3 * k + j] + 2]]));
      let f = K.cross(K.sub(v[1], v[0]), K.sub(v[2], v[0]));
      const a = K.len(f) / 2; Ar[k] = a;
      if (a > 1e-12) { f = K.scl(f, 1 / (2 * a)); if (K.dot(f, K.add(K.add(vn[0], vn[1]), vn[2])) < 0) f = K.scl(f, -1); }
      for (let j = 0; j < 3; j++) for (let ax = 0; ax < 3; ax++) { W[k * 9 + j * 3 + ax] = v[j][ax]; lo[ax] = Math.min(lo[ax], v[j][ax]); hi[ax] = Math.max(hi[ax], v[j][ax]); }
      Nn[3 * k] = f[0]; Nn[3 * k + 1] = f[1]; Nn[3 * k + 2] = f[2];
    }
    parts.push({ c, p, mw, inv: K.inv(mw), W, Nn, Ar, nt, lo, hi, _in: null });
  }
  const inOf = q => q._in || (q._in = inside(q.p.shape));
  // samples of X's surface inside box, pushed 0.6 mm inward
  function samples(X, blo, bhi) {
    const tris = [];
    let area = 0;
    for (let k = 0; k < X.nt; k++) {
      if (X.Ar[k] < 1e-9) continue;
      const o = k * 9;
      let ok = true;
      for (let ax = 0; ax < 3 && ok; ax++) { const mn = Math.min(X.W[o + ax], X.W[o + 3 + ax], X.W[o + 6 + ax]), mx = Math.max(X.W[o + ax], X.W[o + 3 + ax], X.W[o + 6 + ax]); if (mx < blo[ax] || mn > bhi[ax]) ok = false; }
      if (ok) { tris.push(k); area += X.Ar[k]; }
    }
    const h = Math.max(H0, Math.sqrt(area / CAP)), out = [];
    for (const k of tris) {
      const o = k * 9, a = [X.W[o], X.W[o + 1], X.W[o + 2]], b = [X.W[o + 3], X.W[o + 4], X.W[o + 5]], c = [X.W[o + 6], X.W[o + 7], X.W[o + 8]];
      const n = [X.Nn[3 * k], X.Nn[3 * k + 1], X.Nn[3 * k + 2]];
      const m = Math.max(1, Math.ceil(Math.max(K.len(K.sub(b, a)), K.len(K.sub(c, b)), K.len(K.sub(a, c))) / h));
      for (let i = 0; i < m; i++) for (let j = 0; j < m - i; j++) for (const up of [0, 1]) {
        if (up && j === m - i - 1) continue;
        const u = up ? (i + 2 / 3) / m : (i + 1 / 3) / m, v = up ? (j + 2 / 3) / m : (j + 1 / 3) / m, w = 1 - u - v;
        const q = [w * a[0] + u * b[0] + v * c[0] - 0.6 * n[0], w * a[1] + u * b[1] + v * c[1] - 0.6 * n[1], w * a[2] + u * b[2] + v * c[2] - 0.6 * n[2]];
        if (q[0] < blo[0] || q[0] > bhi[0] || q[1] < blo[1] || q[1] > bhi[1] || q[2] < blo[2] || q[2] > bhi[2]) continue;
        out.push(q);
      }
    }
    return out;
  }
  const NB = [[0.3, 0, 0], [-0.3, 0, 0], [0, 0.3, 0], [0, -0.3, 0], [0, 0, 0.3], [0, 0, -0.3]];
  const only = val('--comp', null), onlySet = only ? new Set(only.split(',')) : null;
  const hits = [];
  let pairs = 0, tested = 0;
  for (let i = 0; i < parts.length; i++) for (let j = i + 1; j < parts.length; j++) {
    const P1 = parts[i], P2 = parts[j];
    if (onlySet && !onlySet.has(P1.c.id) && !onlySet.has(P2.c.id)) continue;
    const blo = [0, 1, 2].map(a => Math.max(P1.lo[a], P2.lo[a]) - 0.5), bhi = [0, 1, 2].map(a => Math.min(P1.hi[a], P2.hi[a]) + 0.5);
    if (bhi[0] - blo[0] < 1.8 || bhi[1] - blo[1] < 1.8 || bhi[2] - blo[2] < 1.8) continue;
    pairs++;
    let n = 0, tot = 0, at = null;
    for (const [X, Y] of [[P1, P2], [P2, P1]]) {
      const inY = inOf(Y);
      for (const q of samples(X, blo, bhi)) {
        tot++; tested++;
        const ql = K.ap(Y.inv, q);
        if (inY(ql) && NB.every(d => inY([ql[0] + d[0], ql[1] + d[1], ql[2] + d[2]]))) { n++; if (!at) at = q; }
      }
    }
    if (n > 0) {
      const same = P1.c === P2.c, weld = same && P1.p.weld && P1.p.weld === P2.p.weld;
      hits.push({ a: P1, b: P2, n, tot, at, kind: weld ? 'weld' : same ? 'same' : 'clash' });
    }
  }
  const clash = hits.filter(h => h.kind === 'clash').sort((x, y) => y.n - x.n), same = hits.filter(h => h.kind === 'same').sort((x, y) => y.n - x.n), weld = hits.filter(h => h.kind === 'weld');
  const line = h => `${h.a.c.id}/${h.a.p.name}  <->  ${h.b.c.id}/${h.b.p.name}   ${h.n}/${h.tot} pts  near ${h.at.map(v => v.toFixed(0)).join(',')}`;
  console.log(`\ninterference: ${pairs} part pairs with overlapping boxes, ${tested} surface samples tested`);
  console.log(`${clash.length} clashes between components${clash.length ? ':' : ''}`);
  for (const h of clash.slice(0, opt('--all') ? 1e9 : 150)) console.log('CLASH  ' + line(h));
  console.log(`${same.length} overlaps inside components${same.length ? ':' : ''}`);
  for (const h of same.slice(0, opt('--all') ? 1e9 : 150)) console.log('  same ' + line(h));
  const wg = {}; for (const h of weld) wg[h.a.c.id + ':' + h.a.p.weld] = (wg[h.a.c.id + ':' + h.a.p.weld] || 0) + 1;
  console.log(`${weld.length} welded joints (expected overlap): ${Object.entries(wg).map(([k, v]) => `${k} ${v}`).join(', ') || 'none'}`);
  if (opt('--all')) for (const h of weld) console.log('  weld ' + line(h));
}
console.log(`\ndone in ${((Date.now() - t0) / 1000).toFixed(1)} s`);
