import type { StoredItemSnapshot } from '../item-editor/item-bridge.ts';
import { legacyHandoffBlock } from './legacy.ts';

/** All equipment entry points must reject states the character record cannot represent. */
export function equipmentBlock(snapshot: StoredItemSnapshot, item = snapshot.item) {
  const special = item.special as Record<string, unknown> | undefined;
  const corruption = item.corruption as { enchantments?: unknown[] } | undefined;
  const modifierRows = Array.isArray(item.modifiers) ? item.modifiers as Array<Record<string, unknown>> : [];
  return legacyHandoffBlock(snapshot) ?? (item.pending ? 'Resolve the pending Abyss choice before equipping this item.'
    : item.forgemark ? 'Resolve the marked modifier at the Reforging Bench before equipping this item.'
    : item.siphon ? 'Siphoned values are not included in this equipment calculation.'
    : item.sanctification ? 'Sanctification scaling is not included in this equipment calculation.'
      : item.socketTopology ? 'Converted Jewel socket topology is not supported by this equipment destination.'
        : item.perfectFlux ? 'Perfect Flux skill-level overrides are not included in this character calculation.'
    : item.instilledNotable !== undefined ? 'Instilled Notable state cannot be represented by this equipment handoff.'
      : item.skillGemLevel !== undefined ? 'Skill gems cannot be equipped as items in this slot.'
    : special?.destroyed ? 'Destroyed items cannot be equipped.'
      : special?.sanctified ? 'Sanctified state cannot be represented by this equipment handoff.'
        : special?.hinekoraLock ? "Hinekora's Lock state cannot be represented by this equipment handoff."
            : special?.putrefied ? 'Putrefied item state cannot be represented by this equipment handoff.'
                : special?.uniqueRecipe ? 'Runeforged unique effects are not modeled for this character handoff.'
              : corruption?.enchantments?.length ? 'Corruption enchantment effects are not represented in this equipment handoff.'
            : modifierRows.some(line => line.origin === 'emotion' || /emotion/i.test(String(line.sourceId ?? '')))
              ? 'Emotion modifier source cannot be represented by this equipment handoff.' : null);
}
