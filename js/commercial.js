// commercial.js — Module 07 Commercial Intelligence.
// Converts the optimised plan into a quote / accept / negotiate / decline recommendation.
// Output is decision SUPPORT: it always requires human review and never releases batches.

import { breakEvenQty } from "./finance.js";

export const POLICY = { margin_floor_gap: 0.1, high_risk_buffer: 0.05, low_data_buffer: 0.03 };

export function recommend(order, opt, policy = POLICY) {
  const reasons = [];
  const rec = opt.recommended;
  if (!rec) {
    const top = opt.scenarios[0];
    return {
      decision: "Decline or renegotiate",
      tone: "bad",
      headline: "No option satisfies quality, capacity and delivery constraints.",
      reasons: top ? top.violations : ["No line in this equipment family."],
      quote: null, human_review: true,
    };
  }
  const gm = rec.cost.gross_margin;
  const target = order.target_margin;
  // Price buffers for risk and thin data are explicit, adjustable policy, not hidden padding.
  let buffer = 0;
  if (rec.risk.band === "High") { buffer += policy.high_risk_buffer; reasons.push(`High quality risk (${rec.risk.score.toFixed(0)}/100): +${(policy.high_risk_buffer * 100).toFixed(0)}% price buffer.`); }
  if (["low", "insufficient"].includes(rec.pred.sufficiency.level)) { buffer += policy.low_data_buffer; reasons.push(`Low data sufficiency: +${(policy.low_data_buffer * 100).toFixed(0)}% buffer; consider a pilot batch.`); }
  const suggested = rec.cost.min_viable_price * (1 + buffer);
  const be = breakEvenQty(rec.cost, order.price_per_unit);

  let decision, tone, headline;
  if (gm >= target && order.price_per_unit >= suggested) {
    decision = "Accept"; tone = "good"; headline = `Expected gross margin ${(gm * 100).toFixed(1)}% meets the ${(target * 100).toFixed(0)}% target.`;
  } else if (gm >= target - policy.margin_floor_gap) {
    decision = "Negotiate"; tone = "warn"; headline = `Margin ${(gm * 100).toFixed(1)}% is below target; quote at least $${suggested.toFixed(4)}/unit.`;
  } else {
    decision = "Decline at current price"; tone = "bad"; headline = `Margin ${(gm * 100).toFixed(1)}% is more than ${(policy.margin_floor_gap * 100).toFixed(0)} pts below target.`;
  }
  reasons.unshift(`Recommended plan ${rec.id}: lead time ${rec.lead_days} days (pessimistic ${rec.lead_days_pessimistic}) vs ${order.due_days}-day requirement.`);
  if (rec.on_time_risk) reasons.push("Pessimistic lead time misses the due date — confirm schedule buffer before committing.");
  if (rec.cost_pessimistic.gross_margin < target) reasons.push(`In the pessimistic case margin falls to ${(rec.cost_pessimistic.gross_margin * 100).toFixed(1)}%.`);
  reasons.push(`Break-even quantity at the quoted price: ${Number.isFinite(be) ? Math.ceil(be).toLocaleString() : "not reachable"} units.`);
  return { decision, tone, headline, reasons, quote: { min_viable: rec.cost.min_viable_price, suggested, buffer }, break_even_qty: be, human_review: true };
}
