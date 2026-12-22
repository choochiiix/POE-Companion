# Phase 3.3 Spirit source evidence

## December 22, 2026 · Minimum observations

Use the [grant table](../calculation-engine/poe2/validation/PHASE34-INVENTORY.md) for all original IDs and owners, including the five choices of Bannerlord. For each grant, identify the exact game build, owner, active weapon set, grant level, stat set, unmodified capacity and free Spirit. Activate only that grant with no supports. Record free Spirit before activation, after activation and after deactivation. Repeat at another maximum capacity. This first observation can distinguish a nonzero fixed cost from a proportional cost at that level.

For triggered and socketed skills, compare zero sockets with one legal child, then change the child while keeping the owner fixed. For a granted companion or spectre, record its selected identity, count, first-free limit and independent cost before varying count. For a banner, record both the passive choice and placed state. Compare two weapon sets. Repeat with one known efficiency or resource substitution support and record Life and Mana too. Record each applicable level or provide a version-matched source proving constancy. A single observation cannot establish all 40 rows. No game observation was available during this run.

Raging Spirits and Spirits of Solerai both have explicit 30 Spirit bases. Their duration and population stats describe summons. They no longer cause a reservation diagnostic based solely on their names. The extra audit still reports 400 rows needing selected entity or population context. Its 33 support-base probes establish field values only. They do not establish independent activation.

## Scope

The source inventory contains 49 Spirit gems and 104 definition/stat-set rows, including secondary and support definitions. There are 21 explicit-cost sets covering 568 level rows, two socket-dependent sets and 19 persistent sets without numeric costs. The remaining 62 sets have no reservation evidence under this screening rule. Absence of evidence does not establish a zero reservation.

## Missing-cost identities

### Pinned granting-node relationships

The pinned GGG tree snapshot (`73854d1d3484e99dac5a4f82f3b6e0ab9ee45c18`)
identifies five of the grant owners below. These statements establish ownership,
not a Spirit amount or an independently non-reserving disposition:

| Raw grant | Tree node | Ascendancy |
| --- | --- | --- |
| `MetaDeadeyeMarksPlayer` | 59913, Called Shots | Deadeye |
| `MetaMirageDeadeyePlayer` | 5817, Mirage Deadeye | Deadeye |
| `DemonMagusPlayer` | 13174, Vassal of K'Tash | Infernalist |
| `ChayulaClonePlayer` | 18826, Order of the Keepers | Acolyte of Chayula |
| `SquireCompanionPlayer` | 52006, Esteemed Mentor | Knight |

These relationships are visible in `renderer/public/poe2/tree/tree.json` and
the exact grant-to-name rows below. The tree's grant text gives no reservation
formula or amount. The other twelve identities still require ownership and cost
investigation; the five named here also remain cost-unresolved.

The flags below come from the RePoE raw active_skill.types array. The last column checks the corresponding pinned PoB2 skill block for HasReservation. None of these blocks has a spiritReservationFlat value. Two rows are secondary definitions with no HasReservation flag and are not proof of independently reserving skills.

