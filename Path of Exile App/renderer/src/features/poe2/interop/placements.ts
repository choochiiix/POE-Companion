import { beltReview } from './belt-review.ts';
import { jewelEffects } from './jewel-effects.ts';
import { AUGMENT_RULES } from '../../../../../crafting-engine/poe2/augment-rules.ts';
import { isRecord } from '../character-model.ts';
import type { Build } from '../platform.ts';

export type Placement = {
  kind: 'jewel' | 'rune' | 'charm' | 'flask';
  slot: string;
  name: string;
  itemId?: string;
  raw?: string;
  enabled?: boolean;
};

const runeSlots = new Map([
  ['Helmet Rune #1', 'Helmet'], ['Body Armour Rune #1', 'Body Armour'],
  ['Body Armour Rune #2', 'Body Armour'], ['Gloves Rune #1', 'Gloves'], ['Boots Rune #1', 'Boots'],
]);

export function martialPassive(build: Build, treeData: unknown, id: '39552' | '39595' | '41751' | '61586') {
  const tree = isRecord(build.tree) ? build.tree : {};
  const nodes = isRecord(treeData) && isRecord(treeData.nodes) ? treeData.nodes : {};
  const node = nodes[id];
  return build.className === 'Monk' && build.ascendancy === 'Martial Artist' &&
    Array.isArray(tree.allocatedNodeIds) && tree.allocatedNodeIds.includes(id) &&
    isRecord(node) && node.sourceId === ({
      '39552': 'AscendancyMonk1Notable5', '39595': 'AscendancyMonk1Notable8',
      '41751': 'AscendancyMonk1Notable1_', '61586': 'AscendancyMonk1Notable2',
    })[id];
}

export function placementReview(build: Build, treeData: unknown) {
  const source = isRecord(build.pobSource) ? build.pobSource : {};
  const placements = Array.isArray(source.placements) ? source.placements.filter(isRecord) : [];
  const tree = isRecord(build.tree) ? build.tree : {};
  const nodes = isRecord(treeData) && isRecord(treeData.nodes) ? treeData.nodes : {};
  const activeIds = new Set(Array.isArray(tree.allocatedNodeIds) ? tree.allocatedNodeIds : []);
  const assigned = isRecord(tree.nodeWeaponSets) ? tree.nodeWeaponSets : {};
  const isActive = (id: string) => {
    const sets = assigned[id];
    return activeIds.has(id) && (!Array.isArray(sets) || !sets.length || sets.includes(Number(build.weaponSet ?? 1)));
  };
  const hearts = placements.filter(row => row.kind === 'jewel' && typeof row.raw === 'string' &&
    /^Rarity: UNIQUE\r?\nHeart of the Well\r?\n/.test(row.raw) && typeof row.slot === 'string' && isActive(row.slot));
  const runic = martialPassive(build, treeData, '39552');
  return placements.flatMap(row => {
    if (typeof row.slot !== 'string' || typeof row.name !== 'string') return [];
    const { slot, name } = row;
    let reason = 'Reference only. Activation and charges are unverified.';
    let effects: readonly string[] = [];
    let members: string[] = [];
    let details: string[] = [];
    let profile: ReturnType<typeof beltReview>['profile'];
    if (row.kind === 'flask' || row.kind === 'charm') {
      if (placements.some(other => other !== row && other.slot === slot))
        reason = 'Conflicting belt assignments. Activation withheld.';
      else ({ reason, details, profile } = beltReview(row, build.equipment));
    } else if (row.kind === 'rune') {
      const category = runeSlots.get(slot);
      const matches = Object.values(AUGMENT_RULES).filter(r => r.type === 'Rune' && r.name === name);
      const target = matches.length === 1 && category ? matches[0].targets.find(t =>
        t.category === category || t.category === 'Armour') : undefined;
      if (!runic) reason = 'Inactive without Runic Meridians.';
      else if (!target || placements.filter(other => other.slot === slot).length !== 1)
        reason = 'Unverified rune or slot.';
      else {
        effects = target.effects;
        reason = 'Assigned through Runic Meridians. Only verified effects contribute.';
      }
    } else if (row.kind === 'jewel') {
      const node = nodes[slot];
      reason = isRecord(node) && node.type === 'jewelSocket' && isActive(slot) ? 'Socket allocated. Jewel effects and limits unverified.' :
        'Inactive without the allocated socket.';
      if (hearts.includes(row) && hearts.length > 1) reason = 'Inactive. Only one Heart of the Well may be allocated.';
      else if (typeof row.raw === 'string' && typeof row.itemId === 'string' &&
          placements.filter(other => other.slot === slot || other.itemId === row.itemId).length === 1) {
        const resolved = jewelEffects(row.raw, slot, nodes, tree, Number(build.weaponSet ?? 1));
        if (resolved) {
          effects = resolved.effects;
          members = resolved.members;
          reason = hearts.includes(row) ? 'Unique limit met. Extra Cold damage applies to hits. Incoming hits show base Life recoup from prevented physical damage.' :
            'Assigned to the active socket. Only verified effects contribute.';
        }
      }
    }
    return [{ slot, name, reason, effects, members, details, profile, kind: row.kind }];
  });
}
