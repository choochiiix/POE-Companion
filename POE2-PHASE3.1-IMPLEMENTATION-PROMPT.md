# POE Companion — Phase 3.1: Numerical Accuracy and Validation

## Execution mandate

Implement Phase 3.1 as **one solo implementation agent**. Personally perform the research, code changes, tests, integration, and final review. Do not spawn or delegate to subagents. This explicit user instruction overrides repository delegation guidance for this assignment. Follow all remaining applicable repository instructions.

Phase 3 established the independent PoE2 mathematical pipeline. Phase 3.1 must make its supported character statistics and hit-based evaluation sufficiently reliable to support the subsequent constrained build optimizer in Phase 4. Work from the existing implementation. Correct specific defects, resolve input and source discrepancies, establish meaningful numerical evidence, and make unsupported results unusable as authoritative optimization inputs.

This is an implementation task. Research summaries, proposed fixes, unexplained comparison improvements, and isolated formulas are intermediate deliverables. Continue through implementation, tests, production integration, reference comparison, and correction of discovered defects. Track each acceptance requirement until it is satisfied. Finish unaffected work if a source or toolchain is unavailable. Declare completion only when the Phase 4 readiness criteria below are satisfied, or report the specific remaining blockers and actual partial result.

## 1. Starting point and repository constraints

The Phase 3 implementation was committed as `6714f56` (`feat(poe2): implement phase 3 calculation foundation`). Inspect the actual current HEAD and worktree to account for changes since that commit. Preserve the user's work.

Run application commands in `Path of Exile App/`. Read repository `AGENTS.md` and applicable subtree instructions. Start with these app-relative files:

- `README.md`, `START-HERE.md`, `docs/HANDOFF.md`, `docs/POE2-SOURCES.md`, `docs/POE2-SOURCES-MANIFEST.json`, `docs/POE2-QA.md`, `docs/POE2-INTERCHANGE.md`, `docs/BUILD-INTELLIGENCE.md`.
- `calculation-engine/poe2/PHASE3.md`, `model.ts`, `rules.ts`, `modifiers.ts`, `progression.ts`, `equipment.ts`, `engine.ts`, `provider.ts`, `index.ts`, `reference-fixtures.ts` and `validation/README.md`.
- `renderer/src/features/poe2/calculations-adapter.ts`, `evaluation.ts`, `character-model.ts`, `platform.ts`, `weaponSets.ts`, `skills-model.ts`, `pob2-mapping.ts`, existing item/interchange adapters, and the intelligence requirements, constraints, and reservation helpers.
- `scripts/compare-poe2-captured.mjs`, `scripts/pob2-fixture-inputs.mjs`, `scripts/pob2-capture-reference.mjs`, reference capture instrumentation, and all current PoE2 calculation, adapter, and independence tests.

Record initial Git status, relevant diffs, installed tooling and the integrity of the historical reports and captured inputs. Review existing Phase 3 tests before adding new coverage, so improvements target weaknesses rather than repeat existing assertions.

### Non-negotiable architecture

- The Companion's independent TypeScript engine remains the sole production calculator. PoB2 remains external development validation and file interchange only. No PoB calculation provider, native integration, runtime, worker, API, sidecar, fallback, or automatic provider selection may be introduced.
- Do not port or copy PoB2's calculation implementation. Research mathematical mechanics, derive the rules independently, and compare outputs. Imported calculated `PlayerStats`, captured expected values, reference defaults, fixture names and build-specific corrections must never become production inputs.
- Preserve offline use, PoE1 behavior, user saves, game-scoped storage, `build:change` events, local storage fallback, existing JSON contracts, source IDs, and raw imported fields. Keep the normal origin `127.0.0.1:4317`. Any additional campaign-state fields must be backward compatible, optional and explicitly validated. No save reset or migration is authorized.
- Preserve pinned sources, hashes, provenance, licenses and historical evidence. When a normalized data field needs improvement, trace it to its generator and preserve the original source records. Use exact source IDs and explicit units.
- Keep mathematics in `calculation-engine/poe2/` and normalization in the renderer adapters. Integrate results through `calculatePoe2`, `evaluatePoe2`, `adaptPoe2Build`, and `evaluateBuild`; maintain a single calculation authority for all consumers.
- Preserve existing unsupported-mechanic diagnostics, conservative comparison safeguards, strict TypeScript, deterministic calculation order, and immutable inputs. Use existing project conventions and keep changes scoped.
- Build the tracked `renderer/dist/` after renderer input changes. Do not commit, push, tag, publish, or build release installers unless explicitly requested separately.

