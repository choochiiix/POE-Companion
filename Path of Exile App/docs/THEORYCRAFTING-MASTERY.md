# Theorycrafting mechanics · attributes, masteries and Sand Disks

This mapper covers mechanics assigned to discovery benchmark D. Rules are source-clause
specific and use lowercase, colon-separated facts so they can connect with delivery and
damage rules in the shared discovery index. An entity's presence is not treated as proof that
its effect is active. Equipment, skill, attribute, target and choice conditions stay explicit.

## Mapped evidence

| Mechanic | Pinned record and exact clause | Mapping |
| --- | --- | --- |
| Pillar of the Caged God Strength scaling | `renderer/public/poe2/items/items.json`, `unique:203`, `pob:Pillar of the Caged God:shared:2` | 10% increased weapon damage per 10 Strength, scoped to its quarterstaff and main-hand weapon damage |
| Pillar Dexterity scaling | Same record, `pob:Pillar of the Caged God:2:3` | 1% increased Attack Speed per 10 Dexterity with the quarterstaff |
| Pillar Intelligence scaling | Same record, `pob:Pillar of the Caged God:2:2` | 1% increased attack Area of Effect per 10 Intelligence |
| Hand of Wisdom and Action Intelligence scaling | `unique:253`, `pob:Hand of Wisdom and Action:shared:2` | Adds 1 to 10 Lightning Damage to Attacks per 20 Intelligence; requires an attack hit |
| Hand Dexterity scaling | Same record, `pob:Hand of Wisdom and Action:2:3` | 1% increased Attack Speed per 20 Dexterity |
| Other attribute scaling | `renderer/public/poe2/tree/tree.json`, nodes `934`, `3281`, `31172`, `50392`, `53185`, `54031`; `items/items.json` unique records `372`, `409`, `416`, `431` | Stun and ailment thresholds, spell/attack speed/damage, evasion and life scaling are mapped from exact clauses. Whole-clause parsing also covers The Whispering Ice spell damage, Geofri's Sanctuary life regeneration, Facebreaker's Unarmed Damage and Armour, and Brutus' Lead Sprinkler fire damage and Molten Shower proc chance |
| Minion attribute scaling | Skill definitions `Supporting Fire`, `Ancestral Spirits`, `Manifest Weapon`, and `Azmerian Swarms` in `skills/data.json` | Minion Damage, Area of Effect and Attack Speed clauses retain the player attribute owner and minion actor scope |
| Conviction mastery | `tree/tree.json`, node `13437`, source `AscendancyDuelist1Style3Choice3Notable3` | Final Strikes can repeat twice, Physical Hit damage is Lucky, and a partial Blood Loss recovery rule |
| Crescendo support | `skills/data.json`, support `Metadata/Items/Gems/SupportGemCrescendo` | Supported Final Strikes can be performed twice in succession |
| Ruin mastery | `tree/tree.json`, node `32805`, source `AscendancyDuelist1Style1Choice1Notable2` | Strike hits gain Melee Splash Damage |
| Ice Strike Final Strike | `skills/data.json`, `Metadata/Items/Gems/SkillGemIceStrike`, definition `ice_strike` | Its third quick Attack use produces the slower, stronger Final Strike that can connect to Conviction |
| Maraketh Wind Blade | `tree/tree.json`, node `37`, source `AscendancyDuelist1Style3Choice2Notable1` | Hits from the player's Sand Disks inflict 1 Wind Blade. This output can connect to the Sand of the Dunes Disk identity |
| Sand of the Dunes | `renderer/public/poe2/skills/data.json`, `Metadata/Items/Gems/SkillGemAscendancySandOfTheSlums`, definition `triggered_sand_disk` | Heavy Stun triggers this specific periodic Sand Disk; the same triggered skill has a Cannot Stun clause |
| Heavy Stun producers | `skills/data.json`, including `SkillGemSandScour`, `SkillGemBoneshatter`, `SkillGemGladiatorsProwess`, `SkillGemStaggeringPalm` and `SkillGemSeismicCry` | Exact descriptions that Heavy Stun enemies Primed for Stun can feed the separate Sand of the Dunes trigger |

