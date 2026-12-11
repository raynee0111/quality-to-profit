# Competitive Analysis — research template (not yet filled)

> Rule: no claims without a source. Do not call this product "first" or "better" until evidence supports it. Fill each cell from vendor sites, docs, analyst notes or customer interviews, and cite the source.

| Dimension | Siemens Opcenter | MasterControl | BatchMaster ERP | Seeq | WinSPC | Minitab | SafetyChain | Quality-to-Profit V0.1 |
|---|---|---|---|---|---|---|---|---|
| Target customer | | | | | | | | High-mix, low-volume contract manufacturers |
| Core job | | | | | | | | Pre-order cost / risk / lead-time prediction + quote |
| Data integration | | | | | | | | CSV / synthetic only |
| Predictive capability | | | | | | | | Similarity k-NN, ridge, baselines |
| Optimisation | | | | | | | | Single-order constrained search |
| Regulatory features (Part 11, Part 111) | | | | | | | | None — decision support only |
| Pricing / business model | | | | | | | | — |
| Implementation complexity | | | | | | | | Static web app |
| Customer ROI evidence | | | | | | | | None yet |
| Sources | | | | | | | | — |

## Differentiation hypotheses to test (not conclusions)
1. Cross-product knowledge transfer for cold-start orders
2. One model from quality signals to quote (quality-to-profit)
3. Uncertainty-aware, explainable recommendations
4. Lightweight deployment on top of existing ERP / MES / QMS

## Validation plan
- 5–8 interviews:
  - operations / planning managers
  - commercial / pricing roles at contract manufacturers
- Question: how is a new-product quote built today, how long does it take, and what goes wrong?
- Evidence that would change the direction:
  - quotes are already accurate
  - the binding constraint is elsewhere (e.g. materials lead time)
