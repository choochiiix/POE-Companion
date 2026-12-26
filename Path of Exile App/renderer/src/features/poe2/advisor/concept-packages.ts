import { checkLink } from './links.ts';
import { assessSupport, type ConceptSupport } from './concept-advice-model.ts';
import { supportSourceLines } from './concept-sources.ts';
import { cap, distinct, supportContext, type SupportContext } from './support-context.ts';
import { checkProposal } from './preview.ts';
import type { Poe2CalculationData } from '../calculations-adapter.ts';
import type { SkillRecord } from '../theory-data.ts';
import type { SkillGroupSave } from '../theorycrafting-skill-handoff.ts';

export type ConceptPackage = {
  supportIds: [string, string];
  rows: [ConceptSupport, ConceptSupport];
  next: SkillGroupSave;
  explanation: string;
  conditions: string[];
  costs: string[];
  socketCost: string;
  lostLines: string[];
  sharedMechanic: string;
  blocked: string[];
};

export function removedEffects(
  context: SupportContext,
  supports: SkillRecord[],
  replaceId?: string,
) {
  const gem = replaceId && supports.find((row) => row.id === replaceId);
  if (!gem) return [];
  const metadata = context.base.group.supportMetadata?.[gem.id];
  if (metadata?.enabled === false)
    return [gem.name + ' is disabled. Removing it frees its socket.'];
  if (!metadata?.level || metadata.verified === false)
    return [gem.name + ' has unresolved effects.'];
  return supportSourceLines(gem, metadata.level, metadata.statSetId, metadata.quality).map(
    (line) => gem.name + ' · ' + line,
  );
}

/** Index missing inputs, then try both orders. A pair must actually provide a
 * missing capability and pass the complete resolver, not just share a word. */
export function conceptPackages(
  context: SupportContext,
  supports: SkillRecord[],
  types: string[],
  rows: ConceptSupport[],
  replaceId?: string,
  data?: Poe2CalculationData,
): ConceptPackage[] {
  const { base, limits } = context;
  const count = base.group.supports?.length ?? 0;
  const open = 5 - count;
  if (context.blocked.length || Math.min(open, limits.sockets ?? 5) < (replaceId ? 1 : 2))
    return [];
  const available = rows.filter((row) => row.status === 'eligible' && row.role !== 'conflict');
  const candidates = new Map<string, ConceptSupport[]>();
  for (const row of available)
    for (const need of row.needs) {
      const bucket = candidates.get(need) ?? [];
      if (bucket.length < 8) bucket.push(row);
      candidates.set(need, bucket);
    }
  const hasDamageInputPair = available.some((producer) =>
    producer.supplies.some(
      (output) => output.startsWith('hit:') && (candidates.get(output)?.length ?? 0) > 0,
    ),
  );
  if (
    !context.multi &&
    context.goal !== 'control' &&
    !(context.goal === 'damage' && hasDamageInputPair)
  )
    return [];
  const result: ConceptPackage[] = [];
  const replaced = replaceId ? supports.find((row) => row.id === replaceId) : undefined;
  const seen = new Set<string>();
  for (const producer of available)
    for (const output of producer.supplies)
      for (const consumer of candidates.get(output) ?? []) {
        if (producer === consumer || seen.size >= 36) continue;
        const key = [producer.support.id, consumer.support.id].sort().join('|');
        if (seen.has(key)) continue;
        seen.add(key);
        const both = [producer, consumer];
        for (const [first, second] of [
          [producer, consumer],
          [consumer, producer],
        ] as const) {
          const one = first.link.next;
          if (!one) continue;
          const check = checkLink({ ...base, group: one }, second.support, supports, types);
          if (check.state !== 'eligible' || !check.next) continue;
          const next = check.next;
          // Resolve the marginal effect of each link with the other already present.
          // The original hit remains the input, even when one link grants extra damage.
          const joint = both.map((row, i) => {
            const other = both[1 - i]!;
            const withOther = supportContext(
              { ...base, group: next },
              [...context.linked, other.support],
              context.encounter,
              context.goal,
              context.pieces,
              limits,
            );
            return assessSupport(row.support, check, {
              ...withOther,
              profile: { ...withOther.profile, group: base.group },
            });
          }) as [ConceptSupport, ConceptSupport];
          if (
            joint.some((row) => row.conflicts.length || !row.evidence.length) ||
            joint[1].needs.includes(output)
          )
            continue;
          const sharedMechanic = cap(output.split(':')[1]!);
          const lostLines = removedEffects(context, supports, replaceId);
          const conditions = distinct([
            ...base.unknown,
            ...context.warnings,
            ...joint.flatMap((row) => row.conditional),
            ...lostLines.map((line) => 'Replacement removes this source effect · ' + line),
          ]);
          const costs = distinct(
            joint.flatMap((row) => [
              row.support.name +
                ' · ' +
                (row.multiplier !== undefined
                  ? row.multiplier + '% cost multiplier'
                  : 'unknown cost multiplier'),
              ...row.tradeoffs.map((line) => row.support.name + ' · ' + line),
            ]),
          );
          conditions.push(
            'Verify available resources, reservation and repeated use for the full group.',
          );
          const explanation =
            producer.support.name +
            (output.startsWith('hit:')
              ? ' adds a ' + sharedMechanic + ' hit component'
              : ' opens the ' + sharedMechanic + ' route') +
            ' that ' +
            consumer.support.name +
            ' needs.';
          const addedCount = count + (replaceId ? 1 : 2);
          const required = replaceId ? 1 : 2;
          const change = replaceId ? 'Replaces ' + (replaced?.name ?? replaceId) + '. ' : '';
          const socketCost =
            change +
            (limits.sockets === undefined
              ? required === 1
                ? 'Needs 1 free socket. Check that it’s unlocked.'
                : 'Needs 2 free sockets. Check that both are unlocked.'
              : 'Uses ' + required + ' of ' + limits.sockets + ' budgeted sockets.') +
            ' Planned links · ' +
            addedCount +
            '/5.';
          result.push({
            supportIds: [first.support.id, second.support.id],
            rows: joint,
            next,
            sharedMechanic,
            explanation,
            conditions,
            costs,
            blocked: [],
            lostLines,
            socketCost,
          });
          break;
        }
      }
  result.sort(
    (a, b) =>
      b.rows[0].relevance - a.rows[0].relevance ||
      a.conditions.length - b.conditions.length ||
      a.costs.length - b.costs.length ||
      a.supportIds.join('|').localeCompare(b.supportIds.join('|'), 'en'),
  );
  const families = new Set<string>();
  const picked = result
    .filter((pack) => {
      const family = pack.rows
        .map((row) => row.support.name.replace(/ (?:I|II|III|IV|V)$/, ''))
        .join('|');
      if (families.has(family)) return false;
      families.add(family);
      return true;
    })
    .slice(0, 16);
  if (data)
    for (const pack of picked) {
      const preview = checkProposal(base, pack.next, data, context.encounter);
      pack.costs = distinct([
        ...pack.costs,
        ...preview.costs.filter((line) => !line.includes('source cost multiplier')),
      ]);
      pack.conditions = distinct([...pack.conditions, ...preview.unknown]);
      pack.blocked = preview.blocked;
    }
  return picked.sort((a, b) => Number(!!a.blocked.length) - Number(!!b.blocked.length));
}
