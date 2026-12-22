# Phase 3.4 review

## December 22, 2026 · INCOMPLETE — BLOCKED

**44 of the 2,329 source groups at the first checkpoint remain open.** The owner asked to reach at most 100, save the hardest cases for later and park Spirit research. That target is met. The original strict skill, support and Spirit gate remains open and **Phase 4 stays closed**. Unknown costs and unsupported sustained DPS still prevent dependent comparisons.

Of the 2,285 groups addressed in this pass, **2,279 have standalone numerical scenarios** that require explicit inputs and confirmation of their conditions. Three use previously implemented support-count rules and three have verified display-only reasons. The scenario count measures component coverage. Automatic build application, DPS, eligibility and rankings each need separate evidence.

[Source decisions and module totals](PHASE34-CONTINUATION.md) · [All 44 follow-up cases](PHASE34-REMAINING.md) · [Machine-readable scenario evidence](phase34-component-scenarios.json)

[Reproduction commands](README.md) · [Command exits](phase34-commands.json) · [Strict results](phase34-verification.json) · [Original five gates](phase33-rule-family-coverage.json)

### Measured change

| Measure | [Baseline at 3fc236c2](phase34-baseline.json) | This checkout |
| --- | ---: | ---: |
| Strict unresolved source groups | 2,476 | 44 |
| Compact worklist including delivery context | 2,644 | 211 |
| Eligible hit gems / sets / profiles | 73 / 89 / 6,820 | 74 / 91 / 7,137 |
| Eligible DPS gems including innate / sets / profiles | 57 / 64 / 4,795 | 57 / 64 / 4,875 |
| Strict legal manually cast DPS gems / representative profiles | 50 / 114 | 50 / 114 |
| Support identities / DPS witnesses / hit witnesses | 101 / 69 / 32 | 101 / 69 / 32 |
| Missing original Spirit rows / total | 680 / 3,616 | 680 / 3,616 |
| Required gates passing | 4 / 5 | 4 / 5 |

The [extended sweep](phase34-witnesses.json) repeated 121,400 scenarios over 1,147 stat sets against the [preserved profiles](phase34-witnesses-baseline.json). `Metadata/Items/Gem/SkillGemSiegeCascade` is the one new hit identity. Its bolt and explosion account for 237 additional hit profiles. `Metadata/Items/Gems/SkillGemArmourBreaker` adds 80 hit and 80 DPS profiles at qualities 10 and 20 across 40 levels. No identities were lost. Every previous DPS and support profile retained its numerical value. The 50 manually cast IDs exclude seven innate identities.

The new quality result also gives Dialla’s Desire another working pairing. With Armour Breaker the DPS changes from 2.191971 to 2.465968. An initial first-match scan displaced Skewer. The support audit now measures further candidates whenever the first success differs from the recorded pairing. It requires a fresh eligible result and records the alternative separately. Neither the saved numerical value nor the old pairing grants runtime permission.

At the intermediate checkpoint, the [worklist](phase33-skill-worklist.json) contained 2,329 unresolved groups and 167 separate delivery contexts. The strict count now contains 16 unreviewed groups, three unreviewed supports, two alternate-quality groups and 23 hit-only groups without sustained DPS. Of the first 21, six are reservation modifiers and 15 need further evidence on units, flags and behavior. The compact worklist still includes the 157 delivery contexts and ten supported delivery contexts. The 680 original missing Spirit costs are a separate row-level measure.

The [continuation audit](../../../scripts/report-poe2-phase34-component-scenarios.mjs) holds the original key digest and 102,762 occurrences fixed. It reconciles 100,484 numerical scenario occurrences in 14 domains, three conditional level occurrences, 960 display-only occurrences and 1,315 unresolved occurrences. It reproduces 28,721 numerical quality rows at 1%, 10% and 20%. The audit rejects orphaned rows, overlapping dispatch, inconsistent coverage across levels, unexplained zero samples, invalid parameters and stale evidence.

### What the calculator now does

