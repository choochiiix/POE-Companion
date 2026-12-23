import type { buildItemInstance } from './item-editor/item-bridge.ts';

type ItemRolls = Pick<ReturnType<typeof buildItemInstance>, 'modifiers' | 'sockets'>;

const targets = {
  'base_fire_damage_resistance_%': ['fire'],
  'base_cold_damage_resistance_%': ['cold'],
  'base_lightning_damage_resistance_%': ['lightning'],
  'base_chaos_damage_resistance_%': ['chaos'],
  'base_resist_all_elements_%': ['fire', 'cold', 'lightning'],
  base_maximum_life: ['life'],
  base_maximum_mana: ['mana'],
  local_energy_shield: ['energyShield'],
  base_maximum_energy_shield: ['energyShield'],
  additional_strength: ['strength'],
  additional_dexterity: ['dexterity'],
  additional_intelligence: ['intelligence'],
  additional_all_attributes: ['strength', 'dexterity', 'intelligence'],
} as const;

const socketStats = new Map<string, keyof typeof targets>([
  ['% to Fire Resistance', 'base_fire_damage_resistance_%'],
  ['% to Cold Resistance', 'base_cold_damage_resistance_%'],
  ['% to Lightning Resistance', 'base_lightning_damage_resistance_%'],
  ['% to Chaos Resistance', 'base_chaos_damage_resistance_%'],
  ['% to all Elemental Resistances', 'base_resist_all_elements_%'],
  [' to maximum Life', 'base_maximum_life'],
  [' to maximum Mana', 'base_maximum_mana'],
  [' to maximum Energy Shield', 'base_maximum_energy_shield'],
  [' to Strength', 'additional_strength'],
  [' to Dexterity', 'additional_dexterity'],
  [' to Intelligence', 'additional_intelligence'],
  [' to all Attributes', 'additional_all_attributes'],
]);

/** Sum exact effective rolls from the card model, never the raw rolls or ranges alongside them. */
export function workshopItemTotals({ modifiers, sockets }: ItemRolls) {
  const sums = { fire: 0, cold: 0, lightning: 0, chaos: 0, life: 0, mana: 0, energyShield: 0,
    strength: 0, dexterity: 0, intelligence: 0 };
  function add(id: string, value: number) {
    if (!Object.hasOwn(targets, id) || !Number.isFinite(value)) return;
    for (const key of targets[id as keyof typeof targets]) sums[key] += value;
  }
  for (const mod of modifiers) {
    for (const { id, min, max } of mod.stats) {
      if (min != null && min === max) add(id, min);
    }
  }
  // Socket lines have no stat IDs. Require the entire effect to match an unconditional bonus.
  for (const socket of sockets) {
    for (const effect of socket?.effects ?? []) {
      const match = /^([+-]\d+)(.+)$/.exec(effect.trim());
      if (!match) continue;
      const id = socketStats.get(match[2]!);
      if (id) add(id, Number(match[1]));
    }
  }
  const elemental = sums.fire + sums.cold + sums.lightning;
  return { ...sums, elemental, total: elemental + sums.chaos };
}
