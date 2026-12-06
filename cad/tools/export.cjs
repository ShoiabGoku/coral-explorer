// Write the vehicle model to CAD exchange files in cad/out/ and check them:
// STEP AP214 assembly (exact B-rep for turned and extruded parts), binary STL, OBJ + MTL, GLB, BOM CSV, and one zip of all.
// Run: node tools/export.cjs
const fs = require('fs'), path = require('path'), zlib = require('zlib');
const { RTK3, SRC } = require('./load.cjs');
const MD = RTK3.MODEL, MAT = RTK3.MAT;
const STEP = require(path.join(SRC, 'step.js')), FMT = require(path.join(SRC, 'exportfmt.js'));
const OUT = path.join(__dirname, '..', 'out');
fs.mkdirSync(OUT, { recursive: true });
const buf = d => (typeof d === 'string' ? Buffer.from(d, 'utf8') : d instanceof ArrayBuffer ? Buffer.from(d) : Buffer.from(d.buffer, d.byteOffset, d.byteLength));
const put = (name, d) => { const b = buf(d); fs.writeFileSync(path.join(OUT, name), b); return b; };
const mb = b => (b.length / 1048576).toFixed(1) + ' MB';

(async () => {
  let t0 = Date.now();
  const comps = MD.build(), A = RTK3.MASS.analyse(comps);
  const parts = [];
  for (const c of comps) for (const pt of c.parts) parts.push({ comp: c.id, compName: c.name, name: `${pt.id} ${pt.name}`, shape: pt.shape, m: pt.m, color: MAT[pt.mat].rgb });
  console.log(`model: ${comps.length} components, ${parts.length} parts, ${A.mass.toFixed(1)} kg (${Date.now() - t0} ms)`);
  const files = [];

  t0 = Date.now();
  const st = STEP.toStep(comps, parts, { mode: 'assembly', file: 'ratnakar-assembly.step' });
  const sb = put('ratnakar-assembly.step', st.text); files.push({ name: 'ratnakar-assembly.step', data: sb });
  const okEnds = st.text.startsWith('ISO-10303-21;') && st.text.trimEnd().endsWith('END-ISO-10303-21;');
  console.log(`STEP: ${st.entities} entities, ${st.solids} solids, ${mb(sb)}, topology errors ${st.errors.length}${st.errors.length ? ' e.g. ' + st.errors.slice(0, 3).join(' | ') : ''}, header/trailer ${okEnds ? 'ok' : 'BAD'} (${Date.now() - t0} ms)`);

  t0 = Date.now();
  const ms = FMT.meshes(comps, () => true, 1);
  let ntri = 0; for (const m of ms) ntri += m.i.length / 3;
  const stl = put('ratnakar.stl', FMT.stl(ms, 'RATNAKAR 6000 m AUV, mm')); files.push({ name: 'ratnakar.stl', data: stl });
  const nStl = stl.readUInt32LE(80);
  console.log(`STL: ${nStl} triangles (meshes say ${ntri}), ${mb(stl)}, size check ${stl.length === 84 + 50 * nStl ? 'ok' : 'BAD'}`);

  const o = FMT.obj(ms, MAT, 'ratnakar');
  const ob = put('ratnakar.obj', o.obj), mt = put('ratnakar.mtl', o.mtl); files.push({ name: 'ratnakar.obj', data: ob }, { name: 'ratnakar.mtl', data: mt });
  const nv = (o.obj.match(/^v /gm) || []).length, nf = (o.obj.match(/^f /gm) || []).length;
  console.log(`OBJ: ${nv} vertices, ${nf} faces, ${mb(ob)}; MTL ${(o.mtl.match(/^newmtl /gm) || []).length} materials`);

  const gl = put('ratnakar.glb', FMT.glb(ms, MAT, 'RATNAKAR')); files.push({ name: 'ratnakar.glb', data: gl });
  const magic = gl.readUInt32LE(0), ver = gl.readUInt32LE(4), len = gl.readUInt32LE(8), jl = gl.readUInt32LE(12);
  const js = JSON.parse(gl.slice(20, 20 + jl).toString('utf8'));
  console.log(`GLB: magic ${magic === 0x46546C67 ? 'ok' : 'BAD'}, version ${ver}, length ${len === gl.length ? 'ok' : 'BAD'}, ${js.meshes.length} meshes, ${js.materials.length} materials, ${mb(gl)} (${Date.now() - t0} ms)`);

  const rows = [['Item', 'Part number', 'Description', 'Component PN', 'Component', 'Material', 'Material standard', 'Qty', 'Mass kg', 'Volume L', 'Note']];
  let item = 0;
  for (const c of comps) for (const pt of c.parts) rows.push([++item, pt.id, pt.name, c.pn, c.name, MAT[pt.mat].name, MAT[pt.mat].std || '', pt.qty || 1, (pt._kg || 0).toFixed(3), (pt._L || 0).toFixed(4), pt.note || '']);
  const bom = put('ratnakar-bom.csv', '﻿' + FMT.csv(rows)); files.push({ name: 'ratnakar-bom.csv', data: bom });
  console.log(`BOM: ${rows.length - 1} rows`);

  t0 = Date.now();
  const z = await FMT.zip(files, async raw => new Uint8Array(zlib.deflateRawSync(Buffer.from(raw), { level: 6 })));
  const zb = put('ratnakar-cad.zip', z);
  console.log(`ZIP: ${files.length} files, ${mb(zb)} (${Date.now() - t0} ms)`);
})().catch(e => { console.error(e); process.exit(1); });
