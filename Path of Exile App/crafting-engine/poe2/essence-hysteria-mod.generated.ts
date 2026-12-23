import type { ModRecord } from './engine.ts';

// Generated from pinned RePoE data for the forced-only Hysteria Gloves outcome.
export const HYSTERIA_GLOVES_MOD: ModRecord = Object.freeze({
  "id": "CriticalMultiplier4",
  "name": "of Fury",
  "text": "(25-29)% increased [CriticalDamageBonus|Critical Damage Bonus]",
  "domain": "item",
  "affixType": "suffix",
  "groups": [
    "CriticalStrikeMultiplier"
  ],
  "tags": [
    "damage",
    "critical"
  ],
  "requiredLevel": 45,
  "spawnWeights": [
    {
      "tag": "amulet",
      "weight": 1
    },
    {
      "tag": "default",
      "weight": 0
    }
  ],
  "levelRange": null,
  "tier": null,
  "stats": [
    {
      "id": "base_critical_strike_multiplier_+",
      "min": 25,
      "max": 29
    }
  ],
  "sourceRecord": {
    "adds_tags": [],
    "domain": "item",
    "generation_type": "suffix",
    "generation_weights": [],
    "grants_effects": [],
    "groups": [
      "CriticalStrikeMultiplier"
    ],
    "implicit_tags": [
      "damage",
      "critical"
    ],
    "is_essence_only": null,
    "name": "of Fury",
    "required_level": 45,
    "spawn_weights": [
      {
        "tag": "amulet",
        "weight": 1
      },
      {
        "tag": "default",
        "weight": 0
      }
    ],
    "stats": [
      {
        "id": "base_critical_strike_multiplier_+",
        "max": 29,
        "min": 25
      }
    ],
    "text": "(25-29)% increased [CriticalDamageBonus|Critical Damage Bonus]",
    "type": "CriticalStrikeMultiplier",
    "gold_value": null,
    "grants_skill_gems": []
  }
});
