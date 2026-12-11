# Business Case — from operating observations to optimization ideas

> Status: **hypotheses**, not findings. The observations describe common patterns in high-mix contract manufacturing. They have not been measured across the industry. The prototype runs on synthetic data, and the validation plan at the end says what evidence would confirm or overturn each idea.

## 1. The business problem
Contract manufacturers sell **capacity and know-how**, not a fixed catalogue. Every quote is a bet made before production starts:
- what it will cost
- how much will be lost to scrap and rework
- how long it will take
- whether it fits the schedule

Margin is won or lost on that bet. The difficulty grows with:
- **High mix, low volume.** Many products and customers, small and irregular orders, short runs.
- **Cold starts.** A new product or customer arrives with no history of its own.
- **Regulated quality.** Specifications and validated conditions cannot be traded away for speed or cost.

**Core question.** How can a manufacturer reuse what it learned on *other* products to quote and plan *new* orders more accurately, while keeping quality and compliance as hard limits?

## 2. Where this applies
The method uses only generic concepts:
- product family / equipment family
- material and size attributes
- packaging
- tolerance
- environmental requirements
- batch size
- capacity and cost rates

| Sector | "Product family / equipment family" | Typical cold-start situation |
|---|---|---|
| Nutraceuticals & dietary supplements *(demo dataset)* | softgel, capsule, tablet, powder lines | New brand formula on an existing line type |
| Pharmaceutical CDMO | granulation, compression, coating, fill-finish | Tech transfer of a new molecule or formulation |
| Food & beverage co-packing | filling, extrusion, baking, bottling lines | New SKU / recipe for a private label |
| Cosmetics & personal care | liquid fill, cream/emulsion, stick, powder | Seasonal or launch SKUs with short runs |
| Medical device contract manufacturing | molding, assembly, sterilization, packaging | New component or kit configuration |
| Electronics / industrial job shops | SMT lines, machining cells | One-off or low-volume custom builds |

Moving to another sector means swapping the configuration (families, lines, attributes and cost rates in `js/data.js`). The matching, prediction, cost, optimisation and decision logic stay the same.

## 3. Observations → hypotheses → optimization ideas
| # | Business observation (pattern) | Hypothesis to test | Optimization idea | Module |
|---|---|---|---|---|
| O1 | Quotes for new products are often built from a generic average or a planner's judgement | Pricing a cold-start order from *similar* products' history gives a smaller cost error than a plant-wide average | Similarity-based cost and yield forecast with an explicit confidence level | 03, 04, 05 |
| O2 | Quality records are captured on the floor but rarely feed commercial decisions | Linking yield, deviations and rework to the quote shows hidden margin leakage (COPQ) | Put cost of poor quality into every quote; price risk explicitly instead of padding | 02, 05, 07 |
| O3 | Blank cells mean different things (not applicable, machine stopped, missed) | Treating them all as missing or zero produces false quality signals and wrong benchmarks | Status-aware data model; completeness measured only on records that should exist | 01 |
| O4 | Line, batch-split and shift choices are made by habit | Comparing all feasible options finds plans with higher profit or shorter lead time at equal quality | Constrained scenario optimisation: validated conditions and batch sizes are hard constraints | 06 |
| O5 | Accept/decline calls rely on headline margin, without uncertainty or capacity | A decision rule using pessimistic margin, lead-time risk and data sufficiency reduces bad commitments | Accept / Negotiate / Decline with a minimum viable price and reasons | 07 |
| O6 | Forecasts are not compared with actuals after the run | Closing the loop improves the next quote | Forecast-vs-actual tracking and reviewed model updates | 08 (proposed) |

## 4. Value levers (how this would make or save money)
| Lever | Mechanism | Measured in the prototype as |
|---|---|---|
| Quote accuracy | Fewer under-priced orders and fewer lost deals from over-pricing | *Business Case* page: unit cost from the plant-wide average vs from similar products |
| Plan choice | Better line / batch / shift choice under the same constraints | *Business Case* page: recommended plan vs a habitual default plan |
| Cost of poor quality | Visibility of scrap, deviations and rework per order | COPQ breakdown on *Cost & Profitability* |
| Commitment risk | Avoid promising dates or margins the plant cannot meet | Pessimistic lead time and margin on *Commercial Decision* |

Rule: savings are reported separately as **cash** (material, labour), **capacity** (hours freed) and **risk avoided**. They are never added into one headline number.

## 5. What would prove this wrong
- **Accurate quotes already.** Interviews show quotes are already within a few percent of actual cost. → O1 has little value; focus on scheduling instead.
- **Materials are the bottleneck.** Lead time is dominated by raw-material lead times rather than line capacity. → Extend the model to procurement before refining line optimisation.
- **History doesn't transfer.** Cross-product similarity doesn't beat a simple average on real historical data. → Keep the baseline and stop.

## 6. Validation plan
1. **Interviews (5–8).** Operations / planning, commercial / pricing and finance roles at contract manufacturers across at least two sectors. Ask how a new-product quote is built today, how often it misses, and what a miss costs.
2. **Data test.** With permission and anonymised data, or public or synthetic data, re-run `npm run validate` on real batch history.
3. **Pilot metric.** Absolute error of the quoted cost vs actual cost on the next N new-product orders, compared with the current method.
