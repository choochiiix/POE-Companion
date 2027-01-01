# POE Companion agent guide

POE Companion is a local-first Path of Exile 2 workspace. Players build characters, compare
equipment, plan skills and passives, experiment with crafting and optionally sync Market data.
React 19 and TypeScript power the UI. A loopback Node server serves it, and Electron wraps it
on Windows.

These instructions apply throughout the repository. Follow more specific `AGENTS.md` files in
their subtrees. Run app commands from `Path of Exile App/` unless another directory is shown.

## Start with the user's goal

Let the user describe the outcome once. The orchestrator handles assignments, communication
between teams, integration, verification and the final answer.

- For questions, explain. For a review, report findings. For a draft or plan, stop at the
  requested review point. Keep proposed rules separate from active instructions until accepted.
- For implementation, define observable success, inspect the current behavior and carry the
  work through verification. Resolve routine choices yourself. Ask only when a material decision,
  missing access or an action outside the request needs the user.
- Before editing, check `git status --short --branch`, `git worktree list`, staged and unstaged
  diffs, and relevant untracked files. Identify the intended base, current commit, existing
  changes, callers, tests and data contracts. Preserve work already present, including generated
  files. Recheck before integrating if another thread may have changed the checkout.
- Read the [app README](Path%20of%20Exile%20App/README.md), [start guide](Path%20of%20Exile%20App/START-HERE.md)
  and [handoff](Path%20of%20Exile%20App/docs/HANDOFF.md). Use the [ownership map](Path%20of%20Exile%20App/docs/FILE-ORGANIZATION.md)
  to find the relevant feature. Prefer current code and scripts over historical descriptions.
  The [roadmap](POE2-PROJECT-ROADMAP.md) records readiness and future work. The user's request
  sets the scope for this task.

## T3 Code team structure

Use **four independent top-level threads**. Max coordinates from the existing checkout.
Each team lead has one dedicated development worktree and branch. Only the three leads
delegate to specialists. Each lead can call on three Terra High subagents, nine in total.

| Top-level thread | Model and reasoning | Owns |
| --- | --- | --- |
| Orchestrator | GPT-6.3 Astra Max | User communication, priorities, shared interfaces, integration and final verification |
| Frontend | GPT-6.3 Astra Medium | React screens, interaction, shared controls, accessibility and visual QA |
| Backend | GPT-6.3 Astra Medium | Engines, server, Market API, data generation, persistence and validation |
| Experimental | GPT-6.3 Astra Medium | Isolated prototypes, feasibility studies, alternatives and benchmarks |

Use `gpt-6.3-astra` with `max` or `medium` as assigned above. All specialists use
`gpt-6.1-terra` with `high` reasoning. Verify the assigned role, model and workspace.
If a required model or capability is unavailable, report it and continue unaffected work.
Never silently substitute a model.

Follow the role assigned to this thread. The guide describes the team. T3 Code handles
thread creation and model selection. Reuse existing lead threads and create new top-level
threads only when the user requests them. Protect the user's original checkout and unfinished work.

### Orchestrator responsibilities

1. Answer questions directly. For implementation, identify the teams needed, the observable
   result and how to test it. A small change can stay with one lead. Leave idle teams alone.
2. Before dispatch, agree on shared types, units, identifiers, unavailable values, errors and
   save formats. Name one owner for every shared file or generated output. Sequence work that
   depends on an unfinished interface. Run independent assignments in parallel.
3. Send each participating lead the goal, owned paths, agreed interface, exclusions and
   acceptance checks. Record its thread, worktree, branch and starting commit. Collect progress
   and results directly from the leads so the user never has to relay instructions.
4. Resolve conflicts between teams. When an interface changes, notify its consumers and
   update their acceptance checks. Keep the user informed of consequential decisions,
   unexpected risks and blockers.
5. Review the actual changes and verify the combined result. Give the user one report covering
   the outcome, evidence, remaining risks and outstanding decisions.

For a new damage metric, Backend owns its definition, units and eligibility. Frontend displays
the value or explains why it is unavailable. Max checks the same build in Character and Combat,
first with a supported skill and then with an input missing. Experimental joins only when
there is a specific alternative to investigate.

### Team leads and Terra specialists

Each Astra Medium lead manages its own team. Use the three specialist roles **on demand**.
The lead may handle a small or tightly ordered change directly.

| Terra High role | Typical assignment |
| --- | --- |
| Research | Trace callers, constraints and failure cases before edits. |
| Implementation | Make the scoped change and add focused coverage. |
| Verification | Independently inspect the diff, test user behavior and look for regressions. |

The lead can adjust assignments to the task. Give each specialist a self-contained brief
with the goal, starting revision, owned paths, constraints, checks and expected result.
Specialists report to their lead and do not delegate further.

