// knowledge.js — Module 01 (Knowledge Base: data quality & context) + Module 02 (Manufacturing Intelligence).

import { STATUS, CHECK_TYPES } from "./data.js";
import { mean, std, round } from "./stats.js";

/** Count inspection records by status for each check type. */
export function dataQualitySummary(inspections) {
  const rows = CHECK_TYPES.map((type) => {
    const recs = inspections.filter((r) => r.check_type === type);
    const counts = Object.fromEntries(Object.values(STATUS).map((s) => [s, 0]));
    recs.forEach((r) => counts[r.status]++);
    const applicable = recs.length - counts.NOT_APPLICABLE;
    const scheduledWhileRunning = applicable - counts.MACHINE_STOPPED;
    return {
      check_type: type, total: recs.length, ...counts,
      // Completeness only counts records that SHOULD exist (applicable, line running).
      completeness: scheduledWhileRunning > 0 ? counts.MEASURED / scheduledWhileRunning : null,
    };
  });
  return rows;
}

/**
 * Shows why statuses matter: averaging with non-measurements coerced to 0
 * (a common spreadsheet mistake) versus averaging only MEASURED values.
 */
export function naiveVsCorrectMean(inspections, productId, checkType = "unit_weight") {
  const recs = inspections.filter((r) => r.product_id === productId && r.check_type === checkType && r.status !== STATUS.NOT_APPLICABLE);
  const naive = mean(recs.map((r) => (r.status === STATUS.MEASURED ? r.value : 0)));
  const measured = recs.filter((r) => r.status === STATUS.MEASURED).map((r) => r.value);
  return { naive, correct: mean(measured), n_records: recs.length, n_measured: measured.length };
}

/** Process capability for one product + check type, using MEASURED values only. */
export function capability(inspections, productId, checkType = "unit_weight") {
  const recs = inspections.filter((r) => r.product_id === productId && r.check_type === checkType && r.status === STATUS.MEASURED);
  if (recs.length < 10) return { n: recs.length, insufficient: true };
  const xs = recs.map((r) => r.value);
  const m = mean(xs), s = std(xs);
  const { lsl, usl } = recs[0];
  const cpk = Math.min(usl - m, m - lsl) / (3 * s);
  const oos = xs.filter((x) => x < lsl || x > usl).length;
  return { n: xs.length, mean: m, sd: s, lsl, usl, cpk, oos, values: recs.map((r) => ({ batch: r.batch_id, cp: r.checkpoint, v: r.value })) };
}

/** Historical performance per product (Module 02 output used for benchmarking). */
export function productBenchmarks(dataset) {
  return dataset.products.map((p) => {
    const bs = dataset.batches.filter((b) => b.product_id === p.id);
    const cap = capability(dataset.inspections, p.id);
    return {
      product_id: p.id, name: p.name, form: p.form, n_batches: bs.length,
      yield_pct: bs.length ? mean(bs.map((b) => b.yield_pct)) : null,
      line_efficiency: bs.length ? mean(bs.map((b) => b.line_efficiency)) : null,
      downtime_per_100k: bs.length ? mean(bs.map((b) => b.downtime_per_100k)) : null,
      giveaway_pct: bs.length ? mean(bs.map((b) => b.giveaway_pct)) : null,
      deviations_per_batch: bs.length ? mean(bs.map((b) => b.deviations)) : null,
      cpk_weight: cap.insufficient ? null : round(cap.cpk, 2),
    };
  });
}

/** Simple bottleneck view: committed backlog vs weekly capacity per line. */
export function lineLoad(lines) {
  return lines.map((l) => ({ line_id: l.id, form: l.form, backlog_hr: l.backlog_hr, hours_per_week: l.hours_per_week, load_pct: l.backlog_hr / l.hours_per_week }));
}
