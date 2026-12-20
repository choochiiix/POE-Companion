# POE Companion — Finish Phase 3.2 using PoB2 as a numerical reference

## Your task

You are a **solo implementation agent**. Finish Phase 3.2 by directly investigating the existing pinned Path of Building Community PoE2 (PoB2) reference implementation, determining how its relevant mathematical results are obtained, and independently implementing and correcting the equivalent mathematical behavior in POE Companion's TypeScript engine.

Do not spawn subagents. This is an explicit user instruction overriding the repository's delegation guidance for this task. Follow all other applicable repository instructions.

The current project already has an independent calculation engine, a rules registry, calculation adapters, reference comparison tools, analytical tests, and optimizer eligibility gates. It does not need another phase of infrastructure design. It needs correct numerical results, usable supported real builds, and a verified path into constrained Phase 4 optimization.

**Use PoB2 directly as the development reference. Read its source, inspect its inputs and intermediate values, run isolated reference calculations, explain their mathematical meaning, correct our production implementation, and execute the comparison again.** Repeat this process one mechanic at a time. Do not stop with a list of mismatches, another validation framework, or an explanation of why evidence is missing while the existing reference can be investigated.

This prompt governs the implementation approach and takes precedence over the previous Phase 3.2 prompt's verification procedure where they differ. Retain the six completion gates, but treat a pinned PoB2 numerical comparison under equivalent, understood inputs as satisfactory external reference evidence for the bounded supported subset. Separate game-client confirmation is useful when resolving a genuine conflict, but is not a prerequisite for every tested metric. Reference agreement establishes the stated reference compatibility, not full game parity.

## 1. Read the current work and preserve it

Work in `Path of Exile App/` for application commands. Inspect `git status --short`, current HEAD, uncommitted diffs and local toolchain before making changes. Phase 3.2 may currently be uncommitted; preserve and build upon that work. Read the repository `AGENTS.md` and applicable subtree instructions, `README.md`, `START-HERE.md`, `docs/HANDOFF.md`, and the following app-relative files:

- `calculation-engine/poe2/model.ts`, `engine.ts`, `rules.ts`, `progression.ts`, `campaign.ts`, `modifiers.ts`, `equipment.ts`, `eligibility.ts`, `PHASE3.md`.
- `calculation-engine/poe2/validation/PHASE4-READINESS.md`, `README.md`, `phase31-discrepancy-ledger.json`, `phase32-controlled-corpus.json`, and the historical reference and TypeScript reports.
- `renderer/src/features/poe2/calculations-adapter.ts`, `evaluation.ts`, `character-model.ts`, `platform.ts`, `weaponSets.ts`, `skills-model.ts`, `tree-model.ts`, item/interchange helpers, and existing legality and comparison consumers.
- `scripts/pob2-fixture-inputs.mjs`, `scripts/pob2-reference.lua`, `scripts/probe-poe2.py`, `scripts/pob2-capture-reference.mjs`, `scripts/compare-poe2-captured.mjs`, `scripts/verify-poe2-phase32.mjs` and related tests.

The recorded starting comparison is 39 matches, 51 mismatches, 10 unavailable and 160 not comparable across ten old fixtures. All six Phase 4 readiness gates are currently open, and all ten required real-input fixture rows are missing. The new campaign/metric dependency fixes and eligibility API must be retained. The current eligibility implementation rejects all objectives while its registered real evidence and legality information remain open. You must make this useful by implementing, validating and registering the supported domain, not by bypassing the gates.

Verify the actual starting counts and protected file hashes. The Phase 3.2 handoff records a staged, hash-verified PoB2 archive and Python environment which successfully recaptured the old corpus. Confirm they still exist. Use that environment to capture **new controlled builds and new intermediate reference information**, rather than recapturing the same ten fixtures again as the primary deliverable.

## 2. Independent production architecture

PoB2 is authorized for explicit, isolated development investigation, mathematical reference research, reference fixture capture and local file interoperability. It must remain outside the application's production calculation path.

