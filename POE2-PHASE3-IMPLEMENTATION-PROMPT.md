# POE Companion — Phase 3: Calculation Mathematics

## Execution mandate

Implement Phase 3 in the existing POE Companion repository as **one solo implementation agent**. Personally own the complete implementation, integration, review, and verification until the acceptance criteria in this prompt have been satisfied.

Phases 1, 1.5 and 2 established the independent PoE2 TypeScript calculator, removed the native PoB2 integration, expanded character fidelity, and improved build interchange. Phase 3 develops that implementation into a reliable numerical foundation for character evaluation. The result must be usable from the application's normal PoE2 workflows.

Deliver functional code, integrated calculation results, source provenance, focused regression coverage, and fresh verification evidence. Research, architecture proposals, pseudocode, status summaries, and isolated formula demonstrations are intermediate work. A workstream is complete when its implementation reaches the production calculation path and passes its agreed tests.

### Solo execution and completion protocol

- Perform all work personally in the current session. Do not spawn or delegate to subagents, including for research, implementation, testing, or review. This run's explicit user directive supersedes repository delegation guidance for this task. Follow all other applicable repository instructions.
- Use the four implementation workstreams below as an internal checklist, with a dependency-ordered sequence of small, integrated changes. Keep track of completed and outstanding deliverables, source evidence, tests, and unresolved dependencies throughout the implementation.
- Personally research and implement each workstream's mathematical rules, source normalization, engine stages, application integration, and focused tests. Continue investigating, coding, testing, and correcting recoverable failures until the requested behavior works through the normal production entry points.
- Start each workstream with its relevant source records and existing behavior. When an uncertain rule arises, document the evidence gap, implement the supported behavior, and continue the other work that can be completed.
- Review each workstream's actual diff and run its focused checks before marking it complete. Correct defects, rerun the relevant checks, and revisit earlier stages when integration exposes a dependency or invalid assumption. A passing isolated test is insufficient if the production calculation path does not use the implemented behavior.
- Integrate all four workstreams and carry out a separate final review of the complete diff, source evidence, reference comparison, consumer behavior, and system-level acceptance checks. Resolve integration failures and previously undiscovered regressions.
- Keep the user informed at meaningful milestones. Do not end with a plan of work still to be implemented or with routine steps for the user to execute. Continue until the acceptance criteria are met or a concrete blocker prevents further authorized progress.
- If an external source or environment limitation prevents a specific result from being verified, pursue available alternatives, finish unaffected work, and document the exact remaining limitation and its effect. A workstream with an unresolved critical implementation defect cannot be marked complete. Declare Phase 3 complete only when the final acceptance criteria are met.

## 1. Repository context and baseline

Repository root: `POE Companion`. Run application commands in `Path of Exile App/` unless stated otherwise. The app uses React 19, TypeScript, Vite, a loopback Node server and Electron. Use Node.js 22.18 or newer and the existing pnpm dependencies.

Read `AGENTS.md`, applicable subtree instructions, and these files before establishing shared contracts or editing:

- `README.md`, `START-HERE.md`, `docs/HANDOFF.md`, `docs/NEXT-TASK.md`, and `docs/FILE-ORGANIZATION.md`.
- `docs/POE2-SOURCES.md`, `docs/POE2-SOURCES-MANIFEST.json`, and `data-sources/poe2/provenance.json`.
- `docs/POE2-INTERCHANGE.md`, `docs/POE2-ITEM-VAULT.md`, `docs/BUILD-INTELLIGENCE.md`, and `docs/POE2-QA.md`.
- `calculation-engine/poe2/model.ts`, `rules.ts`, `engine.ts`, `provider.ts`, `index.ts`, `reference-fixtures.ts`, and `validation/README.md`.
- `renderer/src/features/poe2/calculations-adapter.ts`, `evaluation.ts`, `character-model.ts`, `platform.ts`, `weaponSets.ts`, `skills-model.ts`, `skills-types.ts`, `items-model.ts`, `item-card-model.ts`, and the intelligence helpers for requirements and reservation.
- `scripts/compare-poe2-captured.mjs`, `scripts/pob2-fixture-inputs.mjs`, and the existing calculation, adapter, validation, and independence tests.

Record `git status --short`, existing diffs, current HEAD, environment versions and test availability. Preserve existing user changes. Identify current source-to-engine and engine-to-UI call paths, storage contracts, and generated-file ownership. Reproduce the existing reference baseline before changing the comparator; preserve the previously tracked report and record any new baseline differences honestly. The script writes its TypeScript report in place, so save the original evidence before running it.

