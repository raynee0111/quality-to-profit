import { test } from "node:test";
import assert from "node:assert/strict";
import { generateDataset, STATUS, LINES } from "../js/data.js";
import { dataQualitySummary, naiveVsCorrectMean } from "../js/knowledge.js";
import { similarity, findComparables } from "../js/similarity.js";
import { predictOrder, productSpecific, TARGETS } from "../js/predict.js";
import { costPlan, breakEvenQty } from "../js/finance.js";
import { enumerateScenarios } from "../js/optimize.js";
import { recommend } from "../js/commercial.js";
import { leaveOneProductOut, temporalHoldout } from "../js/validate.js";
import { solve, ridgeFit, ridgePredict } from "../js/stats.js";

const d = generateDataset();
const product = (id) => d.products.find((p) => p.id === id);
const orderFor = (id, extra = {}) => ({ product: product(id), qty: 300000, price_per_unit: 0.1, target_margin: 0.3, due_days: 35, ...extra });

test("dataset is reproducible for a fixed seed", () => {
  const d2 = generateDataset();
  assert.deepEqual(d2.batches.map((b) => b.yield_pct), d.batches.map((b) => b.yield_pct));
  assert.notDeepEqual(generateDataset(7).batches.length && generateDataset(7).batches[0], d.batches[0]);
});

test("cold-start products have no batch history", () => {
  for (const p of d.products.filter((x) => x.cold_start)) assert.equal(d.batches.filter((b) => b.product_id === p.id).length, 0);
});

test("only MEASURED inspection records carry values; not-applicable rules hold", () => {
  for (const r of d.inspections) {
    if (r.status === STATUS.MEASURED) assert.equal(typeof r.value, "number");
    else assert.equal(r.value, null);
    const p = product(r.product_id);
    if (r.check_type === "hardness" && p.form !== "tablet") assert.equal(r.status, STATUS.NOT_APPLICABLE);
    if (r.check_type === "cap_torque" && !p.packaging.startsWith("bottle")) assert.equal(r.status, STATUS.NOT_APPLICABLE);
  }
});

test("treating non-measurements as zero biases the mean downward", () => {
  const nv = naiveVsCorrectMean(d.inspections, "P001");
  assert.ok(nv.naive < nv.correct);
  const dq = dataQualitySummary(d.inspections);
  for (const r of dq) if (r.completeness !== null) assert.ok(r.completeness > 0 && r.completeness <= 1);
});

test("similarity: different equipment family is never transferable; identical context scores 1", () => {
  const b = d.batches.find((x) => x.product_id === "P001");
  const p1 = product("P001");
  assert.equal(similarity({ ...product("P013"), qty: b.order_qty }, b, p1).score, 0);
  assert.equal(similarity({ ...p1, qty: b.order_qty, room_rh: b.rh_controlled_room }, b, p1).score, 1);
  const c = findComparables({ ...p1, qty: 300000 }, d.batches, d.products);
  assert.ok(c.comparables.every((m) => m.product.form === "softgel" && m.score >= 0.5));
});

test("product-specific model falls back (and says so) when a product has no history", () => {
  const t = TARGETS[0];
  const r = productSpecific(d.batches, "P022", t);
  assert.equal(r.fallback, true);
  assert.match(r.warning, /No history/);
});

test("prediction intervals contain the point estimate", () => {
  const line = LINES.find((l) => l.id === "ENC-1");
  const pr = predictOrder({ product: product("P001"), qty: 300000 }, line, d.batches, d.products);
  for (const t of TARGETS) for (const m of Object.values(pr.byTarget[t.key])) assert.ok(m.lo <= m.mean && m.mean <= m.hi, `${t.key}`);
});

test("finance: total equals the sum of cost lines; scrap is not double counted", () => {
  const opt = enumerateScenarios(orderFor("P001"), d, d.batches);
  const s = opt.recommended;
  const c = s.cost;
  const sumLines = Object.values(c.lines).reduce((a, b) => a + b, 0);
  assert.ok(Math.abs(sumLines - c.total) < 1e-6);
  assert.ok(c.copq.scrap_material_included_in_material <= c.lines.material);
  assert.ok(Math.abs(c.min_viable_price - c.total / 300000 / 0.7) < 1e-9);
  const be = breakEvenQty(c, 0.1);
  assert.ok(be > 0 && be < 300000);
});

test("optimisation never uses a non-validated room for a humidity-sensitive product", () => {
  const opt = enumerateScenarios(orderFor("P008", { price_per_unit: 0.2 }), d, d.batches);
  assert.ok(opt.scenarios.some((s) => !s.feasible));
  for (const s of opt.scenarios.filter((x) => x.feasible)) {
    const line = LINES.find((l) => l.id === s.line_id);
    assert.equal(line.validated_rh, true);
    assert.ok(s.start_qty_per_batch >= line.min_batch && s.start_qty_per_batch <= line.max_batch);
    assert.ok(s.lead_days <= 35);
  }
});

test("commercial: impossible delivery → decline/renegotiate; human review always required", () => {
  const order = orderFor("P001", { due_days: 5 });
  const r = recommend(order, enumerateScenarios(order, d, d.batches));
  assert.equal(r.decision, "Decline or renegotiate");
  assert.equal(r.human_review, true);
  const ok = orderFor("P001", { price_per_unit: 1 });
  assert.equal(recommend(ok, enumerateScenarios(ok, d, d.batches)).decision, "Accept");
});

test("no leakage: in leave-one-product-out the product-specific model never sees the held-out product", () => {
  const res = leaveOneProductOut(d);
  for (const t of TARGETS) {
    const m = res.metrics[t.key];
    assert.equal(m.product_specific.mae, m.historical_average.mae); // fallback everywhere = no own history leaked
  }
  const tmp = temporalHoldout(d);
  assert.ok(tmp.batches > 0);
});

test("linear algebra helpers", () => {
  assert.deepEqual(solve([[2, 0], [0, 4]], [2, 8]).map((x) => Math.round(x)), [1, 2]);
  const X = [[0], [1], [2], [3]], y = [1, 3, 5, 7];
  assert.ok(Math.abs(ridgePredict(ridgeFit(X, y, 1e-9), [4]) - 9) < 1e-6);
});
