# POE Companion product review

**26 December 2026 · main at `32bcd455` · Path of Exile 2**

[Recommendations](#what-i-would-build-next) · [Competitor features](#competitive-comparison) · [Delivery and tests](#delivery-and-validation)

## What I would build next

**Make Companion the place a player checks before spending currency or changing a build.** Start with a player following a guide who finds a ring. They need to know which slot it fits, what stops working, whether they own a fix and how much better a replacement would have to be. Companion already has most of the information needed to answer that question.

My primary audience assumption is a desktop player who follows or adapts builds and wants help making decisions while playing. For a dedicated theorycrafter, I would move **Protect this interaction** up alongside item comparisons. These are product judgments based on the repository and competitor capabilities. I have no usage analytics or player interviews.

| Order | Deliverable | Player benefit | Relative effort |
| --- | --- | --- | --- |
| Start here | Compare a copied item across every supported slot against selected goals | Make a decision before replacing gear | Medium for rings |
| In the same release | Clear starter blockers, load a small start catalog and show the data patch | Reach a trustworthy first comparison | Small for loading, medium for evidence |
| Before promoting current-patch support | Review affected builds on patch changes and support conditional slots | Keep old plans usable and identify stale advice | Large |
| Next | Pair a character and a guide, then evaluate the steps between them | Follow a plan without breaking the build halfway through | Large |
| Next | Recheck saved interactions after edits | Protect the reason a build works | Medium for a few proven rules |
| After item goals work | Compare owned, purchased and crafted options under one budget | Know when to stop spending | Large |
| Before schema changes | Preview and restore a complete local workspace | Keep the history and research behind a character | Medium to large |

Effort is relative. A small change stays inside one workflow. A medium change reuses existing models across screens. A large change expands data contracts, mechanics or persistence. These are sequencing suggestions, with backup and compatibility work preceding changes to saved formats.

## 1. Give every item the same comparison

### A result from the current code

I used the [level 100 Monk test character](../renderer/src/features/poe2/intelligence/doctor-supported-fixture.json) and the [item editor](../renderer/src/features/poe2/item-editor/item-bridge.ts) to create an item level 82 Iron Ring with +120 Life, +28 Strength and +31% cold resistance. The player wants to retain at least 75% fire, cold and lightning resistance and increase Life.

| Scenario | Life | Fire | Cold | Lightning | What the player can do |
| --- | ---: | ---: | ---: | ---: | --- |
| Current character, either penalty below | 3,068 | 75% | 75% | 75% | Keep as baseline |
| Replace Ring 1, 0% penalty | 3,074 | 70% | 75% | 70% | Find 5 points each of fire and lightning |
| Replace Ring 2, 0% penalty | 3,074 | 75% | 75% | 75% | Meets the selected goals |
| Replace Ring 1, −30% penalty | 3,074 | 40% | 75% | 40% | Misses two goals |
| Replace Ring 2, −30% penalty | 3,074 | 75% | 71% | 75% | Find 4 more points of cold |
| Replace Ring 2, −30% penalty, +35% cold roll | 3,074 | 75% | 75% | 75% | Meets the selected goals |

The candidate adds the same **6 Life** in both slots. Ring 1 currently supplies fire and lightning. Ring 2 supplies cold. The existing [Life ranking helper](../renderer/src/features/poe2/optimization/rank-equipment.ts) correctly ties them on Life, then uses input order. With Ring 1 first it gets rank 1. A player asking to keep three resistance caps needs the other answer. The helper is doing exactly what its single objective requests.

I tested both slots, all five rolls from +31% through +35% in the same affix tier, and penalties of 0%, −10%, −20% and −30%. All 40 candidate evaluations had verified equipment and passed the per-metric comparison checks for Life and the three elemental resistances. Each comparison used one shared encounter. The experiment establishes those four metrics only.

### Where the workflow breaks

- [Paste Inbox](../renderer/src/features/poe2/paste-inbox/LootComparison.tsx) already compares modifiers and requirements and opens a proposal for one selected destination. The player has to switch slots and remember the other outcome.
- [Build Doctor](../renderer/src/features/poe2/intelligence/Doctor.tsx) has two different actions. Its preset sends 80 Life, 30 cold and 15 chaos into a [Ring 1 objective](../renderer/src/features/poe2/intelligence/lab.tsx). Its [separate gap button](../renderer/src/features/poe2/intelligence/audit.ts) sends the current shortfall without an outgoing slot. A character at 63% cold who removes a 20% cold item needs 32 points on the replacement to reach 75%, assuming no other effects change. Sending 12 misses that loss.
- [Find upgrades](../renderer/src/features/poe2/intelligence/Upgrades.tsx) checks up to 20 paths, 20 first-support substitutions and Ring 1 from up to 10 other builds. Its [fixed requirements](../renderer/src/features/poe2/intelligence/constraints.ts) include 3,000 Life, 75% elemental resistance, up to five points and a hit DPS gain. This screen serves a specific offensive search. A leveling player fixing cold resistance or an Energy Shield build needs different goals.
- [Target equipment](../renderer/src/features/poe2/target/TargetGear.tsx) knows about Vault items. [The desktop overlay](../renderer/src/features/poe2/market/TradeOverlay.tsx) goes to live pricing. Each is a useful entry point for the same decision.

### First release scope

1. Add **Compare all slots** to the existing item preview. Show the current setup, one column per supported destination, and a short explanation. Start with rings, then weapons and their off-hand consequences. Keep the existing detailed modifier view below.
2. Let the player pin goals per build. Start with a Life or Energy Shield minimum, individual resistance floors, required attributes and optionally remaining Spirit. Display **Meets goal**, **Misses goal** or **Need more information** for each check. Show exactly what input would resolve an unknown. Gate damage separately.
3. Reuse [canonical evaluation](../renderer/src/features/poe2/evaluation.ts), [equipment changes](../renderer/src/features/poe2/character-model.ts) and [swap evidence](../renderer/src/features/poe2/target/swap-order-model.ts). Rebuild the candidate with the old item removed. Recheck all affected requirements, maximums and active sets. Simple subtraction can suggest a target, but the evaluated replacement decides whether it works.
4. Give the same comparison to Paste Inbox, Vault, Doctor and Workshop. Carry the selected build and revision, encounter, set, destination, exact item, snapshot and goals. Recompute after any change. A stale overlay must show which character it is evaluating and ask the main window for fresh context.
5. Offer **Save to Vault**, **Try on a copy**, **Find a matching item** and **Draft a craft**. Carry the missing amounts and slot forward. Keep changes to the original build explicit. A partial listing or unresolved import should ask for full item text before evaluating the roll.

**Ship when** the Monk cases above reproduce from Paste and Vault, the −30% case can open a +35% cold target for Ring 2, changing the active build invalidates an old result, and an unresolved requirement cannot pass. This is a comparison of explicit choices. The [general optimizer gate](../calculation-engine/poe2/validation/PHASE34-FINAL-REVIEW.md) stays closed.

## 2. Make the first session useful

### A number and a verified comparison are different things

I generated the three offered starter choices for each of ten classes with [the real Studio constructor](../renderer/src/features/poe2/studio/model.ts). Each was level 1 with no ascendancy, no support gems, weapon set 1, enemy resistance 0 and campaign penalty 0. I evaluated the resulting builds with the same [metric checks](../renderer/src/features/poe2/evaluation.ts) that [Studio](../renderer/src/features/poe2/studio/Studio.tsx) uses.

| Metric | Numeric value as created | Eligible as created | Eligible with known empty tree and rewards absent |
| --- | ---: | ---: | ---: |
| Life | 30/30 | 0/30 | 27/30 |
| Cold resistance | 30/30 | 0/30 | 27/30 |
| Remaining Spirit | 0/30 | 0/30 | 27/30 |
| Average hit | 25/30 | 0/30 | 2/30 |
| Hit DPS | 25/30 | 0/30 | 0/30 |

The default starter has no explicit passive allocation or campaign reward history. The evaluator correctly withholds comparisons that depend on those facts. A resistance penalty of zero says nothing about reward choices. Declaring rewards absent alone, or adding a manually budgeted empty tree, still yielded zero eligible Life results.

In a **diagnostic control only**, I supplied a class-matched empty tree, explicit zero budgets for ordinary, ascendancy and all three weapon sets, controlled provenance and all 18 reward entries marked absent. The three remaining Life exceptions were Huntress choices with unverified equipment. All three flagged the Hardwood Spear’s granted Spear Throw as unresolved. Damage still needs separate evidence. These results describe starter fixtures, with no implication about the percentage of imported builds that will work.

**Change the entry screen.** Offer **Start fresh**, **Import my character** and **Compare with a guide** in Studio. Give a genuine level-one fresh plan an explicit, validated empty allocation and unearned rewards. Derive that state from the chosen starting conditions. Keep higher-level plans, edited budgets and incomplete imports unknown until established. The controlled test state is an internal evaluator input, outside the ordinary [save validator](../renderer/src/features/poe2/platform.ts). Never stamp a manual budget as verified.

For later levels, show earned, spent and unconfirmed points by source. Tie campaign choices to the existing planner, revalidate after edits and let a player act on the blocker beside the number. Reuse [Resolve blockers](../renderer/src/features/poe2/theory-lab/Readiness.tsx), [passive legality](../renderer/src/features/poe2/build-legality.ts) and [campaign calculations](../calculation-engine/poe2/campaign.ts). Distinguish a missing player input from a mechanic the engine cannot model. The second case needs a clear limitation, with no busywork for the player.

**Ship when** a normal save and reload reproduces the supported defensive results for the 27 fixtures with valid evidence, all three exceptions explain their blocker, and no DPS result gains eligibility just because the starting state became explicit.

### Load just enough data to create a build

The [workspace](../renderer/src/features/poe2/Workspace.tsx) already loads its 12 main pages lazily. Studio has eight tabs. Put the starting actions and next decision in Studio to keep navigation familiar. Inside Studio, [the shared calculation loader](../renderer/src/features/poe2/Comparison.tsx) waits on five JSON requests before the New Build form renders. Those files total **69,465,688 bytes** on disk. Items alone account for **52,092,428 bytes**.

In memory I kept the full character catalog, the 22 distinct starter gem records, eight weapon bases and the patch identifiers. This serialized to **757,271 bytes**. After a JSON round trip, all 30 outputs from `newCharacter` were deeply equal to their full-catalog equivalents. That is about 99% less JSON for this specific step. It does not measure launch latency or include art, JavaScript or later calculations.

Generate this subset from the same pinned data, extend the [starter tests](../renderer/src/features/poe2/studio/kits.test.ts) with parity checks and fetch the full catalogs on demand. Show a precise loading state if evaluation is still pending. Measure cold and warm time to the first usable selection, first comparison and memory after opening several workspaces on the packaged desktop app. Preserve draft state on tab changes.

## 3. Make patch changes visible at the point of use

The [source record](POE2-SOURCES.md) pins the product to **1.0.0 Hotfix 9** and the tree to 1.0.0. I checked the [bundled tree](../renderer/public/poe2/tree/tree.json) against [Grinding Gear Games’ 1.0.1 notes](https://pathofexile2.com/community/post/24252). The differences affect decisions players make.

| Local record | What changed in 1.0.1 | Consequence |
| --- | --- | --- |
| Shaper of Winter `18849` and Shaper of Storms `39640` are separate | Merged into Shaper of Storms with changed connections | Warn affected Stormweavers to review their allocation and routes |
| Entwined Realities `32905` says Medium radius | Radius increased to Very Large | Recheck an Oracle's path options and previously unreachable choices |
| Adaptive Skin `43250` says +1% conditional maximum resistance | The bonus increased to +2% | Recheck the displayed rule and any dependent defense claims |

Keep reproducible snapshots. Let a player see the active game data version, engine coverage and market league or quote date separately wherever they make a decision. The [build validator](../renderer/src/features/poe2/platform.ts) rightly rejects a mismatched native snapshot. A patch bump alone could strand exported builds.

**Build a patch review workflow.** Generate one version manifest from approved pinned sources for the loader, calculations and export paths. Extend [Discover's catalog replay](../renderer/src/features/poe2/discovery/CatalogChanges.tsx) to intersect changed rules and IDs with saved builds, routes, item plans and protected interactions. Distinguish changed effects, missing IDs, topology changes and unresolved mappings. Offer read-only inspection and export of the original, a change preview and an explicitly confirmed copy on the new snapshot. Keep the original intact. Never silently move passive points.

**Fix equipment that depends on the tree.** The local Ritualist node `34785`, Unfurled Finger, grants an additional ring. The [character slot type](../renderer/src/features/poe2/character-model.ts), [native validator](../renderer/src/features/poe2/platform.ts) and [Discover legality](../calculation-engine/poe2/discovery/legality.ts) recognize two ring positions. The [tree mechanic is deferred](../calculation-engine/poe2/deferred-tree-mechanics.ts), and a test with a third slot was rejected. [Solved Exile](https://app.solvedexile.com/manual/poe2) documents a useful behavior here. The extra ring remains visible and inactive after the passive is refunded.

Derive available slots from proven grants in one place and share that result with import, editing, comparison, Vault, target plans and exports. Preserve an inactive item without granting its stats. Test allocation, refund, reload, reallocation and partial external transfers. Until supported, surface a specific warning for the affected build.

## 4. Turn a guide into a sequence the current character can follow

[Target](../renderer/src/features/poe2/target/TargetScreen.tsx) already has progression, equipment, swap order, gems, passives and metrics. [Import review](../renderer/src/features/poe2/ForeignTransfer.tsx) preserves foreign source information. [Swap order](../renderer/src/features/poe2/target/swap-order-model.ts) already detects resistance losses and newly unmet requirements while holding level, skills, passives and campaign state fixed.

There is a concrete inconsistency worth fixing first. [Studio's Continue suggestions](../renderer/src/features/poe2/studio/spotlight-model.ts) check missing notables, then gems, then call the equipment planner with an empty Vault. Target Equipment uses actual Vault entries. A player can own a matching item and still see a generic preparation prompt. Following that prompt opens Target, whose initial view is Progression. Pass the same Vault readiness and assignments to both, then deep-link the exact item, gem socket or node and restore keyboard focus there.

**The larger change** is a reusable pairing of **My character** and **Guide stage**. Put the two import actions together. Support the existing variants and checkpoints, PoB2 interchange and official guidance. Preserve [guide hints](../renderer/src/features/poe2/interop/guidance.ts) as hints until exact gear, rolls and missing configuration are known. When the player imports a fresh character, preview progress and changed assumptions while retaining the earlier plan.

- Show **Ready now**, **Needs a prerequisite** and **Check in game**. Give each entry one action and a reason. Let the player choose a stage by level, budget or intended setup.
- Order the next few changes by dependencies. For example, install an owned attribute item, recheck the new weapon, then change the linked gem. Evaluate each intermediate state with its actual level, set, allocation, rewards, skill requirements and Spirit. Flag a sequence that breaks halfway even if its endpoint is legal.
- Where a second item could compensate for a failed swap, allow the player to stage that exact pair and inspect both orders. Keep later-level projections separate from current-level improvements.
- Reuse the [Guide export](../renderer/src/features/poe2/guide/ExportGuide.tsx) for a compact next-session checklist, with assumptions and missing inputs preserved. A regular re-import should acknowledge completed steps and retain personal detours.

**Ship when** an owned target item links to its exact Vault copy, a future gem reports its prerequisite, a two-step swap exposes the unsafe order and re-importing the current character preserves the target and notes.

## 5. Protect the mechanic that makes a build interesting

One of the strongest assets in the repo is [Discover](THEORYCRAFTING.md). It already explores connections from either end, searches for missing links, distinguishes failed interactions, stages isolated trials and replays saved ideas across catalog versions. The [catalog audit](theorycrafting-catalog-audit.json) counts 19,456 records and 58,794 clauses, with 7,202 clauses mapped by current rules. Some text serves only as reference. Show the evidence for a specific interaction and avoid treating catalog size as a measure of mechanical coverage. The [documented benchmarks](THEORYCRAFTING-BENCHMARKS.md) offer a ready-made product example.

A player has Voltaxic Rift, Beyond Reach and Yoke of Suffering. They care about enabling several ailment types. Let them select **Protect this interaction**. When they replace the quiver, explain that this route loses its Freeze and Electrocute buildup sources. Show which path still provides Shock and whether a different link could enable Ignite. If the player chooses an effect that prevents ailments, show the exact conflicting step and its source.

Run those checks on pasted items, swaps, gem edits, imports, milestones and patch previews. A warning should distinguish **rule still present**, **condition unconfirmed**, **source removed** and **conflict**. Link back to the specific source, condition and isolated trial. A rule permitting an ailment cannot establish that it lands, overlaps on a boss or raises sustained DPS.

This is a promising reason to keep using Companion after importing a guide. A player can protect what matters even when a complete DPS ranking is unavailable. Start with one benchmark chain, a contradictory support and an alternate path. Test that removing and restoring a source changes the warning without modifying the saved concept.

## 6. Put an actual spending decision in Workshop

The [Workshop](POE2-CRAFTING.md) already has seeded branches, a practice bench, recipe steps with stopping conditions and sampled outcomes. [Character Fit](../renderer/src/features/poe2/craft-lab/character-fit-model.ts) tests up to 40 evenly spaced recorded trials on one slot and one selected metric. The [cost panel](../renderer/src/features/poe2/market/CraftCost.tsx) accepts cached estimates and manual prices. Build on these pieces.

1. **Start with the missing roll.** Open the Ring 2 plan at +35% cold with the selected Life and resistance floors. A minimum of +35% matters even within a tier spanning +31–35%. Show exact Vault copies first. In solo self-found mode, omit buying and track owned materials.
2. **Compare choices under one budget.** Include keeping current gear, an owned item, a fully pasted offer with a manually entered ask, and one or two saved recipes. Freeze the league, currency, timestamp, base cost and material prices for the run. Flag missing or stale quotes. An unpriced component must never count as free.
3. **Allow bounded decisions.** Add explicit retry, keep, salvage and abandon branches with attempt and cost limits. Count replacement bases and failed attempts. Preserve the seed, decision path and ledger for replay. Show median and high-end simulated spend across all runs, success-only spend separately, and how often the budget stops the recipe.
4. **Check the resulting character.** Show how many runs completed, how many were sampled, how many were evaluable and how many met every selected requirement. Report excluded cases separately. The current binary spawn flags and provisional rolls limit what can be inferred. Label observed simulation outcomes and price assumptions clearly. Withhold claims of exact game odds or guaranteed expected costs.
5. **Give the player a way to find the base.** Add a temporary highlight to the existing [filter set](../renderer/src/features/poe2/filter-studio/model.ts) for supported bases and item levels. Preview it, explain which goal created it and suggest retiring it once the target is filled. Keep unknown affixes out of the filter promise.

**Ship when** a seeded retry consumes the correct resources, a missing price leaves the total incomplete, replays reproduce the same distribution, and a craft that fixes cold while breaking fire is visibly disqualified for this plan.

## 7. Make the workspace portable and the online boundary clear

**Backup and sharing serve different purposes.** The [storage inventory](POE2-STORAGE-AUDIT.md) shows how variants, target links, notes, boards, pins, Vault copies, loadouts, recipes, filters and market records live in separate stores. Desktop and browser profiles can differ even at the same address. The [Lab](../renderer/src/features/poe2/intelligence/lab.tsx) protects against concurrent changes, limits its encoded store to 4.9 MB and falls back to session memory when storage fails. A native build export covers only part of a player's work.

- Offer an opt-in private workspace archive with a version manifest, stable cross-references and a clear list of included data. Let players choose sensitive records and original imported files. Exclude credentials, caches and pricing history by default. Make temporary saves and unsaved live Workshop branches visible before closing.
- Validate everything before restore. Preview collisions, unsupported versions, size and missing links. Restore as copies with remapped IDs, retain the previous state on failure and require consent for changes. Test one build with a linked target, note, loadout, recipe and filter across isolated profiles.
- Offer a separate shareable guide containing selected milestones, goals, patch, assumptions, supported exports and known gaps. Preview the outgoing contents. Leave private notes, raw imports and trading history out by default.

**Keep price checking optional.** The [Market guide](POE2-MARKET.md) describes two network paths. Background sync uses cached feeds and needs a shared relay for packaged clients. The [hotkey flow](../renderer/src/features/poe2/market/LiveTrade.tsx) can search live offers independently of that switch. It uses an undocumented interface and a limited set of explicit modifiers. A listing summary is insufficient to reconstruct a rolled item.

Make **Compare locally** an independent action that works fully offline. Show the selected league, data sent and quote age before optional pricing. Provide copyable criteria and a manual offer entry path. Review the existing provider and hotkey behavior against [GGG's developer policies](https://www.pathofexile.com/developer/docs) before distribution. GGG restricts access to internal endpoints, limits clipboard reads to manual key presses and currently says new applications cannot be processed. Confirm authorization before expanding that integration. Keep the roadmap useful without a new API registration. I did not test a live provider or assess the project's authorization status.

## Competitive comparison

These are publicly documented capabilities checked on 26 December 2026. They show what a player can expect from similar tools. This review did not independently test competing engines, verify their accuracy or benchmark their speed.

| Product | Feature worth studying | What Companion should take from it |
| --- | --- | --- |
| [Path of Building 2](https://github.com/PathOfBuildingCommunity/PathOfBuilding-PoE2/blob/dev/help.txt) | Item sets, level-specific skill sets, paste from trade and upgrade searches | Let a player move from a copied item to a reversible change with visible assumptions. Keep the independent TypeScript engine. |
| [Solved Exile](https://app.solvedexile.com/manual/poe2) | Spirit breakdowns on skill cards, level-specific guide imports and conditional equipment slots | Explain inactive gear and unavailable skills precisely where the player edits them. |
| [PoE2 Guide Check](https://github.com/lurio84/poe2-guide-check) | Compares two build codes and ranks differences by measured DPS and effective health | Start with paired inputs. Extend the comparison to prerequisites, intermediate states and owned alternatives. |
| [Mobalytics](https://mobalytics.gg/poe-2/guides/build-files) | Guides can supply multiple in-game build files for progression stages or budgets | Offer stage selection during import and export. Retain evidence about incomplete equipment. |
| [poe.ninja Builds](https://poe.ninja/posts/launching-builds) and [Time Machine](https://poe.ninja/posts/dawn-of-the-hunt) | Passive popularity maps and historical league snapshots | Compare a player's saved stages or chosen reference builds over time. Label popularity separately from mechanical benefit. |
| [Exile Advisor](https://github.com/MrAnderson-101/exile-advisor) | Copied-item advice, gear goals, boss cards and personalized filters | Put an actionable conclusion first, with the requirement and calculation evidence one click away. |
| [ExileLens](https://github.com/arewoz/ExileLens) | Evaluates items against a PoB2 build and offers experimental weighted trade searches | Show the selected character and the exact roll that changes the outcome. Keep local comparison usable without a separate installed calculator. |
| [Exiled Exchange 2](https://github.com/Kvan7/Exiled-Exchange-2/blob/master/docs/quick-start.md) | Hotkey price checks, grouped resistance filters and editable ranges | Allow broader search criteria while preserving the player's individual elemental floors during final evaluation. |
| [Path of Crafting](https://pathofcrafting.com/guides/introduction-to-crafting) | Conditional paths, outcome and cost distributions, explicit weight assumptions | Record the recipe and prices for a run. Invalidate results when assumptions change. |
| [PoeStash](https://www.poestash.com/poe2/craft/simulator) | Conditions, jumps and transparent limits on community estimates | Explain what the simulation knows about each base and where cost claims must stop. |
| [PoE2Craft](https://poe2craft.com/) | Build import, ordered recipes, recovery after misses and shareable progress | Open Workshop at the player's current step and preserve the reason for the target. |
| [NeverSink and FilterBlade](https://github.com/NeverSinkDev/NeverSink-Filter-for-PoE2) | Visual and sound cues for important drops with filter customization | Generate a small reversible set of target highlights that complements a player's existing filter. |
| [PoE2DB](https://poe2db.tw/us/Spark) | Detailed gem requirements, levels and effect tables | Take the player to the exact level, source and field behind a blocked comparison. |

**Implication.** Several peers already answer “Is this an upgrade?” or “Where do I differ from the guide?” Companion has a stronger opportunity in the follow-up questions. Which requirement fails along the way? Can an item I own fix it? Will I lose my interaction? What minimum roll changes the answer? The existing Vault, crafting simulator, rule explorer and evaluator can answer parts of this together.

## Delivery and validation

**First development cycle.** Create regression fixtures for the Monk swap and starter matrix. Make Studio and Target agree on owned items. Ship the all-slot ring preview and the small start catalog behind the existing screens. Show the pinned data version. Keep patch migration and broader slot support on an explicit compatibility track. Confirm the new workflow with three real player tasks before adding more automation.

| Player task | What to observe |
| --- | --- |
| Start a character and identify a trustworthy stat | Time to first usable result, whether the player can explain a blocked value and whether the next action resolves it |
| Compare a ring, then change the resistance penalty | Correct destination, recognition of the four-point deficit and ability to carry the requirement into a saved plan |
| Follow a guide using an item already in the Vault | Whether the player finds the owned copy, notices an unsafe intermediate step and can undo the experiment |

Measure these with local fixture runs and voluntary usability tests. No background telemetry is required. Track the share of attempted comparisons with supported answers by metric and input type. Keep unknown and rejected cases separate. A higher answer rate obtained by weakening eligibility is a regression.

**Defer** unrestricted optimization, hosted build publishing, another standalone reference screen and automatic claims about exact crafting odds. The [roadmap](../../POE2-PROJECT-ROADMAP.md) keeps general optimization closed. The [December 22 review](../calculation-engine/poe2/validation/PHASE34-FINAL-REVIEW.md) records 44 open source groups and 680 missing original Spirit cost rows. Preserve that boundary, the deferred Spirit research and the external-only use of PoB2 for development validation and file interchange.

### Engineering checks and scope

- The crafting engine, calculation engine and renderer TypeScript checks passed. The Node regression run passed **2,009 tests**, including the desktop trade tests.
- The [Discover audit](../scripts/poe2-discovery-audit.mjs) passed. The separate [benchmark check](../scripts/poe2-discovery-benchmarks.mjs) failed because [the stored snapshot](theorycrafting-benchmarks.json) differed from regenerated output. An in-memory field comparison found four changed summaries, covering the two Yoke of Suffering versions, Stormbreaker and Harness the Elements. No other fields differed. Review the numerical wording against the pinned source before refreshing the snapshot. Keep the check strict and show the changed fields on failure.
- Automate typechecks, regression tests, starter parity, the discovery checks and production independence in a fast preflight. Keep the existing [integration script](../scripts/verify-integration.mjs) for the built renderer, browser and offline workflows. Include a packaged desktop test for import, backup, comparison and recovery before distribution.
- The ring experiment used `IncreasedLife8`, `Strength7` and `ColdResist6` via `structuredSnapshot`, then `equipmentPatch`, `validateBuild`, `evaluateBuild` and `comparisonGate`. The starter control used `controlled-level-only` in memory and the reward IDs in the [engine model](../calculation-engine/poe2/model.ts). No personal saves or production fixtures were edited.
- This is a source, local data and model review. I did not run a full browser or packaged Electron session, exercise a live game client, measure startup time, test live prices or run the full integration script. The recommendations are proposals. No application feature, save format or game data has been changed.