- Inspect the pinned source and derive the mathematical equations, constants, dependencies, branches, data meanings, and application order used for the supported mechanics. Write readable original TypeScript implementing the relevant mathematical behavior in the Companion's existing model. Do not copy or transplant upstream Lua implementation blocks, embed upstream modules, translate the Lua runtime, or call upstream calculations as a production shortcut.
- Record exact upstream file, function/rule and source revision for each reference finding, and link the independently implemented rule and regression. Preserve the relevant licenses and existing attribution.
- Production must run through `calculatePoe2`, `evaluatePoe2`, `adaptPoe2Build` and `evaluateBuild`. No PoB provider, native runtime, Lua/Python worker, sidecar, API, fallback, automatic runtime provisioning, external network calculation or runtime reference selection. Do not use captured values, imported `PlayerStats`, expected fixture answers or reference-only defaults as the Companion's production inputs.
- Explicit PoB2 development capture tooling may execute the staged pinned reference. Standard app startup, renderer build and regression suite must remain offline and independent of that execution. Standard regression tests consume reviewed captured evidence offline. Keep new reference scripts and captures in validation/development locations, out of production import graphs and desktop resources as applicable.
- Keep game patch `poe2-1.0.0-hotfix9`, RePoE `1.0.0.2.8` commit `5fd57bd592f1d08a9768e3283aa14ba7fbc71511`, GGG tree `1.0.0` commit `73854d1d3484e99dac5a4f82f3b6e0ab9ee45c18`, and PoB2 `v0.26.0` commit `3d6df1a6600976d50131baa5698e606f31e51db5`. The pinned upstream archive SHA-256 is `7c4a867ffb747ef972efe83c98f7daa610c6eda8b85836d92d1b54623a02e1d8`. Confirm these against current manifests. Investigate genuine version or source-data differences explicitly.
- Preserve user saves, optional campaign fields, storage keys/JSON compatibility, raw imported fields, item identities, PoE1 behavior, pinned data and source licenses, `build:change`, storage fallback and origin `127.0.0.1:4317`. Do not reset or migrate saves. Keep the existing renderer design and update only necessary calculation controls, validity labels and consumers.
- Rebuild tracked `renderer/dist/` after changing renderer inputs. Do not commit, push, tag, publish or build release installers unless authorized separately.

## 3. Set up a useful reference investigation once

### A. Inspect the actual upstream computation

Locate the verified staged `node_modules/pob2.zip` and existing extracted/staged source, if present. Inspect the archive listing and relevant pinned source files without modifying upstream evidence. The existing `probe-poe2.py` runner and `pob2-reference.lua` capture currently load XML builds and export selected output fields. Read how they initialize the database, select the build, active item set, main socket group, and encounter/configuration, then obtain `build.calcsTab.mainOutput` or the actual equivalent output used by the pinned version. Verify actual source locations and function names rather than assuming a particular PoB code structure.

Use source search to follow each relevant output metric upstream to where it is assigned, including the base-stat data, modifier database, local item processing, condition/configuration application and final calculation. Determine what upstream fields represent and in what units. For example, `AverageHit`, `AverageDamage`, `TotalDPS`, and `Speed` may describe different stages, and reference critical multipliers may use percentage-point values rather than factors. Read the relevant definitions before mapping them.

If the existing reference captures lack necessary intermediate values, create a **separate explicit development-only diagnostic capture** using the existing safe bootstrap and verified archive. Extend or parameterize the runner in a way that preserves the historical runner/script bytes and hashes. A separate trace script can read the upstream intermediate tables, selected modifier records, output fields and actual resolved settings, or instrument an isolated temporary copy of upstream calculation source to log selected values without changing mathematical behavior. Do not modify the original archive, current recorded reference or old capture script.

Validate the diagnostic capture by confirming unchanged baseline totals for the same reference input when tracing is enabled. If a trace requires an internal field that is unavailable, inspect its assignment and construct an additional controlled before/after fixture to isolate that intermediate effect. Keep trace outputs limited to required numerical evidence and context.

