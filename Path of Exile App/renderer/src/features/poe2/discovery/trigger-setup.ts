import type {
  Concept,
  Index,
  Query,
} from '../../../../../calculation-engine/poe2/discovery/types.ts';
import type { Build } from '../platform.ts';
import type { Poe2ReferenceData, SkillRecord } from '../theory-data.ts';
import { grantOptions } from '../canvas/materialize-model.ts';
import { buildTriggerPlan, type TriggerPlanResult } from './trigger-plan.ts';

function definitions(skill: SkillRecord, definition?: string, part?: string) {
  return grantOptions(skill).flatMap((grant) => {
    if ((definition && definition !== grant.definitionId) || (part && part !== grant.statSetId))
      return [];
    const stats = skill.skillDefinitions
      .find((d) => d.id === grant.definitionId)
      ?.statSets.find((s) => s.id === grant.statSetId);
    return stats?.levels.length ? [{ ...grant, levels: stats.levels.map((r) => r.level) }] : [];
  });
}

/** Recover the identities of all three roles from the same proof. Never use
 * another Fire-tagged skill as a substitute for the selected payload. */
export function triggerRoute(index: Index, c: Concept, q: Query, data: Poe2ReferenceData) {
  const find = (fact: string) => c.steps.find((s) => s.rule.gives === fact)?.rule;
  const source = find('trigger:fire'),
    grant = find('skill:fire-spell-on-hit'),
    fire = find('payload:fire');
  if (!source || !grant || !fire) return;
  const owner = index.byId.get(grant.entity);
  const sourceEntity = index.byId.get(source.entity),
    payloadEntity = index.byId.get(fire.entity);
  const host = data.skills?.gems?.find((g) => g.id === sourceEntity?.rawId);
  const spell = data.skills?.gems?.find((g) => g.id === payloadEntity?.rawId);
  if (owner?.kind !== 'passive' || !sourceEntity || !payloadEntity || !host || !spell) return;
  const hosts = definitions(
    host,
    source.scope?.definition ?? source.clause.definition,
    source.scope?.part ?? source.clause.part,
  );
  const spells = definitions(
    spell,
    fire.scope?.definition ?? fire.clause.definition,
    fire.scope?.part ?? fire.clause.part,
  );
  if (hosts.length !== 1 || !spells.length) return;
  return {
    owner,
    sourceEntity,
    payloadEntity,
    sourceMax: host.maxQuality,
    spellMax: spell.maxQuality,
    host: hosts[0]!,
    spells,
    sockets: q.values?.['socket:fire-spell-on-hit'],
  };
}

export type TriggerRoute = NonNullable<ReturnType<typeof triggerRoute>>;
export type TriggerChoices = {
  skip?: boolean;
  sourceLevel?: number;
  sourceQuality?: number;
  part?: string;
  level?: number;
  quality?: number;
  sockets?: number;
};

export function checkTrigger(
  route: TriggerRoute,
  setup: TriggerChoices,
  build: Build | undefined,
  data: Poe2ReferenceData,
  driverId?: string,
  groupId?: string,
): { pending?: string; result?: TriggerPlanResult } {
  if (setup.skip) return {};
  const spell = route.spells.find((s) => s.key === setup.part);
  const availableSockets = route.sockets ?? setup.sockets;
  if (
    !spell ||
    setup.sourceLevel === undefined ||
    setup.sourceQuality === undefined ||
    setup.level === undefined ||
    setup.quality === undefined
  )
    return { pending: 'Choose a spell part, levels and qualities.' };
  if (availableSockets === undefined)
    return { pending: 'Confirm how many spell sockets are free.' };
  if (!build) return { pending: 'Finish the equipment, delivery skill and passive setup first.' };
  const set = build.weaponSet === 3 ? 3 : build.weaponSet === 2 ? 2 : 1;
  const groups = (Array.isArray(build.poe2Skills) ? build.poe2Skills : []).filter(
    (g) => (g.weaponSet ?? 1) === set,
  );
  const driver = groups.filter(
    (g) => g.skillId === driverId && (!groupId || groupId === g.groupId),
  );
  if (!driverId || driver.length !== 1 || !driver[0].groupId)
    return { pending: 'Select the exact delivery group for this set.' };
  const existing = groups.filter((g) => g.skillId === route.sourceEntity.rawId);
  if (existing.length > 1)
    return {
      pending:
        'More than one trigger group is present on this set. Resolve the duplicate before trying this setup.',
    };
  const triggerSource = {
    skillId: route.sourceEntity.rawId,
    definitionId: route.host.definitionId,
    statSetId: route.host.statSetId,
    part: route.host.part,
    level: setup.sourceLevel,
    quality: setup.sourceQuality,
    ...(existing.length
      ? { groupId: existing[0].groupId }
      : { grantOwner: { kind: 'tree-node' as const, id: route.owner.rawId } }),
  };
  const payload = {
    skillId: route.payloadEntity.rawId,
    definitionId: spell.definitionId,
    statSetId: spell.statSetId,
    part: spell.part,
    level: setup.level,
    quality: setup.quality,
  };
  return {
    result: buildTriggerPlan({
      data,
      build,
      weaponSet: set,
      driverGroupId: driver[0].groupId,
      triggerSource,
      payload,
      availableSockets,
    }),
  };
}
