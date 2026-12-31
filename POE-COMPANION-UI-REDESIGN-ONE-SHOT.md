# POE Companion · One-shot UI redesign

## Assignment

Implement this brief in the current checkout. Take the work from inspection through production React code, tests, visual review, fixes, documentation and the rebuilt tracked renderer in one run. Make routine design and engineering decisions yourself. Keep going after the first screen, a successful build or a screenshot. The final result should work in the normal local app and the same renderer used by Electron.

**Start in Character. Remove the giant circular portrait from Equipment. Give that space to the player's gear, the selected item and the numbers it affects.** Then carry the same interaction and visual principles through item comparison, Skills, Theorycrafting, Crafting and the rest of the workspace. Deliver the whole pass together. Character is the quality bar and the deepest change.

A player who has just picked up a ring should be able to find both equipped rings, see where their Cold Resistance comes from, compare the new ring in either slot and understand the cost of the swap in one continuous workflow. Make that one task exceptionally good. Use it to judge the whole redesign.

### First, experience the target

Open the [interactive equipment study](Path%20of%20Exile%20App/prototypes/equipment-inspection.html) from the checkout. It works offline with the adjacent renderer assets. Select the sapphire ring, trace Cold resistance, select a source, press Life, then Escape. Resize to phone width. Study the relative scale of the objects, the space around them, the fixed position of the gear when the inspector changes, and the difference between an item selection and a stat selection.

This study describes **composition and interaction**. Its made-up equipment, rolls, totals, button behavior, abbreviated labels and simplified two-state logic are illustrative. Use production character data, real modifier evidence and existing edit controls. Keep the study outside the application bundle. Do not ship its sample arrays, HTML, CSS reset, inline handlers or calculations. The brief below is sufficient if the study is absent.

### Delivery boundaries

- At drafting, the checkout was `ui-improvements` at `3e8637f5`. Read the current source and follow the working branch. Do not check out that hash or change branches. Start with `git status --short --branch`, both diffs and an inventory of untracked work. Preserve unrelated edits, including any local product review. No reset, clean, stash, commit, push, PR, installer, release or publishing.
- Read applicable `AGENTS.md` files. From here paths are relative to `Path of Exile App/` unless marked otherwise. Read `README.md`, `START-HERE.md`, `docs/HANDOFF.md`, `docs/FILE-ORGANIZATION.md`, `renderer/README.md`, `docs/UI-STANDARDIZATION.md`, `docs/PLAYER-DECISIONS.md` and the relevant QA records. Use the current PoE2-only product. Older roadmap entries and past design prompts are history.
- Capture the current production views in an isolated profile before editing. Include an empty Warrior, a populated character, a pasted ring, a support experiment and the seeded Workshop. Record fixture, browser, viewport, theme and any existing failures. Use the same inputs after the changes.
- Follow the repository's delegation rules for independent work. Use only Luna High for any subagents. Give each writer distinct files. One owner integrates shared tokens, the shell, shared controls, cross-screen imports, final QA and the production build. If that model is unavailable, proceed directly without a substitute. Do not let parallel builds or screenshot runs share an output directory, profile or port.
- Use the existing React 19, strict TypeScript, Vite, Tailwind and Radix stack. Preserve both package boundaries and lockfiles. No new UI framework, remote fonts, scraped assets, telemetry or network dependency. Keep all offline data, hashes, licences, pinned snapshots, source artwork and generated evidence intact.

## 1. Establish a visual language players can recognize

Aim for an instrument a player would keep open for a long session. Take the scale of equipment seriously, like an RPG inventory. Give dense tables the precision of a desktop trading application. Reserve illustration for actual game content. A cropped view should be recognizable through the relationship between artwork, typography, values and selection.

**Make the hierarchy visible in greyscale.** At a glance, the eye should land on the item, ability, character or decision. Next come the effect and the immediate action. Search, filters, settings and provenance sit further back. If every block needs an outline to be understood, revisit the grouping.