Use the existing staged reference environment for the new capture. If it is missing, diagnose the actual environment and try available existing local reference paths or an explicitly isolated development setup permitted by the project. Do not install or provision a runtime in normal application paths. If required setup is genuinely blocked, report the exact missing dependency and proceed with source inspection and independent controlled calculations for the unaffected mechanics. Do not stop merely because the original corpus does not already contain a suitable fixture.

### B. Author explicit matching builds

Create a new small reference fixture set separate from the historical corpus. Each record must have one canonical Companion build and its equivalent PoB2 XML/configuration with explicit level, class, campaign rewards, passive allocations and budget, gear and raw/rolled property semantics, active weapon set and hand, real skill ID/level/part, linked support IDs and levels, reservation groups, and enemy/incoming hit inputs as relevant. Use the pinned game records and actual skill/item IDs.

Verify the upstream **resolved** context from its loaded build, including actual class/level, item set, weapon hand, socket group/gem/part, gear stats, passive choices, configuration inputs and automatic defaults. Confirm that the Companion adapter sees the equivalent canonical state. Avoid importing the reference's total stats as base overrides to manufacture equivalence. Set required primitive inputs explicitly. If the reference automatically assumes a reward, intrinsic or configuration state, record and reproduce only the legitimate known build input, or select a reference configuration in which that assumption is controlled.

Start with very small fixtures, then add one input at a time. Do not use the same complex full build to diagnose every mechanic. A minimal unequipped character, a single weapon with one local roll, an isolated spell, and a known explicit defensive hit are much easier to trace. Add legal integrated real builds after the component equations agree.

Capture the newly authored expected values *before* changing the relevant Companion formula. Preserve expected data, reference archive/source version, exact capture/runner hashes, fixture XML/build hashes, context, metric definitions and capture command in a separate reviewed current corpus. Never generate expected values by calling the engine under test. Keep the reference output candidate separate from historical evidence. Save the audited captured numeric data in the project validation directory once its inputs and semantics are reviewed; routine regressions must read it without running PoB2.

### C. Work one metric at a time

For every disagreement use this exact loop:

1. Reproduce the mismatch on controlled equivalent inputs.
2. Trace the reference metric to its actual source and intermediate values.
3. Trace our metric through normalized source inputs and each calculation stage.
4. Identify the first different input or intermediate mathematical value. Diagnose whether it comes from data mapping, context/defaults, formula, order, scope, units, rounding or an unsupported effect.
5. Independently implement the correct general behavior in the existing TypeScript code and adapters. Update the versioned rules registry with the discovered rule, meaning, units and source provenance.
6. Add a numerical regression using the already established expected value, and run the same build through our normal evaluator again. Verify neighboring variants and previous matches.
7. Keep working until the supported equivalent case matches the pinned reference within the documented tolerance. If a genuine discrepancy in patch or reference semantics remains, explain it with evidence and independently validate the applicable game rule or exclude the incompatible case from the supported domain. Do not fix a historical mismatch by guessing a number or adding a fixture-specific branch.

Use compact side-by-side tables of intermediate values in the implementation notes. Example for Life: class/source baseline → level contribution → Strength total and its Life contribution → reward and equipment flat contributions → increased/reduced → more/less → final rounding. The first differing column tells you where to edit. Apply the same process to weapon range, local attack speed, accuracy, mitigation, critical chance and DPS.

Do not spend the whole task adding report schemas, reorganizing modules, or building new safeguards when an incorrect equation or missing source field can be corrected directly. Each completed mechanic must include a functional production code or data-normalization fix when a defect is found, and numerical demonstration against the independent reference.

## 4. Implementation order and six completion gates

### Gate 1. Character progression, Life, Mana and resistances

Start here. These are the simplest current mismatches and must establish confidence in the reference-driven workflow.

