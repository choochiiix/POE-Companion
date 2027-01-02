# PoE2 workspace and coverage

See the [project roadmap](../../POE2-PROJECT-ROADMAP.md) for current phase and coverage progress. The [Phase 3.4 review](../calculation-engine/poe2/validation/PHASE34-FINAL-REVIEW.md) describes the supported calculations and [remaining source groups](../calculation-engine/poe2/validation/PHASE34-REMAINING.md).

In **Character → Equipment**, select an empty slot or inspect a piece and choose **Change item**.
Select a base to see its requirements and properties before equipping it. You can equip an
eligible off hand first. A quiver still requires a bow.

- **Customize item** opens a draft at item level 100. Set the item level and rarity, choose
  prefixes or suffixes, then pick a tier and adjust its rolls. **Edit equipped item** reopens
  a custom piece when the editor can restore every roll.
- **Import item** shows matching Item Library uniques, live Workshop sessions and Vault copies.
  Clear the base filter to see other options for the slot. Equipping a copy leaves the source
  unchanged. Resolve pending choices in the Workshop first.

Open **Item library → Tools → Rare editor** for additional options, including sockets and quality.
See [equipment snapshots and archives](POE2-ITEM-VAULT.md).

[Build Intelligence](BUILD-INTELLIGENCE.md) covers the active build selector, Character experiments, Combat Sandbox, search and Settings transfers. Existing route edits and PoB file imports target the selected build. Reload returns to Working Character.

[PoE2 crafting workshop](POE2-CRAFTING.md) covers currency rules, artwork, limitations and verification.

## Opening your workspace

Start in **Build Studio** to create, fork or compare characters. The
[desktop workspace guide](INNOVATION-LAB.md) covers Notes, Canvas, printable
guides, unique prices, gear sets and support experiments. Use **Ctrl+K** to find tools and
records or Shift-click a section to pin it alongside your current work.

Open http://127.0.0.1:4317/ to use your existing PoE2 saves. An explicit URL fragment such as #tree takes priority over the tab’s last section. Crafting history lasts until reload. In Settings, export a backup before replacing the selected build. See the [storage audit](POE2-STORAGE-AUDIT.md).

## Planning and comparing setups

- In Character, choose an equipment slot to compare the equipped item with candidate stats. Empty slots stay compact. Expand Class story for flavor text.
- In Skills, select a gem to see its description, tags, costs, weapon and level requirements, modifiers and quality effects where available. Preview level and quality before creating a group. Editing the active group changes its saved values. Bonus levels represent the difference above the natural cap. Their source is not inferred. Verified quality effects contribute to calculations for the actual selected source and applicable context; unresolved material effects gate dependent results. Switch skill parts on the card with a click, Left/Right, Home or End. The tabs change the displayed part without editing the build or changing the calculation target. Expand **Gem details** for source IDs. Use **Duplicate** to try a second setup with the same level, quality and supports. The copy becomes active for that weapon set. Switching groups leaves the original intact.
- In the tree, hover a node to preview the highlighted route and its passive and ascendancy costs. Click to pin the node. Moving off the canvas restores the pinned selection. Allocation still checks the build's budgets.
- In the Item library, expand **Crafting modifiers** on a base and filter by affix type, family or text. Results show up to 100 matches at a time. Crafting exposes the same prefix and suffix filters for eligible rolls.
- In the Compendium, search by name, stat, tag or ID. Exact names appear first. Expand conditional interactions on active skills and uniques to inspect matches. Source details remain expandable.
- In Theorycrafting, filter a skill's interactions by uniques, passives or ascendancies. Adding a support uses the selected matching group in the active weapon set, or another matching group in that set if available. Groups in other sets keep their selections.

## Exploring a component

Choose **Explore component formulas** on a Skills card. If the effect comes from a separate grant, check **Formula source**. The catalog preview can show a secondary effect without changing the part selected for your build. For the current character, expand the selected gem’s component formulas under **Character → Calculations**.

Read the condition before choosing **Yes**. Enter the amount before the effect in the units shown. For example, a level-one Barrage at 20% quality applies a 45% penalty to its repeats. An eligible subtotal of 100 gives 55. The level line alone uses the 50% base penalty. The two views describe the same modifier at different stages, so use the adjusted result once.

The preview is temporary. It never adds damage to a saved build or changes the upgrade order. When a required condition or reservation is unknown, the dependent build result stays unavailable. See the [worked recovery example](../START-HERE.md) and [coverage notes](../calculation-engine/poe2/validation/PHASE34-CONTINUATION.md).

## Skill parts

