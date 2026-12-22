import assert from 'node:assert/strict';
import { reservationGroupsForBuild } from '../renderer/src/features/poe2/calculations-adapter.ts';
import { baseline, keyOf, read, reconcileSpirit, runJson, unique } from './poe2-phase34-evidence.mjs';

function owners(gem, items, tree, grants) {
  const result = [...(grants.get(gem.id) ?? [])];
  for (const node of Object.values(tree.nodes)) {
    const text = 'Grants Skill: <underline>{' + gem.name + '}';
    if (node.stats?.includes(text)) result.push('tree/' + node.id);
    for (const effect of node.variantEffects ?? []) {
      if (effect.skillName === gem.name && effect.stats.includes(text))
        result.push('tree/' + node.id + '/variant/' + effect.effectId);
    }
  }
  for (const base of items.bases) if (base.skillsGranted?.includes(gem.id)) result.push('base/' + base.id);
  return result;
}

export function spiritAudit(skills, items, tree) {
  const raw = read('data-sources/poe2/skills/raw/skills.json');
  const grants = new Map();
  for (const [id, mod] of Object.entries(read('data-sources/poe2/items/raw/mods.json'))) {
    for (const gem of mod.grants_skill_gems ?? []) {
      if (!grants.has(gem)) grants.set(gem, []);
      grants.get(gem).push('mod/' + id);
    }
  }
  const original = runJson('report-poe2-phase33-spirit-runtime');
  reconcileSpirit(original.rows);
  assert.equal(original.rows.length, baseline.spirit.sourceRows);
  const rowKey = row => keyOf(row.gemId, row.definitionId, row.statSetId, row.level);
  const byId = unique(original.rows, rowKey, 'Spirit runtime row');
  const sources = runJson('audit-poe2-spirit-source-sets').rows;
  const table = [];
  for (const gem of skills.gems) for (const def of gem.skillDefinitions ?? []) {
    const legacy = gem.gemType === 'spirit';
    for (const set of def.statSets ?? []) {
      if (!legacy && !def.types?.includes('HasReservation') &&
          !set.levels.some(row => row.reservations?.spirit !== undefined)) continue;
      const source = sources.find(s => s.gemId === gem.id && s.definitionId === def.id && s.statSetId === set.id);
      const matches = gem.grantIds.filter(id => raw[id]?.stat_sets.some(row => row.id === set.id));
      assert.equal(matches.length, 1, 'Ambiguous raw grant for ' + set.id);
      const grant = matches[0];
      if (source?.grantId) assert.equal(grant, source.grantId);
      const effect = raw[grant];
      const statSet = effect.stat_sets.find(row => row.id === set.id);
      const ownerIds = owners(gem, items, tree, grants);
      const entry = { gem: gem.id, name: gem.name, definition: def.id, set: set.id, grant,
        domain: gem.gemType, paymentScope: effect.is_support ? 'linked support' :
          def.types?.includes('MultipleReservation') ? 'per instance' :
          def.types?.includes('Companion') ? 'selected companion' : 'selected group or parent',
        fieldLevels: {},
        children: gem.grantIds.filter(id => id !== grant),
        ...(baseline.missingGrants.includes(grant) ? {
          missing: 'Authoritative SpiritReservation and owner, socket or selected-entity cost, including substitutions.',
          observation: 'Record available Spirit before and after activation without supports at two capacities. Vary socket count, entity, level and set independently.',
        } : {}),
        original: legacy, owners: ownerIds.length ? ownerIds : ['gem/' + gem.id],
        types: raw[grant]?.active_skill?.types ?? def.types, rows: [] };
      for (const level of set.levels) {
        const key = keyOf(gem.id, def.id, set.id, level.level);
        const cost = level.reservations?.spirit ?? null;
        const rawLevel = effect.per_level[level.level];
        assert.ok(rawLevel || statSet.per_level[level.level], 'Missing source level ' + key);
        const reservation = rawLevel?.reservations ?? effect.static?.reservations;
        assert.equal(reservation?.spirit ?? null, cost, 'Raw reservation drift ' + key);
        const field = !reservation || !Object.hasOwn(reservation, 'spirit') ? 'absent' :
          reservation.spirit === null ? 'null' : rawLevel?.reservations ? 'level' : 'static';
        (entry.fieldLevels[field] ??= []).push(level.level);
        if (legacy) {
          const row = byId.get(key);
          assert.ok(row && row.sourceCost === cost, 'Missing or changed Spirit row ' + key);
          byId.delete(key);
          entry.rows.push([level.level, row.disposition, cost, row.runtimeCost]);
        } else {
          const [group] = reservationGroupsForBuild({ poe2Skills: [{ groupId: 'audit', skillId: gem.id,
            skillDefinitionId: def.id, statSetId: set.id, level: level.level, quality: 0,
            enabled: true, weaponSet: 1, supports: [] }] }, { skills }, 1);
          const actual = group?.baseSpirit ?? null;
          const state = cost === null ? 'missing-base-or-parent' : actual !== cost ? 'mismatch'
            : group.unresolved?.length ? 'missing-context' : gem.gemType === 'support' ? 'support-base' : 'explicit';
          assert.ok(cost !== null || actual === null, 'Unexpected derived cost ' + key);
          entry.rows.push([level.level, state, cost, actual]);
        }
      }
      table.push(entry);
    }
  }
  assert.equal(byId.size, 0);
  const counts = {};
  for (const group of table) for (const [,state] of group.rows) {
    const id = (group.original ? 'original/' : 'additional/') + state;
    counts[id] = (counts[id] ?? 0) + 1;
  }
  return { counts, hashes: baseline.snapshot, fields: ['per_level[level].reservations.spirit','static.reservations.spirit','levels[level].reservations.spirit'],
    tests: ['scripts/report-poe2-phase33-spirit-runtime.mjs','scripts/report-poe2-phase33-minion-reservation.mjs',
      'renderer/src/features/poe2/phase34-components.test.ts'],
    columns: ['level','disposition','expectedBaseSpirit','runtimeBaseSpirit'],
    assumptions: 'Quality 0, enabled, set 1, no links. Socket configuration checked separately at 0 and 1. Unknown is null. Support-base probes only the exposed base field, with no claim that a standalone group is legal.',
    sets: table };
}