The current and legacy Pillar variants retain separate clause IDs and values. The mapper
evaluates each normalized variant independently, so the current variant's 1% per 10
Intelligence and Dexterity does not inherit the legacy variant's 2%. The current Hand record
uses 1 to 10 Lightning Damage per 20 Intelligence and 1% increased Attack Speed per 20
Dexterity.
The Whispering Ice variants likewise remain separate. The older local record says 4% Spell
Damage per 10 Intelligence, while the current record says 2%. Brutus' Lead Sprinkler's
strength-based Fire Damage and Molten Shower chance are scoped to its One Hand Mace. Facebreaker
Unarmed Damage requires an Unarmed weapon fact. Geofri's Sanctuary is mapped as Life
Regeneration per Intelligence. Hand of Wisdom and Action's Attack damage rule is not restricted
to a weapon hand because its source is the gloves slot.

Nodes 13437 (Conviction) and 32805 (Ruin) are both free Master at Arms nodes with different
tree groups and no `multipleChoiceParent`. Their records do not establish global mutual
exclusion. Manifold Master, node 50042, says to select one free Weapon Mastery for each Weapon
Set. This supports one selection per set and leaves open different choices across sets. The
normalizer preserves an explicit `multipleChoiceParent` as `Entity.choice` when source data
provides one. The mapper does not infer conflicts from mastery names.

## Fact vocabulary

The mapper uses anchored whole-clause parsers for supported per-attribute sentence forms.
Changed wording, entity kind or required weapon class prevents a match. A renamed record with
the same mechanics and scope still maps. The mapper emits `attribute:strength`, `attribute:dexterity`, and
`attribute:intelligence` prerequisites. The quarterstaff lines use `weapon:quarterstaff`.
Hand of Wisdom and Action requires `hit:attack` and yields `hit:lightning`. Ice Strike provides
`attack:final-strike`, which Conviction can repeat as `attack:final-strike-repeat`. Maraketh
Artefacts requires the identified Sand Disk hit and yields `inflict:wind-blade`. Sand of the Dunes requires
`event:heavy-stun`, yields `event:sand-disk-created`, and then provides
`hit:sand-disk-of-the-dunes`. Sand Scour is a separate potential `event:heavy-stun` source and
also requires `enemy:primed-for-stun`.

## Limits

Thresholds specify the size of each attribute step. The mapper does not calculate
final damage, speed, area, evasion, Life or threshold totals, apply the Falcon
Technique 12% cap or model rounding. The surrounding search and trial planner
check weapon compatibility, tree connectivity, budgets, class and mastery choices.
The third quick use of Ice Strike is an explicit condition. A declared third use
propagates as an assumption through Conviction. A mastery by itself cannot supply a
Final Strike. Neither Heavy Stun buildup, Primed for Stun, hit rate, stun duration
nor boss uptime is assumed. Cannot Stun applies to this granted disk. A separate
skill can start the chain. A generic disk tag cannot substitute for its identity.

Some attribute-dependent clauses remain intentionally unresolved. “per Mote” effects require
the separate Mote resource, Jack of all Trades requires finding the character's lowest
attribute, and Summon Squire's attribute gain depends on socketed gem requirements and its
single-attribute multiplier. Those rules are not reduced to ordinary Strength, Dexterity or
Intelligence thresholds. Some passive records mirror minion stats from their separately
normalized granted skill definitions. The mapper uses the skill-definition copy and does not
also emit the duplicate passive clause. Proc chance is exposed as a conditional chance fact,
not a guaranteed trigger rate. Ice Strike's third-use cadence is recorded in the
`third-quick-use` scope and reported as unsimulated player behavior.

Focused regression coverage is in
`calculation-engine/test/discovery-mastery.test.ts` and can be run from `Path of Exile App/`
with `node --experimental-strip-types --test calculation-engine/test/discovery-mastery.test.ts`.
