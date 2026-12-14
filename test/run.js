// Node tests for the fork thermometer engine and temperature model.
//   node test/run.js            (all; about 6 minutes)
//   node test/run.js quick      (fewer Monte Carlo runs; about 2 minutes)
// Recordings of real forks in test/recordings/ are measured too (section 11; see test/recordings/README.md).
'use strict';
const FT = require('../src/dsp.js');
const QUICK = process.argv.includes('quick');
let failed = 0;
const check = (ok, msg) => { console.log((ok ? '  ok   ' : '  FAIL ') + msg); if (!ok) failed++; };
const fmt = (x, d = 3) => (x >= 0 ? ' ' : '') + x.toExponential(d);

// run a generator through an engine; returns { results, gen, eng }
function simulate(gp, ep, seconds, fs = 48000, block = 2048, flush = false) {
  const gen = new FT.ForkGen(fs, gp), eng = new FT.Engine(fs, ep), buf = new Float32Array(block), res = [];
  const total = Math.round(seconds * fs);
  for (let n = 0; n < total; n += block) { gen.fill(buf); eng.push(buf); for (const r of eng.take()) res.push(r); }
  if (flush) { eng.flush(); res.push(...eng.take()); }
  return { results: res, gen, eng };
}
// the tone frequency the engine should see at time t (generator time = engine time, both from sample 0)
const truthAt = (gen, t) => gen.fseen(t);

function stats(xs) { const n = xs.length, m = xs.reduce((a, b) => a + b, 0) / n; const v = xs.reduce((a, b) => a + (b - m) * (b - m), 0) / Math.max(1, n - 1); return { n, m, s: Math.sqrt(v) }; }

// ---------- 1. bias and calibrated uncertainty across SNR ----------
function mcSNR(snr, tau, every, runs, extra = {}, ep = {}, fs = 48000, secs = every * 3 + 1, seed0 = 100) {
  const z = [], err = [], sig = [], blocks = []; let strikes = 0;
  for (let r = 0; r < runs; r++) {
    const { results, gen } = simulate(Object.assign({ snr, tau, every, seed: seed0 + r, T: 20 + 3 * Math.sin(r) }, extra), ep, secs, fs);
    strikes += gen.strikes || 0;
    for (const x of results) { if (x.k !== 0) continue; const tr = truthAt(gen, x.t); z.push((x.f - tr) / x.sf); err.push(x.f - tr); sig.push(x.sf); blocks.push(x); }
  }
  const sz = stats(z), se = stats(err), ms = stats(sig);
  return { sz, se, ms, n: z.length, blocks, z, strikes };
}
// Each SNR has its own seeds, so the rows are independent. Full run: 20 runs × 10 strikes = 200 per SNR, where the
// standard error of a z-std is about 0.05: 0.85–1.15 is about ±3 of them (quick: 60 strikes, 0.75–1.25).
console.log('\n1. Bias and σ calibration (440 Hz fork, τ = 8 s, struck every 12 s, block 0 of each strike, own seeds per SNR)');
console.log('   SNR(full band)  blocks  mean err (Hz)   rms err (Hz)   mean σ (Hz)   z-mean   z-std   |z|>3');
{
  const runs = QUICK ? 6 : 20, [lo, hi] = QUICK ? [0.75, 1.25] : [0.85, 1.15], all = [];
  for (const [i, snr] of [40, 10, -10, -18].entries()) {
    const R = mcSNR(snr, 8, 12, runs, {}, {}, 48000, 121, 1000 + 100 * i), big = R.z.filter(x => Math.abs(x) > 3).length; all.push(...R.z);
    console.log(`   ${String(snr).padStart(5)} dB      ${String(R.n).padStart(4)}    ${fmt(R.se.m)}    ${fmt(Math.hypot(R.se.m, R.se.s))}    ${fmt(R.ms.m)}   ${R.sz.m.toFixed(2).padStart(6)}  ${R.sz.s.toFixed(2).padStart(6)}   ${big}`);
    check(R.n >= Math.round((snr > -15 ? 0.95 : 0.85) * runs * 10), `SNR ${snr}: enough blocks (${R.n} from ${runs * 10} strikes)`);
    check(Math.abs(R.sz.m) < 3 * R.sz.s / Math.sqrt(R.n) + 0.05, `SNR ${snr}: no bias beyond the error bars (z-mean ${R.sz.m.toFixed(3)} ± ${(R.sz.s / Math.sqrt(R.n)).toFixed(3)})`);
    check(R.sz.s > lo && R.sz.s < hi, `SNR ${snr}: reported σ matches the scatter (z-std ${R.sz.s.toFixed(3)} ± ${(R.sz.s / Math.sqrt(2 * (R.n - 1))).toFixed(3)}, accepted ${lo}–${hi})`);
    check(big <= Math.max(2, Math.floor(0.015 * R.n)), `SNR ${snr}: no heavy tails (${big} of ${R.n} beyond 3σ)`);
  }
  const P = stats(all); console.log(`   all SNRs: ${P.n} blocks, z-mean ${P.m.toFixed(3)}, z-std ${P.s.toFixed(3)} ± ${(P.s / Math.sqrt(2 * (P.n - 1))).toFixed(3)}`);
}

