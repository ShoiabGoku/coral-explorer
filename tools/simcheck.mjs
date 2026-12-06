// Runs the mission simulator headless for several vents and currents and checks it finds the vent.
import { createRequire } from 'node:module';
const require = createRequire(import.meta.url);
globalThis.RTK = require('../src/physics.js');
const S = require('../src/sim.js');
let fails = 0;
for (const [Q, u] of [[150, -0.04], [30, -0.04], [600, -0.04], [150, 0], [150, 0.06], [80, -0.08], [400, 0.03]]) {
  const t0 = Date.now(), d = S.run({ Q, u }), ms = Date.now() - t0;
  const libs = d.events.find(e => e.text.startsWith('LIBS')), iS = libs ? d.t.findIndex(t => t >= libs.t) : -1;
  const found = iS >= 0 && Math.abs(d.x[iS] - S.MOUND.x) < 60;
  if (!found || d.z[d.n - 1] > 0.5) fails++;
  console.log(`Q=${Q} MW u=${u}: zmax ${d.P.zmax.toFixed(0)} m, layer ${d.P.layerZ.toFixed(0)} m | ${(d.t[d.n - 1] / 3600).toFixed(2)} h, ${(d.E[d.n - 1] / 1000).toFixed(2)} kWh (${(100 * d.E[d.n - 1] / 30000).toFixed(0)}%), ${d.n} rows, ${ms} ms | sample at x=${iS >= 0 ? d.x[iS].toFixed(0) : '-'} ${found ? 'OK' : 'MISSED'} | min SNR ${Math.min(...d.snr).toFixed(1)} dB`);
  console.log('   mode starts (h): ' + d.modeStart.map((j, k) => `${S.MODES[k].key}:${j >= 0 ? (d.t[j] / 3600).toFixed(2) : '-'}`).join(' '));
  if (Q === 150 && u === -0.04) for (const e of d.events) console.log(`   ${(e.t / 3600).toFixed(2)} h  ${e.text}`);
}
console.log(fails ? `${fails} scenario(s) failed` : 'All scenarios found the vent and surfaced');
process.exit(fails ? 1 : 0);
