/* STEP AP214 writer for the RATNAKAR kernel. Revolved and extruded profiles become exact B-rep
   solids (planes, cylinders, cones, spheres, tori, lines and circles); free-form meshes become
   faceted solids. Every solid is built as in-memory topology first, checked (each edge used once
   in each direction, closed loops, outward faces), then serialised. Runs in Node and in the page. */
(function (root, factory) {
  const node = typeof module === 'object' && module.exports;
  const api = factory(node ? require('./kernel.js') : root.RTK3.K);
  if (node) module.exports = api; else (root.RTK3 = root.RTK3 || {}).STEP = api;
})(typeof self !== 'undefined' ? self : this, function (K) {
'use strict';
const TOL = 1e-7;

/* ---------- in-memory topology ---------- */
const vert = p => ({ t: 'v', p });
const line = (a, b) => ({ t: 'line', p: a, d: K.sub(b, a) });
const circle = (c, ax, ref, r) => ({ t: 'circle', c, ax: K.nrm(ax), ref: K.nrm(ref), r });
const edge = (v0, v1, curve) => ({ t: 'e', v0, v1, curve });
const oe = (e, fwd) => ({ e, fwd });
const surf = (type, o, ax, ref, a = 0, b = 0) => ({ t: type, o, ax: K.nrm(ax), ref: K.nrm(ref), a, b });

function brepRev(s, m) {
  const P = s.P, n = P.length, F = [];
  const Z = K.ad(m, [0, 0, 1]), X = K.ad(m, [1, 0, 0]);
  const at = (r, z, neg) => K.ap(m, [neg ? -r : r, 0, z]);
  const V0 = [], V1 = [], AU = [], AL = [], S0 = [], S1 = [];
  for (let k = 0; k < n; k++) {
    const [r, z] = P[k];
    if (r < 1e-6) { V0[k] = V1[k] = vert(at(0, z)); continue; }
    V0[k] = vert(at(r, z)); V1[k] = vert(at(r, z, true));
    const c = circle(K.ap(m, [0, 0, z]), Z, X, r);
    AU[k] = edge(V0[k], V1[k], c); AL[k] = edge(V1[k], V0[k], c);
  }
  for (let j = 0; j < n; j++) {
    const p0 = P[j], p1 = P[(j + 1) % n], b = p0[2] || 0;
    if (p0[0] < 1e-6 && p1[0] < 1e-6 && Math.abs(b) < 1e-9) continue;
    let c0, c1;
    if (Math.abs(b) > 1e-9) {
      const a = K.arcOf(p0, p1, b);
      c0 = circle(at(a.cx, a.cy), K.ad(m, [0, b > 0 ? -1 : 1, 0]), X, a.r);
      c1 = circle(at(a.cx, a.cy, true), K.ad(m, [0, b > 0 ? 1 : -1, 0]), K.scl(X, -1), a.r);
    } else { c0 = line(at(p0[0], p0[1]), at(p1[0], p1[1])); c1 = line(at(p0[0], p0[1], true), at(p1[0], p1[1], true)); }
    S0[j] = edge(V0[j], V0[(j + 1) % n], c0); S1[j] = edge(V1[j], V1[(j + 1) % n], c1);
  }
  for (let j = 0; j < n; j++) {
    const k1 = (j + 1) % n, p0 = P[j], p1 = P[k1], b = p0[2] || 0;
    const r0 = p0[0], r1 = p1[0], z0 = p0[1], z1 = p1[1];
    if (r0 < 1e-6 && r1 < 1e-6 && Math.abs(b) < 1e-9) continue;
    if (Math.abs(b) < 1e-9 && Math.abs(z1 - z0) < 1e-9) { // plane annulus or disc
      const loops = [];
      if (r0 > 1e-6) loops.push({ r: r0, l: [oe(AU[j], true), oe(AL[j], true)] });
      if (r1 > 1e-6) loops.push({ r: r1, l: [oe(AL[k1], false), oe(AU[k1], false)] });
      loops.sort((a, c) => c.r - a.r);
      const nz = r1 > r0 ? K.scl(Z, -1) : Z;
      F.push({ bounds: loops.map((L, i) => ({ loop: L.l, outer: i === 0 })), s: surf('plane', K.ap(m, [0, 0, z0]), nz, X), sense: true });
      continue;
    }
    let S, sense;
    if (Math.abs(b) > 1e-9) {
      const a = K.arcOf(p0, p1, b);
      S = Math.abs(a.cx) < 1e-6 ? surf('sphere', K.ap(m, [0, 0, a.cy]), Z, X, a.r) : surf('torus', K.ap(m, [0, 0, a.cy]), Z, X, a.cx, a.r);
      sense = b > 0;
    } else if (Math.abs(r1 - r0) < 1e-9) { S = surf('cyl', K.ap(m, [0, 0, 0]), Z, X, r0); sense = z1 > z0; }
    else {
      const up = (r1 - r0) * (z1 - z0) > 0, wide = r1 > r0 ? [r1, z1] : [r0, z0];
      S = surf('cone', K.ap(m, [0, 0, wide[1]]), up ? Z : K.scl(Z, -1), X, wide[0], Math.atan(Math.abs(r1 - r0) / Math.abs(z1 - z0)));
      sense = z1 > z0;
    }
    const A = [], B = [];
    if (r0 > 1e-6) { A.push(oe(AU[j], true)); B.push(oe(AL[j], true)); }
    A.push(oe(S1[j], true)); B.push(oe(S0[j], true));
    if (r1 > 1e-6) { A.push(oe(AU[k1], false)); B.push(oe(AL[k1], false)); }
    A.push(oe(S0[j], false)); B.push(oe(S1[j], false));
    F.push({ bounds: [{ loop: A, outer: true }], s: S, sense }, { bounds: [{ loop: B, outer: true }], s: S, sense });
  }
  return F;
}

function brepExt(s, m) {
  const F = [], Zd = K.ad(m, [0, 0, 1]), Xd = K.ad(m, [1, 0, 0]);
  const at = (x, y, z) => K.ap(m, [x, y, z]);
  const top = [], bot = [];
  for (const P of [s.O, ...s.H]) {
    const n = P.length;
    const VB = P.map(p => vert(at(p[0], p[1], s.z0))), VT = P.map(p => vert(at(p[0], p[1], s.z1)));
    const EB = [], ET = [], EL = [];
    for (let i = 0; i < n; i++) EL[i] = edge(VB[i], VT[i], line(at(P[i][0], P[i][1], s.z0), at(P[i][0], P[i][1], s.z1)));
    for (let i = 0; i < n; i++) {
      const p0 = P[i], p1 = P[(i + 1) % n], b = p0[2] || 0;
      let cb, ct, S, sense = true;
      if (Math.abs(b) > 1e-9) {
        const a = K.arcOf(p0, p1, b), ax = K.ad(m, [0, 0, b > 0 ? 1 : -1]);
        cb = circle(at(a.cx, a.cy, s.z0), ax, Xd, a.r); ct = circle(at(a.cx, a.cy, s.z1), ax, Xd, a.r);
        S = surf('cyl', at(a.cx, a.cy, s.z0), Zd, Xd, a.r); sense = b > 0;
      } else {
        const dx = p1[0] - p0[0], dy = p1[1] - p0[1];
        cb = line(at(p0[0], p0[1], s.z0), at(p1[0], p1[1], s.z0)); ct = line(at(p0[0], p0[1], s.z1), at(p1[0], p1[1], s.z1));
        S = surf('plane', at(p0[0], p0[1], s.z0), K.ad(m, [dy, -dx, 0]), K.ad(m, [dx, dy, 0]));
      }
      EB[i] = edge(VB[i], VB[(i + 1) % n], cb); ET[i] = edge(VT[i], VT[(i + 1) % n], ct);
      F.push({ bounds: [{ loop: [oe(EB[i], true), oe(EL[(i + 1) % n], true), oe(ET[i], false), oe(EL[i], false)], outer: true }], s: S, sense });
    }
    top.push(ET.map(e => oe(e, true)));
    bot.push(EB.slice().reverse().map(e => oe(e, false)));
  }
  F.push({ bounds: top.map((l, i) => ({ loop: l, outer: i === 0 })), s: surf('plane', at(0, 0, s.z1), Zd, Xd), sense: true });
  F.push({ bounds: bot.map((l, i) => ({ loop: l, outer: i === 0 })), s: surf('plane', at(0, 0, s.z0), K.scl(Zd, -1), Xd), sense: true });
  return F;
}

function brepMesh(s, m) {
  const P = s.p, I = s.i, map = new Map(), vid = [], VX = [], F = [], E = new Map();
  for (let k = 0; k < P.length / 3; k++) {
    const q = K.ap(m, [P[3 * k], P[3 * k + 1], P[3 * k + 2]]), key = q.map(v => v.toFixed(4)).join(',');
    if (!map.has(key)) { map.set(key, VX.length); VX.push(vert(q)); }
    vid[k] = map.get(key);
  }
  const getE = (a, b) => {
    const key = a < b ? a + '_' + b : b + '_' + a;
    let e = E.get(key);
    if (!e) { const lo = Math.min(a, b), hi = Math.max(a, b); e = edge(VX[lo], VX[hi], line(VX[lo].p, VX[hi].p)); E.set(key, e); }
    return oe(e, a < b);
  };
  for (let t = 0; t < I.length; t += 3) {
    const a = vid[I[t]], b = vid[I[t + 1]], c = vid[I[t + 2]];
    if (a === b || b === c || c === a) continue;
    const pa = VX[a].p, pb = VX[b].p, pc = VX[c].p;
    let nn = K.cross(K.sub(pb, pa), K.sub(pc, pa));
    if (K.len(nn) < 1e-12) nn = [0, 0, 1];
    F.push({ bounds: [{ loop: [getE(a, b), getE(b, c), getE(c, a)], outer: true }], s: surf('plane', pa, nn, K.sub(pb, pa)), sense: true });
  }
  return F;
}

const brep = (shape, m) => (shape.k === 'rev' ? brepRev(shape, m) : shape.k === 'ext' ? brepExt(shape, m) : brepMesh(shape, m));

/* ---------- checks ---------- */
function curvePts(o) { // sample an oriented edge from its start to its end vertex
  const e = o.e, a = o.fwd ? e.v0.p : e.v1.p, b = o.fwd ? e.v1.p : e.v0.p;
  if (e.curve.t === 'line') return [a, b];
  const c = e.curve, y = K.cross(c.ax, c.ref), ang = p => { const w = K.sub(p, c.c); return Math.atan2(K.dot(w, y), K.dot(w, c.ref)); };
  let t0 = ang(e.v0.p), t1 = ang(e.v1.p);
  if (t1 <= t0 + 1e-9) t1 += 2 * Math.PI;
  const pts = [];
  for (let k = 0; k <= 16; k++) { const t = t0 + (t1 - t0) * k / 16; pts.push(K.add(c.c, K.add(K.scl(c.ref, c.r * Math.cos(t)), K.scl(y, c.r * Math.sin(t))))); }
  return o.fwd ? pts : pts.reverse();
}
function surfNormal(S, q) {
  if (S.t === 'plane') return S.ax;
  const w = K.sub(q, S.o), h = K.dot(w, S.ax), rad = K.sub(w, K.scl(S.ax, h)), rh = K.nrm(rad);
  if (S.t === 'cyl') return rh;
  if (S.t === 'sphere') return K.nrm(w);
  if (S.t === 'cone') return K.nrm(K.sub(rh, K.scl(S.ax, Math.tan(S.b))));
  if (S.t === 'torus') return K.nrm(K.sub(q, K.add(S.o, K.scl(rh, S.a))));
  return [0, 0, 1];
}
function checkSolid(F, name) {
  const uses = new Map(), errs = [];
  for (const f of F) for (const bd of f.bounds) {
    const L = bd.loop;
    for (let k = 0; k < L.length; k++) {
      const o = L[k], nx = L[(k + 1) % L.length];
      const end = o.fwd ? o.e.v1 : o.e.v0, st = nx.fwd ? nx.e.v0 : nx.e.v1;
      if (end !== st) errs.push(`${name}: open loop`);
      const u = uses.get(o.e) || [0, 0]; u[o.fwd ? 0 : 1]++; uses.set(o.e, u);
    }
    // orientation: vector area of the loop against the oriented surface normal
    const pts = []; for (const o of L) { const c = curvePts(o); pts.push(...c.slice(0, -1)); }
    let nw = [0, 0, 0]; for (let k = 0; k < pts.length; k++) nw = K.add(nw, K.cross(pts[k], pts[(k + 1) % pts.length]));
    let ns = [0, 0, 0]; for (const p of pts) ns = K.add(ns, surfNormal(f.s, p));
    if (!f.sense) ns = K.scl(ns, -1);
    const d = K.dot(nw, ns);
    if (K.len(nw) > 1e-6 && (bd.outer ? d < 0 : d > 0)) errs.push(`${name}: face ${f.s.t} wound inward`);
  }
  for (const [, u] of uses) if (u[0] !== 1 || u[1] !== 1) { errs.push(`${name}: edge used ${u[0]}+${u[1]}`); break; }
  return errs;
}

/* ---------- serialisation ---------- */
function R(v) {
  if (!isFinite(v)) v = 0;
  if (Math.abs(v) < 5e-10) return '0.';
  let s = v.toFixed(6).replace(/0+$/, '');
  if (s.endsWith('.')) return s;
  return s.includes('.') ? s : s + '.';
}
const q = s => "'" + String(s).replace(/'/g, "''").replace(/[^\x20-\x7e]/g, c => ({ '–': '-', '—': '-', '×': 'x', '°': ' deg', '₃': '3', '₂': '2', '₄': '4', '±': '+/-', 'µ': 'u' }[c] || '?')) + "'";

function Writer() {
  const L = [], ids = new Map(), dedup = new Map();
  const e = s => { L.push(s); return '#' + L.length; };
  const once = s => { let id = dedup.get(s); if (!id) { id = e(s); dedup.set(s, id); } return id; };
  const pt = p => once(`CARTESIAN_POINT('',(${R(p[0])},${R(p[1])},${R(p[2])}))`);
  const dir = d => { const n = K.nrm(d); return once(`DIRECTION('',(${R(n[0])},${R(n[1])},${R(n[2])}))`); };
  const ax2 = (o, z, x) => once(`AXIS2_PLACEMENT_3D('',${pt(o)},${dir(z)},${dir(x)})`);
  const id = (obj, make) => { let v = ids.get(obj); if (!v) { v = make(); ids.set(obj, v); } return v; };
  const curve = c => id(c, () => c.t === 'line'
    ? e(`LINE('',${pt(c.p)},${e(`VECTOR('',${dir(c.d)},${R(K.len(c.d))})`)})`)
    : e(`CIRCLE('',${ax2(c.c, c.ax, c.ref)},${R(c.r)})`));
  const vtx = v => id(v, () => e(`VERTEX_POINT('',${pt(v.p)})`));
  const edg = x => id(x, () => e(`EDGE_CURVE('',${vtx(x.v0)},${vtx(x.v1)},${curve(x.curve)},.T.)`));
  const srf = S => id(S, () => {
    const a = ax2(S.o, S.ax, S.ref);
    switch (S.t) {
      case 'plane': return e(`PLANE('',${a})`);
      case 'cyl': return e(`CYLINDRICAL_SURFACE('',${a},${R(S.a)})`);
      case 'cone': return e(`CONICAL_SURFACE('',${a},${R(S.a)},${R(S.b)})`);
      case 'sphere': return e(`SPHERICAL_SURFACE('',${a},${R(S.a)})`);
      case 'torus': return e(`TOROIDAL_SURFACE('',${a},${R(S.a)},${R(S.b)})`);
    }
  });
  function solid(F, name) {
    const fs = F.map(f => {
      const bs = f.bounds.map(b => {
        const lp = e(`EDGE_LOOP('',(${b.loop.map(o => e(`ORIENTED_EDGE('',*,*,${edg(o.e)},${o.fwd ? '.T.' : '.F.'})`)).join(',')}))`);
        return e(`${b.outer ? 'FACE_OUTER_BOUND' : 'FACE_BOUND'}('',${lp},.T.)`);
      });
      return e(`ADVANCED_FACE('',(${bs.join(',')}),${srf(f.s)},${f.sense ? '.T.' : '.F.'})`);
    });
    return e(`MANIFOLD_SOLID_BREP(${q(name)},${e(`CLOSED_SHELL('',(${fs.join(',')}))`)})`);
  }
  return { L, e, once, pt, dir, ax2, solid };
}

/* parts: [{ comp, name, shape, m (to component frame), color }] ; comps: [{ id, name, m (component frame in vehicle) }]
   mode 'assembly' writes one product per component under RATNAKAR; 'bodies' writes one part holding every body in vehicle coordinates */
function toStep(comps, parts, { mode = 'assembly', file = 'ratnakar.step', title = 'RATNAKAR', stamp = '2026-12-06T12:00:00' } = {}) {
  const W = Writer(), { e } = W, errors = [];
  const AC = e(`APPLICATION_CONTEXT('core data for automotive mechanical design processes')`);
  e(`APPLICATION_PROTOCOL_DEFINITION('international standard','automotive_design',2000,${AC})`);
  const PC = e(`PRODUCT_CONTEXT('',${AC},'mechanical')`), PDC = e(`PRODUCT_DEFINITION_CONTEXT('part definition',${AC},'design')`);
  const U1 = e(`( LENGTH_UNIT() NAMED_UNIT(*) SI_UNIT(.MILLI.,.METRE.) )`);
  const U2 = e(`( NAMED_UNIT(*) PLANE_ANGLE_UNIT() SI_UNIT($,.RADIAN.) )`);
  const U3 = e(`( NAMED_UNIT(*) SI_UNIT($,.STERADIAN.) SOLID_ANGLE_UNIT() )`);
  const UC = e(`UNCERTAINTY_MEASURE_WITH_UNIT(LENGTH_MEASURE(1.E-03),${U1},'distance_accuracy_value','confusion accuracy')`);
  const CTX = e(`( GEOMETRIC_REPRESENTATION_CONTEXT(3) GLOBAL_UNCERTAINTY_ASSIGNED_CONTEXT((${UC})) GLOBAL_UNIT_ASSIGNED_CONTEXT((${U1},${U2},${U3})) REPRESENTATION_CONTEXT('Context #1','3D Context with UNIT and UNCERTAINTY') )`);
  const product = (pid, name) => {
    const p = e(`PRODUCT(${q(pid)},${q(name)},'',(${PC}))`);
    e(`PRODUCT_RELATED_PRODUCT_CATEGORY('part',$,(${p}))`);
    const pf = e(`PRODUCT_DEFINITION_FORMATION('','',${p})`);
    const pd = e(`PRODUCT_DEFINITION('design','',${pf},${PDC})`);
    const pds = e(`PRODUCT_DEFINITION_SHAPE('','',${pd})`);
    return { pd, pds };
  };
  const styles = new Map(), styled = [];
  const style = c => {
    const key = c.map(v => v.toFixed(3)).join(',');
    let s = styles.get(key);
    if (!s) {
      const col = e(`COLOUR_RGB('',${R(c[0])},${R(c[1])},${R(c[2])})`);
      const fas = e(`FILL_AREA_STYLE('',(${e(`FILL_AREA_STYLE_COLOUR('',${col})`)}))`);
      const sss = e(`SURFACE_SIDE_STYLE('',(${e(`SURFACE_STYLE_FILL_AREA(${fas})`)}))`);
      s = e(`PRESENTATION_STYLE_ASSIGNMENT((${e(`SURFACE_STYLE_USAGE(.BOTH.,${sss})`)}))`);
      styles.set(key, s);
    }
    return s;
  };
  const bodiesOf = (list, mFor) => list.map(pt => {
    const F = brep(pt.shape, mFor(pt));
    const err = checkSolid(F, `${pt.compName} / ${pt.name}`);
    if (err.length) errors.push(...err.slice(0, 3));
    const sid = W.solid(F, `${pt.compName} - ${pt.name}`);
    styled.push(e(`STYLED_ITEM('color',(${style(pt.color)}),${sid})`));
    return sid;
  });
  const O = [0, 0, 0], ZZ = [0, 0, 1], XX = [1, 0, 0];
  if (mode === 'bodies') {
    const pr = product(title, title);
    const cm = new Map(comps.map(c => [c.id, c]));
    const sids = bodiesOf(parts, pt => K.mul(cm.get(pt.comp).m, pt.m));
    const sr = e(`ADVANCED_BREP_SHAPE_REPRESENTATION(${q(title)},(${[W.ax2(O, ZZ, XX), ...sids].join(',')}),${CTX})`);
    e(`SHAPE_DEFINITION_REPRESENTATION(${pr.pds},${sr})`);
  } else {
    const top = product(title, title), places = [];
    const topItems = [W.ax2(O, ZZ, XX)];
    const childReps = [];
    for (const c of comps) {
      const mine = parts.filter(p => p.comp === c.id);
      if (!mine.length) continue;
      const pr = product(c.pn || c.id, c.name);
      const sids = bodiesOf(mine, pt => pt.m);
      const origin = e(`AXIS2_PLACEMENT_3D('',${W.pt(O)},${W.dir(ZZ)},${W.dir(XX)})`);
      const sr = e(`ADVANCED_BREP_SHAPE_REPRESENTATION(${q(c.name)},(${[origin, ...sids].join(',')}),${CTX})`);
      e(`SHAPE_DEFINITION_REPRESENTATION(${pr.pds},${sr})`);
      const m = c.m, place = e(`AXIS2_PLACEMENT_3D('',${W.pt([m[3], m[7], m[11]])},${W.dir([m[2], m[6], m[10]])},${W.dir([m[0], m[4], m[8]])})`);
      topItems.push(place);
      childReps.push({ c, pr, sr, origin, place });
    }
    const topSr = e(`SHAPE_REPRESENTATION(${q(title)},(${topItems.join(',')}),${CTX})`);
    e(`SHAPE_DEFINITION_REPRESENTATION(${top.pds},${topSr})`);
    childReps.forEach((k, i) => {
      const nauo = e(`NEXT_ASSEMBLY_USAGE_OCCURRENCE(${q('NAUO' + (i + 1))},${q(k.c.name)},'',${top.pd},${k.pr.pd},$)`);
      const pdsn = e(`PRODUCT_DEFINITION_SHAPE('Placement','Placement of an item',${nauo})`);
      const idt = e(`ITEM_DEFINED_TRANSFORMATION('','',${k.origin},${k.place})`);
      const rr = e(`( REPRESENTATION_RELATIONSHIP('','',${k.sr},${topSr}) REPRESENTATION_RELATIONSHIP_WITH_TRANSFORMATION(${idt}) SHAPE_REPRESENTATION_RELATIONSHIP() )`);
      e(`CONTEXT_DEPENDENT_SHAPE_REPRESENTATION(${rr},${pdsn})`);
    });
    places.length = 0;
  }
  e(`MECHANICAL_DESIGN_GEOMETRIC_PRESENTATION_REPRESENTATION('',(${styled.join(',')}),${CTX})`);
  const head = [
    'ISO-10303-21;', 'HEADER;',
    `FILE_DESCRIPTION(('RATNAKAR 6000 m hybrid AUV, ${mode === 'bodies' ? 'single part, every body in vehicle coordinates' : 'assembly of components'}'),'2;1');`,
    `FILE_NAME(${q(file)},'${stamp}',('RATNAKAR design study'),(''),'RATNAKAR CAD kernel','RATNAKAR CAD kernel','');`,
    "FILE_SCHEMA(('AUTOMOTIVE_DESIGN { 1 0 10303 214 1 1 1 1 }'));", 'ENDSEC;', 'DATA;'
  ];
  const body = W.L.map((s, i) => `#${i + 1}=${s};`);
  return { text: [...head, ...body, 'ENDSEC;', 'END-ISO-10303-21;', ''].join('\n'), errors, entities: W.L.length, solids: parts.length };
}

return { brep, checkSolid, toStep };
});
