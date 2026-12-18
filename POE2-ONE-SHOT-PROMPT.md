# SUPERSEDED HISTORICAL PROMPT — DO NOT EXECUTE

This prompt describes an earlier PoE1/PoE2 implementation task. It is preserved as historical project context only. Its PoE2 calculation architecture and task directions are superseded by the owner directive in `POE-Companion-Phase-1.5-Restore-Engine-Independence.md`: production calculations use the Companion TypeScript engine only; PoB files are interoperability data and external validation evidence. Do not use this file as a current implementation prompt.

# POE Companion: PoE1 / PoE2 implementation prompt

## Objective

Implement complete Path of Exile 2 support inside my existing POE Companion application. Add a polished, persistent **PoE1 / PoE2 toggle** that switches the same application between two independent game workspaces. Keep the existing PoE1 experience fully functional and preserve its saves.

I want the PoE2 workspace to match the useful feature coverage of the existing PoE1 workspace and exceed its polish where practical. This includes Character, Crafting, Skill tree, Skills, Theorycrafting, Item library, Compendium, and Settings. Build genuine PoE2 functionality throughout these screens. A toggle attached to a demo, a handful of sample gems, or a relabeled PoE1 screen does not satisfy this task.

The passive-tree target is **the complete tree for the latest verified live PoE2 patch at execution time**. Do not lock the work to an old early-access patch or assume that “1.0” identifies the latest available snapshot. Verify the patch, record it, and keep all imported data consistent with that target. If a source lags behind, identify the discrepancy explicitly and resolve it where evidence permits.

This is an implementation request. Research, implement, integrate, test, rebuild, and document the result in this run. Work through internal milestones without stopping after a plan or asking me to approve routine implementation decisions. If a genuine external blocker prevents completion, finish independent work and report the exact remaining gap truthfully.

## Team: exactly 10 Luna Max subagents

Use **10 subagents, all configured as Luna Max**. The primary agent coordinates and integrates their work. This is my explicit task-specific instruction overriding older repository guidance about using three subagent slots or Luna High. Do not silently substitute another model or reasoning setting. Resolve the available model identifiers before spawning; if Luna Max or 10 concurrent subagent slots are unavailable, state that constraint accurately rather than claiming to have used them.

Use the 10 agents for these bounded workstreams. Keep them available for follow-up work and review; do not let them spawn additional agents.

| Agent | Scope and deliverable |
| --- | --- |
| 1 — Source research and provenance | Verify the live patch, investigate primary and community sources, establish the data inventory and coverage matrix, audit licenses and attribution, and coordinate immutable source pins. Own the source research document and provenance tooling. |
| 2 — Game platform and persistence | Implement typed game definitions, game-scoped stores, validated save boundaries, cache identity, event isolation, and storage-denied fallback. Preserve legacy PoE1 contracts. |
| 3 — Passive tree | Import and normalize the complete PoE2 tree and artwork; implement rendering, search, legal allocation, refund, undo, class/ascendancy selection, and verified special allocation rules. |
| 4 — Gems and Skills | Import the full released gem/skill dataset and actual icons; implement PoE2 skill groups, tooltips, level/quality controls, requirements, and verified support compatibility. |
| 5 — Character and equipment | Implement PoE2 classes, ascendancies, portraits, equipment slots, item restrictions, resources, character state, and build handoff using the agreed contracts. |
| 6 — Crafting | Research and implement PoE2 item generation, modifier eligibility, currencies and crafting behavior, deterministic RNG, undo, and independent crafting sessions. |
| 7 — Item library and artwork | Import and implement PoE2 bases, uniques and variants, requirements, modifiers, search/filtering, item details, and local item artwork. |
| 8 — Calculation engine | Implement separate PoE2 mechanics adapters/rules, supported offence and defence calculations, breakdowns, explicit unsupported effects, and executable reference fixtures. |
| 9 — Theorycrafting and Compendium | Implement PoE2-specific interactions, recommendation eligibility, conditions and explanations, glossary/status-effect reference, and source-backed cross-screen links. |
| 10 — Independent QA and polish | Audit the existing UI, define acceptance tests, verify save isolation, review accessibility/responsiveness/performance, and execute independent browser and mechanics checks. Own dedicated QA files. |

