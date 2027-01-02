import { smallJewelMembers, type JewelNode } from '../../../../../calculation-engine/poe2/jewel-radius.ts';
import { importMods, heartTemplates } from './import-mods.generated.ts';
import { knownRollTags, pobDisplay } from './pob-rolls.ts';
import { isRecord } from '../character-model.ts';

const labels: Record<string, string> = {
  JewelEnergyShield: 'maximum Energy Shield', JewelColdDamage: 'Cold Damage',
  JewelCriticalDamage: 'Critical Damage Bonus', JewelManaRegeneration: 'Mana Regeneration Rate',
  JewelRadiusLightningDamage: 'Lightning Damage', JewelRadiusAttackDamage: 'Attack Damage',
  JewelRadiusAttackSpeed: 'Attack Speed', JewelRadiusCriticalDamage: 'Critical Damage Bonus',
};

function heartEffects(lines: string[]) {
  if (lines[1] !== 'Heart of the Well' || lines[2] !== 'Diamond' ||
      lines.filter(line => line.startsWith('Limited to:')).length !== 1 ||
      !lines.includes('Limited to: 1') || lines.some(line => /^Variant:/.test(line))) return;
  const rolls = lines.slice(lines.indexOf('Implicits: 0') + 1);
  if (rolls.length !== heartTemplates.length) return;
  const remaining = new Set(heartTemplates);
  for (const line of rolls) {
    const match = /^(?:\{tags:[^{}]+\})?\{desecrated\}\{range:(?:0(?:\.\d+)?|1(?:\.0+)?)\}(.+)$/.exec(line);
    if (!match || !remaining.delete(match[1])) return;
  }
  return { effects: rolls.map(pobDisplay), members: [] as string[] };
}

export function jewelEffects(raw: string, slot: string, nodes: Record<string, unknown>,
  tree: Record<string, unknown>, weaponSet: number) {
  const ids = Array.isArray(tree.allocatedNodeIds) ? tree.allocatedNodeIds : [];
  const sets = isRecord(tree.nodeWeaponSets) ? tree.nodeWeaponSets : {};
  const allocated = [...new Set(ids)].flatMap(id => {
    if (typeof id !== 'string') return [];
    const node = nodes[id], assigned = sets[id];
    if (Array.isArray(assigned) && assigned.length && !assigned.includes(weaponSet)) return [];
    return isRecord(node) && node.id === id && typeof node.x === 'number' && typeof node.y === 'number'
      ? [node as JewelNode] : [];
  });
  const socket = allocated.find(node => node.id === slot && node.type === 'jewelSocket');
  const lines = raw.trim().split(/\r?\n/);
  if (!socket || !lines.includes('Implicits: 0')) return;
  if (lines[0] === 'Rarity: UNIQUE') return heartEffects(lines);
  if (lines[0] !== 'Rarity: RARE') return;
  const radius = lines[2] === 'Time-Lost Emerald' && lines.includes('Radius: Small');
  if (!radius && lines[2] !== 'Sapphire') return;
  const members = radius ? smallJewelMembers(socket, allocated) : [];
  const effects: string[] = [];
  const seen = new Set<string>();
  const affixes = lines.filter(line => /^(Prefix|Suffix):/.test(line));
  if (!affixes.length || affixes.length > 4 || affixes.some(line =>
    affixes.filter(other => other.split(':')[0] === line.split(':')[0]).length > 2)) return;
  const exported = lines.slice(lines.indexOf('Implicits: 0') + 1);
  if (!exported.every(knownRollTags) || exported.length !== affixes.length) return;
  for (const line of affixes) {
    const match = /^(Prefix|Suffix): (?:\{crafted\})?\{range:(0(?:\.\d+)?|1(?:\.0+)?)\}(\w+)$/.exec(line);
    if (!match) return;
    const id = match[3], def = importMods[id];
    if (!Object.hasOwn(labels, id) || seen.has(id) || def.side !== match[1].toLowerCase() ||
        radius !== id.startsWith('JewelRadius')) return;
    seen.add(id);
    const stat = def.stats[0];
    const roll = Math.round(stat.min + Number(match[2]) * (stat.max - stat.min));
    const effect = roll + '% increased ' + labels[id];
    const notable = id === 'JewelRadiusAttackSpeed' || id === 'JewelRadiusCriticalDamage';
    const text = radius ? (notable ? 'Notable' : 'Small') + ' Passive Skills in Radius also grant ' + effect : effect;
    if (exported.filter(row => row.includes('{' + def.side + '}') && pobDisplay(row) === text).length !== 1) return;
    if (!radius) effects.push(effect);
    else for (const node of members) if ((node.type === 'notable') === notable) effects.push(effect);
  }
  return { effects, members: members.map(node => node.id) };
}
