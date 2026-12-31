# PoE2 calculation validation

## Player decisions · December 30, 2026

Run these commands from the app directory. The original
[starting corpus](player-start-3179e492.json) is historical evidence. The runner
reads the five shipped catalogs and the save validator. No personal builds are needed.

```powershell
node --experimental-strip-types scripts/poe2-player-corpus.mjs
node --experimental-strip-types scripts/poe2-player-corpus.mjs --check
node --experimental-strip-types scripts/poe2-player-corpus.mjs '--case=Monk/Falling Thunder'
node --experimental-strip-types --test scripts/test-poe2-player-corpus.mjs scripts/test-poe2-player-edits.mjs scripts/test-poe2-player-limits.mjs
node scripts/test-poe2-player-witnesses.mjs
node --experimental-strip-types scripts/report-poe2-player-counters.mjs
node scripts/replay-poe2-player-pins.mjs
node scripts/replay-poe2-player-pins.mjs --diff-only
node --experimental-strip-types scripts/benchmark-poe2-player.mjs
$env:PLAYWRIGHT_MODULE = 'playwright'
node scripts/test-poe2-progression-levelup-qa.mjs
node scripts/test-poe2-player-journeys.mjs
node scripts/test-poe2-swap-orders-qa.mjs
node scripts/test-poe2-protection-qa.mjs
```

Set `$env:POE2_EDIT = 'inactive'` for a single seeded edit, then remove the variable.
Use a freshly built renderer for the browser scripts. Run the benchmarks on an idle
machine. The trace measurement renders the actual React component to static markup
and excludes browser layout and paint. The current-catalog witness check separately
pins the four files that differ from the historical snapshot and requires the same
hit, DPS and paired support digests. The original pin checks are still mandatory.
The counter report reconciles every source tuple before reusing a binding. It
independently counts the additional item, tree and augment records in the current
catalog. The historical replay needs the local Git objects for the original revision.
It copies source into an isolated temporary directory under `.validation/`, checks
the hashes of the original inputs, runs seven unmodified checks and removes the copy.
The separate `--diff-only` mode checks the historical candidate against its Git
objects, then changes only Witch base Life from 16 to 17 in the temporary copy.
It verifies that the Git-backed diff rejects exactly that one field.
Neither script changes the installed data or establishes strict readiness.
See the [dated handoff](../../../docs/POE2-CALCULATION-UPGRADE-2026-12-30.md).

## Phase 3.4 · December 22, 2026

Phase 4 remains closed. Start with the [review](PHASE34-FINAL-REVIEW.md), [source summary](PHASE34-INVENTORY.md) and [strict result](phase34-verification.json). The existing Phase 3.3 criteria still apply. A successful inventory check demonstrates reproducibility only.

Run commands from the app directory with Node 22.18 or newer. Use both existing pnpm lockfiles and a current renderer build. On Windows with Edge and Playwright installed locally, set `$env:PLAYWRIGHT_MODULE = 'playwright'`. The isolated browser scripts use temporary profiles. In PowerShell quote the npm argument separator as `'--'` if the shell consumes it.