The primary agent owns shell integration, shared contract decisions, server/proxy/package configuration, final provenance aggregation, production rebuild, final diff review, and independent verification. Assign additional files explicitly when needed. Agents must not edit the same file concurrently. Put area-specific importers and tests in distinct paths. Establish shared contracts before dependent agents integrate against them, and serialize shared-file changes. Do not duplicate broad research across all 10 agents.

## Read the repository before editing

Work in `Path of Exile App/` for application commands. Read applicable `AGENTS.md` files and the app README, `START-HERE.md`, `docs/HANDOFF.md`, renderer README, `docs/FILE-ORGANIZATION.md`, and UI standard. Check Git status and existing diffs first; preserve unrelated work.

The application uses React 19, TypeScript, Vite, Tailwind, Radix, a local Node HTTP server, and an Electron wrapper. Keep this application and architecture. Reuse its shared controls, Lucide icon entry point, design tokens, and restrained Aurora/glass visual system.

Inspect these integration points:

- `renderer/src/App.tsx`: shell, sidebar label, routes, mounted page lifetimes, and Settings.
- `renderer/src/adapters/`: API reads, persistence, build store, tree store, and calculations.
- `renderer/src/components/DefinitionText.tsx`: shared glossary loading/cache.
- `renderer/src/features/`: current screens, styles, and colocated tests.
- `crafting-ui/features/character/character-data.js`: PoE1 classes, ascendancies, equipment assumptions, and portraits.
- `crafting-ui/features/skills/skills-model.js`: existing gem and support assumptions.
- `renderer/src/features/tree/`: tree schema, planner, canvas, sprites, and interaction.
- `crafting-ui/features/tree/tree-model.js`: graph and allocation logic.
- `crafting-ui/features/calculations/source-adapter.js`, `calculation-engine/`, and `crafting-engine/`: PoE1 mechanics and data contracts.
- `scripts/`: existing data generation and browser QA patterns.
- `crafting-ui/server.mjs`, `renderer/server.mjs`, and `renderer/vite.config.ts`: explicit local routes and development proxies.
- App `package.json` → `build.extraResources`: Electron resource inclusion.

Do not assume the current PoE1 engine can become a PoE2 engine by changing JSON URLs.

## Research and data acquisition

Perform extensive research before implementing game rules. Use official exports and patch notes first, then established maintained data projects. Verify actual files and schemas, rather than relying on search summaries or another planner's marketing claims.

Starting sources, verified as useful during prompt preparation on December 12, 2026:

- [GGG data-export documentation](https://www.pathofexile.com/developer/docs/data) identifies the official PoE2 passive-tree export. It does not promise equivalent official exports for all gems or items.
- [Official GGG PoE2 passive-tree repository](https://github.com/grindinggear/poe2-skilltree-export) provides `data.json` and `assets/`. Resolve the correct revision and inspect the complete schema and assets.
- [RePoE PoE2 hosted data](https://repoe-fork.github.io/poe2/) and [source repository](https://github.com/repoe-fork/poe2) provide machine-readable game data. The hosted index identified version `1.0.0.2.8` during preparation; reverify it at execution time. Inspect `skill_gems.json`, `skills.json`, bases, mods, characters, ascendancies, tags, translations, and art.
- [Path of Building Community PoE2](https://github.com/PathOfBuildingCommunity/PathOfBuilding-PoE2) supplies reference data, mechanics implementations, and comparison opportunities. Its [v0.25.0 changelog](https://github.com/PathOfBuildingCommunity/PathOfBuilding-PoE2/blob/v0.25.0/CHANGELOG.md) documents 1.0 tree support and a third weapon set. Reverify the appropriate current release and its coverage; individual mechanics can remain partial.
- [PoB PoE2 JSON exports](https://repoe-fork.github.io/pob-data/poe2/) can assist data ingestion. Verify their version and provenance against the pinned upstream release.
- [RePoE tooling license](https://github.com/repoe-fork/repoe/blob/master/LICENSE.md), [PoB2 licenses and third-party notices](https://github.com/PathOfBuildingCommunity/PathOfBuilding-PoE2/blob/dev/LICENSE.md), and [GGG developer documentation and policy](https://www.pathofexile.com/developer/docs) must inform attribution and permitted use. Software licenses do not automatically license GGG game artwork.

Use other sources, including PoE2DB and community references, to investigate gaps and cross-check behavior when appropriate. Record their role and confidence. Do not make ordinary application use depend on live third-party pages, credentials, or the user's game installation.

Build a versioned, reproducible offline import pipeline. For every raw source and generated output, record source URL, immutable commit/tag where available, game version, retrieval date, SHA-256, license/attribution, generator version, normalization rules, and unresolved records. Archive raw snapshots needed for reproduction. Pin sources for the implementation; do not fetch mutable “latest” data at application startup.

Inventory everything the PoE1 workspace needs and obtain the PoE2 equivalent where applicable:

- Released active, support, persistent/Spirit, triggered, granted, and other relevant skill records, with stable IDs and distinctions between player-selectable and internal skills.
- Skill icons and item/gem art; levels, quality, tags, damage/cost data, requirements, restrictions, and tooltip stat translations.
- Complete passive nodes, graph edges, coordinates, groups/orbits if present, class starts, ascendancy trees, jewel sockets, selectable attributes, special node choices, frames, sprites, and background/portrait assets.
- Classes, ascendancies, equipment slots, weapon sets, item classes, bases, uniques and variants, affix pools, spawn weights, tiers, tags, requirements, currencies, runes/socket systems, and current crafting rules.
- Resource, ailment, buff/debuff, defence, damage, and glossary definitions needed by the existing screens and engines.

Derive counts and completeness checks from the pinned raw data. Distinguish released records from hidden, unused, internal, legacy, or unreleased records. Report all exclusions and dangling references. Audit artwork coverage by stable source ID. Download and package permitted source artwork locally; do not substitute PoE1 art or invented game icons. Report actual missing assets visibly and in the import report.

## Game toggle, state, and compatibility

Add a compact, clearly labeled, keyboard-accessible PoE1 / PoE2 selector in the shared shell. It must work with expanded and collapsed navigation and narrow layouts. Keep the active game obvious and expose its verified data version unobtrusively. Persist selection, default existing installations to PoE1, and keep the same app and `127.0.0.1:4317` origin.

Introduce explicit typed game identity and game definitions. Separate data paths, schema versions, classes, equipment rules, capability declarations, mechanics adapters, and persistence boundaries. Share presentation components where useful while giving each game correct rules.

Preserve every existing PoE1 storage key and JSON contract. These include character, equipment, gear, skills, calculations, and `poe.tree.3_29.<class>.<ascendancy>` tree saves. Inventory the actual keys before editing. Give PoE2 independent, versioned keys. Never reset, overwrite, or silently migrate PoE1 saves. Preserve session-memory fallback when storage is denied. Shared appearance/accessibility preferences may remain shared.

Imports and exports must identify the game and snapshot/schema version, validate input, and reject accidental cross-game imports without modifying legacy PoE1 export contracts.

Switching must restore each game's character, skills, tree allocations, filters, route context, and unfinished crafting session. Preserve per-game in-memory history without persisting session-only crafting history across refresh unless separately authorized.

Address the existing state hazards explicitly:

- The shell currently mounts routes continuously and hides inactive screens. Prevent inactive game screens from writing into or subscribing to the active game's stores. Choose lifetimes deliberately; remounting must not discard sessions that should survive switching.
- Build and tree stores contain module-level state. Make it game-aware.
- API, glossary, calculation-source, and sprite caches need game/version identity. Ignore stale requests and responses after switches.
- Some features access localStorage directly. Audit all storage paths, not just the shared adapter.
- Preserve the `build:change` handoff and isolate build, calculation, selection, and workspace events by game or strict workspace ownership.
- Verify rapid switching, reload, multiple tabs, denied storage, fetch failures/retries, and malformed saved data.

## Feature requirements

### Character and calculations

Implement the verified current PoE2 classes, ascendancies, portraits, resources, equipment restrictions, weapon sets, and build editing. Connect gear, skills, and passive allocations to PoE2 calculations and explain stat contributions.

Research PoE2 mechanics independently. Verify Spirit, reservation, support rules, damage/ailments, armour/evasion/energy shield, block, resistance, leech, conversion, weapon switching, and other modeled systems against the chosen patch. Do not transplant PoE1 formulas or hardcode early-access limits.

Provide meaningful offence/defence/resource breakdowns for supported mechanics. Unknown effects must produce specific diagnostics and must not silently yield authoritative-looking DPS or survivability results. Reference comparisons must identify build inputs, patch, PoB/reference version, supported metric scope, tolerance, and mismatches.

### Skills

Provide the complete released selectable catalog with actual local icons, useful search/filtering, readable tooltips, level/quality controls where applicable, and requirements. Implement PoE2 skill/support configuration and eligibility from verified rules. Explain incompatible or ineffective supports. Keep granted/internal skills distinct and integrate selected groups with Character and Theorycrafting.

### Passive tree

Render the complete verified current tree and ascendancies using source topology and artwork. Provide smooth pan/zoom, fit/reset, stat/name search, clear highlights, hover/pinned inspection, legal connected allocation, shortest-path assistance, refund, undo, point budgets, and save/export/import.

Validate class starts, ascendancy budgets, attribute choices, jewel sockets, weapon-set allocations and other special cases against the current patch. The PoE1 tree currently includes mastery and budget assumptions that must not be inherited blindly. Ensure saved paths remain legal and special allocations contribute correctly to calculations.

### Crafting and items

Implement current PoE2 bases, uniques/variants, affixes, eligibility, weights, rarity/item-level constraints, currency operations and applicable socket/rune systems. Include genuine PoE2 item/currency art and readable item details. Reuse deterministic engine patterns, preserve RNG restoration on undo, and keep game sessions independent.

Only expose operations whose behavior is verified and implemented. Distinguish an unsupported operation from an ineligible item with a concrete reason. Research probabilities and transformations before displaying odds. Do not carry over PoE1 crafting systems simply because their controls already exist.

### Theorycrafting and Compendium

Support skill-first and unique-first exploration with PoE2-specific interactions, compatible supports, relevant passives/ascendancies, requirements, conditions, and source traceability. Numeric comparisons must hold stated inputs constant and require supported mechanics. A matching keyword alone is insufficient evidence of synergy.

Provide searchable PoE2 terminology, statuses, effects, item/gem references, and contextual definitions. Keep PoE1 and PoE2 glossary entries and references isolated.

## Visual quality and offline integration

Make the PoE2 workspace feel like a finished part of this application. Preserve the compact, restrained style; improve information hierarchy, spacing, tooltips, filtering, loading/error/empty states, and cross-screen consistency. Reuse `SpringSelect`, shared panels, tokens, and the Lucide entry point. Preserve actual game-semantic artwork.

Verify keyboard navigation, visible focus, accessible selector semantics, tooltips, readable contrast, reduced motion, and layouts at approximately 390px, 768px, and 1440px. Avoid horizontal page overflow and ensure the large tree remains usable.

All normal runtime data and assets must work offline. Extend the server's narrow allowlists, preview routes/proxies, MIME handling where needed, and Electron resource configuration. Avoid arbitrary filesystem serving. Test the normal production origin as well as isolated QA origins without touching the user's active browser or saves.

## Internal execution sequence

1. Audit current behavior and save/data contracts; verify environment/tool availability; establish baseline checks.
2. Have the research agent verify sources and patch alignment while the other agents inspect their assigned areas and identify contract needs. The primary agent resolves shared contracts before dependent implementation.
3. Write a parity matrix mapping each existing PoE1 capability to its PoE2 implementation, evidence, source requirements, tests, and remaining limitations.
4. Implement pinned import pipelines and validate normalized data before connecting screens.
5. Implement game isolation and shell integration, then integrate feature work in dependency order.
6. Run cross-feature tests and independent review; fix failures and polish the built application.
7. Rebuild tracked production output, review the final diff, and update documentation with reproducible commands and honest coverage evidence.

Continue through these steps autonomously. Do not redefine completion as scaffolding. If a feature has a real source or mechanics blocker, show a specific capability limitation, document it in the parity matrix, and continue implementing everything that is unblocked. Never claim complete parity while substantial features remain unavailable.

## Verification and acceptance

Add focused behavioral coverage where existing tests do not cover the changes. At minimum verify:

- Every route selects the correct game data and preserves independent state across repeated switches and reloads.
- Sentinel tests seed representative PoE1 saves, exercise every PoE2 route and editable feature, switch repeatedly, reload, and assert PoE1 saved values are unchanged. Check both persisted and in-memory cross-game isolation.
- Storage-denied fallback, invalid saves, failed/retried loads, stale responses, game/version cache isolation, and listener cleanup behave correctly.
- Source-derived counts, stable IDs, references, tree edges, icon mappings and packaged assets pass completeness checks. Report exclusions and gaps.
- Tree allocations/refunds/undo, class and ascendancy restrictions, budgets, choices, weapon sets, and disconnected-node handling follow verified rules.
- Skills enforce tested compatibility and requirements; Character receives the correct build context.
- Representative crafting operations and seeded outcomes follow verified PoE2 rules and restore RNG on undo.
- Representative PoE2 calculation fixtures compare against the pinned reference. Report unsupported effects and mismatches rather than weakening checks.
- The existing PoE1 regressions still pass. Preserve reference guards and distinguish fresh results from historical QA records.
- App and renderer typechecks, the full Node regression suite, relevant renderer tests, and affected isolated browser checks pass. Build before browser QA and rebuild `renderer/dist/` after final source changes.
- Desktop and narrow browser checks cover the toggle, all routes, keyboard focus, reduced motion, missing/error states, and offline operation. Record measured tree/catalog performance and investigate meaningful regressions.
- Electron's configured packaged resources include all required PoE2 outputs. Do not build an installer without a separate explicit request.

Use the repository's current commands and available tools. If a required dependency or check cannot run, attempt a reasonable authorized resolution and report the exact blocker. Do not present a syntax check, screenshot, or source inspection as a passing behavioral test.

The primary agent must independently review delegated conclusions, inspect the integrated diff, and rerun the relevant final checks rather than accepting agent completion messages as proof.

## Documentation and final handoff

Update the relevant README, start/handoff guides, and add a PoE2 source/coverage guide. Include the selected game patch, immutable source revisions, provenance/licenses, data and asset counts, regeneration commands, feature matrix, supported mechanics, unresolved gaps, and fresh test results.

Keep personal saves, credentials, temporary downloads, and local QA captures out of changes. Preserve upstream licenses and pinned PoE1 sources. This task authorizes implementation and local verification; it does not authorize commits, pushes, tags, publishing, save resets/migrations, or installer builds.

Finish with a concise report of what was implemented, where the toggle is, which PoE2 patch and source snapshots are bundled, which checks actually ran, and any remaining blockers. State whether the requested feature parity is complete. Deliver working integrated code and the rebuilt production renderer, with claims supported by evidence.
