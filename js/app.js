// app.js — presentation layer. All pages read the SAME state (dataset, order, optimisation result).
// Changing any order input recomputes prediction → cost → optimisation → decision, then re-renders.

import { generateDataset, FORMS, MATERIALS, PACKAGING, STATUS } from "./data.js";
import { dataQualitySummary, naiveVsCorrectMean, capability, productBenchmarks, lineLoad } from "./knowledge.js";
import { TARGETS, METHODS, predictOrder } from "./predict.js";
import { enumerateScenarios } from "./optimize.js";
import { sensitivity, breakEvenQty, costPlan } from "./finance.js";
import { recommend } from "./commercial.js";
import { leaveOneProductOut, temporalHoldout, summarize } from "./validate.js";
import { barH, scatter, spc, tornado } from "./charts.js";

const PAGES = [
  { id: "overview", label: "Executive Overview", group: "Start" },
  { id: "business", label: "Business Case & Value Levers", group: "Start" },
  { id: "order", label: "New Order Configuration", group: "Start" },
  { id: "matching", label: "Cross-Product Matching", group: "Analyse" },
  { id: "predict", label: "Predictive Analytics", group: "Analyse" },
  { id: "quality", label: "Quality & Risk", group: "Analyse" },
  { id: "cost", label: "Cost & Profitability", group: "Analyse" },
  { id: "optimize", label: "Optimization Studio", group: "Decide" },
  { id: "decision", label: "Commercial Decision", group: "Decide" },
  { id: "knowledge", label: "Knowledge Base & Data Quality", group: "Evidence" },
  { id: "validation", label: "Model Validation", group: "Evidence" },
  { id: "report", label: "Decision Report", group: "Evidence" },
];
const METHOD_LABEL = { historical_average: "Historical average", product_specific: "Product-specific", similarity_knn: "Similarity (k-NN)", cross_product_ridge: "Cross-product ridge" };

const S = { page: "overview", dataset: null, order: null, opt: null, selectedId: null, decision: null, validation: null, error: null };

// ---------- formatting ----------
const esc = (s) => String(s ?? "").replace(/[&<>"]/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;" }[c]));
const usd = (v, d = 0) => (v < 0 ? "−$" : "$") + Math.abs(v).toLocaleString(undefined, { minimumFractionDigits: d, maximumFractionDigits: d });
const pct = (v, d = 1) => `${(v * 100).toFixed(d)}%`;
const num = (v, d = 0) => Number(v).toLocaleString(undefined, { minimumFractionDigits: d, maximumFractionDigits: d });
const pill = (text, tone = "") => `<span class="pill ${tone}">${esc(text)}</span>`;
const suffTone = (lvl) => ({ high: "good", medium: "", low: "warn", insufficient: "bad" }[lvl]);

// ---------- pipeline ----------
function defaultOrder(product) {
  return { product: { ...product }, qty: product.form === "powder" ? 30000 : 300000, price_per_unit: null, target_margin: 0.3, due_days: 35 };
}

function priceFromMarkup(order) {
  const probe = enumerateScenarios({ ...order, price_per_unit: 1 }, S.dataset, S.dataset.batches);
  const pool = probe.recommended ? [probe.recommended] : probe.scenarios;
  const unitCost = Math.min(...pool.map((s) => s.cost.unit_cost));
  const markup = order.product.price_markup ?? 1.4;
  return Math.round(unitCost * markup * 10000) / 10000;
}

function recompute() {
  try {
    S.opt = enumerateScenarios(S.order, S.dataset, S.dataset.batches);
    if (!S.opt.scenarios.find((s) => s.id === S.selectedId)) S.selectedId = S.opt.recommended?.id ?? S.opt.scenarios[0]?.id ?? null;
    S.decision = recommend(S.order, S.opt);
    S.error = null;
  } catch (e) {
    console.error(e);
    S.error = e.message;
  }
}
const selected = () => S.opt?.scenarios.find((s) => s.id === S.selectedId) || null;

// ---------- shell ----------
function renderNav() {
  let html = "", group = "";
  PAGES.forEach((p, i) => {
    if (p.group !== group) { group = p.group; html += `<div class="group">${group}</div>`; }
    html += `<button data-page="${p.id}" class="${S.page === p.id ? "active" : ""}"><span class="num">${i + 1}</span>${p.label}</button>`;
  });
  const nav = document.getElementById("nav");
  nav.innerHTML = html;
  nav.querySelectorAll("button").forEach((b) => b.addEventListener("click", () => { S.page = b.dataset.page; render(); window.scrollTo(0, 0); }));
}

function orderStrip() {
  const o = S.order, sel = selected();
  return `<div class="card small noprint" style="margin-bottom:16px;display:flex;gap:18px;flex-wrap:wrap;align-items:center">
    <strong>${esc(o.product.name)}</strong>
    <span>${num(o.qty)} units</span><span>${usd(o.price_per_unit, 4)}/unit</span><span>target GM ${pct(o.target_margin, 0)}</span><span>due in ${o.due_days} days</span>
    <span>Plan: ${sel ? esc(sel.id) : "—"}</span>${sel && !sel.feasible ? pill("infeasible option shown", "bad") : ""}
    ${S.decision ? pill(S.decision.decision, S.decision.tone) : ""}
    <button class="btn ghost" data-goto="order">Edit order</button></div>`;
}

