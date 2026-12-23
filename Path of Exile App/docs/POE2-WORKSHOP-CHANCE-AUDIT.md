# Orb of Chance and Omen of the Ancients

For the 1.0.0 Hotfix 9 project pin, run `node scripts/poe2-workshop-special.mjs` and
`node scripts/poe2-workshop-chance-audit.mjs`. The [audit](POE2-WORKSHOP-CHANCE-AUDIT.json)
records decisions and hashes for 498 Unique records. The
[reviewed inputs](../scripts/poe2-workshop-chance-inputs.mjs) identify the per-name sources,
restrictions and base groups that still have missing siblings.

## Same base

The [1.0 Chancing guide](https://brandon-van-zyl.github.io/poe2-crafting-guide/uniques/chancing/)
is an 80-name price list. It supplies positive evidence for 71 usable results. Additional
per-item evidence brings the registry to **101 outcomes on 81 bases**. The normal item must
have an eligible pool. Every known sibling must have corroborated eligibility and a valid
current template, or an explicit restriction. Supplied candidate lists cannot narrow the
pool. For example, Heavy Belt can produce Headhunter or Waistgate, with Zerphi's Genesis
excluded. The [mixed-version index](https://poe2database.com/orb-of-chance-bases) is used
to flag issues. Its entries alone cannot establish eligibility on the pinned patch.

Roll the matching implicit records once. Belts require their pinned Charm Slot roll.
[Item grants](POE2-WORKSHOP-GRANTS.md) are kept apart from ordinary Unique text ranges.
An unknown skill line cannot satisfy an implicit check. Silently guessing a missing
variant, grant or drop condition would make the simulated output unreliable.

One failure and each eligible Unique receive equal probability in this simulation.
The true outcome rates are unknown. Failure destroys the copy unless Omen of Chance is
armed. A protected failure still charges both identities. Hinekora's Lock forecasts the
exact seeded result without advancing the live stream.

## Same class

[Omen of the Ancients](https://www.poe2wiki.net/wiki/Omen_of_the_Ancients) guarantees a
same-class Unique. Only the [reviewed Focus pool](https://ninthskygames.com/en/poe2/items/foci/base-types)
has a reconciled list. Use one of 23 ordinary normal Foci at item level 75+ with no
additional modifications. Each of eight outcomes has equal assumed weight. The item can
change base and keeps the original base ID as evidence. Undo also restores the prior engine.
Other classes stay blocked until source restrictions and same-class membership are resolved.
The two Chance Omens are mutually exclusive.

The source-path and special tests cover all 23 × 8 Focus outcomes, multi-Unique bases,
protected failure, rejected candidate subsets, numeric bounds and recipe replay.
