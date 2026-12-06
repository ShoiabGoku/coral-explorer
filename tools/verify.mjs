// Verifies the RATNAKAR physics engine against published check values and prints the design numbers.
// Run: node tools/verify.mjs
import { createRequire } from 'node:module';
const require = createRequire(import.meta.url);
const R = require('../src/physics.js');

let fails = 0;
const check = (name, got, want, tol) => {
  const ok = Math.abs(got - want) <= tol;
  if (!ok) fails++;
  console.log(`${ok ? 'PASS' : 'FAIL'}  ${name}: got ${got.toFixed(5)}  want ${want} ±${tol}`);
};
const f = (x, d = 1) => Number(x).toFixed(d);

console.log('--- Published check values ---');
check('EOS-80 rho(35,25,1000 bar)', R.rhoTSP(35, 25, 1000), 1062.53817, 0.002);
check('EOS-80 rho(35,5,0)', R.rho0(35, 5), 1027.67547, 0.002);
check('EOS-80 rho(0,5,0)', R.rho0(0, 5), 999.96675, 0.002);
check('EOS-80 K(35,25,1000) bar', R.secantK(35, 25, 1000), 27108.95, 0.5);
check('Saunders 6000 m @ 0 deg -> dbar', R.pressureDbar(6000, 0), 6119.4, 2);
check('Mackenzie c(T=25,S=35,D=1000)', R.soundSpeed(25, 35, 1000), 1550.744, 0.05);
check('Thorp 12 kHz dB/km', R.thorp(12), 1.645, 0.01);
check('FG 12 kHz (4 C, 1000 m) dB/km', R.fgAbsorption(12, 4, 35, 1000), 1.38, 0.05);
check('EM skin depth 1 kHz (m)', 1 / R.emAlpha(1e3), 7.26, 0.05);
check('Water mu/rho 1 MeV', R.waterMu(1000), 0.0707, 1e-4);

console.log('\n--- Ocean ---');
for (const z of [0, 200, 1000, 2000, 4000, 6000]) {
  console.log(`z=${z} m  p=${f(R.pressureMPa(z), 2)} MPa  T=${f(R.tempC(z), 2)}  S=${f(R.salinity(z), 2)}  rho=${f(R.rhoAt(z), 2)}  c=${f(R.soundAt(z), 1)}`);
}
let cmin = 1e9, zmin = 0;
for (let z = 0; z <= 6000; z += 10) { const c = R.soundAt(z); if (c < cmin) { cmin = c; zmin = z; } }
console.log(`SOFAR minimum: ${f(cmin, 1)} m/s at ${zmin} m`);

console.log('\n--- Hulls at 6000 m, SF 1.5 ---');
for (const k of Object.keys(R.MATS)) {
  const s = R.designSphere(6000, 0.203, R.MATS[k]);
  console.log(`${R.MATS[k].name.padEnd(20)} sphere ID 406: t=${f(s.t * 1000, 1)} mm  mass=${f(s.mass, 1)} kg  disp=${f(s.vol * 1000, 1)} L  W/D=${f(s.mass / (s.vol * 1035), 2)}  mode=${s.mode}`);
}
const sci = R.designCylinder(6000, 0.115, 0.75), ms = R.designCylinder(6000, 0.085, 0.6);
console.log(`Science cylinder: t=${f(sci.t * 1000, 1)} mm mass=${f(sci.mass, 1)} kg disp=${f(sci.vol * 1000, 1)} L mode=${sci.mode}  pEl=${f(sci.pElastic / 1e6)} pY=${f(sci.pYield / 1e6)}`);
console.log(`MS cylinder:      t=${f(ms.t * 1000, 1)} mm mass=${f(ms.mass, 1)} kg disp=${f(ms.vol * 1000, 1)} L mode=${ms.mode}`);
console.log(`Sapphire window a=15 mm at 6000 m: t=${f(R.windowThickness(R.pressureMPa(6000) * 1e6, 0.015) * 1000, 1)} mm`);

console.log('\n--- Budget, 6000 m rating, 30 kWh ---');
const b = R.budget(6000, 30);
const groups = {};
for (const i of b.items) { groups[i.group] ??= { kg: 0, L: 0, wet: 0 }; groups[i.group].kg += i.kg; groups[i.group].L += i.L; groups[i.group].wet += i.wet; }
for (const [g, v] of Object.entries(groups)) console.log(`${g.padEnd(22)} ${f(v.kg).padStart(7)} kg ${f(v.L).padStart(7)} L  wet ${f(v.wet).padStart(7)} kg`);
console.log(`TOTAL mass ${f(b.massKg)} kg, displacement ${f(b.dispL)} L, foam ${f(b.foamM3, 3)} m3 (${f(b.foamKg)} kg), battery ${f(b.batteryKg)} kg`);
for (const r of [300, 1000, 3000, 6000, 11000]) { const bb = R.budget(r, 30); console.log(`rating ${r}: mass ${f(bb.massKg)} kg  foam ${f(bb.foamM3, 3)} m3  sphere t ${f(bb.housings.sphere.t * 1000, 1)} mm`); }

