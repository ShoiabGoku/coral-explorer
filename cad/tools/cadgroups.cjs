// CAD mass by assembly, mapped onto the dossier's budget groups (feeds RTKC.CAD in ../../src/content.js).
// Run: node tools/cadgroups.cjs   (the dossier's working state drops the descent weights: subtract dsc from Buoyancy control)
const { RTK3 } = require('./load.cjs');
const comps = RTK3.MODEL.build(); const A = RTK3.MASS.analyse(comps);
const G = {
  Structure: ['frame','skids','fairing','rails','mounts','harness','bail','jbox'],
  'Navigation and comms': ['ins','dvl','usbl','omodem','mast','fls'],
  Propulsion: ['mtP','mtS','vtFP','vtFS','vtAP','vtAS','ltF','ltA'],
  'Survey sensors': ['mbes','sasP','sasS','sbp','sonarHsg','mag','gamma','tem','sp','stereo','hsi','laser','strobes','leds','fcam','ctd','chem','optics','hydro','intake'],
  Sampling: ['porch','arm','head','carousel','cores','fluid','edna'],
  'Buoyancy control': ['vbs','release','ballast'],
  'Pressure housings': ['sphere','sci','ms'],
  Energy: ['battP','battS'],
  Buoyancy: ['foam']
};
const by = {}; let tk = 0, tl = 0;
for (const r of A.rows) { by[r.comp.id] = { kg: r.kg, L: r.L, name: r.comp.name }; tk += r.kg; tl += r.L; }
const seen = new Set();
for (const [g, ids] of Object.entries(G)) { let kg = 0, L = 0; for (const id of ids) { if (!by[id]) { console.log('missing', id); continue; } seen.add(id); kg += by[id].kg; L += by[id].L; } console.log(g.padEnd(22), kg.toFixed(1).padStart(8), 'kg', L.toFixed(1).padStart(8), 'L'); }
for (const id of Object.keys(by)) if (!seen.has(id)) console.log('UNMAPPED', id, by[id].kg.toFixed(1));
console.log('TOTAL', tk.toFixed(1), 'kg', tl.toFixed(1), 'L');
const st = RTK3.MASS.states(A);
console.log('dsc', st.dsc, 'asc', st.asc);
for (const s of st.list) console.log(s.key, s.net.toFixed(1));
for (const id of ['ballast','vbs','release','foam','battP','battS','sphere','sci','ms','gamma','harness','mounts','frame','fairing']) console.log(id, by[id].kg.toFixed(1), by[id].L.toFixed(1));
