# POE Companion — Phase 3.2: Complete the Six Phase 4 Readiness Gates

## Execution mandate

Implement Phase 3.2 as **one solo agent**. Perform the research, controlled reference preparation, code changes, integration, verification, and final review personally. Do not spawn or delegate to subagents. This explicit instruction supersedes repository delegation guidance for this task. Follow all other applicable repository instructions.

The objective is to establish a **numerically reliable, mechanically valid subset of PoE2 builds that the future Phase 4 optimizer can evaluate safely**. Complete the six readiness gates in this prompt. Phase 4 does not require complete game-mechanic coverage, but it does require actual numerical correctness within its supported subset. Do not implement the optimizer, its search algorithms, recommendation UI, or later roadmap features during Phase 3.2.

The previous two phases established the mathematical architecture and validation infrastructure. Phase 3.2 is a focused correction and proof task. Prioritize obtaining independent expected values, correcting the first incorrect intermediate value, and proving the corrected behavior through the normal application pipeline. Additional documentation, synthetic tests, or new diagnostic categories alone do not complete a gate.

Continue implementing, testing and correcting defects until all six gates pass. If a source or toolchain is unavailable, investigate alternatives, continue unaffected gates, and identify the precise remaining obstacle. Do not repeatedly run the same blocked check or replace missing evidence with assumed expected values. Do not claim Phase 4 readiness while a required gate remains open.

## 1. Establish the current baseline

The Phase 3.1 implementation was recorded at commit `b057a81` (`feat(poe2): add phase 3.1 validation gates`). Inspect the actual current HEAD, `git status --short`, existing diffs, dependencies, and test availability before editing. Preserve user work. Run application commands from `Path of Exile App/`.

Read `AGENTS.md`, applicable subtree instructions, `README.md`, `START-HERE.md`, `docs/HANDOFF.md`, `docs/POE2-SOURCES.md`, `docs/POE2-QA.md`, `docs/BUILD-INTELLIGENCE.md`, and these app-relative files:

- `calculation-engine/poe2/PHASE3.md`, `model.ts`, `rules.ts`, `campaign.ts`, `progression.ts`, `equipment.ts`, `modifiers.ts`, `engine.ts`, `provider.ts`, and `index.ts`.
- `calculation-engine/poe2/validation/PHASE4-READINESS.md`, `README.md`, `phase31-controlled-corpus.json`, `phase31-discrepancy-ledger.json`, `report-output.ts`, and the historical TypeScript and external reference reports.
- `renderer/src/features/poe2/calculations-adapter.ts`, `evaluation.ts`, `character-model.ts`, `platform.ts`, `weaponSets.ts`, `skills-model.ts`, `tree-model.ts`, `items-model.ts`, the item/interchange helpers, and the intelligence requirements, reservation, constraint and comparison consumers.
- `scripts/compare-poe2-captured.mjs`, `scripts/pob2-fixture-inputs.mjs`, `scripts/verify-poe2-phase31-corpus.mjs`, `scripts/pob2-capture-reference.mjs`, the preserved capture instrumentation, and the relevant existing engine, adapter and QA tests.

Verify the Phase 3.1 recorded numerical baseline before modifying formulas:

| Historical comparison classification | Phase 2 | Phase 3 | Phase 3.1 |
| --- | ---: | ---: | ---: |
| Match | 12 | 39 | 39 |
| Mismatch | 48 | 51 | 51 |
| Unavailable | 40 | 10 | 10 |
| Not comparable | 160 | 160 | 160 |

All ten historical Life and Mana values mismatch, as do ten Fire Resistance, ten Lightning Resistance, eight Cold Resistance and three Armour values. Ten Spirit values are unavailable. All 160 originally excluded metric entries remain not comparable. The Phase 3.1 controlled corpus passes eight analytical cases with 56 numeric assertions, but uses synthetic or low-level engine inputs and lacks independently verified real-gem offence scenarios.

Phase 3.1 recorded 217 app tests, 83 calculation tests, 114 PoE2 renderer tests, 190/190 PoE1 reference comparisons, a passing production build and static independence checks. Isolated Edge workflows were blocked by a Crashpad pipe/browser-launch failure. These are recorded results. Generate fresh results in this task.