## 2. Numerical baseline and target

Verify these recorded results against the current files. They are the Phase 3.1 starting evidence, not a substitute for fresh checks.

| Classification | Before Phase 3 | Phase 3 |
| --- | ---: | ---: |
| Match | 12 | 39 |
| Mismatch | 48 | 51 |
| Unavailable | 40 | 10 |
| Not comparable | 160 | 160 |

Ten original fixtures contain 260 metric entries. The 27 additional matches consist of 10 zero Energy Shield, 7 zero Armour and 10 Evasion results. All ten Life and Mana entries, all ten Fire and Lightning resistance entries, eight Cold resistance entries and three Armour entries remain mismatches. All ten Spirit entries are unavailable. Every one of the original 160 offence/attribute/other excluded entries remains classified as not comparable.

Current examples from the historical report:

| Metric | Independent result | Captured reference |
| --- | ---: | ---: |
| Bare Ranger level 1 Life | 42 | 65 |
| Bare Ranger level 80 Life | 990 | 1,061 |
| Bare Ranger level 1 Mana | 48 | 50 |
| Bare Ranger level 80 Mana | 364 | 382 |
| Elemental resistance discrepancies | commonly 10 percentage points lower | varies by cap and fixture |
| `weapon-sets-alt` Armour | 20 points lower | investigate source | 
| Both imported fixtures' Armour | 458 points lower | investigate source |

Do not assume the differences have one common cause. A mismatch can arise from incorrect mechanics, a source-data mapping error, a reference-only setting, a patch mismatch, or differing metric definitions. Determine which is responsible with evidence. When historical fixture context cannot be reconstructed, preserve its original classification and provide a new controlled case with known context to validate the mechanic.

The target is reliable calculations for a defined, supported subset suitable for Phase 4. Full game parity is outside this assignment. Deferred mechanics include damage conversion, penetration, exposure, ailments, DoT, recovery, minions, triggers and complex conditional systems. Do not implement the optimizer itself.

## 3. Fix reference tooling before changing formulas

The existing `scripts/compare-poe2-captured.mjs` has historically written directly to `validation/whole-build-typescript-report.json` even after the Phase 3 report was preserved separately. Confirm current behavior and correct it first, before running the comparison.

- Preserve `whole-build-typescript-report.json`, `whole-build-typescript-report-phase3.json`, `whole-build-reference.json`, `whole-build-report.json`, original fixture definitions, and capture script/runner integrity evidence byte-for-byte. Record their hashes before and after the task.
- Make `pnpm run poe2:compare-reference` (or the equivalent npm command) generate a current, clearly named Phase 3.1 report, such as `whole-build-typescript-report-phase3.1.json`. An optional output path must reject accidental overwrites of protected historical evidence. Document the exact reproducible command. Test report destination handling and baseline preservation.
- Preserve the existing capture hash and fixture identity checks. Compare actual values using the production evaluator. Add recorded engine/ruleset version, corpus identity, metric units, output semantics, relevant scenario context, expected/actual values, delta, tolerance, status and a specific reason where applicable.
- Retain the current whole-build tolerance, greater of 0.05 absolute units or 1% relative error. Use stricter analytical tolerances as appropriate. Do not loosen tolerances, delete fixtures, skip a formerly failing metric, or rewrite expectations to improve the score.
- Distinguish `match`, `mismatch`, `unavailable` and `not-comparable`. Compare only equivalent metrics with established inputs and contexts. A known zero is a value. An unsupported estimate is not a verified numeric comparison. Keep the original 260 entries traceable and preserve original results regardless of additional controlled cases.
- Produce a discrepancy ledger for all 51 original mismatches, grouped by demonstrated root cause while still listing fixture/metric IDs. For each, record original expected/actual, investigation, source evidence, fix or unresolved context, and final result. For reclassification, record exactly what makes the old comparison semantically invalid. Preserve evidence of the original mismatch.

Generate a fresh Phase 3 baseline from the unchanged calculation code before implementing fixes, using the repaired output path. Investigate unexpected differences from the recorded 39/51/10/160 results. Keep this interim baseline distinct from the final report if needed for reproducibility.

## 4. Establish mathematical and scenario authority

