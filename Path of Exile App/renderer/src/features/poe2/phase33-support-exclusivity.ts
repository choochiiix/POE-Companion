/** A linked support instance with an already selected granted effect. */
export interface SupportInstance {
  instanceId: string;
  grantedEffectId?: string;
  level?: number;
  quality?: number;
}

/** Match the reference's addBestSupport ordering for identical granted effects.
 * Unknown identities or ranks remain unresolved. Distinct effects are not
 * inferred to be upgrades from their names or icons.
 */
export function resolveDuplicateSupportEffects(instances: readonly SupportInstance[]): {
  active: string[]; superseded: string[]; unresolved: string[];
} {
  const groups = new Map<string, SupportInstance[]>();
  const unresolved: string[] = [];
  for (const instance of instances) {
    if (!instance.grantedEffectId || !Number.isSafeInteger(instance.level) ||
        !Number.isSafeInteger(instance.quality) || instance.level! < 1 || instance.quality! < 0) {
      unresolved.push(instance.instanceId);
      continue;
    }
    const group = groups.get(instance.grantedEffectId) ?? [];
    group.push(instance);
    groups.set(instance.grantedEffectId, group);
  }
  const active: string[] = [];
  const superseded: string[] = [];
  for (const group of groups.values()) {
    let best = group[0]!;
    for (const candidate of group.slice(1)) {
      if (candidate.level! > best.level! ||
          (candidate.level === best.level && candidate.quality! > best.quality!)) best = candidate;
    }
    active.push(best.instanceId);
    for (const candidate of group) if (candidate !== best) superseded.push(candidate.instanceId);
  }
  return { active, superseded, unresolved };
}

export interface SupportTypeInteraction {
  instanceId: string;
  addedTypes?: readonly string[] | null;
  excludedTypes?: readonly string[] | null;
}

/** Evaluate each source exclusion against the selected skill and the other
 * supports' type additions. Each support's own additions are omitted.
 * Unknown tokens and malformed expressions remain unresolved.
 */
export function resolveSupportTypeExclusions(
  skillTypes: readonly string[],
  supports: readonly SupportTypeInteraction[],
  knownTypes: readonly string[],
): { excluded: string[]; unresolved: string[] } {
  const known = new Set(knownTypes);
  for (const support of supports) for (const type of support.addedTypes ?? []) known.add(type);
  const excluded: string[] = [];
  const unresolved: string[] = [];
  for (const support of supports) {
    const active = new Set(skillTypes);
    let incomplete = false;
    for (const other of supports) {
      if (other === support) continue;
      if (other.addedTypes === undefined) incomplete = true;
      for (const type of other.addedTypes ?? []) active.add(type);
    }
    const stack: Array<boolean | null> = [];
    let malformed = false;
    for (const token of support.excludedTypes ?? []) {
      if (token === 'NOT') {
        if (!stack.length) { malformed = true; break; }
        const value = stack.pop()!;
        stack.push(value === null ? null : !value);
      } else if (token === 'AND' || token === 'OR') {
        if (stack.length < 2) { malformed = true; break; }
        const right = stack.pop()!, left = stack.pop()!;
        stack.push(token === 'AND'
          ? left === false || right === false ? false : left === true && right === true ? true : null
          : left === true || right === true ? true : left === false && right === false ? false : null);
      } else {
        stack.push(!known.has(token) ? null : active.has(token) ? true : incomplete ? null : false);
      }
    }
    if (malformed) unresolved.push(support.instanceId);
    else if (stack.includes(true)) excluded.push(support.instanceId);
    else if (stack.includes(null) || support.excludedTypes === undefined) unresolved.push(support.instanceId);
  }
  return { excluded, unresolved };
}
