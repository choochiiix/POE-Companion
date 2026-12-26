# Theorycrafting progress · 2026-12-26 UTC

Working base `main` at `f73f6af0`. Initial tracked diff and index clean. Existing untracked root implementation prompt and `docs/FEATURE-NOTES.md` belong to the user. Preserve them, all saved records, pinned data and historical reports. No release operations.

## Milestones

| Section | Status and evidence |
| --- | --- |
| 1. Baseline | Read project instructions, guides, roadmap, Phase 4 gate, code paths and source generators. Reproduced the fragmented Yoke sentence, missing multi-step route and Lightning Arrow advice dominated by source picks, tier and cost. See [before and after](THEORYCRAFTING-SUPPORT.md). |
| 2. Catalog | Implemented [normalization and provenance](THEORYCRAFTING-CATALOG.md), clause mappings, scope, evidence, structured checks and directed indexes. Offline audit and exact regeneration passed. Revision `discovery-1.9.1@fnv1a64-f8c64abba5a162f4`. 19,456 records, 58,794 clauses, 7,202 mapped and 6,929 rules. Preserve historical variants and the empty Oro record. |
| 3. Search | Bounded forward, reverse, bridge, missing, downside, scaling and trigger searches with explicit constraints, ordered replay, contradictions, removal, alternate sources, costs and score breakdown. Checked small exhaustive fixtures, shuffles, cycles and unmet prerequisites. Broader Optimize remains gated. |
| 4. Supports | Shared concept context and exact link validation for [advice and packages](THEORYCRAFTING-SUPPORT.md), Advisor, sequences, draft and isolated trial. No source-pick bonus. Tested conversion, independent Xoph clauses, duplicate permissions, disabled links and full groups. |
| 5. Player workspace | [Discover](THEORYCRAFTING.md) is integrated with the existing route, source modes, board staging, list and graph, saved concepts, source inspection, reference links, conditions, limits and narrow layouts. Explicit rebinding and session fallback protect old bytes. |
| 6. Plans | [Isolated preview](THEORYCRAFTING-TRIALS.md) validates item, skill, weapon, socket, cost, route and mastery choices, compares eligible metrics and preserves active builds. Explicit trigger setup stays in memory. No synthetic levels, rolls, spare points, automatic equipment or unstated DPS. |
| 7. Ideas | [Offline scan and revision replay](THEORYCRAFTING-IDEAS.md) share the search and installed rules. Local phrases are editable. Tested no history, wording-only and semantic changes, broken and opened routes, storage denial, cancellation and unchanged saved queries. |
| 8. Evidence | [Four benchmarks and three independent discoveries](THEORYCRAFTING-BENCHMARKS.md). Exact regeneration passed with deterministic trial IDs. All 18 retrievals ranked in the first four. Separate 23 verification records, 24 rejections, 21 trial cases and 90 cited effects. |
| 9. Production | Built and verified. [Production QA](THEORYCRAFTING-QA.md) covers all 16 integration steps, the eight layouts, isolated browser tests, exact commands and final timings. The strict gate below remains open. |

## Decisions and integration

Luna High workstreams covered the catalog, proof model, defence, triggers, mastery,
support advice, storage, proactive discovery, candidate plans and baseline browser QA.
Independent reviews checked readiness, encounter changes and saved-query replay.
The primary integration run verified the combined source, renderer and built output.
See [file ownership](FILE-ORGANIZATION.md) and [commands and evidence](THEORYCRAFTING-QA.md).

* The first working slice connected the current Voltaxic variant to Yoke through
  Beyond Reach and separately through Xoph's Pyre. Kept historical variants isolated.
  The catalog audit found no pinned grant on Oro. Independent Infernal Step
  analysis, alternative sources and explicit rejection cases remain available.