The current target is game patch `poe2-1.0.0-hotfix9`; the pinned GGG tree is tag `1.0.0`, commit `73854d1d3484e99dac5a4f82f3b6e0ab9ee45c18`; RePoE data is `1.0.0.2.8`, commit `5fd57bd592f1d08a9768e3283aa14ba7fbc71511`; PoB2 external comparison is `v0.26.0`, commit `3d6df1a6600976d50131baa5698e606f31e51db5`. Verify those identifiers in the current repository. Do not silently update the patch or substitute a different game version.

Research the questionable mechanics using patch-specific GGG notes, official exports and pinned local source records first. Inspect actual pinned record values and definitions. Cross-check maintained community mechanics references and independently observed evidence as available. Use pinned PoB2 source and captures to establish reference metric meanings, configuration defaults, and comparison hypotheses. PoB2 behavior alone does not establish a game rule.

Extend the existing `poe2RuleRegistry` rather than introducing a second registry. For each corrected or newly validated rule record: stable ID, formula, constants and units, patch applicability, source revision and exact record or section, limits, rounding, stage order, verification status and tests. Record disagreements and provenance limitations. Do not promote pre-Hotfix or community evidence into target-patch confirmation without justification.

Establish an explicit calculation context for character class and level, permanent rewards, active weapon set, effective equipment, allocated passives, selected skill ID/part/level, support eligibility, enemy resistance/accuracy/evasion, and any assumptions material to the compared statistic. Normalize all comparable fixture contexts through the same contracts used by production. Missing context must be observable, with no silent inferred campaign completion, fully rolled property, target Evasion, or zero resistance where the assumption is material.

## 5. Implementation order

Complete the following workstreams personally, integrating and testing each as it is built. Revisit earlier stages whenever a dependent test exposes a defect.

### A. Character progression and permanent campaign rewards

Investigate and correct the Life/Mana mismatches first because both are core inputs to character evaluation.

1. Trace class base attributes and base resource data from raw RePoE through normalized class records, adapter, `resolveProgression`, `deriveBaseLife`/`deriveBaseMana` and final modifier stacking. Establish whether the class fields represent pre-level base, level-1 total, or another quantity. Verify the level origin, attribute bonuses, level coefficients, rounding and applicable modifiers independently. Identify why the Ranger level-1 and level-80 discrepancies differ in magnitude. Do not assume flat offsets are valid.
2. Audit the use of explicit `baseStats`, `stats`, and `attributes` in adapter inputs. Distinguish raw class facts, manual base overrides, computed character totals and inert imported reference values. Prevent duplicate attribute effects and accidental double counting of level/resource progression.
3. Research permanent campaign bonuses relevant to Life, Mana, attributes, Spirit and elemental/chaos resistance for the pinned patch. Establish their individual availability, values, stacking semantics, mutually exclusive choices if applicable, and what can be safely imported or represented. Record source IDs/provenance where available.
4. Implement a backward-compatible optional campaign/reward context, with explicit known completed, known absent, and unknown states at the granularity justified by sources. Existing saves with absent data must remain valid and must not be silently treated as campaign-complete. Provide a compact way to specify supported reward state in the existing Character or calculation context controls where a user needs to establish it. Persist only validated, explicitly selected build information under the existing safe storage contracts. Do not fabricate rewards based on level or imported totals.
5. Integrate supported known reward contributions into the ordered engine pipeline using stable source identities and breakdowns. When the reward state is unknown, distinguish the known subtotal from an unavailable authoritative maximum and guard dependent metrics appropriately. Preserve useful partial results with clearly stated assumptions.

Acceptance tests must cover at least two released classes and levels 1, 2, 80 and 100, class-start attribute differences, exact level increments, effective attribute changes, flat/increased/more resource modifiers, explicit overrides, known absent/present/unknown rewards, and import/manual equivalence. Provide controlled numerical fixtures for ungeared Life/Mana/attributes with independently established expected values. Resolve all ten original Life and Mana discrepancies where definitions and inputs are equivalent; otherwise document the unprovable reference context and validate corrected rules under explicitly known scenarios.

### B. Resistance, Spirit capacity/reservation and requirements

