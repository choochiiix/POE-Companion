import assert from 'node:assert/strict';
import { readFileSync, writeFileSync } from 'node:fs';
import { catalog, checkPins, read, root, unique } from './poe2-phase34-evidence.mjs';

checkPins();
const raw = read('data-sources/poe2/skills/raw/skills.json');
const percent = 'energy_generated_+%';
const limit = 'base_number_of_spirits_of_solerai_allowed';
const rows = [];
for (const gem of catalog('skills/data').gems) for (const def of gem.skillDefinitions)
  for (const set of def.statSets) {
    const stats = [percent, limit].filter(id => set.levels.some(level =>
      level.statLines.some(line => line.sourceIds.includes(id))));
    if (!stats.length) continue;
    assert.equal(stats.length, 1);
    const stat = stats[0];
    const grant = raw[set.id];
    assert.ok(gem.grantIds.includes(set.id) && grant.active_skill.id === def.id);
    const tables = grant.stat_sets.filter(t => t.id === set.id);
    assert.equal(tables.length, 1);
    const table = tables[0];
    const columns = table.static.stats;
    const index = columns.findIndex(s => s.id === stat);
    assert.equal(columns.filter(s => s.id === stat).length, 1);
    assert.equal(columns[index].type, 'additional');
    const values = set.levels.map((level, i) => {
      assert.equal(level.level, i + 1);
      const value = table.per_level[level.level].stats[index]?.value;
      assert.ok(Number.isSafeInteger(value) && value >= 0, set.id);
      const lines = level.statLines.filter(l => l.sourceIds.includes(stat));
      assert.deepEqual(lines.map(l => l.text), value === 0 ? [] :
        [stat === limit ? 'Limit ' + value + ' Spirits' : value + '% increased Energy gained']);
      return value;
    });
    assert.equal(Object.keys(table.per_level).length, values.length);
    const flags = new Map(columns.map(s => [s.id, s.value]));
    const event = ['cast_on_block_gain_X_centienergy_on_block',
      'cast_on_using_charm_gain_X_centienergy_per_charm_charge_used_on_using_charm'].find(id => flags.has(id));
    let trigger;
    if (event) {
      const child = 'Support' + set.id;
      assert.ok(gem.grantIds.includes(child));
      const effects = unique(raw[child].stat_sets[0].static.stats, s => s.id, child);
      const atMax = 'generic_ongoing_trigger_triggers_at_maximum_energy';
      assert.equal(flags.get(atMax), 1);
      assert.equal(flags.get('generic_ongoing_trigger_maximum_energy_is_total_of_socketed_skills'), 1);
      assert.equal(effects.get(atMax).value, 1);
      assert.equal(effects.get('triggered_by_generic_ongoing_trigger').value, 1);
      const msPerEnergy = effects.get('generic_ongoing_trigger_1_maximum_energy_per_Xms_total_cast_time').value;
      assert.ok(Number.isSafeInteger(msPerEnergy) && msPerEnergy > 0);
      trigger = { child, event, msPerEnergy, free: effects.get('no_cost')?.value === 1 };
    }
    rows.push({ id: set.id, definition: def.id, stat, values, trigger });
  }
unique(rows, r => r.id, 'persistent stat set');
const ongoing = [];
for (const gem of catalog('skills/data').gems) for (const def of gem.skillDefinitions)
  for (const set of def.statSets) {
    if (!['ContagionPlayer','EssenceDrainDotPlayer'].includes(set.id)) continue;
    const grants = gem.grantIds.filter(id => raw[id].active_skill?.id === def.id &&
      raw[id].stat_sets.some(s => s.id === set.id));
    assert.equal(grants.length,1);
    const source = raw[grants[0]].stat_sets.find(s => s.id === set.id);
    const ids = ['base_chaos_damage_to_deal_per_minute','base_decay_to_inflict_per_minute'];
    const positions = ids.map(stat => {
      const columns = source.static.stats;
      assert.equal(columns.filter(s => s.id === stat && s.type === 'float').length,1);
      return columns.findIndex(s => s.id === stat);
    });
    const levels = set.levels.map((level,index) => {
      assert.equal(level.level,index + 1);
      return positions.map((column,i) => {
        const value = source.per_level[level.level].stats[column].value;
        assert.ok(Number.isSafeInteger(value) && value > 0);
        const lines = level.statLines.filter(line => line.sourceIds.includes(ids[i]));
        assert.equal(lines.length,1);
        const shown = Number(/^(?:Deals|Inflicts) ([0-9.]+)/.exec(lines[0].text)?.[1]);
        assert.ok(Math.abs(shown - value / 60) <= 0.051, set.id + ' ' + level.level);
        return value;
      });
    });
    ongoing.push({ id:set.id, definition:def.id, ids, levels });
  }
assert.equal(unique(ongoing,r => r.id,'duration source').size,2);
const breaks = [];
const armour = 'apply_X_armour_break_on_hit';
for (const gem of catalog('skills/data').gems) for (const def of gem.skillDefinitions)
  for (const set of def.statSets) {
    if (!set.levels.some(r => r.statLines.some(l => l.sourceIds.includes(armour)))) continue;
    assert.ok(gem.gemType === 'active' && def.types.includes('Attack') && def.types.includes('Hit'));
    const source = raw[set.id];
    assert.ok(gem.grantIds.includes(set.id) && source.active_skill.id === def.id);
    const table = source.stat_sets.find(t => t.id === set.id);
    const columns = table.static.stats;
    assert.equal(columns.filter(c => c.id === armour).length,1);
    const column = columns.findIndex(c => c.id === armour);
    assert.equal(columns[column].type,'additional');
    const values = set.levels.map((row,i) => {
      assert.equal(row.level,i + 1);
      const value = table.per_level[row.level].stats[column].value;
      assert.ok(Number.isSafeInteger(value) && value > 0);
      const lines = row.statLines.filter(l => l.sourceIds.includes(armour));
      assert.deepEqual(lines.map(l => l.text),['Hits Break ' + value + ' Armour']);
      return value;
    });
    assert.equal(set.qualityLines.length,1);
    breaks.push({ definition:def.id, id:set.id, column, values, quality:set.qualityLines[0].sourceIds[0] });
  }
assert.equal(unique(breaks,r => r.id,'armour break').size,3);
const output = '// Generated by scripts/generate-poe2-persistent-stats.mjs from pinned positional RePoE stats.\n' +
  'export const persistentStats = [\n' + rows.map(row => '  ' + JSON.stringify(row) + ',').join('\n') + '\n] as const;\n' +
  'export const ongoingStats = [\n' + ongoing.map(row => '  ' + JSON.stringify(row) + ',').join('\n') + '\n] as const;\n' +
  'export const armourBreakStats = [\n' + breaks.map(row => '  ' + JSON.stringify(row) + ',').join('\n') + '\n] as const;\n';
const path = root + 'calculation-engine/poe2/persistent-stats.generated.ts';
if (process.argv.includes('--write') && !process.argv.includes('--check')) writeFileSync(path, output);
else assert.ok(readFileSync(path, 'utf8') === output, 'Stale positional stats');
console.log(JSON.stringify({ sets: rows.length, levels: rows.reduce((n,r) => n+r.values.length,0),
  ongoingLevels: ongoing.reduce((n,r) => n+r.levels.length,0),
  armourBreakLevels: breaks.reduce((n,r) => n+r.values.length,0) }));
