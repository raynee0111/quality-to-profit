// validate.js — Model comparison without data leakage.
//  • Cold-start test: leave-one-product-out (all batches of the held-out product are removed from training).
//  • Temporal test: train on the earliest 80% of batches by date, test on the latest 20%.
// Metrics: MAE, RMSE, 90% prediction-interval coverage. Baselines are always reported.

import { TARGETS, METHODS, historicalAverage, productSpecific, similarityKnn, crossProductRidge, fitRidge } from "./predict.js";
import { findComparables } from "./similarity.js";
import { mae, rmse, mean } from "./stats.js";

function predictAll(b, train, products, models) {
  const p = products.find((x) => x.id === b.product_id);
  const target = { ...p, qty: b.order_qty, room_rh: b.rh_controlled_room };
  const comp = findComparables(target, train, products);
  const out = {};
  for (const t of TARGETS) {
    out[t.key] = {
      historical_average: historicalAverage(train, t),
      product_specific: productSpecific(train, p.id, t),
      similarity_knn: similarityKnn(target, train, products, t, comp),
      cross_product_ridge: crossProductRidge(target, train, products, t, models[t.key]),
    };
  }
  return out;
}

function score(rows) {
  const res = {};
  for (const t of TARGETS) {
    res[t.key] = {};
    for (const m of METHODS) {
      const y = rows.map((r) => r.actual[t.key]);
      const yhat = rows.map((r) => r.pred[t.key][m].mean);
      const covered = rows.map((r) => (r.actual[t.key] >= r.pred[t.key][m].lo && r.actual[t.key] <= r.pred[t.key][m].hi ? 1 : 0));
      res[t.key][m] = { mae: mae(y, yhat), rmse: rmse(y, yhat), coverage90: mean(covered), n: rows.length };
    }
  }
  return res;
}

export function leaveOneProductOut(dataset) {
  const rows = [];
  const produced = dataset.products.filter((p) => dataset.batches.some((b) => b.product_id === p.id));
  for (const p of produced) {
    const train = dataset.batches.filter((b) => b.product_id !== p.id);
    const models = Object.fromEntries(TARGETS.map((t) => [t.key, fitRidge(train, dataset.products, t)]));
    for (const b of dataset.batches.filter((x) => x.product_id === p.id)) {
      rows.push({ batch: b.id, product: p.id, actual: b, pred: predictAll(b, train, dataset.products, models) });
    }
  }
  return { name: "Cold start — leave-one-product-out", products: produced.length, batches: rows.length, metrics: score(rows) };
}

export function temporalHoldout(dataset, trainShare = 0.8) {
  const sorted = [...dataset.batches].sort((a, b) => a.start_date.localeCompare(b.start_date));
  const cut = Math.floor(sorted.length * trainShare);
  const train = sorted.slice(0, cut), test = sorted.slice(cut);
  const models = Object.fromEntries(TARGETS.map((t) => [t.key, fitRidge(train, dataset.products, t)]));
  const rows = test.map((b) => ({ batch: b.id, product: b.product_id, actual: b, pred: predictAll(b, train, dataset.products, models) }));
  return { name: `Temporal holdout — train on first ${Math.round(trainShare * 100)}%, test on latest ${test.length} batches`, cutoff_date: test[0]?.start_date, batches: rows.length, metrics: score(rows) };
}

/** Best method per target by MAE, plus whether it beats the historical-average baseline. */
export function summarize(result) {
  return TARGETS.map((t) => {
    const m = result.metrics[t.key];
    const best = METHODS.reduce((a, b) => (m[b].mae < m[a].mae ? b : a));
    const base = m.historical_average.mae;
    return { target: t.key, label: t.label, best, best_mae: m[best].mae, baseline_mae: base, improvement: base > 0 ? 1 - m[best].mae / base : 0 };
  });
}
