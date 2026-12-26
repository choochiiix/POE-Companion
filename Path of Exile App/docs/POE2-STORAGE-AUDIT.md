# PoE2 storage and import boundary

The December 16 [Build Intelligence addendum](BUILD-INTELLIGENCE.md) lists separate versioned storage keys and non-native transfers. The original native format remains unchanged.

Keep the established http://127.0.0.1:4317/ origin. All old workspace keys, including the game preference, are ignored and left intact. No migration runs on launch.

## December 26, 2026 · Decisions and private transfer

| Durable record | Contents and behavior |
| --- | --- |
| `poe-companion.poe2.goals.v1:<buildId>` | Validated integer floors by metric. Unpinned builds start with three 75% elemental floors. |
| `poe-companion.poe2.item-plan.v1:<buildId>` | One selected replacement per build, with exact item, slot, roll targets, goals, encounter, set, snapshot and optional Vault revision. Reload requires a new comparison before spending. |
| `poe-companion.poe2.protected-interactions.v1` | Build-scoped interaction ID, name and save time. Private archive inclusion requires opt-in. |
| `poe-companion.targets.v1.poe2` | Existing build and checkpoint pairings. Importing a guide adds a Lab variant and records its target ID. |
| Existing build and Lab records | Fresh starts may record an empty allocation, explicit absent rewards and a starter marker. Controlled evaluator provenance stays in memory. An inactive third ring stays saved. |

The [private workspace archive](WORKSPACE-ARCHIVE.md) is a versioned download. Restore remaps
copies and checks the destination again before writing. Existing save keys stay in place.
The separate [shareable guide](PLAYER-DECISIONS.md) includes selected public stage summaries.

## December 26, 2026 · Theorycrafting

| Store | Contents and limits | Owner under `renderer/src/features/poe2/discovery/` |
| --- | --- | --- |
| localStorage `poe-companion.poe2.concepts.v1` | Version 1 library, at most 100 concepts and 1 MiB encoded. One concept per `poe-companion-poe2-concepts` export, at most 1 MiB UTF-8 on import. | `concept-store.ts`, `binding-model.ts`, `ConceptLibrary.tsx` |
| IndexedDB `poe-companion.poe2.discovery-history.v1` | One optional local catalog in `catalogs` under `baseline`. Versioned manifest and normalized records, at most 60,000 records and 160 MiB of payload. | `catalog-history.ts`, `CatalogChanges.tsx` |
| In memory | Isolated trial, undo and redo history, pending board selection, explicit trigger payload setup and latest proof. Refresh discards them. | `TrialSheet.tsx`, `trigger-plan.ts`, `BoardTransfer.tsx`, `Explorer.tsx` |

Concepts retain the question, selected source identities, intent, variants, pins,
exclusions, assumptions, notes and revision. The importer reconstructs allowed fields,
validates limits, rejects duplicate identities and treats annotations as plain text.
Reopening checks the installed sources and recomputes results. Stale, missing and
ambiguous bindings require deliberate review. Export session-only changes before
refreshing. Invalid prior bytes and external writes are preserved.

Catalog history is opt-in. A saved baseline contains source data only. Both replays
run with the installed rules. The app checks for replacement conflicts inside the
IndexedDB transaction and validates the stored archive before replacement. Denied
storage or exhausted quota uses an explicitly labeled session copy.

No native build, Canvas v1 or research-board format changes. Transfers use existing
staging actions with explicit subset selection. An isolated preview does not dispatch
a build edit. The existing save and Skills handoff paths retain their validation and
`poe-companion:build-change` behavior. See [trial boundaries](THEORYCRAFTING-TRIALS.md).

## Appearance