function render() {
  renderNav();
  const main = document.getElementById("main");
  if (S.error) { main.innerHTML = `<div class="state error">Calculation error: ${esc(S.error)}</div>`; return; }
  const page = { overview, business, order: orderPage, matching, predict, quality, cost, optimize, decision, knowledge, validation, report }[S.page];
  main.innerHTML = (S.page !== "order" && S.page !== "report" ? orderStrip() : "") + page();
  main.querySelectorAll("[data-goto]").forEach((b) => b.addEventListener("click", () => { S.page = b.dataset.goto; render(); }));
  if (S.page === "order") bindOrderForm();
  if (S.page === "optimize") main.querySelectorAll("tr[data-sid]").forEach((tr) => tr.addEventListener("click", () => { S.selectedId = tr.dataset.sid; render(); }));
  if (S.page === "report") main.querySelector("#print")?.addEventListener("click", () => window.print());
}

// ---------- pages ----------
function overview() {
  const d = S.dataset, sel = selected(), dec = S.decision;
  const produced = d.products.filter((p) => !p.cold_start).length;
  const val = S.validation ? summarize(S.validation.lopo) : [];
  const wins = val.filter((v) => v.best !== "historical_average").length;
  return `<h1>Executive Overview</h1>
  <p class="sub">One order, end to end: historical batches → comparable products → predicted performance → cost → constrained plan → commercial decision.</p>
  <div class="flow card"><span>Historical data</span><i>→</i><span>Cross-product matching</span><i>→</i><span>Prediction</span><i>→</i><span>Financial model</span><i>→</i><span>Constrained optimisation</span><i>→</i><span>Commercial decision</span><i>→</i><span>Report</span></div>
  <div class="grid g4 mt">
    ${kpi("Decision", dec ? dec.decision : "—", dec ? dec.headline : "", dec?.tone)}
    ${kpi("Expected gross margin", sel ? pct(sel.cost.gross_margin) : "—", sel ? `pessimistic ${pct(sel.cost_pessimistic.gross_margin)}` : "")}
    ${kpi("Lead time", sel ? `${sel.lead_days} days` : "—", `requirement ${S.order.due_days} days`)}
    ${kpi("Data sufficiency", sel ? sel.pred.sufficiency.label : "—", sel ? sel.pred.sufficiency.detail : "")}
  </div>
  <div class="grid g2 mt">
    <div class="card"><h2>Recommended plan</h2>${sel ? planSummary(sel) : `<div class="state warn">No feasible plan. See Optimization Studio for the binding constraints.</div>`}</div>
    <div class="card"><h2>Knowledge base</h2>
      <p>${d.batches.length} historical batches · ${produced} products with history · ${d.products.filter((p) => p.cold_start).length} cold-start products · ${d.lines.length} lines · ${num(d.inspections.length)} inspection records.</p>
      <p class="small muted">${esc(d.notice)}</p>
      <h2 class="mt">Validation snapshot (cold start)</h2>
      <p>${wins} of ${val.length} targets: a cross-product method beat the historical-average baseline on products it had never seen. ${wins < val.length ? "Where none did, the report says so." : ""}</p>
      <button class="btn ghost" data-goto="validation">Open model validation</button>
    </div>
  </div>`;
}
const kpi = (label, value, note, tone = "") => `<div class="card kpi"><div class="label">${esc(label)}</div><div class="value">${tone ? pill(value, tone) : esc(value)}</div><div class="note">${esc(note)}</div></div>`;

function planSummary(s) {
  return `<table><tbody>
    <tr><td>Line / batches / shifts</td><td class="n">${esc(s.line_id)} · ${s.n_batches} · ${s.shifts}</td></tr>
    <tr><td>Start quantity per batch</td><td class="n">${num(s.start_qty_per_batch)}</td></tr>
    <tr><td>Production hours (expected)</td><td class="n">${num(s.cost.hours, 1)}</td></tr>
    <tr><td>Total cost / unit cost</td><td class="n">${usd(s.cost.total)} · ${usd(s.cost.unit_cost, 4)}</td></tr>
    <tr><td>Revenue / gross profit</td><td class="n">${usd(s.cost.revenue)} · ${usd(s.cost.gross_profit)}</td></tr>
    <tr><td>Quality risk</td><td class="n">${pill(`${s.risk.band} · ${s.risk.score.toFixed(0)}/100`, s.risk.band === "High" ? "bad" : s.risk.band === "Medium" ? "warn" : "good")}</td></tr>
  </tbody></table>`;
}

// Business lens: two value levers computed live for the current order.
function naiveVsModel(s) {
  // Same plan, but process performance taken from the plant-wide historical average (how many quotes are built today).
  const line = S.dataset.lines.find((l) => l.id === s.line_id);
  const naivePred = predictOrder({ product: S.order.product, qty: s.start_qty_per_batch }, line, S.dataset.batches, S.dataset.products, { primary: "historical_average" });
  const naiveCost = costPlan(S.order, { ...s.plan, batchOps: naivePred.ops, pred: naivePred.chosen }, "expected");
  return { naiveCost, modelCost: s.cost };
}
function defaultPlan() {
  // A habitual plan: fastest-rated line in the family, one batch, one shift.
  const lines = S.dataset.lines.filter((l) => l.form === S.order.product.form);
  if (!lines.length) return null;
  const fastest = lines.reduce((a, b) => (b.rate > a.rate ? b : a));
  return S.opt.scenarios.find((x) => x.id === `${fastest.id}·1B·1S`) || null;
}

