# Phase 3.4 source inventory

Generated from the pinned catalogs with `npm run poe2:audit-phase34 -- --write`.
Membership uses exact gem, definition, stat set, line and level coordinates in the hashed skills catalog. Read valuesById on that line or level, and costs and reservations on the level. Source shapes group similar text. Mechanical equivalence requires separate evidence.

| Inventory | Count |
| --- | ---: |
| gems | 1398 |
| definitions | 1695 |
| statSets | 1973 |
| levels | 48587 |
| skillOccurrences | 251925 |
| sourceShapes | 3293 |
| unresolvedFamilies | 44 |
| bases | 1870 |
| uniques | 490 |
| mods | 3108 |
| nodes | 5592 |
| augmentIdentities | 318 |
| itemPassiveOccurrences | 12283 |
| additionalSourceRecords | 6644 |
| itemVariants | 568 |
| variantLines | 3410 |
| variantsAlsoInDefault | 2786 |
| additional/explicit | 2399 |
| additional/missing-base-or-parent | 3481 |
| original/runtime-nonpersistent | 680 |
| original/support-only | 1528 |
| additional/support-base | 33 |
| original/explicit | 568 |
| original/socket-configured | 80 |
| original/unresolved | 680 |
| original/proxy-parent-accounted | 80 |
| additional/missing-context | 400 |

## Original Spirit grants

| Grant | Owner references | Levels | Missing base |
| --- | --- | ---: | ---: |
| MetaDeadeyeMarksPlayer | tree/59913 | 40 | 40 |
| MetaCastOnBlockPlayer | mod/UniqueGrantsCastOnBlock1 | 40 | 40 |
| MetaCastOnCharmUsePlayer | mod/UniqueGrantsCastOnCharmUseSkill1 | 40 | 40 |
| MetaCastCurseOnBlockPlayer | mod/UniqueGrantsCastCurseOnBlock1 | 40 | 40 |
| DemonMagusPlayer | tree/13174 | 40 | 40 |
| CulturalBannerEzomytePlayer | tree/36189/variant/55212 | 40 | 40 |
| MetaCastFireSpellOnHitPlayer | tree/22541 | 40 | 40 |
| CulturalBannerKalguurPlayer | tree/36189/variant/4106 | 40 | 40 |
| CulturalBannerKaruiPlayer | tree/36189/variant/21650 | 40 | 40 |
| ChayulaClonePlayer | tree/18826 | 40 | 40 |
| CulturalBannerMarakethPlayer | tree/36189/variant/20710 | 40 | 40 |
| MetaMirageDeadeyePlayer | tree/5817 | 40 | 40 |
| MetaSpellslingerPlayer | mod/ConquerorsAmuletSpellslinger1, base/Metadata/Items/Weapons/OneHandWeapons/Wands/FourWand13 | 40 | 40 |
| SpiritVesselPlayer | mod/UniqueSpiritVesselSkill1 | 40 | 40 |
| SquireCompanionPlayer | tree/52006 | 40 | 40 |
| MetaCastLightningSpellOnHitPlayer | mod/UniqueGrantsCastLightningSpellOnHit1 | 40 | 40 |
| CulturalBannerVaalPlayer | tree/36189/variant/44073 | 40 | 40 |

## Additional missing bases or parent relationships

A shared grant may expose several stat sets. Do not sum their costs. The [full table](phase34-spirit.json) lists raw field locations, owners and links for every row.