296 active or Spirit gems expose multiple parts in this snapshot. Cards use the localized stat-set label or the name of a granted skill. Repeated names get a number when the export supplies no distinct label. Internal hidden sets and unnamed support helpers are excluded. Some parts supply only a description or numerical fields and have no translated modifiers.

Ice Shot offers Arrow and Shards. Neither the pinned RePoE skill nor the matching PoB2 gem defines a separate Frozen Shards part. Plague Bearer grants a separate nova, shown as Plague Nova. Fireball includes Projectile, Explosion and Firebolts.

## Import a PoB2 build

1. Open **Settings → Other formats**, paste a PoB2 XML document or compressed code, then
   choose **Review import**. You can close the preview without changing the working build.
2. Check **Equipment**, **Skill groups** and **Passive tree** against your current build.
   **Source details** lists what was recovered and what still needs review. A retained
   support can occupy a socket while its effects are withheld. Unresolved passive choices
   stay with the original source.
3. Choose **Create separate variant** to try the import alongside your working character.
   To update the selected character instead, choose **Re-import into current character…**.
   When the original source can be compared, review the fields changed on both sides.
   **Keep local edits** is selected by default when edits are detected. **Confirm re-import**
   saves a separate copy of the previous build first. Open **Choose individual incoming changes**
   to replace only specific local edits. **Keep current plan** cancels the update.
   **Undo re-import** is available until another change or reload. The saved variant
   remains in the Lab. **Original PoB2 source → Review with current data** previews
   the archived XML again after a catalog update.
4. In **Character → Equipment**, select a slot to inspect its rolls and requirements.
   Open **Affix tiers and ranges** for eligible rolls. **Import and effect details** explains
   unresolved effects. Expand **Technical source** to see the original item text.
   **Adjust imported rolls** appears for verified, unlocked ranges. Select one value,
   review the resulting line and choose **Apply roll**. **Undo last roll** restores
   the previous item. Changes to a range leave the original XML intact.
5. In the import preview, expand a flask or charm under **Additional assignments**.
   For recognized triggers, change the starting charges or event to see whether a
   single activation succeeds. With a verified Shavronne’s Satchel, enter elapsed
   seconds to include flask charge gain. Instant Life recovery also shows the base
   Energy Shield recovery. Preview charges are local to the panel.

### Encounter settings and original values

Saving a build leaves the Lab encounter alone. Under **Imported encounter · source values**,
review the proposed settings before choosing **Apply listed conditions**. **Restore previous
encounter** reverses those changes. Wind Dancer stages require the enabled skill in the
active weapon set. The Power Charge preference supplies no charge count. Nearby rare and
unique enemies are included in the total nearby count.

For Tempest Bell, choose a component in Skills. Impact and Shockwave are separate hits.
Open **Tempest Bell · Combo and shockwaves** in Calculations to enter successful hits,
a weapon switch and hit times for one Bell. The times are examples until you change
them. Applying a hit changes the Shockwave quality input only. Set ailments on the
Bell separately from enemy ailments. This preview cannot establish sustained DPS.

**Original PoB2 comparison values** shows the source snapshot when present. Local edits can
make it stale. Search by source stat and expand a row to inspect its inputs. Confirm
matching scenarios only after checking the selected skill, enemy and timing. The
downloaded JSON includes the reasons for withheld comparisons. A missing or
unverified result appears as unavailable. Use **Download original
XML** for the unchanged source. **Prepare PoB2 export** creates a separate mapping of the
current build and reports omissions. Review that list before using the export elsewhere.

## Calculation scope

Character, build/item previews, comparisons, Combat and Build Intelligence use the independent Companion TypeScript provider (`companion-subset v2`) and pinned local game data. The engine reports its implemented subset and unsupported effects; it does not claim full game parity. PoB2 XML/code imports remain local file interoperability, and imported calculated totals are never used as current results. See [independent calculation validation](../calculation-engine/poe2/validation/README.md) and the [Phase 3 calculation guide](../calculation-engine/poe2/PHASE3.md).

The adapter recognizes all-elemental resistance bonuses, flat Energy Shield, paired attack and cast speed, and unconditional critical hit chance. It leaves unsupported conditions unresolved. For example, Life Recovery Rate does not raise maximum Life. The engine applies additive critical multiplier points when the input includes the skill's base critical chance and multiplier. The test covers explicit inputs. It does not establish full skill or equipment coverage.

## Data boundary

The target is PoE2 1.0.0 Hotfix 9 on December 14, 2026. GGG's passive tree is tagged 1.0.0. RePoE reports 1.0.0.2.8. PoB Community v0.26.0 is a separate reference revision. These source labels describe different release processes. Exact parity with all live hotfix behavior is unverified. See the [source guide](POE2-SOURCES.md) and [file digests](POE2-SOURCES-MANIFEST.json).