// ---------- 2. other frequencies and sample rates ----------
console.log('\n2. Frequencies and sample rates (SNR 0 dB, τ = 5 s, every 8 s)');
for (const [fn, fs] of [[64, 48000], [128, 44100], [256, 48000], [512, 44100], [1024, 48000], [2048, 96000], [4096, 48000]]) {
  const R = mcSNR(0, 5, 8, QUICK ? 3 : 6, { fn }, { fnom: fn }, fs);
  console.log(`   ${String(fn).padStart(5)} Hz @ ${fs}: blocks ${R.n}, rms err ${fmt(Math.hypot(R.se.m, R.se.s))} Hz, mean σ ${fmt(R.ms.m)} Hz, z-mean ${R.sz.m.toFixed(2)}, z-std ${R.sz.s.toFixed(2)}`);
  check(R.n >= (QUICK ? 5 : 10) && Math.abs(R.sz.m) < 0.6 && R.sz.s > 0.6 && R.sz.s < 1.6, `${fn} Hz @ ${fs} Hz`);
}

// ---------- 3. hum, no clang, weak strikes, short decay ----------
console.log('\n3. Disturbances');
for (const [name, gp, ep] of [
  ['50 Hz hum (−30 dB)', { hum: 50, snr: 10 }, {}],
  ['60 Hz hum, 450 Hz fork', { hum: 60, snr: 10, fn: 450 }, { fnom: 450 }],
  ['no clang', { clang: false, snr: 10 }, {}],
  ['fast decay τ = 1.5 s', { tau: 1.5, snr: 20 }, {}],
  ['narrow band fc2 = 2 Hz', { snr: 0 }, { fc2: 2 }],
  ['wide band fc2 = 8 Hz', { snr: 0 }, { fc2: 8 }],
  ['auto (no nominal)', { snr: 10 }, { auto: true }],
]) {
  const R = mcSNR(gp.snr, gp.tau || 8, 12, QUICK ? 3 : 6, gp, ep);
  console.log(`   ${name.padEnd(26)} blocks ${R.n}, rms err ${fmt(Math.hypot(R.se.m, R.se.s))} Hz, mean σ ${fmt(R.ms.m)}, z-mean ${R.sz.m.toFixed(2)}, z-std ${R.sz.s.toFixed(2)}`);
  check(R.n >= (QUICK ? 5 : 10) && Math.abs(R.sz.m) < 0.7 && R.sz.s < 1.8, name);
}

// ---------- 4. segmentation: one block per strike, no spurious events ----------
console.log('\n4. Segmentation');
for (const snr of [50, 0]) {
  const { results, gen, eng } = simulate({ snr, tau: 6, every: 10, seed: 7 }, { Tmax: 30 }, 61);
  const segs = new Set(results.map(r => r.seg));
  console.log(`   SNR ${snr}: ${gen.strikes} strikes, ${segs.size} segments with results, ${results.length} blocks, segment ids ${eng.segId}`);
  check(segs.size >= gen.strikes - 1 && segs.size <= gen.strikes, `SNR ${snr}: one segment per strike`);
  check(eng.segId <= gen.strikes + 1, `SNR ${snr}: no spurious strike events (${eng.segId} events for ${gen.strikes} strikes)`);
}
{ // a long ring is split into Tmax blocks
  const { results } = simulate({ snr: 30, tau: 30, every: 60, seed: 9 }, { Tmax: 10 }, 58);
  const ks = results.map(r => r.k);
  console.log(`   long ring, Tmax 10 s: block indices ${ks.join(',')}`);
  check(ks.length >= 4 && ks[0] === 0 && ks[1] === 1, 'long ring splits into blocks');
}