function business() {
  const s = S.opt.recommended;
  const obs = [
    ["O1", "New-product quotes built from a plant-wide average or judgement", "Similarity-based cost & yield forecast with confidence level", "matching"],
    ["O2", "Quality records rarely feed commercial decisions", "Cost of poor quality inside every quote; risk priced explicitly", "cost"],
    ["O3", "Blank cells mean different things (N/A, stopped, missed)", "Status-aware data; completeness only where a record should exist", "knowledge"],
    ["O4", "Line / batch / shift chosen by habit", "Constrained optimisation; quality limits are hard constraints", "optimize"],
    ["O5", "Accept/decline on headline margin only", "Decision uses pessimistic margin, lead-time risk, data sufficiency", "decision"],
    ["O6", "Forecasts not compared with actuals", "Forecast-vs-actual loop with reviewed updates (proposed)", null],
  ];
  const table = `<table><thead><tr><th>#</th><th>Business observation (hypothesis)</th><th>Optimization idea</th><th></th></tr></thead><tbody>${obs.map(([id, o, idea, pg]) => `<tr><td>${id}</td><td>${esc(o)}</td><td>${esc(idea)}</td><td>${pg ? `<button class="btn ghost" data-goto="${pg}">Open</button>` : pill("proposed", "muted")}</td></tr>`).join("")}</tbody></table>`;
  const sectors = ["Nutraceuticals (demo data)", "Pharma CDMO", "Food & beverage co-packing", "Cosmetics & personal care", "Medical device CMO", "Electronics / job shops"];

  let levers = `<div class="state warn">No feasible plan for this order, so value levers cannot be computed. Change quantity or due date on New Order Configuration.</div>`;
  if (s) {
    const { naiveCost, modelCost } = naiveVsModel(s);
    const diff = naiveCost.unit_cost - modelCost.unit_cost;
    const naiveQuote = naiveCost.min_viable_price;
    const marginIfNaive = 1 - modelCost.unit_cost / naiveQuote;
    const dp = defaultPlan();
    const uplift = dp ? s.cost.gross_profit - dp.cost.gross_profit : null;
    levers = `<div class="grid g2">
      <div class="card"><h2>Lever 1 · Quote accuracy</h2>
        <p class="small muted">Same plan (${esc(s.id)}); only the source of process assumptions changes.</p>
        <table><tbody>
          <tr><td>Unit cost from plant-wide average</td><td class="n">${usd(naiveCost.unit_cost, 4)}</td></tr>
          <tr><td>Unit cost from similar products</td><td class="n">${usd(modelCost.unit_cost, 4)}</td></tr>
          <tr><td>Difference (average − similar)</td><td class="n"><strong>${diff >= 0 ? "+" : "−"}${usd(Math.abs(diff), 4)} (${diff >= 0 ? "+" : "−"}${pct(Math.abs(diff) / modelCost.unit_cost)})</strong></td></tr>
          <tr><td>Quote at ${pct(S.order.target_margin, 0)} target, built on the average</td><td class="n">${usd(naiveQuote, 4)}</td></tr>
          <tr><td>Margin actually earned if the similarity forecast is right</td><td class="n">${pill(pct(marginIfNaive), marginIfNaive >= S.order.target_margin ? "good" : "bad")}</td></tr>
        </tbody></table>
        <p class="small muted">${s.pred.comparables.comparables.length === 0
          ? "No comparable history in this family, so both estimates fall back to the plant-wide average. The lever here is honesty: the tool flags insufficient data and adds an explicit price buffer instead of a false-precision quote."
          : Math.abs(diff) / modelCost.unit_cost < 0.005 ? "The two estimates agree within 0.5% — the average is good enough for this product."
          : diff < 0 ? "The average understates this product's cost → under-pricing risk."
          : "The average overstates this product's cost → over-pricing / lost-deal risk."} Which estimate is closer is an empirical question; see Model Validation.</p></div>
      <div class="card"><h2>Lever 2 · Plan choice</h2>
        <p class="small muted">Habitual default: fastest line in the family, one batch, one shift.</p>
        ${dp ? `<table><tbody>
          <tr><td>Default plan</td><td class="n">${esc(dp.id)} ${dp.feasible ? pill("feasible", "good") : pill("violates a constraint", "bad")}</td></tr>
          <tr><td>Default gross profit · lead time</td><td class="n">${usd(dp.cost.gross_profit)} · ${dp.lead_days} d</td></tr>
          <tr><td>Recommended plan</td><td class="n">${esc(s.id)}</td></tr>
          <tr><td>Recommended gross profit · lead time</td><td class="n">${usd(s.cost.gross_profit)} · ${s.lead_days} d</td></tr>
          <tr><td>Profit difference</td><td class="n"><strong>${usd(uplift)}</strong></td></tr>
        </tbody></table>
        ${!dp.feasible ? `<p class="small">The habitual plan would break: ${esc(dp.violations[0])} — the value here is avoiding a bad commitment, not extra profit.</p>` : uplift <= 0.5 ? `<p class="small">The habit is already the best option here — the tool confirms rather than changes the plan.</p>` : ""}` : `<div class="state">No line in this family.</div>`}
        <p class="small muted">Reported separately as cash vs risk avoided; never summed into one headline number.</p></div>
    </div>`;
  }
  return `<h1>Business Case & Value Levers</h1>
  <p class="sub">The business problem behind the tool, and what it is worth for the order currently configured. Figures come from synthetic data — they illustrate the mechanism, not real savings.</p>
  <div class="card"><h2>Problem</h2><p>Contract manufacturers sell capacity and know-how. Every quote is a bet on cost, scrap, lead time and schedule fit — made before production. The bet is hardest in <strong>high-mix, low-volume</strong> work and for <strong>new products with no history</strong>, while quality and compliance limits cannot be traded away.</p>
  <p class="small muted">Applies wherever work is organised by product family and equipment family: ${sectors.map((x) => pill(x)).join(" ")}</p></div>
  <div class="mt">${levers}</div>
  <div class="card mt"><h2>Observations → optimization ideas</h2>${table}<p class="small muted">Observations are hypotheses to validate through interviews and real data (docs/BUSINESS_CASE.md §5–6).</p></div>`;
}

