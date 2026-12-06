// Check every part's display/export mesh: welded edges must pair up (closed, consistently wound),
// and the signed mesh volume must be positive and match the exact volume the mass model uses.
// Run: node tools/watertight.cjs [--all]
const { RTK3 } = require('./load.cjs');
const K = RTK3.K, MD = RTK3.MODEL;
const comps = MD.build(); RTK3.MASS.analyse(comps);
const showAll = process.argv.includes('--all');
let nParts = 0, nBad = 0;
const bad = [];
for (const c of comps) for (const pt of c.parts) {
  nParts++;
  const t = pt._tess || K.tess(pt.shape, 1);
  const p = t.p, i = t.i;
  // weld by quantised position
  const key = new Map(), id = new Int32Array(p.length / 3);
  for (let v = 0; v < p.length / 3; v++) {
    const k = Math.round(p[3 * v] * 1e3) + ',' + Math.round(p[3 * v + 1] * 1e3) + ',' + Math.round(p[3 * v + 2] * 1e3);
    let w = key.get(k); if (w === undefined) key.set(k, w = key.size); id[v] = w;
  }
  const dir = new Map();
  let vol = 0, degenerate = 0;
  for (let f = 0; f < i.length; f += 3) {
    const a = id[i[f]], b = id[i[f + 1]], cc = id[i[f + 2]];
    if (a === b || b === cc || cc === a) { degenerate++; continue; }
    for (const [u, v] of [[a, b], [b, cc], [cc, a]]) { const k = u + '>' + v; dir.set(k, (dir.get(k) || 0) + 1); }
    const A = 3 * i[f], B = 3 * i[f + 1], C = 3 * i[f + 2];
    vol += (p[A] * (p[B + 1] * p[C + 2] - p[B + 2] * p[C + 1]) - p[A + 1] * (p[B] * p[C + 2] - p[B + 2] * p[C]) + p[A + 2] * (p[B] * p[C + 1] - p[B + 1] * p[C])) / 6;
  }
  let open = 0, dup = 0;
  for (const [k, n] of dir) {
    const [u, v] = k.split('>'); const back = dir.get(v + '>' + u) || 0;
    if (back !== n) open += Math.abs(n - back);
    if (n > 1) dup++;
  }
  const exact = pt._L ? pt._L * 1e6 : null; // mm3
  const err = exact ? (vol - exact) / exact : 0;
  const isBad = open > 0 || vol <= 0 || (exact && Math.abs(err) > 0.03);
  if (isBad) nBad++;
  if (isBad || showAll) bad.push({ id: pt.id, name: pt.name, kind: pt.shape.k, open, dup, degenerate, vol: +(vol / 1e3).toFixed(2), exact: exact ? +(exact / 1e3).toFixed(2) : null, err: +(100 * err).toFixed(2) });
}
console.log(`${nParts} parts, ${nBad} with open/mis-wound edges, non-positive volume or >3% volume error`);
for (const b of bad.slice(0, 80)) console.log(`${b.id} ${b.name} [${b.kind}] open ${b.open} dup ${b.dup} degen ${b.degenerate} vol ${b.vol} cm3 exact ${b.exact} (${b.err}%)`);
if (bad.length > 80) console.log(`... ${bad.length - 80} more`);
