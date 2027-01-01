# Calculation upgrade · December 30, 2026

Base `3179e492e7b66283db382b817098ea8f361a46b4` on `feature/poe2-calculation-upgrade`.
The working tree includes the rebuilt renderer. Production still uses the independent TypeScript
provider. No save migration, data refresh, live service, installer or personal character was used.
Game data is 1.0.0 Hotfix 9 (`5fd57bd592f1d08a9768e3283aa14ba7fbc71511`).
Tree data is 1.0.0 (`73854d1d3484e99dac5a4f82f3b6e0ab9ee45c18`).

**Upgrade acceptance is incomplete on the installed catalog.** All requested player journeys
ran successfully. Eight required evidence commands still fail on the source differences
present at the starting revision. The exact historical inputs pass their own checks.

**Project readiness is blocked.** Both ordered strict commands exited 1. The latest fresh
matrix passes four of five gates. Skill completion is false and `skill-support-spirit-coverage`
is open. The dated [verification record](../calculation-engine/poe2/validation/player-verification-2026-12-30.json)
contains the full new Phase 3.4 verifier report, including failed children.

## Reproduce the decisions

Use the [player walkthrough](PLAYER-DECISIONS.md) and the [validation commands](../calculation-engine/poe2/validation/README.md).
The [starting](../calculation-engine/poe2/validation/player-start-3179e492.json) and
[updated](../calculation-engine/poe2/validation/player-results-2026-12-30.json) records preserve
all 30 identities, raw values, eligibility, runtime status and reasons after save validation.
Each cell counts eligible kits before → after with set 1, no supports, zero penalty and zero enemy resistance.

| Saved state | Life | Cold | Spirit remaining | Expected hit | Hit DPS |
| --- | ---: | ---: | ---: | ---: | ---: |
| Level 1 | 27 → 30 | 27 → 30 | 27 → 30 | 2 → 2 | 0 → 0 |
| Edited to 2 | 0 → 30 | 0 → 30 | 0 → 30 | 0 → 2 | 0 → 0 |
| Edited to 2, manual budget 1 | 0 → 30 | 0 → 30 | 0 → 30 | 0 → 2 | 0 → 0 |
| Created at 2, rewards unknown | 0 → 0 | 0 → 0 | 0 → 0 | 0 → 0 | 0 → 0 |