## 2. Project and evidence boundaries

- Preserve the independent TypeScript production calculator. No PoB2 runtime/provider, native integration, worker, endpoint, sidecar, fallback, runtime dependency or automatic provider selection. PoB2 is a development reference and interchange format. Do not copy its implementation or use imported totals or expected fixture values as production inputs.
- Verify the current pinned identities: game `poe2-1.0.0-hotfix9`, RePoE `1.0.0.2.8` commit `5fd57bd592f1d08a9768e3283aa14ba7fbc71511`, GGG tree `1.0.0` commit `73854d1d3484e99dac5a4f82f3b6e0ab9ee45c18`, external PoB2 `v0.26.0` commit `3d6df1a6600976d50131baa5698e606f31e51db5`. Distinguish game patch, source-data revision and reference implementation revision. Do not silently repin the game or fetch mutable latest data into production.
- Preserve existing saves, JSON contracts, item and passive identities, raw imported fields, PoE1 behavior, offline operation, origin `127.0.0.1:4317`, `build:change`, and storage-denied fallback. Optional inputs must be backward compatible and validated. No resets or automatic migrations.
- Keep mathematics in `calculation-engine/poe2/`, source normalization in the existing adapters, and presentation in the existing React features. Preserve the `calculatePoe2` / `evaluatePoe2` / `adaptPoe2Build` / `evaluateBuild` production path. Keep strict TypeScript and deterministic, finite, immutable calculations.
- Preserve original raw sources, historical reports, fixture XML, capture inputs, source manifests, hashes and licenses. If normalization needs additional source fields, update the owning generator and document provenance. No unrelated architecture migrations or UI redesign.
- Do not commit, push, tag, publish or build installers. Rebuild tracked `renderer/dist/` after changes to its inputs. Keep personal saves, credentials and local browser artifacts out of the diff.

Scope is limited to basic attributes/resources, resistances, equipment modifier processing, supported hit-based attacks and spells, Armour/Evasion/Energy Shield, accuracy, Spirit, requirements, passive legality, gem/support eligibility, comparison and validity. Damage conversion, penetration, exposure, ailments, DoT, recovery, minions, triggers, complicated conditional or unique effects, crafting intelligence and optimization algorithms are deferred. An unsupported mechanic may exclude an affected build or metric from the supported subset.

## 3. Evidence-first implementation procedure

### 3.1 Preserve reports and reproduce the baseline

The Phase 3.1 comparator already supports an explicit output path. Hash and protect all previous reports, including `whole-build-typescript-report.json`, `whole-build-typescript-report-phase3.json`, `whole-build-typescript-report-phase3.1-baseline.json`, `whole-build-typescript-report-phase3.1.json`, `whole-build-reference.json` and `whole-build-report.json`. Extend `report-output.ts` and its tests so Phase 3.1 reports are also protected from writes. Change the default current report to a separate Phase 3.2 filename and document it. Never overwrite the previous evidence.

Run the repaired comparator against unchanged engine code with a Phase 3.2 baseline output, then execute the eight existing controlled cases. Confirm the reported counts and tolerance before beginning corrections. Record any divergence. Keep the original 260 metric entries and capture-integrity guards. Use the original whole-build tolerance (greater of 0.05 absolute units or 1% relative error) for equivalent historical fields. Adopt tighter source-appropriate tolerances for controlled metrics where justified. Never relax tolerance to obtain a passing result.

### 3.2 Establish reference inputs before changing formulas

For each gate, select small real builds or item/skill configurations that isolate its required mechanics. Use actual released class records, actual pinned item bases and exact normalized modifiers, actual allocated passive IDs, actual gem IDs/parts/levels and at least one verified eligible support. Avoid complex effects that are intentionally deferred. Declare an explicit initial supported subset by IDs and mechanic coverage. Prefer representative common supported skills and equipment rather than cherry-picking only empty builds and zero values.

Every controlled case must identify all inputs that materially affect the metric: patch and source identity, class, level, reward choices (known present/absent), base overrides if any, passive allocations and budget, gear slots and local/rolled state, active weapon set, skill ID/part/level, linked supports and levels, reservation group state, and enemy/hit context where applicable. A simple fixture may omit irrelevant fields, but must explain why they do not matter. Reference and Companion must evaluate equivalent semantics and build state.

