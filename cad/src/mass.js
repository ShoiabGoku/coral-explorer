/* Mass properties from the geometry: mass, displacement, centres of gravity and buoyancy, inertia, buoyancy states */
(function (root) {
  'use strict';
  const NS = root.RTK3, K = NS.K;
  const RHO_W = 1035;       // seawater at depth, kg/m3 (dossier value)
  const RHO_S = 1025;       // surface seawater

  // exact volume and centroid of a part, cached on the shape
  function shapeProps(s) { return s._pr || (s._pr = K.props(s)); }

  function analyse(comps, o = {}) {
    const MAT = NS.MAT, rows = [], items = [];
    let mass = 0, disp = 0;
    const g = [0, 0, 0], b = [0, 0, 0];
    for (const c of comps) {
      let cm = 0, cd = 0; const cg = [0, 0, 0], cb = [0, 0, 0];
      const add = (kg, L, p, what) => {
        cm += kg; cd += L;
        for (let k = 0; k < 3; k++) { cg[k] += kg * p[k]; cb[k] += L * p[k]; }
        items.push({ comp: c, what, kg, L, p });
      };
      for (const pt of c.parts) {
        const pr = shapeProps(pt.shape), mw = K.mul(c.m, pt.m), p = K.ap(mw, pr.c);
        const V = Math.abs(pr.V) * 1e-6;                       // litres
        const kg = V * 1e-3 * MAT[pt.mat].rho * (pt.qty || 1);
        pt._kg = kg; pt._L = V; pt._c = p;
        const displaces = !(pt.int || pt.shell);
        add(kg, displaces ? V : 0, p, pt);
      }
      for (const e of c.envs) { const pr = shapeProps(e.shape), V = Math.abs(pr.V) * 1e-6; add(0, V, K.ap(K.mul(c.m, e.m), pr.c), { name: 'Housing envelope (air inside)' }); }
      for (const l of c.lumps) add(l.kg, l.L, K.ap(c.m, l.at), l);
      const row = { comp: c, kg: cm, L: cd, cg: cm ? cg.map(v => v / cm) : [0, 0, 0], cb: cd ? cb.map(v => v / cd) : [0, 0, 0] };
      row.wet = cm - cd * 1e-3 * RHO_W;
      rows.push(row);
      mass += cm; disp += cd;
      for (let k = 0; k < 3; k++) { g[k] += cg[k]; b[k] += cb[k]; }
    }
    const CG = g.map(v => v / mass), CB = b.map(v => v / disp);
    return { rows, items, mass, disp, CG, CB, net: disp * 1e-3 * RHO_W - mass, RHO_W, RHO_S };
  }

  // inertia tensor about the CG (kg m2) from tessellated parts scaled to their exact volumes
  function inertia(comps, CG) {
    const MAT = NS.MAT, J = [0, 0, 0, 0, 0, 0];
    for (const c of comps) for (const pt of c.parts) {
      const t = pt._tess || K.tess(pt.shape, 0.6), mw = K.mul(c.m, pt.m), p = [];
      for (let k = 0; k < t.p.length; k += 3) { const q = K.ap(mw, [t.p[k], t.p[k + 1], t.p[k + 2]]); p.push(q[0] - CG[0], q[1] - CG[1], q[2] - CG[2]); }
      const Vt = K.propsMesh({ p, i: t.i }).V;
      if (!Vt) continue;
      const Ji = K.inertiaOf(p, t.i), s = Math.abs(shapeProps(pt.shape).V / Vt) * MAT[pt.mat].rho * 1e-9 * 1e-6; // mm^5 -> m^5 and density
      for (let k = 0; k < 6; k++) J[k] += Ji[k] * s * (Vt < 0 ? -1 : 1);
    }
    return J;
  }

  /* buoyancy states. vbsOut = litres of oil in the external bladder (0..25); samples = wet kg of samples */
  function states(A, o = {}) {
    const find = id => A.rows.find(r => r.comp.id === id);
    const W = id => { const r = find(id); return r ? r : null; };
    const items = A.items;
    const wt = re => items.filter(it => it.comp.id === 'ballast' && re.test(it.what.name || '')).reduce((s, it) => ({ kg: s.kg + it.kg, L: s.L + it.L }), { kg: 0, L: 0 });
    const dsc = wt(/^Descent weight/), asc = wt(/^Ascent weight/);
    const base = A.disp * 1e-3 * A.RHO_W - A.mass;          // as modelled: all weights on, bladder at the modelled fill
    const w = x => x.L * 1e-3 * A.RHO_W - x.kg;            // buoyancy contribution (negative for steel)
    // buoyancy engine: the model carries the bladder at mid stroke (12.5 L of oil outside the sphere); full stroke is 25 L
    const vbsL = o.vbsStroke || 25, dV = vbsL / 2 * 1e-3 * A.RHO_W;
    const work = base - w(dsc);
    const out = [
      { key: 'launch', name: 'Launch and descent (all weights on)', net: base },
      { key: 'work', name: 'Working depth (descent weights dropped)', net: work },
      { key: 'workHeavy', name: 'Working depth, bladder empty (all oil inside)', net: work - dV },
      { key: 'workLight', name: 'Working depth, bladder full (25 L outside)', net: work + dV },
      { key: 'ascent', name: 'Ascent (all weights dropped)', net: base - w(dsc) - w(asc) }
    ];
    void W;
    return { list: out, dsc, asc, vbs: { stroke: vbsL, kg: 2 * dV } };
  }

  NS.MASS = { analyse, inertia, states, RHO_W, RHO_S, shapeProps };
})(typeof self !== 'undefined' ? self : globalThis);
