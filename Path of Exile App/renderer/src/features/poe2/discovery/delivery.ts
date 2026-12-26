import type {
  Concept,
  Entity,
  Index,
  Query,
} from '../../../../../calculation-engine/poe2/discovery/types.ts';
import { unique } from '../../../../../calculation-engine/poe2/discovery/index.ts';
import { replay } from '../../../../../calculation-engine/poe2/discovery/replay.ts';
import { restrictionFit } from '../../../../../calculation-engine/poe2/discovery/weapons.ts';
import { titleCase, weaponName } from '../../../../../calculation-engine/poe2/discovery/labels.ts';
import type { Poe2ReferenceData } from '../theory-data.ts';
import { analyzeSupports } from '../theory-lab/support-analysis.ts';

export function deliveryChoices(index: Index, c: Concept, q: Query, data: Poe2ReferenceData) {
  const pieces = c.pieces.flatMap((id) => index.byId.get(id) ?? []);
  const weapons = pieces.flatMap((e) => (e.weapon ? [weaponName(e.weapon)] : []));
  const inputs = unique(
    c.steps.flatMap((s) =>
      s.rule.effect === 'converts' && s.rule.scope?.source ? [s.rule.scope.source] : [],
    ),
  );
  const attack =
    c.steps.some((s) => s.rule.scope?.local && index.byId.get(s.rule.entity)?.weapon) ||
    c.steps.some((s) => s.rule.gives === 'hit:attack' || s.rule.needs?.includes('hit:attack'));
  const linked = pieces.filter((e) => e.kind === 'support').map((e) => e.rawId);
  const supports = (data.skills?.gems ?? []).filter((s) => linked.includes(s.id));
  const skillData = new Map(
    (data.skills?.gems ?? [])
      .filter((g) => g.kind === 'active' && g.selectable)
      .map((g) => [g.id, g]),
  );
  const driverRules = c.steps
    .filter(
      (s) =>
        index.byId.get(s.rule.entity)?.kind === 'skill' &&
        index.byId.get(s.rule.entity)?.manual &&
        !['payload:fire', 'payload:fire:base-cast-time', 'hit:spell'].includes(s.rule.gives),
    )
    .map((s) => s.rule);
  const prescribed = new Set(driverRules.map((r) => r.entity));
  const ranked: { entity: Entity; reasons: string[]; priority: number }[] = [];
  for (const entity of index.entities) {
    if (
      entity.kind !== 'skill' ||
      entity.selectable === false ||
      !skillData.has(entity.rawId) ||
      entity.manual !== true ||
      q.exclude?.includes(entity.id) ||
      q.disabled?.includes(entity.id)
    )
      continue;
    if ((q.skill && entity.id !== q.skill) || (prescribed.size && !prescribed.has(entity.id)))
      continue;
    if (
      c.target === 'trigger:fire' &&
      (!entity.types?.includes('Melee') || !entity.types.includes('Attack'))
    )
      continue;
    if (c.target === 'trigger:eruption' && !entity.types?.includes('Strike')) continue;
    const source = skillData.get(entity.rawId)!;
    const types = entity.types ?? [];
    const inProof = c.steps.some((s) => s.rule.entity === entity.id);
    if (
      (!types.includes('Hit') && !inProof) ||
      (attack && !types.includes('Attack')) ||
      types.some((t) =>
        ['Minion', 'Triggered', 'InbuiltTrigger', 'UsedByProxy', 'Totem', 'Trap', 'Mine'].includes(
          t,
        ),
      )
    )
      continue;
    const allowed = entity.weapons?.map(weaponName) ?? [];
    const off = pieces.find(
      (e) => e.allowedSlots?.length === 1 && e.allowedSlots[0] === 'off-hand',
    );
    if (
      weapons.length &&
      allowed.length &&
      restrictionFit(allowed, weapons[0], off?.slot ?? weapons[1]) !== 'yes'
    )
      continue;
    if (weapons.length && !allowed.length && !inProof) continue;
    if (
      entity.acquisition === 'equipment' &&
      !pieces.some((e) => e.clauses.some((cl) => cl.grantedGem === entity.rawId))
    )
      continue;
    if (q.level && entity.level && entity.level > q.level) continue;
    if (supports.length) {
      const exact = q.skill === entity.id && !!(q.definition || q.part);
      const def =
        source.skillDefinitions.find((d) => d.id === q.definition) ??
        source.skillDefinitions.find((d) => d.primary);
      const part = def?.statSets.findIndex((s) => s.id === q.part) ?? -1;
      const rows = analyzeSupports(
        source,
        supports,
        data.skills?.skillTypes ?? [],
        linked,
        exact
          ? {
              skillDefinitionId: q.definition ?? def?.id,
              statSetId: q.part,
              skillPart: part >= 0 ? part + 1 : undefined,
            }
          : undefined,
      );
      if (rows.some((r) => r.state !== 'eligible')) continue;
    }
    const converts = (index.byEntity.get(entity.id) ?? []).find(
      (r) => r.effect === 'converts' && inputs.includes(r.scope?.damage ?? ''),
    );
    const matches = inputs.find((value) => types.includes(titleCase(value)));
    const reasons: string[] = [];
    let priority = 0;
    if (entity.acquisition === 'unverified') {
      if (!inProof && !q.active?.includes(entity.id)) continue;
      reasons.push('Verify access to this skill');
      priority -= 8;
    }
    if (weapons.length && allowed.length) {
      priority += 8;
      reasons.push('Uses ' + weapons.join(' or ').replaceAll('-', ' '));
    }
    if (converts) {
      priority += 6;
      reasons.push('Converts to ' + titleCase(converts.scope?.damage ?? '') + ' before equipment');
    } else if (matches) {
      priority += 2;
      reasons.push(titleCase(matches) + ' skill tag');
    }
    if (supports.length) reasons.push('Passes the proposed link checks');
    if (allowed.length === 1) priority++;
    if (inProof) {
      priority += 32;
      reasons.unshift('In this route');
    }
    if (q.skill === entity.id) priority += 30;
    if (q.active?.includes(entity.id)) {
      priority += 4;
      reasons.push('Already in this set');
    }
    // A direct projectile can deliver a hit independently. A placed object or
    // secondary burst may need another action or an established target state.
    if (
      types.includes('Projectile') &&
      types.includes('ProjectilesFromUser') &&
      !types.includes('ProjectileNoCollision')
    ) {
      priority += 2;
      reasons.push('Direct projectile');
    }
    if (types.includes('GroundTargetedProjectile') || types.includes('ObjectDurability')) {
      priority -= 2;
      reasons.push('Check the placed effect');
    }
    const text = source.description ?? '';
    if (
      /lingering (?:bolts|arrows)|afflicted by [\w ]+ Ailments|an enemy with .{1,30} attached/i.test(
        text,
      )
    ) {
      priority -= 4;
      reasons.push('Needs a prior setup for its secondary effect');
    }
    if (types.includes('Sustained')) priority--;
    if (types.includes('Strike') && c.steps.some((s) => s.rule.needs?.includes('hit:strike')))
      priority += 4;
    ranked.push({ entity, reasons, priority });
  }
  ranked.sort(
    (a, b) =>
      b.priority - a.priority ||
      a.entity.name.localeCompare(b.entity.name) ||
      a.entity.id.localeCompare(b.entity.id),
  );
  // A weapon match alone cannot prove that the active part can deliver the
  // selected concept. Recheck a bounded set against all of its original steps.
  const picks: typeof ranked = [];
  for (const row of ranked.slice(0, 32)) {
    const driver = row.entity.id;
    const exact = q.skill === driver;
    const projection = exact ? q : { ...q, skill: driver };
    const checked = replay(index, unique([...c.pieces, driver]), projection);
    if (
      checked.conflicts.length ||
      c.steps.some((s) => !checked.steps.has(s.rule.id) || checked.blocked.has(s.rule.gives))
    )
      continue;
    picks.push(row);
    if (picks.length >= 10) break;
  }
  return picks;
}
