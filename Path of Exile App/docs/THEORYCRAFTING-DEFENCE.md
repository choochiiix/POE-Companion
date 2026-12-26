# Defence, self-damage and recovery discovery notes

## Benchmark B source evidence

The mapper is verified against the pinned normalized renderer snapshots. Tree evidence is in `renderer/public/poe2/tree/tree.json`, with its source commit and retrieval date in `data-sources/poe2/tree/source-1.0.0/data.json` (`73854d1d3484e99dac5a4f82f3b6e0ab9ee45c18`, retrieved `2026-12-12`). Skill evidence is in `renderer/public/poe2/skills/data.json`, generated from `data-sources/poe2/skills/raw/skills.json` and `data-sources/poe2/skills/skill_gems.json`.

- Infernal Step is `skill:Metadata/Items/Gems/SkillGemInfernalStep`. Its exact static clause says `When you use this Skill, gain 1 Sacrificial Flame then take 400 Fire Damage per Sacrificial Flame`. The gain-before-damage sequence is retained. Its static line `Teleports and Strikes 2 times, plus 3 additional times per Sacrificial Flame` contains a newline in the source and is matched after whitespace normalization. The real data also includes `15% more Damage per Sacrificial Flame` and `Additional Strikes have 113% more Attack speed`.
- `term:keyword:SacrificialFlame` puts both stack rules in one definition clause: maximum 3, and expiry after 12 seconds without gaining a stack.
- Smith's Masterwork is passive `9988`. It restricts Body Armour to Normal rarity and grants +200 Armour per connected allocated notable. The restriction rule requires `equipment:body-armour:normal` and forbids Magic, Rare and Unique gear. It does not emit the normal-equipped fact. The armour bonus separately requires that equipment fact plus a connected allocated notable.
- Flowing Metal is passive `13772`. It requires Smith's Masterwork access, Body Armour, `damage:hit` and `self:fire` for its Elemental hit mitigation rule.
- Tantalum Alloy is passive `61039` and maps its Body Armour-granted +75% Fire Resistance as a Fire self-damage mitigation candidate. Leather Bindings is passive `8525` and maps its Body Armour-granted 3% maximum Life regeneration as a recovery source. Both require Smith's Masterwork access, Body Armour and a Fire self-damage context.
- Heatproofing is passive `25438`. Its Body Armour-granted damaging ailment protection requires Smith's Masterwork access and Body Armour. It remains an ailment-prevention result and cannot solve direct Fire self-damage.
- Heatproof is passive `372`, with `+30% of Armour also applies to Fire Damage`. That route requires Armour, a Fire self-damage context and `damage:hit`.
- Doryani's Prototype is `unique:unique:31@unversioned` in the normalized item catalog (`renderer/public/poe2/items/items.json`). Its `(50-100)% increased Armour and Evasion` line maps both defensive contributions, and `+100% of Armour also applies to Lightning Damage` maps to Lightning-hit Armour mitigation. The latter requires `defence:armour`, `damage:hit` and `self:lightning`.
- Doryani's Prototype also states `Enemies in your Presence have Lightning Resistance equal to yours`. This is mapped as an enemy resistance effect requiring `enemy:in-presence`. It does not raise the player's Lightning Resistance. Its `Lightning Resistance does not affect Lightning damage taken` clause is a separate drawback that marks the player's Lightning Resistance as ineffective for Lightning damage taken. Other defense types remain possible.
- Resource links are checked on real clauses too. Affix `ManaGainedFromEnemyDeath7` provides Mana on kill. Support `Metadata/Items/Gem/SupportGemAblation` spends Life on use. They share resource-availability facts where appropriate. Sacrificial Axe's base line provides another real Mana-per-kill record.
- Oro's Sacrifice exists in `data-sources/poe2/items/raw/uniques.json`. This mapper does not infer a skill grant or missing modifier from its name. The item and grant audit must resolve it separately.

The Smith passive links use shared armour and body-equipment facts. Connected leaves also require passive `9988` access. No modifier is assigned to a character simply because it appears in a tree snapshot. Allocation, access, equipment and point budgets remain legality-layer responsibilities.

## Fact vocabulary

