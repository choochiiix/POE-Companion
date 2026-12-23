# POE Companion

Open **PoE2 → Market** for exchange and stash estimates, trade history and the stack converter. Market starts offline. The [Market guide](docs/POE2-MARKET.md) covers setup, all 24 categories, database retention, source limitations and verification. Distributed clients require a [shared relay](docs/MARKET-RELAY.md).

The [Phase 3.4 review](calculation-engine/poe2/validation/PHASE34-FINAL-REVIEW.md) records the current PoE2 calculation scope. Use the [validation guide](calculation-engine/poe2/validation/README.md) to reproduce the source audit, generated builds, benchmark and strict checks. Phase 4 remains closed.

In PoE2 Skills, select a gem and choose **Explore component formulas**. The same calculations appear for selected gems under Character → Calculations. Enter the requested values to inspect one effect without changing the build. The [coverage notes](calculation-engine/poe2/validation/PHASE34-CONTINUATION.md) explain what the scenarios establish and list the [44 open groups](calculation-engine/poe2/validation/PHASE34-REMAINING.md).

[PoE2 Rare Editor and Item Vault](docs/POE2-ITEM-VAULT.md) covers manual designs, reusable equipment and build previews.

[PoE2 crafting workshop](docs/POE2-CRAFTING.md) covers currency rules, artwork, limitations and verification.

Choose **PoE1** or **PoE2** under the app name. PoE1 is the default. PoE2 has separate saves and Settings import and export. [Preview passive paths, duplicate skill groups and filter gear modifiers](docs/POE2.md#planning-and-comparing-setups). [PoE2 guide](docs/POE2.md) · [QA record](docs/POE2-QA.md)

Local-first Path of Exile 1 and 2 workspace for Character builds, Crafting, Skill tree, Skills, Item library and Compendium. React 19 and TypeScript provide the interface; a loopback Node server serves the built renderer, offline data, artwork and engine modules. Electron wraps the same server and renderer on Windows.

## Run

Choose Carbon or Ink in Settings → Appearance. You can temporarily disable saved colors while keeping the palette and font. See the [interface guide](docs/UI-STANDARDIZATION.md).

Use Node.js 22.18 or newer. From this directory, run `npm start` or open `Start Crafting.cmd`, then visit **http://127.0.0.1:4317/**. The tracked `renderer/dist/` is the production UI. Keep this origin for existing browser saves; localhost and other ports have separate storage. Crafting history is session-only and clears on refresh.

### PoE2 calculations

The [project roadmap](../POE2-PROJECT-ROADMAP.md) tracks all phases and the current completion decision. Phase 3.3 is in progress. The active DPS and support coverage targets have been met (50 and 101); the remaining gate concerns ordinary source-family interpretation and Spirit reservation evidence. See the [current validation review](calculation-engine/poe2/validation/PHASE33-FINAL-REVIEW.md) and [Phase 4 readiness contract](calculation-engine/poe2/validation/PHASE4-READINESS.md).

Production PoE2 calculations use the independent TypeScript engine in `calculation-engine/poe2/`. Character, comparisons, Combat, Build Lab, item previews, and Build Doctor share this calculation path. The engine reports unsupported effects and leaves values unavailable when required inputs are missing; it does not claim full game parity. Normal startup, previews, and Electron do not require or launch Path of Building, Python, Lua, or network access.

PoB2 XML and compressed codes are supported as local build input formats. Imported calculated totals remain inert metadata. The pinned PoB2 v0.26.0 fixture corpus is an external development reference only; compare captured values with `npm run poe2:compare-reference`. An optional, explicit capture command is documented in [calculation validation](calculation-engine/poe2/validation/README.md); it requires a separately staged, hash-verified reference environment and is not part of app setup, build, or normal use.

## Develop and verify

Install dependencies with `pnpm install --frozen-lockfile` in this directory and separately in `renderer/`; each has its own lockfile.

| Directory | Command | Purpose |
| --- | --- | --- |
| App | `npm run typecheck` | Crafting engine, crafting data and calculation engine TypeScript |
| App | `npm test` | Full Node regression suite |
| App | `npm run test:calculations` | Calculation engine tests |
| App | `npm run calculations:release` | Captured PoB Community 2.68.1 comparison |
| App | `npm run poe2:compare-reference` | Offline TypeScript comparison against captured PoB2 values |
| App | `npm run poe2:check-independence` | Production-path and removed-endpoint regression checks |
| App | `node renderer/server.mjs` | Built preview plus data/artwork on port 4321 |
| `renderer/` | `pnpm dev` | Vite on port 4320; start the 4321 server first for proxies |
| `renderer/` | `pnpm typecheck` / `pnpm build` | Check types / check types and rebuild tracked `dist/` |
| App | `node scripts/test-react-design-qa.mjs` | Capture Carbon and Ink across both games using isolated browser fixtures |
| App | `pnpm desktop:dev` | Launch Electron |

React browser checks live in `scripts/test-react-*.mjs`; use isolated storage and ports. See the [renderer guide](renderer/README.md) for preview details. Installer builds (`pnpm desktop:dist`), commits, pushes, tags and publishing require explicit authorization. Source package version is 0.3.0; the checked-in installer remains 0.2.0.

## Current evidence and limits

The November 21 calculation upgrade records 145 passing Node tests, including 57 calculation tests, and 190 matching selected values across seven PoB Community 2.68.1 fixtures. These are recorded results, not a fresh run. Calculation coverage remains partial and the app retains older pinned item, gem and tree snapshots. See the [comparison coverage](calculation-engine/reference/v2.68.1/README.md).

The original React migration preservation baseline is missing; that historical SHA-256 comparison remains unverified. See [QA evidence](docs/REACT-QA.md) for dated results and release boundaries.

## Guides and ownership

Start with [START-HERE](START-HERE.md), the [current handoff](docs/HANDOFF.md), [Theorycrafting guide](docs/THEORYCRAFTING.md), [file organization](docs/FILE-ORGANIZATION.md), [UI standard](docs/UI-STANDARDIZATION.md), and [next-task guide](docs/NEXT-TASK.md). Pure mechanics belong in `crafting-engine/` and `calculation-engine/`; retained shared data adapters live in `crafting-ui/`. Preserve saved keys/formats, offline behavior, source hashes, artwork, archives and licenses. Historical design and migration records describe earlier implementations where explicitly labeled.
