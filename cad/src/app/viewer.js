/* RATNAKAR CAD viewer: every part of the model drawn with three.js, a model tree, click-to-open datasheets,
   a section plane with hatched cut faces, exploded and X-ray views, labels, measuring and centre-of-gravity markers.
   The model itself (parts, materials, datasheets) comes from the classic scripts loaded before this module. */
import * as THREE from 'three';
import { OrbitControls } from 'three/addons/controls/OrbitControls.js';
import { RoomEnvironment } from 'three/addons/environments/RoomEnvironment.js';
import { initPanels } from './panels.js';

const R = window.RTK3, K = R.K, MD = R.MODEL, MAT = R.MAT;
const $ = (s, el = document) => el.querySelector(s);
const $$ = (s, el = document) => [...el.querySelectorAll(s)];
const esc = s => String(s ?? '').replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
const nf = (v, d = 0) => (Number.isFinite(+v) ? (+v).toLocaleString('en-GB', { minimumFractionDigits: d, maximumFractionDigits: d }) : '–');
const massTxt = kg => (kg >= 1 ? `${nf(kg, kg >= 100 ? 0 : kg >= 10 ? 1 : 2)} kg` : `${nf(kg * 1000, kg >= 0.01 ? 0 : 1)} g`);
const wetTxt = w => `${w >= 0 ? '+' : '−'}${nf(Math.abs(w), 1)} kg`;
const SHELLS = new Set(['fairing', 'foam']);
const SYS = new Map(MD.SYS.map(s => [s.id, s]));

const prog = $('#prog'), progT = $('#progT'), progB = $('#progB');
const setProg = (t, f) => { progT.textContent = t; progB.style.width = `${Math.round(f * 100)}%`; };
const hdr = $('#hdr');
new ResizeObserver(() => document.documentElement.style.setProperty('--hh', `${hdr.offsetHeight}px`)).observe(hdr);

/* ---------- model ---------- */
const ALL = MD.build();
const A = R.MASS.analyse(ALL);
const comps = ALL.filter(c => c.parts.length);
const partById = new Map(), compById = new Map(ALL.map(c => [c.id, c])), rowOf = new Map(A.rows.map(r => [r.comp.id, r]));
for (const c of comps) for (const pt of c.parts) { pt._comp = c; partById.set(pt.id, pt); }
const NPARTS = partById.size;

/* ---------- scene ---------- */
const vp = $('#vp'), cv = $('#cv');
const renderer = new THREE.WebGLRenderer({ canvas: cv, antialias: true, alpha: true, preserveDrawingBuffer: true });
renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, 2));
renderer.setClearColor(0x000000, 0);
const scene = new THREE.Scene();
const pmrem = new THREE.PMREMGenerator(renderer);
scene.environment = pmrem.fromScene(new RoomEnvironment(), 0.04).texture;
scene.add(new THREE.HemisphereLight(0xffffff, 0x3a4652, 0.7));
const sun = new THREE.DirectionalLight(0xffffff, 1.5); sun.position.set(-3000, 5000, 4000); scene.add(sun);
const fill = new THREE.DirectionalLight(0xdfe8ff, 0.45); fill.position.set(4000, 1500, -3000); scene.add(fill);
const root = new THREE.Group(); root.rotation.x = -Math.PI / 2; scene.add(root); root.updateMatrixWorld(true);  // model (FS, BL, WL) -> three (x, z, -y)
const persp = new THREE.PerspectiveCamera(30, 1, 5, 80000);
const ortho = new THREE.OrthographicCamera(-1, 1, 1, -1, 1, 120000); ortho.userData.hh = 2000;
let cam = persp;
const controls = new OrbitControls(cam, cv);
controls.screenSpacePanning = true; controls.zoomToCursor = true;
controls.addEventListener('change', () => { const d = cam.position.distanceTo(controls.target); persp.near = Math.max(0.5, d / 400); persp.far = d + 30000; persp.updateProjectionMatrix(); requestRender(); });

/* ---------- materials ---------- */
const mats = new Map();
const CAP = '#include <dithering_fragment>\n\tif (!gl_FrontFacing) { float hh = step(0.5, fract((gl_FragCoord.x + gl_FragCoord.y) * 0.085)); gl_FragColor = linearToOutputTexel(vec4(mix(diffuse * 0.78, diffuse * 0.4, hh), 1.0)); }';
function capify(m) { m.onBeforeCompile = sh => { sh.fragmentShader = sh.fragmentShader.replace('#include <dithering_fragment>', CAP); }; return m; }
function stdMat(col, met, rgh, op) {
  return capify(new THREE.MeshStandardMaterial({ color: new THREE.Color(col), metalness: met, roughness: rgh, side: THREE.DoubleSide, transparent: op < 1, opacity: op, depthWrite: op >= 1 }));
}
function baseMat(k) { const id = 'm' + k; if (!mats.has(id)) { const d = MAT[k]; mats.set(id, stdMat(d.col, d.met ?? 0.1, d.rgh ?? 0.5, d.op || 1)); } return mats.get(id); }
function sysMat(s) { const id = 's' + s; if (!mats.has(id)) mats.set(id, stdMat(SYS.get(s).col, 0.15, 0.55, 1)); return mats.get(id); }
function variant(m, kind) {
  const id = m.uuid + kind;
  if (!mats.has(id)) {
    const v = m.clone();
    if (kind === 'x') { v.transparent = true; v.opacity = 0.09; v.depthWrite = false; v.onBeforeCompile = () => {}; }
    else { capify(v); v.emissive = new THREE.Color(0xff5a1f); v.emissiveIntensity = kind === 's' ? 0.5 : 0.22; }
    mats.set(id, v);
  }
  return mats.get(id);
}
const edgeMat = new THREE.LineBasicMaterial({ color: 0x15181b, transparent: true, opacity: 0.45 });
const lineMat = new THREE.LineBasicMaterial({ color: 0x1a1a1a });
const drawMat = new THREE.MeshLambertMaterial({ color: 0xe9ebed, side: THREE.DoubleSide, polygonOffset: true, polygonOffsetFactor: 1, polygonOffsetUnits: 1 });
// section drawings: the faces a cutting plane exposes (back faces of the closed solids) are drawn white with
// black 45-degree hatching, as on a drawing; four patterns (two directions, two pitches) tell neighbouring parts apart
const HATCH = [[1, 17.7], [-1, 17.7], [1, 11.3], [-1, 11.3]].map(([dir, sp]) => {
  const m = new THREE.MeshLambertMaterial({ color: 0xe9ebed, side: THREE.DoubleSide, polygonOffset: true, polygonOffsetFactor: 1, polygonOffsetUnits: 1 });
  const code = `#include <dithering_fragment>
	if (!gl_FrontFacing) { float t = (gl_FragCoord.x + ${dir.toFixed(1)} * gl_FragCoord.y) / ${sp.toFixed(1)}; float dd = abs(fract(t + 0.5) - 0.5) * ${(sp / Math.SQRT2).toFixed(3)}; float a = 1.0 - smoothstep(0.35, 1.1, dd); gl_FragColor = linearToOutputTexel(vec4(vec3(1.0 - 0.9 * a), 1.0)); }`;
  m.onBeforeCompile = sh => { sh.fragmentShader = sh.fragmentShader.replace('#include <dithering_fragment>', code); };
  m.customProgramCacheKey = () => 'hatch' + dir + '/' + sp;
  return m;
});
const hatchOf = pt => { let h = 0; for (let k = 0; k < pt.id.length; k++) h = (h * 31 + pt.id.charCodeAt(k)) >>> 0; return HATCH[h % 4]; };
const idMats = new Map();
const idMat = n => { if (!idMats.has(n)) idMats.set(n, new THREE.MeshBasicMaterial({ color: new THREE.Color().setRGB((n & 255) / 255, ((n >> 8) & 255) / 255, 0), side: THREE.DoubleSide })); return idMats.get(n); };