| Input or operation | Numerical evidence and boundary |
| --- | --- |
| Conditional hits | Static, normal and additional quality use the selected component and exact stat tuple. The immobilised 100% modifier changes 1,000 to 2,000. An unknown condition blocks that hit and preserves Life. Other supported checks cover burning, heavy stun, broken armour and unique targets. A display flag alone grants nothing. |
| Siege Cascade and Repulsion | With the first crossbow at level 1 and quality 20 the bolt changes from 3.15 to 8.925, and the explosion from 13.65 to 32.55. Repulsion's alternate quality 17 supplies 17% on its shockwave. The two Siege results stay separate because overlap and sustained reloads are unresolved. |
| Conversion and gain | Shattering Spite splits one original physical range into 40% fire, 40% lightning and 20% physical. Gain reads the post-conversion pools once. Duplicate destinations, overflow and unsupported maximum-endpoint scaling have guards. Arbitrary chains are outside this implementation. |
| Delivery and recovery | A lawful 1,000 per hit at two uses per second produces 2,000, 6,000 or 10,000 scenario DPS at one, three or five hits per use. The delivery limit belongs to the selected scenario. Flash Grenade has an 850 ms fuse and a separate 4.191 s quality-20 recharge. |
| Triggers and population | A 1,000 ms child total, 25 Energy per block and 11 blocks give two threshold crossings with 75 left over. Crossings alone do not establish actual child executions. Raging Spirits and Spirits of Solerai use separate per-cast, simultaneous population and lifetime limits. The generator checks 720 positional values over 18 sets. |
| Effect windows | Contagion and Essence Drain use 80 exact level rows. The scenario assumes one equal-strength nonstacking debuff and merges overlapping intervals. Decay stays separate. A two-stage Flameblast example scales 7–11 by 2.5 to 17.5–27.5 before rounding. One applied Poisonburst Arrow poison at quality 20 and a supplied base 100/s gives 440 over four seconds. Full ailment refresh and channel costs remain unverified. |
| Passive variants | A connected Gemling path through 55582 and 60287 changes Arc's expected hit from 11.445 to 20.71 on the Intelligence choice. Strength and Dexterity leave it unchanged. An ambiguous choice is rejected. |
| Base action limits | 101 groups covering 8,481 occurrences now evaluate event intervals, lockouts, delays, duration limits, charge scaling, Rage grace, Glory thresholds and projectile prohibitions. Ball Lightning gives five opportunities in [0, 1,000) ms with the first at 0. Ancestral Cry needs one more Glory at 99. Cluster Grenade prevents three proposed forks. These limits are independent of actual hits, resource generation and sustained rate. |
| Post-hit Armour break | The selected level of Armour Breaker, Armour Piercing Rounds and Resonating Shield supplies one of 120 exact amounts. Quality affects the break after the hit. The level-one Armour Breaker amount goes from 3 to 3.6 at quality 20, then 5.4 with Armour Demolisher I or 6.12 with Armour Demolisher II. The initial hit stays at 4.2 with the first mace against zero evasion and armour. These are pre-rounding break amounts. Later hits and Uruk's Smelting's separate damage-taken debuff remain unresolved. |
| Selected skill or support | Open **Explore component formulas** on a Skills card or expand the gem under Character → Calculations. At 20% quality Self Sacrifice recovers 660 Life over four seconds for 200 Life sacrificed. At level 1, 20% quality changes Barrage’s repeat penalty from 50% to 45% and the Detonating Arrow stage cap from four to five. |
| Dual wield and sockets | Skewer checks both weapon orders and active sets. Zero-socket skills reject unsupported links. A part or metadata change invalidates local formula inputs. These restrictions also apply to selected build components. |

The shared adapter feeds the independent TypeScript engine. The Calculations view exposes source and timing details and editable component scenarios. Scenario inputs stay in the session. A component estimate never establishes an eligible whole-skill upgrade by itself.

### Validation and limits

