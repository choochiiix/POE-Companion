# POE Companion | Calculation engine upgrade

## Your assignment

Work in this checkout as the lead engineer for Path of Exile 2 calculations. Implement, integrate and validate a substantial upgrade to the independent TypeScript engine. Work all the way through the player interface. A design document, a higher coverage count, a new dashboard or a collection of isolated formulas alone leaves this assignment unfinished.

A player should be able to start a Monk, level up, allocate the first passive, change a weapon, configure a skill, compare two items and understand every number that changed. When the engine withholds a result, the player should know what is missing, whether they can resolve it, and which other decisions are still sound.

**Start with the first level-up. Then make the engine explain a gear swap, a skill's damage over time and the hit that kills the character.** Build each of those answers on the same evaluation path. Preserve useful partial knowledge throughout.

Treat “100000×” as the ambition for usefulness, trust and depth. Measure improvement with real decisions, independently checked arithmetic, preserved results and actual timings. Never promise a speed multiplier, an accuracy percentage or full game parity without evidence.

### Execution order

1. Read the [working contract](#1-establish-the-working-contract) and capture the [starting measurements](#2-freeze-a-fair-starting-point), including the [performance baseline](#8-measure-speed-without-trading-away-correctness). Read the [verification sequence](#9-prove-the-upgrade) before running any generators.
2. Ship [progression](#3-restore-progression-without-weakening-legality) and [explainable results](#4-make-every-answer-inspectable) together. Prove the first level-up in the built app.
3. Extend [damage, timing and survival](#5-upgrade-what-the-engine-can-calculate). Bring each result through [player decisions](#6-give-the-player-one-consistent-answer) and the [desktop UI](#7-integrate-with-the-existing-desktop-experience) as it lands.
4. Repeat the measurements and verification. Finish with a [maintainer handoff](#10-finish-with-evidence-a-maintainer-can-use).

### What must ship

| Player question | Required result | Proof |
| --- | --- | --- |
| Why did my build stop working at level 2? | A validated progression path that preserves supported stats through edits, allocation and reload | Every real starter, an import control and adversarial budget tests |
| Can I fix this missing number? | Structured reasons that distinguish missing input, illegal setup, incomplete mapping and unimplemented mechanics | Ice Nova can be resolved in the app. Spark keeps its delivery warning |
| What made this number change? | Inspectable math and a before/after explanation with exact sources, effective values, caps and interactions | A player can follow one point of Cold Resistance through both swap orders |
| How much damage can I actually deliver? | A bounded, deterministic time model with a real skill, delivery, resource limits and a damage-over-time case | Hand-computed timelines, held-out builds, explicit limits on sustained claims |
| Will I survive this hit? | An ordered landed-hit breakdown, pool loss and a validated one-hit survival boundary for a supported case | Hand-computed damage, boundary checks and an unsupported-routing control |
| Can I trust the result everywhere? | Consistent metrics, gates, protection checks and invalidation across actual consumers | One shared corpus through the engine, production adapters and built UI |

Deliver these in order of dependency. Finish a small usable vertical slice of each before expanding catalog breadth. Where evidence blocks a specific game mechanic, keep that case blocked, implement an evidenced neighboring case in the same area, and continue the independent work. Record the smallest missing observation. Do not substitute a demonstration-only calculator for a production result.

## 1. Establish the working contract

Read the [repository instructions](AGENTS.md) and applicable subtree guides, inspect `git status --short`, staged and unstaged changes, and record the starting revision. Preserve the owner's work, running desktop session and local saves. Treat the older implementation prompts as history. The current source, tests, pinned evidence and latest owner instructions govern this task.

Begin with these guides. Paths in the rest of this prompt are relative to `Path of Exile App/` unless stated otherwise.

- [Roadmap](POE2-PROJECT-ROADMAP.md), [app overview](Path%20of%20Exile%20App/README.md), [startup](Path%20of%20Exile%20App/START-HERE.md), [handoff](Path%20of%20Exile%20App/docs/HANDOFF.md) and [current priorities](Path%20of%20Exile%20App/docs/NEXT-TASK.md)
- [Player decisions](Path%20of%20Exile%20App/docs/PLAYER-DECISIONS.md), [build interchange](Path%20of%20Exile%20App/docs/POE2-INTERCHANGE.md), [renderer](Path%20of%20Exile%20App/renderer/README.md) and [UI standard](Path%20of%20Exile%20App/docs/UI-STANDARDIZATION.md)
- [Validation instructions](Path%20of%20Exile%20App/calculation-engine/poe2/validation/README.md), [Phase 3.4 review](Path%20of%20Exile%20App/calculation-engine/poe2/validation/PHASE34-FINAL-REVIEW.md), [continuation contract](Path%20of%20Exile%20App/calculation-engine/poe2/validation/PHASE34-CONTINUATION.md), [remaining cases](Path%20of%20Exile%20App/calculation-engine/poe2/validation/PHASE34-REMAINING.md) and [Phase 4 readiness](Path%20of%20Exile%20App/calculation-engine/poe2/validation/PHASE4-READINESS.md)

### Boundaries that survive the upgrade

1. Production uses Companion's pure TypeScript calculations exclusively. Keep one provider. PoB files are interchange data. Captured PoB2 values may be used for development comparisons. No PoB runtime, imported result totals, native provider, Lua, Python, subprocess, worker, sidecar, remote API, automatic provider selection or fallback in production. Keep test fixtures and validation artifacts out of the shipped calculation path.
2. Retain the current offline snapshots, patch boundaries, licenses, hashes, original comparison reports and source lineage. Establish the exact local game, tree and data versions before applying a rule. A newer reviewed patch or a matching name cannot silently replace pinned mechanics. Trace changed derived files back to their generator. Never edit generated rows to make a test pass.
3. The owner has parked further Spirit research. Preserve known reservation math, incomplete costs, dependency propagation and the recorded experiments. Fix regressions in how known and unknown values flow. Leave the missing base costs and parked modifiers unresolved. Never infer affordability from a blank cost.
4. **Phase 4 stays closed.** Do not start a general optimizer, automatic upgrade ranking or a universal build score. Preserve the existing independent eligibility and comparison gates. Only a future owner directive can expand this scope.
5. Keep `127.0.0.1:4317`, saved keys, supported JSON formats, imports, storage-denied session fallback and the `poe-companion:build-change` handoff compatible. No reset, forced migration, edits to personal builds, live trades or touching the active browser profile. Use isolated ports, temporary profiles and local fixtures. Do not commit, push, tag, build an installer or publish.
6. Match strict TypeScript, type-only imports and erasable Node-loaded TypeScript with explicit relative `.ts` imports. Follow existing React aliases and shared UI controls. Keep engine math independent of React, DOM, network, time of day and storage. Rebuild tracked `renderer/dist/` for changes to renderer inputs, including imported engine code.
7. Follow repository delegation rules for independent investigations and tests. Use Luna High for subagents, divide ownership cleanly and keep shared contracts, generated evidence, renderer builds and final validation under one integrator. Independently verify findings. Never run writers against the same evidence concurrently.

## 2. Freeze a fair starting point

This brief was checked against `3179e492e7`. Reproduce the current baseline before changing code. If HEAD has advanced, document the difference and retain every stronger guarantee. Do not reset the checkout or copy historical counts into a passing test.

The December 22, 2026 review is a useful starting reference.

| Measure | Recorded result | Interpretation |
| --- | --- | --- |
| Original source groups still open | 44 of 2,329 | 23 hit-only groups lack sustained proof, 15 have uncertain units, flags or interactions, six concern parked reservations |
| Other cases | 167 delivery contexts and 680 missing original Spirit cost rows out of 3,616 across 17 grants | Separate denominators. Keep each inventory intact |
| Standalone numerical scenarios | 2,279 groups | Explicit component math under supplied conditions |
| Extended sweep | 121,400 evaluations across 1,147 stat sets | Preserve exact witnesses, including level, quality and part |
| Eligible average hit | 74 gem identities, 91 sets, 7,137 profiles | An eligible hit can coexist with unknown DPS |
| Eligible DPS including innate | 57 identities, 64 sets, 4,875 profiles | Distinct from manually cast legal builds |
| Legal manual DPS and supports | 50 active identities with 114 representative profiles, 101 supports with 69 DPS and 32 hit witnesses | Preserve the original pairings, values and legality |
| Strict completion | Four of five gates passed | `skill-support-spirit-coverage` remains open |
| Historical ten-build comparison | 42 matches, 48 differences, 10 unavailable, 160 non-comparable | Keep 35 conditional and 13 unsupported differences visible. No global parity inference |

Keep separate records for source coverage, callable components, verified formulas, fully mapped builds, legal builds, eligible metrics and comparable decisions. A finite result at all qualities proves dispatch and numerical finiteness. It cannot prove a target was hit or a skill can be sustained.

### Build the reproducible player corpus first

Create a small deterministic local runner plus regression tests that exercise production exports. Capture the pre-change result outside runtime code. Generate named cases from real data so the runner works on a clean checkout without personal saves or old QA files. Preserve each identity and each reason for rejection. Counting only successes can conceal a swap of one supported case for another.

The feature directory below is `renderer/src/features/poe2/`. Load all five JSON inputs from `renderer/public/poe2/` into the same data shape as the app.

| Data field | Relative JSON path |
| --- | --- |
| `tree` | `tree/tree.json` |
| `items` | `items/items.json` |
| `skills` | `skills/data.json` |
| `characters` | `character/classes.json` |
| `augments` | `augments/index.json` |

Use `poe2Patch` and `poe2SnapshotVersion` from `platform.ts` for `patch` and `snapshotId`. Use `startOptions` and `newCharacter` from `studio/model.ts`, the real save validator, and `evaluation.ts`. The following is the central loop to reproduce, with imports and data loading supplied by your runner.

```ts
const roundTrip = (build: Build) => validateBuild(JSON.parse(JSON.stringify(build)))
const metrics = [
  'resources.life', 'resistances.cold', 'reservation.remaining',
  'offence.averageHit', 'offence.dps',
] as const

for (const source of data.characters.classes) {
  const options = startOptions(source, data.skills.gems, data.items)
  for (const skill of options.skills) {
    const start = roundTrip(newCharacter(source, '', 1, options, skill.id))
    const levelled = roundTrip(mergePoe2Build(start, { level: 2 }))
    const direct = roundTrip(newCharacter(source, '', 2, options, skill.id))
    for (const build of [start, levelled, direct]) {
      const evaluation = evaluateBuild(build, data, 0, 0)
      for (const id of metrics) {
        const eligibility = evaluateBuildMetricEligibility(evaluation, id)
        // Record the named case, raw value, legality, status and blockers.
      }
    }
  }
}
```

Add a fourth branch by setting level 2, `tree.passivePointBudget` to 1 and `tree.pointBudgetProvenance` to `manual` on a copy of the start before round-tripping. Keep the selected kit, weapon set 1, gem level 1, quality zero, no supports, no campaign penalty and zero enemy resistance. Keep unspecified encounter fields unknown. Do not manufacture trusted provenance in the runner.

| Historical eligible counts out of 30 | Life | Cold | Remaining Spirit | Average hit | DPS |
| --- | ---: | ---: | ---: | ---: | ---: |
| Start at level 1 | 27 | 27 | 27 | 2 | 0 |
| Edit only the level to 2 | 0 | 0 | 0 | 0 | 0 |
| Manually assign a budget of 1 at level 2 | 0 | 0 | 0 | 0 | 0 |
| Create at level 2 directly | 0 | 0 | 0 | 0 | 0 |

There are ten classes with three kits each. At level 1, 25 DPS results were unknown and five were rejected. The first Monk with Falling Thunder had a raw Life value of 42, then 54. Its passive legality became unknown and the app attributed the problem to an imported tree. This is a local character. Fix the lost evidence and the message together.

## 3. Restore progression without weakening legality

Follow the entire path through `Character.tsx`, `Tree.tsx`, `studio/model.ts`, `platform.ts`, `evaluation.ts`, `calculations-adapter.ts` and `build-legality.ts`. Inspect the engine's `progression.ts`, `campaign.ts`, `rules.ts`, `equipment.ts`, `gem-requirements.ts` and `eligibility.ts`. Compare the tree's displayed point budget with the budget actually validated and consumed by every caller.

Today `controlledStarterEvaluationBuild` derives an internal copy only for a tightly constrained fresh start. Its level, empty tree, class, allocation mode, point budgets, source markers and complete reward state matter. A level edit loses that special case. Deleting the level check would allow inconsistent budgets and false authority.

### Implement one evidence-based progression calculation

- Resolve level, class, ascendancy, reward selections, allocation connectivity and passive, weapon-set and ascendancy budgets from validated facts. Keep earned, allocated, unspent, manual and unknown points distinguishable. Justify the level-only allowance from pinned rules. Do not treat a UI fallback as evidence for a game rule.
- Derive what the build can prove at evaluation time. A known lower bound can establish that a specific spend fits when all other relevant requirements are satisfied. It cannot establish the exact total points earned or resolve unknown rewards. State this distinction in tests and the UI. Keep unsupported or conflicting evidence conservative.
- Preserve explicit unearned rewards on a valid fresh-start transition. Missing, absent and earned have different meanings. Never award campaign progress, Spirit, quest points or ascendancy by character level alone. Validate mutually exclusive choices, duplicate credit and changes to previously earned choices.
- Review all 18 reward IDs at the starting revision. Trace how changes affect attributes, pools, resistances, reservation and legality. A missing unrelated encounter setting must not erase an independently verified Life value.
- Make level changes, allocation, refund, respec, class and weapon-set switches, undo, variant restore and reload agree. A level reduction that invalidates spending must surface the overspend without silently removing nodes. A disconnected node or duplicate allocation must stay illegal. Recheck attribute choices, variants, masteries, saved trees and alternate sets.
- Preserve legitimate verified imports under their existing contract. A copied flag, forged internal provenance, arbitrary budget, mutated source marker, malformed payload or an imported character disguised by changing its name cannot confer verification. Existing saves cannot establish historical facts that their format never recorded. If necessary, expose an explicit validated planning assumption separately from verified character history.
- Give a direct level-2 creation a usable path to supply any genuinely missing facts. Keep it distinct from a witnessed level-up. Replace the blanket imported-tree wording with specific reasons based on the actual source and state.

### Exit tests

1. Preserve all previously supported level-1 cases. After a normal level edit and save/reload, retain at least the same 27 named eligible starters for each of Life, Cold and remaining Spirit, and the two Spark average hits, wherever inputs remain unchanged and legal. Prove Monk Life 42 → 54 through the real path. Also check the displayed level, earned allowance and passive legality.
2. Use actual reachable first nodes for each class where supported. Allocate one, refund it, try one too many, undo and reload. Compare each step to a clean evaluation. Sweep levels 1–100 with valid and boundary-invalid allocations. Include level 0, 101, fractional, missing and non-finite inputs. Test an earned campaign reward independently of level.
3. Investigate the three Huntress kits. The Hardwood Spear's `Grants Skill: Spear Throw` is unresolved. Prove the exact grant and affected domains using pinned data. Recover unrelated metrics only with a defensible scope. Test selecting the grant, removing the spear, swapping sets and an unfamiliar grant. A blanket rule for every “Grants Skill” line fails this assignment.
4. Replay a verified import, an incomplete import, a manual tree, a local build and a restored Lab variant through identical edits. Require genuine input differences to explain all divergences. Add tests where an invalid input would become valid if the new check were bypassed.

## 4. Make every answer inspectable

Keep `evaluateBuild` → `adaptPoe2Build` → `evaluatePoe2` plus `derivePoe2BuildLegality` as the shared path. Keep `evaluateBuildMetricEligibility`, `evaluatePoe2Phase4Eligibility` and `comparisonGate` authoritative for their respective decisions. Inspect existing engine `model.ts`, `provider.ts`, `engine.ts`, `modifiers.ts` and breakdown types first. Extend those contracts incrementally. Avoid a second calculator, speculative rewrite or a parallel set of pass/fail rules inside React.

### Return the evidence needed to explain a metric

Design a compact typed representation with stable identities. Keep the existing public behavior compatible. At minimum the evaluation should let a consumer distinguish the following.

| Information | Required detail |
| --- | --- |
| Result | Metric ID, unit, meaningful precision, raw value or unavailable, rounded display value, and effective versus uncapped values where applicable |
| Trust | Numerical availability, mapping status, legality, runtime support, eligibility and comparison status remain individually inspectable |
| Provenance | Snapshot and rule ID, source instance, canonical item, line, passive, gem, support or grant, selected hand or set, level, quality, stat set, part, actor and target where relevant |
| Math | Ordered stages, inputs, operation, grouping, intermediate output, floor or cap, rounding point and final result |
| Conditions | Facts supplied, facts derived, explicit scenario assumptions, unknown inputs, inapplicable effects and their scopes |
| Blocker | Stable reason ID, responsible source, affected dependencies, user-facing explanation, what would resolve it and an optional existing destination |
| Comparison | Both context identities, changed facts, added or removed sources, interacting effects, and any reason the delta must be withheld |

Use a shared dependency map or equivalent explicit typed relationships. Propagate unknowns along real dependencies. An unknown conditional affecting a selected hit blocks that hit and any dependent DPS. Missing repeat timing can leave the hit intact. An unaffordable skill may still have inspectable arithmetic while its use is illegal. An unclassified source of unknown scope must remain conservative. If a narrower scope is proven, encode the reason and add a counterexample. Preserve legitimate zeros. Never coerce missing input to zero, false, one hit or a neutral multiplier.

Deduplicate the same cause by stable ID and source, preserve affected metrics, and keep distinct copies of identical affixes separate. Make the primary reason actionable, with all other causes available on demand. The engine should return facts. Map those to UI wording and navigation in the renderer. Remove prose matching from the affected readiness paths, especially `studio/StarterReadiness.tsx`. Verify that changing the English copy cannot change status or navigation.

### Prove the source-to-number chain

- Follow one real item line from catalog or import to normalized source, local item arithmetic, global application, final rounding and effective cap. Test base values, quality, implicits, explicits, sockets, augments, corruption, granted skills, local versus global modifiers, disabled slots and inactive weapons. Never apply both a rendered total and its contributing lines.
- Validate gear requirements with the correct dependency rules. Include a self-enabling item, mutually dependent items, loss of an attribute provider, alternate weapon sets, dual wield, two-handed exclusions and a conditional extra slot. Unsupported cycles require a clear result. Do not accept a circular fixed point merely because arithmetic converges.
- Resolve passives against the effective selected variant and weapon set. Preserve duplicated default text correctly. Count independent nodes individually. Check keystone overrides, jewel scope, path connectivity, attribute choices and passive effects that change gem level or a requirement.
- Show how a change passes through base, flat, increased/reduced, more/less, conversion, gain, overrides, caps and rounding where applicable. Each domain owns its own proven order. Do not impose a single generic formula on all stats. For nonlinear interactions, show the interaction or grouped residual so the displayed explanation reconciles exactly with the final delta.
- Keep compact provenance on the common path. Allow detailed trace materialization on demand from the same immutable evaluation inputs. Assert exact numerical and eligibility equality with tracing on and off. A source change after evaluation must invalidate the old explanation.

### First interactive acceptance case

Open a Sorceress or Monk Ice Nova starter at level 1. Show that the origin and infusion are unresolved. Route to the existing committed skill controls in `Skills.tsx`. Select **Consumed infusion → None** and **Nova origin → Player**, corresponding to `skillInfusion: 'none'` and `nearFrostbolt: false`. At the reference revision both kits then have eligible average hit and DPS. Preserve that behavior across save and reload. Clearing either required field must withdraw the dependent result again.

Run the same experiment with Spark. Its average hit can be eligible while repeat timing and projectile contact remain unresolved. Show what the engine still cannot know. Never add a “fix” button that silently invents target behavior. Count user-resolved cases separately from new engine coverage.

## 5. Upgrade what the engine can calculate

Land new numerical behavior through real build evaluation. At least one previously unavailable, precisely scoped offensive outcome and one new defensive outcome must reach players with inspectable math. A trace over an existing result is useful, but cannot satisfy this milestone by itself. Prefer a smaller correct domain over speculative breadth. Track new whole-build metrics separately from new conditional scenarios.

For each proposed promotion, keep three fixtures side by side. The first shows a legal build that gains a verified result with all material inputs derived. The second changes one meaningful input and produces an independently predicted change. The third removes or contradicts a required fact and loses only the dependent result. If the first requires a manually supplied contact count, refresh rule or similar unverified assumption, expose it as a labeled scenario and continue looking for an automatic case. Do not count a scenario as new automatic coverage.

### 5A. Resolve the selected damage event

Trace a committed skill through active weapon, requirements, exact gem level, effective levels, support restrictions and costs, quality, definition, stat set, part, actor and target. Reuse the current component registry and production rules. Check enabled and disabled supports, effect ownership, conditional flags, simultaneous legal pairings and weapon swaps. Preserve the difference between socketed, linked, applicable and actually active.

For supported cases expose the range by damage type, expected damage on hit, chance to connect, critical expectation, target mitigation and expected damage per attempt. Specify which factors are already present in each existing metric. Preserve `offence.averageHit` and `offence.dps` semantics. A second multiplication by accuracy, critical chance or hit count is a regression. A missing accuracy, evasion, distance, enemy resistance or condition blocks only the stages that depend on it. Derive missing inputs from proven data where possible and offer explicit scenario fields otherwise.

Use the existing regression evidence as a starting set. Confirm each fixture's conditions in source before asserting values.

- Keep Siege Cascade's bolt and explosion separate. With the recorded first crossbow, level 1 and quality 20, changing immobilisation moves the bolt from 3.15 to 8.925 and the explosion from 13.65 to 32.55. Do not add both to a target without overlap evidence.
- Level-one Armour Breaker against zero armour and evasion with the recorded mace has an initial hit of 4.2. Its post-hit break changes from 3 to 3.6 at quality 20, then to 5.4 or 6.12 with the appropriate Armour Demolisher support. Keep these pre-rounding break values out of the first hit. Apply a later state change only with proven ordering.
- Preserve conversion and gain ordering. Check the Shattering Spite split into 40% fire, 40% lightning and 20% remaining physical. Conserve source damage through conversion before separately accounting for gain. Reject overflow and unsupported chains.
- Boneshatter and Viper's Bite lack a normalized level-1 multiplier on this snapshot. Show the missing row. Verify the explicit second rows independently. No interpolation or copying from level 2.

### 5B. Move from a hit to a sequence of actions

Build a deterministic, bounded evaluator for a single selected action against a defined target over a stated time window. Reuse `delivery.ts`, `cooldown.ts`, `action-limits.ts`, `upfront-mana-cost.ts`, `effect-window.ts`, `armour-break.ts` and the relevant `components/` modules. Start with a verified manually executed skill with known cost and cadence. Then exercise a real cooldown or stored-use case. Keep user-supplied encounter assumptions distinct from facts proven by a build.

1. Define a single time unit, interval endpoints, first-action convention, simultaneous-event order and rounding rules. Give every event an actor, target, action, part and cause. Keep action start, payment, release, impact, follow-up, expiry and recharge distinct. Avoid arbitrary frame or tick assumptions.
2. Derive action opportunities from the applicable speed, casting or attack time, explicit floors, cooldown, stored uses, reloads and resource availability. Model opening burst separately from repeatable throughput. Cap work and reject unsupported zero-time loops, cyclic triggers and unbounded event chains with a diagnostic.
3. Track landed contacts separately from projectiles, possible overlaps and maximum targets. Unknown target topology, return, chain, barrage, detonation or re-hit rules cannot imply extra contacts. Keep a trigger threshold crossing separate from permission and resources to execute the child. Child skills and minions have their own ownership and limits.
4. Track spendable Mana and Life at each event. Separate upfront payment, per-second costs, channel ticks, reservation, trigger costs, refunds, regeneration and recovery. Respect pool caps. Show first unaffordable action, downtime, paid uses and remaining resource. Derive a sustainable rate only for a proven repeatable steady state. A short window alone cannot prove indefinite sustain.
5. Return useful separate quantities such as damage from a single hit, damage per completed use, damage delivered in the selected window, window average per second and supported repeat rate. Preserve the existing hit-DPS metric. Label any new resource-constrained result precisely. Exclude unsupported damage sources visibly and suppress a combined total if a material source is missing.

**Hand-computed timeline test.** Use a synthetic scheduler fixture with a 100 Mana cap, 100 starting Mana, continuous recovery of 10/s, cost of 30 per successful action and fixed attempts every 500 ms in [0, 4 s). Pay at the attempt, let failed attempts cost nothing and allow no extra attempts. Successes occur at 0, 0.5, 1 and 2 seconds. The first failure occurs at 1.5 seconds with 25 Mana. Four actions succeed and 20 Mana remains at 4 seconds. With one immediate guaranteed 100-damage hit per success the window contains 400 damage. Change the cost by one, the starting pool and the endpoint independently. This tests scheduler arithmetic under declared rules. Production timing still needs source evidence.

**Delivery controls.** At an explicitly supplied 1,000 per hit and two uses/s, one, three and five proven contacts yield 2,000, 6,000 and 10,000 per second in the corresponding scenarios. A five-projectile limit alone cannot select the third answer. Reproduce the recorded Energy example of two crossings with 75 left over after 11 blocks at 25 Energy per block under its documented threshold. Withhold actual child damage until execution is proven.

### 5C. Make one damage-over-time skill genuinely useful

Start with Contagion or Essence Drain. Follow a pinned level row from `persistent-components.ts` and the component rules into a real selected character. Provide a per-application rate, supported duration, time active inside a window and integrated damage under explicitly stated conditions. Support a single equal-strength nonstacking effect first. Distinguish a pure DoT skill from an invalid hit selection. A useful DoT result does not require inventing a hit.

- Test two equal-strength applications with explicitly declared refresh behavior. At 100/s, duration 4 s, application times 0 and 2 s, the union is [0, 6 s). Damage is 600 over six seconds and 500 in the first five. A second application exactly at expiry tests boundary order. Do not carry this overlap rule to unrelated ailments.
- Reproduce the existing quality-20 Poisonburst Arrow scenario with supplied poison base 100/s, one applied poison and 440 total over four seconds. Keep successful application, chance, magnitude, stacking limit, refresh policy, ailment threshold and duration independent.
- Test weaker and stronger replacements, multiple actors, expiry, target death, channel interruption and immunities. Implement only proven interactions. Expose explicit unknowns for the rest. Never fold Decay, ignite, poison or a child effect into a whole-skill total just because its component is callable.

### 5D. Explain survival for a landed hit

Extend the existing incoming-hit calculation and `Combat.tsx`. Let a player choose a damage type or supported mix, amount and conditions, then inspect the exact path to mitigation, pool loss, remaining pools, overkill and survival. Start with a life-only deterministic case. Add a source-backed Energy Shield routing case if the ordering can be established. Unknown Ward, Guard, redirection, damage shifting or bypass interactions must block a dependent survival answer.

- Resolve the damage actually taken by type in the proven order. Show effective resistance after penalty and cap, hit-size-dependent Armour, other reductions and applicable damage-taken multipliers. Separate landed-hit mitigation from avoidance, evasion, deflection and block probabilities. Do not present recovery, a universal effective-health value or an encounter survival probability from one hit.
- Preserve the existing controls. A 100 physical hit against 1,000 Armour leaves 50 damage. The recorded additional 60% physical reduction case leaves 10 at the 90% limit. A 1,000 fire hit against 50% fire resistance with 10% less elemental damage taken leaves 450. Change the incoming amount to prove Armour is recalculated.
- For a supported monotone profile, compute the largest survivable integer hit and the first lethal hit by reusing the forward calculation. Verify both sides directly. State the damage mix and rounding policy. With 1,000 Life, no other pools or mitigation and death at zero, 999 leaves one and 1,000 is lethal. Check zero damage, exact depletion, overkill, negative resistance and caps. Detect unbounded, non-monotone and unsupported cases. Never silently return a search limit.
- In a comparison explain which changed source moved the boundary. Keep an unsupported survival result separate from any still-verified individual resistance or mitigation result.

### 5E. Convert research into production evidence

Use the inventory IDs in `PHASE34-REMAINING.md` to pursue the highest-value independent cases after the core paths work. Give priority to shared rules that help actual starter or imported builds. Recompute eligibility before and after. Choose candidates by evidence quality and impact on unique real builds.

| Candidate | Test that could distinguish interpretations | Keep blocked until resolved |
| --- | --- | --- |
| Thunderous Leap, `e4579f29343a2a8e1700102b` | Vary attack speed on either side of the 700 ms minimum and distinguish movement from landing | Sustained use frequency |
| Uhtred's Constellation, `0c97e251821eb497371df4ad`, and Second Wind | Deplete stored uses, then measure a second recharge with and without recovery modifiers | Burst versus repeated throughput |
| Viper Strike, `c4528fdcdfbb4e33cdd4e8c1` | Compare hand order, actual applications, available poison slots and expiry | Repeated poison damage |
| Ravenous Swarm, `d14acc0d22409b9bfd361746` | Reconcile 500 ms base with the quality-20 term of −2,000 ms using boundary qualities 4, 5 and 20 | Interval floor and units |

For each attempted rule record its exact source tuple, level and quality domain, units, actor, target, conditions, order, counterexample, expected value and runtime witness. Use only evidence actually available. If an observation requires gameplay or a new authoritative data source, document the experiment and leave the disposition unchanged. No guessed floors, guessed probabilities or bulk flag whitelists.

## 6. Give the player one consistent answer

### A swap the player can understand

Promote this experiment to a regression test and a built UI walkthrough. It uses `intelligence/doctor-supported-fixture.json`, the level-100 Monk on weapon set 1, a campaign penalty of −30 and enemy resistance 0. Start with 3,068 Life and 75% effective Fire, Cold and Lightning. Pin minimum goals of 3,069 Life and 75% for each elemental resistance.

Construct real item-level-82 rares with `parseCatalog`, `createDraft` and `structuredSnapshot` from the installed base IDs. Use the catalog stat IDs. Do not inject precomputed item totals. Keep `decisions/compare.test.ts` and its existing comparisons intact.

| Slot and base | Explicit modifiers |
| --- | --- |
| `ring-two`, Iron Ring | `IncreasedLife8` +120 Life, `Strength7` +28 Strength, `ColdResist6` +31 through +35 Cold |
| `boots`, Rough Greaves | `IncreasedLife8` +120 Life, `Strength7` +28 Strength, `FireResist6` +35 Fire, `ColdResist1` +6 Cold |

Run both equip orders for all five Cold rolls. For each step pass the actual resulting build into the next comparison. Cross-check `compareItem` with `orderedSwapSteps` and `simulateSwapOrder(...).stages` from `target/swap-order-model.ts`. Compare each intermediate state to an independent fresh evaluation. Assert every cell.

| Ring roll | Cold after ring first | Cold after boots first | Final Cold before cap | Final effective Cold |
| ---: | ---: | ---: | ---: | ---: |
| 31 | 71 | 75 | 77 | 75 |
| 32 | 72 | 75 | 78 | 75 |
| 33 | 73 | 75 | 79 | 75 |
| 34 | 74 | 75 | 80 | 75 |
| 35 | 75 | 75 | 81 | 75 |

The first step in either order gives 3,074 Life. Boots first gives 81 uncapped Cold. The final result is 3,080 Life in both orders. Fire and Lightning stay capped. For rolls 31–34, the ring-first path opens and then restores the Cold cap. No equipment requirement breaks in these ten paths. Keep `breaksSequence` distinct from a temporary goal miss. Add an actual requirement failure and an unknown-modifier case as negative controls.

**Make the explanation worth reading.** For the +31 ring the player should learn “Equipping the ring first drops Cold to 71%. Equip the boots first to stay at 75%. Both orders finish at 3,080 Life and 77% Cold before the cap.” Let them inspect the removed sources and why each step adds six Life. Do not hard-code this text or derive the answer from fixture names.

For an existing bounded roll comparison, show the smallest legal roll that changes the verdict and what remains true above the cap. Verify the candidate and the adjacent failing roll by full evaluation. If a rule is discontinuous or non-monotone, enumerate the bounded legal values or withhold the threshold. Keep this local to the selected item and goals.

### Enforce the same decision in every entry point

- Audit `decisions/compare.ts`, `decisions/CompareSlots.tsx`, `paste-inbox/LootComparison.tsx`, `craft-lab/SpendingDecision.tsx`, `decisions/plan.ts`, Lab comparisons, Doctor, Theorycrafting and swap previews. Trace how they read eligibility, direction, goals and context. Reuse a shared decision operation for identical questions.
- At the reference revision, some consumers call `checkProtection` while spending paths call raw `compareItem`. Reproduce the difference for owned gear, current crafts, offers and replayed outcomes. Include interaction protection in invalidation and apply it consistently when enabled. Retain requirement errors alongside an interaction loss. Preserve the unprotected path intentionally.
- Test replacing Yoke of Suffering (`unique:270`, `variant-2`) with a legal structured rare on the fixture's original amulet base. Use +120 Life, +28 Strength, +31 Cold and a Life goal of 2,500. Repeat with Voltaxic Rift (`unique:345`) and Beyond Reach (`unique:254`) on set 1, both variant 2. The recorded Yoke-only raw result was unknown and the protected result missed. The combined setup missed in both paths with different reasons. These cases demonstrate inconsistent handling. They do not establish a false pass or prove interaction DPS.
- Test newly conflicting links as well as removal of an active source. Preserve unknown and unsupported states for partially mapped interactions. A source-presence check cannot certify a proc, damage or target state.
- `decisions/goals.ts` supports more goals than the resistance-oriented roll and craft helpers. Distinguish the probability of hitting selected recipe modifiers from the probability of satisfying all build goals. Show uncovered goals. Re-evaluate actual outcomes through the full build before claiming success. Preserve deterministic crafting and RNG restoration on undo.
- Keep both sides of a comparison aligned on skill group, part, weapon set, enemy, encounter, timing, cost assumptions and other material facts. If they differ, explain the mismatch and withhold the dependent delta. Preserve fair unrelated comparisons. A stale plan, restored tab or changed protection preference must require a fresh evaluation. Previews must not mutate the saved build.

## 7. Integrate with the existing desktop experience

Keep the current visual language. Use the existing Studio, Character, Tree, Skills, Calculations, Combat and Comparison surfaces. Avoid a new top-level tool. Share the evaluation between `studio/Studio.tsx` and readiness where the complete input is identical. Route players to the relevant committed group, slot, node or campaign choice. Opening an explanation must never auto-apply a fix.

Design a compact summary first, then an accessible details view that answers three questions.

1. **What changed?** Show old and new values, units, active set, bounds, meaningful precision and any lost eligibility. Show “+0 effective, +4 before cap” when that is what happened.
2. **Why?** Show the highest-impact sources and the ordered math. Let the player expand the exact modifier or rule, including ignored and conditional effects. Keep provenance and technical IDs in details.
3. **What can I do?** Offer a precise input or navigation action when the player can resolve it. For an engine limitation, state the missing rule and the narrower result that is available. Label hypothetical inputs and never silently persist temporary scenarios.

Verify keyboard navigation, focus return, screen-reader labels, high contrast, reduced motion, long names, light and dark themes, split panes and narrow windows. Provide a text or table equivalent for any timeline or chart. Use the existing design tokens, icons and `SpringSelect`. Keep technical detail optional and make warnings understandable without color.

## 8. Measure speed without trading away correctness

Record the existing benchmark before the first implementation change. Save its JSON output with the environment and revision. Run the same cases afterward on the same machine, with no competing builds or suites. Measure cold catalog load, warm single-build evaluation, a level or passive edit, a skill/context edit, two-item comparison, repeated candidate batches, timeline evaluation and on-demand trace rendering. Record warmup, sample count, median, p95, memory, evaluation count and exact result equality.

Profile first. Likely opportunities include repeated catalog indexing, repeated passive graph work, duplicate Studio evaluations and reconstructing unchanged contributions for every candidate. Implement the smallest measured improvement. Keep any cache bounded and scoped to immutable inputs with explicit invalidation. Cover snapshot changes, quality, level, supports, tree choices, inventory instances, inactive sets, conditions, enemy, cost state, time window and protected goals at the appropriate layer. Do not use a build ID alone as a cache key.

Compare optimized and cold full results after every edit in a seeded sequence, including edits that restore a prior state. Change catalog identity while reusing the same logical build ID. Check numerical values, ordering, reasons, legality, comparison decisions and trace. Verify that aborted or superseded calculations cannot overwrite a newer result. Investigate any repeatable slowdown in a common interaction. Report real measurements and the cost of new functionality separately.

## 9. Prove the upgrade

### Test from both directions

For every new mechanism, start with a failing test through the nearest real public boundary. Add an independently worked expected value, a held-out legal build, a negative control, a boundary or rounding case and an unsupported neighbor. Exercise at least one unseen class or gear combination beyond the example used during development. Pin the reason an excluded case remains excluded. Keep genuine historical differences visible.

- Derive expected arithmetic independently. Reusing production helpers or regenerating snapshots from the code under test proves reproducibility only. State tolerances by metric and unit before comparison. Check discrete values exactly. Test both sides of every cap and floor, including where displayed values round to the same number.
- Add deterministic generated and metamorphic tests. Reorder independent sources, toggle and restore a condition, change only an inactive item, remove a support, change one roll and reverse the edit. Persist seeds, provide single-case replay and reduce failures to small inputs. Include malformed saves, duplicate IDs, stale catalog records, unsupported variants and denied storage.
- Make at least one negative control fail for each of these deliberate test faults — applying a source twice, treating unknown as zero, skipping a requirement, changing event order, reusing a stale result or promoting a component to DPS. Keep the tests, remove all deliberate faults. Verify the guards themselves detect a wrong number with the correct unit.
- Reproduce prior legal witnesses by identity, including Skewer with Dialla's Desire if a new earlier support match appears. Audit all lost or changed profiles. If genuinely better evidence contradicts a frozen reference, preserve the reference, isolate the discrepancy and report the conflict. Never rewrite the expected result, broaden a tolerance or weaken a gate in order to pass.

### Run the actual checks

Use Node.js 22.18+ and pnpm from the app directory. Resolve the local toolchain before assuming a dependency is missing. The app and renderer have separate frozen lockfiles. Keep local QA output isolated. Record exact commands, exit codes, counts and any unavailable prerequisites. Read the current scripts before running them. Inspect the working diff and preserve pre-existing generated content before any command that writes files.

**Baseline and evidence checks.** Run the applicable checks before implementation and repeat after the relevant work. Capture the benchmark output separately from deterministic evidence.

```powershell
node --experimental-strip-types scripts/generate-poe2-component-columns.mjs --check
node --experimental-strip-types scripts/audit-poe2-phase33-skill-components.mjs --check-worklist
node --experimental-strip-types scripts/report-poe2-phase34-component-scenarios.mjs --check
node scripts/generate-poe2-persistent-stats.mjs --check
node --experimental-strip-types scripts/audit-poe2-phase34.mjs --check
node --experimental-strip-types scripts/diff-poe2-sources.mjs --pinned-baseline renderer/public/poe2
node scripts/test-poe2-phase34-generated.mjs --check
node scripts/report-poe2-phase34-reference.mjs --check
node scripts/report-poe2-phase34-witnesses.mjs --check
node --experimental-strip-types scripts/test-poe2-component-quality.mjs
node --experimental-strip-types --test "calculation-engine/test/poe2-component-*.test.ts"
node --test scripts/test-poe2-phase34-verifier.mjs
npm run poe2:benchmark-phase34
```

For reviewed rule changes, regenerate only the affected outputs following the validation guide. Respect the order of component columns, worklist, scenario evidence and inventory. Recheck all four. Preserve original key digests and denominators. Keep baseline capture flags out of routine verification. The captured whole-build comparator writes to its destination. For a separate run choose an unused filename under the validation directory with `--output=` and keep protected reports intact.

**Project and consumer checks.** Add the new tests to existing discovery paths or a documented runnable command. Run them explicitly. Run the following checks after the final source changes. The integration script also builds the production renderer and exercises isolated Edge workflows. Use a resolvable local Playwright module.

```powershell
npm run typecheck
npm run test:calculations
npm test
pnpm --dir renderer typecheck
pnpm --dir renderer build
npm run preflight
npm run poe2:check-independence
$env:PLAYWRIGHT_MODULE = 'playwright'
npm run verify:integration
node --experimental-strip-types scripts/test-poe2-component-scenarios.mjs
node scripts/test-poe2-phase34-encounter.mjs
```

Add browser coverage for the new paths at desktop and narrow widths, including 1,440 and 390 pixels. Exercise level-up and reload, first passive, missing-input resolution, the two swap orders, a resource-limited action, a pure DoT, a lethal-hit boundary, interaction protection and an unsupported import. Check that any visible headline, tooltip, trace and comparison agree. Inspect focus, overflow, contrast and the browser console. Keep captures and personal data out of changes.

**Strict readiness checks.** Run both commands in order, allowing the first to finish and recording its exit before the second. Run the second even if the first reports the known incomplete gate.

```powershell
node --experimental-strip-types scripts/verify-poe2-phase33.mjs --require-complete
node --experimental-strip-types scripts/verify-poe2-phase34.mjs --require-complete
```

These runs write shared evidence. Phase 3.4 invokes Phase 3.3 again. Inspect the fresh `phase33-rule-family-coverage.json`, `whole-build-typescript-report-phase3.4.json` and `phase34-verification.json` under `calculation-engine/poe2/validation/`. Check hashes, freshness, every child exit and every validation result. Do not assume every exit 1 is explained by the known blockers. Investigate any additional failure.

The reference report also records 205 unlinked legacy operations, 6,644 additional sources awaiting evidence, 137 support children and 3,881 additional Spirit evidence cases. Report current counters independently. Strict completion requires all five gates, true skill completion, no open completion gates, every required counter at zero, validated children, fresh evidence and successful strict exits. The parked work makes an incomplete strict result expected at this starting point.

Report two independent verdicts. **Upgrade acceptance** requires the player journeys above, measured new production behavior, preserved witnesses, green applicable regressions and no unexplained failures. Mark any unshipped required journey incomplete. **Project readiness** is the actual strict verifier result. A successful upgrade can coexist with a blocked project gate. Never suppress a failing exit or promote the project to Phase 4 in this assignment.

## 10. Finish with evidence a maintainer can use

Deliver the working source, focused tests, reusable player corpus, reviewed generated evidence where necessary, current renderer bundle and a concise dated handoff. Update the relevant guides for changed behavior, commands and limitations. Keep historical QA records intact. Add a short reproducible walkthrough with the exact builds and settings needed to see the new behavior.

Review the entire final diff, including staged changes, new files and generated outputs. Verify that unrelated work survived and that production does not import validation artifacts. Remove only temporary files you created for this task. Leave the following in the final answer.

1. **What a player can do now.** Demonstrate the Monk level-up, one resolved setup, one gear decision, one timed skill and one survival boundary. Give actual before and after values.
2. **What became reliable.** Show named-case counts for each starter stage, recovered or lost profiles, new legal witnesses, new conditional-only results, remaining unknowns and the exact reason for each changed verdict.
3. **What it cost.** Give before and after timings, memory and actual performance tradeoffs. Include how cached and fresh results were compared.
4. **What was verified.** List commands, exits, tests, UI checks, generated-file changes and paths to reproducible evidence. Separate passing regression checks, strict readiness and any environment blockers.
5. **What remains uncertain.** Give the three highest-impact remaining non-Spirit questions, the affected builds and the smallest observation that would settle each. State the Spirit pause and Phase 4 status.

If the task spans multiple sessions, maintain a short checkpoint with completed slices, tested revision, unresolved failures, exact next command and the next implementation step. Continue while actionable work remains. Never call the upgrade complete because the report got longer or because more rows now return a number. The final test is whether a player can make a better decision, inspect the reason and reproduce it after reopening the app.