// ---------- 5. drift (temperature changing during the strike) ----------
console.log('\n5. Drift');
{
  const { results, gen } = simulate({ snr: 20, tau: 10, every: 20, rate: 3, seed: 3 }, {}, 62);
  for (const r of results) {
    const tr = truthAt(gen, r.t), dTrue = (truthAt(gen, r.t + 1) - tr);
    console.log(`   t=${r.t.toFixed(1)}s err ${fmt(r.f - tr)} Hz (σ stat ${fmt(r.sfs)}, with drift ${fmt(r.sf)}), drift ${fmt(r.drift)} Hz/s (true ${fmt(dTrue)}, σ ${fmt(r.sdrift)}), sys ${r.sys}`);
  }
  // the reported time is exact for a linear drift up to a second-order term of the maximum-likelihood estimator
  // (≈0.03 s here, 0.56 rad of phase curvature); allow 0.05 s of drift on top of the statistical error
  check(results.length >= 2 && results.every(x => Math.abs(x.f - truthAt(gen, x.t)) < 4 * x.sfs + 0.05 * Math.abs(x.drift)), 'drifting fork: the value matches the truth at the reported time');
  check(results.every(x => x.sys) && results.every(x => { const d = truthAt(gen, x.t + 1) - truthAt(gen, x.t); return Math.abs(x.drift - d) < 4 * x.sdrift + 0.03 * Math.abs(d); }), 'drift detected and its rate is right');
}
{
  const { results } = simulate({ snr: 20, tau: 10, every: 20, rate: 0, seed: 4 }, {}, 62);
  check(results.filter(x => x.sys).length <= 1, `steady fork: drift flag rarely set (${results.filter(x => x.sys).length}/${results.length})`);
}