The cross-product test exposed an unreviewed Armour Breaker quality line. It now passes at both quality boundaries. The [additional controls](../../../scripts/test-poe2-phase34-verifier.mjs) also check two weapon orders for Boneshatter, Engage, Viper Strike and Viper’s Bite, plus incompatible off-hands. Level 1 of Boneshatter and Viper’s Bite lacks a normalized multiplier. Both stay unavailable at that level. Their explicit second rows calculate. No default or interpolated value was assumed.

The same controls check 1,717 item bases at 0 and 20 quality (3,434 reads), including physical endpoints, timing and critical chance for 432 weapons. They compare 404 unique records to their catalogued parent bases. These are isolated base properties. They do not establish affix applicability or complete legality for all variants.

- [Generated checks](phase34-generated.json) used seed 340001, all 10 released classes at levels 1–100 and 10 strata per class and level. The 10,000 legal inputs used seven active identities, all five damage types, both active sets, 21 passive variant cases and 1,220 exact-capacity cases. All 4,220 deliberately invalid changes were caught, with zero unexpected unavailability or exceptions. Those changes covered 1,000 wrong weapons, 1,000 invalid levels, 1,000 incompatible supports and 1,220 over-reservations. An additional 1,600 unique inputs crossed all combinations of class, ten levels, active set, quality, Heavy Swing enabled or absent, and Life roll. Every pair across those six dimensions was exercised. That brings the total to 11,600 legal builds. This does not exhaust all skill and item pairs.
- [Held-out tests](../../../scripts/test-poe2-phase34-verifier.mjs) use a level 28 Duelist, a second crossbow, level 2 Siege Cascade and quality 13. Immobilisation changes 5.775 to 13.125. Changing a Life roll from 14 to 17 adds three Life without changing the hit. The inactive mace has no effect. With the second mace, disabling Heavy Swing on level 2 Armour Breaker changes 11.025 to 8.4. The underqualified Duelist fails Arc. The Druid passes with 14.715. Level 20 and 40 Arc at quality 0 and 20 use means of 308 and 4,124.5 before 9% critical expectation. Removing the Intelligence focus rejects the high-level skill.
- [Pinned component checks](phase34-reference.json) matched 250 numeric values at zero delta. The action-limit section checks all 214 static terms against raw RePoE values. The PoB2 export provided 108 numeric constants and 34 corresponding flags. The other 72 entries are listed as unmatched. The numeric comparisons include all 120 Armour break levels and the three quality coefficients. They share source data and provide no independent game observations. The [historical report](whole-build-typescript-report-phase3.4.json) retains the same fixture comparisons as the baseline, with 42 matches, 48 differences (35 conditional and 13 unsupported), 10 unavailable and 160 non-comparable. Resource and resistance differences remain open. Two provisional historical Archmage differences are tracked separately.
- The [machine inventory](phase34-inventory.json) reconciles 251,925 occurrences across 1,398 gems, 1,695 definitions, 1,973 sets, 48,587 levels and 3,293 shapes. The original item and passive audit reconciles 12,283 occurrences. The wider inventory includes 1,870 bases, 490 uniques, 3,108 modifiers, 5,592 nodes, 318 augment identities and 568 item variants. Of 3,410 variant lines, 2,786 also occur in defaults. They must never be added twice. Membership checks alone cannot prove mechanics. There are still 205 legacy bindings without specific test links, 137 support-child shapes awaiting execution evidence and 6,644 additional records without complete mechanical proof.
- The offline diff compared 65,058 records with no drift. A controlled 850 to 820 ms fuse change correctly exited 1 and identified the evaluator and test. Source hashes and both lockfiles remain unchanged. The target is `poe2-1.0.0-hotfix9`. The pinned GGG 1.0.0, RePoE 1.0.0.2.8 and PoB2 0.26.0 identifiers do not independently establish exact hotfix equivalence.

### Command results

