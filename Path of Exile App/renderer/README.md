# React renderer

PoE2 screens and models live in renderer/src/features/poe2. Keep renderer/public/poe2 alongside renderer/dist. Source records live in data-sources/poe2. [PoE2 guide](../docs/POE2.md) · [QA record](../docs/POE2-QA.md)

The React 19 / TypeScript app is the normal frontend. The regular launcher serves the built files from `renderer/dist` at `http://127.0.0.1:4317/`, keeping the established browser origin and saved data. The local server continues to provide offline data, artwork, and engine-source endpoints.

## Build

From this directory, run:

```powershell
pnpm install --frozen-lockfile
pnpm build
```

Then restart the normal app (`npm start` from the project root or `Start Crafting.cmd`) to serve the updated bundle.

## Development preview

`Start React Preview.cmd` starts `server.mjs` at `http://127.0.0.1:4321/`. That separate port has separate browser storage. For Vite hot reload, start the combined preview server on 4321, then run `pnpm dev` on 4320; Vite proxies local data and artwork requests to the preview server. `pnpm typecheck` checks the renderer.

The renderer uses bundled shadcn-style components and Radix primitives. Shared domain models and selected styles are imported from `crafting-ui/`; pure crafting/calculation engines remain in their own packages. The pinned shadcn license is retained in this directory.

## Carbon and Ink

Settings → Appearance changes the interface across both games. Carbon uses charcoal, mint accents and separate flat panels. Ink uses navy, blue accents, crisp adjoining panes and technical number labels. Preserve game artwork, rarity treatments and the full Rare, Unique, gem and equipment card layouts. In the Workshop, **Full item card** opens the game view alongside the compact modifier workflow.

The shared controller in `crafting-ui/features/settings/` validates `poe-companion.interface.v1` (carbon or ink, default carbon). It applies document tokens before React renders. `poe-companion.theme.v1` still holds fonts and custom colors. With no explicit override preference, prior valid colors remain active. `poe-companion.palette-overrides.v1` (enabled or disabled) lets you suspend and restore them while switching either base. Clearing colors is a separate explicit action. Font, density, text size, motion and game saves remain independent. The old Aurora background preference stays untouched and unused. Storage denial keeps changes in memory for this session and raises a warning.

Maintain shared roles in `crafting-ui/styles/tokens.css`, shell geometry in `renderer/src/styles/workspace.css` and feature grids with their routes. Use opaque panels, dialogs and top-layer menus. Inherit root tokens through portals. Legacy Aurora artwork, generator and glass components have no runtime role. No regeneration is needed for interface changes.

At 1440 × 900 allow a 184px navigation rail, compact utility row, 30–32px standard controls and independent scrolling in long lists. Tighten the rail and insets at 1280px. Wrap tools and use pane selection when the content cannot fit. Test focus, final-row visibility and preserved selection at short heights, 768px, 390px and enlarged text. Keep the tree canvas flexible and tables scrollable within their section.

Run the [browser design checks](../docs/REACT-QA.md) from the app directory after rebuilding.

## UI icon standard

Use `lucide-react` for UI icons and import them through `src/components/ui/icons.ts`. Keep icon sizing and stroke weight consistent with nearby controls. Do not add hand-drawn SVGs or text glyphs for generic UI actions. Preserve Path of Exile-specific artwork and game-semantic node symbols, since they represent source data rather than interface decoration.

## Skill tree rendering

The Skill tree draws from the full local 3.29 snapshot and the sprite rectangles in sprites.json. The canvas uses the bundled background, cluster art, frames, node icons and connectors. The **Highlight nodes** filter uses static outlines, and the inspector distinguishes hover previews from pinned nodes. Allocation and saved-tree behavior still use TreePage.tsx and the existing adapters. Character shares the same cached snapshot, while the artwork loads when the Skill tree opens.
