# Phase 3.4 continuation

## Owner decision on 22 December 2026

The owner set a target of **100 or fewer unresolved source groups** for this pass and asked to leave unusually rare or difficult cases for later. Spirit reservation research is parked separately. The engine continues to block missing reservation costs. The owner's practical target does not change the original five gates or the Phase 4 readiness criteria.

The count uses the existing strict skill-completion definition on the same pinned inputs. A source group can span many gems, skill parts and level rows. The delivery-context rows, missing Spirit cost rows and unresolved skill groups have different denominators and are reported separately. Any reservation-related modifiers in the original 2,329 still count if unresolved.

## Result against the owner’s target

**44 groups remain, spanning 1,315 occurrences.** The [remaining-case register](PHASE34-REMAINING.md) records the exact stat sets, tuples, affected quantities, missing fact and smallest useful observation for each group. There are 23 cases where a hit can be evaluated but sustained DPS depends on further evidence, 15 unusual or conflicting cases and six parked reservation modifiers. No cost was invented to meet the target. The separate [17 unresolved Spirit grants](PHASE34-INVENTORY.md#original-spirit-grants) still block affected builds.

| Disposition of the starting groups | Groups | Occurrences | What the evidence supports |
| --- | ---: | ---: | --- |
| Standalone numerical scenario | 2,279 | 100,484 | Confirm the stated condition, provide eligible inputs and inspect one component. |
| Existing support-count rule | 3 | 3 | Uhtred’s Exodus grants 3 levels with no other support. Omen grants 2 with one other support. Augury grants 2 with two others. Other known counts through three give zero. Unknown counts stay unavailable. |
| Display only | 3 | 960 | Two placeholder groups truncate to zero across the supported quality range. The third shows monster categories in the game interface. |
| Open | 44 | 1,315 | All 44 still count against the mandatory gate. |
| **Total** | **2,329** | **102,762** | The 167 delivery-context groups are separate. The resulting compact worklist has 211 entries. |

### How to reproduce the result

1. Run the [validation commands](README.md) in order. The [scenario audit](../../../scripts/report-poe2-phase34-component-scenarios.mjs) reconstructs the earlier dispositions for the same exact owners and levels. A SHA-256 comparison binds all 2,329 prior keys and their membership counts. It rejects an orphan, conflicting evidence across levels of a key, duplicate matches, invalid parameters and stale generated files.
2. Review [phase34-component-scenarios.json](phase34-component-scenarios.json). Each group links to a family in the [inventory](phase34-inventory.json). The report retains sample inputs, units and numerical outputs. The evaluation hash covers all selected occurrences. The 904 domain and operation pairs count distinct names within each module. Several names share arithmetic.
3. Inspect a gem under **Skills → Explore component formulas** or the selected build in **Character → Calculations**. The renderer loads the local formulas on demand. The preview may expose a child definition separate from the visible gem part. A different preview leaves the saved selection unchanged. An unspecified condition yields no calculation and a false condition leaves the term inactive.
4. Check quality handling against the [unit tests](../../test/poe2-component-units.test.ts). The audit checked all 28,721 numerical quality occurrences at 1%, 10% and 20%. A [separate exhaustive check](../../../scripts/test-poe2-component-quality.mjs) then ran all integer qualities from 1 through 20, with 574,420 successful evaluations across 179 domain and operation pairs. It checks that each row still resolves in the expected domain. The strict audit also checked 52,441 zero-quality lines and omission of 19,440 additional-quality lines when disabled. These totals overlap. Their denominators differ from the number of groups.
5. Review each numerical family before promoting any scenario into a build result. The computed samples verify dispatch, units shown and finite evaluation. They are not independent in-game observations. Seventeen groups spanning 649 occurrences have zero sample outputs. The [evidence checks](../../../scripts/poe2-phase34-evidence.mjs) require an explicit prevention flag or 100% damage reduction, a positive input and the expected operation. Examples include prevented events, disabled damage and waived costs. Separate expected-value fixtures and the legal build sweeps cover selected interactions.

### Scenario coverage by module

| Rule module | Groups | Occurrences | Example scope |
| --- | ---: | ---: | --- |
| [Actors](../components/actors.ts) | 346 | 12,931 | Minions, companions, summon limits, Remnants and Energy |
| [Ailments](../components/ailment.ts) | 349 | 13,062 | Exposure, buildup, thresholds, debuff scaling and application chance |
| [Benefits](../components/benefits.ts) | 20 | 815 | Linked rewards and conversions between resources |
| [Events](../components/events.ts) | 50 | 1,433 | Trigger restrictions, supported uses and companion state |
| [Exchange](../components/exchange.ts) | 88 | 3,935 | Damage gains, conversion, staged triggers and follow-up hits |
| [Impact](../components/impact.ts) | 177 | 9,519 | Hit ranges, conditional damage, critical rolls, transfer and caps |
| [Limits](../components/limits.ts) | 208 | 10,977 | Counts, geometry, thresholds and additional capacity |
| [Resources](../components/resource.ts) | 317 | 12,989 | Recovery, costs, defences, charge gain and retention |
| [Sequences](../components/sequences.ts) | 69 | 5,360 | Spending, storage and ordering of successive effects |
| [Status](../components/status.ts) | 23 | 1,084 | Status changes and recovery conditions |
| [Tempo](../components/tempo.ts) | 113 | 5,595 | Action rates, cooldown recovery and timing restrictions |
| [Timing](../components/timing.ts) | 308 | 12,488 | Durations, windows, periodic effects and stage thresholds |
| [Trajectories](../components/trajectories.ts) | 199 | 10,282 | Projectiles, reloads, distances and hit limits |
| [Triggers](../components/triggers.ts) | 12 | 14 | Trigger conditions and bounded events |

### Source decisions and remaining caveats

The local [RePoE export](../../../data-sources/poe2/skills/raw/skills.json), [skill provenance](../../../data-sources/poe2/skills/provenance.json) and [keyword definitions](../../../data-sources/poe2/theory/raw/keywords.json) establish the pinned values and source identities. The exporter verifies the selected level and the exact layout. The [source register](../../../docs/POE2-SOURCES.md) explains patch differences. The external links below are development cross-checks. The runtime remains offline and uses independent TypeScript.

- **Quality and signs.** The engine truncates each quality contribution toward zero before converting units. When a formula requires a total, the selected level and matching adjustment combine once. At level 1, [Demon Magus](https://poe2db.tw/us/Demon_Magus) changes a cost of 100 to 50, then to 40 with 20% additional quality. [Barrage](https://poe2db.tw/us/Barrage) changes a 50% penalty to 45% at 20 quality. [Holyflame Link](https://poe2db.tw/us/Holyflame_Link) has a positive signed adjustment to a negative damage-taken modifier. [Runic Reprieve](https://poe2db.tw/us/Runic_Reprieve) takes 23 of a 100-damage blocked hit in the enhanced level-one example.
- **Chance and caps.** [Siphon Elements](https://poe2db.tw/us/Siphon_Elements) scales only its Cold chance per Power. [Wing Blast](https://poe2db.tw/us/Wing_Blast) explicitly uses [Surpassing Chance](https://poe2db.tw/us/Surpassing_Chance), which can yield more than one expected event. [Power Siphon](https://poe2db.tw/us/Power_Siphon) grants at most one extra Charge. The pinned level-2 chance is 4%. At 20 quality the totals at levels 23 and 24 are 98% and a capped 100%. [Lingering Illusion](https://poe2db.tw/us/Lingering_Illusion) also uses an ordinary additional roll.
- **Stages and timing.** [Detonating Arrow](https://poe2db.tw/us/Detonating_Arrow) has four base stages plus one at 20 quality. [Attrition](https://poe2db.tw/us/Attrition) advances its hit bonus every two seconds despite the older per-second stat name. Its separate Culling Strike threshold is 40 seconds at pinned level 1 and 35 at quality 20. [Trinity](https://poe2db.tw/us/Trinity) uses the affinity threshold and a 15% speed contribution at quality 20. [Skewer](https://poe2db.tw/us/Skewer) has separate weapon hits. Both hand orders and incompatible weapons have controls.
- **Costs and state.** [Pyromantic Pact](https://poe2db.tw/Pyromantic_Pact) and [Archmage](https://poe2db.tw/us/Archmage) use ten-thousandths of maximum Mana for their additional cost terms. For [Desperation](https://poe2db.tw/us/Desperation) and Defy, the Surrounded condition permits a use despite a Mana shortfall. Actual payment remains separate. [Broken Stance](https://poe2db.tw/us/Broken_Stance) applies to subsequent hits. [Plague Bearer](https://poe2db.tw/us/Plague_Bearer) uses explicit storage and supplied inputs.
- **Rolls.** Damage ranges use an explicit uniform mean before rounding. Lucky expectations require the appropriate roll input. [Bifurcated Critical Hits](https://poe2db.tw/us/Bifurcated_Critical_Hits) applies the critical bonus twice on two successes. [Only Minimum or Maximum Damage](https://poe2db.tw/us/Only_Minimum_or_Maximum_Damage) has discrete endpoints.
- **Limit of the evidence.** The 44 remaining groups, unsupported automatic interactions and delivery contexts are still visible. A scenario alone cannot establish target eligibility, costs, repeat frequency, complete skill DPS or an upgrade ranking. The original strict contract remains in force.

## Progress ledger

The [first checkpoint](PHASE34-FINAL-REVIEW.md#progress-ledger-for-december-22-2026) recorded 2,329 unresolved source groups and 167 separate delivery contexts. The table records the work outstanding at each step.

| Batch | Evidence | Open work at that checkpoint |
| --- | --- | --- |
| Source coordinates | The positional export reconciled all 48,587 component levels and 203,338 non-reservation lines. It found 1,920 terms stored as constants and 410 named level terms. The other raw fields use positional joins. | Bind the exact source layout, reject mutated catalogues and verify generated outputs against the frozen inputs. |
| Selected components | The adapter passes gem, definition, stat set, level, quality and advanced quality selection to an isolated scenario view. The first integrated worklist returned 945 remaining groups. | This initial count includes mappings under review. Check every selected level against its own description and effective quality. |
| Damage exchange | Nine focused tests cover conversion, gain from pools, staged hits, subsequent hits and bounded windows. Exact ID mappings cover 88 groups. | Whole-skill integration and support interactions need separate evidence. |
| Dual wield | The Skewer checks exercise both weapon orders, incompatible hands and active weapon sets. | Repeat with the full cross-product checks. |
| Timing and actor review | All 308 timing groups now use explicit tuples. The engine type check and 133 focused checks passed. The integrated worklist fell to 521. | Confirm ordinary versus Surpassing chances. Cover 314 active, 176 support, eight alternate-quality and 23 hit-only groups. |
| Trigger, geometry and visibility | 141 focused tests passed with 402 groups open. Ordinary chance rolls cap at one success while explicitly Surpassing rolls can repeat. | Verify exact source evidence and player-facing guards. |
| Sockets and companion state | The picker and selected calculations reject both zero-socket skills. Application and renderer type checks passed with 168 focused tests. 329 groups were open at this checkpoint. | Finish straightforward cases, verify counts again and record exact blockers. |
| Final source review | Reconciled 102,762 original occurrences. Checked signed quality changes, shortfalls, high-level charge caps and the independent scenario inputs. All 2,279 scenario groups have witnesses. | 44 groups remain. Preserve the separate 167 delivery contexts and outstanding costs. |

The scan originally paired the final unsupported level with a representative description from another level. The live comparison corrected that error. For instance, the level 40 temporal visage share is 128% and the level 20 share is 98%. The source snapshots were not changed.