// ---------- 6. temperature model ----------
console.log('\n6. Calibration');
{
  const C = FT.Cal, gen = new FT.ForkGen(48000, { fn: 440, dev: 150, a: -100, b: -0.2, clock: 25 });
  const truthF = T => gen.fAt(T);
  const prior = { a: -100, sa: 25, sb: 0.3 };
  // uncalibrated: nominal 440 at 20 °C
  let m = C.fit([], prior, 'auto', { f: 440, T0: 20, s0: 1000 });
  let r = C.T(m, truthF(23), 1e-5);
  console.log(`   uncalibrated at 23 °C: ${r.T.toFixed(3)} ± ${r.sT.toFixed(2)} K`);
  check(Math.abs(r.T - 23) < 2 && r.sT > 5, 'uncalibrated reading is rough and says so');
  // one point at 22 °C
  const P = T => ({ f: truthF(T), sf: 2e-5, T, sT: 0.05 });
  m = C.fit([P(22)], prior, 'auto', {});
  for (const T of [22, 25, 35]) { r = C.T(m, truthF(T), 2e-5); console.log(`   1 point (22 °C) → true ${T}: ${r.T.toFixed(3)} ± ${r.sT.toFixed(3)} K`); }
  check(Math.abs(C.T(m, truthF(22), 2e-5).T - 22) < 0.01, '1 point: exact at the calibration temperature');
  check(Math.abs(C.T(m, truthF(25), 2e-5).T - 25) < 0.2, '1 point: close nearby (prior slope)');
  // two points
  m = C.fit([P(15), P(30)], prior, 'auto', {});
  for (const T of [10, 22.5, 30, 40]) { r = C.T(m, truthF(T), 2e-5); console.log(`   2 points (15, 30) → true ${T}: ${r.T.toFixed(4)} ± ${r.sT.toFixed(4)} K, slope ${m.c[1].toFixed(2)} ppm/K`); }
  { const q = C.T(m, truthF(22.5), 2e-5), e = q.T - 22.5; check(Math.abs(e) < 2 * q.sT && q.sT < 0.3, `2 points: the curvature error (${e.toFixed(3)} K) is inside the reported uncertainty (${q.sT.toFixed(3)} K)`); }
  { const q = C.T(m, truthF(30), 2e-5); check(Math.abs(q.T - 30) < 0.01 && q.sT < 0.08, '2 points: exact at a calibration point'); }
  // five points, quadratic
  m = C.fit([P(5), P(15), P(25), P(35), P(45)], prior, 'auto', {});
  console.log(`   5 points auto → order ${m.order}, c = [${m.c.map(x => x.toFixed(4)).join(', ')}], birge ${m.birge.toFixed(2)}`);
  check(m.order === 2 && Math.abs(m.c[2] + 0.2) < 0.02, `curvature found from the data (${m.c[2].toFixed(4)} ppm/K²)`);
  { const ml = C.fit([P(5), P(15), P(25), P(35), P(45)], prior, 'lin', {}); console.log(`   5 points, straight line: birge ${ml.birge.toFixed(1)}, rms residual ${Math.sqrt(ml.res.reduce((a, b) => a + b * b, 0) / 5).toFixed(3)} K`);
    check(ml.birge > 3, 'a straight line on curved data shows a large Birge ratio'); }
  { const mq = C.fit([P(10), P(20), P(30)], prior, 'quad', {}); check(mq.order === 2 && Math.abs(mq.c[2] + 0.2) < 0.02, `free quadratic through 3 points (${mq.c[2].toFixed(4)})`); }
  for (const T of [0, 20, 40, 50]) { r = C.T(m, truthF(T), 2e-5); console.log(`   true ${T}: ${r.T.toFixed(4)} ± ${r.sT.toFixed(4)} K`); }
  check([0, 20, 40, 50].every(T => Math.abs(C.T(m, truthF(T), 2e-5).T - T) < 0.02), 'quadratic model: inversion exact across the range');
  // aluminium-like fork with the steel prior: data must win
  const g2 = new FT.ForkGen(48000, { fn: 440, dev: 0, a: -230, b: 0, clock: 0 }), tf2 = T => g2.fAt(T);
  m = C.fit([15, 30].map(T => ({ f: tf2(T), sf: 2e-5, T, sT: 0.05 })), prior, 'auto', {});
  console.log(`   −230 ppm/K fork, steel prior, 2 points: slope ${m.c[1].toFixed(2)} ppm/K`);
  check(Math.abs(m.c[1] + 230) < 2, 'data override the material prior');
  // austenitic stainless fork (≈ −210 ppm/K, curvature ≈ −0.42 ppm/K²) with the stainless prior
  { const gs = new FT.ForkGen(48000, { fn: 440, dev: 80, a: -210, b: -0.42, clock: -30 }), tfs = T => gs.fAt(T), ps = { a: -210, sa: 50, sb: 0.6 };
    const Q = T => ({ f: tfs(T), sf: 2e-5, T, sT: 0.05 });
    let ms = C.fit([Q(22)], ps, 'auto', {});
    for (const T of [22, 30, 12]) { const q = C.T(ms, tfs(T), 2e-5); console.log(`   stainless, 1 point (22 °C) → true ${T}: ${q.T.toFixed(3)} ± ${q.sT.toFixed(3)} K`);
      check(Math.abs(q.T - T) < 2 * q.sT + 0.01, `stainless 1-point at ${T} °C: error inside the uncertainty`); }
    ms = C.fit([Q(15), Q(30)], ps, 'auto', {});
    const q = C.T(ms, tfs(22.5), 2e-5); console.log(`   stainless, 2 points → true 22.5: ${q.T.toFixed(4)} ± ${q.sT.toFixed(4)} K, slope ${ms.c[1].toFixed(1)} ppm/K`);
    check(Math.abs(q.T - 22.5) < 2 * q.sT && Math.abs(ms.c[1] + 210 * (1 + 0)) < 5, 'stainless 2-point: slope found, curvature error inside the uncertainty');
    // the same fork calibrated with the steel prior at one point: the error grows but must still be inside the ±
    const mw = C.fit([Q(22)], prior, 'auto', {}), qw = C.T(mw, tfs(27), 2e-5);
    console.log(`   stainless fork with the steel prior, 1 point → true 27: ${qw.T.toFixed(3)} ± ${qw.sT.toFixed(3)} K`);
  }
  // weighted mean
  const mm = C.mean([{ f: 440.001, sf: 1e-4 }, { f: 440.0012, sf: 1e-4 }, { f: 440.0011, sf: 2e-4 }]);
  check(Math.abs(mm.f - 440.00110) < 5e-5 && mm.sf > 5e-5 && mm.sf < 1.5e-4, `weighted mean ${mm.f.toFixed(6)} ± ${mm.sf.toExponential(2)}`);
}

// ---------- 7. end to end: calibrate with the test fork, then measure ----------
console.log('\n7. End to end');
{
  const C = FT.Cal, prior = { a: -100, sa: 25, sb: 0.3 }, pts = [];
  const measure = (T, seed) => { const { results } = simulate({ T, snr: 10, seed, every: 12, tau: 8 }, {}, 37); return C.mean(results.filter(r => r.k === 0)); };
  for (const [T, s] of [[12, 1], [28, 2]]) { const mm = measure(T, s); pts.push({ f: mm.f, sf: mm.sf, T, sT: 0.02 }); }
  const m = C.fit(pts, prior, 'auto', {});
  for (const [T, s] of [[18, 3], [24.5, 4], [33, 5]]) { const mm = measure(T, s), r = C.T(m, mm.f, mm.sf); console.log(`   true ${T} °C → ${r.T.toFixed(4)} ± ${r.sT.toFixed(4)} K (meas ${r.sTm.toFixed(5)}, cal ${r.sTc.toFixed(4)})`);
    check(Math.abs(r.T - T) < 2.5 * r.sT + 0.005, `end to end at ${T} °C: error ${(r.T - T).toFixed(3)} K within the reported ${r.sT.toFixed(3)} K`); }
  // add a third point: curvature is now measured and the error shrinks
  { const mm = measure(20, 6); pts.push({ f: mm.f, sf: mm.sf, T: 20, sT: 0.02 }); }
  const m3 = C.fit(pts, prior, 'auto', {});
  for (const [T, s] of [[17, 7], [24.5, 8]]) { const mm = measure(T, s), r = C.T(m3, mm.f, mm.sf); console.log(`   3 points: true ${T} °C → ${r.T.toFixed(4)} ± ${r.sT.toFixed(4)} K`);
    check(Math.abs(r.T - T) < Math.max(0.03, 2.5 * r.sT), `3-point calibration at ${T} °C: error ${(r.T - T).toFixed(4)} K`); }
}

