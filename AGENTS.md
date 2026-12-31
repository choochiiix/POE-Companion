# POE Companion

Local-first Path of Exile 2 app with a React 19 renderer, loopback Node server and Windows
Electron shell. Follow nested `AGENTS.md` files within their scope.

## Start with one role

Use the assigned role. Otherwise match the branch or default to Orchestrator. Read your
role guide and follow links only for the task at hand. Before writing, confirm the role,
model and checkout against `git worktree list`. Its paths take precedence over this table.

| Thread and guide | Model | Branch | Windows checkout | First area |
| --- | --- | --- | --- | --- |
| [Orchestrator](.agents/ORCHESTRATOR.md) | GPT-6.3 Astra Max | Current primary | `E:\GitHub\POE Companion` | Scope, owners, integration |
| [Frontend](.agents/FRONTEND.md) | GPT-6.3 Astra Medium | `team/frontend` | `E:\GitHub\Worktrees\POE Companion\Frontend` | `renderer/src/` and UI tests |
| [Backend](.agents/BACKEND.md) | GPT-6.3 Astra Medium | `team/backend` | `E:\GitHub\Worktrees\POE Companion\Backend` | `calculation-engine/`, `crafting-engine/`, `crafting-ui/`, `scripts/`, `desktop/` |
| [Experimental](.agents/EXPERIMENTAL.md) | GPT-6.3 Astra Medium | `team/experimental` | `E:\GitHub\Worktrees\POE Companion\Experimental` | `prototypes/` or a focused benchmark |

Use four independent top-level T3 threads. Only the three leads delegate, with up to
three **GPT-6.1 Terra High** specialists each, nine total. Use `gpt-6.3-astra` with `max` or
`medium` as above and `gpt-6.1-terra` with `high`. Report unavailable models, continue
unaffected work and never silently substitute. T3 controls thread creation and model selection.

## Where to look

Start in `Path of Exile App/` inside your checkout. App paths and commands in every
guide are relative to that folder unless stated otherwise.

1. Before editing, check `git status --short --branch` and `git rev-parse HEAD`. Inspect
   staged and unstaged diffs and untracked files for the paths involved. Preserve existing
   work, including generated changes.
2. For code changes, pick the matching role row. Open the entry point and nearest test. Search
   for the symbol in that folder, then follow only relevant callers, types or failing tests.
   For example, `rg -n -F 'poe-companion:build-change' renderer/src/features/poe2`.
   Stop searching once you can explain the behavior, affected callers and how to test it.
3. Skip `.git/`, `node_modules/`, `renderer/dist/`, `renderer/public/`, `data-sources/`, `.validation/`,
   `vendor/`, `resources/`, `references/`, archives, generated reports, old prompts and drafts
   during discovery. Open a specific artifact only when the task requires it.
4. For unfamiliar areas find the relevant heading with `rg -n '^## ' docs/FILE-ORGANIZATION.md`.
   Use the [file map](Path%20of%20Exile%20App/docs/FILE-ORGANIZATION.md) for ownership,
   [README](Path%20of%20Exile%20App/README.md) for setup, [start guide](Path%20of%20Exile%20App/START-HERE.md)
   for player flows, [handoff](Path%20of%20Exile%20App/docs/HANDOFF.md) for the latest relevant
   decision and [roadmap](POE2-PROJECT-ROADMAP.md) for readiness. Prefer current code and scripts.

## Open only when needed

| Task | Relevant instructions |
| --- | --- |
| Assign work, share a worktree, integrate or prepare a PR | [Workflow](.agents/WORKFLOW.md) |
| Change an interface, calculation, save format, data source or Market behavior | [Shared contracts](.agents/SHARED-CONTRACTS.md) |
| Set up tools, run the app or choose tests | [Checks by change](.agents/CHECKS.md) |

## Shared rules

- Use the independent TypeScript engine for production calculations. Preserve evidence and
  report unsupported effects. Keep `http://127.0.0.1:4317/`, save keys and JSON formats stable. Never
  refresh the user's live crafting session. Exclude credentials, saves, databases and QA captures from changes.
- Use strict TypeScript, type-only imports and local style. Limit formatting to touched files.
  Cover behavior changes with focused tests. Review the final diff, untracked files and
  `git diff --check`. Update affected guidance. Report results, skipped checks and risks.
- Require explicit authorization for commits, pushes, opening PRs, merging PRs, tags, installer
  builds, publishing, save resets and migrations. Honor permission already given for this task.
  Preserve staging and shared history. Never discard user edits or remove another team's worktree.
