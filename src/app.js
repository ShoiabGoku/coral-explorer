/* RATNAKAR page logic. Every figure, chart and table is computed here from the physics engine
   (window.RTK) and the mission simulator (window.RTKSIM); the words live in content.js (window.RTKC). */
{
  'use strict';
  const R = window.RTK, S = window.RTKSIM, C = window.RTKC;
  const $ = id => document.getElementById(id);

  /* ---------- formatting ---------- */
  function fmt(v, d = 0) {
    if (v == null || !isFinite(v)) return '–';
    if (d < 0) { const p = 10 ** -d; v = Math.round(v / p) * p; d = 0; }
    if (Math.abs(v) < 0.5 * 10 ** -d) v = 0;
    return v.toLocaleString('en-US', { minimumFractionDigits: d, maximumFractionDigits: d });
  }
  const sig = (v, n = 2) => (v ? fmt(v, Math.max(0, n - 1 - Math.floor(Math.log10(Math.abs(v))))) : '0');
  const dec = v => { const a = Math.abs(v); for (let d = 0; d < 5; d++) { const s = a * 10 ** d; if (Math.abs(s - Math.round(s)) < 1e-6 * Math.max(1, s)) return d; } return 3; };
  const lenStr = m => (m < 1e-3 ? `${sig(m * 1e6, 2)} µm` : m < 0.01 ? `${fmt(m * 1000, 1)} mm` : m < 1 ? `${sig(m * 100, 2)} cm` : m < 1000 ? `${sig(m, 2)} m` : `${sig(m / 1000, 3)} km`);
  const hm = t => `${Math.floor(t / 3600)}:${String(Math.floor((t % 3600) / 60)).padStart(2, '0')}`;
  const hmLong = t => `${Math.floor(t / 3600)} h ${String(Math.floor((t % 3600) / 60)).padStart(2, '0')} min`;
  const P = v => (Math.round(v * 10) / 10).toString();
  const val = x => (typeof x === 'function' ? x(D) : x);

  /* ---------- the baseline design, computed once ---------- */
  const DS = R.DESIGN, B = R.budget(DS.rating, DS.kWh), pMPa = R.pressureMPa(DS.rating);
  const ME = R.missionEnergy(), hot1 = R.hotelW('tier1'), vBest = R.bestRangeSpeed(hot1);
  const dNet = R.steelWet(DS.descentKg) - B.reserve, aNet = R.steelWet(DS.ascentKg) - DS.samplesWetKg + B.reserve;
  const sph = B.housings.sphere, TI = R.MATS.ti, T6 = R.tempC(DS.rating), S6 = R.salinity(DS.rating);
  const depthAt = MPa => { const p = MPa * 100, s = Math.sin(12 * Math.PI / 180); return (1 - (5.92 + 5.25 * s * s) * 1e-3) * p - 2.21e-6 * p * p; };
  const D = {
    f: fmt, b: B, sph, sci: B.housings.sci, ms: B.housings.ms, pMPa, kWh: DS.kWh, battKg: B.batteryKg,
    foamM3: B.foamM3, foamRho: B.foamRho, foamLift: B.foamM3 * (B.rhoW - B.foamRho), massKg: B.massKg, dispM3: B.dispL / 1000,
    vBest, rangeBest: R.rangeKm(vBest, DS.kWh * 1000, hot1), vMax: Math.cbrt(2000 * R.HYD.eta / (0.5 * R.HYD.rho * R.HYD.CdA)),
    dNet, aNet, vd: R.terminalVel(dNet), va: R.terminalVel(aNet), descentKg: DS.descentKg, ascentKg: DS.ascentKg,
    vbsL: DS.vbsL, vbsKg: DS.vbsL / 1000 * B.rhoW, vbs50: R.vbsEnergyWh(50, DS.vbsL), vbs2000: R.vbsEnergyWh(2000, DS.vbsL),
    win: R.windowThickness(pMPa * 1e6, 0.015) * 1000, mission: ME,
    drift6: R.buoyancyDrift(B, [DS.rating])[0].real,
    sphForceT: pMPa * 1e6 * 4 * Math.PI * sph.ro ** 2 / R.g / 1000,
    sphShrinkMm: 2 * pMPa * 1e6 * (sph.ri + sph.t / 2) ** 2 * (1 - TI.nu) / (2 * TI.E * sph.t) * 1000,
    link3: R.acousticLink({ r: 3000 }), jetDown: R.jetWash(5, 0.2, 3).bed, jetUp: R.jetWash(5, 0.2, 3, true).bed,
    gam30: 100 * (1 - Math.exp(-300 / R.xrayReachMm(1461))),
    samples: DS.samples, nSamples: Object.values(DS.samples).reduce((a, b) => a + b, 0),
    sq6: 100 * (R.rhoTSP(S6, T6, R.pressureDbar(DS.rating) / 10) / R.rho0(S6, T6) - 1),
    instr: C.SENSES.reduce((s, x) => s + x.items.length, 0),
    kgPerCm2: pMPa * 1e6 * 1e-4 / R.g,
    proofZ: depthAt(pMPa * DS.proof), collZ: depthAt(pMPa * DS.sf),
    add11: (R.budget(11000, DS.kWh).massKg - B.massKg) / 1000
  };

  /* ---------- state: all declared before any observer can call into it ---------- */
  const charts = new Map();
  let ro = null, view = null, lblW = 0, selPart = 'sphere', mxSel = 0, BB = null;
  const partGroups = {};
  const SIM = { d: null, i: 0, t: 0, play: false, speed: 480, last: 0, raf: 0, libsT: 0, Q: 150, u: -0.04, timer: 0, logNow: -1 };
  const HULL = { z: 6000, mat: 'ti', dia: 406, sf: 1.5 };
  const BUOY = { rating: 6000, kWh: DS.kWh };
  const POW = { v: 1, h: 303, c: 0.34, e: 0.45 };
  const plan = R.MISSION.map(p => ({ ...p }));
  const WAVE = { water: 'clear' };
  const LINK = { f: 12, b: 4, s: 185, r: 3000, w: 5, sh: 0.5 };
  const JET = { t: 5, d: 0.2, h: 3, up: false };
  const SPEC = { tech: 'libs', s: 0 };
  const ORDER = C.PART_ORDER.map(k => C.PARTS.find(p => p.k === k));
  const MODE_SHORT = ['Reef transect', 'Tier 1 sniffing', 'Plume tracking', 'Tier 2 mapping', 'Tier 3 close survey', 'Hover and sample', 'Ascent'];
  const MATCOL = { ti: '#e9f2f9', al: '#8fd0ff', st: '#c9a2ff', ce: '#ffd27a' };
  const MATSHORT = { ti: 'Titanium', al: 'Aluminium', st: 'Steel', ce: 'Ceramic' };

  /* ---------- small helpers ---------- */
  const NS = 'http://www.w3.org/2000/svg';
  const mk = (tag, attrs, parent) => { const e = document.createElementNS(NS, tag); for (const k in attrs) e.setAttribute(k, attrs[k]); if (parent) parent.appendChild(e); return e; };
  const setK = (k, html) => document.querySelectorAll(`[data-k="${k}"]`).forEach(e => { e.innerHTML = html; });
  const kv = rows => rows.map(([l, v, cls]) => `<div><span>${l}</span><b${cls ? ` class="${cls}"` : ''}>${v}</b></div>`).join('');
  // a <p>, not a span inside a div: the .kv span and .kv div rules would restyle it
  const verdict = (cls, text) => `<p class="verdict ${cls}" style="grid-column:1/-1;justify-self:start;margin:0">${text}</p>`;
  const pressed = (el, on) => el.setAttribute('aria-pressed', String(!!on));
  function stackLabels(t) {
    const hs = [...t.querySelectorAll('thead th')].map(th => th.textContent);
    t.querySelectorAll('tbody tr').forEach(tr => [...tr.children].forEach((td, j) => { td.dataset.l = hs[j] || ''; }));
  }
  function chartOn(el, fn) { charts.set(el, fn); if (ro) ro.observe(el); }
  function onWidth(el, fn) { let w = -1; chartOn(el, () => { const cw = el.clientWidth; if (cw && cw !== w) { w = cw; fn(); } }); }

  /* ---------- a small SVG chart drawer ---------- */
  const scale = (ax, a, b) => {
    if (ax.log) { const l0 = Math.log10(ax.lo), l1 = Math.log10(ax.hi); return v => a + (Math.log10(v) - l0) / (l1 - l0) * (b - a); }
    return v => a + (v - ax.lo) / (ax.hi - ax.lo) * (b - a);
  };
  function nice(lo, hi, n) {
    const raw = (hi - lo) / n, mag = 10 ** Math.floor(Math.log10(raw)), r = raw / mag;
    const st = (r < 1.5 ? 1 : r < 3 ? 2 : r < 7 ? 5 : 10) * mag, out = [];
    for (let v = Math.ceil(lo / st - 1e-9) * st; v <= hi + st * 1e-9; v += st) out.push(Math.round(v / st) * st);
    return out;
  }
  const niceMax = v => { if (!(v > 0)) return 1; const mag = 10 ** Math.floor(Math.log10(v)), r = v / mag; return ([1, 1.2, 1.5, 2, 2.5, 3, 4, 5, 6, 8, 10].find(q => r <= q + 1e-9)) * mag; };
  const decades = (lo, hi) => { const out = []; for (let e = Math.ceil(Math.log10(lo) - 1e-9); e <= Math.log10(hi) + 1e-9; e++) out.push(10 ** e); return out; };
  const plain = t => String(t).replace(/<[^>]+>/g, '');

  function plot(el, c) {
    const W = el.clientWidth, H = el.clientHeight;
    if (W < 80 || H < 80) return;
    const nar = W < 440;
    const leg = [];
    let lx = c.y.label ? 14 + plain(c.y.label).length * 7 : 0, ly = 13;
    for (const [t, col] of c.legend || []) {
      const w = 24 + t.length * 6.6;
      if (lx + w > W - 4 && lx > 0) { lx = 0; ly += 18; }
      leg.push([lx, ly, t, col]); lx += w;
    }
    const m = { l: c.ml ?? (nar ? 44 : 52), r: c.mr ?? 12, t: Math.max(c.mt ?? 30, ly + 16), b: c.mb ?? 40 };
    const x0 = m.l, x1 = W - m.r, y0 = m.t, y1 = H - m.b;
    const X = scale(c.x, x0, x1), Y = c.y.down ? scale(c.y, y0, y1) : scale(c.y, y1, y0);
    const xt = c.x.ticks || (c.x.log ? decades(c.x.lo, c.x.hi) : nice(c.x.lo, c.x.hi, nar ? 4 : 6));
    const yt = c.y.ticks || (c.y.log ? decades(c.y.lo, c.y.hi) : nice(c.y.lo, c.y.hi, nar ? 4 : 5));
    const xf = c.x.fmt || (v => fmt(v, dec(v))), yf = c.y.fmt || (v => fmt(v, dec(v)));
    const cid = 'clip-' + el.id;
    let s = `<svg viewBox="0 0 ${W} ${H}" role="img" aria-label="${c.aria || ''}"><defs><clipPath id="${cid}"><rect x="${x0}" y="${y0 - 3}" width="${x1 - x0}" height="${y1 - y0 + 6}"/></clipPath></defs>`;
    for (const b of c.bands || []) {
      const ya = Y(Math.max(b.y0, c.y.lo)), yb = Y(Math.min(b.y1, c.y.hi)), top = Math.min(ya, yb);
      s += `<rect x="${x0}" y="${P(top)}" width="${x1 - x0}" height="${P(Math.abs(yb - ya))}" fill="${b.fill}"/>`;
      if (b.label) s += `<text x="${x0 + 8}" y="${P(b.bottom ? top + Math.abs(yb - ya) - 7 : top + 16)}" class="lab">${b.label}</text>`;
    }
    if (!c.noY) for (const v of yt) { const y = Y(v); s += `<line class="grid" x1="${x0}" x2="${x1}" y1="${P(y)}" y2="${P(y)}"/><text x="${x0 - 6}" y="${P(y + 4)}" text-anchor="end">${yf(v)}</text>`; }
    for (const v of xt) {
      const x = X(v), t = xf(v), hw = plain(t).length * 3.6, anchor = x + hw > W - 1 ? 'end' : x - hw < 1 ? 'start' : 'middle';
      s += `<line class="grid" x1="${P(x)}" x2="${P(x)}" y1="${y0}" y2="${y1}"/><text x="${P(anchor === 'end' ? Math.min(x, W - 1) : anchor === 'start' ? Math.max(x, 1) : x)}" y="${y1 + 17}" text-anchor="${anchor}">${t}</text>`;
    }
    s += `<line class="ax" x1="${x0}" x2="${x1}" y1="${y1}" y2="${y1}"/>` + (c.noY ? '' : `<line class="ax" x1="${x0}" x2="${x0}" y1="${y0}" y2="${y1}"/>`);
    if (c.y.label) s += `<text x="2" y="13" class="k">${c.y.label}</text>`;
    if (c.x.label) s += `<text x="${x1}" y="${H - 4}" text-anchor="end" class="k">${c.x.label}</text>`;
    for (const [x, y, t, col] of leg) s += `<rect x="${P(x)}" y="${y - 10}" width="11" height="11" rx="2" fill="${col}"/><text x="${P(x + 15)}" y="${y}">${t}</text>`;
    s += `<g clip-path="url(#${cid})">`;
    for (const l of c.lines || []) {
      const dash = l.dash ? ` stroke-dasharray="${l.dash}"` : '';
      if (l.y != null) { const y = Y(l.y); s += `<line x1="${x0}" x2="${x1}" y1="${P(y)}" y2="${P(y)}" stroke="${l.color}" stroke-width="${l.w || 1.5}"${dash}/>`; }
      else { const x = X(l.x); s += `<line x1="${P(x)}" x2="${P(x)}" y1="${y0}" y2="${y1}" stroke="${l.color}" stroke-width="${l.w || 1.5}"${dash}/>`; }
    }
    for (const se of c.series || []) {
      let d = '', pen = false, first = null, last = null;
      for (const [x, y] of se.pts) {
        if (!isFinite(x) || !isFinite(y) || (c.y.log && y <= 0) || (c.x.log && x <= 0)) { pen = false; continue; }
        const px = P(X(x)), py = P(Math.max(-9999, Math.min(9999, Y(y))));
        d += (pen ? 'L' : 'M') + px + ',' + py; pen = true; if (!first) first = px; last = px;
      }
      if (!d) continue;
      if (se.fill) s += `<path d="${d}L${last},${y1}L${first},${y1}Z" fill="${se.fill}" stroke="none"/>`;
      s += `<path d="${d}" fill="none" stroke="${se.color}" stroke-width="${se.w || 2}" stroke-linejoin="round"${se.dash ? ` stroke-dasharray="${se.dash}"` : ''}${se.op ? ` opacity="${se.op}"` : ''}/>`;
    }
    s += '</g>';
    for (const l of c.lines || []) if (l.label) s += `<text x="${x1 - 6}" y="${P(Y(l.y) - 6)}" text-anchor="end" class="lab">${l.label}</text>`;
    for (const k of c.marks || []) {
      const x = X(k.x), y = Y(k.y);
      if (!isFinite(x) || !isFinite(y)) continue;
      s += `<circle cx="${P(x)}" cy="${P(y)}" r="${k.r || 5}" fill="${k.fill || k.color}" stroke="${k.color}" stroke-width="2"/>`;
      if (k.label) {
        let dx = k.dx ?? 9, anchor = k.anchor || 'start';
        const w = plain(k.label).length * 7;
        if (anchor === 'start' && x + dx + w > W - 2) { anchor = 'end'; dx = -Math.abs(dx); }
        if (anchor === 'end' && x + dx - w < 2) { anchor = 'start'; dx = Math.abs(dx); }
        s += `<text x="${P(x + dx)}" y="${P(Math.max(14, Math.min(y1 - 4, y + (k.dy ?? -9))))}" text-anchor="${anchor}" class="lab k">${k.label}</text>`;
      }
    }
    for (const t of c.labels || []) s += `<text x="${P(X(t.x) + (t.dx || 0))}" y="${P(Y(t.y) + (t.dy || 0))}" text-anchor="${t.anchor || 'start'}" class="lab${t.k ? ' k' : ''}"${t.color ? ` style="fill:${t.color}"` : ''}>${t.text}</text>`;
    if (c.post) s += c.post(X, Y, { x0, x1, y0, y1, W, H });
    el.innerHTML = s + '</svg>';
  }

  /* ---------- hero: figures and the cutaway ---------- */
  function hero() {
    const figs = [
      ['Rated depth', `${fmt(DS.rating)} m`, 'reaches 98% of the seafloor'],
      ['Pressure there', `${fmt(pMPa, 1)} MPa`, `${fmt(D.kgPerCm2)} kg on every square centimetre`],
      ['Mass in air', `${fmt(B.massKg / 1000, 2)} t`, `concept budget; ${fmt((C.CAD.launchKg - C.CAD.descentKg) / 1000, 2)} t in the CAD model`],
      ['Battery', `${DS.kWh} kWh`, `a ${fmt(ME.h)} h vent-field dive uses ${fmt(100 * ME.kWh / DS.kWh)}%`],
      ['Range', `${fmt(D.rangeBest)} km`, `at ${fmt(vBest, 2)} m/s, its best-range speed`],
      ['Instruments', `${D.instr}`, `in six senses, with ${D.nSamples} sample slots`]
    ];
    $('figs').innerHTML = figs.map(([t, v, s]) => `<div><dt>${t}</dt><dd>${v}<small>${s}</small></dd></div>`).join('');
  }

  function partsInit() {
    document.querySelectorAll('#cutsvg [data-p]').forEach(g => {
      g.classList.add('pt');
      (partGroups[g.dataset.p] ||= []).push(g);
      g.addEventListener('click', () => selectPart(g.dataset.p));
    });
    $('chips').innerHTML = ORDER.map((p, i) => `<button type="button" class="chip" data-part="${p.k}" aria-pressed="false"><b>${i + 1}</b>${p.name}</button>`).join('');
    $('chips').addEventListener('click', e => { const b = e.target.closest('.chip'); if (b) selectPart(b.dataset.part); });
    $('armBtn').addEventListener('click', () => {
      const on = $('cut').classList.toggle('dep');
      pressed($('armBtn'), on);
      $('armBtn').textContent = on ? 'Stow the arm' : 'Deploy the arm';
      layoutLabels(true);
      if (on) selectPart('arm');
    });
    selectPart(selPart);
  }
  function selectPart(k) {
    selPart = k;
    const p = C.PARTS.find(q => q.k === k);
    if (!p) return;
    $('pd').innerHTML = `<h3>${p.title || p.name}</h3><p class="spec">${val(p.spec)}</p><p>${val(p.text)}</p>`;
    for (const [kk, gs] of Object.entries(partGroups)) gs.forEach(g => g.classList.toggle('on', kk === k));
    document.querySelectorAll('#chips .chip').forEach(b => pressed(b, b.dataset.part === k));
    document.querySelectorAll('#lbls g[data-l]').forEach(g => g.classList.toggle('on', g.dataset.l === k));
  }
  function relax(items, lo, hi, gap) {
    items.sort((a, b) => a.x - b.x);
    for (let it = 0; it < 300; it++) {
      let moved = false;
      for (let i = 1; i < items.length; i++) {
        const a = items[i - 1], b = items[i], need = (a.w + b.w) / 2 + gap - (b.x - a.x);
        if (need > 0.05) { a.x -= need / 2; b.x += need / 2; moved = true; }
      }
      for (const t of items) t.x = Math.min(hi - t.w / 2, Math.max(lo + t.w / 2, t.x));
      if (!moved) break;
    }
  }
  // Labels: names with leader lines on wide screens, numbered markers on narrow ones
  function layoutLabels(force) {
    const svg = $('cutsvg'), g = $('lbls'), w = svg.getBoundingClientRect().width;
    if (!w || (!force && Math.abs(w - lblW) < 1)) return;
    lblW = w;
    const sc = w / 1040, names = w >= 860, dep = $('cut').classList.contains('dep');
    const anchorOf = p => (p.k === 'arm' && dep ? p.dep : p.a);
    g.textContent = '';
    const lines = mk('g', {}, g), texts = mk('g', {}, g);
    let top, bot;
    if (names) {
      const fs = Math.min(16.5, Math.max(11, 13.5 / sc)), gap = 1.7 * fs;
      const base = { t: [24 + gap, 24], b: [366 + fs, 366 + fs + gap] };
      const items = C.PARTS.map(p => {
        const lab = mk('g', { 'data-l': p.k }, texts);
        const t = mk('text', { x: 0, y: P(base[p.side][p.row]), 'font-size': P(fs), 'text-anchor': 'middle' }, lab);
        t.textContent = p.name;
        let tw = 0;
        try { tw = t.getComputedTextLength(); } catch (e) { tw = 0; }
        return { p, lab, t, w: tw || p.name.length * fs * 0.48, x: p.lx ?? anchorOf(p)[0] };
      });
      for (const side of ['t', 'b']) for (const row of [0, 1]) relax(items.filter(it => it.p.side === side && it.p.row === row), 4, 1036, fs * 0.8);
      for (const it of items) {
        const [ax, ay] = anchorOf(it.p), y = base[it.p.side][it.p.row];
        it.t.setAttribute('x', P(it.x));
        const ly = it.p.side === 't' ? y + fs * 0.34 : y - fs * 0.84;
        mk('line', { x1: P(it.x), y1: P(ly), x2: ax, y2: ay, class: 'ln', 'vector-effect': 'non-scaling-stroke' }, lines);
        mk('circle', { cx: ax, cy: ay, r: P(3 / sc), class: 'dot' }, lines);
        mk('rect', { x: P(it.x - it.w / 2 - 4), y: P(y - fs), width: P(it.w + 8), height: P(fs * 1.35), fill: 'transparent' }, it.lab);
        it.lab.addEventListener('click', () => selectPart(it.p.k));
      }
      top = 24 - fs - 2; bot = base.b[1] + fs * 0.35 + 4;
    } else {
      const r = 10 / sc, fs = 11.5 / sc, cy = { t: 74 - 5 / sc - r, b: 354 + 5 / sc + r };
      const items = C.PARTS.map(p => ({ p, x: anchorOf(p)[0], w: 2 * r }));
      for (const side of ['t', 'b']) relax(items.filter(it => it.p.side === side), 2, 1038, 4 / sc);
      for (const it of items) {
        const [ax, ay] = anchorOf(it.p), y = cy[it.p.side], n = C.PART_ORDER.indexOf(it.p.k) + 1;
        mk('line', { x1: P(it.x), y1: P(it.p.side === 't' ? y + r : y - r), x2: ax, y2: ay, class: 'ln', 'vector-effect': 'non-scaling-stroke' }, lines);
        mk('circle', { cx: ax, cy: ay, r: P(2.5 / sc), class: 'dot' }, lines);
        const lab = mk('g', { 'data-l': it.p.k }, texts);
        mk('circle', { cx: P(it.x), cy: P(y), r: P(r), class: 'nb' }, lab);
        const t = mk('text', { x: P(it.x), y: P(y + fs * 0.36), 'font-size': P(fs), 'text-anchor': 'middle', class: 'nb' }, lab);
        t.textContent = String(n);
        lab.addEventListener('click', () => selectPart(it.p.k));
      }
      top = cy.t - r - 3; bot = cy.b + r + 3;
    }
    svg.setAttribute('viewBox', `0 ${P(top)} 1040 ${P(bot - top)}`);
    document.querySelectorAll('#lbls g[data-l]').forEach(x => x.classList.toggle('on', x.dataset.l === selPart));
  }

  /* ---------- diving: five steps ---------- */
  function stepArt(kind) {
    const UP = '#5fd6c8', DN = '#ff8a7c', IN = 'rgba(233,242,249,.85)', JETC = '#8fd0ff';
    const body = (y, op = 1) => `<g transform="translate(0,${y})" opacity="${op}"><path d="M78,0 H122 A11,11 0 0 1 122,22 H78 A11,11 0 0 1 78,0 Z" fill="#f2e3c2" stroke="#0b2233" stroke-width="1.5"/><rect x="80" y="13" width="40" height="3.5" rx="1.7" fill="#ff5d4d"/></g>`;
    const arr = (x, ya, yb, col, lab, dash) => {
      const d = yb > ya ? 1 : -1;
      return `<path d="M${x},${ya} V${yb - 8 * d}" stroke="${col}" stroke-width="${dash ? 2.2 : 3.4}" stroke-linecap="round" fill="none"${dash ? ' stroke-dasharray="4 4"' : ''}/><path d="M${x - 6},${yb - 10 * d} L${x + 6},${yb - 10 * d} L${x},${yb} Z" fill="${col}"/>` +
        (lab ? `<text x="${x}" y="${d < 0 ? yb - 6 : yb + 16}" font-size="14" font-weight="600" fill="${col}" text-anchor="middle">${lab}</text>` : '');
    };
    // labels are 14 units tall in a 200-unit box: the art is drawn at least 197 px wide, so they render at 14 px or more
    const txt = (x, y, t, anchor = 'middle', col = IN) => `<text x="${x}" y="${y}" font-size="14" font-weight="600" fill="${col}" text-anchor="${anchor}">${t}</text>`;
    const weight = (y, op = 1) => `<rect x="91" y="${y}" width="18" height="11" rx="2" fill="#5b6168" stroke="${IN}" opacity="${op}"/>`;
    let s = '';
    if (kind === 'sink') s = body(40) + `<path d="M100,62 V72" stroke="${IN}" stroke-width="1.2"/>` + weight(72) + arr(34, 76, 34, UP, 'B + drag') + arr(166, 46, 94, DN, 'W') + txt(196, 22, `${fmt(D.vd, 2)} m/s ↓`, 'end');
    else if (kind === 'hover') s = body(46) + `<ellipse cx="139" cy="57" rx="4" ry="7" fill="#e0c88f" stroke="#0b2233"/>` + arr(34, 78, 34, UP, 'B') + arr(166, 50, 92, DN, 'W') + txt(100, 104, 'B = W');
    else if (kind === 'stable') s = `<defs><linearGradient id="stG" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="#8fd0ff" stop-opacity=".18"/><stop offset="1" stop-color="#020912" stop-opacity=".7"/></linearGradient></defs><rect width="200" height="120" rx="10" fill="url(#stG)"/>` +
      body(76, 0.3) + body(30) + arr(168, 100, 50, UP, 'back up') + txt(10, 21, 'lighter water', 'start') + txt(10, 114, 'denser water', 'start');
    else if (kind === 'reef') {
      const corals = [[24, '#ff6f59'], [44, '#ff9f80'], [62, '#f7b9a8'], [84, '#ff6f59'], [106, '#ffd0b8'], [126, '#ff9f80'], [146, '#ff6f59'], [166, '#f7b9a8'], [184, '#ff9f80']];
      s = corals.map(([x, c], j) => `<ellipse cx="${x}" cy="${112 - (j % 2) * 2}" rx="${9 + (j % 3) * 2}" ry="${7 + (j % 2) * 3}" fill="${c}"/>`).join('') +
        body(50) + arr(86, 48, 10, JETC, '', true) + arr(114, 48, 10, JETC, '', true) + txt(128, 26, 'jets up', 'start', JETC) +
        `<path d="M172,74 V98 M167,74 H177 M167,98 H177" stroke="${IN}" stroke-width="1.2"/>` + txt(164, 91, '3 m', 'end');
    } else if (kind === 'home') s = body(36) + arr(34, 74, 30, UP, 'lift') + `<path d="M100,60 V86" stroke="${IN}" stroke-width="1.2" stroke-dasharray="2 3"/>` + weight(88) + txt(196, 22, `${fmt(D.va, 2)} m/s ↑`, 'end');
    return `<svg viewBox="0 0 200 120" aria-hidden="true"><rect width="200" height="120" rx="10" fill="rgba(255,255,255,.04)"/>${s}</svg>`;
  }
  function dive() {
    setK('disp', `${fmt(D.dispM3, 2)} m³`);
    setK('dispKg', `${fmt(B.dispL / 1000 * B.rhoW, -1)} kg`);
    setK('drift6', `+${fmt(D.drift6)} kg`);
    setK('sq6', `${fmt(D.sq6, 1)}%`);
    setK('add11', `${fmt(D.add11, 1)} tonnes`);
    const steps = [
      { k: 'sink', t: 'Heavy, it sinks for free', p: `A ${DS.descentKg} kg steel weight makes it ${fmt(dNet)} kg heavy in water. It falls until drag balances that weight, using no battery at all.`,
        eq: `v = √(2W<sub>net</sub>g / ρC<sub>D</sub>A) = ${fmt(D.vd, 2)} m/s: 2,000 m in ${fmt(2000 / D.vd / 60)} min` },
      { k: 'hover', t: 'Weightless, it hovers to work', p: 'Near the bottom it drops that weight and trims with the buoyancy engine until buoyancy equals weight. The thrusters then fight only drag, never gravity.',
        eq: `ρgV = mg. A ${DS.vbsL} L stroke of oil gives ${fmt(D.vbsKg)} kg of trim range, at ${fmt(D.vbs2000)} Wh a full stroke at 2,000 m` },
      { k: 'stable', t: 'Stiffer than water, it steadies itself', p: `Seawater is squeezed ${fmt(D.sq6, 1)}% denser by 6,000 m, while titanium barely shrinks. So the robot gains lift as it sinks, and if it overshoots it is pushed back up.`,
        eq: `Lift gained at 6,000 m: +${fmt(D.drift6)} kg, inside the ${fmt(D.vbsKg)} kg trim range` },
      { k: 'reef', t: 'Light over coral, its jets point up', p: `Over reefs it trims 1.5 kg light and thrusts down to hold depth, so its jets blow up and away. Pointed down, a 5 N jet from 3 m would reach the coral at ${fmt(D.jetDown, 2)} m/s and lift silt.`,
        eq: `Water speed at the coral: ${fmt(D.jetDown, 2)} m/s with jets down, ${sig(D.jetUp * 1000, 2)} mm/s with jets up` },
      { k: 'home', t: 'Lighter still, it floats home', p: `It drops the ${DS.ascentKg} kg ascent weight: ${fmt(R.steelWet(DS.ascentKg))} kg of lift, less ${DS.samplesWetKg} kg of samples, plus the ${B.reserve} kg reserve. No thrust is needed.`,
        eq: `Net lift ${fmt(aNet)} kg gives ${fmt(D.va, 2)} m/s: 2,000 m in ${fmt(2000 / D.va / 60)} min` }
    ];
    $('steps').innerHTML = steps.map(s => `<div class="step">${stepArt(s.k)}<h3>${s.t}</h3><p>${s.p}</p><p class="eq">${s.eq}</p></div>`).join('');
  }

  /* ---------- the mission simulator ---------- */
  const curText = u => (Math.abs(u) < 0.005 ? 'slack water' : `${fmt(Math.abs(u) * 100)} cm/s ${u < 0 ? 'toward reef' : 'away from reef'}`);
  function simInit() {
    view = new S.View($('simC'), $('trC'));
    $('simLegend').innerHTML = S.MODES.map((m, k) => `<span><i style="background:${S.MODECOL[k]}"></i>${MODE_SHORT[k]}</span>`).join('');
    $('simStat').innerHTML = [['time', 'Mission time'], ['depth', 'Depth'], ['press', 'Pressure'], ['pos', 'Along the section'], ['batt', 'Battery left'], ['link', 'Link to the boat']]
      .map(([k, l]) => `<div><span>${l}</span><b data-s="${k}">–</b>${k === 'batt' ? '<div class="meter"><i data-s="meter"></i></div>' : `<span data-s="${k}2"></span>`}</div>`).join('');
    $('simPlay').addEventListener('click', () => setPlay(!SIM.play));
    $('simSpeed').addEventListener('change', e => { SIM.speed = +e.target.value; });
    $('simReset').addEventListener('click', () => { simShow(0); setPlay(true); });
    $('simQ').addEventListener('input', e => { SIM.Q = +e.target.value; $('simQo').textContent = `${SIM.Q} MW`; simQueue(); });
    $('simU').addEventListener('input', e => { SIM.u = +e.target.value; $('simUo').textContent = curText(SIM.u); simQueue(); });
    $('scrub').addEventListener('input', e => { setPlay(false); simShow(SIM.d.t[+e.target.value]); });
    $('simLog').addEventListener('click', e => { const li = e.target.closest('li'); if (li) { setPlay(false); simShow(+li.dataset.t); } });
    $('simLog').addEventListener('keydown', e => { if ((e.key === 'Enter' || e.key === ' ') && e.target.matches('li')) { e.preventDefault(); setPlay(false); simShow(+e.target.dataset.t); } });
    $('simQo').textContent = `${SIM.Q} MW`;
    $('simUo').textContent = curText(SIM.u);
    simRun();
  }
  function simQueue() { clearTimeout(SIM.timer); SIM.timer = setTimeout(() => { simRun(); simShow(SIM.libsT); }, 150); }
  function simRun() {
    setPlay(false);
    SIM.d = S.run({ Q: SIM.Q, u: SIM.u, kWh: DS.kWh });
    const libs = SIM.d.events.find(e => e.text.startsWith('LIBS'));
    SIM.libsT = libs ? libs.t : SIM.d.t[SIM.d.n - 1];
    view.setData(SIM.d);
    $('scrub').max = String(SIM.d.n - 1);
    $('simLog').innerHTML = SIM.d.events.map(e => `<li tabindex="0" data-t="${e.t}"${e.kind === 'mode' ? ' class="mode"' : ''}><time>${hm(e.t)}</time><span>${e.text}</span></li>`).join('');
    SIM.logNow = -1;
  }
  function idxAt(t) {
    const a = SIM.d.t;
    let lo = 0, hi = SIM.d.n - 1;
    if (t <= a[0]) return 0;
    if (t >= a[hi]) return hi;
    while (hi - lo > 1) { const mid = (lo + hi) >> 1; if (a[mid] <= t) lo = mid; else hi = mid; }
    return lo;
  }
  function simShow(t) {
    const d = SIM.d;
    if (!d) return;
    SIM.t = Math.max(0, Math.min(t, d.t[d.n - 1]));
    SIM.i = idxAt(SIM.t);
    if (view.W) { view.draw(SIM.i); view.drawTraces(SIM.i); }
    $('scrub').value = String(SIM.i);
    simStatus();
    simLogUpdate();
  }
  function simStatus() {
    const d = SIM.d, i = SIM.i, m = d.mode[i], left = d.kWh * 1000 - d.E[i], q = k => $('simStat').querySelector(`[data-s="${k}"]`);
    const surfaced = S.MODES[m].key === 'ascent' && d.z[i] < 1;
    $('modepill').innerHTML = `<span style="color:${S.MODECOL[m]}">●</span> ${surfaced ? 'Surfaced, calling the boat' : S.MODES[m].name}`;
    const z = d.z[i], pz = R.pressureMPa(Math.max(z, 0)), x = d.x[i];
    q('time').textContent = hmLong(d.t[i]);
    q('time2').textContent = `${fmt(100 * d.t[i] / d.t[d.n - 1])}% of this dive`;
    q('depth').textContent = `${fmt(z)} m`;
    q('depth2').textContent = z < 1 ? 'at the surface' : `${fmt(d.alt[i], d.alt[i] < 10 ? 1 : 0)} m above the seafloor`;
    q('press').textContent = `${fmt(pz, 1)} MPa`;
    q('press2').textContent = `${fmt(pz * 1e6 / 101325)} atmospheres of water`;
    q('pos').textContent = `${fmt(x / 1000, 2)} km`;
    q('pos2').textContent = x < 1900 ? 'over the reef' : Math.abs(x - S.VENT.x) < 400 ? 'in the vent field' : x > 9300 ? 'over the ridge' : 'over the volcanic slope';
    q('batt').textContent = `${fmt(left / 1000, 1)} kWh`;
    q('meter').style.width = `${Math.max(0, 100 * left / (d.kWh * 1000))}%`;
    q('link').textContent = d.snr[i] > 3 ? `${fmt(d.rate[i] / 1000, 1)} kb/s` : 'no link';
    q('link2').textContent = `SNR ${fmt(d.snr[i])} dB over ${fmt(Math.hypot(x - d.boat[i], z) / 1000, 1)} km`;
  }
  function simLogUpdate() {
    const ul = $('simLog'), lis = ul.children;
    let now = -1;
    for (let j = 0; j < lis.length; j++) { const fut = +lis[j].dataset.t > SIM.t + 1e-6; lis[j].classList.toggle('fut', fut); if (!fut) now = j; }
    if (now !== SIM.logNow) {
      if (SIM.logNow >= 0 && lis[SIM.logNow]) lis[SIM.logNow].classList.remove('now');
      if (now >= 0) { const li = lis[now]; li.classList.add('now'); ul.scrollTop = Math.max(0, li.offsetTop - ul.offsetTop + li.offsetHeight - ul.clientHeight + 4); }
      SIM.logNow = now;
    }
  }
  function frame(ts) {
    SIM.raf = 0;
    if (!SIM.play) return;
    const dt = SIM.last ? Math.min(0.1, (ts - SIM.last) / 1000) : 0;
    SIM.last = ts;
    simShow(SIM.t + dt * SIM.speed);
    if (SIM.t >= SIM.d.t[SIM.d.n - 1]) { setPlay(false); return; }
    SIM.raf = requestAnimationFrame(frame);
  }
  function setPlay(on) {
    SIM.play = !!on;
    $('simPlay').textContent = on ? 'Pause' : 'Play';
    if (on) {
      if (SIM.d && SIM.t >= SIM.d.t[SIM.d.n - 1]) simShow(0);
      SIM.last = 0;
      if (!SIM.raf) SIM.raf = requestAnimationFrame(frame);
    } else if (SIM.raf) { cancelAnimationFrame(SIM.raf); SIM.raf = 0; }
  }

  /* ---------- workbench tabs ---------- */
  function tabsInit() {
    const tabs = [...document.querySelectorAll('.tab')];
    const sel = (t, focus) => {
      for (const x of tabs) { const on = x === t; x.setAttribute('aria-selected', String(on)); x.tabIndex = on ? 0 : -1; $(x.getAttribute('aria-controls')).hidden = !on; }
      if (focus) t.focus();
      $(t.getAttribute('aria-controls')).querySelectorAll('.fig, .reach').forEach(el => { const f = charts.get(el); if (f) f(); });
    };
    tabs.forEach((t, i) => {
      t.addEventListener('click', () => sel(t));
      t.addEventListener('keydown', e => {
        const j = { ArrowRight: (i + 1) % tabs.length, ArrowLeft: (i - 1 + tabs.length) % tabs.length, Home: 0, End: tabs.length - 1 }[e.key];
        if (j != null) { e.preventDefault(); sel(tabs[j], true); }
      });
    });
  }

  /* Pressure hull */
  function hullInit() {
    const upd = () => { HULL.z = +$('hDepth').value; HULL.mat = $('hMat').value; HULL.dia = +$('hDia').value; HULL.sf = +$('hSf').value; hullCalc(); };
    ['hDepth', 'hMat', 'hDia', 'hSf'].forEach(id => $(id).addEventListener('input', upd));
    chartOn($('chT'), drawHullT);
    chartOn($('chWD'), drawHullWD);
    upd();
  }
  const hullSphere = (z, k) => R.designSphere(Math.max(z, 1), HULL.dia / 2000, R.MATS[k], HULL.sf);
  function hullCalc() {
    const { z, mat, dia, sf } = HULL, p = R.pressureMPa(z);
    $('hDepthO').textContent = `${fmt(z)} m, ${fmt(p, 1)} MPa`;
    $('hDiaO').textContent = `${dia} mm`;
    $('hSfO').textContent = fmt(sf, 2);
    const s = hullSphere(z, mat);
    if (!s) $('hOut').innerHTML = verdict('v-bad', 'No wall is thick enough: the material yields first');
    else {
      const buoy = s.vol * 1035, wd = s.mass / buoy, foamL = (s.mass - buoy) / (1035 - R.foamDensity(Math.max(z, 300))) * 1000;
      let v = wd < 1 ? verdict('v-ok', `Floats on its own, with ${fmt(buoy - s.mass, 1)} kg of spare lift`) : verdict('v-warn', `Sinks: needs ${fmt(foamL)} L of foam to carry it`);
      if (mat === 'ce') v += verdict('v-warn', 'Brittle: a single crack means collapse, so it needs titanium end rings and gentle handling');
      $('hOut').innerHTML = kv([
        ['Pressure outside', `${fmt(p, 1)} MPa`],
        ['Wall thickness', `${fmt(s.t * 1000, 1)} mm`, 'hot'],
        ['Collapses at', `${fmt(s.pCollapse / 1e6, 1)} MPa`],
        ['Fails first by', s.mode === 'yield' ? 'yielding' : 'buckling'],
        ['Shell mass', `${fmt(s.mass, 1)} kg`],
        ['Weight ÷ buoyancy', fmt(wd, 2)]
      ]) + v;
    }
    drawHullT(); drawHullWD();
  }
  function hullSeries(fn) {
    const zs = []; for (let z = 0; z <= 11000; z += 250) zs.push(z);
    let ymax = 0;
    const series = Object.keys(R.MATS).map(k => {
      const pts = zs.map(z => { const s = hullSphere(z, k); return [z, s ? fn(s) : NaN]; });
      for (const p of pts) if (isFinite(p[1])) ymax = Math.max(ymax, p[1]);
      return { pts, color: MATCOL[k], w: k === HULL.mat ? 3.2 : 1.6, op: k === HULL.mat ? 1 : 0.75 };
    });
    series.sort((a, b) => a.w - b.w);
    return { series, ymax };
  }
  const depthTicks = () => ($('chT').clientWidth < 320 ? [0, 5000, 10000] : [0, 2000, 4000, 6000, 8000, 10000]);
  const kmFmt = v => (v ? `${v / 1000} km` : '0');
  function drawHullT() {
    const { series, ymax } = hullSeries(s => s.t * 1000), cur = hullSphere(HULL.z, HULL.mat);
    plot($('chT'), { aria: 'Wall thickness needed against depth for four materials', x: { lo: 0, hi: 11000, ticks: depthTicks(), fmt: kmFmt, label: 'depth' }, y: { lo: 0, hi: niceMax(ymax * 1.04), label: 'Wall, mm' },
      legend: Object.keys(R.MATS).map(k => [MATSHORT[k], MATCOL[k]]), series,
      marks: cur ? [{ x: HULL.z, y: cur.t * 1000, color: '#ff5d4d', label: `${fmt(cur.t * 1000, 1)} mm` }] : [] });
  }
  function drawHullWD() {
    const { series, ymax } = hullSeries(s => s.mass / (s.vol * 1035)), cur = hullSphere(HULL.z, HULL.mat);
    plot($('chWD'), { aria: 'Weight over buoyancy against depth for four materials', x: { lo: 0, hi: 11000, ticks: depthTicks(), fmt: kmFmt, label: 'depth' }, y: { lo: 0, hi: niceMax(Math.max(ymax, 1.2) * 1.04), label: 'Weight ÷ buoyancy' },
      bands: [{ y0: 1, y1: 99, fill: 'rgba(255,93,77,.08)', label: 'sinks' }], lines: [{ y: 1, color: 'rgba(255,255,255,.5)', dash: '5 4' }], series,
      marks: cur ? [{ x: HULL.z, y: cur.mass / (cur.vol * 1035), color: '#ff5d4d', label: fmt(cur.mass / (cur.vol * 1035), 2) }] : [] });
  }

  /* Buoyancy and mass */
  function buoyInit() {
    const upd = () => { BUOY.rating = +$('bRate').value; BUOY.kWh = +$('bKwh').value; buoyCalc(); powCalc(); misRender(); };
    $('bRate').addEventListener('change', upd);
    $('bKwh').addEventListener('input', upd);
    chartOn($('chDrift'), drawDrift);
    upd();
  }
  function buoyCalc() {
    const b = BB = R.budget(BUOY.rating, BUOY.kWh), dr = R.buoyancyDrift(b, [BUOY.rating])[0], vk = DS.vbsL / 1000 * b.rhoW, fits = Math.abs(dr.real) <= vk;
    $('bKwhO').textContent = `${BUOY.kWh} kWh, ${fmt(b.batteryKg)} kg`;
    $('bOut').innerHTML = kv([
      ['Mass in air', `${fmt(b.massKg, -1)} kg`, 'hot'],
      ['Displacement', `${fmt(b.dispL / 1000, 2)} m³`],
      ['Syntactic foam', `${fmt(b.foamM3, 2)} m³`],
      ['Foam density', `${fmt(b.foamRho)} kg/m³`],
      ['Sphere wall', `${fmt(b.housings.sphere.t * 1000, 1)} mm`],
      ['Lift gained at rating', `+${fmt(dr.real)} kg`]
    ]) + verdict(fits ? 'v-ok' : 'v-warn', fits ? `The ${DS.vbsL} L buoyancy engine trims it out, starting deep dives with its bladder full` : `More than the ${DS.vbsL} L buoyancy engine can trim: carry extra trim weight`);
    const groups = [];
    for (const it of b.items) { let g = groups.find(x => x.name === it.group); if (!g) groups.push(g = { name: it.group, items: [] }); g.items.push(it); }
    const tot = k => b.items.reduce((s, x) => s + x[k], 0);
    let h = '<thead><tr><th>Part</th><th class="r">Mass, kg</th><th class="r">Volume, L</th><th class="r">In water, kg</th></tr></thead><tbody>';
    for (const g of groups) {
      h += `<tr><th colspan="4" style="padding-top:14px;color:var(--d)">${g.name}</th></tr>`;
      for (const it of g.items) h += `<tr><td>${it.name}</td><td class="r">${fmt(it.kg, 1)}</td><td class="r">${fmt(it.L, 1)}</td><td class="r">${fmt(it.wet, 1)}</td></tr>`;
    }
    h += `<tr class="tot"><td>Total: ${b.reserve} kg light in water</td><td class="r">${fmt(tot('kg'), 1)}</td><td class="r">${fmt(tot('L'), 1)}</td><td class="r">${fmt(tot('wet'), 1)}</td></tr></tbody>`;
    $('budT').innerHTML = h;
    drawDrift();
  }
  function drawDrift() {
    if (!BB) return;
    const zmax = BUOY.rating, zs = [];
    for (let i = 0; i <= 40; i++) zs.push(zmax * i / 40);
    const dr = R.buoyancyDrift(BB, zs), vk = DS.vbsL / 1000 * BB.rhoW, end = dr[dr.length - 1];
    plot($('chDrift'), { aria: 'Buoyancy gained with depth, rigid and real', x: { lo: 0, hi: zmax, fmt: v => (zmax >= 2000 ? kmFmt(v) : `${fmt(v)} m`), label: 'depth' },
      y: { lo: 0, hi: niceMax(Math.max(vk, ...dr.map(d => d.rigid)) * 1.1), label: 'Lift gained, kg' },
      bands: [{ y0: 0, y1: vk, fill: 'rgba(95,214,200,.12)' }],
      lines: [{ y: 0, color: 'rgba(255,255,255,.35)' }],
      legend: [['if it were rigid', '#8fd0ff'], ['real: foam and oil squeeze too', '#ff8a7c'], [`buoyancy engine range, ${fmt(vk)} kg`, 'rgba(95,214,200,.5)']],
      series: [{ pts: dr.map(d => [d.z, d.rigid]), color: '#8fd0ff', dash: '6 4', w: 2 }, { pts: dr.map(d => [d.z, d.real]), color: '#ff8a7c', w: 3 }],
      marks: [{ x: end.z, y: end.real, color: '#ff8a7c', label: `+${fmt(end.real)} kg`, anchor: 'end', dx: -10, dy: 18 }] });
  }

  /* The concept budget against the detailed CAD model, at the baseline (6,000 m, 30 kWh) only */
  function cadCompare() {
    const K = C.CAD, base = R.budget(6000, 30), g = {};
    for (const it of base.items) { g[it.group] ??= { kg: 0, L: 0 }; g[it.group].kg += it.kg; g[it.group].L += it.L; }
    let ck = 0, cl = 0;
    for (const [kg, L] of Object.values(K.groups)) { ck += kg; cl += L; }
    const sgn = v => (v >= 0.5 ? '+' : v <= -0.5 ? '−' : '') + fmt(Math.abs(v));
    const row = (name, a, b, cls) => `<tr${cls ? ` class="${cls}"` : ''}><td>${name}</td><td class="r">${fmt(a)}</td><td class="r">${fmt(b)}</td><td class="r">${sgn(b - a)}</td></tr>`;
    let h = '<thead><tr><th>System</th><th class="r">Concept, kg</th><th class="r">CAD model, kg</th><th class="r">Change, kg</th></tr></thead><tbody>';
    for (const [name, [kg]] of Object.entries(K.groups)) h += row(name === 'Buoyancy' ? 'Buoyancy foam' : name, g[name] ? g[name].kg : 0, kg);
    h += row('Working, descent weight dropped', base.massKg, ck, 'tot');
    h += row('At launch, with the descent weight', base.massKg + DS.descentKg, ck + K.descentKg);
    h += row('Displacement, litres', base.dispL, cl);
    h += `<tr><td>Light in water when working, kg</td><td class="r">${fmt(base.reserve)}</td><td class="r">${fmt(K.workNet, 1)}</td><td></td></tr></tbody>`;
    $('cadT').innerHTML = h;
    $('cadNote').innerHTML = `<b>Checked against the detailed design.</b> The <a href="${K.url}">3D CAD model</a> draws all ${fmt(K.parts)} parts, gives each a material and weighs it from its volume. Working at depth it weighs ${fmt(ck)} kg, ${fmt(100 * (ck / base.massKg - 1))}% more than this budget. The thrusters, the skids, mounts, cable harness and junction box, and the buoyancy engine's titanium pump sphere came out heavier than their allowances; the battery and the sampling kit came out lighter. Each extra kilogram in water takes about another kilogram of foam to float it, so the CAD model carries ${fmt(K.groups.Buoyancy[1] - g.Buoyancy.L)} L more foam, and it still trims to ${fmt(K.workNet, 1)} kg light when working.`;
  }

  /* Power and range */
  function powInit() {
    const upd = () => { POW.v = +$('pV').value; POW.h = +$('pH').value; POW.c = +$('pC').value; POW.e = +$('pE').value; powCalc(); };
    ['pV', 'pH', 'pC', 'pE'].forEach(id => $(id).addEventListener('input', upd));
    chartOn($('chRange'), drawRange);
    misInit();
    upd();
  }
  const hyd = () => ({ CdA: POW.c, eta: POW.e, rho: R.HYD.rho });
  function powCalc() {
    const h = hyd(), E = BUOY.kWh * 1000, pp = R.propPower(POW.v, h), vs = R.bestRangeSpeed(POW.h, h);
    $('pVO').textContent = `${fmt(POW.v, 2)} m/s, ${fmt(POW.v * 1.944, 1)} knots`;
    $('pHO').textContent = `${POW.h} W`;
    $('pCO').textContent = `${fmt(POW.c, 2)} m²`;
    $('pEO').textContent = `${fmt(POW.e * 100)}%`;
    $('pOut').innerHTML = kv([
      ['Propulsion power', `${fmt(pp)} W`],
      ['Total draw', `${fmt(pp + POW.h)} W`],
      [`Endurance on ${BUOY.kWh} kWh`, `${fmt(R.enduranceH(POW.v, E, POW.h, h), 1)} h`],
      ['Range at this speed', `${fmt(R.rangeKm(POW.v, E, POW.h, h))} km`],
      ['Best-range speed', `${fmt(vs, 2)} m/s`],
      ['Range at best speed', `${fmt(R.rangeKm(vs, E, POW.h, h))} km`, 'hot']
    ]);
    drawRange();
  }
  function drawRange() {
    const h = hyd(), E = BUOY.kWh * 1000, vs = [];
    for (let v = 0.1; v <= 2.0001; v += 0.02) vs.push(v);
    const curve = Ph => vs.map(v => [v, R.rangeKm(v, E, Ph, h)]);
    const main = curve(POW.h), half = curve(POW.h / 2), dbl = curve(POW.h * 2), vb = R.bestRangeSpeed(POW.h, h), rb = R.rangeKm(vb, E, POW.h, h), rc = R.rangeKm(POW.v, E, POW.h, h);
    plot($('chRange'), { aria: 'Range per charge against speed', x: { lo: 0, hi: 2, label: 'speed, m/s' }, y: { lo: 0, hi: niceMax(Math.max(...half.map(p => p[1])) * 1.04), label: 'Range, km' },
      legend: [[`${POW.h} W hotel load`, '#ff8a7c'], ['half that', '#8fd0ff'], ['double', '#c9a2ff']],
      series: [{ pts: half, color: '#8fd0ff', w: 1.6, op: 0.85 }, { pts: dbl, color: '#c9a2ff', w: 1.6, op: 0.85 }, { pts: main, color: '#ff8a7c', w: 3 }],
      marks: [{ x: vb, y: rb, color: '#ff8a7c', fill: '#0a3150', label: `best: ${fmt(vb, 2)} m/s` }, { x: POW.v, y: rc, color: '#ffffff', r: 4.5, label: `${fmt(rc)} km at ${fmt(POW.v, 2)} m/s`, dy: 20 }] });
  }
  function misInit() {
    let h = '<thead><tr><th>Phase</th><th class="r">Power, W</th><th class="r">Hours</th><th class="r">Energy, kWh</th></tr></thead><tbody>';
    plan.forEach((p, j) => { h += `<tr><td>${p.name}</td><td class="r">${fmt(R.modePower(p.mode))}</td><td class="r"><input type="number" min="0" max="60" step="0.25" value="${p.h}" data-j="${j}" aria-label="Hours: ${p.name}"></td><td class="r" data-e="${j}"></td></tr>`; });
    h += '<tr class="tot"><td>Total</td><td class="r" data-e="w"></td><td class="r" data-e="h"></td><td class="r" data-e="kwh"></td></tr></tbody>';
    $('misT').innerHTML = h;
    $('misT').insertAdjacentHTML('afterend', '<p id="misV" style="margin:10px 0 0"></p>');
    $('misT').addEventListener('input', e => {
      const j = e.target.dataset.j;
      if (j == null) return;
      const v = parseFloat(e.target.value);
      plan[+j].h = isFinite(v) && v > 0 ? Math.min(v, 200) : 0;
      misRender();
    });
  }
  function misRender() {
    const me = R.missionEnergy(plan), cap = BUOY.kWh, used = me.kWh / cap, q = k => $('misT').querySelector(`[data-e="${k}"]`);
    me.rows.forEach((r, j) => { q(j).textContent = fmt(r.kWh, 2); });
    q('w').textContent = me.h > 0 ? `mean ${fmt(me.meanW)}` : '–';
    q('h').textContent = fmt(me.h, 1);
    q('kwh').textContent = fmt(me.kWh, 2);
    const cls = used <= 0.8 ? 'v-ok' : used <= 1 ? 'v-warn' : 'v-bad';
    $('misV').innerHTML = `<span class="verdict ${cls}">${fmt(100 * used)}% of the ${cap} kWh battery${used <= 0.8 ? `, leaving ${fmt(100 - 100 * used)}% in reserve` : used <= 1 ? ': eats into the 20% safety reserve' : ': more than the battery holds'}</span>`;
  }

  /* Why sound, not radio */
  function wavesInit() {
    const set = w => { WAVE.water = w; pressed($('wClear'), w === 'clear'); pressed($('wReef'), w === 'reef'); reachRender(); };
    $('wClear').addEventListener('click', () => set('clear'));
    $('wReef').addEventListener('click', () => set('reef'));
    chartOn($('chC'), drawSound);
    onWidth($('reach'), reachRender);
    reachRender();
  }
  function reachRender() {
    const L = WAVE.water, lo = 1e-4, hi = 1e8;
    const em = f => 30 / (8.686 * R.emAlpha(f)), snd = fk => 30 / R.fgAbsorption(fk) * 1000, lt = lam => 6.908 / R.kdAt(lam, L), xr = keV => 6.908 * R.xrayReachMm(keV) / 1000;
    const groups = [
      ['Radio', '#c9a2ff', [['Submarine ELF, 76 Hz', em(76)], ['1 kHz', em(1e3)], ['Navy VLF, 20 kHz', em(2e4)], ['GPS, 1.6 GHz', em(1.575e9)], ['Wi-Fi, 2.4 GHz', em(2.4e9)]]],
      [`Light, ${L === 'clear' ? 'clearest ocean' : 'reef lagoon'}`, null, [['Blue, 470 nm', lt(470), '#5aa8ff'], ['Green, 532 nm', lt(532), '#5fd6a0'], ['Red, 650 nm', lt(650), '#ff6b5b']]],
      ['Sound', '#8fd0ff', [['Whale song, 100 Hz', snd(0.1)], ['1 kHz', snd(1)], ['Ratnakar’s modem, 12 kHz', snd(12)], ['Doppler log, 300 kHz', snd(300)], ['Imaging sonar, 1 MHz', snd(1000)]]],
      ['X-rays and gamma rays', '#ffd27a', [['Iron X-rays, 6.4 keV', xr(6.4)], ['Potassium-40 gamma, 1.46 MeV', xr(1461)]]]
    ];
    const l0 = Math.log10(lo), l1 = Math.log10(hi), pos = m => 100 * (Math.log10(Math.min(hi, Math.max(lo, m))) - l0) / (l1 - l0);
    const narrow = $('reach').clientWidth < 520;
    const ticks = narrow ? [[1e-4, '0.1 mm'], [1, '1 m'], [1e4, '10 km'], [1e8, '100,000 km']] : [[1e-4, '0.1 mm'], [1e-2, '1 cm'], [1, '1 m'], [100, '100 m'], [1e4, '10 km'], [1e6, '1,000 km'], [1e8, '100,000 km']];
    const grid = ticks.map(([v]) => `<b style="position:absolute;top:0;bottom:0;left:${P(pos(v))}%;width:1px;background:rgba(255,255,255,.1)"></b>`).join('');
    let h = `<div class="rhead"><span></span><div class="rticks">${ticks.map(([v, t], j) => `<span style="left:${P(pos(v))}%;${j === 0 ? 'transform:none' : j === ticks.length - 1 ? 'transform:translateX(-100%)' : ''}">${t}</span>`).join('')}</div><span></span></div>`;
    for (const [g, col, rows] of groups) {
      h += `<div class="rgroup">${g}</div>`;
      for (const [n, m, c2] of rows) h += `<div class="rrow"><span class="nm">${n}</span><div class="rtrack">${grid}<i style="width:${P(pos(m))}%;background:${c2 || col}"></i></div><span class="vl">${lenStr(m)}</span></div>`;
    }
    $('reach').innerHTML = h;
  }
  function drawSound() {
    const pts = [];
    let cmin = 1e9, zmin = 0;
    for (let z = 0; z <= 6000; z += 20) { const c = R.soundAt(z); pts.push([c, z]); if (c < cmin) { cmin = c; zmin = z; } }
    plot($('chC'), { aria: 'Sound speed against depth', x: { lo: 1475, hi: 1565, ticks: [1480, 1500, 1520, 1540, 1560], label: 'sound speed, m/s' },
      y: { lo: 0, hi: 6000, down: true, ticks: [0, 1000, 2000, 3000, 4000, 5000, 6000], fmt: kmFmt, label: 'Depth' },
      lines: [{ y: zmin, color: 'rgba(255,93,77,.45)', dash: '4 4' }], series: [{ pts, color: '#8fd0ff', w: 2.6 }],
      marks: [{ x: cmin, y: zmin, color: '#ff5d4d', label: `slowest, ${fmt(cmin)} m/s at ${fmt(zmin, -1)} m`, dy: 22 }] });
  }

  /* Acoustic link */
  const LINK_IDS = { lF: 'f', lB: 'b', lS: 's', lR: 'r', lW: 'w', lSh: 'sh' };
  function linkInit() {
    const upd = () => { for (const [id, k] of Object.entries(LINK_IDS)) LINK[k] = +$(id).value; linkCalc(); };
    Object.keys(LINK_IDS).forEach(id => $(id).addEventListener('input', upd));
    chartOn($('chLink'), drawLink);
    upd();
  }
  const linkAt = (fk, bk, r) => R.acousticLink({ fk, bk, SL: LINK.s, r, wind: LINK.w, ship: LINK.sh });
  function linkCalc() {
    const bk = Math.min(LINK.b, LINK.f), l = linkAt(LINK.f, bk, LINK.r);
    $('lFO').textContent = `${LINK.f} kHz`;
    $('lBO').textContent = bk < LINK.b ? `${bk} kHz, capped at the carrier` : `${LINK.b} kHz`;
    $('lSO').textContent = `${LINK.s} dB`;
    $('lRO').textContent = `${fmt(LINK.r / 1000, 1)} km`;
    $('lWO').textContent = `${LINK.w} m/s`;
    $('lShO').textContent = LINK.sh < 0.25 ? 'quiet' : LINK.sh < 0.75 ? 'moderate' : 'busy';
    const cls = l.snr > 10 ? 'v-ok' : l.snr > 3 ? 'v-warn' : 'v-bad';
    $('lOut').innerHTML = kv([
      ['Absorption', `${fmt(l.a, l.a < 1 ? 3 : 1)} dB/km`],
      ['Transmission loss', `${fmt(l.TL)} dB`],
      ['Noise in the band', `${fmt(l.NL)} dB`],
      ['Signal to noise', `${fmt(l.snr)} dB`],
      ['Shannon limit', `${fmt(l.cap / 1000, 1)} kb/s`],
      ['Practical rate', `${fmt(l.practical / 1000, 2)} kb/s`, 'hot']
    ]) + verdict(cls, l.snr > 10 ? 'Reliable link' : l.snr > 3 ? 'Marginal: expect errors and repeats' : 'No link: too far, too noisy or too high a pitch');
    drawLink();
  }
  function drawLink() {
    const rs = [];
    for (let r = 100; r <= 10000; r += 100) rs.push(r);
    const curve = (fk, bk) => rs.map(r => [r / 1000, linkAt(fk, bk, r).practical / 1000]);
    const PRE = [[3, 1, '#c9a2ff'], [12, 4, '#8fd0ff'], [30, 10, '#5fd6c8'], [60, 20, '#ffd27a']];
    const bk = Math.min(LINK.b, LINK.f), cur = linkAt(LINK.f, bk, LINK.r);
    const series = PRE.map(([f, b, col]) => ({ pts: curve(f, b), color: col, w: 1.6, op: 0.85 }));
    series.push({ pts: curve(LINK.f, bk), color: '#ff5d4d', w: 3 });
    plot($('chLink'), { aria: 'Practical data rate against range for several carrier frequencies', x: { lo: 0, hi: 10, label: 'range, km' },
      y: { lo: 0.01, hi: 100, log: true, fmt: v => (v >= 1 ? fmt(v) : String(v)), label: 'Data rate, kb/s' },
      legend: [['your setting', '#ff5d4d'], ...PRE.map(([f, b, col]) => [`${f} kHz, ${b} kHz wide`, col])], series,
      marks: cur.practical > 0 ? [{ x: LINK.r / 1000, y: cur.practical / 1000, color: '#ff5d4d', label: `${fmt(cur.practical / 1000, 2)} kb/s` }] : [] });
  }

  /* Reef-safe thrust */
  function jetInit() {
    const upd = () => { JET.t = +$('jT').value; JET.d = +$('jD').value; JET.h = +$('jH').value; jetCalc(); };
    ['jT', 'jD', 'jH'].forEach(id => $(id).addEventListener('input', upd));
    const set = up => { JET.up = up; pressed($('jDown'), !up); pressed($('jUp'), up); jetCalc(); };
    $('jDown').addEventListener('click', () => set(false));
    $('jUp').addEventListener('click', () => set(true));
    chartOn($('chJet'), drawJet);
    upd();
  }
  const speedStr = v => (v >= 0.01 ? `${fmt(v, 2)} m/s` : `${sig(v * 1000, 2)} mm/s`);
  function jetCalc() {
    $('jTO').textContent = `${JET.t} N, ${fmt(JET.t / R.g, 1)} kgf`;
    $('jDO').textContent = `${fmt(JET.d * 100)} cm`;
    $('jHO').textContent = `${fmt(JET.h, 1)} m`;
    const j = R.jetWash(JET.t, JET.d, JET.h, JET.up), bed = j.bed, cls = bed < 0.1 ? 'v-ok' : bed < 0.2 ? 'v-warn' : 'v-bad';
    $('jOut').innerHTML = kv([
      ['Jet leaving the duct', `${fmt(j.vw, 2)} m/s`],
      ['Water speed at the reef', speedStr(bed), 'hot'],
      ['Trim four thrusters hold', `${fmt(4 * JET.t / R.g, 1)} kg`]
    ]) + verdict(cls, bed < 0.1 ? 'Safe: the silt stays put' : bed < 0.2 ? 'Fine silt starts to lift' : 'Scours the reef: climb, or trim light and point the jets up');
    drawJet();
  }
  function drawJet() {
    const hs = [];
    for (let h = 0.5; h <= 8.0001; h += 0.1) hs.push(h);
    const dn = hs.map(h => [h, R.jetWash(JET.t, JET.d, h, false).bed]), up = hs.map(h => [h, R.jetWash(JET.t, JET.d, h, true).bed]);
    const cur = R.jetWash(JET.t, JET.d, JET.h, JET.up).bed;
    plot($('chJet'), { aria: 'Water speed at the reef against thruster height, jets down and jets up', x: { lo: 0, hi: 8, label: 'height above the reef, m' },
      y: { lo: 1e-5, hi: 3, log: true, ticks: [1e-4, 1e-3, 1e-2, 1e-1, 1], fmt: v => (v >= 1 ? '1 m/s' : v >= 0.01 ? `${fmt(v * 100)} cm/s` : `${fmt(v * 1000, v < 1e-3 ? 1 : 0)} mm/s`), label: 'Water speed at the reef' },
      bands: [{ y0: 0.1, y1: 3, fill: 'rgba(255,93,77,.10)', label: 'silt lifts above 0.1 m/s' }],
      legend: [['jets down', '#ff8a7c'], ['jets up', '#5fd6c8']],
      series: [{ pts: dn, color: '#ff8a7c', w: JET.up ? 1.8 : 3.2 }, { pts: up, color: '#5fd6c8', w: JET.up ? 3.2 : 1.8 }],
      ml: 66, marks: [{ x: JET.h, y: Math.max(cur, 1.2e-5), color: '#ffffff', r: 4.5, label: speedStr(cur) }] });
  }

  /* ---------- senses ---------- */
  function senses() {
    $('senseCards').innerHTML = C.SENSES.map(s => `<div class="card sense"><h3>${s.name}<span class="mut num" style="font:500 15px Barlow,sans-serif">${s.items.length} instruments</span></h3><p class="mut">${s.what}</p><dl>${s.items.map(([n, d]) => `<dt>${n}</dt><dd>${d}</dd>`).join('')}</dl></div>`).join('');
    $('sampBtns').innerHTML = C.SAMPLES.map((s, j) => `<button type="button" data-j="${j}" aria-pressed="${j === SPEC.s}">${s.name}</button>`).join('');
    $('sampBtns').addEventListener('click', e => { const b = e.target.closest('button'); if (b) { SPEC.s = +b.dataset.j; specUpdate(); } });
    const setT = t => { SPEC.tech = t; pressed($('sLibs'), t === 'libs'); pressed($('sRaman'), t === 'raman'); specUpdate(); };
    $('sLibs').addEventListener('click', () => setT('libs'));
    $('sRaman').addEventListener('click', () => setT('raman'));
    chartOn($('chSpec'), drawSpec);
    specUpdate();
    reachTable();
    matrix();
  }
  function specUpdate() {
    const s = C.SAMPLES[SPEC.s];
    $('sampBtns').querySelectorAll('button').forEach(b => pressed(b, +b.dataset.j === SPEC.s));
    const chips = SPEC.tech === 'libs' ? s.els.map(([e, v]) => `<span><b>${e}</b> ${v}</span>`) : s.mins.map(([m, p]) => `<span><b>${m}</b> ${p}${/^[\d, ]+$/.test(p) ? ' cm⁻¹' : ''}</span>`);
    $('specEls').innerHTML = chips.join('') + `<p class="note" style="flex-basis:100%;margin:6px 0 0">${s.note}</p>`;
    drawSpec();
  }
  function drawSpec() {
    const el = $('chSpec'), s = C.SAMPLES[SPEC.s], libs = SPEC.tech === 'libs', W = el.clientWidth;
    if (W < 80) return;
    const lines = libs ? s.libs.map(([l, x, i]) => [l, x, i, 0.3]) : s.raman;
    const [lo, hi] = libs ? [240, 940] : (s.range || [100, 1200]);
    const n = Math.min(1800, Math.max(300, Math.round(W * 1.6))), dx = (hi - lo) / n, floor = 1.4 * (hi - lo) / Math.max(200, W - 30);
    const at = x => { let y = libs ? 0.05 * Math.exp(-(x - lo) / 260) + 0.015 : 0.04 + 0.05 * (x - lo) / (hi - lo); for (const [, c, I, w0] of lines) { const u = (x - c) / Math.max(w0, floor); y += I / (1 + u * u); } return y; };
    const ys = [];
    let ymax = 0;
    for (let j = 0; j <= n; j++) { const y = at(lo + j * dx); ys.push(y); if (y > ymax) ymax = y; }
    const pts = ys.map((y, j) => [lo + j * dx, y / ymax]);
    const best = new Map();
    for (const [l, c, I] of lines) if (!best.has(l) || best.get(l)[1] < I) best.set(l, [c, I]);
    const cand = [...best.entries()].map(([l, [c, I]]) => ({ l, c, I })).sort((a, b) => b.I - a.I);
    plot(el, { aria: `${libs ? 'LIBS' : 'Raman'} spectrum of ${s.name.toLowerCase()}`, noY: true, ml: 14, mr: 14, mt: 62,
      x: { lo, hi, ticks: libs ? [300, 400, 500, 600, 700, 800, 900] : null, label: libs ? 'wavelength, nm' : 'Raman shift, cm⁻¹' }, y: { lo: 0, hi: 1.06, label: libs ? 'Light from the plasma' : 'Scattered light' },
      series: [{ pts, color: libs ? '#ffd27a' : '#8fd0ff', w: 1.5, fill: libs ? 'rgba(255,210,122,.13)' : 'rgba(143,208,255,.13)' }],
      post: (X, Y, f) => {
        const tops = new Float64Array(Math.ceil(f.W) + 2).fill(1e9);
        for (const [x, y] of pts) { const px = Math.round(X(x)); if (px >= 0 && px < tops.length) tops[px] = Math.min(tops[px], Y(y)); }
        // the axis title in the top-left corner counts as an occupied box, so no peak label lands on it
        const boxes = [[0, 0, 8 + (libs ? 21 : 15) * 7, 18]], max = (f.x1 - f.x0) < 420 ? 6 : 10;
        let out = '';
        for (const { l, c } of cand) {
          if (boxes.length > max) break;
          const px = X(c), text = libs ? `${l} ${fmt(c, 1)}` : `${l} ${fmt(c)}`, w = text.length * 6.5 + 6;
          const tx = Math.max(f.x0 + w / 2, Math.min(f.x1 - w / 2, px));
          let curveTop = 1e9;
          for (let k = Math.floor(tx - w / 2); k <= Math.ceil(tx + w / 2); k++) if (k >= 0 && k < tops.length) curveTop = Math.min(curveTop, tops[k]);
          const peakY = Y(at(c) / ymax);
          let ty = Math.min(peakY, curveTop) - 7;
          for (let tries = 0; tries < 4 && ty - 12 > 2; tries++, ty -= 15) {
            const box = [tx - w / 2, ty - 12, tx + w / 2, ty + 3];
            if (boxes.some(b => box[0] < b[2] && box[2] > b[0] && box[1] < b[3] && box[3] > b[1])) continue;
            boxes.push(box);
            out += `<line x1="${P(px)}" x2="${P(tx)}" y1="${P(peakY - 2)}" y2="${P(ty + 3)}" stroke="rgba(255,255,255,.35)"/><text x="${P(tx)}" y="${P(ty)}" text-anchor="middle" class="lab k">${text}</text>`;
            break;
          }
        }
        return out;
      } });
  }
  function reachTable() {
    const L = keV => R.xrayReachMm(keV);
    const rows = [
      ['LIBS laser, 1064 nm infrared', '6.7 cm', 'Fires from under 1 cm away; long pulses keep the plasma bright under pressure'],
      ['Raman laser, 532 nm green', `${fmt(1 / R.kdAt(532))} m in clear water`, 'Focuses 1–5 cm away; only about one photon in ten million comes back changed, so exposures last seconds'],
      ['Sulfur X-rays, 2.31 keV', `${fmt(L(2.31) * 1000)} µm`, 'Cannot cross even a film of water; sulfur is read by LIBS and Raman instead'],
      ['Iron X-rays, 6.40 keV', `${fmt(L(6.4), 2)} mm`, 'The XRF shoe presses on the rock and squeezes the water out'],
      ['Copper X-rays, 8.05 keV', `${fmt(L(8.05), 2)} mm`, 'Contact only'],
      ['Strontium X-rays, 14.2 keV', `${fmt(L(14.16), 1)} mm`, 'Enough for coral Sr/Ca through a thin film of water'],
      ['Gamma rays, potassium-40, 1.46 MeV', `${fmt(L(1461) / 10)} cm`, 'Counts with the skids resting on sediment'],
      ['Gamma rays, thorium chain, 2.61 MeV', `${fmt(L(2614) / 10)} cm`, 'Thorium marks monazite sands']
    ];
    // two columns: the table sits in a narrow column, so what the robot does goes under the signal's name
    $('reachT').innerHTML = `<thead><tr><th>Signal, and what the robot does about it</th><th class="r">Falls to 1/e in</th></tr></thead><tbody>${rows.map(r => `<tr><td><b>${r[0]}</b><span style="display:block;font-size:14px;color:var(--dm);margin-top:2px">${r[2]}</span></td><td class="r" style="white-space:nowrap;vertical-align:top">${r[1]}</td></tr>`).join('')}</tbody>`;
  }
  function matrix() {
    const dots = v => (v ? `<span class="dots${v === 3 ? ' d3' : ''}" role="img" aria-label="${['', 'weak clue', 'good clue', 'primary signature'][v]}">${'●'.repeat(v)}</span>` : '<span class="mut" role="img" aria-label="no signal">·</span>');
    $('mxT').innerHTML = `<thead><tr><th>Treasure</th>${C.MX_COLS.map(([s, t]) => `<th title="${t}">${s}</th>`).join('')}</tr></thead><tbody>${C.MATRIX.map((r, j) => `<tr tabindex="0" data-j="${j}"><td>${r.name}</td>${r.v.map(v => `<td>${dots(v)}</td>`).join('')}</tr>`).join('')}</tbody>`;
    $('mxT').insertAdjacentHTML('afterend', '<p class="note">Chem: water chemistry. Mag: magnetometers. Volt: self-potential and electromagnetics. Eyes: cameras and hyperspectral imager. Laser: LIBS, Raman and XRF on the arm.</p>');
    $('mxD').classList.add('sense');
    const sel = j => {
      mxSel = j;
      $('mxT').querySelectorAll('tbody tr').forEach(tr => tr.classList.toggle('on', +tr.dataset.j === j));
      const r = C.MATRIX[j];
      $('mxD').innerHTML = `<h3>${r.name}</h3><p>${r.what}</p><dl>${r.v.map((v, k) => (v ? `<dt>${C.MX_COLS[k][1].split(':')[0]} ${dots(v)}</dt><dd>${r.clues[k]}</dd>` : '')).join('')}</dl><p style="margin-top:12px"><b>Why it matters.</b> ${r.value}</p>`;
    };
    $('mxT').addEventListener('click', e => { const tr = e.target.closest('tbody tr'); if (tr) sel(+tr.dataset.j); });
    $('mxT').addEventListener('keydown', e => { if ((e.key === 'Enter' || e.key === ' ') && e.target.matches('tbody tr')) { e.preventDefault(); sel(+e.target.dataset.j); } });
    sel(mxSel);
  }

  /* ---------- resources ---------- */
  function resources() {
    $('chRes').insertAdjacentHTML('afterend', `<div class="legend">${Object.values(C.KINDS).map(([t, c]) => `<span><i style="background:${c}"></i>${t}</span>`).join('')}<span>Pale bar: where it occurs. Solid bar: where most of it is.</span></div>`);
    chartOn($('chRes'), drawRes);
    $('resCards').innerHTML = C.RES.map(r => `<div class="card rc"><h3>${r.name}</h3><p class="dep">${r.dep}</p><p>${r.what}</p><p class="mut">${r.earth}</p></div>`).join('');
  }
  function drawRes() {
    const el = $('chRes'), W = el.clientWidth, H = el.clientHeight;
    if (W < 80 || H < 80) return;
    const rows = W < 560, n = C.RES.length, ZMAX = 7000;
    let s = `<svg viewBox="0 0 ${W} ${H}" role="img" aria-label="Depth ranges of seafloor resources and the robot's 6,000 m rating">`;
    if (!rows) {
      const x0 = 54, x1 = W - 10, y0 = 44, y1 = H - 8, Y = z => y0 + z / ZMAX * (y1 - y0), cw = (x1 - x0) / n;
      s += `<rect x="${x0}" y="${P(Y(6000))}" width="${x1 - x0}" height="${P(Y(7000) - Y(6000))}" fill="rgba(255,93,77,.10)"/>`;
      for (const z of [0, 1000, 2000, 3000, 4000, 5000, 6000, 7000]) s += `<line class="grid" x1="${x0}" x2="${x1}" y1="${P(Y(z))}" y2="${P(Y(z))}"/><text x="${x0 - 6}" y="${P(Y(z) + 4)}" text-anchor="end">${kmFmt(z)}</text>`;
      C.RES.forEach((r, j) => {
        const cx = x0 + cw * (j + 0.5), bw = Math.min(34, cw * 0.4), col = C.KINDS[r.kind][1];
        s += `<rect x="${P(cx - bw / 2)}" y="${P(Y(r.lo))}" width="${P(bw)}" height="${P(Math.max(3, Y(r.hi) - Y(r.lo)))}" rx="4" fill="${col}" opacity=".32"/><rect x="${P(cx - bw / 2)}" y="${P(Y(r.clo))}" width="${P(bw)}" height="${P(Math.max(4, Y(r.chi) - Y(r.clo)))}" rx="4" fill="${col}"/>`;
        s += `<text x="${P(cx)}" y="${r.short[1] ? 14 : 30}" text-anchor="middle" class="k">${r.short[0]}</text>` + (r.short[1] ? `<text x="${P(cx)}" y="30" text-anchor="middle" class="k">${r.short[1]}</text>` : '');
      });
      s += `<line x1="${x0}" x2="${x1}" y1="${P(Y(6000))}" y2="${P(Y(6000))}" stroke="#ff5d4d" stroke-width="2" stroke-dasharray="6 4"/><text x="${x0 + 8}" y="${P(Y(6000) - 7)}" class="lab k">Ratnakar’s rating, 6,000 m</text><text x="${x0 + 8}" y="${P(Y(6500) + 5)}" class="lab">Hadal trenches, 1–2% of the seafloor: out of reach</text>`;
    } else {
      const x0 = 8, x1 = W - 8, y0 = 8, y1 = H - 24, X = z => x0 + z / ZMAX * (x1 - x0), rh = (y1 - y0) / n;
      s += `<rect x="${P(X(6000))}" y="${y0}" width="${P(X(7000) - X(6000))}" height="${y1 - y0}" fill="rgba(255,93,77,.10)"/>`;
      for (const z of [0, 2000, 4000, 6000]) s += `<line class="grid" x1="${P(X(z))}" x2="${P(X(z))}" y1="${y0}" y2="${y1}"/><text x="${P(X(z))}" y="${y1 + 16}" text-anchor="${z ? 'middle' : 'start'}">${kmFmt(z)}</text>`;
      C.RES.forEach((r, j) => {
        const ty = y0 + rh * j, col = C.KINDS[r.kind][1], bh = Math.min(12, rh * 0.3), by = ty + rh - bh - 6;
        s += `<text x="${x0}" y="${P(ty + 14)}" class="k">${r.name}</text><rect x="${P(X(r.lo))}" y="${P(by)}" width="${P(Math.max(3, X(r.hi) - X(r.lo)))}" height="${P(bh)}" rx="3" fill="${col}" opacity=".32"/><rect x="${P(X(r.clo))}" y="${P(by)}" width="${P(Math.max(4, X(r.chi) - X(r.clo)))}" height="${P(bh)}" rx="3" fill="${col}"/>`;
      });
      s += `<line x1="${P(X(6000))}" x2="${P(X(6000))}" y1="${y0}" y2="${y1}" stroke="#ff5d4d" stroke-width="2" stroke-dasharray="6 4"/><text x="${P(X(6000) - 6)}" y="${y0 + 13}" text-anchor="end" class="lab k">rating, 6 km</text>`;
    }
    el.innerHTML = s + '</svg>';
  }

  /* ---------- Earth's story ---------- */
  function origins() {
    onWidth($('timeline'), timeline);
    timeline();
    $('discCards').innerHTML = C.DISC.map(d => `<div class="card"><h3>${d.t}</h3><p>${d.p}</p><p class="mut">${d.r}</p></div>`).join('');
  }
  function timeline() {
    const box = $('timeline'), L1 = Math.log10(5e9), pos = t => 100 * Math.log10(Math.max(1, t)) / L1;
    const narrow = box.clientWidth < 560;
    const ticks = (narrow ? [[1, '1 year'], [1e3, '1 kyr'], [1e6, '1 Myr']] : [[1, '1 year'], [100, '100 years'], [1e4, '10 kyr'], [1e6, '1 Myr'], [1e8, '100 Myr']]).concat([[4.57e9, '4.6 Gyr']]);
    const tickHtml = ticks.map(([v, t], j) => `<span style="left:${P(pos(v))}%;${j === 0 ? 'transform:none' : j === ticks.length - 1 ? 'transform:translateX(-100%)' : ''}">${t}</span>`).join('');
    const evl = C.EVENTS.map(([t]) => `<b style="position:absolute;left:${P(pos(t))}%;top:-5px;bottom:-5px;width:1px;background:rgba(255,255,255,.16)"></b>`).join('');
    let h = `<div class="taxis"><span>years ago</span><div class="rticks">${tickHtml}</div></div>`;
    for (const a of C.ARCHIVES) {
      const l = pos(a.a), w = Math.max(pos(a.b) - l, 1.6);
      h += `<div class="trow"><div class="nm">${a.name}<small>${a.sub}</small></div><div class="ttrack">${evl}<i${a.hot ? ' class="hot"' : ''} style="left:${P(Math.min(l, 100 - w))}%;width:${P(w)}%"></i></div></div>`;
    }
    h += '<div class="taxis" style="margin-top:8px"><span>events</span><div class="evrow" style="position:relative"></div></div>';
    box.innerHTML = h;
    const ev = box.querySelector('.evrow'), tw = ev.clientWidth, placed = [];
    let levels = 1, html = '';
    for (const [t, label] of C.EVENTS) {
      const x = pos(t) / 100 * tw, w = label.length * 6.6 + 8, right = x + w > tw;
      const b0 = right ? x - w : x, b1 = right ? x : x + w;
      let lv = 0;
      while (placed.some(p => p.lv === lv && b0 < p.b1 + 6 && b1 > p.b0 - 6)) lv++;
      placed.push({ lv, b0, b1 });
      levels = Math.max(levels, lv + 1);
      html += `<span style="position:absolute;top:${lv * 19}px;${right ? `right:${P(tw - x)}px;border-right` : `left:${P(x)}px;border-left`}:1px solid rgba(255,255,255,.5);padding:0 5px;white-space:nowrap;font-size:13px;line-height:17px">${label}</span>`;
    }
    ev.style.height = `${levels * 19 + 2}px`;
    ev.innerHTML = html;
  }

  /* ---------- build ---------- */
  function build() {
    const s = DS.samples, sci = B.housings.sci;
    const rows = [
      ['Type', 'Hover-capable hybrid autonomous underwater vehicle'],
      ['Size', `${DS.length} m long (${fmt(C.CAD.length, 1)} m with the magnetometer boom), ${DS.beam} m wide, ${DS.height} m high (${fmt(C.CAD.mastTop, 1)} m to the mast top)`],
      ['Mass', `${fmt(B.massKg, -1)} kg in air in this concept budget, ${fmt(C.CAD.launchKg - C.CAD.descentKg, -1)} kg in the CAD model; displaces ${fmt(D.dispM3, 2)} m³, so neutral in water`],
      ['Detailed design', `<a href="${C.CAD.url}">3D CAD model</a> of all ${fmt(C.CAD.parts)} parts in ${C.CAD.assemblies} assemblies, with materials, sensor internals, stress analysis, drawings and STEP files; ${fmt(C.CAD.launchKg)} kg at launch, ${fmt(C.CAD.launchL / 1000, 2)} m³`],
      ['Depth rating', `${fmt(DS.rating)} m (${fmt(pMPa, 1)} MPa). Proof test to ${fmt(D.proofZ, -2)} m; collapse no shallower than ${fmt(D.collZ, -2)} m`],
      ['Pressure housings', `Ti-6Al-4V sphere, 406 mm inside, ${fmt(sph.t * 1000, 1)} mm wall; titanium cylinders for the lasers (${fmt(sci.t * 1000, 1)} mm) and mass spectrometer`],
      ['Buoyancy', `${fmt(B.foamM3, 2)} m³ of syntactic foam at ${fmt(B.foamRho)} kg/m³; ${DS.vbsL} L-stroke buoyancy engine; ${DS.descentKg} kg descent and ${DS.ascentKg} kg ascent weights`],
      ['Energy', `${DS.kWh} kWh pressure-tolerant lithium-ion, ${fmt(B.batteryKg)} kg`],
      ['Speed', `${fmt(vBest, 2)} m/s for best range, 1.0 m/s survey, ${fmt(D.vMax, 1)} m/s top`],
      ['Range', `${fmt(D.rangeBest)} km per charge, or a ${fmt(ME.h)}-hour vent-field dive on ${fmt(100 * ME.kWh / DS.kWh)}% of the battery`],
      ['Descent and ascent', `${fmt(D.vd, 2)} m/s down and ${fmt(D.va, 2)} m/s up, unpowered`],
      ['Navigation', 'Inertial with Doppler log and acoustic fixes; drift about 0.1% of distance travelled'],
      ['Communication', `Acoustic, about ${fmt(D.link3.practical / 1000, 1)} kb/s at 3 km; blue-light optical up close; satellite and radio at the surface`],
      ['Instruments', `${D.instr} in six senses, including LIBS, Raman and XRF on the arm`],
      ['Samples per dive', `${s.coral} micro-cores, ${s.rock} rock chips, ${s.push} push cores, ${s.fluid} gas-tight fluid bottles, ${s.edna} eDNA filters`],
      ['Safety', 'Three independent weight releases, 20% energy reserve, no-touch coral map, vent keep-out zones']
    ];
    $('specT').innerHTML = `<tbody>${rows.map(([k, v]) => `<tr><th scope="row">${k}</th><td>${v}</td></tr>`).join('')}</tbody>`;
    $('modeT').innerHTML = `<thead><tr><th>Mode</th><th class="r">Speed</th><th class="r">Power</th><th class="r">Hours on ${DS.kWh} kWh</th></tr></thead><tbody>${Object.entries(R.MODES).map(([k, m]) => { const w = R.modePower(k); return `<tr><td>${m.label}</td><td class="r">${m.v ? `${fmt(m.v, 1)} m/s` : m.hover ? 'hovering' : 'free fall'}</td><td class="r">${fmt(w)} W</td><td class="r">${fmt(DS.kWh * 1000 / w)}</td></tr>`; }).join('')}</tbody>`;
    $('fmeaT').innerHTML = `<thead><tr><th>Failure</th><th>Effect</th><th>How it is noticed</th><th>Response</th></tr></thead><tbody>${C.FMEA.map(r => `<tr>${r.map(c => `<td>${c}</td>`).join('')}</tr>`).join('')}</tbody>`;
    stackLabels($('fmeaT'));
    stackLabels($('lawT'));
    $('road').innerHTML = C.ROAD.map(r => `<div class="card"><h3>${r.t}</h3><p class="mut">${r.d}</p><p>${r.p}</p><p><b>${r.w}</b></p></div>`).join('');
    $('refs').innerHTML = C.REFS.map(r => `<li>${r}</li>`).join('');
  }

  /* ---------- depth gauge and section links ---------- */
  function gaugeInit() {
    const secs = [...document.querySelectorAll('section[data-depth]')], links = [...document.querySelectorAll('.links a')];
    let q = 0, last = '';
    const upd = () => {
      q = 0;
      const ref = innerHeight * 0.35;
      let cur = -1;
      secs.forEach((sct, j) => { if (sct.getBoundingClientRect().top <= ref) cur = j; });
      let depth = 0, zone = 'sunlit lagoon', id = 'machine';
      if (cur >= 0) {
        const r = secs[cur].getBoundingClientRect(), f = Math.min(1, Math.max(0, (ref - r.top) / r.height));
        const d0 = +secs[cur].dataset.depth, d1 = cur + 1 < secs.length ? +secs[cur + 1].dataset.depth : d0;
        depth = d0 + f * (d1 - d0); zone = secs[cur].dataset.zone; id = secs[cur].id;
      }
      const text = `${fmt(Math.round(depth / 10) * 10)} m, ${zone}`;
      if (text !== last) { $('gauge').textContent = text; last = text; }
      links.forEach(a => a.classList.toggle('on', a.getAttribute('href') === '#' + id));
    };
    addEventListener('scroll', () => { if (!q) q = requestAnimationFrame(upd); }, { passive: true });
    addEventListener('resize', () => { if (!q) q = requestAnimationFrame(upd); });
    upd();
  }

  /* ---------- start ---------- */
  hero();
  partsInit();
  dive();
  simInit();
  tabsInit();
  hullInit();
  powInit();
  buoyInit();
  cadCompare();
  for (const a of document.querySelectorAll('a[data-cad]')) a.href = C.CAD.url;   // cad/ when served from the repository
  wavesInit();
  linkInit();
  jetInit();
  senses();
  resources();
  origins();
  build();
  gaugeInit();
  ro = new ResizeObserver(entries => { for (const e of entries) { const f = charts.get(e.target); if (f) f(); } });
  charts.forEach((f, el) => ro.observe(el));
  new ResizeObserver(() => { view.layout(); simShow(SIM.t); }).observe($('scene'));
  new ResizeObserver(() => { view.layout(); simShow(SIM.t); }).observe($('tracesBox'));
  new ResizeObserver(() => layoutLabels()).observe($('cutsvg').parentNode);
  view.layout();
  simShow(SIM.libsT);
  layoutLabels(true);
  if (document.fonts && document.fonts.ready) document.fonts.ready.then(() => { layoutLabels(true); view.layout(); simShow(SIM.t); charts.forEach(f => f()); });

  // Test hook: requestAnimationFrame stops in hidden tabs, so tests seek instead of playing
  window.__RTK = {
    D,
    state: () => ({ t: SIM.t, h: SIM.t / 3600, i: SIM.i, mode: S.MODES[SIM.d.mode[SIM.i]].key, x: SIM.d.x[SIM.i], z: SIM.d.z[SIM.i], playing: SIM.play, libsH: SIM.libsT / 3600 }),
    seek: h => { setPlay(false); simShow(h * 3600); return window.__RTK.state(); },
    advance: s => { simShow(SIM.t + s); return window.__RTK.state(); },
    rerun: (Q, u) => { SIM.Q = Q; SIM.u = u; $('simQ').value = Q; $('simU').value = u; $('simQo').textContent = `${Q} MW`; $('simUo').textContent = curText(u); simRun(); simShow(SIM.libsT); return window.__RTK.state(); },
    labels: () => [...document.querySelectorAll('#lbls g[data-l]')].map(g => g.dataset.l),
    relayout: () => layoutLabels(true)
  };
}
