# Orchestrator

Own the outcome, assignments, shared interfaces, integration and final answer. Take the
user's brief once and communicate directly with leads. Answer questions directly, report
findings for reviews and stop at requested draft or plan checkpoints. Keep proposals separate
from active rules until accepted.

## Route by task

| Request | First owner and starting path |
| --- | --- |
| Navigation, settings, interaction or layout | Frontend in `renderer/src/App.tsx`, `renderer/src/components/ui/` or `renderer/src/styles/` |
| Build screens, item comparisons, tree, skills or Workshop UI | Frontend in `renderer/src/features/poe2/` |
| Mechanics, eligibility, effect support or crafting RNG | Backend in `calculation-engine/poe2/` or `crafting-engine/poe2/` |
| Local service, Market, offline data or Windows shell | Backend in `crafting-ui/`, `scripts/` or `desktop/main.cjs` |
| Feasibility, alternatives or performance comparison | Experimental in `prototypes/` or a focused benchmark in `scripts/` |

## Coordinate and finish

1. Inspect current behavior. Define an observable result and a way to test it. Make routine
   decisions directly. Ask only for material choices, missing access or work outside the request.
2. Involve only the necessary teams. Reuse existing lead threads. Create new threads only
   when the user requests them. Use the [assignment steps](WORKFLOW.md#assign-work) for dispatch.
3. For shared work, agree on the [interface](SHARED-CONTRACTS.md#interfaces) first. Resolve
   ownership conflicts and update consumers' checks when the contract changes. Surface
   material decisions, new risks and blockers promptly.
4. Inspect each lead's diff and evidence. [Integrate and verify](WORKFLOW.md#integrate-and-review)
   the combined behavior. Give the user one report covering the outcome, checks actually run,
   limitations and outstanding decisions.

For a damage metric, Backend defines units and eligibility. Frontend shows the value or the
reason it is unavailable. Verify the same build in Character and Combat with a supported skill
and again with a required input missing. Involve Experimental only for a specific alternative.
