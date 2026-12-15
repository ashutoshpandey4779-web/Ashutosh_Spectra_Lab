/* SpectraLab — data processing: conversion, smoothing, normalisation, peaks, Scherrer */
const Proc = (() => {
  const max = a => a.reduce((m, v) => (v > m ? v : m), -Infinity);
  const min = a => a.reduce((m, v) => (v < m ? v : m), Infinity);

  function movingAvg(y, w) {
    const h = Math.floor(w / 2), out = new Array(y.length);
    for (let i = 0; i < y.length; i++) {
      let s = 0, n = 0;
      for (let j = Math.max(0, i - h); j <= Math.min(y.length - 1, i + h); j++) { s += y[j]; n++; }
      out[i] = s / n;
    }
    return out;
  }
  // Savitzky–Golay, quadratic/cubic, closed-form coefficients
  function savgol(y, w) {
    if (w < 5) return y.slice();
    const m = Math.floor(w / 2), norm = (2 * m + 3) * (2 * m + 1) * (2 * m - 1) / 3;
    const c = []; for (let i = -m; i <= m; i++) c.push((3 * m * m + 3 * m - 1 - 5 * i * i) / norm);
    const out = y.slice();
    for (let i = m; i < y.length - m; i++) { let s = 0; for (let k = -m; k <= m; k++) s += c[k + m] * y[i + k]; out[i] = s; }
    return out;
  }

  /** Apply the processing chain to one sample. Returns new y array. */
  function processY(sample, P, mode) {
    let y = sample.y.slice();
    if (mode === 'FTIR' && P.convert === 'T2A') y = y.map(t => 2 - Math.log10(Math.max(t, 1e-6)));      // %T -> A
    if (mode === 'FTIR' && P.convert === 'A2T') y = y.map(a => 100 * Math.pow(10, -a));                  // A -> %T
    if (mode === 'FTIR' && P.convert === 'F2P') y = y.map(t => t * 100);                                  // fraction -> %
    if (P.smooth === 'ma' && P.smoothW > 1) y = movingAvg(y, P.smoothW);
    if (P.smooth === 'sg' && P.smoothW >= 5) y = savgol(y, P.smoothW);
    if (P.derivative) {
      const x = sample.x, n = y.length, d = new Array(n);
      for (let i = 0; i < n; i++) { const a = Math.max(0, i - 1), b = Math.min(n - 1, i + 1); d[i] = (y[b] - y[a]) / ((x[b] - x[a]) || 1); }
      y = d;
    }
    if (P.baseline === 'min') { const m = min(y); y = y.map(v => v - m); }
    if (P.baseline === 'linear') {
      const n = y.length, k = Math.max(3, Math.floor(n * 0.02));
      const a = y.slice(0, k).reduce((s, v) => s + v, 0) / k, b = y.slice(-k).reduce((s, v) => s + v, 0) / k;
      const x0 = sample.x[0], x1 = sample.x[n - 1];
      y = y.map((v, i) => v - (a + (b - a) * (sample.x[i] - x0) / (x1 - x0 || 1)));
    }
    if (P.normalize === 'max1' || P.normalize === 'max100') {
      const lo = min(y), hi = max(y), f = P.normalize === 'max1' ? 1 : 100;
      y = y.map(v => (hi === lo ? 0 : (v - lo) / (hi - lo)) * f);
    }
    if (P.normalize === 'area') {
      let area = 0; for (let i = 1; i < y.length; i++) area += Math.abs(sample.x[i] - sample.x[i - 1]) * (y[i] + y[i - 1]) / 2;
      y = y.map(v => v / (Math.abs(area) || 1));
    }
    if (P.scale && P.scale !== 1) y = y.map(v => v * P.scale);
    return y;
  }

  /** Peak (or dip) finding with prominence + min separation; FWHM by half-prominence interpolation. */
  function findPeaks(x, yIn, opt) {
    const dips = opt.dips;
    const y = dips ? yIn.map(v => -v) : yIn;
    const n = y.length; if (n < 5) return [];
    const range = max(y) - min(y) || 1;
    const minProm = (opt.prominence / 100) * range;
    const cands = [];
    for (let i = 1; i < n - 1; i++) {
      if (y[i] > y[i - 1] && y[i] >= y[i + 1]) {
        // prominence
        let l = y[i], j = i - 1; while (j >= 0 && y[j] <= y[i]) { if (y[j] < l) l = y[j]; j--; }
        let r = y[i], k = i + 1; while (k < n && y[k] <= y[i]) { if (y[k] < r) r = y[k]; k++; }
        const prom = y[i] - Math.max(l, r);
        if (prom >= minProm) cands.push({ i, prom });
      }
    }
    cands.sort((a, b) => y[b.i] - y[a.i]);
    const kept = [];
    for (const c of cands) if (kept.every(k => Math.abs(x[k.i] - x[c.i]) >= opt.minDist)) kept.push(c);
    kept.sort((a, b) => x[a.i] - x[b.i]);
    const res = kept.slice(0, opt.maxPeaks || 60).map(({ i, prom }) => {
      const level = y[i] - prom / 2;
      let a = i; while (a > 0 && y[a] > level) a--;
      let b = i; while (b < n - 1 && y[b] > level) b++;
      const interp = (p, q) => (y[q] === y[p] ? x[p] : x[p] + (level - y[p]) * (x[q] - x[p]) / (y[q] - y[p]));
      const xl = interp(a, a + 1), xr = interp(b, b - 1);
      return { i, x: x[i], y: yIn[i], prom, fwhm: Math.abs(xr - xl) };
    });
    return res;
  }

  /** Bragg d-spacing (Å) and Scherrer crystallite size (nm). twoTheta & fwhm in degrees, lambda in Å */
  function xrdMetrics(twoTheta, fwhm, lambda, K) {
    const th = (twoTheta / 2) * Math.PI / 180, beta = fwhm * Math.PI / 180;
    const d = lambda / (2 * Math.sin(th));
    const D = beta > 0 ? (K * lambda / (beta * Math.cos(th))) / 10 : NaN;
    return { d, D };
  }
  return { processY, findPeaks, xrdMetrics, max, min };
})();
