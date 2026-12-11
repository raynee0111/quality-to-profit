# Quality-to-Profit

**Cross-Product Manufacturing Intelligence & Profitability Optimization**
*Learn from Every Batch. Optimize Every Future Order.*

> Research prototype (V0.1) built on **synthetic data**. Decision support only: it does not approve specifications, change validated process parameters, or release batches.

<!-- After you enable GitHub Pages, replace the line below with your live link and add a screenshot -->
**Live Demo:** [Launch Quality-to-Profit](https://raynee0111.github.io/quality-to-profit/)

![Executive overview](docs/screenshot-overview.png)

---

## The business problem
Contract manufacturers sell **capacity and know-how**, not a fixed catalogue. Every quote is a bet, placed before production, on cost, scrap, lead time and schedule fit. The bet is hardest when:
- the work is **high-mix and low-volume**
- a product or customer is **new, with no history of its own**
- **quality and compliance limits** cannot be traded for cost or speed

> How can a manufacturer reuse what it learned on *other* products to quote and plan *new* orders more accurately, with quality as a hard constraint?

**Where it applies.** The model is built on generic concepts: product family / equipment family, material and size attributes, packaging, tolerance, environmental requirements, batch size, and capacity and cost rates. It therefore carries over to:
- nutraceuticals
- pharma CDMOs
- food & beverage co-packers
- cosmetics
- medical device CMOs
- electronics and industrial job shops

The demo dataset is a fictional supplement contract manufacturer. Moving to another sector means changing the configuration, not the logic.

**From observation to optimisation.** Six common operating patterns are framed as testable hypotheses, each mapped to an optimisation idea and a module. The full mapping, value levers and validation plan are in [docs/BUSINESS_CASE.md](docs/BUSINESS_CASE.md). The app's *Business Case* page computes two value levers live for any order:
- **quote accuracy** (plant-wide average vs similar products)
- **plan choice** (habitual default vs constrained optimum)

## What V0.1 does — one order, end to end
```
Historical batches → Cross-product matching → Performance prediction → Financial model
                  → Constrained optimisation → Commercial decision → Executive report
```
1. **Knowledge base & data quality.** Every inspection record has an explicit status: `MEASURED`, `NOT_APPLICABLE`, `MACHINE_STOPPED`, `PENDING`, `OVERDUE` or `MISSING`. Non-measurements are never treated as zero. The app shows how a naive zero-fill would distort the mean.
2. **Cross-product matching.** Gower-style similarity between the planned order and historical batches, covering material, unit weight, packaging, tolerance, humidity requirement, room and batch size. Knowledge is only transferred **within the same equipment family**.
3. **Prediction with uncertainty.** Yield, line efficiency, downtime, material giveaway and deviations, each with a 90% interval and data-sufficiency warnings. Four methods are shown side by side, so the simple baselines are never hidden.
4. **Financial model.** Material (including scrap), packaging, labour, machine, QC release, overhead, deviation investigation and rework. Cost of poor quality is shown as a breakdown and never double counted. Outputs: minimum viable price, break-even quantity and sensitivity analysis.
5. **Constrained optimisation.** All options across line × batches (1–4) × shifts (1–2). Hard constraints:
   - validated humidity-controlled room
   - validated batch size range
   - capacity and backlog before the due date
   - crew availability

   Infeasible options stay visible, with the reason.
6. **Commercial decision.** Accept / Negotiate / Decline, with a suggested quote that has explicit risk and data buffers, plus the reasons behind it. Human review is always required.
7. **Model validation.** Leave-one-product-out (cold start) and temporal holdout. Reports MAE, RMSE and 90%-interval coverage → [docs/VALIDATION.md](docs/VALIDATION.md).

## Headline validation result (synthetic data)
- **Cold start (product never seen):** a cross-product method beat the historical-average baseline on 4 of 5 targets. For example, similarity k-NN cut line-efficiency error by about 19%. For material giveaway, nothing beat the baseline.
- **With product history:** the product's own average was often best. A V0.2 task is to blend the two estimates.
- **Calibration:** k-NN 90% intervals covered only about 70–82% of actuals, so they are too narrow and are flagged for V0.2.

These numbers show that the method works as designed. They are **not** evidence of results in a real plant.

## Implemented vs proposed
| Module | V0.1 status |
|---|---|
| 01 Knowledge base (statuses, completeness, data lineage via seed) | ✅ implemented (synthetic generator; no real ingestion) |
| 02 Manufacturing intelligence (benchmarks, Cpk, line load) | ✅ basic |
| 03 Cross-product similarity | ✅ hand-weighted Gower; learned weights → proposed |
| 04 Prediction (4 methods, intervals, warnings) | ✅; transfer learning / hierarchical models → proposed |
| 05 Financial model (cost, COPQ, min quote, break-even, sensitivity) | ✅ |
| 06 Optimisation (exhaustive constrained search) | ✅ single order; multi-order MILP (Pyomo) → proposed |
| 07 Commercial decision | ✅ single order; customer/portfolio profitability → proposed |
| 08 Continuous learning (forecast vs actual, drift) | ⏳ proposed |

## Run locally
The app uses ES modules, so it must be served over http. Opening `index.html` by double-clicking will not work.
```bash
# Option A — Python (already installed with Anaconda)
python -m http.server 8080
# Option B — Node
npx serve -l 8080 .
```
Then open http://localhost:8080.

```bash
npm test               # 12 automated tests (Node 18+)
npm run validate       # regenerates docs/VALIDATION.md
npm run export-data    # writes the synthetic dataset to data/*.csv
```

## Repository map
```
index.html, css/            UI shell (desktop-first, responsive)
js/data.js                  synthetic dataset + cost assumptions        (Module 01)
js/knowledge.js             data quality, benchmarks, capability        (01–02)
js/similarity.js            cross-product matching                      (03)
js/predict.js               4 prediction methods, intervals, risk score (04)
js/finance.js               cost, COPQ, min quote, break-even           (05)
js/optimize.js              constrained scenario search                 (06)
js/commercial.js            accept / negotiate / decline                (07)
js/validate.js              leave-one-product-out + temporal holdout
js/app.js, js/charts.js     presentation layer (no external libraries)
tests/                      node:test suite
docs/                       business case, validation, architecture, data dictionary, assumptions
data/                       exported CSVs of the synthetic dataset
```

## Design principles
- Every number on screen comes from a calculation; there are no static charts.
- Baselines are kept, and losses are reported.
- Quality and regulatory constraints are hard constraints, never traded for profit.
- Implemented features and proposed ones are labelled separately.

## Data & confidentiality
All companies, products, customers and numbers are fictional and generated by `js/data.js` from documented assumptions ([docs/ASSUMPTIONS.md](docs/ASSUMPTIONS.md)). The business observations are general industry patterns framed as hypotheses; no company's data, formulas, lot numbers, costs or records are used.

## Author
Jui-Yu (Raynee) Kuo · M.S. Business Analytics, UC Irvine · [LinkedIn](https://www.linkedin.com/in/raynee-kuo-90b3b4330)

## License
MIT
