# PoE2 Workshop socket validation

Run `node scripts/poe2-workshop-sockets.mjs` to generate the
[machine-readable witness matrix](POE2-WORKSHOP-SOCKETS.json). Use `--check`
to detect report drift. Regenerate the pinned item and augment catalogs first.

## Target and effect coverage

The report uses pinned RePoE export `1.0.0.2.8`. Its target oracle independently
compares raw base tags, the engine class matcher and the generated target matrix
for 64,855 base/category comparisons. It includes the reviewed Focus, Sceptre,
TrapTool and Warstaff distinctions. Each ordinary class-target witness applies
a paid Artificer's Orb when needed and inserts a real canonical Augment on a
deterministic released base.

The current matrix covers all 318 Augment identities with 2,999 runtime rows
across the 27 canonical socketable classes. It records 2,872 ordinary positive
placements and nine additional special-mechanic witnesses. Statuses are 308
`supported`, 10 `partial`, zero `blocked` and zero implementation gaps. Partial
status means the report does not have a safe positive special-mechanic witness
for every target class; it does not mark the remaining class generally illegal.
The JSON records expected, covered, witnessed and examined classes with
per-class reasons.

Ordinary placements compare runtime effects with pinned target-specific text,
preserve conditional lines and check socket-bound flags. The report counts 349
conditional lines and 2,799 Bonded line instances across 471 distinct
identity/text pairs. `canonicalBondedEffects` displays Bonded lines separately;
the witness does not simulate conditional activation. Negative controls cover
same-ID replacement, shared limits, different compatible replacement, socket
caps, wrong target classes and Artificer's Orb rejection on jewellery.

## Native sockets and native jewellery

The matrix examines nine exact released bases with native sockets: three
jewellery bases, four Runeforged Kalguuran Forgehammer variants, the Runemastered
Spiritbone Crown and the Kalguuran Forgehammer. Across these base records it
examines 2,862 Augment combinations and confirms 1,059 placements. Five special
native-socket interactions remain unresolved; these are not reported as
ordinary implementation gaps.

| Native base | Socketed Augment effect class | Current behavior |
| --- | --- | --- |
| Corona Amulet | Helmet | One native Augment socket. The item's class remains Amulet. Vorana's Carnage pool expansion is unverified and rejected here. |
| Grasping Ring | Gloves | One hidden native Augment socket. Compatible Gloves-target effects, including Serle's Triumph, use it; item-class checks still see Ring. Cadigan's Jewel conversion and Katla's or Kolr's pool expansion are unverified and rejected. |
| Stalking Belt | Boots | One native Augment socket. The item's class remains Belt. Uhtred's Sidereus pool expansion is unverified and rejected here. |

The effect-class mapping applies only to the exact base ID and matching native
implicit. It does not make the entire jewellery class socketable. Artificer's
Orb is still rejected on a Ring, including Grasping Ring; its already-present
socket remains usable for compatible ordinary Augments. Grasping Ring's own
implicit says it gains bonuses from socketed items as though it were Gloves
([PoE2DB](https://poe2db.tw/us/Grasping_Ring)). Its actual equipment class and
affix rules remain Ring. The five unresolved native cases are recorded in the
JSON and in the [special mechanics guide](POE2-WORKSHOP-AUGMENT-SPECIAL.md).

## Special mechanics witnessed

- **Masterwork:** upgrades a compatible socketed tiered Rune, charges the
  Masterwork cost and records the actual source/output IDs on all 27 canonical
  classes. The matrix covers 47 released tier transitions; an empty socket is
  rejected.
- **Astrid's Creativity:** raises the Rare crafted-modifier limit from one to
  two. A different compatible replacement is accepted and removes the bonus;
  the witness uses Body Armour.
- **Serle's Triumph:** raises Rare Body Armour suffix capacity from three to
  four and is socket-bound. Capacity helpers include the extra total explicit
  slot. It can target an exact native jewellery socket where the canonical map
  permits it; the live capacity witness is on Body Armour.
- **Cadigan's Epiphany:** converts a corrupted two-socket Gloves item to one
  Jewel socket, records destruction of the other occupied Rune and rejects a
  Ring target. Conversion on native Grasping Ring is unverified and blocked.
- **Aldur's Legacy:** destroys a supported non-corrupted Unique and returns its
  derived Rune as a secondary output. The current report executes 63 exact
  Unique-to-Rune paths across 17 classes. Where a valid Unique lacks an
  Augment socket, it first applies a paid Artificer's Orb; Bramblejack is a
  witnessed example. Eleven classes have no released Unique with a pinned
  output mapping. Wrong source identities are rejected, and an output Rune
  cannot be socketed into its source Unique.
- **Aldur conversion:** actual changed-mod witnesses exist for Betrayal on
  Staff/Wand, Breath and Passion on Sceptre/Staff/Wand, and Ire on Staff/Wand.
  Candidate exhaustion and no-change rejection are recorded for other classes.
  The engine currently requires an exact pinned stat-range match; it blocks
  differing-range numeric conversion because preservation, remapping and
  reroll behavior lack a verified before/after value witness.

The ten partial identities are the four conversion Runes, Aldur's Legacy,
Cadigan's Epiphany and four influence Runes with unresolved native-jewellery
pool interactions. The generated identity table lists each expected class and
reason. The full six-pool influence coverage and raw tags are in
[the influence audit](POE2-WORKSHOP-INFLUENCE.md).

All 73 Aldur-derived Legacy Rune outputs are socket-bound and share the
canonical limit `1 Aldur's Legacy`; the engine enforces that limit among
sockets on one item. It also enforces GGG's 1.0 rule that a derived Rune cannot
be socketed back into the Unique that created it. Character-wide equipped-gear
limits are outside the item/session model.

The [augment registry guide](POE2-WORKSHOP-AUGMENTS.md) covers canonical
identity, target classes and replacement rules. The generated JSON remains the
source for per-base witnesses, controls, special transformations and unresolved
cases.
