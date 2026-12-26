import { EQUIPMENT_SLOTS, getEquippedItem, isRecord } from '../character-model.ts';
import { poe2Patch } from '../platform.ts';
import type { Build } from '../platform.ts';

export type ShareGoalKey = 'life' | 'energyShield' | 'fire' | 'cold' | 'lightning' | 'chaos' |
  'strength' | 'dexterity' | 'intelligence' | 'spirit';
export type ShareGoals = Partial<Record<ShareGoalKey, number>>;
export type ShareStage = { name: string; level: number; build: Build };

function identity(build: Build) {
  return {
    class: typeof build.className === 'string' ? build.className : 'Unknown',
    ascendancy: typeof build.ascendancy === 'string' && build.ascendancy ? build.ascendancy : null,
    level: Number.isInteger(build.level) ? build.level : null,
    weaponSet: build.weaponSet === 2 || build.weaponSet === 3 ? build.weaponSet : 1,
  };
}

function equipment(build: Build) {
  const set = build.weaponSet === 2 || build.weaponSet === 3 ? build.weaponSet : 1;
  return EQUIPMENT_SLOTS.flatMap(slot => {
    const item = getEquippedItem(build, slot.key, set);
    if (!item) return [];
    return [{ slot: slot.key, name: String(item.name ?? item.baseType ?? item.itemId ?? item.id ?? 'Saved item') }];
  });
}

export function shareableGuide(name: string, build: Build, stages: ShareStage[], goals: ShareGoals) {
  const safeGoals = Object.fromEntries(Object.entries(goals).filter(([key, value]) =>
    ['life', 'energyShield', 'fire', 'cold', 'lightning', 'chaos', 'strength', 'dexterity', 'intelligence', 'spirit'].includes(key) &&
    typeof value === 'number' && Number.isFinite(value) && value >= 0).sort(([a], [b]) => a.localeCompare(b)));
  const selectedStages = stages.filter(stage => Number.isInteger(stage.level) && stage.level >= 1 && stage.level <= 100)
    .map(stage => ({ name: stage.name.slice(0, 120), level: stage.level, character: identity(stage.build), equipment: equipment(stage.build) }))
    .sort((a, b) => a.level - b.level || a.name.localeCompare(b.name));
  const sessionChecklist = selectedStages.map(stage => ({
    stage: stage.name,
    level: stage.level,
    items: [
      { label: 'Confirm character level ' + stage.level, status: 'Check in game', reason: 'Saved level and gem/item requirements can change before this session.' },
      ...stage.equipment.map(item => ({ label: 'Review ' + item.slot + ': ' + item.name, status: 'Check in game', reason: 'Verify exact copy, slot, attributes, linked gems and Spirit after the change.' })),
    ],
  }));
  return {
    format: 'poe-companion-shareable-guide',
    version: 1,
    title: name.trim().slice(0, 120) || 'PoE2 build guide',
    game: 'poe2',
    patch: poe2Patch,
    character: identity(build),
    goals: safeGoals,
    stages: selectedStages,
    sessionChecklist,
    assumptions: [
      'Guide and equipment details are player supplied saved snapshots.',
      'Unknown rolls, campaign rewards, skill requirements and conditional effects are not inferred.',
      'This export does not include private notes, raw imported files, Vault contents or trading history.',
    ],
    supportedExports: ['PoE Companion build JSON', 'GGG .build guidance (partial)', 'PoB2 XML/code (partial interchange)'],
    knownGaps: [
      'Imported calculations are not treated as current results.',
      'Some source mappings and exact in-game conditions remain unresolved.',
      'Target stages preserve recorded equipment and assignments; they do not guarantee a safe in-game sequence.',
    ],
  };
}

export function parseShareableGuide(raw: string) {
  if (raw.length > 1_000_000) throw new TypeError('Shareable guide exceeds 1 MiB.');
  const value: unknown = JSON.parse(raw);
  if (!isRecord(value) || value.format !== 'poe-companion-shareable-guide' || value.version !== 1 || value.game !== 'poe2' ||
    typeof value.title !== 'string' || !isRecord(value.character) || !Array.isArray(value.stages) || !isRecord(value.goals)) {
    throw new TypeError('Unsupported shareable guide format.');
  }
  return value;
}
