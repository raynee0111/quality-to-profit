# Architecture — V0.1

## Decision flow (module dependencies)
```mermaid
flowchart LR
  D[01 Knowledge Base<br/>data.js · knowledge.js] --> S[03 Cross-Product Matching<br/>similarity.js]
  D --> M[02 Manufacturing Intelligence<br/>benchmarks · Cpk · line load]
  S --> P[04 Prediction<br/>predict.js]
  D --> P
  P --> F[05 Financial Model<br/>finance.js]
  P --> O[06 Optimisation<br/>optimize.js]
  F --> O
  O --> C[07 Commercial Decision<br/>commercial.js]
  C --> R[Decision Report]
  D --> V[Validation<br/>validate.js]
  P --> V
  V -.-> L[08 Continuous Learning<br/>proposed]
```

| Module | Input | Method | Output | Used by |
|---|---|---|---|---|
| 01 Knowledge base | seed, assumptions | synthetic generator; explicit inspection statuses | products, lines, batches, inspections | all |
| 02 Manufacturing intelligence | batches, inspections | means, Cpk (measured only), backlog ratio | benchmarks | UI, risk context |
| 03 Matching | order attributes, history | weighted Gower similarity within equipment family | comparables, sufficiency | 04 |
| 04 Prediction | comparables, history | 4 methods, 90% intervals | per-unit targets → hours, labour, material | 05, 06 |
| 05 Finance | ops plan, cost assumptions | activity costing, COPQ breakdown | cost, margin, min quote, break-even | 06, 07 |
| 06 Optimisation | order, lines, 04, 05 | exhaustive search with hard constraints | ranked feasible plans + violations | 07 |
| 07 Commercial | best plan, policy | margin vs target with explicit buffers | decision, quote, reasons | report |

## Layering
- **Data:** `data.js` (generation and assumptions)
- **Business logic and models:** `knowledge.js`, `similarity.js`, `predict.js`, `finance.js`, `optimize.js`, `commercial.js`, `validate.js`. These are pure functions with no DOM access, and all are tested in Node.
- **Presentation:** `app.js`, `charts.js`. They read one shared state and recompute the whole pipeline whenever an input changes.

## Entity relationship (target schema; V0.1 implements the shaded core in memory)
```mermaid
erDiagram
  CUSTOMER ||--o{ PRODUCT : "brands own"
  PRODUCT ||--o{ PRODUCT_SPEC : "versioned specs"
  CUSTOMER ||--o{ ORDER : places
  PRODUCT ||--o{ ORDER : "ordered as"
  ORDER ||--o{ BATCH : "produced in"
  LINE ||--o{ BATCH : runs
  BATCH ||--o{ INSPECTION : "checked by"
  BATCH ||--o{ MACHINE_EVENT : "downtime, stops"
  BATCH ||--o{ MATERIAL_CONSUMPTION : consumes
  ORDER ||--o{ QUOTATION : priced
  ORDER ||--o{ PREDICTION : forecast
  PREDICTION ||--o{ OPTIMIZATION_SCENARIO : evaluated
  BATCH ||--|| ACTUAL_OUTCOME : "closes loop"
  PRODUCT { string id string form string material float unit_weight_mg string packaging float tol_pct bool needs_rh }
  LINE { string id string form float rate bool validated_rh int min_batch int max_batch }
  BATCH { string id string product_id string line_id date start_date int order_qty float yield_pct float line_efficiency float downtime_hr int deviations }
  INSPECTION { string id string batch_id string check_type string status float value float lsl float usl string spec_version }
```
Customer → Brand → Product → Order → Batch → Process stage → Inspection are kept distinct. In V0.1, Order and Batch coincide for history, and Brand equals Customer.