| Checks | Result |
| --- | --- |
| Application, calculation and recursive renderer tests | Exit 0 for each. 670, 526 and 581 passed respectively, with overlapping coverage. The focused component run passed 247 tests and the numerical and failure-control run passed 36 |
| Engine and renderer typechecks, tracked Vite build | Exit 0 for each. Vite reported directive and source map warnings. It also warned about the 1.41 MB main bundle and 2.15 MB on-demand component chunk (412 kB and 763 kB compressed) |
| Inventory, worklist, component columns and scenarios, source and capability audits, legal sweeps, item/passive verifier, independent engine check, historical comparison, benchmark | Exit 0 for each |
| Isolated Edge workflows, encounter and component QA | Exit 0. Twelve workflows, eight approved Doctor results, rejected comparisons, vault isolation, imports and round trips. Keyboard, reload, reduced motion and layout at 1,440 and 390 pixels |
| Skill completion, strict Phase 3.3 and strict Phase 3.4 | Exit 1 for each. The required skill, support and Spirit gate remains open. Additional Phase 3.4 evidence remains incomplete |

`item-and-passive-coverage`, `mixed-build-coverage`, `legality-and-dependency-closure` and `consumer-source-correctness` passed. `skill-support-spirit-coverage` failed and `skillCompletion.passed` is false. See [all commands and exits](phase34-commands.json) for the separate baseline and final checks. The final Phase 3.4 verifier invoked 15 subprocesses. Fourteen validated, including 231 selected component regressions, all 36 numerical and verifier controls and the 12 consumer workflows. The original strict Phase 3.3 command exited 1. The verifier checked the freshly regenerated matrix and rejected the open gate and outstanding evidence. The separate [quality sweep](../../../scripts/test-poe2-component-quality.mjs) exercised all 574,420 numerical rows at integer qualities 1–20. The command log records 41 zero exits and three nonzero exits for the current checks, including the previously recorded upstream check.

### Completion checklist

| Requirement | Decision for this review | Evidence still needed |
| --- | --- | --- |
| Inventory and drift | Pinned membership and unchanged-snapshot checks pass | A reviewed disposition and targeted comparison for each future source change |
| Shared mathematics | Implemented for the recorded components | Full ordering and interaction tests before rolling more standalone results into build totals |
| Bulk coverage | Owner’s target met, strict completion open | [44 unresolved groups](PHASE34-REMAINING.md) and the separate delivery contexts |
| Skills and supports | Minimums and retained profiles pass | Sustained rate and dependent cost evidence for hit-only cases |
| Spirit | Parked and still blocking | The original 680 unknown rows and 3,881 additional cases missing a base, parent or context |
| Advanced mechanics | Partial | Actor and trigger execution, channel costs, repeated effects, ordering and overlap |
| Dynamic behavior | Selected legal and illegal cases pass | Further unseen combinations before extending automatic scoring |
| Numerical validation | Generated and pinned checks pass | Additional independent observations for unproven mechanics and 48 historical differences |
| Original gates | Four pass, one open | Skill, support and Spirit coverage |
| Integrated delivery | Incomplete | The strict verifiers must pass without skipping or weakening any mandatory check |

The owner’s threshold applies only to the outstanding component worklist. It does not waive strict verification or establish readiness for a release. The [command evidence](phase34-commands.json) separates test counts, baseline checks, retries and exit codes.

### Performance

The [benchmark](phase34-benchmarks.json) used Node 24.24.0 on Windows and the same 16 Warrior candidates. The cross-revision digest matched on every pre-existing field and diagnostic. The new `armourBreak` and `componentSelections` inputs have no baseline counterparts. The fresh-catalog equality assertions and separate full digest include both. A fresh graph of roots and allocated nodes avoids indexing the entire tree on each legality check. Tests compared fresh catalogs and changes to source version, equipment, quality, supports, passives, weapon set and encounter.