Use independent sources of expected numbers, in this order as applicable:

1. Patch-matched, reproducible game-client observations or published numerical cases whose complete relevant inputs are established.
2. Official/pinned game data and independently verified mathematical rules applied by hand to real source records. Record the actual record IDs, values, arithmetic, formula source, patch applicability, and rounding. A reference worksheet must be separate from the production calculation implementation.
3. Development-only comparison with pinned PoB2 `v0.26.0` using equivalent explicitly configured builds. Inspect source definitions and context to diagnose differences, not to substitute its algorithm into production. Distinguish PoB reference agreement from actual game-client confirmation.

If the pinned reference archive is already staged and a supported external validation environment is available, use a separate explicit capture operation following the existing validation guide. A new controlled capture must preserve exact XML, build and context, reference/archive/script/runner hashes, metric definitions, inputs and capture command. Any tooling changes must keep original instrumentation verifiable and separate. Never add automatic provisioning or activate an external runtime as part of normal tests/build/startup. Do not overwrite the previous capture. If the reference environment is absent, investigate the remaining legitimate evidence methods; do not let that block unrelated fixes. Sufficient independent source-backed numerical demonstrations on **real pinned inputs** can satisfy a narrow gate without a live capture, provided formula applicability and expected values are actually established. If they cannot be established, the gate stays open.

Record each case's evidence type (`game-observed`, `pinned-external-reference`, `source-backed-independent-calculation`, or `synthetic-analytical`). Synthetic cases remain useful regressions, but cannot by themselves prove the real-build readiness gates. Do not generate expected values by invoking the Companion engine or copying the result after a change. The expected value must be authored or captured before evaluating the corresponding fix and justified independently. Do not force agreement with a reference whose inputs or mechanic definition are unresolved.

### 3.3 Diagnose and correct the first erroneous intermediate value

For any discrepancy, construct a side-by-side stage table showing raw input, normalized input, relevant base properties, eligible local modifiers, attribute/level/reward derivation, global modifiers, caps or rounding, skill/encounter context, and final value as relevant. Identify the first differing quantity and the source rule or adapter responsible. Correct the common implementation, add a regression and rerun the controlled case and alternatives before moving on.

Track historical discrepancies using the Phase 3.1 ledger. For all 51 mismatches, ten unavailable Spirit values and 160 excluded metrics, preserve the prior status and document the final evidence-based disposition. Equivalent, supported cases must be corrected. Where historical source context is genuinely irrecoverable or the metric is outside the supported subset, retain the historical record and identify the missing context or semantic difference. Link an independently verified controlled equivalent for any metric needed to satisfy a gate. Historical total match count is not a readiness target; verified relevant mechanics are.

## 4. The six mandatory readiness gates

Use these gates as a running checklist. Start by fixing Gate 6 validity propagation because it affects all later results; then complete Gates 1–5 in dependency order, revisit Gate 6 for each integrated scenario, and perform the final cross-gate verification. Mark a gate passed only when every required behavior for its declared supported subset has an implementation and qualifying evidence. Do not shrink the subset after a failing reference case merely to mark a gate passed. Correct the failure or document a genuine material limitation and keep the affected requirement open.

### Gate 1 — Character mathematics

**Required result:** Attributes, maximum Life, maximum Mana and all four resistances are numerically reliable for explicitly configured characters in the supported subset.

Implement and verify:

- Trace class base facts through raw RePoE, normalization, `resolveProgression`, `deriveBaseLife`/`deriveBaseMana`, eligible attributes, campaign sources and final stacking. Determine whether raw class Life/Mana represent level-1 values, pre-level bases or another quantity. Verify progression coefficients, starting level, Strength/Intelligence conversion, rounding, and flat/increased/more order. Correct all demonstrated defects. Never fit an offset to PoB expected totals.
- Investigate the historical bare Ranger level 1/80 differences (Life 42/990 vs captured 65/1061 and Mana 48/364 vs captured 50/382). Inspect captured context and defaults, class values and permanent rewards. Establish the reason separately for each discrepancy or preserve the unresolved context and demonstrate the actual mechanic under controlled equivalent inputs.
- Verify supported permanent rewards in `campaign.ts` against patch-specific evidence. Check fixed effects, mutually exclusive choices, required choice state, campaign penalty, and their influence on attributes, resources and resistances. Avoid inferring quest completion from level. Correct source values or implementation order only with evidence. Keep imported calculated totals inert.
- Verify elemental and Chaos resistance source aggregation, explicit campaign penalties, uncapped/effective maximum, cap and minimum rules, including the historical +10 percentage-point gaps. Resolve reward/source separation rather than adding a fixture-specific constant.