/* ---------- state ---------- */
let colourMode = 'mat', shellMode = 'xray', sel = null, selSet = new Set(), hovPt = null, explode = 0;
let labelsOn = false, edgesOn = false, cgOn = false, measureOn = false, secPlane = null, ready = false;
const meshes = [], groups = new Map();
const app = { THREE, R, K, MD, MAT, A, ALL, comps, partById, compById, rowOf, SYS, esc, nf, massTxt, wetTxt, meshes, groups, root, NPARTS };
window.__CAD = app;

function applyMat(mesh) {
  const pt = mesh.userData.pt, c = pt._comp;
  let m = colourMode === 'sys' ? sysMat(c.sys) : baseMat(pt.mat);
  if (shellMode === 'xray' && SHELLS.has(c.id) && !selSet.has(pt)) m = variant(m, 'x');
  else if (selSet.has(pt)) m = variant(m, 's');
  else if (hovPt === pt) m = variant(m, 'h');
  mesh.material = m;
  mesh.visible = mesh.userData.on && !(shellMode === 'hidden' && SHELLS.has(c.id));
}
function refresh(list = meshes) { for (const m of list) applyMat(m); requestRender(); }

/* ---------- build the meshes, a little at a time so the page stays live ---------- */
function addMesh(pt) {
  const c = pt._comp, t = pt._tess || (pt._tess = K.tess(pt.shape, 1)), n = t.p.length / 3;
  const [a, b, cc, tx, d, e, f, ty, g, h, k, tz] = K.mul(c.m, pt.m);
  const pos = new Float32Array(n * 3), nor = new Float32Array(n * 3);
  for (let j = 0; j < n; j++) {
    const x = t.p[3 * j], y = t.p[3 * j + 1], z = t.p[3 * j + 2], u = t.n[3 * j], v = t.n[3 * j + 1], w = t.n[3 * j + 2];
    pos[3 * j] = a * x + b * y + cc * z + tx; pos[3 * j + 1] = d * x + e * y + f * z + ty; pos[3 * j + 2] = g * x + h * y + k * z + tz;
    nor[3 * j] = a * u + b * v + cc * w; nor[3 * j + 1] = d * u + e * v + f * w; nor[3 * j + 2] = g * u + h * v + k * w;
  }
  const geo = new THREE.BufferGeometry();
  geo.setAttribute('position', new THREE.BufferAttribute(pos, 3));
  geo.setAttribute('normal', new THREE.BufferAttribute(nor, 3));
  geo.setIndex(new THREE.BufferAttribute(n > 65535 ? new Uint32Array(t.i) : new Uint16Array(t.i), 1));
  geo.computeBoundingBox(); geo.computeBoundingSphere();
  const mesh = new THREE.Mesh(geo, baseMat(pt.mat));
  mesh.userData.pt = pt; mesh.userData.on = true; pt._mesh = mesh;
  let grp = groups.get(c.id);
  if (!grp) { grp = new THREE.Group(); grp.userData.comp = c; root.add(grp); groups.set(c.id, grp); }
  grp.add(mesh); meshes.push(mesh);
  return t.i.length / 3;
}
function buildAll() {
  const list = []; for (const c of comps) for (const pt of c.parts) list.push(pt);
  let i = 0, tri = 0;
  return new Promise(res => {
    const step = () => {
      const t0 = performance.now();
      while (i < list.length && performance.now() - t0 < 45) tri += addMesh(list[i++]);
      setProg(`Building ${nf(i)} of ${nf(list.length)} parts…`, i / list.length);
      if (i < list.length) setTimeout(step, 0); else res(tri);
    };
    step();
  });
}
function computeBounds() {
  const all = new THREE.Box3();
  for (const c of comps) {
    const cb = new THREE.Box3();
    for (const pt of c.parts) { const bb = pt._mesh.geometry.boundingBox; cb.union(bb); pt._ctrV = bb.getCenter(new THREE.Vector3()); pt._sizeV = bb.getSize(new THREE.Vector3()); }
    c._box = cb; c._ctrV = cb.getCenter(new THREE.Vector3()); c._size = cb.getSize(new THREE.Vector3()).length(); all.union(cb);
  }
  app.box = all; app.ctr = all.getCenter(new THREE.Vector3());
  const C0 = app.ctr;
  for (const c of comps) {
    const q = c._ctrV;
    c._ex = c.id === 'foam' ? new THREE.Vector3(0, 0, 1250) : c.id === 'fairing' ? new THREE.Vector3(0, 0, 650) : c.id === 'frame' ? new THREE.Vector3()
      : new THREE.Vector3((q.x - C0.x) * 0.45, (q.y - C0.y) * 1.7, (q.z - C0.z) * 1.4);
    for (const pt of c.parts) pt._ex = SHELLS.has(c.id) ? pt._ctrV.clone().sub(q).multiply(new THREE.Vector3(0.3, 1.1, 0.6)) : null;
  }
}

/* ---------- rendering ---------- */
let pending = false;
function requestRender() { if (pending) return; pending = true; requestAnimationFrame(() => { pending = false; render(); }); }
function render() { renderer.render(scene, cam); placeOverlays(); }
app.render = render;
function resize() {
  const w = vp.clientWidth, h = vp.clientHeight; if (!w || !h) return;
  renderer.setSize(w, h, false);
  persp.aspect = w / h; persp.updateProjectionMatrix();
  const hh = ortho.userData.hh; ortho.left = -hh * w / h; ortho.right = hh * w / h; ortho.top = hh; ortho.bottom = -hh; ortho.updateProjectionMatrix();
  requestRender();
}
new ResizeObserver(resize).observe(vp);