| Operation | Samples / warmup | Before median / p95 ms | After median / p95 ms |
| --- | ---: | ---: | ---: |
| Cold catalog | 3 / 0 | 330.96 / 350.84 | 256.69 / 278.70 |
| Warm legality index | 40 / 5 | 9.96 / 13.33 | 0.002 / 0.004 |
| Repeated build | 100 / 10 | 20.22 / 26.07 | 2.01 / 2.59 |
| Changed level | 100 / 10 | 22.79 / 42.19 | 2.16 / 3.00 |
| Batch of 16 | 12 / 2 | 312.05 / 325.09 | 31.48 / 36.26 |

Batch throughput rose from 51.79 to 504.57 candidates/s. First build time went from 58.34 to 30.96 ms. Peak RSS went from 942,588 to 781,116 KiB. Other checks ran concurrently. Cold-load variation and single observations are too noisy for release thresholds.

### Remaining engineering and evidence

The [case register](PHASE34-REMAINING.md) lists the unresolved groups, source IDs and next tests. These broader checks are also required for automatic build application and advanced mechanics. They overlap the inventory and must not be added to the count of 44.

| Exact source or dependency | Smallest discriminating check and affected result |
| --- | --- |
| `display_skill_hits_with_both_weapons_when_dual_wielding` with `active_skill_damage_+%_final_while_dual_wielding` | Check each remaining selected attack component with two legal weapons whose ranges do not overlap. Compare single-hand and dual hits and swap hands against the same target. Record damage and event times to separate per-hand multipliers from attack cadence. The Skewer profile and earlier restricted profiles establish only the tested contexts. |
| `base_number_of_projectiles`, `projectiles_return`, `crossbow_barrage_uses_manual_cooldown_each_time` | Component formulas establish separate caps and prohibitions. Change one legal additional-projectile or return effect on the same component. Record projectile count, cooldown charges, hits on one isolated target and the first return on a second target. Counts, overlap and repeat delivery affect damage per use and DPS. |
| `active_skill_generates_mp_%_glory_per_attack_hit`, `attack_speed_modifiers_apply_to_over_time_cost` | Glory thresholds and gain formulas require supplied event counts. Measure generation on one target of known power. Measure one fixed-duration channel at two attack speeds with no regeneration. These determine sustainable actions and resource-limited rates. |
| `BoneshatterPlayer` and `VipersBitePlayer`, level 1 | The pinned level records omit damage scaling. The Boneshatter reference also omits the multiplier. A matching record of the level-one weapon percentage or isolated unmodified strike endpoints with a known weapon is needed before enabling those hit values. |
| Triggered children, channel stages, ailments and chained conversion | Compare one eligible child against two with fixed cast delays and record actual activations, costs and cooldown windows. For ailments apply one then two known magnitudes at separate times and record expiry. For a conversion chain isolate one physical range and change one destination at a time. Implement verified ordering, actor scope and recursion guards before admitting these totals. |

### Parked Spirit evidence

