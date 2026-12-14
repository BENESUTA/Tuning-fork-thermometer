// Measure a recording of a real fork with the same engine as the page, and compare the scatter of the readings
// with the 1σ the engine reports.
//
//   node test/recording.js <file.wav> [--fnom 440] [--range 3] [--skip 1] [--tmax 30] [--fc2 4] [--sustain]
//
// Reads WAV (16/24/32-bit PCM or 32/64-bit float, any channel count; mixed to mono). Settings come, in this order of
// precedence, from the command line, a sidecar <file>.json next to the recording, and the comment the page writes into
// its own recordings (LIST/INFO ICMT). See test/recordings/README.md.
//
// Scatter against σ, three ways (each should be ≈ 1 if σ is honest and the fork's temperature stays put):
//   successive differences  (f[i+1] − f[i]) / √(σ[i+1]² + σ[i]²)            — blind to slow drift
//   second differences      (f[i+1] − 2f[i] + f[i−1]) / √(σ[i+1]² + 4σ[i]² + σ[i−1]²) — blind to a steady drift too
//   quadratic in time       √(χ² / (n − 3)) after a weighted fit of a + b·t + c·t²
'use strict';
const fs = require('fs'), path = require('path');
const FT = require('../src/dsp.js');

function readWav(file) {
  const b = fs.readFileSync(file);
  if (b.toString('ascii', 0, 4) !== 'RIFF' || b.toString('ascii', 8, 12) !== 'WAVE') throw new Error('not a RIFF/WAVE file');
  let o = 12, fmt = null, data = null; const info = {};
  while (o + 8 <= b.length) {
    const id = b.toString('ascii', o, o + 4), n = b.readUInt32LE(o + 4), s = o + 8;
    if (id === 'fmt ') fmt = { tag: b.readUInt16LE(s), ch: b.readUInt16LE(s + 2), fs: b.readUInt32LE(s + 4), align: b.readUInt16LE(s + 12), bits: b.readUInt16LE(s + 14),
      sub: n >= 40 ? b.readUInt16LE(s + 24) : 0 };
    else if (id === 'data') data = { s, n: Math.min(n, b.length - s) };
    else if (id === 'LIST' && b.toString('ascii', s, s + 4) === 'INFO') {
      for (let q = s + 4; q + 8 <= s + n;) { const k = b.toString('ascii', q, q + 4), m = b.readUInt32LE(q + 4); info[k] = b.toString('utf8', q + 8, q + 8 + m).replace(/\0+$/, ''); q += 8 + m + (m & 1); }
    }
    o = s + n + (n & 1);
  }
  if (!fmt || !data) throw new Error('missing fmt or data chunk');
  const tag = fmt.tag === 0xFFFE ? fmt.sub : fmt.tag, ch = fmt.ch, bps = fmt.bits / 8, frames = Math.floor(data.n / fmt.align), x = new Float32Array(frames);
  const rd = tag === 3 ? (bps === 4 ? q => b.readFloatLE(q) : q => b.readDoubleLE(q))
    : bps === 2 ? q => b.readInt16LE(q) / 32768 : bps === 3 ? q => b.readIntLE(q, 3) / 8388608 : bps === 4 ? q => b.readInt32LE(q) / 2147483648 : bps === 1 ? q => (b[q] - 128) / 128 : null;
  if (!rd || (tag !== 1 && tag !== 3)) throw new Error('unsupported WAV format ' + tag + ' / ' + fmt.bits + ' bit');
  for (let i = 0; i < frames; i++) { let v = 0; for (let c = 0; c < ch; c++) v += rd(data.s + i * fmt.align + c * bps); x[i] = v / ch; }
  let meta = null; if (info.ICMT) { try { meta = JSON.parse(info.ICMT); } catch (e) {} }
  return { x, fs: fmt.fs, ch, bits: fmt.bits, float: tag === 3, meta };
}

