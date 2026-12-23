import type { ModRecord } from './engine.ts';

export const ESSENCE_SPECIAL_MODS: readonly ModRecord[] = Object.freeze([
  {
    "id": "EssenceIncreasedLifePercent1",
    "name": "Essences",
    "text": "(8-10)% increased maximum Life",
    "domain": "item",
    "affixType": "prefix",
    "groups": [
      "MaximumLifeIncreasePercent"
    ],
    "tags": [
      "resource",
      "life"
    ],
    "requiredLevel": 72,
    "spawnWeights": [
      {
        "tag": "default",
        "weight": 0
      }
    ],
    "levelRange": null,
    "tier": null,
    "stats": [
      {
        "id": "maximum_life_+%",
        "max": 10,
        "min": 8
      }
    ],
    "sourceRecord": {
      "adds_tags": [],
      "domain": "item",
      "generation_type": "prefix",
      "generation_weights": [],
      "grants_effects": [],
      "groups": [
        "MaximumLifeIncreasePercent"
      ],
      "implicit_tags": [
        "resource",
        "life"
      ],
      "is_essence_only": null,
      "name": "Essences",
      "required_level": 72,
      "spawn_weights": [
        {
          "tag": "default",
          "weight": 0
        }
      ],
      "stats": [
        {
          "id": "maximum_life_+%",
          "max": 10,
          "min": 8
        }
      ],
      "text": "(8-10)% increased maximum Life",
      "type": "MaximumLifeIncreasePercent",
      "gold_value": null,
      "grants_skill_gems": []
    }
  },
  {
    "id": "EssenceIncreasedManaPercent1",
    "name": "Essences",
    "text": "(4-6)% increased maximum Mana",
    "domain": "item",
    "affixType": "prefix",
    "groups": [
      "MaximumManaIncreasePercent"
    ],
    "tags": [
      "resource",
      "mana"
    ],
    "requiredLevel": 72,
    "spawnWeights": [
      {
        "tag": "default",
        "weight": 0
      }
    ],
    "levelRange": null,
    "tier": null,
    "stats": [
      {
        "id": "maximum_mana_+%",
        "max": 6,
        "min": 4
      }
    ],
    "sourceRecord": {
      "adds_tags": [],
      "domain": "item",
      "generation_type": "prefix",
      "generation_weights": [],
      "grants_effects": [],
      "groups": [
        "MaximumManaIncreasePercent"
      ],
      "implicit_tags": [
        "resource",
        "mana"
      ],
      "is_essence_only": null,
      "name": "Essences",
      "required_level": 72,
      "spawn_weights": [
        {
          "tag": "default",
          "weight": 0
        }
      ],
      "stats": [
        {
          "id": "maximum_mana_+%",
          "max": 6,
          "min": 4
        }
      ],
      "text": "(4-6)% increased maximum Mana",
      "type": "MaximumManaIncreasePercent",
      "gold_value": null,
      "grants_skill_gems": []
    }
  },
  {
    "id": "EssenceGlobalDefences1",
    "name": "Essences",
    "text": "(20-30)% increased Global [Armour], [Evasion] and [EnergyShield|Energy Shield]",
    "domain": "item",
    "affixType": "prefix",
    "groups": [
      "AllDefences"
    ],
    "tags": [
      "defences"
    ],
    "requiredLevel": 72,
    "spawnWeights": [
      {
        "tag": "default",
        "weight": 0
      }
    ],
    "levelRange": null,
    "tier": null,
    "stats": [
      {
        "id": "global_armour_evasion_energy_shield_+%",
        "max": 30,
        "min": 20
      }
    ],
    "sourceRecord": {
      "adds_tags": [],
      "domain": "item",
      "generation_type": "prefix",
      "generation_weights": [],
      "grants_effects": [],
      "groups": [
        "AllDefences"
      ],
      "implicit_tags": [
        "defences"
      ],
      "is_essence_only": null,
      "name": "Essences",
      "required_level": 72,
      "spawn_weights": [
        {
          "tag": "default",
          "weight": 0
        }
      ],
      "stats": [
        {
          "id": "global_armour_evasion_energy_shield_+%",
          "max": 30,
          "min": 20
        }
      ],
      "text": "(20-30)% increased Global [Armour], [Evasion] and [EnergyShield|Energy Shield]",
      "type": "AllDefences",
      "gold_value": null,
      "grants_skill_gems": []
    }
  },
  {
    "id": "EssenceDamageasExtraPhysical1",
    "name": "Essences",
    "text": "[Gain] (15-20)% of Damage as Extra [Physical] Damage",
    "domain": "item",
    "affixType": "prefix",
    "groups": [
      "MartialWeaponGainedDamage"
    ],
    "tags": [
      "physical_damage",
      "damage",
      "physical"
    ],
    "requiredLevel": 72,
    "spawnWeights": [
      {
        "tag": "default",
        "weight": 0
      }
    ],
    "levelRange": null,
    "tier": null,
    "stats": [
      {
        "id": "non_skill_base_all_damage_%_to_gain_as_physical",
        "max": 20,
        "min": 15
      }
    ],
    "sourceRecord": {
      "adds_tags": [],
      "domain": "item",
      "generation_type": "prefix",
      "generation_weights": [],
      "grants_effects": [],
      "groups": [
        "MartialWeaponGainedDamage"
      ],
      "implicit_tags": [
        "physical_damage",
        "damage",
        "physical"
      ],
      "is_essence_only": null,
      "name": "Essences",
      "required_level": 72,
      "spawn_weights": [
        {
          "tag": "default",
          "weight": 0
        }
      ],
      "stats": [
        {
          "id": "non_skill_base_all_damage_%_to_gain_as_physical",
          "max": 20,
          "min": 15
        }
      ],
      "text": "[Gain] (15-20)% of Damage as Extra [Physical] Damage",
      "type": "DamageasExtraPhysical",
      "gold_value": null,
      "grants_skill_gems": []
    }
  },
  {
    "id": "EssenceDamageasExtraPhysical2H",
    "name": "Essences",
    "text": "[Gain] (25-33)% of Damage as Extra [Physical] Damage",
    "domain": "item",
    "affixType": "prefix",
    "groups": [
      "MartialWeaponGainedDamage"
    ],
    "tags": [
      "physical_damage",
      "damage",
      "physical"
    ],
    "requiredLevel": 72,
    "spawnWeights": [
      {
        "tag": "default",
        "weight": 0
      }
    ],
    "levelRange": null,
    "tier": null,
    "stats": [
      {
        "id": "non_skill_base_all_damage_%_to_gain_as_physical",
        "max": 33,
        "min": 25
      }
    ],
    "sourceRecord": {
      "adds_tags": [],
      "domain": "item",
      "generation_type": "prefix",
      "generation_weights": [],
      "grants_effects": [],
      "groups": [
        "MartialWeaponGainedDamage"
      ],
      "implicit_tags": [
        "physical_damage",
        "damage",
        "physical"
      ],
      "is_essence_only": null,
      "name": "Essences",
      "required_level": 72,
      "spawn_weights": [
        {
          "tag": "default",
          "weight": 0
        }
      ],
      "stats": [
        {
          "id": "non_skill_base_all_damage_%_to_gain_as_physical",
          "max": 33,
          "min": 25
        }
      ],
      "text": "[Gain] (25-33)% of Damage as Extra [Physical] Damage",
      "type": "DamageasExtraPhysical",
      "gold_value": null,
      "grants_skill_gems": []
    }
  },
  {
    "id": "EssenceDamageasExtraFire1",
    "name": "Essences",
    "text": "[Gain] (15-20)% of Damage as Extra [Fire] Damage",
    "domain": "item",
    "affixType": "prefix",
    "groups": [
      "MartialWeaponGainedDamage"
    ],
    "tags": [
      "elemental_damage",
      "damage",
      "elemental",
      "fire"
    ],
    "requiredLevel": 72,
    "spawnWeights": [
      {
        "tag": "default",
        "weight": 0
      }
    ],
    "levelRange": null,
    "tier": null,
    "stats": [
      {
        "id": "non_skill_base_all_damage_%_to_gain_as_fire",
        "max": 20,
        "min": 15
      }
    ],
    "sourceRecord": {
      "adds_tags": [],
      "domain": "item",
      "generation_type": "prefix",
      "generation_weights": [],
      "grants_effects": [],
      "groups": [
        "MartialWeaponGainedDamage"
      ],
      "implicit_tags": [
        "elemental_damage",
        "damage",
        "elemental",
        "fire"
      ],
      "is_essence_only": null,
      "name": "Essences",
      "required_level": 72,
      "spawn_weights": [
        {
          "tag": "default",
          "weight": 0
        }
      ],
      "stats": [
        {
          "id": "non_skill_base_all_damage_%_to_gain_as_fire",
          "max": 20,
          "min": 15
        }
      ],
      "text": "[Gain] (15-20)% of Damage as Extra [Fire] Damage",
      "type": "DamageasExtraFire",
      "gold_value": null,
      "grants_skill_gems": []
    }
  },
  {
    "id": "EssenceDamageasExtraFire2H",
    "name": "Essences",
    "text": "[Gain] (25-33)% of Damage as Extra [Fire] Damage",
    "domain": "item",
    "affixType": "prefix",
    "groups": [
      "MartialWeaponGainedDamage"
    ],
    "tags": [
      "elemental_damage",
      "damage",
      "elemental",
      "fire"
    ],
    "requiredLevel": 72,
    "spawnWeights": [
      {
        "tag": "default",
        "weight": 0
      }
    ],
    "levelRange": null,
    "tier": null,
    "stats": [
      {
        "id": "non_skill_base_all_damage_%_to_gain_as_fire",
        "max": 33,
        "min": 25
      }
    ],
    "sourceRecord": {
      "adds_tags": [],
      "domain": "item",
      "generation_type": "prefix",
      "generation_weights": [],
      "grants_effects": [],
      "groups": [
        "MartialWeaponGainedDamage"
      ],
      "implicit_tags": [
        "elemental_damage",
        "damage",
        "elemental",
        "fire"
      ],
      "is_essence_only": null,
      "name": "Essences",
      "required_level": 72,
      "spawn_weights": [
        {
          "tag": "default",
          "weight": 0
        }
      ],
      "stats": [
        {
          "id": "non_skill_base_all_damage_%_to_gain_as_fire",
          "max": 33,
          "min": 25
        }
      ],
      "text": "[Gain] (25-33)% of Damage as Extra [Fire] Damage",
      "type": "DamageasExtraFire",
      "gold_value": null,
      "grants_skill_gems": []
    }
  },
  {
    "id": "EssenceDamageasExtraCold1",
    "name": "Essences",
    "text": "[Gain] (15-20)% of Damage as Extra [Cold] Damage",
    "domain": "item",
    "affixType": "prefix",
    "groups": [
      "MartialWeaponGainedDamage"
    ],
    "tags": [
      "elemental_damage",
      "damage",
      "elemental",
      "cold"
    ],
    "requiredLevel": 72,
    "spawnWeights": [
      {
        "tag": "default",
        "weight": 0
      }
    ],
    "levelRange": null,
    "tier": null,
    "stats": [
      {
        "id": "non_skill_base_all_damage_%_to_gain_as_cold",
        "max": 20,
        "min": 15
      }
    ],
    "sourceRecord": {
      "adds_tags": [],
      "domain": "item",
      "generation_type": "prefix",
      "generation_weights": [],
      "grants_effects": [],
      "groups": [
        "MartialWeaponGainedDamage"
      ],
      "implicit_tags": [
        "elemental_damage",
        "damage",
        "elemental",
        "cold"
      ],
      "is_essence_only": null,
      "name": "Essences",
      "required_level": 72,
      "spawn_weights": [
        {
          "tag": "default",
          "weight": 0
        }
      ],
      "stats": [
        {
          "id": "non_skill_base_all_damage_%_to_gain_as_cold",
          "max": 20,
          "min": 15
        }
      ],
      "text": "[Gain] (15-20)% of Damage as Extra [Cold] Damage",
      "type": "DamageasExtraCold",
      "gold_value": null,
      "grants_skill_gems": []
    }
  },
  {
    "id": "EssenceDamageasExtraCold2H",
    "name": "Essences",
    "text": "[Gain] (25-33)% of Damage as Extra [Cold] Damage",
    "domain": "item",
    "affixType": "prefix",
    "groups": [
      "MartialWeaponGainedDamage"
    ],
    "tags": [
      "elemental_damage",
      "damage",
      "elemental",
      "cold"
    ],
    "requiredLevel": 72,
    "spawnWeights": [
      {
        "tag": "default",
        "weight": 0
      }
    ],
    "levelRange": null,
    "tier": null,
    "stats": [
      {
        "id": "non_skill_base_all_damage_%_to_gain_as_cold",
        "max": 33,
        "min": 25
      }
    ],
    "sourceRecord": {
      "adds_tags": [],
      "domain": "item",
      "generation_type": "prefix",
      "generation_weights": [],
      "grants_effects": [],
      "groups": [
        "MartialWeaponGainedDamage"
      ],
      "implicit_tags": [
        "elemental_damage",
        "damage",
        "elemental",
        "cold"
      ],
      "is_essence_only": null,
      "name": "Essences",
      "required_level": 72,
      "spawn_weights": [
        {
          "tag": "default",
          "weight": 0
        }
      ],
      "stats": [
        {
          "id": "non_skill_base_all_damage_%_to_gain_as_cold",
          "max": 33,
          "min": 25
        }
      ],
      "text": "[Gain] (25-33)% of Damage as Extra [Cold] Damage",
      "type": "DamageasExtraCold",
      "gold_value": null,
      "grants_skill_gems": []
    }
  },
  {
    "id": "EssenceDamageasExtraLightning1",
    "name": "Essences",
    "text": "[Gain] (15-20)% of Damage as Extra [Lightning] Damage",
    "domain": "item",
    "affixType": "prefix",
    "groups": [
      "MartialWeaponGainedDamage"
    ],
    "tags": [
      "elemental_damage",
      "damage",
      "elemental",
      "lightning"
    ],
    "requiredLevel": 72,
    "spawnWeights": [
      {
        "tag": "default",
        "weight": 0
      }
    ],
    "levelRange": null,
    "tier": null,
    "stats": [
      {
        "id": "non_skill_base_all_damage_%_to_gain_as_lightning",
        "max": 20,
        "min": 15
      }
    ],
    "sourceRecord": {
      "adds_tags": [],
      "domain": "item",
      "generation_type": "prefix",
      "generation_weights": [],
      "grants_effects": [],
      "groups": [
        "MartialWeaponGainedDamage"
      ],
      "implicit_tags": [
        "elemental_damage",
        "damage",
        "elemental",
        "lightning"
      ],
      "is_essence_only": null,
      "name": "Essences",
      "required_level": 72,
      "spawn_weights": [
        {
          "tag": "default",
          "weight": 0
        }
      ],
      "stats": [
        {
          "id": "non_skill_base_all_damage_%_to_gain_as_lightning",
          "max": 20,
          "min": 15
        }
      ],
      "text": "[Gain] (15-20)% of Damage as Extra [Lightning] Damage",
      "type": "DamageasExtraLightning",
      "gold_value": null,
      "grants_skill_gems": []
    }
  },
  {
    "id": "EssenceDamageasExtraLightning2H",
    "name": "Essences",
    "text": "[Gain] (25-33)% of Damage as Extra [Lightning] Damage",
    "domain": "item",
    "affixType": "prefix",
    "groups": [
      "MartialWeaponGainedDamage"
    ],
    "tags": [
      "elemental_damage",
      "damage",
      "elemental",
      "lightning"
    ],
    "requiredLevel": 72,
    "spawnWeights": [
      {
        "tag": "default",
        "weight": 0
      }
    ],
    "levelRange": null,
    "tier": null,
    "stats": [
      {
        "id": "non_skill_base_all_damage_%_to_gain_as_lightning",
        "max": 33,
        "min": 25
      }
    ],
    "sourceRecord": {
      "adds_tags": [],
      "domain": "item",
      "generation_type": "prefix",
      "generation_weights": [],
      "grants_effects": [],
      "groups": [
        "MartialWeaponGainedDamage"
      ],
      "implicit_tags": [
        "elemental_damage",
        "damage",
        "elemental",
        "lightning"
      ],
      "is_essence_only": null,
      "name": "Essences",
      "required_level": 72,
      "spawn_weights": [
        {
          "tag": "default",
          "weight": 0
        }
      ],
      "stats": [
        {
          "id": "non_skill_base_all_damage_%_to_gain_as_lightning",
          "max": 33,
          "min": 25
        }
      ],
      "text": "[Gain] (25-33)% of Damage as Extra [Lightning] Damage",
      "type": "DamageasExtraLightning",
      "gold_value": null,
      "grants_skill_gems": []
    }
  },
  {
    "id": "EssencePhysicalDamageTakenAsChaos1",
    "name": "Essences",
    "text": "(10-15)% of Physical Damage from Hits taken as Chaos Damage",
    "domain": "item",
    "affixType": "prefix",
    "groups": [
      "PhysicalDamageTakenAsChaos"
    ],
    "tags": [
      "physical",
      "chaos"
    ],
    "requiredLevel": 72,
    "spawnWeights": [
      {
        "tag": "default",
        "weight": 0
      }
    ],
    "levelRange": null,
    "tier": null,
    "stats": [
      {
        "id": "physical_damage_taken_%_as_chaos",
        "max": 15,
        "min": 10
      }
    ],
    "sourceRecord": {
      "adds_tags": [],
      "domain": "item",
      "generation_type": "prefix",
      "generation_weights": [],
      "grants_effects": [],
      "groups": [
        "PhysicalDamageTakenAsChaos"
      ],
      "implicit_tags": [
        "physical",
        "chaos"
      ],
      "is_essence_only": null,
      "name": "Essences",
      "required_level": 72,
      "spawn_weights": [
        {
          "tag": "default",
          "weight": 0
        }
      ],
      "stats": [
        {
          "id": "physical_damage_taken_%_as_chaos",
          "max": 15,
          "min": 10
        }
      ],
      "text": "(10-15)% of Physical Damage from Hits taken as Chaos Damage",
      "type": "PhysicalDamageTakenAsChaos",
      "gold_value": null,
      "grants_skill_gems": []
    }
  },
  {
    "id": "EssenceAttackSkillLevel1H1",
    "name": "of the Essence",
    "text": "+2 to Level of all [Attack] Skills",
    "domain": "item",
    "affixType": "suffix",
    "groups": [
      "IncreaseSocketedGemLevel"
    ],
    "tags": [
      "attack"
    ],
    "requiredLevel": 72,
    "spawnWeights": [
      {
        "tag": "default",
        "weight": 0
      }
    ],
    "levelRange": null,
    "tier": null,
    "stats": [
      {
        "id": "attack_skill_gem_level_+",
        "max": 2,
        "min": 2
      }
    ],
    "sourceRecord": {
      "adds_tags": [],
      "domain": "item",
      "generation_type": "suffix",
      "generation_weights": [],
      "grants_effects": [],
      "groups": [
        "IncreaseSocketedGemLevel"
      ],
      "implicit_tags": [
        "attack"
      ],
      "is_essence_only": null,
      "name": "of the Essence",
      "required_level": 72,
      "spawn_weights": [
        {
          "tag": "default",
          "weight": 0
        }
      ],
      "stats": [
        {
          "id": "attack_skill_gem_level_+",
          "max": 2,
          "min": 2
        }
      ],
      "text": "+2 to Level of all [Attack] Skills",
      "type": "EssenceAttackSkillLevel",
      "gold_value": null,
      "grants_skill_gems": []
    }
  },
  {
    "id": "EssenceAttackSkillLevel2H1",
    "name": "of the Essence",
    "text": "+3 to Level of all [Attack] Skills",
    "domain": "item",
    "affixType": "suffix",
    "groups": [
      "IncreaseSocketedGemLevel"
    ],
    "tags": [
      "attack"
    ],
    "requiredLevel": 72,
    "spawnWeights": [
      {
        "tag": "default",
        "weight": 0
      }
    ],
    "levelRange": null,
    "tier": null,
    "stats": [
      {
        "id": "attack_skill_gem_level_+",
        "max": 3,
        "min": 3
      }
    ],
    "sourceRecord": {
      "adds_tags": [],
      "domain": "item",
      "generation_type": "suffix",
      "generation_weights": [],
      "grants_effects": [],
      "groups": [
        "IncreaseSocketedGemLevel"
      ],
      "implicit_tags": [
        "attack"
      ],
      "is_essence_only": null,
      "name": "of the Essence",
      "required_level": 72,
      "spawn_weights": [
        {
          "tag": "default",
          "weight": 0
        }
      ],
      "stats": [
        {
          "id": "attack_skill_gem_level_+",
          "max": 3,
          "min": 3
        }
      ],
      "text": "+3 to Level of all [Attack] Skills",
      "type": "EssenceAttackSkillLevel",
      "gold_value": null,
      "grants_skill_gems": []
    }
  },
  {
    "id": "EssenceSpellSkillLevel1HPrefix1",
    "name": "Essences",
    "text": "+2 to Level of all [Spell|Spell] Skills",
    "domain": "item",
    "affixType": "prefix",
    "groups": [
      "IncreaseSocketedGemLevel"
    ],
    "tags": [
      "caster",
      "gem"
    ],
    "requiredLevel": 72,
    "spawnWeights": [
      {
        "tag": "default",
        "weight": 0
      }
    ],
    "levelRange": null,
    "tier": null,
    "stats": [
      {
        "id": "spell_skill_gem_level_+",
        "max": 2,
        "min": 2
      }
    ],
    "sourceRecord": {
      "adds_tags": [],
      "domain": "item",
      "generation_type": "prefix",
      "generation_weights": [],
      "grants_effects": [],
      "groups": [
        "IncreaseSocketedGemLevel"
      ],
      "implicit_tags": [
        "caster",
        "gem"
      ],
      "is_essence_only": null,
      "name": "Essences",
      "required_level": 72,
      "spawn_weights": [
        {
          "tag": "default",
          "weight": 0
        }
      ],
      "stats": [
        {
          "id": "spell_skill_gem_level_+",
          "max": 2,
          "min": 2
        }
      ],
      "text": "+2 to Level of all [Spell|Spell] Skills",
      "type": "EssenceSpellSkillLevel",
      "gold_value": null,
      "grants_skill_gems": []
    }
  },
  {
    "id": "EssenceSpellSkillLevel2HPrefix1",
    "name": "Essences",
    "text": "+3 to Level of all [Spell|Spell] Skills",
    "domain": "item",
    "affixType": "prefix",
    "groups": [
      "IncreaseSocketedGemLevel"
    ],
    "tags": [
      "caster",
      "gem"
    ],
    "requiredLevel": 72,
    "spawnWeights": [
      {
        "tag": "default",
        "weight": 0
      }
    ],
    "levelRange": null,
    "tier": null,
    "stats": [
      {
        "id": "spell_skill_gem_level_+",
        "max": 3,
        "min": 3
      }
    ],
    "sourceRecord": {
      "adds_tags": [],
      "domain": "item",
      "generation_type": "prefix",
      "generation_weights": [],
      "grants_effects": [],
      "groups": [
        "IncreaseSocketedGemLevel"
      ],
      "implicit_tags": [
        "caster",
        "gem"
      ],
      "is_essence_only": null,
      "name": "Essences",
      "required_level": 72,
      "spawn_weights": [
        {
          "tag": "default",
          "weight": 0
        }
      ],
      "stats": [
        {
          "id": "spell_skill_gem_level_+",
          "max": 3,
          "min": 3
        }
      ],
      "text": "+3 to Level of all [Spell|Spell] Skills",
      "type": "EssenceSpellSkillLevel",
      "gold_value": null,
      "grants_skill_gems": []
    }
  },
  {
    "id": "EssenceOnslaughtonKill1",
    "name": "of the Essence",
    "text": "(20-25)% chance to gain [Onslaught|Onslaught] on Killing [Hit|Hits] with this Weapon",
    "domain": "item",
    "affixType": "suffix",
    "groups": [
      "Onslaught"
    ],
    "tags": [
      "speed"
    ],
    "requiredLevel": 72,
    "spawnWeights": [
      {
        "tag": "default",
        "weight": 0
      }
    ],
    "levelRange": null,
    "tier": null,
    "stats": [
      {
        "id": "local_chance_to_gain_onslaught_on_killing_blow_%",
        "max": 25,
        "min": 20
      }
    ],
    "sourceRecord": {
      "adds_tags": [],
      "domain": "item",
      "generation_type": "suffix",
      "generation_weights": [],
      "grants_effects": [],
      "groups": [
        "Onslaught"
      ],
      "implicit_tags": [
        "speed"
      ],
      "is_essence_only": null,
      "name": "of the Essence",
      "required_level": 72,
      "spawn_weights": [
        {
          "tag": "default",
          "weight": 0
        }
      ],
      "stats": [
        {
          "id": "local_chance_to_gain_onslaught_on_killing_blow_%",
          "max": 25,
          "min": 20
        }
      ],
      "text": "(20-25)% chance to gain [Onslaught|Onslaught] on Killing [Hit|Hits] with this Weapon",
      "type": "EssenceOnslaughtonKill",
      "gold_value": null,
      "grants_skill_gems": []
    }
  },
  {
    "id": "EssencePercentStrength1",
    "name": "of the Essence",
    "text": "(7-10)% increased [Strength]",
    "domain": "item",
    "affixType": "suffix",
    "groups": [
      "PercentageStrength"
    ],
    "tags": [
      "attribute"
    ],
    "requiredLevel": 72,
    "spawnWeights": [
      {
        "tag": "default",
        "weight": 0
      }
    ],
    "levelRange": null,
    "tier": null,
    "stats": [
      {
        "id": "strength_+%",
        "max": 10,
        "min": 7
      }
    ],
    "sourceRecord": {
      "adds_tags": [],
      "domain": "item",
      "generation_type": "suffix",
      "generation_weights": [],
      "grants_effects": [],
      "groups": [
        "PercentageStrength"
      ],
      "implicit_tags": [
        "attribute"
      ],
      "is_essence_only": null,
      "name": "of the Essence",
      "required_level": 72,
      "spawn_weights": [
        {
          "tag": "default",
          "weight": 0
        }
      ],
      "stats": [
        {
          "id": "strength_+%",
          "max": 10,
          "min": 7
        }
      ],
      "text": "(7-10)% increased [Strength]",
      "type": "PercentageStrength",
      "gold_value": null,
      "grants_skill_gems": []
    }
  },
  {
    "id": "EssencePercentDexterity1",
    "name": "of the Essence",
    "text": "(7-10)% increased [Dexterity]",
    "domain": "item",
    "affixType": "suffix",
    "groups": [
      "PercentageDexterity"
    ],
    "tags": [
      "attribute"
    ],
    "requiredLevel": 72,
    "spawnWeights": [
      {
        "tag": "default",
        "weight": 0
      }
    ],
    "levelRange": null,
    "tier": null,
    "stats": [
      {
        "id": "dexterity_+%",
        "max": 10,
        "min": 7
      }
    ],
    "sourceRecord": {
      "adds_tags": [],
      "domain": "item",
      "generation_type": "suffix",
      "generation_weights": [],
      "grants_effects": [],
      "groups": [
        "PercentageDexterity"
      ],
      "implicit_tags": [
        "attribute"
      ],
      "is_essence_only": null,
      "name": "of the Essence",
      "required_level": 72,
      "spawn_weights": [
        {
          "tag": "default",
          "weight": 0
        }
      ],
      "stats": [
        {
          "id": "dexterity_+%",
          "max": 10,
          "min": 7
        }
      ],
      "text": "(7-10)% increased [Dexterity]",
      "type": "PercentageDexterity",
      "gold_value": null,
      "grants_skill_gems": []
    }
  },
  {
    "id": "EssencePercentIntelligence1",
    "name": "of the Essence",
    "text": "(7-10)% increased [Intelligence]",
    "domain": "item",
    "affixType": "suffix",
    "groups": [
      "PercentageIntelligence"
    ],
    "tags": [
      "attribute"
    ],
    "requiredLevel": 72,
    "spawnWeights": [
      {
        "tag": "default",
        "weight": 0
      }
    ],
    "levelRange": null,
    "tier": null,
    "stats": [
      {
        "id": "intelligence_+%",
        "max": 10,
        "min": 7
      }
    ],
    "sourceRecord": {
      "adds_tags": [],
      "domain": "item",
      "generation_type": "suffix",
      "generation_weights": [],
      "grants_effects": [],
      "groups": [
        "PercentageIntelligence"
      ],
      "implicit_tags": [
        "attribute"
      ],
      "is_essence_only": null,
      "name": "of the Essence",
      "required_level": 72,
      "spawn_weights": [
        {
          "tag": "default",
          "weight": 0
        }
      ],
      "stats": [
        {
          "id": "intelligence_+%",
          "max": 10,
          "min": 7
        }
      ],
      "text": "(7-10)% increased [Intelligence]",
      "type": "PercentageIntelligence",
      "gold_value": null,
      "grants_skill_gems": []
    }
  },
  {
    "id": "EssenceReducedCriticalDamageAgainstYou1",
    "name": "of the Essence",
    "text": "[Hit|Hits] against you have (40-50)% reduced [CriticalDamageBonus|Critical Damage Bonus]",
    "domain": "item",
    "affixType": "suffix",
    "groups": [
      "ReducedCriticalStrikeDamageTaken"
    ],
    "tags": [],
    "requiredLevel": 72,
    "spawnWeights": [
      {
        "tag": "default",
        "weight": 0
      }
    ],
    "levelRange": null,
    "tier": null,
    "stats": [
      {
        "id": "base_self_critical_strike_multiplier_-%",
        "max": 50,
        "min": 40
      }
    ],
    "sourceRecord": {
      "adds_tags": [],
      "domain": "item",
      "generation_type": "suffix",
      "generation_weights": [],
      "grants_effects": [],
      "groups": [
        "ReducedCriticalStrikeDamageTaken"
      ],
      "implicit_tags": [],
      "is_essence_only": null,
      "name": "of the Essence",
      "required_level": 72,
      "spawn_weights": [
        {
          "tag": "default",
          "weight": 0
        }
      ],
      "stats": [
        {
          "id": "base_self_critical_strike_multiplier_-%",
          "max": 50,
          "min": 40
        }
      ],
      "text": "[Hit|Hits] against you have (40-50)% reduced [CriticalDamageBonus|Critical Damage Bonus]",
      "type": "EssenceReducedCriticalDamageAgainstYou",
      "gold_value": null,
      "grants_skill_gems": []
    }
  },
  {
    "id": "EssenceFireRecoupLife1",
    "name": "of the Essence",
    "text": "(26-30)% of [Fire] Damage taken [Recoup|Recouped] as Life",
    "domain": "item",
    "affixType": "suffix",
    "groups": [
      "FireDamageTakenRecoupedAsLife"
    ],
    "tags": [
      "resource",
      "life",
      "elemental",
      "fire"
    ],
    "requiredLevel": 72,
    "spawnWeights": [
      {
        "tag": "default",
        "weight": 0
      }
    ],
    "levelRange": null,
    "tier": null,
    "stats": [
      {
        "id": "fire_damage_taken_goes_to_life_over_4_seconds_%",
        "max": 30,
        "min": 26
      }
    ],
    "sourceRecord": {
      "adds_tags": [],
      "domain": "item",
      "generation_type": "suffix",
      "generation_weights": [],
      "grants_effects": [],
      "groups": [
        "FireDamageTakenRecoupedAsLife"
      ],
      "implicit_tags": [
        "resource",
        "life",
        "elemental",
        "fire"
      ],
      "is_essence_only": null,
      "name": "of the Essence",
      "required_level": 72,
      "spawn_weights": [
        {
          "tag": "default",
          "weight": 0
        }
      ],
      "stats": [
        {
          "id": "fire_damage_taken_goes_to_life_over_4_seconds_%",
          "max": 30,
          "min": 26
        }
      ],
      "text": "(26-30)% of [Fire] Damage taken [Recoup|Recouped] as Life",
      "type": "EssenceFireRecoupLife",
      "gold_value": null,
      "grants_skill_gems": []
    }
  },
  {
    "id": "EssenceColdRecoupLife1",
    "name": "of the Essence",
    "text": "(26-30)% of [Cold] Damage taken [Recoup|Recouped] as Life",
    "domain": "item",
    "affixType": "suffix",
    "groups": [
      "ColdDamageTakenRecoupedAsLife"
    ],
    "tags": [
      "resource",
      "life",
      "elemental",
      "cold"
    ],
    "requiredLevel": 72,
    "spawnWeights": [
      {
        "tag": "default",
        "weight": 0
      }
    ],
    "levelRange": null,
    "tier": null,
    "stats": [
      {
        "id": "cold_damage_taken_goes_to_life_over_4_seconds_%",
        "max": 30,
        "min": 26
      }
    ],
    "sourceRecord": {
      "adds_tags": [],
      "domain": "item",
      "generation_type": "suffix",
      "generation_weights": [],
      "grants_effects": [],
      "groups": [
        "ColdDamageTakenRecoupedAsLife"
      ],
      "implicit_tags": [
        "resource",
        "life",
        "elemental",
        "cold"
      ],
      "is_essence_only": null,
      "name": "of the Essence",
      "required_level": 72,
      "spawn_weights": [
        {
          "tag": "default",
          "weight": 0
        }
      ],
      "stats": [
        {
          "id": "cold_damage_taken_goes_to_life_over_4_seconds_%",
          "max": 30,
          "min": 26
        }
      ],
      "text": "(26-30)% of [Cold] Damage taken [Recoup|Recouped] as Life",
      "type": "EssenceColdRecoupLife",
      "gold_value": null,
      "grants_skill_gems": []
    }
  },
  {
    "id": "EssenceLightningRecoupLife1",
    "name": "of the Essence",
    "text": "(26-30)% of [Lightning] Damage taken [Recoup|Recouped] as Life",
    "domain": "item",
    "affixType": "suffix",
    "groups": [
      "LightningDamageTakenRecoupedAsLife"
    ],
    "tags": [
      "resource",
      "life",
      "elemental",
      "lightning"
    ],
    "requiredLevel": 72,
    "spawnWeights": [
      {
        "tag": "default",
        "weight": 0
      }
    ],
    "levelRange": null,
    "tier": null,
    "stats": [
      {
        "id": "lightning_damage_taken_goes_to_life_over_4_seconds_%",
        "max": 30,
        "min": 26
      }
    ],
    "sourceRecord": {
      "adds_tags": [],
      "domain": "item",
      "generation_type": "suffix",
      "generation_weights": [],
      "grants_effects": [],
      "groups": [
        "LightningDamageTakenRecoupedAsLife"
      ],
      "implicit_tags": [
        "resource",
        "life",
        "elemental",
        "lightning"
      ],
      "is_essence_only": null,
      "name": "of the Essence",
      "required_level": 72,
      "spawn_weights": [
        {
          "tag": "default",
          "weight": 0
        }
      ],
      "stats": [
        {
          "id": "lightning_damage_taken_goes_to_life_over_4_seconds_%",
          "max": 30,
          "min": 26
        }
      ],
      "text": "(26-30)% of [Lightning] Damage taken [Recoup|Recouped] as Life",
      "type": "EssenceLightningRecoupLife",
      "gold_value": null,
      "grants_skill_gems": []
    }
  },
  {
    "id": "EssenceManaCostReduction",
    "name": "of the Essence",
    "text": "(18-20)% increased Mana Cost [Efficiency]",
    "domain": "item",
    "affixType": "suffix",
    "groups": [
      "ManaCostEfficiency"
    ],
    "tags": [
      "resource",
      "mana"
    ],
    "requiredLevel": 72,
    "spawnWeights": [
      {
        "tag": "default",
        "weight": 0
      }
    ],
    "levelRange": null,
    "tier": null,
    "stats": [
      {
        "id": "base_mana_cost_efficiency_+%",
        "max": 20,
        "min": 18
      }
    ],
    "sourceRecord": {
      "adds_tags": [],
      "domain": "item",
      "generation_type": "suffix",
      "generation_weights": [],
      "grants_effects": [],
      "groups": [
        "ManaCostEfficiency"
      ],
      "implicit_tags": [
        "resource",
        "mana"
      ],
      "is_essence_only": null,
      "name": "of the Essence",
      "required_level": 72,
      "spawn_weights": [
        {
          "tag": "default",
          "weight": 0
        }
      ],
      "stats": [
        {
          "id": "base_mana_cost_efficiency_+%",
          "max": 20,
          "min": 18
        }
      ],
      "text": "(18-20)% increased Mana Cost [Efficiency]",
      "type": "ManaCostEfficiency",
      "gold_value": null,
      "grants_skill_gems": []
    }
  },
  {
    "id": "EssenceManaCostReduction2H",
    "name": "of the Essence",
    "text": "(28-32)% increased Mana Cost [Efficiency]",
    "domain": "item",
    "affixType": "suffix",
    "groups": [
      "ManaCostEfficiency"
    ],
    "tags": [
      "resource",
      "mana"
    ],
    "requiredLevel": 72,
    "spawnWeights": [
      {
        "tag": "default",
        "weight": 0
      }
    ],
    "levelRange": null,
    "tier": null,
    "stats": [
      {
        "id": "base_mana_cost_efficiency_+%",
        "max": 32,
        "min": 28
      }
    ],
    "sourceRecord": {
      "adds_tags": [],
      "domain": "item",
      "generation_type": "suffix",
      "generation_weights": [],
      "grants_effects": [],
      "groups": [
        "ManaCostEfficiency"
      ],
      "implicit_tags": [
        "resource",
        "mana"
      ],
      "is_essence_only": null,
      "name": "of the Essence",
      "required_level": 72,
      "spawn_weights": [
        {
          "tag": "default",
          "weight": 0
        }
      ],
      "stats": [
        {
          "id": "base_mana_cost_efficiency_+%",
          "max": 32,
          "min": 28
        }
      ],
      "text": "(28-32)% increased Mana Cost [Efficiency]",
      "type": "ManaCostEfficiency",
      "gold_value": null,
      "grants_skill_gems": []
    }
  },
  {
    "id": "EssenceGoldDropped1",
    "name": "of the Essence",
    "text": "(10-15)% increased Quantity of Gold Dropped by Slain Enemies",
    "domain": "item",
    "affixType": "suffix",
    "groups": [
      "EssenceGoldDropped"
    ],
    "tags": [],
    "requiredLevel": 72,
    "spawnWeights": [
      {
        "tag": "default",
        "weight": 0
      }
    ],
    "levelRange": null,
    "tier": null,
    "stats": [
      {
        "id": "gold_+%_from_enemies",
        "max": 15,
        "min": 10
      }
    ],
    "sourceRecord": {
      "adds_tags": [],
      "domain": "item",
      "generation_type": "suffix",
      "generation_weights": [],
      "grants_effects": [],
      "groups": [
        "EssenceGoldDropped"
      ],
      "implicit_tags": [],
      "is_essence_only": null,
      "name": "of the Essence",
      "required_level": 72,
      "spawn_weights": [
        {
          "tag": "default",
          "weight": 0
        }
      ],
      "stats": [
        {
          "id": "gold_+%_from_enemies",
          "max": 15,
          "min": 10
        }
      ],
      "text": "(10-15)% increased Quantity of Gold Dropped by Slain Enemies",
      "type": "EssenceGoldDropped",
      "gold_value": null,
      "grants_skill_gems": []
    }
  },
  {
    "id": "EssenceAuraEffect1",
    "name": "of the Essence",
    "text": "[Aura] Skills have (15-20)% increased [BuffMagnitude|Magnitudes]",
    "domain": "item",
    "affixType": "suffix",
    "groups": [
      "AuraEffect"
    ],
    "tags": [],
    "requiredLevel": 72,
    "spawnWeights": [
      {
        "tag": "default",
        "weight": 0
      }
    ],
    "levelRange": null,
    "tier": null,
    "stats": [
      {
        "id": "aura_effect_+%",
        "max": 20,
        "min": 15
      }
    ],
    "sourceRecord": {
      "adds_tags": [],
      "domain": "item",
      "generation_type": "suffix",
      "generation_weights": [],
      "grants_effects": [],
      "groups": [
        "AuraEffect"
      ],
      "implicit_tags": [],
      "is_essence_only": null,
      "name": "of the Essence",
      "required_level": 72,
      "spawn_weights": [
        {
          "tag": "default",
          "weight": 0
        }
      ],
      "stats": [
        {
          "id": "aura_effect_+%",
          "max": 20,
          "min": 15
        }
      ],
      "text": "[Aura] Skills have (15-20)% increased [BuffMagnitude|Magnitudes]",
      "type": "EssenceAuraEffect",
      "gold_value": null,
      "grants_skill_gems": []
    }
  },
  {
    "id": "EssenceLocalRuneAndSoulCoreEffect1",
    "name": "of the Essence",
    "text": "60% increased effect of Socketed [Augment] Items",
    "domain": "item",
    "affixType": "suffix",
    "groups": [
      "SoulCore"
    ],
    "tags": [],
    "requiredLevel": 1,
    "spawnWeights": [
      {
        "tag": "default",
        "weight": 0
      }
    ],
    "levelRange": null,
    "tier": null,
    "stats": [
      {
        "id": "local_socketed_items_effect_+%",
        "max": 60,
        "min": 60
      }
    ],
    "sourceRecord": {
      "adds_tags": [],
      "domain": "item",
      "generation_type": "suffix",
      "generation_weights": [],
      "grants_effects": [],
      "groups": [
        "SoulCore"
      ],
      "implicit_tags": [],
      "is_essence_only": null,
      "name": "of the Essence",
      "required_level": 1,
      "spawn_weights": [
        {
          "tag": "default",
          "weight": 0
        }
      ],
      "stats": [
        {
          "id": "local_socketed_items_effect_+%",
          "max": 60,
          "min": 60
        }
      ],
      "text": "60% increased effect of Socketed [Augment] Items",
      "type": "LocalSocketItemsEffect",
      "gold_value": null,
      "grants_skill_gems": []
    }
  },
  {
    "id": "EssenceCorruptForTwoEnchantments1",
    "name": "of the Essence",
    "text": "On Corruption, Item gains two Enchantments",
    "domain": "item",
    "affixType": "suffix",
    "groups": [
      "CorruptionIntertactions"
    ],
    "tags": [],
    "requiredLevel": 1,
    "spawnWeights": [
      {
        "tag": "default",
        "weight": 0
      }
    ],
    "levelRange": null,
    "tier": null,
    "stats": [
      {
        "id": "local_force_corruption_outcome_two_enchants",
        "max": 1,
        "min": 1
      }
    ],
    "sourceRecord": {
      "adds_tags": [],
      "domain": "item",
      "generation_type": "suffix",
      "generation_weights": [],
      "grants_effects": [],
      "groups": [
        "CorruptionIntertactions"
      ],
      "implicit_tags": [],
      "is_essence_only": null,
      "name": "of the Essence",
      "required_level": 1,
      "spawn_weights": [
        {
          "tag": "default",
          "weight": 0
        }
      ],
      "stats": [
        {
          "id": "local_force_corruption_outcome_two_enchants",
          "max": 1,
          "min": 1
        }
      ],
      "text": "On Corruption, Item gains two Enchantments",
      "type": "CorruptForTwoEnchantments",
      "gold_value": null,
      "grants_skill_gems": []
    }
  },
  {
    "id": "EssenceAbyssPrefix",
    "name": "Abyssal",
    "text": "Bears the [MarkofAbyssalLord|Mark of the Abyssal Lord]",
    "domain": "item",
    "affixType": "prefix",
    "groups": [
      "EssenceAbyss"
    ],
    "tags": [],
    "requiredLevel": 1,
    "spawnWeights": [
      {
        "tag": "default",
        "weight": 0
      }
    ],
    "levelRange": null,
    "tier": null,
    "stats": [
      {
        "id": "essence_abyss_guaranteed_pick",
        "max": 1,
        "min": 1
      }
    ],
    "sourceRecord": {
      "adds_tags": [],
      "domain": "item",
      "generation_type": "prefix",
      "generation_weights": [],
      "grants_effects": [],
      "groups": [
        "EssenceAbyss"
      ],
      "implicit_tags": [],
      "is_essence_only": null,
      "name": "Abyssal",
      "required_level": 1,
      "spawn_weights": [
        {
          "tag": "default",
          "weight": 0
        }
      ],
      "stats": [
        {
          "id": "essence_abyss_guaranteed_pick",
          "max": 1,
          "min": 1
        }
      ],
      "text": "Bears the [MarkofAbyssalLord|Mark of the Abyssal Lord]",
      "type": "AbyssTargetMod",
      "gold_value": null,
      "grants_skill_gems": []
    }
  },
  {
    "id": "EssenceAbyssSuffix",
    "name": "of the Abyss",
    "text": "Bears the [MarkofAbyssalLord|Mark of the Abyssal Lord]",
    "domain": "item",
    "affixType": "suffix",
    "groups": [
      "EssenceAbyss"
    ],
    "tags": [],
    "requiredLevel": 1,
    "spawnWeights": [
      {
        "tag": "default",
        "weight": 0
      }
    ],
    "levelRange": null,
    "tier": null,
    "stats": [
      {
        "id": "essence_abyss_guaranteed_pick",
        "max": 1,
        "min": 1
      }
    ],
    "sourceRecord": {
      "adds_tags": [],
      "domain": "item",
      "generation_type": "suffix",
      "generation_weights": [],
      "grants_effects": [],
      "groups": [
        "EssenceAbyss"
      ],
      "implicit_tags": [],
      "is_essence_only": null,
      "name": "of the Abyss",
      "required_level": 1,
      "spawn_weights": [
        {
          "tag": "default",
          "weight": 0
        }
      ],
      "stats": [
        {
          "id": "essence_abyss_guaranteed_pick",
          "max": 1,
          "min": 1
        }
      ],
      "text": "Bears the [MarkofAbyssalLord|Mark of the Abyssal Lord]",
      "type": "AbyssTargetMod",
      "gold_value": null,
      "grants_skill_gems": []
    }
  },
  {
    "id": "EssenceBreach",
    "name": "Breachlord's",
    "text": "+20% to Maximum [Quality]",
    "domain": "item",
    "affixType": "prefix",
    "groups": [
      "LocalMaximumQuality"
    ],
    "tags": [],
    "requiredLevel": 72,
    "spawnWeights": [
      {
        "tag": "default",
        "weight": 0
      }
    ],
    "levelRange": null,
    "tier": null,
    "stats": [
      {
        "id": "local_maximum_quality_+",
        "max": 20,
        "min": 20
      }
    ],
    "sourceRecord": {
      "adds_tags": [],
      "domain": "item",
      "generation_type": "prefix",
      "generation_weights": [],
      "grants_effects": [],
      "groups": [
        "LocalMaximumQuality"
      ],
      "implicit_tags": [],
      "is_essence_only": null,
      "name": "Breachlord's",
      "required_level": 72,
      "spawn_weights": [
        {
          "tag": "default",
          "weight": 0
        }
      ],
      "stats": [
        {
          "id": "local_maximum_quality_+",
          "max": 20,
          "min": 20
        }
      ],
      "text": "+20% to Maximum [Quality]",
      "type": "LocalMaximumQuality",
      "gold_value": null,
      "grants_skill_gems": []
    }
  }
]);