Specialists work in their lead's folder. In T3 Code use `delegate_task` with
`isolation: "shared"` and confirm the working directory before making edits.
Allow concurrent reading and **one writer at a time per worktree**, including the lead.
Treat builds and scripts that rewrite bundles, reports or fixtures as writes. Give reviewers
a stable diff including new files. If an agent stalls, preserve its work and end the old
assignment before handing its files to another writer.

Each lead reviews its team's changes, reruns relevant checks and sends Max the base revision,
changed files, results, assumptions and unresolved issues. Escalate changes outside the
assigned area before editing another team's files. Experimental reports findings and tradeoffs.
Max and the production lead review any proposed adoption separately. Keep prototype changes
out of production deliveries unless the user has requested their inclusion.

### Worktrees and shared resources

- Verify each [lead thread](https://t3.codes/docs/thread-sidebar) uses the correct folder and
  branch. For a fresh independent task use the latest remote default branch (normally
  `origin/main`) unless the user specifies another base. Start teams working on one feature
  from the same commit. For a dependent task, identify its prerequisite. Never start unrelated
  work on an open PR's branch.
- A fresh worktree receives committed files. Supply any required uncommitted changes as a
  reviewed, scoped patch. Avoid copying a whole dirty checkout. Confirm every lead has the
  same agreed interface before parallel development.
- Use distinct ports, temporary browser profiles and separate `POE_MARKET_DIR` values for
  concurrent QA. Stop only processes started for this task. Finish or cancel outstanding
  [delegated work](https://t3.codes/docs/subagents) before retiring its lead thread.

## Integrate and review

1. Max compares each participating team's diff with its starting revision. Require independent
   review of changes to save formats, calculation eligibility or interfaces used across screens.
2. For a single feature, choose one participating worktree for integration. Its lead confirms
   that all writers have stopped. Max then combines changes there in dependency order. Without
   commit authorization, transfer reviewed edits as patches, including new files and deletions.
   Preserve unrelated edits, staging choices and isolated work until all changes are accounted for.
3. When renderer inputs change, designate one owner for the final build per deliverable. Resolve
   source conflicts, then regenerate `renderer/dist/` from the combined code. Never combine
   hashed bundles by hand or rebuild while another check is reading the same output.
4. Max runs the relevant checks on the combined code. Exercise at least one user flow across
   each changed interface. Fix regressions and rerun affected checks.
5. Review the final diff, untracked files and `git diff --check`. Update affected guides when
   behavior, commands or ownership change. Summarize the user-visible result, checks actually
   run, remaining limitations and anything still awaiting review.

**When PRs are requested**, group changes by what can be reviewed, tested and merged
independently. Several agents can contribute to one PR. Keep unrelated work on separate branches.
For PRs that interact, test the combination in an isolated copy while keeping each PR's diff
separate. Identify dependencies, target branches and merge order. When the base changes,
retest the affected PRs against it.

**Require explicit user authorization** for commits, pushes, opening or merging PRs, tags,
installer builds, publishing, save resets and migrations. Apply authorization already given
for this task. Opening a PR and merging it are separate decisions. Never discard user edits,
rewrite shared history or remove someone else's worktree as routine cleanup. Keep credentials,
personal saves, databases and local QA captures out of changes.

## Project boundaries

Paths below are relative to the app directory.

| Area | Ownership and contracts |
| --- | --- |
| React | `renderer/src/main.tsx` and `renderer/src/App.tsx` own startup, hash routes, split panes and Settings. Screens and models live in `renderer/src/features/poe2/`. |
| Local runtime | `crafting-ui/server.mjs` serves the tracked `renderer/dist/`, curated `renderer/public/poe2/` and `/api/market/`. Keep loopback binding and narrow route allowlists. `desktop/main.cjs` owns the Windows shell. |
| Market | `crafting-ui/market/` owns the API and SQLite data. Keep sync opt-in and cached data usable offline. Use fixtures for QA. |
| Game rules | `crafting-engine/poe2/` and `calculation-engine/poe2/` own mechanics. Keep formulas out of React. Crafting previews and rejected actions must preserve RNG. Undo must restore item, spending and RNG state. |
| Data | Trace generated outputs to their generators in `scripts/` and inputs in `data-sources/poe2/`. Regenerate from source. Preserve pins, hashes, IDs, artwork, provenance, archives and licenses. Keep public PoE2 data alongside the bundle. |

### Calculations and evidence

Use only the Companion's independent TypeScript engine for production calculations. PoB2 XML
and codes are interchange data. Imported totals stay inert. Path of Building is an external
development reference only. Adding a PoB calculation provider, worker, runtime, sidecar, API,
fallback or automatic provider selection requires an explicit owner change to this architecture.

Keep unsupported effects visible and unavailable metrics distinct from zero. Preserve legality,
eligibility, weapon set, skill part and encounter context across comparisons. Do not infer
sustained DPS from a single hit or turn an unverified preview into a recommendation.
Keep the [validation evidence](Path%20of%20Exile%20App/calculation-engine/poe2/validation/README.md)
and [readiness criteria](Path%20of%20Exile%20App/calculation-engine/poe2/validation/PHASE4-READINESS.md)
intact. Report unresolved cases honestly. Passing selected fixtures cannot establish full parity.

### Saves and presentation

- Preserve `http://127.0.0.1:4317/` for existing browser saves. Other ports and `localhost`
  have separate storage. Never refresh an active crafting session for QA. History is in memory.
- Follow the [storage inventory](Path%20of%20Exile%20App/docs/POE2-STORAGE-AUDIT.md). Preserve
  storage keys, JSON formats, validation, session fallback on denied writes and the
  `poe-companion:build-change` event in `renderer/src/features/poe2/platform.ts`. Keep native
  builds, private archives and shareable exports distinct. Test old saves, invalid imports
  and round trips when relevant.
- Use strict TypeScript, type-only imports, PascalCase components and camelCase functions.
  Keep Node-loaded TypeScript erasable with explicit relative `.ts` imports. Renderer aliases
  `@/` and `@legacy/` resolve to `renderer/src/` and `crafting-ui/`. Use `renderer/src/adapters/api.ts`
  for retryable same-origin JSON reads. Match local style and scope formatting to edited files.
- Follow the [renderer guide](Path%20of%20Exile%20App/renderer/README.md) and
  [UI standard](Path%20of%20Exile%20App/docs/UI-STANDARDIZATION.md). Reuse `SpringSelect`,
  `renderer/src/components/ui/icons.ts` for Lucide and `crafting-ui/styles/tokens.css`.
  Preserve game art, rarity cues and tree symbols. Keep motion restrained, scope shortcuts to
  the active pane and check focus, contrast and reduced motion in Carbon and Ink.

## Verification by change

Use Node.js 22.18+ and pnpm. In a fresh worktree, install missing dependencies with
`pnpm install --frozen-lockfile` in the app and separately in `renderer/`. Each has its own
lockfile. Browser checks need Edge and a resolvable Playwright module. Set `PLAYWRIGHT_MODULE`
when needed.

| Change or task | Commands and expectations |
| --- | --- |
| Local development | `npm start` or `Start Crafting.cmd` serves port 4317. `node renderer/server.mjs` serves the built preview on 4321. Start it before `pnpm dev` in `renderer/` on 4320 for the Market proxy. |
| Documentation only | Check links, paths and commands against the checkout. Review Markdown and whitespace. |
| Behavior change | Add focused coverage where missing. Run `node --experimental-strip-types --test <test-file>`, relevant typechecks and regressions. `npm run typecheck` checks both engines. `npm test` includes app, engine, Market and PoE2 renderer tests. |
| Renderer inputs | Run `pnpm build` in `renderer/` to typecheck and rebuild tracked output. `pnpm typecheck` checks types alone. Run affected browser checks from the app, such as `node scripts/test-poe2-workspace-qa.mjs`. Inspect visual changes at 390, 768 and 1440 px. |
| Calculations | Use `npm run test:calculations` and `npm run poe2:check-independence`. For reference comparisons, `npm run poe2:compare-reference` writes a report. Protect baselines. Run strict Phase 3.3 and 3.4 verifiers sequentially when applicable because they rewrite the same matrix. |
| Market or Discover | Use `npm run market:test`, `npm run market:qa` or `npm run poe2:discovery:qa` as applicable. Keep routine checks offline. |
| Workshop | `npm run poe2:workshop:check-coverage` checks coverage drift. The broader `npm run poe2:workshop:check` also requires the pinned `.validation/poe2-pinned.zip` in that worktree. |
| Broad offline checks | `npm run preflight` checks manifests, types, regressions including desktop, discovery and independence against the existing bundle. |
| Combined features | `npm run verify:integration` checks types, rebuilds the bundle and runs regressions and isolated browser workflows. It does not establish calculation readiness or packaged release quality. |
| Desktop | `pnpm desktop:dev` launches Electron. Reserve `pnpm desktop:dist` for an explicitly requested Windows installer build. |

Keep [React QA](Path%20of%20Exile%20App/docs/REACT-QA.md) and
[PoE2 QA](Path%20of%20Exile%20App/docs/POE2-QA.md) as dated evidence. Distinguish new results,
known failures, skipped checks and blockers. Never weaken a guard or replace expected data
just to make a test pass.