Required real-input verification: at least two released classes, low and high levels, explicit no-reward and applicable reward scenarios, meaningful nonzero attributes, Life/Mana, all four resistances, negative and overcap elemental cases, a legal equipment/passive modifier change, and explicit expected intermediate/final values. At least one candidate changes effective Strength or Intelligence and demonstrates the correct downstream resource change. Include levels 1, 2 and 100 in regression coverage. Pass when those controlled cases agree with independent source-backed expectations and no comparable supported character-stat discrepancy remains unexplained.

### Gate 2 — Equipment mathematics

**Required result:** Exact item-local and character-global calculations produce reliable weapon ranges and defensive ratings for legal, representable equipment.

Implement and verify:

- Trace real item bases and modifier IDs through existing item/gear/import adapters and `resolvePoe2Item`. Confirm base versus already-rolled property identity, flat min/max rolls, local increases, applicable quality, attack time, local critical chance and local Accuracy. Exclude unsupported quality/socket effects from authoritative results while implementing the verified effects necessary for selected fixtures.
- Verify all five damage types. Preserve damage ranges, not just means. Demonstrate local modifiers apply exactly once and global modifiers apply only at the appropriate character/skill stage. Ensure multiple legitimate same-valued affixes are retained while duplicate representations of the same roll are counted once.
- Establish correct local Armour, Evasion, Energy Shield and hybrid item properties before global aggregation. Investigate the historical `weapon-sets-alt` Armour deficit of 20 and both imported Armour deficits of 458 through per-item and per-passive breakdowns. Fix proven omissions or duplicate processing. Preserve raw imported fields and specify any unreconstructable source context.
- Confirm active/inactive weapon sets, hand identity, equipped item requirements, and already-rolled import semantics. Keep unsupported multi-weapon or socket interactions gated. Where the canonical inputs are equivalent, manual entry, Rare Editor/Item Vault and import paths must produce identical results.

Required real-input verification: a pinned physical weapon with supported local rolls, real supported elemental and Chaos damage additions with exact source records, local attack-time and critical values, a global damage modifier, a nonzero defensive/hybrid item with local and global scaling, and an already-rolled representation of an equivalent item. Include weapon swap and inactive-set tests. Record independently calculated property ranges and rating values. Pass when every supported damage type, local/global distinction, defensive item property and selected equipment source is numerically established, including end-to-end adapter evaluation.

### Gate 3 — Offensive mathematics

**Required result:** At least one real pinned hit-based attack and one real pinned hit-based spell can be evaluated with independently verified per-type damage, rate, critical chance/multiplier and explicitly contextualized hit DPS. An attack must also have verified outgoing hit chance.

Choose and record actual skill and support IDs and exact levels/parts. Use an eligible equipped weapon for the attack and a valid weapon-independent spell or clearly documented weapon-dependent spell. Use at least one real eligible support across the selected cases, plus an unsupported/ineligible or disabled support case. Verify the input and output through `adaptPoe2Build` / `evaluateBuild`, not only an engine input with manually injected `skill.damage`.

