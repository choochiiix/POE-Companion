# PoE2 storage and import boundary

The December 16 [Build Intelligence addendum](BUILD-INTELLIGENCE.md) lists separate versioned storage keys and non-native transfers. The original native format remains unchanged.

Keep the established http://127.0.0.1:4317/ origin. All old workspace keys, including the game preference, are ignored and left intact. No migration runs on launch.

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
