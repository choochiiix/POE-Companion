# Application UI standardization

PoE2 uses persistent routes and keyboard search. The [Build Intelligence guide](BUILD-INTELLIGENCE.md)
covers comparison tables and scenario charts, including missing-value handling.

Use the shared PoE2 Artwork component for gem and catalog thumbnails. Preserve complete images
with contain sizing. The Item library uses category crests from `CatalogEmblem.tsx` where art
is absent. Other artwork controls can show initials. Keep missing records aligned and expose
unavailable status in the accessible label and tooltip.

The [desktop workspace](INNOVATION-LAB.md) can display two tools side by side. Verify focus
and contrast inside each pane, including keyboard-only inspection and visible status labels
for conditional, unresolved and unavailable values.

Show player-facing names, effects and actions first. Keep record IDs, revision strings and
technical metadata in expandable details. Retain visible eligibility warnings and explicit limits
on conditional effects.

Check keyboard focus, reduced motion and 390, 768 and 1440 px layouts. See the
[PoE2 guide](POE2.md) and [QA record](POE2-QA.md).

## Interface themes

Settings → Appearance changes the interface. Carbon uses charcoal, mint accents and separate
flat panels. Ink uses near-black adjoining panes, violet actions and tabular figures.
Preserve PoE2 artwork, rarity treatments and complete Rare, Unique, gem and equipment card
layouts. In the Workshop, **Full item card** opens the game view alongside the compact modifier
workflow.

The shared controller in `crafting-ui/features/settings/` validates
`poe-companion.interface.v1` (`carbon`, `ink`, `emberforge` or `orchid-nocturne`, default
`carbon`). It applies document tokens before React renders. `poe-companion.theme.v1` holds
fonts and custom colors. Existing colors stay active unless the user disables them.
`poe-companion.palette-overrides.v1` (enabled or
disabled) lets users suspend and restore them when switching themes. Clearing colors is a
separate explicit action. Font, density and text size remain independent. Storage denial keeps
changes in memory for this session and raises a warning.

Maintain shared roles in `crafting-ui/styles/tokens.css`, shell geometry in
`renderer/src/styles/workspace.css` and `renderer/src/styles/workbench.css`, and feature grids
with their routes. Use opaque panels, dialogs and top-layer menus. Inherit root tokens through
portals.

The default interface face is IBM Plex Sans Variable. Keep the Latin subset and license
in the offline build. Use the entity typeface for titles and item names. Use the interface
face for controls, prose and numbers, with tabular figures for comparisons. Respect an
explicit font choice in Settings. Element colors complement labels, signs and shortfall text.

At 1440 × 900 allow a 190px navigation rail, compact utility row, 30–32px standard controls and
independent scrolling in long lists. Tighten the rail and insets at 1366px. Wrap tools and use pane
selection when the content cannot fit. Test focus, final-row visibility and preserved selection at
short heights, 768px, 390px and enlarged text. Keep the tree canvas flexible and tables scrollable
within their section.

Keep Search and the active build in the utility bar. The page heading identifies the current
tool. At 760px and below, keep **All sections** and the scrolling row of named sections
reachable. Keep the active section and keyboard focus visible. Offset sticky toolbars by
`--rail-height` on phones. Keep storage and data warnings visible at every width.

Use the `workspace` container for feature layout. A desktop split can give a tool less room
than a phone. Check a 30% pane as well as the full window. Keep the primary action visible
and move optional evidence behind clearly named controls. Show unsupported states, stale
sources and unsaved edits next to the decisions they affect.

Show each calculation value alongside its status. Put reasons and contributions in a native
disclosure that includes the metric name in its accessible label. Enter and Space must toggle
the disclosure without changing the build. Keep conditional, preview and unavailable states
visible while collapsed.

Group recommended and other compatible support gems under separate headings in Skills.
In Theorycrafting, include the support name in the accessible name of each **Add** action.
Keep restrictions visible even when a description is collapsed.

## Equipment and inspection

Treat the selected object, its effect and the next action as the visual hierarchy. Use the
entity typeface and warm metal accents for game objects, the interface font for controls
and aligned numerals for comparisons. Keep rarity, elemental color, focus and the interface
accent distinct. Pair every color signal with text, geometry or an icon.

