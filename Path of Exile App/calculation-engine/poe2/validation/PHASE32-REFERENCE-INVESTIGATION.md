# Phase 3.2 pinned-reference investigation

This note records the controlled numerical evidence in
[`reference-driven/phase32-reference-candidate.json`](reference-driven/phase32-reference-candidate.json)
and the independent Companion evaluation in
[`whole-build-typescript-report-phase3.2-reference-driven.json`](whole-build-typescript-report-phase3.2-reference-driven.json).
The captured expected values were produced by the staged, hash-verified PoB2 v0.26.0 reference before
the corresponding TypeScript corrections. The trace runner reads resolved PoB2 build context and
intermediate calculation tables without modifying the pinned archive or historical capture.

## Progression: separate class base, level, and attribute contributions

PoB2 source inspection: `src/Modules/CalcSetup.lua:960-983`, `src/Modules/CalcPerform.lua:701-718`,
`src/Modules/CalcDefence.lua:87-96`, and `src/Data/Misc.lua:292-295` in the pinned archive. The
resolved trace shows class base values and their additive sources before supported modifiers. In these
reward-free fixtures, the independent calculation is:

| Captured input | Base + level + attribute terms | PoB2 result | Companion `evaluateBuild` | Delta |
| --- | --- | ---: | ---: | ---: |
| Ranger 1, Str 7, Int 7 | Life `16 + 12 + 2×7`; Mana `30 + 4 + 2×7` | 42 / 48 | 42 / 48 | 0 / 0 |
| Ranger 80, Str 7, Int 7 | Life `16 + 12×80 + 2×7`; Mana `30 + 4×80 + 2×7` | 990 / 364 | 990 / 364 | 0 / 0 |
| Sorceress 1, Str 7, Int 15 | Life `16 + 12 + 2×7`; Mana `30 + 4 + 2×15` | 42 / 64 | 42 / 64 | 0 / 0 |

Accuracy is resolved from level, Dexterity, and item-local Accuracy. In the level-3 Warrior Skewer
case, `6×(3−1) + 6×7 + 18 = 72`; PoB2 and the Companion both expose 72. The 4 m distance modifier
applies to attack hit chance, not the character Accuracy total. A 250-Evasion target yields 52% hit
chance in the captured attack context.

The reward-only fixtures independently change one attribute at a time: Ranger Strength 7→12 changes
Life 42→52; Ranger Dexterity 15→20 changes Accuracy 90→120; Sorceress Intelligence 15→20 changes
Mana 64→74. A separate level-80 reward/penalty case resolves Fire −50, Cold −45, Lightning −45 and
Chaos 0. The reward inputs are explicit in both builds. The historical bare fixtures that expected
Life 65/Mana 50 at Ranger 1 and Life 1,061/Mana 382 at Ranger 80 remain preserved and are reported
separately; the explicit controlled PoB2 contexts establish 42/48 and 990/364 instead of supporting a
fixture-specific offset.

The TypeScript rules are registered as `progression.life`, `progression.mana`,
`campaign.permanent-rewards`, `defence.accuracy-evasion`, and `resistance.player` in `rules.ts`.
`progression.ts`, `campaign.ts`, and `calculations-adapter.ts` keep explicit reward state and dependent
attribute/resource uncertainty intact.

## Attack and spell fields: landed hit, activation, and sustained DPS

PoB2 offence outputs are not interchangeable. `CalcOffence.lua:4817-4833` assigns the output fields;
`CalcOffence.lua:2881-2937` computes attack rate and hit chance, and `:4058-4062` applies critical
expectation. In the captured Skewer case, `AverageHit` is the expected damage conditional on a landed
hit after critical expectation; `AverageDamage` is expected damage per activation after attack hit
chance; `TotalDPS = AverageDamage × Speed`. Thus `offence.averageHit` in the Companion maps to PoB2
`AverageDamage` for this scope, not to the similarly named PoB2 `AverageHit` field.

| Warrior 3, Skewer part 1, Shortsword rolls, ring, explicit enemy | PoB2 trace | Companion result | Delta |
| --- | ---: | ---: | ---: |
| Weapon raw affixes | Adds 2–5 Physical; adds 2–4 Fire; +18 Accuracy; 45% increased physical; 6% attack speed; 14% increased crit | Same normalized rolls, applied once | — |
| Target | Evasion 250; 4 m; Fire 20%, Cold 10%, Lightning 25%, Chaos 15% | Same explicit encounter | — |
| Weapon Accuracy / attack hit chance | 72 / 52% | 72 / 52% | 0 / 0 pp |
| Final physical / fire range before target resistance | 15–25 / 2–5 | 15–25 / 2–5 | 0 |
| Per-landed-hit expected damage / per-activation `AverageDamage` | 23.475792 / 12.20741184 | 23.475792 / 12.20741184 | < 2e−15 |
| Activation rate / `TotalDPS` | 1.148 / 14.01410879232 | 1.148 / 14.01410879232 | < 2e−15 |
| Critical chance / multiplier | 2.964% / 2.0× | 2.964% / 2.0× | < 1e−15 / 0 |

