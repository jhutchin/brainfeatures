// Checks on web/scan.js: tissue contrast comes out in the textbook order, the
// simulated run is repeatable, and averaging by condition returns the planted regions.
// Run: node tests/test_scan.js
const assert = require("assert");
const S = require("../web/scan.js");

// --- structural contrast ---
const sig = (p) => Object.fromEntries(Object.entries(S.TISSUES).map(([k, t]) => [k, S.signal(t, S.PRESETS[p].tr, S.PRESETS[p].te)]));
const t1 = sig("t1w"), t2 = sig("t2w"), pd = sig("pdw");
assert(t1.wm > t1.gm && t1.gm > t1.csf, "T1-weighted: white > grey > fluid");
assert(t2.csf > t2.gm && t2.gm > t2.wm, "T2-weighted: fluid > grey > white");
assert(pd.gm > pd.wm, "water-content image: grey matter brighter than white");

// --- the blood response and the design ---
let peak = 0, at = 0;
for (let t = 0; t < 30; t += 0.1) if (S.hrf(t) > peak) { peak = S.hrf(t); at = t; }
assert(at > 4 && at < 6, `response peaks near 5 s (got ${at.toFixed(1)})`);
const d = S.design();
assert.strictEqual(d.nVol, 136);
const firstSee = d.cond.indexOf("see");
assert(d.expected.see[firstSee] < 0.05, "no response yet when the pictures start");
assert(d.expected.see[firstSee + 7] > 0.9, "response near its plateau by the end of a block");
assert(d.expected.see[firstSee + 8] > 0.8, "and still high just after the block ends");

// --- a simulated run on a toy head: an ellipsoid of grey matter, 6 mm voxels ---
const grid = { dims: [32, 38, 30], voxel_mm: 6, first_mm: [-93, -129, -75] };
const n = grid.dims[0] * grid.dims[1] * grid.dims[2];
const base = new Float32Array(n), gm = new Float32Array(n), mask = new Uint8Array(n);
for (let z = 0, v = 0; z < grid.dims[2]; z++) for (let y = 0; y < grid.dims[1]; y++) for (let x = 0; x < grid.dims[0]; x++, v++) {
  const mm = [grid.first_mm[0] + x * 6, grid.first_mm[1] + y * 6, grid.first_mm[2] + z * 6];
  if ((mm[0] / 70) ** 2 + ((mm[1] + 18) / 88) ** 2 + ((mm[2] - 10) / 68) ** 2 < 1) { mask[v] = 1; gm[v] = 1; base[v] = 800; }
}
const run = S.makeRun(grid, base, gm, mask);
const again = S.makeRun(grid, base, gm, mask);
const probe = run.index(...run.nearest(S.LANDMARKS.see.mm));
assert.deepStrictEqual(Array.from(run.series(probe)), Array.from(again.series(probe)), "same seed, same numbers");

for (const cond of ["see", "tap"]) {
  const other = cond === "see" ? "tap" : "see";
  const map = run.difference(cond);
  const here = run.index(...run.nearest(S.SEEDS[cond].at));
  const there = run.index(...run.nearest(S.SEEDS[other].at));
  assert(map[here] > 1.8, `${cond}: planted region stands out (${map[here].toFixed(2)} %)`);
  assert(Math.abs(map[there]) < 0.8, `${cond}: the other task's region does not (${map[there].toFixed(2)} %)`);
  let best = 0, bestV = 0, far = 0, farHits = 0;
  for (let v = 0; v < n; v++) {
    if (map[v] > best) { best = map[v]; bestV = v; }
    if (mask[v] && run.amp[cond][v] < 1e-4) { far++; if (Math.abs(map[v]) > 1) farHits++; }
  }
  assert(run.amp[cond][bestV] > 0.015, `${cond}: the largest difference lies inside the planted region`);
  assert(farHits / far < 0.01, `${cond}: few voxels far from the region pass 1 % (${farHits} of ${far})`);
}
// one voxel's noise is about 1 % of its signal: small next to the brain's signal, large next to a 3 % effect
const quiet = run.series(run.index(...run.nearest(S.LANDMARKS.other.mm)));
const mean = quiet.reduce((a, b) => a + b) / quiet.length;
const sd = Math.sqrt(quiet.reduce((a, b) => a + (b - mean) ** 2, 0) / quiet.length);
assert(sd / mean > 0.005 && sd / mean < 0.015, `noise near 1 % of signal (${(100 * sd / mean).toFixed(2)} %)`);
console.log("scan.js: all checks passed");