The loopback server and preview serve normalized JSON and artwork from renderer/public/poe2. Vite serves this public directory directly during development. Electron includes the directory through the packaged file list. The renderer build excludes a second copy of this directory. Keep it alongside renderer/dist when moving the app. Raw snapshots and the Lua reference files are development inputs only.

## Coverage

| Area | PoE2 implementation and checks | Limits |
| --- | --- | --- |
| Shell and Settings | Shared appearance controls, per-tab route memory, build transfer and store validators. See platform tests and browser checks. | Browser storage denial makes changes session-only. A different origin uses separate data. |
| Character | Class and ascendancy selection, level, equipment and two weapon sets. Duelist Master at Arms unlocks a third through Manifold Master (50042). Character model tests cover identity and slot handling. | Check individual effects in Diagnostics. |
| Passive tree | The official export has 5,593 records including the root sentinel, 5,592 positioned nodes, 2,046 groups and 67 jewel sockets. The import checks all 13,212 directed references. | 435 mastery markers do not supply mastery effect choices. The export includes internal classes and ascendancy IDs. |
| Skills | The searchable catalog includes 632 active, 49 Spirit and 717 support gems. Each set has independent groups. Local art covers 1,067 gems. RePoE source has 1,492 gem records and 9,963 underlying skills. The gem catalog and underlying engine skills have different scopes. | 331 gems lack artwork and display initials. Round badges identify supports, and square badges identify other gems. Quality effects and dynamic support conditions require further modeling. |
| Crafting | 188 illustrated currencies, 107 supported actions, session snapshots and socket selection. Augment tests cover ordinary and Bonded effects, target restrictions and limits. | No exhaustive outcome odds. The augment selector checks limits on the current item only. Bonded text is informational. |
| Item library | 1,870 bases, 490 uniques, 3,108 modifiers and 274,962 per-base links. | The import report flags 207 missing art assets, 84 unique text gaps and 86 unmatched unique base names. |
| Calculations | Independent PoE2 TypeScript provider. The executable comparison checks five physical armour inputs and six accuracy/evasion inputs against pinned PoB2 Lua, with a separate captured whole-build TypeScript report. | This covers selected rules and fixture fields only. Full-build DPS and survivability parity remain unverified. |
| Theorycrafting and Compendium | Separate PoE2 reference catalogs, source-linked conditions and terms. | Qualitative matches do not establish a numerical damage gain. |

## Remaining work

All seven routes are integrated. Full feature parity remains open. Prioritize evidence-backed improvements to the independent calculation subset, unsupported interactions, quality scaling, crafting probabilities, cross-item augment limits and missing catalog art. Use captured PoB2 values only as an external development reference. Review [fresh checks](POE2-QA.md) before release. No installer or publication was requested.

## Reference checks

The development-only Fengari dependency runs the original pinned Lua functions in a state with just the math library and the required helper bindings. The comparison script verifies both source digests before extracting those functions. It uses nonnegative ratings, positive incoming physical hits below the physical reduction cap and standard capped attack accuracy. The absolute tolerance is 1e-9 percentage points. No full PoB application or game client runs.

Run from the app directory with Node 22.18 or newer and both dependency sets installed.

```powershell
node --experimental-strip-types scripts/compare-poe2-defence.mjs
node --experimental-strip-types --test renderer/src/features/poe2/*.test.*
node --experimental-strip-types --test crafting-ui/test/poe2-server.test.mjs
node scripts/test-poe2-transfer.mjs
node scripts/test-poe2-workspace-qa.mjs
node scripts/test-poe2-build-flow.mjs
```

The browser scripts require Edge and a resolvable Playwright module. Set PLAYWRIGHT_MODULE if necessary. The transfer test accepts --production-port to bind 4317 in an isolated browser profile. It fails if another server owns the port. Do not interrupt an active crafting session to free it.

## Regeneration

Keep pinned input bytes unchanged. Run scripts/poe2-stage.ps1 to stage the exact RePoE source archive under the ignored .validation directory when rebuilding artwork. Its SHA-256 and version checks run before the source is used. The normal app never calls the staging script. Running node scripts/poe2-augments.mjs joins the archived base and augment metadata and resolves local WebP art. It emits 318 records, 300 with mapped art, and lists 18 missing artwork IDs in the report. The same image can represent several records.
# Build interchange

See [PoE2 interchange status](POE2-INTERCHANGE.md) for current XML/code coverage, explicit encounter application, reference-only data, save behavior, and open fidelity limits.