Repository documentation currently establishes these pins:

| Item | Existing pin |
| --- | --- |
| Game rules target | `poe2-1.0.0-hotfix9` |
| GGG passive tree | `1.0.0`, commit `73854d1d3484e99dac5a4f82f3b6e0ab9ee45c18` |
| RePoE game data | `1.0.0.2.8`, commit `5fd57bd592f1d08a9768e3283aa14ba7fbc71511` |
| External calculation reference | PoB2 `v0.26.0`, commit `3d6df1a6600976d50131baa5698e606f31e51db5` |
| Previous independent corpus | 12 matches, 48 mismatches, 40 unavailable, 160 not comparable across 10 authored builds |

Verify these against the actual worktree and distinguish game-patch identity, exported dataset identity, and reference-tool identity. Any source mismatch requires investigation and explicit documentation. A new game patch or source snapshot requires a separate owner decision.

The historical mismatch categories include Life, Mana and most elemental resistance results. Spirit, Energy Shield, Armour and Evasion have been unavailable in the current comparison. Attributes, accuracy, reservation, speed, critical statistics, weapons and offence are among the excluded reference fields. Verify category counts from the actual report.

## 2. Architectural and compatibility boundaries

- Production PoE2 mathematics must run exclusively through the existing independent TypeScript engine. Keep `calculatePoe2`, `evaluatePoe2`, `adaptPoe2Build`, and `evaluateBuild` as coherent entry points. Reuse or evolve the existing interfaces and provider metadata with compatibility for existing callers.
- PoB2 is permitted as an external development reference and for local XML/compressed-code build interchange. Use source inspection and the pinned captured reference corpus for validation. Production must operate with no PoB installation, interpreter, Python, Lua runtime, worker, sidecar, calculation API, native dependency, fallback, or network service.
- Do not copy PoB2's calculation implementation into the engine or use its captured totals, imported `PlayerStats`, fixture-specific patches, build names or expected numbers as production inputs. Independently derive and implement the mathematical rules.
- Preserve the pinned source datasets, hashes, provenance, licenses, captured XML/build inputs, capture instrumentation and historical native report. Any required normalized data changes must originate in the existing generator and preserve the raw sources.
- Preserve PoE1 behavior and all existing PoE1/PoE2 save keys, saved JSON formats, local storage denial fallback, `build:change` handoff, item identities, raw imported data, and partial interchange diagnostics. No save reset or automatic migration. Keep the application offline and the normal server origin `127.0.0.1:4317`.
- Put mechanics in `calculation-engine/poe2/`. Renderer adapters translate source data, build state, and encounter context into explicit typed inputs. React screens render calculation outputs and reasons for unavailable values. All calculation consumers must pull from the same independent engine.
- Preserve deterministic calculations, immutability of inputs, stable source identity, and finite numerical results. Missing, ambiguous, invalid, unsupported, and true zero inputs must have distinguishable semantics. Retain conservative comparison and recommendation safeguards.
- Keep TypeScript strict. Use explicit `.ts` imports and erasable syntax where modules are loaded by Node. Follow renderer alias and shared control conventions. Limit interface changes to those needed for correctness and observable breakdowns.
- Rebuild the tracked `renderer/dist/` after changing its inputs. Keep credentials, personal saves and local QA artifacts out of changes. No commits, pushes, tags, installer builds or publishing are authorized by this prompt.

This phase covers basic character progression, attributes, resources, resistances, requirements, modifier stacking, weapon local/global processing, five-type hit damage, speed, critical mathematics, armour, accuracy, evasion, Energy Shield, Spirit reservation and gem level scaling. Later-phase mechanics such as damage conversion, penetration, exposure, ailments, DoT, recovery, minions, triggers, complex conditionals, optimization, crafting intelligence and the interaction explorer remain out of scope. Preserve their diagnostics and existing interfaces where affected.

## 3. Source-backed rules registry

Replace or extend the existing `calculation-engine/poe2/rules.ts` into a versioned, auditable mathematical rules registry. Keep pure formula functions callable from the engine and from tests. Use the registry as the common authority for mechanics rather than duplicating constants across stages or UI adapters.

Research and implement the rules for each domain. Integrate the verified rules into one coherent registry and check their provenance. Use this source order:

1. Target-patch GGG patch notes, official documentation, official game exports and authoritative in-game terminology.
2. Existing pinned RePoE raw and normalized records, using exact record IDs, schemas and generator provenance.
3. Well-maintained community mechanics sources with verifiable patch applicability, supported by reproducible observations when available.
4. Pinned PoB2 source and captured results as independent comparison evidence and for identifying mechanics that need further investigation.

Inspect the actual sources. Verify dates, revisions and stat units. Do not assume current community pages describe the pinned patch. Distinguish confirmed rules, plausible but unverified hypotheses, source-data gaps, and deliberate out-of-scope behavior. Where sources conflict, retain the conflict and its implications in the record.

For every implemented rule, record:

- Stable rule ID, mechanic, target patch, and implementation/formula identifier.
- Input and output meanings and units, valid domains, application order, caps, clamps, rounding and boundary behavior.
- Constants, scaling tables or exact record IDs, source URL or local immutable path, revision, and source applicability.
- Verification status, assumptions, limitations, the relevant analytical tests and comparison evidence.

Treat existing constants in `rules.ts`, adapter heuristics, class defaults and formulas as hypotheses to audit. In particular, verify level origin, attribute contribution, starting values, penalties, resistance caps, armour factors, accuracy/evasion behavior, base critical values, displayed critical multiplier semantics, and rate/time units. Never guess a missing value to make a reference comparison pass.

Maintain a concise human-readable Phase 3 guide adjacent to the engine that explains the registry, pipeline, source evidence and actual implementation coverage. If a rule cannot be verified for the target patch, represent the dependency as unavailable or explicitly conditional and explain the effect on dependent metrics.

## 4. Shared contracts and ordered pipeline

Establish shared typed contracts before implementing dependent code. Define damage types, units, item/slot identity, normalized modifier identity, conditions, selected weapon set and skill context, known/unknown values, source diagnostics, requirement results, breakdowns, and the boundaries between base values and derived totals.

Use existing types such as `Poe2Modifier`, `Poe2ModifierSource`, `Poe2CalculationInput`, `Poe2CalculationResult`, `Poe2Contribution`, `Poe2Breakdown` and `Poe2Metric` as the starting point. Inspect all callers before changing contracts. Make additive changes where adequate. Establish and document deterministic ordering and a strategy for invalid or unsupported inputs.

Implement a dependency-ordered calculation pipeline covering the following stages. The ordering inside stages must follow the verified mechanics.

1. Normalize canonical build, class, level, source records, encounter, active weapon set, selected skill/part and modifier provenance. Determine active passive allocations, equipment, supports, and conditions. Identify imported or unresolved source omissions.
2. Resolve item-local properties before aggregating contributions to the character. Distinguish base catalogue values, explicit base inputs, item rolls, derived display properties, local affixes and global affixes. Preserve whether a property is already rolled.
3. Calculate character attributes, starting values, level progression and provisional requirement inputs. Resolve equipment/gem requirements and any dependencies in accordance with verified game behavior. Recalculate affected contributions in a deterministic manner if needed. Propagate ambiguous or unresolved legality cases.
4. Aggregate eligible modifiers from the active setup by source, stat, context and stacking kind. Apply verified base/additive/increased/reduced/more/less semantics, overrides or caps where supported, once each. Preserve modifier identity and ordering evidence.
5. Derive Life, Mana, Spirit, resistances, accuracy, Armour, Evasion and Energy Shield. Finalize reservation capacity, used Spirit, remaining Spirit and reservation feasibility.
6. Resolve the exact configured active skill and applicable support level/stat-set data, weapon profiles, damage effectiveness, damage types, activation time, hit and critical parameters. Respect verified eligibility and weapon restrictions.
7. Calculate per-type hit damage, speed, critical expectation, hit chance, encounter resistance application and supported single-target hit DPS. Expose partial or unavailable metrics when relevant inputs or effects are unresolved.
8. Calculate supported incoming-hit mitigation and avoidance metrics from the same resolved character attributes, defences and explicit enemy/hit inputs. Keep Energy Shield pool accounting distinct from later recovery and damage-routing mechanics.
9. Return a deterministic, source-attributed result with breakdowns, assumptions, diagnostics, availability and comparability information. All consumers must use this result and its validity information consistently.

For each supported stat, make it possible to reconstruct the final value from source contributions, stage results, applicable rules, multipliers, caps and rounding. Extend the existing breakdown model to support composite, derived and per-damage-type metrics as needed. Avoid duplicating a separately calculated answer for a UI explanation.

