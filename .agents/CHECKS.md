# Checks by change

Use the matching row or section. Run app commands from `Path of Exile App/` unless specified.

## Verification by change

| Change | Checks |
| --- | --- |
| Documentation | Verify referenced paths, links, commands and Markdown whitespace, including new files. |
| One behavior | Add missing coverage. Run `node --experimental-strip-types --test <test-file>` for the affected Node or colocated renderer test. |
| Engines and regressions | `npm run typecheck` checks both engines. `npm test` covers app, engines, Market and renderer regressions. |
| Calculations | `npm run test:calculations` and `npm run poe2:check-independence`. For reference comparisons, `npm run poe2:compare-reference` writes a report. Protect baselines. |
| Readiness evidence | Run `npm run poe2:verify-phase33 -- --require-complete` or `npm run poe2:verify-phase34 -- --require-complete` as applicable. Never run them concurrently. Phase 3.4 invokes strict Phase 3.3 and both rewrite the same matrix. |
| Market or Discover | Use `npm run market:test`, `npm run market:qa` or `npm run poe2:discovery:qa` as applicable. Use offline fixtures. |
| Workshop | `npm run poe2:workshop:check-coverage` checks drift. `npm run poe2:workshop:check` also needs the pinned `.validation/poe2-pinned.zip` in that worktree. |
| Broad offline checks | `npm run preflight` checks manifests, types, regressions, desktop, Discover and independence against the existing bundle. |
| Combined features | `npm run verify:integration` checks types, rebuilds the tracked bundle and runs regressions and isolated browser workflows. Calculation readiness and release quality need separate evidence. |
| Desktop | `pnpm desktop:dev` launches Electron. Reserve `pnpm desktop:dist` for an explicitly requested installer build. |

## Renderer

- In `renderer/` use `pnpm typecheck` for types alone. When renderer inputs change, run
  `pnpm build` there to check types and regenerate tracked `dist/` before browser QA.
- From the app run the relevant Edge checks, such as `node scripts/test-poe2-workspace-qa.mjs`
  for navigation and saves, `node scripts/test-poe2-build-flow.mjs` for cross-screen changes
  or `npm run poe2:decisions` for player decisions. Inspect changed UI at 390, 768 and 1440 px.
  Check keyboard focus, contrast and reduced motion in Carbon and Ink. See the
  [renderer guide](../Path%20of%20Exile%20App/renderer/README.md#development-preview) for preview details.
- [React QA](../Path%20of%20Exile%20App/docs/REACT-QA.md) and
  [PoE2 QA](../Path%20of%20Exile%20App/docs/POE2-QA.md) are dated evidence. Separate new
  results from known failures, skipped checks and blockers. Never weaken guards or replace
  expected results merely to pass.

## Local runtime

- `npm start` or `Start Crafting.cmd` serves the normal app on 4317. For development start
  `node renderer/server.mjs` on 4321 before `pnpm dev` in `renderer/` on 4320 for the Market proxy.
- For concurrent QA use distinct ports, temporary browser profiles and separate `POE_MARKET_DIR`
  directories. `POE_COMPANION_TEST_PORT` controls the test server. If overriding `RENDERER_PORT`,
  set `POE_COMPANION_PREVIEW_ORIGIN` to its `http://127.0.0.1:<port>` origin for Vite.
  Stop only processes you started.

## Tool setup

Use Node.js 22.18+ and pnpm. Install missing dependencies with `pnpm install --frozen-lockfile`
separately in the app and `renderer/`. Browser checks require Edge and a resolvable Playwright module.

On this Windows machine, if the tools are missing from PATH or a team checkout lacks Playwright,
the primary checkout has local copies. Confirm the paths exist and use only the lines needed
in the current PowerShell session.

```powershell
$app = 'E:\GitHub\POE Companion\Path of Exile App'
$env:Path = "$app\.validation\redesign-1229;$app\.validation\decision-tools;$env:Path"
$env:PLAYWRIGHT_MODULE = "$app\node_modules\playwright"
```