/* ---------- cameras and views ---------- */
const toW = v => new THREE.Vector3(v[0], v[1], v[2]).applyQuaternion(root.quaternion);
const tmpB = new THREE.Box3();
function boxOf(list) {
  const b = new THREE.Box3();
  for (const m of list) { tmpB.copy(m.geometry.boundingBox).translate(m.position).translate(m.parent.position); b.union(tmpB); }
  return b;
}
const visMeshes = () => meshes.filter(m => m.visible);
function frameBox(b, dir) {
  if (b.isEmpty()) b = app.box.clone();
  const cM = b.getCenter(new THREE.Vector3()), r = Math.max(b.getSize(new THREE.Vector3()).length() / 2, 20), cW = root.localToWorld(cM.clone());
  const d = dir ? toW(dir).normalize() : cam.position.clone().sub(controls.target).normalize();
  const dist = r / Math.sin(THREE.MathUtils.degToRad(persp.fov / 2)) * 1.02;
  controls.target.copy(cW);
  persp.position.copy(cW).addScaledVector(d, dist);
  ortho.position.copy(cW).addScaledVector(d, Math.max(dist, r * 4, 8000)); ortho.userData.hh = r * 1.04; ortho.zoom = 1;
  resize(); cam.lookAt(cW); controls.update(); requestRender();
}
const VIEWS = { iso: [-1, -1.2, 0.8], port: [0, -1, 0], bow: [-1, 0, 0], stern: [1, 0, 0], top: [0, -0.001, 1], under: [0, -0.001, -1] };
function setView(name) { frameBox(boxOf(visMeshes()), VIEWS[name]); }
function setOrtho(on) {
  const d = cam.position.clone().sub(controls.target), dist = d.length(); d.normalize();
  const tanH = Math.tan(THREE.MathUtils.degToRad(persp.fov / 2));
  if (on && cam !== ortho) { ortho.userData.hh = dist * tanH; ortho.zoom = 1; ortho.position.copy(controls.target).addScaledVector(d, Math.max(dist, 8000)); cam = ortho; }
  else if (!on && cam !== persp) { persp.position.copy(controls.target).addScaledVector(d, ortho.userData.hh / ortho.zoom / tanH); cam = persp; }
  controls.object = cam; resize(); cam.lookAt(controls.target); controls.update(); requestRender();
}

/* ---------- picking ---------- */
const ray = new THREE.Raycaster(), ndc = new THREE.Vector2();
function pick(ev) {
  const r = cv.getBoundingClientRect();
  ndc.set(((ev.clientX - r.left) / r.width) * 2 - 1, -((ev.clientY - r.top) / r.height) * 2 + 1);
  ray.setFromCamera(ndc, cam);
  const list = meshes.filter(m => m.visible && !(shellMode === 'xray' && SHELLS.has(m.userData.pt._comp.id)));
  for (const h of ray.intersectObjects(list, false)) if (!secPlane || secPlane.distanceToPoint(h.point) >= -0.01) return h;
  return null;
}
const modelPt = h => root.worldToLocal(h.point.clone()).sub(h.object.position).sub(h.object.parent.position);
const xyz = v => `FS ${nf(v.x)} · BL ${nf(v.y)} · WL ${nf(v.z)}`;
const status = $('#status'), DEF_STATUS = status.innerHTML;
function setHover(pt, h) {
  if (pt !== hovPt) { const old = hovPt; hovPt = pt; if (old) applyMat(old._mesh); if (pt) applyMat(pt._mesh); requestRender(); }
  status.innerHTML = pt ? `<span><b>${esc(pt.name)}</b> ${esc(pt.id)} · ${esc(pt._comp.name)}</span><span>${h ? xyz(modelPt(h)) : ''}</span>` : DEF_STATUS;
}
let hovEv = null, hovT = 0;
cv.addEventListener('pointermove', e => { if (e.buttons || !ready) return; hovEv = e; if (!hovT) hovT = setTimeout(() => { hovT = 0; const h = pick(hovEv); setHover(h ? h.object.userData.pt : null, h); }, 60); });
cv.addEventListener('pointerleave', () => { clearTimeout(hovT); hovT = 0; setHover(null); });
let down = null;
cv.addEventListener('pointerdown', e => { down = [e.clientX, e.clientY]; });
cv.addEventListener('pointerup', e => {
  if (!down || !ready) return; const moved = Math.hypot(e.clientX - down[0], e.clientY - down[1]); down = null; if (moved > 5) return;
  const h = pick(e);
  if (measureOn) { if (h) addMeasure(h); return; }
  if (!h) { clearSel(); return; }
  const pt = h.object.userData.pt;
  if (sel && sel.c === pt._comp && (sel.kind === 'comp' || sel.pt !== pt)) selectPart(pt); else if (sel && sel.pt === pt) selectComp(pt._comp); else selectComp(pt._comp, pt);
});
cv.addEventListener('dblclick', () => { if (sel) frameBox(boxOf((sel.kind === 'part' ? [sel.pt] : sel.c.parts).map(p => p._mesh))); });

/* ---------- selection and datasheets ---------- */
function selectPart(pt) { sel = { kind: 'part', pt, c: pt._comp }; selSet = new Set([pt]); refresh(); showSheet(); reveal(pt._comp, pt); }
function selectComp(c, hint) { sel = { kind: 'comp', c, pt: hint || null }; selSet = new Set(c.parts); refresh(); showSheet(); reveal(c, hint); }
function clearSel() { if (!sel) return; sel = null; selSet = new Set(); refresh(); showSheet(); $$('.row.on').forEach(r => r.classList.remove('on')); }
Object.assign(app, { selectPart, selectComp, clearSel, get sel() { return sel; } });