1. Trace the approximately +10 percentage-point resistance reference gap by examining fixture inputs, captured configuration, pinned game rules, campaign bonuses and penalty semantics. Establish separately the raw, penalty-adjusted, uncapped and capped values. Do not add a global +10 offset or infer a missing quest reward from the expected answer.
2. Implement supported campaign resistance sources from workstream A, verify elemental and Chaos differences, applicable penalties, maximum resistance modifiers, minimum bounds, cap semantics and source breakdowns. Test zero, negative values, cap saturation, overcap, different penalties and explicit reward states. Retain the existing matching Chaos/Cold cases unless a verified correction invalidates their previous comparison.
3. Correct Spirit capacity normalization so a fully specified character can derive capacity from verified explicit bases, campaign rewards, equipment and applicable modifiers, without requiring a caller to supply an already-calculated total. Unknown capacity must remain distinguishable from true zero. Audit local/global Spirit effects, weapon set contributions, and duplicate item data.
4. Complete supported reservation math using exact active gem and support level rows, verified reservation multipliers or efficiency, rounding, enabled groups and active weapon context. Distinguish known used Spirit, known total, available Spirit, over-reservation and unknown costs. Support zero, multiple groups, disabled groups and set changes. Preserve unknown status for unsupported reservation effects and prevent false feasibility.
5. Audit requirement evaluation for self-contribution, cross-item dependencies, illegal slots, item level and attribute constraints, weapon set restrictions, gem/support compatibility and exact requirements. Implement verified requirements and resolve dependency cases deterministically when supported. For an unmet, invalid or unknown requirement, the resulting setup must be ineligible for optimization and authoritative comparison. Clearly mark provisional stats from unresolved equipment; do not present them as legal build totals.

Acceptance tests must include nonzero verified Spirit capacity with and without reservation, gear and campaign contributions, oversubscription, unsupported support cost, multi-set behavior, requirement equality/deficits and dependency cases. Exercise both normal UI inputs and imported data with missing context. At least one controlled persistent-gem setup must have numerically validated capacity, used and remaining Spirit. Investigate every original resistance and Spirit entry using the discrepancy ledger.

### C. Equipment-local properties, Armour, Evasion, Energy Shield and accuracy

Investigate the exact 20- and 458-point Armour deficits from the Phase 3 report. Trace the individual item and passive contributions end to end. For each item compare catalog base property, imported displayed/rolled property, explicit rolls, local quality/affix effects, weapon set membership, global modifiers, and the value entering the character aggregate. Identify which are omitted, duplicated, or misclassified.

- Correct the normalized representation of local versus global modifiers, base versus already-rolled properties, exact flat ranges, increased/reduced versus more/less factors, and percentage/timing units. Use pinned modifier stat IDs and verified item/slot semantics. Support quality and socket effects that affect the immediate scope only when their formula, order and input are established. Unsupported effects must remain precise diagnostics.
- Verify actual nonzero Armour, Evasion and Energy Shield aggregation from equipment and passive sources. Audit local defense rounding, global scaling, hybrid items and imported/manual equivalence. Maintain separate source identity and breakdowns for every property.
- Reverify the physical Armour formula and cap against the target patch, including per-hit size, rounding, zero and mixed-damage behavior. Keep deferred non-physical mitigation interactions out of the supported subset unless already verified in scope.
- Reverify player accuracy progression, Dexterity, local weapon Accuracy, global modifiers, the order of scaling and distance adjustment, and the distinction between player and monster hit formulas. Validate both directions with explicit attacker/defender ratings and distance. Resolve the known limitation that the cited 0.3.1 notes predate the pinned 1.0 Hotfix 9 target, or label the remaining source uncertainty precisely.

Acceptance tests must include nonzero ratings for each of Armour, Evasion and Energy Shield, a hybrid item with local and global modifiers, an already-rolled imported item, both active and inactive weapon sets, physical hits of differing sizes, capped and uncapped mitigation, and explicit outgoing/incoming accuracy/evasion scenarios. Validate meaningful nonzero defensive and equipment values independently; known zero fixtures are insufficient to establish readiness.

### D. Hit-based skill mathematics and offence comparability

Audit the existing `offence` calculation and adapter through real supported attack and spell skills. Phase 3 produced numerical outputs but left all 160 reference entries excluded. Establish a verified subset rather than accepting those outputs as proven.

