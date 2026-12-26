import type { Clause, Entity, Mapper } from './types.ts';

type Gem = { id: string; name: string; valid: boolean };
type Row = Record<string, unknown>;
const named = /^Grants Skill: (?:Level (?:([1-9]\d*)|\(([1-9]\d*)-([1-9]\d*)\)) )?(.+)$/u;

/** Never infer an item grant from a name, icon or incidental mention. A reference
 * must either resolve by exact ID or be an explicit, unambiguous grant clause. */
export function equipmentGrants(rows: Row[]) {
  const byId = new Map<string, Gem>();
  const byName = new Map<string, Gem[]>();
  const equipment = new Set<string>();
  for (const gem of rows) {
    if (gem.kind !== 'active' || typeof gem.id !== 'string' || typeof gem.name !== 'string')
      continue;
    const ref = {
      id: gem.id,
      name: gem.name,
      valid:
        gem.selectable === true &&
        Array.isArray(gem.skillDefinitions) &&
        gem.skillDefinitions.length > 0,
    };
    byId.set(ref.id, ref);
    if (ref.valid) byName.set(ref.name, [...(byName.get(ref.name) ?? []), ref]);
  }
  function bind(rawId: string, cs: Clause[], ids: string[], current: boolean) {
    const issues: string[] = [];
    const matches = cs.filter((c) => c.text.startsWith('Grants Skill: '));
    const resolved = new Set<string>();
    const references = current ? ids : [];
    // An array of possible grants on a base does not prove an individual roll.
    if (references.length > 1) {
      issues.push(
        'This record lists several possible skills. Confirm the actual grant on the item.',
      );
      return { issues, grants: references };
    }
    for (const c of matches) {
      const parsed = named.exec(c.text);
      if (!parsed || (parsed[2] && Number(parsed[2]) > Number(parsed[3]))) {
        issues.push('Unresolved grant wording · ' + c.id);
        continue;
      }
      const exact = references[0] ? byId.get(references[0]) : undefined;
      const candidates = byName.get(parsed[4]!) ?? [];
      if (exact && exact.name !== parsed[4] && matches.length === 1) {
        issues.push(
          'Grant conflict · ' +
            c.id +
            ' names ' +
            parsed[4] +
            ' while the base references ' +
            exact.name +
            '. Neither grant is assumed.',
        );
        continue;
      }
      const grant =
        exact?.name === parsed[4] ? exact : candidates.length === 1 ? candidates[0] : undefined;
      if (!grant?.valid || (references.length && !exact)) {
        issues.push('Missing or ambiguous skill definition for ' + parsed[4] + ' · ' + c.id);
        continue;
      }
      c.grantedGem = grant.id;
      c.grantMapping = grant === exact ? 'structured' : 'reviewed';
      c.refs = [
        ...new Set([...c.refs, grant.id, ...(grant === exact ? [rawId + ':skillsGranted:0'] : [])]),
      ];
      resolved.add(grant.id);
    }
    if (!matches.length && references.length === 1) {
      const grant = byId.get(references[0]!);
      if (!grant?.valid) issues.push('Missing or disabled item skill reference · ' + references[0]);
      else {
        const id = rawId + ':skillsGranted:0';
        cs.push({
          id,
          text: 'Equipment definition: grants ' + grant.name + '.',
          refs: [id, grant.id],
          grantedGem: grant.id,
          grantMapping: 'structured',
          statIds: [],
          stats: {},
        });
        resolved.add(grant.id);
      }
    }
    if (current) for (const id of resolved) equipment.add(id);
    return { issues, grants: [...new Set([...references, ...resolved])] };
  }
  return { bind, equipment };
}

export function accessKey(id: string) {
  return 'access:' + id;
}

export const grantRules: Mapper = (entity, emit) => {
  if (entity.kind !== 'base' && entity.kind !== 'unique') return;
  for (const c of entity.clauses) {
    if (!c.grantedGem || !c.grantMapping) continue;
    emit(c, {
      family: 'grant',
      effect: 'grants',
      gives: accessKey(c.grantedGem),
      mapping: c.grantMapping,
      priority: 4,
      scope: {
        actor: 'player',
        stage: 'equipment grant',
        ...(entity.slot ? { slot: entity.slot } : {}),
      },
      summary: entity.name + ' · ' + c.text.replace(/^Equipment definition: /, ''),
      reason:
        c.grantMapping === 'structured'
          ? 'The equipment grant resolves to the exact active gem ID.'
          : 'The full grant line names one selectable local active skill with a delivered definition.',
      gaps: [
        'Verify the granted level and socket rules on the actual item. Access alone does not deliver a hit.',
      ],
    });
  }
};

/** No acquisition metadata is a gap, never a ban or an implicit item grant. */
export function accessWarning(skill: Entity) {
  if (skill.acquisition === 'unverified')
    return (
      skill.name +
      ' has a skill definition but no confirmed acquisition path here. Verify access separately.'
    );
  if (skill.acquisition === 'equipment')
    return 'Confirm the source granting ' + skill.name + ' before using the skill.';
}
