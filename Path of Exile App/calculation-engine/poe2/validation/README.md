# PoE2 calculation validation

## Production calculation path

Production calculations use the Companion's independent TypeScript provider, `companion-subset v2`, and `calculation-engine/poe2/engine.ts`. Renderer adapters normalize current saved build inputs and pinned local game data. Character, comparisons, Combat, Build Lab, Build Doctor, equipment previews, and recommendation checks use the same calculation input and engine result. Candidate equipment checks use the shared requirement stage without running offence and defence for every catalog row. There is no native provider, fallback, calculation API, worker, interpreter, or automatic reference dependency detection in production.

The implemented subset resolves class attributes and level-derived Life/Mana, local equipment properties, equipment and gem requirements, capped resistances, supported physical Armour, directional hit chance from explicit Accuracy/Evasion inputs, exact gem-level hit data, critical expectation where inputs exist, and enabled persistent Spirit reservations for the active weapon set. Attack hit chance requires target Evasion; incoming hit chance requires enemy Accuracy and player Evasion. Unsupported effects and imported mapping omissions remain diagnostics. Quest rewards, conversion, penetration, damage over time, ailments, minions, avoidance, block, deflection, damage shifting, guard, Energy Shield routing, Ward, recovery, special mechanics, and many conditional skill/item interactions remain unavailable. No full-game parity is claimed. See the [Phase 3 calculation guide](../PHASE3.md) for source status and domain limits.

Imported PoB2 XML or compressed codes are parsed locally as build inputs. Original XML and unresolved mapping information can remain on a build, but imported calculated totals do not enter the TypeScript evaluator or display as current results. `renderer/src/features/poe2/pob2-mapping.ts` is retained only as a pure XML serialization/fixture utility; production calculation does not call it.

## Required local checks

Run from the app directory with the installed Node and renderer dependencies:

```powershell
pnpm run poe2:compare-reference
pnpm run poe2:verify-phase31
pnpm run poe2:check-independence
node --experimental-strip-types --test calculation-engine/test/poe2-calculation.test.ts calculation-engine/test/poe2-provider.test.ts calculation-engine/test/poe2-validation-corpus.test.ts
node --experimental-strip-types scripts/compare-poe2-defence.mjs
```

The TypeScript comparison is offline and reads only the tracked captured values and the fixture build inputs. It verifies the pinned archive identifier, captured script/runner hashes, each fixture's XML/build hashes and encounter context. It records expected, actual, delta, tolerance, provenance and `match`, `mismatch`, `unavailable`, or `not-comparable` status. The original `whole-build-typescript-report.json` is preserved. Fresh Phase 3 output is in [whole-build-typescript-report-phase3.json](whole-build-typescript-report-phase3.json). It does not feed reference values into production calculations.

Phase 3.1 writes the schema 2 report to [whole-build-typescript-report-phase3.1.json](whole-build-typescript-report-phase3.1.json). It contains engine and ruleset IDs, metric units/semantics, fixture and capture hashes, skill/set/campaign context, diagnostics, values, deltas, tolerances, and reasons. Use `pnpm run poe2:compare-reference -- --output candidate.json` for another report inside this validation directory. It refuses paths outside the directory and protected historical filenames. Tests cover the default destination, option parsing, historical-name protection and path traversal.

The fresh report retains the Phase 3 classifications: 39 matches, 51 mismatches, 10 Spirit comparisons unavailable, and 160 not comparable. See [phase31-discrepancy-ledger.json](phase31-discrepancy-ledger.json) for all 51 expected/actual rows, the ten Spirit rows, investigation and source evidence. The historical mismatches remain unresolved where fixture context is insufficient; the ledger does not turn contextual guesses into matches.

[whole-build-typescript-report-phase3.1-baseline.json](whole-build-typescript-report-phase3.1-baseline.json) preserves the pre-change comparison snapshot for review alongside the fresh schema 2 report. Historical Phase 3 captures and fixtures remain untouched.

`phase31-controlled-corpus.json` and `scripts/verify-poe2-phase31-corpus.mjs` provide the separate repeatable analytical corpus. Each case records its input, expected paths, source/evidence notes, and authority assertions; the corpus defines metric units/semantics and absolute/relative tolerances. `pnpm run poe2:verify-phase31` checks 8 cases and 56 explicit values for progression, explicit rewards and caps, Spirit reservation, nonzero defensive ratings against a physical hit, and synthetic explicit attack/spell input mathematics. Expected values are hand-derived and checked at absolute tolerance `1e-9` (relative tolerance `0`); they are not independent client captures. This provides source-backed formula evidence but does not close the external real-gem offence validation gap.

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
