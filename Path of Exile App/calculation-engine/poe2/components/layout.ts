// Lightweight catalog drift check for the offline renderer. The build and
// evidence scripts separately enforce full SHA-256 pins for every input.
// Inspect the supplied line order, raw aliases, metadata and labels. Never
// recover a numeric stat from a display label.
export function layoutKey(...parts: unknown[]): string {
  const text = JSON.stringify(parts);
  let a = 0x811c9dc5;
  let b = 5381;
  for (let i = 0; i < text.length; i++) {
    const n = text.charCodeAt(i);
    a = Math.imul(a ^ n, 16777619);
    b = Math.imul(b, 33) ^ n;
  }
  return (a >>> 0).toString(36) + '.' + (b >>> 0).toString(36);
}

type Item = Record<string, unknown>;

export function sourceHeader(gem: Item, definition: Item, set: Item): string {
  return layoutKey(
    gem.id,
    gem.kind,
    gem.gemType,
    gem.grantIds,
    gem.tags,
    gem.description,
    gem.weaponTypes,
    gem.maxQuality,
    gem.maxLevel,
    gem.qualityApplicable,
    definition.id,
    definition.types,
    definition.manuallyCasted,
    definition.weaponRestrictions,
    definition.description,
    definition.supportRules,
    definition.castTimeMs,
    set.id,
    set.staticLines,
    set.qualityLines,
    set.alternateQualityLines,
  );
}

export function levelLayout(selected: Item): string {
  return layoutKey(
    selected.level,
    selected.statLines,
    selected.valuesById,
    selected.cooldownMs,
    selected.storedUses,
    selected.costs,
    selected.reservations,
    selected.damageMultiplier,
    selected.requiredLevel,
    selected.attackSpeedModifier,
    selected.additionalAttackTime,
  );
}