| Element | Direction |
| --- | --- |
| Foundations | Matte near-black workspace, subtly lighter working surface, one more level for floating controls. In Carbon start around `#101112`, `#191A1B`, `#222427`. Retain Ink's deep navy and joined panes. Both themes get the complete redesign. |
| Art and colour | Warm ivory for entity names, restrained aged brass for selection and fine inventory edges, familiar rarity treatments for actual items. Starting points are `#F1E6CE` and `#D5B279`. Keep Carbon mint and Ink blue for deliberate interaction and focus. Reserve red, amber, ice blue, yellow and violet for meaningful state or game data. Verify rendered contrast. |
| Type | Use an existing local serif or Georgia fallback for selected entities and a few major headings. Use the current local UI sans for controls and explanations, tabular figures for changing numbers. Start around 22–26 px for selected names, 18–22 px for key figures, 13–14 px for working text, 12 px for supporting text. Respect text scaling and custom fonts. |
| Construction | Use alignment, space and single fine rules. Keep related controls 4–8 px apart and distinct sections 12–20 px apart at standard density. Use square or subtly softened edges. Reserve inset wells, faint material texture and a small metal detail for physical gear slots. Keep text surfaces quiet. |
| Actions | Reserve a filled treatment for the most important immediate action in a region. Use plain text or icons with accessible names for low-risk utilities. Distinguish a tab, a selected item, keyboard focus, a disabled action and a persistent setting. Explain blocked actions where the user can resolve them. |
| Motion | Use small, interruptible changes of emphasis, roughly 100–160 ms. No page entrance choreography, automatic camera moves, wobbling controls, animated counters or layout shifts. Reduced motion yields an immediate change. |

Remove generic dashboard conventions wherever they add work. Eliminate the card inside a panel inside a card, repeated page names, decorative counters, oversized empty hero areas, redundant icon tiles and rows of equally strong outlined buttons. No glass, luminous gradients, neon outlines, fake parchment, generic fantasy borders or a field of badges. Avoid gratuitous redesign of the game's actual item frames and passive symbols. Each detail should help recognition, orientation or interaction.

Write copy like a knowledgeable player. Replace abstract system commentary with the observed effect or action. Use “Ring 2 leaves Cold at 71%. You need 4 more points.” Keep the actual cause visible for an unknown, such as a missing requirement. Let secondary disclosures carry the exact source, method, IDs and formula. Do not hide a warning, qualify a number only in a tooltip or invent safety, price, chance or DPS claims.

## 2. Rebuild Character around Equipment

### Page composition

At 1440 × 900 with the standard rail and preferences, aim for one compact character header and one continuous working area. In the first viewport show the active character, class, ascendancy, level, set selector, equipped items, essential resources and resistances, selected item and a clear action. Leave enough room for the game art to be read. Use the wide viewport for useful comparisons and longer names. Keep the equipment arrangement proportionate at 1920 px.

```text
Character name   Class · Ascendancy · Level       Edit profile    Paste item    Build Lab
─────────────────────────────────────────────────────────────────────────────────────────
Equipment     Set I  II  [III]     Gear locker      Selected slot             Item rarity
                                                    Item name and base
   Main hand          Helmet      Amulet   Off hand Requirements and important warnings
                                                    Implicits
              Ring 1  Body armour  Ring 2           Explicit rolls and socket effects
                                                    Change item    Compare    More actions
               Gloves    Belt     Boots
─────────────────────────────────────────────────────────────────────────────────────────
Bonuses from gear     Life       Fire       Cold       Lightning       [other sources]
Character totals      Resources and defences       Effective resistances and caps
```

Use this reading order and adapt the proportions to the available space. Let the board and inspector share a common edge. Use the remaining width for compact character totals or comparison details. Place a secondary surface below for the full calculations, Campaign, progression and advanced tools. Keep the existing destinations and focus handoffs. The board should stay in place while inspecting, tracing and returning. Long details can scroll inside a clearly bounded inspector with a reachable final action.