### Implementation structure and dependency order

Maintain the integration files, domain modules and their callers together. The shared integration points include `model.ts`, `rules.ts`, `engine.ts`, `provider.ts`, `index.ts`, the existing `calculations-adapter.ts`, `evaluation.ts`, existing tests, central documentation, generator integration, renderer route integration, and the generated bundle.

Split the implementation into cohesive domain modules when necessary, after inspecting the existing design. Suggested semantic module names are `progression.ts`, `modifiers.ts`, `equipment.ts`, `skills.ts`, `offence.ts` and `defence.ts` in `calculation-engine/poe2/`, with distinct adapter helpers under `renderer/src/features/poe2/` only where source normalization requires them. Reuse equivalent existing modules and preserve any work already present in the worktree.

Use the following implementation order as a practical starting point, adjusting when actual dependencies require an earlier rule or contract:

1. Establish the baseline, shared types, units, rules registry structure and diagnostic/breakdown conventions.
2. Implement Workstream B's modifier collection, stacking and local equipment properties. Integrate and test these foundations.
3. Implement Workstream A's progression, attributes, requirements, Life, Mana and Spirit capacity. Connect the resolved equipment sources and character attributes to the engine.
4. Implement Workstream C's defensive ratings, resistances and directional hit-chance mathematics, using the already established character and equipment outputs.
5. Implement Workstream D's skill and support normalization, hit offence, speed, critical statistics and Spirit reservation using the established weapon, character and defence outputs.
6. Finish cross-domain and renderer integration, extend the external comparator using verified outputs, regenerate the report and perform the end-to-end acceptance checks.

Update shared contracts and all impacted callers together. Integrate and regression-test each stage as it is built rather than accumulating disconnected modules for a single final merge.

## 5. Workstreams

### Workstream A — Character progression, attributes, core resources and equipment requirements

**Scope:** progression and character resource mathematics, attribute sources, equipment requirement evaluation, progression/requirement rule records, corresponding source adapters and focused tests.

Implement:

- Class starting Strength, Dexterity and Intelligence from pinned character records, character level domain and progression, active passive allocations, equipment modifiers and applicable character effects.
- Correctly resolve flat, increased/reduced and more/less attribute effects where source-backed. Derive all modeled attribute-dependent statistics from final effective attributes. Make explicit derived inputs for Life, Mana and accuracy available to their calculation stages.
- Maximum Life and Mana from verified starting values, level progression, attribute contributions, flat additions and applicable multipliers. Audit the current `characterPoolValues` pre-aggregation logic for incorrect level origin, duplicate input handling, ignored stacking, filtering and source precedence.
- Base and character-derived Spirit capacity, for use by the reservation calculation in Workstream D. Distinguish class, level, quest, item and other supported sources. Add explicit handling for missing provenance and data.
- Item level, Strength, Dexterity, Intelligence, slot/class and verified equipment restrictions where the source model supplies them. Include active weapon sets, item sources, requested versus effective attributes and illegal or unknown requirements. Handle requirement dependencies and self-contribution only where verified. Return per-item requirement results, deficits, and reasons.
- Preserve explicit caller-supplied bases when their meaning is known. Do not confuse current imported character totals, editable base overrides, raw class facts and computed results.

**Required evidence:** tests for class differences, level boundaries and progression, all three attributes, flat and percentage scaling, Life/Mana/Spirit contributions, active/inactive effects, missing class/base data, requirement equality and one-point deficits, item restrictions and ambiguous eligibility. Include at least one multi-source character example where attribute changes alter downstream results. Test engine and adapter behavior.

Deliver rule metadata, typed module interfaces, contribution breakdowns, tests and any observed reference mismatch explanations. Verify that the progression, equipment, skill and defence stages use consistent effective character inputs and dependency ordering.

### Workstream B — Modifier normalization, stacking, equipment and five-type weapon profiles

**Scope:** normalized modifier collection and application primitives, item-local calculations, weapon profile construction, modifier/equipment rule records, corresponding adapter helpers and focused tests.

Implement:

