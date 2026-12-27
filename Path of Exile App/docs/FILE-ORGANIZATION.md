# File organization

## Desktop workspace

The [desktop guide](INNOVATION-LAB.md) describes the user flows. Paths in this table are
relative to `renderer/src/features/poe2/`. The shell in `renderer/src/App.tsx` owns routes,
pane sizing and global navigation. See [storage ownership](POE2-STORAGE-AUDIT.md) before
changing an import, export or persistence boundary.

| Area | Owners |
| --- | --- |
| Build Studio, checkpoints, trials and destinations | `studio/`, `intelligence/`, `target/`, `campaign/`, `guide/` |
| Search, notebooks, boards, traces and source reading | `discovery/`, `notes/`, `canvas/`, `interaction-map/`, `glossary-lab/` |
| Recommendations and context | `advisor/`, `theory-lab/`, `skill-index/`, `link-studio/`, `encounter-lab/` |
| Equipment and craft experiments | `gear-board/`, `catalog/`, `item-scout/`, `item-editor/`, `item-vault/`, `paste-inbox/`, `craft-lab/` |
| Tree routes and map pins | `Tree.tsx`, `tree-planner/` |
| Market and mapping journals | `market/` |
| Import review | `BuildTransfer.tsx`, `ForeignTransfer.tsx`, `interop/` |

[PoE2 Market](POE2-MARKET.md) owns the shared toolbar connection in `market/MarketConnection.tsx`, the Item library inspector in `market/UniquePrice.tsx`, the lazy Market screen and the loopback API and SQLite service under `crafting-ui/market/`. See `scripts/*market*.mjs` and `scripts/test-poe2-unique-prices.mjs` for checks. Keep Market databases outside the application tree.

## Player decisions and compatibility

- `renderer/src/features/poe2/decisions/` owns clipboard roll evidence, character goals,
  per-slot comparison, plans and handoffs. The independent evaluator owns metric eligibility.
- `studio/` builds initial plans and shows readiness. Regenerate the small pinned catalog with
  `node scripts/generate-poe2-studio-starters.mjs` after approved catalog changes.
- `patch-review/` contains reviewed deltas, intersection logic and native inspection.
  `node scripts/generate-poe2-version-manifest.mjs` regenerates the shared version manifest.
  Run either generator with `--check` to report drift without writing.
- `target/` owns paired plans, Vault matching and swap sequencing. `guide/` owns the previewed
  sharing format. `archive/` owns private multi-store backup, ID remapping and restore validation.
- `discovery/interaction-checks-model.ts` rechecks protected sources. `craft-lab/spending-model.ts`
  owns bounded trial ledgers. `archive/legacy-filter-sets.ts` validates older private backups.
- `scripts/preflight.mjs` checks a checkout offline. `scripts/verify-integration.mjs` rebuilds
  and exercises the renderer. See [desktop QA](DESKTOP-DECISION-QA.md) for Electron coverage.

## Theorycrafting and mechanic discovery

Paths in this table are relative to the app directory. In the renderer,
`poe2/` means `renderer/src/features/poe2/`.

| Responsibility | Files |
| --- | --- |
| Normalize source identities, map clauses, index facts, replay rules and bound searches | `calculation-engine/poe2/discovery/` and `calculation-engine/test/discovery-*.test.ts` |
| Construct a local question from character, boards, selected source or player text | `poe2/Theorycrafting.tsx`, `poe2/theory-data.ts`, `poe2/discovery/Explorer.tsx` and `explorer-model.ts` |
| Proof graph, ordered steps, alternatives and source inspection | `poe2/discovery/Result.tsx`, `Proof.tsx`, `graph-model.ts` and `SourceSheet.tsx` |
| Saved ideas and local revision replay | `poe2/discovery/concept-store.ts`, `concept-transfer.ts`, `binding-model.ts`, `catalog-history.ts` and `CatalogChanges.tsx` |
| Support compatibility, context, ranking and sequences | `poe2/skills-model.ts`, `poe2/advisor/`, `poe2/link-studio/` |
| Candidate plans, routes, eligibility and undo | `poe2/discovery/plan-model.ts`, `candidate-model.ts`, `passive-route.ts`, `comparison.ts`, `TrialSheet.tsx`, `poe2/theory-lab/` and `poe2/tree-planner/` |
| Generated reports and Edge coverage | `scripts/poe2-discovery-*.mjs`, `scripts/test-poe2-discovery.mjs`, `docs/theorycrafting-*.json` |

