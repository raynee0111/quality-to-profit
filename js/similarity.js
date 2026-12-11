// similarity.js — Module 03 Cross-Product Intelligence.
// Gower-style weighted similarity between a planned order and historical batches.
// Process knowledge is only transferred WITHIN the same equipment family (dosage form):
// a softgel batch never informs a tablet prediction, even if other attributes match.

import { clamp } from "./stats.js";

export const SIMILARITY_WEIGHTS = {
  material: 2, unit_weight: 1, packaging: 0.5, tolerance: 0.5, rh_requirement: 1, room_match: 1, order_size: 1,
};
export const MIN_SIMILARITY = 0.5; // below this a batch is not considered a usable comparable

/** Per-feature distances in [0,1]. */
export function featureDistances(target, batch, histProduct) {
  return {
    material: target.material === histProduct.material ? 0 : 1,
    unit_weight: clamp(Math.abs(Math.log(target.unit_weight_mg / histProduct.unit_weight_mg)) / Math.log(4), 0, 1),
    packaging: target.packaging === histProduct.packaging ? 0 : 1,
    tolerance: clamp(Math.abs(target.tol_pct - histProduct.tol_pct) / 5, 0, 1),
    rh_requirement: target.needs_rh === histProduct.needs_rh ? 0 : 1,
    room_match: target.room_rh === undefined ? 0 : target.room_rh === batch.rh_controlled_room ? 0 : 1,
    order_size: clamp(Math.abs(Math.log(target.qty / batch.order_qty)) / Math.log(10), 0, 1),
  };
}

export function similarity(target, batch, histProduct, weights = SIMILARITY_WEIGHTS) {
  if (target.form !== histProduct.form) return { score: 0, transferable: false, reason: "different equipment family", parts: null };
  const d = featureDistances(target, batch, histProduct);
  const W = Object.values(weights).reduce((a, b) => a + b, 0);
  const dist = Object.entries(weights).reduce((s, [k, w]) => s + w * d[k], 0) / W;
  return { score: 1 - dist, transferable: true, parts: d };
}

/**
 * Rank historical batches for a planned order.
 * target = { form, material, unit_weight_mg, packaging, tol_pct, needs_rh, qty, room_rh? }
 */
export function findComparables(target, history, products, { k = 12, minSim = MIN_SIMILARITY } = {}) {
  const byId = Object.fromEntries(products.map((p) => [p.id, p]));
  const scored = history
    .map((b) => ({ batch: b, product: byId[b.product_id], ...similarity(target, b, byId[b.product_id]) }))
    .filter((s) => s.transferable)
    .sort((a, b) => b.score - a.score);
  const usable = scored.filter((s) => s.score >= minSim).slice(0, k);
  const productsUsed = [...new Set(usable.map((s) => s.product.id))];
  return { comparables: usable, sameFamilyCount: scored.length, productsUsed, topScore: scored.length ? scored[0].score : 0 };
}
