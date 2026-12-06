// Buoyancy and trim solver: finds the aft foam keel (start FS, bottom WL) that makes the vehicle slightly buoyant
// with the descent weights dropped and the bladder at mid stroke, with the CG straight under the CB (no pitch).
// usage: node trim.cjs [targetNetKg=4]  -> prints the keel and the states; --set writes nothing (edit core.js by hand)
const { RTK3 } = require('./load.cjs');
const MD = RTK3.MODEL, MS = RTK3.MASS;
const target = Number(process.argv[2] || 4);
function evalAt(over) {
  const comps = MD.build(over), A = MS.analyse(comps), st = MS.states(A);
  const dsc = A.items.filter(it => it.comp.id === 'ballast' && /^Descent weight/.test(it.what.name || ''));
  let m = A.mass, v = A.disp, mx = A.CG[0] * A.mass, vx = A.CB[0] * A.disp, mz = A.CG[2] * A.mass, vz = A.CB[2] * A.disp;
  for (const it of dsc) { m -= it.kg; v -= it.L; mx -= it.kg * it.p[0]; vx -= it.L * it.p[0]; mz -= it.kg * it.p[2]; vz -= it.L * it.p[2]; }
  const work = st.list.find(s => s.key === 'work').net;
  return { A, st, work, cgx: mx / m, cbx: vx / v, cgz: mz / m, cbz: vz / v, m, v };
}
let x0 = Number(process.argv[3] || 2300), z = 860;
const fixX = !!process.argv[3];                                  // keel start fixed (e.g. to keep a bore wholly inside it)
if (fixX) {                                                      // solve the keel depth only
  let lo = 760, hi = MD.LAYOUT.WLfb - 2;
  for (let it = 0; it < 30; it++) { const mid = (lo + hi) / 2; if (evalAt({ keelFS0: x0, keelWL: mid }).work > target) lo = mid; else hi = mid; }
  z = (lo + hi) / 2;
}
for (let it = 0; it < (fixX ? 0 : 12); it++) {
  const r = evalAt({ keelFS0: x0, keelWL: z });
  const f1 = r.work - target, f2 = r.cgx - r.cbx;
  console.log(`keel FS ${x0.toFixed(1)} WL ${z.toFixed(1)}: work ${r.work.toFixed(2)} kg, CGx-CBx ${f2.toFixed(2)} mm`);
  if (Math.abs(f1) < 0.2 && Math.abs(f2) < 0.5) break;
  // numerical Jacobian
  const h = 5, ra = evalAt({ keelFS0: x0 + h, keelWL: z }), rb = evalAt({ keelFS0: x0, keelWL: z - h });
  const J = [[(ra.work - r.work) / h, (rb.work - r.work) / -h], [((ra.cgx - ra.cbx) - f2) / h, ((rb.cgx - rb.cbx) - f2) / -h]];
  const det = J[0][0] * J[1][1] - J[0][1] * J[1][0];
  const dx = (-f1 * J[1][1] + f2 * J[0][1]) / det, dz = (-J[0][0] * f2 + J[1][0] * f1) / det;
  x0 += Math.max(-300, Math.min(300, dx)); z += Math.max(-40, Math.min(40, dz));
}
const r = evalAt({ keelFS0: x0, keelWL: z });
console.log(`\nresult: keelFS0 ${x0.toFixed(0)}, keelWL ${z.toFixed(0)}  (foam keel ${(MD.LAYOUT.WLfb - z).toFixed(0)} mm deep)`);
console.log(`mass ${r.A.mass.toFixed(1)} kg, displacement ${r.A.disp.toFixed(1)} L`);
for (const s of r.st.list) console.log(`  ${s.name.padEnd(48)} ${s.net >= 0 ? '+' : ''}${s.net.toFixed(1)} kg`);
console.log(`working state: CG ${r.cgx.toFixed(1)}, ${r.cgz.toFixed(1)}  CB ${r.cbx.toFixed(1)}, ${r.cbz.toFixed(1)}  BG ${(r.cbz - r.cgz).toFixed(1)} mm`);
console.log(`all weights on: CG x ${r.A.CG[0].toFixed(1)}  CB x ${r.A.CB[0].toFixed(1)}`);