- Resolve the exact selected active skill, part/stat set and gem level in pinned records. Verify base damage, attack damage effectiveness, base action time, skill-specific speed modifiers, base critical chance, critical multiplier and supported linked modifiers. Prevent missing levels, ambiguous actors, unsupported skill parts, or an ineligible support from becoming a silent default.
- Validate local weapon damage across Physical, Fire, Cold, Lightning and Chaos. Keep each range's minimum/maximum and mean. Check global flat added damage semantics and skill effectiveness order, typed/generic/attack/spell/elemental scaling, local/global separation, independent more/less factors and legitimate duplicate modifiers. Unsupported damage sources must not be assumed absent when material.
- Validate attack and cast rate with correct time units, local weapon speed, active skill multiplier and applicable global action modifiers. Verify whether speed caps or action speed rules affect the proposed supported setup. Ensure weapon swaps do not contaminate a weapon-independent spell's base damage.
- Verify critical chance bases, percentage-point modifiers, relative increases, critical multiplier semantics, caps and expected damage. Establish how attack hit and critical confirmation interact for the pinned patch. If confirmation is unresolved, block authoritative expected damage for affected cases and establish a verified subset whose critical behavior is known.
- Define and expose distinct quantities where necessary: raw noncritical mean damage, post-resistance mean damage, expected damage per landed hit including applicable criticals, expected damage per attempted activation after hit chance, activation rate, and supported single-target hit DPS. Audit the current `averageHit`, `rawAverageHit`, `dps`, and `dpsBeforeHitChance` fields and their UI labels against those definitions; a compatibility alias is acceptable if its meaning is explicit. Do not compare PoB `AverageHit`, `AverageDamage`, or `TotalDPS` based on names alone.
- Correct unknown handling. For attacks with missing player Accuracy or target Evasion, or elemental/chaos hits with missing target resistance, an unadjusted result may be an explicitly labeled subtotal/assumption. It must not be an authoritative DPS number or a valid optimization input. Apply the same treatment to missing critical inputs, unresolved supports and material unsupported effects. A known zero critical chance, hit chance, damage contribution or reservation remains valid where the rules allow it.

Acceptance tests must include real pinned hit-based attack and spell gems at multiple exact levels, five-type weapon damage, typed/global/skill-specific modifiers, attack/cast speed changes, critical chance and multiplier boundary cases, explicit hit chance and enemy resistances, missing inputs and unsupported effects. Prove the stage math using hand-derived expected values, and validate the same outputs using independently sourced fixture evidence when equivalent. Every supported scenario must expose enough breakdown data to reconstruct the numerical result.

## 6. Expand controlled reference coverage

The original report's 16 excluded metrics per fixture are `Str`, `Dex`, `Int`, `SpiritUnreserved`, `Speed`, `CritChance`, `CritMultiplier`, `HitChance`, `AverageHit`, `AverageDamage`, `TotalDPS`, `Accuracy`, `MainHandAccuracy`, `MainHandAverageHit`, `Weapon1PhysicalMin`, and `Weapon1PhysicalMax`. Verify the exact current list.

For every excluded metric inspect its reference definition and original fixture context. Define a typed mapping only when definition, unit, actor, skill/part, weapon hand/set, encounter and data coverage align. Explain when a field cannot be compared. Add regression coverage for the mapping and its eligibility conditions, especially percentage versus factor units, attacks versus spells, per-activation versus per-landed-hit quantities, and two-hand/multi-weapon contexts.

Create a separate controlled validation corpus that complements the preserved historical ten builds. Each fixture must have explicit inputs, independent expected values with source provenance, metric definitions, tolerances, and a repeatable evaluation command. Avoid using the same function or constants under test to compute expected results. At minimum establish the following representative cases (cases may be combined when context remains unambiguous):

| Controlled scenario | Required numerical evidence |
| --- | --- |
| Ungeared classes at low and high level | Strength, Dexterity, Intelligence, Life, Mana, accuracy |
| Explicit permanent reward/penalty variants | Life/Mana where applicable, Spirit, elemental/Chaos resistance before and after caps |
| Geared character | Nonzero Armour, Evasion, Energy Shield and variable-hit physical mitigation |
| Weapon with local flat and scaling effects | Known per-type damage range, local attack time, local critical chance, local/global Accuracy |
| Supported attack with explicit target | Damage range/mean, activation rate, crit chance/multiplier, hit chance and correct hit DPS |
| Supported spell at multiple levels | Gem base damage/level scaling, cast rate, crit chance/multiplier, explicitly contextualized hit DPS |
| Persistent gem setup | Known nonzero Spirit capacity, reservation and remaining Spirit |
| Manual versus imported equivalent setup | Matching eligible core fields and consistent unresolved-field reporting |