- Remove the central portrait, frame, halo, repeated level/class caption and surrounding dead space, including any narrow fallback for this composition. Do not replace them with a silhouette, logo or decorative illustration. Retain the established artwork in Build Studio, class selection and the active-build identity. Preserve Class story.
- Consolidate the standalone weapon summary and the two weapon slots into one authoritative set of controls. Keep set switching accessible on Outfit and Cards. Preserve the complete alternate Cards view. Use the same selected set, available slots and equipment state across both.
- Compress editable identity into a focused profile control. Keep draft validation, current class/ascendancy constraints, base attributes versus calculated attributes, imported identity review and explicit corrections. Preserve the Build Lab, variants, checkpoints, comparison, Doctor, gear locker, saved outfits and campaign functionality. An ordinary inspection must never change the saved character.

### Inventory geometry and controls

Use a bounded, centered stage around a 1.2:1 aspect ratio, approximately 380–540 CSS px wide on a normal desktop. Give the inspector a useful minimum width. Keep the body armour central, the helmet directly above, the amulet just to its upper right, and both rings close to the torso. Weapons flank the armour. Gloves and boots anchor the lower corners, the belt sits between them. Use the study's slot proportions as a starting point.

| Slot | Approximate width × height as a share of the stage |
| --- | --- |
| Main and off hand, each | 20% × 59% |
| Helmet | 22% × 24% |
| Body armour | 24% × 38% |
| Amulet and rings, each | 13–14% × 16–17% |
| Gloves and boots, each | 21% × 27% |
| Belt | 24% × 16% |

Use a responsive grid or an equivalent stable layout. Reserve a deliberate position for Ring 3 when applicable. Prevent overlaps including focus outlines, long warnings and amount labels. Do not distort art to fill a cell. Preserve the established safe local path and catalog fallbacks. Give an empty slot a low-contrast silhouette and a concise, discoverable slot name. A failed image on a filled slot must still look occupied and expose the actual item name.

1. Selecting a filled slot inspects it immediately. Selecting an available empty slot opens the existing compatible item picker. Keep an obvious, keyboard-accessible way to change a filled slot, remove it, save it to the Vault, inspect a Vault alternative or create a separate trial. Preserve the eligibility checks on each action. Avoid nested buttons.
2. Show rarity, slot, exact name, base, requirements, implicits, explicit rolls, sockets, quality and relevant evidence where present. Keep the original order of meaningful lines and distinguish repeated modifiers. Preserve game-style full item cards. Surface unmet requirements and unknowns before an action.
3. Provide an intentional empty inspector when nothing is equipped. It can help the player choose a slot or paste an item. Do not fill it with demo equipment. Keep recovery, retry and available actions usable during partial catalog failure.
4. Count **occupied available slots / available slots** from the canonical model. Empty Warrior reads 0/10. The supported Ritualist with Unfurled Finger gains the eleventh slot. After refund, retain an equipped Ring 3 visibly inactive, exclude it from both counts and contributions, and restore it on reallocation. Never hard-code 10 or 11 or use the rendered row count as the denominator.
5. Follow `weaponSetsFor` and the active-set equipment helpers. Preserve the third-set grant, hand restrictions, two-handed changes, bow/quiver rules, incompatible or lost offhand warnings and legacy imports. Switching builds or sets must never show another character's item details or apply a pending swap to the wrong slot.

## 3. Make stats explain their sources

Implement **Bonuses from gear** as real controls for flat maximum Life and Fire, Cold and Lightning Resistance. Include Chaos Resistance in the full breakdown. Keep the character's effective totals and caps clearly distinguishable. Always identify whether a value is a direct equipment subtotal, an uncapped value or a final character value.

- Activating a stat highlights only the contributing active pieces. Put the signed amount directly on each contributing slot. Quiet the other items while keeping them recognizable, operable and accessible. Preserve the board geometry. Use a mark or edge plus the amounts so colour is never the only cue.
- Replace the inspector content with the stat name, subtotal, named items, slot names and signed contributions. Sort by magnitude and then canonical slot order. Show an entry for each contributing slot, including two identically named rings. Let the player open any source item directly. A Back action, activating the same stat or Escape returns to the previous selection. Nested menus and dialogs dismiss first.
- Make the trace reversible, read-only and scoped to the current pane. Recompute or clear on changed build, item revision, set, grant, encounter, catalog readiness or eligibility. Keep focus meaningful on return. Announce the selected stat and a concise result once. Avoid a rerender of the entire character on pointer movement.
- With no qualifying contributions and complete evidence, show a true zero and explain that no equipped item supplies that bonus. With missing or partial evidence, identify what can be confirmed and what cannot. A missing value must never masquerade as zero. If mapping a source fails, preserve the evidence and make the unresolved origin explicit.