- Normalized, context-aware modifier application. Distinguish flat values from percentage points and factors. Correctly combine increases/decreases and independent more/less factors when applicable. Apply scope, skill ID, conditions, weapon set, item identity and source identity.
- Separate local effects modifying an item's own properties from effects modifying the character or a selected skill. Support relevant local Armour/Evasion/Energy Shield effects and weapon physical/elemental/chaos flat ranges, local increases, quality, attack speed, attack time, critical chance and accuracy using verified source units and order.
- Construct exact min/max weapon profiles for physical, fire, cold, lightning and chaos damage. Preserve ranges separately. Provide final local attack timing and critical/accuracy properties with source breakdowns.
- Distinguish catalogue base values, structured rolled modifiers, textual representations of modifiers, socket effects and already-rolled item properties. Process supported socket/quality effects only with verified scope and scaling. Prevent double application from duplicated representations, while retaining independent legitimate modifiers with the same magnitude.
- Normalize equipped items and active sets consistently across manually created items, Rare Editor, Item Vault, PoB2 imports and other existing supported equipment sources. Exclude inactive weapons and allocation-scoped effects. Expose separate hand/weapon profiles when available; leave unsupported multi-weapon use explicitly unresolved.
- Parse known stat IDs and exact text patterns conservatively. Unknown wording, material conditions, unsupported scaling, absent base properties and uncertain local/global scope must be reported with precise source identity. Ambiguous lines must not inflate global damage or resource totals.

**Required evidence:** tests for all five weapon damage types, min/max preservation, local versus global damage, increased/more stacking, attack-time and chance unit conversion, mixed local/global gear, accuracy, defensive equipment scaling, differing weapon sets, already-rolled imports, duplicate representations, independent same-valued rolls, structured versus text input, missing data, and unsupported socket/quality/conditional semantics. Test a real pinned item and representative manually entered and imported items where source data permits.

Deliver reusable stacking functions, resolved item and weapon profiles, rule metadata, adapter inputs, contribution breakdowns and focused tests. The offence stage must consume the resolved weapon profiles directly, and the defence stage must consume resolved defence properties and accuracy inputs.

### Workstream C — Resistances, Armour, Evasion, Accuracy, Energy Shield and reference validation

**Scope:** defensive mathematics, rating and hit-chance formulas, defence rule fragments, corresponding adapter helpers and tests, and the Phase 3 revision of `scripts/compare-poe2-captured.mjs` and its final generated comparison report.

Implement:

- Elemental and Chaos resistance totals with verified base values, penalties and their applicability, increased or altered caps when supported, uncapped versus effective values, minimum/maximum bounds and incoming damage taken multipliers. Investigate existing resistance mismatches by auditing source mapping and scenario context.
- Armour contributions from resolved local equipment values and character/global modifiers. Derive physical hit mitigation from the target-patch formula and cap with exact hit-size dependency and breakdown. Handle zero armour, zero physical damage, unknown armour, mixed damage and large finite hits appropriately. Only apply Armour to other damage types when the relevant rule is verified and supported by explicit input.
- Player accuracy and evasion ratings from applicable level/attribute inputs, resolved gear and active modifiers. Derive outgoing attack hit chance from player accuracy and enemy evasion, and incoming evasion/hit chance from enemy accuracy and player evasion. Verify caps, zero cases, rounding, distance/level applicability and assumed encounter properties. Preserve unknown enemy inputs as unknown. Keep spells separate from attack accuracy unless explicit verified mechanics apply.
- Energy Shield maximum from local defensive item properties, character bases and verified global scaling. Provide source contributions and pool total. Recovery, recharge timing, special routing and other deferred interactions stay explicit limitations when material to a requested metric.
- After all calculation workstreams have been integrated, update the offline captured comparator to recognize only mathematically equivalent outputs under matching build inputs, skill/part, weapon set, resistance context, actor and metric definitions. Investigate discrepancies across all workstreams and correct the responsible calculation or normalization stage where the evidence establishes a defect. Review analytical fixtures to ensure changed rules have independent expected values.

**Required evidence:** tests for every resistance type, penalty semantics, cap/overcap/negative values, absent inputs, local and global Armour/Evasion/Energy Shield, varied physical hit sizes, mixed hits, accuracy and evasion from level/attributes where verified, directional hit chance, zero/boundary ratings and rounding. Include a repeatable defensive equipment case and an attacker/defender calculation with explicit known encounter inputs. Include a comparator regression for unsupported or non-equivalent metrics.

Deliver rule metadata, defence and hit-chance functions, source breakdowns, tests, comparator code and a fixture-by-metric discrepancy analysis. Revisit affected stages when discrepancies expose incomplete or incorrect dependency handling. Do not alter the preserved external capture, fixture input hashes or historical native evidence.