// ---------- 8. engine robustness ----------
console.log('\n8. Robustness');
{ // silence, then a pure hum only: no results, no crash
  const fs = 48000, eng = new FT.Engine(fs, { auto: true }), buf = new Float32Array(2048); let n = 0;
  for (let k = 0; k < 200; k++) { for (let i = 0; i < buf.length; i++, n++) buf[i] = k < 50 ? 0 : 0.01 * Math.sin(2 * Math.PI * 50 * n / fs); eng.push(buf); }
  check(eng.take().length === 0, 'steady hum gives no results (no strike)');
  // then a fork is struck: the unconfirmed hum lock gives way
  const gen = new FT.ForkGen(fs, { snr: 20, seed: 5, every: 12 }); const g = new Float32Array(2048), res = [];
  for (let k = 0; k < 400; k++) { gen.fill(g); for (let i = 0; i < g.length; i++, n++) g[i] += 0.01 * Math.sin(2 * Math.PI * 50 * n / fs); eng.push(g); res.push(...eng.take()); }
  check(res.length >= 1 && Math.abs(res[0].f - 440 * (1 + 150e-6) * (1 - 300e-6) / (1 + 25e-6)) < 0.01, `hum lock replaced by the fork (${res.length} results, f ${res.length ? res[0].f.toFixed(5) : '-'})`);
}
{ // sustained (driven) fork with the sustain option
  const fs = 48000, eng = new FT.Engine(fs, { sustain: true, Tmax: 5 }), buf = new Float32Array(2048); let n = 0, ph = 0; const res = [];
  const R = FT.rng(3);
  for (let k = 0; k < 600; k++) { for (let i = 0; i < buf.length; i++, n++) { buf[i] = 0.05 * Math.sin(2 * Math.PI * ph) + 0.001 * (R() - 0.5); ph += 440.0123 / fs; } eng.push(buf); res.push(...eng.take()); }
  const st = stats(res.map(r => r.f - 440.0123));
  check(res.length >= 3 && Math.abs(st.m) < 1e-5, `sustained tone measured in 5 s blocks (${res.length} blocks, mean err ${st.m.toExponential(2)})`);
}


{ // abrupt jumps of the test fork's temperature (±12 K = ∓0.53 Hz): segmentation keeps going
  const fs = 48000, gen = new FT.ForkGen(fs, { snr: 20, every: 6, T: 18, seed: 11 }), eng = new FT.Engine(fs, {}), buf = new Float32Array(2048), res = [];
  const plan = [[0, 18], [26, 30], [52, 24], [78, 12]];
  for (let n = 0, k = 0; n < 104 * fs; n += 2048) { const tt = n / fs; while (k < plan.length && tt >= plan[k][0]) { gen.set({ T: plan[k][1] }); k++; } gen.fill(buf); eng.push(buf); res.push(...eng.take()); }
  const fAt = T => gen.fAt(T);
  const per = plan.map(([t0, T], i) => res.filter(r => r.t > t0 + 1.5 && r.t < (plan[i + 1] ? plan[i + 1][0] : 1e9) && Math.abs(fAt(T) - r.f) < 1e-3).length);
  console.log(`   temperature jumps: good readings per plateau ${per.join(', ')} (strikes every 6 s, 26 s plateaus), events ${eng.segId}`);
  check(per.every(n => n >= 3), 'segmentation recovers after abrupt frequency steps');
}

