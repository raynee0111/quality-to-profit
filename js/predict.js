// predict.js — Module 04 Predictive Intelligence.
// Predicts transferable, per-unit process targets for a planned order on a given line,
// then converts them into hours, labour and material for that order.
// Four methods are kept side by side so the simple baselines are never hidden.

import { findComparables } from "./similarity.js";
import { mean, std, weightedStats, ridgeFit, ridgePredict, clamp } from "./stats.js";
import { FORMS, MATERIALS, PACKAGING, PACKAGING_SPEC } from "./data.js";

export const TARGETS = [
  { key: "yield_pct", label: "Yield", unit: "%", lo: 80, hi: 100 },
  { key: "line_efficiency", label: "Line efficiency (actual ÷ rated speed)", unit: "ratio", lo: 0.3, hi: 1 },
  { key: "downtime_per_100k", label: "Downtime per 100k units", unit: "h", lo: 0, hi: 20 },
  { key: "giveaway_pct", label: "Material giveaway (overfill)", unit: "%", lo: 0, hi: 10 },
  { key: "deviations", label: "Deviations per batch", unit: "count", lo: 0, hi: 10 },
];
export const METHODS = ["historical_average", "product_specific", "similarity_knn", "cross_product_ridge"];
const Z90 = 1.645;

// ---------- individual methods (each returns {mean, lo, hi, n, warning?}) ----------

function interval(m, sd, nEff, t) {
  const half = Z90 * Math.sqrt(sd ** 2 + sd ** 2 / Math.max(nEff, 1));
  return { mean: clamp(m, t.lo, t.hi), lo: clamp(m - half, t.lo, t.hi), hi: clamp(m + half, t.lo, t.hi) };
}

export function historicalAverage(history, t) {
  const xs = history.map((b) => b[t.key]);
  return { ...interval(mean(xs), std(xs), xs.length, t), n: xs.length };
}

export function productSpecific(history, productId, t) {
  const xs = history.filter((b) => b.product_id === productId).map((b) => b[t.key]);
  if (!xs.length) return { ...historicalAverage(history, t), fallback: true, warning: "No history for this product — fell back to historical average." };
  const globalSd = std(history.map((b) => b[t.key]));
  const sd = xs.length >= 3 ? std(xs) : globalSd;
  return { ...interval(mean(xs), sd, xs.length, t), n: xs.length, warning: xs.length < 3 ? `Only ${xs.length} batch(es) of this product.` : undefined };
}

export function similarityKnn(target, history, products, t, comp = null) {
  const c = comp || findComparables(target, history, products);
  if (c.comparables.length === 0) {
    return { ...historicalAverage(history, t), fallback: true, warning: "No transferable comparable batches (same equipment family, similarity ≥ 0.5)." };
  }
  const xs = c.comparables.map((s) => s.batch[t.key]);
  const ws = c.comparables.map((s) => s.score ** 3);
  const st = weightedStats(xs, ws);
  const familySd = std(history.filter((b) => products.find((p) => p.id === b.product_id).form === target.form).map((b) => b[t.key]));
  const sd = st.nEff >= 3 && Number.isFinite(st.sd) ? st.sd : (Number.isFinite(familySd) ? familySd : std(history.map((b) => b[t.key])));
  const warning = st.nEff < 3 ? `Thin evidence: effective sample size ${st.nEff.toFixed(1)} (< 3).` : c.topScore < 0.7 ? `Best match similarity ${c.topScore.toFixed(2)} (< 0.70).` : undefined;
  return { ...interval(st.mean, sd, st.nEff, t), n: c.comparables.length, nEff: st.nEff, warning };
}

// Feature vector for the cross-product ridge model.
export function features(x) {
  const oneHot = (v, cats) => cats.slice(1).map((c) => (v === c ? 1 : 0));
  return [
    ...oneHot(x.form, FORMS), ...oneHot(x.material, MATERIALS), ...oneHot(x.packaging, PACKAGING),
    x.needs_rh ? 1 : 0, x.room_rh ? 1 : 0, x.needs_rh && !x.room_rh ? 1 : 0,
    x.tol_pct / 10, Math.log(x.unit_weight_mg / 1000), Math.log(x.qty / 100000),
  ];
}
const batchAsX = (b, p) => ({ ...p, qty: b.order_qty, room_rh: b.rh_controlled_room });

export function fitRidge(history, products, t, lambda = 2) {
  const byId = Object.fromEntries(products.map((p) => [p.id, p]));
  const X = history.map((b) => features(batchAsX(b, byId[b.product_id])));
  const y = history.map((b) => b[t.key]);
  return ridgeFit(X, y, lambda);
}