### Workstream D — Gem level scaling, attack/spell hit damage, speed, critical strikes and Spirit reservation

**Scope:** gem and skill calculation data normalization, supported hit-based offence mathematics, Spirit reservation, relevant rule fragments, adapter helpers and focused tests.

Implement:

- Resolve the exact active gem ID, selected level, skill part/stat set, actor/delivery, active weapon context, eligible supports, support level and relevant verified quality inputs. Inspect pinned per-level skill data and generators. Use the actual selected level's verified damage values, effectiveness, cost/reservation and scaling fields. Missing levels or ambiguous parts must produce diagnostics instead of silently using level 1 or an invented interpolation.
- Construct supported attack damage from the correct resolved weapon profile and applicable skill level/effectiveness, and spell damage from the relevant gem records. Apply eligible flat global additions, typed/generic/attack/spell/elemental modifiers, and verified support effects in the proper order. Retain all five damage type ranges and totals. Enforce source actor, weapon and skill compatibility.
- Resolve attack speed and cast speed from verified activation-time data, applicable weapon and skill multipliers, increased/reduced and more/less speed modifiers, and verified action speed effects. Distinguish rates from durations and apply attack and cast modifiers correctly.
- Calculate base and final critical strike chance, source-backed caps and critical damage multiplier semantics, then expected critical contribution. Use the verified outgoing hit-chance result from Workstream C. Verify whether hit and critical confirmation interact for this patch, and calculate accordingly only when the needed rules and inputs are established.
- Calculate raw per-type damage, expected hit, attack/cast rate, and supported single-target hit DPS with clearly defined quantities before and after known encounter resistances and hit chance. Avoid treating unsupported projectile multiplicity, repeated attack behavior or other special mechanics as a known DPS multiplier.
- Implement Spirit reservation for all enabled applicable persistent skill groups for the active weapon set, independent of which group is selected for offence. Resolve level-dependent reservation and verified linked support effects and reservation modifiers. Return known-used amount, total availability or explicit incompleteness, remaining Spirit, over-reservation, and per-source reasons. Replace the separate `intelligence/reservation.ts` mathematics with the canonical engine-derived result through application integration.

**Required evidence:** tests for selected gem levels and stat sets, attacks versus spells, all five damage types, weapon effectiveness, global versus local scaling, eligible/ineligible and disabled supports, attack and cast speed, critical chance and multiplier boundaries, known and unknown accuracy contexts, unknown enemy resistance, missing skill data, unsupported skill actors/parts, reservation with multiple enabled groups and different weapon sets, zero reservation, over-reservation, and missing support reservation data. Include representative pinned hit-based attack, spell and persistent gem examples.

Deliver skill inputs and source references, offence and reservation modules, breakdowns and tests. Consume resolved weapon profiles, Spirit capacity, accuracy/evasion and resistance results from the earlier stages.

## 6. Shared implementation and integration duties

Implement the shared infrastructure and application integration throughout the four workstreams. Complete all of the following responsibilities:

1. Establish the baseline, dependency order, shared interfaces and evidence standard. Maintain consistent source research and calculation contracts throughout the implementation.
2. Integrate verified rule fragments, common breakdown and diagnostic contracts, and domain stages in `calculatePoe2`. Ensure that `evaluatePoe2` and provider coverage metadata accurately represent actual support. Audit nullability and input validation across all intermediate results.
3. Integrate the adapter helpers into `adaptPoe2Build`, connecting pinned character/item/gem/tree data and existing build state to the complete engine. Preserve explicit inputs and source mapping diagnostics. Ensure that `evaluateBuild` merges encounter settings correctly, including accuracy and evasion when supplied, and does not silently discard them.
4. Inspect and connect all actual production readers, including `Character.tsx`, `Calculations.tsx`, `Comparison.tsx`, `Combat.tsx`, `ProposalPreview.tsx`, Build Lab, Build Doctor, equipment previews, Rare Editor, Item Vault and upgrade/constraint helpers. Consolidate duplicated numeric calculations into canonical outputs. Preserve existing editing workflows, source reports, and save formats.
5. Make corrected character, equipment requirement, weapon, skill, reservation, offence and defence results visible in the relevant existing interface. Expose meaningful numerical breakdowns and precise unavailable/partial reasons. Update scope text to reflect the actual calculator coverage. Reuse the existing compact UI, keyboard focus, reduced-motion behavior and responsive layout. A broad redesign or additional planning feature is outside this phase.
6. Ensure comparisons and recommendations stay guarded when requirements, relevant mechanics, skill context, enemy inputs or material source effects are unresolved. Known numeric zero must render as zero. Undefined metrics must render as unavailable with reasons. Unsupported estimates may be shown only where the existing UI can clearly identify their assumptions and limitations.
7. Validate that manual builds, edited/imported builds, Rare Editor/Item Vault previews, passive changes, gear substitutions, gem level changes, weapon set switches and encounter changes all reach the same independent pipeline. Check that expected effects appear once and that inactive scenarios cannot leak into current calculations.
8. Inspect the complete changes and each workstream's source evidence in a separate final review. Verify that tests use independent expected values and reflect legitimate rule changes. Correct any findings and rerun the relevant checks before acceptance.
9. Rebuild the production renderer, regenerate the TypeScript comparison report, execute final verification, review the final diff and update the current handoff, Phase 3 mathematical guide and validation documentation with dated facts, actual results and open limits. Preserve historical test records and imported reference evidence.