**Reference investigation:** create a bare Ranger at levels 1, 2, 80 and 100 with fully declared reward state, and a second released class with different attributes. Extract actual Strength, Dexterity, Intelligence, level-derived Life/Mana/Accuracy, base and final resources, applicable intrinsic sources, and resistance totals. Inspect upstream class data and level/attribute contributions. Compare the historical level 1 Ranger Life 65 versus our 42 and level 80 Life 1,061 versus 990; Mana is 50/382 versus 48/364. Determine exactly which base/source/settings and scaling differ. Do the same for the historical elemental resistance gaps. These values are diagnostic examples, not constants to embed.

**Implement:** correct raw class record semantics and adapter mapping, progression coefficients and level origin, effective attributes, base/flat/increased/more order, campaign reward values/choices and effect application, resistance penalties/caps, and known/unknown state propagation as the evidence warrants. Compare strength-only, intelligence-only, level-only and reward-only changes. Determine which reference differences are legitimate configuration choices and ensure equivalent inputs are represented explicitly. Preserve the Phase 3.2 fix that derived Life/Mana inherit the uncertainty of their attribute sources.

**Pass:** real pinned class inputs at low and high levels, changes in attributes, reward-state variants, all four resistances, meaningful cap/overcap and negative cases, and a legal gear/passive modifier variation match independently established expected values. Fix all equivalent supported historical discrepancies. Historical contexts that cannot be recovered require an explanation and an explicitly controlled passing replacement case, not a global offset. Verify actual source contributions through `evaluateBuild`.

### Gate 2. Equipment and modifier mathematics

**Reference investigation:** select real pinned weapons and defensive/hybrid item bases with known exact rolls. Capture base item properties, final displayed item-local properties, weapon hand, all five damage ranges, attack time/rate, local critical chance, local Accuracy, and character Armour/Evasion/Energy Shield. Add one local affix at a time, then one global affix, then combined effects. Capture controlled physical, fire, cold, lightning and chaos additions from real source records. Compare an equivalent already-rolled imported property representation and selected weapon-set variants. Investigate the 20 and 458 historical Armour deficits by tracing individual item and passive contributions rather than adjusting final Armour.

**Implement:** correct actual item catalog/roll normalization, local/global scope, flat range min/max, local quality/socket effects needed for the chosen supported cases where verified, `BASE`/`INC`/`MORE` combination, attack-time units, local versus character properties, duplicate representation handling and active-set selection. Process already-rolled values once. Weapon profiles must carry exact ranges and speed/crit inputs into the same production offence path. If an existing source representation lacks a required field, fix its owning normalization/generator instead of inventing the value.

**Pass:** actual pinned item fixtures demonstrate exact five-type damage properties, meaningful local and global changes, nonzero defensive ratings, attack speed/critical/Accuracy properties, and manual/import equivalence with controlled context. Inactive gear cannot leak into results. Unsupported local interactions are explicitly excluded without inflating any total.

### Gate 3. Real attack and spell offence

**This gate is mandatory.** Do not repeat the Phase 3.1/3.2 pattern of validating invented `controlled-fire-spell` inputs while leaving every real attack and spell unsupported.

**Reference investigation:** select one simple actual attack and one simple actual spell present in the pinned game and reference data, with known gem IDs/parts and multiple levels. Inspect their level tables and source definitions. Prefer a genuinely single-hit skill with limited interactions. Investigate why existing Rolling Slam or Fireball do not normalize, repair their relevant missing metadata if suitable, or choose better supported genuine alternatives with documented reasons. Include a real compatible support whose effect is direct and source-backed. Capture per-type base/final damage, damage effectiveness, actual weapon properties, critical chance/multiplier, final activation rate, Accuracy, target Evasion/distance, hit chance, target resistances and relevant average hit/DPS outputs. For attacks use an explicit enemy scenario with hit chance below 100%. Include meaningful critical and resistance effects, and change exact gem level or a supported modifier to observe the numerical delta.