function orderPage() {
  const o = S.order, p = o.product, d = S.dataset;
  const opts = (arr, v) => arr.map((x) => `<option value="${x}" ${x === v ? "selected" : ""}>${x}</option>`).join("");
  const prodOpts = d.products.map((x) => `<option value="${x.id}" ${x.id === p.id ? "selected" : ""}>${x.id} · ${esc(x.name)}${x.cold_start ? " (no history)" : ""}</option>`).join("");
  return `<h1>New Order Configuration</h1>
  <p class="sub">Pick a historical or never-produced product, or edit attributes to describe a brand-new one. Every page updates from these inputs.</p>
  <div class="card"><form class="order" id="orderForm" novalidate>
    <label style="grid-column:1/-1">Product template
      <select name="template"><option value="CUSTOM" ${p.id === "CUSTOM" ? "selected" : ""}>CUSTOM · new product defined below</option>${prodOpts}</select></label>
    <label>Product family (equipment family)<select name="form">${opts(FORMS, p.form)}</select></label>
    <label>Material class<select name="material">${opts(MATERIALS, p.material)}</select></label>
    <label>Packaging<select name="packaging">${opts(PACKAGING, p.packaging)}</select></label>
    <label>Unit fill weight (mg)<input name="unit_weight_mg" type="number" min="50" max="40000" step="10" value="${p.unit_weight_mg}"></label>
    <label>Weight tolerance (± %)<input name="tol_pct" type="number" min="1" max="15" step="0.5" value="${p.tol_pct}"></label>
    <label>Requires humidity-controlled room<select name="needs_rh"><option value="false" ${!p.needs_rh ? "selected" : ""}>No</option><option value="true" ${p.needs_rh ? "selected" : ""}>Yes</option></select></label>
    <label>Order quantity (finished units)<input name="qty" type="number" min="1000" step="1000" value="${o.qty}"></label>
    <label>Quoted price per unit (USD)<input name="price_per_unit" type="number" min="0.0001" step="0.0001" value="${o.price_per_unit}"></label>
    <label>Target gross margin (%)<input name="target_margin" type="number" min="0" max="90" step="1" value="${Math.round(o.target_margin * 100)}"></label>
    <label>Delivery requirement (days)<input name="due_days" type="number" min="5" max="180" step="1" value="${o.due_days}"></label>
  </form>
  <div id="formErrors" class="field-error"></div>
  <p class="small muted mt">Default price = the fictional customer's target price (product markup × the model's expected unit cost). Changing the template resets it.</p></div>
  <div class="grid g3 mt">
    ${kpi("Decision", S.decision?.decision ?? "—", S.decision?.headline ?? "", S.decision?.tone)}
    ${kpi("Recommended plan", S.opt.recommended?.id ?? "None feasible", S.opt.recommended ? `lead ${S.opt.recommended.lead_days} days` : "see Optimization Studio")}
    ${kpi("Data sufficiency", selected()?.pred.sufficiency.label ?? "—", selected()?.pred.sufficiency.detail ?? "")}
  </div>`;
}

let debounce;
function bindOrderForm() {
  const f = document.getElementById("orderForm");
  f.addEventListener("input", (e) => {
    clearTimeout(debounce);
    debounce = setTimeout(() => applyForm(f, e.target.name), 250);
  });
}
function applyForm(f, changed) {
  const v = Object.fromEntries(new FormData(f).entries());
  const errs = [];
  const n = (k, lo, hi) => { const x = Number(v[k]); if (!Number.isFinite(x) || x < lo || x > hi) { errs.push(`${k} must be between ${lo} and ${hi}.`); f.elements[k].classList.add("invalid"); return null; } f.elements[k].classList.remove("invalid"); return x; };
  if (changed === "template") {
    const base = v.template === "CUSTOM" ? { ...S.order.product, id: "CUSTOM", name: "Custom new product", cold_start: true, price_markup: 1.4 } : S.dataset.products.find((p) => p.id === v.template);
    S.order = defaultOrder(base);
    S.order.price_per_unit = priceFromMarkup(S.order);
    S.selectedId = null;
    recompute(); render(); return;
  }
  const qty = n("qty", 1000, 5e6), price = n("price_per_unit", 0.0001, 100), tm = n("target_margin", 0, 90), due = n("due_days", 5, 180);
  const uw = n("unit_weight_mg", 50, 40000), tol = n("tol_pct", 1, 15);
  document.getElementById("formErrors").textContent = errs.join(" ");
  if (errs.length) return;
  const attrsChanged = ["form", "material", "packaging", "unit_weight_mg", "tol_pct", "needs_rh"].includes(changed);
  const prod = { ...S.order.product, form: v.form, material: v.material, packaging: v.packaging, unit_weight_mg: uw, tol_pct: tol, needs_rh: v.needs_rh === "true" };
  if (attrsChanged && prod.id !== "CUSTOM") Object.assign(prod, { id: "CUSTOM", name: "Custom new product", cold_start: true });
  S.order = { ...S.order, product: prod, qty, price_per_unit: price, target_margin: tm / 100, due_days: due };
  recompute();
  // re-render, then restore focus and scroll so typing is not interrupted
  const scrollY = window.scrollY;
  const active = document.activeElement?.name;
  render();
  if (active) document.querySelector(`#orderForm [name="${active}"]`)?.focus();
  window.scrollTo(0, scrollY);
  if (attrsChanged) document.querySelector('#orderForm [name="template"]').value = "CUSTOM";
}