export function crossProductRidge(target, history, products, t, model = null) {
  const m = model || fitRidge(history, products, t);
  const pred = ridgePredict(m, features(target));
  return { ...interval(pred, m.residSd, history.length, t), n: history.length };
}

// ---------- orchestration ----------

/**
 * Predict every target with every method for one planned order on one line.
 * order = { product (attrs + id?), qty }, line = LINES entry. history = batches allowed for training.
 */
export function predictOrder(order, line, history, products, { primary = "similarity_knn" } = {}) {
  const target = { ...order.product, qty: order.qty, room_rh: line.validated_rh };
  const comp = findComparables(target, history, products);
  const byTarget = {};
  for (const t of TARGETS) {
    byTarget[t.key] = {
      historical_average: historicalAverage(history, t),
      product_specific: productSpecific(history, order.product.id, t),
      similarity_knn: similarityKnn(target, history, products, t, comp),
      cross_product_ridge: crossProductRidge(target, history, products, t),
    };
  }
  const chosen = Object.fromEntries(TARGETS.map((t) => [t.key, byTarget[t.key][primary]]));
  const ops = operationalPlan(order, line, chosen);
  const warnings = [...new Set(TARGETS.map((t) => chosen[t.key].warning).filter(Boolean))];
  const sufficiency = dataSufficiency(comp);
  return { line_id: line.id, comparables: comp, byTarget, chosen, ops, warnings, sufficiency, primary };
}

export function dataSufficiency(comp) {
  const nProducts = comp.productsUsed.length;
  const n = comp.comparables.length;
  if (n === 0) return { level: "insufficient", label: "Insufficient data", detail: "No transferable comparable batches." };
  if (comp.topScore < 0.7 || n < 3) return { level: "low", label: "Low", detail: `${n} comparable batches from ${nProducts} product(s); best similarity ${comp.topScore.toFixed(2)}.` };
  if (comp.topScore < 0.85 || nProducts < 2) return { level: "medium", label: "Medium", detail: `${n} comparable batches from ${nProducts} product(s); best similarity ${comp.topScore.toFixed(2)}.` };
  return { level: "high", label: "High", detail: `${n} comparable batches from ${nProducts} product(s); best similarity ${comp.topScore.toFixed(2)}.` };
}

/** Convert per-unit predictions into hours, labour and material for this order on this line (mean, P10-like low, high). */
export function operationalPlan(order, line, p) {
  const pk = PACKAGING_SPEC[order.product.packaging];
  const calc = (eff, down, give, yld) => {
    const mfgHr = order.qty / (line.rate * eff);
    const pkgHr = order.qty / pk.rate;
    const downHr = (down * order.qty) / 100000;
    const hours = line.setup_hr + mfgHr + pkgHr + downHr;
    return {
      hours, labor_hr: hours * line.crew, mfg_hr: mfgHr, pkg_hr: pkgHr, downtime_hr: downHr, setup_hr: line.setup_hr,
      material_kg: (order.qty * order.product.unit_weight_mg * (1 + give / 100)) / 1e6,
      good_units: order.qty * yld / 100,
    };
  };
  return {
    expected: calc(p.line_efficiency.mean, p.downtime_per_100k.mean, p.giveaway_pct.mean, p.yield_pct.mean),
    pessimistic: calc(p.line_efficiency.lo, p.downtime_per_100k.hi, p.giveaway_pct.hi, p.yield_pct.lo),
    optimistic: calc(p.line_efficiency.hi, p.downtime_per_100k.lo, p.giveaway_pct.lo, p.yield_pct.hi),
  };
}

/** 0–100 quality risk score from predicted deviations, yield and spec tightness (higher = riskier). */
export function qualityRisk(pred, product) {
  const dev = pred.chosen.deviations.mean;
  const yld = pred.chosen.yield_pct.mean;
  const tight = product.tol_pct <= 5 ? 1 : 0;
  const uncertainty = pred.sufficiency.level === "high" ? 0 : pred.sufficiency.level === "medium" ? 8 : 18;
  const score = clamp(dev * 28 + (99 - yld) * 6 + tight * 6 + uncertainty, 0, 100);
  return { score, band: score >= 60 ? "High" : score >= 35 ? "Medium" : "Low", drivers: { deviations: dev, yield_pct: yld, tight_spec: !!tight, data_uncertainty: uncertainty } };
}
