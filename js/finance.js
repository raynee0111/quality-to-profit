// finance.js — Module 05 Financial Intelligence.
// Turns an operational plan into cost, margin, minimum viable quote and break-even.
// Rule: every dollar is counted once. COPQ is shown as a breakdown, not added twice.

import { PACKAGING_SPEC, COST_ASSUMPTIONS as A } from "./data.js";

/**
 * plan = { line, nBatches, shifts, batchOps (ops for ONE batch), startQtyPerBatch, pred (chosen targets) }
 * order = { product, qty (finished units to deliver), price_per_unit, target_margin }
 */
export function costPlan(order, plan, scenario = "expected", assumptions = A) {
  const { line, nBatches, shifts } = plan;
  const ops = plan.batchOps[scenario];
  const p = order.product;
  const pk = PACKAGING_SPEC[p.packaging];

  const hours = ops.hours * nBatches;
  const laborHours = ops.labor_hr * nBatches;
  const premiumShare = shifts === 2 ? 0.5 : 0; // half the hours fall on the second shift
  const labor = laborHours * assumptions.labor_rate_per_hr * (1 + premiumShare * assumptions.second_shift_premium);
  const machine = hours * line.machine_rate;
  const startUnits = plan.startQtyPerBatch * nBatches;
  const goodUnits = ops.good_units * nBatches;
  const fillKg = ops.material_kg * nBatches;
  const fillCost = fillKg * assumptions.material_cost_per_kg[p.material];
  const shellCost = (startUnits / 1000) * assumptions.shell_or_excipient_per_1000[p.form];
  const material = fillCost + shellCost;
  const packaging = (Math.min(goodUnits, order.qty) / pk.units_per_pack) * pk.pack_cost;
  const qc = assumptions.qc_release_per_batch * nBatches;
  const overhead = assumptions.overhead_per_batch * nBatches;
  const expDeviations = plan.pred.deviations[scenario === "pessimistic" ? "hi" : scenario === "optimistic" ? "lo" : "mean"] * nBatches;
  const investigation = expDeviations * assumptions.deviation_investigation_cost;
  const reworkProb = Math.min(1, Math.max(0, (plan.pred.deviations.mean - 0.5) / 2));
  const rework = reworkProb * assumptions.rework_hours_per_event * line.crew * assumptions.labor_rate_per_hr * nBatches;

  const scrapUnits = Math.max(0, startUnits - goodUnits);
  const scrapMaterial = startUnits > 0 ? material * (scrapUnits / startUnits) : 0;
  const total = material + packaging + labor + machine + qc + overhead + investigation + rework;
  const fixed = nBatches * (line.setup_hr * (line.crew * assumptions.labor_rate_per_hr + line.machine_rate) + assumptions.qc_release_per_batch + assumptions.overhead_per_batch);
  const revenue = order.qty * order.price_per_unit;
  const shortfall = Math.max(0, order.qty - goodUnits); // planned start qty should prevent this; flagged if not

  return {
    scenario, hours, labor_hours: laborHours, start_units: startUnits, good_units: goodUnits, shortfall_units: shortfall,
    lines: { material, packaging, labor, machine, qc_release: qc, overhead, deviation_investigation: investigation, rework },
    copq: { scrap_material_included_in_material: scrapMaterial, deviation_investigation: investigation, rework, total: scrapMaterial + investigation + rework },
    total, unit_cost: total / order.qty, revenue, gross_profit: revenue - total,
    gross_margin: revenue > 0 ? (revenue - total) / revenue : 0,
    min_viable_price: total / order.qty / (1 - order.target_margin),
    fixed_cost: fixed, variable_cost_per_unit: (total - fixed) / order.qty,
  };
}

/** Quantity at which the order covers its batch-level fixed costs at the quoted price. */
export function breakEvenQty(cost, price) {
  const contribution = price - cost.variable_cost_per_unit;
  return contribution > 0 ? cost.fixed_cost / contribution : Infinity;
}

/** One-at-a-time sensitivity on gross profit (tornado input). */
export function sensitivity(order, plan, baseCost) {
  const rows = [];
  const priceDelta = order.qty * order.price_per_unit * 0.05;
  rows.push({ driver: "Price ±5%", low: baseCost.gross_profit - priceDelta, high: baseCost.gross_profit + priceDelta });
  const pess = costPlan(order, plan, "pessimistic");
  const opt = costPlan(order, plan, "optimistic");
  rows.push({ driver: "Process performance (90% interval)", low: pess.gross_profit, high: opt.gross_profit });
  const matShift = baseCost.lines.material * 0.1;
  rows.push({ driver: "Material cost ±10%", low: baseCost.gross_profit - matShift, high: baseCost.gross_profit + matShift });
  const labShift = baseCost.lines.labor * 0.1;
  rows.push({ driver: "Labour rate ±10%", low: baseCost.gross_profit - labShift, high: baseCost.gross_profit + labShift });
  return rows.map((r) => ({ ...r, base: baseCost.gross_profit, range: Math.abs(r.high - r.low) })).sort((a, b) => b.range - a.range);
}
