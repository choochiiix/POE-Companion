# Charge discovery rules

`chargeRules` is a pure source-clause mapper in `calculation-engine/poe2/discovery/charges.ts`. It is designed to be registered by the shared discovery index. Its current full-catalog probe builds with `buildIndex(catalog, [chargeRules])`, which isolates charge coverage from the other rule families.

## Fact model

Charge types use separate facts so a Power Charge cannot satisfy a Frenzy Charge requirement.

| Fact family | Meaning |
| --- | --- |
| `charge:<type>:available` | A source can provide a charge of this type when its stated conditions are met |
| `charge:<type>:gained` | A charge gain event occurred, used for additional-charge effects |
| `charge:<type>:spent` | The charge is consumed or expended |
| `charge:<type>:spent-recently` | A consumer can satisfy a recent-consumption condition, with the window left to game rules |
| `charge:<type>:maximum` | Maximum charge capacity is increased or required |
| `charge:<type>:duration` | Charge duration is increased |
| `charge:<type>:bonus-on-gain` | A qualifying gain has a chance to produce one extra charge |
| `charge:benefit:<type>:...` | A typed effect requires a held or consumed charge |
| `charge:payoff:...` | A clause describes an effect enabled by charge consumption |

Generation rules retain their trigger facts in `needs` or `any`, and cooldown limits in scope. Consumption rules require the matching available charge. Requirements with a stated count retain a threshold. A duration modifier extends time but does not generate charges. A chance-based effect remains partial and is not treated as guaranteed.

## Real catalog examples

The tests load the normalized pinned renderer data, then construct a charge-only index with `buildIndex(catalog, [chargeRules])`.

- `skill:Metadata/Items/Gem/SkillGemCombatFrenzy` can generate a Frenzy Charge after Freeze, Electrocute or Pin. These trigger facts are alternatives. Level lines preserve their “no more than once every” cooldown, including its sustained-generation gap.
- `skill:Metadata/Items/Gems/SkillGemBarrage` consumes Frenzy Charges on use. Its separate clause repeats the empowered attack further per Frenzy Charge consumed. The rules connect through available and spent charge facts. The mapper does not infer the attack's weapon eligibility.
- `skill:Metadata/Items/Gem/SkillGemProfaneRitual` gains a Power Charge when its corpse is consumed. `skill:Metadata/Items/Gems/SkillGemChargedStaff` consumes Power Charges for its buff, with duration per charge consumed. These records share Power-charge facts.
- `augment:Metadata/Items/SoulCores/EmergentProtection` gains an Endurance Charge on reaching Low Life and is limited to once every two seconds. `skill:Metadata/Items/Gem/SkillGemFortifyingCry` can expend an Endurance Charge to bypass its cooldown. The charge use is marked as a conditional cooldown-bypass choice.
- `skill:Metadata/Items/Gem/SkillGemCullTheWeak` retains separate Frenzy Charge grants for Normal and Magic, Rare, and Unique monsters. The rules keep the kill trigger and rarity conditions separate. `skill:Metadata/Items/Gems/SkillGemPowerSiphon`'s chance-based charge on Cull remains probabilistic and requires a Cull event.
- `skill:Metadata/Items/Gem/SkillGemChargeInfusion` has distinct held-charge benefits for Endurance, Power and Frenzy Charges. Each one requires its corresponding charge type.
- Hollow Form includes both `You cannot gain Power Charges while using this Skill` and a charge-consuming Images effect. The block on new gains does not erase an already-held charge or prove it is consumed.

Other real records support the same whole-clause grammar. Examples include chance-to-gain charge modifiers, low-life charge generation, charge-duration modifiers, chance-based additional charges, and charges gained after a corpse is consumed, a target is culled, a target is Heavy Stunned, a charge is spent, or a hit is perfectly timed.

## Probe result

At `discovery-1.9.1` the full 19,456-record index has 56 Frenzy, 12 Endurance
and 51 Power producers for `charge:<type>:available`. The reverse indexes contain
63, 53 and 59 consumers respectively. They count rule entries across all participating
families. Level-equivalent rows can share one effect. A producer may still require a
specific skill, event or threshold. Combat Frenzy into Barrage is checked by
[the real-catalog benchmarks](THEORYCRAFTING-BENCHMARKS.md).

## Boundaries

The rules retain current charge availability, source triggers, specified caps, and costs as evidence facts. They do not simulate stack count, probability, expiration, time-to-cap, event rate, enemy rarity, or sustainable loops. For example, an “additional charge” chance does not guarantee an extra charge, and a cooldown-limited source does not guarantee a charge on every cooldown window.

The mapper skips enemy-only charge rules instead of exposing them as player producers. Ally redirection is represented as a redirect rule and does not generate a player charge. It also leaves general text that lacks a charge type or a complete trigger unclassified. A supported charge rule is not proof that a skill can legally use the charge, that a relevant trigger happens often enough, or that a whole build is sustainable. Weapon, socket, support, passive allocation and skill eligibility remain separate checks.

Flask and Charm charge economy uses different pools and source wording. This module currently focuses its typed generation and spending grammar on Frenzy, Endurance and Power charges. It does not interpret every Flask or Charm modifier in the corpus.