| Key | Payload | Owner |
| --- | --- | --- |
| `poe-companion.settings.v1` | Shared application preferences. | Settings model with the shared storage adapter. |
| `poe-companion.theme.v1` | Theme and font preferences. | Retained settings theme controller accesses storage directly. |
| `poe-companion.interface.v1` | `carbon` (default) or `ink`. | Shared appearance controller. |
| `poe-companion.palette-overrides.v1` | `enabled` or `disabled`. Previously saved valid colors apply by default. | Disabling retains colors and fonts. |
| `poe-companion.aurora-background.v1` | Historical visual choice. | Inactive, preserved as saved. |
| `poe-companion-sidebar-collapsed` | Boolean string for navigation width. | App shell accesses storage directly. |

`crafting-ui/features/settings/theme-controller.js` is a retained direct-storage
path; `SettingsPage` also probes `poe-companion.settings.v1` directly before
loading or saving preferences through the shared adapter. Theme, interface, override and
sidebar values are shared appearance preferences.
Crafting history is held in the crafting session and does not persist. Item and
Compendium filters are in React state and do not persist.

## PoE2 platform contract

`renderer/src/features/poe2/platform.ts` owns the PoE2
build boundary:

| Key | Payload | Behavior |
| --- | --- | --- |
| `poe-companion.poe2.build.v1` | One JSON object with PoE2 character, tree, skill, item, and other feature slices. `selectedItemId` stores the cross-screen selected item. | Each feature validates its own slice; the platform enforces plain JSON and known top-level field types. |

`useBuild()` always reads the PoE2 key. It returns `{ build, patch, active: true }`; the shell passes its route
activity over the default `active` value. `patch` shallow-merges top-level
fields, so a feature changing a nested slice must merge that slice before
passing it. `replaceBuild` validates before writing and leaves the previous
snapshot intact on error. Storage failures keep the new value in session memory
and return a warning while the page remains open.

Build notifications use the document event
`poe-companion:build-change` with `{ game, key, source, warning }`. Browser storage events invalidate the working build when its key changes.

The transfer envelope has `format: "poe-companion-build"`,
`formatVersion: 1`, `game`, `schemaVersion: 1`, `snapshotVersion`, `patch`, and
`build`. PoE2 exports default to snapshot `poe2-1.0.0-hotfix9` and patch
`1.0.0 Hotfix 9`. PoE2 imports require an exact match for both; they reject a
different game, format, envelope version, schema version, or PoE2 snapshot
before any saved state is changed. The platform limits files to 1 MiB and
rejects prototype keys, accessors, non-finite numbers, excessive nesting, and
invalid known fields such as class identity, level, weapon set, equipment and
weapon-set slots, item-instance fields, tree allocation maps and point budgets,
and `poe2Skills` rows. Character, tree, gem, item and crafting features remain
responsible for validating their own slice IDs against the selected local
datasets.

Use `cacheIdentity(game, version, resource)` when caching a game dataset or
derived lookup. It keeps identical paths separate across snapshot
revisions. The persistent build key is game-scoped; it intentionally survives a
dataset cache revision so saved stable IDs can be checked and resolved against
the newly selected snapshot on load.

## December 23, 2026 workspace expansion

The [innovation lab record](INNOVATION-LAB.md) describes feature scope. The renderer continues to use the application's established loopback origin. Browser profile, protocol, host and port all scope the following storage. The desktop application and browser at the production origin use their respective browser profiles. Development and preview ports and `localhost` have separate stores. No new preference or personal research store is included implicitly in a native build export.

### Local workspace data

