# Assumptions (all adjustable in `js/data.js`, `js/optimize.js`, `js/commercial.js`)

These are **illustrative values chosen for a plausible demo**, not industry benchmarks or any company's figures. Change them, then re-run `npm run validate`.

## Cost (USD) — `COST_ASSUMPTIONS`
| Item | Value |
|---|---|
| Fill material per kg | oil-based 18 · vitamin blend 42 · herbal extract 55 · mineral 9 · probiotic 160 |
| Shell / excipient per 1,000 units | softgel 3.20 · hard capsule 1.60 · tablet 0.60 · powder 0 |
| Labour rate | 28 per hour; second-shift premium 15% |
| QC release testing | 1,800 per batch |
| Overhead | 1,200 per batch |
| Rework | 16 crew-hours per rework event |
| Deviation investigation | 650 per deviation |
| Packaging | per container: bottle-60 0.42 · bottle-120 0.55 · blister-30 0.38 · pouch-30 0.30 |

## Planning — `PLANNING`
| Item | Value |
|---|---|
| Working days per week | 5 |
| Second-shift capacity factor | ×1.6 |
| Softgel drying | 3 days |
| QC release | 5 days |
| Batches per order | 1–4 |

## Commercial policy — `POLICY`
| Item | Value |
|---|---|
| Negotiate band | up to 10 margin points below target |
| Price buffer | +5% when quality risk is High; +3% when data sufficiency is Low or Insufficient |

## Synthetic process truth (used only to generate history)
Yield, efficiency, downtime, giveaway and deviations depend on:
- material (probiotics are harder)
- mineral tablets
- softgel form
- small batch size
- running a humidity-sensitive product in an uncontrolled room
- a hidden product-level random effect

Predictive models never see this function.

## Quality risk score (heuristic, V0.1)
`28 × predicted deviations + 6 × (99 − predicted yield) + 6 if tolerance ≤ 5% + 0 / 8 / 18 for high / medium / low data sufficiency`, capped at 0–100.
