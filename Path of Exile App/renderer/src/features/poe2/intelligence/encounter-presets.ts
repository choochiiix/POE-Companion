export const encounterPresetStorageKey = 'poe-companion.poe2.encounter-presets.v1';
export type EncounterPresetInput = { name: string; attributes: Record<string, string> };
export type EncounterPreset = {
  id: string;
  name: string;
  penalty: number;
  enemy: number;
  referenceInputs?: EncounterPresetInput[];
  supportCombat?: SupportCombatContext;
  targetInCullingRange?: boolean;
  noOtherTargets?: boolean;
};
const maxPresets = 20;

export function validateEncounterPresets(value: unknown): EncounterPreset[] {
  if (!Array.isArray(value) || value.length > maxPresets) throw new TypeError('Invalid encounter preset list.');
  const ids = new Set<string>();
  return value.map(row => {
    if (!row || typeof row !== 'object' || Array.isArray(row)) throw new TypeError('Invalid encounter preset.');
    const preset = row as Record<string, unknown>;
    if (typeof preset.id !== 'string' || !/^[\w-]{1,80}$/.test(preset.id) || ids.has(preset.id) ||
      typeof preset.name !== 'string' || !preset.name.trim() || preset.name.length > 100 ||
      typeof preset.penalty !== 'number' || !Number.isFinite(preset.penalty) || preset.penalty < -200 || preset.penalty > 0 ||
      typeof preset.enemy !== 'number' || !Number.isFinite(preset.enemy) || preset.enemy < -100 || preset.enemy > 100) {
      throw new TypeError('Invalid encounter preset fields.');
    }
    ids.add(preset.id);
    for (const key of ['targetInCullingRange', 'noOtherTargets'] as const) {
      if (preset[key] !== undefined && typeof preset[key] !== 'boolean') throw new TypeError('Invalid target context.');
    }
    let supportCombat: SupportCombatContext | undefined;
    if (preset.supportCombat !== undefined) {
      if (!preset.supportCombat || typeof preset.supportCombat !== 'object' || Array.isArray(preset.supportCombat))
        throw new TypeError('Invalid support combat context.');
      supportCombat = normalizeSupportCombatContext(preset.supportCombat);
      if (Object.entries(preset.supportCombat).some(([key, value]) =>
        (supportCombat as Record<string, unknown>)[key] !== value))
        throw new TypeError('Invalid support combat fields.');
    }
    let referenceInputs: EncounterPresetInput[] | undefined;
    if (preset.referenceInputs !== undefined) {
      if (!Array.isArray(preset.referenceInputs) || preset.referenceInputs.length > 1000) throw new TypeError('Invalid encounter references.');
      referenceInputs = preset.referenceInputs.map(input => {
        if (!input || typeof input !== 'object' || Array.isArray(input)) throw new TypeError('Invalid encounter reference.');
        const ref = input as Record<string, unknown>;
        if (typeof ref.name !== 'string' || !ref.name || ref.name.length > 256 || !ref.attributes || typeof ref.attributes !== 'object' || Array.isArray(ref.attributes)) throw new TypeError('Invalid encounter reference fields.');
        const attributes: Record<string, string> = {};
        for (const [key, field] of Object.entries(ref.attributes)) {
          if (key.length > 64 || typeof field !== 'string' || field.length > 1000) throw new TypeError('Invalid encounter reference attribute.');
          attributes[key] = field;
        }
        if (Object.keys(attributes).length > 32) throw new TypeError('Too many encounter reference attributes.');
        return { name: ref.name, attributes };
      });
    }
    return { id: preset.id, name: preset.name.trim(), penalty: preset.penalty, enemy: preset.enemy,
      ...(referenceInputs ? { referenceInputs } : {}), ...(supportCombat ? { supportCombat } : {}),
      ...(typeof preset.targetInCullingRange === 'boolean' ? { targetInCullingRange: preset.targetInCullingRange } : {}),
      ...(typeof preset.noOtherTargets === 'boolean' ? { noOtherTargets: preset.noOtherTargets } : {}) };
  });
}

export function readEncounterPresets(): EncounterPreset[] {
  try {
    const raw = localStorage.getItem(encounterPresetStorageKey);
    return raw ? validateEncounterPresets(JSON.parse(raw)) : [];
  } catch { return []; }
}

export function writeEncounterPresets(presets: unknown): boolean {
  try {
    const checked = validateEncounterPresets(presets);
    const encoded = JSON.stringify(checked);
    if (new Blob([encoded]).size > 250_000) return false;
    localStorage.setItem(encounterPresetStorageKey, encoded);
    return true;
  } catch { return false; }
}
import { normalizeSupportCombatContext, type SupportCombatContext } from '../support-combat-context.ts';

