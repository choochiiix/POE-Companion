# AGENTS.md

## Project

POE Companion is a local-first Path of Exile 2 workspace for character builds, crafting,
passive trees, skills, item reference and market tools. The renderer uses React 19, TypeScript,
Vite, Tailwind and Radix. A loopback Node HTTP server serves the built UI and offline data.
The Windows Electron app wraps the same server and renderer. The [project roadmap](POE2-PROJECT-ROADMAP.md)
tracks calculation phases and readiness.

This guide applies repository-wide. Honor more specific `AGENTS.md` files in their subtrees.
Run app commands in `Path of Exile App/` unless a different directory is shown. Use the
[app README](Path%20of%20Exile%20App/README.md) for setup, the
[start guide](Path%20of%20Exile%20App/START-HERE.md) for player workflows, the
[handoff](Path%20of%20Exile%20App/docs/HANDOFF.md) for recent decisions and the
[file map](Path%20of%20Exile%20App/docs/FILE-ORGANIZATION.md) for ownership.
Check current source and scripts before treating plans or dated QA results as current behavior.

## Repository map

Paths below are relative to the app directory.

| Path | Ownership |
| --- | --- |
| `renderer/src/main.tsx`, `renderer/src/App.tsx` | React entry, trade overlay, hash routes, split panes and Settings |
| `renderer/src/features/poe2/` | Build Studio, Character, Workshop, Discover, Market, Notes, Canvas and other player tools |
| `renderer/src/components/ui/`, `renderer/src/styles/`, `renderer/src/adapters/` | Shared controls, styling, appearance and data access |
| `crafting-ui/server.mjs`, `crafting-ui/features/`, `crafting-ui/market/` | Loopback server, shared domain adapters and Market API |
| `crafting-engine/`, `calculation-engine/` | Pure TypeScript mechanics and colocated test suites |
| `renderer/public/poe2/`, `data-sources/` | Offline game data and artwork served separately from the bundle, and source inputs |
| `crafting-ui/test/`, `scripts/` | Server, domain and browser QA checks; data generators |
| `desktop/main.cjs`, `renderer/dist/`, `release/` | Electron entry, tracked production bundle and Windows installer artifacts |
| `docs/`, `prototypes/`, `resources/`, `references/`, `vendor/` | Current guidance, historical designs, source material and upstream reference code |

## Development commands

Use Node.js 22.18+ and pnpm. The app and renderer have separate pnpm lockfiles.

| Directory | Command | Use |
| --- | --- | --- |
| App and `renderer/` separately | `pnpm install --frozen-lockfile` | Install each package's dependencies |
| App | `npm start` or `Start Crafting.cmd` on Windows | Serve the tracked renderer at `http://127.0.0.1:4317/` |
| App | `node renderer/server.mjs` or `Start React Preview.cmd` | Serve the built preview and local data at port 4321 |
| `renderer/` | `pnpm dev` | Vite hot reload at port 4320; start the 4321 preview first for proxies |
| `renderer/` | `pnpm typecheck`, `pnpm build` | Check renderer types; build also checks types and writes `dist/` |
| App | `npm run typecheck`, `npm test`, `npm run test:calculations` | Check both engines' types, run app and renderer regressions, or isolate calculation tests |
| App | `npm run preflight` | Run broad offline checks against the existing bundle, including desktop tests |
| App | `npm run verify:integration` | Rebuild tracked `renderer/dist/` and run regressions and browser workflows |
| App | `npm run poe2:compare-reference` | Compare the independent engine with captured PoB2 reference values |
| App | `npm run poe2:check-independence` | Check production paths, built renderer and removed calculation endpoints |
| App | `pnpm desktop:dev`, `pnpm desktop:dist` | Launch Electron or build the Windows installer with release approval |

The app and renderer define no lint or format scripts. Match surrounding
formatting and scope formatter runs to edited files. The app's `.prettierrc.json` sets single
quotes, a 100-column print width and trailing commas.

## Coding and architecture

Use PascalCase for React components, camelCase for functions and variables, and the owning
directory's naming pattern for files. Keep feature UI under `renderer/src/features/`. Reuse
shared controls, including `SpringSelect`, and design tokens in `crafting-ui/styles/tokens.css`.
Import Lucide icons via `renderer/src/components/ui/icons.ts` and preserve game artwork and tree
symbols. Keep motion restrained and verify keyboard focus, reduced motion and narrow layouts.

Use strict TypeScript, type-only imports for types and existing local aliases. In renderer
imports, `@/` resolves to `renderer/src/` and `@legacy/` to retained `crafting-ui/` modules. Keep
Node-loaded TypeScript erasable with explicit `.ts` relative imports. Model and normalize source
data in shared adapters. Keep mechanics in the engines, preserving deterministic crafting, RNG
restoration on undo and explicit unsupported-mechanic diagnostics.