- Resolve exact gem/stat-set rows and support effects from the pinned sources at multiple levels. Verify weapon damage effectiveness, flat added damage order, skill and global scaling, typed/generic/attack/spell/elemental modifiers and more/less multiplication. Preserve min/max.
- Verify activation time and final attack/cast rate with actual base times, weapon local speed, skill multipliers, speed modifier stacking and documented rounding/caps. Show that selecting another supported level or weapon changes the applicable outputs, and a weapon-independent spell's base damage remains independent of unrelated weapon properties.
- Validate accuracy, target Evasion/distance, critical chance bases/scaling/caps, critical damage multiplier semantics, and any attack hit/critical confirmation relationship. The current engine's expected critical hit calculation must be independently justified for the selected attack. If a mechanic cannot be established, exclude affected configurations explicitly and provide at least one genuinely supported real attack case with established critical behavior. Do not claim a crit-capable case is verified merely because its critical inputs are numeric.
- Define raw minimum/maximum and mean noncritical damage, post-resistance mean, expected landed hit including verified critical effects, expected per-activation damage accounting for hit chance, activation rate, and contextual single-target hit DPS. Map fields by their mathematical definition. Correct misleading `averageHit` or DPS labels if necessary. Compare only with external fields whose meaning and context are equivalent.
- Demonstrate explicitly nonzero damage and rates, nontrivial scaling, critical contribution, target resistance in applicable cases, and an attack with hit chance below 100%. The chosen cases must have actual independent expected numeric values across these stages. Synthetic critical/DPS arithmetic or a case with all multipliers equal to one is insufficient.

Pass when the real attack and spell cases, multiple exact gem levels and a meaningful supported candidate modification agree within documented tolerances, through the production adapter. The validation corpus must identify the source records and mechanism for each expected quantity. Missing critical/hit/resistance/skill data and unknown delivery effects must block authoritative DPS. If any required realistic offence case remains unverified, Gate 3 stays open irrespective of unit-test counts.

### Gate 4 — Defensive mathematics

**Required result:** Nonzero Armour, Evasion, Energy Shield, and physical landed-hit mitigation are reliably calculated; supported directional hit chance is established using explicit ratings.

Implement and verify:

- Real geared character evaluation with nonzero local and global contributions to all three ratings. Use the resolved equipment from Gate 2 and actual compatible passive sources. Verify exact final ratings and preserve known-zero cases as distinct from missing data.
- Reverify pinned-patch physical Armour formula, cap and rounding. Compare at least two substantially different physical hit sizes for the same Armour, plus a zero and a cap/boundary scenario. Show mixed-hit handling and explain why the supported landed-hit outcome excludes deferred avoidance/routing mechanics.
- Independently verify player Accuracy and Evasion bases, applicable level/attribute effects, local weapon Accuracy, global stacking and distance where supported. Establish outgoing attack hit chance and incoming attack hit/evade chance with explicit player/enemy ratings. Investigate patch applicability of the 0.3.1 source in the current rules before treating the derived formula as verified for the target subset.
- Validate that Energy Shield is the maximum pool and that comparisons avoid claiming unsupported recharge, recovery or damage routing. Verify resistance multipliers for elemental and Chaos incoming hits with explicit campaign state and caps.

Pass when independent source-backed expected ratings, physical mitigation under varied hits and supported directional accuracy/evasion are matched by real-character adapter cases. A fixture that sets `pools.armour=500` only validates the downstream formula; it does not establish correct gear normalization or global scaling. Include both kinds of tests. Keep unsupported defensive interactions excluded and visible.

### Gate 5 — Build legality and Spirit feasibility

**Required result:** The future optimizer can distinguish legal, illegal and unresolved candidate configurations using authoritative, mechanically justified constraints.

Audit and implement a common typed feasibility outcome for the supported subset with per-requirement reasons and source IDs. Reuse the existing engine requirement/reservation helpers, tree legality, budget, weapon set, skill and support models. Avoid duplicating rules in optimizer-facing code or UI.

