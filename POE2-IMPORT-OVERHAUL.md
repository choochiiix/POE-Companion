# PoB2 import overhaul

**January 2, 2027 · PR #49 merged · Follow-up work open**

The [project roadmap](POE2-PROJECT-ROADMAP.md) tracks the broader calculation and
release gates. This document separates the merged implementation from the
historical investigation at `e9668554`. Existing saves require no migration.

## Work in progress on [PR #50](https://github.com/choochiiix/POE-Companion/pull/50)

The observations below use the pinned data from the previous milestone and local
builds of this branch. Separate release evidence from unsupported mechanics. The private input and screenshots stay out of the repository.

| Scope | Changes and remaining evidence |
| --- | --- |
| I1–I3 | Coverage distinguishes items, placements and affixes. Invalid reference rows remain visible. The inspector can edit a verified range in a protected rare, reparse the result and undo the change. The literal and annotated hybrid cases passed. Both input formats produced equivalent records. The browser check edited and restored a helmet roll in Carbon and Ink. |
| I4–I5 | Preserve shared groups and overrides during unrelated edits. The recovery pass retains 122 connected allocations, including nine ascendancy nodes and 22 attribute choices. All 15 unmatched IDs and seven associated choices remain pending. No equivalent definitions were found in the pinned trees. |
| I6–I7 | Preview local flask and charm activation. Account for active sockets, radius and the Heart of the Well limit. Show base Life recoup for a physical hit. Separate Bell and enemy ailments. Keep charge preferences and unverified recovery rates out of totals. |
| I8 | Reimport offers immediate undo while the applied build still matches. The saved backup remains available after later edits. Keyboard review passed at 390, 768 and 1440 px in both themes. Local edits can be kept or replaced individually. |
| I9 | A local check reproduced 1,527 Life, 700 Mana, 3,607 Energy Shield and 15,205 Evasion. Fists of Stone floors the level-scaled amount before quality (160 Evasion at 89). The two global Evasion multipliers combine to 1.52. With Wind Dancer at zero stages the result was 11,704. |
| I10–I11 | Retain pending choices separately from disconnected nodes. Across 48 rare entries the investigation found 39 standard candidates, six transformed entries, one essence and two inferred custom suffixes. Inferred identity is distinct from an exported ID. |
| I12 | All 30 links in nine groups had a compatible grant in the local probe. Three required a different grant from the primary one. Compatibility alone does not establish support arithmetic. |
| I13 | Separate placement, impact and shockwave. Model explicit Combo and trigger events for one Bell, gain-as-extra and penetration. A single-hit preview cannot validate sustained DPS. |
| I14 | Keep all 119 original statistics as comparison evidence. Show a difference only for a unique, eligible value in a matching context. Export source positions, units, contributions and unavailable reasons locally. |
| I15 | The isolated desktop development run imported a separate variant and restored a backup into a second blank profile. Reimport cancellation, immediate undo, repeated import and refresh passed in Edge. Packaged installer coverage is separate. |

The review distinguishes 48 identified entries from 39 ordinary native rolls and
two fully editable items. It retains 12 extra assignments and eight applicable
scenario inputs out of nine. The Block EHP preference stays inert. The browser
parser measured 0.7 ms decode, 29.4 ms resolution and 0.6 ms review for 501 bytes.
The 2,096,469-byte case measured 2.5 ms, 36 ms and 0.1 ms respectively. These are
individual runs on this machine.

The I9 scenario explicitly enabled Candlemass Life, Silent Hall Mana and Molten
Shrine Life, three Wind Dancer stages and current Energy Shield. Recent hits by
and against the player and recent recharge start were off. These are scenario
inputs, never inferred from a reference total. Equipment and passive legality
still require review. The local roll check changed one helmet value, verified
undo availability and recovered the changed item through export and reimport.
The browser tree test also exercised ten classes across two weapon sets with
an unknown version, pending variant and malformed reference statistic.

## Implementation evidence for [PR #49](https://github.com/choochiiix/POE-Companion/pull/49)

The baseline below remains historical. The following checks used the pinned 1.0.0
tree and Hotfix 9 catalogs. The local browser check used an isolated Edge context
and returned aggregate results only. The private export is excluded from fixtures.

- **I1** covers source paths, bounded diagnostics, occupied slots, reference-only
  inputs and failed-import isolation. Run `node scripts/test-poe2-import-i1.mjs`
  from the app after building. Run `node scripts/test-poe2-import-diagnostics.mjs`
  to exercise the browser parser against source.