Use the renderer's `adapters/api.ts` for retryable same-origin JSON reads. Keep the server
bound to loopback and preserve route allowlists. Keep [Market](Path%20of%20Exile%20App/docs/POE2-MARKET.md)
sync opt-in and cached data available offline. Validate inputs to `/api/market/`.

## Calculation boundary

Production PoE2 calculations must use the Companion's independent TypeScript engine only. PoB
files are build-interchange data, and Path of Building is an external development validation
reference only. Do not add a native provider, runtime, worker, API, sidecar, fallback or automatic
provider selection without an explicit future owner directive changing this architecture. Keep
unsupported metrics unavailable and unresolved effects visible. Distinguish missing values
from zero and single hits from sustained DPS. Never use imported totals as calculated results.

Trace a wrong total from `renderer/src/features/poe2/evaluation.ts` and `calculations-adapter.ts`
to `calculation-engine/poe2/engine.ts` and `eligibility.ts`. Preserve the weapon set, skill part
and encounter context. Treat the [PoB2 import overhaul](POE2-IMPORT-OVERHAUL.md) as a plan.

## Compatibility and generated files

Keep `127.0.0.1:4317` and saved keys/JSON formats stable. `localhost` and preview ports have
separate storage. Crafting history lives in memory and clears on refresh. Use isolated browser
profiles and ports for QA, and preserve the user's active session. Save resets and migrations
require explicit authorization.

For active build changes, start with `renderer/src/features/poe2/platform.ts` and its tests.
Preserve `poe-companion.poe2.build.v1`, the `poe-companion:build-change` event, validation
on load and the in-memory fallback when storage fails. Check the
[storage inventory](Path%20of%20Exile%20App/docs/POE2-STORAGE-AUDIT.md). Keep native builds,
shareable guides and [private workspace backups](Path%20of%20Exile%20App/docs/WORKSPACE-ARCHIVE.md)
distinct. Test old saves, invalid inputs and export/import round trips in an isolated profile.

Edit renderer source and rebuild `renderer/dist/` whenever renderer inputs change. Inspect
rendered contrast after appearance changes. See the [renderer guide](Path%20of%20Exile%20App/renderer/README.md) and
[UI standard](Path%20of%20Exile%20App/docs/UI-STANDARDIZATION.md). Trace data outputs to their
generator in `scripts/` before editing. Preserve pinned sources, hashes, assets, licenses and
provenance.

## Verification

Choose checks for the affected behavior and add focused coverage where it is missing.

| Change | Checks from the app directory |
| --- | --- |
| Documentation | Verify local links, paths, commands and Markdown whitespace |
| One behavior | `node --experimental-strip-types --test <test-file>` for a Node or colocated renderer test |
| Calculations | `npm run test:calculations` and `npm run poe2:check-independence`. Reference comparisons write reports. Preserve baselines and avoid claims of full game parity. |
| Market | `npm run market:test` and `npm run market:qa`. Use fixtures and a temporary `POE_MARKET_DIR`. |
| Discover or Workshop | `npm run poe2:discovery:qa` or `npm run poe2:workshop:check-coverage` respectively |
| Cross-screen build changes | `node scripts/test-poe2-build-flow.mjs` and `npm run poe2:decisions` |

For React changes, build first and run affected browser checks from the app directory, for
example `node scripts/test-poe2-workspace-qa.mjs`. Set `PLAYWRIGHT_MODULE` to a resolvable
Playwright module when required. The React QA scripts launch Edge. Check visual changes at
390, 768 and 1440 px in Carbon and Ink. The [QA record](Path%20of%20Exile%20App/docs/REACT-QA.md) and
[PoE2 QA record](Path%20of%20Exile%20App/docs/POE2-QA.md) preserve dated evidence; report new
results separately and leave reference guards intact.

## Agent workflow

Check `git status --short --branch` and `git rev-parse HEAD` before editing. Inspect relevant
staged, unstaged and untracked files. Preserve existing work and staging. Start with the
affected entry point and nearest test. Skip generated bundles, data archives, dependencies
and vendor trees during discovery unless the task specifically involves them.

Update affected guidance. Review the final diff and untracked files, run `git diff --check`
and report checks run, skips and blockers. Exclude credentials, personal saves, databases
and local QA captures. Commits, pushes, opening or merging PRs, tags, installer builds and
publishing require explicit authorization.

## Subagent delegation

For this repository, use at most **3 subagents total per task**. This overrides the
global limit. Use **GPT-6.1 Terra** (`gpt-6.1-terra`) with **low** reasoning effort
(`reasoningEffort: "low"`) for every subagent.

Handle small or tightly sequential tasks directly. Delegate independent work when it
improves coverage or saves time. Give each helper a clear scope and deliverable. Keep
concurrent edits disjoint, including generated outputs. The primary agent reviews the
combined diff and reruns relevant checks before reporting.
