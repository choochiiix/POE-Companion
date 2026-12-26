# Theorycrafting verification · 26 December 2026

Checked on Windows 11 x64 (10.0.26300), Ryzen 7 7700X, 16 logical CPUs,
31.2 GiB RAM, Node 24.24.0 and pnpm 11.25.0. Working base `f73f6af0`.
See [the player guide](THEORYCRAFTING.md), [coverage](THEORYCRAFTING-CATALOG.md)
and [the ranked cases](THEORYCRAFTING-BENCHMARKS.md).

## Reproduce

Run these commands in the app directory, using the existing app and renderer
dependencies. The renderer has its own lockfile. Set `PLAYWRIGHT_MODULE` to a
resolvable Playwright module for Edge if it is not on the application search path.

```powershell
node --experimental-strip-types --test "calculation-engine/test/discovery-*.test.ts" "renderer/src/features/poe2/advisor/*.test.ts" "renderer/src/features/poe2/discovery/*.test.ts" renderer/src/features/poe2/tree-planner/route-plan.test.ts "renderer/src/features/poe2/link-studio/*.test.ts"
node --experimental-strip-types --test "renderer/src/**/*.test.ts" "renderer/src/**/*.test.mjs"
npm run typecheck
npm test
npm run test:calculations
npm run poe2:discovery:audit -- --check
npm run poe2:discovery:benchmarks -- --check
npm run poe2:discovery:performance
npm run poe2:compare-reference -- --output theorycrafting-comparison.json
pnpm --dir renderer --config.verify-deps-before-run=false typecheck
pnpm --dir renderer --config.verify-deps-before-run=false build
npm run verify:integration
npm run poe2:check-independence
node scripts/test-poe2-workspace-qa.mjs
node scripts/test-poe2-theorycrafting-handoff.mjs
node scripts/test-poe2-skill-sockets.mjs
node scripts/test-poe2-consumer-qa.mjs
node scripts/test-poe2-discovery.mjs
npm run poe2:verify-phase33 -- --require-complete
```

The machine had no working npm on PATH. For each npm line the invocation was
`pnpm --config.verify-deps-before-run=false --package=npm@11.6.2 dlx npm` followed by the
same arguments. The pnpm option skips the dependency preflight that hit a
Windows link permission error. No dependencies or lockfiles changed. The
independent report used a separate output to preserve the historical file.

The audit, benchmarks and performance scripts also run directly under Node.
The first two write their respective reports without `--check`. Performance
uses `node --expose-gc --experimental-strip-types scripts/poe2-discovery-performance.mjs --record`
for an explicit measurement update. Performance values are machine observations.
Only the audit and benchmarks have deterministic byte-for-byte drift checks.

## Engine and source evidence

* [Audit](theorycrafting-catalog-audit.json) and [benchmark replay](theorycrafting-benchmarks.json)
  matched regenerated output. The first drift pass exposed a random skill group ID
  inside a rejection diagnostic. The fixture now supplies a stable group ID and
  preserves the diagnostic. No production ranking depends on fixture names.
* Revision `discovery-1.9.1@fnv1a64-f8c64abba5a162f4` contains 19,456 records,
  58,794 clauses, 7,202 mapped clauses and 6,929 rules. Unmapped records, revisions,
  unsupported effects and source gaps remain inspectable. A mapped clause can
  have several effects. Counts are not a numerical coverage percentage.
* All 18 retrieval checks ranked their target within four suggestions. The report
  separates 23 verification records, 24 rejected interactions and 21 trial cases.
  The real-catalog checks include three independent examples outside A–D.
* The captured reference comparison verified its hashes. Ten fixtures produced
  42 matches, 48 differences, 10 unavailable results and 160 non-comparable results.
  Every field except `generatedAt` matched the protected
  [Phase 3.4 report](../calculation-engine/poe2/validation/whole-build-typescript-report-phase3.4.json).
  Those differences remain open.

## Baseline and strict gate

The initial direct run of `node --experimental-strip-types scripts/verify-poe2-phase33.mjs --require-complete`
exited 1. The checked-in matrix already reported incomplete skill, support and
Spirit interpretation. The restricted session also prevented Edge startup. Browser
checks subsequently used separate headless Edge contexts and test ports outside
that sandbox. The first such strict run had eight approved Doctor cases and five
of twelve passing consumer workflows. The stale checks assumed the old opening
screen, equipment layout, expanded details or earlier input names. Other checks
needed the actual retry path, a legal support and an empty equipment slot.

