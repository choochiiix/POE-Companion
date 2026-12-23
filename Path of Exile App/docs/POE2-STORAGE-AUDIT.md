# PoE2 storage and import boundary

The December 16 [Build Intelligence addendum](BUILD-INTELLIGENCE.md) lists separate versioned storage keys and non-native transfers. The original native format remains unchanged.

Audited December 12, 2026. The PoE1 keys below are existing browser contracts at
`http://127.0.0.1:4317/`; keep their names and payloads unchanged. Localhost and
the React preview on port 4321 use separate origin storage.

## Existing PoE1 keys

| Key | Payload / owner | Current access |
| --- | --- | --- |
| `poe-companion.character.v1` | Character identity and character fields; `CharacterPage` validates with `validCharacter`. | Shared `readSave` / `writeSave` adapter. |
| `poe-companion.equipment.v1` | Equipment slot to base-ID map; `validEquipment` checks bases. | Shared storage adapter. |
| `poe-companion.gear.v1` | `{ version: 1, items: ... }` detailed gear editor rows. | Gear model key plus shared storage adapter. |
| `poe-companion.skills.v1` | `{ version: 1, groups: ... }` skill groups, active gems and supports. | `SkillsPage` reads and writes `localStorage` directly. |
| `poe-companion.calculation.v1` | Calculation overrides and encounter context. | `calculations.ts` / `CharacterPage` through the shared adapter. |
| `poe.tree.3_29.<class>.<ascendancy>` | PoE1 selected node IDs and mastery choices, scoped by class and ascendancy. | `TreePage` reads and writes `localStorage` directly. |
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

`renderer/src/features/poe2/platform.ts` owns the new game selection and PoE2
build boundary:

| Key | Payload | Behavior |
| --- | --- | --- |
| `poe-companion.game.v1` | `"poe1"` or `"poe2"` | Defaults to PoE1 when missing or invalid. `saveGame` persists selection and notifies subscribers. |
| `poe-companion.poe2.build.v1` | One JSON object with PoE2 character, tree, skill, item, and other feature slices. `selectedItemId` stores the cross-screen selected item. | Each feature validates its own slice; the platform enforces plain JSON and known top-level field types. |
| `poe-companion.poe1.build.v1` | Additive aggregate key for explicit calls using the generic game-scoped store. | No existing PoE1 page reads or writes this key; legacy keys above remain authoritative for PoE1. |

`useBuild()` always reads the PoE2 key, independent of the currently selected
game. It returns `{ build, patch, active: true }`; the shell passes its route
activity over the default `active` value. `patch` shallow-merges top-level
fields, so a feature changing a nested slice must merge that slice before
passing it. `replaceBuild` validates before writing and leaves the previous
snapshot intact on error. Storage failures keep the new value in session memory
and return a warning while the page remains open.

Build notifications use the document event
`poe-companion:build-change` with `{ game, key, source, warning }`. Game
selection uses `poe-companion:game-change` with the same fields. These events
carry game identity; the existing PoE1 `build:change` handoff remains owned by
the legacy adapters and is not emitted for PoE2 changes. Browser `storage`
events invalidate the affected build snapshot and notify only that game's
subscribers. An already open tab keeps its selected game; new tabs and reloads
read the latest stored preference.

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
derived lookup. It keeps identical paths separate across games and snapshot
revisions. The persistent build key is game-scoped; it intentionally survives a
dataset cache revision so saved stable IDs can be checked and resolved against
the newly selected snapshot on load.

## Remaining direct-access risks

The PoE1 Skills and Tree screens still access `localStorage` directly. Their
current keys are global PoE1 contracts and must not be redirected into the PoE2
aggregate store. They also need to remain inactive while PoE2 is selected so
they cannot write PoE1 state in response to PoE2 events. The shell owns route and
mount lifetimes; the PoE2 feature owners use `useBuild` / `patch` and validate
their slices.

The existing module-level calculation group store, tree selection map, and
`fetchJson` cache are not game-aware. PoE2 feature calculations and data reads
must use their own game/version identity; the shared `build:change` event must
not be used for PoE2 state. This audit records those integration points so the
shell and feature owners can keep inactive PoE1 listeners from observing PoE2
changes.
