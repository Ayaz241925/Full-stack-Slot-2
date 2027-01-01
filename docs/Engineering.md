# Ayaz 241925 — engineering work record

## Independent implementation
This project is developed from the official Slot 2 starter, preserved as its own baseline commit, using an interleaved column constraint search and bitset decision planner. It is distinct from other students' work. AI assistance was used for requirements analysis, implementation, test creation and documentation; the named student must run and understand the submitted work and record their own independent practical checks.

## Three decisions
1. Interleave Dawn/Dusk positions by column, one unique fragment bit per physical strip. Reject exterior markers at internal seams, compare legacy disagreements by distinct box and implement before on the same row. Verify the exact physical keys with a separate row-then-complement checker.
2. Represent surviving arrangements and possible inspections as masks. Memoize exact states by survivor mask, available test mask, remaining credits and blank allowance. Compare lexicographic objective (worst pairs, expected pairs, expected credits, inspection ID) with an independent small-budget exhaustive tree.
3. Compare constant baseline, batch-gradient logistic and deterministic depth-five decision tree using held-out batch splits. Keep physical classification independent of ranking. Report actual calibration bands and a poor session. Test formula agreement between offline and API.
4. Persist accepted commands in PostgreSQL transaction with advisory lock then row lock. Historical responses use the requested version and immutable collection/model fingerprint in the cache key. Duplicate exact commands replay the original accepted response. Superseded transcript corrections retain their preceding journal entry.
5. Use a dedicated Compose project palimpsest-ayaz and host ports 18082, 13101, 19091. Build one application image and reuse it for both replicas, preserve DB volume.

## Agile board and definition of done
| Story | Acceptance criteria | State |
|---|---|---|
| Exhaustive reconstruction | independent key comparison, Flood and Ash | local checked |
| Inspection decisions | blank and shared patch constraints, exact tree parity | local checked |
| UI journeys | 1366 desktop and 390 examiner, publish/history | local checked |
| Versioned evidence | exact duplicate replay and stale version rejection | local checked |
| ML selection | batch split, three methods, Brier and bands | local checked |
| Distributed release | real DB/cache integration, loss/recovery, rollback | pending lab verification |

Done requires type/format check, successful build, independent tests, reachable UI, role enforcement, documentation and reproducible release evidence. Do not claim a reviewed pull request, registry digest, migration, backup/restore, dashboard alert or rollback until actually performed.

## Review and limits
The cloud run uses single-process SQL.js for actual API and browser checks; this is not PostgreSQL/Redis load evidence. Actual lab deployment, real PostgreSQL concurrency and query plan, multi-replica request distribution, cache outage, alerts, migration/backup/restore, GitHub CI/GHCR approved release and rollback require the exam environment. The supplied Compose, monitoring and CI files help reproduce the release; source alone does not prove these items.