- Equipment: validate level/attributes, slot and item class restrictions, compatible main/off-hand combinations, active weapon set, exact item/gem restrictions, and self-contribution or cross-item dependency cases where the rule and source are established. Unresolved dependency legality must be unknown and fail eligibility. Require equality to pass, one-point deficits to fail, and unknown source requirements to remain unknown. Effective attributes themselves must be sufficiently known to prove the required threshold.
- Passive allocation: verify the released class start, graph connectivity, allocated node IDs/variants, prerequisite paths, class/ascendancy and applicable weapon-set allocation budgets, and source mapping. Use existing tree model and pinned topology. Missing point budgets, unmapped nodes, unverified mastery effects or unsupported allocation rules must prevent a legal optimizer candidate when relevant. A valid path with a known budget must pass; disconnected or overbudget paths must fail.
- Skill/support eligibility: validate exact gem level and known attribute/level requirements, enabled group, weapon restriction, skill part, actual applicable support compatibility, and supported support restrictions. Disabled supports do not contribute. Unknown exact requirements or compatibility fail authoritative feasibility for affected candidates. Respect existing documented limits of the source snapshots.
- Spirit: derive capacity from known explicit base/reward state and equipment. Resolve enabled persistent groups in the active set, actual pinned gem-level reservation, supported linked reservation effects/efficiency and rounding, used/remaining amount and over-reservation. Unknown capacity or any material unknown cost blocks feasibility. Zero use/capacity is distinct from unknown. Verify nonzero capacity and reservation of an actual pinned persistent gem, not a manually invented `baseSpirit` fixture only.

Required verification: one complete legal real attack build and one complete legal real spell build, with verified passive budgets and applicable gear/gem/support constraints; a real persistent-skill reservation case with independently established capacity, cost and remainder; and negative candidate variations for unmet requirements, unresolved attributes, illegal gear, disconnected/overbudget tree, incompatible or unknown support, disabled skill/support, weapon-set mismatch, over-reservation and unknown reward/cost. Integrate the outcome into existing comparison/recommendation safeguards. Pass when legal scenarios are accepted and every relevant illegal or unknown scenario is consistently rejected before any ranking is possible.

### Gate 6 — Calculation validity and comparison safety

**Required result:** A finite numerical result is authoritative only when its dependencies and applicable legality are established, and when the requested comparison contexts match. Mathematical verification scope must also be distinguished from known runtime inputs.

Fix this reproduced Phase 3.1 defect first. In `campaign.ts`, `unknownCampaignRewardIds(input, 'life')` includes only direct Life rewards; `'mana'` includes only direct Mana rewards. In `engine.ts`, `metricValidity` supplies `campaignReasons(pool)` without necessarily propagating effective attribute uncertainty. Under the following normalized input, the current engine can mark Strength and Intelligence `conditional` while incorrectly marking derived Life and Mana `verified`:

```typescript
const input = {
  version: 1,
  ruleset: poe2Rules.id,
  sources: [],
  pools: {},
  character: {
    className: 'Ranger', level: 1,
    baseAttributes: { strength: 7, dexterity: 15, intelligence: 7 },
    baseLife: 16, baseMana: 30,
  },
  campaignRewards: {
    'act1.candlemass.life': 'absent',
    'act5.mysterious-vial.life': 'absent',
    'endgame.medved.life-mana': 'absent',
    'act4.hinekora.mana': 'absent',
    // Ngamahu Strength and Tasalio Intelligence choices remain unknown.
  },
};
```

Add a regression demonstrating the false positive before correcting it. After the fix, derived Life/Mana and any dependent requirement whose feasibility cannot be established must carry the appropriate uncertainty. Resolving the relevant reward choices must restore eligibility for otherwise supported, legal cases. Explicit independent resource base overrides must be handled according to their documented semantics rather than inheriting irrelevant dependencies.

Then audit `unsupportedAffectsMetric`, `requirementAffectsMetric`, `metricValidity`, `comparisonGate` and all consumers:

- Trace dependencies transitively. Examples: Strength→Life→Life-constrained legality; Intelligence→Mana/requirements; Dexterity→Accuracy→attack hit chance→expected hit DPS; Armour/resistance→incoming landed-hit damage; local item readiness→weapon/offence stats; Spirit→remaining capacity→reservation feasibility. Ensure a partial or unsupported parent invalidates affected children unless the result is provably independent under the actual inputs.
- Replace or strengthen free-text effect categorization where it can miss relevant dependencies. Prefer typed source-domain/effect dependencies where available. For unclassified effects, apply conservative gating. Audit maximum resistance modifiers, global effects on multiple domains, weapon properties without separate modifier rows, and unresolved requirements whose affected stats are uncertain. Do not let a vague keyword match hide a real dependency.
- Distinguish numeric availability, input completeness, unsupported effects, legality, comparison equivalence and the documented mathematical verification coverage. An engine metric called `verified` because it has numeric inputs does not establish that the formula or actual scenario is externally validated. Define the explicit allowlist/capability evidence for the declared Phase 4 subset and a common eligibility check combining current inputs, metric semantics, applicable legality, supported mechanics and verification scope.
- Ensure `comparisonGate(...).canCompareMetric(metricId)` or its replacement verifies actual relevant context (enemy resistances, Evasion, Accuracy/distance, incoming hit type/size, active weapon set, skill ID/part and campaign assumptions as applicable). Do not rely on a default caller boolean if contexts differ. A candidate's gem level, item or allocated passive may intentionally change as part of an optimization comparison; context checks must allow explicitly supported candidate changes while rejecting mismatched encounter or objective definitions.
- Keep derived and provisional numbers for explanation only when clearly marked. Never accept a missing Accuracy/target resistance value as an authoritative DPS multiplier of one. Never accept unknown Spirit or unresolved requirements as feasible. Preserve legitimate numeric zero. An unsupported unrelated mechanic may leave a metric available only where independence is established.
- Audit actual consumers (Character, Calculations, Comparison, Combat, Build Lab, Build Doctor, upgrades/constraints, Proposal Preview, item/equipment previews, Rare Editor and Item Vault). All numeric ranking, delta and feasibility outcomes must use the central result and eligibility; remove or correct bypasses. Preserve read-only preview behavior and saved contracts.

Required regression matrix: valid fully specified scenarios; each missing critical input individually; unknown campaign-derived attributes; unsupported normalized effect and unclassified text; illegal/unknown equipment, skill, passive or reservation constraints; mismatched scenario inputs; true-zero versus unknown; valid unrelated unsupported effect where independence is established; and restored validity after fixing an input. Test both the engine API and normal renderer comparison/constraint consumers. Pass only when valid known candidates are accepted and no tested unsupported, incomplete, illegal or incomparable candidate receives authoritative eligibility.

## 5. Controlled corpus and minimal Phase 4 contract

Add a separate versioned Phase 3.2 corpus and runner, reusing Phase 3.1 conventions. Keep synthetic analytical cases, real-input independent calculations, observed game evidence and external captures separately identifiable. At minimum include the following integrated cases (a fixture can satisfy multiple rows):

| Case | Required coverage |
| --- | --- |
| Real class at low/high level, plus another class | Attributes, Life, Mana, Accuracy and level scaling with explicit reward context |
| Real character with known campaign reward/penalty variants | Resource/attribute effect, raw/effective all resistances and caps |
| Real geared setup with supported local/global rolls | Five damage types as applicable, exact weapon properties and nonzero Armour/Evasion/ES |
| Real supported attack at multiple levels | Full damage/rate/critical/accuracy/hit DPS path and an eligible candidate change |
| Real supported spell at multiple levels | Full damage/rate/critical/contextual hit DPS path and an eligible candidate change |
| Real geared physical-hit scenario | Multiple hit sizes, physical mitigation, relevant resistance and directional hit chance |
| Real persistent gem | Known nonzero Spirit capacity, cost and remainder, set/group behavior |
| Legal and illegal variants of the two offence builds | Equipment, passive budgets/connectivity, gem/support eligibility, Spirit and metric validity |
| Equivalent manual/imported setup | Correct normalized values and matching authoritative results where representable |

Each numerical assertion must have fixture ID, metric ID, exact unit/meaning, expected value, tolerance, evidence type and source revision; actual value and delta are generated by the same production evaluation path. Document expected-value derivation. Fail the runner for mismatches, missing required numerical values or false validity/legality classification. Include an explicit required-cases coverage check, so removing expected fields does not make a failing gate appear green.

Update `validation/PHASE4-READINESS.md` with a concrete, bounded supported subset. Specify exact skill/gem IDs/parts, supported modifier kinds and categories, equipment handling assumptions, legal passive/weapon-set constraints, objective metric IDs, required contexts, fixture IDs demonstrating correctness, comparison semantics and exclusion conditions. Expose a usable typed central eligibility API to future Phase 4 consumers, reusing existing engine/evaluation contracts. Prove it with legal and rejected candidate variations but do not implement the optimizer.