| Command | Purpose |
| --- | --- |
| `node --experimental-strip-types scripts/generate-poe2-component-columns.mjs --check` | Rebuild and compare exact source coordinates, coefficients and headers for the 1,973 stat sets. Only this generator writes `columns.generated.ts` with `--write`. |
| `node --experimental-strip-types scripts/audit-poe2-phase33-skill-components.mjs --check-worklist` | Verify the worklist and delivery context. Refresh with `--write-worklist` after a reviewed change. |
| `npm run poe2:component-scenarios -- --check` | Recompute the [scenario evidence](phase34-component-scenarios.json) and [44 follow-ups](PHASE34-REMAINING.md). Use `--write` after reviewing the [remaining-case notes](../../../scripts/poe2-phase34-remaining.mjs). |
| `node --experimental-strip-types scripts/test-poe2-component-quality.mjs` | Required strict dispatch sweep: exercise all 28,721 covered quality occurrences at each integer quality from 1 through 20. This validates dispatch and finite outputs, not numerical parity. |
| `node --experimental-strip-types --test "calculation-engine/test/poe2-component-*.test.ts"` | Run component math, normalization, unit and invalid-input tests; the quality-composition suite checks independently derived expected values and rejects a same-domain wrong number. |
| `node --experimental-strip-types scripts/test-poe2-component-scenarios.mjs` | Verify selected and catalog inputs, keyboard use, narrow layout, quality, reload and saved-build isolation in Edge. |
| `node scripts/generate-poe2-persistent-stats.mjs --check` | Verify positional RePoE data for 18 persistent, two damage-over-time and three Armour break sets against the skill catalog. Use `--write` to regenerate the engine file after reviewing the inputs. |
| `npm run poe2:audit-phase34 -- --check` | Regenerate and compare the inventory, summary and Spirit evidence. Use `--write` to refresh after a reviewed rule change. |
| `node --experimental-strip-types scripts/diff-poe2-sources.mjs --pinned-baseline renderer/public/poe2` | Strict comparison with SHA-256-verified Git blobs from the pinned baseline revision; reject changed records or absent baseline objects. The explicit two-path CLI remains available for other comparisons. |
| `npm run poe2:benchmark-phase34` | Measure the selected passive graph, builds and candidate batch. Compare full results to a separately loaded catalog. Timings are observations only. |
| `node scripts/test-poe2-phase34-generated.mjs --check` | Run seed 340001 and the 1,600-case equipment and quality cross-product. Use `--write` to refresh the deterministic evidence. Replay one of the first 10,000 cases with `node scripts/test-poe2-phase34-generated.mjs --seed=340001 --case=7976`. Stratified failures include a reduced input. Cross-product assertions identify the six coordinates. |
| `node scripts/report-poe2-phase34-reference.mjs --check` | Compare component magnitudes to hashed development exports. Use `--write` for a reviewed change. |
| `node scripts/report-poe2-phase34-witnesses.mjs --check` | Repeat the full extended level and quality sweep; compare exact average-hit profiles and values against the separately captured [pinned average-hit baseline](phase34-average-hit-baseline.json), plus preserved DPS and support profiles. The Phase 3.3 link audit remeasures previous pairings when a new earlier match appears, and records the extra match separately. Use `--write` to refresh current evidence. |
| `node --test scripts/test-poe2-phase34-verifier.mjs` | Exercise invalid evidence, controlled source changes and held-out Duelist and Druid builds including level 20 and 40 spell rows. |
| `node scripts/test-poe2-phase34-encounter.mjs` | Exercise encounter state, summons, Energy, effect windows, projectile limits, Glory and Armour break in the built browser UI. |
| `npm run poe2:verify-phase33 -- --require-complete` | Run the original strict suite, including the five-gate matrix. |
| `npm run poe2:verify-phase34 -- --require-complete` | Run the original strict contract again, check fresh matrix values and verify the independent evidence, consumer workflows and guards. Write the machine result even on open gates. |

When rules change, regenerate the affected column files first, then the worklist, component scenarios and Phase 3.4 inventory. Repeat all four checks before rebuilding and running the browser suites. Keep the [starting key digest and denominators](PHASE34-CONTINUATION.md) fixed on this snapshot. A finite scenario is evidence of a callable component. To support automatic application or ranking, require separate production coverage and a matching legal build.

The source diff uses the baseline and current witness reports. `legalMetrics` lists hit or DPS eligibility at gem granularity. `witnesses` identifies relevant baseline profiles. `scenarioGroups` lists potentially affected scenario IDs. The rules include the domain and operation for those entries. `declaredUnits` lists units found in the inputs, while `potentialUnits` lists interpretations suggested by the source inventory. Review applicability at the exact line, including quality and parent context.