function matching() {
  const s = selected();
  if (!s) return `<div class="state warn">No plan selected — no feasible scenario. Comparable search still requires a line; open Optimization Studio.</div>`;
  const c = s.pred.comparables, suff = s.pred.sufficiency;
  if (!c.comparables.length) return `<h1>Cross-Product Matching</h1><div class="state error">Insufficient data: no historical batch in the ${esc(S.order.product.form)} equipment family reaches similarity ≥ 0.50. Predictions fall back to the historical average with wide intervals.</div>`;
  const rows = c.comparables.map((m) => `<tr><td>${esc(m.batch.id)}</td><td>${esc(m.product.id)} · ${esc(m.product.name)}</td><td>${esc(m.product.material)}</td><td class="n">${num(m.batch.order_qty)}</td><td>${esc(m.batch.line_id)}</td><td class="n"><strong>${m.score.toFixed(2)}</strong></td>
    <td class="small">${Object.entries(m.parts).filter(([, v]) => v > 0).map(([k, v]) => `${k} ${v.toFixed(2)}`).join(", ") || "identical attributes"}</td></tr>`).join("");
  return `<h1>Cross-Product Matching</h1>
  <p class="sub">Which historical batches are close enough to borrow knowledge from? Only the same equipment family (${esc(S.order.product.form)}) is eligible; similarity ≥ 0.50; top 12 kept.</p>
  <div class="grid g3">${kpi("Data sufficiency", suff.label, suff.detail, suffTone(suff.level))}${kpi("Comparable batches", String(c.comparables.length), `${c.sameFamilyCount} batches in the family`)}${kpi("Products contributing", String(c.productsUsed.length), c.productsUsed.join(", "))}</div>
  <div class="card mt">${barH(c.comparables.slice(0, 8).map((m) => ({ label: `${m.batch.id} ${m.product.name.slice(0, 18)}`, value: m.score, color: "#20374D" })), { digits: 2, title: "Similarity score (1 = identical context)" })}</div>
  <div class="card mt"><h2>Comparable batches</h2><table><thead><tr><th>Batch</th><th>Product</th><th>Material</th><th class="n">Batch qty</th><th>Line</th><th class="n">Similarity</th><th>Differences (0–1)</th></tr></thead><tbody>${rows}</tbody></table>
  <p class="small muted">Weights: material 2, unit weight 1, packaging 0.5, tolerance 0.5, humidity requirement 1, room match 1, order size 1. Same form does not mean same process: parameters are never copied, only outcome distributions are borrowed.</p></div>`;
}

function predict() {
  const s = selected();
  if (!s) return `<div class="state warn">No feasible plan to predict for.</div>`;
  const rows = TARGETS.map((t) => {
    const r = s.pred.byTarget[t.key];
    const cells = METHODS.map((m) => {
      const x = r[m];
      const d = t.unit === "ratio" ? 3 : 2;
      return `<td class="n ${m === s.pred.primary ? "best" : ""}">${x.mean.toFixed(d)}<br><span class="small muted">[${x.lo.toFixed(d)}, ${x.hi.toFixed(d)}]</span>${x.fallback ? "<br>" + pill("fallback", "warn") : ""}</td>`;
    }).join("");
    return `<tr><td>${esc(t.label)} <span class="muted small">(${t.unit})</span></td>${cells}</tr>`;
  }).join("");
  const o = s.pred.ops;
  const opsRow = (k, label, d = 1) => `<tr><td>${label}</td><td class="n">${num(o.optimistic[k] * s.n_batches, d)}</td><td class="n"><strong>${num(o.expected[k] * s.n_batches, d)}</strong></td><td class="n">${num(o.pessimistic[k] * s.n_batches, d)}</td></tr>`;
  return `<h1>Predictive Analytics</h1>
  <p class="sub">Plan ${esc(s.id)} — ${s.n_batches} batch(es) of ${num(s.start_qty_per_batch)} started units on ${esc(s.line_id)}. Values: mean and 90% interval. Bold = method used downstream (similarity k-NN).</p>
  ${s.pred.warnings.length ? `<div class="state warn"><strong>Data warnings</strong><ul class="warnlist">${s.pred.warnings.map((w) => `<li>${esc(w)}</li>`).join("")}</ul></div>` : ""}
  <div class="card mt"><table><thead><tr><th>Target</th>${METHODS.map((m) => `<th class="n">${METHOD_LABEL[m]}</th>`).join("")}</tr></thead><tbody>${rows}</tbody></table>
  <p class="small muted">Product-specific falls back to the historical average when the product has never been made — that is the cold-start problem this project studies.</p></div>
  <div class="card mt"><h2>Operational forecast for the whole order</h2><table><thead><tr><th></th><th class="n">Optimistic</th><th class="n">Expected</th><th class="n">Pessimistic</th></tr></thead><tbody>
    ${opsRow("hours", "Production hours")}${opsRow("labor_hr", "Labour hours")}${opsRow("downtime_hr", "Downtime hours")}${opsRow("material_kg", "Fill material (kg)")}${opsRow("good_units", "Good units", 0)}
  </tbody></table></div>`;
}