Use a mix of independently derived analytical expectations, patch-aligned observations and external captured values. Label each kind separately. The controlled corpus must have meaningful nonzero values in offence and defense; multiple cap/zero matches alone cannot establish accuracy.

New external reference captures are permitted only as explicitly isolated development validation using an already staged, hash-verified pinned reference environment, the existing capture workflow or a separately documented candidate workflow. Never overwrite original captured inputs or provision or integrate an external runtime for the application. Preserve candidate provenance, hashes, XML, context and exact command if using additional captures. If a reference runtime is unavailable, continue with reproducible source-backed independent analytical/observational cases, document the external evidence gap, and do not claim external verification. A lack of adequate independent expected evidence for a critical supported metric remains a Phase 4 readiness blocker.

Report original and additional corpus results separately. For the original 260 entries preserve the previous counts and traceable transitions, and for new cases report comparisons by metric/category and evidence source. The objective is zero unresolved material discrepancies in the **defined supported, equivalent validation cases** and meaningful quantitative evidence across the critical optimizer inputs, never an arbitrary overall match percentage.

## 7. Production integration and Phase 4 readiness contract

Keep the existing ordered engine and shared evaluator. Extend the result model and provider metadata only as needed to represent validated metric semantics, required inputs, breakdowns and limitations.

Implement a centralized, typed way for consumers to determine whether a requested metric is trustworthy and comparable for the current setup. Reuse existing metric validity, diagnostics and comparison gate infrastructure where feasible. Required behavior:

- Distinguish verified/supported computed values, conditional or provisional estimates, missing inputs, unsupported effects and illegal/unresolved setups. Attach precise reasons and source/metric identity. Where an unknown modifier's affected metrics cannot be localized reliably, apply conservative gating rather than claiming unrelated totals are safe.
- A metric used for numeric deltas or recommendations must be available and supported under the same relevant encounter, active set, skill/part and calculation semantics on both sides. Critically, the underlying build must satisfy supported legality and reservation constraints or be marked unresolved and excluded by the applicable constraint gate.
- Keep supported resource/defence metrics available for valid cases even when an unrelated unsupported mechanic prevents offence evaluation, where independence is established. Avoid unnecessary blanket suppression while maintaining correctness.
- Check all existing consumers: Character, Calculations, Comparison, Combat, Build Lab, Build Doctor, proposal previews, equipment previews, Rare Editor, Item Vault and upgrade/constraint helpers. Display corrected results and source breakdowns consistently. Label partial assumptions, and remove false authoritative DPS or feasibility outputs from incomplete setups. Use existing interface styling and controls.
- Preserve editing, previews, storage and interchange. Verify explicit campaign/encounter input changes, equipment selection, passive changes, exact gem level changes and weapon set switches recalculate through the same engine. Imported `PlayerStats` must have no effect on independent results.

Document the Phase 4 input contract with a small matrix of validated objective metrics (e.g. supported hit DPS, maximum Life, capped resistances, Armour against a specified hit, Energy Shield, remaining Spirit), required build/encounter inputs, known legality constraints, exact semantics and exclusion conditions. A future optimizer must consume the canonical result and gate. Do not implement new optimization algorithms, search UI, crafting recommendations or deferred mechanics as part of this task.

## 8. Verification

Add targeted tests at each changed layer, including pure formula tests, raw-to-normalized adapter tests, cross-stage integration tests, comparator integrity tests and invalid/missing-input regression tests. Test source identity, stable results under repeated calculation, no input mutation, finite output, and correct handling of unknown versus zero. Include changes from each of the original mismatch families. Before finishing, inspect the final diff and the actual test assertions for accidental hardcoding or masking of unsupported inputs.

Run app commands from `Path of Exile App/`. Use installed dependencies and the project's existing scripts (`pnpm` or `npm` as available):

```powershell
pnpm run typecheck
pnpm test
pnpm run test:calculations
pnpm run poe2:compare-reference
pnpm run calculations:release
node scripts/poe2-manifest.mjs --strict
node scripts/poe2-crafting-audit.mjs
```

Run the colocated renderer tests directly because the app suite omits them. At minimum cover changed calculation adapters, character, evaluation, item normalization/interchange, requirements, reservation, skills, intelligence constraints and any new tests. Run the controlled corpus verification command and confirm it is documented and reproducible. If using the optional development-only analytical defence comparison, verify its pinned source integrity and maintain the production independence boundary.