### Calculation contract

Trace `Character.tsx`, `Calculations.tsx`, `Comparison.tsx`, `evaluation.ts` and `calculations-adapter.ts` under `renderer/src/features/poe2/`. Inspect `calculation-engine/poe2/{model,engine,modifiers}.ts`. Character and the existing GearBoard perform limited evaluations with different input sets. Share the canonical evaluated build and context for the displayed totals and explanations. Do not treat a partial item-only evaluation as full character evidence. Preserve deferred loading of the large catalogs on unrelated routes.

Build a pure, typed, tested view model for equipment sources. Consume structured contributions already accepted by the engine. Resolve active source identities such as `equipment:ring-two` and `weapon-set-2:main-hand` against current slots. Inspect other source shapes before attributing any nested or derived effects. Never infer contributions by parsing tooltip strings, a translated name, rarity, item icon, item base ID or a before/after guess.

| Question | Required interpretation |
| --- | --- |
| How much flat Life is on my gear? | Use eligible active equipment entries in `result.resources.life.breakdown?.contributions` for the direct Life stat with kind `BASE`. Keep Strength-derived Life, base progression, increased and more effects separate. |
| Which items supply Cold? | Inspect `result.resistances.cold.contributions`. It also contains maximum-resistance effects. Separate `coldResistance` from `coldMaximumResistance`. Sum only the direct, applicable flat points. Explain percentage scaling separately. Apply the same distinction to the other elements. |
| What is the value on my character? | Read the canonical metric result and its validity. Show effective, uncapped, maximum, campaign penalty and their meanings where relevant. Never derive the final value by adding the visible gear labels. |
| Would changing one piece improve the build? | Use a real candidate evaluation with the same encounter and the existing comparison gate. Trace amounts alone cannot predict the delta. Enforce metric eligibility and requirements before a positive verdict. |

Handle negative rolls, repeated independent modifiers, all-element modifiers, inactive effects, corrupted or incomplete inputs, local-only stats, set-specific sources and missing breakdowns. Avoid double counting an effect already expanded by the engine. Keep unsupported or unverified mechanics visible, including in comparisons. Any missing attribution capability must be handled at the appropriate typed boundary with tests, without changing formulas or enabling additional unsupported metrics.

## 4. Redesign the item decision from paste to trial

A single pasted item is the common case. Lead with the comparison immediately after a successful read. Let a player open the batch queue when there are multiple items. Keep the one-item experience compact even when the full batch machinery is available.

1. Replace the four equal counter panels, permanent empty textarea and competing log sections with a clear paste action and a compact batch summary. Preserve raw text review, queue limits, selection, bulk save, diagnostics, retry, clipboard shortcuts and exact versus partial references. Keep rejected or ambiguous inputs visible with a repair action.
2. Show new item and equipped item together on desktop. Use a destination switcher and a common aligned comparison for multiple valid slots. On narrow panes use one selected destination with a way to compare alternatives. Keep the result, changed stats, relevant goal, affected hand or set and next action in the same reading sequence.
3. Give the best supported conclusion first. “Ring 2 meets your goals” is appropriate when the existing evaluation supports it. “Ring 2 leaves Cold 4 points short” is better than a generic failure. Show why a slot fails, where a number is unknown, what must be pasted or resolved, and why an action is unavailable. If several slots qualify, expose the alternatives. Avoid unsupported global rankings.
4. Show differences with signs and units. Keep the original and candidate values aligned, make unchanged lines quieter, preserve duplicates and implicit versus explicit distinctions. Keep the full item and modifier breakdown accessible. Do not bury requirement or protected-interaction failures under a gain.
5. Preserve per-build goals, Try on a copy, Save to Vault, Find matching items, Draft a craft, current build selection semantics and the separate damage evidence. Use the existing decisions and Vault logic across Character, Paste, Doctor, Workshop and local overlay review. Recheck when the build, encounter, set, item, saved goals or Vault revision changes. A stale result cannot authorize a swap.

