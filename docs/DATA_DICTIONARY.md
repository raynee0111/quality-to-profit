# Data Dictionary — synthetic dataset (seed 2026)

All values are fictional. Regenerate the CSVs with `npm run export-data`.

## products.csv
| Field | Type | Meaning |
|---|---|---|
| id | string | P001… |
| name | string | Fictional product name |
| form | enum | `softgel`, `hard_capsule`, `tablet`, `powder` = equipment family |
| material | enum | `oil_based`, `vitamin_blend`, `herbal_extract`, `mineral`, `hygroscopic_probiotic` |
| unit_weight_mg | number | Target fill weight per dosage unit |
| packaging | enum | `bottle_60`, `bottle_120`, `blister_30`, `pouch_30` |
| tol_pct | number | ± unit-weight tolerance (%) |
| needs_rh | bool | Requires a humidity-controlled, validated room |
| customer_id | string | Fictional brand owner |
| cold_start | bool | Quoted but never produced (no batch history) |
| spec_version | string | Specification version the inspections were checked against |
| price_markup | number | Demo only: fictional customer target price = markup × modelled unit cost |

## lines.csv
| Field | Meaning |
|---|---|
| id, form | Line and the dosage form it can run |
| rate | Rated speed, units/hour |
| machine_rate | USD per machine hour |
| crew | Operators per running hour |
| setup_hr | Setup / changeover hours per batch |
| validated_rh | Line sits in a validated humidity-controlled room |
| min_batch, max_batch | Validated batch size range (started units) |
| hours_per_week | Single-shift weekly capacity |
| backlog_hr | Hours already committed |

## batches.csv
| Field | Meaning |
|---|---|
| id, product_id, customer_id, line_id, start_date | Keys and context |
| order_qty | Units started |
| good_units | Units passing |
| yield_pct, scrap_pct | good ÷ started; 100 − yield |
| line_efficiency | Actual ÷ rated speed |
| downtime_hr, downtime_per_100k | Unplanned stop hours (total and per 100k units) |
| duration_hr, labor_hr | Setup + manufacture + packaging + downtime; × crew |
| material_kg, giveaway_pct | Fill material used; overfill above target weight |
| deviations, rework_hr | Deviation count; rework hours |
| rh_controlled_room | Ran in a validated humidity-controlled room |

## inspections.csv
| Field | Meaning |
|---|---|
| batch_id, product_id, checkpoint | 8 scheduled checkpoints per batch |
| check_type | `unit_weight`, `hardness`, `cap_torque`, `room_temp`, `room_rh` |
| status | `MEASURED` · `NOT_APPLICABLE` (e.g. hardness on a softgel, torque on a pouch) · `MACHINE_STOPPED` (line idle at that time) · `PENDING` · `OVERDUE` · `MISSING` |
| value | Only for `MEASURED`; empty otherwise — **never zero-fill** |
| unit, lsl, usl, spec_version | Units and specification limits |

**Completeness** = MEASURED ÷ (records − NOT_APPLICABLE − MACHINE_STOPPED).