From `Path of Exile App/renderer/` run `pnpm typecheck` and `pnpm build` (or equivalent installed local TypeScript and Vite binaries if the known symlink restriction recurs). Then run the following from the app directory:

```powershell
pnpm run poe2:check-independence
node scripts/test-poe2-workspace-qa.mjs
node scripts/test-poe2-build-flow.mjs
node scripts/test-poe2-item-vault.mjs
node scripts/test-poe2-item-cards.mjs
node scripts/test-poe2-pob-workflow.mjs
node scripts/test-poe2-transfer.mjs
node scripts/test-poe2-phase2-roundtrip.mjs
```

Add or extend focused browser QA to verify newly exposed campaign state, corrected numeric values, missing encounter inputs, supported/unsupported comparison gating, reservation over-cap and requirements. Use the existing isolated Edge setup, `PLAYWRIGHT_MODULE` as needed, ephemeral ports, and desktop/narrow viewports. Preserve active browser sessions and personal saves. Run affected PoE1 workflows if shared storage, UI or routing changes. Verify independence including removed endpoint HTTP 404s, local/offline operation and absence of external calculation runtime from production paths.

The Phase 3 handoff recorded 207 passing app tests, 73 calculation tests, 60 focused PoE2 tests, a 190/190 PoE1 release comparison, strict manifest/crafting audit and eight passing isolated Edge checks. Report fresh results separately. Investigate and resolve failures. If environmental restrictions prevent a check, try available equivalent local executables and record the exact remaining blocker, command and implications.

## 9. Completion criteria and final deliverables

Before moving toward Phase 4, all of the following must be true for the defined supported subset:

1. Source-backed class/level/attribute, Life/Mana, resistance, equipment, Spirit, offence and defence mathematics have been corrected and independently demonstrated on explicit controlled inputs. There are no unexplained material mismatches in the supported equivalent controlled cases.
2. All 51 historical mismatches and 10 unavailable Spirit comparisons have been individually investigated, with an auditable outcome. Any historical context mismatch that cannot be resolved is documented, and a verified controlled case replaces its missing evidence without erasing it.
3. At least one complete, supported physical/elemental hit attack and one supported spell have numerically demonstrated damage, speed, critical behavior and contextualized hit DPS, with appropriate accuracy for attacks. All five damage types are validated as applicable. Nonzero Armour, Evasion, Energy Shield and Spirit/reservation scenarios have meaningful evidence. Unverified critical mechanics cannot silently affect a supposedly complete result.
4. The external comparison tooling preserves all historical reports and captures and generates the new report reproducibly. Newly comparable metrics are justified individually. Where external evidence is unavailable, the controlled source-backed evidence and its independence are documented, and remaining validation limits are explicit.
5. All relevant calculation consumers share the corrected engine and consistent validity/legality gates. Phase 4 has a defined set of supported objective metrics and constraints it can safely consume. Unsupported or provisional numbers cannot enter authoritative recommendation comparisons.
6. App/renderer typechecks, relevant focused and full regressions, data audit, PoE1 comparison, production build, independence guard and browser verification pass, or specific environmental blockers are reported. Review final Git status and diff for scope, historical evidence preservation and accidental user data or generated changes.

Update `docs/HANDOFF.md`, the existing Phase 3 guide and calculation validation documentation with Phase 3.1 source decisions and actual evidence. Add the final current report, controlled corpus/runner, discrepancy ledger and Phase 4 readiness contract in appropriate existing engine/validation documentation and paths. Preserve prior historical records.

Final response must include:

- Phase 3.1 status and whether the defined subset is ready for Phase 4, with specific criteria met or outstanding.
- A before/after table of original corpus classifications, separate controlled-corpus results by domain and evidence type, and the resolution of the original mismatch families and excluded metrics.
- Corrected formulas, input/normalization defects and campaign-state changes, with source provenance and key files.
- Which metrics and constraints Phase 4 can safely consume, their explicit context requirements and unsupported mechanics.
- Exact verification results with actual test counts, typecheck/build results, independence and browser evidence, and any blocked checks.
- Remaining numerical or interoperability limitations and their concrete effect. If a critical readiness requirement is unmet, report Phase 3.1 as partial and state the blocker precisely.

Keep working through investigation, implementation, regression fixes and integration until these criteria are met or no authorized path can resolve a specific blocker. Do not stop at a plan or hand back routine remaining implementation steps to the user.
