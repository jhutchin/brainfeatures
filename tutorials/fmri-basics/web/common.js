// Shared by the three pages: guided steps, notes on terms, loading the brain
// images into arrays of numbers, and the three-view brain viewer.
(function () {
  "use strict";
  const C = (window.Common = {});
  const $ = (C.$ = (sel, root) => (root || document).querySelector(sel));

  // ---------- notes on terms ----------
  // Markup: <button type="button" class="term" data-term="voxel">voxel</button>
  const GLOSS = {
    voxel: ["Voxel", "A small box of space inside the head, and the one number the scanner reports for it. It is the 3D version of a pixel (a “volume pixel”). A brain image is a block of voxels, each a millimetre or a few millimetres on a side."],
    matrix: ["Matrix", "Numbers arranged in a grid. A column of a spreadsheet is a 1D grid; a sheet with rows and columns is 2D; a workbook of many sheets stacked is 3D. Researchers also say “array”. The number of values along each direction is the matrix's size, for example 193 × 229 × 193."],
    gm: ["Grey matter", "Tissue made mostly of nerve cell bodies and the connections between neighbouring cells. It forms the folded outer sheet of the brain (the cortex) and some clumps deep inside. This is where most of the brain's computing happens, and where fMRI looks for activity."],
    wm: ["White matter", "The brain's long-distance wiring: bundles of fibres that connect grey matter regions. The fibres are wrapped in a fatty coating (myelin), which is why this tissue behaves differently in the scanner."],
    csf: ["Cerebrospinal fluid (CSF)", "The watery fluid that surrounds the brain and fills the hollow spaces inside it (the ventricles). It is almost pure water, so it behaves very differently from tissue in the scanner."],
    t1: ["T1", "After a radio pulse, a tissue needs time before it can give a full signal again. T1 is how long that recovery takes. Fatty white matter recovers fast (short T1); watery fluid recovers slowly (long T1). A T1-weighted image is one whose timing makes this difference the main source of contrast."],
    t2: ["T2", "Once a tissue starts giving signal, the signal fades. T2 is how long that takes. It fades fast in tissue and slowly in fluid. A T2-weighted image waits before listening, so only slow-fading material, mostly fluid, is still bright."],
    weighted: ["“Weighted”", "Every MRI image depends on several tissue properties at once. Calling an image T1-weighted means the scan's timing was chosen so that differences in T1 contribute most to the contrast. It does not mean the image measures T1 alone."],
    bold: ["BOLD signal", "Blood-oxygen-level-dependent signal. Blood carrying oxygen and blood that has given its oxygen up behave differently in a magnetic field. When a region becomes active, extra oxygen-rich blood flows in, and the MRI signal there rises by a percent or so. fMRI measures this, so it tracks neurons indirectly, through their blood supply."],
    hrf: ["Blood response (hemodynamic response)", "The rise in blood oxygen after neurons become active is slow. It starts after a second or two, peaks about 5 seconds later and takes around 20 seconds to settle. fMRI therefore sees a delayed, smoothed version of what the neurons did."],
    tr: ["Volume time (TR)", "How long the scanner takes to image the whole brain once in an fMRI run, usually between 1 and 2 seconds. It sets how often each voxel is measured. (In a structural scan the same letters mean the time between radio pulses.)"],
    template: ["Template brain", "An average of many people's scans after they were lined up with one another. The one used here averages 152 healthy adults (the ICBM 152 template from the Montreal Neurological Institute). Averaging blurs the folds that differ between people and keeps what is common."],
    block: ["Block design", "An experiment in which each condition is held for a stretch of time (here 16 seconds) before switching. Because the blood response is slow, holding a condition lets the signal build up, which makes its effect easier to see."],
    noise: ["Noise", "Changes in the measured numbers that have nothing to do with the experiment: electrical noise in the scanner, the participant's breathing and heartbeat, small head movements. In fMRI the noise in one voxel is about as large as the effects being looked for, which is why analyses average over many measurements."],
    glm: ["General linear model (GLM)", "The standard fMRI analysis. For every voxel it asks how well the voxel's time series is explained by the expected response to each condition, and how sure that estimate is. It does the job of “average during the task minus average during rest”, with proper handling of the slow blood response and of noise."],
  };
  let glossN = 0;
  function closeTerm(btn) {
    const box = document.getElementById(btn.getAttribute("aria-controls") || "");
    if (box) box.remove();
    btn.setAttribute("aria-expanded", "false");
  }
  document.addEventListener("click", (e) => {
    const btn = e.target.closest && e.target.closest("button.term");
    if (!btn) return;
    e.preventDefault(); e.stopPropagation();
    if (btn.getAttribute("aria-expanded") === "true") return closeTerm(btn);
    const g = GLOSS[btn.dataset.term];
    if (!g) return;
    const host = btn.closest("p, li, .hint, td") || btn.parentElement;
    for (const other of host.querySelectorAll('.term[aria-expanded="true"]')) closeTerm(other);
    const box = document.createElement("div");
    box.className = "gloss"; box.id = "gloss-" + ++glossN; box.setAttribute("role", "note");
    box.innerHTML = `<p><b>${g[0]}.</b> ${g[1]}</p>`;
    (host.tagName === "TD" ? host : host.parentElement).insertBefore(box, host.tagName === "TD" ? null : host.nextSibling);
    btn.setAttribute("aria-controls", box.id);
    btn.setAttribute("aria-expanded", "true");
  }, true);
  C.term = (key, label) => `<button type="button" class="term" data-term="${key}" aria-expanded="false">${label}</button>`;

  // ---------- guided steps ----------
  // steps: [{ title, html, enter() }]; the chosen step is kept in the address (#step=3)
  C.steps = function (steps, opts) {
    opts = opts || {};
    const list = $("#steps"), text = $("#step-text");
    let at = -1;
    steps.forEach((s, i) => {
      const b = document.createElement("button");
      b.type = "button"; b.className = "step";
      b.innerHTML = `<span class="n">${i + 1}</span><span class="t">${s.title}</span>`;
      b.addEventListener("click", () => go(i, true));
      list.appendChild(b);
    });
    function go(i, scroll) {
      i = Math.max(0, Math.min(steps.length - 1, i));
      at = i;
      [...list.children].forEach((b, k) => b.setAttribute("aria-current", k === i ? "true" : "false"));
      const next = i < steps.length - 1
        ? `<button type="button" class="btn primary" data-go="${i + 1}">Next: ${steps[i + 1].title}</button>`
        : (opts.nextPage ? `<a class="btn primary" href="${opts.nextPage.href}">${opts.nextPage.label}</a>` : "");
      text.innerHTML = steps[i].html + `<div class="step-nav"><button type="button" class="btn" data-go="${i - 1}" ${i ? "" : "disabled"}>Back</button>${next}</div>`;
      history.replaceState(null, "", "#step=" + (i + 1));
      if (steps[i].enter) steps[i].enter();
      if (scroll && window.matchMedia("(max-width: 900px)").matches) $("#p-try").scrollIntoView({ block: "start" });
    }
    text.addEventListener("click", (e) => {
      const b = e.target.closest("[data-go]");
      if (b) go(+b.dataset.go, true);
    });
    const m = /step=(\d+)/.exec(location.hash);
    go(m ? +m[1] - 1 : 0, false);
    return { go, get at() { return at; } };
  };
  // focus(["p-a", "p-b"]): outline these panels, fade the ones listed in `dim`
  C.focus = function (focus, dim) {
    for (const p of document.querySelectorAll(".main .panel")) {
      p.classList.toggle("focus", (focus || []).includes(p.id));
      p.classList.toggle("dim", (dim || []).includes(p.id));
    }
  };
  // a row of buttons where one is pressed
  C.seg = function (el, onPick) {
    const set = (v) => { for (const b of el.querySelectorAll("button")) b.setAttribute("aria-pressed", b.dataset.v === String(v) ? "true" : "false"); };
    el.addEventListener("click", (e) => { const b = e.target.closest("button[data-v]"); if (b) { set(b.dataset.v); onPick(b.dataset.v); } });
    return set;
  };

  // ---------- images to numbers ----------
  C.loadPixels = async function (url) {
    const img = new Image();
    img.src = url;
    await img.decode();
    const cv = document.createElement("canvas");
    cv.width = img.naturalWidth; cv.height = img.naturalHeight;
    const ctx = cv.getContext("2d", { willReadFrequently: true });
    ctx.drawImage(img, 0, 0);
    return ctx.getImageData(0, 0, cv.width, cv.height);
  };
  // One colour channel of a mosaic as a volume. Index: x + nx * (y + ny * z), with
  // x left to right, y back to front, z bottom to top.
  C.unmosaic = function (pixels, shape, cols, channel) {
    const [nx, ny, nz] = shape, out = new Uint8Array(nx * ny * nz), W = pixels.width, src = pixels.data;
    for (let z = 0; z < nz; z++) {
      const ox = (z % cols) * nx, oy = Math.floor(z / cols) * ny;
      for (let y = 0; y < ny; y++) {
        let p = ((oy + ny - 1 - y) * W + ox) * 4 + channel, o = nx * (y + ny * z);
        for (let x = 0; x < nx; x++, p += 4) out[o++] = src[p];
      }
    }
    return out;
  };
  // Mean of each f x f x f block (odd leftovers dropped): a scan with voxels f times larger
  C.coarsen = function (vol, shape, f) {
    const [nx, ny, nz] = shape, mx = Math.floor(nx / f), my = Math.floor(ny / f), mz = Math.floor(nz / f);
    const sum = new Float32Array(mx * my * mz);
    for (let z = 0; z < mz * f; z++) for (let y = 0; y < my * f; y++) {
      const row = mx * (Math.floor(y / f) + my * Math.floor(z / f));
      let i = nx * (y + ny * z);
      for (let x = 0; x < mx * f; x++) sum[row + Math.floor(x / f)] += vol[i++];
    }
    const k = 1 / (f * f * f);
    for (let i = 0; i < sum.length; i++) sum[i] *= k;
    return { data: sum, shape: [mx, my, mz] };
  };

  // ---------- three views of a volume ----------
  // opts: host, dims [nx,ny,nz], voxel_mm, grey(x,y,z) -> 0..255, overlay(x,y,z) -> [r,g,b] or null,
  //       pos [x,y,z], onMove(pos), px (screen pixels per millimetre at full width)
  const VIEWS = {
    ax: { name: "From above", u: 0, v: 1, w: 2, tags: ["left", "right", "front", "back"] },
    co: { name: "From the front", u: 0, v: 2, w: 1, tags: ["left", "right", "top", ""] },
    sa: { name: "From the side", u: 1, v: 2, w: 0, tags: ["back", "front", "top", ""] },
  };
  C.ortho = function (opts) {
    const st = { dims: opts.dims, voxel_mm: opts.voxel_mm, pos: opts.pos.slice(), grey: opts.grey, overlay: opts.overlay, cross: true };
    const host = opts.host;
    host.classList.add("views");
    const parts = {};
    for (const key of opts.views || ["ax", "co", "sa"]) {
      const V = VIEWS[key];
      const box = document.createElement("div");
      box.className = "view"; box.dataset.view = key;
      box.innerHTML = `<div class="scan"><canvas class="pix" role="img" aria-label="Brain slice, ${V.name.toLowerCase()}"></canvas>` +
        `<span class="tag l">${V.tags[0]}</span><span class="tag r">${V.tags[1]}</span><span class="tag t">${V.tags[2]}</span><span class="tag b">${V.tags[3]}</span></div>` +
        `<div class="cap">${V.name}</div>`;
      host.appendChild(box);
      const cv = box.querySelector("canvas");
      parts[key] = { V, box, cv, ctx: cv.getContext("2d") };
      const pick = (e) => {
        const r = cv.getBoundingClientRect(), d = st.dims;
        const a = Math.floor(((e.clientX - r.left) / r.width) * d[V.u]);
        const b = Math.floor((1 - (e.clientY - r.top) / r.height) * d[V.v]);
        st.pos[V.u] = Math.max(0, Math.min(d[V.u] - 1, a));
        st.pos[V.v] = Math.max(0, Math.min(d[V.v] - 1, b));
        draw();
        if (opts.onMove) opts.onMove(st.pos.slice());
      };
      cv.addEventListener("pointerdown", (e) => { cv.setPointerCapture(e.pointerId); pick(e); });
      cv.addEventListener("pointermove", (e) => { if (e.buttons & 1) pick(e); });
    }
    // The canvas has k x k pixels per voxel, so the marker lines can be thinner than a large voxel.
    function layout() {
      for (const key in parts) {
        const part = parts[key], { V, box, cv } = part, d = st.dims;
        box.style.flex = `${d[V.u]} 1 0`;
        part.k = Math.max(2, Math.round(420 / d[V.u]));
        if (cv.width !== d[V.u] * part.k || cv.height !== d[V.v] * part.k) { cv.width = d[V.u] * part.k; cv.height = d[V.v] * part.k; }
        if (!part.buf) part.buf = document.createElement("canvas");
        part.buf.width = d[V.u]; part.buf.height = d[V.v];
      }
    }
    function draw() {
      layout();
      for (const key in parts) {
        const { V, cv, ctx, buf, k } = parts[key], d = st.dims, w = d[V.u], h = d[V.v];
        if (parts[key].box.hidden) continue;
        const bctx = buf.getContext("2d"), img = bctx.createImageData(w, h), px = img.data, p = st.pos.slice();
        for (let b = 0; b < h; b++) for (let a = 0; a < w; a++) {
          p[V.u] = a; p[V.v] = b;
          const o = ((h - 1 - b) * w + a) * 4, g = st.grey(p[0], p[1], p[2]), c = st.overlay && st.overlay(p[0], p[1], p[2]);
          if (c) { px[o] = c[0]; px[o + 1] = c[1]; px[o + 2] = c[2]; } else { px[o] = px[o + 1] = px[o + 2] = g; }
          px[o + 3] = 255;
        }
        bctx.putImageData(img, 0, 0);
        ctx.imageSmoothingEnabled = false;
        ctx.drawImage(buf, 0, 0, cv.width, cv.height);
        if (st.cross) {
          // mark the chosen voxel: a box around it, and a thin line out to each edge
          const a = st.pos[V.u] * k, b = (h - 1 - st.pos[V.v]) * k, t = 2, m = a + k / 2 - t / 2, n = b + k / 2 - t / 2, gap = Math.max(k, 8);
          ctx.fillStyle = "rgba(255,210,31,0.8)";
          ctx.fillRect(0, n, Math.max(0, a - gap), t); ctx.fillRect(a + k + gap, n, cv.width, t);
          ctx.fillRect(m, 0, t, Math.max(0, b - gap)); ctx.fillRect(m, b + k + gap, t, cv.height);
          ctx.strokeStyle = "#ffd21f"; ctx.lineWidth = t;
          ctx.strokeRect(a - t / 2, b - t / 2, k + t, k + t);
        }
      }
    }
    draw();
    return {
      draw, parts,
      get pos() { return st.pos.slice(); },
      set(change) { Object.assign(st, change); if (change.pos) st.pos = change.pos.slice(); draw(); },
      show(keys) { for (const key in parts) parts[key].box.hidden = !keys.includes(key); draw(); },
    };
  };

  C.fmt = (n) => n.toLocaleString("en-US");
  C.failed = function (err) {
    console.error(err);
    const n = $("#nodata");
    if (n) n.hidden = false;
  };
})();