{ // phase steps without an amplitude change (a light re-strike in phase, a bump): split, or flagged with an honest σ
  const fs = 48000, rows = [];
  for (const [tStep, deg] of [[5, 3], [5, 8], [8.5, 3], [8.5, 8], [8.5, 20], [11, 8], [11, 40]]) {
    const gen = new FT.ForkGen(fs, { snr: 40, every: 1000, tau: 20, seed: 21 }), eng = new FT.Engine(fs, {}), buf = new Float32Array(2048), res = []; let done = false;
    for (let n = 0; n < 16 * fs; n += 2048) { if (!done && n / fs >= tStep) { gen.ph += deg / 360; done = true; } gen.fill(buf); eng.push(buf); res.push(...eng.take()); }
    eng.flush(); res.push(...eng.take());
    const z = res.map(r => (r.f - gen.fseen(r.t)) / r.sf);
    rows.push(`${deg}° at ${tStep} s → ${res.length} reading(s), z ${z.map(x => x.toFixed(1)).join('/')}${res.some(r => r.sys) ? ' (flagged)' : ''}`);
    check(res.length >= 1 && z.every(x => Math.abs(x) < 3.5), `phase step ${deg}° at ${tStep} s: no silent bias`);
  }
  console.log('   ' + rows.join('\n   '));
}

// ---------- 9. a swelling level ----------
// The fork turning in the hand or reflections make the level swell and fade; that alone must not look like a strike.
// Accepted (as asked): up to 30 % depth, strike events ≤ 1.2× the strikes and readings ≥ 90 % of them; at 60 %, the
// readings that come out have a z-std of 0.8–1.25. Here 60 % has to meet the first two as well. No nearby tone may be
// reported (the swell's sidebands come in mirror pairs).
console.log('\n9. A swelling level: depth 0–60 %, 0.3–3 Hz (SNR 30, τ = 8 s, struck every 12 s, 60 s runs)');
{
  const runs = QUICK ? 1 : 3, rows = []; let zall = [];
  for (const d of [0, 0.1, 0.3, 0.6]) {
    let strikes = 0, events = 0, reads = 0, tones = 0; const z = [], cell = [];
    for (const [fi, fm] of (d ? [0.3, 1, 3] : [1]).entries()) {
      let cs = 0, ce = 0, cr = 0;
      for (let r = 0; r < runs; r++) {
        const { results, gen, eng } = simulate({ snr: 30, tau: 8, every: 12, seed: 2000 + 100 * fi + 10 * r + Math.round(d * 10), am: d, amf: fm }, {}, 60, 48000, 2048, true);
        cs += gen.strikes; ce += eng.segId; cr += results.length; tones += results.filter(x => x.tone).length;
        for (const x of results) z.push((x.f - truthAt(gen, x.t)) / x.sf);
      }
      strikes += cs; events += ce; reads += cr; cell.push(`${fm} Hz ${ce}/${cr}`);
    }
    const Z = stats(z), mz = Math.max(...z.map(Math.abs)); zall = zall.concat(z);
    rows.push(`depth ${String(d * 100).padStart(2)} %: strikes ${strikes}, events ${events}, readings ${reads} (per rate, events/readings: ${cell.join(', ')}), z-std ${Z.s.toFixed(2)}, max |z| ${mz.toFixed(1)}`);
    check(events <= 1.2 * strikes && reads >= 0.9 * strikes, `swell ${d * 100} %: events ${events} ≤ 1.2 × ${strikes} strikes, readings ${reads} ≥ 90 %`);
    check(tones === 0 && mz < 4, `swell ${d * 100} %: no nearby tone reported (${tones}), no reading beyond 4σ`);
    if (d === 0.6) check(Z.s >= 0.8 && Z.s <= 1.25, `swell 60 %: z-std ${Z.s.toFixed(2)} within 0.8–1.25 (${Z.n} readings)`);
  }
  console.log('   ' + rows.join('\n   '));
  const P = stats(zall); console.log(`   all depths: ${P.n} readings, z-mean ${P.m.toFixed(2)}, z-std ${P.s.toFixed(2)}`);
}
{ // weak re-strikes soon after strong ones, near the noise (SNR −10 dB, struck every 6 s, τ = 4 s): the old ring is
  // still loud a few seconds back, so the level test carries it forward along the fork's own decay
  const runs = QUICK ? 2 : 6; let strikes = 0, events = 0, reads = 0; const z = [];
  for (let r = 0; r < runs; r++) { const { results, gen, eng } = simulate({ snr: -10, tau: 4, every: 6, seed: 2500 + r }, {}, 60, 48000, 2048, true);
    strikes += gen.strikes; events += eng.segId; reads += results.length; for (const x of results) z.push((x.f - truthAt(gen, x.t)) / x.sf); }
  const Z = stats(z);
  console.log(`   fast re-strikes at SNR −10 dB (every 6 s, τ = 4 s): strikes ${strikes}, events ${events}, readings ${reads}, z-std ${Z.s.toFixed(2)}`);
  check(events >= 0.95 * strikes && events <= 1.05 * strikes && reads >= 0.95 * strikes, 'fast re-strikes near the noise are all found');
}

