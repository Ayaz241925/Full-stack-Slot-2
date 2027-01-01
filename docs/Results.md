# Evidence summary

| Scenario | Physical | Denials | Affirmations | Finding |
|---|---:|---:|---:|---|
| Flood opening | 32 | 16 | 16 | Disputed |
| Flood T4=yes | 8 | 4 | 4 | Disputed |
| Flood T4=yes T5=no | 4 | 0 | 4 | Affirmed |
| Ash opening | 4 | 2 | 2 | Disputed |
| Ash L1=yes, L2=yes, L3=no | 0 | 0 | 0 | Conflict |
| Ash L3 revised to yes | 1 | 0 | 1 | Affirmed |

Flood proof requires T4 and T5. Minimum inconsistent Ash subset is L1,L2,L3; withdrawal of L1 is sufficient. Opening optimal inspection T6: worst 6, expected pairs 0.384 and expected cost 3.47. The independent budget-two tree compares every first decision.

ML: 1,350 fitting records (batches 1–75), 270 development (76–90), 540 held-out (91–120). Logistic selected after comparison with fitting-set constant and a decision tree. Final Brier 0.15962454833933823; API formula matches offline calculation. Worst test session 113. See evidence/model-evaluation.json.

Actual cloud verification:
- Type/format and build passed.
- 37 automated tests passed.
- 15 HTTP API checks, 3 Chromium browser journeys at 1366 and 390 widths, including read-only historical version.
- Flood published version 7, Ash published version 10.
- 100 warm-up reads; workload of 1,000 operations from 20 clients: 900 reads, 100 independent decisions, no unexpected failures, all 100 keys reconciled. Read p50 31.95 ms/p95 64.07 ms, write p50 71.86 ms/p95 174.38 ms, 501.84 ops/s. Evidence/load-local.json records hardware.

These are local SQL.js cloud results, not real PostgreSQL/Redis distributed performance. Docker and release evidence must be collected on the exam PC.