- Monk / Falling Thunder gains 42 → 54 Life and one ordinary passive point. Allocate node
  `10364`, reload, refund and undo. Lowering the level preserves the node and flags insufficient
  evidence. The [pinned level calculation](https://github.com/PathOfBuildingCommunity/PathOfBuilding-PoE2/blob/3d6df1a6600976d50131baa5698e606f31e51db5/src/Modules/Build.lua#L977-L987)
  and [local progression inputs](../calculation-engine/poe2/validation/reference-driven/phase33-progression-inputs.mjs)
  separate the level − 1 lower bound from quest, weapon-set and extra allowances. A manual budget
  supplies no earned points. The original explicit absent rewards survive the edit. A direct level-2
  plan can explicitly assume unrecorded rewards absent in Character. All 18 reward effects are tested.
- Huntress / Twister, Whirling Slash and Disengage recover Life, Cold and remaining Spirit. Only
  the exact statless Hardwood Spear implicit `SpearImplicitDisplaySpearThrow1` with matching
  catalog and Spear Throw grant is recognized, including its historical raw-ID display. Unfamiliar
  lines, missing weapons and inactive sets cannot supply this grant.
- In the first three rows, Witch and Sorceress / Spark retain a hit. Repeat and projectile
  contact remain unknown. Each row has 23 unknown hits, 25 unknown DPS and five rejections for
  each hit metric. The rejected kits are Witch / Contagion, Mercenary / Permafrost Bolts and
  Armour Piercing Rounds, and Druid / Lunar Assault and Furious Slam. Direct level 2 has 25
  unknown and five rejected for each hit metric. No previously eligible starter was lost.
- Monk or Sorceress / Ice Nova with None and Player resolves two existing setups. At level 1,
  quality 0, the expected hit is (6 + 8) / 2 × 1.12 = 7.84 and the existing rate is one use/s.
  Clearing either fact withdraws both hit and hit DPS. The new conditional [0, 4 s) window
  assumes one target in range and zero recovery. With 14 Mana, starts at 0 and 1 s each cost
  seven, impacts occur at 1 and 2 s and further starts fail. Damage is 15.68 (3.92/s), versus
  23.52 with four payments and three completed uses. The final release at 4 s is excluded.
  The scheduler has no steady-state, multi-charge, trigger, refund or Life-spend claim.
- Witch / Contagion now has a legal initial-debuff metric without a hit. Unlinked at level 1,
  quality 0, the exact source row gives 117/60 = 1.95 Chaos/s for 5 s (9.75) or 0.975/s at 50%
  Chaos resistance. A held-out Sorceress reproduces 1.95/s. The level-2 gem on a level-3 Witch
  gives 169/60 Chaos/s. Unknown resistance blocks the rate. Equal reapplication at 2 s gives 13.65
  over seven seconds under the declared refresh scenario. Decay, spread, different magnitudes,
  other owners and interrupted or immune targets are excluded from this result.
- For the [level-100 Monk fixture](../renderer/src/features/poe2/intelligence/doctor-supported-fixture.json)
  at −30 penalty, select Life ≥ 3,069 and all three elemental resistances ≥ 75. Test item-level-82
  Iron Ring in Ring 2 (+120 Life, +28 Strength, +31–35 Cold) and Rough Greaves (+120 Life,
  +28 Strength, +35 Fire, +6 Cold). At +31, ring first drops Cold to 71. Boots first keeps
  75 effective with 81 uncapped. Both finish at 77 uncapped and 75 effective. Net +10 flat Life
  and −2 Strength each step add six before scaling. Round 2,950 → 2,956 → 2,962 times 1.04 to
  3,068 → 3,074 → 3,080. At +34 the ring alone misses by one. +35 succeeds. All ten paths
  remain legal. [Order tests](../renderer/src/features/poe2/target/swap-order-cold.test.ts)
  rebuild every intermediate state. Protection changes Yoke-only from unknown to missed and
  preserves the separate reasons for a miss with Voltaxic Rift and Beyond Reach.
- At full Life with no other pools, the level-1 Monk / Ice Nova survives 41 physical and dies
  at 42. All 30 kits pass the physical boundary test at start, after levelling, with one
  manual point and after explicitly supplying absent rewards to a direct start. The initial
  lethal hit is 42 for 18 kits, 50 for nine, and 58 for the three Warrior kits. Add 12 at
  level 2. Direct creation with unrecorded rewards withholds all 30 boundaries. The independent 1,000-Life control survives 999 and dies at 1,000. An equal Fire/Cold
  split at zero resistance dies at 999 because each type rounds separately. Forward evaluation
  verifies adjacent integer hits at the selected ratio. Armour is recalculated for each amount.
  Unverified routing, Energy Shield and Ward withhold survival, preserving known mitigation.

## Evidence, boundaries and next measurements

Use [command results](../calculation-engine/poe2/validation/player-verification-2026-12-30.json)
and [benchmark samples](../calculation-engine/poe2/validation/player-benchmark-2026-12-30.json).
The validation folder is development-only. The original comparison reports and pin guards remain intact.

The historical catalog is `3fc236c20e8d6b84159d1c2dfa70fc797f7cf8d6`. The checkout already
differed in skill JSON, skill provenance, augments and items. The source diff goes from 65,058 to
65,088 records. Among the 1,964 changes are 1,398 gem crafting-type additions, 52 augment tier
changes, 484 edited items, 22 new Trap bases and eight new uniques. The unchanged verifier expects
3,434 base checks, 864 weapons and 404 inherited cases. Installed data has 3,478, 908 and 421.
Six checks fail the historical pin, one reports the diff and one reports those totals. Their
exit codes agree before and after. Reconcile these snapshots in a separately reviewed data update.

The independent recount matches 8,257 skill members by identity, including every level and
disposition. There are 205 unlinked legacy operations, 137 support children, 3,881 additional
Spirit evidence cases and 6,919 additional item, augment and tree records awaiting evidence.
The last count rose from 6,644 by 30 base records, 42 implicits, 199 explicits and four grants.
The 44 open groups out of 2,329 include 23 hit-only, 15 uncertain rules and six paused
reservation groups. Track 167 delivery contexts separately. Missing original costs remain
680 of 3,616 rows across 17 grants. Spirit research is paused. Phase 4 stays closed.

### Validation on the installed data

- Both type checks, renderer build, preflight, independence and integration passed. App tests
  passed 2,168/2,168, calculation tests 605/605, the component suite 229/229 and the dedicated
  player scripts 15/15. Totals overlap. Seed 340001 gave 11,600 legal builds, 4,220 expected
  rejections, zero exceptions and zero unexpected unavailable results. All 250 component
  reference comparisons matched.
- Edge at 1,440 and 390 px exercised the first passive, save and reload, direct starts,
  committed and cleared skill facts, conditional timelines, lethal hits, both swap orders,
  interaction protection and an unsupported import. The narrowest desktop split also passed
  with a long name and keyboard resizing. The checks include focus, dark and light palettes,
  forced colors, reduced motion, overflow, request isolation and console errors. The full
  build had 136 linked HTML, JS and CSS files, with 779 resolved JS and CSS references.
- The original catalog replay passed all seven pin-sensitive checks. The shipped catalog
  replay preserved the same 121,400 rows in 1,147 sets. Hit totals are 74 gem identities,
  91 sets and 7,137 profiles. DPS including innate skills retains 57 identities, 64 sets and
  4,875 profiles. Manual DPS still has 50 identities and 114 representative profiles. All
  101 original support witnesses match (69 DPS, 32 hit). Skewer with Dialla’s Desire at level
  1, quality 0 and 2 m gives 7.405125 → 8.544375 DPS. No profiles were lost or changed. The
  separate 2,279 scenario groups and 574,420 quality-dispatch checks confer no extra legal DPS.

### Strict results and historical controls

The first standalone 3.3 run also reported the consumer gate open. Build Lab loaded while Vite
was replacing the bundle. The captured error said “Unable to serve local file”. A separate
repeat exposed a toolbar visibility race. The browser check now waits for recipe replay to
complete before opening Experiments. Two direct runs passed. The nested 3.3 replay and the
separate 3.4 consumer check passed all 12 workflows with eight Doctor approvals.

Of 16 Phase 3.4 children, eight passed and validated. Component regressions passed 246 cases.
The strict 3.3 child failed on the open gate. Inventory, columns, scenarios, quality and profiles
failed the historical pin. The source diff failed on 1,964 changes. Numerical controls passed
56/59. The three failures were the catalog counts and two `ENOBUFS` errors caused by the
roughly 5.4 MB source report exceeding the child process output limit. The separate
`--diff-only` replay accepted identical historical bytes and rejected exactly Witch base Life
16 → 17. All exit codes and validation flags are retained. The independent recount above
supplies the counters skipped when the inventory check failed.

All three strict files were fresh. The final matrix matched the verifier SHA-256 and was
byte-identical to the archived matrix. The ten-build comparison changed only its timestamp.
Its 42 matches, 48 differences (35 conditional, 13 unsupported), 10 unavailable and 160
non-comparable values are unchanged. The original shared reports were preserved after
recording hashes, timestamps and the complete new verification result in the dated record.

### Local cost

Idle Windows runs on a Ryzen 7 7700X with Node 22.22.0. Each pair is median / p95 in ms.
Use the [benchmark JSON](../calculation-engine/poe2/validation/player-benchmark-2026-12-30.json)
for warmups, sample sizes, batch sizes, heap changes, digests and peak memory.

| Operation | Starting revision | Working tree |
| --- | ---: | ---: |
| Phase 3.4 cold catalogs | 450.77 / 469.97 | 377.88 / 378.61 |
| Phase 3.4 warm build | 3.28 / 4.74 | 2.21 / 2.85 |
| Phase 3.4 level edit | 3.12 / 3.88 | 2.11 / 2.83 |
| Phase 3.4 batch of 16 | 45.00 / 52.34 | 34.67 / 37.80 |
| Five player catalogs | 539.35 / 552.93 | 412.62 / 432.57 |
| Starter | 2.71 / 4.35 | 1.97 / 3.61 |
| Starter level edit | 2.48 / 3.36 | 1.84 / 2.85 |
| Skill and target edit | 2.50 / 2.91 | 2.07 / 2.55 |
| Two item decisions | 320.68 / 352.16 | 48.83 / 54.60 |
| Player batch of 16 | 34.51 / 39.11 | 29.87 / 33.13 |
| Four-second action window | New | 0.007 / 0.018 |
| Life delta evidence | New | 0.49 / 1.00 |
| Life trace rendered to static React markup | New | 5.01 / 6.18 |

Peak process RSS increased from 637.9 to 640.6 MiB in Phase 3.4 and from 650.2 to 653.4 MiB in
the player benchmark. Three cold samples give limited evidence. The single first registry
sample increased from 0.133 to 0.148 ms. Warm registry medians stayed at 0.0013 ms. The three
new timings reuse completed evaluations and exclude browser paint. These are local measurements.

The engine indexes active modifiers within a call. Studio shares one evaluation for matching
inputs. No persistent build-result cache was added. The seeded edit test
(`0x3179e492`) deep-compares reused catalogs against newly parsed catalogs, then reverses
each edit. This includes legality, reasons, ordering, trace, goals and interaction settings.
An independent replay of the original revision reproduced its full benchmark digest. All 16
serialized inputs, engine results and legality objects still match. Full output hashes changed
because provider notes and the new selection and progression context changed.

### Three unresolved non-Spirit cases

[Source and negative controls](../scripts/test-poe2-player-limits.mjs) use the installed
level rows and unchanged level-100 Monk equipment. These are counterexamples to an automatic
promotion. The following observations would discriminate the remaining hypotheses.

| Build and inventory member | Evidence and smallest useful observation |
| --- | --- |
| Thunderous Leap player, `e4579f29343a2a8e1700102b` | Static line 3, all 40 levels. At quality 0, 699/700/701 ms inputs give 700/700/701 ms minimum use times. Record successive start, movement end and landing against a fixed target at speeds bracketing 700 ms. A use floor alone cannot establish landings/s. |
| Non-instant cooldown skill with Uhtred’s Constellation or Second Wind, `0c97e251821eb497371df4ad`, `02f6ac09dd8d990ea6a946de` | At level 1 quality 0, Uhtred grants two extra uses. Both show −50% recovery. Deplete the player’s stored uses and time the first and second returns with and without a known recovery modifier. Keep opening uses separate from sustained throughput. |
| Ravenous Swarm player, `d14acc0d22409b9bfd361746` | At level 1, alternate-quality line 0 gives 500 − 100q ms, hence 500/100/0/−1,500 at q0/4/5/20. Record successive spawn times at q4, q5 and q20 on one target with no other recovery modifiers. A floor or alternative unit is unresolved. |