function quality() {
  const s = selected();
  if (!s) return `<div class="state warn">No feasible plan.</div>`;
  const r = s.risk;
  // Prefer the product's own history; otherwise the most similar historical product.
  const own = S.dataset.products.find((p) => p.id === S.order.product.id && !p.cold_start);
  const ref = own || s.pred.comparables.comparables[0]?.product;
  const cap = ref ? capability(S.dataset.inspections, ref.id) : null;
  const tone = r.band === "High" ? "bad" : r.band === "Medium" ? "warn" : "good";
  return `<h1>Quality & Risk Intelligence</h1>
  <p class="sub">Risk is an input to pricing and planning — never a reason to relax specifications.</p>
  <div class="grid g4">${kpi("Quality risk", `${r.band} · ${r.score.toFixed(0)}/100`, "", tone)}${kpi("Expected deviations / batch", r.drivers.deviations.toFixed(2), "similarity k-NN")}${kpi("Expected yield", `${r.drivers.yield_pct.toFixed(2)}%`, "")}${kpi("Spec tolerance", `±${S.order.product.tol_pct}%`, r.drivers.tight_spec ? "tight (≤5%) adds risk" : "")}</div>
  <div class="card mt"><h2>Risk score drivers</h2>${barH([
    { label: "Deviations × 28", value: r.drivers.deviations * 28 },
    { label: "(99 − yield) × 6", value: Math.max(0, (99 - r.drivers.yield_pct) * 6) },
    { label: "Tight spec", value: r.drivers.tight_spec ? 6 : 0 },
    { label: "Data uncertainty", value: r.drivers.data_uncertainty },
  ], { digits: 1, title: "Points added to the 0–100 score (transparent heuristic, V0.1)" })}</div>
  <div class="card mt"><h2>Unit-weight process capability — ${own ? "this product's history" : "closest historical product"}</h2>
  ${!cap ? `<div class="state">No comparable product.</div>` : cap.insufficient ? `<div class="state warn">Insufficient measured checks (${cap.n}).</div>` :
    `<p>${esc(ref.id)} · ${esc(ref.name)} — n = ${cap.n} measured checks, mean ${cap.mean.toFixed(1)} mg, Cpk <strong>${cap.cpk.toFixed(2)}</strong>, ${cap.oos} out of spec.</p>${spc(cap.values, { lsl: cap.lsl, usl: cap.usl, mean: cap.mean, unit: "mg" })}`}
  </div>`;
}

function cost() {
  const s = selected();
  if (!s) return `<div class="state warn">No feasible plan.</div>`;
  const c = s.cost, L = c.lines;
  const items = [
    ["Material (incl. scrapped)", L.material], ["Packaging", L.packaging], ["Labour", L.labor], ["Machine", L.machine],
    ["QC release testing", L.qc_release], ["Overhead", L.overhead], ["Deviation investigation", L.deviation_investigation], ["Rework", L.rework],
  ].map(([label, value]) => ({ label, value }));
  const sens = sensitivity(S.order, { ...s.plan }, c);
  const be = breakEvenQty(c, S.order.price_per_unit);
  return `<h1>Cost & Profitability</h1>
  <p class="sub">Plan ${esc(s.id)}. Each cost is counted once; cost of poor quality is a breakdown, not an extra charge.</p>
  <div class="grid g4">${kpi("Unit cost", usd(c.unit_cost, 4), `pessimistic ${usd(s.cost_pessimistic.unit_cost, 4)}`)}${kpi("Gross margin", pct(c.gross_margin), `profit ${usd(c.gross_profit)}`)}${kpi("Minimum viable price", usd(c.min_viable_price, 4), `at ${pct(S.order.target_margin, 0)} target margin`)}${kpi("Break-even quantity", Number.isFinite(be) ? num(Math.ceil(be)) : "n/a", "covers batch fixed costs")}</div>
  <div class="grid g2 mt">
    <div class="card">${barH(items, { unit: "$", title: "Expected cost build-up (USD)" })}<p class="small">Total ${usd(c.total)} vs revenue ${usd(c.revenue)}.</p></div>
    <div class="card"><h2>Cost of poor quality</h2><table><tbody>
      <tr><td>Scrapped material <span class="muted small">(already inside Material)</span></td><td class="n">${usd(c.copq.scrap_material_included_in_material)}</td></tr>
      <tr><td>Deviation investigations</td><td class="n">${usd(c.copq.deviation_investigation)}</td></tr>
      <tr><td>Expected rework</td><td class="n">${usd(c.copq.rework)}</td></tr>
      <tr><td><strong>COPQ total</strong></td><td class="n"><strong>${usd(c.copq.total)}</strong> · ${pct(c.copq.total / c.total)} of cost</td></tr></tbody></table>
      <p class="small muted">Fixed per-order cost (setup, QC release, overhead): ${usd(c.fixed_cost)} · variable ${usd(c.variable_cost_per_unit, 4)}/unit.</p></div>
  </div>
  <div class="card mt"><h2>What moves profit most?</h2>${tornado(sens)}</div>`;
}

function optimize() {
  const o = S.opt;
  const rows = o.scenarios.map((s) => {
    const tags = Object.entries(o.tags).filter(([, id]) => id === s.id).map(([k]) => pill(k.replace("_", " "), "good")).join(" ");
    return `<tr class="clickable ${s.feasible ? "" : "dim"} ${s.id === S.selectedId ? "sel" : ""}" data-sid="${esc(s.id)}">
      <td>${esc(s.id)} ${tags}</td><td class="n">${num(s.start_qty_per_batch)}</td><td class="n">${s.lead_days}</td><td class="n">${usd(s.cost.gross_profit)}</td><td class="n">${pct(s.cost.gross_margin)}</td><td class="n">${s.risk.score.toFixed(0)}</td>
      <td class="small">${s.feasible ? pill("feasible", "good") + (s.on_time_risk ? " " + pill("late if pessimistic", "warn") : "") : s.violations.map(esc).join("<br>")}</td></tr>`;
  }).join("");
  const pts = o.scenarios.map((s) => ({ x: s.lead_days, y: s.cost.gross_profit, feasible: s.feasible, highlight: s.id === S.selectedId, label: `${s.id}: ${s.lead_days} d, ${usd(s.cost.gross_profit)}` }));
  return `<h1>Optimization Studio</h1>
  <p class="sub">${o.scenarios.length} options = lines in the ${esc(S.order.product.form)} family × 1–4 batches × 1–2 shifts. Hard constraints: validated room, validated batch size, capacity before the due date, crew. ${o.feasibleCount} feasible. Click a row to inspect it on every page.</p>
  <div class="card">${scatter(pts, { xLabel: "Expected lead time (days)", yLabel: "Expected gross profit", vline: S.order.due_days })}<p class="small muted">Filled = feasible, hollow red = violates a constraint.</p></div>
  <div class="card mt"><table><thead><tr><th>Option</th><th class="n">Start qty / batch</th><th class="n">Lead days</th><th class="n">Gross profit</th><th class="n">GM</th><th class="n">Risk</th><th>Feasibility</th></tr></thead><tbody>${rows}</tbody></table>
  <p class="small muted">Method: exhaustive search over a small explicit space (transparent and exact for V0.1). A MILP solver (e.g. Pyomo) is on the roadmap for multi-order scheduling.</p></div>`;
}