const envOf = pt => (pt.shell ? 'Pressure wall: sea pressure outside, 1 atm inside' : pt.int ? 'Inside a dry housing at 1 atm' : 'At full sea pressure (wetted, flooded or oil-filled): 61.2 MPa at 6,000 m');
function matHtml(k) {
  const d = MAT[k], v = (x, u, dd = 0) => (x ? `${nf(x, dd)} ${u}` : '–');
  return `<h3>Material</h3><dl class="kv"><dt>Material</dt><dd>${esc(d.name)}</dd>${d.std ? `<dt>Bought to</dt><dd>${esc(d.std)}</dd>` : ''}<dt>Density</dt><dd>${nf(d.rho)} kg/m³</dd>
  <dt>Young's modulus</dt><dd>${v(d.E, 'GPa', d.E < 10 ? 1 : 0)}</dd><dt>Poisson's ratio</dt><dd>${d.nu}</dd><dt>Yield strength</dt><dd>${v(d.sy, 'MPa')}</dd><dt>Tensile strength</dt><dd>${v(d.uts, 'MPa')}</dd></dl>${d.why ? `<p>${esc(d.why)}</p>` : ''}`;
}
function partHtml(pt) {
  const c = pt._comp, s = SYS.get(c.sys), z = pt._sizeV;
  return `<div class="crumb"><span class="dot" style="--c:${s.col}"></span>${esc(s.name)} › <button data-selc="${c.id}">${esc(c.pn)} ${esc(c.name)}</button></div>
  <h2>${esc(pt.name)}</h2><div class="pid">${esc(pt.id)} · ${esc(MAT[pt.mat].name)}</div>
  <div class="acts"><button data-a="zoom">Zoom to part</button><button data-a="hide">Hide part</button><button data-a="isolate">Isolate assembly</button><button data-a="cut">Section here</button></div>
  <dl class="kv"><dt>Mass</dt><dd>${massTxt(pt._kg)}${(pt.qty || 1) > 1 ? ` (${pt.qty} off)` : ''}</dd><dt>Volume</dt><dd>${nf(pt._L, pt._L < 1 ? 3 : 2)} L</dd>
  <dt>Centroid</dt><dd>${xyz(pt._ctrV)}</dd><dt>Size</dt><dd>${nf(z.x)} × ${nf(z.y)} × ${nf(z.z)} mm (FS × BL × WL)</dd><dt>Works</dt><dd>${esc(envOf(pt))}</dd></dl>
  ${pt.note ? `<p class="note">${esc(pt.note)}</p>` : ''}${matHtml(pt.mat)}
  <h3>Part of: ${esc(c.name)}</h3><p>${esc(c.info.role || '')}</p><div class="acts"><button data-selc="${c.id}">Open the assembly datasheet</button></div>`;
}
function compHtml(c) {
  const s = SYS.get(c.sys), row = rowOf.get(c.id), I = c.info || {};
  const sets = [['Pressure housing', p => p.shell], ['Inside the housing (dry, 1 atm)', p => p.int && !p.shell], ['Exposed to the sea', p => !p.int && !p.shell]];
  const pl = sets.map(([t, f]) => {
    const ps = c.parts.filter(f); if (!ps.length) return '';
    return `<tr><th colspan="2">${t} · ${ps.length}</th></tr>` + ps.map(p => `<tr data-selp="${p.id}"${sel && sel.pt === p ? ' class="on"' : ''}><td>${esc(p.name)}<div class="pn">${esc(p.id)} · ${esc(MAT[p.mat].name)}</div></td><td class="n">${massTxt(p._kg)}</td></tr>`).join('');
  }).join('');
  return `<div class="crumb"><span class="dot" style="--c:${s.col}"></span>${esc(s.name)}</div>
  <h2>${esc(c.name)}</h2><div class="pid">${esc(c.pn)} · ${c.parts.length} parts${sel && sel.pt ? ` · you clicked <button class="chip" data-selp="${sel.pt.id}">${esc(sel.pt.name)}</button>` : ''}</div>
  <div class="acts"><button data-a="zoom">Zoom to</button><button data-a="isolate">Isolate</button><button data-a="inside">Look inside</button><button data-a="hidec">Hide</button><button data-a="drawing">Drawing</button></div>
  <div class="stats"><div class="stat"><b>${massTxt(row.kg)}</b><span>mass in air</span></div><div class="stat"><b>${nf(row.L, 1)} L</b><span>water displaced</span></div><div class="stat"><b>${wetTxt(row.wet)}</b><span>weight in water</span></div></div>
  ${I.role ? `<h3>What it does</h3><p>${esc(I.role)}</p>` : ''}${I.how ? `<h3>How it works</h3><p>${esc(I.how)}</p>` : ''}
  ${I.spec && I.spec.length ? `<h3>Specification</h3><table class="spec">${I.spec.map(r => `<tr><td>${esc(r[0])}</td><td>${esc(r[1])}</td></tr>`).join('')}</table>` : ''}
  ${I.design ? `<h3>Design and sizing</h3><p>${esc(I.design)}</p>` : ''}${I.eq ? `<h3>Comparable equipment</h3><p>${esc(I.eq)}</p>` : ''}${I.test ? `<h3>Tests</h3><p>${esc(I.test)}</p>` : ''}
  <h3>Parts</h3><p class="hint">Click a row to select that part in the model.</p><table class="pl">${pl}</table>`;
}
function overviewHtml() {
  const z = app.box.getSize(new THREE.Vector3());
  const sk = MD.SYS.map(s => ({ s, kg: A.rows.filter(r => r.comp.sys === s.id).reduce((t, r) => t + r.kg, 0) })), mx = Math.max(...sk.map(x => x.kg));
  return `<h2>The whole vehicle</h2><p class="hint">Click any part in the model or the tree. The first click opens its assembly, a sensor say, with everything inside it; click again to drill down to the one part.</p>
  <div class="stats"><div class="stat"><b>${nf(A.mass)} kg</b><span>mass in air</span></div><div class="stat"><b>${nf(A.disp)} L</b><span>displacement</span></div><div class="stat"><b>${nf(z.x / 1000, 2)} m</b><span>length overall</span></div>
  <div class="stat"><b>${nf(z.y / 1000, 2)} m</b><span>beam</span></div><div class="stat"><b>${nf(z.z / 1000, 2)} m</b><span>height</span></div><div class="stat"><b>${nf(NPARTS)}</b><span>parts in ${comps.length} assemblies</span></div></div>
  <h3>Mass by system</h3><div class="bars">${sk.map(x => `<div class="bar"><div>${esc(x.s.name)}<i style="--c:${x.s.col};width:${(x.kg / mx * 100).toFixed(1)}%"></i></div><span class="n">${nf(x.kg)} kg</span></div>`).join('')}</div>
  <h3>Coordinates</h3><p>Positions are given as FS, millimetres aft of the nose tip; BL, millimetres to starboard of the centreline; and WL, millimetres above the bottom of the skids. The fairing and syntactic foam start in X-ray so the frame and the housings inside show; switch them to solid or hidden from the toolbar.</p>`;
}
const sheetEl = $('#sheet');
function showSheet() { sheetEl.innerHTML = !sel ? overviewHtml() : sel.kind === 'part' ? partHtml(sel.pt) : compHtml(sel.c); sheetEl.scrollTop = 0; }
sheetEl.addEventListener('click', e => {
  const b = e.target.closest('[data-selc],[data-selp],[data-a]'); if (!b) return;
  if (b.dataset.selc) return selectComp(compById.get(b.dataset.selc));
  if (b.dataset.selp) return selectPart(partById.get(b.dataset.selp));
  const a = b.dataset.a, c = sel && sel.c, list = sel ? (sel.kind === 'part' ? [sel.pt] : c.parts) : [];
  if (a === 'zoom') frameBox(boxOf(list.map(p => p._mesh)));
  else if (a === 'hide' || a === 'hidec') { for (const p of list) p._mesh.userData.on = false; refresh(); updateEyes(); }
  else if (a === 'isolate' || a === 'inside') {
    for (const m of meshes) m.userData.on = m.userData.pt._comp === c && (a === 'isolate' || !m.userData.pt.shell);
    refresh(); updateEyes(); frameBox(boxOf(c.parts.map(p => p._mesh)));
  } else if (a === 'cut') { const p = sel.pt || null, x = (p ? p._ctrV : c._ctrV).x; setSection('fs', x); }
  else if (a === 'drawing') { app.drawComp = c; location.hash = '#drawings'; }
});

