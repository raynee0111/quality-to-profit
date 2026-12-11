// stats.js — small, dependency-free numeric helpers.

/** Deterministic PRNG (mulberry32) so the synthetic dataset is reproducible. */
export function makeRng(seed = 42) {
  let a = seed >>> 0;
  const next = () => {
    a = (a + 0x6d2b79f5) >>> 0;
    let t = a;
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
  return {
    next,
    uniform: (lo, hi) => lo + (hi - lo) * next(),
    int: (lo, hi) => Math.floor(lo + (hi - lo + 1) * next()),
    pick: (arr) => arr[Math.floor(next() * arr.length)],
    normal: (mu = 0, sd = 1) => {
      const u = Math.max(next(), 1e-12), v = next();
      return mu + sd * Math.sqrt(-2 * Math.log(u)) * Math.cos(2 * Math.PI * v);
    },
    poisson: (lambda) => {
      const L = Math.exp(-lambda);
      let k = 0, p = 1;
      do { k++; p *= next(); } while (p > L);
      return k - 1;
    },
  };
}

export const sum = (xs) => xs.reduce((s, x) => s + x, 0);
export const mean = (xs) => (xs.length ? sum(xs) / xs.length : NaN);

export function std(xs) {
  if (xs.length < 2) return NaN;
  const m = mean(xs);
  return Math.sqrt(sum(xs.map((x) => (x - m) ** 2)) / (xs.length - 1));
}

export function weightedMean(xs, ws) {
  const W = sum(ws);
  return W > 0 ? sum(xs.map((x, i) => x * ws[i])) / W : NaN;
}

/** Weighted variance (reliability weights) and Kish effective sample size. */
export function weightedStats(xs, ws) {
  const W = sum(ws);
  const m = weightedMean(xs, ws);
  const W2 = sum(ws.map((w) => w * w));
  const nEff = W2 > 0 ? (W * W) / W2 : 0;
  const denom = W - W2 / W;
  const v = denom > 0 ? sum(xs.map((x, i) => ws[i] * (x - m) ** 2)) / denom : NaN;
  return { mean: m, sd: Math.sqrt(v), nEff };
}

export function quantile(xs, q) {
  if (!xs.length) return NaN;
  const s = [...xs].sort((a, b) => a - b);
  const pos = (s.length - 1) * q;
  const lo = Math.floor(pos), hi = Math.ceil(pos);
  return s[lo] + (s[hi] - s[lo]) * (pos - lo);
}

export const mae = (y, yhat) => mean(y.map((v, i) => Math.abs(v - yhat[i])));
export const rmse = (y, yhat) => Math.sqrt(mean(y.map((v, i) => (v - yhat[i]) ** 2)));

/** Solve A x = b by Gaussian elimination with partial pivoting. */
export function solve(A, b) {
  const n = A.length;
  const M = A.map((row, i) => [...row, b[i]]);
  for (let c = 0; c < n; c++) {
    let p = c;
    for (let r = c + 1; r < n; r++) if (Math.abs(M[r][c]) > Math.abs(M[p][c])) p = r;
    [M[c], M[p]] = [M[p], M[c]];
    if (Math.abs(M[c][c]) < 1e-12) throw new Error("Singular matrix");
    for (let r = c + 1; r < n; r++) {
      const f = M[r][c] / M[c][c];
      for (let k = c; k <= n; k++) M[r][k] -= f * M[c][k];
    }
  }
  const x = new Array(n).fill(0);
  for (let r = n - 1; r >= 0; r--) {
    let s = M[r][n];
    for (let k = r + 1; k < n; k++) s -= M[r][k] * x[k];
    x[r] = s / M[r][r];
  }
  return x;
}

/** Ridge regression. X: rows of features (no intercept column). Intercept is not penalised. */
export function ridgeFit(X, y, lambda = 1) {
  const rows = X.map((r) => [1, ...r]);
  const p = rows[0].length;
  const XtX = Array.from({ length: p }, () => new Array(p).fill(0));
  const Xty = new Array(p).fill(0);
  rows.forEach((r, i) => {
    for (let a = 0; a < p; a++) {
      Xty[a] += r[a] * y[i];
      for (let b = 0; b < p; b++) XtX[a][b] += r[a] * r[b];
    }
  });
  for (let a = 1; a < p; a++) XtX[a][a] += lambda;
  const beta = solve(XtX, Xty);
  const resid = rows.map((r, i) => y[i] - sum(r.map((v, k) => v * beta[k])));
  return { beta, residSd: std(resid) };
}

export const ridgePredict = (model, x) => sum([1, ...x].map((v, k) => v * model.beta[k]));

export const clamp = (x, lo, hi) => Math.min(hi, Math.max(lo, x));
export const round = (x, d = 2) => Math.round(x * 10 ** d) / 10 ** d;
