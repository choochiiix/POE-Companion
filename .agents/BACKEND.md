# Backend

Own pure game mechanics, local services, persisted data, generators and runtime validation.
Trace the relevant input through one rule or handler before expanding to adjacent features.

| Task | First code to inspect | Focused coverage |
| --- | --- | --- |
| Calculation inputs, execution and eligibility | `calculation-engine/poe2/model.ts`, `engine.ts`, `eligibility.ts` | `calculation-engine/test/poe2-calculation.test.ts` |
| Component formulas or Discover rules | `calculation-engine/poe2/components/` or `calculation-engine/poe2/discovery/` | Matching `poe2-component-` or `discovery-` tests in `calculation-engine/test/` |
| Workshop legality, pools, spending or replay | `crafting-engine/poe2/workshop.ts`, `engine.ts`, `session.ts`, `recipe.ts` | Matching `poe2-workshop-` tests in `crafting-engine/test/` |
| Loopback routes and offline assets | `crafting-ui/server.mjs` | `crafting-ui/test/poe2-server.test.mjs` |
| Market API, SQLite, sync | `crafting-ui/market/api.mjs`, `store.mjs`, `sync.mjs` | Colocated `api.test.mjs`, `store.test.mjs`, `sync.test.mjs` |
| Retained settings and themes | `crafting-ui/features/settings/` | `crafting-ui/test/settings.test.mjs`, `theme.test.mjs` |
| Electron shell and startup | `desktop/main.cjs` | `scripts/test-poe2-desktop-decisions.mjs` for packaged UI |
| Generated snapshots and rule tables | Search `scripts/` for the output filename, then locate its pinned input in `data-sources/poe2/` | Generator's check mode when supported |

Adjacent filenames in each cell share the first file's directory. To locate a data writer,
search by filename, for example `rg -n -F 'skill-previews.json' scripts`.

- Keep Node-loaded TypeScript erasable with explicit relative `.ts` imports. Use the
  [calculation contract](SHARED-CONTRACTS.md#calculations) when changing metrics or applicability.
- Keep crafting deterministic. Previews and rejected actions preserve RNG. Undo restores
  the item, spending and RNG state. Check a replay after undo when changing session logic.
- Check [runtime and data boundaries](SHARED-CONTRACTS.md#runtime-and-data) for API or source
  changes. Test invalid inputs and offline behavior with fixtures. Confirm renderer consumers
  see the agreed values or errors.
- Run `npm run typecheck` for engine changes and choose the relevant
  [regressions](CHECKS.md#verification-by-change). Preserve evidence when running report writers.