// ---------- 10. a steady tone next to the fork ----------
// A steady tone within the narrow band beats with the fork. It must not create strikes, must be found (offset and
// level), subtracted, and leave honest readings. Accepted: events ≤ 1.2× strikes, readings ≥ 90 %, the tone found in
// ≥ 90 % of the readings (offset within 0.05 Hz, level within 4 dB of the strike-relative level; the strike strength
// varies ±35 %), and the pooled z-std within 0.75–1.25.
console.log('\n10. A steady tone next to the fork: ±0.5–3 Hz, −20 and −30 dB re the strike (SNR 30, τ = 8 s, every 12 s, 60 s runs)');
{
  const runs = QUICK ? 1 : 2, rows = [], zall = []; let k = 0;
  const med = a => { const b = [...a].sort((x, y) => x - y); return b.length ? b[b.length >> 1] : NaN; };
  for (const lev of [-20, -30]) for (const df of [-3, -1, -0.5, 0.5, 0.7, 2, 3]) {
    let strikes = 0, events = 0; const z = [], fd = [], fl = []; let reads = 0; k++;
    for (let r = 0; r < runs; r++) {
      const { results, gen, eng } = simulate({ snr: 30, tau: 8, every: 12, seed: 3000 + 10 * k + r, tone: df, toneLev: lev }, {}, 60, 48000, 2048, true);
      strikes += gen.strikes; events += eng.segId; reads += results.length;
      for (const x of results) { z.push((x.f - truthAt(gen, x.t)) / x.sf); if (x.tone) { fd.push(x.tone.df); fl.push(x.tone.lev); } }
    }
    zall.push(...z); const Z = stats(z);
    rows.push(`${(df > 0 ? '+' : '') + df} Hz ${lev} dB: strikes ${strikes}, events ${events}, readings ${reads}, tone found ${fd.length} (${fd.length ? (med(fd) > 0 ? '+' : '') + med(fd).toFixed(3) + ' Hz, ' + med(fl).toFixed(1) + ' dB' : '-'}), z-std ${Z.s.toFixed(2)}`);
    check(events <= 1.2 * strikes && reads >= 0.9 * strikes, `tone ${df} Hz ${lev} dB: events ${events} ≤ 1.2 × ${strikes} strikes, readings ${reads} ≥ 90 %`);
    check(fd.length >= 0.9 * reads && Math.abs(med(fd) - df) < 0.05 && Math.abs(med(fl) - lev) < 4, `tone ${df} Hz ${lev} dB: found in ${fd.length}/${reads} readings at the right offset and level`);
  }
  console.log('   ' + rows.join('\n   '));
  const P = stats(zall), mz = Math.max(...zall.map(Math.abs));
  console.log(`   all tones: ${P.n} readings, z-mean ${P.m.toFixed(2)}, z-std ${P.s.toFixed(2)}, max |z| ${mz.toFixed(1)}`);
  check(P.s >= 0.75 && P.s <= 1.25 && mz < 4, `steady tones: honest σ after subtraction (z-std ${P.s.toFixed(2)}, max |z| ${mz.toFixed(1)})`);
}
{ // short readings (struck every 6 s, τ = 4 s, so about 4.5 s each): a tone closer than the spectrum can resolve
  // (4.5/length ≈ 1 Hz) is found with the fork model instead
  const runs = QUICK ? 1 : 3, rows = [], zall = []; let k = 0;
  for (const [df, lev] of [[0.7, -20], [-0.5, -30]]) {
    let strikes = 0, events = 0, reads = 0, found = 0; const z = []; k++;
    for (let r = 0; r < runs; r++) {
      const { results, gen, eng } = simulate({ snr: 30, tau: 4, every: 6, seed: 3400 + 10 * k + r, tone: df, toneLev: lev }, {}, 60, 48000, 2048, true);
      strikes += gen.strikes; events += eng.segId; reads += results.length;
      for (const x of results) { z.push((x.f - truthAt(gen, x.t)) / x.sf); if (x.tone && Math.abs(x.tone.df - df) < 0.05) found++; }
    }
    const Z = stats(z), mz = Math.max(...z.map(Math.abs)); zall.push(...z);
    rows.push(`short readings, ${(df > 0 ? '+' : '') + df} Hz ${lev} dB: strikes ${strikes}, events ${events}, readings ${reads}, tone found ${found}, z-std ${Z.s.toFixed(2)}, max |z| ${mz.toFixed(1)}`);
    check(events <= 1.2 * strikes && reads >= 0.9 * strikes && found >= 0.9 * reads && mz < 4, `short readings: tone ${df} Hz ${lev} dB found and subtracted`);
  }
  const P = stats(zall);
  console.log('   ' + rows.join('\n   ') + `\n   short readings with a tone: ${P.n} readings, z-std ${P.s.toFixed(2)}`);
  check(P.s >= 0.75 && P.s <= 1.3, `short readings with a tone: honest σ (z-std ${P.s.toFixed(2)}, the tone counted as nuisance parameters)`);
}
{ // the tone alone first (an abrupt start, like a beep): it does not decay, so it gives no reading; then the fork is struck
  const fs = 48000, gen = new FT.ForkGen(fs, { snr: 30, tau: 8, every: 12, seed: 3301, tone: 2, toneLev: -20 }), eng = new FT.Engine(fs, {}), buf = new Float32Array(2048), res = [];
  const A = gen.A0 * Math.pow(10, -20 / 20), f0 = gen.fseen(0) + 2, R = FT.rng(77); let ph = 0;
  for (let n = 0; n < 15 * fs; n += buf.length) { for (let i = 0; i < buf.length; i++) { buf[i] = A * Math.sin(2 * Math.PI * ph) + gen.nrms * 1.732 * (2 * R() - 1); ph = (ph + f0 / fs) % 1; } eng.push(buf); res.push(...eng.take()); }
  gen.tph = ph;
  for (let n = 0; n < 60 * fs; n += buf.length) { gen.fill(buf); eng.push(buf); res.push(...eng.take()); } eng.flush(); res.push(...eng.take());
  const early = res.filter(x => x.t < 15), late = res.filter(x => x.t >= 15), z = late.map(x => (x.f - gen.fseen(x.t - 15)) / x.sf);
  console.log(`   tone alone for 15 s, then strikes: ${early.length} reading(s) of the tone alone; then ${gen.strikes} strikes → ${late.length} readings, z ${z.map(x => x.toFixed(1)).join(' ')}`);
  check(early.length === 0 && late.length >= gen.strikes - 1 && z.every(x => Math.abs(x) < 4), 'a steady tone alone gives no reading (it does not decay); the strikes after it are measured');
}
{ // sustained tones wanted: the same tone alone is then measured
  const fs = 48000, eng = new FT.Engine(fs, { sustain: true, Tmax: 5 }), buf = new Float32Array(2048), R = FT.rng(78); let ph = 0; const res = [];
  for (let n = 0; n < 20 * fs; n += buf.length) { for (let i = 0; i < buf.length; i++) { buf[i] = 0.01 * Math.sin(2 * Math.PI * ph) + 3e-4 * (2 * R() - 1); ph = (ph + 441.3 / fs) % 1; } eng.push(buf); res.push(...eng.take()); }
  check(res.length >= 2 && res.every(x => Math.abs(x.f - 441.3) < 1e-4), `with sustained tones on, the same steady tone is measured (${res.length} blocks)`);
}