**Use the existing Monk regression as an executable design test.** Start with `intelligence/doctor-supported-fixture.json` and the exact level 82 Iron Ring in `decisions/compare.test.ts`. The item has +120 Life, +28 Strength and a variable Cold roll. Goals are at least 3,069 Life and 75% for each elemental resistance. Baseline Life is 3,068. The selected ring increases Life to 3,074 in each case.

| Penalty | Roll | Destination | What the player should see |
| --- | --- | --- | --- |
| 0% | +31% Cold | Ring 1 | Fire and Lightning both fall to 70%. |
| 0% | +31% Cold | Ring 2 | All four goals pass. |
| −30% | +31% Cold | Ring 2 | Cold is 71%. Show the four-point gap and the +35% replacement target. |
| −30% | +35% Cold | Ring 2 | Cold reaches 75% and the four goals pass. |

Reproduce these from Paste and from the exact Vault copy. Carry the +35 target through to Workshop. A missing requirement, partial listing, unavailable slot or unverified effect cannot silently produce the same passing result. Use the existing 40-case test and negative controls. Keep the study's illustrative sapphire ring separate from this real regression.

## 5. Redesign the other high-friction workflows in the same pass

### Skills and Theorycrafting

Make the selected skill, its linked supports and the effect of a proposed change the composition. Provide distinct, clearly visible states for a sandbox plan, character preview and committed skill group. The player should know what will change before touching an action.

- In Skills, place the gem library, selected gem, socket strip and compatible supports in a natural sequence. Keep the active gem visually connected to its sockets. Selecting a socket brings its current support, compatible choices, search, conflicts and replacement effects together. Keep weapon set, part, level, quality, cost and restrictions legible. Avoid repeating “Socket 1” on every row. Preserve group editing, recommendations, shopping sheet, filters and the handoff to Character.
- In Theorycrafting, reduce the competing navigation rows. Keep a single clear working context, a way to choose the starting point, and contextual tools next to the active experiment. Make Discover, Skill first, Unique first and Mechanic first reachable without nesting one menu inside another. Avoid spending the first phone viewport choosing modes.
- Make the skill and connected supports a functional editor. Selecting a source should reveal what it enables, what conflicts and what remains conditional. Reuse the interaction map, graph, ordered proof, source drawer, passive and unique trials, impact preview and history. Keep a keyboard-operable ordered alternative to the graph. Draw links only for relationships supported by the existing model.
- Replace repeated generic advisor text with the actual effect, condition and tradeoff for the selected skill part. For a before/after preview, use the eligible comparison or show the missing evidence. Preserve isolated trials, undo/redo, shortlist, concept persistence, protected interactions, Canvas and Use in Skills. Never apply an experiment to the active build on selection.
- Exercise Fireball with support choices and the existing Voltaxic Rift, Beyond Reach and Yoke of Suffering discovery example. Verify the Elemental Focus conflict and a source-removal trial. An ability to inflict an ailment does not establish actual application or sustained damage.

### Crafting Workshop

Build the view around the item being worked on. Give the item a larger, carefully composed central position, a recognizable material library to one side and the selected operation to the other. At 1440 × 900 keep the current item, actual modifiers, open affix spaces, selected operation, cost or missing input and primary action visible together for the seeded reference case.

- Use recognizable local currency artwork. Make selected, available, armed, unavailable and incompatible states distinct. Keep a visible explanation for a locked operation. Group rare actions under explicit names. Keep Undo, Redo, spending and the active session close to the item. Distinguish a craft fork from a build fork.
- Visually align prefixes, suffixes, implicits, tiers, sockets and open capacity. Preview only changes that the operation model can establish. Clearly distinguish a possible outcome from a rolled result. After a craft, emphasize changed lines briefly and retain a readable change record. Preserve Full item card and long, complex items.
- Use the real Rare Rawhide Belt, item level 85, seed 42, Abyss and Preserved Collarbone. Before Apply, explain the item effect, cost, risks and uncertainty plainly. For example, “Simulated outcome. Actual Well odds are unknown.” Keep the complete sampling assumption available in details. Leave the original engine evidence intact.
- Rework the spending decision around which options meet the pinned goals, their cost and their missing inputs. Keep owned copies, current gear, Workshop item, manual offer, solo self-found, base and material costs, quote freshness, recipe samples, failures and uncertainty available. Empty offer and recipe forms should consume space only when useful.
- Preserve deterministic results, seed, session-only history, undo with RNG restoration, redo, forks, Omens, bench choices, sockets, Well of Souls, workers, recipes, budgets, costs, comparison and all handoffs. On phones retain a useful item summary while switching Item, Library and Action. Avoid stacks of wrapped toolbar buttons above the task.

