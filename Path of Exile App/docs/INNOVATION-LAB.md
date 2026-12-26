# Desktop workspace guide

This guide covers the desktop preview in [PR #29](https://github.com/choochiiix/POE-Companion/pull/29).
It uses the bundled PoE2 snapshot and the Companion's independent calculation engine. Most
tools work offline. Cached Market data requires a prior sync or import.

From `Path of Exile App/`, run `npm start` or open **Start Crafting.cmd** and visit
[the local app](http://127.0.0.1:4317/). The launcher serves the tracked renderer. Keep the
same browser and origin for existing saves. A separate browser profile or the preview server on
port 4321 provides a clean place to experiment.

## A first experiment

1. In **Build Studio → New build**, select **Sorceress** and **Spark**. Review the initial
   weapon and level before creating the character. The Overview shows the current snapshot,
   saved builds and follow-up actions. Capture a checkpoint before making changes.
2. In **Theorycrafting → Experiment**, select the saved Spark group, source part and weapon
   set. Choose a goal. Compare Rapid Casting and Multishot to see the difference between cast
   speed and projectile coverage. Check level, cost, restrictions and drawbacks before trying
   a change. Extra projectiles alone cannot establish damage against one target.
3. Pin a trial, or save a separate variant to keep. In **Build Studio → Compare**, compare up
   to four builds or checkpoints. Review the eligibility notes beside each metric. To bring
   selected components together, open **Remix** and inspect the new build before saving.
4. Choose a destination in **Target**. Review equipment, gem copies, rewards and passives.
   Use **Swap order** to try intermediate equipment changes in different orders and inspect
   known requirement failures or resistance gaps. Skipping or reordering a step changes the
   preview. Allocation and equipping remain separate actions.
5. Open **Notes** and write a decision with an inline gem, a unique and a tag. Turn the
   outstanding work into checklist items, then choose the notes and steps to include in a
   **Build Studio → Guide** export.

## Desktop controls

| Control | Result |
| --- | --- |
| **Ctrl+K** or **⌘K** | Search tools, source records, builds, notes and checklist entries. Use the arrow keys to preview and **Enter** to open. |
| **Ctrl+Shift+J** | Capture a thought from the active screen. **Ctrl+Enter** saves from the capture editor. |
| **Split** or **Shift+click** a section | Open a related tool or pin a specific section alongside the current one. Change either pane with its selector. Swapping panes keeps each tool's width. |
| Divider | Drag or focus and press **←** or **→**. **Home** and **End** move to the limits. Press **Enter**, double-click the divider or click the ratio for equal widths. |
| **Workspace layouts** | Choose a template, or name and save your current pairing and widths. Split controls appear from 1060 px. |
| **Fork** | Start a separate build from the current one. The history controls operate on supported build edits. |
| **Settings → Appearance** | Choose Carbon or Ink and adjust the available appearance options. |
| **Item library** | Press **Enter** or **↓** in search to focus the first result. Use arrows, **Home** and **End** to inspect loaded results, and **S** to toggle the displayed version on the shortlist. |
| **Canvas** | Shift-click cards or Shift-drag the background to select a group. Move, align, distribute, snap or undo as a group. The board's Controls show more shortcuts. |

## Notes, references and guides

- Type `@` to browse active and support gems, uniques, bases, passives, currency, terms,
  mechanics, builds and notes. Type `[[` to search other notes by title, text or ID. Type
  `#` for tags. Choose a result to create a reference to its exact source.
- Start with an example or template. Keep an example to save it. Use the inline editor for
  linked chips, Source for Markdown, and the reader for previews. Follow backlinks or inspect
  the graph, return through note history and review tasks across the notebook. If a source
  disappears, inspect its unresolved reference before choosing a replacement.
- A linked note can seed a Canvas, collect gear for the Vault, queue a tree plan, start a
  skill trial or prepare a price check. The destination previews what it can resolve. A
  shopping basket requires exact price observations in the relevant market scope.
- Notebook transfer imports copies and remaps internal references. Review any references
  that point outside the exported collection. The [storage audit](POE2-STORAGE-AUDIT.md)
  lists the separate local stores.
- In **Guide**, choose sections and notes, edit the title and instructions, then arrange
  an itinerary. Add sourced gem requirements, milestones or your own steps. A planned level
  does not establish a quest unlock or remove a gem requirement. Inspect the preview before
  printing or downloading self-contained HTML. Anyone with the file can read its included
  notes and build details. HTML is a readable snapshot. Use a native build export to import
  the character elsewhere.

## Research and theorycrafting

**Skills** has an exact finder for tags, grant types, source weapon restrictions, gem-level
requirements and socket constraints. Unknown inputs can keep a gem out of verified matches.
Use **Link Studio** to compare socket drafts or save a reusable preset. Applying to another
group rechecks compatibility. Preserve uncertain or imported links by creating a new group.

**Theorycrafting** groups recommendations by the selected objective and source evidence.
A fitting link has a supported relationship to that goal. A conditional suggestion still
needs an assumption, and a conflict has an explicit blocker. Inspect why a suggestion appears,
the drawbacks it carries and the link it would replace. Compare up to three links or stage
a two- or three-link sequence. Each step is checked against the preceding choices.
The Skill Source Dossier shows source rows, level changes and quality breakpoints. Raw
coefficients have their own units and may have gaps. They are separate from evaluated totals.

**Encounter comparisons** use explicit hit types, sizes and assumptions. Inspect the mixed-hit
curves for two saved builds, including unavailable points and conditional measurements.
Repeating the same result is simple arithmetic. Recovery, timing and survival require further
evidence. See [Build Intelligence](BUILD-INTELLIGENCE.md) for the calculation boundary.

**Canvas** lets you start from a build, a linked note or **Wild Draft**. Lock interesting cards,
redeal the rest and inspect the evidence before creating a board or trial. Save or transfer a
board, arrange its cards and use presentation mode to walk through the idea. **Compendium**
offers a Reading desk with pinned references and literal usage search. In the interaction map,
select two endpoints, inspect the direction of each relationship and send a trace to Canvas.
A text match or research hypothesis alone cannot verify a mechanic.

## Items and preparation

**Item library → Query** shows examples. Plain searches retain the familiar word matching.
Put phrases in double quotes, separate alternatives with `|`, and prefix an excluded term with
`-`. Item Scout can save a named search and keep up to eight shortlisted versions.

| Query | What it checks |
| --- | --- |
| `slot:ring mod:"maximum life" -mod:mana` | A ring version with a life line and no mana line. Modifier and stat checks, including Scout's item terms, must agree on one source version. |
| `class:boots level<=30 str<=45` | Boots with matching source level and strength requirements. This alone cannot establish equip legality. |
| `mod:"fire damage" \| mod:"cold damage"` | Either modifier phrase. Repeat any required conditions on each side of the alternative. |
| `is:equipped \| is:shortlist` | Catalog identities found across available weapon sets or on the shortlist. Choose the corresponding Uniques or Bases catalog. |
| `has:variants` | Multiple source versions. The inspector narrows the version list when a modifier query selects a subset. |

Use `name:`, `base:`, `slot:`, `class:`, `tag:`, `rarity:`, `mod:` or `stat:` to scope a term.
Numeric fields are `level`, `drop`, `str`, `dex` and `int`. Unknown drop levels fail positive numeric
checks. `has:pool` finds linked affix pools and `has:art` checks for catalog artwork. An engraved
category crest denotes a record with unavailable art.

- **Character → Gear locker** captures equipment across available weapon sets. Review all
  changed slots, including empty ones, select the transfers and create a separate variant.
  **Rare Editor** previews supported roll ranges. **Item Vault** holds copies, folders,
  staged loadouts and optional sale drafts. See the [Vault guide](POE2-ITEM-VAULT.md).
- **Skill tree** supports named map pins and folders in Browse nodes. Queue goals, require a
  waypoint or avoid a travel node. Compare paid points and traded nodes before explicitly
  applying the chosen route. **Campaign** tracks manual review of sourced permanent rewards.
  Checking a row records a review. Applying a reward is a separate operation.
- **Crafting** has branching histories, recipe design, sampled outcomes and a seeded Practice
  Bench. Review exact material use and hypothetical item changes. Replaying a sample cannot
  establish an exhaustive probability distribution. Save valuable copies before reloading,
  since live Workshop history is session-only. See the [Workshop guide](POE2-CRAFTING.md).
- **Loot filters** previews the first matching supported rule. **Import .filter** accepts a
  strict subset with Show, exact BaseType, ItemLevel and supported RGB styling. Review the
  reported lines for unsupported blocks. An accepted import opens as a fresh draft. Compare
  two saved or staged designs in Loot rehearsal using the same seeded catalog sample.
  The sample demonstrates styling and overlap, without predicting drop rates.

## Play and Market

In **Play Mode**, pin two desks for a run. Use manual splits and best times, session checklists,
a rotation timeline, XP observations, drop inspection and loot tallies. The optional death log
records suspected causes. Review or correct those observations, then choose which sections to
send to Notes in a debrief. The app does not read game memory or control gameplay.

**Market** starts offline. Select the league explicitly and check observation times and units.
Use saved baskets, portfolios, a mapping log or a manual trade journal. Recorded purchase lots
are consumed first in, first out within the same scope. Missing purchases remain unmatched.
Prices in different currencies stay separate unless a conversion is explicitly supported.
Copying a list prepares text locally. No trade is submitted. See [Market](POE2-MARKET.md).

## Data boundaries and review

Use **Settings → Import build** for the native format or the separate foreign import flow for
PoB2 and guidance data. Review equipment, groups, tree changes and unresolved source records.
Choose a separate variant to retain the current character. The native replace action changes
the active build. See [interchange](POE2-INTERCHANGE.md) for format limits and omissions.

The independent engine remains the only production calculation path. Phase 3.4 has open
evidence gaps and the general Phase 4 optimizer remains closed. See the
[roadmap](../../POE2-PROJECT-ROADMAP.md), [ownership map](FILE-ORGANIZATION.md) and
[desktop QA record](POE2-QA.md) for review scope and known limitations.
