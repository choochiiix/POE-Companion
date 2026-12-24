# Build Intelligence · December 16, 2026

## Current development status

The existing bounded previews and Doctor can use the verified metric-specific calculation contract, with positive legal and negative rejection cases recorded in Phase 3.3 validation. General constrained optimization is planned for Phase 4 and remains gated by the final skill/support/Spirit coverage requirement. See the [roadmap](../../POE2-PROJECT-ROADMAP.md) and [Phase 4 readiness contract](../calculation-engine/poe2/validation/PHASE4-READINESS.md). The workflows below describe the original bounded Build Intelligence release.

Local development build for PoE2 1.0.0 Hotfix 9. No installer or version change.

## Current authoring and review tools · December 23, 2026

The [Innovation Lab guide](INNOVATION-LAB.md) describes the current desktop workflows. The Studio is the build workspace (`renderer/src/features/poe2/studio/`), with source-checked starter kits, remix, comparison, progression, and build history. The same active Lab build supplies Skills, Theorycrafting and the printable Build Guide. Local Notes, Canvas, and Play Mode keep their own authoring records without granting allocations, equipment, or combat inputs.

- **Theorycrafting → Advisor and Experiment** use the exact selected grant, stat set, source level and linked supports. The `advisor/` modules extract applicable source facts and evaluate link proposals. The `theory-lab/` modules stage gear, passive paths, skill context and support changes in an independent trial. Recommendation ordering is based on source evidence, conditions, trade-offs and cost multipliers. Verified comparison values use the canonical selected-build calculation and its eligibility gates. There is no general damage score, automatic optimization or guaranteed upgrade. Conditional and unresolved effects remain visible. Link packages recheck each selected step and stage the completed verified package together. Individual trial stages and saved variants are explicit actions.
- **Skills** keeps the gem library and exact finder, editable socket groups, Link Studio A/B drafts, reusable socket presets, progression source rows and an assignment-based shopping sheet. The owner is `renderer/src/features/poe2/Skills.tsx` with `skill-index/` and `link-studio/`. Source compatibility, saved level or quality and exact requirement evidence are checked separately from calculated performance. Unresolved conditions, costs and imported link context remain visible.
- **Build transfers** use the same read-only import review for native JSON and foreign PoB2 or GGG guidance candidates. Equipment, skill groups, passive allocations and source omissions are shown against the active build before an explicit import action. See [PoE2 interchange](POE2-INTERCHANGE.md).

Production numerical results continue to come from `calculation-engine/poe2/` through the renderer's calculation adapter and evaluation gates. Phase 3.4 remains in progress and Phase 4 remains closed. The new research and planning workflows do not change the independent calculation boundary or the readiness contract linked above.

## Independent calculation workflow

Character Calculations and preview comparisons use the same Companion TypeScript provider (`companion-subset v2`) with current build inputs and the shared encounter. Character, comparison, Doctor and candidate equipment checks read the canonical engine result, including effective attributes and explicit requirement status. Imported item XML is retained as input metadata; its calculated totals are inert. Unsupported effects remain visible, and comparisons or upgrade recommendations suppress deltas when skill setup, weapon set, required inputs or unresolved effects prevent a fair result. This subset is not full game parity. See the [calculation validation guide](../calculation-engine/poe2/validation/README.md), [Phase 3 calculation guide](../calculation-engine/poe2/PHASE3.md) and [fresh TypeScript comparison report](../calculation-engine/poe2/validation/whole-build-typescript-report-phase3.json).

1. In Settings, expand **GGG .build guidance and PoB2 import**. Paste XML or code, preview the mapped build and review omissions. **Create separate variant** selects a new Lab copy. Rename it for the baseline. The original XML is inert variant metadata. It can increase archive size, so keep the original export separately.
2. In Character, set the campaign penalty, enemy resistance and optional hit-chance context (enemy Accuracy, target Evasion and attack distance). These inputs are session-only; comparison, Combat Sandbox, Build Doctor, upgrades and tree scoring share them. Encounter presets still store only penalty and enemy resistance. Class, level, equipment, selected weapon set, exact selected skill levels, effective requirements and enabled persistent reservations flow through the same calculation input. The Companion subset recalculates the current inputs. It does not display imported PoB totals as live results. Missing campaign rewards, resistance, critical inputs, unsupported support effects and configuration remain review items.
3. In Doctor, expand **Find upgrades / hit DPS**. The bounded search checks up to 20 shared paths, 20 first-support replacements and ring candidates from up to 10 other Lab entries. The targets are 75% effective fire, cold and lightning resistance each, 3,000 Life and at most five additional points. Unknown gem requirements can block every result. Support replacements require manual attribute verification. No successful complete-build optimization has been established.
4. **Draft resistance and life ring target** captures the current variant and encounter. Start a ring session, then choose **Use all three targets** for +80 Life, +30% Cold Resistance and +15% Chaos Resistance. The reference option accepts a limited subset of Companion-crafted rings. Socketed items, quality, variable implicits and unresolved imported rolls cannot seed it. Preserve your original. Preview the craft and choose **Test in new variant** to compare without applying.
5. Name a recipe and choose matching across tiers or exact IDs. Required targets can use all or any. Save before running the 500-trial background batch. Cancel terminates the worker. This version retains one saved recipe, reports spend ranges and medians, and does not automatically compare multiple strategies.