The corrected tests still check the underlying storage, numbers, import identities,
slot assignments, errors and handoffs. The next strict run completed all twelve
consumer workflows. Its generated coverage matrix matched the tracked file.

**Strict readiness remains open.** The remaining skill, support and Spirit gate
reports 44 unresolved families and 680 Spirit level rows without a verified
cost. The source inventory counts 3,048 of 3,616 rows without an explicit
cost field. The runtime audit separately identifies 2,288 non-reserving
rows and 80 socket-configured rows, leaving 680. See the [matrix](../calculation-engine/poe2/validation/phase33-rule-family-coverage.json)
and [Phase 4 boundary](../calculation-engine/poe2/validation/PHASE4-READINESS.md).
There is no general optimizer, payment or sustained DPS inference from an
unverified interaction. This evidence covers offline development and the built
renderer. Live Market, packaged Electron, installers and publishing are outside
this run.

## Browser coverage

The Discover harness launches the app server on a fresh loopback port, blocks
external requests in the layout runs and uses disposable characters. It records
page errors, warnings, failed assets, keyboard focus, reduced motion, overflow and
sampled foreground/background contrast. It captures local screenshots under ignored
`.validation/`. The complementary recovery runs deliberately fail fixture requests
and check error handling and exact retry behavior.

* Start from either end, inspect an exact clause and native item tooltip, pin, swap,
  exclude, assume, undo, change boss context and compare routes. Move graph nodes
  with the keyboard, zoom and select the same step in the ordered list.
* Try a package, examine a conflict, change the local target, follow the Lab, check
  trial undo, redo and discard, and switch active characters mid-trial. Discovery
  and trial work leave the saved active build byte-for-byte unchanged. Only explicit
  existing apply paths run against disposable fixtures.
* Save notes, reject malformed input, review a changed revision, rebind, reopen
  from the keyboard and verify plain text and focus. Stage a chosen subset on a
  separate board. Check on-device history with a synthetic removed record.
* Exercise all four example families, class and travel choices, trigger socket
  setup, instillation order, affix pool and item level. Check alias navigation,
  fast switching, empty and partial data, local retries, cancellation and
  character-aware advice in skill, sequence and draft workflows.

Additional focused checks passed via `node scripts/<name>.mjs` for
`test-poe2-character-loading`, `test-poe2-item-cache`, `test-poe2-tree-keyboard`,
`test-poe2-tree-wheel` and `test-poe2-tree-icons`. These cover fresh Character starts,
selective cache invalidation, 1440 and 390 keyboard behavior, native and intercepted
wheel events, atlas fallback and DPR 2. The reduced-motion resize regression
reproduced a single 439px frame on a 390px viewport. Setting transition duration
to zero avoids animating layout properties. Discovery and both scenario and
socketed Spirit harnesses passed the resize after the fix.

The first integration run stopped at milestone ordering on a phone. Keyboard
focus scrolled over a lazy weapon image after recording started. The trace showed
the catalog requests before the move and one Shortsword image request during it.
The harness now scrolls the fixture weapon into view and waits for its image to
decode before opening Build Lab. The original request guard and saved-record
checks are unchanged. The standalone ordering harness passed at 1440 and 390,
including duplicate identifiers and session-only saves.

The browser checks also exercise **Compare with advice**, both list layouts and
the unchanged source list. With the trial target at 45% enemy resistance and a
−20% character penalty, the previous offer became inapplicable. **Follow Lab**
returned both inputs to the original values. The recent-concepts check reopens
the selected entry after a reload and verifies notes and keyboard focus.

Reviewing the pair preview caught a possible ambiguity between the group limit
and the number of sockets unlocked by the player. The final preview explicitly
requires two free sockets for the Lightning Arrow pair. The test covers a missing
budget, a sufficient budget and a shortfall. A replacement can reuse the removed
support's position. Both affected benchmark trials now carry the warning until
the budget is known. No retrieval positions changed.

## Final build checks