/* ---------- model tree ---------- */
const treeEl = $('#tree'), qEl = $('#q');
function buildTree() {
  treeEl.innerHTML = MD.SYS.map(s => {
    const cs = comps.filter(c => c.sys === s.id); if (!cs.length) return '';
    return `<div class="sys" data-sys="${s.id}"><div class="row srow"><button class="eye" data-eye="s${s.id}" aria-label="Show or hide ${esc(s.name)}"></button><span class="dot" style="--c:${s.col}"></span><b>${esc(s.name)}</b><em>${cs.length}</em></div>` +
      cs.map(c => `<div class="comp" data-c="${c.id}"><div class="row crow"><button class="car" data-car="${c.id}" aria-expanded="false" aria-label="List the parts of ${esc(c.name)}"></button><button class="eye" data-eye="c${c.id}" aria-label="Show or hide ${esc(c.name)}"></button><button class="nm" data-selc="${c.id}"><span class="pn">${esc(c.pn)}</span><span>${esc(c.name)}</span></button></div><div class="kids" hidden></div></div>`).join('') + '</div>';
  }).join('');
  $('#tstat').textContent = `${comps.length} assemblies · ${nf(NPARTS)} parts`;
  updateEyes();
}
function kidsHtml(c, only) {
  return c.parts.filter(p => !only || only.has(p)).map(p => `<div class="row prow" data-p="${p.id}"><button class="eye" data-eye="p${p.id}" aria-label="Show or hide ${esc(p.name)}"></button><button class="nm" data-selp="${p.id}"><span class="pn">${esc(p.id.slice(-3))}</span><span>${esc(p.name)}</span></button></div>`).join('');
}
function expand(c, open, only) {
  const el = treeEl.querySelector(`.comp[data-c="${c.id}"]`); if (!el) return;
  const kids = $('.kids', el), car = $('.car', el);
  if (open) { kids.innerHTML = kidsHtml(c, only); kids.hidden = false; car.setAttribute('aria-expanded', 'true'); } else { kids.hidden = true; kids.innerHTML = ''; car.setAttribute('aria-expanded', 'false'); }
  updateEyes(el);
}
const visState = list => { let on = 0; for (const p of list) if (p._mesh.userData.on) on++; return on === 0 ? 'off' : on === list.length ? '' : 'mix'; };
function updateEyes(scope = treeEl) {
  for (const b of $$('[data-eye]', scope)) {
    const k = b.dataset.eye, id = k.slice(1);
    const st = k[0] === 'p' ? (partById.get(id)._mesh.userData.on ? '' : 'off') : visState(k[0] === 'c' ? compById.get(id).parts : comps.filter(c => c.sys === +id).flatMap(c => c.parts));
    b.className = 'eye' + (st ? ' ' + st : '');
  }
}
function reveal(c, pt) {
  $$('.row.on', treeEl).forEach(r => r.classList.remove('on'));
  const el = treeEl.querySelector(`.comp[data-c="${c.id}"]`); if (!el) return;
  if (pt && $('.kids', el).hidden) expand(c, true);
  const row = pt ? el.querySelector(`.prow[data-p="${pt.id}"]`) : $('.crow', el);
  if (row) { row.classList.add('on'); if (sel && sel.kind === 'comp' && pt) $('.crow', el).classList.add('on'); row.scrollIntoView({ block: 'nearest' }); }
}
treeEl.addEventListener('click', e => {
  const b = e.target.closest('button'); if (!b) return;
  if (b.dataset.car) { const c = compById.get(b.dataset.car); expand(c, b.getAttribute('aria-expanded') !== 'true'); return; }
  if (b.dataset.selc) return selectComp(compById.get(b.dataset.selc));
  if (b.dataset.selp) return selectPart(partById.get(b.dataset.selp));
  if (b.dataset.eye) {
    const k = b.dataset.eye, id = k.slice(1);
    const list = k[0] === 'p' ? [partById.get(id)] : k[0] === 'c' ? compById.get(id).parts : comps.filter(c => c.sys === +id).flatMap(c => c.parts);
    const show = k[0] === 'p' ? !list[0]._mesh.userData.on : visState(list) === 'off';
    for (const p of list) p._mesh.userData.on = show;
    refresh(list.map(p => p._mesh)); updateEyes();
  }
});
qEl.addEventListener('input', () => {
  const q = qEl.value.trim().toLowerCase();
  for (const s of $$('.sys', treeEl)) {
    let any = false;
    for (const el of $$('.comp', s)) {
      const c = compById.get(el.dataset.c);
      if (!q) { el.hidden = false; any = true; if (!$('.kids', el).hidden) expand(c, false); continue; }
      const cm = `${c.pn} ${c.name}`.toLowerCase().includes(q);
      const hits = new Set(c.parts.filter(p => `${p.id} ${p.name} ${MAT[p.mat].name}`.toLowerCase().includes(q)));
      el.hidden = !cm && !hits.size; any = any || !el.hidden;
      if (hits.size && !cm) expand(c, true, hits); else if (!$('.kids', el).hidden) expand(c, false);
    }
    s.hidden = !any;
  }
});

