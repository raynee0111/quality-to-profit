# Changelog

## 0.1.1 — 2026-12-10
- Reframed as an industry-agnostic commercial decision tool for high-mix contract manufacturing; added `docs/BUSINESS_CASE.md` (observations → hypotheses → optimisation ideas → value levers → validation plan).
- New *Business Case & Value Levers* page: live quote-accuracy lever (plant-wide average vs similar products) and plan-choice lever (habitual default vs constrained optimum).
- UI wording: "Dosage form" → "Product family (equipment family)".

## 0.1.0 — 2026-12-11
- Functional decision MVP: one order from historical data → matching → prediction → cost → constrained optimisation → commercial decision → report.
- Synthetic dataset with explicit inspection statuses (no zero-filling).
- Four prediction methods with 90% intervals; leave-one-product-out and temporal validation (`docs/VALIDATION.md`).
- 12 automated tests, including a data-leakage check.

### Known issues / next (V0.2)
- k-NN intervals under-cover (≈70–82% vs 90% target) → widen / calibrate.
- Blend product-specific and similarity estimates when history exists (hierarchical shrinkage).
- Learn similarity weights; repeat validation across seeds.
