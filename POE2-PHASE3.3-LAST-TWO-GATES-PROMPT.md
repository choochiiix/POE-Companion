# POE Companion — Phase 3.3 final two blockers

## Mission

You are the sole implementation agent responsible for finishing Phase 3.3. PR #7 is merged into `main` at `e0eda95`; PR #8 at `f434417` adds shared quality mappings. Start from the latest integrated implementation or continue PR #8 if it is still open, preserving its changes. The engine has already met the active and support gem coverage targets. Focus exclusively on the two outstanding completion blockers:

1. Establish authoritative Spirit reservation dispositions for 17 grant identities, representing 680 unresolved source rows.
2. Resolve the remaining 2,483 skill/support source family groups through shared mathematical rules and accurate source-backed classification.

This is an end-to-end implementation assignment. Work directly on the existing implementation as a solo agent. Do not spawn subagents. Continue until every actionable requirement is complete, all five Phase 3.3 gates pass, and the full strict verifier exits 0. Do not stop after a research report, worklist, mapping batch or passing focused test. If a genuine source or environment blocker cannot be resolved after exhausting applicable alternatives, complete the unaffected work, record exact evidence of the blocker and leave the affected gate open honestly. Large input inventories and ordinary recoverable test failures are part of the assignment.

## 1. Starting state and safeguards

Check the current branch, HEAD, working tree and applicable `AGENTS.md`. Reproduce the current gate baseline. Preserve all existing work and use an authorized writable checkout descended from the merged PR #7. Run application commands from `Path of Exile App/`.

| Metric | Accepted baseline |
| --- | ---: |
| Distinct legal active DPS gems | 50 |
| Distinct legally demonstrated supports | 101 (69 DPS and 32 average-hit witnesses) |
| Unresolved skill/support families | 2,483 |
| Missing Spirit cost dispositions | 680 rows across 17 grants |
| Spirit explicit cost rows verified | 568 |
| Socket-configured Spirit rows | 80 |
| Other verified Spirit source dispositions | 2,288 |
| Spirit cost mismatches | 0 |
| Calculation regressions | 318/318 independently passed |
| Mandatory gates | Four passed; only `skill-support-spirit-coverage` open |

The targets of 50 active DPS identities and 100 support identities are already met; preserve them. A full sweep evaluated 121,400 profiles across 1,147 source sets with zero evaluation exceptions. The strict verifier remains nonzero because of the remaining gate. These are recorded baseline results; verify final results afresh.

Production calculations must remain wholly independent TypeScript. Consult pinned PoB2 as an external development reference for source identity, formulas, applicability and independent comparison values. No PoB runtime, Lua interpreter, service, provider, sidecar, fallback or imported calculated totals in production. Preserve offline operation and all existing engine-independence guards.

Verify the game's existing pinned sources before using them: `poe2-1.0.0-hotfix9`, RePoE `5fd57bd592f1d08a9768e3283aa14ba7fbc71511`, GGG tree `73854d1d3484e99dac5a4f82f3b6e0ab9ee45c18`, PoB2 `3d6df1a6600976d50131baa5698e606f31e51db5` (`v0.26.0`). Preserve source attribution, manifests, capture and archive hashes. Additional source data must be shown to match the pinned patch and generated reproducibly. Do not silently repin or adopt current-patch values for old-patch data.

## 2. Blocker A — Spirit grant identity and cost resolution

Read `docs/PHASE33-SPIRIT-PINNED-TABLES.md`, `docs/PHASE33-SPIRIT-SOURCE-EVIDENCE.md`, `docs/PHASE33-SPIRIT-UPSTREAM-CHECK.md` and the existing source audit and runtime reservation implementation. The 17 outstanding raw grants are:

- `MetaDeadeyeMarksPlayer`
- `MetaCastOnBlockPlayer`
- `MetaCastOnCharmUsePlayer`
- `MetaCastCurseOnBlockPlayer`
- `DemonMagusPlayer`
- `CulturalBannerEzomytePlayer`
- `MetaCastFireSpellOnHitPlayer`
- `CulturalBannerKalguurPlayer`
- `CulturalBannerKaruiPlayer`
- `MetaCastLightningSpellOnHitPlayer`
- `ChayulaClonePlayer`
- `CulturalBannerMarakethPlayer`
- `MetaMirageDeadeyePlayer`
- `MetaSpellslingerPlayer`
- `SpiritVesselPlayer`
- `SquireCompanionPlayer`
- `CulturalBannerVaalPlayer`

Previous investigators already checked the pinned skill blocks and found no direct numeric reservation field, exact minion ID, or matching `Minions.lua` key. The raw RePoE grants lack reservation fields. Do not repeat the same unsuccessful lookup as the entire investigation. Trace ownership and identity relationships upstream: granting passive/ascendancy, unique or equipment modifier, parent skill, support, trigger/proxy child, actual socketed skill, selected creature/minion record and underlying game data tables. Search for data omitted by current extraction. Investigate immutable same-patch source tables and independently verifiable historical evidence, including explicit source links, rather than similarly named current-patch skills. Check pinned reference calculation setup for how each grant is instantiated, whether it reserves independently, and how any dynamic cost is determined.

For each exact grant, establish one verified disposition:

1. **Fixed reservation:** exact sourced amount and unit, with level or variant dependency where relevant.
2. **Dynamic reservation:** exact source-linked socket, minion or other context input plus its verified formula; require this input at runtime.
3. **Non-reserving or parent-accounted:** positive source evidence showing that the particular grant has no independent reservation, or that its cost is charged through the identified parent. Demonstrate correct accounting and no double charging.
4. **Unsupported or genuinely missing required data:** exact unresolved identity, why it remains unresolved, evidence searched, and all affected metrics blocked. This disposition preserves correctness but cannot satisfy an outstanding required cost criterion without an independently proven valid completion disposition.

Never equate absence of a numeric field with zero Spirit. Do not invent a default banner, minion, trigger or companion cost. Distinguish the reservation amount from reservation efficiency, per-use resource cost, and ongoing combat behavior. Preserve source-backed zero where explicitly proven. Support modifiers and socket counts must enter at the correct stage and unit.

When a cost or identity is proven, update the existing source generator and typed runtime resolver, retaining raw grant identity, stat set, level and provenance. Do not manually overwrite generated coverage JSON or insert values into the audit alone. The actual `evaluateBuild` path must calculate the correct reservation and preserve prerequisite legality. Use established `ReserveInAllSets` applicability, stable group IDs, active/effective level, active weapon-set semantics and existing life conversion rules.

Add focused production tests for each distinct new cost mechanism. Exercise known values, level and socket variation, appropriate selected minion identities, disabled groups, weapon-set changes, overreservation, illegal requirements, multiple groups, and unknown prerequisites. Verify that a trigger or proxy child does not independently reserve when a proven parent covers that cost. Unresolved combat effects may leave an independently known legal reservation available.

Run `scripts/audit-poe2-spirit-source-sets.mjs`, `scripts/audit-poe2-spirit-pinned-tables.mjs`, `scripts/report-poe2-phase33-spirit-runtime.mjs`, and `scripts/report-poe2-phase33-minion-reservation.mjs --summary`. Expand existing source/runtime evidence to cover the recovered relationships or valid independent cost dispositions. The target is zero outstanding required cost dispositions and zero runtime mismatches, while retaining all earlier verified rows.

If a historical patch artifact is genuinely unavailable, record the precise missing table/field or grant relationship and the sources checked. Finish all other grants and the entire second blocker. Do not weaken the existing gate merely to mark an unavoidable data gap complete.

## 3. Blocker B — resolve the remaining source families in bulk

Start from the full generated `phase33-skill-worklist.json`, `phase33-rule-family-coverage.json`, actual current catalog and `scripts/audit-poe2-phase33-skill-components.mjs --families`. The 2,483 unresolved groups are an inventory of source identities, contexts and repeated effects. Group by verified mechanical semantics and implement each reusable rule once. PR #8 already maps more Fire damage, more Attack Speed and unconditional gain-as-Fire additional-quality effects and records five granting-node relationships; preserve that work and pursue the remaining families in substantial batches.