function decision() {
  const d = S.decision;
  return `<h1>Commercial Decision Center</h1>
  <div class="card decision ${d.tone}"><div class="muted small">Recommendation</div><div class="verdict">${esc(d.decision)}</div><p>${esc(d.headline)}</p>
  ${d.quote ? `<p>Minimum viable price ${usd(d.quote.min_viable, 4)}/unit · suggested quote <strong>${usd(d.quote.suggested, 4)}/unit</strong>${d.quote.buffer ? ` (incl. ${pct(d.quote.buffer, 0)} risk/data buffer)` : ""} · current ${usd(S.order.price_per_unit, 4)}.</p>` : ""}</div>
  <div class="card mt"><h2>Why</h2><ul>${d.reasons.map((r) => `<li>${esc(r)}</li>`).join("")}</ul></div>
  <div class="state mt"><strong>Human review required.</strong> This is research decision support on synthetic data. It does not approve specifications, change validated process parameters, schedule equipment or release batches. QA and operations sign-off apply.</div>`;
}

function knowledge() {
  const d = S.dataset;
  const dq = dataQualitySummary(d.inspections);
  const pid = S.order.product.id !== "CUSTOM" && !S.order.product.cold_start ? S.order.product.id : "P001";
  const nv = naiveVsCorrectMean(d.inspections, pid);
  const bench = productBenchmarks(d);
  const load = lineLoad(d.lines);
  return `<h1>Manufacturing Knowledge Base & Data Quality</h1>
  <p class="sub">A blank cell is not a zero. Each inspection record carries an explicit status.</p>
  <div class="card"><h2>Inspection records by status</h2><table><thead><tr><th>Check</th>${Object.values(STATUS).map((s) => `<th class="n">${s.replace("_", " ")}</th>`).join("")}<th class="n">Completeness*</th></tr></thead><tbody>
    ${dq.map((r) => `<tr><td>${r.check_type}</td>${Object.values(STATUS).map((s) => `<td class="n">${r[s]}</td>`).join("")}<td class="n">${r.completeness == null ? "—" : pct(r.completeness)}</td></tr>`).join("")}
  </tbody></table><p class="small muted">*Measured ÷ records that should exist (excludes Not applicable and Machine stopped).</p></div>
  <div class="grid g2 mt"><div class="card"><h2>Why statuses matter (${esc(pid)} unit weight)</h2>
    <p>Treating every non-measurement as 0: <strong>${nv.naive.toFixed(1)} mg</strong><br>Using measured checks only: <strong>${nv.correct.toFixed(1)} mg</strong></p>
    <p class="small muted">${nv.n_measured} of ${nv.n_records} applicable records were measured. The naive average would trigger a false "under-weight" signal.</p></div>
    <div class="card"><h2>Line load (committed backlog)</h2>${barH(load.map((l) => ({ label: l.line_id, value: l.load_pct * 100, color: l.load_pct > 0.6 ? "#B5651D" : "#20374D" })), { unit: "%", title: "Backlog as % of weekly hours" })}</div></div>
  <div class="card mt"><h2>Product benchmarks</h2><table><thead><tr><th>Product</th><th>Form</th><th class="n">Batches</th><th class="n">Yield %</th><th class="n">Line eff.</th><th class="n">Downtime /100k</th><th class="n">Giveaway %</th><th class="n">Dev./batch</th><th class="n">Cpk weight</th></tr></thead><tbody>
    ${bench.map((b) => `<tr class="${b.n_batches ? "" : "dim"}"><td>${b.product_id} · ${esc(b.name)}</td><td>${b.form}</td><td class="n">${b.n_batches}</td>${["yield_pct", "line_efficiency", "downtime_per_100k", "giveaway_pct", "deviations_per_batch"].map((k) => `<td class="n">${b[k] == null ? "—" : b[k].toFixed(k === "line_efficiency" ? 3 : 2)}</td>`).join("")}<td class="n">${b.cpk_weight ?? "—"}</td></tr>`).join("")}
  </tbody></table></div>`;
}

function validationTable(res) {
  const header = `<tr><th>Target</th>${METHODS.map((m) => `<th class="n">${METHOD_LABEL[m]}</th>`).join("")}</tr>`;
  const body = TARGETS.map((t) => {
    const m = res.metrics[t.key];
    const best = METHODS.reduce((a, b) => (m[b].mae < m[a].mae ? b : a));
    return `<tr><td>${esc(t.label)}</td>${METHODS.map((k) => `<td class="n ${k === best ? "best" : ""}">${m[k].mae.toFixed(3)}<br><span class="small muted">RMSE ${m[k].rmse.toFixed(3)} · cover ${pct(m[k].coverage90, 0)}</span></td>`).join("")}</tr>`;
  }).join("");
  return `<table><thead>${header}</thead><tbody>${body}</tbody></table>`;
}

