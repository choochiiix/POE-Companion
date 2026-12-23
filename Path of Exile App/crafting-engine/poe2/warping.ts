import { AUGMENT_INFLUENCE_RULES } from './augment-influence-rules.ts';
import { augmentInfluencePool } from './augment-influence.ts';
import type { BaseRecord, Item, ModRecord } from './engine.ts';

// Convert the pinned rows once. Keep the identities separate from the ordinary base links.
const byId = new Map<string, ModRecord>();
const injected = new Map<string, string>();
for (const rule of AUGMENT_INFLUENCE_RULES) {
  injected.set(rule.id, rule.tag);
  for (const raw of rule.candidates) {
    if (raw.weight <= 0) continue;
    byId.set(raw.id, Object.freeze({
      id: raw.id,
      name: raw.name,
      text: raw.text,
      family: raw.type,
      domain: raw.domain,
      affixType: raw.side,
      groups: raw.groups,
      tags: raw.implicitTags,
      requiredLevel: raw.requiredLevel,
      spawnWeights: raw.spawnWeights,
      stats: raw.stats,
      tier: null,
      levelRange: null,
      sourceRecord: Object.freeze({
        id: raw.id, type: raw.type, generationType: raw.generationType, adds_tags: raw.addsTags,
        influenceTag: rule.tag, influenceRune: rule.id, influenceName: rule.name,
      }),
    }));
  }
}

const cached = new WeakMap<BaseRecord, readonly ModRecord[]>();
export function warpingDefinitions(base: BaseRecord): readonly ModRecord[] {
  const found = cached.get(base);
  if (found) return found;
  const definitions: ModRecord[] = [];
  for (const rule of AUGMENT_INFLUENCE_RULES) {
    if (!(rule.classes as readonly string[]).includes(base.itemClass)) continue;
    const result = augmentInfluencePool(base.id, base.itemClass, base.tags, [rule.id]);
    if (result.ok) for (const row of result.pool.mods) definitions.push(byId.get(row.id)!);
  }
  cached.set(base, Object.freeze(definitions));
  return definitions;
}

/** Only actual sockets introduce the influence. An ordinary roll cannot grant it. */
export function warpingTags(item: Item): string[] {
  const tags: string[] = [];
  for (const socket of item.sockets) {
    const tag = socket && injected.get(socket.id);
    if (tag) tags.push(tag);
  }
  return tags;
}

export function hasInfluence(item: Item, mod: ModRecord): boolean {
  const rune = mod.sourceRecord.influenceRune;
  return typeof rune === 'string' && item.sockets.some(socket => socket?.id === rune);
}