/* ---------- toolbar ---------- */
const press = (b, on) => b && b.setAttribute('aria-pressed', on ? 'true' : 'false');
$('.tb').addEventListener('click', e => {
  const b = e.target.closest('button'); if (!b || !ready) return;
  if (b.dataset.view) return setView(b.dataset.view);
  const a = b.dataset.act;
  if (a === 'fit') setView(null);
  else if (a === 'ortho') { setOrtho(cam !== ortho); press(b, cam === ortho); }
  else if (a === 'labels') { labelsOn = !labelsOn; press(b, labelsOn); $('#labels').hidden = !labelsOn; requestRender(); }
  else if (a === 'cg') { cgOn = !cgOn; press(b, cgOn); gM.visible = bM.visible = cgOn; requestRender(); }
  else if (a === 'measure') { measureOn = !measureOn; press(b, measureOn); if (!measureOn) clearMeasure(); status.innerHTML = measureOn ? 'Measure: click two points on the model' : DEF_STATUS; }
  else if (a === 'edges') { b.disabled = true; ensureEdges(f => { status.textContent = `Finding edges… ${Math.round(f * 100)}%`; }).then(() => { b.disabled = false; edgesOn = !edgesOn; press(b, edgesOn); for (const m of meshes) { const ls = m.userData.edges; ls.material = edgeMat; ls.visible = edgesOn; } status.innerHTML = DEF_STATUS; requestRender(); }); }
  else if (a === 'showall') { for (const m of meshes) m.userData.on = true; refresh(); updateEyes(); }
});
$('#shellSel').addEventListener('change', e => { shellMode = e.target.value; refresh(); });
$('#colSel').addEventListener('change', e => { colourMode = e.target.value; refresh(); });
window.addEventListener('keydown', e => {
  if (!ready || e.target.closest('input,select,textarea') || $('#v-model').hidden) return;
  if (e.key === 'f' || e.key === 'F') setView(null);
  else if (e.key === 'Escape') { clearSel(); clearMeasure(); }
});

/* ---------- section plane ---------- */
const secAx = $('#secAx'), secVal = $('#secVal'), secFlip = $('#secFlip');
let flipped = false;
const AX = { fs: [1, 0, 0], bl: [0, 1, 0], wl: [0, 0, 1] };
function setSection(axis, val) {
  if (axis && axis !== secAx.value) secAx.value = axis;
  const ax = secAx.value;
  secVal.disabled = secFlip.disabled = ax === 'off';
  if (ax === 'off') { secPlane = null; renderer.clippingPlanes = []; requestRender(); return; }
  const k = ax === 'fs' ? 'x' : ax === 'bl' ? 'y' : 'z', lo = Math.floor(app.box.min[k]), hi = Math.ceil(app.box.max[k]);
  secVal.min = lo; secVal.max = hi;
  if (val !== undefined) secVal.value = Math.round(val); else if (axis) secVal.value = Math.round(app.ctr[k]);
  const n = AX[ax], v = +secVal.value, nm = toW(n).multiplyScalar(flipped ? 1 : -1), p = toW(n).multiplyScalar(v);
  secPlane = new THREE.Plane().setFromNormalAndCoplanarPoint(nm, p);
  renderer.clippingPlanes = [secPlane];
  status.textContent = `Section ${ax.toUpperCase()} ${nf(v)} mm: cut faces are hatched`;
  requestRender();
}
secAx.addEventListener('change', () => setSection(secAx.value));
secVal.addEventListener('input', () => setSection());
secFlip.addEventListener('click', () => { flipped = !flipped; setSection(); });

/* ---------- explode ---------- */
$('#exVal').addEventListener('input', e => {
  explode = +e.target.value / 100;
  for (const c of comps) {
    groups.get(c.id).position.copy(c._ex).multiplyScalar(explode);
    if (SHELLS.has(c.id)) for (const pt of c.parts) pt._mesh.position.copy(pt._ex).multiplyScalar(explode);
  }
  root.updateMatrixWorld(true); requestRender();
});

/* ---------- labels, CG/CB markers, measuring ---------- */
const labelsEl = $('#labels'); labelsEl.hidden = true;
const labEls = new Map();
function makeLabels() {
  labelsEl.innerHTML = comps.map(c => `<div class="lab" data-selc="${c.id}"><i></i><span>${esc(c.name.length > 34 ? c.name.slice(0, 32) + '…' : c.name)}</span></div>`).join('');
  for (const el of $$('.lab', labelsEl)) labEls.set(el.dataset.selc, el);
  labelsEl.addEventListener('click', e => { const el = e.target.closest('.lab'); if (el) selectComp(compById.get(el.dataset.selc)); });
}
const v3 = new THREE.Vector3();
function toScreen(pModel, offset) {
  v3.copy(pModel); if (offset) v3.add(offset);
  v3.applyMatrix4(root.matrixWorld);
  if (secPlane && secPlane.distanceToPoint(v3) < 0) return null;
  v3.project(cam);
  if (v3.z < -1 || v3.z > 1) return null;
  return [(v3.x + 1) / 2 * vp.clientWidth, (1 - v3.y) / 2 * vp.clientHeight];
}
function placeOverlays() {
  if (labelsOn) {
    const W = vp.clientWidth, H = vp.clientHeight, placed = [];
    for (const el of labEls.values()) el.style.display = 'none';
    const order = comps.filter(c => c.parts.some(p => p._mesh.visible)).sort((a, b) => b._size - a._size);
    for (const c of order) {
      const s = toScreen(c._ctrV, groups.get(c.id).position); if (!s) continue;
      const el = labEls.get(c.id); el.style.display = '';
      const w = el.offsetWidth, h = el.offsetHeight, r = [s[0] - 6, s[1] - h / 2 - 2, s[0] + w + 2, s[1] + h / 2 + 2];
      if (r[0] < 0 || r[2] > W || r[1] < 44 || r[3] > H - 70 || placed.some(q => !(r[2] < q[0] || r[0] > q[2] || r[3] < q[1] || r[1] > q[3]))) { el.style.display = 'none'; continue; }
      placed.push(r); el.style.transform = `translate(${s[0] - 3.5}px,${s[1] - h / 2}px)`;
    }
  }
  for (const [el, m, on] of [[$('#tagG'), gM, cgOn], [$('#tagB'), bM, cgOn]]) {
    const s = on && toScreen(m.position); el.style.display = s ? 'block' : 'none';
    if (s) el.style.transform = `translate(${s[0] + 10}px,${s[1] - 10}px)`;
  }
  const ml = $('#mlab');
  if (meas.pts.length === 2) { const mid = meas.pts[0].m.clone().add(meas.pts[1].m).multiplyScalar(0.5), s = toScreen(mid); ml.style.display = s ? 'block' : 'none'; if (s) ml.style.transform = `translate(${s[0] + 8}px,${s[1] + 8}px)`; } else ml.style.display = 'none';
}
const markMat = col => new THREE.MeshBasicMaterial({ color: col, depthTest: false, transparent: true });
const gM = new THREE.Mesh(new THREE.SphereGeometry(30, 24, 16), markMat(0x111111)), bM = new THREE.Mesh(new THREE.SphereGeometry(30, 24, 16), markMat(0xff5a1f));
gM.position.set(...A.CG); bM.position.set(...A.CB); gM.renderOrder = bM.renderOrder = 20; gM.visible = bM.visible = false; root.add(gM, bM);
const meas = { pts: [], obj: null };
function clearMeasure() { meas.pts = []; if (meas.obj) { root.remove(meas.obj); meas.obj = null; } requestRender(); }
function addMeasure(h) {
  const m = modelPt(h); if (meas.pts.length >= 2) clearMeasure();
  meas.pts.push({ m });
  if (meas.obj) root.remove(meas.obj);
  const g = new THREE.Group(), pts = meas.pts.map(p => p.m);
  for (const p of pts) { const s = new THREE.Mesh(new THREE.SphereGeometry(6, 16, 10), markMat(0xff5a1f)); s.position.copy(p); s.renderOrder = 21; g.add(s); }
  if (pts.length === 2) {
    const l = new THREE.Line(new THREE.BufferGeometry().setFromPoints(pts), new THREE.LineBasicMaterial({ color: 0xff5a1f, depthTest: false })); l.renderOrder = 21; g.add(l);
    const d = pts[1].clone().sub(pts[0]);
    $('#mlab').textContent = `${nf(d.length(), 1)} mm  (ΔFS ${nf(d.x, 1)}, ΔBL ${nf(d.y, 1)}, ΔWL ${nf(d.z, 1)})`;
    status.innerHTML = `Distance <b>${nf(d.length(), 1)} mm</b> · ΔFS ${nf(d.x, 1)} · ΔBL ${nf(d.y, 1)} · ΔWL ${nf(d.z, 1)} · click again to start a new measurement`;
  } else status.innerHTML = `First point ${xyz(m)}: click the second point`;
  meas.obj = g; root.add(g); requestRender();
}