// run the engine over the samples; returns readings and the number of strike events
function measure(x, fs, ep) {
  const eng = new FT.Engine(fs, ep), res = [], B = 4096;
  for (let a = 0; a < x.length; a += B) { eng.push(x.subarray(a, Math.min(x.length, a + B))); res.push(...eng.take()); }
  eng.flush(); res.push(...eng.take());
  return { res, events: eng.segId };
}

function analyse(res) {
  const r = res.filter(e => e.ok), n = r.length, out = { n };
  if (!n) return out;
  const sf = r.map(e => e.sf).sort((a, b) => a - b); out.medSigma = sf[n >> 1];
  let sw = 0, swf = 0; for (const e of r) { const w = 1 / (e.sf * e.sf); sw += w; swf += w * e.f; } out.mean = swf / sw; out.sMean = Math.sqrt(1 / sw);
  const m = r.reduce((a, e) => a + e.f, 0) / n; out.std = n > 1 ? Math.sqrt(r.reduce((a, e) => a + (e.f - m) ** 2, 0) / (n - 1)) : NaN;
  const rms = a => a.length ? Math.sqrt(a.reduce((s, v) => s + v * v, 0) / a.length) : NaN;
  out.z1 = []; for (let i = 0; i + 1 < n; i++) out.z1.push((r[i + 1].f - r[i].f) / Math.hypot(r[i + 1].sf, r[i].sf));
  out.z2 = []; for (let i = 1; i + 1 < n; i++) out.z2.push((r[i + 1].f - 2 * r[i].f + r[i - 1].f) / Math.sqrt(r[i + 1].sf ** 2 + 4 * r[i].sf ** 2 + r[i - 1].sf ** 2));
  out.r1 = rms(out.z1); out.r2 = rms(out.z2);
  if (n >= 5) { // weighted fit a + b·t + c·t² (t in minutes from the middle)
    const t0 = (r[0].t + r[n - 1].t) / 2, A = [[0, 0, 0], [0, 0, 0], [0, 0, 0]], y = [0, 0, 0];
    for (const e of r) { const u = (e.t - t0) / 60, v = [1, u, u * u], w = 1 / (e.sf * e.sf); for (let i = 0; i < 3; i++) { y[i] += w * v[i] * e.f; for (let j = 0; j < 3; j++) A[i][j] += w * v[i] * v[j]; } }
    const c = solve3(A, y);
    if (c) { let chi = 0; for (const e of r) { const u = (e.t - t0) / 60; chi += ((e.f - c[0] - c[1] * u - c[2] * u * u) / e.sf) ** 2; } out.r3 = Math.sqrt(chi / (n - 3)); out.trend = c; }
  }
  return out;
}
function solve3(A, y) {
  const M = A.map((row, i) => row.concat([y[i]]));
  for (let c = 0; c < 3; c++) { let p = c; for (let r = c + 1; r < 3; r++) if (Math.abs(M[r][c]) > Math.abs(M[p][c])) p = r; if (!(Math.abs(M[p][c]) > 0)) return null; [M[c], M[p]] = [M[p], M[c]];
    for (let r = 0; r < 3; r++) if (r !== c) { const f = M[r][c] / M[c][c]; for (let k = c; k < 4; k++) M[r][k] -= f * M[c][k]; } }
  return [M[0][3] / M[0][0], M[1][3] / M[1][1], M[2][3] / M[2][2]];
}

// settings for a recording: command line > sidecar JSON > the page's own comment in the file
function settings(file, w, cli) {
  let side = {}; const sj = file.replace(/\.wav$/i, '') + '.json';
  if (fs.existsSync(sj)) { try { side = JSON.parse(fs.readFileSync(sj, 'utf8')); } catch (e) { throw new Error(sj + ': ' + e.message); } }
  const pm = w.meta || {}, ps = pm.settings || {}, pick = (k, d) => cli[k] != null ? cli[k] : side[k] != null ? side[k] : ps[k] != null ? ps[k] : pm[k] != null ? pm[k] : d;
  const fnom = +pick('fnom', 440), range = pick('range', 3);
  return { side, ep: { fnom, range: range === 'auto' ? 3 : +range, auto: range === 'auto', skip: +pick('skip', 1), Tmax: +pick('Tmax', 30), fc2: +pick('fc2', 4), sustain: !!pick('sustain', false) } };
}
const MAT = { steel: -100, ss304: -210, ss420: -125, al: -200 }; // ppm/K, as on the page