The initial Phase 4 subset must support meaningful candidate comparison for real attack/spell setups: damage and survivability objectives, attributes and requirements, capped resistances, maximum Life/Mana, nonzero defence ratings, Spirit feasibility, and verified legal allocation. A future optimizer may search only the demonstrated supported domain. Document limitations without implying general PoE2 parity.

## 6. Verification commands and acceptance record

After integrating each gate, run its focused tests and controlled cases. Before final acceptance, run the complete relevant checks from `Path of Exile App/` using installed project dependencies:

```powershell
pnpm run typecheck
pnpm test
pnpm run test:calculations
pnpm run poe2:verify-phase31
pnpm run poe2:compare-reference
pnpm run calculations:release
node scripts/poe2-manifest.mjs --strict
node scripts/poe2-crafting-audit.mjs
```

Add and run a documented Phase 3.2 corpus command, for example `pnpm run poe2:verify-phase32`. Run affected colocated renderer tests directly because the app suite omits them. Cover calculation adapters, character/skills/items/tree models, import, evaluation, requirements, reservation, legality, storage and intelligence/constraint tests, including new metric propagation and real-input regressions. Use independent expected values, ensure no NaN/Infinity, deterministic repetition and no input mutation, and verify protected historical hashes again.

From `Path of Exile App/renderer/`, run `pnpm typecheck` and `pnpm build`. Resolve known wrapper/symlink limitations through the installed local TypeScript/Vite executables if needed. Then run app-relative isolated QA:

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

Investigate the previous Edge/Crashpad failure and try the supported isolated QA environment and documented `PLAYWRIGHT_MODULE` configuration. Use isolated profiles/ports and desktop/narrow layouts, and extend focused QA for changed campaign state, real attack/spell outputs, legal/illegal comparison and defense/reservation validity. Run affected PoE1 workflows when shared consumers change. Confirm production offline behavior and removed calculation endpoints return 404. Record the real outcome of every check; static checks cannot substitute for unexecuted browser workflows. If a browser environment restriction remains, document the exact blocker and whether application integration is otherwise demonstrated, rather than reporting a successful browser run.

## 7. Final deliverables and stop condition

Deliver working source changes, the rebuilt production bundle, focused regressions, new independently sourced real-input fixtures and runner, new historical-comparison report, updated discrepancy ledger, updated rules registry, and the bounded Phase 4 readiness/eligibility contract. Update `docs/HANDOFF.md` and calculation validation guidance with the fresh evidence. Preserve previous phase records and protected hashes.

Review the final diff and run the gate acceptance checks yourself. In the final report provide:

1. A six-row readiness table with `PASS` or `OPEN` for each gate. For every pass identify the decisive real-input fixture(s), numerical comparison results and production integration evidence. For every open gate identify the precise missing behavior/evidence and implications.
2. Original corpus before/after classifications, individual explanations in the linked ledger, and new corpus counts grouped by metric and independent evidence type. Report real attack and spell numerical results including expected/actual damage, rate, crit, hit chance as applicable and DPS. Demonstrate nonzero defense and reservation results.
3. The corrected gate propagation defect and other discovered mathematical, legality, normalization or comparison defects, with regression evidence and changed files.
4. The specific Phase 4 supported objective metrics, candidate constraints, allowed mechanic/skill coverage, required context, and exclusion rules. Link to the current eligibility API and readiness contract.
5. Exact executed commands and outcomes, test counts, build, independence, browser evidence, historical hash preservation, and any environmental blockers. Distinguish fresh data from the Phase 3.1 recorded checks.

Declare **ready for constrained Phase 4** only if all six gates pass for the declared subset, the integrated calculation and eligibility changes have been verified, and remaining deferred mechanics are safely excluded. Full PoE2 parity and a perfect old reference corpus are unnecessary when mismatching old contexts are genuinely irrecoverable and the required mathematics is independently demonstrated under controlled real inputs. Conversely, unresolved critical equivalent-case errors, synthetic-only offence validation, unsafe legality/validity, or missing required evidence prevent declaring readiness. Continue fixing everything actionable before reporting a blocker. The purpose of this phase is to enable a trustworthy small optimizer, not to add another broad architectural refinement or postpone the same six acceptance requirements to another phase.