## First experiment

1. Open PoE2 → Character → Build Lab. Name an experiment, choose **Create from current** and check the active selector. Normal edits now affect this variant. Create a checkpoint before making changes.
2. Choose a skill in Skills. Use an eligible support replacement, an item library preview, or **Paste item** in Character, Items or Crafting. Review both inputs and unresolved effects. **Test in new variant** creates another copy. Applying to the active build is a separate action. Legacy equip buttons still edit the selected build directly.
3. In Character, expand **Compare builds** and select a baseline. The table evaluates both builds with the same campaign penalty and enemy resistances. Deltas require the same weapon set, selected skill and skill part; unresolved or unsupported effects suppress deltas. Attack hit DPS also requires supplied hit chance. A dash marks unavailable values or relative changes from zero. Resistance changes are percentage points. Changed inputs show the saved fields, without attributing a total delta to a specific modifier.
4. Add notes and milestone snapshots on a variant. A milestone level describes a goal and never changes point budgets. Checkpoint and milestone copies open as variants. Export the lab archive before clearing browser data. Archive imports append separate variants after preview. Settings exports or replaces the active build in the existing native format.

## Explore and refine

- **Character → Build Doctor** checks modeled resistance against an editable goal, equipped level and supplied attributes, and unresolved effects. The default goal is 75% at zero campaign penalty. Partial results cannot verify a goal or approve an upgrade. Missing attributes, Spirit reservation, conditional effects, weapon and gem requirements need manual review. Sensitivity adds one temporary normalized modifier at a time. It covers life, Energy Shield, spell or attack damage and cold resistance.
- **Character → Calculations → Incoming hit → Combat Sandbox** uses the hit size, type and campaign penalty above it. Compare two builds, set the common enemy resistance, inspect 20 landed hits and save one scenario. The table and curves exclude avoidance, sustain and recovery. The physical curve requires an armour value. Offence covers the adapter's selected repeating hit only. The pinned Lua checks cover armour and attack hit chance only.
- **Theorycrafting → Mechanic first** shows qualitative edges and text candidates. Start a draft or seed a variant with a selectable candidate skill. Check conditions and supports manually. The catalog contains nine topics and limited chains. It does not verify every producer or payoff.
- **Skill tree → Legal path suggestions** explores a bounded shared frontier, up to 100 evaluated candidates and 20 displayed paths. Select 1–10 points, choose a cost or modeled gain objective, then show and preview the complete path. Generic attributes default to Strength. Review choices, current budgets and unsupported effects. No weapon-set-specific optimization. Tree comparison lists added and removed IDs and retained count. It has no set-specific heatmap.
- **Crafting** accepts a resistance draft from Doctor. Select a base and tier, inspect the stat range and add required, preferred or optional minimums. Legacy recipes use exact IDs. New recipes can match the same stat across explicit tiers. Eligibility describes the current state. Compound transformations, locks, fractured predicates and replacement sequences are not solved.
- Apply supported operations and fork at the current or a past successful step. History, RNG and armed Omen remain in memory. **Save recipe** stores one base, level, seed, currency steps, consumed Omens, targets and spend. Socket histories cannot be saved as recipes. Loading recipe JSON is temporary until explicitly saved. Replay creates a separate session. The 500-trial batch uses deterministic independent seeds and stops a trial on an invalid step. Counts include stopped trials. Uniform eligible-ID sampling and +1 percentage point quality are model assumptions. Roll position within a range is unrelated to spawn odds.
- Use the **Crafting** item preview or test a compatible Augment before inserting it. Socket effects count only for simple global life, mana, Spirit or resistance lines. Bonded effects and cross-item limits need review. The currency roster is unchanged at 107 usable and 81 reference entries.
- **Search** or Ctrl/Cmd+K opens the local catalog. Inspect a result, open a gem, passive, currency reference, item or build, or bookmark it. Modifier records list linked bases. Bookmark bases to set level, priority and notes, then preview a Show-only filter snippet for manual merging. The first matching rule wins. Only watched bases are exported. Glossary entries remain reference text.

## Transfer and storage

English item paste requires a resolvable pinned base. Unknown, local, socket and quality lines stay in raw text. Check the game, variant and rolls manually. The preview uses pinned base properties and supported global lines. Pasted items cannot seed crafting sessions.