The trace confirms `23.475792 × 0.52 = 12.20741184` and
`12.20741184 × 1.148 = 14.01410879232`. The range comparison maps PoB2's selected final output
through the explicitly captured target resistance before comparing the Companion's pre-resistance
five-type ranges.

With compatible Heavy Swing, the Skewer damage, crit and hit chance remain the same; rate changes to
1.0332/s and DPS to 12.612697913088. Pinned PoB2 support data supplies 35% more Melee Physical Damage
and −10% speed. Skewer's Travel skill flags do not qualify it for the Melee-only damage modifier, but
the speed modifier applies. `calculations-adapter.ts` now preserves that flag distinction instead of
inferring eligibility from a broad tag.

| Power Siphon part 1, Sorceress | PoB2 `AverageHit` / `AverageDamage` | Rate | PoB2/Companion DPS |
| --- | ---: | ---: | ---: |
| Level 1, no support | 4.6 / 4.6 | 1.4285714285714/s | 6.5714285714286 |
| Level 1, Deliberation | 5.75 / 5.75 | 1.4285714285714/s | 8.2142857142857 |
| Level 2, no support | 6.325 / 6.325 | 1.4285714285714/s | 9.0357142857143 |

Power Siphon has 100% hit chance in these explicit spell scenarios, so `AverageHit` and
`AverageDamage` happen to be equal. Deliberation's supported 20% more hit-damage effect raises the
level-1 value from 4.6 to 5.75 without changing rate. The same-level candidate deltas are independently
captured and evaluated at the same character, tree, and encounter.

Relevant pinned source: `src/Modules/CalcOffence.lua:182-222,2881-2937,4058-4062,4817-4833`,
`src/Modules/CalcSetup.lua:978-983`, `src/Data/Misc.lua:292-297,334-338`, and
`src/Classes/Item.lua:2682-2683`. The exact RePoE skill ID/stat-set/level rows remain the production
source; no reference totals are imported into the engine. Corrections are in `engine.ts`,
`equipment.ts`, `calculations-adapter.ts`, and the `offence.hit-damage`, `offence.attack-rate`,
`offence.critical-expectation`, and `defence.accuracy-evasion` records in `rules.ts`.

## Equipment and incoming damage

The chosen Shortsword base comes from `src/Data/Bases/sword.lua:16-23`; PoB2 item attack-rate rounding
is in `src/Classes/Item.lua:2682-2683`. Companion item-local physical ranges and defense ratings are
rounded at the local item stage; already-rolled imports bypass local rolling. The manual/import fixture
compares nine numerical pairs, and a high-stat inactive second set produces no changes to the active
set's result.

| Warrior 10 real geared fixture | PoB2 | Companion | Delta |
| --- | ---: | ---: | ---: |
| Armour / Evasion / Energy Shield | 79 / 25 / 19 | 79 / 25 / 19 | 0 / 0 / 0 |
| Physical hit 100 → damage taken | 100 → 93 | 100 → 93 | 0 |
| Physical hit 1000 → damage taken | 1000 → 992 | 1000 → 992 | 0 |
| Fire hit 100 at 10% resistance → taken | 100 → 90 | 100 → 90 | 0 |
| Enemy Accuracy 100 → incoming chance to hit | 100 → 94% | 100 → 94% | 0 pp |

`CalcDefence.lua:37-69,442-459` supplies the pinned hit/Armour logic. The size-dependent results
confirm that the same 79 Armour is applied separately to each explicit physical hit and that damage
is rounded after mitigation. `equipment.ts` resolves per-item ratings first; `engine.ts` applies
the supported hit formula and final rounding. Routing, avoidance, block, guard and recovery remain
outside the compared calculation.

## Legality, reservations, and historical comparison

The new `build-legality.ts` path evaluates source equipment and gem requirements, active set and
support compatibility, connected passive allocations against a known budget, and exact persistent
reservation inputs. The verifier admits the captured legal Skewer and Power Siphon configurations;
it keeps unmet weapon requirements, over-budget/disconnected trees, unresolved support levels,
inactive selected skills, incompatible supports and Spirit over-reservation illegal or unknown. The
level-50 Warrior reward fixture has three explicit real Spirit rewards: 100 capacity, Herald of Ash
level 1 reserves 30, and 70 remains.

The original historical comparator is run separately and its current counts and row-level explanations
are recorded in `phase31-discrepancy-ledger.json` and `README.md`. It keeps missing historical reward,
item, and passive inputs visible. The new 29-fixture controlled corpus does not overwrite that capture.
