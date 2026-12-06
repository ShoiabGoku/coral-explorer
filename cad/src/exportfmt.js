/* Mesh exports for the RATNAKAR model: binary STL, OBJ + MTL, glTF binary (GLB), CSV, and a zip writer.
   Runs in Node (tools/export.mjs) and in the page. Units: STL and OBJ in millimetres in vehicle axes
   (x = FS aft, y = BL starboard, z = WL up); GLB in metres, Y up, the vehicle's nose toward +Z. */
(function (root, factory) {
  const node = typeof module === 'object' && module.exports;
  const api = factory(node ? require('./kernel.js') : root.RTK3.K);
  if (node) module.exports = api; else (root.RTK3 = root.RTK3 || {}).FMT = api;
})(typeof self !== 'undefined' ? self : this, function (K) {
  'use strict';
  const enc = s => new TextEncoder().encode(s);

  /* world-space triangle meshes of the chosen parts: [{ comp, part, name, mat, p: Float32Array, n: Float32Array, i: Uint32Array }] */
  function meshes(comps, keep = () => true, q = 1) {
    const out = [];
    for (const c of comps) for (const pt of c.parts) {
      if (!keep(c, pt)) continue;
      const t = pt._tess || K.tess(pt.shape, q), m = K.mul(c.m, pt.m), nv = t.p.length / 3;
      const p = new Float32Array(t.p.length), n = new Float32Array(t.p.length);
      for (let k = 0; k < nv; k++) {
        const a = K.ap(m, [t.p[3 * k], t.p[3 * k + 1], t.p[3 * k + 2]]), b = K.ad(m, [t.n[3 * k], t.n[3 * k + 1], t.n[3 * k + 2]]);
        p[3 * k] = a[0]; p[3 * k + 1] = a[1]; p[3 * k + 2] = a[2]; n[3 * k] = b[0]; n[3 * k + 1] = b[1]; n[3 * k + 2] = b[2];
      }
      out.push({ comp: c, part: pt, name: `${pt.id} ${pt.name}`, mat: pt.mat, p, n, i: Uint32Array.from(t.i) });
    }
    return out;
  }

  // binary STL: 80-byte header, triangle count, 50 bytes per triangle
  function stl(ms, title = 'RATNAKAR') {
    const nt = ms.reduce((s, m) => s + m.i.length / 3, 0), buf = new ArrayBuffer(84 + 50 * nt), dv = new DataView(buf);
    const h = enc(`${title} - binary STL, millimetres, x aft y starboard z up`.slice(0, 79));
    new Uint8Array(buf, 0, 80).set(h);
    dv.setUint32(80, nt, true);
    let o = 84;
    for (const m of ms) for (let t = 0; t < m.i.length; t += 3) {
      const a = m.i[t] * 3, b = m.i[t + 1] * 3, c = m.i[t + 2] * 3, P = m.p;
      const u = [P[b] - P[a], P[b + 1] - P[a + 1], P[b + 2] - P[a + 2]], v = [P[c] - P[a], P[c + 1] - P[a + 1], P[c + 2] - P[a + 2]];
      const f = K.nrm(K.cross(u, v));
      for (const x of [f[0], f[1], f[2], P[a], P[a + 1], P[a + 2], P[b], P[b + 1], P[b + 2], P[c], P[c + 1], P[c + 2]]) { dv.setFloat32(o, x || 0, true); o += 4; }
      dv.setUint16(o, 0, true); o += 2;
    }
    return new Uint8Array(buf);
  }

  // OBJ with one group per part and one material per engineering material, plus its MTL
  function obj(ms, MAT, base = 'ratnakar') {
    const L = [`# RATNAKAR 6,000 m hybrid AUV - Wavefront OBJ, millimetres, x aft (FS), y starboard (BL), z up (WL)`, `mtllib ${base}.mtl`];
    let off = 1;
    const r = x => (Math.round(x * 100) / 100).toString();
    for (const m of ms) {
      L.push(`o ${m.name.replace(/\s+/g, '_')}`, `usemtl ${m.mat}`);
      for (let k = 0; k < m.p.length; k += 3) L.push(`v ${r(m.p[k])} ${r(m.p[k + 1])} ${r(m.p[k + 2])}`);
      for (let k = 0; k < m.n.length; k += 3) L.push(`vn ${r(m.n[k])} ${r(m.n[k + 1])} ${r(m.n[k + 2])}`);
      for (let t = 0; t < m.i.length; t += 3) { const a = m.i[t] + off, b = m.i[t + 1] + off, c = m.i[t + 2] + off; L.push(`f ${a}//${a} ${b}//${b} ${c}//${c}`); }
      off += m.p.length / 3;
    }
    const used = [...new Set(ms.map(m => m.mat))], M = ['# RATNAKAR materials'];
    for (const k of used) { const c = MAT[k].rgb; M.push(`newmtl ${k}`, `# ${MAT[k].name}`, `Kd ${c.map(v => v.toFixed(3)).join(' ')}`, `Ks ${(MAT[k].met ? 0.5 : 0.08).toFixed(2)} ${(MAT[k].met ? 0.5 : 0.08).toFixed(2)} ${(MAT[k].met ? 0.5 : 0.08).toFixed(2)}`, `Ns ${MAT[k].met ? 120 : 20}`, 'illum 2', ''); }
    return { obj: L.join('\n') + '\n', mtl: M.join('\n') };
  }

  /* glTF 2.0 binary: one node and mesh per part under one root node that turns the vehicle axes into glTF's
     (Y up, nose toward +Z) and scales millimetres to metres; one PBR material per engineering material */
  function glb(ms, MAT, title = 'RATNAKAR') {
    const mats = [...new Set(ms.map(m => m.mat))], mi = new Map(mats.map((k, i) => [k, i]));
    const chunks = [], views = [], acc = [], meshesJ = [], nodes = [];
    let len = 0;
    const view = (arr, target) => { const b = new Uint8Array(arr.buffer, arr.byteOffset, arr.byteLength); chunks.push(b); views.push({ buffer: 0, byteOffset: len, byteLength: b.byteLength, target }); len += b.byteLength; while (len % 4) { chunks.push(new Uint8Array(1)); len++; } return views.length - 1; };
    for (const m of ms) {
      let lo = [Infinity, Infinity, Infinity], hi = [-Infinity, -Infinity, -Infinity];
      for (let k = 0; k < m.p.length; k += 3) for (let a = 0; a < 3; a++) { lo[a] = Math.min(lo[a], m.p[k + a]); hi[a] = Math.max(hi[a], m.p[k + a]); }
      const vp = view(m.p, 34962), vn = view(m.n, 34962), vi = view(m.i, 34963);
      acc.push({ bufferView: vp, componentType: 5126, count: m.p.length / 3, type: 'VEC3', min: lo, max: hi });
      acc.push({ bufferView: vn, componentType: 5126, count: m.n.length / 3, type: 'VEC3' });
      acc.push({ bufferView: vi, componentType: 5125, count: m.i.length, type: 'SCALAR' });
      const a0 = acc.length - 3;
      meshesJ.push({ name: m.name, primitives: [{ attributes: { POSITION: a0, NORMAL: a0 + 1 }, indices: a0 + 2, material: mi.get(m.mat) }] });
      nodes.push({ name: m.name, mesh: meshesJ.length - 1, extras: { component: m.comp.pn, material: MAT[m.mat].name } });
    }
    // vehicle (x aft, y stbd, z up) -> glTF (X = -y, Y = z, Z = -x), times 0.001; column-major 4x4
    const s = 0.001, matrix = [0, 0, -s, 0, -s, 0, 0, 0, 0, s, 0, 0, 0, 0, 0, 1];
    nodes.push({ name: title, matrix, children: ms.map((_, i) => i) });
    const json = {
      asset: { version: '2.0', generator: 'RATNAKAR CAD kernel' },
      scene: 0, scenes: [{ name: title, nodes: [nodes.length - 1] }], nodes, meshes: meshesJ, accessors: acc, bufferViews: views,
      buffers: [{ byteLength: len }],
      materials: mats.map(k => ({ name: MAT[k].name, pbrMetallicRoughness: { baseColorFactor: [...MAT[k].rgb, MAT[k].alpha || 1], metallicFactor: MAT[k].met || 0, roughnessFactor: MAT[k].rgh === undefined ? 0.5 : MAT[k].rgh }, doubleSided: false }))
    };
    let js = enc(JSON.stringify(json));
    const jl = Math.ceil(js.length / 4) * 4, jpad = new Uint8Array(jl).fill(0x20); jpad.set(js); js = jpad;
    const total = 12 + 8 + jl + 8 + len, out = new Uint8Array(total), dv = new DataView(out.buffer);
    dv.setUint32(0, 0x46546C67, true); dv.setUint32(4, 2, true); dv.setUint32(8, total, true);
    dv.setUint32(12, jl, true); dv.setUint32(16, 0x4E4F534A, true); out.set(js, 20);
    let o = 20 + jl; dv.setUint32(o, len, true); dv.setUint32(o + 4, 0x004E4942, true); o += 8;
    for (const c of chunks) { out.set(c, o); o += c.byteLength; }
    return out;
  }

  const csvCell = v => { const s = v === undefined || v === null ? '' : String(v); return /[",\n]/.test(s) ? `"${s.replace(/"/g, '""')}"` : s; };
  const csv = rows => rows.map(r => r.map(csvCell).join(',')).join('\r\n') + '\r\n';

  /* zip: files [{ name, data: Uint8Array | string }]; deflate(Uint8Array) -> Uint8Array | null (store when null or no gain) */
  const CRC = (() => { const t = new Uint32Array(256); for (let n = 0; n < 256; n++) { let c = n; for (let k = 0; k < 8; k++) c = c & 1 ? 0xEDB88320 ^ (c >>> 1) : c >>> 1; t[n] = c >>> 0; } return t; })();
  function crc32(b) { let c = 0xFFFFFFFF; for (let i = 0; i < b.length; i++) c = CRC[(c ^ b[i]) & 0xFF] ^ (c >>> 8); return (c ^ 0xFFFFFFFF) >>> 0; }
  async function zip(files, deflate) {
    const parts = [], central = [];
    let off = 0;
    const d = new Date(), dt = ((d.getFullYear() - 1980) << 9) | ((d.getMonth() + 1) << 5) | d.getDate(), tm = (d.getHours() << 11) | (d.getMinutes() << 5) | (d.getSeconds() >> 1);
    for (const f of files) {
      const raw = typeof f.data === 'string' ? enc(f.data) : f.data, name = enc(f.name), crc = crc32(raw);
      let body = raw, method = 0;
      if (deflate && raw.length > 256) { const z = await deflate(raw); if (z && z.length < raw.length) { body = z; method = 8; } }
      const lh = new Uint8Array(30 + name.length), lv = new DataView(lh.buffer);
      lv.setUint32(0, 0x04034b50, true); lv.setUint16(4, 20, true); lv.setUint16(6, 0x0800, true); lv.setUint16(8, method, true); lv.setUint16(10, tm, true); lv.setUint16(12, dt, true);
      lv.setUint32(14, crc, true); lv.setUint32(18, body.length, true); lv.setUint32(22, raw.length, true); lv.setUint16(26, name.length, true); lh.set(name, 30);
      const ch = new Uint8Array(46 + name.length), cv = new DataView(ch.buffer);
      cv.setUint32(0, 0x02014b50, true); cv.setUint16(4, 20, true); cv.setUint16(6, 20, true); cv.setUint16(8, 0x0800, true); cv.setUint16(10, method, true); cv.setUint16(12, tm, true); cv.setUint16(14, dt, true);
      cv.setUint32(16, crc, true); cv.setUint32(20, body.length, true); cv.setUint32(24, raw.length, true); cv.setUint16(28, name.length, true); cv.setUint32(42, off, true); ch.set(name, 46);
      parts.push(lh, body); central.push(ch); off += lh.length + body.length;
    }
    const cs = central.reduce((s, c) => s + c.length, 0), end = new Uint8Array(22), ev = new DataView(end.buffer);
    ev.setUint32(0, 0x06054b50, true); ev.setUint16(8, files.length, true); ev.setUint16(10, files.length, true); ev.setUint32(12, cs, true); ev.setUint32(16, off, true);
    const all = [...parts, ...central, end], out = new Uint8Array(all.reduce((s, c) => s + c.length, 0));
    let o = 0; for (const c of all) { out.set(c, o); o += c.length; }
    return out;
  }

  return { meshes, stl, obj, glb, csv, zip, crc32 };
});
