// The numbers behind the three pages. No DOM, so node can run it (tests/test_scan.js).
//
// Part 1, structural MRI: how bright each tissue comes out for a given scan timing.
// Part 2, functional MRI: a simulated run. The anatomy it is built on is real (the
// template's T2 image, coarsened); the activity is planted: looking at pictures
// drives the visual cortex, tapping the right hand drives the left motor cortex.
(function (S) {
  "use strict";

  // ---------- Part 1: tissue to brightness ----------
  // Typical values at 3 tesla. pd: how much signal-giving water (relative to pure water);
  // t1: how fast the signal is ready again after a pulse (ms); t2: how fast it fades (ms).
  S.TISSUES = {
    gm: { name: "Grey matter", pd: 0.85, t1: 1300, t2: 100 },
    wm: { name: "White matter", pd: 0.70, t1: 830, t2: 75 },
    csf: { name: "Fluid (CSF)", pd: 1.0, t1: 4000, t2: 2000 },
  };
  // tr: time between pulses; te: wait before listening (both ms)
  S.PRESETS = {
    t1w: { name: "T1-weighted", tr: 500, te: 15 },
    t2w: { name: "T2-weighted", tr: 4500, te: 100 },
    pdw: { name: "Water content", tr: 4500, te: 15 },
  };
  S.recovered = (tissue, tr) => 1 - Math.exp(-tr / tissue.t1);
  S.remaining = (tissue, te) => Math.exp(-te / tissue.t2);
  // Spin-echo signal: water content x how far it recovered x how much is left when we listen
  S.signal = (tissue, tr, te) => tissue.pd * S.recovered(tissue, tr) * S.remaining(tissue, te);

  // ---------- Part 2: a simulated fMRI run ----------
  S.TR = 2;          // seconds between volumes
  S.BLOCK = 16;      // seconds per block
  S.LAG = 4;         // seconds to shift the labels by when averaging (the blood response is slow)
  S.CONDS = { rest: "Rest", see: "Looking at pictures", tap: "Tapping fingers" };
  // where the planted activity sits, in template millimetres (x: left-right, y: back-front, z: bottom-top)
  S.SEEDS = {
    see: { at: [0, -86, 2], spread: [20, 13, 13], peak: 0.03 },
    tap: { at: [-38, -24, 58], spread: [10, 10, 10], peak: 0.03 },
  };
  S.LANDMARKS = {
    see: { name: "Visual cortex", mm: [-8, -86, 2] },
    tap: { name: "Left motor cortex", mm: [-38, -24, 58] },
    other: { name: "Frontal cortex", mm: [30, 46, 22] },
  };

  // The blood response to a brief burst of activity: rises, peaks near 5 s, dips, settles by ~25 s.
  S.hrf = function (t) {
    if (t <= 0) return 0;
    const g = (x, k) => Math.pow(x, k - 1) * Math.exp(-x) / fact(k - 1);
    return g(t, 6) - g(t, 16) / 6;
  };
  function fact(n) { let f = 1; for (let i = 2; i <= n; i++) f *= i; return f; }

  S.design = function (cycles) {
    cycles = cycles || 4;
    const order = [];
    for (let c = 0; c < cycles; c++) order.push("rest", "see", "rest", "tap");
    order.push("rest");
    const blocks = order.map((cond, i) => ({ cond, start: i * S.BLOCK, end: (i + 1) * S.BLOCK }));
    const nVol = (order.length * S.BLOCK) / S.TR;
    const condAt = (sec) => (sec < 0 ? "rest" : order[Math.min(order.length - 1, Math.floor(sec / S.BLOCK))]);
    const cond = [], shifted = [];
    for (let i = 0; i < nVol; i++) { cond.push(condAt(i * S.TR)); shifted.push(condAt(i * S.TR - S.LAG)); }
    // expected response: each condition's on/off blocks passed through the blood response
    const dt = 0.1;
    let area = 0;
    for (let t = 0; t < 32; t += dt) area += S.hrf(t) * dt;
    const expected = {};
    for (const c of ["see", "tap"]) {
      const out = new Float32Array(nVol);
      for (let i = 0; i < nVol; i++) {
        let sum = 0;
        for (let lag = 0; lag < 32; lag += dt) if (condAt(i * S.TR - lag) === c && i * S.TR - lag >= 0) sum += S.hrf(lag) * dt;
        out[i] = sum / area;
      }
      expected[c] = out;
    }
    return { tr: S.TR, nVol, blocks, cond, shifted, expected, seconds: nVol * S.TR };
  };

  // deterministic noise: the same (voxel, volume, seed) always gives the same draw
  function hash(a, b, c) {
    let h = Math.imul(a ^ 0x9e3779b9, 0x85ebca6b) ^ Math.imul(b + 0x7f4a7c15, 0xc2b2ae35) ^ Math.imul(c + 0x165667b1, 0x27d4eb2f);
    h ^= h >>> 15; h = Math.imul(h, 0x2c1b3c6d); h ^= h >>> 12; h = Math.imul(h, 0x297a2d39); h ^= h >>> 15;
    return h >>> 0;
  }
  // roughly normal, mean 0, sd 1: the sum of the hash's four bytes
  function gauss(v, t, seed) {
    const h = hash(v, t, seed);
    return ((h & 255) + ((h >>> 8) & 255) + ((h >>> 16) & 255) + (h >>> 24) - 510) / 147.8;
  }

  // grid: { dims: [nx, ny, nz], voxel_mm, first_mm: [x, y, z] of voxel (0,0,0)'s centre }
  // base: signal of each voxel at rest; gm: grey matter share (0..1); mask: 1 inside the brain
  S.makeRun = function (grid, base, gm, mask, opts) {
    opts = opts || {};
    const seed = opts.seed == null ? 7 : opts.seed;
    const d = S.design(opts.cycles);
    const [nx, ny, nz] = grid.dims, n = nx * ny * nz;
    const amp = { see: new Float32Array(n), tap: new Float32Array(n) };
    let sum = 0, count = 0;
    for (let v = 0; v < n; v++) if (mask[v]) { sum += base[v]; count++; }
    const level = count ? sum / count : 1;             // typical brain signal
    const flat = (opts.noise == null ? 0.004 : opts.noise) * level;   // scanner noise, the same everywhere
    const prop = opts.noise == null ? 0.005 : opts.noise;             // body noise (breathing, pulse), grows with signal
    for (let z = 0, v = 0; z < nz; z++) for (let y = 0; y < ny; y++) for (let x = 0; x < nx; x++, v++) {
      if (!mask[v]) continue;
      const mm = [grid.first_mm[0] + x * grid.voxel_mm, grid.first_mm[1] + y * grid.voxel_mm, grid.first_mm[2] + z * grid.voxel_mm];
      for (const c of ["see", "tap"]) {
        const s = S.SEEDS[c];
        let q = 0;
        for (let k = 0; k < 3; k++) q += Math.pow((mm[k] - s.at[k]) / s.spread[k], 2);
        amp[c][v] = s.peak * Math.exp(-q / 2) * Math.min(1, gm[v] * 1.4);
      }
    }
    const value = (v, t) => Math.max(0, Math.round(
      base[v] * (1 + amp.see[v] * d.expected.see[t] + amp.tap[v] * d.expected.tap[t]) + (flat + prop * base[v]) * gauss(v, t, seed)));
    const series = (v) => { const out = new Float32Array(d.nVol); for (let t = 0; t < d.nVol; t++) out[t] = value(v, t); return out; };
    // mean of a condition's volumes minus mean of the rest volumes, as % of rest; labels shifted by S.LAG
    const difference = (cond) => {
      const out = new Float32Array(n);
      const on = [], off = [];
      d.shifted.forEach((c, t) => { if (c === cond) on.push(t); else if (c === "rest") off.push(t); });
      for (let v = 0; v < n; v++) {
        if (!mask[v]) continue;
        let a = 0, b = 0;
        for (const t of on) a += value(v, t);
        for (const t of off) b += value(v, t);
        a /= on.length; b /= off.length;
        out[v] = b > 0 ? (100 * (a - b)) / b : 0;
      }
      return out;
    };
    const index = (x, y, z) => x + nx * (y + ny * z);
    const nearest = (mm) => mm.map((m, k) => Math.max(0, Math.min(grid.dims[k] - 1, Math.round((m - grid.first_mm[k]) / grid.voxel_mm))));
    return { grid, design: d, amp, value, series, difference, index, nearest, level };
  };
})(typeof module !== "undefined" ? module.exports : (window.Scan = {}));