Inspect upstream attack critical-confirmation behavior and whether reference fields denote per-landed-hit, per-attempt, expected critical-weighted damage, or sustained DPS. Establish actual definitions before declaring values equivalent. Trace multipliers and projectile/part/skill delivery mechanics. Exclude deferred multi-hit, conversion, ailment, trigger or conditional mechanics by choosing an appropriately simple supported setup, not by silently omitting them from the selected skill's calculation.

**Implement:** correct exact gem/stat-set/level lookup, attack weapon effectiveness and flat global added damage, spell base ranges, local/global/typed/support modifier order, base time and speed, critical chance/multiplier semantics and applicable hit/critical probability, target resistances and final per-activation/landed-hit/DPS quantities. Add missing exact source metadata and conservative supported-skill normalization where necessary. The normal application adapter must resolve the actual skill and support from pinned records; do not hardcode a skill ID or synthetic damage in the production calculator. Appropriate data corrections must come from the owning generator and pinned source.

**Pass:** at least one real pinned attack and one real pinned spell agree with the independent reference on relevant minimum/maximum/mean damage, final rate, critical chance and multiplier, expected hit and single-target hit DPS, and attack hit chance. Capture multiple exact levels and at least one meaningful legal candidate change with the same relevant encounter. Demonstrate the results through `evaluateBuild`, using actual pinned records and gear rather than hand-populated synthetic engine inputs. If reference field semantics differ, derive the comparable quantity from inspected numerical outputs and document the mapping. Register the supported skill/part and modifier coverage precisely.

### Gate 4. Defensive calculations and accuracy

**Reference investigation:** use the actual geared character from Gate 2, capture final nonzero Armour, Evasion and Energy Shield with known passive/global effects, and compare physical hits of at least two substantially different sizes. Inspect upstream Armour reduction, cap and rounding, resistance mitigation, player/enemy accuracy/evasion, and relevant distance treatment. Extract directional hit probabilities with known ratings. Use isolated formula probes if full-build output does not expose the necessary value, while verifying the same inputs and rule are used in real-build calculations.

**Implement:** correct physical landed-hit formula/cap and rating order, effective resistance multipliers, base/player Evasion and Accuracy progression, local weapon Accuracy interaction, scaling, distance/directional hit chance, and max Energy Shield behavior where supported. Keep recovery, recharge, conversion, guard and routing outside the initial supported domain. Treat upstream/source patch discrepancies explicitly.

**Pass:** actual real gear produces verified nonzero final ratings, physical hit mitigation matches the reference at varying sizes including boundaries, and player/enemy hit chance agrees under explicit inputs. Verify elemental/chaos mitigation in controlled known resistance scenarios. Do not count merely setting a numeric Armour pool directly as proof of equipment integration.

### Gate 5. Legal builds and Spirit feasibility

**Reference investigation:** establish legal versions of the real attack and spell scenarios. Inspect actual requirements, class, active set, main/offhand compatibility, gem/support eligibility, passive allocations/budget and skill settings. Build a separate real persistent-gem case with known explicit Spirit inputs and actual selected level/supports. Capture maximum Spirit, reservation use and remaining Spirit. Include a genuine over-reservation or requirement violation with its explicit input. Reference values are numerical evidence; validate legality using the Companion's own pinned tree/item/skill rules and established constraints, since a reference planner may permit intentionally illegal builds.

**Implement:** derive Spirit from known base/rewards and legal applicable equipment, normalized persistent groups, exact gem/support costs and verified modifiers. Fix unsupported or missing reservation mapping for the chosen real persistent gem. Use existing pinned item/skill requirements and tree graph models to produce real applicable legality results for slot/class/attribute/level, active weapon set, selected gem/part/support compatibility, passive connectivity, known point budgets and reservation. Known legal, illegal and unknown states must be distinguished and passed to the centralized eligibility API. Resolve real fixture legality instead of injecting `verified` strings by hand in production callers. Keep genuinely unresolved dependency or source cases blocked.