| Storage key or prefix | Stored content and scope | Owner |
| --- | --- | --- |
| `poe-companion.poe2.lab.v1` | Named variants and checkpoints; existing Lab key extended by the Lab model. | intelligence/lab |
| `poe-companion.targets.v1.poe2` | Current-to-target variant ID pairings, separate from either build. | target/model |
| `poe-companion.workspace-layouts.v1.poe2` | Named workspace layouts. | studio/layouts |
| `poe-companion.poe2.notes.v1` | Notebook v1, note bodies, exact reference IDs and aliases, linked build IDs, star and active note. | notes/storage, bridge |
| `poe-companion.poe2.canvas.v1` | Board diagrams, saved source IDs, cards and edges. | canvas/storage |
| `poe-companion.poe2.research-notebooks.v1` | Named Compendium collections, pinned source references, annotations and associated build IDs. | research/use-notebook |
| `poe2.research-boards.v1` | Saved interaction research boards. | interaction-map/research-model |
| `poe-companion.poe2.bookmarks.v1` | Catalog bookmarks, notes and filter snippet parameters. | discovery/Palette |
| `poe-companion.poe2.tree-bookmarks.v1` and `poe-companion.poe2.tree-pins.v1.<buildId>` | Tree bookmarks and per-build map pins. | tree-planner |
| `poe-companion.poe2.link-presets.v1` | Named reusable skill/support presets. | link-studio |
| `poe-companion.poe2.gear-locker.v1` | Equipment reference locker. | gear-board |
| `poe-companion.poe2.item-vault.v1`, `poe-companion.poe2.vault-loadouts.v1`, `poe-companion.poe2.vault-folders.v1`, `poe-companion.poe2.vault-views.v1`, `poe-companion.poe2.vault-sale-drafts.v1` | Vault snapshots, loadouts, organization, saved views and manual sale drafts. | item-vault |
| `poe-companion.affix-targets.v1`, `poe-companion.item-scout.v1` | Item target plans and scouting preferences. | item-scout, Items |
| `poe-companion.poe2.crafting-design.v1`, `poe-companion.poe2.recipe.v1` | Recipe design and crafting recipe, separate from the live crafting history. | craft-lab, Crafting |
| `poe-companion.poe2.loot-filter-sets.v1` | Named offline loot filter sets and rule configuration. | filter-studio |
| `poe-companion.poe2.encounter-presets.v1`, `poe-companion.poe2.scenario.v1` | Named encounter presets and combat scenario preset. | intelligence, Combat |
| `poe-companion.campaign-checklist.v1.poe2:<buildId>` | Per-build campaign route checks. | campaign |
| `poe-companion.poe2.guide-outline.v1`, `poe-companion.poe2.guide-itinerary.v1:<buildId>` | Guide ordering, visibility, prose overrides and per-build itinerary. | guide |
| `poe-companion:market-compare:v1:<league>`, `poe-companion:market-shopping:v1:<league>`, `poe-companion:market-portfolio:v1:<league>`, `poe-companion:market-trade-journal:v1:<league>` | Market pins, shopping baskets, portfolio and trade sessions by encoded league. | market |
| `poe-companion:mapping-log:v1` | Market mapping log. | market |

The stores above use individual parsers/models and localStorage. Most feature stores retain
session memory on storage denial, with warnings where implemented. The shared storage
adapter caches writes in memory. Specialized stores such as the notebook, vault
and itinerary handle invalid records or detect concurrent changes before overwriting,
according to their own storage contracts. This is not a single transactional database.
Reading-only searches, selected result, note revision and navigation history, and derived recommendation
results are transient. A draft persisted by the notebook bridge is immediately visible to consumers
in the same renderer, with durable writes coalesced.

Session-scoped navigation uses `poe-companion.route.v1.poe2` and
`poe-companion.active-variant.v1.poe2` in sessionStorage; `poe2.tree.pendingNodeId` is
a one-shot tree handoff removed after consumption. These are independent of durable saves.

### Transfer scope

- Native build import/export remains the versioned validated build envelope. The review now offers a separate variant or an explicitly confirmed replacement. PoB2/GGG guidance retains source metadata and the mapping report within the imported build; encounter inputs remain subject to explicit application.
- Notes have their own notebook JSON and Markdown transfer. Imported notebook copies receive new IDs and remap internal note links while preserving external IDs. Canvas board JSON and selected Compendium collection JSON/Markdown are separate transfers.
- Loot Filter Studio exports compiled `.filter` text for the supported rule subset, rather than the full workspace save. Build Guide output uses the guide's presentation/export controls.
- Vault, crafting, market, research and guide records are independent from the native build envelope even where a feature supports its own transfer. Exporting a build is not a full profile backup.