| Command or check | Result |
| --- | --- |
| Focused Node suites listed above | 263/263 |
| `npm test` | 2,019/2,019, no skips |
| `npm run test:calculations` | 594/594 |
| Renderer test glob, independent of the app runner | 1,085/1,085 |
| App, calculation engine and renderer type checks | Passed |
| Renderer build and local asset references | 134 distinct hashed assets, none missing |
| `npm run verify:integration` | 16/16 including both drift checks, isolated trial smoke and offline Market |
| `npm run poe2:check-independence` | Passed normal and preview origins with no provider requests |
| Standalone workspace, Skills handoff, skill sockets and consumer scripts | 4/4 passed, including eight approved Doctor candidates |
| `node scripts/test-poe2-discovery.mjs` | Passed eight layouts, the player journey, recovery, catalog replay and desktop and mobile advice |
| `npm run poe2:verify-phase33 -- --require-complete` | Exit 1, original skill, support and Spirit gate open |

Counts overlap. Prettier 3.6.2 checked the 100 new source and test files.
Vite emitted the existing module directive and large-chunk warnings. The
separate Explorer chunk is 405.02 kB before gzip and 127.43 kB compressed.
Large shared entry and ComponentScenarios bundles remain.
The workspace test decoded 278 currency assets and matched 17 absent icon
references to the existing provenance list. It checks their fallback behavior.

## Production interaction measurements

Each row uses a new headless Edge context on loopback. Ready measures opening
Discover until the search is visible, including local data and indexing. First
result measures entering Voltaxic Rift by keyboard, choosing the record and
waiting for the result heading. These are single observations per layout.
They include input and rendering. Contrast is the lowest of seven text samples
against composited backgrounds on the first result.

| CSS viewport | Carbon ready | Carbon result | Contrast | Ink ready | Ink result | Contrast |
| --- | ---: | ---: | ---: | ---: | ---: | ---: |
| 1440 × 960 | 3,689 ms | 266 ms | 8.87∶1 | 3,145 ms | 205 ms | 7.86∶1 |
| 1366 × 768 | 3,586 ms | 223 ms | 8.87∶1 | 3,674 ms | 195 ms | 7.86∶1 |
| 768 × 1024 | 3,505 ms | 197 ms | 8.77∶1 | 3,657 ms | 186 ms | 7.86∶1 |
| 390 × 844 | 3,617 ms | 193 ms | 8.94∶1 | 3,140 ms | 200 ms | 7.86∶1 |

Visible cancellation feedback took 66 ms. Reviewed both themes at each size.
The wide layout shows a compact proof with selectable branches. The narrower
views open as ordered steps. Inspected the retained desktop keyboard shortcut,
focus outline, long item and support names, side-by-side comparison, mobile
setup controls, side effects and costs, and the free-socket warning. Dialog
heading and dismissal remain accessible while scrolling. All eight layout
runs passed their overflow, asset, network, contrast and console assertions.
QA images remain outside the tracked tree.

## Full-catalog performance

The [machine-readable measurements](theorycrafting-performance.json) use the same
revision as the source audit and benchmarks. Three fresh reads in one process
covered 75,384,336 bytes of local input. File caches were left intact. Reading and
parsing took 254–284.2 ms, normalization 1340.8–1408.6 ms, and building the
directed indexes 462.5–500.5 ms. The text lookup took another 90.4–106 ms
to prepare. End-to-end initialization took 2147.7–2299.3 ms. After explicit
garbage collection, the source heap delta on the initial read was about
121.4 MiB. The index and search added about 67.8–70.6 MiB across the three runs.

| Warm operation | Runs | Median | p95 | Maximum |
| --- | ---: | ---: | ---: | ---: |
| Text lookup | 102 | 5.3 ms | 6.8 ms | 7.5 ms |
| Single seed, context and engine | 60 | 87.6 ms | 137.6 ms | 191.7 ms |
| Multiple seeds, complete cooperative report | 24 | 159.9 ms | 231.3 ms | 246.5 ms |
| Cancellation including delayed dispatch | 6 | 11.1 ms | 30.4 ms | 30.4 ms |

All three targets were met. Single-seed p95 stayed below 250 ms, every
multi-seed report completed in under one second and visible cancellation
stayed below 200 ms. The browser measurements above include interaction and
rendering, so their elapsed times differ from the warm engine timings.

The 14 query cases visited 345–460 states. The unseeded scan visited
1,652 states in 639 ms and returned 12 ideas across 7 mechanic families.
Full results include per-query pruning counts. Depth, breadth, beam and result
limits can exclude valid alternatives. Scores describe the candidates found
within those limits. No search establishes a global optimum.