| Fact | Meaning |
| --- | --- |
| `self:fire` | Explicit player self Fire damage is present |
| `self:lightning` | Explicit player self Lightning damage is present |
| `damage:hit` | The relevant damage event is established as a hit |
| `resource:sacrificial-flame:stack` | A Sacrificial Flame stack is gained or required |
| `resource:sacrificial-flame:available` | Sacrificial Flame is available as a resource |
| `resource:sacrificial-flame:cap` | A source defines the stack cap |
| `resource:sacrificial-flame:expiry` | A source defines stack expiration |
| `delivery:repeat:strike` | A source repeats Strike delivery |
| `scaling:damage:more:per-sacrificial-flame` | Damage scales per stack |
| `equipment:body-armour:normal` | The equipped Body Armour has Normal rarity |
| `equipment:body-armour` | Body Armour is equipped for an effect that applies to it |
| `passive:9988` | Smith's Masterwork passive access or allocation is established by the context layer |
| `passive:connected-notable:allocated` | A connected notable is allocated |
| `defence:armour` | The player has an Armour contribution |
| `defence:evasion` | The player has an Evasion contribution |
| `mitigation:elemental:hit` | Armour applies to Elemental hit damage |
| `mitigation:fire:resistance` | Fire Resistance applies to a Fire damage event |
| `mitigation:fire:hit:armour` | Armour applies to a Fire hit |
| `mitigation:lightning:hit:armour` | Armour applies to a Lightning hit |
| `mitigation:lightning:resistance:disabled` | Lightning Resistance does not reduce Lightning damage taken |
| `enemy:in-presence` | The target enemy is within the player's Presence |
| `enemy:resistance:lightning:equal-to-player` | An enemy's Lightning Resistance is set to the player's value |
| `recovery:life:regen` | A Life regeneration source exists |
| `resource:mana:available`, `resource:life:available` | The resource is available to a cost consumer |
| `resource:mana:spent`, `resource:life:spent` | A resource is consumed |
| `mitigation:hit`, `mitigation:dot` | Explicit hit or damage-over-time mitigation |
| `prevention:ailment` | Ailment protection, kept distinct from damage mitigation |

## Which defence answers this drawback?

The **Solve a drawback** search joins a source event to a response that can act
on that event. It also keeps the conditions on both sides. Examples from the
current catalog include these distinctions.

| Source | Required event | What a suggestion can establish |
| --- | --- | --- |
| Fireflower | You Ignite an enemy | An enemy already Ignited by a Presence effect does not prove this event. The ensuing Fire damage has no stated hit classification. |
| Hiltless | You use an attack | A triggered hit does not establish a use. The Physical damage can lead to Armour as a conditional answer if the damage is a hit. |
| Nebuloch | Hold an Endurance Charge | Recurring Chaos damage can lead to Chaos Resistance. Zero charges removes the branch. A Physical hit reduction does not fit. |
| Necromantic Conduit | Its Mana loss is active | Soulless Form offers a recovery route. Missing recovery amounts and a use rate prevent a sustain claim. |
| Soul Tether | Energy Shield loss | Look for an Energy Shield recovery source. A bonded augment needs its host and socket configuration. Damage reduction cannot offset resource loss. |

The rules preserve on-kill, per-second, Sprinting and other reviewed conditions.
Near-miss tests reject minion regeneration, the wrong owner, an extra unmodelled
condition and ambiguous multi-effect text. See `discovery-defence.test.ts` and
`discovery-drawbacks.test.ts` in `calculation-engine/test/`.

## Boundaries and gaps

Infernal Step's Fire self-damage and gain-before-damage order are explicit. Its sources do not classify that damage as a hit or damage over time. Flowing Metal, Heatproof and Armour mitigation remain conditional on `damage:hit`. Damage dealt by Infernal Step's Strike to an enemy does not establish the type of its separate self-damage event.

Doryani's Prototype is covered at clause level. Its Armour-to-Lightning rule cannot apply to damage whose hit status or Lightning type is unknown. The resistance restriction does not imply that Lightning damage is unmitigated overall. The Presence clause changes enemy resistance based on the player's existing value, with enemy state and final damage still unresolved.

The Sacrificial Flame cap and expiration are mapped, but the selected stack count and damage per use are not calculated here. Extra Strikes and their attack-speed modifier are source facts. They do not establish use frequency, hit rate, sustain or skill DPS.

Life regeneration and Fire Resistance create candidate recovery or mitigation routes. They do not prove a sustainable result. The engine still needs actual equipment, allocated passives, character Life, resistance totals, damage amount, timing and all applicable mitigation. Smith's Masterwork's normal-rarity requirement can only be met from equipped gear state. The base-item catalog identifies Body Armour bases but does not by itself certify an equipped item's rarity.

The mapper does not establish a complete Infernal Step build, a final mitigation percentage, recovery sufficiency or an Oro's Sacrifice grant. It provides source-grounded mechanics and keeps those unresolved checks visible.