The [original grant table](PHASE34-INVENTORY.md#original-spirit-grants) gives every exact ID and owner. All 17 remain unknown for levels 1–40. The 49-gem audit retains 568 explicit, 80 socket-configured and 2,288 other verified rows (680 nonpersistent, 1,528 support-only, 80 parent-accounted). There were zero runtime cost disagreements and zero mismatches in 2,400 minion cases.

The [expanded report](phase34-spirit.json) covers 294 stat sets. Additional rows contain 2,399 active explicit bases, 33 support-base values, 400 needing entity or count context and 3,481 missing base or parent facts across 78 grants and 88 sets. Several sets can share a payer. Do not sum these into independent charges.

The pinned tree, RePoE tables and PoB2 exports do not supply a verified `GrantedEffectsPerLevel.SpiritReservation` and payer rule for these grants. [Source investigation and minimum observation](../../../docs/PHASE33-SPIRIT-SOURCE-EVIDENCE.md) records the one-grant before/after test at two capacities, followed by socket, count and level checks. Unknown affordability still blocks dependent ranking. Independent work can proceed.

## Progress ledger for December 22, 2026

- Started on main at 3f23197f with an untracked implementation prompt. Fast-forwarded to the verified upstream 3fc236c2. The [baseline](phase34-baseline.json) preserves source hashes, active and support profiles and the original Spirit denominator.
- The original skill check exited 1 with 2,476 groups and 680 missing costs. The historical comparison produced 42 matches, 48 differences, 10 unavailable and 160 non-comparable. Temporary archive line endings changed reference hashes during baseline setup. Rechecked against the original bytes without relaxing the guards.
- Batch 1 implemented exact conditional hit sources. The focused hit suite passed. The strict skill check retained 50 active and 101 support identities with 2,469 remaining groups. Tree legality now indexes the allocated subgraph and roots. The benchmark compared complete results including diagnostics.
- The [inventory](PHASE34-INVENTORY.md) records the next source groups and original grant IDs. The expanded Spirit audit uncovered 3,481 level rows with missing base or parent evidence outside the 49-gem inventory. They require separate review.
- Timing, physical splits, energy and summon scenarios reduced the count to 2,440. The new generator checks 720 positional values. The energy and population handlers have 1,423 and 360 source occurrences. A mixed build exposed an overbroad persistent effect diagnostic. After narrowing it to the actor, 1,220 exact-capacity builds retained player eligibility and removing their reward rejected all 1,220.
- The 10,000 legal cases and 4,220 invalid mutations passed. Thirteen pinned component values matched the development reference. Both typechecks passed after specifying the possibly absent radius. Phase 4 remains closed.
- Channel, debuff and poison windows reduced the unresolved count to 2,434 and increased the pinned comparisons to 19. The extended eligibility sweep confirmed all 4,795 DPS and 101 support profiles. The owner deferred further Spirit investigation.
- Tested new Duelist and Druid combinations and extended the offline diff to flag affected hit and DPS identities, units and hashes. The first Duelist Arc test correctly failed its Intelligence requirement. The legal Druid and the underqualified Duelist are both retained as controls.
- Added 13 action-limit operations, reducing the unresolved count to 2,333. Verified all 214 static terms at the source and exercised every matched row. A transient browser timeout occurred while measuring the outgoing Crafting panel. The test now scopes saved cards to the destination vault and waits for visibility after each resize.
- The additional 1,600-build sweep exposed the quality defect. Armour break and its linked support now account for four more groups, leaving 2,329. The larger comparison covers 250 numeric values. After replacing the obsolete run, the final browser fixture also needed the saved item arrays. Both viewports passed after correcting that fixture.
- Remeasured the previous Skewer pairing with Dialla’s Desire at 7.405125 and 8.544375 DPS. The extended sweep found 80 new DPS profiles and 317 new hit profiles. All 4,795 prior DPS profiles and 101 prior support representatives retained their values.
- The owner set a target of at most 100 unresolved groups. [The continuation](PHASE34-CONTINUATION.md) reached 44 with no denominator change. The 167 delivery contexts and original Spirit cost gaps remain visible. The 2,279 scenarios run in the live UI and cover 904 domain and operation pairs. Controls also verify every previously open conditional-level rule and display exclusion.
- The all-level replay caught a Power Siphon cap error. The pinned tests now check the partial chance at level 2, the transition at 20% quality and the level 40 cap. The same review corrected signed modifiers, Demon Magus cost units, the per-Power scope of Siphon Elements and the Surrounded use restriction. The complete affected suites were run again.
- The tracked renderer was rebuilt. The bundle references resolve locally. A plain Git whitespace check reports five two-space lines inside generated third-party CSS strings in the renamed main bundle. Their bytes and positions match the baseline. The rename-aware check with `--find-renames=20%` and the authored-source checks pass. The generated bundle was left as produced by Vite.

## PR #23 review follow-up

See [all twelve review fixes and their verification](PHASE34-PR23-REVIEW-FIXES.md). The later local review checkpoint preserves the original phase gates and includes the stronger quality-composition, exact average-hit profile and pinned source-diff controls. The historical figures above describe the original PR checkpoint.