## 7. Verification and numerical acceptance

Every supported formula must have analytical tests with independently derived expectations. Test normal cases, edge cases, valid zero values, missing inputs, malformed or non-finite values, unit conversion, caps, rounding and interactions with relevant modifier kinds. Use deterministic synthetic fixtures for isolated rules, and pinned source data for application-level normalization.

Include cross-domain regression tests proving at least the following behaviors:

- Level, class, passive allocations and attributes affect downstream Life, Mana and accuracy consistently. Requirements reflect actual effective attributes and are guarded when uncertain.
- A weapon local modifier affects that weapon exactly once. An equivalent global modifier affects the proper character/skill calculation stage. The active weapon set controls its contributions and selected skill.
- Each damage type retains its range and correct applicable modifiers. Changing an attack weapon updates supported damage, time and critical values without altering an unrelated spell's weapon-independent base.
- Selecting a different supported gem level uses its source-backed fields. Unsupported scaling or missing data remains visible and prevents a misleading final metric.
- Resistance, Armour, Evasion and Energy Shield use the same equipped items and active source modifiers displayed by Character. Known incoming and outgoing encounters use the correct directional accuracy/evasion inputs.
- Spirit reservation reflects enabled applicable groups, selected weapon context, supported costs, and capacity. Unresolved reservation blocks approvals that depend on its result.
- Equivalent canonically representable manual and imported inputs produce equivalent calculations. Imported PoB2 displayed totals cannot influence any independent result.
- Repeated calculations are deterministic, leave inputs unmodified, and cannot return NaN or infinity. Missing inputs remain distinguishable from legitimate zero.

### External reference corpus

Preserve `calculation-engine/poe2/validation/whole-build-reference.json`, `whole-build-report.json`, original fixture definitions and their integrity guards. Use `npm run poe2:compare-reference` to run the independent calculator over the existing authored corpus. Keep the current tolerance of greater than 0.05 absolute units or 1% relative error unless an existing metric-specific tolerance is already justified and documented. Never increase tolerance to hide a mismatch.

Report the four classifications separately for all original fields:

- `match` — equivalent known values within the documented tolerance.
- `mismatch` — equivalent known values outside tolerance.
- `unavailable` — equivalent metric has an unknown or unavailable value or required input.
- `not-comparable` — field definitions, actor, scenario, or input coverage do not align sufficiently.

Promote excluded metrics only when the mathematical definition and fixture context align. Investigate the original 48 mismatches and 40 unavailable comparisons, including source-backed progression and resistance correction. Preserve the original denominator and give an auditable mapping for any newly comparable field. Each remaining mismatch needs an explanation of its known or suspected cause, the investigation performed, and whether it remains an open calculation defect, a source discrepancy, an unsupported mechanic, or an input mismatch. Classify based on evidence, and retain unexplained mismatches as open defects.

Provide both the fresh counts and the progression from the previous 12/48/40/160 baseline. Enumerate newly supported fields, newly matching fields, previously matching fields and any regressions. The goal is to eliminate discrepancies for valid equivalent cases and expand meaningful coverage. Do not set an artificial match target that rewards unsupported values, reclassification or hard-coded fixture behavior. Previously supported matches must be retained unless a documented verified correction demonstrates the old comparison was erroneous.