**Pass:** both integrated attack and spell scenarios pass applicable real build requirements and passive budget checks; actual nonzero Spirit capacity, cost and remaining Spirit match the reference for a supported persistent setup. Negative tests correctly reject unmet or unresolved requirements, disconnected/overbudget or unmapped tree allocations, incompatible supports, illegal slots, inactive groups and over-reservation. Demonstrate the real legality result through normal renderer/engine entry points.

### Gate 6. Optimizer-safe calculation validity

Retain and verify the Phase 3.2 campaign dependency regression. Complete the positive eligibility path after the other mechanics pass. At present `eligibility.ts` registers every metric as `open`; callers lack real legality/evidence inputs. This must be replaced for the proven bounded subset by actual evidence registration and actual derived legality, not an unconditional flag flip.

- Audit transitive dependencies, including attribute-derived Life/Mana and requirements, Dexterity→Accuracy→hit chance→DPS, equipment legality→local/global properties, resistance/Armour→incoming mitigation, Spirit→reservation feasibility. Any material unknown or unsupported effect must invalidate its dependent authoritative metrics. Prefer existing typed information over unsafe free-text assumptions.
- Register verified objective scopes with concrete fixture IDs/reference evidence, supported skills/parts, modifier/actor restrictions, required encounter data and applicable legality. Ensure registrations constrain the actual build's supported domain, rather than making every skill eligible just because one attack fixture passed. Make the existing `evaluatePoe2Phase4Eligibility` check usable by the future optimizer and by current consumer integrations; preserve conservative blocking outside the demonstrated subset.
- Derive and supply actual equipment, passive, skill and reservation legality states to the gate, and compare actual relevant contexts and metric semantics. Allow deliberate supported candidate changes such as item, passive or gem level while retaining equivalent encounter and objective. Unknown or failed legality, missing critical/accuracy/target resistance, unsupported mechanics, and incompatible skill/part/context must reject authoritative comparisons. A known zero is a valid numerical result when the verified rules permit it.
- Exercise positive cases and negative variants through real `evaluateBuild` and comparison/constraint consumers. The new gate must produce eligible outcomes for demonstrated legal builds and reject all tested invalid configurations. It is insufficient to prove that every build is blocked. Review existing Character, Calculations, Combat, Comparison, Build Lab, Build Doctor, proposal/equipment previews and upgrade safeguards for regressions or bypasses; keep useful correctly labeled provisional breakdowns where necessary.

**Pass:** both legal real offence fixtures and applicable character/defence/Spirit metric cases have a positive, evidence-backed optimizer eligibility outcome. Invalid or unknown variations fail with specific reasons, and supported legal candidate modifications have authoritative, numerically verified deltas. The supported objective/constraint contract is documented in `PHASE4-READINESS.md`. All deferred mechanics remain gated when material.

## 5. Historical comparisons and new captured regression corpus

Preserve all existing tagged reports, baselines, original fixture/XML hashes, capture instrumentation and original captured results. Use the current safe comparator output handling and extend it if necessary to protect existing Phase 3.2 files. Write a separately identified current result, such as `whole-build-typescript-report-phase3.2-reference-driven.json`. Do not overwrite the old Phase 3.2 baseline or report. Keep a traceable previous→new status and discrepancy explanation for each historical metric.

Original 260 entries are useful diagnosis evidence. Investigate the 51 mismatches and 10 unavailable Spirit entries, and map the 160 excluded entries where the actual metric definition and fixture context align. Comparable supported mismatches are implementation defects until explained. An irrecoverable old configuration or out-of-scope metric is not a reason to hold the entire narrow supported domain hostage, provided the equivalent mechanic passes an explicit new controlled case and the old result remains visible.