* Corrections from later families covered access versus allocation, selected tree
  effects, ordered instillation, charge and resource drawbacks, trigger ownership,
  weapon sets and explicit payloads. A trial may contain unverified requirements.
  Missing evidence keeps the selection partial.
* Review separated a verified rule from level and attribute readiness. A real bow
  case checks unknown requirements, level 79 and 163 Dexterity, and rejected level
  78. Both comparison sides and support advice follow the same target. An encounter
  edit invalidates the old offer. Concurrent saves check the editor's exact read.
* Browser review fixed a one-frame 439px layout on resize to 390, shortcut wrapping,
  long dialog navigation, recent-concept focus and access to the original source
  picks. The idea scan now requires a response to a drawback. It diversifies by
  effect and suppresses generic regeneration and duplicate sets of pieces.
* Browser fixtures were aligned with the existing Studio landing page, Outfit
  layout, collapsed controls, real retry path and legal handoffs. The first
  integration run exposed a lazy weapon image during milestone ordering. Waiting
  for the fixture to decode preserved the closed-move request assertions.
* Reviewing the support pair caught a misleading statement about open sockets.
  Build 42 distinguishes planned positions from unlocked capacity. Unconfirmed net
  additions stay partial. Zero, sufficient and absent budgets and a one-for-one
  replacement were tested. Regeneration changed two trial warnings and the socket
  label. All 18 positions stayed the same.

## Verification

* Windows x64, Node 24.24.0, pnpm 11.25.0. npm unavailable on PATH. Used pinned
  npm 11.6.2 via pnpm and skipped dependency preflight after a Windows link error.
  Edge ran headless on isolated origins. Personal profiles, saves and pins unchanged.
* `npm run typecheck`, `pnpm --dir renderer --config.verify-deps-before-run=false typecheck`
  and the corresponding `build` passed. The independent renderer glob passed 1,085
  tests. `npm test` passed 2,019, `npm run test:calculations` passed 594 and the
  focused command passed 263. Counts overlap. Formatting matched on 100 new files.
* `npm run verify:integration` passed all 16 steps including regenerated reports,
  discovery smoke, session-only saves and offline Market. Explicit workspace, handoff,
  sockets, consumer and `npm run poe2:check-independence` checks passed. Reviewed
  125 ordered proof steps across 74 sources, 17 comparisons with DPS withheld and
  134 resolved production assets.
* `npm run poe2:compare-reference -- --output theorycrafting-comparison.json` matched
  the protected Phase 3.4 report except the timestamp. 42 matches, 48 differences,
  10 unavailable and 160 non-comparable. The temporary output was removed.
* The initial strict run hit sandboxed Edge startup failures. Isolated reruns passed
  12 consumer workflows and eight Doctor approvals. The original skill, support and
  Spirit gate remains open with 44 unresolved families and 680 unresolved cost
  rows. The 3,048 missing raw cost fields include 2,288 non-reserving rows and
  80 socket-configured rows.

## Final checkpoint

`node scripts/test-poe2-discovery.mjs` passed all eight Carbon and Ink layouts,
the extended journey, recovery, catalog replay and both advice layouts. Reviewed
desktop, laptop, tablet and phone captures. First result 186–266 ms after search
was ready. Visible cancellation took 66 ms. Minimum sampled contrast 7.86∶1.
`npm run poe2:verify-phase33 -- --require-complete` exited 1 with only the original
coverage gate. No change to the tracked matrix.

`node --expose-gc --experimental-strip-types scripts/poe2-discovery-performance.mjs --record`
met all targets on the full catalog. Single-seed p95 137.6 ms, multi-seed maximum
246.5 ms and cancellation maximum 30.4 ms. Find ideas returned 12 concepts in
seven families in 639 ms. See [the measured report](theorycrafting-performance.json).

Reviewed source and generated diffs, local links, ignored captures, preserved user
files, lockfiles and validation reports. Removed disposable diagnostics. The
rebuilt renderer stays in the working tree. No commit, installer or publication.
