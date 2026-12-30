# React renderer

PoE2 screens and models live in `renderer/src/features/poe2`. Keep `renderer/public/poe2`
alongside `renderer/dist`. Source records live in `data-sources/poe2`. See the
[PoE2 guide](../docs/POE2.md) and [QA record](../docs/POE2-QA.md).

The [desktop guide](../docs/INNOVATION-LAB.md) covers Build Studio, keyboard and split
workflows, the Notes editor and portable guides. See the [feature ownership map](../docs/FILE-ORGANIZATION.md)
for component locations. The shell preserves mounted views during route changes. Scope global
handlers to the active pane and avoid reusing element IDs across simultaneously visible tools.

The React 19 / TypeScript app is the normal frontend. The regular launcher serves built files
from `renderer/dist` at `http://127.0.0.1:4317/`, keeping the established browser origin and
saved data. The local server provides offline data, artwork and the Market API.

## Theorycrafting

The Discover tab loads on the existing Theorycrafting route. The original skill,
unique and mechanic tabs, command palette and Canvas retain their entry points.
See [ownership](../docs/FILE-ORGANIZATION.md#theorycrafting-and-mechanic-discovery)
and [the walkthrough](../docs/THEORYCRAFTING.md). Keep source hydration in the
local adapters and causal rules in `calculation-engine/poe2/discovery/`.

After rebuilding, run `node scripts/test-poe2-discovery.mjs` from the app directory
for Carbon and Ink at 1440, 1366, 768 and 390 CSS pixels. `--smoke` runs two
layouts. The graph and ordered list share one proof. Test keyboard focus, reduced
motion, resize, labels and both comparison views together. See the
[dated checks](../docs/THEORYCRAFTING-QA.md).

## Build

From this directory, run:

```powershell
pnpm install --frozen-lockfile
pnpm build
```

Then restart the normal app (`npm start` from the project root or `Start Crafting.cmd`) to serve
the updated bundle.

## Development preview

`Start React Preview.cmd` starts `server.mjs` at `http://127.0.0.1:4321/`. That separate port has
separate browser storage. For Vite hot reload, start the combined preview server on 4321, then run
`pnpm dev` on 4320; Vite serves public PoE2 assets directly and proxies Market requests to the preview server.
`pnpm typecheck` checks the renderer.

The renderer uses bundled shadcn-style components and Radix primitives. Shared domain models and
selected styles are imported from `crafting-ui/`; pure crafting and calculation engines remain in
their own packages. The pinned shadcn license is retained in this directory.

## Carbon and Ink

Settings → Appearance changes the interface. Carbon uses charcoal, mint accents and separate flat
panels. Ink uses navy, blue accents, crisp adjoining panes and technical number labels. Preserve
game artwork, rarity treatments and the full Rare, Unique, gem and equipment card layouts. In the
Workshop, **Full item card** opens the game view alongside the compact modifier workflow.

The shared controller in `crafting-ui/features/settings/` validates
`poe-companion.interface.v1` (carbon or ink, default carbon). It applies document tokens before
React renders. `poe-companion.theme.v1` still holds fonts and custom colors. With no explicit
override preference, prior valid colors remain active. `poe-companion.palette-overrides.v1`
(enabled or disabled) lets you suspend and restore them while switching either base. Clearing
colors is a separate explicit action. Font, density and text size remain independent. Storage
denial keeps changes in memory for this session and raises a warning.

Maintain shared roles in `crafting-ui/styles/tokens.css`, shell geometry in
`renderer/src/styles/workspace.css` and `renderer/src/styles/workbench.css`, and feature grids
with their routes. Use opaque panels, dialogs and top-layer menus. Inherit root tokens through
portals.

At 1440 × 900 allow a 190px navigation rail, compact utility row, 30–32px standard controls and
independent scrolling in long lists. Tighten the rail and insets at 1366px. Wrap tools and use pane
selection when content cannot fit. Test focus, final-row visibility and preserved selection at
short heights, 768px, 390px and enlarged text. Keep the tree canvas flexible and tables scrollable
within their section.

Run the [browser design checks](../docs/REACT-QA.md) from the app directory after rebuilding.
For a quick check of navigation, saved split layouts, phone search and filter draft recovery,
run `node scripts/test-poe2-ui-flows.mjs` there. The script uses temporary browser storage and
an isolated loopback port. It expects Edge and a resolvable Playwright module. Set
`PLAYWRIGHT_MODULE` to the installed module path when needed.

Run `node scripts/test-poe2-equipment-picker.mjs` from the app directory to exercise off-hand
selection, custom item rolls, unique variants and transfers from Crafting and the Item Vault.
The check uses isolated Edge storage and includes the narrow-screen editor.

## UI icon standard

Use `lucide-react` for UI icons and import them through `src/components/ui/icons.ts`. Keep icon
sizing and stroke weight consistent with nearby controls. Do not add hand-drawn SVGs or text glyphs
for generic UI actions. Preserve Path of Exile-specific artwork and game-semantic node symbols,
since they represent source data rather than interface decoration.