| Grant | Set | Scope | Rows |
| --- | --- | --- | ---: |
| AlignFatePlayer | AlignFatePlayer | selected group or parent | 40 |
| ArcticTombPlayer | ArcticTombPlayer | selected group or parent | 40 |
| AzmerianSwarmPlayer | AzmerianSwarmPlayer | selected group or parent | 40 |
| SummonAzmerianWolfPlayer | SummonAzmerianWolfPlayer | selected companion | 40 |
| BastionOfLightPlayer | BastionOfLightPlayer | selected group or parent | 40 |
| BeetleSwarmPlayer | BeetleSwarmPlayer | selected group or parent | 40 |
| BlackPowderBlitzReservationPlayer | BlackPowderBlitzReservationPlayer | selected group or parent | 40 |
| BloodBoilPlayer | BloodBoilPlayer | selected group or parent | 40 |
| WeaponmasterBloodLossReservationPlayer | WeaponmasterBloodLossReservationPlayer | selected group or parent | 40 |
| LeechBearerPlayer | LeechBearerPlayer | selected group or parent | 40 |
| HyenaCacklePlayer | HyenaCacklePlayer | selected companion | 40 |
| CadigansMasterworkPlayer | CadigansMasterworkPlayer | selected group or parent | 40 |
| ChargedflameReservationPlayer | ChargedflameReservationPlayer | selected group or parent | 40 |
| SummonBeastPlayer | SummonBeastPlayer | selected companion | 40 |
| CracklingPalmPlayer | CracklingPalmPlayer | selected group or parent | 40 |
| CracklingPalmPlayer | CracklingPalmBoltPlayer | selected group or parent | 40 |
| DancingMiragesPlayer | DancingMiragesPlayer | selected group or parent | 40 |
| DisciplinePlayer | DisciplinePlayer | selected group or parent | 40 |
| BloodHarvestReservationPlayer | BloodHarvestReservationPlayer | selected group or parent | 40 |
| FlamewalkerPlayer | FlamewalkerPlayer | selected group or parent | 40 |
| FrostflameReservationPlayer | FrostfireReservationPlayer | selected group or parent | 40 |
| FulminationPlayer | FulminationPlayer | selected group or parent | 40 |
| FuturePastPlayer | FuturePastPlayer | selected group or parent | 40 |
| GelidPalmPlayer | GelidPalmPlayer | selected group or parent | 40 |
| GelidPalmPlayer | GelidPalmBoltPlayer | selected group or parent | 40 |
| GrimFeastPlayer | GrimFeastPlayer | selected group or parent | 1 |
| HarbingerOfMadnessPlayer | HarbingerOfMadnessPlayer | selected group or parent | 40 |
| HeartOfIcePlayer | HeartOfIcePlayer | selected group or parent | 40 |
| UniqueHeraldOfAshPlayer | UniqueHeraldOfAshPlayer | selected group or parent | 40 |
| UniqueHeraldOfAshPlayer | UniqueHeraldOfAshOnKillPlayer | selected group or parent | 40 |
| HeraldOfChayulaPlayer | HeraldOfChayulaPlayer | selected group or parent | 40 |
| HeraldOfChayulaPlayer | HeraldOfChayulaExplosionPlayer | selected group or parent | 40 |
| UniqueHeraldOfIcePlayer | UniqueHeraldOfIcePlayer | selected group or parent | 40 |
| UniqueHeraldOfIcePlayer | UniqueHeraldOfIceOnKillPlayer | selected group or parent | 40 |
| UniqueAtziriHeraldPlayer | UniqueAtziriHeraldPlayer | selected group or parent | 40 |
| UniqueAtziriHeraldPlayer | UniqueAtziriHeraldExplosionPlayer | selected group or parent | 40 |
| UniqueHeraldOfThunderPlayer | UniqueHeraldOfThunderPlayer | selected group or parent | 40 |
| UniqueHeraldOfThunderPlayer | UniqueHeraldOfThunderOnKillPlayer | selected group or parent | 40 |
| HollowFocusPlayer | HollowFocusPlayer | selected group or parent | 40 |
| HollowFocusPlayer | HollowFocusNovaPlayer | selected group or parent | 40 |
| IdleHandsPlayer | IdleHandsPlayer | selected group or parent | 40 |
| ImpurityPlayer | ImpurityPlayer | selected group or parent | 40 |
| IntoTheBreachPlayer | IntoTheBreachPlayer | selected group or parent | 40 |
| SummonSandDjinnPlayer | SummonSandDjinnPlayer | selected group or parent | 40 |
| CorpseBeetlesPlayer | CorpseBeetlesPlayer | selected group or parent | 40 |
| LifeRemnantsPlayer | LifeRemnantsPlayer | selected group or parent | 40 |
| LightlessStalkerPlayer | LightlessStalkerPlayer | selected group or parent | 40 |
| LightlessStalkerEyeSummonPlayer | LightlessStalkerPhantasmalEyeSummonPlayer | selected group or parent | 40 |
| MalicePlayer | MalicePlayer | selected group or parent | 40 |
| ManifestWeaponPlayer | ManifestWeaponPlayer | selected companion | 40 |
| MidnightStarPlayer | MidnightStarPlayer | selected group or parent | 40 |
| MidnightStarPlayer | MidnightStarIceCrystalDetonate | selected group or parent | 40 |
| MirrorOfRefractionPlayer | MirrorOfRefractionPlayer | selected group or parent | 40 |
| SummonMistRavenPlayer | SummonMistRavenPlayer | selected companion | 40 |
| SummonWaterDjinnPlayer | SummonWaterDjinnPlayer | selected group or parent | 40 |
| OakswornFlamePlayer | OakswornFlamePlayer | selected group or parent | 40 |
| PowerLeylinesPlayer | PowerLeylinesPlayer | selected group or parent | 40 |
| PurityOfFirePlayer | PurityOfFirePlayer | selected group or parent | 40 |
| PurityOfIcePlayer | PurityOfIcePlayer | selected group or parent | 40 |
| PurityOfLightningPlayer | PurityOfLightningPlayer | selected group or parent | 40 |
| PyromanticPactPlayer | PyromanticPactPlayer | selected group or parent | 40 |
| QueensProcessionReservationPlayer | QueensProcessionReservationPlayer | selected group or parent | 40 |
| RadiancePlayer | RadiancePlayer | selected group or parent | 40 |
| SummonFireDjinnPlayer | SummonFireDjinnPlayer | selected group or parent | 40 |
| SanguineRevelryPlayer | SanguineRevelryPlayer | selected group or parent | 40 |
| ScapegoatPlayer | ScapegoatPlayer | selected group or parent | 40 |
| SerpentBearerPlayer | SerpentBearerPlayer | selected group or parent | 40 |
| ShadowIllusionPlayer | ShadowIllusionPlayer | selected group or parent | 40 |
| SirensScalesPlayer | SirensScalesPlayer | selected group or parent | 40 |
| SorceryWardPlayer | SorceryWardPlayer | selected group or parent | 40 |
| SoulCrystalPlayer | SoulCrystalPlayer | selected companion | 40 |
| SummonSpiralingConspiracyPlayer | SummonSpiralingConspiracyPlayer | selected group or parent | 40 |
| SummonSpiritOfNgamahuPlayer | SummonSpiritOfNgamahuPlayer | selected group or parent | 40 |
| StoneWardPlayer | StoneWardPlayer | selected group or parent | 40 |
| ByrnabasColdPlayer | ByrnabasColdPlayer | selected group or parent | 40 |
| ByrnabasLightningPlayer | ByrnabasLightningPlayer | selected group or parent | 40 |
| SummonInfernalHoundPlayer | SummonInfernalHoundPlayer | selected group or parent | 40 |
| SupportingFirePlayer | SupportingFirePlayer | selected group or parent | 40 |
| TemporalRiftPlayer | TemporalRiftPlayer | selected group or parent | 40 |
| TransiencePlayer | TransiencePlayer | selected group or parent | 40 |
| VirtuousBarrierPlayer | VirtuousBarrierPlayer | selected group or parent | 40 |
| VoidIllusionPlayer | VoidIllusionPlayer | selected group or parent | 40 |
| WarmthPlayer | WarmthPlayer | selected group or parent | 40 |
| WerewolfPackPlayer | WerewolfPackPlayer | selected companion | 40 |
| WildProtectorPlayer | WildProtectorPlayer | selected companion | 40 |
| AncientGiftsPlayer | AncientGiftsPlayer | selected group or parent | 40 |
| UniqueWitheringPresencePlayer | UniqueWitheringPresencePlayer | selected group or parent | 40 |
| UniqueWitheringPresencePlayer | UniqueWitheringPresencePlayer | selected group or parent | 40 |

