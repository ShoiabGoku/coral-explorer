/* RATNAKAR CAD kernel. Solids are kept exact, as closed profiles of lines and arcs that are
   revolved about z or extruded along z, or as closed triangle meshes for free-form parts.
   The same shapes are tessellated for display, measured for mass properties and written to STEP.
   Units: millimetres. Profiles: [x, y, bulge] where bulge = tan(sweep/4) of the arc to the next point. */
(function (root, factory) {
  const api = factory();
  if (typeof module === 'object' && module.exports) module.exports = api;
  else (root.RTK3 = root.RTK3 || {}).K = api;
})(typeof self !== 'undefined' ? self : this, function () {
  'use strict';
  const PI = Math.PI, TAU = 2 * PI;

  /* ---------- rigid transforms: 3x4 row-major ---------- */
  const I = () => [1, 0, 0, 0, 0, 1, 0, 0, 0, 0, 1, 0];
  const T = (x = 0, y = 0, z = 0) => [1, 0, 0, x, 0, 1, 0, y, 0, 0, 1, z];
  const RX = a => { const c = Math.cos(a), s = Math.sin(a); return [1, 0, 0, 0, 0, c, -s, 0, 0, s, c, 0]; };
  const RY = a => { const c = Math.cos(a), s = Math.sin(a); return [c, 0, s, 0, 0, 1, 0, 0, -s, 0, c, 0]; };
  const RZ = a => { const c = Math.cos(a), s = Math.sin(a); return [c, -s, 0, 0, s, c, 0, 0, 0, 0, 1, 0]; };
  function mul(a, b) {
    const r = new Array(12);
    for (let i = 0; i < 3; i++) for (let j = 0; j < 4; j++)
      r[i * 4 + j] = a[i * 4] * b[j] + a[i * 4 + 1] * b[4 + j] + a[i * 4 + 2] * b[8 + j] + (j === 3 ? a[i * 4 + 3] : 0);
    return r;
  }
  // M(A, B, C) = A·B·C: C acts first
  const M = (...ms) => ms.reduce((r, m) => mul(r, m), I());
  const ap = (m, p) => [m[0] * p[0] + m[1] * p[1] + m[2] * p[2] + m[3], m[4] * p[0] + m[5] * p[1] + m[6] * p[2] + m[7], m[8] * p[0] + m[9] * p[1] + m[10] * p[2] + m[11]];
  const ad = (m, v) => [m[0] * v[0] + m[1] * v[1] + m[2] * v[2], m[4] * v[0] + m[5] * v[1] + m[6] * v[2], m[8] * v[0] + m[9] * v[1] + m[10] * v[2]];
  const sub = (a, b) => [a[0] - b[0], a[1] - b[1], a[2] - b[2]];
  const add = (a, b) => [a[0] + b[0], a[1] + b[1], a[2] + b[2]];
  const scl = (a, s) => [a[0] * s, a[1] * s, a[2] * s];
  const dot = (a, b) => a[0] * b[0] + a[1] * b[1] + a[2] * b[2];
  const cross = (a, b) => [a[1] * b[2] - a[2] * b[1], a[2] * b[0] - a[0] * b[2], a[0] * b[1] - a[1] * b[0]];
  const len = a => Math.hypot(a[0], a[1], a[2]);
  const nrm = a => { const l = len(a) || 1; return [a[0] / l, a[1] / l, a[2] / l]; };
  // rigid frame whose local z is zd and local x lies toward xd, origin o
  function frame(o, zd, xd = [1, 0, 0]) {
    const z = nrm(zd);
    let x = sub(xd, scl(z, dot(xd, z)));
    if (len(x) < 1e-6) x = Math.abs(z[0]) < 0.9 ? sub([1, 0, 0], scl(z, z[0])) : sub([0, 1, 0], scl(z, z[1]));
    x = nrm(x);
    const y = cross(z, x);
    return [x[0], y[0], z[0], o[0], x[1], y[1], z[1], o[1], x[2], y[2], z[2], o[2]];
  }
  // frame for a member from a to b: local z runs a→b
  const between = (a, b, xd) => frame(a, sub(b, a), xd);
  function inv(m) { // rigid inverse
    const r = [m[0], m[4], m[8], 0, m[1], m[5], m[9], 0, m[2], m[6], m[10], 0];
    const t = ad(r, [m[3], m[7], m[11]]);
    r[3] = -t[0]; r[7] = -t[1]; r[11] = -t[2];
    return r;
  }

  /* ---------- 2-D profiles ---------- */
  function arcOf(p0, p1, b) {
    const dx = p1[0] - p0[0], dy = p1[1] - p0[1], c = Math.hypot(dx, dy), th = 4 * Math.atan(b);
    const k = (1 - b * b) / (4 * b), cx = (p0[0] + p1[0]) / 2 - dy * k, cy = (p0[1] + p1[1]) / 2 + dx * k;
    const r = c / (2 * Math.sin(Math.abs(th) / 2));
    return { cx, cy, r, a0: Math.atan2(p0[1] - cy, p0[0] - cx), th };
  }
  const bulgeOf = sweep => Math.tan(sweep / 4);
  // sample a closed profile into a polyline; returns [{x,y,seg,t}] with per-point segment index
  function sampleLoop(P, perRad = 24 / PI) {
    const out = [];
    for (let i = 0; i < P.length; i++) {
      const p0 = P[i], p1 = P[(i + 1) % P.length], b = p0[2] || 0;
      out.push([p0[0], p0[1]]);
      if (Math.abs(b) > 1e-9) {
        const a = arcOf(p0, p1, b), n = Math.max(2, Math.ceil(Math.abs(a.th) * perRad));
        for (let k = 1; k < n; k++) { const t = a.a0 + a.th * k / n; out.push([a.cx + a.r * Math.cos(t), a.cy + a.r * Math.sin(t)]); }
      }
    }
    return out;
  }
  function areaPts(pts) { let s = 0; for (let i = 0; i < pts.length; i++) { const a = pts[i], b = pts[(i + 1) % pts.length]; s += a[0] * b[1] - b[0] * a[1]; } return s / 2; }
  // reverse a bulged loop (bulges move to the previous vertex and change sign)
  function reverseLoop(P) {
    const n = P.length, out = [];
    for (let i = n - 1; i >= 0; i--) { const prev = P[(i - 1 + n) % n]; out.push([P[i][0], P[i][1], -(prev[2] || 0)]); }
    return out;
  }
  const ccw = P => (areaPts(sampleLoop(P, 8 / PI)) < 0 ? reverseLoop(P) : P.map(p => [p[0], p[1], p[2] || 0]));
  const cw = P => (areaPts(sampleLoop(P, 8 / PI)) > 0 ? reverseLoop(P) : P.map(p => [p[0], p[1], p[2] || 0]));
  // outline helpers
  const circ = (r, cx = 0, cy = 0) => [[cx + r, cy, 1], [cx - r, cy, 1]];
  function rrect(w, h, rr = 0, cx = 0, cy = 0) {
    const x0 = cx - w / 2, x1 = cx + w / 2, y0 = cy - h / 2, y1 = cy + h / 2;
    rr = Math.min(rr, w / 2 - 1e-3, h / 2 - 1e-3);
    if (rr <= 0) return [[x0, y0], [x1, y0], [x1, y1], [x0, y1]];
    const q = bulgeOf(PI / 2);
    return [[x0 + rr, y0], [x1 - rr, y0, q], [x1, y0 + rr], [x1, y1 - rr, q], [x1 - rr, y1], [x0 + rr, y1, q], [x0, y1 - rr], [x0, y0 + rr, q]];
  }
  // polygon with per-corner fillet radii -> bulged outline (corners must be convex or concave, radius small enough)
  function fillet(pts, radii) {
    const n = pts.length, out = [];
    for (let i = 0; i < n; i++) {
      const r = Array.isArray(radii) ? radii[i] : radii;
      const p = pts[i], a = pts[(i - 1 + n) % n], c = pts[(i + 1) % n];
      if (!r) { out.push([p[0], p[1], 0]); continue; }
      const u = [a[0] - p[0], a[1] - p[1]], v = [c[0] - p[0], c[1] - p[1]];
      const lu = Math.hypot(u[0], u[1]), lv = Math.hypot(v[0], v[1]);
      u[0] /= lu; u[1] /= lu; v[0] /= lv; v[1] /= lv;
      const cosA = u[0] * v[0] + u[1] * v[1], half = Math.acos(Math.max(-1, Math.min(1, cosA))) / 2;
      const d = r / Math.tan(half), turn = u[0] * v[1] - u[1] * v[0]; // >0: right turn when walking a->p->c ... sign gives bulge
      const s = PI - 2 * half; // turning angle
      out.push([p[0] + u[0] * d, p[1] + u[1] * d, (turn < 0 ? 1 : -1) * bulgeOf(s)]);
      out.push([p[0] + v[0] * d, p[1] + v[1] * d, 0]);
    }
    return out;
  }

  /* ---------- shapes ---------- */
  // revolve a closed profile [[r,z,b],...] about local z (r >= 0); stored counter-clockwise (material on the left)
  const rev = P => ({ k: 'rev', P: ccw(P) });
  // extrude outline [[x,y,b],...] with holes from z0 to z1 along local z
  const ext = (O, H = [], z0 = 0, z1 = 1) => ({ k: 'ext', O: ccw(O), H: H.map(cw), z0: Math.min(z0, z1), z1: Math.max(z0, z1) });
  // closed triangle mesh, outward-wound; p flat xyz, i flat triangle indices
  const mesh = (p, i, smooth = 0) => ({ k: 'mesh', p, i, smooth });
  // common solids
  const cyl = (r, h, z0 = 0) => rev([[0, z0], [r, z0], [r, z0 + h], [0, z0 + h]]);
  const tube = (ri, ro, h, z0 = 0) => rev([[ri, z0], [ro, z0], [ro, z0 + h], [ri, z0 + h]]);
  const cone = (r0, r1, h, z0 = 0) => rev([[0, z0], [r0, z0], [r1, z0 + h], [0, z0 + h]].filter((p, i) => !(i === 2 && r1 === 0)));
  const sphere = (r, cz = 0) => rev([[0, cz - r, 1], [0, cz + r]]);
  const torus = (R, r, cz = 0) => rev([[R - r, cz, 1], [R + r, cz, 1]]);
  const box = (sx, sy, sz, cx = 0, cy = 0, cz = 0) => ext(rrect(sx, sy, 0, cx, cy), [], cz - sz / 2, cz + sz / 2);
  const rbox = (sx, sy, sz, rr, cx = 0, cy = 0, cz = 0) => ext(rrect(sx, sy, rr, cx, cy), [], cz - sz / 2, cz + sz / 2);
  // cylinder between two points (used for frame members, rods, pins)
  const rod = (r, h) => cyl(r, h, 0);
  // stepped turned part from [[z, r], ...] stations (outer radius per segment, solid core)
  function turned(st, bore = 0) {
    const P = [[bore, st[0][0]]];
    for (let i = 0; i < st.length - 1; i++) { P.push([st[i][1], st[i][0]]); P.push([st[i][1], st[i + 1][0]]); }
    P.push([bore, st[st.length - 1][0]]);
    const Q = [];
    for (const p of P) { const q = Q[Q.length - 1]; if (!q || Math.abs(q[0] - p[0]) > 1e-9 || Math.abs(q[1] - p[1]) > 1e-9) Q.push(p); }
    return rev(Q);
  }

  /* ---------- tessellation ---------- */
  function segsFor(rmax, q = 1) { return Math.max(24, Math.min(96, Math.round(Math.ceil(TAU * rmax / (10 / q)) / 4) * 4)); }
  function tessRev(s, q = 1) {
    const P = s.P, rmax = Math.max(...sampleLoop(P, 8 / PI).map(p => p[0]));
    const N = s.N || segsFor(rmax, q), pos = [], nor = [], idx = [];
    for (let i = 0; i < P.length; i++) {
      const p0 = P[i], p1 = P[(i + 1) % P.length], b = p0[2] || 0;
      if (p0[0] < 1e-9 && p1[0] < 1e-9 && Math.abs(b) < 1e-9) continue; // straight segment on the axis
      const pts = [], nrs = [];
      if (Math.abs(b) > 1e-9) {
        const a = arcOf(p0, p1, b), n = Math.max(2, Math.ceil(Math.abs(a.th) * Math.min(N, segsFor(a.r, q)) / TAU));
        for (let k = 0; k <= n; k++) {
          const t = a.a0 + a.th * k / n, c = Math.cos(t), sn = Math.sin(t);
          pts.push(k === 0 ? [p0[0], p0[1]] : k === n ? [p1[0], p1[1]] : [a.cx + a.r * c, a.cy + a.r * sn]);
          const sg = b > 0 ? 1 : -1; nrs.push([sg * c, sg * sn]);
        }
      } else {
        const dr = p1[0] - p0[0], dz = p1[1] - p0[1], l = Math.hypot(dr, dz) || 1;
        pts.push([p0[0], p0[1]], [p1[0], p1[1]]); nrs.push([dz / l, -dr / l], [dz / l, -dr / l]);
      }
      const base = pos.length / 3;
      for (let k = 0; k < pts.length; k++) for (let j = 0; j <= N; j++) {
        const u = TAU * j / N, c = Math.cos(u), sn = Math.sin(u), r = pts[k][0];
        pos.push(r * c, r * sn, pts[k][1]); nor.push(nrs[k][0] * c, nrs[k][0] * sn, nrs[k][1]);
      }
      for (let k = 0; k < pts.length - 1; k++) for (let j = 0; j < N; j++) {
        const A = base + k * (N + 1) + j, B = A + 1, D = A + N + 1, C = D + 1;
        const ra = pts[k][0] < 1e-9, rc = pts[k + 1][0] < 1e-9;
        if (!ra) idx.push(A, B, C);
        if (!rc) idx.push(A, C, D);
      }
    }
    return { p: pos, n: nor, i: idx };
  }
  /* polygon with holes -> triangles (outer and hole loops in any winding; output is CCW).
     Earcut (V. Agafonkin's algorithm, ISC licence, re-written here): holes are bridged into the
     outer loop by a ray cast with sector checks, then ears are clipped; when no ear is left it
     filters collinear points, cures local self-intersections and finally splits the polygon.
     Earcut drops exactly collinear boundary points, which would leave T-junctions against the
     side walls, so every dropped point is put back by splitting the triangle on its edge. */
  function triangulate(outer, holes) {
    const V = [], holeAt = [];
    for (const q of outer) V.push(q);
    for (const h of holes) { holeAt.push(V.length); for (const q of h) V.push(q); }
    const node = (i, x, y) => ({ i, x, y, prev: null, next: null, steiner: false });
    const insert = (i, x, y, last) => { const q = node(i, x, y); if (!last) { q.prev = q; q.next = q; } else { q.next = last.next; q.prev = last; last.next.prev = q; last.next = q; } return q; };
    const remove = q => { q.next.prev = q.prev; q.prev.next = q.next; };
    const area = (p, q, r) => (q.y - p.y) * (r.x - q.x) - (q.x - p.x) * (r.y - q.y);
    const equals = (a, b) => a.x === b.x && a.y === b.y;
    const sign = v => (v > 0 ? 1 : v < 0 ? -1 : 0);
    const onSegment = (p, q, r) => q.x <= Math.max(p.x, r.x) && q.x >= Math.min(p.x, r.x) && q.y <= Math.max(p.y, r.y) && q.y >= Math.min(p.y, r.y);
    const intersects = (p1, q1, p2, q2) => {
      const o1 = sign(area(p1, q1, p2)), o2 = sign(area(p1, q1, q2)), o3 = sign(area(p2, q2, p1)), o4 = sign(area(p2, q2, q1));
      if (o1 !== o2 && o3 !== o4) return true;
      if (o1 === 0 && onSegment(p1, p2, q1)) return true;
      if (o2 === 0 && onSegment(p1, q2, q1)) return true;
      if (o3 === 0 && onSegment(p2, p1, q2)) return true;
      if (o4 === 0 && onSegment(p2, q1, q2)) return true;
      return false;
    };
    const pointInTriangle = (ax, ay, bx, by, cx, cy, px, py) => (cx - px) * (ay - py) >= (ax - px) * (cy - py) && (ax - px) * (by - py) >= (bx - px) * (ay - py) && (bx - px) * (cy - py) >= (cx - px) * (by - py);
    const locallyInside = (a, b) => (area(a.prev, a, a.next) < 0 ? area(a, b, a.next) >= 0 && area(a, a.prev, b) >= 0 : area(a, b, a.prev) < 0 || area(a, a.next, b) < 0);
    const middleInside = (a, b) => { let q = a, inside = false; const px = (a.x + b.x) / 2, py = (a.y + b.y) / 2; do { if ((q.y > py) !== (q.next.y > py) && q.next.y !== q.y && px < (q.next.x - q.x) * (py - q.y) / (q.next.y - q.y) + q.x) inside = !inside; q = q.next; } while (q !== a); return inside; };
    const intersectsPolygon = (a, b) => { let q = a; do { if (q.i !== a.i && q.next.i !== a.i && q.i !== b.i && q.next.i !== b.i && intersects(q, q.next, a, b)) return true; q = q.next; } while (q !== a); return false; };
    const isValidDiagonal = (a, b) => a.next.i !== b.i && a.prev.i !== b.i && !intersectsPolygon(a, b) &&
      ((locallyInside(a, b) && locallyInside(b, a) && middleInside(a, b) && (area(a.prev, a, b.prev) || area(a, b.prev, b))) ||
       (equals(a, b) && area(a.prev, a, a.next) > 0 && area(b.prev, b, b.next) > 0));
    const split = (a, b) => { const a2 = node(a.i, a.x, a.y), b2 = node(b.i, b.x, b.y), an = a.next, bp = b.prev; a.next = b; b.prev = a; a2.next = an; an.prev = a2; b2.next = a2; a2.prev = b2; bp.next = b2; b2.prev = bp; return b2; };
    const filter = (start, end) => {
      if (!start) return start; if (!end) end = start;
      let q = start, again;
      do { again = false; if (!q.steiner && (equals(q, q.next) || area(q.prev, q, q.next) === 0)) { remove(q); q = end = q.prev; if (q === q.next) break; again = true; } else q = q.next; } while (again || q !== end);
      return end;
    };
    const signed = (a, b) => { let sum = 0; for (let i = a, j = b - 1; i < b; j = i++) sum += (V[j][0] - V[i][0]) * (V[i][1] + V[j][1]); return sum; };
    const list = (a, b, outerLoop) => { // outer loop runs CCW, holes CW
      let last;
      if (outerLoop === signed(a, b) > 0) for (let i = a; i < b; i++) last = insert(i, V[i][0], V[i][1], last);
      else for (let i = b - 1; i >= a; i--) last = insert(i, V[i][0], V[i][1], last);
      if (last && equals(last, last.next)) { remove(last); last = last.next; }
      return last;
    };
    const isEar = ear => {
      const a = ear.prev, b = ear, c = ear.next;
      if (area(a, b, c) >= 0) return false;
      const x0 = Math.min(a.x, b.x, c.x), y0 = Math.min(a.y, b.y, c.y), x1 = Math.max(a.x, b.x, c.x), y1 = Math.max(a.y, b.y, c.y);
      let q = c.next;
      while (q !== a) {
        if (q.x >= x0 && q.x <= x1 && q.y >= y0 && q.y <= y1 && !(q.x === a.x && q.y === a.y) && pointInTriangle(a.x, a.y, b.x, b.y, c.x, c.y, q.x, q.y) && area(q.prev, q, q.next) >= 0) return false;
        q = q.next;
      }
      return true;
    };
    const tris = [];
    const cure = start => {
      let q = start;
      do {
        const a = q.prev, b = q.next.next;
        if (!equals(a, b) && intersects(a, q, q.next, b) && locallyInside(a, b) && locallyInside(b, a)) { tris.push(a.i, q.i, b.i); remove(q); remove(q.next); q = start = b; }
        q = q.next;
      } while (q !== start);
      return filter(q);
    };
    const splitEarcut = start => {
      let a = start;
      do {
        let b = a.next.next;
        while (b !== a.prev) {
          if (a.i !== b.i && isValidDiagonal(a, b)) { let c = split(a, b); a = filter(a, a.next); c = filter(c, c.next); clip(a, 0); clip(c, 0); return; }
          b = b.next;
        }
        a = a.next;
      } while (a !== start);
    };
    function clip(ear, pass) {
      if (!ear) return;
      let stop = ear;
      while (ear.prev !== ear.next) {
        const prev = ear.prev, next = ear.next;
        if (isEar(ear)) { tris.push(prev.i, ear.i, next.i); remove(ear); ear = next.next; stop = next.next; continue; }
        ear = next;
        if (ear === stop) {
          if (!pass) clip(filter(ear), 1);
          else if (pass === 1) clip(cure(filter(ear)), 2);
          else splitEarcut(ear);
          break;
        }
      }
    }
    const findBridge = (hole, outerNode) => {
      let q = outerNode, qx = -Infinity, m;
      const hx = hole.x, hy = hole.y;
      if (equals(hole, q)) return q;
      do {
        if (equals(hole, q.next)) return q.next;
        if (hy <= q.y && hy >= q.next.y && q.next.y !== q.y) {
          const x = q.x + (hy - q.y) * (q.next.x - q.x) / (q.next.y - q.y);
          if (x <= hx && x > qx) { qx = x; m = q.x < q.next.x ? q : q.next; if (x === hx) return m; }
        }
        q = q.next;
      } while (q !== outerNode);
      if (!m) return null;
      const stop = m, mx = m.x, my = m.y;
      let tanMin = Infinity; q = m;
      do {
        if (hx >= q.x && q.x >= mx && hx !== q.x && pointInTriangle(hy < my ? hx : qx, hy, mx, my, hy < my ? qx : hx, hy, q.x, q.y)) {
          const tan = Math.abs(hy - q.y) / (hx - q.x);
          if (locallyInside(q, hole) && (tan < tanMin || (tan === tanMin && (q.x > m.x || (q.x === m.x && area(m.prev, m, q.prev) < 0 && area(q.next, m, m.next) < 0))))) { m = q; tanMin = tan; }
        }
        q = q.next;
      } while (q !== stop);
      return m;
    };
    let outerNode = list(0, holeAt.length ? holeAt[0] : V.length, true);
    if (outerNode && outerNode.next !== outerNode.prev) {
      if (holeAt.length) {
        const queue = [];
        for (let h = 0; h < holeAt.length; h++) {
          const l = list(holeAt[h], h < holeAt.length - 1 ? holeAt[h + 1] : V.length, false); if (!l) continue;
          if (l === l.next) l.steiner = true;
          let lm = l, q = l; do { if (q.x < lm.x || (q.x === lm.x && q.y < lm.y)) lm = q; q = q.next; } while (q !== l);
          queue.push(lm);
        }
        queue.sort((a, b) => a.x - b.x || a.y - b.y);
        for (const hole of queue) {
          const bridge = findBridge(hole, outerNode); if (!bridge) continue;
          const rev = split(bridge, hole);
          filter(rev, rev.next);
          outerNode = filter(bridge, bridge.next);
        }
      }
      clip(outerNode, 0);
    }
    // T-junction repair: earcut filters exactly collinear points (including the second copy of a
    // vertex where a hole bridge runs along an edge), so any loop point lying strictly inside a
    // triangle edge splits that triangle; edges are binned on a grid to keep this fast
    let xa = Infinity, ya = Infinity, xb = -Infinity, yb = -Infinity;
    for (const q of V) { if (q[0] < xa) xa = q[0]; if (q[0] > xb) xb = q[0]; if (q[1] < ya) ya = q[1]; if (q[1] > yb) yb = q[1]; }
    const G = Math.max(1, Math.min(64, Math.ceil(Math.sqrt(V.length) / 2))), gw = (xb - xa) / G || 1, gh = (yb - ya) / G || 1;
    const cell = (x, y) => Math.min(G - 1, Math.max(0, Math.floor((x - xa) / gw))) + G * Math.min(G - 1, Math.max(0, Math.floor((y - ya) / gh)));
    const bins = new Map();
    const addTri = t => {
      for (let e = 0; e < 3; e++) {
        const A = V[tris[t + e]], B = V[tris[t + (e + 1) % 3]];
        const c0 = cell(Math.min(A[0], B[0]), Math.min(A[1], B[1])), c1 = cell(Math.max(A[0], B[0]), Math.max(A[1], B[1]));
        for (let gy = Math.floor(c0 / G); gy <= Math.floor(c1 / G); gy++) for (let gx = c0 % G; gx <= c1 % G; gx++) { const k = gx + G * gy; let l = bins.get(k); if (!l) bins.set(k, l = []); l.push(t); }
      }
    };
    for (let t = 0; t < tris.length; t += 3) addTri(t);
    for (let v = 0; v < V.length; v++) {
      const P = V[v], l = bins.get(cell(P[0], P[1])); if (!l) continue;
      for (let n = 0; n < l.length; n++) {
        const t = l[n];
        for (let e = 0; e < 3; e++) {
          const ia = tris[t + e], ib = tris[t + (e + 1) % 3]; if (ia === v || ib === v) continue;
          const A = V[ia], B = V[ib], abx = B[0] - A[0], aby = B[1] - A[1], l2 = abx * abx + aby * aby; if (!l2) continue;
          if (Math.abs(abx * (P[1] - A[1]) - aby * (P[0] - A[0])) > 1e-9 * l2 + 1e-12) continue;
          const u = (abx * (P[0] - A[0]) + aby * (P[1] - A[1])) / l2; if (u <= 1e-9 || u >= 1 - 1e-9) continue;
          const ic = tris[t + (e + 2) % 3], t2 = tris.length;
          tris[t] = ia; tris[t + 1] = v; tris[t + 2] = ic; tris.push(v, ib, ic);
          addTri(t); addTri(t2);
          break;
        }
      }
    }
    return { V, tris };
  }
  function loopPts(P, N) { // sample a bulged loop with per-point outward side normals (smooth along arcs, split at corners)
    const segs = [];
    for (let i = 0; i < P.length; i++) {
      const p0 = P[i], p1 = P[(i + 1) % P.length], b = p0[2] || 0, pts = [], nrs = [];
      if (Math.abs(b) > 1e-9) {
        const a = arcOf(p0, p1, b), n = Math.max(2, Math.ceil(Math.abs(a.th) * N / TAU)), sg = b > 0 ? 1 : -1;
        for (let k = 0; k <= n; k++) { const t = a.a0 + a.th * k / n; pts.push(k === 0 ? [p0[0], p0[1]] : k === n ? [p1[0], p1[1]] : [a.cx + a.r * Math.cos(t), a.cy + a.r * Math.sin(t)]); nrs.push([sg * Math.cos(t), sg * Math.sin(t)]); }
      } else {
        const dx = p1[0] - p0[0], dy = p1[1] - p0[1], l = Math.hypot(dx, dy) || 1;
        pts.push([p0[0], p0[1]], [p1[0], p1[1]]); nrs.push([dy / l, -dx / l], [dy / l, -dx / l]);
      }
      segs.push({ pts, nrs });
    }
    return segs;
  }
  function tessExt(s, q = 1) {
    const rmax = Math.max(...[s.O, ...s.H].flat().map(p => Math.hypot(p[0], p[1])));
    const N = s.N || segsFor(Math.min(rmax, 400), q), pos = [], nor = [], idx = [];
    const loops = [s.O, ...s.H].map(P => loopPts(P, N));
    // caps
    const flat = loops.map(segs => { const o = []; for (const g of segs) for (let k = 0; k < g.pts.length - 1; k++) o.push(g.pts[k]); return o; });
    const tr = triangulate(flat[0], flat.slice(1));
    for (const [z, nz] of [[s.z1, 1], [s.z0, -1]]) {
      const base = pos.length / 3;
      for (const v of tr.V) { pos.push(v[0], v[1], z); nor.push(0, 0, nz); }
      for (let t = 0; t < tr.tris.length; t += 3) {
        const a = base + tr.tris[t], b = base + tr.tris[t + 1], c = base + tr.tris[t + 2];
        if (nz > 0) idx.push(a, b, c); else idx.push(a, c, b);
      }
    }
    // walls
    for (const segs of loops) for (const g of segs) {
      const base = pos.length / 3;
      for (let k = 0; k < g.pts.length; k++) {
        pos.push(g.pts[k][0], g.pts[k][1], s.z0); nor.push(g.nrs[k][0], g.nrs[k][1], 0);
        pos.push(g.pts[k][0], g.pts[k][1], s.z1); nor.push(g.nrs[k][0], g.nrs[k][1], 0);
      }
      for (let k = 0; k < g.pts.length - 1; k++) {
        const a = base + 2 * k, at = a + 1, b = a + 2, bt = a + 3;
        idx.push(a, b, bt, a, bt, at);
      }
    }
    return { p: pos, n: nor, i: idx };
  }
  function tessMesh(s) {
    const p = s.p, i = s.i;
    if (s.n) return { p: Array.from(p), n: Array.from(s.n), i: Array.from(i) };
    // smooth: per-corner normals averaged over neighbouring faces within a crease angle, so curved
    // surfaces shade smoothly while real edges (caps, rims, fillet ends) stay sharp
    if (s.smooth) {
      const nt = i.length / 3, fn = new Array(nt), adj = new Map();
      for (let t = 0; t < nt; t++) {
        const a = i[3 * t] * 3, b = i[3 * t + 1] * 3, c = i[3 * t + 2] * 3;
        fn[t] = cross([p[b] - p[a], p[b + 1] - p[a + 1], p[b + 2] - p[a + 2]], [p[c] - p[a], p[c + 1] - p[a + 1], p[c + 2] - p[a + 2]]);
        for (let k = 0; k < 3; k++) { const key = i[3 * t + k]; let l = adj.get(key); if (!l) adj.set(key, l = []); l.push(t); }
      }
      const cosC = Math.cos((s.crease || 35) * PI / 180), un = fn.map(nrm), P = [], N = [], X = [];
      for (let t = 0; t < nt; t++) for (let k = 0; k < 3; k++) {
        const v = i[3 * t + k]; let sum = [0, 0, 0];
        for (const g of adj.get(v)) if (dot(un[g], un[t]) >= cosC) sum = add(sum, fn[g]);
        const nn = nrm(sum);
        P.push(p[3 * v], p[3 * v + 1], p[3 * v + 2]); N.push(nn[0], nn[1], nn[2]); X.push(X.length);
      }
      return { p: P, n: N, i: X };
    }
    const P = [], N = [], X = [];
    for (let t = 0; t < i.length; t += 3) {
      const a = [p[i[t] * 3], p[i[t] * 3 + 1], p[i[t] * 3 + 2]], b = [p[i[t + 1] * 3], p[i[t + 1] * 3 + 1], p[i[t + 1] * 3 + 2]], c = [p[i[t + 2] * 3], p[i[t + 2] * 3 + 1], p[i[t + 2] * 3 + 2]];
      const f = nrm(cross(sub(b, a), sub(c, a)));
      for (const v of [a, b, c]) { P.push(v[0], v[1], v[2]); N.push(f[0], f[1], f[2]); X.push(X.length); }
    }
    return { p: P, n: N, i: X };
  }
  const tess = (s, q) => (s.k === 'rev' ? tessRev(s, q) : s.k === 'ext' ? tessExt(s, q) : tessMesh(s));

  /* ---------- mass properties (exact for profiles, tetrahedral for meshes), local frame ---------- */
  function propsRev(s) {
    const pts = sampleLoop(s.P, 256 / PI);
    let V = 0, Mz = 0;
    for (let i = 0; i < pts.length; i++) {
      const [ra, za] = pts[i], [rb, zb] = pts[(i + 1) % pts.length], dz = zb - za, B = rb - ra;
      V += dz * (ra * ra + ra * rb + rb * rb) / 3;
      Mz += dz * (ra * ra * za + (ra * ra * dz + 2 * ra * B * za) / 2 + (2 * ra * B * dz + B * B * za) / 3 + B * B * dz / 4);
    }
    V *= PI; Mz *= PI;
    return { V, c: [0, 0, Mz / V] };
  }
  function propsExt(s) {
    let A = 0, Cx = 0, Cy = 0;
    for (const P of [s.O, ...s.H]) {
      const pts = sampleLoop(P, 256 / PI);
      for (let i = 0; i < pts.length; i++) {
        const a = pts[i], b = pts[(i + 1) % pts.length], f = a[0] * b[1] - b[0] * a[1];
        A += f; Cx += (a[0] + b[0]) * f; Cy += (a[1] + b[1]) * f;
      }
    }
    A /= 2; const h = s.z1 - s.z0;
    return { V: A * h, c: [Cx / (6 * A), Cy / (6 * A), (s.z0 + s.z1) / 2] };
  }
  function propsMesh(s) {
    const p = s.p, i = s.i;
    let V = 0, cx = 0, cy = 0, cz = 0;
    for (let t = 0; t < i.length; t += 3) {
      const a = i[t] * 3, b = i[t + 1] * 3, c = i[t + 2] * 3;
      const v = (p[a] * (p[b + 1] * p[c + 2] - p[b + 2] * p[c + 1]) - p[a + 1] * (p[b] * p[c + 2] - p[b + 2] * p[c]) + p[a + 2] * (p[b] * p[c + 1] - p[b + 1] * p[c])) / 6;
      V += v; cx += v * (p[a] + p[b] + p[c]) / 4; cy += v * (p[a + 1] + p[b + 1] + p[c + 1]) / 4; cz += v * (p[a + 2] + p[b + 2] + p[c + 2]) / 4;
    }
    return { V, c: [cx / V, cy / V, cz / V] };
  }
  const props = s => (s.k === 'rev' ? propsRev(s) : s.k === 'ext' ? propsExt(s) : propsMesh(s));
  // second moments of a tessellation about the origin (world frame): returns [Ixx,Iyy,Izz,Ixy,Iyz,Izx] for unit density
  function inertiaOf(p, i) {
    let xx = 0, yy = 0, zz = 0, xy = 0, yz = 0, zx = 0;
    for (let t = 0; t < i.length; t += 3) {
      const A = [p[i[t] * 3], p[i[t] * 3 + 1], p[i[t] * 3 + 2]], B = [p[i[t + 1] * 3], p[i[t + 1] * 3 + 1], p[i[t + 1] * 3 + 2]], C = [p[i[t + 2] * 3], p[i[t + 2] * 3 + 1], p[i[t + 2] * 3 + 2]];
      const v = dot(A, cross(B, C)) / 6;
      const sq = k => A[k] * A[k] + B[k] * B[k] + C[k] * C[k] + A[k] * B[k] + A[k] * C[k] + B[k] * C[k];
      const pr = (k, l) => 2 * (A[k] * A[l] + B[k] * B[l] + C[k] * C[l]) + A[k] * B[l] + A[l] * B[k] + A[k] * C[l] + A[l] * C[k] + B[k] * C[l] + B[l] * C[k];
      const sx = sq(0) * v / 10, sy = sq(1) * v / 10, sz = sq(2) * v / 10;
      xx += sy + sz; yy += sx + sz; zz += sx + sy;
      xy -= pr(0, 1) * v / 20; yz -= pr(1, 2) * v / 20; zx -= pr(2, 0) * v / 20;
    }
    return [xx, yy, zz, xy, yz, zx];
  }

  /* ---------- free-form mesh builders (closed, outward) ---------- */
  // ring-based solid: rings[k] = array of [x,y,z] (same count, closed loops), capped at both ends
  function loft(rings, capStart = true, capEnd = true, smooth = 1) {
    const n = rings[0].length, p = [], i = [];
    for (const r of rings) for (const v of r) p.push(v[0], v[1], v[2]);
    for (let k = 0; k < rings.length - 1; k++) for (let j = 0; j < n; j++) {
      const a = k * n + j, b = k * n + (j + 1) % n, c = (k + 1) * n + (j + 1) % n, d = (k + 1) * n + j;
      i.push(a, b, c, a, c, d);
    }
    const cap = (k, flip) => {
      const r = rings[k], c = r.reduce((s, v) => add(s, v), [0, 0, 0]).map(x => x / n);
      p.push(c[0], c[1], c[2]); const ci = p.length / 3 - 1;
      for (let j = 0; j < n; j++) { const a = k * n + j, b = k * n + (j + 1) % n; if (flip) i.push(ci, b, a); else i.push(ci, a, b); }
    };
    // the side quads run ring k j->j+1, so the start cap must run j+1->j and the end cap j->j+1
    if (capStart) cap(0, true);
    if (capEnd) cap(rings.length - 1, false);
    return orient(mesh(p, i, smooth));
  }
  // make a closed mesh wind outward (flip if its signed volume is negative)
  function orient(m) {
    if (propsMesh(m).V < 0) { const i = m.i; for (let t = 0; t < i.length; t += 3) { const x = i[t + 1]; i[t + 1] = i[t + 2]; i[t + 2] = x; } }
    return m;
  }
  // thick shell from an outer grid surface and its inward offset: grid[u][v] -> [x,y,z]; periodic in v if loopV
  function shell(outer, inner, loopV = false) {
    const nu = outer.length, nv = outer[0].length, p = [], i = [];
    const id = (g, u, v) => g * nu * nv + u * nv + v;
    for (const g of [outer, inner]) for (let u = 0; u < nu; u++) for (let v = 0; v < nv; v++) p.push(...g[u][v]);
    const vmax = loopV ? nv : nv - 1;
    for (let u = 0; u < nu - 1; u++) for (let v = 0; v < vmax; v++) {
      const v1 = (v + 1) % nv;
      i.push(id(0, u, v), id(0, u + 1, v), id(0, u + 1, v1), id(0, u, v), id(0, u + 1, v1), id(0, u, v1));
      i.push(id(1, u, v), id(1, u + 1, v1), id(1, u + 1, v), id(1, u, v), id(1, u, v1), id(1, u + 1, v1));
    }
    const rim = (a0, a1, b0, b1) => i.push(a0, b0, b1, a0, b1, a1);
    for (let v = 0; v < vmax; v++) { const v1 = (v + 1) % nv; rim(id(0, 0, v1), id(0, 0, v), id(1, 0, v1), id(1, 0, v)); rim(id(0, nu - 1, v), id(0, nu - 1, v1), id(1, nu - 1, v), id(1, nu - 1, v1)); }
    if (!loopV) for (let u = 0; u < nu - 1; u++) { rim(id(0, u, 0), id(0, u + 1, 0), id(1, u, 0), id(1, u + 1, 0)); rim(id(0, u + 1, nv - 1), id(0, u, nv - 1), id(1, u + 1, nv - 1), id(1, u, nv - 1)); }
    return orient(mesh(p, i, 1));
  }
  // round tube along a polyline/spline path (cables, hoses, bent bars)
  function sweep(path, r, sides = 12, smoothPath = true) {
    let pts = path;
    if (smoothPath && path.length > 2) { // Catmull-Rom resample
      pts = [];
      for (let k = 0; k < path.length - 1; k++) {
        const p0 = path[Math.max(0, k - 1)], p1 = path[k], p2 = path[k + 1], p3 = path[Math.min(path.length - 1, k + 2)];
        const segL = len(sub(p2, p1)), n = Math.max(2, Math.ceil(segL / 25));
        for (let s = 0; s < n; s++) {
          const t = s / n, t2 = t * t, t3 = t2 * t;
          pts.push([0, 1, 2].map(c => 0.5 * (2 * p1[c] + (-p0[c] + p2[c]) * t + (2 * p0[c] - 5 * p1[c] + 4 * p2[c] - p3[c]) * t2 + (-p0[c] + 3 * p1[c] - 3 * p2[c] + p3[c]) * t3)));
        }
      }
      pts.push(path[path.length - 1]);
    }
    const rings = [];
    let prevN = null;
    for (let k = 0; k < pts.length; k++) {
      const t = nrm(sub(pts[Math.min(k + 1, pts.length - 1)], pts[Math.max(k - 1, 0)]));
      let nn = prevN ? sub(prevN, scl(t, dot(prevN, t))) : (Math.abs(t[2]) < 0.9 ? cross(t, [0, 0, 1]) : cross(t, [1, 0, 0]));
      nn = nrm(nn); prevN = nn;
      const bb = cross(t, nn), ring = [];
      for (let j = 0; j < sides; j++) { const a = TAU * j / sides; ring.push(add(pts[k], add(scl(nn, r * Math.cos(a)), scl(bb, r * Math.sin(a))))); }
      rings.push(ring);
    }
    return loft(rings, true, true, 1);
  }
  // propeller blade: radial stations of a cambered section, twisted to the pitch; returns closed mesh about z axis
  function blade({ rHub, rTip, chord, pitch, thick = 0.12, camber = 0.04, skew = 0, nr = 10, nc = 14, phase = 0, sym = false }) {
    const rings = [];
    for (let k = 0; k <= nr; k++) {
      const s = k / nr, r = rHub + (rTip - rHub) * s;
      const c = chord(s), beta = Math.atan2(pitch, TAU * r), tmax = thick * c * (1 - 0.6 * s), cb = sym ? 0 : camber * c;
      const ring = [];
      for (let j = 0; j < 2 * nc; j++) { // around the section: upper surface then lower
        const up = j < nc, u = up ? j / nc : 2 - j / nc, xc = 0.5 - 0.5 * Math.cos(PI * u); // 0..1 chord
        const yt = 5 * tmax * (0.2969 * Math.sqrt(xc) - 0.126 * xc - 0.3516 * xc * xc + 0.2843 * xc ** 3 - 0.1036 * xc ** 4);
        const yc = cb * 4 * xc * (1 - xc), y = yc + (up ? yt : -yt), x = (xc - 0.5) * c;
        const ang = (x * Math.cos(beta) + y * Math.sin(beta)) / r + phase + skew * s; // around the hub
        const z = -x * Math.sin(beta) + y * Math.cos(beta);
        ring.push([r * Math.cos(ang), r * Math.sin(ang), z]);
      }
      rings.push(ring);
    }
    return loft(rings, true, true, 1);
  }
  /* thin shell over a (u,v) grid of points with optional cut-outs. grid[i][j] = [x,y,z]; the outward
     normal is du x dv, the inner skin lies t inside it. mask(i,j) = false removes cell (i,j) and the
     cut edges get rim faces, so windows for tunnels and sensors stay closed solids. */
  function gshell(grid, t, mask = () => true, loopV = false) {
    const nu = grid.length, nv = grid[0].length, p = [], idx = [];
    const jn = (j, d) => (loopV ? (j + d + nv) % nv : Math.max(0, Math.min(nv - 1, j + d)));
    for (let a = 0; a < nu; a++) for (let b = 0; b < nv; b++) p.push(...grid[a][b]);
    for (let a = 0; a < nu; a++) for (let b = 0; b < nv; b++) {
      const du = sub(grid[Math.min(nu - 1, a + 1)][b], grid[Math.max(0, a - 1)][b]), dv = sub(grid[a][jn(b, 1)], grid[a][jn(b, -1)]);
      const n = nrm(cross(du, dv)), q = grid[a][b];
      p.push(q[0] - t * n[0], q[1] - t * n[1], q[2] - t * n[2]);
    }
    const o = (a, b) => a * nv + (loopV ? b % nv : b), inn = (a, b) => nu * nv + o(a, b);
    const cells = loopV ? nv : nv - 1;
    const on = (a, b) => a >= 0 && a < nu - 1 && (loopV ? true : b >= 0 && b < nv - 1) && mask(a, loopV ? (b + nv) % nv : b);
    const rim = (P, Q) => idx.push(o(...Q), o(...P), inn(...P), o(...Q), inn(...P), inn(...Q));
    for (let a = 0; a < nu - 1; a++) for (let b = 0; b < cells; b++) {
      if (!on(a, b)) continue;
      const A = [a, b], B = [a + 1, b], C = [a + 1, b + 1], D = [a, b + 1];
      idx.push(o(...A), o(...B), o(...C), o(...A), o(...C), o(...D));
      idx.push(inn(...A), inn(...C), inn(...B), inn(...A), inn(...D), inn(...C));
      if (!on(a, b - 1)) rim(A, B);
      if (!on(a + 1, b)) rim(B, C);
      if (!on(a, b + 1)) rim(C, D);
      if (!on(a - 1, b)) rim(D, A);
    }
    // drop unused points so exports stay lean
    const used = new Map(), P2 = [], I2 = [];
    for (const v of idx) { let k = used.get(v); if (k === undefined) { k = P2.length / 3; used.set(v, k); P2.push(p[3 * v], p[3 * v + 1], p[3 * v + 2]); } I2.push(k); }
    return orient(mesh(P2, I2, 1));
  }
  /* prismatic block with straight vertical holes and a rounded top edge (radius R, nf steps):
     outline = CCW [[x,y],...] (convex), holes = [[cx,cy,r],...]; spans z0..z1 */
  function slab(outline, holes, z0, z1, R = 0, nf = 6, holeSegs = 40) {
    const n = outline.length, nm = [];
    for (let k = 0; k < n; k++) { // outward vertex normals
      const a = outline[(k - 1 + n) % n], b = outline[k], c = outline[(k + 1) % n];
      const e1 = nrm([b[1] - a[1], a[0] - b[0], 0]), e2 = nrm([c[1] - b[1], b[0] - c[0], 0]), m = nrm(add(e1, e2));
      const cosh = Math.max(0.3, dot(m, e1)); nm.push([m[0] / cosh, m[1] / cosh]);
    }
    const rings = [[0, z0], [0, z1 - R]];
    if (R > 0) for (let j = 1; j <= nf; j++) { const th = (PI / 2) * j / nf; rings.push([R * (1 - Math.cos(th)), z1 - R + R * Math.sin(th)]); }
    const p = [], idx = [];
    for (const [d, z] of rings) for (let k = 0; k < n; k++) p.push(outline[k][0] - nm[k][0] * d, outline[k][1] - nm[k][1] * d, z);
    for (let r = 0; r < rings.length - 1; r++) for (let k = 0; k < n; k++) {
      const a = r * n + k, b = r * n + (k + 1) % n, c = (r + 1) * n + (k + 1) % n, d = (r + 1) * n + k;
      idx.push(a, b, c, a, c, d);
    }
    const top = (rings.length - 1) * n, hl = [];
    holes.forEach(([cx, cy, r], hi) => { // clockwise loops; staggered start angles keep hole bridges from lining up (collinear bridges break ear clipping)
      const loop = [];
      for (let k = 0; k < holeSegs; k++) { const a = -TAU * k / holeSegs + 0.29 + 0.173 * hi; loop.push([cx + r * Math.cos(a), cy + r * Math.sin(a)]); }
      const b0 = p.length / 3; for (const q of loop) p.push(q[0], q[1], z0);
      const b1 = p.length / 3; for (const q of loop) p.push(q[0], q[1], z1);
      for (let k = 0; k < holeSegs; k++) { const k1 = (k + 1) % holeSegs; idx.push(b0 + k, b0 + k1, b1 + k1, b0 + k, b1 + k1, b1 + k); }
      hl.push({ loop, b0, b1 });
    });
    const outer2 = lvl => { const o = []; for (let k = 0; k < n; k++) o.push([p[3 * (lvl + k)], p[3 * (lvl + k) + 1]]); return o; };
    for (const [lvl, isTop] of [[top, true], [0, false]]) {
      const tr = triangulate(outer2(lvl), hl.map(h => h.loop));
      const map = []; for (let k = 0; k < n; k++) map.push(lvl + k);
      for (const h of hl) for (let k = 0; k < holeSegs; k++) map.push((isTop ? h.b1 : h.b0) + k);
      for (let t = 0; t < tr.tris.length; t += 3) {
        const a = map[tr.tris[t]], b = map[tr.tris[t + 1]], c = map[tr.tris[t + 2]];
        if (isTop) idx.push(a, b, c); else idx.push(a, c, b);
      }
    }
    return orient(mesh(p, idx, 1));
  }
  // transform a mesh shape's points (for building free-form parts in convenient frames)
  function xfMesh(s, m) { const p = s.p.slice(); for (let k = 0; k < p.length; k += 3) { const q = ap(m, [p[k], p[k + 1], p[k + 2]]); p[k] = q[0]; p[k + 1] = q[1]; p[k + 2] = q[2]; } return mesh(p, s.i.slice(), s.smooth); }
  // join several closed meshes into one shape (disjoint solids are still a valid solid set for display and mass)
  function joinMesh(list) { const p = [], i = []; for (const s of list) { const o = p.length / 3; p.push(...s.p); for (const x of s.i) i.push(x + o); } return mesh(p, i, list[0].smooth); }

  return {
    PI, TAU, I, T, RX, RY, RZ, M, mul, ap, ad, inv, frame, between, sub, add, scl, dot, cross, len, nrm,
    arcOf, bulgeOf, sampleLoop, areaPts, reverseLoop, ccw, cw, circ, rrect, fillet,
    rev, ext, mesh, cyl, tube, cone, sphere, torus, box, rbox, rod, turned,
    segsFor, tess, triangulate, props, propsMesh, inertiaOf, loft, orient, shell, sweep, blade, xfMesh, joinMesh, gshell, slab
  };
});