For each unresolved family, record the exact source stat ID(s), numeric units and fields, actor/recipient, operation, conditions, applicable source skill flags and the objectives it affects. Distinguish different mechanics even if their display text is similar. Preserve all meaningful clauses in a multi-effect source line. Rank the work by (a) common ordinary mechanics, (b) number of equivalent member records covered, and (c) impact on legal supported objectives. Use existing modules and original source identifiers, including untranslated or empty-text source lines.

### Process every family using these dispositions

| Disposition | Required action |
| --- | --- |
| Existing ordinary rule, missing mapping | Map all equivalent source IDs, tiers and numeric values to the same typed operation; prove actual runtime contribution |
| Ordinary rule genuinely missing | Establish the pinned mathematics, implement one reusable operation in the correct calculation stage, and wire all equivalent records into it |
| Known rule requiring context | Use actual skill/source flags, weapon, group, quality, encounter or conditional data; gate affected metrics when input is absent |
| Independently irrelevant effect | Establish that the exact effect cannot affect the specified objective under the modeled context, and retain its identity and scope |
| Deferred mechanic | Establish source semantics and exact metric dependencies; preserve unsupported status for material effects outside Phase 3 |
| Missing authoritative semantics/data | Investigate pinned source lineage, preserve unknown values, and block dependent objectives; do not count as supported |

Implement ordinary mathematical families in batches. Prioritize typed flat damage, increased/reduced and independently multiplicative more/less effects, speed, hit chance, critical, exact gem-level and quality contributions, source-backed conditional modifiers and reservation formulas. Reuse existing source profiles and modifier pipeline. Apply new ordinary rules across all matching skills and supports rather than hardcoding the first source record. Conditions and delivery require actual context. Whole DPS remains unavailable when the complete hit/rate/delivery chain is materially unresolved.

Review alternate quality (`Advanced Thaumaturgy`) using the actual allocated node, socketed scope and exact source coefficient. Preserve ordinary quality, truncation, effective levels, linked support effects and independent enabled persistent groups. Complete any remaining ordinary alternate-quality rules rather than treating the entire field as out of scope. Effects such as complex duration/ailments, minion damage or trigger scheduling may be deferred only when source evidence and dependency closure establish the proper boundary. Avoid opening new major mechanic systems unrelated to the agreed Phase 3 foundation.

Inspect the current runtime and audit implementation for disagreements. An audit-only recognition, an empty classification, or a helper with no normal call site does not establish support. Use shared classification and eligibility logic for both audit and runtime where applicable. A known secondary effect that could change a current metric must retain its dependency. No unconditional mapping for a conditional source, no arbitrary generic multiplier, no default guessed source values, and no fixture-specific eligibility restriction.

After each batch, rerun a fast family sweep and focused tests, inspect actual remaining groups, and move to the next highest-impact family. Test exact source mappings automatically across member records; validate mathematical invariants, representative boundaries and interactions once per equivalent rule. Use actual legal character configurations through `evaluateBuild`, and independently derived expectations or pinned reference comparisons for the changed equations. Test both positive and negative contexts. This gives generality without individually checking every possible character or support combination.

Keep a compact machine-readable worklist with the family, source evidence, disposition, runtime mapping, dependent metrics and representative test. Continue until no unreviewed ordinary family or unsupported in-scope operation remains. Where true future mechanics are fully classified, the audit may reflect their precise source-backed disposition only if the runtime dependency rules enforce it. Never relabel a missing or unimplemented ordinary operation as deferred to make the count vanish. Preserve existing executable gate criteria and thresholds.

## 4. Integration and verification

Preserve all existing mathematical and legal behavior, including the previous PR #7 regression repairs. Keep the canonical `adaptPoe2Build`, `evaluateBuild`, metric-specific eligibility and comparison paths. Do not narrow existing supported configurations. Keep PoE1 behavior, saved build keys and formats, importer diagnostics, existing offline data, and cross-screen handoff stable. Preserve engine independence and tracked renderer build conventions.

