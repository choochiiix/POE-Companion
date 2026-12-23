# PoE2 sources, versions, and coverage

## December 22, 2026 · Workshop sources

The [Workshop review](POE2-WORKSHOP-REVIEW.md) preserves the starting measurements and
[raw currency dispositions](POE2-WORKSHOP-INVENTORY.json). Pin, archive and source
hashes are checked by `scripts/poe2-workshop-verify.mjs` against the source manifest,
[Workshop provenance](../renderer/public/poe2/crafting/targets.provenance.json) and
individual report inputs. Preserve every vendor snapshot. The equipment generator now
includes 22 Trap Tools. The resulting 1,892 records include 39 Heist, unused or DNT
entries filtered out of Workshop sessions. The [grant report](POE2-WORKSHOP-GRANTS.json)
identifies those 39 and records source links for 141 skills.

From the app directory regenerate items, augments and currency artwork, run the crafting
audit, then generate `poe2-workshop-targets.mjs` and `poe2-workshop-provenance.mjs`
from `scripts/`. Refresh `docs/POE2-SOURCES-MANIFEST.json` with the strict manifest
command. Generate grants before the special pools. Use the ordered
[verification procedure](POE2-WORKSHOP-REVIEW.md#reproduction) for dependent reports.
The [Unique evidence](POE2-WORKSHOP-UNIQUE-EVIDENCE.md) and
[Runeforging](POE2-WORKSHOP-RUNEFORGING.md) guides explain the reviewed overrides
and unresolved rows. Normal generation and verification require no external data
download. In particular, do not re-import a current live forge table over the pinned file.

## December 22, 2026 · Phase 3.4 source boundaries

The [continuation report](../calculation-engine/poe2/validation/PHASE34-CONTINUATION.md) records how 2,329 unresolved source groups became 44. The [scenario evidence](../calculation-engine/poe2/validation/phase34-component-scenarios.json) preserves every prior key, owner set, section, raw sample, selected level, effective quality, operation and numerical example where applicable. It also records the SHA-256 for the [keyword file](../data-sources/poe2/theory/raw/keywords.json) against [theory provenance](../data-sources/poe2/theory/provenance.json). The [44 remaining groups](../calculation-engine/poe2/validation/PHASE34-REMAINING.md) include the six outstanding reservation modifiers.

The [column generator](../scripts/generate-poe2-component-columns.mjs) binds catalog entries to their [pinned grant export](../data-sources/poe2/skills/raw/skills.json) by grant, definition, stat set, level, section and line identity. It verifies the explicit values against those columns and rejects conflicting layouts. Quality scales in thousandths with truncation toward zero. Totals use signed adjustments to the same stat where specified. Other effects take an explicit prior amount or report only an incremental contribution. Display strings supply context, never numerical inputs.

The positional generator now checks 120 Armour break amounts from `apply_X_armour_break_on_hit`. The development comparison independently reads the column order inside each pinned export, including the fifth column of Resonating Shield. The three quality coefficients use thousandths per point. The break is applied after a hit and reported before target caps or final rounding.

The static action limits use exact stat IDs, a single numeric source and a selected component. Their 214 terms were compared with the raw catalog. Of these, 108 also match reference constants and 34 match reference flags. The [remaining entries](../calculation-engine/poe2/validation/phase34-reference.json) have no directly comparable export. A scenario with repeated opportunities uses the user-specified first event and excludes the end of the observation window.

The [baseline](../calculation-engine/poe2/validation/phase34-baseline.json) records hashes for all ten local inputs. Production stays on `poe2-1.0.0-hotfix9`. The [GGG tree](https://github.com/grindinggear/poe2-skilltree-export/tree/73854d1d3484e99dac5a4f82f3b6e0ab9ee45c18) is the pinned 1.0.0 export. [RePoE 1.0.0.2.8](https://github.com/repoe-fork/poe2/tree/5fd57bd592f1d08a9768e3283aa14ba7fbc71511) and [PoB2 0.26.0](https://github.com/PathOfBuildingCommunity/PathOfBuilding-PoE2/tree/3d6df1a6600976d50131baa5698e606f31e51db5) have separate version schemes. These pins establish reproducibility. Exact server hotfix equivalence for missing records remains unconfirmed.

The positional extractor joins `stat_sets[].static.stats[i].id` to the same grant, stat set, level and `per_level[level].stats[i].value`. It validates each exported line and the raw zero at level one for Energy generation. The supported addition covers 17 Energy grants, Spirits of Solerai and the Chaos damage and Decay columns for Contagion and Essence Drain. Never interpolate an omitted row. Generated tables retain the existing RePoE provenance and license in `data-sources/poe2/skills/`.

The [Chaos mapping](https://github.com/PathOfBuildingCommunity/PathOfBuilding-PoE2/blob/3d6df1a6600976d50131baa5698e606f31e51db5/src/Data/SkillStatMap.lua#L115-L118) divides the per-minute source by 60. For example, 117 per minute gives 1.95 per second before presentation rounding. The [channel mapping](https://github.com/PathOfBuildingCommunity/PathOfBuilding-PoE2/blob/3d6df1a6600976d50131baa5698e606f31e51db5/src/Data/Skills/act_int.lua#L9068-L9091) scales one final spell factor with stage count. The [poison mapping](https://github.com/PathOfBuildingCommunity/PathOfBuilding-PoE2/blob/3d6df1a6600976d50131baa5698e606f31e51db5/src/Data/SkillStatMap.lua#L1652-L1654) scopes the multiplier to Poison magnitude. The cloud component requires an observed starting magnitude. It supplies no hit damage.

The [component comparison](../calculation-engine/poe2/validation/phase34-reference.json) uses immutable reference card hashes and line numbers. The [pinned mapping](https://github.com/PathOfBuildingCommunity/PathOfBuilding-PoE2/blob/3d6df1a6600976d50131baa5698e606f31e51db5/src/Data/SkillStatMap.lua) distinguishes a final damage multiplier from its display flag. The development reader extracts constants only. The application has no reference runtime. The [Cast on Block listing](https://poe2db.tw/us/Cast_on_Block) corroborates the energy units but does not resolve the Spirit payer. See the [Spirit investigation](PHASE33-SPIRIT-PINNED-TABLES.md).

## Earlier source-coverage investigation

Phase 3.3 retains the existing source pins. PR #8 identifies five granting ascendancy relationships for the 17 Spirit grants lacking verified costs. The current audit still records 680 unresolved cost rows and 2,483 unresolved skill/support source family groups. See the [Spirit evidence](PHASE33-SPIRIT-SOURCE-EVIDENCE.md), [pinned-table investigation](PHASE33-SPIRIT-PINNED-TABLES.md), and [current calculation review](../calculation-engine/poe2/validation/PHASE33-FINAL-REVIEW.md).

# Rule-family source provenance

The new stat translators use the existing pinned RePoE item and skill snapshots,
GGG tree data and the pinned PoB2 reference described below. No source snapshot
was repinned. Source identities and exact values remain required for scoped
support effects. Unrecognized conditional clauses remain unresolved.

[PoE2 crafting workshop](POE2-CRAFTING.md) covers currency rules, artwork, limitations and verification.

## Calculation authority

The only production calculator is the independently implemented Companion TypeScript engine in `calculation-engine/poe2/`. Path of Building is an external development reference and a local file interchange format. No PoB runtime, Lua/Python worker, API, or automatic provider selection is part of normal application operation. Captured values are expected values in offline validation reports only.

## Target patch

The December 14, 2026 target is **1.0.0 Hotfix 9** (poe2-1.0.0-hotfix9). See the [hotfix history](https://poe2k.com/db/patch-notes/hotfixes). Returning projectile and freeze changes are outside the verified comparison cases. The [RePoE comparison](https://github.com/repoe-fork/poe2/compare/5fd57bd592f1d08a9768e3283aa14ba7fbc71511...7e93110c833f3308300521bae822862e9f1c1c44) changes only the version marker to 1.0.0.3.3, so the bundled snapshot stays at 1.0.0.2.8.

## Pinned source snapshots

| Source | Immutable pin | Source version/date | Use and alignment |
| --- | --- | --- | --- |
| [GGG PoE2 passive-tree export](https://github.com/grindinggear/poe2-skilltree-export/tree/1.0.0) | Tag `1.0.0`, commit `73854d1d3484e99dac5a4f82f3b6e0ab9ee45c18` | Game data 1.0.0; released Dec 11, 2026 | Official source for the passive tree and its artwork atlases. The tag predates Hotfix 9; Hotfix 9 does not report a tree data change. Hotfix 4's refund fix is a behavior rule layered on the unchanged topology. |
| [RePoE PoE2 data](https://github.com/repoe-fork/poe2/tree/5fd57bd592f1d08a9768e3283aa14ba7fbc71511/data) | Commit `5fd57bd592f1d08a9768e3283aa14ba7fbc71511` | `1.0.0.2.8`; export commit `2026-12-12T20:05:33Z` | Community export used for gems, skills, characters, ascendancies, bases, modifiers, augments, buffs and terms. It was generated after Hotfix 9 was posted, but its version string does not name Hotfix 9; check source values and report discrepancies rather than infer exact alignment from timing. |
| [Path of Building Community PoE2](https://github.com/PathOfBuildingCommunity/PathOfBuilding-PoE2/tree/3d6df1a6600976d50131baa5698e606f31e51db5) | Tag `v0.26.0`, commit `3d6df1a6600976d50131baa5698e606f31e51db5` | Checked Dec 14, 2026 | External development comparison reference and supported local XML/code interchange format only. It is not loaded or executed by the application and is not a complete game-data source. |
| [GGG developer documentation](https://www.pathofexile.com/developer/docs) and [data exports](https://www.pathofexile.com/developer/docs/data) | Retrieved Dec 12, 2026 | Current docs at verification | Defines the available official exports and third-party notice requirements. GGG lists the passive tree as the only PoE2 in-game data export outside its supported APIs. |
| [GGG patch notes board](https://pathofexile2.com/community/patch-notes) | Current post, no stable source commit | Hotfix 9, Dec 14, 2026 | Patch target and behavior cross-checks. Individual posts may retain the same numeric game version. |

The RePoE archive staged from the immutable commit had SHA-256
`978838924C7281C3F21A6F06C5241F044D55DE7F0BF6E0DB346EC12C7E988788`.
The GGG tree archive had SHA-256
`1A72711348B6A5AECA1138986E0977194B6F565044FD2A7630B83690616EB0C3`.
The pinned tree `data.json` had SHA-256
`765bcfa6f95d7361d8f0dbd820a38b32fe0a02ecf616bfbac75eba4b8e0f5966`.
`data-sources/poe2/provenance.json` is the machine-readable source register.

## Gem card supplement

[PoB2 v0.26.0 source](https://github.com/PathOfBuildingCommunity/PathOfBuilding-PoE2/tree/3d6df1a6600976d50131baa5698e606f31e51db5/src) supplies imported source metadata for 1,247 catalog entries. This is pinned data/import provenance, not a runtime dependency or calculation implementation. See [gem import notes](../data-sources/poe2/skills/README.md). RePoE supplies costs, reservations, static and per-level effects. Unknown requirements are omitted. Trinity uses the pinned Affinity wording and the PoB2 speed threshold.

## Raw source inventory

These counts describe records in the pinned RePoE snapshot before feature
normalization. Raw counts include internal, legacy, future, and non-player
records where the source includes them; they are not UI catalog counts.

| Dataset | Raw records / files | Notes |
| --- | ---: | --- |
| `characters.json` | 12 classes | The live 1.0 roster is 10: the original six, Huntress, Druid, Duelist, and Shadow. Marauder and Templar records exist in the raw snapshot but are not released playable classes. |
| `ascendancies.json` | 37 IDs | Includes unreleased Marauder/Templar IDs and the additional `Witch3b` record. An ID in the export does not prove it is live or selectable. |
| `skill_gems.json` | 1,492 gems | 697 `active`, 739 `support`, and 56 `spirit`; all raw rows say `release_state: released`. Five rows lack an `icon_dds_file`. Source release state alone does not distinguish user-selectable gems from granted/internal skills. |
| `skills.json` | 9,963 skill records | Includes granted and internal skills; resolve through gem grant IDs and the source type fields before treating any row as player-selectable. |
| `base_items.json` | 5,921 bases | Source release state: 5,907 `released`, 2 `legacy`, 3 `unreleased`, and 9 `unique_only`. The raw list spans 94 item classes. |
| `mods.json` | 18,697 modifiers | 9,344 rows have `domain: item`; the rest include monster, area, atlas, and other domains. Generation labels include legacy systems, so raw presence is not current crafting eligibility. |
| `mods_by_base.json` | 85 base keys | Preserve source spawn weights and all eligibility constraints. Do not publish odds from incomplete or flattened pools. |
| `item_classes.json` | 124 classes | Includes game-data classes beyond player equipment. |
| `uniques.json` | 517 records | RePoE rows supply identity, item class and art/version links, but not the full item-mod text; supplemental unique detail is tracked separately. |
| `augments.json` | 318 records | 226 runes, 52 soul cores, 35 idols, 4 abyssal eyes, and 1 congealed mist. |
| `buffs.json` / `buff_visuals.json` | 3,665 / 3,292 records | Status/buff reference source; IDs and references need validation before display. |
| `keywords.json` / `gem_tags.json` | 1,171 / 72 records | Terminology, definitions and skill tags. |
| Official tree `data.json` | 5,593 node records | 5,592 positioned nodes plus one positionless root; 2,046 groups, 12 class records and 36 ascendancy IDs. The source graph has no dangling links and has one root/missing-group record. Feature import reports give the released-tree counts and exclusions. |
| Official tree `assets/` | 36 files | 18 paired atlas/sprite-map JSON and WebP files, including the overall background, eight class backgrounds, frames, group backgrounds, jewels, lines, mastery states, and skill states. |

Raw snapshots and generated files are hashed separately by
[`scripts/poe2-manifest.mjs`](../scripts/poe2-manifest.mjs). Feature-level
import reports remain the source of truth for normalized catalog counts,
reference coverage, excluded IDs, missing art, and unresolved references.

## Coverage matrix

| Area | Pinned source coverage | Required normalization and evidence |
| --- | --- | --- |
| Passive tree | Official GGG 1.0.0 `data.json` and `assets/` | Keep the full source topology, class/ascendancy identity, coordinates, group data and source art. Separate the 10 live classes from raw future records; validate all released-tree edges, special choices, sockets and budgets. Report raw and released counts separately. |
| Skills and gems | RePoE `skill_gems.json`, `skills.json`, `gem_tags.json`, stat translations and referenced icon art | Preserve stable IDs, source release flags, gem kinds, granted skill IDs, requirements, tags and icon coverage. Distinguish selectable gems from internal/granted skills; `recommended_supports` is a recommendation, not compatibility proof. |
| Character and ascendancies | RePoE `characters.json`, `ascendancies.json`, plus verified release notes | Expose only the 10 released classes and their confirmed ascendancies. Exclude Marauder and Templar as unreleased despite raw records. Use actual class identity/art only. |
| Bases, modifiers and unique items | RePoE `base_items.json`, `item_classes.json`, `mods.json`, `mods_by_base.json`, `uniques.json`; PoB2 supplemental unique definitions where explicitly identified | Filter current PoE2 item classes and eligibility; retain item-level, tags, spawn weights and modifier limits. Keep missing unique text/art visible. Do not treat every raw modifier as craftable or current. |
| Crafting | Current base/mod pools plus official 1.0.0 notes and hotfixes | Implement only operations with source-backed eligibility and behavior. Keep deterministic outcomes and reasons. Show probability only when the full eligible pool and weight calculation are verified. |
| Calculations | Companion TypeScript engine; PoB2 v0.26.0 as an external partial reference; RePoE source stats, patch notes, and secondary 1.0 reward checklists | Use the TypeScript engine for production. Keep campaign rewards explicit and optional; label analytical expectations separately from external captures. See the Phase 3.1 validation report, per-fixture discrepancy ledger, and Phase 4 input contract. Historical context mismatches remain blockers for broad optimization. |
| Theorycrafting and compendium | RePoE keywords, buffs, visuals, tags, translations and reviewed cross-feature IDs | Preserve source IDs and conditions. Recommendations in source data are not proof of eligibility or synergy. Add only reviewed relations; leave unsupported relations explicitly empty. |
| Augments and socketing | RePoE `augments.json`, bases and art | Keep type, target categories, limits and item eligibility; expose only verified current operations. |

Feature subdirectories under `data-sources/poe2/` carry the exact inputs and a
`provenance.json` sidecar with generator, normalization rules, output paths,
hashes and unresolved records. The machine manifest reports any files that
are not covered by those sidecars.

## Provenance and regeneration

After staging, run the following from the app directory with the pinned raw sources present. Preserve source licenses and review the generated import reports before distributing data.

~~~powershell
node scripts/poe2-tree-import.mjs
node scripts/poe2-character-import.mjs
node scripts/poe2-items.mjs
node scripts/poe2-skills.mjs
node scripts/poe2-augments.mjs
node scripts/poe2-crafting-art.mjs
node scripts/poe2-theory-import.mjs
node scripts/poe2-crafting-audit.mjs
node scripts/poe2-manifest.mjs --strict --out docs/POE2-SOURCES-MANIFEST.json
~~~

1. Read the pinned source register in `data-sources/poe2/provenance.json`.
2. Re-stage the RePoE archive for development with `pwsh -File
   scripts/poe2-stage.ps1`. The script verifies the pinned archive SHA-256 and
   source version before extraction into ignored `.validation/`.
3. Run the feature importers listed in their source subdirectory READMEs. They
   consume tracked raw inputs from `data-sources/poe2/`, not live URLs at app
   runtime, and generate offline data under `renderer/public/poe2/`.
4. Rebuild the renderer after source or runtime changes.
5. Generate the whole-tree hash manifest with
   `node scripts/poe2-manifest.mjs --out docs/POE2-SOURCES-MANIFEST.json`.
   Run `node scripts/poe2-manifest.mjs --strict` after all provenance sidecars
   and outputs exist. The strict form fails for unmapped files, missing paths,
   input hash mismatches, invalid sidecars, or missing target roots.

Each feature `provenance.json` uses paths relative to its own directory for
`inputs` and app-root-relative paths for `outputs`. Inputs can be files or
directories. List an input SHA-256 for each file when it is a direct file
entry. Keep the target patch and app snapshot ID in every generated data
family; include each community source version separately.

## License, attribution, and offline use

The [GGG developer documentation](https://www.pathofexile.com/developer/docs)
requires a visible statement that the app is not affiliated with or endorsed by
Grinding Gear Games. The UI and app descriptions must not imply official
authorization.

The [RePoE tooling license](https://github.com/repoe-fork/repoe/blob/9f06312c164d3705c9f0b5a648d7344f1f8fa13f/LICENSE.md)
is MIT for the RePoE software, but the same file explicitly states that its
generated `data/` files are owned by GGG and subject to GGG's Terms of Use.
The [PoB2 license and third-party notices](https://github.com/PathOfBuildingCommunity/PathOfBuilding-PoE2/blob/3d6df1a6600976d50131baa5698e606f31e51db5/LICENSE.md)
apply to PoB software components; they do not license GGG game data or art.
The official GGG tree export repository has no separate license file at the
pinned tag. Preserve upstream notices and do not describe extracted data or
game artwork as MIT/GPL-licensed. This source record is attribution, not a
claim that game assets are openly licensed.

All normal app use reads the bundled local files. The import and manifest
commands are developer tools; the app does not need a live third-party page,
account, or game installation to load the PoE2 workspace.
