# Team workflow

## Assign work

- Max records each participating thread, worktree, branch, starting SHA and pre-existing edits.
  For independent tasks use the latest remote default branch (normally `origin/main`) unless
  directed otherwise. For dependent work name the prerequisite. Keep unrelated work off PR branches.
- Start teams building one feature at the same commit. A new worktree gets committed files.
  Transfer required local changes as a reviewed, scoped patch. Check that each team sees
  the same [interface and examples](SHARED-CONTRACTS.md#interfaces) before parallel edits.
- Send each lead the goal, base, owned paths, exclusions, dependencies and acceptance checks.
  Run independent assignments in parallel. Sequence tasks awaiting an unfinished interface.
  The lead escalates changes outside its scope to Max before editing another team's files.

## Specialists

A lead can handle a small or sequential task directly. Pick only the help needed.

| Assignment | Deliverable |
| --- | --- |
| Research | Relevant callers and tests, constraints and failure cases |
| Implementation | Scoped edits and focused coverage |
| Verification | Independent review of the stable diff, including new files, user behavior and regressions |

Use `delegate_task` with `isolation: "shared"` in the lead's worktree. Confirm the folder.
Give each specialist a self-contained brief with the role guide path, goal, starting revision,
owned files, constraints, checks and expected result. Point to the first relevant symbol and
nearby test so they can start there. Specialists report to their lead and do not delegate further.

Parallelize reading. Allow **one writer at a time per worktree**, including the lead,
builds and scripts that rewrite reports, fixtures or bundles. Preserve stalled work and end
the old assignment before handing files to another writer. Finish or cancel outstanding
assignments before retiring a lead thread.

The lead reviews the changes, reruns relevant checks and sends Max the base SHA, changed
paths, contract changes, results, assumptions and open issues.

## Integrate and review

1. Compare each team's changes with its starting state. Include new files and exclude edits
   that were already present. Require independent review for save formats, calculation
   eligibility and interfaces shared across screens.
2. Choose one participating worktree for the feature. Confirm writers have stopped and
   recheck its state. Protect unfinished work in the primary checkout. Without commit approval,
   apply reviewed patches in dependency order, including additions and deletions. Preserve
   unrelated work, staging choices and source copies until every change is accounted for.
3. Resolve source conflicts first. Assign one owner to rebuild `renderer/dist/` for each
   deliverable affected by renderer inputs. Never merge hashed bundles by hand or rebuild
   while checks read the output.
4. Run the [relevant checks](CHECKS.md#verification-by-change) on the combination. Exercise
   at least one user flow per changed interface. Fix regressions and rerun affected checks.

## When PRs are requested

Group changes by what can be tested, reviewed and merged independently. Multiple teams can
contribute to one PR. Keep separate diffs for interacting PRs, test their combination in an
isolated checkout and identify dependencies, target branches and merge order. Retest affected
PRs after a base change. Opening a PR and merging it require separate authorization.
