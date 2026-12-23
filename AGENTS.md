# AGENTS.md

## Project

POE Companion is a local-first Path of Exile 2 workspace for character builds, crafting,
passive trees, skills, item reference and market tools. The renderer uses React 19, TypeScript,
Vite, Tailwind and Radix. A loopback Node HTTP server serves the built UI and offline data.
The Windows Electron app wraps the same server and renderer. The [project roadmap](POE2-PROJECT-ROADMAP.md)
tracks calculation phases and readiness.

This guide applies repository-wide. Honor more specific `AGENTS.md` files in their subtrees.
Run app commands in `Path of Exile App/` unless a different directory is shown. Read the
[app README](Path%20of%20Exile%20App/README.md), [start guide](Path%20of%20Exile%20App/START-HERE.md)
and [handoff](Path%20of%20Exile%20App/docs/HANDOFF.md). See
[file organization](Path%20of%20Exile%20App/docs/FILE-ORGANIZATION.md) for finer ownership.
Resolve historical discrepancies using current source and scripts.

## Repository map

Paths below are relative to the app directory.

| Path | Ownership |
| --- | --- |
| `renderer/src/main.tsx`, `renderer/src/App.tsx` | React entry, shell, hash routes and Settings dialog |
| `renderer/src/features/`, `renderer/src/components/ui/`, `renderer/src/adapters/` | Screens, shared controls, storage, local data and build calculations |
| `crafting-ui/server.mjs`, `crafting-ui/features/`, `crafting-ui/market/` | Local HTTP entry and retained domain adapters/validation used by React |
| `crafting-engine/`, `calculation-engine/` | Pure TypeScript mechanics and colocated test suites |
| `crafting-ui/*.json`, `crafting-ui/assets/`, `glossary/`, `data-sources/` | Offline snapshots, local artwork and source data |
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
| App | `npm run typecheck`, `npm test`, `npm run test:calculations` | Check TypeScript, run app regressions, or calculation tests |
| App | `npm run poe2:compare-reference` | Compare the independent engine with captured PoB2 reference values |
| App | `npm run poe2:check-independence` | Check production paths, built renderer and removed calculation endpoints |
| App | `pnpm desktop:dev`, `pnpm desktop:dist` | Launch Electron or build the Windows installer with release approval |

The app defines no lint or format script and has no app-level CI workflow. Match surrounding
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

Use the renderer's `adapters/api.ts` for retryable same-origin JSON reads. Keep server routes
restricted to local data, artwork and intended engine modules. Validate saved values at the
storage/model boundary and preserve the session-memory fallback when storage is denied. Retain
the existing `poe-companion:build-change` handoff when editing cross-screen build state.

## Calculation boundary

Production PoE2 calculations must use the Companion's independent TypeScript engine only. PoB
files are build-interchange data, and Path of Building is an external development validation
reference only. Do not add a native provider, runtime, worker, API, sidecar, fallback or automatic
provider selection without an explicit future owner directive changing this architecture. Keep
unsupported metrics unavailable and unresolved effects visible; do not claim full game parity.

## Compatibility and generated files

Keep `127.0.0.1:4317` and saved keys/JSON formats stable. `localhost` and preview ports have
separate storage. Crafting history lives in memory and clears on refresh. Use isolated browser
profiles and ports for QA, and preserve the user's active session. Save resets and migrations
require explicit authorization.

Edit renderer source and rebuild `renderer/dist/` whenever renderer inputs change. Inspect
rendered contrast after appearance changes. See the [renderer guide](Path%20of%20Exile%20App/renderer/README.md) and
[UI standard](Path%20of%20Exile%20App/docs/UI-STANDARDIZATION.md). Trace data outputs to their
generator in `scripts/` before editing. Preserve pinned sources, hashes, assets, licenses and
provenance.

## Verification

Add focused coverage when existing tests miss a behavioral change. Run relevant checks,
typecheck and regression suites. For a focused Node test, run
`node --experimental-strip-types --test <relevant-test-file>` from the app directory. Run
colocated renderer tests directly when relevant for focused verification.

For React changes, build first and run affected browser checks from the app directory, for
example `node scripts/test-poe2-workspace-qa.mjs`. Set `PLAYWRIGHT_MODULE` to a resolvable
Playwright module when required. The React QA scripts launch Edge. Check visual changes at
desktop and narrow viewports. The [QA record](Path%20of%20Exile%20App/docs/REACT-QA.md) and
[PoE2 QA record](Path%20of%20Exile%20App/docs/POE2-QA.md) preserve dated evidence; report new
results separately and leave reference guards intact.

## Agent workflow

Check `git status --short`, existing diffs, call sites and save/data contracts before editing.
Preserve existing work and keep edits tied to the request. Update the relevant guide when
commands or ownership change. Review the final diff and report checks run and blockers. Keep
credentials, personal saves and local QA captures out of changes. Commits, pushes, tags,
installer builds and publishing require an explicit request.

## Subagent delegation

Delegate well-scoped research, investigation, implementation or verification when it improves
efficiency or accuracy. All subagents must use Luna High, regardless of the parent agent's model
or reasoning effort. Specify each agent's scope and deliverable, and keep concurrent edits
disjoint. The primary agent owns coordination, integration, validation and final quality.