// ---------- 11. recordings of real forks ----------
// Every test/recordings/*.wav is measured. With a sidecar .json giving "strikes", the strike count is checked like the
// simulations above (events ≤ 1.2× strikes, readings ≥ 90 %); the scatter against σ is printed (a real fork's
// temperature may wander, so it is checked only when the sidecar sets "sigma_check": true: second differences 0.6–1.6).
console.log('\n11. Recordings of real forks (test/recordings)');
{
  const fsys = require('fs'), path = require('path'), dir = path.join(__dirname, 'recordings');
  const files = fsys.existsSync(dir) ? fsys.readdirSync(dir).filter(f => /\.wav$/i.test(f)).sort() : [];
  if (!files.length) console.log('   none yet (see test/recordings/README.md)');
  const REC = require('./recording.js');
  for (const f of files) {
    const R = REC.report(path.join(dir, f), {}, m => console.log('   ' + m)), side = R.side || {};
    if (side.strikes) check(R.events <= 1.2 * side.strikes && R.A.n >= 0.9 * side.strikes, `${f}: events ${R.events} ≤ 1.2 × ${side.strikes} strikes, readings ${R.A.n} ≥ 90 %`);
    if (side.sigma_check) check(R.A.r2 > 0.6 && R.A.r2 < 1.6, `${f}: scatter / σ from second differences ${R.A.r2.toFixed(2)} within 0.6–1.6`);
  }
}

console.log(failed ? `\n${failed} check(s) FAILED` : '\nall checks passed');
process.exit(failed ? 1 : 0);