/* ---------- edges (for the CAD look and the drawings) ---------- */
let edgesReady = null;
function ensureEdges(onProg) {
  if (edgesReady) return edgesReady;
  edgesReady = new Promise(res => {
    let i = 0;
    const step = () => {
      const t0 = performance.now();
      while (i < meshes.length && performance.now() - t0 < 40) {
        const m = meshes[i++], ls = new THREE.LineSegments(new THREE.EdgesGeometry(m.geometry, 28), edgeMat);
        ls.visible = false; ls.raycast = () => {}; m.add(ls); m.userData.edges = ls;
      }
      if (onProg) onProg(i / meshes.length);
      if (i < meshes.length) setTimeout(step, 0); else res();
    };
    step();
  });
  return edgesReady;
}

/* ---------- orthographic snapshots for the drawings: true scale, white sheet, shaded with edges ---------- */
let drw = null;
function snapshot(o) {
  // o: d, u, v (model unit vectors: toward the viewer, right, up), keep(pt), scale (sheet mm per model mm), ppm (pixels per sheet mm), pad (model mm)
  //    cut {n, c}: section, keeps the model where n.x <= c and hatches the cut faces
  //    ids 'part' | 'comp': also returns, for each visible part or assembly, a point on the sheet where it shows (for balloon leaders)
  const keep = o.keep || (() => true), ppm = o.ppm || 4, pad = o.pad || 0;
  const d = new THREE.Vector3(...o.d).normalize(), u = new THREE.Vector3(...o.u).normalize(), v = new THREE.Vector3(...o.v).normalize();
  const saved = meshes.map(m => [m, m.visible, m.material, m.position.clone(), m.userData.edges && m.userData.edges.visible, m.userData.edges && m.userData.edges.material]);
  const gpos = [...groups.values()].map(g => [g, g.position.clone()]);
  const extra = [gM.visible, bM.visible, meas.obj && meas.obj.visible];
  let lo = [1e9, 1e9, 1e9], hi = [-1e9, -1e9, -1e9];
  const corner = new THREE.Vector3();
  for (const g of groups.values()) g.position.set(0, 0, 0);
  for (const m of meshes) {
    const on = m.userData.on && keep(m.userData.pt);
    m.visible = on; m.position.set(0, 0, 0); m.material = o.cut ? hatchOf(m.userData.pt) : drawMat;
    if (m.userData.edges) { m.userData.edges.visible = on; m.userData.edges.material = lineMat; }
    if (!on) continue;
    const b = m.geometry.boundingBox;
    for (let k = 0; k < 8; k++) {
      corner.set(k & 1 ? b.max.x : b.min.x, k & 2 ? b.max.y : b.min.y, k & 4 ? b.max.z : b.min.z);
      const q = [corner.dot(u), corner.dot(v), corner.dot(d)];
      for (let j = 0; j < 3; j++) { lo[j] = Math.min(lo[j], q[j]); hi[j] = Math.max(hi[j], q[j]); }
    }
  }
  gM.visible = bM.visible = false; if (meas.obj) meas.obj.visible = false;
  root.updateMatrixWorld(true);
  lo = [lo[0] - pad, lo[1] - pad, lo[2]]; hi = [hi[0] + pad, hi[1] + pad, hi[2]];
  const wM = hi[0] - lo[0], hM = hi[1] - lo[1];
  let ppx = ppm; const maxPx = 4096; if (Math.max(wM, hM) * o.scale * ppx > maxPx) ppx = maxPx / (Math.max(wM, hM) * o.scale);
  const W = Math.max(8, Math.round(wM * o.scale * ppx)), H = Math.max(8, Math.round(hM * o.scale * ppx));
  const cM = u.clone().multiplyScalar((lo[0] + hi[0]) / 2).addScaledVector(v, (lo[1] + hi[1]) / 2).addScaledVector(d, hi[2] + 2000);
  const camO = new THREE.OrthographicCamera(-wM / 2, wM / 2, hM / 2, -hM / 2, 1, hi[2] - lo[2] + 4000);
  camO.position.copy(root.localToWorld(cM.clone())); camO.up.copy(v.clone().applyQuaternion(root.quaternion));
  camO.lookAt(root.localToWorld(cM.clone().addScaledVector(d, -1)));
  if (!drw) { drw = new THREE.WebGLRenderer({ antialias: true, preserveDrawingBuffer: true }); drw.setPixelRatio(1); }
  drw.setClearColor(0xffffff, 1); drw.setSize(W, H, false);
  if (o.cut) { const n = toW(o.cut.n); drw.clippingPlanes = [new THREE.Plane().setFromNormalAndCoplanarPoint(n.clone().multiplyScalar(-1), n.clone().multiplyScalar(o.cut.c))]; }
  else drw.clippingPlanes = [];
  const keepEnv = scene.environment; scene.environment = null;
  drw.render(scene, camO);
  const url = drw.domElement.toDataURL('image/png');
  let anchors = null;
  if (o.ids) {   // flat-colour pass: each part (or assembly) drawn in its own colour, read back, a well-inside pixel kept
    const keys = [], idOf = new Map();
    for (const m of meshes) {
      if (m.userData.edges) m.userData.edges.visible = false;
      if (!m.visible) continue;
      const pt = m.userData.pt, k = o.ids === 'comp' ? pt._comp.id : pt.id;
      if (!idOf.has(k)) { idOf.set(k, keys.length); keys.push(k); }
      m.material = idMat(idOf.get(k) + 1);
    }
    const rt = new THREE.WebGLRenderTarget(W, H);
    drw.setRenderTarget(rt); drw.setClearColor(0x000000, 1); drw.clear(); drw.render(scene, camO);
    const buf = new Uint8Array(W * H * 4); drw.readRenderTargetPixels(rt, 0, 0, W, H, buf);
    drw.setRenderTarget(null); rt.dispose(); drw.setClearColor(0xffffff, 1);
    const n = keys.length, cnt = new Float64Array(n), sx = new Float64Array(n), sy = new Float64Array(n), best = new Float64Array(n).fill(Infinity), bx = new Int32Array(n), by = new Int32Array(n);
    for (let y = 0, i = 0; y < H; y++) for (let x = 0; x < W; x++, i += 4) { const id = buf[i] + 256 * buf[i + 1] - 1; if (id >= 0 && id < n) { cnt[id]++; sx[id] += x; sy[id] += y; } }
    // the pixel of each id nearest its centroid that also has the same id on all four sides 3 px away (not on a sliver edge)
    const at = (x, y) => (x < 0 || y < 0 || x >= W || y >= H ? -1 : buf[4 * (y * W + x)] + 256 * buf[4 * (y * W + x) + 1] - 1);
    for (let y = 0, i = 0; y < H; y++) for (let x = 0; x < W; x++, i += 4) {
      const id = buf[i] + 256 * buf[i + 1] - 1; if (id < 0 || id >= n) continue;
      const dx = x - sx[id] / cnt[id], dy = y - sy[id] / cnt[id], d2 = dx * dx + dy * dy;
      if (d2 < best[id] && at(x - 3, y) === id && at(x + 3, y) === id && at(x, y - 3) === id && at(x, y + 3) === id) { best[id] = d2; bx[id] = x; by[id] = y; }
    }
    anchors = new Map();
    keys.forEach((k, j) => { if (cnt[j] && best[j] < Infinity) anchors.set(k, { px: cnt[j], x: (bx[j] + 0.5) / ppx, y: (H - by[j] - 0.5) / ppx }); });
  }
  drw.clippingPlanes = [];
  scene.environment = keepEnv;
  for (const [m, vis, mat, pos, ev, em] of saved) { m.visible = vis; m.material = mat; m.position.copy(pos); if (m.userData.edges) { m.userData.edges.visible = ev; m.userData.edges.material = em; } }
  for (const [g, p] of gpos) g.position.copy(p);
  gM.visible = extra[0]; bM.visible = extra[1]; if (meas.obj) meas.obj.visible = extra[2];
  root.updateMatrixWorld(true); requestRender();
  const s = o.scale;
  return { url, W, H, w: wM * s, h: hM * s, lo, hi, u, v, d, anchors, proj: p => { const q = new THREE.Vector3(...p); return [(q.dot(u) - lo[0]) * s, (hi[1] - q.dot(v)) * s]; } };
}

