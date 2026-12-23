# Application UI standardization

PoE2 uses a persistent selector above retained routes and a keyboard search dialog. The [Build Intelligence guide](BUILD-INTELLIGENCE.md) describes comparison tables and scenario charts, including missing-value handling.

Use the shared PoE2 Artwork component for gem and catalog thumbnails. Preserve the complete image with contain sizing. Keep missing records aligned with their neighbors using initials, with the unavailable status in the accessible label and tooltip.

Show player-facing names, effects and actions first. Keep record IDs, revision strings and technical metadata in expandable details. Retain visible eligibility warnings and explicit limits on conditional effects.

Keep the pressed game selector visible in both sidebar states. Check keyboard focus, reduced motion and 390, 768 and 1440 px layouts. [PoE2 guide](POE2.md) · [QA record](POE2-QA.md)

## Carbon and Ink

Settings → Appearance changes the interface across both games. Carbon uses charcoal, mint accents and separate flat panels. Ink uses navy, blue accents, crisp adjoining panes and technical number labels. Preserve game artwork, rarity treatments and the full Rare, Unique, gem and equipment card layouts. In the Workshop, **Full item card** opens the game view alongside the compact modifier workflow.

The shared controller in `crafting-ui/features/settings/` validates `poe-companion.interface.v1` (carbon or ink, default carbon). It applies document tokens before React renders. `poe-companion.theme.v1` still holds fonts and custom colors. With no explicit override preference, prior valid colors remain active. `poe-companion.palette-overrides.v1` (enabled or disabled) lets you suspend and restore them while switching either base. Clearing colors is a separate explicit action. Font, density, text size, motion and game saves remain independent. The old Aurora background preference stays untouched and unused. Storage denial keeps changes in memory for this session and raises a warning.

Maintain shared roles in `crafting-ui/styles/tokens.css`, shell geometry in `renderer/src/styles/workspace.css` and feature grids with their routes. Use opaque panels, dialogs and top-layer menus. Inherit root tokens through portals. Legacy Aurora artwork, generator and glass components have no runtime role. No regeneration is needed for interface changes.

At 1440 × 900 allow a 184px navigation rail, compact utility row, 30–32px standard controls and independent scrolling in long lists. Tighten the rail and insets at 1280px. Wrap tools and use pane selection when the content cannot fit. Test focus, final-row visibility and preserved selection at short heights, 768px, 390px and enlarged text. Keep the tree canvas flexible and tables scrollable within their section.

## Shared design and behavior

Reuse the shared controls and Lucide icons. SpringSelect retains its native select events, keyboard navigation, search and selection feedback. SpringDisclosure and Plan Switch retain their existing motion. Dialogs retain opener-based entry motion, focus restoration, and nested Escape handling. Check both OS and in-app reduced motion. Give shared shell, token and control changes a single owner, keep route composition in feature code, and review Character fidelity before broad adoption.

| Surface | Behavior to preserve |
| --- | --- |
| Character | Identity and progression, portraits, combat assumptions, gear drafts, resistance sources, and compare/equip |
| Crafting | Seeded replay, RNG restoration on undo, session history, spending, worker odds, and compare/equip |
| Skill tree | Pan, zoom and fit, search and highlighting, allocation and refunds, masteries, class-specific saves, and export |
| Skills | Group editing, filters, support compatibility, inspectors, and the Character calculation handoff |
| Item library | Cascading filters, variants, inspector focus, item metadata, and compare/equip |
| Compendium | Collections, search, variants, effect details, definitions, and source links |
| Market (PoE2) | Currency and item search, quote units, source attribution, historical gaps, freshness, chart keyboard access and offline defaults |
| Settings and shell | Immediate appearance changes, scoped resets, navigation and aliases, dialog focus, and local saves |

Keep the mounted route lifecycle, `workspace:change` panel IDs, `build:change`, and the Skills calculation and item comparison handoffs. Keep the normal app at `127.0.0.1:4317` with existing save keys and formats.

## Verification

Capture Character before changing shared styles. Compare the same fixture and states before and after, using the same browser version, viewport and preferences. Then compare equivalent components on each migrated route with Character using screenshots and computed styles. Include desktop and narrow views, both interfaces, the responsive boundaries, a scrolled view, populated equipment, dialogs, and open dropdowns. Verify keyboard and focus behavior, text contrast, reduced motion, opaque menu and panel backgrounds, absence of page-width overflow, and local-only requests. Use isolated ports and storage and keep captures away from historical QA artifacts.

Run `node scripts/test-react-design-qa.mjs` after rebuilding. Run the renderer typecheck and build, rebuild the tracked `renderer/dist/`, and run the applicable app regression, colocated renderer, and React browser checks. Use the existing visual sweep, foundation, theme, storage and feature QA scripts as applicable. Record new outcomes separately from historical runs, dated PoB comparisons and the missing preservation baseline in [React QA](REACT-QA.md).