| Gem | Raw grant | Stat set | Raw types | PoB HasReservation |
| --- | --- | --- | --- | --- |
| Called Shots | `MetaDeadeyeMarksPlayer` | `MetaDeadeyeMarksPlayer` | OngoingSkill, Meta, Persistent, Buff, TriggersOtherSkill, Area, HasReservation, AttackInPlace, DoesNotBreakStealth | Yes |
| Cast on Block | `MetaCastOnBlockPlayer` | `MetaCastOnBlockPlayer` | HasReservation, OngoingSkill, Meta, Persistent, Buff, GeneratesEnergy, TriggersOtherSkill, AttackInPlace | Yes |
| Cast on Charm Use | `MetaCastOnCharmUsePlayer` | `MetaCastOnCharmUsePlayer` | HasReservation, OngoingSkill, Meta, Persistent, Buff, GeneratesEnergy, TriggersOtherSkill, AttackInPlace | Yes |
| Curse on Block | `MetaCastCurseOnBlockPlayer` | `MetaCastCurseOnBlockPlayer` | HasReservation, OngoingSkill, Meta, Persistent, Buff, GeneratesEnergy, TriggersOtherSkill, AttackInPlace | Yes |
| Demon Magus | `DemonMagusPlayer` | `DemonMagusPlayer` | Minion, CreatesMinion, HasReservation, Meta, Persistent, Singlular, Companion, CreatesCompanion, CreatesDemonMinion, AttackInPlace | Yes |
| Ezomyte Standard | `CulturalBannerEzomytePlayer` | `CulturalBannerEzomytePlayer` | OngoingSkill, HasReservation, Persistent, Buff, NoAttackOrCastTime, AffectedByCooldownRate, Area, Aura, AreaSpell, Persistent, Meta, IsBlasphemy, Limit | Yes |
| Fire Spell on Hit | `MetaCastFireSpellOnHitPlayer` | `MetaCastFireSpellOnHitPlayer` | HasReservation, OngoingSkill, Meta, Persistent, Buff, Fire, GeneratesEnergy, TriggersOtherSkill, AttackInPlace | Yes |
| Kalguuran Standard | `CulturalBannerKalguurPlayer` | `CulturalBannerKalguurPlayer` | OngoingSkill, HasReservation, Persistent, Buff, Duration, NoAttackOrCastTime, AffectedByCooldownRate, Limit | Yes |
| Karui Standard | `CulturalBannerKaruiPlayer` | `CulturalBannerKaruiPlayer` | OngoingSkill, HasReservation, Persistent, Buff, Duration, NoAttackOrCastTime, AffectedByCooldownRate, Limit | Yes |
| Keeper of the Flame | `ChayulaClonePlayer` | `ChayulaClonePlayer` | Companion, Minion, CreatesMinion, HasReservation, Persistent, CreatesCompanion, AttackInPlace, Meta | Yes |
| Maraketh Standard | `CulturalBannerMarakethPlayer` | `CulturalBannerMarakethPlayer` | OngoingSkill, HasReservation, Persistent, Buff, Duration, NoAttackOrCastTime, AffectedByCooldownRate, Limit | Yes |
| Mirage Deadeye | `MetaMirageDeadeyePlayer` | `MetaMirageDeadeyePlayer` | Buff, Meta, HasReservation, OngoingSkill, Persistent, AttackInPlace | Yes |
| Mirage Deadeye | `MirageDeadeyeSpawnPlayer` | `MirageDeadeyeSpawnPlayer` | OngoingSkill, Persistent, Buff, Duration, AttackInPlace, Cooldown, UsedByProxy | No |
| Projected Mirage | `MirageArcherSpawnPlayer` | `MirageArcherSpawnPlayer` | OngoingSkill, Persistent, Buff, Duration, AttackInPlace, Cooldown, UsedByProxy | No |
| Spellslinger | `MetaSpellslingerPlayer` | `MetaSpellslingerPlayer` | HasReservation, OngoingSkill, Meta, Persistent, Buff, Invocation, GeneratesEnergy, TriggersOtherSkill, AttackInPlace, Cooldown | Yes |
| Spirit Vessel | `SpiritVesselPlayer` | `SpiritVesselPlayer` | Companion, Minion, CreatesMinion, HasReservation, Persistent, CreatesCompanion, AttackInPlace, Meta, Persistent | Yes |
| Summon Squire | `SquireCompanionPlayer` | `SquireCompanionPlayer` | Companion, Minion, CreatesMinion, HasReservation, Persistent, CreatesCompanion, AttackInPlace, Meta | Yes |
| Thundergod's Wrath | `MetaCastLightningSpellOnHitPlayer` | `MetaCastLightningSpellOnHitPlayer` | HasReservation, OngoingSkill, Meta, Persistent, Buff, Lightning, GeneratesEnergy, TriggersOtherSkill, AttackInPlace | Yes |
| Vaal Standard | `CulturalBannerVaalPlayer` | `CulturalBannerVaalPlayer` | OngoingSkill, HasReservation, Persistent, Buff, Duration, NoAttackOrCastTime, AffectedByCooldownRate, Limit | Yes |

## Evidence and reproduction

RePoE source commit `5fd57bd592f1d08a9768e3283aa14ba7fbc71511`. Raw skills SHA256 `b846a01002c2401236e1c0d4fb610e43a15b3b49bab13c46a83a6184df72e9eb` is recorded in the skills provenance file. Consult that file for the authoritative full hash and other pinned inputs.

PoB2 revision `3d6df1a6600976d50131baa5698e606f31e51db5` supplies the locally pinned act_int, act_str and act_dex files. The additional [other.lua](https://raw.githubusercontent.com/PathOfBuildingCommunity/PathOfBuilding-PoE2/3d6df1a6600976d50131baa5698e606f31e51db5/src/Data/Skills/other.lua) was inspected at SHA256 `7df28949cdf4112ee7bcb9089d80b242e2d122007c1eb571ba799806a82ad6a6`. The audit checks this hash before reading it.

Run `node scripts/audit-poe2-spirit-source-sets.mjs --summary` for counts. Omit `--summary` for identities, raw flags and reference results. For the extended reference check, download the linked file outside the repository and set `POE2_POB_OTHER_LUA` to its path before running the audit.

Blasphemy and Enduring Legacy have explicit source IDs for 60 Spirit per socketed curse or banner. The saved skill-group contract has no socketed-skill relationships. The remaining HasReservation flags establish reservation intent without a numeric cost. These configurations remain unresolved until authoritative costs and, where relevant, socket relationships are available.