See [the player guide](THEORYCRAFTING.md), [catalog contract](THEORYCRAFTING-CATALOG.md)
and [verification record](THEORYCRAFTING-QA.md). Keep the existing palette, bookmarks,
Canvas v1 and research boards independent from the new concept store.

## PoE2 tree skill previews

After updating the pinned tree or local gem artwork, run `node scripts/poe2-tree-skill-previews.mjs` from the app folder. It builds `renderer/public/poe2/tree/skill-previews.json` from the official tree export and local skill icon paths. `TreeNodeDetails.tsx` loads this file on demand.

## PoE2 Workshop ownership

- `crafting-engine/poe2/workshop.ts` dispatches legal previews and commits.
  `engine.ts` validates items and owns ordinary pools. Mechanic modules own
  their rule tables, sources and restrictions. `session.ts` owns reversible
  state and spending. `recipe.ts` shares replay logic with the Worker.
- `renderer/src/features/poe2/Crafting.tsx` assembles the Workshop, `Workshop*.tsx`,
  `CurrencyPicker.tsx`, `CraftingSockets.tsx` and `workshop-model.ts`.
  Copy handoffs use `item-editor/item-bridge.ts`, `manual-item.ts` and `recover.ts`.
- `scripts/poe2-workshop-*.mjs` generate pinned rules and evidence, including
  the [category registry](POE2-WORKSHOP-COVERAGE.json). The
  [review](POE2-WORKSHOP-REVIEW.md) describes the dependency order, negative
  controls, Edge checks and the strict milestone command.

## Other project areas

The independent PoE2 engine owns `conditional-hit.ts`, `delivery.ts`, `action-limits.ts`, `armour-break.ts`, `persistent-components.ts`, `effect-window.ts` and `passive-gem-levels.ts`. Only `scripts/generate-poe2-persistent-stats.mjs` writes `persistent-stats.generated.ts`. Calculations, ActionWindow and EffectWindow render selected components and session assumptions. The [validation guide](../calculation-engine/poe2/validation/README.md) lists the inventory, replay, comparison, drift and benchmark scripts. Keep measured timings separate from deterministic evidence.

The `calculation-engine/poe2/components/` directory owns the source normalizer, dispatcher, validated inputs and rule modules. `scripts/generate-poe2-component-columns.mjs` owns `columns.generated.ts`. The paired component tests use live snapshot fixtures. Under `renderer/src/features/poe2/`, `ComponentDetails.tsx` loads `ComponentScenarios.tsx` only when the panel opens. The latter owns all transient field values.

The [scenario audit](../scripts/report-poe2-phase34-component-scenarios.mjs) writes the machine report and [remaining work](../calculation-engine/poe2/validation/PHASE34-REMAINING.md). Edit the observations in `scripts/poe2-phase34-remaining.mjs`, then regenerate. The separate worklist and inventory have their own generators. Follow the order in the validation guide.

[PoE2 crafting workshop](POE2-CRAFTING.md) covers currency rules, artwork, limitations and verification.

PoE2 screens and models live in renderer/src/features/poe2. Keep renderer/public/poe2 alongside renderer/dist. Source records live in data-sources/poe2. [PoE2 guide](POE2.md) · [QA record](POE2-QA.md)

## Production frontend

- `renderer/src/`: React screens, shared components, presentation styles, and frontend adapters.
- `renderer/dist/`: generated production bundle served by the normal local app. Rebuild it with `pnpm build` from `renderer/` after source changes.
- `renderer/server.mjs`: optional isolated preview server on port 4321.

## Local server, data, and shared domain logic

- `crafting-ui/server.mjs`: normal server entrypoint. It serves the React build at `127.0.0.1:4317`, plus curated PoE2 data, artwork and the Market API.
- `crafting-ui/features/`: shared settings and theme models.
- `crafting-ui/styles/tokens.css` is imported by the React build.
- `renderer/public/poe2/` and `data-sources/poe2/`: generated offline data and artwork. Preserve source records, hashes and licenses.
- `crafting-ui/test/`: tests for retained domain models and local-server boundaries.

## Engines, sources, and tooling

- `crafting-engine/` and `calculation-engine/`: independent crafting and calculation logic; keep formulas separate from UI presentation.
- `scripts/`: data generation and current React-specific browser checks. Retired vanilla UI browser scripts have been removed.
- `resources/`, `references/`, and `vendor/`: source snapshots, upstream archives, licenses, and preserved vendor code.
- `docs/` and `prototypes/`: current handoffs, limits, design history, and review-only concepts.

Keep saved-data keys and JSON formats stable. Keep ordinary app traffic local and use `127.0.0.1:4317` so existing browser storage remains available.