### Shell and remaining surfaces

Revisit each screen in both themes. Fix its composition where the shared changes expose problems. A theme-only change to the main workflows is insufficient.

| Surface | Specific work and safeguards |
| --- | --- |
| Navigation and Settings | Quiet the persistent shell. Group navigation by player task and make the active tool and build unambiguous. Keep search, keyboard palette, quick note, online state, split, history, fork, settings and save warnings usable. Make the mobile utility strip economical. Keep current appearance and scoped reset behavior. |
| Build Studio | Keep the class-selection artwork, proportions and build identity. Prioritize the active build, meaningful snapshot and next unfinished task. Reduce repeated status prose. Keep starter loading light, import, comparison, guide planning, readiness, checkpoints, variants, archive and target progression. |
| Item library and Vault | Keep art-led browsing, recognizable rarity and full unique cards. Make selection and comparison immediate. Remove repeated labels, reserve space for the actual item and condense missing-price metadata. Preserve gallery density, sorting, filters, variants, item editing, saved copies, loadouts, recovery and conflict warnings. |
| Passive tree and Canvas | Give the real working surface space. Keep the familiar symbols, branch artwork, gesture targets, pointer clearance, selection, pan, zoom, fit, edits and keyboard navigation. Preserve manual zoom during resize and fitting behavior when requested. |
| Notes and Compendium | Use editorial typography and a readable line length. Keep linked game entities, item art, references and search useful. Remove redundant tags or generic repeated icons when they convey nothing. Preserve raw source text, citations, note edits, templates, graph, tasks and recovery. |
| Market | Keep Explorer as the landing page and Watchlist in its category list. Preserve information density. Align values, currencies, trends and time labels. Eliminate duplicate names and broken word wrapping. Retain attribution, unknown prices, historical gaps, league, offline state, freshness and explicit online controls. Keep existing trade and overlay boundaries. |

## 6. Code ownership, compatibility and interaction

Start with these actual entry points. Inspect their current consumers, CSS order and tests before restructuring. In the table `poe2/` denotes `renderer/src/features/poe2/`. Each subsequent filename in a row is relative to that feature root unless it includes its own app-level path.

| Responsibility | Inspect first |
| --- | --- |
| App, saved appearance, styling | `renderer/src/main.tsx`, `renderer/src/App.tsx`, `poe2/Workspace.tsx`, `renderer/src/styles/{index,workspace,workbench}.css`, `crafting-ui/styles/tokens.css`, `crafting-ui/features/settings/`, `renderer/src/components/ui/` |
| Character and source attribution | `poe2/Character.tsx`, `character.css`, `character-model.ts`, `weaponSets.ts`, `gear-board/{GearBoard,GearLocker,GearSwap}.tsx`, `gear-board/{model,swap-model,locker-model}.ts`, `gear-board/gear-board.css`, `EquipmentCard.tsx`, `Artwork.tsx`, the calculation files in section 3 |
| Item decisions | `poe2/PasteItem.tsx`, `paste-inbox/{ClipboardInbox,LootComparison}.tsx`, `decisions/{CompareSlots,MatchingItems}.tsx`, `decisions/{compare,exact,goals,plan}.ts`, `item-vault/`, `ItemWorkspace.tsx`, `market/LocalTradeReview.tsx` |
| Skills and experiments | `poe2/Skills.tsx`, `Theorycrafting.tsx`, `theory-lab/`, `advisor/`, `link-studio/`, `discovery/`, `interaction-map/`, `canvas/` |
| Workshop and spending | `poe2/Crafting.tsx`, `CurrencyPicker.tsx`, `WorkshopItem.tsx`, `WorkshopInspector.tsx`, `WorkshopHistory.tsx`, `WellOfSouls.tsx`, `craft-lab/SpendingDecision.tsx`, `workshop-interface.css`, `crafting.css` |