Run the existing checks as you work, then rerun the final integrated set from `Path of Exile App/`:

```powershell
node --experimental-strip-types scripts/audit-poe2-phase33-skill-components.mjs --summary
node --experimental-strip-types scripts/audit-poe2-phase33-skills.mjs --summary
node --experimental-strip-types scripts/audit-poe2-phase33-capabilities.mjs
node --experimental-strip-types scripts/audit-poe2-spirit-source-sets.mjs
node --experimental-strip-types scripts/audit-poe2-spirit-pinned-tables.mjs
node --experimental-strip-types scripts/report-poe2-phase33-spirit-runtime.mjs
node --experimental-strip-types scripts/report-poe2-phase33-minion-reservation.mjs --summary
node --experimental-strip-types scripts/check-poe2-phase33-skill-completion.mjs
node --experimental-strip-types scripts/report-poe2-phase33-legal-coverage.mjs --details --all-levels --quality-boundaries
node --experimental-strip-types scripts/report-poe2-phase33-legal-supports.mjs
npm run poe2:verify-phase33-item-passive
npm run test:calculations
npm test
npm run typecheck
```

Run the relevant recursive PoE2 renderer tests, both existing and newly added. From `renderer/`, run `pnpm typecheck` and `pnpm build`; verify tracked `dist/` reflects the final source. Run the existing isolated browser workflows, including positive Doctor improvement, comparison rejection, weapon-set and reservation flows, and Rare Editor preview isolation. Use the documented isolated profiles/ports and preserve user saves. Rerun transient failures after diagnosing the underlying cause.

Then run:

```powershell
npm run poe2:check-independence
npm run poe2:compare-reference
npm run poe2:verify-phase33 -- --require-complete
```

Keep authoritative numeric comparisons passing, preserve historical provisional mismatch evidence, and interpret the separate historical whole-build comparison accurately. Require the direct strict command's successful exit and generated matrix results. A successful isolated retry of one check must be followed by a fresh full strict execution. Do not manually edit the generated pass status, drop gate IDs, loosen tolerances, suppress tests or count unsupported values as verified.

## 5. Exact completion criteria

| Requirement | Required final result |
| --- | --- |
| Spirit grant blocker | All 17 grants have authoritative, applicable cost or non-reserving dispositions; zero outstanding required cost rows and zero cost mismatches |
| Source family blocker | All ordinary source families implemented and verified through actual runtime interpretation; exact source-backed dispositions with conservative metric gating for genuine deferred effects; no unreviewed ordinary families |
| Active DPS coverage | At least 50 distinct legal selectable active gem identities retained |
| Support coverage | At least 100 distinct legal demonstrated support identities retained |
| Item/passive coverage | PASS |
| Skill/support/Spirit coverage | PASS |
| Mixed-build numerical evidence | PASS with zero authoritative mismatches |
| Legality and dependency closure | PASS |
| Consumer/source correctness | PASS |
| Regression and independence | All relevant tests, source checks, typechecks, production build, isolated browser checks and independence pass |
| Full strict verification | Exit 0, all required five gate IDs present, empty generated `openCompletionGates` |

## 6. Final handoff

Update the generated validation matrix and worklist through their existing scripts. Update `PHASE33-FINAL-REVIEW.md`, `PHASE4-READINESS.md`, the Spirit source evidence and the project roadmap to reflect the actual results. Preserve prior measurements and record the exact new source/capture provenance.

Report a compact before/after table, exact Spirit grant outcomes and supporting sources, final family disposition totals, new reusable rule families, final active/support coverage, tests, authoritative comparison results and all five gate statuses. Include the strict verifier exit code. Review the final diff, including generator outputs and existing regression preservation. Do not start Phase 4 or commit, push, merge or package releases unless separately authorized.

**Continue implementing until both blockers and the mandatory verification requirements are complete.** If there is a genuinely irreducible historical data gap, state precisely which requirement remains blocked and why, after completing the entire remainder of the task. Phase 4 readiness may only be declared when the existing strict gate contract is satisfied.
