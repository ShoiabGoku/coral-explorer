/* RATNAKAR CAD: the tabs beside the 3D model: mass and trim, pressure-housing FEA, drawings, parts list and export.
   Each tab is built the first time it is opened. */
export function initPanels(app) {
  const { R, MD, MAT, A, ALL, comps, esc, nf, massTxt, wetTxt, SYS } = app;
  const THREE = app.THREE;
  const $ = (s, el = document) => el.querySelector(s);
  const $$ = (s, el = document) => [...el.querySelectorAll(s)];
  const SHELLS = new Set(['fairing', 'foam']);
  const ITEMS = ALL.slice().sort((a, b) => a.sys - b.sys);
  const itemNo = new Map(ITEMS.map((c, i) => [c.id, i + 1]));
  const sgn = (v, d = 1) => `${v >= 0 ? '+' : '−'}${nf(Math.abs(v), d)}`;
  const goModel = c => { location.hash = '#model'; setTimeout(() => app.selectComp(c), 30); };

  const css = document.createElement('style');
  css.textContent = `.sbars{display:grid;gap:8px;margin:10px 0 6px}
.sb{display:grid;grid-template-columns:minmax(150px,1.3fr) minmax(0,2fr) 92px;gap:12px;align-items:center;font-size:14px}
.trk{position:relative;height:18px;background:var(--panel);border-radius:4px}
.trk::after{content:"";position:absolute;left:50%;top:-4px;bottom:-4px;width:2px;margin-left:-1px;background:var(--ink)}
.trk i{position:absolute;top:3px;bottom:3px;border-radius:3px}.trk i.dn{background:var(--ti)}.trk i.up{background:var(--acc)}
.sb b{text-align:right;font-variant-numeric:tabular-nums;white-space:nowrap}
.grid2{display:grid;grid-template-columns:repeat(auto-fit,minmax(280px,1fr));gap:16px;margin:16px 0}
.sideimg{position:relative;border:1px solid var(--line);border-radius:10px;background:#fff;overflow:hidden;margin:14px 0}
.sideimg img{display:block;width:100%;height:auto}.sideimg svg{position:absolute;inset:0;width:100%;height:100%}
.fea{grid-template-columns:minmax(0,1.55fr) minmax(300px,1fr);align-items:start}
.fea .fig{min-height:400px;border:1px solid var(--line);border-radius:10px;background:var(--bg)}
.xcards{display:grid;grid-template-columns:repeat(auto-fit,minmax(250px,1fr));gap:14px;margin:14px 0}
.xcards .card p{margin:4px 0 12px;font-size:14px;color:var(--mute)}
tr.click{cursor:pointer}tr.click:hover{background:var(--hi)}
@media(max-width:900px){.fea{grid-template-columns:minmax(0,1fr)}.sb{grid-template-columns:minmax(0,1fr) 84px}.sb .trk{grid-column:1/-1;grid-row:2}}`;
  document.head.appendChild(css);

  const built = new Set();
  const make = { mass: buildMass, fea: buildFea, drawings: buildDrawings, parts: buildBom, export: buildExport };
  function show(v) {
    if (make[v] && !built.has(v)) { built.add(v); try { make[v](); } catch (e) { console.error(e); const el = $(`#v-${v} .msg`); if (el) el.textContent = `This tab failed to build: ${e.message}`; } }
    if (v === 'drawings' && app.drawComp && drw.select) { drw.select(app.drawComp.id); app.drawComp = null; }
  }

  /* ================= mass, buoyancy and trim ================= */
  function stateOf(re) {
    let m = 0, V = 0; const g = [0, 0, 0], b = [0, 0, 0];
    for (const it of A.items) {
      if (re && it.comp.id === 'ballast' && re.test((it.what && it.what.name) || '')) continue;
      m += it.kg; V += it.L; for (let k = 0; k < 3; k++) { g[k] += it.kg * it.p[k]; b[k] += it.L * it.p[k]; }
    }
    const CG = g.map(x => x / m), CB = b.map(x => x / V), BG = CB[2] - CG[2];
    return { m, V, CG, CB, BG, net: V * 1e-3 * A.RHO_W - m, trim: Math.atan2(CG[0] - CB[0], BG) * 180 / Math.PI, heel: Math.atan2(CG[1] - CB[1], BG) * 180 / Math.PI };
  }
  function buildMass() {
    const el = $('#massBody'); el.className = '';
    const S = R.MASS.states(A), mx = Math.max(...S.list.map(s => Math.abs(s.net))) * 1.12;
    const st = [['As launched, all weights on', stateOf(null)], ['Working, descent weights dropped', stateOf(/^Descent weight/)], ['Ascent, all weights dropped', stateOf(/^(Descent|Ascent) weight/)]];
    const J = R.MASS.inertia(ALL, A.CG);
    const W = st[1][1], g = 9.81, rmDeg = W.V * 1e-3 * A.RHO_W * g * (W.BG / 1000) * Math.sin(Math.PI / 180);
    const bars = S.list.map(s => { const w = Math.abs(s.net) / mx * 50; return `<div class="sb"><span>${esc(s.name)}</span><div class="trk"><i class="${s.net >= 0 ? 'up' : 'dn'}" style="left:${s.net >= 0 ? 50 : 50 - w}%;width:${w}%"></i></div><b>${sgn(s.net)} kg</b></div>`; }).join('');
    const rows = A.rows.slice().sort((a, b) => a.comp.sys - b.comp.sys || itemNo.get(a.comp.id) - itemNo.get(b.comp.id));
    el.innerHTML = `
    <div class="stats"><div class="stat"><b>${nf(A.mass, 1)} kg</b><span>mass in air</span></div><div class="stat"><b>${nf(A.disp, 1)} L</b><span>displacement</span></div>
    <div class="stat"><b>${sgn(S.list[0].net)} kg</b><span>at launch (sinks)</span></div><div class="stat"><b>${sgn(S.list[1].net)} kg</b><span>at working depth</span></div><div class="stat"><b>${sgn(S.list[4].net)} kg</b><span>for the ascent</span></div><div class="stat"><b>${nf(W.BG)} mm</b><span>BG, stability lever</span></div></div>
    <div class="cols"><div><h3>Buoyancy in each state</h3><p class="hint">Net lift in kilograms: positive floats, negative sinks. Seawater ${nf(A.RHO_W)} kg/m³ at depth.</p><div class="sbars">${bars}</div>
      <p class="hint">Descent weights ${massTxt(S.dsc.kg)} of steel (${sgn(-(S.dsc.L * 1e-3 * A.RHO_W - S.dsc.kg))} kg in water), ascent weights ${massTxt(S.asc.kg)}. The oil buoyancy engine moves ${S.vbs.stroke} L in or out of its bladder: a ${nf(S.vbs.kg, 1)} kg range of lift for hovering and trimming at depth.</p></div>
      <div><h3>Centre of gravity, centre of buoyancy and trim</h3><div class="scroll"><table class="pl"><thead><tr><th>State</th><th class="n">CG FS / BL / WL</th><th class="n">CB FS / BL / WL</th><th class="n">BG</th><th class="n">Trim</th><th class="n">Heel</th></tr></thead><tbody>
      ${st.map(([n, s]) => `<tr><td>${esc(n)}</td><td class="n">${nf(s.CG[0])} / ${nf(s.CG[1])} / ${nf(s.CG[2])}</td><td class="n">${nf(s.CB[0])} / ${nf(s.CB[1])} / ${nf(s.CB[2])}</td><td class="n">${nf(s.BG)} mm</td><td class="n">${sgn(s.trim, 2)}°</td><td class="n">${sgn(s.heel, 2)}°</td></tr>`).join('')}</tbody></table></div>
      <p class="hint">Trim is positive stern down, heel positive starboard down. The buoyancy sits ${nf(W.BG)} mm above the weight, so the vehicle rights itself with ${nf(rmDeg, 1)} N·m per degree of tilt; the aft foam keel was sized so the working state trims level.</p>
      <h3>Inertia about the centre of gravity</h3><table class="spec"><tr><td>Roll, Ixx</td><td class="n">${nf(J[0], 1)} kg·m²</td></tr><tr><td>Pitch, Iyy</td><td class="n">${nf(J[1], 1)} kg·m²</td></tr><tr><td>Yaw, Izz</td><td class="n">${nf(J[2], 1)} kg·m²</td></tr><tr><td>Products Ixy / Iyz / Izx</td><td class="n">${nf(J[3], 1)} / ${nf(J[4], 1)} / ${nf(J[5], 1)} kg·m²</td></tr></table>
      <p class="hint">From the solid parts only (oil fills and cable lumps add a little); used for the thruster control gains.</p></div></div>
    <h3>Where G and B sit</h3><div class="sideimg" id="massSide"><p class="msg" style="padding:16px">Drawing the side view…</p></div>
    <h3>Every assembly</h3><div class="scroll"><table class="pl stack"><thead><tr><th>Item</th><th>Part no.</th><th>Assembly</th><th class="n">Mass kg</th><th class="n">Displaces L</th><th class="n">In water kg</th><th class="n">CG FS</th><th class="n">CG BL</th><th class="n">CG WL</th></tr></thead><tbody>
    ${rows.map(r => `<tr class="${r.comp.parts.length ? 'click' : ''}" data-c="${r.comp.id}"><td>${itemNo.get(r.comp.id)}</td><td>${esc(r.comp.pn)}</td><td>${esc(r.comp.name)}</td><td class="n">${nf(r.kg, 1)}</td><td class="n">${nf(r.L, 1)}</td><td class="n">${sgn(r.wet)}</td><td class="n">${r.kg ? nf(r.cg[0]) : ''}</td><td class="n">${r.kg ? nf(r.cg[1]) : ''}</td><td class="n">${r.kg ? nf(r.cg[2]) : ''}</td></tr>`).join('')}
    <tr><td></td><td></td><td><b>Total</b></td><td class="n"><b>${nf(A.mass, 1)}</b></td><td class="n"><b>${nf(A.disp, 1)}</b></td><td class="n"><b>${sgn(-A.net)}</b></td><td class="n">${nf(A.CG[0])}</td><td class="n">${nf(A.CG[1])}</td><td class="n">${nf(A.CG[2])}</td></tr></tbody></table></div>`;
    el.querySelector('tbody:last-of-type') && $$('tr.click', el).forEach(tr => tr.addEventListener('click', () => goModel(app.compById.get(tr.dataset.c))));
    app.ensureEdges().then(() => {
      const sn = app.snapshot({ d: [0, -1, 0], u: [1, 0, 0], v: [0, 0, 1], scale: 1200 / (app.box.max.x - app.box.min.x), ppm: 1, pad: 60 });
      const mk = (p, col, t, dy) => { const [x, y] = sn.proj(p); return `<circle cx="${x}" cy="${y}" r="9" fill="${col}" stroke="#fff" stroke-width="2"/><text x="${x + 13}" y="${y + dy}" font-size="15" font-weight="700" fill="${col}" font-family="Archivo,sans-serif">${t}</text>`; };
      $('#massSide').innerHTML = `<img alt="Side view of the vehicle from port" src="${sn.url}"><svg viewBox="0 0 ${sn.w} ${sn.h}" preserveAspectRatio="none">${mk(st[0][1].CG, '#111', 'G, all weights on', -12)}${mk(W.CG, '#5b6166', 'G working', 20)}${mk(W.CB, '#ff5a1f', 'B', 5)}</svg>`;
    });
  }

  /* ================= pressure FEA ================= */
  function buildFea() {
    const FEA = R.FEA, el = $('#feaBody'); el.className = '';
    const pOf = h => FEA.P6000 * h / 6000;
    el.innerHTML = `<div class="cols fea"><div>
      <div class="seg" id="feaCases" role="group" aria-label="Housing">${FEA.CASES.map((c, i) => `<button data-k="${c.key}" aria-pressed="${i ? 'false' : 'true'}">${esc(c.name)}</button>`).join('')}</div>
      <div class="ctl"><label>Depth <input id="feaD" type="range" min="0" max="9000" step="100" value="6000"><b id="feaDT"></b></label>
      <label>Show <select id="feaQ"><option value="vm">Von Mises stress</option><option value="st">Hoop stress σθ</option><option value="sz">Axial stress σz</option><option value="sr">Radial stress σr</option><option value="u">Displacement</option></select></label>
      <label>Deformation <input id="feaX" type="range" min="0" max="100" step="5" value="0" aria-label="Exaggerate the deformation"><b id="feaXT">off</b></label></div>
      <div class="fig" id="feaFig"><canvas id="feaCv" aria-label="Stress contours on the housing wall section"></canvas></div>
      <div class="legend" id="feaLeg"></div><div class="lg" id="feaLg"></div>
      <p class="msg" id="feaHov">Point at the wall section to read the stresses there. The section is the housing cut through its axis; the solver works on one quarter and the drawing mirrors it.</p></div>
      <div id="feaRes"></div></div>
      <h3>Solver check against exact solutions</h3><p class="hint">Before the housings, the same solver runs on a thick cylinder slice and a thick sphere, where Lamé's equations give the exact answer.</p>
      <div class="scroll"><table class="pl stack" id="feaVal"></table></div>`;
    const BANDS = ['#2a3fd6', '#2477f0', '#1fb1ea', '#24cfb4', '#5ed35f', '#b3d93a', '#f2cf20', '#f5891e', '#df2f1c'];
    $('#feaLeg').innerHTML = BANDS.map(c => `<i style="background:${c}"></i>`).join('');
    const NS = 3, GRID = [], CEN = [];
    for (let a = 0; a <= NS; a++) for (let b = 0; b <= NS; b++) GRID.push(FEA.shape(-1 + 2 * a / NS, -1 + 2 * b / NS).N);
    for (let a = 0; a < NS; a++) for (let b = 0; b < NS; b++) CEN.push(FEA.shape(-1 + 2 * (a + 0.5) / NS, -1 + 2 * (b + 0.5) / NS).N);
    const runs = {}; let key = 'sphere', depth = 6000, qty = 'vm', defX = 0, view = null;
    const run = () => runs[key] || (runs[key] = FEA.runCase(key, MAT));
    const cv = $('#feaCv'), fig = $('#feaFig');
    function draw() {
      const r = run(), m = r.mesh, res = r.res, kp = pOf(depth) / r.p, W = fig.clientWidth, H = fig.clientHeight;
      if (!W || !H) return;
      const dpr = Math.min(window.devicePixelRatio || 1, 2); cv.width = Math.round(W * dpr); cv.height = Math.round(H * dpr);
      const ctx = cv.getContext('2d'); ctx.setTransform(dpr, 0, 0, dpr, 0, 0); ctx.clearRect(0, 0, W, H);
      const vals = qty === 'u' ? m.nodes.map((_, i) => Math.hypot(res.u[2 * i], res.u[2 * i + 1]) * kp) : res.st.map(s => s[qty] * kp);
      let v0 = Infinity, v1 = -Infinity; for (const v of vals) { if (v < v0) v0 = v; if (v > v1) v1 = v; }
      if (qty === 'vm' || qty === 'u') v0 = 0; if (v1 - v0 < 1e-9) v1 = v0 + 1;
      // exaggeration chosen per housing: at full slider the 6,000 m peak displacement draws at 8% of the housing's size
      let L = 0, uB = 0; for (let i = 0; i < m.nodes.length; i++) { L = Math.max(L, Math.abs(m.nodes[i][0]), Math.abs(m.nodes[i][1])); uB = Math.max(uB, Math.hypot(res.u[2 * i], res.u[2 * i + 1])); }
      const mag = uB > 0 ? defX / 100 * 0.16 * L / uB : 0, ds = mag * kp;
      $('#feaXT').textContent = defX ? `×${nf(mag)}` : 'off';
      const P = m.nodes.map((q, i) => [q[0] + ds * res.u[2 * i], q[1] + ds * res.u[2 * i + 1]]);
      const swap = m.kind === 'capsule', mir = m.kind === 'plate' ? [[1, 1], [-1, 1]] : [[1, 1], [-1, 1], [1, -1], [-1, -1]];
      const map = (rr, zz) => (swap ? [zz, rr] : [rr, zz]);
      let X0 = Infinity, X1 = -Infinity, Y0 = Infinity, Y1 = -Infinity;
      for (const q of m.nodes) { const [x, y] = map(q[0], q[1]); for (const [sx, sy] of mir) { X0 = Math.min(X0, sx * x); X1 = Math.max(X1, sx * x); Y0 = Math.min(Y0, sy * y); Y1 = Math.max(Y1, sy * y); } }
      if (m.kind === 'plate') Y0 -= 70;
      const pad = 22, sc = Math.min((W - 2 * pad) / (X1 - X0), (H - 2 * pad) / (Y1 - Y0));
      const ox = W / 2 - (X0 + X1) / 2 * sc, oy = H / 2 + (Y0 + Y1) / 2 * sc;
      view = { sc, ox, oy, swap, m, vals, r, kp };
      const S = (x, y) => [ox + x * sc, oy - y * sc];
      if (m.kind === 'plate') {   // the tube end the plate rests on
        ctx.fillStyle = 'rgba(142,149,155,.35)';
        for (const sx of [1, -1]) { const a = S(sx * m.o.a, 0), b = S(sx * m.o.R, -60); ctx.fillRect(Math.min(a[0], b[0]), a[1], Math.abs(b[0] - a[0]), b[1] - a[1]); }
        ctx.fillStyle = getComputedStyle(document.body).color; ctx.font = '12px Archivo,sans-serif'; ctx.fillText('tube end (13 mm wall)', S(m.o.a, -30)[0] + 6, S(0, -30)[1]);
      }
      const band = v => BANDS[Math.max(0, Math.min(8, Math.floor((v - v0) / (v1 - v0) * 9)))];
      const G = new Array((NS + 1) * (NS + 1));
      for (const el of m.elems) {
        for (let k = 0; k < G.length; k++) { let x = 0, y = 0; const N = GRID[k]; for (let j = 0; j < 8; j++) { x += N[j] * P[el[j]][0]; y += N[j] * P[el[j]][1]; } G[k] = map(x, y); }
        const cvals = CEN.map(N => { let s = 0; for (let j = 0; j < 8; j++) s += N[j] * vals[el[j]]; return s; });
        for (const [sx, sy] of mir) {
          for (let a = 0; a < NS; a++) for (let b = 0; b < NS; b++) {
            const q = [G[a * (NS + 1) + b], G[(a + 1) * (NS + 1) + b], G[(a + 1) * (NS + 1) + b + 1], G[a * (NS + 1) + b + 1]];
            ctx.beginPath(); q.forEach((p, i) => { const s = S(sx * p[0], sy * p[1]); if (i) ctx.lineTo(s[0], s[1]); else ctx.moveTo(s[0], s[1]); }); ctx.closePath();
            ctx.fillStyle = ctx.strokeStyle = band(cvals[a * NS + b]); ctx.lineWidth = 0.6; ctx.fill(); ctx.stroke();
          }
          ctx.beginPath(); ctx.strokeStyle = 'rgba(0,0,0,.16)'; ctx.lineWidth = 0.5;
          const ring = []; for (let a = 0; a <= NS; a++) ring.push(G[a * (NS + 1)]); for (let b = 1; b <= NS; b++) ring.push(G[NS * (NS + 1) + b]); for (let a = NS - 1; a >= 0; a--) ring.push(G[a * (NS + 1) + NS]); for (let b = NS - 1; b > 0; b--) ring.push(G[b]);
          ring.forEach((p, i) => { const s = S(sx * p[0], sy * p[1]); if (i) ctx.lineTo(s[0], s[1]); else ctx.moveTo(s[0], s[1]); }); ctx.closePath(); ctx.stroke();
        }
      }
      if (defX > 0) {   // undeformed outline
        ctx.setLineDash([5, 4]); ctx.strokeStyle = getComputedStyle(document.body).color; ctx.lineWidth = 1;
        for (const side of Object.keys(m.edges)) for (const ed of m.edges[side]) for (const [sx, sy] of mir) {
          ctx.beginPath(); ed.nodes.forEach((n, i) => { const [x, y] = map(m.nodes[n][0], m.nodes[n][1]), s = S(sx * x, sy * y); if (i) ctx.lineTo(s[0], s[1]); else ctx.moveTo(s[0], s[1]); }); ctx.stroke();
        }
        ctx.setLineDash([]);
      }
      if (qty === 'vm') {   // peak marker
        const [x, y] = map(P[res.iMax][0], P[res.iMax][1]), s = S(x, y);
        ctx.strokeStyle = '#111'; ctx.lineWidth = 2; ctx.beginPath(); ctx.arc(s[0], s[1], 7, 0, Math.PI * 2); ctx.stroke();
        ctx.fillStyle = getComputedStyle(document.body).color; ctx.font = '600 12px Archivo,sans-serif'; ctx.fillText(`peak ${nf(res.vmMax * kp)} MPa`, s[0] + 10, s[1] - 10);
      }
      const unit = qty === 'u' ? ' mm' : ' MPa', dd = qty === 'u' ? 3 : 0;
      $('#feaLg').innerHTML = [0, 3, 6, 9].map(i => `<span>${nf(v0 + (v1 - v0) * i / 9, dd)}${i === 9 ? unit : ''}</span>`).join('');
    }
    function results() {
      const r = run(), c = r.case, kp = pOf(depth) / r.p, p = pOf(depth), vm = r.res.vmMax * kp, sf = vm > 0 ? r.mat.sy / vm : Infinity;
      const chk = r.checks.map(k => `<tr><td>${esc(k.what)}<div class="pn">${esc(k.src)}</div></td><td class="n">${nf(k.fea, 1)}</td><td class="n">${nf(k.ref, 1)}</td><td class="n">${sgn(k.err, 2)}%</td></tr>`).join('');
      const bk = r.buckle ? `<dt>Buckling</dt><dd>${nf(r.buckle.design, 1)} MPa design collapse pressure, ${p > 0 ? `<span class="${r.buckle.design / p >= 1.5 ? 'good' : 'poor'}">${nf(r.buckle.design / p, 2)} times</span> the pressure here (needs 1.5)` : 'at the surface'}<div class="pn">${esc(r.buckle.method)}</div></dd>` : '';
      $('#feaRes').innerHTML = `<div class="card"><h3>${esc(c.name)} <span class="chip">${esc(c.pn)}</span></h3><p class="hint">${esc(c.note)}</p>
      <div class="stats"><div class="stat"><b>${nf(vm)} MPa</b><span>peak von Mises</span></div><div class="stat"><b class="${sf >= 1.5 ? 'good' : sf >= 1.25 ? '' : 'poor'}">${Number.isFinite(sf) ? nf(sf, 2) : '–'}</b><span>safety factor on yield</span></div><div class="stat"><b>${nf(p, 1)} MPa</b><span>sea pressure at ${nf(depth)} m</span></div></div>
      <dl class="kv"><dt>Peak at</dt><dd>${esc(r.where)}</dd><dt>Material</dt><dd>${esc(r.mat.name)}, yield ${nf(r.mat.sy)} MPa, E ${nf(r.mat.E, 1)} GPa</dd>
      <dt>Hand check</dt><dd>${esc(r.membrane.formula)} = ${nf(r.membrane.value * kp)} MPa (compression)</dd>${bk}
      ${r.junction ? `<dt>Junction</dt><dd>${nf(r.junction.vm * kp)} MPa (${esc(r.junction.where)}), ${nf(r.junction.ratio * 100)}% of the stress at mid-length: an equal-wall hemispherical cap barely disturbs the cylinder</dd>` : ''}
      ${r.dDia !== undefined ? `<dt>Squeeze</dt><dd>diameter shrinks ${nf(Math.abs(r.dDia * kp), 3)} mm (mounting bands carry neoprene liners for it)</dd>` : ''}
      ${r.centreDefl !== undefined ? `<dt>Centre deflection</dt><dd>${nf(Math.abs(r.centreDefl * kp), 3)} mm</dd>` : ''}
      <dt>Proof test</dt><dd>76.5 MPa (7,500 m), 3 cycles; design collapse 91.8 MPa (9,000 m)</dd>
      <dt>Mesh</dt><dd>${nf(r.res.elems)} eight-node elements, ${nf(r.res.nodes)} nodes, ${nf(r.res.dof)} unknowns, solved in ${nf(r.ms)} ms</dd></dl>
      <h3>Against closed-form answers (6,000 m)</h3><table class="pl"><thead><tr><th>Quantity</th><th class="n">FEA</th><th class="n">Formula</th><th class="n">Diff.</th></tr></thead><tbody>${chk}</tbody></table>
      ${r.case.geo.kind === 'plate' ? '<p class="hint">Thin-plate theory overstates the stress of a plate this thick (radius 2.6 times its thickness); the FEA includes shear and the overhang on the seat. The peak at the edge of the bearing land is a contact corner and depends on the mesh; the real seat is radiused.</p>' : ''}</div>`;
      $('#feaDT').textContent = `${nf(depth)} m`;
    }
    const redo = () => { results(); draw(); };
    $('#feaCases').addEventListener('click', e => { const b = e.target.closest('button'); if (!b) return; key = b.dataset.k; $$('#feaCases button').forEach(x => x.setAttribute('aria-pressed', x === b ? 'true' : 'false')); redo(); });
    $('#feaD').addEventListener('input', e => { depth = +e.target.value; redo(); });
    $('#feaQ').addEventListener('change', e => { qty = e.target.value; draw(); });
    $('#feaX').addEventListener('input', e => { defX = +e.target.value; draw(); });
    new ResizeObserver(() => draw()).observe(fig);
    cv.addEventListener('pointermove', e => {
      if (!view) return; const b = cv.getBoundingClientRect(), x = (e.clientX - b.left - view.ox) / view.sc, y = (view.oy - (e.clientY - b.top)) / view.sc;
      const rr = Math.abs(view.swap ? y : x), zz = view.swap ? Math.abs(x) : (view.m.kind === 'plate' ? y : Math.abs(y));
      let best = -1, bd = Infinity; view.m.nodes.forEach((q, i) => { const d = (q[0] - rr) ** 2 + (q[1] - zz) ** 2; if (d < bd) { bd = d; best = i; } });
      const tol = 3 * (view.m.o && view.m.o.t ? view.m.o.t / 4 : 6);
      if (best < 0 || Math.sqrt(bd) > tol) { $('#feaHov').textContent = 'Point at the wall section to read the stresses there.'; return; }
      const s = view.r.res.st[best], k = view.kp, q = view.m.nodes[best];
      $('#feaHov').textContent = `r ${nf(q[0], 1)} mm, z ${nf(q[1], 1)} mm: von Mises ${nf(s.vm * k)} MPa · hoop ${nf(s.st * k)} · axial ${nf(s.sz * k)} · radial ${nf(s.sr * k)} · shear ${nf(s.trz * k)} MPa (negative is compression)`;
    });
    const V = FEA.validate();
    $('#feaVal').innerHTML = `<thead><tr><th>Case</th><th>Where</th><th>Stress</th><th class="n">FEA MPa</th><th class="n">Exact MPa</th><th class="n">Error</th></tr></thead><tbody>${V.map(v => `<tr><td>${esc(v.case)}</td><td>${esc(v.where)}</td><td>${esc(v.what)}</td><td class="n">${nf(v.fea, 2)}</td><td class="n">${nf(v.exact, 2)}</td><td class="n">${v.abs ? `${nf(v.err, 2)}% of p` : `${sgn(v.err, 3)}%`}</td></tr>`).join('')}</tbody>`;
    redo();
  }

  /* ================= drawings ================= */
  const drw = {};
  function buildDrawings() {
    const el = $('#drwBody'); el.className = '';
    el.innerHTML = `<div class="ctl"><label>Sheet <select id="drwSel"><option value="ga">General arrangement: whole vehicle</option>${ITEMS.filter(c => c.parts.length).map(c => `<option value="${c.id}">${itemNo.get(c.id)}. ${esc(c.pn)} ${esc(c.name)}</option>`).join('')}</select></label>
      <button class="btn" id="drwSvg" disabled>Save SVG</button><button class="btn" id="drwPng" disabled>Save PNG</button><span class="msg" id="drwMsg"></span></div><div class="sheetwrap" id="drwWrap"></div>`;
    let cur = null, busy = false, want = null;
    const msg = t => { $('#drwMsg').textContent = t; };
    async function gen(target) {   // the latest request wins: one asked for while a sheet is drawing is drawn next
      want = target; if (busy) return; busy = true;
      while (want !== null) {
        const t = want; want = null; $('#drwSvg').disabled = $('#drwPng').disabled = true;
        try {
          await app.ensureEdges(f => msg(`Preparing line work… ${Math.round(f * 100)}%`));
          msg('Drawing the views…'); await new Promise(r => setTimeout(r, 20));
          if (want !== null) continue;
          cur = sheet(t); $('#drwWrap').innerHTML = cur.svg; msg(`${cur.no}: ${cur.title}, scale ${cur.scale} on A1`);
          $('#drwSvg').disabled = $('#drwPng').disabled = false;
        } catch (e) { console.error(e); msg(`Could not draw this sheet: ${e.message}`); }
      }
      busy = false;
    }
    drw.select = id => { $('#drwSel').value = id; gen(id); };
    $('#drwSel').addEventListener('change', e => gen(e.target.value));
    $('#drwSvg').addEventListener('click', async () => { try { msg('Saving…'); await app.saveFile(`${cur.no}.svg`, cur.svg, 'image/svg+xml'); msg(`Saved ${cur.no}.svg`); } catch (e) { msg(e.message); } });
    $('#drwPng').addEventListener('click', async () => {
      try {
        msg('Rendering the PNG…');
        const url = URL.createObjectURL(new Blob([cur.svg], { type: 'image/svg+xml' })), img = new Image();
        img.src = url; await img.decode();
        const k = 4, c = document.createElement('canvas'); c.width = 841 * k; c.height = 594 * k;
        const x = c.getContext('2d'); x.fillStyle = '#fff'; x.fillRect(0, 0, c.width, c.height); x.drawImage(img, 0, 0, c.width, c.height); URL.revokeObjectURL(url);
        const blob = await new Promise(r => c.toBlob(r, 'image/png'));
        await app.saveFile(`${cur.no}.png`, blob, 'image/png'); msg(`Saved ${cur.no}.png`);
      } catch (e) { msg(e.message); }
    });
    gen('ga');
  }
  function sheet(target) {
    const isGA = target === 'ga', c = isGA ? null : app.compById.get(target);
    const keepO = isGA ? (pt => !SHELLS.has(pt._comp.id)) : (pt => pt._comp === c), keepI = isGA ? () => true : (pt => pt._comp === c);
    const list = app.meshes.filter(m => m.userData.on && keepO(m.userData.pt));
    const bb = new THREE.Box3(); for (const m of list) bb.union(m.geometry.boundingBox);
    const Lx = bb.max.x - bb.min.x, By = bb.max.y - bb.min.y, Hz = bb.max.z - bb.min.z;
    const DEN = [0.2, 0.5, 1, 2, 5, 10, 15, 20, 25, 50, 100];
    const secMode = !isGA && c.parts.some(p => p.shell || p.int);   // a housing: show it cut open
    const den = DEN.find(d => (Lx + By) / d <= 520 && (secMode ? 2 * Hz / d <= 225 : (By + Hz) / d <= 270)) || 100, s = 1 / den, scale = den < 1 ? `${nf(1 / den)}:1` : `1:${nf(den)}`;
    const L = Lx * s, B = By * s, Hh = Hz * s, x0 = 62, yTop = 46, ySide = secMode ? yTop + Hh + 44 : yTop + B + 30, xSt = x0 + L + 46;
    const cy = (bb.min.y + bb.max.y) / 2;
    const top = secMode
      ? app.snapshot({ d: [0, -1, 0], u: [1, 0, 0], v: [0, 0, 1], keep: keepO, scale: s, ppm: 5, cut: { n: [0, -1, 0], c: -cy }, ids: 'part' })
      : app.snapshot({ d: [0, 0, 1], u: [1, 0, 0], v: [0, 1, 0], keep: keepO, scale: s, ppm: 5 });
    const side = app.snapshot({ d: [0, -1, 0], u: [1, 0, 0], v: [0, 0, 1], keep: keepO, scale: s, ppm: 5, ids: isGA ? 'comp' : secMode ? undefined : 'part' });
    const stern = app.snapshot({ d: [1, 0, 0], u: [0, 1, 0], v: [0, 0, 1], keep: keepO, scale: s, ppm: 5 });
    const dI = new THREE.Vector3(-1, -1.1, 0.85).normalize(), uI = new THREE.Vector3(0, 0, 1).cross(dI).normalize(), vI = dI.clone().cross(uI);
    const yIso = ySide + Hh + 48, isoBox = [40, yIso, 600, 576 - yIso];
    const isoCut = secMode ? { n: [0, -1, 0], c: -cy } : undefined;   // housings: the iso is cut away on the same plane as A-A
    const isoProbe = app.snapshot({ d: dI.toArray(), u: uI.toArray(), v: vI.toArray(), keep: keepI, scale: 1, ppm: 0.01, cut: isoCut });
    const isoS = Math.min(isoBox[2] / isoProbe.w, isoBox[3] / isoProbe.h);
    const iso = app.snapshot({ d: dI.toArray(), u: uI.toArray(), v: vI.toArray(), keep: keepI, scale: isoS, ppm: 4, cut: isoCut });
    const ix = isoBox[0] + (isoBox[2] - iso.w) / 2, iy = isoBox[1] + (isoBox[3] - iso.h) / 2;
    const T = (x, y, t, o = '') => `<text x="${x.toFixed(2)}" y="${y.toFixed(2)}" ${o}>${esc(t)}</text>`;
    const ln = (x1, y1, x2, y2, w = 0.18) => `<line x1="${x1.toFixed(2)}" y1="${y1.toFixed(2)}" x2="${x2.toFixed(2)}" y2="${y2.toFixed(2)}" stroke-width="${w}"/>`;
    const arrow = (x, y, ang) => { const a = 1.0, l = 3.2, c1 = Math.cos(ang), s1 = Math.sin(ang); return `<path d="M${x.toFixed(2)},${y.toFixed(2)} L${(x - l * c1 + a * s1).toFixed(2)},${(y - l * s1 - a * c1).toFixed(2)} L${(x - l * c1 - a * s1).toFixed(2)},${(y - l * s1 + a * c1).toFixed(2)}Z" fill="#111" stroke="none"/>`; };
    const dimH = (xa, xb, yObj, yDim, t) => ln(xa, yObj - 1, xa, yDim - 2) + ln(xb, yObj - 1, xb, yDim - 2) + ln(xa, yDim, xb, yDim) + arrow(xa, yDim, Math.PI) + arrow(xb, yDim, 0) + T((xa + xb) / 2, yDim - 1.6, t, 'text-anchor="middle" font-size="3.5"');
    const dimV = (ya, yb, xObj, xDim, t) => ln(xObj - 1, ya, xDim - 2, ya) + ln(xObj - 1, yb, xDim - 2, yb) + ln(xDim, ya, xDim, yb) + arrow(xDim, ya, -Math.PI / 2) + arrow(xDim, yb, Math.PI / 2) + T(xDim - 1.6, (ya + yb) / 2, t, `text-anchor="middle" font-size="3.5" transform="rotate(-90 ${(xDim - 1.6).toFixed(2)} ${((ya + yb) / 2).toFixed(2)})"`);
    const img = (sn, x, y) => `<image href="${sn.url}" x="${x.toFixed(2)}" y="${y.toFixed(2)}" width="${sn.w.toFixed(2)}" height="${sn.h.toFixed(2)}" preserveAspectRatio="none"/>`;
    let g = '';
    g += img(top, x0, yTop) + img(side, x0, ySide) + img(stern, xSt, ySide) + img(iso, ix, iy);
    g += T(x0, yTop - 12, secMode ? 'SECTION A–A' : 'PLAN VIEW', 'font-size="3.5" font-weight="700"') + T(x0, ySide + Hh + 7, 'ELEVATION FROM PORT', 'font-size="3.5" font-weight="700"') + T(xSt, ySide + Hh + (secMode ? 22 : 7), 'VIEW FROM AFT', 'font-size="3.5" font-weight="700"') + T(isoBox[0], isoBox[1] - 3, secMode ? 'ISOMETRIC CUT-AWAY ON PLANE A–A, NOT TO SCALE' : 'ISOMETRIC VIEW, NOT TO SCALE', 'font-size="3.5" font-weight="700"');
    if (isGA) g += T(x0 + 50, yTop - 12, 'Fairing panels and syntactic foam removed in the three orthographic views', 'font-size="3"');
    g += dimH(x0, x0 + L, yTop, yTop - 5, `${nf(Lx)}`);
    if (secMode) {
      g += dimV(yTop, yTop + Hh, x0, x0 - 6, `${nf(Hz)}`);
      const yd = ySide + Hh + 11;   // width of the aft view, dimensioned below it so the cutting-plane line stays clear
      g += ln(xSt, ySide + Hh + 1, xSt, yd + 2) + ln(xSt + B, ySide + Hh + 1, xSt + B, yd + 2) + ln(xSt, yd, xSt + B, yd) + arrow(xSt, yd, Math.PI) + arrow(xSt + B, yd, 0) + T(xSt + B / 2 + 4, yd + 4.4, `${nf(By)}`, 'text-anchor="middle" font-size="3.5"');
      g += T(x0 + 34, yTop - 12, 'Cut on the centre plane, viewed from port; cut faces hatched', 'font-size="3"');
      // cutting-plane line A-A on the aft view: chain line, thick ends, arrows in the direction of sight (to starboard)
      const xc = xSt + (cy - stern.lo[0]) * s, ya = ySide - 9, yb = ySide + Hh + 4;
      g += `<line x1="${xc.toFixed(2)}" y1="${ya.toFixed(2)}" x2="${xc.toFixed(2)}" y2="${yb.toFixed(2)}" stroke-width="0.18" stroke-dasharray="7 1.2 1 1.2"/>` + ln(xc, ya, xc, ya + 4, 0.7) + ln(xc, yb - 4, xc, yb, 0.7);
      for (const yy of [ya, yb]) g += ln(xc, yy, xc + 6, yy, 0.3) + arrow(xc + 6.2, yy, 0) + T(xc + 8.6, yy + 1.4, 'A', 'font-size="4" font-weight="700"');
    } else g += dimV(yTop, yTop + B, x0, x0 - 6, `${nf(By)}`) + dimV(ySide, ySide + Hh, x0, x0 - 6, `${nf(Hz)}`);
    const balloons = (cand, xv, yv, yBelow) => {   // the 26 most visible items: balloons in two staggered rows under the view, in order along it
      const list = cand.sort((a, b) => b.a.px - a.a.px).slice(0, 26).map(b => ({ k: b.k, px: xv + b.a.x, py: yv + b.a.y })).sort((a, b) => a.px - b.px || a.py - b.py);
      const span = Math.max(L - 12, Math.min(list.length * 9.5, 540));
      const xs = Math.min(640 - span, Math.max(26, xv + 6 + Math.min(0, (L - 12 - span) / 2)));
      let out = '';
      list.forEach((b, i) => {
        const bx = xs + span * (list.length > 1 ? i / (list.length - 1) : 0.5), by = yBelow + (i % 2 ? 30 : 19);
        out += ln(bx, by - 4.2, b.px, b.py, 0.15) + `<circle cx="${b.px.toFixed(2)}" cy="${b.py.toFixed(2)}" r="0.7" fill="#111"/><circle cx="${bx.toFixed(2)}" cy="${by.toFixed(2)}" r="4.2" fill="#fff" stroke="#111" stroke-width="0.25"/>` + T(bx, by + 1.25, String(b.k), 'text-anchor="middle" font-size="3.4" font-weight="700"');
      });
      return out;
    };
    if (isGA) {
      const [gx, gy] = side.proj(A.CG), X = x0 + gx, Y = ySide + gy;
      g += `<circle cx="${X.toFixed(2)}" cy="${Y.toFixed(2)}" r="2.6" fill="#fff" stroke="#111" stroke-width="0.25"/><path d="M${X},${Y - 2.6} A2.6,2.6 0 0 1 ${X + 2.6},${Y} L${X},${Y}Z M${X},${Y + 2.6} A2.6,2.6 0 0 1 ${X - 2.6},${Y} L${X},${Y}Z" fill="#111"/>` + T(X + 4, Y - 3, `CG FS ${nf(A.CG[0])} WL ${nf(A.CG[2])}`, 'font-size="3"');
      const cand = comps.filter(cc => !SHELLS.has(cc.id) && side.anchors.has(cc.id)).map(cc => ({ k: itemNo.get(cc.id), a: side.anchors.get(cc.id) }));
      g += balloons(cand, x0, ySide, ySide + Hh);
    } else {
      const sn = secMode ? top : side, yv = secMode ? yTop : ySide, idx = new Map(c.parts.map((p, i) => [p.id, i + 1]));
      const cand = c.parts.filter(p => idx.get(p.id) <= 58 && sn.anchors.has(p.id)).map(p => ({ k: idx.get(p.id), a: sn.anchors.get(p.id) }));
      g += balloons(cand, x0, yv, yv + Hh);
    }
    // item / parts list above the title block
    const rows = isGA ? ITEMS.map(cc => [itemNo.get(cc.id), cc.pn, cc.name, nf(app.rowOf.get(cc.id).kg, 1)]) : c.parts.map((p, i) => [i + 1, p.id, `${p.name} (${MAT[p.mat].name})`, nf(p._kg, p._kg < 1 ? 3 : 2)]);
    const maxRows = 58, shown = rows.slice(0, maxRows), rh = Math.min(7, (500 - 30) / (shown.length + 1)), tx = 651, tw = 180, tY = 516 - rh * (shown.length + 1) - (rows.length > maxRows ? rh : 0);
    let tb = `<rect x="${tx}" y="${tY.toFixed(2)}" width="${tw}" height="${(516 - tY).toFixed(2)}" fill="#fff" stroke-width="0.35"/>`;
    const cols = [0, 10, 36, 152, 180], fs = Math.min(2.6, rh * 0.42);
    const cell = (ri, r, bold) => r.map((v, k) => T(tx + cols[k] + (k === 3 ? cols[4] - cols[3] - 1.5 : 1.5), tY + rh * ri + rh * 0.68, String(v).length > (k === 2 ? 64 : 30) ? String(v).slice(0, k === 2 ? 62 : 28) + '…' : String(v), `font-size="${fs}"${k === 3 ? ' text-anchor="end"' : ''}${bold ? ' font-weight="700"' : ''}`)).join('');
    tb += cell(0, ['Item', isGA ? 'Part no.' : 'Part no.', isGA ? 'Assembly' : 'Part and material', 'Mass kg'], true);
    shown.forEach((r, i) => { tb += ln(tx, tY + rh * (i + 1), tx + tw, tY + rh * (i + 1), 0.12) + cell(i + 1, r); });
    if (rows.length > maxRows) tb += T(tx + 1.5, 516 - rh * 0.32, `… ${rows.length - maxRows} more parts: see the parts list`, `font-size="${fs}"`);
    for (const k of [1, 2, 3]) tb += ln(tx + cols[k], tY, tx + cols[k], tY + rh * (shown.length + 1), 0.12);
    // title block
    const no = isGA ? 'RTK-000-GA' : `${c.pn}-DWG`, title = isGA ? 'General arrangement' : c.name, mass = isGA ? `${nf(A.mass)} kg (in air)` : massTxt(app.rowOf.get(c.id).kg);
    const bx0 = 651, by0 = 520;
    let tbk = `<rect x="${bx0}" y="${by0}" width="180" height="64" fill="#fff" stroke-width="0.5"/>` + ln(bx0, by0 + 14, bx0 + 180, by0 + 14, 0.25) + ln(bx0, by0 + 26, bx0 + 180, by0 + 26, 0.25) + ln(bx0, by0 + 36, bx0 + 180, by0 + 36, 0.25) + ln(bx0, by0 + 46, bx0 + 180, by0 + 46, 0.25) + ln(bx0, by0 + 55, bx0 + 180, by0 + 55, 0.25);
    tbk += ln(bx0 + 80, by0 + 26, bx0 + 80, by0 + 55, 0.25) + ln(bx0 + 130, by0 + 26, bx0 + 130, by0 + 46, 0.25);
    const lab = (x, y, t) => T(x, y, t, 'font-size="2.2" fill="#555"'), val = (x, y, t, fsz = 3.6, w = 600) => T(x, y, t, `font-size="${fsz}" font-weight="${w}"`);
    tbk += val(bx0 + 3, by0 + 9.5, 'RATNAKAR 6,000 m hybrid AUV', 5, 800) + val(bx0 + 3, by0 + 22, title.length > 58 ? title.slice(0, 56) + '…' : title, 4.2, 700);
    tbk += lab(bx0 + 2, by0 + 29, 'DRAWING NO.') + val(bx0 + 2, by0 + 34, no) + lab(bx0 + 82, by0 + 29, 'REVISION') + val(bx0 + 82, by0 + 34, 'A') + lab(bx0 + 132, by0 + 29, 'SHEET') + val(bx0 + 132, by0 + 34, '1 of 1');
    tbk += lab(bx0 + 2, by0 + 39, 'SCALE') + val(bx0 + 2, by0 + 44, scale) + lab(bx0 + 82, by0 + 39, 'UNITS') + val(bx0 + 82, by0 + 44, 'mm') + lab(bx0 + 132, by0 + 39, 'PROJECTION');
    const px = bx0 + 152, py = by0 + 41.5;
    tbk += `<path d="M${px - 13},${py - 3} L${px - 3},${py - 1.5} L${px - 3},${py + 1.5} L${px - 13},${py + 3}Z" fill="none" stroke-width="0.25"/><circle cx="${px + 4}" cy="${py}" r="3" fill="none" stroke-width="0.25"/><circle cx="${px + 4}" cy="${py}" r="1.5" fill="none" stroke-width="0.25"/>` + T(px + 9, py + 1, 'third angle', 'font-size="2"');
    tbk += lab(bx0 + 2, by0 + 49, 'MASS') + val(bx0 + 2, by0 + 53.5, mass, 3.2) + lab(bx0 + 82, by0 + 49, 'DATE') + val(bx0 + 82, by0 + 53.5, '2026-12-06', 3.2);
    tbk += T(bx0 + 3, by0 + 60.5, 'Concept design study made from the RATNAKAR CAD model. Not for manufacture.', 'font-size="2.5"');
    // border, frame and zones
    let fr = '<rect x="0" y="0" width="841" height="594" fill="#fff" stroke="none"/><rect x="20" y="10" width="811" height="574" fill="none" stroke-width="0.7"/>';
    for (let i = 0; i < 8; i++) { const x = 20 + 811 * (i + 0.5) / 8; fr += T(x, 7.5, String(i + 1), 'text-anchor="middle" font-size="3"') + T(x, 590, String(i + 1), 'text-anchor="middle" font-size="3"'); if (i) fr += ln(20 + 811 * i / 8, 10, 20 + 811 * i / 8, 13, 0.35) + ln(20 + 811 * i / 8, 581, 20 + 811 * i / 8, 584, 0.35); }
    for (let i = 0; i < 6; i++) { const y = 10 + 574 * (i + 0.5) / 6, ch = 'ABCDEF'[i]; fr += T(14, y + 1, ch, 'text-anchor="middle" font-size="3"') + T(836, y + 1, ch, 'text-anchor="middle" font-size="3"'); if (i) fr += ln(20, 10 + 574 * i / 6, 23, 10 + 574 * i / 6, 0.35) + ln(828, 10 + 574 * i / 6, 831, 10 + 574 * i / 6, 0.35); }
    const svg = `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 841 594" width="841mm" height="594mm" font-family="Archivo,Arial,sans-serif" fill="#111" stroke="#111"><title>${esc(no)} ${esc(title)}</title>${fr}<g>${g}</g>${tb}${tbk}</svg>`
      .replace(/<text /g, '<text stroke="none" ');
    return { svg, no, title, scale };
  }

  /* ================= parts list ================= */
  function buildBom() {
    const el = $('#bomBody'); el.className = '';
    el.innerHTML = `<div class="ctl"><div class="seg" id="bomMode" role="group" aria-label="List"><button data-m="c" aria-pressed="true">Assemblies · ${ITEMS.length}</button><button data-m="p" aria-pressed="false">All parts · ${nf(app.NPARTS)}</button></div>
      <input type="search" id="bomQ" placeholder="Filter by name, number or material" aria-label="Filter the parts list">
      <button class="btn" id="bomCopy">Copy CSV</button><button class="btn" id="bomSave">Save CSV</button><span class="msg" id="bomMsg"></span></div>
      <div class="scroll"><table class="pl stack" id="bomT"></table></div>`;
    let mode = 'c';
    const partRows = []; let n = 0;
    for (const c of ITEMS) for (const p of c.parts) partRows.push({ n: ++n, p, c });
    const csvRows = () => mode === 'c'
      ? [['Item', 'Part number', 'Assembly', 'System', 'Parts', 'Mass kg', 'Displacement L', 'Weight in water kg'], ...ITEMS.map(c => { const r = app.rowOf.get(c.id); return [itemNo.get(c.id), c.pn, c.name, SYS.get(c.sys).name, c.parts.length, r.kg.toFixed(2), r.L.toFixed(2), r.wet.toFixed(2)]; })]
      : [['Item', 'Part number', 'Description', 'Assembly part number', 'Assembly', 'Material', 'Material standard', 'Qty', 'Mass kg', 'Volume L', 'Note'], ...partRows.map(({ n: k, p, c }) => [k, p.id, p.name, c.pn, c.name, MAT[p.mat].name, MAT[p.mat].std || '', p.qty || 1, (p._kg || 0).toFixed(3), (p._L || 0).toFixed(4), p.note || ''])];
    function render() {
      const q = $('#bomQ').value.trim().toLowerCase(), t = $('#bomT');
      if (mode === 'c') {
        const list = ITEMS.filter(c => !q || `${c.pn} ${c.name} ${SYS.get(c.sys).name}`.toLowerCase().includes(q));
        t.innerHTML = `<thead><tr><th>Item</th><th>Part no.</th><th>Assembly</th><th>System</th><th class="n">Parts</th><th class="n">Mass kg</th><th class="n">Displaces L</th><th class="n">In water kg</th></tr></thead><tbody>${list.map(c => { const r = app.rowOf.get(c.id); return `<tr class="${c.parts.length ? 'click' : ''}" data-c="${c.id}"><td>${itemNo.get(c.id)}</td><td>${esc(c.pn)}</td><td>${esc(c.name)}</td><td>${esc(SYS.get(c.sys).name)}</td><td class="n">${c.parts.length}</td><td class="n">${nf(r.kg, 2)}</td><td class="n">${nf(r.L, 2)}</td><td class="n">${sgn(r.wet, 2)}</td></tr>`; }).join('')}</tbody>`;
      } else {
        const list = partRows.filter(({ p, c }) => !q || `${p.id} ${p.name} ${c.name} ${MAT[p.mat].name}`.toLowerCase().includes(q));
        t.innerHTML = `<thead><tr><th>Item</th><th>Part no.</th><th>Description</th><th>Material</th><th class="n">Qty</th><th class="n">Mass kg</th><th>Note</th></tr></thead><tbody>${list.map(({ n: k, p, c }) => `<tr class="click" data-p="${p.id}"><td>${k}</td><td>${esc(p.id)}</td><td>${esc(p.name)}<div class="pn">${esc(c.name)}</div></td><td>${esc(MAT[p.mat].name)}</td><td class="n">${p.qty || 1}</td><td class="n">${nf(p._kg, 3)}</td><td>${esc(p.note || '')}</td></tr>`).join('')}</tbody>`;
      }
      $('#bomMsg').textContent = '';
    }
    $('#bomMode').addEventListener('click', e => { const b = e.target.closest('button'); if (!b) return; mode = b.dataset.m; $$('#bomMode button').forEach(x => x.setAttribute('aria-pressed', x === b ? 'true' : 'false')); render(); });
    $('#bomQ').addEventListener('input', render);
    $('#bomT').addEventListener('click', e => { const tr = e.target.closest('tr.click'); if (!tr) return; if (tr.dataset.c) goModel(app.compById.get(tr.dataset.c)); else { location.hash = '#model'; setTimeout(() => app.selectPart(app.partById.get(tr.dataset.p)), 30); } });
    $('#bomCopy').addEventListener('click', async () => { try { await navigator.clipboard.writeText(R.FMT.csv(csvRows())); $('#bomMsg').textContent = 'Copied: paste into a spreadsheet.'; } catch (e) { $('#bomMsg').textContent = 'The clipboard is not available here; use Save CSV.'; } });
    $('#bomSave').addEventListener('click', async () => { try { const f = mode === 'c' ? 'ratnakar-assemblies.csv' : 'ratnakar-parts-list.csv'; await app.saveFile(f, '﻿' + R.FMT.csv(csvRows()), 'text/csv'); $('#bomMsg').textContent = `Saved ${f}`; } catch (e) { $('#bomMsg').textContent = e.message; } });
    render();
  }

  /* ================= export ================= */
  function buildExport() {
    const el = $('#expBody'); el.className = '';
    const F = [
      ['step', 'STEP AP214 assembly', 'Exact surfaces (planes, cylinders, cones, spheres, tori) for every turned and extruded part, faceted solids for the free-form ones. One sub-assembly per component, named and coloured. For SolidWorks, CATIA, Creo, NX, Inventor, Fusion and SpaceClaim.'],
      ['stl', 'STL, binary', 'The whole surface as triangles in millimetres: for 3D-printing a scale model, mesh tools and quick viewers.'],
      ['obj', 'OBJ with MTL', 'Every part as its own named object with its material colour: for Blender, Rhino, 3ds Max and render tools.'],
      ['glb', 'glTF binary (GLB)', 'One node per part with physically based materials: for Blender, web viewers, PowerPoint 3D and AR.'],
      ['all', 'Everything', 'STEP, STL, OBJ + MTL, GLB and the parts list CSV in one zip.']
    ];
    el.innerHTML = `<div class="ctl"><label>What to export <select id="expScope"><option value="all">Whole vehicle, ${nf(app.NPARTS)} parts</option>${ITEMS.filter(c => c.parts.length).map(c => `<option value="${c.id}">${esc(c.pn)} ${esc(c.name)}</option>`).join('')}</select></label></div>
      <div class="xcards">${F.map(([k, t, d]) => `<div class="card"><h3>${t}</h3><p>${d}</p><button class="btn${k === 'step' ? ' pri' : ''}" data-f="${k}">Save ${{ step: 'STEP', stl: 'STL', obj: 'OBJ', glb: 'glTF', all: 'all formats' }[k]} (.zip)</button></div>`).join('')}</div>
      <p class="msg" id="expMsg"></p>
      <p class="hint">Coordinates are the vehicle's own: x aft from the nose tip (FS), y to starboard (BL), z up from the skid bottom (WL), in millimetres. The whole-vehicle STEP is about 48 MB before zipping and about 10 MB zipped; it takes a few seconds to write.</p>`;
    const msg = t => { $('#expMsg').textContent = t; };
    const deflate = async u8 => new Uint8Array(await new Response(new Blob([u8]).stream().pipeThrough(new CompressionStream('deflate-raw'))).arrayBuffer());
    el.addEventListener('click', async e => {
      const b = e.target.closest('button[data-f]'); if (!b) return;
      const f = b.dataset.f, scope = $('#expScope').value, cs = scope === 'all' ? comps : [app.compById.get(scope)], base = scope === 'all' ? 'ratnakar' : `ratnakar-${cs[0].pn.toLowerCase()}`;
      $$('button[data-f]', el).forEach(x => { x.disabled = true; });
      try {
        const files = [], tick = () => new Promise(r => setTimeout(r, 20));
        if (f === 'step' || f === 'all') {
          msg('Writing STEP…'); await tick();
          const parts = []; for (const c of cs) for (const pt of c.parts) parts.push({ comp: c.id, compName: c.name, name: `${pt.id} ${pt.name}`, shape: pt.shape, m: pt.m, color: MAT[pt.mat].rgb });
          const st = R.STEP.toStep(cs, parts, { mode: 'assembly', file: `${base}.step` });
          files.push({ name: `${base}.step`, data: st.text });
        }
        const ms = (f !== 'step') ? (msg('Collecting the meshes…'), await tick(), R.FMT.meshes(cs, () => true, 1)) : null;
        if (f === 'stl' || f === 'all') files.push({ name: `${base}.stl`, data: R.FMT.stl(ms, 'RATNAKAR 6000 m AUV, mm') });
        if (f === 'obj' || f === 'all') { const o = R.FMT.obj(ms, MAT, base); files.push({ name: `${base}.obj`, data: o.obj }, { name: `${base}.mtl`, data: o.mtl }); }
        if (f === 'glb' || f === 'all') files.push({ name: `${base}.glb`, data: R.FMT.glb(ms, MAT, 'RATNAKAR') });
        if (f === 'all') {
          const rows = [['Item', 'Part number', 'Description', 'Assembly', 'Material', 'Qty', 'Mass kg']]; let k = 0;
          for (const c of cs) for (const p of c.parts) rows.push([++k, p.id, p.name, c.name, MAT[p.mat].name, p.qty || 1, (p._kg || 0).toFixed(3)]);
          files.push({ name: `${base}-parts-list.csv`, data: '﻿' + R.FMT.csv(rows) });
        }
        msg('Zipping…'); await tick();
        const z = await R.FMT.zip(files, typeof CompressionStream === 'function' ? deflate : null);
        const name = `${base}-${f}.zip`;
        msg(`Saving ${name} (${nf(z.length / 1048576, 1)} MB)…`);
        await app.saveFile(name, z, 'application/zip');
        msg(`Saved ${name}, ${nf(z.length / 1048576, 1)} MB.`);
      } catch (err) { console.error(err); msg(`Export failed: ${err.message}`); }
      $$('button[data-f]', el).forEach(x => { x.disabled = false; });
    });
  }

  return { show };
}