The new reference-driven corpus is the decisive Phase 4 evidence. Extend the existing `phase32-controlled-corpus.json` and `verify-poe2-phase32.mjs` or a compatible dedicated real-input runner rather than creating a parallel unconnected checklist. Populate all ten required real fixture rows and their actual required metric/legality assertions. The original runner calls `calculatePoe2` directly for synthetic cases; new real-build cases must call `evaluateBuild` and the exact source adapters with pinned data, and assert both numeric agreement and actual eligibility. Validate fixture evidence type, source IDs, input hashes, required metric fields and eligibility rather than treating the presence of a fixture ID as sufficient to pass. Report failed assertions accurately. The runner must return nonzero on missing required actual evidence, numeric mismatch or incorrect validity outcome.

Use the existing tolerance for historical whole-build comparisons (greater of 0.05 absolute or 1% relative). For new cases use exact values for integral stats/ranges where appropriate and documented justified absolute/relative tolerance for floating quantities. Do not increase tolerances to mask defects. Include expected/actual/delta, units, source revision and context in reports. Record actual reference captures separately from hand-derived checks. There must be no unresolved comparable defect for the selected supported cases.

## 6. Finish the existing Phase 3.2 check, do not start another refinement phase

Work through the six gates. Keep intermediate progress updates brief and numerical, for example “Ranger level-1 Life reference X; Companion previously Y; traced difference to Z; corrected adapter now produces X.” Do not declare a gate completed until its real-input implementation, expected values and legality/eligibility (as applicable) pass. If an initial chosen skill has genuine unsupported delivery, choose another suitable pinned simple skill early and prove it, then return to the original fixture if it falls within declared supported coverage.

Use project commands, or local installed equivalents if package wrappers are missing, from the app directory:

```powershell
pnpm run typecheck
pnpm test
pnpm run test:calculations
pnpm run poe2:verify-phase31
pnpm run poe2:verify-phase32
pnpm run poe2:compare-reference -- --output whole-build-typescript-report-phase3.2-reference-driven.json
pnpm run calculations:release
node scripts/poe2-manifest.mjs --strict
node scripts/poe2-crafting-audit.mjs
```

Run all affected colocated renderer tests directly, including evaluation/eligibility, adapters, tree, item/interchange, character, skills, reservation and constraints. Add focused regressions to each corrected rule, including variations, immutable/deterministic results, finite calculations and known zero/missing distinction. Run new captured and real-input corpus verification from local files. The full suite must use captured evidence and must not require execution of PoB2.

From `renderer/`, run typecheck and production build. From the app directory, execute the independence check, existing isolated PoE2 workspace, build flow, Item Vault, item cards, PoB workflow, transfer and semantic round-trip browser QA. Address the previous loopback/Edge Crashpad failure with existing supported isolated tooling where possible; avoid repeatedly launching the same failing configuration. Report actual remaining environmental restrictions without claiming passed browser coverage. Preserve current user saves and browser profiles.

## 7. Required completion evidence

Update the current handoff, validation guide, rules registry, discrepancy record and `PHASE4-READINESS.md` with precise findings. The final readiness contract must name the actual supported skill IDs/parts, objective metrics, permitted modifier semantics, required encounter context and legality/exclusion conditions. Keep it narrow and useful enough for Phase 4 to search passive changes, equipment alternatives, and supported skill/support configurations safely. Do not implement search or ranking itself in this task.

Final report must contain a six-row readiness table with the evidence for each gate; before/after numbers for original reference metrics; separately recorded new real-build reference comparison counts and actual attack/spell outputs; important reference source findings and corresponding TypeScript corrections; examples of real eligible and rejected builds; fresh test/build/independence/QA results and any remaining blockers.

**Completion means all six gates pass for a defined, real, useful supported subset, including positive optimizer eligibility and real PoB2-compatible numerical results.** It does not mean every skill, every complex mechanic or every ambiguous historical fixture must match. Do not close the task after another round of synthetic tests or an eligibility framework that blocks all builds. Use the existing reference directly, make the mathematical corrections, and finish the actual supported subset. If a genuine obstacle prevents a particular gate from passing, resolve every unaffected gate first, report the exact unresolved calculation/evidence gap, and do not label the phase complete.