Add new analytical fixtures for source-backed behavior where equivalent external captures are unavailable. Historical native-PoB matches and the engine's own expected-value tests are distinct from external numerical comparison evidence. The optional native capture tool is outside this implementation's required verification. Use the existing offline corpus. No production or normal test dependency on external runtime installation is authorized.

### Final commands

Run these from `Path of Exile App/` after integration, using the existing project scripts:

```powershell
npm run typecheck
npm test
npm run test:calculations
npm run poe2:compare-reference
npm run calculations:release
node scripts/poe2-manifest.mjs --strict
node scripts/poe2-crafting-audit.mjs
```

Run the relevant colocated PoE2 renderer tests directly because the app's `npm test` does not include them. Include `calculations-adapter.test.ts`, `character-model.test.ts`, `evaluation.test.ts`, affected item/interop/skills/reservation/constraint tests and all new domain adapter tests. Resolve local dependencies according to the renderer's existing setup. Run additional affected renderer tests as indicated by the diff.

From `Path of Exile App/renderer/`:

```powershell
pnpm typecheck
pnpm build
```

After rebuilding, run from `Path of Exile App/`:

```powershell
npm run poe2:check-independence
node scripts/test-poe2-workspace-qa.mjs
node scripts/test-poe2-build-flow.mjs
node scripts/test-poe2-item-vault.mjs
node scripts/test-poe2-item-cards.mjs
node scripts/test-poe2-pob-workflow.mjs
node scripts/test-poe2-transfer.mjs
node scripts/test-poe2-phase2-roundtrip.mjs
```

Follow the current QA guide and scripts for arguments and `PLAYWRIGHT_MODULE` resolution. Run related PoE1 browser checks if shared UI, build transfer, storage or crafting integration is affected. Use isolated Edge/browser profiles and ephemeral ports, and verify affected UI at desktop and narrow widths. Never refresh or modify the user's active workspace. Verify the production independence guard checks that the removed endpoints return HTTP 404 and the normal application can calculate without external runtime/network dependencies.

If a pre-existing toolchain problem blocks a check, diagnose and try the equivalent local executable or isolated QA setup. Record the actual command, outcome and reason if a check still cannot run. Separate new verification results from historical documentation. Do not weaken or remove regression guards to obtain a passing result.

## 8. Final acceptance and report

Before completing the task, verify all of these conditions:

- All four workstreams have been personally implemented, tested, integrated and reviewed against their deliverables. Any remaining unresolved source rules are documented with their availability status and are not represented as verified functionality.
- The versioned rules registry and ordered pipeline cover all 13 domains in the immediate Phase 3 scope, with source-backed implemented behavior, explicit boundaries and useful breakdowns. Critical known defects in supported mathematics or application integration have been corrected.
- Current application workflows use the new pipeline. Corrected outputs and reasons for unavailable values are observable in the existing user interface. Duplicate calculations cannot disagree with the canonical engine.
- The original external evidence remains intact. A fresh independent TypeScript reference report exists, with explained coverage and discrepancy changes. Any unresolved comparable numerical defect is explicitly open and prevents an unqualified declaration of mathematical completeness.
- Required app and renderer typechecks, relevant focused and full regressions, renderer build, independence guard, data-source audit, PoE1 regression comparison and applicable isolated browser workflows have been executed and their actual results recorded. Resolve failures before acceptance wherever the environment permits.
- Saved build contracts, PoE1 behavior, local-first operation, PoB2 interchange handling, and historical provenance are preserved. The tracked production bundle is current and the final Git diff contains only scoped changes.

The final response must include:

1. Overall Phase 3 status, based on the actual acceptance results.
2. A table of the 13 scoped calculation domains showing implemented behavior, verification evidence, and remaining limitations.
3. The independent external comparison before/after counts, newly comparable fields, and outstanding mismatches with concrete causes or open investigations.
4. The main changed engine/adapter/UI files and explanation of the actual ordered calculation path.
5. Exact validation commands and outcomes, including real test counts, build results and browser/independence evidence.
6. Any deferred or blocked Phase 3 scope, with specific evidence gaps and implications for future optimization or crafting recommendations.
7. The completion status of each of the four workstreams and the results of the final review and acceptance checks.

Complete the implementation and applicable verification before reporting success. If material Phase 3 requirements remain incomplete, state the phase is partial, identify the precise blockers, and provide the work that was completed. The user should be able to inspect the working result and numerical evidence immediately.