Keep the two strict runs sequential because each regenerates the matrix. Run the full app and recursive renderer suites and both typechecks separately. The pinned network research scripts are development checks. Neither a fresh installation nor a running game is required to audit the local snapshot. Preserve the baseline files at their recorded revision. To independently reconstruct the average-hit baseline, run `node --experimental-strip-types scripts/report-poe2-phase34-witnesses.mjs --capture-hit-baseline <pinned-base-app-directory>` and compare its output with `phase34-average-hit-baseline.json`. The pinned-base directory must match runtime/data at `3fc236c2`; the reporter replays every recorded hit gem, verifies exact prior hit/DPS totals and prior DPS profile values, and rejects non-document source drift. See [PR #23 review fixes](PHASE34-PR23-REVIEW-FIXES.md). The whole-build comparison accepts `--output=whole-build-typescript-report-phase3.4.json` to keep the earlier report intact.

## Historical validation status — PR #8

The generated [completion matrix](phase33-rule-family-coverage.json) at PR #8 records 50 legal active DPS identities, 101 legal support identities, four passing mandatory gates and one open gate (`skill-support-spirit-coverage`). The remaining requirements are 2,483 unresolved source families and 680 Spirit cost rows across 17 grants. The complete strict verifier exited 1. The recorded 1,806 mixed numerical matches and two provisional Archmage differences are distinct from the historical whole-build report (42 matches, 48 differences, 10 unavailable, 160 non-comparable). See [current evidence](PHASE33-FINAL-REVIEW.md).

From the app directory, run `npm run poe2:verify-phase33 -- --require-complete` to revalidate the full completion contract. Rerun `node --experimental-strip-types scripts/check-poe2-phase33-skill-completion.mjs` for focused completion evidence. Earlier comparison sections are historical.

## High-impact comparison

From the app directory run
`& ./scripts/compare-poe2-phase33-legal-baseline.ps1` to compare the current
production evaluator with HEAD. Use `-Revision <commit>` for another baseline.
The script archives source into an isolated temporary directory under
`node_modules`, runs the identical harness against both trees and removes the
temporary archive. It requires the bundled `node_modules/pob2-python/python.exe`
and Node with TypeScript stripping and module hooks.

The final sampled comparison reports 16 → 39 hit records and 6 → 19 DPS
records, across 1,147 sets and 2,226 level rows. Current hit records include
12 innate-default and 27 other active gem records. DPS includes 11
innate-default and 8 other active gem records. Source kind does not establish
socketability. The sample uses levels 1 and 20,
quality zero, no supports, source-selected class and attribute gear and one
matching weapon where applicable. It is a lower bound for those contexts.
Run `node --experimental-strip-types scripts/report-poe2-phase33-legal-coverage.mjs --details`
for per-gem blocker reasons, or add `--all-levels` to test every available level.
Strict verification exits 1 with item/passive and skill/support/Spirit
coverage open. Mixed numerical, legality/dependency and consumer/source
correctness passed, including ten fresh browser workflows. The mixed report
matches 1,806 values with two preserved non-authoritative mismatches. Quality
checks match four scalars in each of 12 cases, for 48 comparisons.
The independence check exited 0. App, calculation and renderer suites passed
303, 169 and 250 tests respectively. Build and typechecks passed.
The source-profile screen reports 44 hit and 20 DPS gems under its assumptions.
The catalog contains 632 active and 49 Spirit rows, with 467 rows carrying
one or more damage-evidence tags. Its `sourceKind`, `sourceDamageTypes`, typed conversion and
shield-physical evidence fields describe source data. Fishing records are
source-only. Four ancillary non-hit support mappings were added. These screens include non-player and DoT
evidence. They do not establish legal eligibility. The targets of 50 complete
DPS gems and 100 complete supports remain unmet.

### Earlier verification records

## Current verification

Run `node --experimental-strip-types scripts/verify-poe2-phase33.mjs --require-complete` from the app directory with Playwright and Edge available. The strict matrix executes isolated consumer workflows and writes `phase33-rule-family-coverage.json`. Set `PLAYWRIGHT_MODULE` to the installed Playwright module when needed. The matrix reports family and member dispositions separately from source-profile capabilities. Unresolved groups remain visible.

The current mixed recomputation uses `phase33-mixed-numerical-evidence-final.json`; run `node --experimental-strip-types scripts/report-poe2-phase33-mixed-evidence.mjs --check`. Prior captures and reports remain preserved. Independent source/formula tests cover local Chaos endpoints, direct skill metrics and Spirit conversion. Historical whole-build comparison is separate from supported metric authority. Earlier sections below describe prior reviews.


## Rule-family review

Run `node --experimental-strip-types scripts/verify-poe2-phase33.mjs --require-complete`
from the app directory. The verifier writes the separate
`phase33-rule-family-coverage.json` inventory and exits nonzero while gates remain
open. The strict consumer audit launches the isolated Edge consumer check and
requires an approved Doctor candidate. Install or configure Playwright and Edge
for that check. Source groups retain unresolved applicability and do not prove numerical
equivalence. Run the colocated engine and renderer tests for scoped stat lines,
item stat mappings and support damage effects. Historical captures remain intact.
`node --experimental-strip-types --test scripts/test-poe2-phase33-family-math.mjs`
checks pinned local ranges, quality, Spirit and passive scope alongside analytical
reservation arithmetic. Local chaos and support Spirit applicability remain
without qualifying evidence.
Across the 911 pinned item stat IDs, global translation grew from 48 to 52 IDs
and from 46 to 50 distinct output mappings. 516 of 3,108 item modifier records
contain at least one mapped ID. These counts do not establish full item legality
or applicability. The ordinary support translator resolves 45 source IDs across
53 gems at the first level, with 14 distinct output mappings. A resolved line
does not establish that the entire support or skill is eligible.
The separately generated `whole-build-typescript-report-phase3.3-rule-families.json`
continues to report the historical ten-build comparison independently.

The Phase 3.3 strict verifier remains open. Run
`pnpm run poe2:verify-phase33 -- --require-complete` from the app directory.
The component audit uses `node --experimental-strip-types scripts/audit-poe2-phase33-components.mjs`
with `--summary` for counts. Its full output retains source identities and
candidate dispositions. Run
`node --experimental-strip-types scripts/report-poe2-phase33-mixed-evidence.mjs --check`
to recompute the mixed report without rewriting it. Provisional values for
unsupported or illegal cases remain visible and cannot establish eligibility.
See [the readiness contract](PHASE4-READINESS.md) for the supported inputs.

## Production calculation path

Production calculations use the Companion's independent TypeScript provider, `companion-subset v2`, and `calculation-engine/poe2/engine.ts`. Renderer adapters normalize current saved build inputs and pinned local game data. Character, comparisons, Combat, Build Lab, Build Doctor, equipment previews, and recommendation checks use the same calculation input and engine result. Candidate equipment checks use the shared requirement stage without running offence and defence for every catalog row. There is no native provider, fallback, calculation API, worker, interpreter, or automatic reference dependency detection in production.

The implemented subset resolves class attributes and level-derived Life/Mana, explicit campaign reward states, local equipment properties, equipment and gem requirements, capped resistances, supported physical Armour, directional hit chance from explicit Accuracy/Evasion inputs, exact gem-level hit data, critical expectation where inputs exist, and enabled persistent Spirit reservations for the active weapon set. Attack hit chance requires target Evasion; incoming hit chance requires enemy Accuracy and player Evasion. Unsupported effects and imported mapping omissions remain diagnostics. Conversion, penetration, damage over time, ailments, minions, avoidance, block, deflection, damage shifting, guard, Energy Shield routing, Ward, recovery, special mechanics, and many conditional skill/item interactions remain unavailable. No full-game parity is claimed. See the [Phase 3 calculation guide](../PHASE3.md) for source status and domain limits.

Imported PoB2 XML or compressed codes are parsed locally as build inputs. Original XML and unresolved mapping information can remain on a build, but imported calculated totals do not enter the TypeScript evaluator or display as current results. `renderer/src/features/poe2/pob2-mapping.ts` is retained only as a pure XML serialization/fixture utility; production calculation does not call it.

## Phase 3.3 work in progress

Phase 3.3 work is in progress. The separate
[`phase33-progression-inputs.json`](reference-driven/phase33-progression-inputs.json) and
[`phase33-progression-candidate.json`](reference-driven/phase33-progression-candidate.json)
cover all ten released classes at levels 1, 2, 37, 99 and 100. Run
`node --experimental-strip-types scripts/verify-poe2-phase33-progression.mjs` from the app
directory to verify hashes, resolved context, 730 exact values and 780 progression/defence
eligibility checks across those cases and 20 additional −37/−120 penalty cases. Generate the
inputs with `node calculation-engine/poe2/validation/reference-driven/phase33-progression-inputs.mjs`;
the isolated capture uses the existing `capture.py` and the pinned archive. This is progression
evidence only, not a complete Phase 3.3 verifier or proof of broad offence and equipment coverage.

`node --experimental-strip-types scripts/verify-poe2-phase33.mjs` runs the Phase 3.2 regression,
the Phase 3.3 progression, support, diverse offence and Spirit capture checks, and source inventories.
It reports the remaining gates explicitly; `--require-complete` fails while they remain open. The
reviewed Phase 3.2 comparison report is protected and the verifier no longer rewrites it.
The diverse offence capture checks Firebolt and Frostbolt average-hit eligibility and records the
unresolved Charged Slash conversion/timing differences. The Spirit capture checks eight configurations,
including multiple enabled gems, zero remaining Spirit, a disabled gem and an illegal over-reservation.
Mixed-build seed `0x33c0ffee` uses the `phase33-mixed-v4` input generator and the pinned development
capture workflow. Earlier exploratory input versions omitted a ring or failed to align enemy resistance
settings; their results were not used as evidence. The retained v4 inputs and capture include hashes of
the XML, canonical builds, archive and capture tools. Equipment and scoped-modifier probes use separately
named retained inputs and captures; they do not read the PoB archive during normal verification.
The equipment investigation first exposed a local Evasion Rating text alias that was not resolved;
the retained equipment corpus verifies the corrected local result across the hybrid bases.
The item-granted spell-level probes compare a real `GlobalSpellGemsLevel1` amulet against a control
for Ice Nova and Firebolt. Saved gem levels remain unchanged, while the selected skill uses the
effective level. The Ice Nova capture changes average hit and DPS from 7.84 to 9.52; both values
match the independent engine. Firebolt is verified per hit only, with whole-skill DPS still provisional.

The `phase33-attack-support` capture isolated an attack-speed stacking error: Skewer's 0.7 skill
speed factor and 20% increased attack speed apply separately to the 1.55/s weapon rate. The pinned
reference gives 1.302/s; the former additive implementation gave 1.395/s. The engine now applies the
factors independently. The strict attack/support verifier checks 60 values, including this case.

The separate phase33-spirit-reservation and phase33-spirit-diverse captures cover selected persistent configurations. Exact selected stat sets and known reservation values are required. Unknown or non-neutral support cost interactions remain unresolved where applicability is unverified. Pinned additional-attack-time data now lets the Armour Breaker capture match rate and total DPS, while missing timing rows and multistrike delivery remain excluded. The seeded phase33-mixed-v4 verifier checks 360 values and eligibility across 30 builds, but its two offence mechanics and limited item/passive families do not establish complete differential coverage. Inventory scripts report source/profile coverage rather than legal-build eligibility. Generalized equipment/passive and skill coverage remain open. The strict `--require-complete` path regenerates the coverage matrix, prints measured open-gate evidence, and exits nonzero while any mandatory gate remains open.

Generate the machine-readable Phase 3.3 family inventory and remaining-gap matrix with
`node --experimental-strip-types scripts/audit-poe2-phase33-coverage-matrix.mjs`. It combines
the item, tree, and skill audits with pinned sceptre-base and local Spirit counts. The matrix
separates recognized source records from applicability, numerical comparison, and legality
evidence. It does not close the strict completion gates.

Two additional exploration cases in `reference-driven/phase33-hit-inputs.json` and
`phase33-hit-candidate.json` use real Whirling Assault levels 1 and 2 with a Wrapped
Quarterstaff. The reference and Companion agree on expected damage per hit (2.90496
including hit chance), but reference activation rate is approximately 0.451613/s while
the Companion currently reports 1.4/s. This is not a DPS match; complete DPS stays
unsupported. The verifier checks the per-hit match and confirms the timing discrepancy
and eligibility rejection for DPS. Average-hit eligibility is decided separately from
whole-skill DPS by the selected source mechanic profile.

Two independent `phase33-critical-*` captures use the actual Crimson Amulet
`CriticalMultiplier1` roll range. With Power Siphon on Monk level 10, a 10% roll
produces critical multiplier 2.1, average damage 4.66 and DPS 6.6571428571429;
the 14% roll produces 2.14, 4.684 and 6.6914285714286. Both match the Companion
after scaling the critical damage bonus and avoiding premature critical endpoint
rounding. The capture predates that correction and is included in the same verifier.

The reference-driven Phase 3.2 implementation closes all six gates for a deliberately bounded subset. The new
PoB2 v0.26.0 capture has 29 controlled builds; the independent `evaluateBuild` comparison records 838
metric comparisons and zero failures, with three incoming-hit probes, nine raw/manual-import pairs,
and three inactive-weapon-set checks. The verifier also exercises all ten required real-evidence rows,
positive metric eligibility, and known illegal/unknown build cases. See
[`PHASE32-REFERENCE-INVESTIGATION.md`](PHASE32-REFERENCE-INVESTIGATION.md) for traced formulas and
side-by-side intermediate values, and [`PHASE4-READINESS.md`](PHASE4-READINESS.md) for the current
metric, mechanic, context and legality contract.

The external reference establishes compatibility with the pinned PoB2 revision for those cases. It
does not establish full game parity. PoB2 capture is an explicit development-only operation; the
standard regression and application build consume captured evidence offline.

## Required local checks

Run from the app directory with the installed Node and renderer dependencies:

```powershell
pnpm run poe2:compare-reference
pnpm run poe2:verify-phase31
pnpm run poe2:check-independence
node --experimental-strip-types --test calculation-engine/test/poe2-calculation.test.ts calculation-engine/test/poe2-provider.test.ts calculation-engine/test/poe2-validation-corpus.test.ts
node --experimental-strip-types scripts/compare-poe2-defence.mjs
```

The TypeScript comparison is offline and reads only the tracked captured values and the fixture build inputs. It verifies the pinned archive identifier, captured script/runner hashes, each fixture's XML/build hashes and encounter context. It records expected, actual, delta, tolerance, provenance and `match`, `mismatch`, `unavailable`, or `not-comparable` status. The original `whole-build-typescript-report.json` is preserved. The Phase 3 and Phase 3.2 outputs are [whole-build-typescript-report-phase3.json](whole-build-typescript-report-phase3.json) and [whole-build-typescript-report-phase3.2.json](whole-build-typescript-report-phase3.2.json). It does not feed reference values into production calculations.

The comparator now writes the schema 2 current report to [whole-build-typescript-report-phase3.2.json](whole-build-typescript-report-phase3.2.json). It contains engine and ruleset IDs, metric units/semantics, fixture and capture hashes, skill/set/campaign context, diagnostics, values, deltas, tolerances, and runtime metric validity. Use `pnpm run poe2:compare-reference -- --output candidate.json` for another report inside this validation directory. It refuses paths outside the directory and protects both Phase 3.1 reports, the Phase 3.2 pre-correction baseline, original TypeScript reports, captured reference and historical native report. Tests cover the default destination, option parsing, protected names and path traversal.

The original ten-fixture comparison remains separate from the new controlled cases. Its before/after counts and row-level dispositions are in [phase31-discrepancy-ledger.json](phase31-discrepancy-ledger.json). Missing historical campaign, item, or passive inputs are not repaired by inferring them from reference totals. The new controlled corpus provides equivalent, fully declared builds for the scoped mechanics without overwriting the original capture.

[whole-build-typescript-report-phase3.1-baseline.json](whole-build-typescript-report-phase3.1-baseline.json) is the preserved Phase 3.1 baseline. The separate [Phase 3.2 baseline](whole-build-typescript-report-phase3.2-baseline.json) was generated from the recorded `b057a8178fa4e7f7253af89155b11ccc4f788ead` source archive before applying the Gate 6 fix. Both Phase 3.2 baseline and current report classify 39 matches, 51 mismatches, 10 Spirit values unavailable, and 160 fields not comparable. All historical captures and fixture inputs remain untouched.

`phase31-controlled-corpus.json` and `scripts/verify-poe2-phase31-corpus.mjs` provide the separate repeatable analytical corpus. Each case records its input, expected paths, source/evidence notes, and runtime-completeness assertions; the corpus defines metric units/semantics and absolute/relative tolerances. `pnpm run poe2:verify-phase31` checks 8 cases and 56 explicit values for progression, explicit rewards and caps, Spirit reservation, nonzero defensive ratings against a physical hit, and synthetic explicit attack/spell input mathematics. Expected values are hand-derived and checked at absolute tolerance `1e-9` (relative tolerance `0`); they are not independent client captures.

`phase32-controlled-corpus.json` adds three regressions for unknown Strength/Intelligence reward propagation, restored status after resolving those choices, and independent explicit pool bases. It runs together with the eight inherited cases through `node --experimental-strip-types scripts/verify-poe2-phase32.mjs` (or `pnpm run poe2:verify-phase32`). The current runner passes those 72 synthetic analytical assertions and all ten required real-evidence rows, validates actual `evaluateBuild` values and legality, and exits zero with `BOUNDED-SUBSET-VERIFIED` readiness. Synthetic cases remain separate from the pinned external captures.

The current eligibility registry and typed API are in `../eligibility.ts`. `isPoe2MetricInputComplete()` reports numerical/runtime completeness only. `evaluatePoe2Phase4Eligibility()` additionally requires applicable rule coverage, resolved context and explicit applicable legality. Character progression uses released class identities and integer levels 1–100. Other mechanics retain conservative restrictions where coverage is incomplete. Existing historical December 19 run notes below describe the earlier open-gate state and are retained only as historical evidence; they are not results of this reference-driven task.

The previous December 19 verification snapshot is retained for historical context: the original comparison classified 39/51/10/160, several server tests and the independence guard were blocked by loopback `EACCES`, and isolated Edge launch failed with `TransactNamedPipe: The pipe has ended (0x6D)`. Those results predate the new 29-build reference corpus. Current fresh checks for this implementation are reported in the project handoff and final task summary.

`compare-poe2-defence.mjs` is an optional development-only analytical reference check. It checks the hashes of two preserved upstream source files and runs 11 isolated armour and attack hit-chance comparisons through the development-only Fengari package. It does not load the full PoB application or use its runtime in the Companion. The PoE1 reference suite remains separate under `calculation-engine/reference/`.

## Preserved capture corpus and historical native experiment

The captured reference is pinned to Path of Building Community PoE2 `v0.26.0`, commit `3d6df1a6600976d50131baa5698e606f31e51db5`, archive SHA-256 `7c4a867ffb747ef972efe83c98f7daa610c6eda8b85836d92d1b54623a02e1d8`. Companion's local game-data target is `poe2-1.0.0-hotfix9`; these are distinct version labels. Ten authored fixtures in `scripts/pob2-fixture-inputs.mjs` preserve build inputs, encounter settings, and separately authored XML. `whole-build-reference.json` retains the original capture unchanged. The tolerance for comparable whole-build fields remains the greater of 0.05 absolute units or 1% relative error.

`whole-build-report.json` is the unmodified report from the superseded December 18 native integration. Its 240 matched native values and 20 unavailable metrics measured PoB2 through that historical worker; they are not TypeScript accuracy results or current application outputs. The preserved pre-Phase 3 TypeScript report records 12 matches, 48 mismatches, 40 unavailable, and 160 not comparable. The fresh Phase 3 run classifies 39 matches, 51 mismatches, 10 unavailable, and 160 not comparable. The 12 previous matches remain; 27 newly matching entries are 10 zero Energy Shield, 7 zero Armour, and 10 Evasion values. Thirty formerly unavailable comparisons are now known: 10 Energy Shield (all match), 10 Armour (7 match, 3 mismatch), and 10 Evasion (all match). Spirit remains unavailable in all ten fixtures.

The 51 mismatches remain open. Life mismatches all ten fixtures: the bare Ranger inputs produce 42 at level 1 and 990 at level 80, while the captured reference reports 65 and 1,061. Mana mismatches all ten: 48/364 versus 50/382. The current formulas follow the cited community progression and pinned class bases, but the corpus does not identify the reference's extra progression or hidden build inputs. Fire resistance is 10 percentage points lower in every fixture; Lightning is also 10 points lower; Cold differs by 10 points in eight fixtures and remains capped/matched in two. The source build has no campaign reward state, so those +10 points are not inferred. Armour is 20 points low in `weapon-sets-alt` and 458 low in both imported fixtures. Those items include unmodeled source modifiers, passive effects, or quality/context; their individual contribution has not been established. No mismatch is converted into a match by changing tolerance. The report is a known production blocker for claims of numerical completeness.

An optional recapture is an explicit developer action and is not required for setup, app startup, the normal build, or regression tests. The old provisioning and production worker scripts have been removed. If a separately verified PoB2 archive is already staged at `node_modules/pob2.zip` and a compatible Python plus the archive's LuaJIT runtime are available, a developer may run:

```powershell
$env:POE2_REFERENCE_PYTHON = 'C:\path\to\python.exe'
node --experimental-strip-types scripts/pob2-capture-reference.mjs
```

The command verifies the pinned archive and capture tooling hashes and writes only `node_modules/whole-build-reference-candidate.json`; it does not overwrite the tracked capture. It may execute the external reference runtime only because the developer invoked this separate capture command. Never use it for production calculations or as a shortcut to implement mechanics. Keep the upstream license notices applicable to any separately staged source/runtime archive.

The original data and tooling remain available for fixture provenance and optional capture: `fixtures.json`, `whole-build-reference.json`, historical `whole-build-report.json`, `scripts/pob2-fixture-inputs.mjs`, `scripts/pob2-reference.lua`, `scripts/probe-poe2.py`, and `scripts/probe-poe2.lua`. These files are not in production import graphs or Electron resources.

The removed integration's historical benchmark was recorded on Windows x64, Node 24.24.0, Ryzen 7 7700X, 32 GiB system memory. It reported 3 cold native starts at median 4,031 ms / p95 4,472 ms, 36 warm native mapping/evaluation samples at median 189 ms / p95 385 ms, 36 warm native HTTP samples at median 183 ms / p95 564 ms, and 36 TypeScript subset samples at median 4.94 ms / p95 7.59 ms. The old worker peaked at 1,115 MB and its benchmark Node process at 244 MB RSS. These measurements describe the removed integration experiment only and are not current application performance.

## Evidence limits

The captured corpus is authored and bounded. It validates only its listed builds and supported field comparisons. A TypeScript `match` does not establish complete mechanics, and `unavailable` is not a zero or a match. A mismatch stays visible until an independently supported rule explains it. The engine's own analytical tests are the direct tests of implemented formulas; external comparisons provide selected evidence only. Removing the native integration does not make the TypeScript engine fully accurate or mechanically complete.

## Phase 3.3 generalization evidence

Phase 3.3 remains **partial**. Run `pnpm run poe2:verify-phase33` for the focused suite.
The strict completion option remains open until the mandatory evidence is established.
The Phase 3.2 controlled 29-build / 838-comparison result and historical reports remain separate.

The pinned passive hybrid capture checks five class/build combinations and 40 exact values.
The skill/support capture checks four combinations and 58 values, including Ice Nova with
Considered Casting and Rapid Casting II, Firebolt with Rapid Casting II, and Frostbolt
with Considered Casting. Firebolt and Frostbolt retain unknown whole-skill DPS.
See [passive capture](reference-driven/phase33-passive-hybrid-candidate.json) and
[skill/support capture](reference-driven/phase33-skill-support-candidate.json).
Run `node --experimental-strip-types scripts/verify-poe2-phase33-passive-hybrid.mjs` and
`node --experimental-strip-types scripts/verify-poe2-phase33-skill-support.mjs` from the app directory.

Catalog inventory counts and family gaps are retained in
[`phase33-coverage-matrix.json`](phase33-coverage-matrix.json), generated with
`node --experimental-strip-types scripts/audit-poe2-phase33-coverage-matrix.mjs`.
The current item-domain audit classifies 3,108 modifiers and 911 distinct stat IDs,
including 345 global-mapped, 494 unresolved, 275 local-context, 79 mixed-context,
78 skill-level-context, 36 attack-range, six local-weapon and six bow-skill records.
The tree text audit recognizes 1,278 of 6,443 lines across 4,881 stat-bearing nodes.
The skill audit finds 18 active gems with hit-clean profiles, four with DPS-clean
profiles, 14 fully reviewed supports, and 21 Spirit gems with explicit reservation
values. These are inventory profiles, not proof of end-to-end applicability or numeric
agreement. The pinned PoB2 data supplements per-level attack timing and intrinsic
Spirit for all 16 released sceptres. Unknown source rows, unreviewed support mechanics,
and incomplete legality remain gated.

## Equipment and passive gate

Run `pnpm run poe2:verify-phase33-item-passive` from the app directory for the
focused source sweep, numerical tests and pinned reference comparisons. The
current [matrix](phase33-rule-family-coverage.json) records Gate 1 as passing.
The separate skill, support and Spirit gate remains open. The full strict command
is `pnpm run poe2:verify-phase33 -- --require-complete`.

The [equipment and passive evidence](PHASE33-EQUIPMENT-PASSIVE-EVIDENCE.md)
records source identities, scope and regression tests. Historical counts above
remain available for comparison. Missing source data and separate mechanics
remain visible through runtime dependency checks.