console.log('\n--- Buoyancy drift ---');
for (const d of R.buoyancyDrift(b, [0, 500, 1000, 2000, 4000, 6000])) console.log(`z=${d.z}: rigid +${f(d.rigid)} kg, real +${f(d.real)} kg`);

console.log('\n--- Power, range, dive ---');
for (const m of Object.keys(R.MODES)) console.log(`${m.padEnd(8)} hotel ${R.hotelW(m)} W, total ${f(R.modePower(m), 0)} W at v=${R.MODES[m].v}`);
const me = R.missionEnergy();
for (const r of me.rows) console.log(`  ${r.name.padEnd(42)} ${f(r.h, 2)} h ${f(r.W, 0)} W ${f(r.kWh, 2)} kWh`);
console.log(`Mission: ${f(me.kWh, 2)} kWh over ${f(me.h, 1)} h (mean ${f(me.meanW, 0)} W) -> ${f(100 * me.kWh / 30, 0)}% of 30 kWh; endurance at mean power ${f(30000 / me.meanW, 1)} h`);
const ph = R.hotelW('tier1'), vb = R.bestRangeSpeed(ph);
console.log(`Best-range speed (tier1 hotel ${ph} W): ${f(vb, 3)} m/s, range ${f(R.rangeKm(vb, 30000, ph))} km, endurance ${f(R.enduranceH(vb, 30000, ph))} h`);
console.log(`Max speed at 2 kW shaft-electrical: ${f(Math.cbrt(2000 * R.HYD.eta / (0.5 * R.HYD.rho * R.HYD.CdA)), 2)} m/s`);
const dNet = R.steelWet(R.DESIGN.descentKg) - 5, aNet = R.steelWet(R.DESIGN.ascentKg) - R.DESIGN.samplesWetKg + 5;
const vd = R.terminalVel(dNet), va = R.terminalVel(aNet);
console.log(`Descent: net ${f(dNet)} kg -> ${f(vd, 3)} m/s, 6000 m in ${f(6000 / vd / 3600, 2)} h; ascent net ${f(aNet)} kg -> ${f(va, 3)} m/s`);
console.log(`VBS 25 L stroke: ${f(R.vbsEnergyWh(50, 25), 1)} Wh at 50 m, ${f(R.vbsEnergyWh(2000, 25), 0)} Wh at 2000 m, ${f(R.vbsEnergyWh(6000, 25), 0)} Wh at 6000 m`);

console.log('\n--- Waves ---');
for (const fr of [76, 1e3, 1e5, 1.575e9, 2.4e9]) { const a = R.emAlpha(fr); console.log(`EM ${fr} Hz: skin depth ${f(1 / a, 4)} m, 30 dB in ${f(30 / (8.686 * a), 3)} m`); }
for (const fk of [0.1, 1, 12, 100, 300, 1000]) { const a = R.fgAbsorption(fk); console.log(`Sound ${fk} kHz: ${f(a, 4)} dB/km, 30 dB in ${f(30 / a, 3)} km`); }
for (const lam of [470, 532, 650]) console.log(`Light ${lam} nm: Kd clear ${f(R.kdAt(lam), 3)} (30 dB ${f(6.908 / R.kdAt(lam))} m), reef ${f(R.kdAt(lam, 'reef'), 3)} (30 dB ${f(6.908 / R.kdAt(lam, 'reef'))} m)`);
for (const r of [1000, 3000, 6000]) { const l = R.acousticLink({ r }); console.log(`Link 12 kHz r=${r}: TL ${f(l.TL)} NL ${f(l.NL)} SNR ${f(l.snr)} dB cap ${f(l.cap / 1000, 1)} kb/s practical ${f(l.practical / 1000, 2)} kb/s`); }
for (const [n, e] of [['Fe Ka', 6.40], ['Cu Ka', 8.05], ['Zn Ka', 8.64], ['Sr Ka', 14.16], ['S Ka', 2.31], ['Ca Ka', 3.69]]) console.log(`X-ray ${n} ${e} keV: 1/e in water ${f(R.xrayReachMm(e), 3)} mm`);
for (const [n, e] of [['K-40', 1461], ['Bi-214', 1764], ['Tl-208', 2614]]) console.log(`Gamma ${n}: 1/e in seawater ${f(R.xrayReachMm(e) / 10, 1)} cm`);
for (const [T, h, up] of [[20, 3, false], [5, 3, false], [5, 4, false], [20, 3, true]]) { const j = R.jetWash(T, 0.2, h, up); console.log(`Jet T=${T} N D=0.2 h=${h} ${up ? 'up' : 'down'}: wake ${f(j.vw, 2)} m/s bed ${f(j.bed, 4)} m/s`); }

console.log(fails ? `\n${fails} CHECK(S) FAILED` : '\nAll checks passed');
process.exit(fails ? 1 : 0);