## Largest open source shapes

| Source tuple | Section | Open occurrences |
| --- | --- | ---: |
| display_fake_attack_hit_gas_poison | static | 200 |
| display_skill_reserves_in_all_weapon_sets | static | 160 |
| quality_display_mana_tempest_is_gem | static | 120 |
| cannot_heavy_stun | static | 40 |
| skill_minimum_use_time_ms | static | 40 |
| base_reservation_efficiency_+% | alternate-quality | 40 |
| viper_strike_on_first_hit_from_stealth_empower_the_next_X_melee_attacks_to_trigger_poison_nova | level | 40 |
| number_of_additional_poison_stacks_while_dual_wielding | static | 40 |
| display_fake_attack_hit_poison | static | 40 |
| enduring_legacy_base_spirit_reservation_per_socketed_banner | static | 40 |
| shattering_spite_%_of_presence_radius | static | 40 |
| blasphemy_base_spirit_reservation_per_socketed_curse | static | 40 |
| display_fake_attack_hit_chill | static | 40 |
| display_fake_attack_hit_ignite | static | 40 |
| skill_grant_X_endurance_charges_against_normal_and_magic_monsters, skill_grant_X_endurance_charges_against_rare_monsters, skill_grant_X_endurance_charges_against_unique_monsters | static | 40 |
| breach_flame_spawn_radius | static | 40 |
| display_fake_attack_hit_gas_poison | static | 40 |
| base_knockback_distance | static | 40 |
| viper_bite_expected_ailment_threshold_%_poison_damage_to_create_serpent | static | 40 |
| breach_flame_spawn_radius | static | 40 |