- Give shared design roles and primitives a single owner. Reuse existing controls including `SpringSelect`, `ActionMenu`, Radix dialogs and `renderer/src/components/ui/icons.ts`. Use existing local art and catalogue fallbacks. Keep theme variables semantic. Remove displaced markup and obsolete feature rules when safe. Avoid a late global override sheet, widespread `!important`, copied components, global scaling or CSS that hides broken controls.
- Respect Carbon as the default and Ink as a complete alternative. Preserve stored theme, palette overrides, fonts, density, text size, motion, live switching, reload and cross-tab behavior. Include dialogs, portals, dropdowns, canvas labels, charts and empty states. Do not reset or migrate preferences.
- Keep hash routes, aliases, active pane, lazy loading, previously visited views, drafts, keyboard navigation and build events such as `poe-companion:build-change` stable. Reuse the existing build, Lab, encounter, plan and Vault owners. New selection and inspection state belongs to the current view. Avoid a second mutable build or a new persistent schema. Preserve session-memory fallback and visible storage failure messages.
- Keep the normal origin `http://127.0.0.1:4317/`, save keys, exports, archive, interchange, server contracts and Electron handoffs. Preserve retryable reads through `renderer/src/adapters/api.ts`. No new remote integrations, automatic clipboard reads, live requests, account access or price polling.
- Production calculations use the independent Companion TypeScript engine. PoB files remain interchange data. Preserve all existing unsupported, eligibility, comparison and optimizer gates. No new provider, runtime, sidecar, fallback, numerical approximation, general optimizer, automatic build edits or fabricated game data. Keep the scope on how the player sees and uses supported information.

### Responsive and accessible behavior

Design for the width of the **workspace pane**. A 30% split may be narrower than a phone. Use container queries where appropriate. Keep a legible full-size inventory on desktop and a compact inventory above the inspector or an explicit detail view in a narrow pane. When stacked, make the result of selecting an item discoverable without losing the return position. Keep all slots, long names, source amounts and controls reachable. No page-width overflow, overlapping art, hidden last rows or double sticky headers.

Provide keyboard access, logical focus order, visible focus, correct button names and states, and Escape handling from the innermost open layer outward. Every hover affordance needs a focus and touch equivalent. Label each slot by position, occupant and availability. Avoid live announcements on hover. Restore focus after dialogs, source tracing and responsive layout changes. Test keyboard-only item replacement, source inspection and trial creation.

Use at least 4.5:1 contrast for normal text and 3:1 for large text and essential controls or focus indicators. Check actual rendered backgrounds including dimmed gear and custom palettes. Aim for at least 44 CSS px for primary touch targets and comfortably separated controls elsewhere. Preserve readable text at enlarged settings and reduced motion at both OS and app level. Avoid recomputing the engine or loading the item catalog on every focus, hover or stat switch.

## 7. Verify the finished product

### Regression cases to implement

Add focused, deterministic tests for the new attribution model and browser tests for the interactions. Extend the closest existing suites. Keep original behavior assertions where the feature remains. Update selectors to follow intentional interaction changes and preserve coverage. Keep reference and readiness guards intact.

