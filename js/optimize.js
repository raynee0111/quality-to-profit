// optimize.js — Module 06 Prescriptive Optimization.
// Exhaustive constrained search over a small, explicit decision space:
//   line (same equipment family) × number of batches (1–4) × shifts (1 or 2).
// Hard constraints are never relaxed to gain profit. Infeasible options are kept with reasons.

import { predictOrder, qualityRisk } from "./predict.js";
import { costPlan } from "./finance.js";

export const PLANNING = {
  softgel_drying_days: 3,
  qc_release_days: 5,
  working_days_per_week: 5,
  second_shift_capacity_factor: 1.6,
  second_shift_staff_available: true,
  max_batches: 4,
};

export function enumerateScenarios(order, dataset, history, cfg = PLANNING) {
  const out = [];
  const lines = dataset.lines.filter((l) => l.form === order.product.form);
  for (const line of lines) {
    for (let n = 1; n <= cfg.max_batches; n++) {
      for (const shifts of [1, 2]) out.push(evaluate(order, dataset, history, line, n, shifts, cfg));
    }
  }
  return rank(out);
}

function evaluate(order, dataset, history, line, n, shifts, cfg) {
  const violations = [];
  if (order.product.needs_rh && !line.validated_rh) violations.push("Product requires a humidity-controlled, validated room; this line is not validated for it.");
  if (shifts === 2 && !cfg.second_shift_staff_available) violations.push("No second-shift crew available.");

  // First pass on the delivered quantity to estimate yield, then size starts to cover expected scrap.
  const perBatchDelivered = order.qty / n;
  const first = predictOrder({ product: order.product, qty: perBatchDelivered }, line, history, dataset.products);
  const startQtyPerBatch = Math.ceil(perBatchDelivered / (first.chosen.yield_pct.mean / 100) / 1000) * 1000;
  if (startQtyPerBatch < line.min_batch || startQtyPerBatch > line.max_batch) {
    violations.push(`Batch size ${startQtyPerBatch.toLocaleString()} outside validated range ${line.min_batch.toLocaleString()}–${line.max_batch.toLocaleString()}.`);
  }
  const pred = predictOrder({ product: order.product, qty: startQtyPerBatch }, line, history, dataset.products);
  const plan = { line, nBatches: n, shifts, startQtyPerBatch, batchOps: pred.ops, pred: pred.chosen };
  const cost = costPlan(order, plan, "expected");
  const costPess = costPlan(order, plan, "pessimistic");
  const risk = qualityRisk(pred, order.product);

  const dayHours = (line.hours_per_week / cfg.working_days_per_week) * (shifts === 2 ? cfg.second_shift_capacity_factor : 1);
  const productionDays = (line.backlog_hr + cost.hours) / dayHours;
  const leadDays = Math.ceil(productionDays * 7 / cfg.working_days_per_week) + (order.product.form === "softgel" ? cfg.softgel_drying_days : 0) + cfg.qc_release_days;
  const leadDaysPess = Math.ceil(((line.backlog_hr + costPess.hours) / dayHours) * 7 / cfg.working_days_per_week) + (order.product.form === "softgel" ? cfg.softgel_drying_days : 0) + cfg.qc_release_days;
  if (leadDays > order.due_days) violations.push(`Expected lead time ${leadDays} days exceeds the ${order.due_days}-day delivery requirement.`);

  return {
    id: `${line.id}·${n}B·${shifts}S`, line_id: line.id, n_batches: n, shifts, start_qty_per_batch: startQtyPerBatch,
    feasible: violations.length === 0, violations, pred, plan, cost, cost_pessimistic: costPess, risk,
    lead_days: leadDays, lead_days_pessimistic: leadDaysPess, on_time_risk: leadDaysPess > order.due_days,
  };
}

function rank(list) {
  const feasible = list.filter((s) => s.feasible);
  feasible.sort((a, b) => b.cost.gross_profit - a.cost.gross_profit);
  const tags = {};
  if (feasible.length) {
    tags.max_profit = feasible[0].id;
    tags.lowest_risk = [...feasible].sort((a, b) => a.risk.score - b.risk.score || b.cost.gross_profit - a.cost.gross_profit)[0].id;
    tags.fastest = [...feasible].sort((a, b) => a.lead_days - b.lead_days || b.cost.gross_profit - a.cost.gross_profit)[0].id;
  }
  const infeasible = list.filter((s) => !s.feasible).sort((a, b) => b.cost.gross_profit - a.cost.gross_profit);
  return { scenarios: [...feasible, ...infeasible], feasibleCount: feasible.length, tags, recommended: feasible[0] || null };
}