function report(file, cli = {}, log = console.log) {
  const w = readWav(file), S = settings(file, w, cli), { res, events } = measure(w.x, w.fs, S.ep), A = analyse(res);
  const mat = S.side.material || (w.meta && w.meta.material), a = +(S.side.a != null ? S.side.a : w.meta && w.meta.a != null ? w.meta.a : MAT[mat]), hzK = a ? S.ep.fnom * a * 1e-6 : null;
  log(`${path.basename(file)}: ${(w.x.length / w.fs).toFixed(1)} s, ${w.fs} Hz, ${w.ch} ch, ${w.bits}-bit${w.float ? ' float' : ''}; fork ${S.ep.fnom} Hz${mat ? ', ' + mat : ''}`);
  log(`  strike events ${events}${S.side.strikes ? ' (strikes noted: ' + S.side.strikes + ')' : ''}, readings ${A.n}`);
  if (!A.n) return { file, events, A, side: S.side, res };
  const mk = v => hzK ? ` (${(Math.abs(v / hzK) * 1000).toPrecision(2)} mK)` : '';
  log(`  mean ${A.mean.toFixed(7)} Hz ± ${A.sMean.toExponential(2)}; median σ ${A.medSigma.toExponential(2)} Hz${mk(A.medSigma)}; plain std ${fin(A.std) ? A.std.toExponential(2) + ' Hz' + mk(A.std) : '-'}`);
  log(`  scatter / σ:  successive differences ${f2(A.r1)} (${A.z1.length}),  second differences ${f2(A.r2)} (${A.z2.length}),  quadratic trend ${f2(A.r3)}`);
  if (A.trend) log(`  trend: ${(A.trend[1] * 1e3).toFixed(4)} mHz/min${hzK ? ' (' + (A.trend[1] / hzK * 1e3).toFixed(2) + ' mK/min)' : ''}`);
  return { file, events, A, side: S.side, res };
}
const fin = x => typeof x === 'number' && isFinite(x), f2 = x => fin(x) ? x.toFixed(2) : '-';

if (require.main === module) {
  const args = process.argv.slice(2), cli = {}, files = [];
  for (let i = 0; i < args.length; i++) { const a = args[i]; if (a === '--sustain') cli.sustain = true; else if (a.startsWith('--')) cli[{ tmax: 'Tmax' }[a.slice(2)] || a.slice(2)] = args[++i]; else files.push(a); }
  if (!files.length) { console.log('usage: node test/recording.js <file.wav> [--fnom 440] [--range 3|auto] [--skip 1] [--tmax 30] [--fc2 4] [--sustain]'); process.exit(2); }
  for (const f of files) {
    const R = report(f, cli), r = R.res.filter(e => e.ok);
    if (r.length) console.log('     #   time (s)   f (Hz)          σ (Hz)     SNR (dB)  notes            z to next');
    r.forEach((e, i) => console.log(`  ${String(i + 1).padStart(4)}  ${e.t.toFixed(1).padStart(8)}   ${e.f.toFixed(7)}   ${e.sf.toExponential(2)}  ${e.snr.toFixed(0).padStart(6)}    ${[e.k ? 'part ' + (e.k + 1) : '', e.step ? 'phase step' : e.sys ? 'drift' : '', e.tone ? 'tone ' + (e.tone.df > 0 ? '+' : '') + e.tone.df.toFixed(2) + ' Hz' : ''].filter(Boolean).join(', ').padEnd(16)} ${i < R.A.z1.length ? R.A.z1[i].toFixed(2) : ''}`));
  }
}
module.exports = { readWav, measure, analyse, report, settings };