- [ ] Fresh Warrior, populated character, missing art, empty slot, repeated modifiers, same-base rings, long names, an unmet requirement and a partial import. A failed catalogue read has a usable retry. No portrait or duplicate hand summary reappears on Outfit, Cards or a narrow screen.
- [ ] Ritualist grant, refund, save/reload with retained inactive Ring 3, then reallocation. Set 1 versus Set 2, legal and illegal Set 3, a two-handed swap and an offhand compatibility case. Verify both visible slot counts and actual contributions.
- [ ] Flat Life versus increased Life and attribute effects. Regular resistance versus maximum resistance, all-element, negative, repeated and conditional modifiers. Compare gear-only numbers and character totals to actual engine evidence. Test zero separately from unavailable. Trace, switch stat, inspect source, return, change build. Assert no writes to the saved build from inspection.
- [ ] The Monk cases above, a stale Vault entry, a changed encounter, denied storage, a Vault conflict and an isolated trial. Confirm the original build is byte-for-byte unchanged where the current workflow promises isolation.
- [ ] Skill selection, socket edits, incompatible support, a conditional explanation, sandbox versus current build, undo/redo and handoff. Craft a legal item, undo, redo and verify restored RNG and spend. Revisit the route and verify in-memory history.
- [ ] Both themes, saved custom preferences, keyboard-only paths, focus return, reduced motion, narrow split, large text, switching active builds and returning to visited routes. Check offline startup and no new external requests.

### Commands and evidence

Use Node 22.18+ and the installed lockfile-compatible tools. If dependencies are missing, run `pnpm install --frozen-lockfile` separately in the app and renderer. Resolve Playwright from the existing environment or set `PLAYWRIGHT_MODULE` to a resolvable module. Use the repository's Edge checks, isolated loopback ports, clean browser profiles, disposable fixture databases and fresh capture directories. Keep the user's active session untouched. Use separate locations for before and after. Never write fresh captures over dated evidence.

Run from `Path of Exile App/`. This is the minimum verification sequence for this broad change. Run any new focused tests as well.

```powershell
node --experimental-strip-types --test renderer/src/features/poe2/gear-board/model.test.ts renderer/src/features/poe2/decisions/compare.test.ts
npm run typecheck
pnpm --dir renderer typecheck
pnpm --dir renderer build
npm run preflight
npm run verify:integration
node scripts/test-react-design-qa.mjs --themes=carbon,ink --widths=1440,768,390
node scripts/test-poe2-character-loading.mjs
node scripts/test-poe2-item-cards.mjs
node scripts/test-poe2-item-vault.mjs
node scripts/test-poe2-sandbox.mjs
node scripts/test-poe2-workshop.mjs
node scripts/test-poe2-workshop-transfer.mjs
node scripts/test-poe2-ui-flows.mjs
git diff --check
git status --short
```

`verify:integration` rebuilds the renderer and includes broad regression, workspace, player decisions, independence, build flow, sockets, discovery, milestone and offline Market checks. Keep its final build serialized with other writers. Run Workshop without `--record` to avoid overwriting historical evidence. Inspect each exit status. If a suite stops at its first failure, diagnose it, run the independent remaining checks and rerun fixes. Establish whether any outstanding failure reproduces at baseline. Document an unavailable browser, tool or environment accurately. Never report a skipped test as a pass.

Inspect the actual images manually. A green overflow or contrast check cannot judge the hierarchy. Capture the same before/after states at 1440 × 900, 1366 × 768, 768 px and 390 × 844, plus a 1920 px desktop and a 30% split for Character. Check Carbon and Ink, an open picker, a long inspector, a source trace, a comparison that fails one goal, a support conflict, and Workshop before and after a craft. Verify all eleven workspaces and Settings for shared regressions. Check the final visible row, focus ring, scroll position and overlay opacity.

### Final review and handoff

Before finishing, perform one more visual pass using these questions.

1. On a populated Character, can I identify the gear, active set, key defences and selected item in five seconds? Does every occupied slot look like a real object?
2. Can I find which pieces provide Cold, inspect one and get back in place without editing anything? Is it clear why the gear subtotal and effective resistance can differ?
3. Can I tell which ring to replace, what breaks and what roll would fix it before reading technical evidence?
4. Can I understand a support experiment and a craft from the objects and their effects? Are the warnings and limitations visible at the decision?
5. With the logo covered, do the screens still share recognizable typography, precise selection behavior and a consistent relationship between game art and controls?

Correct weak results before handing back. Update the current UI guide and affected player instructions for changed workflows. Keep historical evidence intact. Rebuild `renderer/dist/` from final source, inspect the generated diff and check for unrelated files, captures, user data or secrets. Return a concise account of what changed, where to try it, where the isolated visual evidence lives, which tests passed, any verified baseline failures and any remaining limitations. Leave the changes uncommitted.
