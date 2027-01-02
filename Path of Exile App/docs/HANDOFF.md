# Current handoff

The current product is PoE2-only. Earlier dated entries retain evidence from prior app versions;
they are not current feature descriptions or instructions. Use the app README, PoE2 guide and
current source when a historical entry conflicts with the checked-out implementation.

## January 2, 2027 · I1–I15 follow-up

[PR #50](https://github.com/choochiiix/POE-Companion/pull/50) follows merged PR #49.
See the [latest evidence and open limits](../../POE2-IMPORT-OVERHAUL.md) and the
[import workflow](POE2.md#import-a-pob2-build). The independent engine matched Life,
Mana, Energy Shield and Evasion in the documented scenario. The 15 absent passives,
seven associated choices, unverified point budgets and whole-skill timing still
constrain comparisons. No automatic remaps or reference totals enter the engine.

Run the three import browser scripts from the app directory after rebuilding the
renderer. The tree script covers 20 class and weapon-set combinations. The I1 script
covers keyboard roll editing, rollback, new data review, persistent backups, themes,
responsive widths and invalid input isolation.

```sh
node scripts/test-poe2-import-diagnostics.mjs
node scripts/test-poe2-import-tree-recovery.mjs
node scripts/test-poe2-import-i1.mjs
```

Changes to grant metadata also affect the discovery audit. Regenerate with
`node --experimental-strip-types scripts/poe2-discovery-audit.mjs`, review its
diff and rerun with `--check`. Keep the pinned inputs and comparison baselines intact.

## January 2, 2027 · Previous PoB2 import review

[PR #49](https://github.com/choochiiix/POE-Companion/pull/49) targets `main`. See the
[player workflow](POE2.md#import-a-pob2-build) and [I1–I8 review checklist](../../POE2-IMPORT-OVERHAUL.md#delivery-sequence-and-ownership).
The import preserves original XML, separates editable items from read-only evidence
and keeps unverified links and unknown nodes visible. Reimport compares local edits
with the original source and saves a backup before replacing a character.

The representative Monk matched all three attributes and Energy Shield. Investigate
Life, Mana and Evasion next. Keep the missing nodes and support links pending until
their identity and eligibility can be verified. Imported totals remain inert.

### Verification on the review branch

- The isolated `npm run verify:integration` passed after regenerating the catalog audit.
  This preceded the last equipment, encounter and tree changes.
- Engine and renderer type checks, the production build, `npm test` (2,262 tests),
  `npm run test:calculations` (606 tests), `npm run poe2:check-independence`,
  `npm run poe2:workshop:check-coverage` and `npm run poe2:decisions` passed.
- After the final tree and shared-group changes at `11aed6fc`, the renderer build,
  33 focused interop tests and the following browser checks passed. Run these from
  the app directory after building the renderer.

```sh
node scripts/test-poe2-import-i1.mjs
node scripts/test-poe2-import-diagnostics.mjs
node scripts/test-poe2-phase2-roundtrip.mjs
node scripts/test-poe2-pob-workflow.mjs
```

The helmet inspection passed in Carbon and Ink at 390, 768 and 1440 pixels.
The private export, saves and local captures are excluded from the branch.
Packaged Electron, live Market and release checks were outside this review.

## December 30, 2026 · Calculation evidence and player decisions

See the [calculation handoff](POE2-CALCULATION-UPGRADE-2026-12-30.md) for the
named starter replay, swap order, timed actions, initial debuff, survival boundary,
catalog differences and verification record. The [player guide](PLAYER-DECISIONS.md)
includes the exact inputs. Spirit research remains paused and Phase 4 remains closed.

## December 26, 2026 · Theorycrafting

Open **Theorycrafting → Discover**. A question can start with a source,
mechanic, board, build or an empty **Find ideas** scan. Follow the same proof
through the graph, ordered steps, sources, conditions and support alternatives.
An isolated trial captures a baseline and checks each change. Concept storage
and opt-in catalog history are independent of character and board saves.

Read [the guide](THEORYCRAFTING.md), [source coverage](THEORYCRAFTING-CATALOG.md),
[benchmark outcomes](THEORYCRAFTING-BENCHMARKS.md) and
[production checks](THEORYCRAFTING-QA.md). Use the app's `poe2:discovery:*`
commands for focused runs. Keep generated evidence reproducible. No calculation
readiness gate has been relaxed. A verified rule can still lack the event,
cost, timing or complete delivery needed for a numerical comparison.

## December 23, 2026 · Desktop review

The [innovation branch](https://github.com/choochiiix/POE-Companion/pull/29) includes the tracked
renderer and the [desktop walkthrough](INNOVATION-LAB.md). Review the active build, a separate
trial and a saved variant as distinct states. The [ownership map](FILE-ORGANIZATION.md) and
[storage inventory](POE2-STORAGE-AUDIT.md) distinguish the native build from independent notes,
boards, item archives, market records and planning preferences.

The [QA record](POE2-QA.md) describes the focused desktop pass. Full regression, broad layout
coverage and installer verification remain outside this preview. The Phase 3.4 calculation
evidence below still applies. Source matching and staged suggestions cannot qualify a build
for general optimization.

## December 23, 2026 · Carbon and Ink

The shared interface ships in the tracked renderer. See the [UI standard](UI-STANDARDIZATION.md) for appearance storage, palette precedence and responsive layout, and [React QA](REACT-QA.md) for reproducible browser, Market, Workshop and isolated Electron checks. The full game card remains available from the current item, including the original rarity, property and modifier bands. PoE2 Market stays local to that game. The design work makes no change to calculation authority, coverage or data pins.

## December 22, 2026 · Phase 3.4 in progress

Start with the [review](../calculation-engine/poe2/validation/PHASE34-FINAL-REVIEW.md) and [reproduction commands](../calculation-engine/poe2/validation/README.md). The [documented target](../calculation-engine/poe2/validation/PHASE34-CONTINUATION.md) was at most 100 unresolved source groups. The strict count fell from 2,329 to **44**. The [remaining list](../calculation-engine/poe2/validation/PHASE34-REMAINING.md) includes 23 hit cases without sustained DPS, 15 unusual or conflicting mechanics and six parked reservation modifiers. The 680 missing original Spirit costs use a separate count. The expanded audit separates additional active, support and parent relationships. The previous 50 active and 101 support identities remain present. Siege Cascade adds hit coverage only. Keep Phase 4 closed.

Skills and Character → Calculations load the scenario tables on demand. The 2,279 numerical groups accept explicit inputs and confirmed conditions. A working scenario alone gives no automatic build benefit. Retain source identities, level joins, quality rounding, zero-socket checks and unknown costs when extending the scope. Recheck the generated columns, worklist, scenario report and inventory before running the strict commands.

The calculation adapter uses selected-component terms, per-group reservation inputs and a fresh allocated passive graph. Check the selected variant and effective gem quality together when changing the Gemling path. Summon damage and trigger cooldowns are still unresolved. Never turn a count or an Energy threshold into a whole-skill damage estimate. The owner has deferred further Spirit research so independent mechanics can proceed.

Armour Breaker quality now changes the post-hit break separately from initial hit damage. The [extended eligibility sweep](../calculation-engine/poe2/validation/phase34-witnesses.json) gained 317 hit and 80 DPS profiles. The support scan remeasures Skewer with Dialla’s Desire even though Armour Breaker now qualifies earlier in the search. Check the additional pairing separately from the 101 retained representatives.

## Earlier Phase 3.3 status — PR #8

PR #7 is merged into main at `e0eda95`. PR #8 at `f434417` records 50 legal active DPS gems and 101 legal support identities. Both coverage targets are met. The remaining gate is `skill-support-spirit-coverage`, with 2,483 unresolved source-family groups and 680 missing Spirit cost rows across 17 grant identities. Four other gates pass in the measured matrix. The strict verifier exits 1; Phase 4 remains planned.

PR #8 adds shared Fire damage, Attack Speed and gain-as-Fire quality rules and records five granting ascendancy relationships. The remaining work is bulk ordinary rule interpretation and authoritative Spirit cost disposition, followed by complete strict validation. See the [roadmap](../../POE2-PROJECT-ROADMAP.md), [next-task guide](NEXT-TASK.md), [current review](../calculation-engine/poe2/validation/PHASE33-FINAL-REVIEW.md) and [Spirit evidence](PHASE33-SPIRIT-PINNED-TABLES.md). Earlier handoff sections are historical.

## Historical high-impact integration status — December 20, 2026

General Phase 4 optimization remains unready. Strict verification exits 1
with item/passive and skill/support/Spirit coverage open. Mixed numerical,
legality/dependency and consumer/source correctness passed, including ten
fresh browser workflows.
The independence check exited 0. Build and typechecks passed, along with
303 app, 169 calculation and 250 renderer tests. Quality checks matched 48
scalar comparisons across 12 cases.
The [final review](../calculation-engine/poe2/validation/PHASE33-FINAL-REVIEW.md)
records the provisional comparison and limitations.

Run `& ./scripts/compare-poe2-phase33-legal-baseline.ps1` from the app
directory to repeat the same production eligibility sweep against HEAD and the
worktree. The final sample found 16 → 39 eligible hit records and 6 → 19
eligible DPS records. Current hit records include 12 innate-default and 27
other active gem records. DPS includes 11 innate-default and 8 other active
gem records. Source kind does not establish socketability.
The sample covers levels 1 and 20, quality zero and no supports,
using source-selected class and attribute gear and one matching weapon.
The separate source-profile screen reports 44 hit and 20 DPS gems under
screening assumptions. The targets of 50 complete DPS gems and 100 complete
supports remain unmet.
Use the [Phase 4 contract](../calculation-engine/poe2/validation/PHASE4-READINESS.md)
for metric-specific candidates. Earlier handoff sections are historical.

## Current Phase 3.3 handoff

The independent engine now resolves additional scoped passives, local properties, source-selected attack and spell profiles, support effects and Spirit-to-life reservation. The Doctor has a verified positive legal candidate and blocked negative cases. The strict result and remaining source gaps are recorded in the [current family matrix](../calculation-engine/poe2/validation/phase33-rule-family-coverage.json).

Phase 4 general optimization remains open. Use the [canonical input contract](../calculation-engine/poe2/validation/PHASE4-READINESS.md) for bounded previews. Preserve saved data, source identities and the independent calculation boundary. Earlier sections below describe prior reviews.


## Rule-family review

Phase 3.3 remains open. The shared item stat and scoped passive translators now
resolve additional ordinary effects, and support compatibility follows the
selected grant. Scoped support damage requires known delivery. The new family
inventory is separate from the historical matrix. Four strict gates remain open
in the latest run. See the [readiness contract](../calculation-engine/poe2/validation/PHASE4-READINESS.md)
and [validation guide](../calculation-engine/poe2/validation/README.md).

## Phase 3.3 completion attempt

All five strict gates remain open. The new v6 corpus and v4 comparison report
separate eligible numerical evidence from illegal requirements and unsupported
persistent offensive buffs. Ordinary item quality now reaches the local resolver.
Unknown attribute contributions cannot establish item requirements. The
component inventory and consumer audit are in
[calculation validation](../calculation-engine/poe2/validation/README.md).
See [the Phase 4 contract](../calculation-engine/poe2/validation/PHASE4-READINESS.md)
for the bounded scope and remaining work.

## Phase 3.3 work in progress

Phase 3.3 remains open and is not ready for general Phase 4 optimization. Offence and
reservation eligibility use source mechanic profiles, actual identities, input validity and
build legality rather than fixture membership. Since the earlier handoff, the skill generator has
added exact pinned PoB2 additional-attack-time values by grant and level, including Armour Breaker's
0.15 seconds. The item generator now imports intrinsic Spirit 100 for all 16 released sceptres from
pinned PoB2 base data, and local `local_spirit_+%` rolls resolve through the item property engine.
Missing source rows remain unknown. These changes do not close the broad source-coverage or numerical
reference gates. Attributes,
Life, Mana, resistances, Accuracy, defensive ratings,
and directional incoming hit/evade now
use the released-class and integer-level 1–100 domain, with calculation identity
and original build input validation. A new
adapter-level analytical regression exercises all 10 released class records at
levels 1–100 for attributes, Life, Mana and Accuracy, and exercises the domain
gate with supplied legality. A Druid level 37 case also passes real build legality.
The matrix does not establish independent reference agreement for each case.
A separate 50-case PoB2 capture spans all ten classes at levels 1, 2, 37, 99 and
100; `node --experimental-strip-types scripts/verify-poe2-phase33-progression.mjs`
passes 730 exact comparisons and 780 progression/defence eligibility checks,
including twenty −37/−120 penalty cases.
Most defensive rating cases are zero. The original Phase 3.2
captures remain separate.
Two new Whirling Assault reference cases agree on individual expected damage
(2.90496) but disagree on activation timing (approximately 0.451613 versus
1.4 per second). The series-of-strikes source wording now marks complete DPS
unsupported. Average-hit eligibility is checked separately from whole-skill DPS.
Two independently captured real amulet critical-bonus rolls now match after
normalizing increased Critical Damage Bonus and correcting critical damage
rounding. At 10%, Power Siphon gives 2.1× critical damage, 4.66 average damage
and 6.6571428571429 DPS in both implementations.
Incoming hit and evade validity now inherit unresolved Evasion effects and
equipment requirements, and comparisons of those metrics check enemy Accuracy.
Source-linked ordinary combined and percentage attribute lines now normalize;
unresolved melee-scoped passive damage stays diagnostic instead of becoming
global physical damage. Ambiguous skill stat sets and conflicting explicit
part/set selections no longer fall back to the first record.
Optional exact skill-definition, skill-stat-set and support-stat-set IDs are
validated and preserved through skill-group normalization and duplication;
requirements, calculation and comparison resolve those identities consistently.
Skill and support quality must be known zero to avoid unresolved-quality
diagnostics. Persistent reservations use the selected stat set and leave
generic non-neutral support cost percentages unresolved until their Spirit
applicability is established; these source values are percentages, not factors.
Unknown equipment classes no longer inherit the slot in which they appear;
missing slot compatibility leaves equipment requirements unresolved.
Skill legality checks the selected definition, part and exact level and needs
matching active/support requirement records. Unmet requirement rows with no
text reasons now mark dependent metrics illegal, including maximum resistance.
The Phase 3.3 verifier includes a 30-build seeded mixed corpus (360 matching values),
nine equipment/passive cases (90 matches), scoped attack/spell modifiers (90 matches),
eight Spirit setups, and additional skill/support captures. Firebolt and Frostbolt have
reference-matched eligible average hits; their total DPS remains provisional. The historical
ten-build report remains separate (40 matches, 50 mismatches, 10 unavailable, 160 not comparable).
Fresh verification for this handoff passed app typecheck, 244 app tests, 110 calculation tests,
80 colocated adapter/evaluation tests, renderer typecheck, and the Vite production build. The Phase
3.1 and 3.2 verifiers, non-strict Phase 3.3 suite, strict source manifest, crafting audit, legacy
release reference, and independence check passed. The strict Phase 3.3 completion option remains
open. The new Armour Breaker and support timing comparisons include activation rate and total DPS,
bringing the pinned melee/support check to 60 values. Isolated workspace, item-vault, item-card,
build-flow, PoB workflow, transfer, semantic round-trip, Build Intelligence, and renderer layout
checks passed. The whole-build TypeScript report is preserved separately at
`calculation-engine/poe2/validation/whole-build-typescript-report-phase3.3-final.json`; it verifies
capture integrity and reports 40 matches, 50 mismatches, 10 unavailable and 160 non-comparable
values. The full structured source coverage, broad attack/support reference coverage, mixed-build
coverage, and complete legality/dependency/consumer audits remain open.

Resume update: item-granted skill levels are resolved from applicable equipment without changing
the saved gem level or its equip requirements. Pinned amulet controls and +1 spell-skill cases match
Ice Nova hit/DPS (7.84 → 9.52) and Firebolt's per-hit result; Firebolt DPS remains provisional.
Composite local Armour and Stun Threshold rolls retain their independent values; the unsupported
stun component is scoped so it does not invalidate unrelated Armour metrics. Three pinned source
rolls match the reference. Legacy or unrecognized sibling effects remain unresolved.

December 20 source-data update: the pinned PoB2 base record contains Spirit 100 for all 16 released
sceptres. The adapter now calculates local Spirit modifiers once, preserves weapon-set scope, and
tests both active weapon sets. The skill generator imports exact additional attack-time values from
pinned skill tables; per-level rows without that optional field are represented as zero only when the
grant and level row are present. The full Phase 3.3 verifier still reports mandatory catalog and
eligibility gates open.

## PoE2 Phase 3.2 - December 19, 2026

Phase 3.2 now has a **verified bounded subset** against the pinned PoB2 v0.26.0 development reference. This verifies the enumerated inputs only; it does not establish full game parity or general optimizer readiness. Production calculations remain in the Companion's independent TypeScript engine. No PoB runtime/provider, worker, sidecar, endpoint, or fallback was added.

The new controlled corpus covers 29 `evaluateBuild` inputs and 838 metric comparisons with zero failures, plus three incoming-hit probes, nine raw/manual-import equivalence comparisons, and three inactive-weapon-set checks. Its capture records 10 real evidence rows, source/input/tool hashes, units, semantics, resolved context, tolerances, and expected/actual/delta values. The Phase 3.2 verifier passes all six evidence gates, checks 59 analytical numeric assertions and 68 real metric/legality assertions, and exercises rejected/unknown cases. See the [reference investigation](../calculation-engine/poe2/validation/PHASE32-REFERENCE-INVESTIGATION.md) for source-backed equations and intermediates.

Production corrections cover local item-roll interpretation and rounding, hit chance, attack speed and DPS rounding, damage/critical semantics, modifier pooling, support applicability, item defence rounding, and metric-specific requirement handling. Phase 4 eligibility now checks exact captured class/level pairs, skill parts and links, resistance penalty, reservation setup, and applicable equipment/passive/skill/reservation legality. A default character identity is taken from the same normalized calculation input, so eligibility diagnostics use the actual displayed class and level. Unknown inputs and unsupported mechanics remain blocked. See the [Phase 4 readiness contract](../calculation-engine/poe2/validation/PHASE4-READINESS.md).

The preserved historical ten-fixture comparison is reported separately: 40 matches, 50 mismatches, 10 Spirit comparisons unavailable, and 160 not comparable. One previously mismatching alternate-weapon-set Armour value now matches because its captured passive contributes 20 Armour. The remaining historical differences stay documented in the [discrepancy ledger](../calculation-engine/poe2/validation/phase31-discrepancy-ledger.json); this update does not overwrite the original Phase 3 report or capture. The new reference-driven and historical-current reports are separate artifacts.

Fresh acceptance checks for this task:

- App TypeScript checks and renderer TypeScript check passed; the Vite production build passed and rebuilt the tracked bundle (2,077 modules; existing source-map, `use client`, and large-chunk notices remain).
- Full app tests passed 225/225, calculation tests 91/91, and recursive PoE2 renderer tests 120/120. The Phase 3.1 corpus passed 8/8. The Phase 3.2 reference verifier passed all gates and captured comparisons; strict source manifest covered 3,391 files without missing inputs/outputs, hash, metadata, or record errors. The crafting audit passed; the legacy pinned release reference matched 190/190.
- The original captured reference SHA-256 remains `12A9D187BE58150559DDEA03A927FD008C1958EE2DA99014413F25786D3D0D16`; the Phase 3.2 baseline report SHA-256 is `F395B768950244F08A648E15250F82C00BF9D589E7E180CA7D544F24EA76BDAB`. The fresh PoB2 recapture matched the preserved capture byte for byte and did not replace it.
- The isolated preview smoke check displayed the Character and Items views, produced no browser console errors, and had no horizontal overflow at 390 px. The automated Edge workflow could not launch Edge (`TransactNamedPipe: The pipe has been ended (0x6D)`), so the remaining scripted browser workflows were not verified.
- `npm`/`pnpm` wrappers are unavailable in this shell; equivalent local Node, TypeScript, and Vite entry points were used. No installer or release artifact was built.

## PoE2 Phase 3.1 — December 19, 2026

Phase 3.1 implementation is **partial; not ready for general Phase 4 optimization**. The production calculator remains the independent Companion TypeScript engine. No PoB runtime/provider, worker, sidecar, endpoint, or fallback was added. The tracked historical reports and captures remain byte-for-byte unchanged.

The [current schema 2 report](../calculation-engine/poe2/validation/whole-build-typescript-report-phase3.1.json) preserves 39 matches, 51 mismatches, 10 Spirit comparisons unavailable, and 160 not comparable across the original 10 fixtures. The [discrepancy ledger](../calculation-engine/poe2/validation/phase31-discrepancy-ledger.json) lists all 51 original expected/actual deltas plus each of the 10 unavailable Spirit rows. Life, Mana, elemental resistance, and Armour remain unresolved because their captured fixtures do not establish enough campaign, item, passive, or source context. The 16 excluded fields remain not comparable.

The new [controlled corpus](../calculation-engine/poe2/validation/phase31-controlled-corpus.json) runs through `pnpm run poe2:verify-phase31`: eight hand-derived analytical cases and 56 numeric assertions cover class progression, explicit reward effects and caps, Spirit reservations, nonzero defensive ratings, a physical hit, and synthetic attack/spell math. These expected values are not independent game-client captures. The [Phase 4 contract](../calculation-engine/poe2/validation/PHASE4-READINESS.md) names the narrow metric inputs and trust/legality gates and explicitly blocks broad ranking until critical external evidence improves.

Implementation changes include an optional validated campaign-reward state under `calculation.campaignRewards`, a Character editor for explicit present/absent/unknown rewards, per-metric validity and comparison gates, imported calculated `stats`/`attributes` remaining inert, metric-specific requirement/unsupported-effect handling, and withholding Combat or Build Doctor deltas when the requested metric is unverified. The captured comparator now writes a separate Phase 3.1 report with units, semantics, context, provenance, and actual metric trust; output paths cannot select the protected historical filenames or escape the validation directory. See the [Phase 3 guide](../calculation-engine/poe2/PHASE3.md) and [validation notes](../calculation-engine/poe2/validation/README.md).

Fresh checks for this task:

- `pnpm run typecheck` passed; renderer TypeScript check and Vite production build passed (2,075 modules; existing Radix `use client`, sourcemap, and large-chunk warnings remain).
- `pnpm test` passed 217/217; `pnpm run test:calculations` passed 83/83; all PoE2 renderer feature tests passed 114/114.
- `pnpm run poe2:verify-phase31` passed 8/8 analytical cases; captured comparison verified fixture/tool hashes and retained 39/51/10/160.
- A then-current legacy reference comparison matched its captured values. The strict PoE2 source manifest covered 3,391 files with no missing inputs/outputs, hash mismatches, metadata or record errors. The crafting audit passed. Optional PoE2 Lua reference comparison passed 11/11 Armour/attack-hit checks at `1e-9`.
- The seven requested isolated Edge workflows and browser phase of the independence script could not launch Edge in this sandbox. Playwright reported `Target page, context or browser has been closed`; Edge exited immediately with a Crashpad pipe error. The independence script did verify removed calculation endpoints return 404 on the normal server and built preview before its browser phase failed. `pnpm test` independently passed the production call-graph, bundled-renderer, normal-server endpoint, and React-shell checks.

Protected SHA-256 values match the pre-task baseline: original TypeScript report `8E02B91CF0F3059EBCF9F9E7B9A27167F877CE63E9D4E49EFB78E458551F4E19`; Phase 3 report `E282C37521BDD0B6C8F36454B7E8414CEB258642AA429D9FC2BCF0060CB65DE0`; captured reference `12A9D187BE58150559DDEA03A927FD008C1958EE2DA99014413F25786D3D0D16`; historical native report `18F3D640F9AAC51F3311404FBDDF94BCC07F5EE1E32210C28C969AE23949FD27`. Fixture IDs and the preserved capture Lua/Python hashes were also verified by the comparator.

The remaining Phase 4 blockers are independent numeric verification for real pinned attack and spell setups (including exact supports and weapon interactions), patch-specific evidence for formulas whose current sources predate Hotfix 9, the unresolved historical discrepancy families, and browser/viewport review after the Character campaign editor change. Do not interpret the analytical cases or a metric's `verified` state as general game parity. Keep the historical records open and use the Phase 4 contract's per-metric gates.

## Phase 3 handoff — December 18, 2026 (historical)

## Phase 3 calculation work — December 18, 2026

The independent PoE2 engine and application adapters now use provider `companion-subset v2`. The production order is: class/level and normalized current build inputs → local equipment resolution → flat/increased/more modifier stacking → resources, resistances and requirements → exact selected gem/support levels and all active-set Spirit reservations → supported offence/hit chance and per-hit defence. Character, Calculations, Comparison, Combat, Build Doctor, upgrade checks and equipment previews use that pipeline. Item-pick lists use the shared requirements stage instead of recalculating offence and defence for every candidate. No saved schema, key, or imported PoB total is a calculation input.

Phase 3 status is **partial**. The registry and [Phase 3 guide](../calculation-engine/poe2/PHASE3.md) record source status and limits for the 13 domains. The [fresh TypeScript report](../calculation-engine/poe2/validation/whole-build-typescript-report-phase3.json) preserves all ten original fixtures and classifies 39 matches, 51 mismatches, 10 unavailable and 160 not comparable. The previous 12 matches remain; 27 new matches are known zero Energy Shield (10), zero Armour (7) and Evasion (10). Thirty formerly unavailable values are now known (10 Energy Shield, 10 Armour, 10 Evasion); Spirit remains unknown. Open differences are Life (10), Mana (10), Fire Resistance (10), Cold Resistance (8), Lightning Resistance (10) and Armour (3). The captured bare Ranger expects Life 65/1,061 and Mana 50/382 at levels 1/80, versus the current 42/990 and 48/364; the source build has no campaign reward state for the consistent +10 resistance discrepancy. Imported gear Armour differences remain unresolved. Player base Evasion 7 and the player-specific incoming hit formula now match this corpus, based on GGG's 0.3.1 player change note; the absence of a Hotfix 9-specific confirmation remains documented. The exact earlier tracked report remains intact at SHA-256 `8E02B91CF0F3059EBCF9F9E7B9A27167F877CE63E9D4E49EFB78E458551F4E19`. These mismatches are open and do not support an unqualified claim of numerical completeness.

Fresh checks for this work: `pnpm run typecheck` passed; `pnpm test` passed 207 tests; `pnpm run test:calculations` passed 73; 60 focused PoE2 tests passed; renderer `tsc --noEmit` passed; the Vite production bundle rebuilt (2,074 modules). The strict source manifest passed for 3,391 files with no coverage or record errors; the crafting audit passed. The independent guard returned 404 for removed endpoints on normal and preview servers and passed offline calculation checks. All eight isolated Edge scripts passed (independence, seven-route workspace, build flow, Item Vault, item cards, PoB workflow, transfer and Phase 2 semantic roundtrip). The Character hit-context controls were checked in the workspace QA; all seven routes were checked at 1440, 768 and 390 px. The environment lacks `npm`; renderer `pnpm` attempted a dependency symlink and hit `EPERM`, so local installed TypeScript and Vite binaries were used. Vite emitted existing `use client` and large-chunk warnings. No dependency install, browser-profile reuse, source-data regeneration or user save changes occurred.

## Phase 2 interchange work — December 18, 2026

The Phase 2 PoB2 workflow has typed mapping reports, isolated preview/save behavior, partial XML/code export, passive-tree mapping for generic attributes, recognized variants and mastery effect IDs, explicit unknown point-budget provenance, loss-aware item parsing, conservative Rare Editor recovery, and source-associated merges for active and inactive tree, skill, item and configuration data. Safe unknown fields attached to associated records survive export; unsupported source fields remain inert and reported. Source item IDs are remapped for jewel/skill/equipment references; duplicate or missing references are rejected rather than guessed. The unchanged imported XML remains separately downloadable.

Equipment references retain exact raw item properties and lines. Quality scaling, local/socket semantics and unresolved modifiers remain diagnostics when they cannot be reconstructed exactly. Structured Rare Editor recovery is offered only when every implicit and explicit line matches one exact pinned local catalog record and the draft passes normal validation. Imported point budgets are unverified, pause legality recommendations, and can be replaced with explicit user-supplied passive, ascendancy and weapon-set budgets. Mastery choices preserve numeric effect IDs, but the local tree snapshot lacks records for all mastery effects, so unsupported selections remain visible in calculation diagnostics.

Fresh Phase 2 verification: all three app TypeScript projects and renderer `tsc --noEmit` passed; 203 app tests and 102 renderer unit tests passed, ; the production Vite build passed. Isolated Edge checks passed for the Phase 2 import/edit/XML/code round trip, all seven required PoE2 workflows, . The PoE2 independence guard passed, including 404 checks for removed calculation endpoints. strict manifest and crafting audit passed. Captured PoE2 comparison reproduced the existing 12 matches, 48 mismatches, 40 unavailable and 160 not-comparable; its historical report was restored unchanged. No PoB, Python or Lua runtime was executed. `.build` exports merge supported canonical passive/skill edits while preserving unrelated guidance fields. Encounter presets save supported penalty/resistance values and inert imported inputs under a separate versioned key; the end-to-end fixture verifies save/apply/reference retention. Remaining limits include unverified PoB client acceptance, unsupported source-specific item/socket effects and GGG inventory/interval fields without a safe canonical mapping.

## Production calculation architecture

PoE2 production calculations use the Companion's independent TypeScript engine only. Character, Comparison, Combat, Build Lab, Build Doctor, item previews, and crafting/equipment previews normalize current build and encounter inputs through the same engine. The result is a partial supported subset with explicit diagnostics; unavailable values remain unavailable. No PoB provider, worker, native API, automatic dependency provisioning, or native calculation fallback is part of normal server, preview, Vite, or Electron operation.

PoB2 XML and compressed codes remain supported as local build input formats. Imported original XML and its omissions are retained as metadata; imported calculated totals are inert. PoB2 v0.26.0 remains a pinned external validation reference. Run `npm run poe2:compare-reference` to reproduce the TypeScript comparison against the captured corpus. The optional recapture command is separate, requires an already staged hash-verified reference archive and a Python/LuaJIT environment, and writes only an ignored candidate file. Normal startup and build never run it. See the [calculation validation guide](../calculation-engine/poe2/validation/README.md).

[Rare Editor and Item Vault](POE2-ITEM-VAULT.md) documents the PoE2-only store, equipment handoffs, model boundaries and separate verification.

The [Build Intelligence guide](BUILD-INTELLIGENCE.md) covers independent previews and recommendation safeguards. Comparisons require the same weapon set, selected skill and skill part; unresolved effects or incomplete offence inputs suppress deltas and recommendations.

## Superseded native integration experiment — December 18, 2026 (historical)

Commit `2cc39d3` temporarily integrated a native PoB2 calculation backend. That architecture was not approved and has been removed. Its native calculation values and timing measurements are historical evidence only; they were not independent TypeScript results and must not be presented as current application calculations. The original capture and historical report remain preserved separately.

The earlier pinned v0.26.0 probe reported an ungeared level-80/81/80 sequence of Life 1061/1073/1061, Mana 382/386/382, and 125–154 ms warm reloads in one run. Those results establish only that synthetic reference-runtime smoke test. The separate 11 Lua comparisons cover armour and attack hit chance at 1e-9 tolerance.

That integration commit recorded 196 app tests, 59 PoE2 renderer tests, strict source manifest, crafting audit, and selected isolated Edge workflows. These are historical results for the removed integration; current verification is recorded in this task's implementation report and the TypeScript-only validation guide. The original 240 native fixture matches are not TypeScript parity evidence. The old TypeScript overlap recorded 12 matches, 48 differences, and 40 unavailable resource/resistance values; the new [TypeScript report](../calculation-engine/poe2/validation/whole-build-typescript-report.json) reproduces or reclassifies these separately.

Start at Character → Build Lab for named experiments. See the [Build Intelligence guide](BUILD-INTELLIGENCE.md) for save boundaries, partial imports, workflow checks and outstanding limitations. The source version and installer are unchanged.

The [PoE2 Crafting Workshop](POE2-CRAFTING.md) opens on a Rare Rawhide Belt with
a legal Well of Souls path. It exercises 290 of 295 currency identities. Of these,
123 have partial coverage. Study the [review](POE2-WORKSHOP-REVIEW.md) before
using simulation results or extending a target. History and pending choices are
session-local. Keep the explicit Vault and equipment copy boundaries. The
strict verifier remains red on the documented coverage gaps.

The earlier renderer includes the [planning and comparison updates](POE2.md#planning-and-comparing-setups). Review the app changes, bundled data and rebuilt renderer together before pushing. See the [QA record](POE2-QA.md) for the December 15 checks and [next tasks](NEXT-TASK.md) for remaining work.

## Earlier calculation upgrade

- The production workspace adapter now resolves rolled weapon stats and exposes hit, resource, and survivability breakdowns. Existing screens use the same adapter and save formats. Future panels can read the new outputs directly. Scenario controls can supply optional encounter inputs through the adapter.
- The executable PoB Community 2.68.1 comparison matched 190 selected values across seven fixtures. The full regression passed 145 tests, including 57 calculation-engine tests, and the production bundle passed desktop and narrow Edge smoke checks. Those pinned comparisons are historical evidence for the earlier calculator and are not part of current PoE2 calculation validation.
- Settings now uses an opaque outer dialog and lightweight preference cards. The rebuilt renderer includes these styles and the calculation upgrade.

## Current state

- The React 19 / TypeScript renderer is the production frontend. The normal local app serves `renderer/dist` at **http://127.0.0.1:4317/**; the React preview on **4321** uses separate browser storage.
- `renderer/src/` owns screen composition. Reuse shared controls and design tokens for app-wide changes. `crafting-ui/features/` retains domain models/adapters and selected styles imported by React; the old vanilla shell and screen controllers are removed.
- `SpringSelect` is the shared dropdown used across screens. Recent work reduced dropdown motion and tightened the option highlight response.
- UI icons use `lucide-react` through `renderer/src/components/ui/icons.ts`. Keep future generic interface icons on this shared entry point. Preserve game-specific tree symbols and PoE artwork.
- The user prefers a compact, restrained interface and dislikes blocky panels and strong/violent motion. Keep motion modest and respect reduced-motion preferences, keyboard access, focus behavior, narrow screens, and offline use.
- Carbon uses charcoal panels and mint accents. Ink uses near-black panes and violet actions. Keep item art, rarity and modifiers together. In [equipment comparisons](PLAYER-DECISIONS.md#compare-a-ring), keep the incoming item separate from the selected slot and its effect on the character.
- [Interface ownership and preferences](UI-STANDARDIZATION.md#interface-themes) cover reversible palette overrides. Use the [browser checks](REACT-QA.md) after rebuilding the tracked renderer.
- The November 21 calculation upgrade records renderer typecheck/build success, isolated desktop/narrow Edge smoke checks, and a passing gear-editor regression for all ten slots. Earlier missing-Playwright notes describe an older environment, not that run.

## Preservation rules

- Keep using `127.0.0.1:4317` for existing saved data. `localhost` and port 4321 are separate origins.
- Do not reset or automatically migrate browser saves. Preserve existing keys and JSON formats for Character, equipment/gear, Skills, tree, Settings, themes, and calculation context.
- Crafting history is session-only and is lost on refresh. Avoid refreshing the user's active browser when a crafting session may be in progress.
- Preserve local-first runtime behavior, source uncertainty/unsupported-mechanics notices, generated datasets, artwork, raw sources, archives, provenance, and licenses. Keep game calculations in the engine packages.
- Preserve existing uncommitted work. Do not commit or push unless asked.

## Verification boundary

The archived November 21 run recorded 145 Node tests, 26 trial comparisons, 288 corpus comparisons and 190 selected external reference matches. These earlier calculator results are historical evidence only; their implementation and reference tooling have been removed from the PoE2-only product. They do not establish current calculation parity or release acceptance.

The original pre-migration engine/data SHA-256 baseline remains absent. Do not fabricate it or interpret later authorized engine changes as migration preservation proof. Historical browser runs remain separately recorded in [React QA](REACT-QA.md).

## Repository and release state

At the November 25 documentation review, main was clean and matched the locally recorded origin/main at 5b8b698; no remote fetch was performed. This is historical repository-state evidence and does not describe the current checkout.

## Next chat

Read [README](../README.md), [renderer README](../renderer/README.md), [START-HERE](../START-HERE.md), and [NEXT-TASK](NEXT-TASK.md), then inspect `git status` before editing. Use `http://127.0.0.1:4317/#character` for the Character route; this is not a claim about an active browser session. Inspect current Git status and preserve any existing work.

## Character Defence — November 25, 2026

Character now includes a compact Defence panel in the statistics rail. `DefencePanel.tsx` owns temporary incoming attack amount/type controls; `characterDefence` in the calculation adapter supplies an ephemeral encounter to the existing engine. With the control disabled, the panel uses the saved incoming physical-hit amount. No save keys or formats change. Max-hit thresholds, raw repeated-hit budget, fractional hits to depletion, and estimated landed-hit damage remain partial estimates. The panel exposes engine metric reasons and unresolved build effects and states the pool-routing and unsupported-mechanic assumptions.

## Theorycrafting — November 26, 2026

- Added a read-only `#theorycrafting` route in the earlier app. Its route and guide were retired in the PoE2-only cleanup; the dated implementation details remain historical.
- Skill-first results include source-matched supports, unique variants, passive nodes, exact individual mastery effects, and relevant ascendancy nodes. Unique-first results match skill tags against item-specific rules, state slot and mechanic conditions, and preserve the exact item variant/source identity.
- Fireball surfaces Heart of Flame with a 15-point legal Witch path, the Fire Mastery Exposure effect with its cluster prerequisite and 10-point path, Mastermind of Discord with the unmet Fire Exposure requirement and separate ascendancy cost, and Shaper of Flames. Attack-only and defensive-only nodes are not labeled as Fireball hit scaling; conditional source lines are carried into their cards.
- Doryani's Prototype lists pinned pure-lightning hit interactions, its non-Lightning restriction, nearby enemy resistance rule, and the hit versus damage-over-time distinction. It rejects hybrid physical/lightning minion spells and filters supports that add non-Lightning damage. Numeric output is suppressed because those material effects are not modeled. Replica Blood Thorn supplies the fixed-assumption calculated comparison example; the calculator holds the selected skill and encounter inputs constant.
- Verification on November 26: app engine/data typechecks and renderer typecheck passed; all 152 Node regressions passed; the focused Theorycrafting tests passed 16/16; the production renderer rebuilt; the pinned PoB 2.68.1 comparison matched 190/190 selected values across seven fixtures. Manual browser review exercised the built route, keyboard focus, unsupported DoT empty state, both selection modes, and narrow layout. The automated Theorycrafting Playwright script was not run because this workspace has no resolvable Playwright module; browser storage immutability is supported by the read-only screen implementation and its isolated-storage QA script, not a fresh automated sentinel run.
- The renderer build still emits existing Radix/Lucide `use client` and source-map notices plus the >500 kB bundle advisory. The pinned numeric fixture validates supported comparison behavior, not live-patch completeness or Doryani's unsupported item effects.
- Follow-up polish on November 26: all 559 pinned active gems are selectable, with the seeded supported options first. Cards lead with a larger result name and a concise source effect; generic support-compatibility labels and repeated unverified boilerplate are removed from the compact view. Costs, explicit requirements, and calculated deltas stay visible; full conditions, source IDs, provenance and assumptions remain in “Mechanic details.”
- The source-profile audit separates player attacks, summon casts, minion-owned damage, and proxy delivery; it adds defensible attack-hit coverage for gems such as Heavy Strike while leaving ambiguous creation, trigger, minion, and DoT actors explicitly unsupported. Passive effects scoped to mines, brands, totems, and traps are excluded when the selected hit lacks that delivery. Fireball no longer surfaces Blast Waves or Holy Conquest, while general projectile nodes remain eligible.
- Follow-up checks: focused index and ranking suites passed 21/21; app engine/data/calculation typechecks and renderer typecheck passed; the full Node suite passed 156/156 after allowing its two ephemeral loopback HTTP tests; Vite rebuilt the tracked production renderer. Browser QA script syntax passed. Manual isolated-browser review covered the built skill and unique flows, the 559-option picker, desktop and narrow layout, and the Fireball and Doryani examples. The scripted Playwright run and its storage sentinel remain unavailable because this workspace cannot resolve `playwright`; the read-only UI changes only local React state. The `npm` wrapper is unavailable in this shell, and the `pnpm` wrapper hit a restricted symlink step, so local Node/Vite entry points were used.

## Theorycrafting logic and UI review — November 27, 2026

- The retired Theorycrafting guide recorded public player examples and how
  clear, single-target damage and sustain influence links.
- The support shortlist checks PoB eligibility and a reviewed benefit rule.
  Each choice is evaluated independently, with explicit conditions for costs,
  damage sources, or changes in projectile coverage. Fireball recommends Fire
  Penetration for hits and Pierce or Greater Multiple Projectiles for clear.
- The result view groups links by purpose, keeps the selected skill prominent,
  and shows setup requirements in context. Tree paths require a connected
  notable before a Mastery. Reviewed Cluster Jewel options state their item
  requirement. Unique-first recommendations name the skills they apply to.
- The numeric starter example is base Fireball with and without the current
  Replica Blood Thorn. Qualitative rules cover other items and conditions,
  including Doryani's Prototype. All active gems remain selectable.
- Verification passed for the production build, app and renderer typechecks,
  all 170 Node regressions including 25 focused Theorycrafting tests, and all
  190 pinned PoB fixture checks. An index sweep exercised all 559 active gems
  in the default Witch scenario. It produced suggestions for 275 and an
  explanation for 284. Isolated Edge QA exercised both starting modes,
  keyboard controls, save immutability, and 390px, 768px, and 1440px layouts.

## Phase 3.3 status

Phase 3.3 is partial. The common progression domain covers all released classes and
levels 1–100; controlled references and the seeded mixed corpus are recorded separately
from historical comparisons. New pinned passive hybrid cases check 40 values across
five builds. Four new skill/support combinations check 58 values, with whole-skill DPS
remaining unknown for Firebolt and Frostbolt. See the
[validation guide](../calculation-engine/poe2/validation/README.md) for evidence and commands.

The current catalog audits classify source records and mechanic profiles. They do not
establish universal eligibility. The generated [Phase 3.3 coverage matrix](../calculation-engine/poe2/validation/phase33-coverage-matrix.json)
records current counts and remaining family gaps. The item audit finds 345 globally mapped,
494 unresolved, 275 local-context, 79 mixed-context, 78 skill-level-context, 36 attack-range,
six local-weapon and six bow-skill records among 3,108 modifiers. The tree text audit recognizes 1,278 of 6,443
lines. The skill audit finds 18 active gems with hit-clean source profiles, four with
DPS-clean source profiles, 14 fully reviewed support gems, and 21 Spirit gems with explicit
reservation rows. These are inventory profiles, not proof of end-to-end applicability or
numerical reference agreement.
The RePoE snapshot lacks general additional attack timing and intrinsic sceptre Spirit, so the
current generator supplements these fields from pinned PoB2 source data. Keep unsupported effects and
incomplete legality visible. The
[Phase 4 contract](../calculation-engine/poe2/validation/PHASE4-READINESS.md) describes
the supported domain and open evidence gaps. Phase 4 readiness remains open.

## Phase 3.3 equipment and passive gate

The focused `pnpm run poe2:verify-phase33-item-passive` command passes from the
app directory. The current generated rule-family matrix has zero unresolved
item/passive families. The skill, support and Spirit gate remains open, so Phase 4
readiness remains incomplete. Production calculations still use the independent
TypeScript engine. See the [equipment and passive evidence](../calculation-engine/poe2/validation/PHASE33-EQUIPMENT-PASSIVE-EVIDENCE.md)
for source scope, tests and conservative exclusions.