The identity control belongs above Equipment. Keep class art in the build switcher and
the passive tree. Outfit uses a stable inventory, a replaceable item or source inspector,
and character totals. Cards uses the same active slots and set. Preserve artwork aspect
ratios and slot positions through selection, loading, long names and missing art. In a
narrow pane, stack these regions in reading order. Keep the inspector actions reachable
after scrolling and restore focus when closing a picker, trace or nested comparison.

Use the shared Character evaluation for both totals and Calculations. The equipment
subtotal comes from accepted, direct, active item contributions in `gear-board/sources.ts`.
Never infer a roll from text. A missing breakdown, unresolved source or unsupported effect
needs a visible explanation. Keep the effective, uncapped and maximum values separate.

In the desktop swap view, reserve the left column for the incoming item's card. Keep its
individual lines and any estimated tiers distinct. The right column identifies the item
being replaced and the effects of that single change. Use **Compare all slots** for
alternative outcomes. **Item modifiers** remains available when totals cannot be verified.
Separate estimated replacement minimums from the on-demand check of legal rolls.
Keep the complete per-slot results available. Place protected interaction warnings alongside
the decision. In skill trials, name the affected skill, support and condition. In Workshop,
explain cost and uncertainty before Apply and retain the complete sampling evidence.

## Shared design and behavior

For a short list of actions, use `ActionMenu` from `renderer/src/components/ui/action-menu.tsx`.
Give each action a distinct name. A menu that opens a dialog passes its trigger to the
action so focus can return there on close. Keep editable forms and filter groups in
disclosures with their current selection visible.

Reuse shared controls and Lucide icons. SpringSelect retains native select events, keyboard
navigation, search and selection feedback. Dialogs retain focus restoration and nested Escape
handling. Check OS and in-app reduced motion. Give shared shell, token and control changes a single
owner, keep route composition in feature code, and review Character fidelity before broad adoption.

Keep Settings section links visible while the content scrolls. Move focus to the chosen
heading, mark the current section with `aria-current="location"` and restore focus on close.
The active build menu retains full names and level and class information without art.

| Surface | Behavior to preserve |
| --- | --- |
| Character | Profile, active sets and slots, Outfit and Cards, read-only source traces, gear drafts and comparisons |
| Crafting Workshop | Seeded replay, RNG restoration on undo, session history, spending, worker odds and copy handoffs |
| Skill tree | Pan, zoom and fit, search and highlighting, allocation and refunds, masteries, saves and export |
| Skills | Group editing, filters, support compatibility, inspectors and Character calculation handoff |
| Item library | Cascading filters, variants, inspector focus, item metadata and compare/equip |
| Compendium | Collections, search, variants, effect details, definitions and source links |
| Market | Currency and item search, quote units, source attribution, historical gaps, freshness, chart keyboard access and offline defaults |
| Settings and shell | Immediate appearance changes, scoped resets, navigation and aliases, dialog focus and local saves |

Keep the mounted route lifecycle, `workspace:change` panel IDs, `poe-companion:build-change`, and Skills
calculation and item comparison handoffs. Keep the normal app at `127.0.0.1:4317` with existing
PoE2 save keys and formats.

## Verification

Capture Character before changing shared styles. Compare the same fixture and states before and
after, using the same browser version, viewport and preferences. Then compare equivalent
components on each route with Character using screenshots and computed styles. Include desktop and
narrow views, both interfaces, responsive boundaries, scrolled views, populated equipment,
dialogs and open dropdowns. Verify keyboard and focus behavior, text contrast, reduced motion,
opaque menu and panel backgrounds, absence of page-width overflow and local-only requests. Use
isolated ports and storage and keep captures away from historical QA artifacts.

Run `node scripts/test-react-design-qa.mjs` after rebuilding. Run renderer typecheck and build,
rebuild the tracked `renderer/dist/`, and run applicable app regression, colocated renderer and
React browser checks. Record new outcomes separately from historical results and the missing
preservation baseline in [React QA](REACT-QA.md).