/* ---------- saving files: the page's downloads capability, or a plain download when run locally ---------- */
let dlNs = null, dlAsked = null;
function downloads() { if (!dlAsked) dlAsked = (async () => { try { if (window.claude && typeof window.claude.use === 'function') dlNs = await window.claude.use('downloads'); } catch (e) { dlNs = null; } return dlNs; })(); return dlAsked; }
async function saveFile(filename, data, type = 'application/octet-stream') {
  const ns = await downloads();
  if (ns) {
    try { await ns.save({ filename, data }); return 'saved'; }
    catch (e) {
      const why = { declined: 'Not saved: the download was declined.', rate_limited: 'Another save is still waiting for an answer; try again in a moment.', rejected_extension: 'This file type cannot be saved here.', extension_not_enabled: 'This file type cannot be saved here.', too_large: 'This file is too large to save here.', host_unavailable: 'This app cannot save files; open the page in a browser or on a computer to save it.' };
      throw new Error(why[e && e.code] || 'Saving files is not available in this view.');
    }
  }
  if (window.claude) throw new Error('This view does not allow saving files.');
  const url = URL.createObjectURL(data instanceof Blob ? data : new Blob([data], { type }));
  const a = document.createElement('a'); a.href = url; a.download = filename; document.body.appendChild(a); a.click(); a.remove();
  setTimeout(() => URL.revokeObjectURL(url), 15000);
  return 'downloaded';
}
Object.assign(app, { snapshot, ensureEdges, saveFile, downloads, frameBox, boxOf, setView, setSection, refresh, scene, renderer });

/* ---------- views (hash routing) ---------- */
const VIEWNAMES = ['model', 'mass', 'fea', 'drawings', 'parts', 'export'];
let panels = null;
function route() {
  const v = VIEWNAMES.includes(location.hash.slice(1)) ? location.hash.slice(1) : 'model';
  for (const k of VIEWNAMES) $('#v-' + k).hidden = k !== v;
  for (const a of $$('nav.tabs a')) a.setAttribute('aria-selected', a.dataset.v === v ? 'true' : 'false');
  if (v === 'model') resize();
  if (panels && ready) panels.show(v);
}
window.addEventListener('hashchange', route);
route();

/* ---------- start ---------- */
(async () => {
  try {
    const t0 = performance.now();
    const tri = await buildAll();
    computeBounds(); buildTree(); makeLabels(); showSheet(); refresh();
    app.triangles = tri; app.buildMs = Math.round(performance.now() - t0);
    ready = true; prog.hidden = true;
    resize(); setView('iso');
    status.innerHTML = `${DEF_STATUS} · ${nf(NPARTS)} parts, ${nf(tri)} triangles`;
    downloads();
    panels = initPanels(app);
    route();
  } catch (err) {
    console.error(err);
    setProg(`The model could not be built: ${err.message}`, 0);
  }
})();