Settings → **GGG .build guidance and PoB2 import** accepts local JSON, XML or a compressed code. GGG plans remain guidance and do not grant allocations or reconstruct inventory. Export maps source tree IDs, weapon-set allocation references, ascendancy, active gem IDs and linked support IDs where canonical values exist; supported canonical edits replace matching plan lists while unrelated source fields remain. Inventory hints and level intervals are retained from an imported plan but are not generated because the canonical build has no verified mapping. PoB2 uses a 2 MiB code/XML input limit. The active tree, equipment references and skill groups for sets 1 and 2 map where possible. Unsupported rolls, local/socket semantics and some inactive source-only records remain inert. Imported calculation totals never enter current results. Saved encounter presets hold the validated campaign penalty and enemy resistance; imported extra inputs can be retained with a preset as typed references and stay inactive. Applying a preset changes only the supported Lab inputs. The isolated semantic roundtrip passed; this does not establish external-client acceptance.

The original working key is `poe-companion.poe2.build.v1`. New keys use `poe-companion.poe2.` followed by `lab.v1`, `recipe.v1`, `scenario.v1` or `bookmarks.v1`. The lab supports 30 variants, 20 checkpoints and 30 milestones per variant, subject to size and browser quota. Its separate `poe-companion-poe2-lab` envelope pins game, version and snapshot. Bookmarks, recipes and scenarios are outside that archive. Reload selects Working Character. Export session-only changes before closing the tab. Continue using the same origin and port.

## Evidence

The pinned tree, skill and RePoE data supply IDs. The [GGG experimental v1 schema](https://www.pathofexile.com/developer/docs/game) and [filter conditions](https://www.pathofexile.com/item-filter/about) were consulted December 16. Local PoB2 transfer follows v0.26.0 [code decoding](https://github.com/PathOfBuildingCommunity/PathOfBuilding-PoE2/blob/v0.26.0/src/Classes/ImportTab.lua), [build identity](https://github.com/PathOfBuildingCommunity/PathOfBuilding-PoE2/blob/v0.26.0/src/Modules/Build.lua) and [skill IDs](https://github.com/PathOfBuildingCommunity/PathOfBuilding-PoE2/blob/v0.26.0/src/Classes/SkillsTab.lua). No new numerical game rule or pinned data change.

Historical checks used Node 24.24.0 with local TypeScript and Vite entry points. PoE2 defence comparisons matched 11/11, and the then-current app and renderer suites passed. These dated results are retained as evidence and are not a fresh verification of the PoE2-only cleanup.

Run `node scripts/test-build-intelligence.mjs` with PLAYWRIGHT_MODULE pointing to Playwright. It uses a random local port, isolated Edge profiles and ignored captures. The final run passed variant edits, checkpoints, archive append, item preview, sandbox, search reveal, bookmark, mechanic draft, path preview, fork, recipe replay, cancellation and 500 trials, PoB2 code import, wrong-game rejection, guidance export preview, concurrent-tab staleness and quota fallback. Existing transfer, build-flow and seven-route workspace QA also passed. At 1440 px the workspace script recorded 1,135 ms for Character and 560–1,086 ms for other first visits. It also checked 768 and 390 px. These are local QA timings, not a performance guarantee. Historical migration evidence remains separate.

The then-current isolated browser checks covered the Build Intelligence flows listed above. Historical migration evidence is summarized in [React QA](REACT-QA.md).

### Reproduce from the app directory

Use a resolvable PLAYWRIGHT_MODULE and Edge. These direct commands match the local package scripts without installing or relinking dependencies.

```sh
node node_modules/typescript/bin/tsc --project crafting-engine/tsconfig.json
node node_modules/typescript/bin/tsc --project calculation-engine/tsconfig.json
node --experimental-strip-types --test crafting-engine/test/*.test.ts crafting-ui/test/*.test.mjs calculation-engine/test/*.test.ts
node --experimental-strip-types --test calculation-engine/test/*.test.ts
node --experimental-strip-types scripts/compare-poe2-defence.mjs
node --experimental-strip-types --test "renderer/src/features/poe2/*.test.*" "renderer/src/features/compendium/*.test.*" "renderer/src/features/items/*.test.*"
node scripts/poe2-manifest.mjs --strict
node scripts/poe2-crafting-audit.mjs
cd renderer
node node_modules/typescript/bin/tsc --noEmit
node node_modules/vite/bin/vite.js build
cd ..
node scripts/test-build-intelligence.mjs
node scripts/test-poe2-transfer.mjs
node scripts/test-poe2-build-flow.mjs
node scripts/test-poe2-workspace-qa.mjs
```
## Imported skill state · current contract

PoB2 skill group enabled states and recognized support level, quality and enabled values are retained in additive build fields. Disabled groups do not reserve Spirit or supply the selected calculation. Exact source-backed support levels and quality may enter the independent engine where its supported rules establish applicability. Unresolved levels, conditions and effects remain diagnostic. The partial PoB2 export reports omissions and uses the current Lab encounter. Imported encounter settings remain inert until explicitly applied.
