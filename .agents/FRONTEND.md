# Frontend

Own React screens, interaction, renderer adapters, accessibility and visual QA. Start in
`renderer/src/`. Match a single screen or shared control before searching the whole renderer.

## Shell and shared UI

| Task | Start here, relative to `renderer/src/` |
| --- | --- |
| Startup, hash routes, split panes, Settings | `main.tsx`, `App.tsx`, `features/settings/SettingsPage.tsx` |
| Controls, menus, Lucide icons | `components/ui/`, especially `spring-select.tsx` and `icons.ts` |
| Layout, themes, tokens | `styles/`, `adapters/appearance.ts`, app-level `crafting-ui/styles/tokens.css` |
| Retryable same-origin reads or local storage | `adapters/api.ts`, `adapters/storage.ts` |

## Feature lookup

Paths in this table start in `renderer/src/features/poe2/`. Prefer the matching colocated
`*.test.ts` file. Follow the related model or adapter only as needed.

| Task | Start here |
| --- | --- |
| Build Studio, checkpoints, plans | `studio/Studio.tsx`, `studio/history.ts`, `target/`, `guide/` |
| Equipment, comparisons, item paste | `Character.tsx`, `character-model.ts`, `decisions/compare.ts`, `paste-inbox/` |
| Character totals or Combat | `Calculations.tsx`, `Combat.tsx`, `evaluation.ts`, `calculations-adapter.ts` |
| Tree and skills | `Tree.tsx`, `tree-model.ts`, `tree-planner/`, `Skills.tsx`, `skills-model.ts` |
| Workshop and craft trials | `Crafting.tsx`, `workshop-model.ts`, `Workshop.worker.ts`, `craft-lab/` |
| Catalog, item editor and Vault | `Items.tsx`, `catalog/`, `item-editor/`, `item-vault/` |
| Theorycrafting and Discover | `Theorycrafting.tsx`, `discovery/Explorer.tsx`, `theory-lab/` |
| Notes, boards and interaction traces | `notes/`, `canvas/`, `interaction-map/` |
| Market connection, prices and charts | `market/MarketConnection.tsx`, `market/UniquePrice.tsx`, `market/Market.tsx` |
| Saves, import and export | `platform.ts`, `BuildTransfer.tsx`, `ForeignTransfer.tsx`, `interop/`, `archive/` |

## Change and verify

For example, start a slot comparison fix in `decisions/compare.ts` and `decisions/compare.test.ts`.
Check `decisions/CompareSlots.tsx` for display issues or follow `evaluation.ts` for a wrong total.

- Use PascalCase components and camelCase functions. `@/` resolves to `renderer/src/` and
  `@legacy/` to `crafting-ui/`. Normalize data in shared adapters. Keep formulas in the engines.
- Follow the [UI standard](../Path%20of%20Exile%20App/docs/UI-STANDARDIZATION.md) for the
  affected control. Reuse `SpringSelect`, tokens and Lucide exports from `renderer/src/components/ui/icons.ts`.
  Keep game art, rarity cues and tree symbols. Limit motion and scope shortcuts to the active pane.
- Check the [save contract](SHARED-CONTRACTS.md#saves-and-transfers) for build changes.
  Run affected tests, then [rebuild and check the renderer](CHECKS.md#renderer) when inputs change.
