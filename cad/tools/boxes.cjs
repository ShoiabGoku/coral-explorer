// World bounding boxes of every component (and, with --q, of every part that reaches into a query box).
// usage: node boxes.cjs                      -> one line per component
//        node boxes.cjs --q x0 x1 y0 y1 z0 z1 -> parts whose box overlaps that region (FS, BL, WL in mm)
//        node boxes.cjs --comp id            -> every part of one component
const { RTK3 } = require('./load.cjs');
const K = RTK3.K, MD = RTK3.MODEL;
const args = process.argv.slice(2);
const comps = MD.build();
function box(p, c) {
  const t = K.tess(p.shape, 0.5), m = K.M(c.m, p.m), b = [1e9, 1e9, 1e9, -1e9, -1e9, -1e9];
  const P = t.p || t.pos || t.positions;
  for (let k = 0; k < P.length; k += 3) {
    const q = K.ap(m, [P[k], P[k + 1], P[k + 2]]);
    for (let a = 0; a < 3; a++) { b[a] = Math.min(b[a], q[a]); b[a + 3] = Math.max(b[a + 3], q[a]); }
  }
  return b;
}
const f = b => `FS ${b[0].toFixed(0)}..${b[3].toFixed(0)}  BL ${b[1].toFixed(0)}..${b[4].toFixed(0)}  WL ${b[2].toFixed(0)}..${b[5].toFixed(0)}`;
const qi = args.indexOf('--q'), ci = args.indexOf('--comp');
if (qi >= 0) {
  const q = args.slice(qi + 1, qi + 7).map(Number);
  for (const c of comps) for (const p of c.parts) {
    const b = box(p, c);
    if (b[3] > q[0] && b[0] < q[1] && b[4] > q[2] && b[1] < q[3] && b[5] > q[4] && b[2] < q[5]) console.log(`${c.id.padEnd(12)} ${p.name.slice(0, 44).padEnd(44)} ${f(b)}`);
  }
} else {
  for (const c of comps) {
    if (ci >= 0 && c.id !== args[ci + 1]) continue;
    const B = [1e9, 1e9, 1e9, -1e9, -1e9, -1e9];
    for (const p of c.parts) {
      const b = box(p, c);
      for (let a = 0; a < 3; a++) { B[a] = Math.min(B[a], b[a]); B[a + 3] = Math.max(B[a + 3], b[a + 3]); }
      if (ci >= 0) console.log(`  ${p.name.slice(0, 50).padEnd(50)} ${f(b)}`);
    }
    console.log(`${c.id.padEnd(12)} ${c.pn.padEnd(9)} ${c.name.slice(0, 36).padEnd(36)} ${f(B)}`);
  }
}