function validation() {
  const v = S.validation;
  const lopo = summarize(v.lopo), temp = summarize(v.temporal);
  const lines = (sum) => sum.map((r) => `<li>${esc(r.label)}: best = ${METHOD_LABEL[r.best]} (MAE ${r.best_mae.toFixed(3)} vs baseline ${r.baseline_mae.toFixed(3)}, ${r.improvement > 0 ? pct(r.improvement) + " better" : "no improvement"})</li>`).join("");
  return `<h1>Model Validation</h1>
  <p class="sub">Out-of-sample only. Cells: MAE (bold = lowest), RMSE, and share of actuals inside the 90% interval (target ≈ 90%).</p>
  <div class="card"><h2>${esc(v.lopo.name)}</h2><p class="small muted">${v.lopo.products} products, ${v.lopo.batches} batches. The held-out product's batches are never in training — this simulates a product the plant has never made.</p>${validationTable(v.lopo)}<ul class="small">${lines(lopo)}</ul></div>
  <div class="card mt"><h2>${esc(v.temporal.name)}</h2><p class="small muted">Test batches start on/after ${esc(v.temporal.cutoff_date)}. Earlier history only.</p>${validationTable(v.temporal)}<ul class="small">${lines(temp)}</ul></div>
  <div class="state mt"><strong>How to read this.</strong> On synthetic data these numbers show the method works as designed; they do not prove savings in a real plant. When a product has history, its own average is hard to beat; cross-product methods earn their keep on cold-start products. Baselines are kept and losses are reported.</div>`;
}

function report() {
  const s = selected(), d = S.decision, o = S.order, v = S.validation ? summarize(S.validation.lopo) : [];
  return `<div class="noprint" style="display:flex;justify-content:space-between;align-items:center"><h1>Decision Report</h1><button class="btn" id="print">Print / save as PDF</button></div>
  <div class="card"><h2>Quality-to-Profit · Order decision brief</h2><p class="small muted">Generated ${new Date().toISOString().slice(0, 10)} · V0.1 · synthetic data · decision support only</p>
  <table><tbody>
    <tr><td>Product</td><td>${esc(o.product.name)} (${esc(o.product.form)}, ${esc(o.product.material)}, ${o.product.unit_weight_mg} mg, ±${o.product.tol_pct}%${o.product.needs_rh ? ", humidity-controlled" : ""})${o.product.cold_start ? " — never produced" : ""}</td></tr>
    <tr><td>Order</td><td>${num(o.qty)} units at ${usd(o.price_per_unit, 4)} · target margin ${pct(o.target_margin, 0)} · due ${o.due_days} days</td></tr>
    <tr><td>Recommendation</td><td><strong>${esc(d.decision)}</strong> — ${esc(d.headline)}</td></tr>
    ${d.quote ? `<tr><td>Quote guidance</td><td>Min viable ${usd(d.quote.min_viable, 4)} · suggested ${usd(d.quote.suggested, 4)} per unit</td></tr>` : ""}
    ${s ? `<tr><td>Plan</td><td>${esc(s.id)} · ${s.n_batches} batch(es) × ${num(s.start_qty_per_batch)} started units · lead ${s.lead_days} days (pessimistic ${s.lead_days_pessimistic})</td></tr>
    <tr><td>Financials (expected)</td><td>Revenue ${usd(s.cost.revenue)} · cost ${usd(s.cost.total)} · gross profit ${usd(s.cost.gross_profit)} (${pct(s.cost.gross_margin)}); pessimistic ${pct(s.cost_pessimistic.gross_margin)}</td></tr>
    <tr><td>Process forecast</td><td>Yield ${s.pred.chosen.yield_pct.mean.toFixed(2)}% [${s.pred.chosen.yield_pct.lo.toFixed(2)}–${s.pred.chosen.yield_pct.hi.toFixed(2)}] · ${num(s.cost.hours, 1)} production hours · quality risk ${s.risk.band} (${s.risk.score.toFixed(0)}/100)</td></tr>
    <tr><td>Evidence</td><td>Data sufficiency ${esc(s.pred.sufficiency.label)} — ${esc(s.pred.sufficiency.detail)}</td></tr>` : ""}
  </tbody></table>
  <h2 class="mt">Rationale</h2><ul>${d.reasons.map((r) => `<li>${esc(r)}</li>`).join("")}</ul>
  <h2 class="mt">Model reliability (cold-start validation)</h2><ul class="small">${v.map((r) => `<li>${esc(r.label)}: ${METHOD_LABEL[r.best]}, ${r.improvement > 0 ? pct(r.improvement) + " lower MAE than baseline" : "no gain over baseline"}</li>`).join("")}</ul>
  <p class="small muted mt">Limits: synthetic data; heuristic risk score; exhaustive search over a small option set. Requires QA/operations review. Not a validated GMP system.</p></div>`;
}

// ---------- boot ----------
function boot() {
  try {
    S.dataset = generateDataset();
    S.order = defaultOrder(S.dataset.products[0]);
    S.order.price_per_unit = priceFromMarkup(S.order);
    recompute();
    S.validation = { lopo: leaveOneProductOut(S.dataset), temporal: temporalHoldout(S.dataset) };
    render();
  } catch (e) {
    console.error(e);
    document.getElementById("main").innerHTML = `<div class="state error">Failed to start: ${esc(e.message)}</div>`;
  }
}
boot();