- **I2–I3** reconstruct matching named affixes and retain ambiguous rolls for review.
  Native recovery checks both the affix definitions and the exported stat lines.
  Special states and custom suffixes restrict editing. The synthetic helmet test
  covers the hybrid pairs, source preservation and conflicting text.
- **I4** recovered nine groups and 30 support instances, including 12 unverified
  links. Set 3 assignments are source evidence. They do not create another weapon.
  Regenerate gem metadata with `node scripts/poe2-skills.mjs` followed by
  `npm run poe2:starters`.
- **I5** recovered 122 connected allocations and 22 attribute choices. All 15
  missing IDs are absent from the pinned source node keys and numeric skills.
  Seven unresolved variants remain associated with pending nodes. No remap or
  point-budget approval is implied.
- **I6–I7** retain three jewel placements, five separate ascendancy runes, two
  charms and two flasks. The three armour pieces reproduced all six local defence
  values with their physical runes through the production adapter. The body
  armour requires 50 Dexterity and 50 Intelligence. Regenerate the separate
  import-only definitions with `node scripts/generate-poe2-import-mods.mjs`.
- **I8** exposes original comparison values and separates applying supported enemy
  conditions from saving the character. Comparison totals never become modifiers.

The latest local run resolved 39 of 48 declared affix positions as ordinary rolls.
Six transformed affixes and an essence were identified separately. Two custom
suffixes remain unresolved. Two of nine items qualified for exact rare editing.
All 30 supports were retained, with 18 verified links. The small Time-Lost jewel
matched nine allocated passives using the [pinned distance multiplier](https://github.com/PathOfBuildingCommunity/PathOfBuilding-PoE2/blob/3d6df1a6600976d50131baa5698e606f31e51db5/src/Data/Misc.lua).
The belt's two charm slots were verified. Re-export retained all 12 auxiliary
assignments and seven pending variants. Reimport tests cover local slot edits,
removals, repeated groups and conflicts. Unedited groups assigned to multiple
sets export once with their original support order. Invalid choices withhold
the affected allocation and any descendants that lose their path to a root.

Eight scenario values can be applied and restored. Recent critical hits,
nearby counts and the Power Charge preference record context only. They do
not infer uptime or actual charges. The block recovery switch remains inert.
Wind Dancer requires the enabled skill in the selected set and a validated
stage count, with 10% more Evasion per stage in the pinned definition.

The gear inspector shows the resolved local values and the six helmet affix
tiers. Reopening the draft retains 635 Evasion and 194 Energy Shield. The two
rings supplied five attack ranges. A controlled hit with unit effectiveness
added 10-15 Physical, 22-36 Cold and 2-84 Lightning. The corresponding spell
received none. The selected Bell component used effective level 23 and quality
31. Removing the transformed gloves returned it to 22 and 20. Removing the
weapon instead returned it to 20 and 31. These are component inputs only.

Heart of the Well resolves the four checked templates against the pinned stat
definitions. Attack Speed and Critical Damage Bonus contribute once. Cold gain
and Life recoup remain scoped omissions. A second active copy blocks both jewels.
The test for the synthetic corrupted gem also checks navigation through the
skills model, inactive set 3 retention and an unsupported component selection.

A local Edge run of the browser parser on synthetic 501-byte and 2,096,469-byte
documents took 0.7 and 3 ms to decode, 32 and 35 ms to resolve, and 0.4 and 0.2 ms
to build the review model. The larger fixture pads the notes field. This measures
size handling, excluding DOM rendering and large numbers of distinct records.

The staff profile independently returned 301-510 Physical damage, 16.9% critical
chance and 52 Accuracy from the unscaled base and local rolls. Fists of Stone
used 44 completed level pairs at level 89, giving 158 Evasion and 53 Energy
Shield with quality. Its verified global multiplier applies separately. The
physical rune contributes once to attacks. Bonded effects remain inactive.
The local run reproduced the three attribute totals and 3,607 Energy Shield.
Life (1,434), Mana (667) and three-stage Evasion (13,160) differ from the
original (1,527, 700 and 15,205). All three gaps remain open. An exact match
on another metric does not override its independent eligibility checks.

Remaining gates include other radii and unique jewel variants, flask and charm
activation, transformed equipment interactions, unresolved supports, broader
scenario and calculation coverage, and full edit/reimport and rollback verification.
Full-character parity and release readiness remain unverified.

## What players should be able to do

Paste a PoB2 code, inspect a recognizable character before saving, and see which parts
can be edited or calculated. Open an item and read its rolls even when a special effect
is unsupported. Follow a warning to the affected item, skill, passive or setting.
Change one thing, compare the result, then reload without losing the source or the edit.

The [player workflow](Path%20of%20Exile%20App/docs/POE2.md#import-a-pob2-build)
explains how to inspect a partial import, save a separate variant, keep local edits
and review encounter settings before applying them.

## Evidence and baseline

The investigation used one level 89 Martial Artist Monk export with Tempest Bell
selected. These are observations from that case, not estimates of coverage across
PoB versions. The importer ran locally with an in-memory XML interface. Recovery
experiments changed inputs in memory and ran separately. Reproduce them through the
shipping browser parser before using these numbers as regression evidence.

| Domain | Observed at baseline | Recovery evidence and remaining uncertainty |
| --- | --- | --- |
| Identity and gear | Class, ascendancy name, level, active set and nine standard bases survived | Two charms and two flasks occupied four more slots. A mapped base says nothing about its rolls. |
| Item text | 60 explicit-section lines and 22 implicit-section lines preserved, zero recognized by the item parser | Sections include state and conditional lines. They are not 82 distinct affixes. |
| Rare affixes | 46 named entries across eight rares | 39 matched eligible base pools. Six transformed glove entries and one essence entry also matched raw records. Two custom desecrated suffixes lack named IDs. |
| Passive tree | 0 of 137 allocations applied after 15 unknown IDs | A reduced input passed structural validation with 122 nodes, including nine ascendancy nodes with the start, and 22 attribute choices. Seven variant choices refer to missing IDs. Point legality remains unverified. |
| Skill groups | 0 of 9 groups applied | All 39 gem instances matched catalog identities. Bypassing variant rejection recovered six groups. Normalizing three nil selections recovered nine groups and 30 supports. Twelve support instances still lacked compatibility verification. |
| Other slots | No active jewel links or ascendancy rune assignments | Three jewels, five extra rune sockets, two charms and two flasks need distinct placement rules. |
| Configuration | Nine reference inputs, zero active | The report counts the reference collection as one mapping. The 119 exported player stats are comparison evidence only. |

**Important limits.** The six local defence totals below matched when the engine
received structured rolls and applicable rune bonuses directly. This bypassed the
current socket adapter. No full-character DPS, defence or support parity has been
demonstrated. The observed export and its XML, private identifiers and notes are
excluded from the repository. Use synthetic fixtures unless a sanitized contribution
has been explicitly authorized.

## Delivery sequence and ownership

All eight milestones have changes in PR #49. The table records what reviewers can
verify now and which acceptance checks remain open. The sections below retain the
full criteria for each milestone.

| ID | Outcome | Evidence in review | Open work |
| --- | --- | --- | --- |
| I1 | Safe import | Equivalent XML and code previews. Invalid imports preserve storage and crafting state. | Exercise more versions and large reports with many distinct issues. |
| I2 | Native items | 39 ordinary affixes, six transformed affixes and one essence identified. | Resolve two custom suffixes without inventing IDs. |
| I3 | Gear inspection | Helmet rolls, tiers, keyboard access and warning details checked in both themes at three widths. | Extend reversible editing beyond the two eligible items. |
| I4 | Skills | Nine groups and 30 support instances retained. Unchanged shared groups export once. | Verify the 12 withheld links and additional skill parts. |
| I5 | Tree | 122 connected allocations and 22 choices recovered. Invalid choices are isolated. | Resolve 15 absent IDs and seven overrides. Verify point budgets. |
| I6 | Equipment dependencies | All 12 auxiliary assignments retained. Socket, radius, unique limit and refund tests pass. | Verify bonded effects, flask and charm activation and further jewel variants. |
| I7 | Calculations | Six local armour values, staff profile, glove scaling and Wind Dancer stages checked. | Trace the three resource and defence gaps above, then validate damage and timing. |
| I8 | Review and persistence | Conflict handling, separate backups, stale comparisons and XML/code round trips tested. | Complete the wider fixture matrix and rollback rehearsal before release. |

## Shared design decisions

### Import lifecycle

1. Decode locally under the existing size, depth, document and element restrictions.
   Reject malformed or unsafe input before changing a build. Do not send codes to a service.
2. Index source records by document, set, slot, group and occurrence. Retain original
   IDs and version information. Repeated support instances must remain distinguishable.
3. Resolve identities against pinned catalogs. Record candidates and the reason for
   ambiguity. Preserve evidence even when no candidate is safe to apply.
4. Construct native drafts. Validate placement, connectivity, prerequisites, roll
   bounds, selected skill part and active set separately from identity resolution.
5. Derive effective equipment and skills for the selected character and scenario.
   Send only eligible inputs to the independent TypeScript engine.
6. Preview changes and omissions. Commit the reviewed result as a single save action.
   Cancel, decode failure and validation failure leave the previous build intact.

### Proposed record contract

Extend the existing import report and source references before introducing new saved
structures. Agree on producer and consumer tests before changing any shared interface.
Keep the current JSON formats and save keys compatible. Any required migration needs
a separate design, authorization and recovery plan.

| Dimension | Required evidence | Example |
| --- | --- | --- |
| Identity | Stable source path, raw ID, original ordering, catalog revision, resolution method | Set 1 / helmet / prefix 2, exact modifier ID |
| Presentation | Original wording, normalized display, units, roll values and bounds | A hybrid prefix displays two related stat lines |
| Editing | Native draft, partial draft or read-only, with reason | A forced essence is identifiable without becoming a natural roll |
| Activation | Equipped, inactive, conditional or unresolved, with dependency | A bonded effect awaits its activation condition |
| Calculation | Applied, partially applied, unsupported or inapplicable per effect | A glove grant can affect both gem level and quality |
| Diagnostic | Stable reason, affected metrics, severity, source link and remediation | Missing movement speed does not invalidate Dexterity |

Count records at a declared unit. A skill group spans its assigned sets once. A
hybrid affix can have multiple stat effects. Show identified, attached, editable
and applied counts separately. Exclude empty slots from occupied-slot coverage.
Do not count preserved containers as mapped inputs. Treat unknown values as unknown,
including when a known contribution is zero. Preserve upstream evidence for broad
uncertainty when its scope genuinely cannot be narrowed.

## I1 — Reproduction, diagnostics and safe import

- Add a small synthetic PoB2 XML fixture and its compressed-code equivalent. Include
  a rare item, one unresolved line, an attribute requirement, a selected skill,
  a socket and an inactive setting. Add separate fixtures for each edge case below.
- Capture decoded records, resolved records, active build, engine inputs and the
  visible report. Give each omission a stable source path and reason at creation.
  Avoid inferring its domain by searching human-readable messages for keywords.
- Separate inert metadata such as unique IDs, crafting flags and source layout from
  unresolved mechanics. Trace how omissions become calculation sources and how
  requirement reasons reach the gear board.
- Test corrupt codes, oversized expansion, forbidden XML, duplicate IDs, missing
  parents, unknown versions, non-finite numbers and repeated imports. Limit diagnostic
  size and keep raw data out of logs, telemetry and exception messages.

**Exit.** The same fixture yields equivalent records through both input paths.
Each record has one disposition in its domain. A failed import causes no save,
equipment or crafting-session change. A reference-only configuration reports zero
active settings. An empty third ring slot produces no inactive-ring warning.

## I2 — Reconstruct native equipment

1. Parse PoB properties, implicit counts, explicit lines, range annotations, flags,
   socket occupants and item state before invoking generic pasted-item logic.
   Preserve corruption as state and bonded lines as conditional effects.
2. Resolve exact IDs against eligible base pools, then reviewed special definitions
   and unique variants. Keep the import lookup separate from the natural crafting
   pool. Generate a reproducible lookup from pinned inputs if runtime data is missing.
3. Match hybrid and repeated lines by stat identity, ranges and provenance. Preserve
   multi-value rolls, fixed values, signed bounds, decimals and paired damage endpoints.
   Use the stat's unit conversion and rounding. Record disagreements between exported
   values and reconstructed rolls. Never guess between equally plausible matches.
4. Preserve prefix and suffix occupancy, fractures, crafted and desecrated flags,
   catalysts, quality, sockets and original effective properties. Derive tiers from
   the full eligible family on the base before item-level filtering. Leave unknown
   tiers unlabeled. Keep unsupported items inspectable and protect read-only fields.
5. Reuse the native item bridge for reversible edits. Reopen a draft without
   rerolling values, stripping unresolved text or changing the original source.

**Acceptance cases**

| Case | Required outcome |
| --- | --- |
| Dragon Visor, Grinning Mask, item level 82, 20% quality | Three prefixes and three suffixes produce eight explicit stat lines. Show 96%, 36% and 33% local defences, +31 Mana, +35 Life and 36/30/45% Fire/Cold/Lightning Resistance. Preserve the hybrid pairs. |
| Chimeric Roar | Preserve the +3 Attack Skills essence, local added damage endpoints and custom Combo suffix. No invented natural roll. |
| Viper Knot | A `Suffix: None` placeholder with a custom desecrated Fire and Chaos Resistance line does not expose a free suffix. |
| Shavronne's Satchel | Resolve the unique and its variant, preserve two charm slots, fractional flask charges and corruption. Keep unverified flask interactions visible. |
| Conflicting or future modifier | Show the original readable effect, flag the conflict, preserve the source and exclude unsafe edits or calculations. |

## I3 — Make imported equipment usable

- Order item inspection around identity, requirements, properties, sockets,
  implicits, prefixes and suffixes. Group hybrid lines under their parent. Show
  tiers, ranges and special states using the existing item visual language.
- Replace concatenated diagnostic strings with a short, localized explanation and
  a details action. Keep raw annotations and identifiers in an explicitly opened
  technical view. Make the affected slot and effect reachable from the review.
- Distinguish unmet requirements from unverified requirements. An unresolved
  Dexterity contribution can affect other items. A unique ID on a glove cannot.
  Scope uncertainty at the producer and preserve it through comparisons.
- Keep valid actions available. Explain why a particular edit or recommendation
  is unavailable. Avoid ranking incomplete previews as verified upgrades.

**Exit.** All nine standard slots in the representative case show readable items.
The helmet shows its rolls before any expanded diagnostic information. An unrelated
warning cannot cover the card. A real attribute shortfall remains visible. Inspect,
compare, edit one supported roll, undo and reopen without losing other modifiers.
Verify keyboard navigation, long text, narrow panels, zoom and both desktop themes.

## I4 — Recover skills and weapon sets

- Resolve the gem ID, granted skill, variant and selected component together. Confirm
  the catalog grant before accepting a default variant. Treat absent, nil and
  explicit selection separately. Preserve ambiguous multi-grant selections for review.
- Retain order, level, quality, corruption, enabled state, part, group identity,
  selected group and support metadata. Preserve unsupported links in their sockets.
  Verify compatibility separately from whether the engine implements an effect.
- Preserve set assignments independently of equipped weapons. Eight groups in the
  case flag Sets 1 and 3. Quarterstaff Strike flags only Set 1. Keep Set 1 active.
  Preserve unsupported set data without activating a phantom weapon or duplicating
  a group. Test alternate sets, disabled skills and switching back.

| Group | Support instances | Unverified in the recovery experiment |
| --- | ---: | ---: |
| Falling Thunder | 5 | 2 |
| Killing Palm | 3 | 1 |
| Wind Dancer | 2 | 2 |
| Whirling Assault | 5 | 2 |
| Tempest Bell | 4 | 0 |
| Siphoning Strike | 2 | 0 |
| Herald of Ice | 5 | 1 |
| Charged Staff | 4 | 4 |
| Quarterstaff Strike | 0 | 0 |

**Exit.** Account for nine groups and 30 support instances. Preserve the selected
level 16, 20% quality Tempest Bell with Ancestral Call II, Concentrated Area,
Heavy Swing and Close Combat II in order. Test nil selections on Wind Dancer,
Siphoning Strike and Quarterstaff Strike. Review all 12 unverified links against
pinned definitions. Each has evidence for acceptance, rejection or continued
uncertainty. No unsupported link silently contributes to DPS.

## I5 — Recover the tree and ascendancy

1. Compare the export's tree version, class, ascendancy, numeric IDs and variant
   effects with pinned source data and the generated tree. Document whether each
   missing ID is absent upstream, filtered during generation or dynamically supplied.
   Accept remaps only with evidence of equivalent identity and effect.
2. Keep resolved allocations, unknown references and choices in separate collections.
   Recheck class roots, ascendancy roots, connectivity, point budgets, mastery choices
   and per-set routing after resolution. A known node behind a missing bridge can be
   displayed as a pending allocation. Do not activate disconnected descendants.
3. Restore 13 Dexterity, five Intelligence and four Strength selections. Keep all
   seven variant choices attached to their original IDs for a future resolution pass.
   A data refresh should preview changes before applying them to an edited build.
4. Validate the Martial Artist start, four minor nodes and four notables. Track
   Runic Meridians and Way of the Stonefist as dependencies of I6. Martial Adept and
   Martial Master need separate Combo, recharge and weapon-switch tests in I7.

**Missing IDs to investigate.** The seven with variant choices were `7855`, `22820`,
`30762`, `52660`, `61559`, `61963` and `64768`. The other eight were `9654`,
`14354`, `17386`, `34570`, `46213`, `48343`, `49123` and `55625`.

**Exit.** Account for all 137 allocations exactly once. Reproduce the 122-node
structurally accepted subset and all 22 choices on the baseline data, or explain
any differences with updated evidence. Show unresolved and budget-unverified states
separately. A new unknown node cannot clear an otherwise valid connected tree.
Test a missing root, a missing bridge, duplicate assignments and a version mismatch.

## I6 — Attach equipment that depends on character state

Deliver these as independent slices with placement, removal and save/reload tests.

| Slice | Required behaviour | Failure to guard against |
| --- | --- | --- |
| Physical sockets | Resolve the exact rune or soul core, slot context, effect and activation condition. Reconcile occupant data with exported enchant lines. | Applying both copies or enabling bonded effects unconditionally |
| Runic Meridians | Store separate helmet, two body, glove and boot assignments. Verify three Greater Inspiration Runes, Craiceann's Rune of Recovery and Greater Glacial Rune. | Moving an ascendancy rune into gear or keeping it active after the node is removed |
| Way of the Stonefist | Track original and effective equipment separately when the source supplies both. Recognize already transformed Fists of Stone. Verify six HandWraps entries and the glove attribute exemption. | Transforming twice, inferring Dexterity from an ID, or fabricating pre-transformation gloves |
| Tree jewels | Bind Gale Lens to 32671, Viper Essence to 51396 and Heart of the Well to 53779. Resolve socket availability and unique limits. | Applying an unequipped jewel or keeping its bonus after unallocating the socket |
| Radius effects | Calculate Time-Lost Emerald membership from pinned geometry, radius, allocation and node type. Highlight affected small and notable passives and list added effects. | Counting inactive nodes, boundary errors or stale bonuses after moving the jewel |
| Belt slots | Restore two occupied charm slots and two flasks. Preserve slot capacity, activation flags, trigger conditions, charge and recovery mechanics independently. | Treating an equipped flask as permanently active or retaining benefits beyond belt capacity |

**Exit.** For every slice, compare before and after removing the prerequisite,
re-equipping and reloading. Preserve inactive assignments when possible. If only
transformed gloves are known, show why reverting is unavailable and request an
original item before simulating that swap. Unsupported effects stay readable.

## I7 — Integrate calculations and encounter settings

### Verify the existing arithmetic first

Feed normalized local rolls, native base properties, ordinary quality and the
applicable rune effect through the production adapter. Use the exported final values
as assertions only. Test both the local resolver and the complete code-to-card path.

| Item | Local rune increase | Without rune, Evasion / ES | With rune, Evasion / ES |
| --- | ---: | ---: | ---: |
| Dragon Visor | 18% | 595 / 181 | 635 / 194 |
| Dread Mantle | 40% | 1,186 / 356 | 1,378 / 413 |
| Skull Goad | 18% | 466 / 147 | 509 / 161 |

Require exact integer results on the pinned case. Verify the body armour requirement
change from 67 to 50 Dexterity and Intelligence. Verify both rings' five added attack
damage ranges and exclude them from ineligible spells. The weapon probe produced
301–510 physical damage, 16.9% critical chance and +52 Accuracy. Independently
verify those numbers before adopting them as expected PoB outputs.

### Expand effect coverage in priority order

| Priority | Mechanics | Proof required |
| --- | --- | --- |
| First | Local/global defence scope, separate increased and more multipliers, stat units, resistances, attributes, requirements | Add and remove each contribution. Prove correct order, rounding, caps and absence of duplicate effects. |
| First | Melee and attack skill levels, combined skill quality, support eligibility, selected parts and weapon context | Compare eligible and ineligible gems, then disable the source. Verify level boundaries and scope on Tempest Bell. |
| Next | HandWraps level scaling, added base critical chance, damage gained as extra, penetration and projectile behaviour | Use per-effect tests with precise units and eligibility. Verify transformed and ordinary gloves separately. |
| Next | Combo generation, retention, recharge, triggered and conditional bonuses | Document event order, limits, duration and missing inputs. Keep per-hit and sustained results distinct. |
| Follow-up | Movement speed, stun threshold, Mana recovery, charges, flasks, charms and unique interactions | Define units, conditions and affected metrics per mechanic. Keep unresolved effects scoped until verified. |

### Restore the encounter explicitly

Preserve the original scenario alongside local edits. Show a preview before applying
supported inputs. A reference value must never silently override a player's settings.

| Source inputs | Intended handling |
| --- | --- |
| Recent critical hit, enemy Bleeding, Chilled and Ignited | Map four separate conditions. Do not infer ailment magnitude or uptime. |
| Nearby enemies and nearby rare or unique enemies | Preserve both counts of one. Validate their relationship without adding them together. |
| Use Power Charges and three Wind Dancer stacks | Distinguish a toggle from a charge count. Validate limits and relevant active skills. |
| Disable EHP gain on Block | Scope to the correct defensive calculation. Preserve as reference-only until semantics are supported. |

**Exit.** Track nine individual input dispositions. Test off, applied, edited and
restored states. Verify the same build and missing-input case in Character and Combat.
Changing a PoB reference total must never change an engine result. An unsupported
effect must identify the result it can change and prevent misleading recommendations.

## I8 — Review experience and release gates

### Player workflow

1. **Preview.** Show character identity, active sets, selected skill and domain
   counts. Separate missing content from content that is visible but inactive.
2. **Inspect.** Open a domain, follow an issue to its item, gem or node and return
   to the same review position. Keep technical evidence collapsed and keyboard accessible.
3. **Save or cancel.** Default to preserving the current build. Show a diff before
   merging into an existing build. Preserve local edits and surface conflicts when
   reimporting. Avoid duplicate items or groups on repeated imports.
4. **Compare.** Offer an optional read-only reference snapshot. Label the original
   scenario and mark comparisons stale after edits. Show unavailable values and
   reasons when contexts differ. Never feed imported totals into calculations.

### Comparison protocol

Start with the exported 1,527 Life, 700 Mana and 3,607 Energy Shield. Before comparing
damage, match the skill, granted effect, part, level, quality, weapon, support state,
enemy, buffs, timing and calculation mode. The recorded Total DPS of about 94,721.52
is a reference for one scenario only. Keep Ignite and combined metrics distinct.
Match units and rounding per metric. Require exact discrete counts and displayed
integers. Document any floating-point tolerance and its justification per metric.
An unexplained difference remains open even when the overall result looks close.

### Regression matrix

| Fixture | Required assertions |
| --- | --- |
| Minimal common build | Known gear, one skill and connected passives import without irrelevant warnings. |
| Representative Monk | Reconcile every domain above. Show original versus active records and precise reasons for differences. |
| Other classes and versions | No Martial Artist mechanics leak into ordinary gear. Unknown versions preserve evidence without speculative remaps. |
| Multiple sets and variants | Switching, inactive groups, repeated supports, conditional sockets and alternate configurations retain independent state. |
| Partial and invalid data | Unknown nodes, unsupported stats and custom modifiers remain inspectable. Invalid documents fail before saving. |
| Existing saves and reimport | Older builds open unchanged. Cancel, repeated import, manual edits, save/reopen and source re-resolution preserve user work. |
| Performance and accessibility | Record decode, resolution and review timings on small and near-limit inputs. Check keyboard focus, long reports, reduced motion and both themes. |

### Ship decisions

- **Readable import.** I1–I3 can ship when ordinary item inspection, scope of warnings,
  save compatibility and cancellation pass. Describe remaining domain limitations.
- **Build reconstruction.** I4–I6 can ship by verified slice. Every source record
  must be accounted for and every skipped activation must be visible. Block a slice
  for lost data, duplicate effects, incorrect eligibility or silent changes on reload.
- **Calculation claim.** Require I7 evidence for each advertised mechanic and I8
  comparison controls. Never infer full parity from a single build or a match count.
- **Rollback.** Keep changes independently revertible. Retain the original source
  and compatibility reader. If a resolver regresses, disable that application path,
  preserve its records for inspection and retest existing saves before re-enabling it.
  Never overwrite a player's build with a recalculated snapshot during rollback.

## Implementation map and verification

Paths below are relative to [Path of Exile App](Path%20of%20Exile%20App/).
Start with the nearest tests. The [handoff](Path%20of%20Exile%20App/docs/HANDOFF.md)
records which checks ran on the review branch and when.

| Area | Starting points |
| --- | --- |
| Decode, normalize and report | [guidance.ts](Path%20of%20Exile%20App/renderer/src/features/poe2/interop/guidance.ts), [pob2-items.ts](Path%20of%20Exile%20App/renderer/src/features/poe2/interop/pob2-items.ts), [report.ts](Path%20of%20Exile%20App/renderer/src/features/poe2/interop/report.ts), [ImportReview.tsx](Path%20of%20Exile%20App/renderer/src/features/poe2/interop/ImportReview.tsx) |
| Reconstruct and inspect | [catalog generation](Path%20of%20Exile%20App/scripts/poe2-items.mjs), [item bridge](Path%20of%20Exile%20App/renderer/src/features/poe2/item-editor/item-bridge.ts), [tier ranking](Path%20of%20Exile%20App/crafting-engine/poe2/pool-inspection.ts), [gear board](Path%20of%20Exile%20App/renderer/src/features/poe2/gear-board/GearBoard.tsx) |
| Active state | [tree model](Path%20of%20Exile%20App/renderer/src/features/poe2/tree-model.ts), [skills model](Path%20of%20Exile%20App/renderer/src/features/poe2/skills-model.ts), [encounter](Path%20of%20Exile%20App/renderer/src/features/poe2/interop/encounter.ts) |
| Trace a total | [evaluation](Path%20of%20Exile%20App/renderer/src/features/poe2/evaluation.ts), [adapter](Path%20of%20Exile%20App/renderer/src/features/poe2/calculations-adapter.ts), [local equipment](Path%20of%20Exile%20App/calculation-engine/poe2/equipment.ts), [stat mapping](Path%20of%20Exile%20App/calculation-engine/poe2/item-stat-mapping.ts), [engine](Path%20of%20Exile%20App/calculation-engine/poe2/engine.ts) |

Follow the [verification guide](AGENTS.md#verification), [calculation boundary](AGENTS.md#calculation-boundary)
and [save compatibility rules](AGENTS.md#compatibility-and-generated-files).
From the app directory, run `npm run typecheck` and `npm test` for cross-domain work.
For calculations add `npm run test:calculations` and `npm run poe2:check-independence`.
For crafting catalog changes add `npm run poe2:workshop:check-coverage`. For renderer
inputs run `pnpm build` in the renderer directory and verify the tracked output.
Run `npm run verify:integration` for combined changes in an isolated checkout.
Use disposable builds for desktop workflows and leave live crafting sessions untouched.

Each implementation PR should identify its milestone, fixtures, before/after counts,
representative failures, exact checks run, skipped checks, remaining gaps and rollback
scope. Record dataset revisions with results. Protect comparison baselines and exclude
private exports, saves, databases and QA captures from commits.

## Follow-up milestones after PR #49

Recheck I1–I8 against the merged baseline before claiming completion. Record results
for each change separately. A preserved source record alone cannot establish that
its mechanic works.

| Milestone | Acceptance evidence |
| --- | --- |
| I9 · Resource and defence differences | Trace Life, Mana, Energy Shield and Evasion to base values, equipment, passives and multipliers. Test each correction with and without its source. |
| I10 · Tree recovery | Account for missing nodes, choices, routing and budgets against pinned definitions. Verify switching sets and removing a bridge. |
| I11 · Equipment fidelity | Prove special rolls, socket conditions, transformation, editing and undo survive a round trip without duplicate effects. |
| I12 · Support eligibility | Check every link against its selected grant and context. Separate eligibility from numerical coverage. |
| I13 · Offence | Verify weapon and skill components, conversion, extra damage, hit and critical chance, mitigation and timing independently. Require evidence before comparing sustained DPS. |
| I14 · Comparison | Account for every original statistic with units, independent eligibility, differences or a reason comparison is unavailable. Surface contributions and stale inputs. |
| I15 · Reliability | Repeat the I8 matrix across classes, versions and sets. Verify backups, rollback, malformed input, browser and desktop regressions. |

Keep the private character export outside version control. Use synthetic cases for
repeatable tests and retain only aggregate findings from local validation.
